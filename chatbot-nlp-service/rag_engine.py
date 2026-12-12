"""
Nova AI Assistant - Document Chunking, Isolation & RAG Retrieval Engine
Chunks large documents, isolates storage per user & session, and retrieves
most relevant chunks via TF-IDF cosine similarity + keyword overlap.
"""

from __future__ import annotations

import json
import math
import re
import time
import uuid
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np

from nlp_processor import NLPProcessor


class DocumentChunker:
    """Splits long document text into overlapping chunks with page awareness."""

    def __init__(self, chunk_size: int = 900, overlap: int = 150) -> None:
        self.chunk_size = chunk_size
        self.overlap = overlap

    def chunk_text(self, text: str) -> List[Dict[str, Any]]:
        if not text or not text.strip():
            return []

        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
        chunks: List[Dict[str, Any]] = []
        current_buf: List[str] = []
        current_len = 0
        current_page = 1

        def flush_buffer() -> None:
            nonlocal current_buf, current_len
            if not current_buf:
                return
            joined = "\n\n".join(current_buf).strip()
            if joined:
                chunks.append({
                    "index": len(chunks),
                    "page": current_page,
                    "text": joined,
                })
            # Retain trailing overlap text
            if self.overlap > 0 and len(joined) > self.overlap:
                tail = joined[-self.overlap:]
                current_buf = [tail]
                current_len = len(tail)
            else:
                current_buf = []
                current_len = 0

        for para in paragraphs:
            page_match = re.search(r"---\s*PAGE\s+(\d+)", para, flags=re.IGNORECASE)
            if page_match:
                current_page = int(page_match.group(1))

            if len(para) > self.chunk_size:
                if current_buf:
                    flush_buffer()
                    current_buf = []
                    current_len = 0
                step = max(200, self.chunk_size - self.overlap)
                for start in range(0, len(para), step):
                    slice_text = para[start:start + self.chunk_size].strip()
                    if slice_text:
                        chunks.append({
                            "index": len(chunks),
                            "page": current_page,
                            "text": slice_text,
                        })
                continue

            if current_len + len(para) + 2 > self.chunk_size and current_buf:
                flush_buffer()

            current_buf.append(para)
            current_len += len(para) + 2

        if current_buf:
            joined = "\n\n".join(current_buf).strip()
            if joined and (not chunks or joined != chunks[-1]["text"]):
                chunks.append({
                    "index": len(chunks),
                    "page": current_page,
                    "text": joined,
                })

        return chunks


