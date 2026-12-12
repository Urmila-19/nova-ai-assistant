<?php

namespace Tests\Unit;

use App\Services\ChatLogger;
use App\Services\ChatManager;
use App\Services\DocumentService;
use App\Services\GroqAIClient;
use App\Services\NLPClient;
use App\Services\PromptBuilder;
use PHPUnit\Framework\TestCase;

class NovaServicesTest extends TestCase
{
    public function test_empty_message_is_rejected(): void
    {
        $manager = new ChatManager();
        $res = $manager->handleChat(['message' => '   ']);
        $this->assertEquals(400, $res['http_code']);
        $this->assertEquals('error', $res['body']['status']);

        // Even when history is present, empty message must be rejected
        $resWithHist = $manager->handleChat([
            'message' => '',
            'history' => [['sender' => 'user', 'text' => 'hi']],
        ]);
        $this->assertEquals(400, $resWithHist['http_code']);
        $this->assertEquals('error', $resWithHist['body']['status']);
    }

    public function test_prompt_builder_preserves_valid_utf8_when_truncating_long_history(): void
    {
        $builder = new PromptBuilder();
        $longUtf8Msg = str_repeat('a', 1499) . '👋🎓🚀' . str_repeat('b', 100);
        $msgs = $builder->buildMessages(
            'hi',
            '',
            [['sender' => 'assistant', 'text' => $longUtf8Msg]],
            ['intent' => 'greeting', 'question_type' => 'statement', 'language' => 'english', 'keywords' => ['hi']],
            ['has_document' => false, 'context' => '', 'metadata' => null]
        );

        $encoded = json_encode($msgs, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $this->assertNotFalse($encoded, 'Truncated history must remain valid UTF-8 for json_encode');
        $this->assertTrue(mb_check_encoding($msgs[1]['content'], 'UTF-8'));
    }

    public function test_oversized_message_is_rejected(): void
    {
        $manager = new ChatManager();
        $res = $manager->handleChat(['message' => str_repeat('a', 16050)]);
        $this->assertEquals(422, $res['http_code']);
        $this->assertEquals('error', $res['body']['status']);
    }

    public function test_nlp_fallback_pipeline(): void
    {
        $nlp = new NLPClient('http://127.0.0.1:59999'); // unreachable -> PHP fallback
        $analysis = $nlp->analyze('Explain photosynthesis in simple language');
        $this->assertEquals('explain_simple', $analysis['intent']);
        $this->assertContains('photosynthesis', $analysis['keywords']);
        $this->assertEquals('php_fallback', $analysis['source']);
    }

    public function test_prompt_builder_enforces_document_grounding_rule(): void
    {
        $builder = new PromptBuilder();
        $msgs = $builder->buildMessages(
            'What is the deadline?',
            'document_qa',
            [['sender' => 'user', 'text' => 'Hi'], ['sender' => 'assistant', 'text' => 'Hello!']],
            ['intent' => 'document_qa', 'question_type' => 'what', 'language' => 'english', 'keywords' => ['deadline']],
            [
                'has_document' => true,
                'context' => 'The project focuses on NLP and OCR.',
                'metadata' => ['file_name' => 'spec.pdf', 'page_count' => 2, 'ocr_used' => false],
            ]
        );

        $this->assertEquals('system', $msgs[0]['role']);
        $this->assertStringContainsString('This information is not available in the uploaded document.', $msgs[0]['content']);
        $this->assertStringContainsString('spec.pdf', $msgs[0]['content']);
        $this->assertEquals('user', $msgs[count($msgs) - 1]['role']);
    }

    public function test_document_validation_rejects_invalid_and_empty_files(): void
    {
        $docService = new DocumentService();
        $badExt = $docService->validateUpload('virus.exe', 1024);
        $this->assertNotNull($badExt);
        $this->assertStringContainsString('Unsupported file type', $badExt);

        $empty = $docService->validateUpload('notes.txt', 0);
        $this->assertNotNull($empty);
        $this->assertStringContainsString('empty', strtolower($empty));

        $valid = $docService->validateUpload('notes.pdf', 2048);
        $this->assertNull($valid);
    }

    public function test_groq_client_handles_missing_key_safely(): void
    {
        $client = new GroqAIClient('', new ChatLogger());
        $res = $client->chat([['role' => 'user', 'content' => 'Hello']]);
        $this->assertFalse($res['ok']);
        $this->assertEquals(500, $res['status_code']);
        $this->assertStringContainsString('GROQ_API_KEY', $res['reply']);
    }
}
