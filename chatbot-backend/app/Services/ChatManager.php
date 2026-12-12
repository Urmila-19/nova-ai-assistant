<?php
/**
 * ============================================================
 *  Project  : Nova AI Assistant
 *  Author   : Sarvaiya Urmila B.
 *  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
 * ============================================================
 */

namespace App\Services;

class ChatManager
{
    private ChatLogger $logger;
    private NLPClient $nlpClient;
    private DocumentService $documentService;
    private PromptBuilder $promptBuilder;
    private GroqAIClient $aiClient;

    public function __construct(
        ?ChatLogger $logger = null,
        ?NLPClient $nlpClient = null,
        ?DocumentService $documentService = null,
        ?PromptBuilder $promptBuilder = null,
        ?GroqAIClient $aiClient = null
    ) {
        $this->logger = $logger ?? new ChatLogger();
        $this->nlpClient = $nlpClient ?? new NLPClient(null, $this->logger);
        $this->documentService = $documentService ?? new DocumentService(null, $this->logger);
        $this->promptBuilder = $promptBuilder ?? new PromptBuilder();
        $this->aiClient = $aiClient ?? new GroqAIClient(null, $this->logger);
    }

    public function handleChat(array $input): array
    {
        $userMessage = trim((string)($input['message'] ?? ''));
        $model = (string)($input['model'] ?? 'openai/gpt-oss-120b');
        $mode = trim((string)($input['mode'] ?? ''));
        $customSystemPrompt = $input['system_prompt'] ?? null;
        $history = $input['history'] ?? [];
        $userId = trim((string)($input['user_id'] ?? 'guest')) ?: 'guest';
        $sessionId = trim((string)($input['session_id'] ?? 'default')) ?: 'default';
        $inlineDocText = trim((string)($input['inline_document_text'] ?? ''));
        $inlineDocName = trim((string)($input['inline_document_name'] ?? ''));

        if (is_string($history)) {
            $parsed = json_decode($history, true);
            $history = is_array($parsed) ? $parsed : [];
        }
        if (!is_array($history)) {
            $history = [];
        }

        if ($userMessage === '') {
            return [
                'http_code' => 400,
                'body' => [
                    'status' => 'error',
                    'error' => 'Message cannot be empty.',
                    'reply' => '⚠️ Please enter a message before sending.',
                ],
            ];
        }

        if (mb_strlen($userMessage, 'UTF-8') > 16000) {
            return [
                'http_code' => 422,
                'body' => [
                    'status' => 'error',
                    'error' => 'Message exceeds 16,000 character limit.',
                    'reply' => '⚠️ Your message is too long. Please shorten it or upload it as a TXT/PDF/DOCX document.',
                ],
            ];
        }

        // Check active document status for (user_id, session_id)
        $docStatus = $this->documentService->getStatus($userId, $sessionId);
        $hasDoc = !empty($docStatus['has_document']) || $inlineDocText !== '';

        // Run NLP pipeline
        $nlpAnalysis = $this->nlpClient->analyze($userMessage, $hasDoc);
        $effectiveIntent = $mode !== '' ? $mode : ($nlpAnalysis['intent'] ?? 'general');

        // Retrieve relevant document context via RAG (if a document is active in this session)
        $documentContext = ['has_document' => false, 'context' => '', 'metadata' => null];
        if (!empty($docStatus['has_document'])) {
            $documentContext = $this->documentService->retrieveContext(
                $userId,
                $sessionId,
                $userMessage,
                $effectiveIntent
            );
        } elseif ($inlineDocText !== '') {
            $documentContext = [
                'has_document' => true,
                'context' => mb_substr($inlineDocText, 0, 7500, 'UTF-8'),
                'metadata' => [
                    'file_name' => $inlineDocName ?: 'Attached Document',
                    'page_count' => 1,
                    'ocr_used' => false,
                ],
                'chunks_used' => 1,
                'retrieval_mode' => 'inline',
            ];
        }

        $messages = $this->promptBuilder->buildMessages(
            $userMessage,
            $mode,
            $history,
            $nlpAnalysis,
            $documentContext,
            is_string($customSystemPrompt) ? $customSystemPrompt : null
        );

        $maxTokens = in_array($effectiveIntent, ['exam_answer', 'important_qa', 'summarize'], true) ? 1400 : 1024;
        $aiResult = $this->aiClient->chat($messages, $model, $maxTokens);

        if (!$aiResult['ok']) {
            return [
                'http_code' => $aiResult['status_code'] ?? 500,
                'body' => [
                    'status' => 'error',
                    'reply' => $aiResult['reply'],
                    'error' => $aiResult['error'] ?? 'AI request failed',
                    'is_rate_limit' => $aiResult['is_rate_limit'] ?? false,
                    'status_code' => $aiResult['status_code'] ?? 500,
                    'nlp' => $nlpAnalysis,
                ],
            ];
        }

        $this->logger->info('chat_completed', [
            'user_id' => $userId,
            'session_id' => $sessionId,
            'model' => $aiResult['model'],
            'intent' => $effectiveIntent,
            'has_document' => !empty($documentContext['has_document']),
        ]);

        return [
            'http_code' => 200,
            'body' => [
                'status' => 'success',
                'reply' => $aiResult['reply'],
                'model' => $aiResult['model'],
                'usage' => $aiResult['usage'] ?? null,
                'nlp' => $nlpAnalysis,
                'document_used' => !empty($documentContext['has_document']),
                'document_meta' => $documentContext['metadata'] ?? null,
                'retrieval_mode' => $documentContext['retrieval_mode'] ?? null,
            ],
        ];
    }
}
