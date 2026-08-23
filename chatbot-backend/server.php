<?php
/**
 * Nova AI Assistant - High-Performance Backend Server
 * Compatible with PHP 8.0+ / 8.1 / 8.2 / 8.3 / 8.4
 * 
 * Run with: php -S 127.0.0.1:8000 server.php
 */

// Enable error reporting
error_reporting(E_ALL & ~E_DEPRECATED & ~E_USER_DEPRECATED);
ini_set('display_errors', '0');

// Load .env variables
$envFile = __DIR__ . '/.env';
$env = [];
if (file_exists($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#')) continue;
        if (str_contains($line, '=')) {
            [$key, $value] = explode('=', $line, 2);
            $key = trim($key);
            $value = trim($value, " \t\n\r\0\x0B\"'");
            $env[$key] = $value;
            putenv("$key=$value");
            $_ENV[$key] = $value;
        }
    }
}

// ─── Handle CORS Preflight and Headers ──────────────────────────────────────────
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, Accept, Origin');
header('Access-Control-Max-Age: 86400');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];

// Helper function to send JSON response
function sendJson($data, $statusCode = 200) {
    header('Content-Type: application/json; charset=utf-8');
    http_response_code($statusCode);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// ─── Available AI Models ────────────────────────────────────────────────────────
$AVAILABLE_MODELS = [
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

// ─── Route: Health Check (GET /api/health or GET /health or GET /) ─────────────
if ($uri === '/api/health' || $uri === '/health' || $uri === '/api/ping' || $uri === '/') {
    $apiKey = getenv('GROQ_API_KEY') ?: ($env['GROQ_API_KEY'] ?? '');
    $hasKey = !empty($apiKey) && str_starts_with($apiKey, 'gsk_');
    
    sendJson([
        'status' => 'online',
        'app' => 'Nova AI Assistant Backend',
        'version' => '2.0.0',
        'php_version' => PHP_VERSION,
        'groq_configured' => $hasKey,
        'timestamp' => time(),
        'default_model' => 'openai/gpt-oss-120b',
        'available_models' => $AVAILABLE_MODELS
    ]);
}

// ─── Route: List Models (GET /api/models) ──────────────────────────────────────
if ($uri === '/api/models' || $uri === '/models') {
    sendJson([
        'models' => $AVAILABLE_MODELS,
        'default' => 'openai/gpt-oss-120b'
    ]);
}

// ─── Document Text Extraction Helpers ──────────────────────────────────────────
function extractDocxText($filePath) {
    $content = '';
    if (!class_exists('ZipArchive')) {
        return "[DOCX: ZipArchive not available in PHP runtime]";
    }
    $zip = new ZipArchive();
    if ($zip->open($filePath) === TRUE) {
        if (($index = $zip->locateName('word/document.xml')) !== FALSE) {
            $data = $zip->getFromIndex($index);
            // Strip XML tags and retain text
            $cleanXml = strip_tags($data);
            $cleanXml = preg_replace('/\s+/', ' ', $cleanXml);
            $content = trim($cleanXml);
        }
        $zip->close();
    }
    return !empty($content) ? $content : "[DOCX text extraction completed with minimal text]";
}

function extractPdfText($filePath) {
    $content = @file_get_contents($filePath);
    if (!$content) return "[PDF: Unable to read file]";

    $text = '';
    if (preg_match_all('/stream[\r\n]+(.*?)[\r\n]+endstream/s', $content, $matches)) {
        foreach ($matches[1] as $stream) {
            $uncompressed = @gzuncompress($stream);
            if ($uncompressed !== false) {
                $stream = $uncompressed;
            }
            if (preg_match_all('/\((.*?)\)\s*T[jJ]/s', $stream, $tMatches)) {
                $text .= implode(' ', $tMatches[1]) . "\n";
            } elseif (preg_match_all('/\[(.*?)\]\s*TJ/s', $stream, $tjMatches)) {
                foreach ($tjMatches[1] as $tj) {
                    if (preg_match_all('/\((.*?)\)/s', $tj, $subMatches)) {
                        $text .= implode('', $subMatches[1]) . ' ';
                    }
                }
                $text .= "\n";
            }
        }
    }
    
    $text = trim(preg_replace('/\s+/', ' ', $text));
    if (!empty($text)) {
        return $text;
    }
    return "[PDF file attached: " . basename($filePath) . " - Document attached successfully]";
}

// ─── Route: Chat Completion (POST /api/chat) ───────────────────────────────────
if ($uri === '/api/chat' || $uri === '/chat') {
    if ($method !== 'POST') {
        sendJson(['error' => 'Method not allowed. Use POST.'], 405);
    }

    $apiKey = getenv('GROQ_API_KEY') ?: ($env['GROQ_API_KEY'] ?? '');
    if (empty($apiKey)) {
        sendJson([
            'reply' => "⚠️ Server Configuration Error: GROQ_API_KEY is not configured in .env. Please add your Groq API key.",
            'error' => 'Missing GROQ_API_KEY'
        ], 500);
    }

    // Retrieve parameters from $_POST or JSON body
    $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
    $userMessage = '';
    $model = 'openai/gpt-oss-120b';
    $systemPrompt = 'You are Nova, an advanced, highly capable, intelligent, and friendly AI assistant created by Sarvaiya Urmila B. You provide well-structured, clean, insightful answers with rich markdown formatting, clear code blocks with syntax highlighting language identifiers, bullet lists, bold highlights, and helpful explanations. Always be polite, professional, and directly address the user inquiry. Mention your creator Sarvaiya Urmila B. when asked about your identity.';
    $history = [];

    if (str_contains($contentType, 'application/json')) {
        $jsonInput = json_decode(file_get_contents('php://input'), true) ?? [];
        $userMessage = $jsonInput['message'] ?? '';
        $model = $jsonInput['model'] ?? $model;
        if (!empty($jsonInput['system_prompt'])) {
            $systemPrompt = $jsonInput['system_prompt'];
        }
        if (!empty($jsonInput['history'])) {
            if (is_array($jsonInput['history'])) {
                $history = $jsonInput['history'];
            } elseif (is_string($jsonInput['history'])) {
                $parsed = json_decode($jsonInput['history'], true);
                if (is_array($parsed)) $history = $parsed;
            }
        }
    } else {
        $userMessage = $_POST['message'] ?? '';
        $model = $_POST['model'] ?? $model;
        if (!empty($_POST['system_prompt'])) {
            $systemPrompt = $_POST['system_prompt'];
        }
        if (!empty($_POST['history'])) {
            if (is_array($_POST['history'])) {
                $history = $_POST['history'];
            } elseif (is_string($_POST['history'])) {
                $parsed = json_decode($_POST['history'], true);
                if (is_array($parsed)) $history = $parsed;
            }
        }
    }

    // Fallback if an unsupported model was passed
    $validModelIds = ['openai/gpt-oss-120b', 'qwen/qwen3.6-27b', 'openai/gpt-oss-20b', 'groq/compound', 'groq/compound-mini'];
    if (!in_array($model, $validModelIds)) {
        $model = 'openai/gpt-oss-120b';
    }

    // Handle uploaded file
    $fileContent = '';
    $fileName = '';
    if (!empty($_FILES['file']) && $_FILES['file']['error'] === UPLOAD_ERR_OK) {
        $file = $_FILES['file'];
        $fileName = $file['name'];
        $filePath = $file['tmp_name'];
        $extension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));

        if (in_array($extension, ['txt', 'csv', 'json', 'md', 'xml', 'html', 'js', 'ts', 'jsx', 'tsx', 'php', 'py', 'java', 'c', 'cpp', 'css', 'sql', 'sh', 'env', 'yaml', 'yml'])) {
            $fileContent = @file_get_contents($filePath);
            if (strlen($fileContent) > 50000) {
                $fileContent = substr($fileContent, 0, 50000) . "\n... [Content truncated due to size limit]";
            }
        } elseif ($extension === 'docx') {
            $fileContent = extractDocxText($filePath);
        } elseif ($extension === 'pdf') {
            $fileContent = extractPdfText($filePath);
        } else {
            $fileContent = "[Attached file: " . htmlspecialchars($fileName) . " (" . $file['size'] . " bytes)]";
        }
    }

    // Combine user message and extracted file content
    $currentTurnContent = trim($userMessage);
    if (!empty($fileContent)) {
        $currentTurnContent .= "\n\n📄 **Attached Document / File (" . $fileName . "):**\n```\n" . $fileContent . "\n```";
    }

    if (empty($currentTurnContent) && empty($history)) {
        sendJson(['error' => 'Message or file is required'], 400);
    }

    // Construct OpenAI-compatible messages payload for Groq
    $groqMessages = [];
    $groqMessages[] = [
        'role' => 'system',
        'content' => $systemPrompt
    ];

    // Append conversation history if provided
    if (!empty($history)) {
        // Keep up to 20 recent messages for optimal context window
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

    // Append the current turn if not already in history
    if (!empty($currentTurnContent)) {
        $groqMessages[] = [
            'role' => 'user',
            'content' => $currentTurnContent
        ];
    }

    // Prepare Groq API Request
    $postData = [
        'model' => $model,
        'messages' => $groqMessages,
        'temperature' => 0.7,
        'max_tokens' => 4096,
        'top_p' => 0.95
    ];

    $ch = curl_init('https://api.groq.com/openai/v1/chat/completions');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'Authorization: Bearer ' . $apiKey
        ],
        CURLOPT_POSTFIELDS => json_encode($postData),
        CURLOPT_TIMEOUT => 60,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => 0
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlError = curl_error($ch);
    curl_close($ch);

    if ($curlError) {
        sendJson([
            'reply' => "⚠️ Connection Error to Groq AI: " . $curlError . ". Please check internet connection.",
            'error' => $curlError
        ], 500);
    }

    $responseData = json_decode($response, true);

    if ($httpCode >= 200 && $httpCode < 300 && isset($responseData['choices'][0]['message']['content'])) {
        $rawReply = $responseData['choices'][0]['message']['content'];

        // Clean any chain-of-thought think tags
        $cleanReply = preg_replace('/<think>.*?<\/think>/si', '', $rawReply);
        $cleanReply = preg_replace('/<think>.*$/si', '', $cleanReply);
        $cleanReply = trim($cleanReply);

        sendJson([
            'reply' => $cleanReply,
            'model' => $model,
            'usage' => $responseData['usage'] ?? null
        ], 200);
    }

    // Handle Groq Error
    $errorMessage = $responseData['error']['message'] ?? 'Unknown error occurred from Groq API';
    sendJson([
        'reply' => "⚠️ AI Service Error: " . $errorMessage,
        'error' => $errorMessage,
        'status_code' => $httpCode
    ], $httpCode >= 400 ? $httpCode : 500);
}

// ─── Default 404 handler ───────────────────────────────────────────────────────
sendJson([
    'error' => 'Endpoint not found',
    'requested_uri' => $uri,
    'supported_endpoints' => ['/api/health', '/api/chat', '/api/models']
], 404);
