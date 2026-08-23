# 🤖 Nova AI Assistant - Superb Version

Created by **Sarvaiya Urmila B.**

Nova AI is a full-stack, conversational AI assistant featuring multi-turn context memory, rich markdown formatting with code syntax highlighting, multi-model selection (GPT-OSS 120B, Qwen 27B, GPT-OSS 20B, Compound AI), voice input/output (Web Speech API), document text extraction (PDF, DOCX, TXT, CSV, JSON, Code), and session management.

---

## 🚀 Quick Start Guide

### 1. Start the Backend Server

Open a terminal in the `chatbot-backend` directory and run:

```bash
cd chatbot-backend
php -S 127.0.0.1:8000 server.php
```

> **Note**: `server.php` is a high-performance, zero-dependency server compatible with PHP 8.0, 8.1, 8.2, 8.3, and 8.4. It handles CORS, streaming, multi-turn memory, file text extraction, health checks, and Groq AI inference.

Verify the backend is running by opening:
[http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health)

---

### 2. Start the Frontend Application

Open a second terminal in the `chatbot-ui` directory:

```bash
cd chatbot-ui
npx expo start --web
```

Or for mobile preview:
```bash
npx expo start
```

---

## ✨ Features & Upgrades in Superb Version

- 🧠 **Multi-Turn Conversational Memory**: Nova AI retains full context across the entire conversation session.
- ⚡ **Multi-Model Support**: Switch between **GPT-OSS 120B** (Deep Reasoning & Coding), **Qwen 3.6 27B** (Multilingual & High Accuracy), and **GPT-OSS 20B** (Instant Agility).
- 🎨 **Modern Responsive UI**: Clean flexbox header, dark/light theme toggle, glowing accents, and smooth typing indicators.
- 📝 **Rich Markdown & Syntax Highlighter**: Line-numbered code blocks with language pills and copy buttons, headings, blockquotes, bullet/numbered lists, and bold/italic highlights.
- 🎙️ **Advanced Voice Engine**: Live voice transcription (Speech-to-Text) with animated pulse indicator, chunked Text-to-Speech (TTS), pitch & rate sliders, and support for English, Gujarati, Hindi, and Spanish.
- 📎 **Smart Document Parsing**: Upload PDF, DOCX, TXT, CSV, JSON, or code files for instant AI analysis and question answering.
- 💾 **Session History & Export**: Search chats, rename conversations, delete sessions, and export transcripts to **Markdown**, **TXT**, **JSON**, or **PDF**.
- 🟢 **Live Backend Health Monitor**: Real-time status indicator showing backend online/offline state and latency ping.
