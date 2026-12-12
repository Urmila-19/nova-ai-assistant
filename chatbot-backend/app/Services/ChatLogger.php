<?php
/**
 * ============================================================
 *  Project  : Nova AI Assistant
 *  Author   : Sarvaiya Urmila B.
 *  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
 * ============================================================
 */

namespace App\Services;

class ChatLogger
{
    private string $logFile;

    public function __construct(?string $logFile = null)
    {
        $baseDir = dirname(__DIR__, 2);
        $this->logFile = $logFile ?? ($baseDir . '/storage/logs/nova_chat.log');
        $dir = dirname($this->logFile);
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }
    }

    public function info(string $event, array $context = []): void
    {
        $this->write('INFO', $event, $context);
    }

    public function warning(string $event, array $context = []): void
    {
        $this->write('WARNING', $event, $context);
    }

    public function error(string $event, array $context = []): void
    {
        $this->write('ERROR', $event, $context);
    }

    private function write(string $level, string $event, array $context): void
    {
        $sanitized = $this->redactSecrets($context);
        $entry = [
            'timestamp' => date('c'),
            'level' => $level,
            'event' => $event,
            'context' => $sanitized,
        ];
        @file_put_contents(
            $this->logFile,
            json_encode($entry, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . PHP_EOL,
            FILE_APPEND
        );
    }

    private function redactSecrets(array $data): array
    {
        $out = [];
        foreach ($data as $key => $val) {
            $kLower = strtolower((string)$key);
            if (str_contains($kLower, 'key') || str_contains($kLower, 'token') || str_contains($kLower, 'password')) {
                $out[$key] = '[REDACTED]';
            } elseif (is_array($val)) {
                $out[$key] = $this->redactSecrets($val);
            } elseif (is_string($val)) {
                $out[$key] = preg_replace('/gsk_[A-Za-z0-9_-]+/', '[REDACTED_API_KEY]', $val);
            } else {
                $out[$key] = $val;
            }
        }
        return $out;
    }
}
