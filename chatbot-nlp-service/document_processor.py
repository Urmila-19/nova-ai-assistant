"""
Nova AI Assistant - Document Extraction & OCR Module
Supports PDF (multi-page text + RapidOCR for scanned/image PDFs), DOCX, and TXT.
Enforces strict file validation and honest extraction error reporting.
"""

from __future__ import annotations

import io
import os
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Any, Dict, List, Optional

import pymupdf as fitz
import numpy as np
from docx import Document as DocxDocument
from PIL import Image
from rapidocr_onnxruntime import RapidOCR

from gemini_vision_ocr import GeminiVisionOCR, load_service_env


@dataclass
class OCRPageResult:
    text: str
    avg_confidence: float
    line_count: int
    engine: str = "rapidocr"
    fallback_triggered: bool = False
    fallback_used: bool = False
    fallback_error: Optional[str] = None


@dataclass
class ExtractionResult:
    success: bool
    file_name: str
    file_type: str
    text: str
    page_count: int = 1
    char_count: int = 0
    ocr_used: bool = False
    ocr_pages: Optional[List[int]] = None
    ocr_confidence: Optional[float] = None
    ocr_fallback_triggered: bool = False
    ocr_fallback_used: bool = False
    ocr_engine: str = "none"
    ocr_warnings: Optional[List[str]] = None
    error: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        data = asdict(self)
        if data["ocr_pages"] is None:
            data["ocr_pages"] = []
        if data["ocr_warnings"] is None:
            data["ocr_warnings"] = []
        return data


class OCRProcessor:
    """Lazy-loaded RapidOCR primary engine with Gemini Vision fallback for low-confidence pages."""

    DEFAULT_CONFIDENCE_THRESHOLD = 0.72

    def __init__(
        self,
        confidence_threshold: Optional[float] = None,
        vision_ocr: Optional[GeminiVisionOCR] = None,
    ) -> None:
        load_service_env()
        self._engine: Optional[RapidOCR] = None
        if confidence_threshold is not None:
            self.confidence_threshold = float(confidence_threshold)
        else:
            raw_thresh = os.environ.get("OCR_CONFIDENCE_THRESHOLD", str(self.DEFAULT_CONFIDENCE_THRESHOLD))
            try:
                self.confidence_threshold = float(raw_thresh)
            except (TypeError, ValueError):
                self.confidence_threshold = self.DEFAULT_CONFIDENCE_THRESHOLD
        self.vision_ocr = vision_ocr or GeminiVisionOCR()

    def _get_engine(self) -> RapidOCR:
        if self._engine is None:
            self._engine = RapidOCR()
        return self._engine

    def extract_page_from_pixmap(self, pix: fitz.Pixmap) -> OCRPageResult:
        """
        Run RapidOCR on a rendered PDF page, compute average confidence,
        and fall back to Gemini Vision API ONLY when confidence < threshold or text is empty.
        """
        img_bytes = pix.tobytes("png")
        pil_img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
        img_array = np.array(pil_img)

        engine = self._get_engine()
        result, _ = engine(img_array)

        lines: List[str] = []
        confidences: List[float] = []
        if result:
            for item in result:
                # RapidOCR item format: [bbox, text, confidence]
                if len(item) >= 2 and isinstance(item[1], str):
                    text_line = item[1].strip()
                    if text_line:
                        lines.append(text_line)
                        if len(item) >= 3:
                            try:
                                confidences.append(float(item[2]))
                            except (TypeError, ValueError):
                                pass

        rapid_text = "\n".join(lines).strip()
        avg_conf = round(sum(confidences) / len(confidences), 4) if confidences else 0.0

        needs_fallback = (avg_conf < self.confidence_threshold) or (not rapid_text)
        if not needs_fallback:
            return OCRPageResult(
                text=rapid_text,
                avg_confidence=avg_conf,
                line_count=len(lines),
                engine="rapidocr",
                fallback_triggered=False,
                fallback_used=False,
            )

        vision_res = self.vision_ocr.extract_text_from_image_bytes(img_bytes, mime_type="image/png")
        if vision_res.success and vision_res.text:
            return OCRPageResult(
                text=vision_res.text,
                avg_confidence=avg_conf,
                line_count=len(lines),
                engine=f"gemini_vision:{vision_res.model}",
                fallback_triggered=True,
                fallback_used=True,
            )

        return OCRPageResult(
            text=rapid_text,
            avg_confidence=avg_conf,
            line_count=len(lines),
            engine="rapidocr" if rapid_text else "none",
            fallback_triggered=True,
            fallback_used=False,
            fallback_error=vision_res.error,
        )

    def extract_text_from_pixmap(self, pix: fitz.Pixmap) -> str:
        """Backward-compatible helper returning only extracted page text."""
        return self.extract_page_from_pixmap(pix).text


