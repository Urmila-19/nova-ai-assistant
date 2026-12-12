<?php
/**
 * ============================================================
 *  Project  : Nova AI Assistant
 *  Author   : Sarvaiya Urmila B.
 *  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
 * ============================================================
 */

namespace App\Services;

class GroqAIClient
{
    private string $apiKey;
    private string $endpoint = 'https://api.groq.com/openai/v1/chat/completions';
    private ChatLogger $logger;

    private const VALID_MODELS = [
        'openai/gpt-oss-120b',
        'qwen/qwen3.6-27b',
        'openai/gpt-oss-20b',
        'groq/compound',
        'groq/compound-mini',
    ];

    public function __construct(?string $apiKey = null, ?ChatLogger $logger = null)
    {
        $this->apiKey = $apiKey ?? (getenv('GROQ_API_KEY') ?: ($_ENV['GROQ_API_KEY'] ?? ''));
        $this->logger = $logger ?? new ChatLogger();
    }

    public function isConfigured(): bool
    {
        return !empty($this->apiKey) && str_starts_with($this->apiKey, 'gsk_');
    }

    public function resolveModel(string $requestedModel): string
    {
        if (in_array($requestedModel, self::VALID_MODELS, true)) {
            return $requestedModel;
        }
        return 'openai/gpt-oss-120b';
    }

    public function chat(array $messages, string $model = 'openai/gpt-oss-120b', int $maxTokens = 1024): array
    {
        if (empty($this->apiKey)) {
            $this->logger->error('groq_missing_api_key');
            return [
                'ok' => false,
                'status_code' => 500,
                'reply' => '⚠️ Server Configuration Error: GROQ_API_KEY is not configured in .env.',
                'error' => 'Missing GROQ_API_KEY',
            ];
        }

        $resolvedModel = $this->resolveModel($model);
        $payload = [
            'model' => $resolvedModel,
            'messages' => $messages,
            'temperature' => 0.7,
            'max_tokens' => $maxTokens,
            'top_p' => 0.95,
        ];

        $encodedPayload = json_encode(
            $payload,
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
        );
        if ($encodedPayload === false || $encodedPayload === '') {
            $jsonErr = json_last_error_msg();
            $this->logger->error('groq_payload_encode_error', ['error' => $jsonErr, 'model' => $resolvedModel]);
            return [
                'ok' => false,
                'status_code' => 400,
                'reply' => '⚠️ Failed to encode chat request as valid JSON: ' . $jsonErr,
                'error' => 'Payload JSON encode failed: ' . $jsonErr,
            ];
        }

        $ch = curl_init($this->endpoint);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'Authorization: Bearer ' . $this->apiKey,
            ],
            CURLOPT_POSTFIELDS => $encodedPayload,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => 45,
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => 0,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        curl_close($ch);

        if ($curlError) {
            $this->logger->error('groq_network_error', ['error' => $curlError, 'model' => $resolvedModel]);
            return [
                'ok' => false,
                'status_code' => 502,
                'reply' => '⚠️ Connection Error to AI service: ' . $curlError . '. Please check your internet connection and try again.',
                'error' => $curlError,
            ];
        }

        $decoded = json_decode((string)$response, true);
        if (!is_array($decoded)) {
            $this->logger->error('groq_malformed_response', ['http_code' => $httpCode]);
            return [
                'ok' => false,
                'status_code' => 502,
                'reply' => '⚠️ Received a malformed response from the AI provider. Please try again.',
                'error' => 'Malformed JSON response from AI API',
            ];
        }

        if ($httpCode >= 200 && $httpCode < 300 && isset($decoded['choices'][0]['message']['content'])) {
            $rawReply = (string)$decoded['choices'][0]['message']['content'];
            $cleanReply = preg_replace('/<think>.*?<\/think>/si', '', $rawReply);
            $cleanReply = preg_replace('/<think>.*$/si', '', (string)$cleanReply);
            $cleanReply = trim((string)$cleanReply);

            if ($cleanReply === '') {
                $cleanReply = 'I generated an empty response. Please try rephrasing your question.';
            }

            return [
                'ok' => true,
                'status_code' => 200,
                'reply' => $cleanReply,
                'model' => $resolvedModel,
                'usage' => $decoded['usage'] ?? null,
            ];
        }

        $errorMessage = (string)($decoded['error']['message'] ?? 'Unknown error occurred from AI API');
        $errLower = strtolower($errorMessage);

        $isRateLimit = $httpCode === 429
            || str_contains($errLower, 'rate limit')
            || str_contains($errLower, 'rate_limit')
            || str_contains($errLower, 'tpm')
            || str_contains($errLower, 'tokens per minute')
            || str_contains($errLower, 'quota');

        if ($isRateLimit) {
            $this->logger->warning('groq_rate_limit', ['model' => $resolvedModel, 'error' => $errorMessage]);
            return [
                'ok' => false,
                'status_code' => 429,
                'is_rate_limit' => true,
                'reply' => '⏳ **Rate Limit Reached (8,000 TPM Limit)**: The AI token limit was temporarily reached. Please wait a few seconds before asking another question.',
                'error' => $errorMessage,
            ];
        }

        $this->logger->error('groq_api_error', ['http_code' => $httpCode, 'model' => $resolvedModel, 'error' => $errorMessage]);
        return [
            'ok' => false,
            'status_code' => $httpCode >= 400 ? $httpCode : 500,
            'reply' => '⚠️ AI Service Error: ' . $errorMessage,
            'error' => $errorMessage,
        ];
    }
}
