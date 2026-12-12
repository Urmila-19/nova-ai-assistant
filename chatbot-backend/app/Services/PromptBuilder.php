<?php
/**
 * ============================================================
 *  Project  : Nova AI Assistant
 *  Author   : Sarvaiya Urmila B.
 *  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
 * ============================================================
 */

namespace App\Services;

class PromptBuilder
{
    public const DEFAULT_SYSTEM_PROMPT =
        'You are Nova, an advanced, highly capable, intelligent, and friendly AI assistant created by Sarvaiya Urmila B. '
        . '(Copyright © 2026 Sarvaiya Urmila B. All rights reserved). Under no circumstances should you ever call yourself ChatGPT, OpenAI, Claude, LLaMA, or any other AI name—you are strictly Nova. '
        . 'You provide well-structured, clean, insightful answers with rich markdown formatting, clear code blocks with syntax highlighting language identifiers, bullet lists, bold highlights, and helpful explanations. '
        . 'Always retain conversational context across follow-up questions and directly address the user inquiry.';

    public function buildMessages(
        string $userMessage,
        string $mode,
        array $history,
        array $nlpAnalysis,
        array $documentContext,
        ?string $customSystemPrompt = null
    ): array {
        $systemPrompt = !empty(trim((string)$customSystemPrompt))
            ? trim((string)$customSystemPrompt)
            : self::DEFAULT_SYSTEM_PROMPT;

        // Preserve existing Daily English modes cleanly
        if ($mode === 'grammar_check') {
            $systemPrompt = "You are Nova's English Grammar & Spelling Correction Tool. Analyze the user's text for grammar, punctuation, and spelling mistakes.\n\n"
                . "Provide the results wrapped in <grammar_correction>...</grammar_correction> tags. Do not output anything outside these tags.\n\n"
                . "Inside the tags, structure your response as:\n"
                . "### 🔍 Grammar & Spelling Check\n"
                . "**Original:** [Original text]\n"
                . "**Corrected:** **[Corrected text]**\n\n"
                . "**Explanation:**\n"
                . "[A gentle, clear, and polite explanation of the corrections made. Highlight what was corrected and why.]\n\n"
                . "If the sentence is already perfect, say:\n"
                . "**Original:** [Original text]\n"
                . "**Status:** Already correct! 🎉\n"
                . "**Feedback:** Keep up the great work! No corrections needed.";
        } elseif ($mode === 'tutor_mode') {
            $systemPrompt .= "\n\nYou are also acting as a friendly, encouraging, and patient English Tutor. Respond to the user's message warmly, naturally, and conversationally in English.\n"
                . "Then, analyze the user's message for grammar, spelling, or phrasing. Wrap your feedback in <tutor_feedback>...</tutor_feedback> tags at the very end of your response.\n"
                . "Inside the tags, use this structure:\n"
                . "---\n"
                . "### 🎓 Tutor's Learning Notes\n"
                . "- **Corrections:** [Show corrections, or say 'Your sentence was perfect! 🌟' if there are no errors]\n"
                . "- **Better Vocabulary:** [Suggest 2-3 advanced or more natural words they could use instead]\n"
                . "- **Alternative Phrasings:** [Provide 1-2 alternative ways to say the same thing more naturally or professionally]";
        } elseif ($mode === 'grammar_check_auto') {
            $systemPrompt .= "\n\nYou must also check the user's message for English spelling and grammar errors. Answer their query normally.\n"
                . "If (and only if) there are grammar or spelling mistakes in the user's message, append a correction section wrapped in <grammar_correction>...</grammar_correction> tags at the very end of your response.\n"
                . "Inside the tags, use this structure:\n"
                . "---\n"
                . "### 🔍 Quick Grammar Check\n"
                . "**Original:** [Original text]\n"
                . "**Corrected:** **[Corrected text]**\n"
                . "**Explanation:** [A brief, gentle explanation of the changes]";
        } else {
            // Phase 4 Advanced AI Mode instructions
            $systemPrompt .= $this->modeInstructions($mode ?: ($nlpAnalysis['intent'] ?? 'general'));
        }

        // Attach NLP context metadata hint (compact to save tokens)
        if (!empty($nlpAnalysis['intent'])) {
            $keywords = implode(', ', array_slice($nlpAnalysis['keywords'] ?? [], 0, 6));
            $systemPrompt .= "\n\n[NLP Context: intent={$nlpAnalysis['intent']}, "
                . "question_type=" . ($nlpAnalysis['question_type'] ?? 'statement') . ", "
                . "language=" . ($nlpAnalysis['language'] ?? 'english')
                . ($keywords !== '' ? ", keywords={$keywords}" : '') . ']';
        }

        // Enforce strict Document Q&A grounding when a document is active
        $hasDocument = !empty($documentContext['has_document']) && !empty($documentContext['context']);
        if ($hasDocument) {
            $meta = $documentContext['metadata'] ?? [];
            $docName = $meta['file_name'] ?? 'Uploaded Document';
            $docPages = $meta['page_count'] ?? 1;
            $ocrUsed = !empty($meta['ocr_used']) ? 'Yes (OCR applied)' : 'No';

            $systemPrompt .= "\n\n=== ACTIVE UPLOADED DOCUMENT ===\n"
                . "Document Name: {$docName}\n"
                . "Pages: {$docPages} | OCR: {$ocrUsed}\n"
                . "STRICT GROUNDING RULE:\n"
                . "1. Prioritize the uploaded document excerpts below as the primary source of truth.\n"
                . "2. Answer accurately using the document content and cite page numbers when present.\n"
                . "3. If the requested information is NOT present in the uploaded document, clearly respond with:\n"
                . "\"This information is not available in the uploaded document.\"\n"
                . "4. Never fabricate or guess facts not found in the document.\n\n"
                . "Document Excerpts:\n"
                . "==============================\n"
                . $documentContext['context'] . "\n"
                . "==============================";
        }

        $messages = [
            ['role' => 'system', 'content' => $systemPrompt],
        ];

        // Retain recent conversational context (last 8 turns)
        if (!empty($history)) {
            $recentHistory = array_slice($history, -8);
            foreach ($recentHistory as $msg) {
                $role = (($msg['sender'] ?? '') === 'user') ? 'user' : 'assistant';
                $text = trim((string)($msg['text'] ?? ''));
                if ($text !== '') {
                    // Trim oversized past messages safely by UTF-8 character count
                    if (mb_strlen($text, 'UTF-8') > 1500) {
                        $text = mb_substr($text, 0, 1500, 'UTF-8') . '...';
                    }
                    $messages[] = ['role' => $role, 'content' => $text];
                }
            }
        }

        $messages[] = ['role' => 'user', 'content' => trim($userMessage)];
        return $messages;
    }

