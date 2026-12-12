<?php
/**
 * ============================================================
 *  Project  : Nova AI Assistant
 *  Author   : Sarvaiya Urmila B.
 *  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
 * ============================================================
 */

namespace App\Services;

class DocumentService
{
    private string $nlpBaseUrl;
    private ChatLogger $logger;

    private const ALLOWED_EXTENSIONS = ['pdf', 'docx', 'txt'];
    private const MAX_BYTES = 15728640; // 15 MB

    public function __construct(?string $nlpBaseUrl = null, ?ChatLogger $logger = null)
    {
        $envUrl = getenv('NLP_SERVICE_URL') ?: ($_ENV['NLP_SERVICE_URL'] ?? '');
        $this->nlpBaseUrl = rtrim($nlpBaseUrl ?? ($envUrl ?: 'http://127.0.0.1:5001'), '/');
        $this->logger = $logger ?? new ChatLogger();
    }

    public function validateUpload(string $fileName, int $fileSize): ?string
    {
        $ext = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
        if (!in_array($ext, self::ALLOWED_EXTENSIONS, true)) {
            return "Unsupported file type '.{$ext}'. Only PDF, DOCX, and TXT files are allowed.";
        }
        if ($fileSize <= 0) {
            return 'Uploaded file is empty (0 bytes).';
        }
        if ($fileSize > self::MAX_BYTES) {
            return 'Uploaded file exceeds the 15 MB limit.';
        }
        return null;
    }

    public function uploadDocument(string $userId, string $sessionId, string $filePath, string $originalName): array
    {
        if (!file_exists($filePath)) {
            return ['ok' => false, 'status_code' => 400, 'message' => 'Uploaded temporary file is missing.'];
        }

        $fileSize = (int)filesize($filePath);
        $validationError = $this->validateUpload($originalName, $fileSize);
        if ($validationError !== null) {
            $this->logger->warning('document_validation_failed', [
                'file' => $originalName,
                'size' => $fileSize,
                'reason' => $validationError,
            ]);
            return ['ok' => false, 'status_code' => 422, 'message' => $validationError];
        }

        $bytes = @file_get_contents($filePath);
        if ($bytes === false) {
            return ['ok' => false, 'status_code' => 500, 'message' => 'Unable to read uploaded file.'];
        }

        $ch = curl_init($this->nlpBaseUrl . '/documents/upload');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode([
                'user_id' => $userId ?: 'guest',
                'session_id' => $sessionId ?: 'default',
                'file_name' => $originalName,
                'file_base64' => base64_encode($bytes),
            ]),
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT => 90, // Allow multi-page OCR time
            CURLOPT_PROXY => '',
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        curl_close($ch);

        if (!$curlError && $response) {
            $decoded = json_decode($response, true);
            if (is_array($decoded)) {
                if ($httpCode >= 200 && $httpCode < 300 && ($decoded['status'] ?? '') === 'success') {
                    $this->logger->info('document_uploaded', [
                        'user_id' => $userId,
                        'session_id' => $sessionId,
                        'file_name' => $originalName,
                        'ocr_used' => $decoded['document']['ocr_used'] ?? false,
                    ]);
                    return [
                        'ok' => true,
                        'status_code' => 200,
                        'document' => $decoded['document'],
                    ];
                }

                $this->logger->warning('document_extraction_failed', [
                    'file_name' => $originalName,
                    'message' => $decoded['message'] ?? 'Extraction error',
                ]);
                return [
                    'ok' => false,
                    'status_code' => $httpCode >= 400 ? $httpCode : 422,
                    'message' => $decoded['message'] ?? 'Failed to extract document text.',
                ];
            }
        }

        // Python service unreachable -> honest PHP fallback ONLY for TXT/DOCX
        $this->logger->warning('document_python_unreachable_fallback', ['error' => $curlError ?: 'no response']);
        return $this->phpFallbackExtract($userId, $sessionId, $filePath, $originalName, $bytes);
    }

