# 🤖 Nova AI Assistant — Advanced AI Chatbot Application (Task 6)

Created by **Sarvaiya Urmila B.**  
© 2026 Sarvaiya Urmila B. All rights reserved.

---

## 📖 Project Introduction

**Nova AI Assistant** is a full-stack, multi-turn conversational AI chatbot and document-intelligence platform built with an **Expo / React Native (TypeScript)** frontend, an **Object-Oriented PHP backend**, and a dedicated **Python NLP, Document Extraction & RAG microservice** powered by **NLTK, PyMuPDF, python-docx, and NumPy**. It integrates with the **Groq Cloud LLM API** to provide conversational responses, document text extraction, and context-aware question answering.

---

## 🎯 Project Objectives

1. Deliver a responsive, context-aware conversational AI assistant that preserves multi-turn dialogue history and supports follow-up questions.
2. Implement real Natural Language Processing (NLP) preprocessing, tokenization, stop-word removal, lemmatization/stemming, keyword extraction, language/question identification, and intent detection using Python and NLTK.
3. Support end-to-end **Document Upload & Question Answering** for **PDF** (multi-page selectable text extraction), **DOCX** (paragraphs and tables), and **TXT** with strict per-user and per-session isolation and TF-IDF RAG chunk retrieval.
4. Provide specialized academic and productivity AI modes: General AI, Document Q&A, Explain Simply, Summarize, Important Q&A, Exam-Oriented Answers, Rewrite & Improve, Translate, and Practical Examples.
5. Maintain clean Object-Oriented Programming (OOP) architecture across Python, PHP/Laravel, and TypeScript, along with robust validation, timeouts, error logging, and API key protection.

---

## 🛠️ Technologies Used

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Frontend** | Expo (`~57`), React Native (`0.86`), React (`19`), TypeScript, Expo Router, Web Speech API (STT/TTS), custom `MarkdownRenderer` |
| **Backend API** | PHP (`8.2+`), Laravel (`12`), Laravel Sanctum, SQLite (`database.sqlite`), OOP `App\Services\*`, cURL |
| **Python NLP / Document Processing / RAG** | Python (`3.13`), Flask, **NLTK** (`punkt`, `punkt_tab`, `stopwords`, `wordnet`, `omw-1.4`), **PyMuPDF** (`pymupdf`), **python-docx**, **NumPy** |
| **AI Inference** | Groq OpenAI-compatible Chat Completions API (`GROQ_API_KEY` stored securely in `chatbot-backend/.env`) |

---

## ✨ Key Features

- **Core Conversational AI**: Multi-turn context window (up to 8 recent turns), real-time loading/typing indicators, stop-generation button, message timestamps, empty/duplicate submission guards, and graceful network/API error handling.
- **Natural Language Processing (NLTK)**: Unicode/whitespace normalization, sentence & word tokenization, English stop-word filtering, TF/bigram keyword extraction, script/language detection, WH/Yes-No question classification, and intent detection.
- **Document Upload, Text Extraction & RAG Q&A (`+` button)**:
  - Upload **PDF**, **DOCX**, and **TXT** (validated for extension, non-empty content, and ≤ 15 MB size).
  - Multi-page PDF text extraction (`--- PAGE N ---`), DOCX paragraph and table extraction, and multi-encoding TXT parsing.
  - Overlapping chunking + **TF-IDF cosine similarity** retrieval for large documents.
  - Persistent active document banner per chat session supporting follow-up questions, **Replace**, **Remove**, **Summarize**, and **Q&A** actions.
  - Strict grounding rule: if requested information is absent from the uploaded document, Nova responds `"This information is not available in the uploaded document."`
  - Strict isolation by `(user_id, session_id)`.
- **Advanced AI Capabilities (Phase 4)**: General AI, Doc Q&A, Explain Simply, Summarize, Important Q&A, Exam-Oriented Answers, Rewrite & Improve, Translate, Generate Examples, plus existing Daily English (Grammar Check, 3D AI Voice Tutor, Mini Translator), AI Image Generator, and Export (PDF, DOCX, PPT, TXT).
- **Enhanced Chat UI**: Dark/Light themes, collapsible user-isolated chat history sidebar, AI Mode quick-action toolbar, Clear Chat button, Copy response (`✓ Copied`), Regenerate response (`🔄`), inline edit & resubmit, and NLP/Document grounding badges.

---

## 🏗️ System Architecture

