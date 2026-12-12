<?php
/**
 * Nova AI Assistant - High-Performance OOP Backend Server
 * Compatible with PHP 8.0+ / 8.1 / 8.2 / 8.3 / 8.4
 *
 * Run with: php -S 127.0.0.1:8000 server.php
 */

error_reporting(E_ALL & ~E_DEPRECATED & ~E_USER_DEPRECATED);
ini_set('display_errors', '0');

// Autoload App\Services classes cleanly
spl_autoload_register(function (string $class): void {
    $prefix = 'App\\';
    if (str_starts_with($class, $prefix)) {
        $rel = str_replace('\\', DIRECTORY_SEPARATOR, substr($class, strlen($prefix)));
        $path = __DIR__ . DIRECTORY_SEPARATOR . 'app' . DIRECTORY_SEPARATOR . $rel . '.php';
        if (file_exists($path)) {
            require_once $path;
        }
    }
});

use App\Services\ChatLogger;
use App\Services\ChatManager;
use App\Services\DocumentService;
use App\Services\GroqAIClient;
use App\Services\NLPClient;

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

// ─── CORS Preflight and Headers ───────────────────────────────────────────────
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

function sendJson(array $data, int $statusCode = 200): void
{
    header('Content-Type: application/json; charset=utf-8');
    http_response_code($statusCode);
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($json === false) {
        http_response_code(500);
        echo '{"status":"error","error":"Internal JSON serialization error."}';
        exit;
    }
    echo $json;
    exit;
}

function getRequestInput(): array
{
    $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
    $raw = file_get_contents('php://input');
    $trimmed = trim((string)$raw);

    if (stripos($contentType, 'application/json') !== false || ($trimmed !== '' && ($trimmed[0] === '{' || $trimmed[0] === '['))) {
        if ($trimmed === '') {
            return [];
        }
        $decoded = json_decode($trimmed, true);
        if (json_last_error() !== JSON_ERROR_NONE || !is_array($decoded)) {
            sendJson([
                'status' => 'error',
                'error' => 'Malformed JSON request body: ' . json_last_error_msg(),
                'reply' => '⚠️ Invalid JSON request payload sent to server.',
            ], 400);
        }
        return $decoded;
    }
    return $_POST ?: [];
}

function getDbConnection(): PDO
{
    $dbPath = __DIR__ . '/database/database.sqlite';
    if (!file_exists($dbPath)) {
        @touch($dbPath);
    }
    $pdo = new PDO('sqlite:' . $dbPath);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec("CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        google_id TEXT UNIQUE,
        avatar_url TEXT,
        password TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )");
    return $pdo;
}

$AVAILABLE_MODELS = [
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

// ─── Health Check ─────────────────────────────────────────────────────────────
if ($uri === '/api/health' || $uri === '/health' || $uri === '/api/ping' || $uri === '/') {
    $ai = new GroqAIClient();
    $nlp = new NLPClient();
    sendJson([
        'status' => 'online',
        'app' => 'Nova AI Assistant Backend',
        'version' => '3.0.0',
        'php_version' => PHP_VERSION,
        'groq_configured' => $ai->isConfigured(),
        'nlp_service_online' => $nlp->isHealthy(),
        'supported_documents' => ['pdf', 'docx', 'txt'],
        'timestamp' => time(),
        'default_model' => 'openai/gpt-oss-120b',
        'available_models' => $AVAILABLE_MODELS,
    ]);
}

// ─── List Models ──────────────────────────────────────────────────────────────
if ($uri === '/api/models' || $uri === '/models') {
    sendJson([
        'models' => $AVAILABLE_MODELS,
        'default' => 'openai/gpt-oss-120b',
    ]);
}

// ─── NLP Analyze ──────────────────────────────────────────────────────────────
if ($uri === '/api/nlp/analyze') {
    if ($method !== 'POST') sendJson(['error' => 'Method not allowed'], 405);
    $data = getRequestInput();
    $text = trim((string)($data['text'] ?? ''));
    if ($text === '') {
        sendJson(['status' => 'error', 'message' => 'Text is required for NLP analysis.'], 400);
    }
    $nlp = new NLPClient();
    sendJson([
        'status' => 'success',
        'analysis' => $nlp->analyze($text, (bool)($data['has_document'] ?? false)),
    ]);
}

// ─── Document Upload ──────────────────────────────────────────────────────────
if ($uri === '/api/documents/upload') {
    if ($method !== 'POST') sendJson(['error' => 'Method not allowed'], 405);

    $userId = trim((string)($_POST['user_id'] ?? 'guest')) ?: 'guest';
    $sessionId = trim((string)($_POST['session_id'] ?? 'default')) ?: 'default';

    if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        $errCode = $_FILES['file']['error'] ?? -1;
        sendJson([
            'status' => 'error',
            'message' => $errCode === UPLOAD_ERR_INI_SIZE || $errCode === UPLOAD_ERR_FORM_SIZE
                ? 'Uploaded file exceeds server upload size limit.'
                : 'Please select a valid PDF, DOCX, or TXT file to upload.',
        ], 400);
    }

    $docService = new DocumentService();
    $res = $docService->uploadDocument(
        $userId,
        $sessionId,
        $_FILES['file']['tmp_name'],
        $_FILES['file']['name']
    );

    if (!$res['ok']) {
        sendJson(['status' => 'error', 'message' => $res['message']], $res['status_code']);
    }

    sendJson([
        'status' => 'success',
        'message' => 'Document uploaded and processed successfully.',
        'document' => $res['document'],
    ], 200);
}

