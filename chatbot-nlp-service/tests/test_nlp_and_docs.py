import io
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

import pymupdf as fitz
from docx import Document as DocxDocument
from PIL import Image, ImageDraw, ImageFont

SERVICE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SERVICE_DIR))

from app import create_app
from document_processor import DocumentProcessor, OCRProcessor
from gemini_vision_ocr import GeminiVisionOCR, VisionOCRResult
from nlp_processor import NLPProcessor
from rag_engine import RAGEngine


class TestNovaNLPAndDocumentService(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.temp_dir = tempfile.TemporaryDirectory()
        cls.nlp = NLPProcessor(auto_download=True)
        cls.doc_processor = DocumentProcessor()
        cls.app = create_app(storage_dir=Path(cls.temp_dir.name), auto_download_nltk=True)
        cls.client = cls.app.test_client()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.temp_dir.cleanup()

    def test_nlp_pipeline_english_question(self) -> None:
        res = self.nlp.analyze("What is artificial intelligence and how does machine learning work?")
        self.assertTrue(res["is_question"])
        self.assertEqual(res["question_type"], "what")
        self.assertEqual(res["language"], "english")
        self.assertIn("artificial", res["filtered_tokens"])
        self.assertNotIn("what", res["filtered_tokens"])
        self.assertNotIn("is", res["filtered_tokens"])
        self.assertTrue(len(res["keywords"]) > 0)
        self.assertEqual(res["intent"], "question")

    def test_nlp_greeting_and_intents(self) -> None:
        self.assertEqual(self.nlp.analyze("Hello Nova!")["intent"], "greeting")
        self.assertEqual(self.nlp.analyze("Please summarize this chapter")["intent"], "summarize")
        self.assertEqual(self.nlp.analyze("Explain quantum computing in simple language")["intent"], "explain_simple")
        self.assertEqual(self.nlp.analyze("Generate important questions and answers from this")["intent"], "important_qa")
        self.assertEqual(self.nlp.analyze("Write an exam-oriented 10 marks answer on DBMS")["intent"], "exam_answer")
        self.assertEqual(self.nlp.analyze("Rewrite this paragraph professionally")["intent"], "rewrite")
        self.assertEqual(self.nlp.analyze("Translate this text to Hindi")["intent"], "translate")
        self.assertEqual(self.nlp.analyze("Give me real-world examples of recursion")["intent"], "examples")

    def test_multipage_pdf_extraction(self) -> None:
        doc = fitz.open()
        p1 = doc.new_page()
        p1.insert_text((72, 72), "Page One: Nova AI Assistant architecture uses Laravel and Expo.")
        p2 = doc.new_page()
        p2.insert_text((72, 72), "Page Two: TF-IDF retrieval finds relevant document chunks.")
        pdf_bytes = doc.tobytes()
        doc.close()

        result = self.doc_processor.process_bytes("architecture.pdf", pdf_bytes)
        self.assertTrue(result.success, result.error)
        self.assertEqual(result.page_count, 2)
        self.assertFalse(result.ocr_used)
        self.assertIn("PAGE 1", result.text)
        self.assertIn("PAGE 2", result.text)
        self.assertIn("TF-IDF retrieval", result.text)

    def test_scanned_pdf_ocr_extraction(self) -> None:
        # Render an image with clear text and embed into a PDF with NO selectable text layer
        img = Image.new("RGB", (900, 260), color=(255, 255, 255))
        draw = ImageDraw.Draw(img)
        font = ImageFont.load_default(size=32) if hasattr(ImageFont, "load_default") else None
        try:
            draw.text((40, 80), "NOVA SCANNED DOCUMENT TEST 2026", fill=(0, 0, 0), font=font)
            draw.text((40, 140), "SECRET CODE: ALPHA99", fill=(0, 0, 0), font=font)
        except TypeError:
            draw.text((40, 80), "NOVA SCANNED DOCUMENT TEST 2026", fill=(0, 0, 0))
            draw.text((40, 140), "SECRET CODE: ALPHA99", fill=(0, 0, 0))

        img_buf = io.BytesIO()
        img.save(img_buf, format="PNG")

        doc = fitz.open()
        page = doc.new_page(width=900, height=260)
        page.insert_image(fitz.Rect(0, 0, 900, 260), stream=img_buf.getvalue())
        pdf_bytes = doc.tobytes()
        doc.close()

        result = self.doc_processor.process_bytes("scanned.pdf", pdf_bytes)
        self.assertTrue(result.success, result.error)
        self.assertTrue(result.ocr_used)
        self.assertEqual(result.ocr_pages, [1])
        self.assertIn("NOVA", result.text.upper())

    def test_docx_and_txt_extraction(self) -> None:
        docx_doc = DocxDocument()
        docx_doc.add_paragraph("Nova AI supports Word document parsing.")
        table = docx_doc.add_table(rows=1, cols=2)
        table.cell(0, 0).text = "Module"
        table.cell(0, 1).text = "NLPProcessor"
        buf = io.BytesIO()
        docx_doc.save(buf)

        docx_res = self.doc_processor.process_bytes("notes.docx", buf.getvalue())
        self.assertTrue(docx_res.success, docx_res.error)
        self.assertIn("Word document parsing", docx_res.text)
        self.assertIn("NLPProcessor", docx_res.text)

        txt_res = self.doc_processor.process_bytes("sample.txt", b"Plain text study notes for Task 6.")
        self.assertTrue(txt_res.success, txt_res.error)
        self.assertIn("Task 6", txt_res.text)

    def test_invalid_file_rejection(self) -> None:
        bad_ext = self.doc_processor.process_bytes("malware.exe", b"MZ1234")
        self.assertFalse(bad_ext.success)
        self.assertIn("Unsupported file type", bad_ext.error or "")

        empty_txt = self.doc_processor.process_bytes("empty.txt", b"")
        self.assertFalse(empty_txt.success)
        self.assertIn("empty", (empty_txt.error or "").lower())

    def test_rag_isolation_and_endpoints(self) -> None:
        # Upload large TXT for user A in session 1
        long_text = (
            "Section 1: Photosynthesis converts sunlight into chemical energy in plants.\n\n" * 15
            + "Section 2: The capital of France is Paris and the Eiffel Tower is located there.\n\n" * 15
            + "Section 3: Neural networks learn weights via backpropagation and gradient descent.\n\n" * 15
        )
        res_upload = self.client.post(
            "/documents/upload",
            data={
                "user_id": "alice@gmail.com",
                "session_id": "session-1",
                "file": (io.BytesIO(long_text.encode("utf-8")), "science.txt"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(res_upload.status_code, 200)
        upload_json = res_upload.get_json()
        self.assertEqual(upload_json["status"], "success")
        self.assertGreater(upload_json["document"]["chunk_count"], 1)

        # Query for user A session 1 -> finds backpropagation chunk
        res_query = self.client.post(
            "/documents/query",
            json={
                "user_id": "alice@gmail.com",
                "session_id": "session-1",
                "query": "How do neural networks learn weights?",
                "intent": "document_qa",
            },
        )
        q_json = res_query.get_json()
        self.assertTrue(q_json["has_document"])
        self.assertIn("backpropagation", q_json["context"])

        # Isolation: user B in session 1 must NOT see Alice's document
        res_other = self.client.post(
            "/documents/query",
            json={
                "user_id": "bob@gmail.com",
                "session_id": "session-1",
                "query": "How do neural networks learn weights?",
            },
        )
        self.assertFalse(res_other.get_json()["has_document"])

        # Delete user A session 1 document
        res_del = self.client.post(
            "/documents/delete",
            json={"user_id": "alice@gmail.com", "session_id": "session-1"},
        )
        self.assertTrue(res_del.get_json()["deleted"])

    def test_lemmatization_wordnet_cases(self) -> None:
        self.assertTrue(self.nlp.is_wordnet_ready)
        self.assertEqual(self.nlp.lemmatize_word("running"), "run")
        self.assertEqual(self.nlp.lemmatize_word("studies"), "study")
        self.assertEqual(self.nlp.lemmatize_word("playing"), "play")

        res = self.client.post(
            "/nlp/analyze",
            json={"text": "Running daily studies helps when playing sports."},
        )
        self.assertEqual(res.status_code, 200)
        analysis = res.get_json()["analysis"]
        self.assertEqual(analysis["lemmatization_mode"], "wordnet")
        self.assertIn("Running", analysis["tokens"])
        self.assertIn("running", analysis["normalized_tokens"])
        self.assertIn("run", analysis["lemmas"])
        self.assertIn("study", analysis["lemmas"])
        self.assertIn("play", analysis["lemmas"])
        self.assertIn("studi", analysis["stems"])
        self.assertIn("play", analysis["stems"])

    def test_multiple_sentences_and_empty_input(self) -> None:
        multi = self.nlp.analyze("Students were running in the park. Their studies improved after playing chess!")
        self.assertEqual(multi["sentence_count"], 2)
        self.assertIn("student", multi["lemmas"])
        self.assertIn("run", multi["lemmas"])
        self.assertIn("study", multi["lemmas"])
        self.assertIn("play", multi["lemmas"])
        self.assertTrue(len(multi["stems"]) > 0)

        empty_res = self.nlp.analyze("   ")
        self.assertEqual(empty_res["sentence_count"], 0)
        self.assertEqual(empty_res["token_count"], 0)
        self.assertEqual(empty_res["tokens"], [])
        self.assertEqual(empty_res["normalized_tokens"], [])
        self.assertEqual(empty_res["lemmas"], [])
        self.assertEqual(empty_res["stems"], [])

        api_empty = self.client.post("/nlp/analyze", json={"text": "   "})
        self.assertEqual(api_empty.status_code, 400)

    def test_missing_wordnet_corpus_fallback(self) -> None:
        fallback_nlp = NLPProcessor(auto_download=False, enable_wordnet=False)
        self.assertFalse(fallback_nlp.is_wordnet_ready)
        res = fallback_nlp.analyze("Running studies and playing music.")
        self.assertEqual(res["lemmatization_mode"], "porter_fallback")
        self.assertEqual(res["lemmas"], res["stems"])
        self.assertIn("run", res["lemmas"])
        self.assertIn("studi", res["lemmas"])
        self.assertIn("play", res["lemmas"])

        # Also simulate runtime LookupError during lemmatize
        class BrokenLemmatizer:
            def lemmatize(self, *args, **kwargs):
                raise LookupError("Resource wordnet not found")

        runtime_nlp = NLPProcessor(auto_download=False, enable_wordnet=True)
        runtime_nlp._lemmatizer = BrokenLemmatizer()  # type: ignore[assignment]
        self.assertEqual(runtime_nlp.lemmatize_word("studies"), "studi")
        self.assertFalse(runtime_nlp.is_wordnet_ready)

    def test_rag_normalization_with_inflected_query(self) -> None:
        filler = "Unrelated background paragraph about geology and rocks.\n\n" * 18
        target = "Target Research Section: Engineers were optimizing neural architectures while running benchmark studies.\n\n"
        large_doc = filler + target + filler

        res_upload = self.client.post(
            "/documents/upload",
            data={
                "user_id": "rag_user@gmail.com",
                "session_id": "rag-norm-1",
                "file": (io.BytesIO(large_doc.encode("utf-8")), "research.txt"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(res_upload.status_code, 200)

        res_query = self.client.post(
            "/documents/query",
            json={
                "user_id": "rag_user@gmail.com",
                "session_id": "rag-norm-1",
                "query": "Which section discusses study benchmarks and run optimizations?",
                "intent": "document_qa",
            },
        )
        q_json = res_query.get_json()
        self.assertTrue(q_json["has_document"])
        self.assertIn("Target Research Section", q_json["context"])

    def test_printed_scanned_pdf_skips_gemini_when_confidence_high(self) -> None:
        # Render crisp printed text -> RapidOCR confidence should be >= 0.72 and NOT call Gemini
        img = Image.new("RGB", (900, 260), color=(255, 255, 255))
        draw = ImageDraw.Draw(img)
        font = ImageFont.load_default(size=32) if hasattr(ImageFont, "load_default") else None
        try:
            draw.text((40, 80), "PRINTED DOCUMENT TEST 2026", fill=(0, 0, 0), font=font)
            draw.text((40, 140), "YACC GENERATES A PARSER", fill=(0, 0, 0), font=font)
        except TypeError:
            draw.text((40, 80), "PRINTED DOCUMENT TEST 2026", fill=(0, 0, 0))
            draw.text((40, 140), "YACC GENERATES A PARSER", fill=(0, 0, 0))

        img_buf = io.BytesIO()
        img.save(img_buf, format="PNG")
        doc = fitz.open()
        page = doc.new_page(width=900, height=260)
        page.insert_image(fitz.Rect(0, 0, 900, 260), stream=img_buf.getvalue())
        pdf_bytes = doc.tobytes()
        doc.close()

        class MustNotCallVision(GeminiVisionOCR):
            def __init__(self):
                super().__init__(api_key="dummy-key")
                self.called = False

            def extract_text_from_image_bytes(self, image_bytes: bytes, mime_type: str = "image/png") -> VisionOCRResult:
                self.called = True
                raise AssertionError("Gemini Vision must NOT be called when RapidOCR confidence >= threshold")

        vision_spy = MustNotCallVision()
        dp = DocumentProcessor(ocr_processor=OCRProcessor(confidence_threshold=0.72, vision_ocr=vision_spy))
        res = dp.process_bytes("printed_scan.pdf", pdf_bytes)
        self.assertTrue(res.success, res.error)
        self.assertTrue(res.ocr_used)
        self.assertIsNotNone(res.ocr_confidence)
        self.assertGreaterEqual(res.ocr_confidence or 0.0, 0.72)
        self.assertFalse(res.ocr_fallback_triggered)
        self.assertFalse(res.ocr_fallback_used)
        self.assertEqual(res.ocr_engine, "rapidocr")
        self.assertFalse(vision_spy.called)

    def test_low_confidence_handwritten_pdf_triggers_gemini_fallback_and_rag(self) -> None:
        # Use user's actual handwritten one1.pdf if present, otherwise a synthetic faint blurry image
        one1_path = Path(r"C:\Users\Dell\Downloads\one1.pdf")
        if one1_path.exists():
            pdf_bytes = one1_path.read_bytes()
        else:
            img = Image.new("RGB", (600, 180), color=(240, 240, 240))
            img_buf = io.BytesIO()
            img.save(img_buf, format="PNG")
            doc = fitz.open()
            p = doc.new_page(width=600, height=180)
            p.insert_image(fitz.Rect(0, 0, 600, 180), stream=img_buf.getvalue())
            pdf_bytes = doc.tobytes()
            doc.close()

        class MockGeminiVision(GeminiVisionOCR):
            def __init__(self):
                super().__init__(api_key="AIzaMockSecretKeyForTest1234567890")
                self.calls = 0

            def extract_text_from_image_bytes(self, image_bytes: bytes, mime_type: str = "image/png") -> VisionOCRResult:
                self.calls += 1
                return VisionOCRResult(
                    success=True,
                    model=self.model,
                    text=(
                        "Compiler Construction Challenges\n"
                        "- LEX automatically generates a Lexical Analyzer.\n"
                        "- YACC automatically generates a Parser.\n"
                        "- Without LEX and YACC, lexical analysis and parsing must be performed manually."
                    ),
                )

        vision_mock = MockGeminiVision()
        dp = DocumentProcessor(ocr_processor=OCRProcessor(confidence_threshold=0.72, vision_ocr=vision_mock))
        res = dp.process_bytes("one1.pdf", pdf_bytes)

        self.assertTrue(res.success, res.error)
        self.assertTrue(res.ocr_used)
        self.assertTrue(res.ocr_fallback_triggered)
        self.assertTrue(res.ocr_fallback_used)
        self.assertEqual(res.ocr_engine, "gemini_vision")
        self.assertLess(res.ocr_confidence or 0.0, 0.72)
        self.assertEqual(vision_mock.calls, 1)
        self.assertIn("YACC automatically generates a Parser.", res.text)
        self.assertIn("LEX automatically generates a Lexical Analyzer.", res.text)

        # Verify RAG retrieves YACC chunk cleanly
        rag = RAGEngine(Path(self.temp_dir.name) / "ocr_rag_test")
        rag.store_document("u1", "s_ocr", "one1.pdf", "pdf", res.text, res.page_count, res.ocr_used, res.ocr_pages)
        ctx = rag.retrieve_context("u1", "s_ocr", "What is YACC?", intent="document_qa")
        self.assertTrue(ctx["has_document"])
        self.assertIn("YACC automatically generates a Parser.", ctx["context"])

    def test_gemini_vision_error_and_missing_key_handling(self) -> None:
        # 1. Missing API key
        no_key_client = GeminiVisionOCR(api_key="", env_path=Path(self.temp_dir.name) / "nonexistent.env")
        self.assertFalse(no_key_client.is_configured)
        missing_res = no_key_client.extract_text_from_image_bytes(b"PNGDATA")
        self.assertFalse(missing_res.success)
        self.assertIn("GEMINI_API_KEY", missing_res.error or "")

        # 2. HTTP 429 rate limit & key redaction check
        secret = "AIzaSyTestSecretKeyNeverExpose999999"
        client = GeminiVisionOCR(api_key=secret, timeout_seconds=5)
        http_429 = urllib.error.HTTPError(
            url="https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
            code=429,
            msg="Too Many Requests",
            hdrs=None,  # type: ignore[arg-type]
            fp=io.BytesIO(b'{"error":{"message":"Quota exceeded"}}'),
        )
        with patch("urllib.request.urlopen", side_effect=http_429):
            rate_res = client.extract_text_from_image_bytes(b"PNGDATA")
            self.assertFalse(rate_res.success)
            self.assertEqual(rate_res.status_code, 429)
            self.assertIn("429", rate_res.error or "")
            self.assertNotIn(secret, rate_res.error or "")

        # 3. Network timeout
        with patch("urllib.request.urlopen", side_effect=TimeoutError("timed out")):
            to_res = client.extract_text_from_image_bytes(b"PNGDATA")
            self.assertFalse(to_res.success)
            self.assertIn("timed out", (to_res.error or "").lower())

        # 4. DocumentProcessor preserves RapidOCR text safely when Gemini fails on low-confidence page
        one1_path = Path(r"C:\Users\Dell\Downloads\one1.pdf")
        if one1_path.exists():
            dp_missing_key = DocumentProcessor(
                ocr_processor=OCRProcessor(confidence_threshold=0.72, vision_ocr=no_key_client)
            )
            res = dp_missing_key.process_bytes("one1.pdf", one1_path.read_bytes())
            self.assertTrue(res.success)
            self.assertTrue(res.ocr_fallback_triggered)
            self.assertFalse(res.ocr_fallback_used)
            self.assertEqual(res.ocr_engine, "rapidocr")
            self.assertTrue(len(res.ocr_warnings or []) > 0)
            self.assertIn("GEMINI_API_KEY", (res.ocr_warnings or [""])[0])


if __name__ == "__main__":
    unittest.main()