class DocumentProcessor:
    """Validates and extracts text from PDF, DOCX, and TXT documents."""

    ALLOWED_EXTENSIONS = {"pdf", "docx", "txt"}
    MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024  # 15 MB
    MIN_SELECTABLE_CHARS_PER_PAGE = 25

    def __init__(self, ocr_processor: Optional[OCRProcessor] = None) -> None:
        self.ocr_processor = ocr_processor or OCRProcessor()

    def validate_file(self, file_name: str, file_bytes: bytes) -> Optional[str]:
        """Return an error string if invalid, or None if valid."""
        if not file_name or not file_name.strip():
            return "Invalid file: missing file name."

        ext = Path(file_name).suffix.lower().lstrip(".")
        if ext not in self.ALLOWED_EXTENSIONS:
            return (
                f"Unsupported file type '.{ext or 'unknown'}'. "
                "Only PDF, DOCX, and TXT documents are supported."
            )

        if not file_bytes or len(file_bytes) == 0:
            return "The uploaded file is empty (0 bytes)."

        if len(file_bytes) > self.MAX_FILE_SIZE_BYTES:
            size_mb = round(len(file_bytes) / (1024 * 1024), 2)
            return f"File is too large ({size_mb} MB). Maximum allowed size is 15 MB."

        if ext == "pdf" and not file_bytes.lstrip().startswith(b"%PDF"):
            return "Invalid PDF file: missing PDF header signature."

        if ext == "docx" and not file_bytes.startswith(b"PK"):
            return "Invalid DOCX file: file is not a valid Word (.docx) archive."

        return None

    def process_bytes(self, file_name: str, file_bytes: bytes) -> ExtractionResult:
        """Validate and extract text from uploaded file bytes."""
        validation_error = self.validate_file(file_name, file_bytes)
        ext = Path(file_name).suffix.lower().lstrip(".")
        if validation_error:
            return ExtractionResult(
                success=False,
                file_name=os.path.basename(file_name),
                file_type=ext or "unknown",
                text="",
                page_count=0,
                char_count=0,
                error=validation_error,
            )

        if ext == "pdf":
            return self._extract_pdf(os.path.basename(file_name), file_bytes)
        if ext == "docx":
            return self._extract_docx(os.path.basename(file_name), file_bytes)
        return self._extract_txt(os.path.basename(file_name), file_bytes)

    def _extract_pdf(self, file_name: str, file_bytes: bytes) -> ExtractionResult:
        try:
            doc = fitz.open(stream=file_bytes, filetype="pdf")
        except Exception as exc:
            return ExtractionResult(
                success=False,
                file_name=file_name,
                file_type="pdf",
                text="",
                page_count=0,
                error=f"Unable to open PDF document: {exc}",
            )

        if doc.is_encrypted:
            doc.close()
            return ExtractionResult(
                success=False,
                file_name=file_name,
                file_type="pdf",
                text="",
                page_count=0,
                error="This PDF is password-protected/encrypted and cannot be read.",
            )

        page_count = len(doc)
        if page_count == 0:
            doc.close()
            return ExtractionResult(
                success=False,
                file_name=file_name,
                file_type="pdf",
                text="",
                page_count=0,
                error="This PDF contains zero pages.",
            )

        pages_text: List[str] = []
        ocr_pages: List[int] = []
        ocr_confidences: List[float] = []
        ocr_warnings: List[str] = []
        ocr_used = False
        fallback_triggered = False
        fallback_used = False
        used_rapid = False
        used_gemini = False
        ocr_error_note: Optional[str] = None

        for idx in range(page_count):
            page_num = idx + 1
            page = doc[idx]
            selectable = (page.get_text("text") or "").strip()

            if len(selectable) >= self.MIN_SELECTABLE_CHARS_PER_PAGE:
                pages_text.append(f"--- PAGE {page_num} ---\n{selectable}")
                continue

            # Scanned or image-only page -> run primary RapidOCR + confidence-based Gemini Vision fallback
            try:
                pix = page.get_pixmap(dpi=200, alpha=False)
                page_ocr = self.ocr_processor.extract_page_from_pixmap(pix)
                ocr_used = True
                ocr_confidences.append(page_ocr.avg_confidence)

                if page_ocr.fallback_triggered:
                    fallback_triggered = True
                if page_ocr.fallback_used:
                    fallback_used = True
                    used_gemini = True
                elif page_ocr.text:
                    used_rapid = True

                if page_ocr.fallback_error:
                    ocr_warnings.append(
                        f"Page {page_num} (RapidOCR conf={page_ocr.avg_confidence:.2f}): {page_ocr.fallback_error}"
                    )

                if page_ocr.text:
                    ocr_pages.append(page_num)
                    label = "OCR: Gemini Vision" if page_ocr.fallback_used else "OCR"
                    pages_text.append(f"--- PAGE {page_num} ({label}) ---\n{page_ocr.text}")
                elif selectable:
                    pages_text.append(f"--- PAGE {page_num} ---\n{selectable}")
            except Exception as exc:
                ocr_error_note = str(exc)
                if selectable:
                    pages_text.append(f"--- PAGE {page_num} ---\n{selectable}")

        doc.close()

        avg_doc_conf = (
            round(sum(ocr_confidences) / len(ocr_confidences), 4)
            if ocr_confidences
            else None
        )
        if used_rapid and used_gemini:
            ocr_engine = "rapidocr+gemini_vision"
        elif used_gemini:
            ocr_engine = "gemini_vision"
        elif used_rapid or ocr_used:
            ocr_engine = "rapidocr"
        else:
            ocr_engine = "none"

        full_text = "\n\n".join(pages_text).strip()
        if not full_text:
            err_msg = (
                "OCR could not extract readable text from this scanned PDF."
                if ocr_used
                else "No readable text could be extracted from this PDF."
            )
            if ocr_warnings:
                err_msg += " (" + "; ".join(ocr_warnings) + ")"
            elif ocr_error_note:
                err_msg += f" ({ocr_error_note})"
            return ExtractionResult(
                success=False,
                file_name=file_name,
                file_type="pdf",
                text="",
                page_count=page_count,
                char_count=0,
                ocr_used=ocr_used,
                ocr_pages=ocr_pages,
                ocr_confidence=avg_doc_conf,
                ocr_fallback_triggered=fallback_triggered,
                ocr_fallback_used=fallback_used,
                ocr_engine=ocr_engine,
                ocr_warnings=ocr_warnings,
                error=err_msg,
            )

        return ExtractionResult(
            success=True,
            file_name=file_name,
            file_type="pdf",
            text=full_text,
            page_count=page_count,
            char_count=len(full_text),
            ocr_used=ocr_used,
            ocr_pages=ocr_pages,
            ocr_confidence=avg_doc_conf,
            ocr_fallback_triggered=fallback_triggered,
            ocr_fallback_used=fallback_used,
            ocr_engine=ocr_engine,
            ocr_warnings=ocr_warnings,
        )

    def _extract_docx(self, file_name: str, file_bytes: bytes) -> ExtractionResult:
        try:
            doc = DocxDocument(io.BytesIO(file_bytes))
            parts: List[str] = []

            for para in doc.paragraphs:
                text = para.text.strip()
                if text:
                    parts.append(text)

            for table in doc.tables:
                for row in table.rows:
                    row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                    if row_cells:
                        parts.append(" | ".join(row_cells))

            full_text = "\n\n".join(parts).strip()
            if not full_text:
                return ExtractionResult(
                    success=False,
                    file_name=file_name,
                    file_type="docx",
                    text="",
                    page_count=1,
                    error="The DOCX document contains no readable text.",
                )

            approx_pages = max(1, (len(full_text) // 2500) + 1)
            return ExtractionResult(
                success=True,
                file_name=file_name,
                file_type="docx",
                text=full_text,
                page_count=approx_pages,
                char_count=len(full_text),
            )
        except Exception as exc:
            return ExtractionResult(
                success=False,
                file_name=file_name,
                file_type="docx",
                text="",
                page_count=0,
                error=f"Unable to parse DOCX file: {exc}",
            )

    def _extract_txt(self, file_name: str, file_bytes: bytes) -> ExtractionResult:
        decoded: Optional[str] = None
        for encoding in ("utf-8-sig", "utf-8", "utf-16", "cp1252", "latin-1"):
            try:
                decoded = file_bytes.decode(encoding)
                break
            except UnicodeDecodeError:
                continue

        if decoded is None:
            return ExtractionResult(
                success=False,
                file_name=file_name,
                file_type="txt",
                text="",
                page_count=0,
                error="Unable to decode TXT file as readable text.",
            )

        # Reject binary files disguised as .txt
        if "\x00" in decoded:
            return ExtractionResult(
                success=False,
                file_name=file_name,
                file_type="txt",
                text="",
                page_count=0,
                error="Invalid TXT file: binary content detected.",
            )

        clean_text = decoded.strip()
        if not clean_text:
            return ExtractionResult(
                success=False,
                file_name=file_name,
                file_type="txt",
                text="",
                page_count=0,
                error="The TXT file contains only whitespace.",
            )

        approx_pages = max(1, (len(clean_text) // 2500) + 1)
        return ExtractionResult(
            success=True,
            file_name=file_name,
            file_type="txt",
            text=clean_text,
            page_count=approx_pages,
            char_count=len(clean_text),
        )