// ─── Document Status ──────────────────────────────────────────────────────────
if ($uri === '/api/documents/status') {
    $userId = trim((string)($_GET['user_id'] ?? 'guest')) ?: 'guest';
    $sessionId = trim((string)($_GET['session_id'] ?? 'default')) ?: 'default';
    $docService = new DocumentService();
    sendJson($docService->getStatus($userId, $sessionId));
}

// ─── Document Remove ──────────────────────────────────────────────────────────
if ($uri === '/api/documents/remove') {
    if ($method !== 'POST') sendJson(['error' => 'Method not allowed'], 405);
    $data = getRequestInput();
    $userId = trim((string)($data['user_id'] ?? 'guest')) ?: 'guest';
    $sessionId = trim((string)($data['session_id'] ?? 'default')) ?: 'default';
    $docService = new DocumentService();
    $deleted = $docService->deleteDocument($userId, $sessionId);
    sendJson(['status' => 'success', 'deleted' => $deleted]);
}

// ─── Google Sign-In Auth ──────────────────────────────────────────────────────
if ($uri === '/api/auth/google' || $uri === '/auth/google') {
    if ($method !== 'POST') sendJson(['error' => 'Method not allowed'], 405);

    $rawInput = file_get_contents('php://input');
    $data = json_decode((string)$rawInput, true) ?? $_POST;

    $email = strtolower(trim($data['email'] ?? ''));
    $emailRegex = '/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i';
    if (empty($email) || !preg_match($emailRegex, $email)) {
        sendJson(['status' => 'error', 'message' => 'Security Error: Please provide a valid Google email address (e.g. user@gmail.com).'], 422);
    }

    $name = !empty($data['name']) ? trim($data['name']) : explode('@', $email)[0];
    $googleId = !empty($data['google_id']) ? trim($data['google_id']) : ('google_' . md5($email));
    $avatarUrl = !empty($data['avatar_url']) ? trim($data['avatar_url']) : ('https://ui-avatars.com/api/?name=' . urlencode($name) . '&background=6366f1&color=ffffff&bold=true');

    try {
        $pdo = getDbConnection();
        $stmt = $pdo->prepare("SELECT * FROM users WHERE email = :email OR google_id = :google_id LIMIT 1");
        $stmt->execute([':email' => $email, ':google_id' => $googleId]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            $insertStmt = $pdo->prepare("INSERT INTO users (name, email, google_id, avatar_url, created_at, updated_at) VALUES (:name, :email, :google_id, :avatar_url, datetime('now'), datetime('now'))");
            $insertStmt->execute([
                ':name' => $name,
                ':email' => $email,
                ':google_id' => $googleId,
                ':avatar_url' => $avatarUrl,
            ]);
            $userId = (int)$pdo->lastInsertId();
            $user = [
                'id' => $userId,
                'name' => $name,
                'email' => $email,
                'google_id' => $googleId,
                'avatar_url' => $avatarUrl,
            ];
        } else {
            $updateStmt = $pdo->prepare("UPDATE users SET name = :name, avatar_url = :avatar_url, google_id = :google_id, updated_at = datetime('now') WHERE id = :id");
            $updateStmt->execute([
                ':name' => $name,
                ':avatar_url' => $avatarUrl,
                ':google_id' => $googleId,
                ':id' => $user['id'],
            ]);
            $user['name'] = $name;
            $user['avatar_url'] = $avatarUrl;
            $user['google_id'] = $googleId;
        }

        $token = 'nova_sanctum_token_' . bin2hex(random_bytes(16));

        sendJson([
            'status' => 'success',
            'message' => 'Google Authentication Successful',
            'user' => [
                'id' => (int)$user['id'],
                'name' => $user['name'],
                'email' => $user['email'],
                'avatar_url' => $user['avatar_url'],
                'google_id' => $user['google_id'],
            ],
            'token' => $token,
        ], 200);
    } catch (Exception $e) {
        sendJson(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()], 500);
    }
}