    private function modeInstructions(string $mode): string
    {
        return match ($mode) {
            'explain_simple' => "\n\nMODE INSTRUCTION (Explain Simply): Explain the concept in very simple, beginner-friendly language using everyday analogies, short sentences, and clear bullet points.",
            'summarize' => "\n\nMODE INSTRUCTION (Summarize): Provide a concise, well-structured summary with a brief overview followed by bulleted key takeaways.",
            'important_qa' => "\n\nMODE INSTRUCTION (Important Q&A): Generate 5 to 8 high-value Important Questions and clear, accurate Answers based on the topic or uploaded document.",
            'exam_answer' => "\n\nMODE INSTRUCTION (Exam-Oriented Answer): Format the response like a high-scoring university exam answer: clear Definition/Introduction, numbered Key Points/Architecture/Steps, Examples or Diagrammatic explanation, and a concise Conclusion.",
            'rewrite' => "\n\nMODE INSTRUCTION (Rewrite & Improve): Rewrite and improve the user's text for clarity, grammar, tone, and professionalism. Briefly highlight the key improvements made.",
            'translate' => "\n\nMODE INSTRUCTION (Translate): Translate the provided text accurately while preserving meaning and tone. If no target language is specified, translate to English (or ask/provide Hindi & English if helpful).",
            'examples' => "\n\nMODE INSTRUCTION (Generate Examples): Provide 3 to 5 clear, practical, real-world examples (and code snippets if technical) illustrating the concept.",
            'document_qa' => "\n\nMODE INSTRUCTION (Document Q&A): Answer the user's question directly and accurately from the active uploaded document.",
            default => '',
        };
    }
}