```text
+-----------------------------------+
|   Expo / React Native Frontend    |
|  (chatbot-ui: Web / Android / iOS)|
|  - NovaApiClient (timeouts/CORS)  |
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
+-----------------------------------+   +--------------------+
| Python NLP, Document Processing   |   |   Groq Cloud API   |
| & RAG Service                     |   |  (GPT-OSS / Qwen / |
| (chatbot-nlp-service/app.py)      |   |   Compound AI)     |
| - NLPProcessor                    |   +--------------------+
| - DocumentProcessor               |
| - RAGEngine                       |
+-----------------------------------+
```

---

## 📁 Project Structure

```text
ai chatbot/
├── README.md
├── chatbot-nlp-service/                 # Python NLP, Document Processing & RAG Service
│   ├── app.py                           # OOP Flask service (port 5001)
│   ├── nlp_processor.py                 # NLPProcessor class (NLTK pipeline)
│   ├── document_processor.py            # DocumentProcessor class (PDF, DOCX, TXT)
│   ├── rag_engine.py                    # DocumentChunker & RAGEngine (TF-IDF + isolation)
│   ├── requirements.txt
│   ├── nltk_data/                       # Local NLTK corpora (punkt, punkt_tab, stopwords, wordnet)
│   └── tests/
│       ├── test_nlp_and_docs.py         # Python unit tests (NLP, PDF, DOCX, TXT, RAG)
│       └── e2e_task6_suite.py           # End-to-end HTTP integration suite
├── chatbot-backend/                     # Laravel / PHP OOP Backend
│   ├── server.php                       # Standalone PHP server (port 8000) sharing App\Services
│   ├── routes/api.php                   # Laravel API routes
│   ├── app/Http/Controllers/
│   │   ├── ChatbotController.php        # Delegates to OOP Services
│   │   └── AuthController.php           # Google / Email auth with SQLite
│   ├── app/Services/
│   │   ├── ChatManager.php              # Orchestrates validation -> NLP -> RAG -> AI
│   │   ├── PromptBuilder.php            # Builds mode & document-grounded prompts
│   │   ├── GroqAIClient.php             # Secure Groq API HTTP client + error/429 handling
│   │   ├── NLPClient.php                # Python NLP client + PHP fallback
│   │   ├── DocumentService.php          # File validation + Python RAG/extraction bridge
│   │   └── ChatLogger.php               # Redacted JSON event logging (nova_chat.log)
│   └── tests/
│       ├── Unit/NovaServicesTest.php    # PHP OOP service unit tests
│       └── run_nova_tests.php           # Direct PHP test runner
└── chatbot-ui/                          # Expo / React Native TypeScript Frontend
    └── src/
        ├── app/index.tsx                # Main Nova AI Assistant interface
        ├── components/MarkdownRenderer.tsx
        ├── services/novaApi.ts          # NovaApiClient with timeouts & validation
        └── types/chat.ts                # Shared TypeScript interfaces & AI_MODE_OPTIONS
```

---

## 🧠 NLP Techniques & OOP Implementation

### NLP Pipeline (`NLPProcessor`)
1. **Text Normalization**: Unicode NFC normalization, smart-quote/dash replacement, whitespace collapsing.
2. **Preprocessing**: Control-character stripping while preserving token boundaries.
3. **Tokenization**: `nltk.tokenize.sent_tokenize` & `nltk.tokenize.word_tokenize` (with regex fallback).
4. **Stop-word Removal**: `nltk.corpus.stopwords` (English) + punctuation filtering.
5. **Keyword Extraction**: Frequency + length-weighted unigrams and adjacent bigrams.
6. **Language & Question Identification**: Unicode script range detection (`english`, `hindi`, `gujarati`, etc.) + WH-word / Yes-No / imperative / statement detection.
7. **Intent Detection**: Word-boundary pattern & keyword classifier (`greeting`, `summarize`, `explain_simple`, `important_qa`, `exam_answer`, `rewrite`, `translate`, `examples`, `coding`, `document_qa`, `question`, `general`).