// ─── Email Login ──────────────────────────────────────────────────────────────
if ($uri === '/api/auth/login' || $uri === '/auth/login') {
    if ($method !== 'POST') sendJson(['error' => 'Method not allowed'], 405);

    $data = getRequestInput();
    $email = strtolower(trim($data['email'] ?? ''));
    $password = $data['password'] ?? '';

    if (empty($email) || empty($password)) {
        sendJson(['status' => 'error', 'message' => 'Email and password are required'], 422);
    }

    try {
        $pdo = getDbConnection();
        $stmt = $pdo->prepare("SELECT * FROM users WHERE email = :email LIMIT 1");
        $stmt->execute([':email' => $email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user || !password_verify($password, $user['password'] ?? '')) {
            sendJson(['status' => 'error', 'message' => 'Invalid email or password credentials'], 401);
        }

        $token = 'nova_sanctum_token_' . bin2hex(random_bytes(16));

        sendJson([
            'status' => 'success',
            'message' => 'Logged in successfully',
            'user' => [
                'id' => (int)$user['id'],
                'name' => $user['name'],
                'email' => $user['email'],
                'avatar_url' => $user['avatar_url'] ?: ('https://ui-avatars.com/api/?name=' . urlencode($user['name']) . '&background=6366f1&color=ffffff&bold=true'),
                'google_id' => $user['google_id'],
            ],
            'token' => $token,
        ], 200);
    } catch (Exception $e) {
        sendJson(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()], 500);
    }
}

// ─── Register ─────────────────────────────────────────────────────────────────
if ($uri === '/api/auth/register' || $uri === '/auth/register') {
    if ($method !== 'POST') sendJson(['error' => 'Method not allowed'], 405);

    $data = getRequestInput();
    $email = strtolower(trim($data['email'] ?? ''));
    $name = trim($data['name'] ?? '');
    $password = $data['password'] ?? '';

    if (empty($email) || empty($name) || empty($password)) {
        sendJson(['status' => 'error', 'message' => 'All fields (name, email, password) are required'], 422);
    }

    try {
        $pdo = getDbConnection();
        $stmt = $pdo->prepare("SELECT id FROM users WHERE email = :email LIMIT 1");
        $stmt->execute([':email' => $email]);
        if ($stmt->fetch()) {
            sendJson(['status' => 'error', 'message' => 'An account with this email already exists'], 409);
        }

        $hash = password_hash($password, PASSWORD_BCRYPT);
        $avatarUrl = 'https://ui-avatars.com/api/?name=' . urlencode($name) . '&background=6366f1&color=ffffff&bold=true';

        $insertStmt = $pdo->prepare("INSERT INTO users (name, email, password, avatar_url, created_at, updated_at) VALUES (:name, :email, :password, :avatar_url, datetime('now'), datetime('now'))");
        $insertStmt->execute([
            ':name' => $name,
            ':email' => $email,
            ':password' => $hash,
            ':avatar_url' => $avatarUrl,
        ]);

        $userId = (int)$pdo->lastInsertId();
        $token = 'nova_sanctum_token_' . bin2hex(random_bytes(16));

        sendJson([
            'status' => 'success',
            'message' => 'Registration successful',
            'user' => [
                'id' => $userId,
                'name' => $name,
                'email' => $email,
                'avatar_url' => $avatarUrl,
            ],
            'token' => $token,
        ], 201);
    } catch (Exception $e) {
        sendJson(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()], 500);
    }
}

// ─── Logout ───────────────────────────────────────────────────────────────────
if ($uri === '/api/auth/logout' || $uri === '/auth/logout') {
    sendJson(['status' => 'success', 'message' => 'Logged out successfully'], 200);
}

// ─── Chat Completion ──────────────────────────────────────────────────────────
if ($uri === '/api/chat' || $uri === '/chat') {
    if ($method !== 'POST') {
        sendJson(['error' => 'Method not allowed. Use POST.'], 405);
    }

    $input = getRequestInput();
    $userId = trim((string)($input['user_id'] ?? 'guest')) ?: 'guest';
    $sessionId = trim((string)($input['session_id'] ?? 'default')) ?: 'default';

    if (!empty($_FILES['file']) && $_FILES['file']['error'] === UPLOAD_ERR_OK) {
        $docService = new DocumentService();
        $uploadRes = $docService->uploadDocument(
            $userId,
            $sessionId,
            $_FILES['file']['tmp_name'],
            $_FILES['file']['name']
        );
        if (!$uploadRes['ok']) {
            sendJson([
                'status' => 'error',
                'reply' => '⚠️ Document Error: ' . $uploadRes['message'],
                'error' => $uploadRes['message'],
            ], $uploadRes['status_code']);
        }
    }

    $logger = new ChatLogger();
    $manager = new ChatManager($logger);
    $result = $manager->handleChat($input);
    sendJson($result['body'], $result['http_code']);
}

// ─── Default 404 ──────────────────────────────────────────────────────────────
sendJson([
    'error' => 'Endpoint not found',
    'requested_uri' => $uri,
    'supported_endpoints' => [
        '/api/health',
        '/api/models',
        '/api/chat',
        '/api/nlp/analyze',
        '/api/documents/upload',
        '/api/documents/status',
        '/api/documents/remove',
        '/api/auth/google',
        '/api/auth/login',
        '/api/auth/register',
        '/api/auth/logout',
    ],
], 404);
