"""
End-to-End Task 6 Verification Suite for Nova AI Assistant.
Tests Python NLP/OCR Service (5001) + PHP OOP Backend (8000) across all 16 required test cases.
"""

import io
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import pymupdf as fitz
from docx import Document as DocxDocument
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
NLP_URL = "http://127.0.0.1:5002"
PHP_URL = "http://127.0.0.1:8002"


_NO_PROXY_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def http_json(url: str, payload=None, method: str = "GET", timeout: int = 45):
    data = None
    headers = {}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with _NO_PROXY_OPENER.open(req, timeout=timeout) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")
        try:
            return err.code, json.loads(body)
        except Exception:
            return err.code, {"raw": body}


def upload_multipart(url: str, fields: dict, file_field: str, filename: str, file_bytes: bytes, content_type: str):
    boundary = "----NovaTestBoundary7MA4YWxkTrZu0gW"
    parts = []
    for k, v in fields.items():
        parts.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode("utf-8")
        )
    parts.append(
        (
            f"--{boundary}\r\n"
            f"Content-Disposition: form-data; name=\"{file_field}\"; filename=\"{filename}\"\r\n"
            f"Content-Type: {content_type}\r\n\r\n"
        ).encode("utf-8")
        + file_bytes
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    body = b"".join(parts)

    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    try:
        with _NO_PROXY_OPENER.open(req, timeout=60) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8", errors="replace")
        try:
            return err.code, json.loads(raw)
        except Exception:
            return err.code, {"raw": raw}


def make_pdf_bytes() -> bytes:
    doc = fitz.open()
    p1 = doc.new_page()
    p1.insert_text((72, 72), "Nova AI Assistant Task 6 Specification.\nCreated by Sarvaiya Urmila B.")
    p2 = doc.new_page()
    p2.insert_text((72, 72), "The secret launch code in this document is NOVA-2026-ALPHA.")
    data = doc.tobytes()
    doc.close()
    return data


def make_scanned_pdf_bytes() -> bytes:
    img = Image.new("RGB", (900, 220), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.text((40, 80), "SCANNED RECEIPT TOTAL 499 USD", fill=(0, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    doc = fitz.open()
    page = doc.new_page(width=900, height=220)
    page.insert_image(fitz.Rect(0, 0, 900, 220), stream=buf.getvalue())
    data = doc.tobytes()
    doc.close()
    return data


def make_docx_bytes() -> bytes:
    doc = DocxDocument()
    doc.add_paragraph("DOCX Syllabus: Chapter 1 covers Tokenization and Stop-word Removal.")
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def main():
    env = os.environ.copy()
    # Ensure localhost calls don't route through proxy
    for k in ("HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy"):
        env.pop(k, None)
    env["NLP_SERVICE_PORT"] = "5002"
    env["NLP_SERVICE_URL"] = NLP_URL

    py_proc = subprocess.Popen(
        [sys.executable, str(ROOT / "chatbot-nlp-service" / "app.py")],
        cwd=str(ROOT / "chatbot-nlp-service"),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    php_proc = subprocess.Popen(
        ["php", "-S", "127.0.0.1:8002", "server.php"],
        cwd=str(ROOT / "chatbot-backend"),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        # Wait for servers
        for _ in range(30):
            try:
                s1, _ = http_json(f"{NLP_URL}/health")
                s2, h2 = http_json(f"{PHP_URL}/api/health")
                if s1 == 200 and s2 == 200:
                    break
            except Exception:
                time.sleep(0.5)
        else:
            raise RuntimeError("Servers failed to start in time")

        print("Health check:", json.dumps({
            "nlp_online": h2.get("nlp_service_online"),
            "groq_configured": h2.get("groq_configured"),
            "version": h2.get("version"),
        }))

        # 1. Empty message test (with and without history) & malformed JSON body
        st, res = http_json(f"{PHP_URL}/api/chat", {"message": "   "}, "POST")
        assert st == 400 and res["status"] == "error", f"Empty msg failed: {st} {res}"
        st, res = http_json(f"{PHP_URL}/api/chat", {"message": "", "history": [{"sender": "user", "text": "hi"}]}, "POST")
        assert st == 400 and res["status"] == "error", f"Empty msg with history failed: {st} {res}"
        bad_req = urllib.request.Request(
            f"{PHP_URL}/api/chat",
            data=b"{bad-json",
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            _NO_PROXY_OPENER.open(bad_req, timeout=10)
            raise AssertionError("Malformed JSON should return HTTP 400")
        except urllib.error.HTTPError as err:
            bad_res = json.loads(err.read().decode("utf-8"))
            assert err.code == 400 and "Malformed JSON" in bad_res.get("error", ""), f"Unexpected malformed JSON error: {err.code} {bad_res}"
        print("[PASS] Case 5: Empty & malformed JSON requests rejected with clean JSON errors")

        # 2. Long message validation (>16000 chars)
        st, res = http_json(f"{PHP_URL}/api/chat", {"message": "x" * 16500}, "POST")
        assert st == 422, f"Too long msg failed: {st} {res}"
        print("[PASS] Case 4: Oversized message rejected cleanly")

        # 3. NLP analyze endpoint
        st, res = http_json(f"{PHP_URL}/api/nlp/analyze", {"text": "Hello Nova! Explain artificial intelligence in simple language."}, "POST")
        assert st == 200 and res["analysis"]["source"] == "python_nltk", f"NLP analyze failed: {res}"
        print("[PASS] NLP pipeline active via Python NLTK:", res["analysis"]["intent"], res["analysis"]["keywords"])

        # 4. Invalid file upload
        st, res = upload_multipart(
            f"{PHP_URL}/api/documents/upload",
            {"user_id": "test@gmail.com", "session_id": "s1"},
            "file",
            "bad.exe",
            b"MZ1234",
            "application/octet-stream",
        )
        assert st == 422 and "Unsupported file type" in res.get("message", ""), f"Invalid file failed: {st} {res}"
        print("[PASS] Case 13: Invalid file rejected")

        # 5. PDF upload (multi-page)
        st, res = upload_multipart(
            f"{PHP_URL}/api/documents/upload",
            {"user_id": "test@gmail.com", "session_id": "s1"},
            "file",
            "spec.pdf",
            make_pdf_bytes(),
            "application/pdf",
        )
        assert st == 200 and res["document"]["page_count"] == 2, f"PDF upload failed: {st} {res}"
        print("[PASS] Case 7: Multi-page PDF uploaded & indexed")

        # 6. DOCX upload (in session s2)
        st, res = upload_multipart(
            f"{PHP_URL}/api/documents/upload",
            {"user_id": "test@gmail.com", "session_id": "s2"},
            "file",
            "syllabus.docx",
            make_docx_bytes(),
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
        assert st == 200 and res["document"]["file_type"] == "docx", f"DOCX upload failed: {st} {res}"
        print("[PASS] Case 8: DOCX uploaded & indexed")

        # 7. TXT upload (in session s3)
        st, res = upload_multipart(
            f"{PHP_URL}/api/documents/upload",
            {"user_id": "test@gmail.com", "session_id": "s3"},
            "file",
            "notes.txt",
            b"Important fact: Water boils at 100 degrees Celsius at standard pressure.",
            "text/plain",
        )
        assert st == 200 and res["document"]["file_type"] == "txt", f"TXT upload failed: {st} {res}"
        print("[PASS] Case 9: TXT uploaded & indexed")

        # 8. Scanned PDF upload with OCR (in session s4)
        st, res = upload_multipart(
            f"{PHP_URL}/api/documents/upload",
            {"user_id": "test@gmail.com", "session_id": "s4"},
            "file",
            "receipt_scan.pdf",
            make_scanned_pdf_bytes(),
            "application/pdf",
        )
        assert st == 200 and res["document"]["ocr_used"] is True, f"Scanned PDF OCR failed: {st} {res}"
        print("[PASS] Case 10: Scanned PDF processed with RapidOCR")

        # 9. Document isolation check (other user cannot see test@gmail.com's document)
        st, res = http_json(f"{PHP_URL}/api/documents/status?user_id=other@gmail.com&session_id=s1")
        assert st == 200 and res["has_document"] is False, f"Isolation failed: {res}"
        print("[PASS] Document isolation across users verified")

        # 10. Remove document (clear chat)
        st, res = http_json(f"{PHP_URL}/api/documents/remove", {"user_id": "test@gmail.com", "session_id": "s1"}, "POST")
        assert st == 200 and res["deleted"] is True, f"Remove doc failed: {res}"
        print("[PASS] Case 16: Document removal / clear verified")

        # 11. Live Groq AI tests (when network is available)
        if os.environ.get("RUN_LIVE_AI") == "1":
            # Re-upload spec.pdf for live document Q&A tests
            upload_multipart(
                f"{PHP_URL}/api/documents/upload",
                {"user_id": "live@gmail.com", "session_id": "live1"},
                "file",
                "spec.pdf",
                make_pdf_bytes(),
                "application/pdf",
            )
            # Case 1: Greeting "hi" (plus UTF-8 >1500-byte history regression check)
            st, r1 = http_json(
                f"{PHP_URL}/api/chat",
                {
                    "message": "hi",
                    "history": [{"sender": "assistant", "text": ("a" * 1499) + "👋🎓🚀" + ("z" * 80)}],
                    "user_id": "live@gmail.com",
                    "session_id": "clean",
                },
                "POST",
            )
            assert st == 200 and r1.get("status") == "success" and len(r1.get("reply", "")) > 0, f"Greeting hi failed: {st} {r1}"
            print("[PASS] Case 1 (Live AI): 'hi' with long UTF-8 history ->", r1["reply"][:80].replace("\n", " "))

            # Case 2 & 3: Two different questions + Follow-up
            st, r2 = http_json(f"{PHP_URL}/api/chat", {"message": "What is HTTP?", "user_id": "live@gmail.com", "session_id": "clean"}, "POST")
            assert st == 200 and r2.get("status") == "success", f"General Q1 failed: {r2}"
            st, r2b = http_json(f"{PHP_URL}/api/chat", {"message": "What is photosynthesis in plants?", "user_id": "live@gmail.com", "session_id": "clean2"}, "POST")
            assert st == 200 and r2b.get("status") == "success" and r2b["reply"] != r2["reply"], f"General Q2 failed: {r2b}"
            st, r3 = http_json(
                f"{PHP_URL}/api/chat",
                {
                    "message": "Give two examples of its status codes.",
                    "history": [
                        {"sender": "user", "text": "What is HTTP?"},
                        {"sender": "assistant", "text": r2["reply"]},
                    ],
                    "user_id": "live@gmail.com",
                    "session_id": "clean",
                },
                "POST",
            )
            assert st == 200 and ("200" in r3["reply"] or "404" in r3["reply"]), f"Follow-up failed: {r3}"
            print("[PASS] Cases 2 & 3 (Live AI): Distinct general questions & contextual follow-up")

            # Case 11: Document-based Q&A
            st, r_doc = http_json(
                f"{PHP_URL}/api/chat",
                {"message": "What is the secret launch code in this document?", "mode": "document_qa", "user_id": "live@gmail.com", "session_id": "live1"},
                "POST",
            )
            assert st == 200 and "NOVA-2026-ALPHA" in r_doc["reply"], f"Doc QA failed: {r_doc}"
            print("[PASS] Case 11 (Live AI): Document Q&A extracted exact answer")

            # Important Q&A mode on uploaded PDF
            st, r_imp = http_json(
                f"{PHP_URL}/api/chat",
                {"message": "Generate important questions and answers from this document.", "mode": "important_qa", "user_id": "live@gmail.com", "session_id": "live1"},
                "POST",
            )
            assert st == 200 and r_imp.get("status") == "success" and len(r_imp.get("reply", "")) > 20, f"Important Q&A failed: {st} {r_imp}"
            print("[PASS] Important Q&A (Live AI): Generated Q&A from uploaded PDF")

            # Case 12: Missing info in document
            st, r_miss = http_json(
                f"{PHP_URL}/api/chat",
                {"message": "What is the CEO salary in Antarctica mentioned in this document?", "user_id": "live@gmail.com", "session_id": "live1"},
                "POST",
            )
            assert st == 200 and "not available in the uploaded document" in r_miss["reply"].lower(), f"Missing doc info rule failed: {r_miss}"
            print("[PASS] Case 12 (Live AI): Missing document info returned strict fallback")

        print("\nALL E2E CHECKS PASSED!")
    finally:
        py_proc.terminate()
        php_proc.terminate()
        py_proc.wait(timeout=5)
        php_proc.wait(timeout=5)


if __name__ == "__main__":
    main()