    private function phpFallbackExtract(string $userId, string $sessionId, string $filePath, string $originalName, string $bytes): array
    {
        $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
        $text = '';

        if ($ext === 'txt') {
            if (str_contains($bytes, "\x00")) {
                return ['ok' => false, 'status_code' => 422, 'message' => 'Invalid TXT file: binary content detected.'];
            }
            $text = trim($bytes);
        } elseif ($ext === 'docx') {
            if (!class_exists('ZipArchive')) {
                return ['ok' => false, 'status_code' => 503, 'message' => 'Python NLP service is offline and PHP ZipArchive is unavailable for DOCX.'];
            }
            $zip = new \ZipArchive();
            if ($zip->open($filePath) === true) {
                $idx = $zip->locateName('word/document.xml');
                if ($idx !== false) {
                    $xml = $zip->getFromIndex($idx);
                    $text = trim((string)preg_replace('/\s+/', ' ', strip_tags((string)$xml)));
                }
                $zip->close();
            }
        } elseif ($ext === 'pdf') {
            return [
                'ok' => false,
                'status_code' => 503,
                'message' => 'Python PDF/OCR service is currently offline. Please start chatbot-nlp-service (port 5001) to read and OCR PDF documents.',
            ];
        }

        if ($text === '') {
            return ['ok' => false, 'status_code' => 422, 'message' => 'No readable text could be extracted from the uploaded file.'];
        }

        // Persist simple JSON fallback isolated per user & session
        $record = [
            'document_id' => 'doc_' . bin2hex(random_bytes(6)),
            'file_name' => $originalName,
            'file_type' => $ext,
            'page_count' => max(1, (int)ceil(strlen($text) / 2500)),
            'char_count' => strlen($text),
            'chunk_count' => max(1, (int)ceil(strlen($text) / 900)),
            'ocr_used' => false,
            'ocr_pages' => [],
            'preview' => mb_substr($text, 0, 400, 'UTF-8'),
            'uploaded_at' => time(),
            'full_text' => $text,
        ];

        $fallbackPath = $this->fallbackPath($userId, $sessionId);
        @file_put_contents($fallbackPath, json_encode($record, JSON_UNESCAPED_UNICODE));

        unset($record['full_text']);
        return ['ok' => true, 'status_code' => 200, 'document' => $record];
    }

    public function retrieveContext(string $userId, string $sessionId, string $query, string $intent = 'document_qa'): array
    {
        $ch = curl_init($this->nlpBaseUrl . '/documents/query');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode([
                'user_id' => $userId ?: 'guest',
                'session_id' => $sessionId ?: 'default',
                'query' => $query,
                'intent' => $intent,
                'top_k' => 5,
            ]),
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_PROXY => '',
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        curl_close($ch);

        if (!$curlError && $httpCode === 200 && $response) {
            $decoded = json_decode($response, true);
            if (is_array($decoded) && isset($decoded['has_document'])) {
                return $decoded;
            }
        }

        // Check PHP fallback store
        $fallbackPath = $this->fallbackPath($userId, $sessionId);
        if (file_exists($fallbackPath)) {
            $rec = json_decode((string)file_get_contents($fallbackPath), true);
            if (is_array($rec) && !empty($rec['full_text'])) {
                return [
                    'has_document' => true,
                    'context' => mb_substr((string)$rec['full_text'], 0, 7500, 'UTF-8'),
                    'metadata' => $rec,
                    'chunks_used' => 1,
                    'retrieval_mode' => 'php_fallback',
                ];
            }
        }

        return ['has_document' => false, 'context' => '', 'metadata' => null, 'chunks_used' => 0];
    }

    public function getStatus(string $userId, string $sessionId): array
    {
        $url = $this->nlpBaseUrl . '/documents/status?user_id=' . urlencode($userId ?: 'guest') . '&session_id=' . urlencode($sessionId ?: 'default');
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_TIMEOUT => 5,
            CURLOPT_PROXY => '',
        ]);
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode === 200 && $response) {
            $decoded = json_decode($response, true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }

        $fallbackPath = $this->fallbackPath($userId, $sessionId);
        if (file_exists($fallbackPath)) {
            $rec = json_decode((string)file_get_contents($fallbackPath), true);
            if (is_array($rec)) {
                unset($rec['full_text']);
                return ['status' => 'success', 'has_document' => true, 'document' => $rec];
            }
        }

        return ['status' => 'success', 'has_document' => false, 'document' => null];
    }

    public function deleteDocument(string $userId, string $sessionId): bool
    {
        $deleted = false;
        $ch = curl_init($this->nlpBaseUrl . '/documents/delete');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode([
                'user_id' => $userId ?: 'guest',
                'session_id' => $sessionId ?: 'default',
            ]),
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_TIMEOUT => 5,
            CURLOPT_PROXY => '',
        ]);
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode === 200 && $response) {
            $decoded = json_decode($response, true);
            $deleted = (bool)($decoded['deleted'] ?? false);
        }

        $fallbackPath = $this->fallbackPath($userId, $sessionId);
        if (file_exists($fallbackPath)) {
            @unlink($fallbackPath);
            $deleted = true;
        }
        return $deleted;
    }

    private function fallbackPath(string $userId, string $sessionId): string
    {
        $safeUser = preg_replace('/[^a-z0-9_-]/', '_', strtolower($userId ?: 'guest')) ?: 'guest';
        $safeSession = preg_replace('/[^a-z0-9_-]/', '_', strtolower($sessionId ?: 'default')) ?: 'default';
        $dir = dirname(__DIR__, 2) . '/storage/app/nova_docs/' . substr($safeUser, 0, 60) . '/' . substr($safeSession, 0, 60);
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }
        return $dir . '/active_document.json';
    }
}
