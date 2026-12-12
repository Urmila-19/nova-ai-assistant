"""
Nova AI Assistant - NLP Processing Module
Implements OOP-based Natural Language Processing using NLTK:
text preprocessing, normalization, tokenization, stop-word removal,
lemmatization (WordNetLemmatizer), stemming (PorterStemmer fallback),
keyword extraction, language/question identification, and intent detection.
"""

from __future__ import annotations

import re
import string
import unicodedata
import zipfile
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional

import nltk
from nltk.corpus import stopwords, wordnet
from nltk.stem import PorterStemmer, WordNetLemmatizer
from nltk.tokenize import sent_tokenize, word_tokenize

_LOCAL_NLTK_DIR = str(Path(__file__).resolve().parent / "nltk_data")
if _LOCAL_NLTK_DIR not in nltk.data.path:
    nltk.data.path.insert(0, _LOCAL_NLTK_DIR)


class NLPProcessor:
    """Reusable Object-Oriented NLP pipeline backed by NLTK."""

    FALLBACK_STOPWORDS = {
        "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
        "can", "could", "did", "do", "does", "doing", "done", "for", "from", "had",
        "has", "have", "having", "he", "her", "here", "hers", "herself", "him",
        "himself", "his", "how", "i", "if", "in", "into", "is", "it", "its", "itself",
        "just", "me", "more", "most", "my", "myself", "no", "nor", "not", "now", "of",
        "off", "on", "once", "only", "or", "other", "our", "ours", "ourselves", "out",
        "over", "own", "same", "she", "should", "so", "some", "such", "than", "that",
        "the", "their", "theirs", "them", "themselves", "then", "there", "these",
        "they", "this", "those", "through", "to", "too", "under", "until", "up",
        "very", "was", "we", "were", "what", "when", "where", "which", "while", "who",
        "whom", "why", "will", "with", "would", "you", "your", "yours", "yourself",
        "yourselves", "please", "tell", "give", "explain", "help", "want", "need",
    }

    GREETING_WORDS = {
        "hi", "hello", "hey", "greetings", "good morning", "good afternoon",
        "good evening", "namaste", "hola", "hii", "helo", "howdy",
    }

    QUESTION_PREFIXES = (
        "what", "why", "how", "who", "whom", "whose", "where", "when", "which",
        "is", "are", "am", "was", "were", "do", "does", "did", "can", "could",
        "will", "would", "should", "may", "might", "has", "have", "had",
    )

    def __init__(self, auto_download: bool = False, enable_wordnet: bool = True) -> None:
        self._nltk_ready = False
        self._wordnet_ready = False
        self._stopwords = set(self.FALLBACK_STOPWORDS)
        self._lemmatizer = WordNetLemmatizer()
        self._stemmer = PorterStemmer()
        self._init_nltk(auto_download=auto_download, enable_wordnet=enable_wordnet)

    @property
    def is_nltk_ready(self) -> bool:
        return self._nltk_ready

    @property
    def is_wordnet_ready(self) -> bool:
        return self._wordnet_ready

    def _init_nltk(self, auto_download: bool, enable_wordnet: bool = True) -> None:
        resources = [
            ("tokenizers/punkt", "punkt"),
            ("tokenizers/punkt_tab", "punkt_tab"),
            ("corpora/stopwords", "stopwords"),
        ]
        if enable_wordnet:
            resources.extend([
                ("corpora/wordnet", "wordnet"),
                ("corpora/omw-1.4", "omw-1.4"),
            ])

        for path, name in resources:
            try:
                nltk.data.find(path)
            except LookupError:
                if auto_download:
                    try:
                        nltk.download(name, download_dir=_LOCAL_NLTK_DIR, quiet=True)
                    except Exception:
                        pass

        try:
            self._stopwords = set(stopwords.words("english")).union(
                {"please", "tell", "give", "could", "would", "also", "want", "need"}
            )
            self._nltk_ready = True
        except LookupError:
            self._nltk_ready = False

        if enable_wordnet:
            corpora_dir = Path(_LOCAL_NLTK_DIR) / "corpora"
            for pkg in ("wordnet", "omw-1.4"):
                pkg_dir = corpora_dir / pkg
                pkg_zip = corpora_dir / f"{pkg}.zip"
                if not pkg_dir.exists() and pkg_zip.exists():
                    try:
                        with zipfile.ZipFile(pkg_zip, "r") as zf:
                            zf.extractall(corpora_dir)
                    except Exception:
                        pass
            try:
                nltk.data.find("corpora/wordnet")
                # Verify WordNet corpus actually loads cleanly
                wordnet.ensure_loaded()
                _ = self._lemmatizer.lemmatize("studies", pos="n")
                self._wordnet_ready = True
            except Exception:
                self._wordnet_ready = False
        else:
            self._wordnet_ready = False

    def normalize_text(self, text: str) -> str:
        """Normalize Unicode characters, smart quotes, dashes, and whitespace."""
        if not text:
            return ""
        normalized = unicodedata.normalize("NFC", text)
        replacements = {
            "\u2018": "'",
            "\u2019": "'",
            "\u201c": '"',
            "\u201d": '"',
            "\u2013": "-",
            "\u2014": "-",
            "\u00a0": " ",
        }
        for old, new in replacements.items():
            normalized = normalized.replace(old, new)
        normalized = re.sub(r"\s+", " ", normalized).strip()
        return normalized

    def preprocess_text(self, text: str) -> str:
        """Clean text for NLP analysis while preserving word boundaries."""
        normalized = self.normalize_text(text)
        cleaned = re.sub(r"[\x00-\x1f\x7f]", " ", normalized)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        return cleaned

    def tokenize(self, text: str) -> Dict[str, List[str]]:
        """Tokenize into sentences and words using NLTK with regex fallback."""
        preprocessed = self.preprocess_text(text)
        if not preprocessed:
            return {"sentences": [], "tokens": []}

        try:
            sentences = sent_tokenize(preprocessed)
        except LookupError:
            sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", preprocessed) if s.strip()]

        try:
            tokens = word_tokenize(preprocessed)
        except LookupError:
            tokens = re.findall(r"[A-Za-z0-9_'-]+|[^\w\s]", preprocessed)

        return {"sentences": sentences, "tokens": tokens}

    def normalize_tokens(self, tokens: List[str]) -> List[str]:
        """Lowercase tokens and strip surrounding punctuation while dropping pure punctuation."""
        punct_set = set(string.punctuation)
        normalized: List[str] = []
        for token in tokens:
            cleaned = token.lower().strip("'`\".,!?;:()[]{}")
            if not cleaned or cleaned in punct_set:
                continue
            normalized.append(cleaned)
        return normalized

    def remove_stopwords(self, tokens: List[str]) -> List[str]:
        """Filter punctuation, single-char noise, and English stop words."""
        normalized = self.normalize_tokens(tokens)
        filtered: List[str] = []
        for lower in normalized:
            if len(lower) <= 1 and not lower.isdigit():
                continue
            if lower in self._stopwords:
                continue
            filtered.append(lower)
        return filtered

    def stem_word(self, word: str) -> str:
        """Stem a single normalized word using NLTK PorterStemmer."""
        clean = word.strip().lower()
        if not clean:
            return ""
        return self._stemmer.stem(clean)

    def stem_tokens(self, tokens: List[str]) -> List[str]:
        """Apply PorterStemmer across a list of tokens."""
        return [s for s in (self.stem_word(tok) for tok in tokens) if s]

    def lemmatize_word(self, word: str) -> str:
        """
        Lemmatize a single word using WordNetLemmatizer (noun -> verb -> adj).
        Falls back gracefully to PorterStemmer if WordNet corpus is unavailable.
        """
        clean = word.strip().lower()
        if not clean:
            return ""

        if not self._wordnet_ready:
            return self.stem_word(clean)

        try:
            noun_lemma = self._lemmatizer.lemmatize(clean, pos="n")
            if noun_lemma != clean:
                return noun_lemma

            verb_lemma = self._lemmatizer.lemmatize(clean, pos="v")
            if verb_lemma != clean:
                return verb_lemma

            adj_lemma = self._lemmatizer.lemmatize(clean, pos="a")
            if adj_lemma != clean:
                return adj_lemma

            return clean
        except LookupError:
            self._wordnet_ready = False
            return self.stem_word(clean)
        except Exception:
            return self.stem_word(clean)

    def lemmatize_tokens(self, tokens: List[str]) -> List[str]:
        """Apply WordNet lemmatization (with PorterStemmer fallback) across tokens."""
        return [l for l in (self.lemmatize_word(tok) for tok in tokens) if l]

    def normalize_for_rag(self, text: str) -> List[str]:
        """
        Produce consistent normalized/lemmatized/stemmed terms for RAG indexing and querying.
        Ensures inflected variants match reliably across document chunks and queries.
        """
        tokens = self.tokenize(text)["tokens"]
        filtered = self.remove_stopwords(tokens)
        return self.lemmatize_tokens(filtered)

    def extract_keywords(self, filtered_tokens: List[str], top_k: int = 8) -> List[str]:
        """Extract top meaningful keywords using frequency and bigram weighting."""
        if not filtered_tokens:
            return []

        unigram_counts = Counter(filtered_tokens)
        scores: Counter[str] = Counter()
        for word, freq in unigram_counts.items():
            length_bonus = 1.25 if len(word) >= 6 else 1.0
            scores[word] += freq * length_bonus

        if len(filtered_tokens) >= 2:
            for i in range(len(filtered_tokens) - 1):
                w1, w2 = filtered_tokens[i], filtered_tokens[i + 1]
                if w1 != w2 and len(w1) >= 3 and len(w2) >= 3:
                    scores[f"{w1} {w2}"] += 1.5

        ranked = [term for term, _ in scores.most_common(top_k)]
        return ranked

    def detect_language(self, text: str) -> str:
        """Identify primary language/script from character ranges and common cues."""
        if not text or not text.strip():
            return "unknown"

        if re.search(r"[\u0A80-\u0AFF]", text):
            return "gujarati"
        if re.search(r"[\u0900-\u097F]", text):
            return "hindi"
        if re.search(r"[\u0600-\u06FF]", text):
            return "arabic/urdu"
        if re.search(r"[\u4E00-\u9FFF]", text):
            return "chinese"
        if re.search(r"[\u3040-\u30FF]", text):
            return "japanese"
        if re.search(r"[\uAC00-\uD7AF]", text):
            return "korean"
        if re.search(r"[\u0400-\u04FF]", text):
            return "russian"

        lower_words = set(re.findall(r"[a-z]+", text.lower()))
        if lower_words & {"hola", "gracias", "como", "esta", "que", "por"}:
            return "spanish"
        if lower_words & {"bonjour", "merci", "comment", "avec", "pour"}:
            return "french"
        if lower_words & {"hallo", "danke", "wie", "und", "ist"}:
            return "german"

        return "english"

    def identify_question_type(self, text: str, tokens: List[str]) -> Dict[str, Any]:
        """Determine whether the input is a question and classify its type."""
        lower = text.strip().lower()
        first_word = tokens[0].lower() if tokens else ""
        has_qmark = "?" in lower

        wh_words = {"what", "why", "how", "who", "whom", "whose", "where", "when", "which"}
        yes_no_words = {
            "is", "are", "am", "was", "were", "do", "does", "did", "can", "could",
            "will", "would", "should", "may", "might", "has", "have", "had",
        }

        if first_word in wh_words:
            return {"is_question": True, "question_type": first_word}
        if first_word in yes_no_words and (has_qmark or len(tokens) >= 3):
            return {"is_question": True, "question_type": "yes_no"}
        if has_qmark:
            return {"is_question": True, "question_type": "general_question"}
        if first_word in {"explain", "summarize", "rewrite", "translate", "list", "give", "generate", "compare", "define"}:
            return {"is_question": False, "question_type": "imperative"}
        return {"is_question": False, "question_type": "statement"}

    def detect_intent(
        self,
        text: str,
        keywords: List[str],
        has_document: bool = False,
    ) -> Dict[str, Any]:
        """Rule + keyword weighted intent classifier."""
        lower = self.normalize_text(text).lower()
        stripped = lower.strip(string.punctuation + " ")

        words = stripped.split()
        if len(words) <= 5 and any(
            stripped == g or stripped.startswith(g + " ") for g in self.GREETING_WORDS
        ):
            return {"intent": "greeting", "confidence": 0.95}

        intent_patterns = [
            ("important_qa", ["important question", "important q&a", "viva", "quiz", "mcq", "questions and answers", "question bank"], 0.92),
            ("exam_answer", ["exam", "marks", "2 marks", "5 marks", "10 marks", "exam-oriented", "exam answer", "university answer"], 0.92),
            ("summarize", ["summarize", "summary", "tl;dr", "tldr", "brief overview", "key points", "main points", "gist"], 0.90),
            ("explain_simple", ["simple language", "eli5", "explain simply", "in simple words", "for beginners", "easy way", "layman"], 0.90),
            ("rewrite", ["rewrite", "rephrase", "improve text", "polish", "make it professional", "proofread", "paraphrase"], 0.90),
            ("translate", ["translate", "translation", "in hindi", "in gujarati", "in spanish", "in french", "to english"], 0.90),
            ("examples", ["example", "examples", "real-world example", "give example", "use case", "demonstrate"], 0.88),
            ("coding", ["code", "python", "php", "javascript", "typescript", "react", "sql", "bug", "error", "function", "class", "api"], 0.85),
        ]

        for intent_name, triggers, conf in intent_patterns:
            if any(re.search(r"\b" + re.escape(trigger) + r"\b", lower) for trigger in triggers):
                return {"intent": intent_name, "confidence": conf}

        if has_document:
            return {"intent": "document_qa", "confidence": 0.88}

        q_info = self.identify_question_type(lower, words)
        if q_info["is_question"]:
            return {"intent": "question", "confidence": 0.82}

        return {"intent": "general", "confidence": 0.70}

    def analyze(self, text: str, has_document: bool = False) -> Dict[str, Any]:
        """Run complete NLP pipeline on user text."""
        normalized = self.normalize_text(text)
        preprocessed = self.preprocess_text(text)
        tokenized = self.tokenize(preprocessed)
        tokens = tokenized["tokens"]
        sentences = tokenized["sentences"]
        normalized_tokens = self.normalize_tokens(tokens)
        filtered_tokens = self.remove_stopwords(tokens)
        lemmas = self.lemmatize_tokens(filtered_tokens)
        stems = self.stem_tokens(filtered_tokens)
        keywords = self.extract_keywords(lemmas or filtered_tokens, top_k=8)
        language = self.detect_language(normalized)
        question_info = self.identify_question_type(normalized, tokens)
        intent_info = self.detect_intent(normalized, keywords, has_document=has_document)

        return {
            "normalized_text": normalized,
            "preprocessed_text": preprocessed,
            "sentence_count": len(sentences),
            "token_count": len(tokens),
            "tokens": tokens[:100],
            "normalized_tokens": normalized_tokens[:100],
            "filtered_tokens": filtered_tokens[:100],
            "lemmas": lemmas[:100],
            "stems": stems[:100],
            "keywords": keywords,
            "language": language,
            "is_question": question_info["is_question"],
            "question_type": question_info["question_type"],
            "intent": intent_info["intent"],
            "intent_confidence": intent_info["confidence"],
            "nltk_ready": self._nltk_ready,
            "wordnet_ready": self._wordnet_ready,
            "lemmatization_mode": "wordnet" if self._wordnet_ready else "porter_fallback",
        }