class RAGEngine:
    """User- and session-isolated document store with TF-IDF RAG retrieval."""

    def __init__(
        self,
        storage_dir: Path,
        nlp_processor: Optional[NLPProcessor] = None,
        chunker: Optional[DocumentChunker] = None,
    ) -> None:
        self.storage_dir = Path(storage_dir)
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        self.nlp = nlp_processor or NLPProcessor()
        self.chunker = chunker or DocumentChunker()

    @staticmethod
    def _sanitize_id(raw_id: Optional[str], default: str) -> str:
        val = (raw_id or default).strip().lower()
        cleaned = re.sub(r"[^a-z0-9_-]", "_", val)
        return cleaned[:80] or default

    def _doc_path(self, user_id: str, session_id: str) -> Path:
        safe_user = self._sanitize_id(user_id, "guest")
        safe_session = self._sanitize_id(session_id, "default")
        session_dir = self.storage_dir / safe_user / safe_session
        session_dir.mkdir(parents=True, exist_ok=True)
        return session_dir / "active_document.json"

    def store_document(
        self,
        user_id: str,
        session_id: str,
        file_name: str,
        file_type: str,
        text: str,
        page_count: int,
        ocr_used: bool = False,
        ocr_pages: Optional[List[int]] = None,
    ) -> Dict[str, Any]:
        chunks = self.chunker.chunk_text(text)
        for chunk in chunks:
            tokens = self.nlp.normalize_for_rag(chunk["text"])
            chunk["tokens"] = tokens

        doc_id = f"doc_{uuid.uuid4().hex[:12]}"
        record = {
            "document_id": doc_id,
            "user_id": self._sanitize_id(user_id, "guest"),
            "session_id": self._sanitize_id(session_id, "default"),
            "file_name": file_name,
            "file_type": file_type,
            "page_count": page_count,
            "char_count": len(text),
            "chunk_count": len(chunks),
            "ocr_used": ocr_used,
            "ocr_pages": ocr_pages or [],
            "uploaded_at": int(time.time()),
            "full_text": text if len(text) <= 12000 else "",
            "preview": text[:400].strip(),
            "chunks": chunks,
        }

        path = self._doc_path(user_id, session_id)
        path.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")

        return self._public_metadata(record)

    @staticmethod
    def _public_metadata(record: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "document_id": record["document_id"],
            "file_name": record["file_name"],
            "file_type": record["file_type"],
            "page_count": record["page_count"],
            "char_count": record["char_count"],
            "chunk_count": record["chunk_count"],
            "ocr_used": record["ocr_used"],
            "ocr_pages": record.get("ocr_pages", []),
            "preview": record.get("preview", ""),
            "uploaded_at": record["uploaded_at"],
        }

    def get_status(self, user_id: str, session_id: str) -> Optional[Dict[str, Any]]:
        path = self._doc_path(user_id, session_id)
        if not path.exists():
            return None
        try:
            record = json.loads(path.read_text(encoding="utf-8"))
            return self._public_metadata(record)
        except Exception:
            return None

    def delete_document(self, user_id: str, session_id: str) -> bool:
        path = self._doc_path(user_id, session_id)
        if path.exists():
            path.unlink()
            return True
        return False

    def retrieve_context(
        self,
        user_id: str,
        session_id: str,
        query: str,
        top_k: int = 5,
        max_chars: int = 7500,
        intent: str = "document_qa",
    ) -> Dict[str, Any]:
        path = self._doc_path(user_id, session_id)
        if not path.exists():
            return {"has_document": False, "context": "", "metadata": None, "chunks_used": 0}

        record = json.loads(path.read_text(encoding="utf-8"))
        chunks: List[Dict[str, Any]] = record.get("chunks", [])
        full_text: str = record.get("full_text", "")
        meta = self._public_metadata(record)

        # If document fits comfortably in token budget, pass full text
        if full_text and len(full_text) <= 6500:
            return {
                "has_document": True,
                "context": full_text,
                "metadata": meta,
                "chunks_used": len(chunks),
                "retrieval_mode": "full_document",
            }

        if not chunks:
            return {
                "has_document": True,
                "context": full_text[:max_chars],
                "metadata": meta,
                "chunks_used": 0,
                "retrieval_mode": "truncated",
            }

        # Broad overview intents (summarize, important_qa, exam_answer) get evenly sampled coverage + top matches
        broad_intents = {"summarize", "important_qa", "exam_answer"}
        query_tokens = self.nlp.normalize_for_rag(query)

        if intent in broad_intents or not query_tokens:
            selected_indices = self._evenly_spaced_indices(len(chunks), min(top_k + 1, len(chunks)))
            selected_chunks = [chunks[i] for i in selected_indices]
            mode = "broad_sampling"
        else:
            scored = self._score_chunks_tfidf(chunks, query_tokens)
            top_indices = [idx for idx, _ in scored[:top_k]]
            # Preserve document order for readability
            top_indices.sort()
            selected_chunks = [chunks[i] for i in top_indices]
            mode = "tfidf_rag"

        assembled_parts: List[str] = []
        total_len = 0
        used = 0
        for ch in selected_chunks:
            block = f"[Excerpt {ch['index'] + 1} | Page {ch.get('page', 1)}]\n{ch['text']}"
            if total_len + len(block) > max_chars and used > 0:
                break
            assembled_parts.append(block)
            total_len += len(block) + 2
            used += 1

        return {
            "has_document": True,
            "context": "\n\n".join(assembled_parts),
            "metadata": meta,
            "chunks_used": used,
            "retrieval_mode": mode,
        }

    @staticmethod
    def _evenly_spaced_indices(total: int, count: int) -> List[int]:
        if count >= total:
            return list(range(total))
        if count <= 1:
            return [0]
        return sorted({round(i * (total - 1) / (count - 1)) for i in range(count)})

    @staticmethod
    def _score_chunks_tfidf(chunks: List[Dict[str, Any]], query_tokens: List[str]) -> List[tuple[int, float]]:
        num_docs = len(chunks)
        df: Counter[str] = Counter()
        chunk_tfs: List[Counter[str]] = []

        for ch in chunks:
            toks = ch.get("tokens") or []
            tf = Counter(toks)
            chunk_tfs.append(tf)
            for term in tf.keys():
                df[term] += 1

        vocab = sorted(set(query_tokens).union(df.keys()))
        if not vocab:
            return [(i, 0.0) for i in range(num_docs)]

        term_to_idx = {t: idx for idx, t in enumerate(vocab)}
        idf = np.zeros(len(vocab), dtype=np.float64)
        for term, idx in term_to_idx.items():
            idf[idx] = math.log((1 + num_docs) / (1 + df.get(term, 0))) + 1.0

        q_tf = Counter(query_tokens)
        q_vec = np.zeros(len(vocab), dtype=np.float64)
        for term, cnt in q_tf.items():
            if term in term_to_idx:
                q_vec[term_to_idx[term]] = cnt * idf[term_to_idx[term]]

        q_norm = np.linalg.norm(q_vec)
        if q_norm == 0:
            return [(i, 0.0) for i in range(num_docs)]

        q_set = set(query_tokens)
        scores: List[tuple[int, float]] = []
        for idx, tf in enumerate(chunk_tfs):
            d_vec = np.zeros(len(vocab), dtype=np.float64)
            for term, cnt in tf.items():
                if term in term_to_idx:
                    d_vec[term_to_idx[term]] = cnt * idf[term_to_idx[term]]
            d_norm = np.linalg.norm(d_vec)
            cosine = float(np.dot(q_vec, d_vec) / (q_norm * d_norm)) if d_norm > 0 else 0.0
            overlap_bonus = len(q_set.intersection(tf.keys())) / max(1, len(q_set)) * 0.25
            scores.append((idx, cosine + overlap_bonus))

        scores.sort(key=lambda item: item[1], reverse=True)
        return scores
