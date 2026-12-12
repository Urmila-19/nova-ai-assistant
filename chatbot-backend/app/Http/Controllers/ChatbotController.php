<?php
/**
 * ============================================================
 *  Project  : Nova AI Assistant
 *  Author   : Sarvaiya Urmila B.
 *  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
 * ============================================================
 */

namespace App\Http\Controllers;

use App\Services\ChatLogger;
use App\Services\ChatManager;
use App\Services\DocumentService;
use App\Services\GroqAIClient;
use App\Services\NLPClient;
use Illuminate\Http\Request;

class ChatbotController extends Controller
{
    private array $models = [
        [
            'id' => 'openai/gpt-oss-120b',
            'name' => 'GPT-OSS 120B (Deep Reasoning)',
            'description' => 'Flagship 120B parameter model. Superb logic, coding, and comprehension.',
            'speed' => 'Fast',
            'context_window' => 128000,
        ],
        [
            'id' => 'qwen/qwen3.6-27b',
            'name' => 'Qwen 3.6 27B (Versatile & Multilingual)',
            'description' => 'High-accuracy reasoning and outstanding multilingual support.',
            'speed' => 'Ultra Fast',
            'context_window' => 128000,
        ],
        [
            'id' => 'openai/gpt-oss-20b',
            'name' => 'GPT-OSS 20B (Instant & Lightweight)',
            'description' => 'Lightning fast responses with high conversational agility.',
            'speed' => 'Blazing Fast',
            'context_window' => 128000,
        ],
        [
            'id' => 'groq/compound',
            'name' => 'Groq Compound AI',
            'description' => 'Multi-expert reasoning for balanced problem solving.',
            'speed' => 'Fast',
            'context_window' => 64000,
        ],
    ];

    public function healthCheck()
    {
        $ai = new GroqAIClient();
        $nlp = new NLPClient();
        return response()->json([
            'status' => 'online',
            'app' => 'Nova AI Assistant Backend (Laravel)',
            'version' => '3.0.0',
            'php_version' => PHP_VERSION,
            'groq_configured' => $ai->isConfigured(),
            'nlp_service_online' => $nlp->isHealthy(),
            'supported_documents' => ['pdf', 'docx', 'txt'],
            'timestamp' => time(),
            'default_model' => 'openai/gpt-oss-120b',
            'available_models' => $this->models,
        ]);
    }

    public function getModels()
    {
        return response()->json([
            'models' => $this->models,
            'default' => 'openai/gpt-oss-120b',
        ]);
    }

    public function analyzeNlp(Request $request)
    {
        $data = $request->isJson() ? $request->json()->all() : $request->all();
        $text = trim((string)($data['text'] ?? ''));
        $hasDocument = (bool)($data['has_document'] ?? false);

        if ($text === '') {
            return response()->json(['status' => 'error', 'message' => 'Text is required.'], 400);
        }

        $nlp = new NLPClient();
        return response()->json([
            'status' => 'success',
            'analysis' => $nlp->analyze($text, $hasDocument),
        ]);
    }

    public function uploadDocument(Request $request)
    {
        $userId = trim((string)$request->input('user_id', 'guest')) ?: 'guest';
        $sessionId = trim((string)$request->input('session_id', 'default')) ?: 'default';

        if (!$request->hasFile('file')) {
            return response()->json([
                'status' => 'error',
                'message' => 'Please select a PDF, DOCX, or TXT file to upload.',
            ], 400);
        }

        $file = $request->file('file');
        if (!$file->isValid()) {
            return response()->json([
                'status' => 'error',
                'message' => 'File upload failed during transfer.',
            ], 400);
        }

        $docService = new DocumentService();
        $res = $docService->uploadDocument(
            $userId,
            $sessionId,
            $file->getRealPath(),
            $file->getClientOriginalName()
        );

        if (!$res['ok']) {
            return response()->json([
                'status' => 'error',
                'message' => $res['message'],
            ], $res['status_code']);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'Document uploaded and processed successfully.',
            'document' => $res['document'],
        ], 200);
    }

    public function documentStatus(Request $request)
    {
        $userId = trim((string)$request->query('user_id', 'guest')) ?: 'guest';
        $sessionId = trim((string)$request->query('session_id', 'default')) ?: 'default';

        $docService = new DocumentService();
        return response()->json($docService->getStatus($userId, $sessionId));
    }

    public function removeDocument(Request $request)
    {
        $data = $request->isJson() ? $request->json()->all() : $request->all();
        $userId = trim((string)($data['user_id'] ?? 'guest')) ?: 'guest';
        $sessionId = trim((string)($data['session_id'] ?? 'default')) ?: 'default';

        $docService = new DocumentService();
        $deleted = $docService->deleteDocument($userId, $sessionId);

        return response()->json([
            'status' => 'success',
            'deleted' => $deleted,
        ]);
    }

    public function sendMessage(Request $request)
    {
        $input = $request->isJson() ? $request->json()->all() : $request->all();

        $userId = trim((string)($input['user_id'] ?? 'guest')) ?: 'guest';
        $sessionId = trim((string)($input['session_id'] ?? 'default')) ?: 'default';

        // Support optional direct file attachment on /api/chat as well
        if ($request->hasFile('file') && $request->file('file')->isValid()) {
            $file = $request->file('file');
            $docService = new DocumentService();
            $uploadRes = $docService->uploadDocument(
                $userId,
                $sessionId,
                $file->getRealPath(),
                $file->getClientOriginalName()
            );
            if (!$uploadRes['ok']) {
                return response()->json([
                    'status' => 'error',
                    'reply' => '⚠️ Document Error: ' . $uploadRes['message'],
                    'error' => $uploadRes['message'],
                ], $uploadRes['status_code']);
            }
        }

        $logger = new ChatLogger();
        $manager = new ChatManager($logger);
        $result = $manager->handleChat($input);

        return response()->json($result['body'], $result['http_code']);
    }
}
