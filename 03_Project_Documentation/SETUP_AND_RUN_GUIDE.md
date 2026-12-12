# Nova AI Assistant — Independent Setup & Run Guide

Follow these steps to configure and run the submitted source code (`01_Source_Code/`) on a clean machine.

---

## Prerequisites

- **PHP 8.2+** (with `curl`, `pdo_sqlite`, `mbstring`, `zip`, `openssl`, `fileinfo` extensions) & **Composer**
- **Python 3.10+** (tested on Python 3.13) & `pip`
- **Node.js 18+** & `npm`
- **Groq API Key** (`GROQ_API_KEY`) for LLM inference
- *(Optional)* **Gemini API Key** (`GEMINI_API_KEY`) for low-confidence handwritten PDF OCR fallback

---

## Step 1: Configure & Install Python NLP/OCR Service

```powershell
cd 01_Source_Code\chatbot-nlp-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Download required NLTK corpora (`punkt`, `punkt_tab`, `stopwords`, `wordnet`, `omw-1.4`) into the project-local `nltk_data` folder:

```powershell
python -c "import nltk, os; d='nltk_data'; os.makedirs(d, exist_ok=True); [nltk.download(p, download_dir=d) for p in ('punkt','punkt_tab','stopwords','wordnet','omw-1.4')]"
```

Create `.env` from `.env.example`:

```powershell
copy .env.example .env
```

Edit `.env` (optional `GEMINI_API_KEY` for handwriting OCR fallback):
```env
GEMINI_API_KEY=
GEMINI_VISION_MODEL=gemini-3.8-flash
OCR_CONFIDENCE_THRESHOLD=0.72
OCR_VISION_TIMEOUT_SECONDS=30
NLP_SERVICE_HOST=127.0.0.1
NLP_SERVICE_PORT=5001
```

Start the Python service:
```powershell
python app.py
```
Verify at `http://127.0.0.1:5001/health`.

---

## Step 2: Configure & Install PHP / Laravel Backend

```powershell
cd 01_Source_Code\chatbot-backend
composer install
copy .env.example .env
```

Edit `.env` and add your Groq API key:
```env
GROQ_API_KEY=gsk_your_actual_groq_api_key_here
NLP_SERVICE_URL=http://127.0.0.1:5001
```

Initialize the SQLite database & Laravel key:
```powershell
php artisan key:generate
New-Item -ItemType File -Path database\database.sqlite -Force
php artisan migrate
```

Start the PHP backend server:
```powershell
php -S 127.0.0.1:8000 server.php
```
*(Or via Laravel: `php artisan serve --host=127.0.0.1 --port=8000`)*

Verify at `http://127.0.0.1:8000/api/health`.

---

## Step 3: Configure & Run Frontend (`chatbot-ui`)

```powershell
cd 01_Source_Code\chatbot-ui
npm install
npx expo start --web
```

Open the URL printed by Expo (default `http://localhost:8081`) in Chrome or Edge.
