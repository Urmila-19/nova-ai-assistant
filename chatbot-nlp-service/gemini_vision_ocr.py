"""
Nova AI Assistant - Gemini Vision OCR Fallback Module
Used ONLY when primary RapidOCR confidence falls below the configured threshold.
Reads GEMINI_API_KEY strictly from chatbot-nlp-service/.env or environment variables.
"""

from __future__ import annotations

import base64
import json
import os
import re
import socket
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Optional


def load_service_env(env_path: Optional[Path] = None) -> Dict[str, str]:
    """Load key=value pairs from chatbot-nlp-service/.env without overriding explicit env vars."""
    path = env_path or (Path(__file__).resolve().parent / ".env")
    loaded: Dict[str, str] = {}
    if not path.exists():
        return loaded

    try:
        for raw_line in path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip("\"'")
            if key:
                loaded[key] = val
                if key not in os.environ or os.environ[key] == "":
                    os.environ[key] = val
    except Exception:
        pass
    return loaded


@dataclass
class VisionOCRResult:
    success: bool
    text: str
    model: str
    error: Optional[str] = None
    status_code: Optional[int] = None


class GeminiVisionOCR:
    """REST client for Gemini Vision multimodal text extraction (v1beta generateContent)."""

    DEFAULT_MODEL = "gemini-3.8-flash"
    API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
    EXTRACTION_PROMPT = (
        "Extract ALL visible handwritten or printed text from this document page image accurately and verbatim. "
        "Preserve headings, numbered lists, bullet points, paragraphs, and technical terms exactly as written "
        "(such as LEX, YACC, Parser, Lexical Analyzer, etc.). "
        "Do NOT invent, extrapolate, or guess words that are not clearly visible. "
        "If any word or phrase is genuinely illegible or uncertain, mark it clearly as [uncertain: ...] or [illegible]. "
        "Output ONLY the extracted text without extra commentary."
    )

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        timeout_seconds: Optional[float] = None,
        env_path: Optional[Path] = None,
    ) -> None:
        if env_path is not None:
            env_map = load_service_env(env_path)
            self._api_key = (api_key if api_key is not None else env_map.get("GEMINI_API_KEY", "")).strip()
            self._model = (model or env_map.get("GEMINI_VISION_MODEL") or self.DEFAULT_MODEL).strip()
            raw_timeout = timeout_seconds if timeout_seconds is not None else env_map.get("OCR_VISION_TIMEOUT_SECONDS", "30")
        else:
            load_service_env()
            self._api_key = (api_key if api_key is not None else os.environ.get("GEMINI_API_KEY", "")).strip()
            self._model = (model or os.environ.get("GEMINI_VISION_MODEL") or self.DEFAULT_MODEL).strip()
            raw_timeout = timeout_seconds if timeout_seconds is not None else os.environ.get("OCR_VISION_TIMEOUT_SECONDS", "30")

        try:
            self._timeout = max(5.0, float(raw_timeout))
        except (TypeError, ValueError):
            self._timeout = 30.0

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    @property
    def model(self) -> str:
        return self._model

    @staticmethod
    def _sanitize_error(message: str) -> str:
        """Ensure API keys are never echoed in error strings or logs."""
        return re.sub(r"AIza[0-9A-Za-z_-]{20,}", "[REDACTED_GEMINI_KEY]", str(message))

    def extract_text_from_image_bytes(
        self,
        image_bytes: bytes,
        mime_type: str = "image/png",
    ) -> VisionOCRResult:
        if not self._api_key:
            return VisionOCRResult(
                success=False,
                text="",
                model=self._model,
                error="GEMINI_API_KEY is not configured in chatbot-nlp-service/.env.",
            )

        if not image_bytes:
            return VisionOCRResult(
                success=False,
                text="",
                model=self._model,
                error="Empty image bytes provided to Gemini Vision OCR.",
            )

        url = f"{self.API_BASE}/{self._model}:generateContent"
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {
                            "inlineData": {
                                "mimeType": mime_type,
                                "data": base64.b64encode(image_bytes).decode("ascii"),
                            }
                        },
                        {"text": self.EXTRACTION_PROMPT},
                    ],
                }
            ],
            "generationConfig": {
                "temperature": 0.0,
                "maxOutputTokens": 2048,
            },
        }

        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": self._api_key,
                "User-Agent": "NovaAI/3.0",
            },
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=self._timeout) as resp:
                status_code = getattr(resp, "status", 200)
                raw_body = resp.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as err:
            raw_err = err.read().decode("utf-8", errors="replace")
            err_msg = f"Gemini Vision HTTP {err.code}"
            try:
                err_json = json.loads(raw_err)
                detail = err_json.get("error", {}).get("message")
                if detail:
                    err_msg = f"Gemini Vision HTTP {err.code}: {detail}"
            except Exception:
                pass
            if err.code == 429:
                err_msg = "Gemini Vision API rate limit reached (HTTP 429)."
            return VisionOCRResult(
                success=False,
                text="",
                model=self._model,
                error=self._sanitize_error(err_msg),
                status_code=err.code,
            )
        except (TimeoutError, socket.timeout):
            return VisionOCRResult(
                success=False,
                text="",
                model=self._model,
                error=f"Gemini Vision API request timed out after {self._timeout:.0f}s.",
            )
        except urllib.error.URLError as err:
            return VisionOCRResult(
                success=False,
                text="",
                model=self._model,
                error=self._sanitize_error(f"Gemini Vision network error: {err.reason}"),
            )
        except Exception as err:
            return VisionOCRResult(
                success=False,
                text="",
                model=self._model,
                error=self._sanitize_error(f"Gemini Vision unexpected error: {err}"),
            )

        try:
            data = json.loads(raw_body)
        except Exception:
            return VisionOCRResult(
                success=False,
                text="",
                model=self._model,
                error="Malformed JSON response received from Gemini Vision API.",
                status_code=status_code,
            )

        candidates = data.get("candidates") or []
        extracted_parts = []
        for cand in candidates:
            parts = (cand.get("content") or {}).get("parts") or []
            for part in parts:
                if isinstance(part, dict) and isinstance(part.get("text"), str):
                    txt = part["text"].strip()
                    if txt:
                        extracted_parts.append(txt)

        extracted_text = "\n".join(extracted_parts).strip()
        if not extracted_text:
            return VisionOCRResult(
                success=False,
                text="",
                model=self._model,
                error="Gemini Vision returned no readable text for this page.",
                status_code=status_code,
            )

        return VisionOCRResult(
            success=True,
            text=extracted_text,
            model=self._model,
            status_code=status_code,
        )
