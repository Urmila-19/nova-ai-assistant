<?php
/**
 * ============================================================
 *  Project  : Nova AI Assistant
 *  Author   : Sarvaiya Urmila B.
 *  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
 *
 *  This source code is the exclusive intellectual property of
 *  Sarvaiya Urmila B. Unauthorized copying, distribution, or
 *  modification of this file, in whole or in part, is strictly
 *  prohibited without the prior written consent of the author.
 * ============================================================
 */

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class ChatbotController extends Controller
{
    private array $models = [
        [
            'id' => 'openai/gpt-oss-120b',
            'name' => 'GPT-OSS 120B (Deep Reasoning)',
            'description' => 'Flagship 120B parameter model. Superb logic, coding, and comprehension.',
            'speed' => 'Fast',
            'context_window' => 128000
        ],
        [
            'id' => 'qwen/qwen3.6-27b',
            'name' => 'Qwen 3.6 27B (Versatile & Multilingual)',
            'description' => 'High-accuracy reasoning and outstanding multilingual support.',
            'speed' => 'Ultra Fast',
            'context_window' => 128000
        ],
        [
            'id' => 'openai/gpt-oss-20b',
            'name' => 'GPT-OSS 20B (Instant & Lightweight)',
            'description' => 'Lightning fast responses with high conversational agility.',
            'speed' => 'Blazing Fast',
            'context_window' => 128000
        ],
        [
            'id' => 'groq/compound',
            'name' => 'Groq Compound AI',
            'description' => 'Multi-expert reasoning for balanced problem solving.',
            'speed' => 'Fast',
            'context_window' => 64000
        ]
    ];

    public function healthCheck()
    {
        $apiKey = env('GROQ_API_KEY');
        return response()->json([
            'status' => 'online',
            'app' => 'Nova AI Assistant Backend (Laravel)',
            'version' => '2.0.0',
            'php_version' => PHP_VERSION,
            'groq_configured' => !empty($apiKey),
            'timestamp' => time(),
            'default_model' => 'openai/gpt-oss-120b',
            'available_models' => $this->models
        ]);
    }

    public function getModels()
    {
        return response()->json([
            'models' => $this->models,
            'default' => 'openai/gpt-oss-120b'
        ]);
    }

    public function sendMessage(Request $request)
    {
        $userMessage = $request->input('message', '');
        $model = $request->input('model', 'openai/gpt-oss-120b');
        $systemPrompt = $request->input('system_prompt', 'You are Nova, an advanced, highly capable, intelligent, and friendly AI assistant created by Sarvaiya Urmila B. You provide well-structured, clean, insightful answers with rich markdown formatting, clear code blocks with syntax highlighting language identifiers, bullet lists, bold highlights, and helpful explanations. Always be polite, professional, and directly address the user inquiry. Mention your creator Sarvaiya Urmila B. when asked about your identity.');
        $history = $request->input('history', []);
        if (is_string($history)) {
            $history = json_decode($history, true) ?: [];
        }

        $fileContent = '';
        $fileName = '';

        // Check if a file is uploaded
        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $fileName = $file->getClientOriginalName();
            $extension = strtolower($file->getClientOriginalExtension());
            $filePath = $file->getRealPath();

            // Text extraction based on file type
            if (in_array($extension, ['txt', 'csv', 'json', 'md', 'xml', 'html', 'js', 'ts', 'jsx', 'tsx', 'php', 'py', 'java', 'c', 'cpp', 'css', 'sql', 'sh', 'env', 'yaml', 'yml'])) {
                $fileContent = @file_get_contents($filePath);
                if (strlen($fileContent) > 50000) {
                    $fileContent = substr($fileContent, 0, 50000) . "\n... [Content truncated due to size limit]";
                }
            } elseif ($extension === 'docx') {
                $fileContent = $this->readDocx($filePath);
            } else {
                $fileContent = "[Uploaded file: " . $fileName . "]";
            }
        }

        // Combine user message and extracted file content
        $currentTurnContent = trim($userMessage);
        if (!empty($fileContent)) {
            $currentTurnContent .= "\n\n📄 **Attached Document / File (" . $fileName . "):**\n```\n" . $fileContent . "\n```";
        }

        if (empty($currentTurnContent) && empty($history)) {
            return response()->json(['error' => 'Message or file content is required'], 400);
        }

        $apiKey = env('GROQ_API_KEY');
        if (empty($apiKey)) {
            return response()->json([
                'reply' => '⚠️ Server Error: GROQ_API_KEY not found in .env',
                'error' => 'Missing API key'
            ], 500);
        }

        // Build messages array
        $groqMessages = [];
        $groqMessages[] = [
            'role' => 'system',
            'content' => $systemPrompt
        ];

        if (!empty($history) && is_array($history)) {
            $recentHistory = array_slice($history, -20);
            foreach ($recentHistory as $msg) {
                $role = ($msg['sender'] ?? '') === 'user' ? 'user' : 'assistant';
                $text = trim($msg['text'] ?? '');
                if (!empty($text)) {
                    $groqMessages[] = [
                        'role' => $role,
                        'content' => $text
                    ];
                }
            }
        }

        if (!empty($currentTurnContent)) {
            $groqMessages[] = [
                'role' => 'user',
                'content' => $currentTurnContent
            ];
        }

        $response = Http::withHeaders([
            'Content-Type' => 'application/json',
            'Authorization' => 'Bearer ' . $apiKey,
        ])->post("https://api.groq.com/openai/v1/chat/completions", [
            'model' => $model,
            'messages' => $groqMessages,
            'temperature' => 0.7,
            'max_tokens' => 4096,
            'top_p' => 0.95
        ]);

        if ($response->successful()) {
            $data = $response->json();
            $rawReply = $data['choices'][0]['message']['content'] ?? "Sorry, I couldn't understand that.";
            
            // Think tag cleanup
            $cleanReply = preg_replace('/<think>.*?<\/think>/si', '', $rawReply);
            $cleanReply = preg_replace('/<think>.*$/si', '', $cleanReply);
            $cleanReply = trim($cleanReply);
            
            return response()->json([
                'reply' => $cleanReply,
                'model' => $model,
                'usage' => $data['usage'] ?? null
            ], 200);
        }

        return response()->json([
            'reply' => '⚠️ AI Error: ' . ($response->json()['error']['message'] ?? 'Unknown error'),
            'error' => $response->json()['error']['message'] ?? 'Unknown error'
        ], 500);
    }

    // Helper method to read .docx files safely
    private function readDocx($filename)
    {
        $content = '';
        if (!class_exists('\ZipArchive')) {
            return "[DOCX: ZipArchive extension not loaded in PHP]";
        }
        $zip = new \ZipArchive();
        if ($zip->open($filename) === TRUE) {
            if (($index = $zip->locateName('word/document.xml')) !== FALSE) {
                $data = $zip->getFromIndex($index);
                $cleanXml = strip_tags($data);
                $cleanXml = preg_replace('/\s+/', ' ', $cleanXml);
                $content = trim($cleanXml);
            }
            $zip->close();
        }
        return $content ?: "[Document uploaded, but text could not be extracted]";
    }
}