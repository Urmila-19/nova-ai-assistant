<?php
/**
 * ============================================================
 *  Project  : Nova AI Assistant
 *  Author   : Sarvaiya Urmila B.
 *  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
 * ============================================================
 */

namespace App\Services;

class NLPClient
{
    private string $baseUrl;
    private ChatLogger $logger;

    private const FALLBACK_STOPWORDS = [
        'a', 'an', 'and', 'are', 'as', 'at', 'be', 'been', 'being', 'but', 'by',
        'can', 'could', 'did', 'do', 'does', 'doing', 'for', 'from', 'had', 'has',
        'have', 'he', 'her', 'here', 'hers', 'him', 'his', 'how', 'i', 'if', 'in',
        'into', 'is', 'it', 'its', 'just', 'me', 'more', 'most', 'my', 'no', 'not',
        'now', 'of', 'on', 'only', 'or', 'other', 'our', 'out', 'over', 'please',
        'she', 'should', 'so', 'some', 'such', 'than', 'that', 'the', 'their',
        'them', 'then', 'there', 'these', 'they', 'this', 'those', 'to', 'too',
        'under', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where',
        'which', 'while', 'who', 'why', 'will', 'with', 'would', 'you', 'your',
    ];

    public function __construct(?string $baseUrl = null, ?ChatLogger $logger = null)
    {
        $envUrl = getenv('NLP_SERVICE_URL') ?: ($_ENV['NLP_SERVICE_URL'] ?? '');
        $this->baseUrl = rtrim($baseUrl ?? ($envUrl ?: 'http://127.0.0.1:5001'), '/');
        $this->logger = $logger ?? new ChatLogger();
    }

    public function getBaseUrl(): string
    {
        return $this->baseUrl;
    }

    public function isHealthy(): bool
    {
        $ch = curl_init($this->baseUrl . '/health');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 2,
            CURLOPT_CONNECTTIMEOUT => 1,
            CURLOPT_PROXY => '',
        ]);
        $res = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return $code === 200 && is_string($res) && str_contains($res, '"online"');
    }

    public function analyze(string $text, bool $hasDocument = false): array
    {
        $trimmed = trim($text);
        if ($trimmed === '') {
            return $this->analyzeFallback($text, $hasDocument);
        }

        $ch = curl_init($this->baseUrl . '/nlp/analyze');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode([
                'text' => $trimmed,
                'has_document' => $hasDocument,
            ]),
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_TIMEOUT => 5,
            CURLOPT_PROXY => '',
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        curl_close($ch);

        if ($curlError || $httpCode !== 200 || !$response) {
            $this->logger->warning('nlp_service_fallback', [
                'reason' => $curlError ?: ('HTTP ' . $httpCode),
            ]);
            return $this->analyzeFallback($trimmed, $hasDocument);
        }

        $decoded = json_decode($response, true);
        if (!is_array($decoded) || !isset($decoded['analysis'])) {
            return $this->analyzeFallback($trimmed, $hasDocument);
        }

        $analysis = $decoded['analysis'];
        $analysis['source'] = 'python_nltk';
        return $analysis;
    }

    public function analyzeFallback(string $text, bool $hasDocument = false): array
    {
        $normalized = preg_replace('/\s+/', ' ', trim($text));
        $lower = mb_strtolower($normalized, 'UTF-8');
        preg_match_all('/[a-z0-9\']+/u', $lower, $matches);
        $tokens = $matches[0] ?? [];

        $filtered = [];
        foreach ($tokens as $tok) {
            if (strlen($tok) > 1 && !in_array($tok, self::FALLBACK_STOPWORDS, true)) {
                $filtered[] = $tok;
            }
        }

        $counts = array_count_values($filtered);
        arsort($counts);
        $keywords = array_slice(array_keys($counts), 0, 8);

        $firstWord = $tokens[0] ?? '';
        $isQuestion = str_contains($lower, '?') || in_array($firstWord, ['what', 'why', 'how', 'who', 'where', 'when', 'which', 'is', 'are', 'can', 'do', 'does'], true);

        $intent = 'general';
        if (count($tokens) <= 4 && preg_match('/^(hi|hello|hey|namaste|good morning|good evening)\b/', $lower)) {
            $intent = 'greeting';
        } elseif (preg_match('/(summar|tl;dr|key points|overview)/', $lower)) {
            $intent = 'summarize';
        } elseif (preg_match('/(simple language|eli5|simply|beginner)/', $lower)) {
            $intent = 'explain_simple';
        } elseif (preg_match('/(important question|viva|quiz|mcq)/', $lower)) {
            $intent = 'important_qa';
        } elseif (preg_match('/\b(exam|marks|exam-oriented)\b/', $lower)) {
            $intent = 'exam_answer';
        } elseif (preg_match('/\b(rewrite|rephrase|improve|polish)\b/', $lower)) {
            $intent = 'rewrite';
        } elseif (preg_match('/(translat|in hindi|in gujarati|in spanish)/', $lower)) {
            $intent = 'translate';
        } elseif (preg_match('/\b(example|examples|use case)\b/', $lower)) {
            $intent = 'examples';
        } elseif ($hasDocument) {
            $intent = 'document_qa';
        } elseif ($isQuestion) {
            $intent = 'question';
        }

        return [
            'normalized_text' => $normalized,
            'preprocessed_text' => $normalized,
            'sentence_count' => max(1, count(preg_split('/[.!?]+/', $normalized, -1, PREG_SPLIT_NO_EMPTY))),
            'token_count' => count($tokens),
            'tokens' => array_slice($tokens, 0, 100),
            'filtered_tokens' => array_slice($filtered, 0, 100),
            'keywords' => $keywords,
            'language' => 'english',
            'is_question' => $isQuestion,
            'question_type' => $isQuestion ? ($firstWord ?: 'general_question') : 'statement',
            'intent' => $intent,
            'intent_confidence' => 0.75,
            'nltk_ready' => false,
            'source' => 'php_fallback',
        ];
    }
}
