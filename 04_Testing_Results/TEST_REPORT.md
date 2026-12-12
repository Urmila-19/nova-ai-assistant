# Nova AI Assistant — Verified Testing & Quality Report

All results below were directly executed and observed against the final project codebase on **2026-12-12**.

---

## 1. Automated Test Suite Summary

| Suite | Command | Result |
| :--- | :--- | :--- |
| **Python NLP, OCR & RAG Unit Tests** | `python -m unittest discover -s "d:\ai chatbot\chatbot-nlp-service\tests" -v` | **14 / 14 Passed** (22.421s) |
| **PHP OOP Service Unit Tests** | `php "d:\ai chatbot\chatbot-backend\tests\run_nova_tests.php"` | **7 / 7 Passed** (0 Failed) |
| **Frontend TypeScript Check** | `npx tsc --noEmit` (in `chatbot-ui`) | **0 Errors** |
| **Live End-to-End HTTP Suite (with Groq AI)** | `$env:RUN_LIVE_AI="1"; python "d:\ai chatbot\chatbot-nlp-service\tests\e2e_task6_suite.py"` | **All Checks Passed** (21s) |

---

## 2. Detailed Feature & Requirement Test Coverage

### A. General Chatbot & Follow-Up Conversation Testing (`E2E Live AI`)
- **Greeting (`"hi"`) with >1,500-byte UTF-8 Emoji History**:
  - Verified `POST /api/chat` returns HTTP `200` (`status: "success"`) and a valid Nova greeting, confirming the UTF-8 `mb_substr` + `JSON_INVALID_UTF8_SUBSTITUTE` fix prevents Groq HTTP `400` unmarshal failures.
- **Two Distinct General Questions**:
  - `"What is HTTP?"` and `"What is photosynthesis in plants?"` returned HTTP `200` with distinct, relevant responses.
- **Contextual Follow-Up Question**:
  - Follow-up `"Give two examples of its status codes."` with prior HTTP Q&A in `history` returned HTTP `200` referencing HTTP status codes (`200` / `404`).

### B. NLP Processing Testing (`Python NLTK Unit Tests + Live /api/nlp/analyze`)
- **Tokenization, Stopword Removal, Keywords, Intent & Question Classification**:
  - `test_nlp_pipeline_english_question`: Verified `is_question=True`, `question_type="what"`, `language="english"`, stopwords filtered, keywords extracted, and `intent="question"`.
  - `test_nlp_greeting_and_intents`: Verified `greeting`, `summarize`, `explain_simple`, `important_qa`, `exam_answer`, `rewrite`, `translate`, and `examples`.
- **Lemmatization & Stemming**:
  - `test_lemmatization_wordnet_cases`: Verified `running → run`, `studies → study`, `playing → play` (`wordnet` mode) plus `PorterStemmer` `stems` output.
  - `test_multiple_sentences_and_empty_input`: Verified multi-sentence counting (`sentence_count=2`) and graceful handling of empty strings (`400` on `/nlp/analyze`).
  - `test_missing_wordnet_corpus_fallback`: Verified automatic fallback to `PorterStemmer` (`lemmatization_mode="porter_fallback"`) when WordNet is disabled or raises `LookupError`.

### C. Document Upload & Document-Based Q&A (`Unit Tests + E2E Live AI`)
- **Multi-Page PDF (`spec.pdf`)**: Uploaded & indexed (`page_count=2`); `mode="document_qa"` extracted exact launch code `NOVA-2026-ALPHA`.
- **DOCX (`syllabus.docx`)**: Uploaded & parsed paragraphs + tables (`file_type="docx"`).
- **TXT (`notes.txt`)**: Uploaded & parsed (`file_type="txt"`).
- **Important Q&A (`mode="important_qa"`)**: Generated relevant Q&A directly from uploaded PDF.
- **Missing Document Information Guard**: Asking `"What is the CEO salary in Antarctica mentioned in this document?"` returned `"This information is not available in the uploaded document."` (HTTP `200`).
- **User & Session Isolation**: Verified `other@gmail.com` cannot access `test@gmail.com`'s uploaded document, and `/api/documents/remove` cleanly deletes session documents.
- **RAG Inflected Query Normalization**: Verified `test_rag_normalization_with_inflected_query` retrieves target chunks across inflected word forms.

### D. OCR Testing (`RapidOCR + Confidence Tracking + Gemini Vision Fallback`)
- **Printed Scanned PDF**: `test_scanned_pdf_ocr_extraction` and `test_printed_scanned_pdf_skips_gemini_when_confidence_high` passed with `ocr_used=True`, `ocr_confidence >= 0.72`, `ocr_engine="rapidocr"`, and 0 Gemini Vision calls.
- **Handwritten Scanned PDF (`one1.pdf`)**: RapidOCR measured `avg_confidence = 0.5938` (`< 0.72`) and flagged `fallback_triggered=True`. Mocked Gemini Vision fallback passed full extraction + RAG `"What is YACC?"` retrieval (`test_low_confidence_handwritten_pdf_triggers_gemini_fallback_and_rag`).

### E. Error Handling & Input Validation (`PHP Unit Tests + E2E`)
- **Empty & Oversized Messages**: Empty `""` / `"   "` (with or without `history`) rejected with HTTP `400`; `> 16,000` chars rejected with HTTP `422`.
- **Malformed JSON Request Body**: Returns HTTP `400` with `"Malformed JSON request body..."`.
- **Invalid & Empty File Uploads**: `.exe` file rejected (`422 Unsupported file type`); 0-byte file rejected.
- **Missing API Keys & Provider Errors**: Tested missing `GROQ_API_KEY` (`GroqAIClient`), missing `GEMINI_API_KEY` (`GeminiVisionOCR`), mocked HTTP `429` rate limit, mocked `TimeoutError`, and PHP `NLPClient` fallback when Python service is unreachable.

---

## 3. Untested / Environment-Dependent Items (Reported Honestly)

- **Live Gemini Vision API Transcription**: `GEMINI_API_KEY` is intentionally not bundled in the repository; therefore, live Gemini Vision calls were not executed against Google's API (verified via mocked Gemini responses and live missing-key fallback handling).
- **Native Android / iOS Device Build**: Verified on Web (`npx tsc --noEmit` + Metro web bundling + HTTP endpoints); physical Android/iOS Expo Go runtime was not executed in this environment.
- **ESLint**: `npx eslint .` on `chatbot-ui` reports pre-existing React Compiler / hook/lint warnings in legacy sections of `src/app/index.tsx` and `src/hooks/use-color-scheme.web.ts`, though TypeScript and Metro bundling pass with 0 errors.
