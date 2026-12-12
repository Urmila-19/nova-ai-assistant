// ============================================================
//  Project  : Nova AI Assistant
//  Author   : Sarvaiya Urmila B.
//  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
// ============================================================

export type TabType = 'chat' | 'english';
export type EnglishSubTab = 'grammar' | 'tutor';
export type ThemeMode = 'dark' | 'light';
export type TutorStatus = 'idle' | 'listening' | 'thinking' | 'speaking';

export type AIMode =
  | 'general'
  | 'document_qa'
  | 'explain_simple'
  | 'summarize'
  | 'important_qa'
  | 'exam_answer'
  | 'rewrite'
  | 'translate'
  | 'examples';

export interface TutorTurn {
  id: string;
  sender: 'user' | 'tutor';
  text: string;
  timestamp: string;
}

export interface UserProfile {
  id: number | string;
  name: string;
  email: string;
  avatar_url?: string;
  google_id?: string;
  token?: string;
}

export interface ActiveDocumentInfo {
  document_id: string;
  file_name: string;
  file_type: string;
  page_count: number;
  char_count: number;
  chunk_count: number;
  ocr_used: boolean;
  ocr_pages?: number[];
  preview?: string;
  uploaded_at?: number;
}

export interface NLPAnalysisInfo {
  intent: string;
  question_type: string;
  language: string;
  keywords: string[];
  token_count?: number;
  source?: string;
}

export interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  model?: string;
  fileName?: string;
  imageUrl?: string;
  nlp?: NLPAnalysisInfo;
  documentUsed?: boolean;
  isError?: boolean;
  mode?: AIMode;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  messages: Message[];
  activeDocument?: ActiveDocumentInfo | null;
}

export interface AIModel {
  id: string;
  name: string;
  description: string;
  speed: string;
  context_window?: number;
}

export const AI_MODE_OPTIONS: {
  id: AIMode;
  label: string;
  icon: string;
  placeholder: string;
  defaultPrompt: string;
}[] = [
  {
    id: 'general',
    label: 'General AI',
    icon: '✨',
    placeholder: 'Ask Nova AI anything...',
    defaultPrompt: '',
  },
  {
    id: 'document_qa',
    label: 'Doc Q&A',
    icon: '📄',
    placeholder: 'Ask a question about the uploaded document...',
    defaultPrompt: 'Summarize the key information in this uploaded document.',
  },
  {
    id: 'explain_simple',
    label: 'Explain Simply',
    icon: '💡',
    placeholder: 'Topic to explain in simple language...',
    defaultPrompt: 'Explain the main concepts in very simple language.',
  },
  {
    id: 'summarize',
    label: 'Summarize',
    icon: '📝',
    placeholder: 'Paste text or summarize active document...',
    defaultPrompt: 'Provide a concise summary with bulleted key takeaways.',
  },
  {
    id: 'important_qa',
    label: 'Important Q&A',
    icon: '❓',
    placeholder: 'Topic or document for Important Q&A...',
    defaultPrompt: 'Generate important questions and answers from this document.',
  },
  {
    id: 'exam_answer',
    label: 'Exam Answer',
    icon: '🎓',
    placeholder: 'Question for an exam-oriented answer...',
    defaultPrompt: 'Generate structured exam-oriented answers for key topics in this document.',
  },
  {
    id: 'rewrite',
    label: 'Rewrite',
    icon: '✍️',
    placeholder: 'Paste text to rewrite and improve...',
    defaultPrompt: 'Rewrite and improve the clarity of this content.',
  },
  {
    id: 'translate',
    label: 'Translate',
    icon: '🌐',
    placeholder: 'Text to translate (e.g. "Translate to Hindi: ...")...',
    defaultPrompt: 'Translate the key text clearly into English and Hindi.',
  },
  {
    id: 'examples',
    label: 'Examples',
    icon: '🧪',
    placeholder: 'Concept to generate practical examples for...',
    defaultPrompt: 'Provide clear, practical examples for the key concepts.',
  },
];
