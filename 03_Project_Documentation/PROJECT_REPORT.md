# Nova AI Assistant — Internship Project Report

**Author:** Sarvaiya Urmila B.  
**Project Name:** Nova AI Assistant  
**Target Role / Evaluation:** AI / Full-Stack Internship — Task 6 (Advanced AI Chatbot Application)

---

## 1. Project Overview

**Nova AI Assistant** is a full-stack, multi-turn conversational AI chatbot and document-intelligence application. It combines a cross-platform **Expo / React Native (TypeScript)** frontend, an **Object-Oriented PHP / Laravel** backend API, and a dedicated **Python NLP, Document Extraction, OCR & RAG** microservice powered by **NLTK**, **PyMuPDF**, **python-docx**, **RapidOCR**, and **NumPy**, integrated with the **Groq Cloud LLM API** (`openai/gpt-oss-120b`, `qwen/qwen3.6-27b`, `openai/gpt-oss-20b`, `groq/compound`) and optional **Gemini Vision OCR** fallback.

---

## 2. Problem Statement

Conventional basic chatbots suffer from four common limitations:
1. They treat every user prompt independently without preserving multi-turn conversational context.
2. They lack structured Natural Language Processing (tokenization, stop-word filtering, lemmatization/stemming, intent detection, and keyword extraction).
3. They cannot read, OCR, chunk, or answer grounded questions from user-uploaded PDF, DOCX, and TXT documents without hallucinating facts.
4. They mix UI logic, API secrets, and business rules in monolithic scripts without validation, timeouts, or error recovery.

Nova AI Assistant addresses these gaps through a decoupled, OOP-driven three-tier architecture.

---

## 3. Objectives

1. Build an interactive, responsive chat interface with dark/light themes, timestamps, loading/typing indicators, copy/regenerate/edit/clear controls, and session management.
2. Maintain conversational flow across multi-turn dialogues and contextual follow-up questions.
3. Implement real, working NLP techniques in Python using **NLTK** (normalization, tokenization, stop-word removal, lemmatization, stemming, keyword extraction, language/question classification, and intent detection).
4. Support document upload and grounded Question Answering across **PDF** (including multi-page and scanned PDFs via OCR), **DOCX**, and **TXT**, with TF-IDF chunk retrieval and strict per-user/per-session isolation.
5. Enforce strong security, validation, timeouts, OOP separation of concerns, and reliable error handling.

---

## 4. Technology Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Frontend (`chatbot-ui`, `chatbot-frontend`)** | Expo (`~57`), React Native (`0.86`), React (`19`), TypeScript, Expo Router, `NovaApiClient`, custom `MarkdownRenderer`, Web Speech API |
| **Backend (`chatbot-backend`)** | PHP (`8.2+`), Laravel (`12`), Laravel Sanctum, SQLite, OOP `App\Services\*`, cURL |
| **NLP, OCR & RAG (`chatbot-nlp-service`)** | Python (`3.13`), Flask, **NLTK** (`punkt`, `punkt_tab`, `stopwords`, `wordnet`, `omw-1.4`), **PyMuPDF** (`pymupdf`), **python-docx**, **RapidOCR** (`rapidocr-onnxruntime`), **NumPy**, **Pillow**, optional **Gemini Vision REST API** |
| **AI Inference** | Groq OpenAI-compatible Chat Completions API (`GROQ_API_KEY` stored in backend `.env`) |

---

## 5. System Architecture

```text
+-----------------------------------+
|   Expo / React Native Frontend    |
|  (chatbot-ui / chatbot-frontend)  |
|  - NovaApiClient (timeouts/fetch) |
|  - AI Mode Chips & Doc Banner     |
+-----------------+-----------------+
                  | HTTP/JSON & Multipart (Port 8000)
                  v
+-----------------------------------+
|     PHP / Laravel OOP Backend     |
|  (chatbot-backend: server.php or  |
|   php artisan serve)              |
|  - ChatManager, PromptBuilder     |
|  - GroqAIClient, ChatLogger       |
|  - NLPClient, DocumentService     |
+--------+-----------------+--------+
         |                 |
         | HTTP (5001)     | HTTPS (GROQ_API_KEY)
         v                 v
+------------------+   +--------------------+
| Python NLP, OCR  |   |   Groq Cloud API   |
| & RAG Service    |   |  (GPT-OSS / Qwen / |
| (app.py)         |   |   Compound AI)     |
| - NLPProcessor   |   +--------------------+
| - DocumentProc.  |
| - OCRProcessor   |---> Optional Gemini Vision
| - RAGEngine      |     (low-confidence OCR)
+------------------+
```

---

## 6. Five Task Workflow Steps

1. **Design Conversation Flow**:
   - Sessions (`ChatSession`) track messages and active documents per user (`nova_ai_chat_sessions_user_<email>` in web `localStorage`).
   - Up to 8 recent turns (`history`) are forwarded on each request so `PromptBuilder::buildMessages()` preserves conversational memory for follow-up queries.
2. **Process User Input**:
   - Client and server validate against empty/whitespace strings, oversized messages (`> 16,000` chars), malformed JSON payloads, and duplicate in-flight submissions (`loading || uploadingDoc` lock).
   - File uploads validate `.pdf`, `.docx`, `.txt`, non-zero size, `≤ 15 MB`, and magic-byte signatures (`%PDF`, `PK`).