### Document Processing & RAG Workflow
1. Client (`NovaApiClient.validateDocumentFile`) and backend (`DocumentService::validateUpload`) validate extension (`.pdf`, `.docx`, `.txt`), non-empty bytes, and max size (`15 MB`).
2. `DocumentProcessor` inspects magic bytes (`%PDF`, `PK`), reads multi-page PDF selectable text with PyMuPDF (`pymupdf`), DOCX paragraphs + tables with `python-docx`, and TXT with multi-encoding decoding.
3. `DocumentChunker` splits text into ~900-char overlapping chunks (`150` char overlap) preserving `--- PAGE N ---` markers.
4. `RAGEngine` persists documents isolated under `storage/documents/<user_id>/<session_id>/active_document.json` and ranks chunks via TF-IDF cosine similarity + query keyword overlap.

---

## ⚙️ API Configuration

In `chatbot-backend/.env`, configure your Groq API key (never place secret keys in `chatbot-ui`):

```env
GROQ_API_KEY=gsk_your_actual_groq_api_key_here
NLP_SERVICE_URL=http://127.0.0.1:5001
```

---

## 🚀 Installation & Running the Project

### 1. Install Dependencies
- **Python NLP & Document Processing Service**:
  ```powershell
  cd "d:\ai chatbot\chatbot-nlp-service"
  python -m pip install -r requirements.txt
  ```
- **PHP Backend**:
  ```powershell
  cd "d:\ai chatbot\chatbot-backend"
  composer install
  ```
- **Frontend UI**:
  ```powershell
  cd "d:\ai chatbot\chatbot-ui"
  npm install
  ```

### 2. Start All Services (3 Terminals)

1. **Terminal 1 — Python NLP, Document Processing & RAG Service (port 5001)**:
   ```powershell
   cd "d:\ai chatbot\chatbot-nlp-service"
   python app.py
   ```
2. **Terminal 2 — PHP Backend Server (port 8000)**:
   ```powershell
   cd "d:\ai chatbot\chatbot-backend"
   php -S 127.0.0.1:8000 server.php
   ```
   *(Or `php artisan serve --host=127.0.0.1 --port=8000`)*
3. **Terminal 3 — Expo Frontend Application**:
   ```powershell
   cd "d:\ai chatbot\chatbot-ui"
   npx expo start --web
   ```

Verify health endpoints:
- Python NLP & Document Processing Service: `http://127.0.0.1:5001/health`
- PHP Backend: `http://127.0.0.1:8000/api/health`

---

## 🧪 Testing & Task 6 Verification

Run the automated test suites:

- **Python Unit Tests (NLP, PDF, DOCX, TXT, Invalid Files, RAG Isolation)**:
  ```powershell
  python -m unittest discover -s "d:\ai chatbot\chatbot-nlp-service\tests" -v
  ```
- **PHP OOP Service Tests**:
  ```powershell
  php "d:\ai chatbot\chatbot-backend\tests\run_nova_tests.php"
  ```
- **End-to-End Task 6 Suite (with Live AI)**:
  ```powershell
  $env:RUN_LIVE_AI="1"
  python "d:\ai chatbot\chatbot-nlp-service\tests\e2e_task6_suite.py"
  ```
- **Frontend TypeScript Check**:
  ```powershell
  cd "d:\ai chatbot\chatbot-ui"
  npx tsc --noEmit
  ```

### Task 6 Requirement Fulfillment Matrix

| Requirement | Implementation |
| :--- | :--- |
| **Interactive Chat Interface** | Dark/Light responsive Expo UI, message bubbles, timestamps, typing indicator, Copy/Regenerate/Edit/Stop/Clear controls |
| **Response Generation** | `GroqAIClient` + `PromptBuilder` with multi-model selector and markdown rendering |
| **Basic NLP** | `NLPProcessor` (NLTK tokenization, normalization, stopwords, keywords, language/question ID, intent) |
| **Conversation Flow** | Multi-turn context memory (`history` slice) + session switching + user-isolated storage |
| **User Input Processing** | Empty/whitespace/oversized guards, duplicate-submit lock, request timeouts, MIME/size validation |
| **Performance Enhancement** | TF-IDF chunk retrieval for large docs, token trimming, timeouts, local `nltk_data` |
| **OOP & Python Libraries** | Modular Python (`NLPProcessor`, `DocumentProcessor`, `DocumentChunker`, `RAGEngine`) & PHP (`ChatManager`, `PromptBuilder`, `GroqAIClient`, `NLPClient`, `DocumentService`, `ChatLogger`) |
| **Document Upload, Text Extraction & Q&A** | PDF (multi-page text extraction), DOCX, TXT upload via `+`, isolated RAG Q&A, strict `"This information is not available in the uploaded document."` rule |
