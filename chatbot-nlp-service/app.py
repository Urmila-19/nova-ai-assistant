"""
Nova AI Assistant - Python NLP, Document Extraction, OCR & RAG Microservice
Runs on http://127.0.0.1:5001
"""

from __future__ import annotations

import base64
import os
from pathlib import Path
from typing import Optional

from flask import Flask, jsonify, request

from document_processor import DocumentProcessor, OCRProcessor
from gemini_vision_ocr import load_service_env
from nlp_processor import NLPProcessor
from rag_engine import DocumentChunker, RAGEngine


class NLPServiceApp:
    """Encapsulates Flask routes and OOP NLP/Document/RAG components."""

    def __init__(self, storage_dir: Optional[Path] = None, auto_download_nltk: bool = False) -> None:
        load_service_env()
        base_dir = Path(__file__).resolve().parent
        self.storage_dir = storage_dir or (base_dir / "storage" / "documents")
        self.nlp = NLPProcessor(auto_download=auto_download_nltk)
        self.ocr = OCRProcessor()
        self.doc_processor = DocumentProcessor(ocr_processor=self.ocr)
        self.rag = RAGEngine(
            storage_dir=self.storage_dir,
            nlp_processor=self.nlp,
            chunker=DocumentChunker(chunk_size=900, overlap=150),
        )
        self.app = Flask(__name__)
        self._register_routes()

    def _register_routes(self) -> None:
        @self.app.get("/health")
        def health():
            return jsonify({
                "status": "online",
                "service": "Nova AI Python NLP & OCR Service",
                "nltk_ready": self.nlp.is_nltk_ready,
                "wordnet_ready": self.nlp.is_wordnet_ready,
                "gemini_ocr_configured": self.ocr.vision_ocr.is_configured,
                "ocr_confidence_threshold": self.ocr.confidence_threshold,
                "supported_formats": sorted(self.doc_processor.ALLOWED_EXTENSIONS),
            }), 200

        @self.app.post("/nlp/analyze")
        def analyze_nlp():
            payload = request.get_json(silent=True) or {}
            text = str(payload.get("text", "") or "")
            has_document = bool(payload.get("has_document", False))
            if not text.strip():
                return jsonify({"status": "error", "message": "Text is required for NLP analysis."}), 400
            result = self.nlp.analyze(text, has_document=has_document)
            return jsonify({"status": "success", "analysis": result}), 200

        @self.app.post("/documents/upload")
        def upload_document():
            user_id = str(request.form.get("user_id") or "")
            session_id = str(request.form.get("session_id") or "")
            file_name = ""
            file_bytes = b""

            if "file" in request.files:
                uploaded = request.files["file"]
                file_name = uploaded.filename or ""
                file_bytes = uploaded.read()
            else:
                payload = request.get_json(silent=True) or {}
                user_id = str(payload.get("user_id") or user_id or "guest")
                session_id = str(payload.get("session_id") or session_id or "default")
                file_name = str(payload.get("file_name") or "")
                b64 = payload.get("file_base64") or ""
                if b64:
                    try:
                        file_bytes = base64.b64decode(b64)
                    except Exception:
                        return jsonify({"status": "error", "message": "Invalid base64 file payload."}), 400

            user_id = user_id or "guest"
            session_id = session_id or "default"

            extraction = self.doc_processor.process_bytes(file_name, file_bytes)
            if not extraction.success:
                return jsonify({
                    "status": "error",
                    "message": extraction.error or "Failed to extract document text.",
                    "ocr_used": extraction.ocr_used,
                    "ocr_pages": extraction.ocr_pages or [],
                    "ocr_confidence": extraction.ocr_confidence,
                    "ocr_fallback_triggered": extraction.ocr_fallback_triggered,
                    "ocr_fallback_used": extraction.ocr_fallback_used,
                    "ocr_engine": extraction.ocr_engine,
                    "ocr_warnings": extraction.ocr_warnings or [],
                    "file_name": extraction.file_name,
                    "file_type": extraction.file_type,
                }), 422

            meta = self.rag.store_document(
                user_id=user_id,
                session_id=session_id,
                file_name=extraction.file_name,
                file_type=extraction.file_type,
                text=extraction.text,
                page_count=extraction.page_count,
                ocr_used=extraction.ocr_used,
                ocr_pages=extraction.ocr_pages or [],
            )

            return jsonify({
                "status": "success",
                "message": "Document processed and indexed successfully.",
                "document": meta,
                "ocr": {
                    "used": extraction.ocr_used,
                    "pages": extraction.ocr_pages or [],
                    "confidence": extraction.ocr_confidence,
                    "fallback_triggered": extraction.ocr_fallback_triggered,
                    "fallback_used": extraction.ocr_fallback_used,
                    "engine": extraction.ocr_engine,
                    "warnings": extraction.ocr_warnings or [],
                },
            }), 200

        @self.app.post("/documents/query")
        def query_document():
            payload = request.get_json(silent=True) or {}
            user_id = str(payload.get("user_id") or "guest")
            session_id = str(payload.get("session_id") or "default")
            query = str(payload.get("query") or "")
            intent = str(payload.get("intent") or "document_qa")
            top_k = int(payload.get("top_k") or 5)

            result = self.rag.retrieve_context(
                user_id=user_id,
                session_id=session_id,
                query=query,
                top_k=top_k,
                intent=intent,
            )
            return jsonify({"status": "success", **result}), 200

        @self.app.post("/documents/delete")
        def delete_document():
            payload = request.get_json(silent=True) or {}
            user_id = str(payload.get("user_id") or "guest")
            session_id = str(payload.get("session_id") or "default")
            deleted = self.rag.delete_document(user_id=user_id, session_id=session_id)
            return jsonify({
                "status": "success",
                "deleted": deleted,
            }), 200

        @self.app.get("/documents/status")
        def document_status():
            user_id = str(request.args.get("user_id") or "guest")
            session_id = str(request.args.get("session_id") or "default")
            meta = self.rag.get_status(user_id=user_id, session_id=session_id)
            return jsonify({
                "status": "success",
                "has_document": meta is not None,
                "document": meta,
            }), 200


def create_app(storage_dir: Optional[Path] = None, auto_download_nltk: bool = False) -> Flask:
    service = NLPServiceApp(storage_dir=storage_dir, auto_download_nltk=auto_download_nltk)
    return service.app


if __name__ == "__main__":
    host = os.environ.get("NLP_SERVICE_HOST", "127.0.0.1")
    port = int(os.environ.get("NLP_SERVICE_PORT", "5001"))
    flask_app = create_app(auto_download_nltk=True)
    flask_app.run(host=host, port=port, debug=False, threaded=True)