3. **Generate Appropriate Responses**:
   - `ChatManager` orchestrates NLP analysis, document RAG retrieval, mode-specific prompt construction (`PromptBuilder`), and `GroqAIClient` inference, stripping `<think>...</think>` blocks and surfacing clean JSON errors or HTTP 429 rate-limit messages.
4. **Implement Basic NLP Techniques**:
   - `NLPProcessor` (`chatbot-nlp-service/nlp_processor.py`) implements real NLTK preprocessing, tokenization, stop-word removal, `WordNetLemmatizer` lemmatization with `PorterStemmer` fallback, keyword extraction, language/question identification, and intent detection.
5. **Enhance Chatbot Performance**:
   - Request timeouts (5s health, 45s chat, 90s document/OCR upload), UTF-8-safe history truncation (`mb_substr` + `JSON_INVALID_UTF8_SUBSTITUTE`), overlapping chunking (~900 chars) with TF-IDF top-K retrieval, and local NLTK corpora eliminate redundant token overhead and blocking calls.

---

## 7. Basic NLP Techniques (`NLPProcessor`)

- **Text Normalization**: Unicode `NFC`, smart quote/dash standardization, and whitespace normalization.
- **Tokenization**: `nltk.tokenize.sent_tokenize` & `word_tokenize` (with regex fallback).
- **Stop-word Removal**: `nltk.corpus.stopwords.words('english')` + punctuation and single-character filtering.
- **Lemmatization & Stemming**: `WordNetLemmatizer` (noun → verb → adjective resolution, e.g., `running → run`, `studies → study`, `playing → play`) with automatic `PorterStemmer` fallback if WordNet is unavailable.
- **Keyword Extraction**: Frequency- and length-weighted unigrams + adjacent bigrams.
- **Language & Question Identification**: Unicode script range detection and WH/Yes-No/imperative classification.
- **Intent Detection**: Word-boundary pattern classifier (`greeting`, `summarize`, `explain_simple`, `important_qa`, `exam_answer`, `rewrite`, `translate`, `examples`, `coding`, `document_qa`, `question`, `general`).

---

## 8. Features and Functionality

- **Core AI Chat**: Multi-model switcher, timestamps, typing indicator, Stop button, Copy (`✓ Copied`), Regenerate (`🔄`), inline Edit & Resubmit, and Clear Chat (`🧹`).
- **9 AI Quick Modes**: General AI, Doc Q&A, Explain Simply, Summarize, Important Q&A, Exam Answer, Rewrite, Translate, and Examples.
- **Document Intelligence**: Multi-page PDF (`PyMuPDF`), scanned PDF OCR (`RapidOCR` with confidence tracking + optional `GeminiVisionOCR` fallback for `confidence < 0.72`), DOCX paragraphs/tables (`python-docx`), TXT, TF-IDF RAG retrieval, and strict grounding (`"This information is not available in the uploaded document."`).
- **Additional Features**: User Authentication (Google / Email login/register with SQLite), Daily English tab (Grammar Check, 3D AI Voice Tutor, Mini Translator), AI Image Generator, Dark/Light themes, and Export (PDF, DOCX, PPT, TXT).

---

## 9. Testing and Results

Full observed results are documented in `04_Testing_Results/TEST_REPORT.md`:
- **Python Unit & Integration Tests**: 14/14 passed (`unittest`).
- **PHP OOP Service Unit Tests**: 7/7 passed (`run_nova_tests.php`).
- **TypeScript Type Check**: 0 errors (`npx tsc --noEmit`).
- **Live End-to-End API Suite**: All checks passed with live Groq AI inference, PDF/DOCX/TXT upload, RapidOCR scanned PDF, user isolation, and error validation.

---

## 10. Limitations

1. **Mobile/Native Persistence**: Chat sessions currently persist in `window.localStorage` on web; native Android/iOS `AsyncStorage` persistence and server-side SQLite chat history tables are not yet implemented.
2. **Handwritten OCR Without Gemini Key**: `RapidOCR` targets printed text; cursive/handwritten scans with confidence `< 0.72` trigger `GeminiVisionOCR` fallback, which requires setting `GEMINI_API_KEY` in `chatbot-nlp-service/.env` to run live.
3. **Single Active Document per Session**: Uploading a new document in the same chat session replaces the active document for that session.
4. **ESLint Warnings**: Legacy UI code in `chatbot-ui/src/app/index.tsx` contains pre-existing ESLint rule warnings (`react-hooks/set-state-in-effect`, `react-hooks/purity`, `react/no-unescaped-entities`), though TypeScript compilation and Metro bundling succeed cleanly.

---

## 11. Future Scope

1. Server-side SQLite/PostgreSQL conversation & message persistence synced across web and mobile.
2. `AsyncStorage` integration for offline mobile session history.
3. Multi-document indexing per chat session and direct `.png`/`.jpg` OCR uploads.
4. Server-Sent Events (SSE) token streaming for real-time word-by-word responses.
5. Refactoring `chatbot-ui/src/app/index.tsx` into smaller feature sub-components and clearing legacy ESLint rules.

---

## 12. Conclusion

Nova AI Assistant successfully fulfills the Advanced AI Chatbot internship requirements by combining a modern Expo UI, an OOP PHP/Laravel backend, a real Python/NLTK/OCR/RAG microservice, strict input/file validation, and live Groq LLM integration—verified end-to-end with automated unit and HTTP integration tests.
