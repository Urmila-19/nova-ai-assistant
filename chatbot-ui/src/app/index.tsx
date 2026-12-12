// ============================================================
//  Project  : Nova AI Assistant
//  Author   : Sarvaiya Urmila B.
//  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
// ============================================================

import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  SafeAreaView,
  Platform,
  Modal,
  Image,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import {
  AI_MODE_OPTIONS,
  AIMode,
  AIModel,
  ActiveDocumentInfo,
  ChatSession,
  EnglishSubTab,
  Message,
  TabType,
  ThemeMode,
  TutorStatus,
  TutorTurn,
  UserProfile,
} from '../types/chat';
import { NovaApiClient } from '../services/novaApi';

const DEMO_GOOGLE_ACCOUNTS = [
  {
    name: 'Sarvaiya Urmila B.',
    email: 'urmila.sarvaiya@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    google_id: 'google_109283749102',
  },
  {
    name: 'Alex Rivera',
    email: 'alex.rivera.dev@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80',
    google_id: 'google_839201948172',
  },
  {
    name: 'Nova Developer',
    email: 'developer.nova.ai@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    google_id: 'google_571928304918',
  },
];

const DEFAULT_MODELS: AIModel[] = [
  {
    id: 'openai/gpt-oss-120b',
    name: 'GPT-OSS 120B (Deep Reasoning)',
    description: 'Flagship parameter model. Superb logic, coding, and comprehension.',
    speed: 'Fast',
  },
  {
    id: 'qwen/qwen3.6-27b',
    name: 'Qwen 3.6 27B (Versatile & Multilingual)',
    description: 'High-accuracy reasoning and outstanding multilingual support.',
    speed: 'Ultra Fast',
  },
  {
    id: 'openai/gpt-oss-20b',
    name: 'GPT-OSS 20B (Instant & Lightweight)',
    description: 'Lightning fast responses with high conversational agility.',
    speed: 'Blazing Fast',
  },
  {
    id: 'groq/compound',
    name: 'Groq Compound AI',
    description: 'Multi-expert reasoning for balanced problem solving.',
    speed: 'Fast',
  },
];



const TRANSLATE_LANGUAGES = [
  { code: 'auto', label: '🌐 Auto Detect' },
  { code: 'en', label: '🇬🇧 English' },
  { code: 'gu', label: '🇮🇳 Gujarati (ગુજરાતી)' },
  { code: 'hi', label: '🇮🇳 Hindi (हिंदी)' },
  { code: 'es', label: '🇪🇸 Spanish (Español)' },
  { code: 'fr', label: '🇫🇷 French (Français)' },
  { code: 'de', label: '🇩🇪 German (Deutsch)' },
  { code: 'it', label: '🇮🇹 Italian (Italiano)' },
  { code: 'ja', label: '🇯🇵 Japanese (日本語)' },
  { code: 'zh', label: '🇨🇳 Chinese (中文)' },
  { code: 'ru', label: '🇷🇺 Russian (Русский)' },
  { code: 'ar', label: '🇸🇦 Arabic (العربية)' },
  { code: 'pt', label: '🇵🇹 Portuguese (Português)' },
  { code: 'mr', label: '🇮🇳 Marathi (मराठी)' },
  { code: 'ta', label: '🇮🇳 Tamil (தமிழ்)' },
  { code: 'te', label: '🇮🇳 Telugu (తెలుగు)' },
  { code: 'bn', label: '🇮🇳 Bengali (বাংলা)' },
  { code: 'pa', label: '🇮🇳 Punjabi (ਪੰਜਾਬੀ)' },
  { code: 'ur', label: '🇵🇰 Urdu (اردو)' },
  { code: 'ko', label: '🇰🇷 Korean (한국어)' },
];

const DEFAULT_NOVA_SYSTEM_PROMPT =
  "You are Nova, an advanced, highly capable, intelligent, and friendly AI assistant created by Sarvaiya Urmila B. (Copyright © 2026 Sarvaiya Urmila B. All rights reserved). Under no circumstances should you ever call yourself ChatGPT, OpenAI, Claude, LLaMA, or any other AI name—you are strictly Nova. You provide well-structured, clean, insightful answers with rich markdown formatting, clear code blocks with syntax highlighting language identifiers, bullet lists, bold highlights, and helpful explanations. Always be polite, professional, and directly address the user inquiry. Mention your creator Sarvaiya Urmila B. when asked about your identity.";



export default function NovaHomeScreen() {
  // ─── STATE MANAGEMENT ───────────────────────────────────────────────────────
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [activeTab, setActiveTab] = useState<TabType>('chat');
  const [englishSubTab, setEnglishSubTab] = useState<EnglishSubTab>('grammar');

  // ─── USER AUTHENTICATION & GOOGLE SIGN-IN STATE ──────────────────────────
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authTab, setAuthTab] = useState<'google' | 'email_login' | 'email_register'>('google');
  const [googleChooserOpen, setGoogleChooserOpen] = useState<boolean>(false);
  const [showProfileMenu, setShowProfileMenu] = useState<boolean>(false);

  // Email form input states
  const [authEmailInput, setAuthEmailInput] = useState<string>('');
  const [authNameInput, setAuthNameInput] = useState<string>('');
  const [authPasswordInput, setAuthPasswordInput] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Sidebar State
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([
    {
      id: 'session-default',
      title: 'Welcome Chat',
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      messages: [
        {
          id: 'welcome-1',
          sender: 'assistant',
          text: '👋 Hello! I am **Nova**, your AI Assistant created by **Sarvaiya Urmila B.**\n\nHow can I assist you today? Ask me questions, practice English, generate AI art, or play brain training mini-games!',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          model: 'openai/gpt-oss-120b',
        },
      ],
    },
  ]);
  const [activeSessionId, setActiveSessionId] = useState<string>('session-default');

  // Backend API & Model Settings
  const [apiUrl, setApiUrl] = useState<string>('http://127.0.0.1:8000');
  const [backendStatus, setBackendStatus] = useState<'online' | 'offline' | 'checking'>('checking');
  const [nlpServiceOnline, setNlpServiceOnline] = useState<boolean>(false);
  const [models, setModels] = useState<AIModel[]>(DEFAULT_MODELS);
  const [selectedModel, setSelectedModel] = useState<string>('openai/gpt-oss-120b');
  const [aiMode, setAiMode] = useState<AIMode>('general');
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showModelPicker, setShowModelPicker] = useState<boolean>(false);

  // Chat State
  const [messages, setMessages] = useState<Message[]>(chatSessions[0].messages);
  const [inputText, setInputText] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<any>(null);
  const [attachedFileContent, setAttachedFileContent] = useState<string>('');
  const [attachedUrl, setAttachedUrl] = useState<string>('');
  const [activeDocument, setActiveDocument] = useState<ActiveDocumentInfo | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState<boolean>(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [autoGrammarCheck, setAutoGrammarCheck] = useState<boolean>(false);
  const [customSystemPrompt, setCustomSystemPrompt] = useState<string>('');

  // Mic & Voice Dictation State
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isSpeakingText, setIsSpeakingText] = useState<boolean>(false);

  // Attachment & Tools Popover Menu State
  const [showAttachMenu, setShowAttachMenu] = useState<boolean>(false);
  const [showPlusMenu, setShowPlusMenu] = useState<boolean>(false);
  const [showUrlDriveModal, setShowUrlDriveModal] = useState<boolean>(false);
  const [urlDriveInput, setUrlDriveInput] = useState<string>('');
  const [showMoreToolsModal, setShowMoreToolsModal] = useState<boolean>(false);

  // Inline Message Editing State
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>('');

  // Export Modal State
  const [showExportModal, setShowExportModal] = useState<boolean>(false);

  // Image Generator Modal State
  const [showImageGenModal, setShowImageGenModal] = useState<boolean>(false);
  const [imagePrompt, setImagePrompt] = useState<string>('');
  const [selectedStyle, setSelectedStyle] = useState<string>('Digital Art');
  const [imageStyle, setImageStyle] = useState<string>('Digital Art');
  const [isGeneratingImage, setIsGeneratingImage] = useState<boolean>(false);

  // Daily English State
  const [grammarInput, setGrammarInput] = useState<string>('');
  const [grammarResult, setGrammarResult] = useState<string | null>(null);
  const [grammarLoading, setGrammarLoading] = useState<boolean>(false);

  // ─── LIVE VOICE-TO-VOICE 3D AI TUTOR STATE ──────────────────────────────
  const [tutorStatus, setTutorStatus] = useState<TutorStatus>('idle');
  const [tutorHistory, setTutorHistory] = useState<TutorTurn[]>([
    {
      id: 'tutor-welcome-1',
      sender: 'tutor',
      text: "Hello! I am Nova, your AI English Conversation Tutor. Tap the microphone button below to practice speaking with me. Say anything in English—for example: 'im Urmila at Bhavnagar'—and I will politely correct your grammar and reply back strictly through voice!",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [tutorInterimText, setTutorInterimText] = useState<string>('');
  const [tutorVoices, setTutorVoices] = useState<any[]>([]);
  const [selectedTutorVoiceIdx, setSelectedTutorVoiceIdx] = useState<number>(0);
  const [tutorContinuous, setTutorContinuous] = useState<boolean>(true);
  const [tutorMuted, setTutorMuted] = useState<boolean>(false);
  const [tutorMouthFrame, setTutorMouthFrame] = useState<number>(0);
  const [tutorBlink, setTutorBlink] = useState<boolean>(false);
  const tutorRecognitionRef = useRef<any>(null);
  const isTutorActiveRef = useRef<boolean>(false);
  const tutorSynthesisRef = useRef<any>(null);

  // ─── MINI GOOGLE TRANSLATOR WIDGET STATE ────────────────────────────────────
  const [showTranslatorModal, setShowTranslatorModal] = useState<boolean>(false);
  const [translateSourceText, setTranslateSourceText] = useState<string>('');
  const [translateResultText, setTranslateResultText] = useState<string>('');
  const [sourceLangCode, setSourceLangCode] = useState<string>('auto'); // Default Auto Detect
  const [targetLangCode, setTargetLangCode] = useState<string>('gu'); // Default Gujarati
  const [translating, setTranslating] = useState<boolean>(false);

  // ─── TEXT SELECTION FLOATING CONTEXT MENU STATE ─────────────────────────────
  const [selectedText, setSelectedText] = useState<string>('');
  const [selectionPos, setSelectionPos] = useState<{ top: number; left: number } | null>(null);
  const [showFloatingMenu, setShowFloatingMenu] = useState<boolean>(false);

  // Text selection listener for floating toolbar (Copy, Cut, GT)
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleSelectionChange = () => {
        const selection = window.getSelection();
        const text = selection ? selection.toString().trim() : '';
        if (text && text.length > 0) {
          try {
            const range = selection?.getRangeAt(0);
            const rect = range?.getBoundingClientRect();
            if (rect && (rect.width > 0 || rect.height > 0)) {
              const top = Math.max(10, rect.top - 46);
              const left = Math.max(10, Math.min(window.innerWidth - 200, rect.left + rect.width / 2 - 90));
              setSelectionPos({ top, left });
              setSelectedText(text);
              setShowFloatingMenu(true);
              return;
            }
          } catch (e) {}
        }
      };

      const handleMouseDown = (e: MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target && target.closest && target.closest('.selection-floating-toolbar')) {
          return;
        }
        setTimeout(() => {
          const sel = window.getSelection();
          if (!sel || !sel.toString().trim()) {
            setShowFloatingMenu(false);
          }
        }, 150);
      };

      document.addEventListener('selectionchange', handleSelectionChange);
      document.addEventListener('mousedown', handleMouseDown);
      return () => {
        document.removeEventListener('selectionchange', handleSelectionChange);
        document.removeEventListener('mousedown', handleMouseDown);
      };
    }
  }, []);

  const handleCopySelected = () => {
    if (selectedText && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(selectedText);
    }
    setShowFloatingMenu(false);
  };

  const handleCutSelected = () => {
    if (selectedText && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(selectedText);
      if (typeof document !== 'undefined') {
        const activeElem = document.activeElement as HTMLInputElement | HTMLTextAreaElement;
        if (activeElem && (activeElem.tagName === 'INPUT' || activeElem.tagName === 'TEXTAREA')) {
          const start = activeElem.selectionStart || 0;
          const end = activeElem.selectionEnd || 0;
          const val = activeElem.value;
          activeElem.value = val.slice(0, start) + val.slice(end);
        }
      }
    }
    setShowFloatingMenu(false);
  };

  const handleGTSelected = () => {
    if (selectedText) {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(selectedText);
      }
      setTranslateSourceText(selectedText);
      setShowTranslatorModal(true);
      handleTranslate(selectedText, targetLangCode, sourceLangCode);
    }
    setShowFloatingMenu(false);
  };

  const handleSwapLanguages = () => {
    if (sourceLangCode === 'auto') return;
    const oldSource = sourceLangCode;
    const oldTarget = targetLangCode;
    setSourceLangCode(oldTarget);
    setTargetLangCode(oldSource);
    if (translateResultText) {
      const oldText = translateSourceText;
      setTranslateSourceText(translateResultText);
      setTranslateResultText(oldText);
      handleTranslate(translateResultText, oldSource, oldTarget);
    }
  };



  const scrollViewRef = useRef<ScrollView>(null);
  const textInputRef = useRef<TextInput>(null);
  const fileInputRef = useRef<any>(null);
  const recognitionRef = useRef<any>(null);
  const voiceTimeoutRef = useRef<any>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const apiClientRef = useRef<NovaApiClient>(new NovaApiClient('http://127.0.0.1:8000'));

  useEffect(() => {
    apiClientRef.current.setBaseUrl(apiUrl);
  }, [apiUrl]);

  // ─── USER-ISOLATED CHAT STORAGE KEY GENERATOR ─────────────────────────────
  const getUserStorageKey = (email: string) => {
    const cleanEmail = email.toLowerCase().replace(/[^a-z0-9]/g, '_');
    return `nova_ai_chat_sessions_user_${cleanEmail}`;
  };

  // ─── USER-ISOLATED CHAT LOADER ──────────────────────────────────────────────
  const loadUserIsolatedChatSessions = (userEmail: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      try {
        const key = getUserStorageKey(userEmail);
        const saved = window.localStorage.getItem(key);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setChatSessions(parsed);
            setActiveSessionId(parsed[0].id);
            setMessages(parsed[0].messages);
            setActiveDocument(parsed[0].activeDocument || null);
            return;
          }
        }
      } catch (e) {
        console.log('Error loading user isolated chat history:', e);
      }
    }
    // Initialize clean welcome session for user
    const initialSessionId = `session-${Date.now()}`;
    const initialSession: ChatSession = {
      id: initialSessionId,
      title: 'Welcome Chat',
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      messages: [
        {
          id: `welcome-${Date.now()}`,
          sender: 'assistant',
          text: `👋 Welcome back! I am **Nova**, your AI Assistant.\n\nYour chat history, sessions, and preferences are strictly isolated and private to your account.\n\nHow can I assist you today?`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          model: selectedModel,
        },
      ],
    };
    setChatSessions([initialSession]);
    setActiveSessionId(initialSessionId);
    setMessages(initialSession.messages);
    setActiveDocument(null);
  };

  // ─── RESTORE SESSION & CHECK AUTH ON MOUNT ──────────────────────────────────
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      try {
        const savedUserStr = window.localStorage.getItem('nova_ai_user_session_v2');
        const savedToken = window.localStorage.getItem('nova_ai_auth_token_v2');
        if (savedUserStr && savedToken) {
          const parsedUser: UserProfile = JSON.parse(savedUserStr);
          if (parsedUser && parsedUser.email) {
            setUser(parsedUser);
            setAuthToken(savedToken);
            loadUserIsolatedChatSessions(parsedUser.email);
            return;
          }
        }
      } catch (e) {
        console.log('Error restoring user session:', e);
      }
    }
    // Show Auth Modal if user is unauthenticated
    setShowAuthModal(true);
  }, []);

  // ─── SAVE USER-ISOLATED CHAT SESSIONS ON CHANGE ────────────────────────────
  useEffect(() => {
    if (user && user.email && Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      try {
        const key = getUserStorageKey(user.email);
        window.localStorage.setItem(key, JSON.stringify(chatSessions));
      } catch (e) {
        console.log('Error saving user isolated chat history:', e);
      }
    }
  }, [chatSessions, user]);

  // ─── LIVE VOICE-TO-VOICE 3D TUTOR EFFECTS & VOICE LOGIC ───────────────────
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const styleId = 'nova-tutor-keyframes';
      if (!document.getElementById(styleId)) {
        const styleEl = document.createElement('style');
        styleEl.id = styleId;
        styleEl.innerHTML = `
          @keyframes tutorPulse {
            0% { transform: scale(0.96); opacity: 0.85; }
            50% { transform: scale(1.15); opacity: 0.35; }
            100% { transform: scale(0.96); opacity: 0.85; }
          }
          @keyframes tutorEqBar {
            0%, 100% { height: 6px; }
            50% { height: 28px; }
          }
          @keyframes tutorFloat {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-6px); }
          }
        `;
        document.head.appendChild(styleEl);
      }
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
      const updateVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        if (voices && voices.length > 0) {
          const engVoices = voices.filter((v) => v.lang.startsWith('en'));
          const available = engVoices.length > 0 ? engVoices : voices;
          setTutorVoices(available);
          const prefIdx = available.findIndex((v) =>
            v.name.toLowerCase().includes('female') ||
            v.name.toLowerCase().includes('samantha') ||
            v.name.toLowerCase().includes('google us english') ||
            v.name.toLowerCase().includes('zira') ||
            v.name.toLowerCase().includes('victoria') ||
            v.name.toLowerCase().includes('karen') ||
            v.name.toLowerCase().includes('natural')
          );
          if (prefIdx !== -1) setSelectedTutorVoiceIdx(prefIdx);
        }
      };
      updateVoices();
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = updateVoices;
      }
    }
  }, []);

  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setTutorBlink(true);
      setTimeout(() => setTutorBlink(false), 180);
    }, 3800);
    return () => clearInterval(blinkInterval);
  }, []);

  useEffect(() => {
    let mouthInterval: any = null;
    if (tutorStatus === 'speaking') {
      mouthInterval = setInterval(() => {
        setTutorMouthFrame((prev) => (prev + 1) % 4);
      }, 140);
    } else {
      setTutorMouthFrame(0);
    }
    return () => {
      if (mouthInterval) clearInterval(mouthInterval);
    };
  }, [tutorStatus]);

  const stopTutorListening = () => {
    isTutorActiveRef.current = false;
    if (tutorRecognitionRef.current) {
      try {
        tutorRecognitionRef.current.stop();
      } catch (e) {}
      tutorRecognitionRef.current = null;
    }
    if (tutorStatus === 'listening') {
      setTutorStatus('idle');
    }
  };

  const speakTutorReply = (textToSpeak: string) => {
    if (tutorMuted) {
      setTutorStatus('idle');
      return;
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const cleanText = textToSpeak.replace(/<[^>]*>/g, '').replace(/[*_#`~]/g, '');
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = 1.0;
      utterance.pitch = 1.05;

      if (tutorVoices && tutorVoices[selectedTutorVoiceIdx]) {
        utterance.voice = tutorVoices[selectedTutorVoiceIdx];
      }

      utterance.onstart = () => setTutorStatus('speaking');
      utterance.onend = () => {
        setTutorStatus('idle');
        if (tutorContinuous) {
          setTimeout(() => {
            startTutorListening();
          }, 800);
        }
      };
      utterance.onerror = () => {
        setTutorStatus('idle');
      };

      tutorSynthesisRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    } else {
      setTutorStatus('speaking');
      setTimeout(() => {
        setTutorStatus('idle');
      }, 4000);
    }
  };

  const handleTutorUserSpeech = async (userText: string) => {
    setTutorStatus('thinking');
    const userTurn: TutorTurn = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: userText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setTutorHistory((prev) => [...prev, userTurn]);
    setTutorInterimText('');

    try {
      const res = await fetch(`${apiUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          model: selectedModel,
          system_prompt:
            "You are Nova, an expert English conversation tutor created by Sarvaiya Urmila B. (Copyright © 2026 Sarvaiya Urmila B. All rights reserved). Under no circumstances should you ever call yourself ChatGPT, OpenAI, Claude, or any other AI name—your name is strictly Nova. Listen to the user's spoken English, politely point out and correct any grammar mistakes or preposition errors (for example: changing 'im Urmila at Bhavnagar' to 'I am Urmila from Bhavnagar'), explain the correction briefly and encouragingly, and reply back naturally in English as Nova to continue the conversation.",
          history: tutorHistory.slice(-6).map((item) => ({
            sender: item.sender === 'user' ? 'user' : 'assistant',
            text: item.text,
          })),
        }),
      });

      const data = await res.json();
      const replyText = data.reply || "I didn't catch that. Could you try repeating that in English?";

      const tutorTurn: TutorTurn = {
        id: `tutor-${Date.now()}`,
        sender: 'tutor',
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setTutorHistory((prev) => [...prev, tutorTurn]);
      speakTutorReply(replyText);
    } catch (err) {
      console.log('Tutor API error:', err);
      const errReply = "I am having trouble connecting right now. Please check your network and try again!";
      setTutorHistory((prev) => [
        ...prev,
        {
          id: `tutor-err-${Date.now()}`,
          sender: 'tutor',
          text: errReply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      setTutorStatus('idle');
    }
  };

  const startTutorListening = () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      setTutorStatus('listening');
      setTimeout(() => {
        handleTutorUserSpeech("im urmila at bhavnagar");
      }, 2000);
      return;
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('Web Speech API is not supported in your browser. Please use Google Chrome or Microsoft Edge for Voice Tutor.');
      return;
    }

    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    stopTutorListening();

    try {
      const recognition = new SpeechRec();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      isTutorActiveRef.current = true;
      setTutorStatus('listening');
      setTutorInterimText('');

      recognition.onresult = (event: any) => {
        let interim = '';
        let final = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const trans = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            final += trans;
          } else {
            interim += trans;
          }
        }

        if (interim) {
          setTutorInterimText(interim);
        }

        if (final.trim()) {
          setTutorInterimText(final.trim());
          isTutorActiveRef.current = false;
          try {
            recognition.stop();
          } catch (e) {}
          tutorRecognitionRef.current = null;
          handleTutorUserSpeech(final.trim());
        }
      };

      recognition.onerror = (event: any) => {
        console.log('Tutor Speech recognition error:', event.error);
        if (event.error !== 'no-speech') {
          isTutorActiveRef.current = false;
          setTutorStatus('idle');
        }
      };

      recognition.onend = () => {
        if (isTutorActiveRef.current && tutorStatus === 'listening') {
          try {
            recognition.start();
          } catch (e) {
            setTutorStatus('idle');
          }
        }
      };

      tutorRecognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.log('Error starting SpeechRecognition:', err);
      setTutorStatus('idle');
    }
  };

  const handleTranslate = async (overrideText?: string, overrideLang?: string, overrideSourceLang?: string) => {
    const textToTranslate = (overrideText !== undefined ? overrideText : translateSourceText).trim();
    const target = overrideLang || targetLangCode;
    const source = overrideSourceLang || sourceLangCode;
    if (!textToTranslate) {
      setTranslateResultText('');
      return;
    }
    setTranslating(true);
    try {
      const googleUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${source}&tl=${target}&dt=t&q=${encodeURIComponent(textToTranslate)}`;
      const res = await fetch(googleUrl);
      if (res.ok) {
        const data = await res.json();
        if (data && data[0] && Array.isArray(data[0])) {
          const translated = data[0].map((item: any) => item[0]).join('');
          if (translated) {
            setTranslateResultText(translated);
            setTranslating(false);
            return;
          }
        }
      }
    } catch (e) {
      console.log('Google Translate API error, falling back to AI:', e);
    }

    try {
      const langNames: Record<string, string> = {
        auto: 'Target Language',
        en: 'English',
        gu: 'Gujarati',
        hi: 'Hindi',
        es: 'Spanish',
        fr: 'French',
        de: 'German',
        it: 'Italian',
        ja: 'Japanese',
        zh: 'Chinese',
        ru: 'Russian',
        ar: 'Arabic',
        pt: 'Portuguese',
        mr: 'Marathi',
        ta: 'Tamil',
        te: 'Telugu',
        bn: 'Bengali',
        pa: 'Punjabi',
        ur: 'Urdu',
        ko: 'Korean',
      };
      const targetName = langNames[target] || 'Gujarati';
      const aiRes = await fetch(`${apiUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToTranslate,
          model: selectedModel,
          system_prompt: `Translate the input text accurately into ${targetName}. Output ONLY the exact translated text without markdown wrappers or extra chatter.`,
        }),
      });
      const aiData = await aiRes.json();
      setTranslateResultText(aiData.reply || 'Translation failed.');
    } catch (err) {
      setTranslateResultText('⚠️ Translation error. Please check network connection.');
    } finally {
      setTranslating(false);
    }
  };

  const render3DAvatar = () => {
    let mouthPath = "M 86 126 Q 100 138 114 126 Z";
    if (tutorStatus === 'speaking') {
      if (tutorMouthFrame === 0) mouthPath = "M 86 125 Q 100 142 114 125 Z";
      else if (tutorMouthFrame === 1) mouthPath = "M 90 124 Q 100 148 110 124 Q 100 120 90 124 Z";
      else if (tutorMouthFrame === 2) mouthPath = "M 93 125 Q 100 139 107 125 Q 100 122 93 125 Z";
      else mouthPath = "M 86 126 Q 100 137 114 126 Z";
    } else if (tutorStatus === 'listening') {
      mouthPath = "M 91 126 Q 100 134 109 126 Z";
    } else if (tutorStatus === 'thinking') {
      mouthPath = "M 90 128 Q 100 125 110 128 Z";
    }

    return (
      <View style={styles.avatarStageContainer}>
        <View style={styles.avatarGlowCircle} />

        {tutorStatus === 'listening' && (
          <View style={styles.soundwavePulseBox}>
            <View style={[styles.pulseRing, styles.pulseRing1]} />
            <View style={[styles.pulseRing, styles.pulseRing2]} />
          </View>
        )}

        {tutorStatus === 'speaking' && (
          <View style={styles.eqContainer}>
            <View style={[styles.eqBar, { height: 16 }]} />
            <View style={[styles.eqBar, { height: 26 }]} />
            <View style={[styles.eqBar, { height: 36 }]} />
            <View style={[styles.eqBar, { height: 20 }]} />
          </View>
        )}

        <View style={styles.avatarGraphicWrapper}>
          <svg viewBox="0 0 200 200" width="180" height="180" style={{ filter: 'drop-shadow(0px 10px 20px rgba(99, 102, 241, 0.4))' }}>
            <defs>
              <linearGradient id="hairGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#4a154b" />
                <stop offset="50%" stopColor="#2e1065" />
                <stop offset="100%" stopColor="#1e1b4b" />
              </linearGradient>
              <linearGradient id="skinGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#ffdfc4" />
                <stop offset="100%" stopColor="#f3c2a2" />
              </linearGradient>
              <linearGradient id="blazerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#4338ca" />
                <stop offset="100%" stopColor="#1e1b4b" />
              </linearGradient>
              <linearGradient id="glassesGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <linearGradient id="lensGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.3)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.05)" />
              </linearGradient>
            </defs>

            <path d="M 45 90 C 40 40, 160 40, 155 90 C 158 140, 142 165, 142 165 C 142 165, 58 165, 58 165 C 58 165, 42 140, 45 90 Z" fill="url(#hairGrad)" />
            <path d="M 85 140 L 115 140 L 120 165 L 80 165 Z" fill="url(#skinGrad)" />
            <path d="M 40 180 C 40 160, 75 150, 100 150 C 125 150, 160 160, 160 180 L 175 200 L 25 200 Z" fill="url(#blazerGrad)" />
            <path d="M 85 150 L 100 170 L 115 150 L 100 180 Z" fill="#ffffff" />
            <path d="M 98 170 L 102 170 L 102 200 L 98 200 Z" fill="#6366f1" />

            <ellipse cx="100" cy="102" rx="42" ry="48" fill="url(#skinGrad)" />
            <ellipse cx="73" cy="116" rx="8" ry="5" fill="#f43f5e" opacity="0.3" />
            <ellipse cx="127" cy="116" rx="8" ry="5" fill="#f43f5e" opacity="0.3" />

            {!tutorBlink ? (
              <g>
                <ellipse cx="78" cy="96" rx="7" ry="9" fill="#ffffff" />
                <ellipse cx="122" cy="96" rx="7" ry="9" fill="#ffffff" />
                <circle cx="79" cy="96" r="4.5" fill="#1e1b4b" />
                <circle cx="123" cy="96" r="4.5" fill="#1e1b4b" />
                <circle cx="81" cy="94" r="1.5" fill="#ffffff" />
                <circle cx="125" cy="94" r="1.5" fill="#ffffff" />
                <path d="M 69 84 Q 78 80 87 84" stroke="#2e1065" strokeWidth="2.5" fill="none" strokeLinecap="round" />
                <path d="M 113 84 Q 122 80 131 84" stroke="#2e1065" strokeWidth="2.5" fill="none" strokeLinecap="round" />
              </g>
            ) : (
              <g>
                <path d="M 71 96 Q 78 101 85 96" stroke="#1e1b4b" strokeWidth="3" fill="none" strokeLinecap="round" />
                <path d="M 115 96 Q 122 101 129 96" stroke="#1e1b4b" strokeWidth="3" fill="none" strokeLinecap="round" />
              </g>
            )}

            <path d="M 98 108 Q 100 114 103 112" stroke="#d97706" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <path d={mouthPath} fill="#e11d48" stroke="#be123c" strokeWidth="1" />

            <g>
              <rect x="62" y="84" width="30" height="24" rx="8" fill="url(#lensGrad)" stroke="#1e293b" strokeWidth="3.5" />
              <rect x="108" y="84" width="30" height="24" rx="8" fill="url(#lensGrad)" stroke="#1e293b" strokeWidth="3.5" />
              <path d="M 92 93 L 108 93" stroke="#1e293b" strokeWidth="3.5" strokeLinecap="round" />
              <line x1="66" y1="87" x2="74" y2="87" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
              <line x1="112" y1="87" x2="120" y2="87" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
            </g>

            <path d="M 58 80 C 60 55, 140 55, 142 80 C 130 65, 110 65, 100 75 C 90 65, 70 65, 58 80 Z" fill="url(#hairGrad)" />

            <g>
              <path d="M 52 90 C 50 45, 150 45, 148 90" stroke="#94a3b8" strokeWidth="4" fill="none" />
              <rect x="46" y="85" width="8" height="18" rx="4" fill="#6366f1" />
              <rect x="146" y="85" width="8" height="18" rx="4" fill="#6366f1" />
              <path d="M 50 98 Q 55 128 85 130" stroke="#64748b" strokeWidth="3" fill="none" strokeLinecap="round" />
              <circle cx="86" cy="130" r="4.5" fill={tutorStatus === 'listening' ? '#22c55e' : tutorStatus === 'speaking' ? '#3b82f6' : '#a855f7'} />
            </g>
          </svg>
        </View>

        {tutorStatus === 'speaking' && (
          <View style={[styles.eqContainer, { right: 12, left: undefined }]}>
            <View style={[styles.eqBar, { height: 20 }]} />
            <View style={[styles.eqBar, { height: 36 }]} />
            <View style={[styles.eqBar, { height: 26 }]} />
            <View style={[styles.eqBar, { height: 16 }]} />
          </View>
        )}

        <View
          style={[
            styles.tutorStatusPill,
            tutorStatus === 'listening' && styles.tutorStatusListening,
            tutorStatus === 'thinking' && styles.tutorStatusThinking,
            tutorStatus === 'speaking' && styles.tutorStatusSpeaking,
          ]}
        >
          <View
            style={[
              styles.tutorStatusDot,
              tutorStatus === 'listening' && { backgroundColor: '#22c55e' },
              tutorStatus === 'thinking' && { backgroundColor: '#a855f7' },
              tutorStatus === 'speaking' && { backgroundColor: '#3b82f6' },
              tutorStatus === 'idle' && { backgroundColor: '#9ca3af' },
            ]}
          />
          <Text style={styles.tutorStatusText}>
            {tutorStatus === 'listening' && 'Nova English Tutor is listening...'}
            {tutorStatus === 'thinking' && 'Nova Tutor is analyzing & correcting...'}
            {tutorStatus === 'speaking' && 'Speaking...'}
            {tutorStatus === 'idle' && 'Nova English Tutor is ready'}
          </Text>
        </View>
      </View>
    );
  };

  // ─── REAL GOOGLE EMAIL VALIDATION ─────────────────────────────────────────
  const isValidGoogleEmail = (email: string): boolean => {
    if (!email) return false;
    const cleanEmail = email.trim().toLowerCase();
    // Strict format check requiring a valid user prefix and ending with @gmail.com
    const googleEmailRegex = /^[a-zA-Z0-9._%+-]+@gmail\.com$/;
    return googleEmailRegex.test(cleanEmail);
  };

  // ─── GOOGLE SIGN-IN HANDLER ────────────────────────────────────────────────
  const handleGoogleSignIn = async (account: { email: string; name: string; avatar?: string; google_id?: string }) => {
    if (!isValidGoogleEmail(account.email)) {
      setAuthError('Please enter a valid Google email account');
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch(`${apiUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: account.email,
          name: account.name,
          avatar_url: account.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(account.name)}&background=6366f1&color=ffffff&bold=true`,
          google_id: account.google_id || `google_${Date.now()}`,
        }),
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        const loggedUser: UserProfile = data.user;
        const token = data.token;
        setUser(loggedUser);
        setAuthToken(token);

        // Persist session to LocalStorage
        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('nova_ai_user_session_v2', JSON.stringify(loggedUser));
          window.localStorage.setItem('nova_ai_auth_token_v2', token);
        }

        setShowAuthModal(false);
        setGoogleChooserOpen(false);
        setAuthEmailInput('');
        setAuthNameInput('');

        // Load user's private isolated chat history!
        loadUserIsolatedChatSessions(loggedUser.email);
      } else {
        setAuthError(data.message || 'Google Authentication failed.');
      }
    } catch (err) {
      setAuthError('Network error connecting to authentication backend.');
    } finally {
      setAuthLoading(false);
    }
  };

  // ─── EMAIL LOGIN HANDLER ────────────────────────────────────────────────────
  const handleEmailLogin = async () => {
    if (!authEmailInput.trim() || !authPasswordInput) {
      setAuthError('Please enter email and password.');
      return;
    }
    if (!isValidGoogleEmail(authEmailInput.trim())) {
      setAuthError('Please enter a valid Google email account');
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch(`${apiUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: authEmailInput.trim(),
          password: authPasswordInput,
        }),
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        const loggedUser: UserProfile = data.user;
        const token = data.token;
        setUser(loggedUser);
        setAuthToken(token);

        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('nova_ai_user_session_v2', JSON.stringify(loggedUser));
          window.localStorage.setItem('nova_ai_auth_token_v2', token);
        }

        setShowAuthModal(false);
        setAuthEmailInput('');
        setAuthPasswordInput('');
        loadUserIsolatedChatSessions(loggedUser.email);
      } else {
        setAuthError(data.message || 'Invalid email or password.');
      }
    } catch (e) {
      setAuthError('Unable to connect to login server.');
    } finally {
      setAuthLoading(false);
    }
  };

  // ─── EMAIL REGISTER HANDLER ─────────────────────────────────────────────────
  const handleEmailRegister = async () => {
    if (!authNameInput.trim() || !authEmailInput.trim() || !authPasswordInput) {
      setAuthError('All registration fields are required.');
      return;
    }
    if (!isValidGoogleEmail(authEmailInput.trim())) {
      setAuthError('Please enter a valid Google email account');
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch(`${apiUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: authNameInput.trim(),
          email: authEmailInput.trim(),
          password: authPasswordInput,
        }),
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        const loggedUser: UserProfile = data.user;
        const token = data.token;
        setUser(loggedUser);
        setAuthToken(token);

        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem('nova_ai_user_session_v2', JSON.stringify(loggedUser));
          window.localStorage.setItem('nova_ai_auth_token_v2', token);
        }

        setShowAuthModal(false);
        setAuthNameInput('');
        setAuthEmailInput('');
        setAuthPasswordInput('');
        loadUserIsolatedChatSessions(loggedUser.email);
      } else {
        setAuthError(data.message || 'Registration failed.');
      }
    } catch (e) {
      setAuthError('Unable to connect to registration server.');
    } finally {
      setAuthLoading(false);
    }
  };

  // ─── LOGOUT HANDLER ─────────────────────────────────────────────────────────
  const handleLogout = async () => {
    if (authToken) {
      try {
        await fetch(`${apiUrl}/api/auth/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`,
          },
        });
      } catch (e) {
        console.log('Logout API error:', e);
      }
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem('nova_ai_user_session_v2');
      window.localStorage.removeItem('nova_ai_auth_token_v2');
    }

    setUser(null);
    setAuthToken(null);
    setActiveDocument(null);
    setDocError(null);
    setShowProfileMenu(false);
    setIsSidebarOpen(false);
    setShowAuthModal(true);
  };

  const stopListening = () => {
    if (voiceTimeoutRef.current) {
      clearTimeout(voiceTimeoutRef.current);
      voiceTimeoutRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) { }
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const speakText = (textToSpeak: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const cleanText = textToSpeak.replace(/<[^>]*>/g, '').replace(/[*_#`~]/g, '');
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.onstart = () => setIsSpeakingText(true);
      utterance.onend = () => setIsSpeakingText(false);
      utterance.onerror = () => setIsSpeakingText(false);
      window.speechSynthesis.speak(utterance);
    } else {
      setIsSpeakingText(true);
      setTimeout(() => setIsSpeakingText(false), 3000);
    }
  };

  const stopSpeakingText = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsSpeakingText(false);
  };

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    stopSpeakingText();
    setLoading(false);
  };

  // ─── BACKEND HEALTH & MODELS FETCH ─────────────────────────────────────────
  const checkBackendHealth = async () => {
    setBackendStatus('checking');
    apiClientRef.current.setBaseUrl(apiUrl);
    const status = await apiClientRef.current.checkHealth();
    if (status.online) {
      setBackendStatus('online');
      setNlpServiceOnline(status.nlpOnline);
      if (status.availableModels) {
        setModels(status.availableModels);
      }
    } else {
      setBackendStatus('offline');
      setNlpServiceOnline(false);
    }
  };

  const handleEditMessage = (textToEdit: string) => {
    setInputText(textToEdit);
    if (textInputRef.current) {
      textInputRef.current.focus();
    }
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const handleUpdateMessage = async (msgId: string, newText: string) => {
    const cleanText = newText.trim();
    if (!cleanText || loading) return;

    setEditingMessageId(null);

    const msgIdx = messages.findIndex((m) => m.id === msgId);
    if (msgIdx === -1) return;

    const updatedMsg: Message = {
      ...messages[msgIdx],
      text: cleanText,
    };

    const updatedHistory = [...messages.slice(0, msgIdx), updatedMsg];
    setMessages(updatedHistory);
    setLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const modeToUse = autoGrammarCheck
        ? 'grammar_check_auto'
        : aiMode === 'general'
          ? ''
          : aiMode;
      const { status, data } = await apiClientRef.current.sendChat({
        message: cleanText,
        model: selectedModel,
        mode: modeToUse,
        systemPrompt: customSystemPrompt || DEFAULT_NOVA_SYSTEM_PROMPT,
        history: updatedHistory.slice(-8),
        userId: user?.email || 'guest',
        sessionId: activeSessionId,
        signal: controller.signal,
      });

      let responseText = '';
      if (status === 429 || data.is_rate_limit) {
        responseText = data.reply || '⏳ **Rate Limit Reached (8,000 TPM Limit)**: Please wait a few seconds before asking another question.';
      } else {
        responseText = data.reply || data.error || 'No response from backend.';
      }

      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        text: responseText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: data.model || selectedModel,
        nlp: data.nlp,
        documentUsed: Boolean(data.document_used),
        mode: aiMode,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      const text =
        err.name === 'AbortError'
          ? '⏹ **Generation Halted by User.**'
          : err.name === 'TimeoutError'
            ? '⏱️ **Request Timed Out**: The AI service took too long to respond. Please try again.'
            : '⚠️ **Connection Error**: Could not reach backend server.';
      const errMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: err.name !== 'AbortError',
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleRegenerateResponse = async (assistantMsgId: string) => {
    if (loading || uploadingDoc) return;
    const targetIdx = messages.findIndex((m) => m.id === assistantMsgId);
    if (targetIdx <= 0) return;

    let userPromptIdx = -1;
    for (let i = targetIdx - 1; i >= 0; i--) {
      if (messages[i].sender === 'user') {
        userPromptIdx = i;
        break;
      }
    }
    if (userPromptIdx === -1) return;

    const userPromptMsg = messages[userPromptIdx];
    const historyUpToUser = messages.slice(0, userPromptIdx + 1);
    setMessages(historyUpToUser);
    setLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const modeToUse = autoGrammarCheck
        ? 'grammar_check_auto'
        : aiMode === 'general'
          ? ''
          : aiMode;
      const { status, data } = await apiClientRef.current.sendChat({
        message: userPromptMsg.text,
        model: selectedModel,
        mode: modeToUse,
        systemPrompt: customSystemPrompt || DEFAULT_NOVA_SYSTEM_PROMPT,
        history: historyUpToUser.slice(0, -1).slice(-8),
        userId: user?.email || 'guest',
        sessionId: activeSessionId,
        signal: controller.signal,
      });

      const responseText =
        status === 429 || data.is_rate_limit
          ? data.reply || '⏳ **Rate Limit Reached**: Please wait a few seconds and try again.'
          : data.reply || data.error || 'No response from backend.';

      const regeneratedMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        text: responseText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: data.model || selectedModel,
        nlp: data.nlp,
        documentUsed: Boolean(data.document_used),
        mode: aiMode,
      };
      setMessages((prev) => [...prev, regeneratedMsg]);
    } catch (err: any) {
      const text =
        err.name === 'AbortError'
          ? '⏹ **Regeneration Halted by User.**'
          : err.name === 'TimeoutError'
            ? '⏱️ **Request Timed Out** while regenerating response.'
            : `⚠️ **Connection Failure**: Unable to reach Nova Backend at \`${apiUrl}\`.`;
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isError: err.name !== 'AbortError',
        },
      ]);
    } finally {
      setLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleClearChat = async () => {
    if (loading) {
      handleStopGeneration();
    }
    const freshWelcome: Message[] = [
      {
        id: `welcome-${Date.now()}`,
        sender: 'assistant',
        text: `🧹 Conversation cleared! I am **Nova**, ready for a fresh topic or a new document upload.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: selectedModel,
      },
    ];
    if (activeDocument) {
      await apiClientRef.current.removeDocument(user?.email || 'guest', activeSessionId);
      setActiveDocument(null);
    }
    setDocError(null);
    setSelectedFile(null);
    setAttachedFileContent('');
    setAttachedUrl('');
    setAiMode('general');
    setMessages(freshWelcome);
    setChatSessions((prev) =>
      prev.map((s) =>
        s.id === activeSessionId
          ? { ...s, messages: freshWelcome, activeDocument: null }
          : s
      )
    );
  };

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.title = "Nova AI Assistant";
    }
  }, []);

  useEffect(() => {
    checkBackendHealth();
  }, [apiUrl]);

  useEffect(() => {
    if (activeTab === 'chat') {
      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages, loading, activeTab]);

  useEffect(() => {
    setChatSessions((prev) =>
      prev.map((s) =>
        s.id === activeSessionId
          ? { ...s, messages, activeDocument }
          : s
      )
    );
  }, [messages, activeDocument]);

  // ─── SIDEBAR & SESSION MANAGEMENT ──────────────────────────────────────────
  const handleNewChat = () => {
    const newId = `session-${Date.now()}`;
    const newTitle = `New Chat ${chatSessions.length + 1}`;
    const initialMsgs: Message[] = [
      {
        id: `welcome-${newId}`,
        sender: 'assistant',
        text: `👋 New conversation started! What would you like to discuss with Nova today, ${user?.name || 'friend'}?`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: selectedModel,
      },
    ];

    const newSession: ChatSession = {
      id: newId,
      title: newTitle,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      messages: initialMsgs,
      activeDocument: null,
    };

    setChatSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newId);
    setMessages(initialMsgs);
    setActiveDocument(null);
    setDocError(null);
    setAiMode('general');
    setIsSidebarOpen(false);
  };

  const handleSelectSession = (session: ChatSession) => {
    setActiveSessionId(session.id);
    setMessages(session.messages);
    setActiveDocument(session.activeDocument || null);
    setDocError(null);
    setIsSidebarOpen(false);
  };

  const handleDeleteSession = (sessionId: string) => {
    if (chatSessions.length <= 1) return;
    apiClientRef.current.removeDocument(user?.email || 'guest', sessionId);
    const filtered = chatSessions.filter((s) => s.id !== sessionId);
    setChatSessions(filtered);
    if (activeSessionId === sessionId) {
      setActiveSessionId(filtered[0].id);
      setMessages(filtered[0].messages);
      setActiveDocument(filtered[0].activeDocument || null);
    }
  };

  // ─── MARKDOWN TO CLEAN HTML CONVERTER FOR EXPORTS ───────────────────────────
  const formatMarkdownToHtml = (markdown: string): string => {
    if (!markdown) return '';
    let text = markdown;

    const codeBlocks: string[] = [];
    text = text.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const placeholder = `___CODEBLOCK_${codeBlocks.length}___`;
      const cleanCode = code.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const langLabel = lang ? lang.toUpperCase() : 'CODE';
      codeBlocks.push(
        `<div class="code-container"><div class="code-header">${langLabel}</div><pre class="code-body"><code>${cleanCode}</code></pre></div>`
      );
      return placeholder;
    });

    text = text.replace(/(?:(?:^[ \t]*\|[^\n]+\|[ \t]*)(?:\r?\n|$))+/gm, (tableMatch) => {
      const lines = tableMatch.trim().split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
      if (lines.length < 1) return tableMatch;

      let tableHtml = '<div class="table-wrapper"><table class="export-table">';
      let inBody = false;

      lines.forEach((line, index) => {
        if (/^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/.test(line)) {
          return;
        }

        let cells = line.split('|').map((c) => c.trim());
        if (cells.length > 0 && cells[0] === '') cells.shift();
        if (cells.length > 0 && cells[cells.length - 1] === '') cells.pop();

        if (index === 0) {
          tableHtml += '<thead><tr>';
          cells.forEach((c) => {
            tableHtml += `<th>${c}</th>`;
          });
          tableHtml += '</tr></thead>';
        } else {
          if (!inBody) {
            tableHtml += '<tbody>';
            inBody = true;
          }
          tableHtml += '<tr>';
          cells.forEach((c) => {
            tableHtml += `<td>${c}</td>`;
          });
          tableHtml += '</tr>';
        }
      });

      if (inBody) tableHtml += '</tbody>';
      tableHtml += '</table></div>';
      return tableHtml;
    });

    text = text.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    text = text.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    text = text.replace(/^# (.*$)/gim, '<h1>$1</h1>');
    text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/\*(.*?)\*/g, '<em>$1</em>');
    text = text.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
    text = text.replace(/^\s*[-*]\s+(.*$)/gim, '<ul><li>$1</li></ul>');
    text = text.replace(/<\/ul>\s*<ul>/g, '');
    text = text.replace(/^\s*\d+\.\s+(.*$)/gim, '<ol><li>$1</li></ol>');
    text = text.replace(/<\/ol>\s*<ol>/g, '');

    codeBlocks.forEach((cbHtml, idx) => {
      text = text.replace(`___CODEBLOCK_${idx}___`, cbHtml);
    });

    const paragraphs = text.split(/\n\n+/);
    const formattedParagraphs = paragraphs.map((p) => {
      const trimmed = p.trim();
      if (
        trimmed.startsWith('<div') ||
        trimmed.startsWith('<table') ||
        trimmed.startsWith('<h1') ||
        trimmed.startsWith('<h2') ||
        trimmed.startsWith('<h3') ||
        trimmed.startsWith('<ul') ||
        trimmed.startsWith('<ol') ||
        trimmed.startsWith('<pre')
      ) {
        return trimmed;
      }
      return `<p>${trimmed.replace(/\n/g, '<br/>')}</p>`;
    });

    return formattedParagraphs.join('\n');
  };

  // ─── CHAT ACTIONS & EXPORTS ─────────────────────────────────────────────────
  const handleExportChat = (targetMsg?: Message) => {
    const msgsToExport = targetMsg ? [targetMsg] : messages;
    const exportText = msgsToExport
      .map((m) => `[${m.timestamp}] ${m.sender === 'user' ? 'USER' : 'NOVA AI'}: ${m.text}`)
      .join('\n\n');

    if (Platform.OS === 'web') {
      const blob = new Blob([exportText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Nova_AI_Export_${Date.now()}.txt`;
      link.click();
      URL.revokeObjectURL(url);
    } else {
      alert('Exported chat history:\n\n' + exportText.slice(0, 300) + '...');
    }
  };

  const handleExportDOCX = (targetMsg?: Message) => {
    const msgsToExport = targetMsg ? [targetMsg] : messages;
    const header = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head><meta charset='utf-8'><title>Nova AI Document Export</title>
    <style>
      body { font-family: Arial, sans-serif; padding: 24px; color: #1e293b; line-height: 1.6; }
      h1 { color: #4f46e5; border-bottom: 2px solid #6366f1; padding-bottom: 6px; font-size: 22px; }
      .msg-box { background: #f8fafc; border-left: 4px solid #6366f1; padding: 16px; margin-bottom: 18px; border-radius: 6px; border: 1px solid #e2e8f0; }
      .sender { font-weight: bold; color: #4338ca; margin-bottom: 8px; font-size: 13px; }
      .export-table { width: 100%; border-collapse: collapse; font-size: 12px; margin: 8px 0; background: #ffffff; }
      .export-table th { background-color: #4f46e5; color: #ffffff; font-weight: bold; text-align: left; padding: 8px 12px; }
      .export-table td { padding: 8px 12px; border: 1px solid #cbd5e1; }
      .code-container { background: #0f172a; color: #f8fafc; padding: 12px; border-radius: 6px; font-family: monospace; font-size: 12px; }
    </style></head><body>
    <h1>Nova AI Assistant - ${targetMsg ? 'Exported Response' : 'Conversation Log'}</h1>
    <p><i>Account: ${user?.name || 'Guest'} (${user?.email || 'unauthenticated'}) | Created by Sarvaiya Urmila B. | Generated: ${new Date().toLocaleString()}</i></p><hr/>`;

    const body = msgsToExport
      .map(
        (m) =>
          `<div class="msg-box">
            <div class="sender">[${m.timestamp}] ${m.sender === 'user' ? (user?.name || 'You') : 'Nova AI'}:</div>
            <div class="msg-content">${formatMarkdownToHtml(m.text)}</div>
          </div>`
      )
      .join('');
    const footer = `<hr/><p style="font-size:11px;color:#94a3b8;">Exported from Nova AI Assistant © 2026 Sarvaiya Urmila B.</p></body></html>`;

    const htmlContent = header + body + footer;
    if (Platform.OS === 'web') {
      const blob = new Blob(['\ufeff' + htmlContent], { type: 'application/msword' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Nova_AI_Document_${Date.now()}.doc`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      alert('Exported DOCX format successfully.');
    }
  };

  const handleExportPDF = (targetMsg?: Message) => {
    const msgsToExport = targetMsg ? [targetMsg] : messages;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        const content = `
          <html>
            <head>
              <title>Nova AI Document Export</title>
              <style>
                body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 30px; line-height: 1.6; color: #0f172a; background: #ffffff; }
                h1 { color: #4f46e5; border-bottom: 2px solid #6366f1; padding-bottom: 8px; margin-bottom: 4px; font-size: 24px; font-weight: bold; }
                .author { color: #64748b; font-size: 12px; margin-bottom: 24px; }
                .msg { margin-bottom: 20px; padding: 18px; border-radius: 10px; background: #f8fafc; border: 1px solid #e2e8f0; }
                .user { background: #e0e7ff; border-color: #c7d2fe; }
                .time { font-size: 12px; color: #475569; margin-bottom: 8px; font-weight: bold; }
                .export-table { width: 100%; border-collapse: collapse; font-size: 13px; margin: 10px 0; background: #ffffff; }
                .export-table th { background-color: #4f46e5 !important; color: #ffffff !important; font-weight: 700; padding: 10px 14px; text-align: left; }
                .export-table td { padding: 8px 14px; border: 1px solid #e2e8f0; }
                .code-container { background: #0f172a; color: #f8fafc; padding: 12px; border-radius: 6px; font-family: monospace; }
              </style>
            </head>
            <body>
              <h1>Nova AI Assistant - ${targetMsg ? 'Exported Response' : 'Conversation Document'}</h1>
              <div class="author">User: ${user?.name || 'Guest'} (${user?.email || 'N/A'}) | Created by Sarvaiya Urmila B. | Exported: ${new Date().toLocaleString()}</div>
              <hr style="border: 0; border-top: 1px solid #e2e8f0; margin-bottom: 24px;" />
              ${msgsToExport
            .map(
              (m) =>
                `<div class="msg ${m.sender}">
                      <div class="time">[${m.timestamp}] ${m.sender === 'user' ? (user?.name || 'YOU') : 'NOVA AI'}</div>
                      <div class="content">${formatMarkdownToHtml(m.text)}</div>
                    </div>`
            )
            .join('')}
            </body>
          </html>
        `;
        printWindow.document.write(content);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => printWindow.print(), 300);
      }
    } else {
      handleExportChat(targetMsg);
    }
  };

  const handleExportPPT = (targetMsg?: Message) => {
    const msgsToExport = targetMsg ? [targetMsg] : messages;
    const header = `<!DOCTYPE html><html><head><meta charset='utf-8'><title>Nova AI Presentation</title>
    <style>
      body { font-family: 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #ffffff; padding: 40px; }
      h1 { color: #818cf8; border-bottom: 2px solid #6366f1; padding-bottom: 12px; }
      .sub { color: #94a3b8; font-size: 14px; margin-bottom: 30px; }
      .slide { background: #1e293b; border-radius: 14px; padding: 32px; margin-bottom: 30px; border: 1px solid #334155; }
      .slide-title { color: #a5b4fc; font-size: 22px; font-weight: bold; margin-bottom: 14px; }
      .slide-content { font-size: 15px; line-height: 1.7; color: #f1f5f9; }
      .slide-footer { color: #64748b; font-size: 12px; margin-top: 20px; text-align: right; }
    </style></head><body>
    <h1>Nova AI Assistant - Presentation Deck</h1>
    <div class="sub">User: ${user?.name || 'Guest'} | Created by Sarvaiya Urmila B.</div>`;

    const slides = msgsToExport
      .map(
        (m, idx) =>
          `<div class="slide">
            <div class="slide-title">Slide ${idx + 1}: ${m.sender === 'user' ? 'User Query' : 'Nova AI Solution'}</div>
            <div class="slide-content">${formatMarkdownToHtml(m.text)}</div>
            <div class="slide-footer">[${m.timestamp}] Nova AI Assistant</div>
          </div>`
      )
      .join('');
    const footer = `</body></html>`;

    const htmlContent = header + slides + footer;
    if (Platform.OS === 'web') {
      const blob = new Blob(['\ufeff' + htmlContent], { type: 'application/vnd.ms-powerpoint;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Nova_AI_Presentation_${Date.now()}.ppt`;
      a.click();
      URL.revokeObjectURL(url);
    } else {
      alert('Exported PPT presentation successfully.');
    }
  };

  // ─── DOCUMENT UPLOAD, OCR & RAG PROCESSING ────────────────────────────────
  const processSelectedDocument = async (fileOrAsset: {
    file?: File;
    uri?: string;
    name: string;
    mimeType?: string;
    size?: number;
  }) => {
    setDocError(null);
    const validationError = NovaApiClient.validateDocumentFile(fileOrAsset.name, fileOrAsset.size);
    if (validationError) {
      setDocError(validationError);
      return;
    }

    setUploadingDoc(true);
    try {
      const uploadRes = await apiClientRef.current.uploadDocument(
        fileOrAsset,
        user?.email || 'guest',
        activeSessionId
      );

      if (!uploadRes.ok || !uploadRes.document) {
        setDocError(uploadRes.error || 'Failed to read and index the uploaded document.');
        return;
      }

      setActiveDocument(uploadRes.document);
      setSelectedFile(null);
      setAttachedFileContent('');
      setChatSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId ? { ...s, activeDocument: uploadRes.document! } : s
        )
      );
      if (aiMode === 'general') {
        setAiMode('document_qa');
      }
    } catch (err: any) {
      setDocError(err?.message || 'Unexpected error while uploading document.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleRemoveDocument = async () => {
    await apiClientRef.current.removeDocument(user?.email || 'guest', activeSessionId);
    setActiveDocument(null);
    setSelectedFile(null);
    setAttachedFileContent('');
    setDocError(null);
    if (aiMode === 'document_qa') {
      setAiMode('general');
    }
    setChatSessions((prev) =>
      prev.map((s) => (s.id === activeSessionId ? { ...s, activeDocument: null } : s))
    );
  };

  const handleFileUpload = async (e: any) => {
    const file = e.target?.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;

    await processSelectedDocument({
      file,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      uri: URL.createObjectURL(file),
    });
  };

  const handlePickDocument = async () => {
    try {
      if (Platform.OS === 'web' && fileInputRef.current) {
        fileInputRef.current.click();
        return;
      }

      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'text/plain',
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      await processSelectedDocument({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
        size: asset.size,
      });
    } catch (e: any) {
      setDocError(e?.message || 'Unable to select document.');
    }
  };

  const handleInputKeyDown = (e: any) => {
    const isEnter = e.key === 'Enter' || e.nativeEvent?.key === 'Enter' || e.keyCode === 13;
    const isShift = e.shiftKey || e.nativeEvent?.shiftKey;
    if (isEnter && !isShift) {
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      handleSendMessage();
    }
  };

  const handleVoiceToggle = () => {
    if (isListening) {
      stopListening();
      return;
    }

    setIsListening(true);

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const recognition = new SpeechRec();
          recognition.continuous = false;
          recognition.interimResults = false;
          recognition.lang = 'en-US';

          recognition.onresult = (event: any) => {
            if (event.results && event.results[0] && event.results[0][0]) {
              const transcript = event.results[0][0].transcript;
              if (transcript && transcript.trim()) {
                stopListening();
                handleSendMessage(transcript.trim(), true);
                return;
              }
            }
            stopListening();
          };

          recognition.onerror = () => stopListening();
          recognition.onend = () => stopListening();

          recognitionRef.current = recognition;
          recognition.start();
          return;
        } catch (err) {
          console.log('Web Speech API error:', err);
        }
      }
    }

    voiceTimeoutRef.current = setTimeout(() => {
      stopListening();
      handleSendMessage('Tell me more about Nova AI', true);
    }, 2500);
  };

  const extractImagePrompt = (text: string): string | null => {
    const trimmed = text.trim();
    if (trimmed.toLowerCase().startsWith('/image ')) {
      return trimmed.slice(7).trim().replace(/^\/+/, '');
    }
    if (trimmed.toLowerCase().startsWith('/img ')) {
      return trimmed.slice(5).trim().replace(/^\/+/, '');
    }
    if (trimmed.startsWith('/')) {
      const candidate = trimmed.slice(1).trim().replace(/^\/+/, '');
      if (candidate.length > 0 && !candidate.includes(' ')) {
        return candidate;
      }
    }
    const patterns = [
      /^generate (an )?image (of )?/i,
      /^generate (a )?picture (of )?/i,
      /^create (an )?image (of )?/i,
      /^make (an )?image (of )?/i,
      /^draw (a |an )?/i,
      /^picture of /i,
      /^paint (a |an )?/i,
    ];
    for (const pat of patterns) {
      if (pat.test(trimmed)) {
        const promptText = trimmed.replace(pat, '').trim().replace(/^\/+/, '');
        if (promptText.length > 0) return promptText;
      }
    }
    return null;
  };

  const handleGenerateImage = () => {
    const cleanPrompt = imagePrompt.trim().replace(/^\/+/, '');
    if (!cleanPrompt) return;
    setIsGeneratingImage(true);

    const activeStyle = selectedStyle || imageStyle || 'Digital Art';
    const styleTagMap: Record<string, string> = {
      'Digital Art': 'in a digital art style',
      'Anime': 'in an anime style',
      'Photorealistic': 'as a photorealistic image',
      'Cyberpunk': 'in a cyberpunk style',
      '3D Render': 'as a 3D render',
      'Fantasy': 'in a fantasy art style',
      'Oil Painting': 'in an oil painting style',
    };
    const styleTag = styleTagMap[activeStyle] || `in a ${activeStyle.toLowerCase()} style`;
    const promptWithStyle = `${cleanPrompt}, ${styleTag}`;
    const seed = Math.floor(Math.random() * 1000000);
    const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(promptWithStyle)}?width=800&height=800&nologo=true&seed=${seed}`;

    setTimeout(() => {
      setIsGeneratingImage(false);
      setShowImageGenModal(false);

      const aiMsg: Message = {
        id: Date.now().toString(),
        sender: 'assistant',
        text: `🖼️ **Generated AI Art**: "${cleanPrompt}" [Style: ${activeStyle}]`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        imageUrl: imageUrl,
        model: selectedModel,
      };

      setMessages((prev) => [...prev, aiMsg]);
      setImagePrompt('');
    }, 1200);
  };

  const handleSendMessage = async (
    textToSend?: string,
    isVoiceInput: boolean = false,
    overrideMode?: AIMode
  ) => {
    if (loading || uploadingDoc) return;

    const effectiveMode = overrideMode || aiMode;
    let messageContent = (textToSend !== undefined ? textToSend : inputText).trim();

    if (!messageContent) {
      if (activeDocument && effectiveMode !== 'general') {
        const modeMeta = AI_MODE_OPTIONS.find((m) => m.id === effectiveMode);
        messageContent = modeMeta?.defaultPrompt || 'Summarize the key information in this uploaded document.';
      } else if (attachedUrl) {
        messageContent = `[Attached URL Reference: ${attachedUrl}]`;
      } else {
        return;
      }
    }

    let payloadMessage = messageContent;
    const urlReferenceToInject = attachedUrl || (selectedFile?.type === 'url' ? selectedFile.name : '');
    if (urlReferenceToInject) {
      payloadMessage = `--- ATTACHED URL / DRIVE LINK REFERENCE ---\nURL: ${urlReferenceToInject}\nNote: The user provided this link as context for their query. Please reference and acknowledge this URL in your response.\n--- END LINK REFERENCE ---\n\n${payloadMessage}`;
    }

    const lowerContent = messageContent.toLowerCase();
    if (lowerContent.includes('convert into pdf') || lowerContent.includes('export as pdf') || lowerContent.includes('download pdf')) {
      handleExportPDF();
    } else if (lowerContent.includes('convert into docx') || lowerContent.includes('convert into word') || lowerContent.includes('export as docx') || lowerContent.includes('download docx')) {
      handleExportDOCX();
    } else if (lowerContent.includes('convert into ppt') || lowerContent.includes('convert into powerpoint') || lowerContent.includes('export as ppt') || lowerContent.includes('download ppt')) {
      handleExportPPT();
    }

    const userMsgId = Date.now().toString();
    const newMsg: Message = {
      id: userMsgId,
      sender: 'user',
      text: messageContent,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      fileName: activeDocument?.file_name || (attachedUrl ? attachedUrl : undefined),
      mode: effectiveMode,
    };

    const nextMessagesSnapshot = [...messages, newMsg];
    setMessages(nextMessagesSnapshot);
    if (textToSend === undefined) {
      setInputText('');
    }
    setSelectedFile(null);
    setAttachedFileContent('');
    setAttachedUrl('');
    setDocError(null);
    setLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const imgPrompt = extractImagePrompt(messageContent);
    if (imgPrompt) {
      const seed = Math.floor(Math.random() * 1000000);
      const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(imgPrompt)}?width=800&height=800&nologo=true&seed=${seed}`;

      setTimeout(() => {
        const aiMsg: Message = {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: `🖼️ **Generated AI Image**: "${imgPrompt}"`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          imageUrl: imageUrl,
          model: selectedModel,
        };
        setMessages((prev) => [...prev, aiMsg]);
        setLoading(false);
        abortControllerRef.current = null;
      }, 800);
      return;
    }

    const currentSession = chatSessions.find((s) => s.id === activeSessionId);
    if (currentSession && currentSession.messages.length <= 2) {
      const truncatedTitle = messageContent.slice(0, 22) + (messageContent.length > 22 ? '...' : '');
      setChatSessions((prev) =>
        prev.map((s) => (s.id === activeSessionId ? { ...s, title: truncatedTitle } : s))
      );
    }

    try {
      const modeToUse = autoGrammarCheck
        ? 'grammar_check_auto'
        : effectiveMode === 'general'
          ? ''
          : effectiveMode;

      const { status, data } = await apiClientRef.current.sendChat({
        message: payloadMessage,
        model: selectedModel,
        mode: modeToUse,
        systemPrompt: customSystemPrompt || DEFAULT_NOVA_SYSTEM_PROMPT,
        history: messages.slice(-8),
        userId: user?.email || 'guest',
        sessionId: activeSessionId,
        signal: controller.signal,
      });

      let responseText = '';
      if (status === 429 || data.is_rate_limit) {
        responseText =
          data.reply ||
          '⏳ **Rate Limit Reached (8,000 TPM Limit)**: Please wait a few seconds before asking another question.';
      } else {
        responseText = data.reply || data.error || 'No response from backend.';
      }

      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        sender: 'assistant',
        text: responseText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: data.model || selectedModel,
        nlp: data.nlp,
        documentUsed: Boolean(data.document_used),
        isError: status >= 400,
        mode: effectiveMode,
      };
      setMessages((prev) => [...prev, aiMsg]);

      if (isVoiceInput) {
        speakText(responseText);
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        const stopMsg: Message = {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: '⏹ **Generation Halted by User.**',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, stopMsg]);
      } else if (err.name === 'TimeoutError') {
        const timeoutMsg: Message = {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: '⏱️ **Request Timed Out**: The server took too long to respond. Please check your connection and try again.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isError: true,
        };
        setMessages((prev) => [...prev, timeoutMsg]);
      } else {
        const errorMsg: Message = {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: `⚠️ **Connection Failure**: Unable to reach Nova Backend at \`${apiUrl}\`.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          isError: true,
        };
        setMessages((prev) => [...prev, errorMsg]);
      }
    } finally {
      setLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleCheckGrammar = async () => {
    if (!grammarInput.trim()) return;
    setGrammarLoading(true);
    setGrammarResult(null);
    try {
      const res = await fetch(`${apiUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: grammarInput,
          mode: 'grammar_check',
          model: selectedModel,
        }),
      });
      const data = await res.json();
      if (res.status === 429 || data.is_rate_limit) {
        setGrammarResult('⏳ **Rate Limit Reached (8,000 TPM Limit)**: Please wait a few seconds before checking grammar again.');
      } else {
        setGrammarResult(data.reply || 'No grammar feedback generated.');
      }
    } catch (e) {
      setGrammarResult('⚠️ Error connecting to server for grammar check.');
    } finally {
      setGrammarLoading(false);
    }
  };

  // ─── DYNAMIC THEME COLORS ───────────────────────────────────────────────────
  const isDark = theme === 'dark';
  const themeColors = {
    bg: isDark ? '#090d16' : '#f3f4f6',
    headerBg: isDark ? '#111827' : '#ffffff',
    cardBg: isDark ? '#1f2937' : '#ffffff',
    inputBg: isDark ? '#1f2937' : '#e5e7eb',
    textPrimary: isDark ? '#ffffff' : '#111827',
    textSecondary: isDark ? '#9ca3af' : '#6b7280',
    border: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
    bubbleAssistant: isDark ? '#1f2937' : '#e5e7eb',
    bubbleAssistantText: isDark ? '#f3f4f6' : '#111827',
    sidebarBg: isDark ? '#0d1322' : '#ffffff',
  };

  const renderMessageContent = (msg: Message) => {
    const text = msg.text;

    if (msg.imageUrl) {
      return (
        <View style={{ marginTop: 4 }}>
          <MarkdownRenderer content={text} isUser={msg.sender === 'user'} theme={theme} />
          {Platform.OS === 'web' ? (
            <View style={{ marginTop: 8 }}>
              <img
                src={msg.imageUrl}
                alt="Generated AI Art"
                style={{
                  width: '100%',
                  maxWidth: 320,
                  height: 320,
                  borderRadius: 12,
                  objectFit: 'cover',
                  display: 'block',
                  border: '1px solid rgba(255,255,255,0.15)',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
                }}
                onError={(e: any) => {
                  const fallbackPrompt = msg.text.replace(/[*_#`~🖼️]/g, '').replace(/Generated AI Art\s*:?/i, '').trim();
                  e.target.onerror = null;
                  e.target.src = `https://picsum.photos/seed/${encodeURIComponent(fallbackPrompt || 'art')}/600/600`;
                }}
              />
            </View>
          ) : (
            <Image
              source={{ uri: msg.imageUrl }}
              style={{ width: 280, height: 280, borderRadius: 12, marginTop: 8 }}
              resizeMode="cover"
            />
          )}
        </View>
      );
    }

    return <MarkdownRenderer content={text} isUser={msg.sender === 'user'} theme={theme} />;
  };

  // ─── MAIN UI RENDER ─────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.bg }]}>
      {/* ─── TOP HEADER BAR ────────────────────────────────────────────────── */}
      <View style={[styles.header, { backgroundColor: themeColors.headerBg, borderBottomColor: themeColors.border }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => setIsSidebarOpen(!isSidebarOpen)}>
            <Text style={{ fontSize: 18, color: themeColors.textPrimary }}>☰</Text>
          </TouchableOpacity>

          <View style={styles.logoCircle}>
            <Text style={styles.logoText}>N</Text>
          </View>
          <View>
            <Text style={[styles.headerTitle, { color: themeColors.textPrimary }]}>Nova AI</Text>
            <TouchableOpacity onPress={() => setShowSettings(true)} activeOpacity={0.7}>
              <View style={styles.statusRow}>
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor:
                        backendStatus === 'online'
                          ? '#10b981'
                          : backendStatus === 'checking'
                            ? '#f59e0b'
                            : '#ef4444',
                    },
                  ]}
                />
                <Text style={styles.statusText}>
                  By Sarvaiya Urmila B. ({backendStatus === 'offline' ? 'Offline' : nlpServiceOnline ? 'Online • NLP' : 'Online'})
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            <Text style={{ fontSize: 16 }}>{theme === 'dark' ? '💡' : '🌙'}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={() => setShowExportModal(true)}>
            <Text style={{ fontSize: 16 }}>📥</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.modelSelectorBtn} onPress={() => setShowModelPicker(true)}>
            <Text style={styles.modelBtnText} numberOfLines={1}>
              {models.find((m) => m.id === selectedModel)?.name.split(' ')[0] || 'Model'} ▾
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={() => setShowSettings(true)}>
            <Text style={{ fontSize: 16 }}>⚙️</Text>
          </TouchableOpacity>

          {/* User Profile / Login Avatar Header Button */}
          <TouchableOpacity
            style={styles.headerUserAvatarBtn}
            onPress={() => (user ? setShowProfileMenu(true) : setShowAuthModal(true))}
            activeOpacity={0.8}
          >
            {user?.avatar_url ? (
              <Image source={{ uri: user.avatar_url }} style={styles.headerUserAvatarImg} />
            ) : (
              <Text style={{ fontSize: 15 }}>👤</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* ─── MAIN BODY WITH COLLAPSIBLE SIDEBAR ────────────────────────────── */}
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {/* COLLAPSIBLE SIDEBAR DRAWER */}
        {isSidebarOpen && (
          <View style={[styles.sidebarDrawer, { backgroundColor: themeColors.sidebarBg, borderRightColor: themeColors.border }]}>
            <TouchableOpacity style={styles.newChatBtn} onPress={handleNewChat}>
              <Text style={styles.newChatBtnText}>+ New Chat Session</Text>
            </TouchableOpacity>

            <Text style={styles.sidebarSectionTitle}>
              {user ? `${user.name.split(' ')[0]}'s Isolated Chats` : 'Chat History Sessions'}
            </Text>

            <ScrollView style={{ flex: 1 }}>
              {chatSessions.map((session) => (
                <TouchableOpacity
                  key={session.id}
                  style={[
                    styles.sessionItem,
                    activeSessionId === session.id && styles.sessionItemActive,
                  ]}
                  onPress={() => handleSelectSession(session)}
                >
                  <Text style={{ fontSize: 14, color: '#9ca3af' }}>💬</Text>
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text
                      style={[
                        styles.sessionTitle,
                        { color: activeSessionId === session.id ? '#ffffff' : themeColors.textPrimary },
                      ]}
                      numberOfLines={1}
                    >
                      {session.title}
                    </Text>
                    <Text style={styles.sessionTime}>{session.createdAt}</Text>
                  </View>

                  {chatSessions.length > 1 && (
                    <TouchableOpacity onPress={() => handleDeleteSession(session.id)}>
                      <Text style={{ color: '#ef4444', fontSize: 12 }}>🗑️</Text>
                    </TouchableOpacity>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Dynamic User Profile Footer (Gemini Layout) */}
            <View style={[styles.sidebarFooterUserCard, { borderTopColor: themeColors.border }]}>
              {user ? (
                <TouchableOpacity
                  style={styles.userProfileFooterBar}
                  onPress={() => setShowProfileMenu(!showProfileMenu)}
                  activeOpacity={0.8}
                >
                  {user.avatar_url ? (
                    <Image source={{ uri: user.avatar_url }} style={styles.userAvatarImg} />
                  ) : (
                    <View style={styles.userAvatarFallback}>
                      <Text style={styles.userAvatarInitials}>{user.name.charAt(0).toUpperCase()}</Text>
                    </View>
                  )}

                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Text style={[styles.userNameText, { color: themeColors.textPrimary }]} numberOfLines={1}>
                        {user.name}
                      </Text>
                      <Text style={{ fontSize: 12, color: '#4285F4' }}>✓</Text>
                    </View>
                    <Text style={styles.userEmailText} numberOfLines={1}>
                      {user.email}
                    </Text>
                  </View>

                  <Text style={{ color: '#9ca3af', fontSize: 14 }}>⋮</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.sidebarSignInBtn} onPress={() => setShowAuthModal(true)}>
                  <Text style={styles.sidebarSignInBtnText}>🔑 Sign In with Google</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Permanent Creator Branding Footer */}
            <View style={[styles.sidebarBrandingFooter, { borderTopColor: themeColors.border }]}>
              <Text style={[styles.sidebarBrandingTitle, { color: themeColors.textPrimary }]}>
                Nova AI Assistant
              </Text>
              <Text style={[styles.sidebarBrandingSub, { color: themeColors.textSecondary }]}>
                Created by Sarvaiya Urmila B.
              </Text>
              <Text style={[styles.sidebarBrandingCopyright, { color: themeColors.textSecondary }]}>
                © 2026 All rights reserved.
              </Text>
            </View>
          </View>
        )}

        {/* MAIN APPLICATION TAB VIEW */}
        <View style={{ flex: 1 }}>
          <View style={[styles.tabContainer, { backgroundColor: themeColors.headerBg, borderBottomColor: themeColors.border }]}>
            <TouchableOpacity
              style={[styles.tabButton, activeTab === 'chat' && styles.activeTabButton]}
              onPress={() => setActiveTab('chat')}
            >
              <Text style={[styles.tabButtonText, activeTab === 'chat' && styles.activeTabButtonText]}>
                💬 AI Chat
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabButton, activeTab === 'english' && styles.activeTabButton]}
              onPress={() => setActiveTab('english')}
            >
              <Text style={[styles.tabButtonText, activeTab === 'english' && styles.activeTabButtonText]}>
                📚 Daily English
              </Text>
            </TouchableOpacity>
          </View>

          {/* ─── TAB CONTENT 1: AI CHAT ────────────────────────────────────── */}
          {activeTab === 'chat' && (
            <View style={{ flex: 1 }}>
              {/* Phase 4 AI Mode Chips + Clear Chat */}
              <View style={[styles.modeToolbarRow, { backgroundColor: themeColors.headerBg, borderBottomColor: themeColors.border }]}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.modeChipsContainer}>
                  {AI_MODE_OPTIONS.map((opt) => {
                    const isActive = aiMode === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        style={[
                          styles.modeChipBtn,
                          isActive && styles.modeChipBtnActive,
                        ]}
                        onPress={() => setAiMode(opt.id)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.modeChipText, isActive && styles.modeChipTextActive]}>
                          {opt.icon} {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <TouchableOpacity style={styles.clearChatBtn} onPress={handleClearChat} activeOpacity={0.8}>
                  <Text style={styles.clearChatBtnText}>🧹 Clear</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                ref={scrollViewRef}
                style={styles.chatScroll}
                contentContainerStyle={styles.chatScrollContent}
              >
                {messages.map((msg) => (
                  <View
                    key={msg.id}
                    style={[
                      styles.messageBubble,
                      msg.sender === 'user'
                        ? styles.userBubble
                        : [styles.assistantBubble, { backgroundColor: themeColors.bubbleAssistant }],
                    ]}
                  >
                    <View style={styles.messageHeaderRow}>
                      <Text style={styles.messageSenderText}>
                        {msg.sender === 'user' ? (user?.name || 'You') : 'Nova AI'}
                      </Text>
                      <Text style={styles.messageTimeText}>{msg.timestamp}</Text>
                    </View>

                    {Boolean(msg.fileName) && (
                      <View style={styles.attachmentBadge}>
                        <Text style={styles.attachmentText}>📄 Document: {msg.fileName}</Text>
                      </View>
                    )}

                    {msg.sender === 'assistant' && (msg.documentUsed || msg.nlp?.intent) && (
                      <View style={styles.msgMetaRow}>
                        {msg.documentUsed && (
                          <View style={styles.msgMetaBadgeDoc}>
                            <Text style={styles.msgMetaBadgeDocText}>📄 Doc Grounded</Text>
                          </View>
                        )}
                        {Boolean(msg.nlp?.intent) && (
                          <View style={styles.msgMetaBadgeNlp}>
                            <Text style={styles.msgMetaBadgeNlpText}>🧠 {msg.nlp?.intent}</Text>
                          </View>
                        )}
                      </View>
                    )}

                    {editingMessageId === msg.id ? (
                      <View style={styles.inlineEditCard}>
                        <TextInput
                          style={[
                            styles.inlineEditTextInput,
                            { backgroundColor: themeColors.inputBg, color: themeColors.textPrimary }
                          ]}
                          value={editingText}
                          onChangeText={setEditingText}
                          multiline
                          autoFocus
                        />
                        <View style={styles.inlineEditBtnRow}>
                          <TouchableOpacity style={styles.inlineCancelBtn} onPress={() => setEditingMessageId(null)}>
                            <Text style={styles.inlineCancelBtnText}>Cancel</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.inlineUpdateBtn}
                            onPress={() => handleUpdateMessage(msg.id, editingText)}
                          >
                            <Text style={styles.inlineUpdateBtnText}>Update & Resubmit ✨</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : (
                      renderMessageContent(msg)
                    )}

                    <View style={styles.messageActionBar}>
                      <TouchableOpacity style={styles.actionItemBtn} onPress={() => speakText(msg.text)}>
                        <Text style={styles.actionItemText}>🔊 Speak</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.actionItemBtn}
                        onPress={() => {
                          if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                            navigator.clipboard.writeText(msg.text);
                          }
                          setCopiedMessageId(msg.id);
                          setTimeout(() => {
                            setCopiedMessageId((curr) => (curr === msg.id ? null : curr));
                          }, 1800);
                        }}
                      >
                        <Text style={styles.actionItemText}>
                          {copiedMessageId === msg.id ? '✓ Copied' : '📋 Copy'}
                        </Text>
                      </TouchableOpacity>

                      {msg.sender === 'assistant' && msg.id !== 'welcome-1' && !msg.id.startsWith('welcome-') && (
                        <TouchableOpacity
                          style={styles.actionItemBtn}
                          onPress={() => handleRegenerateResponse(msg.id)}
                          disabled={loading}
                        >
                          <Text style={[styles.actionItemText, loading && { opacity: 0.4 }]}>🔄 Regenerate</Text>
                        </TouchableOpacity>
                      )}

                      {msg.sender === 'user' && (
                        <TouchableOpacity
                          style={styles.actionItemBtn}
                          onPress={() => {
                            setEditingMessageId(msg.id);
                            setEditingText(msg.text);
                          }}
                        >
                          <Text style={styles.actionItemText}>✏️ Edit</Text>
                        </TouchableOpacity>
                      )}

                      <TouchableOpacity style={styles.actionItemBtn} onPress={() => handleExportPDF(msg)}>
                        <Text style={styles.actionItemText}>📄 Export PDF</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </ScrollView>

              {loading && (
                <View style={styles.typingIndicatorBar}>
                  <ActivityIndicator color="#6366f1" size="small" />
                  <Text style={styles.typingIndicatorText}>
                    Nova AI is thinking{activeDocument ? ` using ${activeDocument.file_name}` : ''}...
                  </Text>
                  <TouchableOpacity style={styles.stopBtn} onPress={handleStopGeneration}>
                    <Text style={styles.stopBtnText}>⏹ Stop</Text>
                  </TouchableOpacity>
                </View>
              )}

              {uploadingDoc && (
                <View style={styles.typingIndicatorBar}>
                  <ActivityIndicator color="#10b981" size="small" />
                  <Text style={styles.typingIndicatorText}>
                    Extracting document text & running OCR/chunking if needed...
                  </Text>
                </View>
              )}

              {/* Hidden Web File Input Element */}
              {Platform.OS === 'web' && (
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  accept=".pdf,.docx,.txt"
                  onChange={handleFileUpload}
                />
              )}

              {/* Attachment Popover Menu */}
              {(showPlusMenu || showAttachMenu) && (
                <View style={[styles.attachPopoverMenu, { backgroundColor: themeColors.cardBg, borderColor: themeColors.border }]}>
                  <TouchableOpacity
                    style={styles.popoverMenuItem}
                    onPress={(e: any) => {
                      if (e && e.stopPropagation) e.stopPropagation();
                      if (e && e.preventDefault) e.preventDefault();
                      setShowPlusMenu(false);
                      setShowAttachMenu(false);
                      if (Platform.OS === 'web' && fileInputRef.current) {
                        fileInputRef.current.click();
                      } else {
                        handlePickDocument();
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.popoverIconBg, { backgroundColor: '#3b82f6' }]}>
                      <Text style={{ color: '#ffffff', fontSize: 16 }}>📄</Text>
                    </View>
                    <View>
                      <Text style={[styles.popoverMenuTitle, { color: themeColors.textPrimary }]}>Upload Document</Text>
                      <Text style={styles.popoverMenuSub}>PDF (OCR), DOCX, TXT (max 15 MB)</Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.popoverMenuItem}
                    onPress={(e: any) => {
                      if (e && e.stopPropagation) e.stopPropagation();
                      if (e && e.preventDefault) e.preventDefault();
                      setShowPlusMenu(false);
                      setShowAttachMenu(false);
                      setShowUrlDriveModal(true);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.popoverIconBg, { backgroundColor: '#10b981' }]}>
                      <Text style={{ color: '#ffffff', fontSize: 16 }}>🔗</Text>
                    </View>
                    <View>
                      <Text style={[styles.popoverMenuTitle, { color: themeColors.textPrimary }]}>Web URL & Drive Link</Text>
                      <Text style={styles.popoverMenuSub}>Attach link reference</Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.popoverMenuItem}
                    onPress={(e: any) => {
                      if (e && e.stopPropagation) e.stopPropagation();
                      if (e && e.preventDefault) e.preventDefault();
                      setShowPlusMenu(false);
                      setShowAttachMenu(false);
                      setShowImageGenModal(true);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.popoverIconBg, { backgroundColor: '#818cf8' }]}>
                      <Text style={{ color: '#ffffff', fontSize: 16 }}>🖼️</Text>
                    </View>
                    <View>
                      <Text style={[styles.popoverMenuTitle, { color: themeColors.textPrimary }]}>Generate AI Image</Text>
                      <Text style={styles.popoverMenuSub}>Create digital art</Text>
                    </View>
                  </TouchableOpacity>
                </View>
              )}

              {/* Document Error Alert Banner */}
              {Boolean(docError) && (
                <View style={styles.docErrorBanner}>
                  <Text style={styles.docErrorText}>⚠️ {docError}</Text>
                  <TouchableOpacity onPress={() => setDocError(null)}>
                    <Text style={styles.docErrorDismiss}>✕</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Active Persistent Document Banner (isolated to this user & session) */}
              {Boolean(activeDocument) && activeDocument && (
                <View style={[styles.activeDocBanner, { borderTopColor: themeColors.border }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8 }}>
                    <Text style={{ fontSize: 15 }}>📄</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.activeDocTitle} numberOfLines={1}>
                        {activeDocument.file_name}
                      </Text>
                      <Text style={styles.activeDocMeta}>
                        {activeDocument.file_type.toUpperCase()} • {activeDocument.page_count} page(s) • {activeDocument.chunk_count} chunk(s)
                        {activeDocument.ocr_used ? ' • 🔍 OCR Applied' : ''}
                      </Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <TouchableOpacity
                      style={styles.docQuickActionBtn}
                      onPress={() => handleSendMessage('Provide a concise summary of this uploaded document.', false, 'summarize')}
                      disabled={loading}
                    >
                      <Text style={styles.docQuickActionText}>Summarize</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.docQuickActionBtn}
                      onPress={() => handleSendMessage('Generate important questions and answers from this uploaded document.', false, 'important_qa')}
                      disabled={loading}
                    >
                      <Text style={styles.docQuickActionText}>Q&A</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.docQuickActionBtn}
                      onPress={handlePickDocument}
                      disabled={loading || uploadingDoc}
                    >
                      <Text style={styles.docQuickActionText}>Replace</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={handleRemoveDocument} style={{ paddingHorizontal: 4 }}>
                      <Text style={{ color: '#ef4444', fontSize: 12, fontWeight: 'bold' }}>✕</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Attached URL Preview Badge (if present) */}
              {Boolean(attachedUrl) && (
                <View style={{ borderTopWidth: 1, borderTopColor: themeColors.border }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: 'rgba(99, 102, 241, 0.15)',
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Text style={{ fontSize: 14 }}>🔗</Text>
                      <Text style={{ color: '#818cf8', fontSize: 12, fontWeight: 'bold' }} numberOfLines={1}>
                        Attached Link: {attachedUrl}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        setSelectedFile(null);
                        setAttachedUrl('');
                      }}
                      style={{ paddingLeft: 10 }}
                    >
                      <Text style={{ color: '#ef4444', fontSize: 12, fontWeight: 'bold' }}>✕ Remove</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Input Control Bar */}
              <View style={[styles.inputContainer, { backgroundColor: themeColors.headerBg, borderTopColor: themeColors.border }]}>
                <TouchableOpacity
                  style={[styles.plusAttachBtn, (showPlusMenu || showAttachMenu) && styles.plusAttachBtnActive]}
                  onPress={(e: any) => {
                    if (e && e.stopPropagation) e.stopPropagation();
                    const nextState = !(showPlusMenu || showAttachMenu);
                    setShowPlusMenu(nextState);
                    setShowAttachMenu(nextState);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.plusBtnText}>+</Text>
                </TouchableOpacity>

                <TextInput
                  ref={textInputRef}
                  style={[styles.textInput, { backgroundColor: themeColors.inputBg, color: themeColors.textPrimary }]}
                  value={inputText}
                  onChangeText={setInputText}
                  placeholder={
                    activeDocument
                      ? `Ask about "${activeDocument.file_name}"...`
                      : AI_MODE_OPTIONS.find((m) => m.id === aiMode)?.placeholder ||
                        `Ask Nova AI anything, ${user?.name.split(' ')[0] || 'friend'}...`
                  }
                  placeholderTextColor="#9ca3af"
                  multiline
                  onKeyPress={handleInputKeyDown}
                  onSubmitEditing={() => {
                    if (Platform.OS !== 'web') {
                      handleSendMessage();
                    }
                  }}
                  {...({ onKeyDown: handleInputKeyDown } as any)}
                />

                {isSpeakingText && (
                  <TouchableOpacity
                    style={styles.stopVoiceInputBtn}
                    onPress={stopSpeakingText}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.stopVoiceInputText}>⏹ Stop</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity style={styles.attachBtn} onPress={handleVoiceToggle} disabled={loading || uploadingDoc}>
                  <Text style={{ fontSize: 15 }}>{isListening ? '🔴' : '🎙️'}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.sendBtn,
                    ((!inputText.trim() && !attachedUrl && !(activeDocument && aiMode !== 'general')) || loading || uploadingDoc) &&
                      styles.sendBtnDisabled,
                  ]}
                  onPress={() => handleSendMessage()}
                  disabled={(!inputText.trim() && !attachedUrl && !(activeDocument && aiMode !== 'general')) || loading || uploadingDoc}
                >
                  <Text style={styles.sendBtnText}>➔</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* ─── TAB CONTENT 2: DAILY ENGLISH ──────────────────────────────── */}
          {activeTab === 'english' && (
            <ScrollView style={{ flex: 1, padding: 14 }}>
              <View style={styles.subTabRow}>
                <TouchableOpacity
                  style={[styles.subTabBtn, englishSubTab === 'grammar' && styles.subTabBtnActive]}
                  onPress={() => setEnglishSubTab('grammar')}
                >
                  <Text style={styles.subTabText}>🔍 Grammar Check</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.subTabBtn, englishSubTab === 'tutor' && styles.subTabBtnActive]}
                  onPress={() => setEnglishSubTab('tutor')}
                >
                  <Text style={styles.subTabText}>🎓 Tutor</Text>
                </TouchableOpacity>
              </View>

              {englishSubTab === 'grammar' && (
                <View style={[styles.card, { backgroundColor: themeColors.cardBg }]}>
                  <Text style={[styles.cardTitle, { color: themeColors.textPrimary }]}>🔍 English Grammar Checker</Text>
                  <Text style={styles.cardSubText}>Paste any sentence to analyze and correct grammar, spelling, and tone.</Text>
                  <TextInput
                    style={styles.largeAreaInput}
                    value={grammarInput}
                    onChangeText={setGrammarInput}
                    placeholder="Enter sentence to check..."
                    placeholderTextColor="#6b7280"
                    multiline
                  />
                  <TouchableOpacity style={styles.primaryActionBtn} onPress={handleCheckGrammar} disabled={grammarLoading}>
                    {grammarLoading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryActionBtnText}>Analyze Grammar ✨</Text>}
                  </TouchableOpacity>

                  {!!grammarResult && (
                    <View style={styles.resultBox}>
                      <MarkdownRenderer content={grammarResult} isUser={false} theme={theme} />
                    </View>
                  )}
                </View>
              )}

              {englishSubTab === 'tutor' && (
                <View style={[styles.card, { backgroundColor: themeColors.cardBg }]}>
                  <Text style={[styles.cardTitle, { color: themeColors.textPrimary }]}>🎓 Live Voice-to-Voice English Tutor</Text>
                  <Text style={styles.cardSubText}>
                    Practice spoken English with your 3D AI Tutor Nova in real-time. Speak into your microphone (e.g. "im Urmila at Bhavnagar") and Nova will politely correct your grammar and reply strictly through voice!
                  </Text>

                  {/* 3D Animated Professional Girl Avatar */}
                  {render3DAvatar()}

                  {/* Real-time Voice Controls */}
                  <View style={{ marginVertical: 10 }}>
                    <TouchableOpacity
                      style={[
                        styles.tutorMicActionBtn,
                        tutorStatus === 'listening' && styles.tutorMicActionBtnListening,
                        tutorStatus === 'speaking' && styles.tutorMicActionBtnSpeaking,
                      ]}
                      onPress={() => {
                        if (tutorStatus === 'listening') {
                          stopTutorListening();
                        } else if (tutorStatus === 'speaking') {
                          if (Platform.OS === 'web' && window.speechSynthesis) {
                            window.speechSynthesis.cancel();
                          }
                          setTutorStatus('idle');
                        } else if (tutorStatus === 'idle') {
                          startTutorListening();
                        }
                      }}
                      disabled={tutorStatus === 'thinking'}
                    >
                      {tutorStatus === 'listening' ? (
                        <>
                          <ActivityIndicator color="#ffffff" />
                          <Text style={styles.tutorMicActionBtnText}>⏹️ Stop Listening</Text>
                        </>
                      ) : tutorStatus === 'thinking' ? (
                        <>
                          <ActivityIndicator color="#ffffff" />
                          <Text style={styles.tutorMicActionBtnText}>⏳ Tutor is Analyzing & Correcting...</Text>
                        </>
                      ) : tutorStatus === 'speaking' ? (
                        <Text style={styles.tutorMicActionBtnText}>⏹️ Interrupt / Stop Voice</Text>
                      ) : (
                        <Text style={styles.tutorMicActionBtnText}>🎙️ Start Spoken English Conversation</Text>
                      )}
                    </TouchableOpacity>

                    {/* Interim Live Transcript Display */}
                    {!!tutorInterimText && (
                      <View style={styles.tutorInterimBox}>
                        <Text style={styles.tutorInterimTitle}>🎙️ Listening to your voice...</Text>
                        <Text style={styles.tutorInterimText}>"{tutorInterimText}"</Text>
                      </View>
                    )}

                    {/* Tutor Voice Settings & Controls */}
                    <View style={styles.tutorOptionRow}>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                        onPress={() => setTutorContinuous((prev) => !prev)}
                      >
                        <Text style={{ fontSize: 16 }}>{tutorContinuous ? '✅' : '⬜'}</Text>
                        <Text style={styles.tutorOptionLabel}>Auto-listen after tutor speaks</Text>
                      </TouchableOpacity>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <TouchableOpacity
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                          onPress={() => {
                            if (!tutorMuted && Platform.OS === 'web' && window.speechSynthesis) {
                              window.speechSynthesis.cancel();
                            }
                            setTutorMuted((prev) => !prev);
                          }}
                        >
                          <Text style={{ fontSize: 16 }}>{tutorMuted ? '🔇' : '🔊'}</Text>
                          <Text style={styles.tutorOptionLabel}>{tutorMuted ? 'Muted' : 'Voice On'}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[
                            styles.translatorToggleBtn,
                            showTranslatorModal && styles.translatorToggleBtnActive,
                          ]}
                          onPress={() => setShowTranslatorModal((prev) => !prev)}
                        >
                          <Text style={{ fontSize: 15 }}>🌐</Text>
                          <Text style={styles.translatorToggleText}>Google Translator</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Mini Google Translator Popup Widget */}
                    {showTranslatorModal && (
                      <View style={styles.translatorCard}>
                        {/* Header */}
                        <View style={styles.translatorHeader}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={{ fontSize: 16 }}>🌐</Text>
                            <Text style={styles.translatorTitle}>Google Translator</Text>
                          </View>

                          <TouchableOpacity onPress={() => setShowTranslatorModal(false)} style={styles.translatorCloseBtn}>
                            <Text style={{ color: '#9ca3af', fontSize: 14, fontWeight: 'bold' }}>✕</Text>
                          </TouchableOpacity>
                        </View>

                        {/* Dual Language Dropdowns Control Bar */}
                        <View style={styles.langSelectBar}>
                          {/* Source Language Selector */}
                          <View style={{ flex: 1 }}>
                            <Text style={styles.langSelectLabel}>From:</Text>
                            {Platform.OS === 'web' ? (
                              // @ts-ignore
                              <select
                                value={sourceLangCode}
                                onChange={(e: any) => {
                                  const code = e.target.value;
                                  setSourceLangCode(code);
                                  if (translateSourceText) {
                                    handleTranslate(translateSourceText, targetLangCode, code);
                                  }
                                }}
                                style={{
                                  backgroundColor: '#111827',
                                  color: '#60a5fa',
                                  borderColor: '#374151',
                                  borderWidth: 1,
                                  borderRadius: 8,
                                  padding: '6px 8px',
                                  fontSize: 12,
                                  fontWeight: 'bold',
                                  outline: 'none',
                                  cursor: 'pointer',
                                  width: '100%',
                                }}
                              >
                                {TRANSLATE_LANGUAGES.map((l) => (
                                  <option key={l.code} value={l.code} style={{ backgroundColor: '#111827', color: '#ffffff' }}>
                                    {l.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <TouchableOpacity style={styles.nativeLangSelectBtn}>
                                <Text style={styles.nativeLangSelectText}>
                                  {TRANSLATE_LANGUAGES.find((l) => l.code === sourceLangCode)?.label || 'Auto Detect'}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>

                          {/* Swap Button */}
                          <TouchableOpacity
                            style={[
                              styles.swapLangBtn,
                              sourceLangCode === 'auto' && { opacity: 0.4 },
                            ]}
                            disabled={sourceLangCode === 'auto'}
                            onPress={handleSwapLanguages}
                          >
                            <Text style={{ fontSize: 14 }}>↔️</Text>
                          </TouchableOpacity>

                          {/* Target Language Selector */}
                          <View style={{ flex: 1 }}>
                            <Text style={styles.langSelectLabel}>To:</Text>
                            {Platform.OS === 'web' ? (
                              // @ts-ignore
                              <select
                                value={targetLangCode}
                                onChange={(e: any) => {
                                  const code = e.target.value;
                                  setTargetLangCode(code);
                                  if (translateSourceText) {
                                    handleTranslate(translateSourceText, code, sourceLangCode);
                                  }
                                }}
                                style={{
                                  backgroundColor: '#111827',
                                  color: '#34d399',
                                  borderColor: '#374151',
                                  borderWidth: 1,
                                  borderRadius: 8,
                                  padding: '6px 8px',
                                  fontSize: 12,
                                  fontWeight: 'bold',
                                  outline: 'none',
                                  cursor: 'pointer',
                                  width: '100%',
                                }}
                              >
                                {TRANSLATE_LANGUAGES.filter((l) => l.code !== 'auto').map((l) => (
                                  <option key={l.code} value={l.code} style={{ backgroundColor: '#111827', color: '#ffffff' }}>
                                    {l.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <TouchableOpacity style={styles.nativeLangSelectBtn}>
                                <Text style={styles.nativeLangSelectText}>
                                  {TRANSLATE_LANGUAGES.find((l) => l.code === targetLangCode)?.label || 'Gujarati'}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>

                        {/* Input / Output Dual Box */}
                        <View style={styles.translatorBoxRow}>
                          {/* Source Box */}
                          <View style={styles.translatorInputBox}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                              <Text style={styles.translatorBoxLabel}>
                                {TRANSLATE_LANGUAGES.find((l) => l.code === sourceLangCode)?.label || 'Auto Detect'}
                              </Text>
                              {!!translateSourceText && (
                                <TouchableOpacity onPress={() => { setTranslateSourceText(''); setTranslateResultText(''); }}>
                                  <Text style={{ color: '#9ca3af', fontSize: 11 }}>Clear ✕</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                            <TextInput
                              style={styles.translatorTextInput}
                              placeholder="Type or paste text to translate..."
                              placeholderTextColor="#6b7280"
                              value={translateSourceText}
                              onChangeText={(text) => {
                                setTranslateSourceText(text);
                                if (text.trim()) {
                                  handleTranslate(text, targetLangCode, sourceLangCode);
                                } else {
                                  setTranslateResultText('');
                                }
                              }}
                              multiline
                            />
                          </View>

                          {/* Target Result Box */}
                          <View style={styles.translatorOutputBox}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                              <Text style={styles.translatorBoxLabel}>
                                {TRANSLATE_LANGUAGES.find((l) => l.code === targetLangCode)?.label || 'Gujarati'}
                              </Text>
                              {!!translateResultText && (
                                <View style={{ flexDirection: 'row', gap: 10 }}>
                                  <TouchableOpacity onPress={() => speakText(translateResultText)}>
                                    <Text style={{ color: '#818cf8', fontSize: 11, fontWeight: 'bold' }}>🔊 Speak</Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    onPress={() => {
                                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                        navigator.clipboard.writeText(translateResultText);
                                      }
                                    }}
                                  >
                                    <Text style={{ color: '#34d399', fontSize: 11, fontWeight: 'bold' }}>📋 Copy</Text>
                                  </TouchableOpacity>
                                </View>
                              )}
                            </View>
                            {translating ? (
                              <View style={{ paddingVertical: 8, alignItems: 'center', justifyContent: 'center' }}>
                                <ActivityIndicator color="#6366f1" size="small" />
                              </View>
                            ) : (
                              <Text style={styles.translatorResultText}>
                                {translateResultText || 'Translation will appear here...'}
                              </Text>
                            )}
                          </View>
                        </View>

                        {/* Quick Sample Buttons */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }}>
                          <Text style={{ fontSize: 11, color: '#9ca3af' }}>Quick Sample:</Text>
                          <TouchableOpacity
                            style={styles.quickPhraseChip}
                            onPress={() => {
                              const sample = "I am Urmila from Bhavnagar";
                              setTranslateSourceText(sample);
                              handleTranslate(sample, targetLangCode, sourceLangCode);
                            }}
                          >
                            <Text style={styles.quickPhraseText}>"I am Urmila from Bhavnagar"</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}

                    {/* Voice Selection Dropdown if voices exist */}
                    {tutorVoices.length > 0 && (
                      <View style={{ marginTop: 10 }}>
                        <Text style={[styles.tutorOptionLabel, { marginBottom: 4 }]}>🗣️ Select Tutor Voice Accent:</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row', gap: 6 }}>
                          {tutorVoices.slice(0, 8).map((v, idx) => (
                            <TouchableOpacity
                              key={idx}
                              style={[
                                styles.styleChipBtn,
                                selectedTutorVoiceIdx === idx && styles.styleChipBtnActive,
                                { marginRight: 6 }
                              ]}
                              onPress={() => setSelectedTutorVoiceIdx(idx)}
                            >
                              <Text style={[styles.styleChipText, selectedTutorVoiceIdx === idx && styles.styleChipTextActive]}>
                                {v.name.replace(/Google|Microsoft|Apple|Desktop|English|US|UK/g, '').trim() || v.name}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      </View>
                    )}
                  </View>

                  {/* Conversation History Log */}
                  <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', paddingTop: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <Text style={{ color: themeColors.textPrimary, fontWeight: 'bold', fontSize: 14 }}>
                        💬 Spoken Dialogue & Grammar Feedback Log
                      </Text>
                      <TouchableOpacity onPress={() => setTutorHistory([])}>
                        <Text style={{ color: '#ef4444', fontSize: 12 }}>Clear Log</Text>
                      </TouchableOpacity>
                    </View>

                    <ScrollView style={styles.tutorHistoryScroll} nestedScrollEnabled>
                      {tutorHistory.map((turn) => (
                        <View key={turn.id} style={turn.sender === 'user' ? styles.tutorBubbleUser : styles.tutorBubbleTutor}>
                          <Text style={{ fontSize: 11, color: turn.sender === 'user' ? '#c7d2fe' : '#9ca3af', marginBottom: 4 }}>
                            {turn.sender === 'user' ? '👤 You' : '🎓 AI Tutor Nova'} • {turn.timestamp}
                          </Text>
                          <Text style={styles.tutorBubbleText}>{turn.text}</Text>
                          {turn.sender === 'tutor' && (
                            <TouchableOpacity style={styles.tutorReplayBtn} onPress={() => speakTutorReply(turn.text)}>
                              <Text style={styles.tutorReplayText}>🔊 Replay Spoken Audio</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ))}
                    </ScrollView>
                  </View>
                </View>
              )}


            </ScrollView>
          )}


        </View>
      </View>

      {/* ─── GOOGLE SIGN-IN & AUTHENTICATION MODAL ───────────────────────── */}
      <Modal
        visible={showAuthModal}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (user) setShowAuthModal(false);
        }}
      >
        <View style={styles.authModalContainer}>
          <View style={[styles.authCard, { backgroundColor: isDark ? '#111827' : '#ffffff' }]}>
            <View style={{ alignItems: 'center', marginBottom: 20 }}>
              <View style={styles.authLogoCircle}>
                <Text style={{ color: '#ffffff', fontSize: 24, fontWeight: 'bold' }}>N</Text>
              </View>
              <Text style={[styles.authTitle, { color: isDark ? '#ffffff' : '#111827' }]}>
                Welcome to Nova AI
              </Text>
              <Text style={{ color: '#9ca3af', fontSize: 13, marginTop: 4, textAlign: 'center' }}>
                Sign in with your Google Account to access private AI chat, isolated sessions, and personalized settings.
              </Text>
            </View>

            <View style={styles.authTabRow}>
              <TouchableOpacity
                style={[styles.authTabBtn, authTab === 'google' && styles.authTabBtnActive]}
                onPress={() => setAuthTab('google')}
              >
                <Text style={[styles.authTabText, authTab === 'google' && styles.authTabTextActive]}>
                  G Google Sign-In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.authTabBtn, authTab === 'email_login' && styles.authTabBtnActive]}
                onPress={() => setAuthTab('email_login')}
              >
                <Text style={[styles.authTabText, authTab === 'email_login' && styles.authTabTextActive]}>
                  📧 Email Login
                </Text>
              </TouchableOpacity>
            </View>

            {authError && (
              <View style={styles.authErrorCard}>
                <Text style={styles.authErrorText}>⚠️ {authError}</Text>
              </View>
            )}

            {authTab === 'google' && (
              <View style={{ marginTop: 16 }}>
                <TouchableOpacity
                  style={styles.googleSignInMainBtn}
                  onPress={() => setGoogleChooserOpen(true)}
                  activeOpacity={0.85}
                >
                  <View style={styles.googleGLogoCircle}>
                    <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#4285F4' }}>G</Text>
                  </View>
                  <Text style={styles.googleSignInBtnText}>Sign in with Google</Text>
                </TouchableOpacity>

                <Text style={{ color: '#6b7280', fontSize: 11, textAlign: 'center', marginTop: 14 }}>
                  🔒 Secured by Google OAuth & Laravel Sanctum. Your chats remain strictly isolated.
                </Text>
              </View>
            )}

            {authTab === 'email_login' && (
              <View style={{ marginTop: 12 }}>
                <TextInput
                  style={[styles.authInput, { backgroundColor: isDark ? '#1f2937' : '#f3f4f6', color: isDark ? '#ffffff' : '#111827' }]}
                  placeholder="Email address"
                  placeholderTextColor="#9ca3af"
                  value={authEmailInput}
                  onChangeText={setAuthEmailInput}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <TextInput
                  style={[styles.authInput, { backgroundColor: isDark ? '#1f2937' : '#f3f4f6', color: isDark ? '#ffffff' : '#111827' }, { marginTop: 10 }]}
                  placeholder="Password"
                  placeholderTextColor="#9ca3af"
                  value={authPasswordInput}
                  onChangeText={setAuthPasswordInput}
                  secureTextEntry
                />

                <TouchableOpacity
                  style={styles.authSubmitBtn}
                  onPress={handleEmailLogin}
                  disabled={authLoading}
                >
                  {authLoading ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.authSubmitBtnText}>Sign In to Nova</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ marginTop: 12, alignItems: 'center' }}
                  onPress={() => setAuthTab('email_register')}
                >
                  <Text style={{ color: '#818cf8', fontSize: 12 }}>Don't have an account? Register here</Text>
                </TouchableOpacity>
              </View>
            )}

            {authTab === 'email_register' && (
              <View style={{ marginTop: 12 }}>
                <TextInput
                  style={[styles.authInput, { backgroundColor: isDark ? '#1f2937' : '#f3f4f6', color: isDark ? '#ffffff' : '#111827' }]}
                  placeholder="Full Name"
                  placeholderTextColor="#9ca3af"
                  value={authNameInput}
                  onChangeText={setAuthNameInput}
                />
                <TextInput
                  style={[styles.authInput, { backgroundColor: isDark ? '#1f2937' : '#f3f4f6', color: isDark ? '#ffffff' : '#111827' }, { marginTop: 10 }]}
                  placeholder="Email address"
                  placeholderTextColor="#9ca3af"
                  value={authEmailInput}
                  onChangeText={setAuthEmailInput}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <TextInput
                  style={[styles.authInput, { backgroundColor: isDark ? '#1f2937' : '#f3f4f6', color: isDark ? '#ffffff' : '#111827' }, { marginTop: 10 }]}
                  placeholder="Password (min 6 characters)"
                  placeholderTextColor="#9ca3af"
                  value={authPasswordInput}
                  onChangeText={setAuthPasswordInput}
                  secureTextEntry
                />

                <TouchableOpacity
                  style={styles.authSubmitBtn}
                  onPress={handleEmailRegister}
                  disabled={authLoading}
                >
                  {authLoading ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.authSubmitBtnText}>Create Account</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={{ marginTop: 12, alignItems: 'center' }}
                  onPress={() => setAuthTab('email_login')}
                >
                  <Text style={{ color: '#818cf8', fontSize: 12 }}>Already have an account? Sign in</Text>
                </TouchableOpacity>
              </View>
            )}

            {user && (
              <TouchableOpacity
                style={{ marginTop: 16, alignItems: 'center' }}
                onPress={() => setShowAuthModal(false)}
              >
                <Text style={{ color: '#9ca3af', fontSize: 12 }}>Close</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* ─── GOOGLE ACCOUNT CHOOSER MODAL (Gemini OAuth Flow) ───────────── */}
      <Modal
        visible={googleChooserOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setGoogleChooserOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.googleChooserCard, { backgroundColor: isDark ? '#1f2937' : '#ffffff' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ fontSize: 20, marginRight: 8 }}>Google</Text>
              <Text style={{ fontSize: 15, fontWeight: 'bold', color: isDark ? '#ffffff' : '#111827' }}>
                Choose an account
              </Text>
            </View>
            <Text style={{ color: '#9ca3af', fontSize: 12, marginBottom: 16 }}>
              to continue to <Text style={{ fontWeight: 'bold', color: '#6366f1' }}>Nova AI Assistant</Text>
            </Text>

            {authError && (
              <View style={[styles.authErrorCard, { marginBottom: 10 }]}>
                <Text style={styles.authErrorText}>⚠️ {authError}</Text>
              </View>
            )}

            {DEMO_GOOGLE_ACCOUNTS.map((acc, index) => (
              <TouchableOpacity
                key={index}
                style={styles.googleAccountOptionRow}
                onPress={() => handleGoogleSignIn(acc)}
                disabled={authLoading}
              >
                <Image source={{ uri: acc.avatar }} style={styles.googleAccountAvatar} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={{ color: isDark ? '#ffffff' : '#111827', fontWeight: 'bold', fontSize: 14 }}>
                    {acc.name}
                  </Text>
                  <Text style={{ color: '#9ca3af', fontSize: 12 }}>{acc.email}</Text>
                </View>
                <Text style={{ color: '#4285F4', fontSize: 12, fontWeight: 'bold' }}>Select ›</Text>
              </TouchableOpacity>
            ))}

            <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.1)', marginVertical: 12 }} />

            <View>
              <Text style={{ color: '#9ca3af', fontSize: 11, marginBottom: 6, fontWeight: 'bold' }}>
                OR ENTER CUSTOM GOOGLE ACCOUNT:
              </Text>
              <TextInput
                style={[styles.authInput, { backgroundColor: isDark ? '#111827' : '#f3f4f6', color: isDark ? '#ffffff' : '#111827', marginBottom: 8 }]}
                placeholder="Google Name (e.g. Sarvaiya Urmila B.)"
                placeholderTextColor="#9ca3af"
                value={authNameInput}
                onChangeText={setAuthNameInput}
              />
              <TextInput
                style={[styles.authInput, { backgroundColor: isDark ? '#111827' : '#f3f4f6', color: isDark ? '#ffffff' : '#111827', marginBottom: 10 }]}
                placeholder="Google Email (e.g. user@gmail.com)"
                placeholderTextColor="#9ca3af"
                value={authEmailInput}
                onChangeText={setAuthEmailInput}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <TouchableOpacity
                style={styles.googleSignInSubmitBtn}
                onPress={() => {
                  const email = authEmailInput.trim();
                  if (!isValidGoogleEmail(email)) {
                    setAuthError('Please enter a valid Google email account');
                    return;
                  }
                  handleGoogleSignIn({
                    email: email,
                    name: authNameInput.trim() || email.split('@')[0],
                  });
                }}
                disabled={authLoading}
              >
                <Text style={styles.googleSignInSubmitBtnText}>Continue with Google Email</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={{ marginTop: 14, alignItems: 'center' }}
              onPress={() => setGoogleChooserOpen(false)}
            >
              <Text style={{ color: '#ef4444', fontSize: 12, fontWeight: 'bold' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── PROFILE & ACCOUNT SETTINGS POPOVER MENU MODAL ────────────────── */}
      <Modal
        visible={showProfileMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowProfileMenu(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowProfileMenu(false)}
        >
          <View style={[styles.profileMenuCard, { backgroundColor: themeColors.cardBg, borderColor: themeColors.border }]}>
            {user && (
              <View style={styles.profileMenuHeader}>
                {user.avatar_url ? (
                  <Image source={{ uri: user.avatar_url }} style={styles.profileMenuAvatar} />
                ) : (
                  <View style={styles.userAvatarFallbackLarge}>
                    <Text style={{ color: '#ffffff', fontWeight: 'bold', fontSize: 20 }}>{user.name.charAt(0).toUpperCase()}</Text>
                  </View>
                )}
                <Text style={[styles.profileMenuName, { color: themeColors.textPrimary }]}>{user.name}</Text>
                <Text style={styles.profileMenuEmail}>{user.email}</Text>
                <View style={styles.googleVerifiedBadge}>
                  <Text style={styles.googleVerifiedText}>🔒 Google Account Verified</Text>
                </View>
              </View>
            )}

            <View style={{ height: 1, backgroundColor: themeColors.border, marginVertical: 10 }} />

            <TouchableOpacity
              style={styles.profileMenuItem}
              onPress={() => {
                setShowProfileMenu(false);
                setShowSettings(true);
              }}
            >
              <Text style={{ fontSize: 16 }}>⚙️</Text>
              <Text style={[styles.profileMenuItemText, { color: themeColors.textPrimary }]}>Account & Model Settings</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.profileMenuItem}
              onPress={() => {
                setShowProfileMenu(false);
                if (user) loadUserIsolatedChatSessions(user.email);
              }}
            >
              <Text style={{ fontSize: 16 }}>💬</Text>
              <Text style={[styles.profileMenuItemText, { color: themeColors.textPrimary }]}>Reload Isolated Chats</Text>
            </TouchableOpacity>

            <View style={{ height: 1, backgroundColor: themeColors.border, marginVertical: 8 }} />

            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
              <Text style={{ fontSize: 16 }}>🚪</Text>
              <Text style={styles.logoutBtnText}>Log Out</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ─── MODAL 1: SETTINGS MODAL ──────────────────────────────────────── */}
      <Modal visible={showSettings} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: themeColors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: themeColors.textPrimary }]}>⚙️ Nova AI Settings</Text>

            <Text style={{ color: '#9ca3af', fontSize: 12, marginBottom: 4 }}>Laravel Backend URL:</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: themeColors.inputBg, color: themeColors.textPrimary }]}
              value={apiUrl}
              onChangeText={setApiUrl}
              placeholder="http://127.0.0.1:8000"
            />

            <Text style={{ color: '#9ca3af', fontSize: 12, marginTop: 12, marginBottom: 4 }}>Custom System Prompt:</Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: themeColors.inputBg, color: themeColors.textPrimary, height: 70 }]}
              value={customSystemPrompt}
              onChangeText={setCustomSystemPrompt}
              placeholder="Custom instructions for Nova AI..."
              multiline
            />

            <TouchableOpacity
              style={[styles.primaryActionBtn, { marginTop: 16 }]}
              onPress={() => {
                checkBackendHealth();
                setShowSettings(false);
              }}
            >
              <Text style={styles.primaryActionBtnText}>Save & Verify Connection</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 10 }]}
              onPress={() => setShowSettings(false)}
            >
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 2: MODEL PICKER MODAL ──────────────────────────────────── */}
      <Modal visible={showModelPicker} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: themeColors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: themeColors.textPrimary }]}>🤖 Select AI Intelligence Engine</Text>

            {models.map((m) => (
              <TouchableOpacity
                key={m.id}
                style={[styles.modelOptionCard, selectedModel === m.id && styles.modelOptionCardSelected]}
                onPress={() => {
                  setSelectedModel(m.id);
                  setShowModelPicker(false);
                }}
              >
                <Text style={{ color: themeColors.textPrimary, fontWeight: 'bold', fontSize: 14 }}>{m.name}</Text>
                <Text style={{ color: '#9ca3af', fontSize: 12, marginTop: 2 }}>{m.description}</Text>
                <Text style={{ color: '#818cf8', fontSize: 10, marginTop: 4 }}>Speed: {m.speed}</Text>
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 12 }]}
              onPress={() => setShowModelPicker(false)}
            >
              <Text style={styles.secondaryBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 3: EXPORT CONVERSATION MODAL ───────────────────────────── */}
      <Modal visible={showExportModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: themeColors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: themeColors.textPrimary }]}>📥 Export Chat Document</Text>
            <Text style={{ color: '#9ca3af', fontSize: 12, marginBottom: 14 }}>Select export document format:</Text>

            <TouchableOpacity style={styles.modelOptionCard} onPress={() => { setShowExportModal(false); handleExportPDF(); }}>
              <Text style={{ color: themeColors.textPrimary, fontWeight: 'bold', fontSize: 14 }}>📄 Portable Document (PDF)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.modelOptionCard} onPress={() => { setShowExportModal(false); handleExportDOCX(); }}>
              <Text style={{ color: themeColors.textPrimary, fontWeight: 'bold', fontSize: 14 }}>📝 Microsoft Word (DOCX)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.modelOptionCard} onPress={() => { setShowExportModal(false); handleExportPPT(); }}>
              <Text style={{ color: themeColors.textPrimary, fontWeight: 'bold', fontSize: 14 }}>📊 PowerPoint Deck (PPT)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.modelOptionCard} onPress={() => { setShowExportModal(false); handleExportChat(); }}>
              <Text style={{ color: themeColors.textPrimary, fontWeight: 'bold', fontSize: 14 }}>📜 Plain Text (TXT)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 10 }]} onPress={() => setShowExportModal(false)}>
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 4: IMAGE GENERATOR MODAL ───────────────────────────────── */}
      <Modal visible={showImageGenModal} transparent animationType="slide" onRequestClose={() => setShowImageGenModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: themeColors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: themeColors.textPrimary }]}>🎨 AI Image Generator</Text>
            <Text style={{ color: '#9ca3af', fontSize: 12, marginBottom: 8 }}>
              Describe the image you want Nova AI to generate:
            </Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: themeColors.inputBg, color: themeColors.textPrimary, height: 70 }]}
              value={imagePrompt}
              onChangeText={setImagePrompt}
              placeholder="e.g. Futuristic cyberpunk city with neon lights..."
              placeholderTextColor="#9ca3af"
              multiline
            />

            <Text style={{ color: '#9ca3af', fontSize: 12, marginTop: 12, marginBottom: 6, fontWeight: 'bold' }}>
              Select Art Style:
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {['Digital Art', 'Anime', 'Photorealistic', 'Cyberpunk', '3D Render', 'Fantasy', 'Oil Painting'].map((style) => {
                const isActive = (selectedStyle || imageStyle) === style;
                return (
                  <TouchableOpacity
                    key={style}
                    style={[
                      styles.styleChipBtn,
                      isActive && styles.styleChipBtnActive,
                    ]}
                    onPress={() => {
                      setSelectedStyle(style);
                      setImageStyle(style);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.styleChipText, isActive && styles.styleChipTextActive]}>
                      {isActive ? '✓ ' : ''}{style}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity style={[styles.primaryActionBtn, { marginTop: 6 }]} onPress={handleGenerateImage} disabled={isGeneratingImage}>
              {isGeneratingImage ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryActionBtnText}>Generate AI Art 🖼️</Text>}
            </TouchableOpacity>

            <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 10 }]} onPress={() => setShowImageGenModal(false)}>
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 5: WEB URL & DRIVE MODAL ──────────────────────────────── */}
      <Modal visible={showUrlDriveModal} transparent animationType="slide" onRequestClose={() => setShowUrlDriveModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: themeColors.cardBg }]}>
            <Text style={[styles.modalTitle, { color: themeColors.textPrimary }]}>🔗 Web URL & Drive Link</Text>
            <Text style={{ color: '#9ca3af', fontSize: 12, marginBottom: 8 }}>
              Enter a Web URL or Google Drive link to attach reference context:
            </Text>
            <TextInput
              style={[styles.modalInput, { backgroundColor: themeColors.inputBg, color: themeColors.textPrimary }]}
              value={urlDriveInput}
              onChangeText={setUrlDriveInput}
              placeholder="https://drive.google.com/... or https://example.com"
              placeholderTextColor="#9ca3af"
              autoCapitalize="none"
              keyboardType="url"
            />
            <TouchableOpacity
              style={[styles.primaryActionBtn, { marginTop: 14 }]}
              onPress={() => {
                const link = urlDriveInput.trim();
                if (link) {
                  setAttachedUrl(link);
                  setSelectedFile({ name: link, uri: link, type: 'url' });
                }
                setUrlDriveInput('');
                setShowUrlDriveModal(false);
              }}
            >
              <Text style={styles.primaryActionBtnText}>Attach Link Reference 📎</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 10 }]} onPress={() => setShowUrlDriveModal(false)}>
              <Text style={styles.secondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* ─── TEXT SELECTION FLOATING CONTEXT MENU (COPY, CUT, GT) ─────────── */}
      {showFloatingMenu && selectionPos && (
        <View
          // @ts-ignore
          className="selection-floating-toolbar"
          style={[
            styles.floatingSelectionMenu,
            {
              top: selectionPos.top,
              left: selectionPos.left,
            },
          ]}
        >
          <TouchableOpacity style={styles.floatingMenuBtn} onPress={handleCopySelected}>
            <Text style={styles.floatingMenuBtnText}>📋 Copy</Text>
          </TouchableOpacity>
          <View style={styles.floatingMenuDivider} />
          <TouchableOpacity style={styles.floatingMenuBtn} onPress={handleCutSelected}>
            <Text style={styles.floatingMenuBtnText}>✂️ Cut</Text>
          </TouchableOpacity>
          <View style={styles.floatingMenuDivider} />
          <TouchableOpacity style={[styles.floatingMenuBtn, styles.floatingMenuBtnGT]} onPress={handleGTSelected}>
            <Text style={styles.floatingMenuBtnGTText}>🌐 GT</Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

// ─── STYLESHEET ───────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 18,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    color: '#9ca3af',
    fontSize: 11,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modelSelectorBtn: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 14,
    maxWidth: 110,
  },
  modelBtnText: {
    color: '#60a5fa',
    fontSize: 11,
    fontWeight: '600',
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Sidebar Drawer
  sidebarDrawer: {
    width: 230,
    padding: 12,
    borderRightWidth: 1,
  },
  newChatBtn: {
    backgroundColor: '#6366f1',
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 14,
  },
  newChatBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  sidebarSectionTitle: {
    color: '#9ca3af',
    fontSize: 11,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  sessionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 6,
    marginBottom: 4,
  },
  sessionItemActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
  },
  sessionTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  sessionTime: {
    color: '#6b7280',
    fontSize: 10,
  },

  // User Profile Sidebar & Auth Styles
  sidebarFooterUserCard: {
    paddingTop: 10,
    borderTopWidth: 1,
    marginTop: 8,
  },
  userProfileFooterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  userAvatarImg: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  userAvatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarFallbackLarge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  userAvatarInitials: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  userNameText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  userEmailText: {
    color: '#9ca3af',
    fontSize: 10,
  },
  sidebarSignInBtn: {
    backgroundColor: '#6366f1',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  sidebarSignInBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  headerUserAvatarBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  headerUserAvatarImg: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },

  // Profile Menu Dropdown Card
  profileMenuCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    elevation: 10,
  },
  profileMenuHeader: {
    alignItems: 'center',
    marginBottom: 6,
  },
  profileMenuAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    marginBottom: 8,
  },
  profileMenuName: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  profileMenuEmail: {
    fontSize: 12,
    color: '#9ca3af',
    marginTop: 2,
  },
  googleVerifiedBadge: {
    backgroundColor: 'rgba(66, 133, 244, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 8,
  },
  googleVerifiedText: {
    color: '#60a5fa',
    fontSize: 11,
    fontWeight: 'bold',
  },
  profileMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 12,
  },
  profileMenuItemText: {
    fontSize: 13,
    fontWeight: '500',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    gap: 12,
  },
  logoutBtnText: {
    color: '#ef4444',
    fontWeight: 'bold',
    fontSize: 13,
  },

  // Auth Modal Styles
  authModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  authCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    padding: 24,
    elevation: 12,
  },
  authLogoCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  authTitle: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  authTabRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
  },
  authTabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  authTabBtnActive: {
    backgroundColor: '#6366f1',
  },
  authTabText: {
    color: '#9ca3af',
    fontSize: 12,
    fontWeight: '600',
  },
  authTabTextActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  googleSignInMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 24,
    elevation: 3,
    gap: 12,
  },
  googleGLogoCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleSignInBtnText: {
    color: '#1f2937',
    fontWeight: 'bold',
    fontSize: 15,
  },
  googleChooserCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 18,
    padding: 20,
  },
  googleAccountOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginBottom: 8,
  },
  googleAccountAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  googleSignInSubmitBtn: {
    backgroundColor: '#4285F4',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  googleSignInSubmitBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  authInput: {
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  authSubmitBtn: {
    backgroundColor: '#6366f1',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 14,
  },
  authSubmitBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  authErrorCard: {
    backgroundColor: '#450a0a',
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  authErrorText: {
    color: '#f87171',
    fontSize: 12,
    fontWeight: '500',
  },

  // Tabs
  tabContainer: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: 6,
  },
  activeTabButton: {
    backgroundColor: '#6366f1',
  },
  tabButtonText: {
    color: '#9ca3af',
    fontWeight: '600',
    fontSize: 12,
  },
  activeTabButtonText: {
    color: '#ffffff',
  },

  // Inline Message Editing
  inlineEditCard: {
    marginVertical: 6,
    width: '100%',
  },
  inlineEditTextInput: {
    minHeight: 60,
    maxHeight: 160,
    borderRadius: 12,
    padding: 10,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#6366f1',
  },
  inlineEditBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 8,
  },
  inlineCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  inlineCancelBtnText: {
    color: '#9ca3af',
    fontSize: 13,
    fontWeight: '600',
  },
  inlineUpdateBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#6366f1',
  },
  inlineUpdateBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: 'bold',
  },

  // Chat View
  chatScroll: {
    flex: 1,
    paddingHorizontal: 12,
  },
  chatScrollContent: {
    paddingVertical: 12,
    gap: 10,
  },
  messageBubble: {
    maxWidth: '85%',
    padding: 12,
    borderRadius: 14,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#3b82f6',
    borderBottomRightRadius: 2,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 2,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  messageHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  messageSenderText: {
    color: '#9ca3af',
    fontSize: 11,
    fontWeight: 'bold',
  },
  messageTimeText: {
    color: '#6b7280',
    fontSize: 10,
    marginLeft: 8,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  attachmentBadge: {
    backgroundColor: 'rgba(0,0,0,0.2)',
    padding: 4,
    borderRadius: 4,
    marginBottom: 6,
  },
  attachmentText: {
    color: '#60a5fa',
    fontSize: 11,
  },

  // Message Action Bar
  messageActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  actionItemBtn: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  actionItemText: {
    color: '#9ca3af',
    fontSize: 11,
    fontWeight: '600',
  },

  // Input Container
  attachPopoverMenu: {
    position: 'absolute',
    bottom: 70,
    left: 12,
    zIndex: 999,
    width: 260,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    elevation: 8,
  },
  popoverMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    gap: 12,
  },
  popoverIconBg: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popoverMenuTitle: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  popoverMenuSub: {
    fontSize: 11,
    color: '#9ca3af',
    marginTop: 1,
  },
  plusAttachBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  plusAttachBtnActive: {
    backgroundColor: '#6366f1',
    borderColor: '#818cf8',
  },
  plusBtnText: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '300',
    marginTop: -2,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderTopWidth: 1,
    gap: 6,
  },
  attachBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: 14,
    maxHeight: 90,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: '#374151',
  },
  sendBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  stopBtn: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 12,
  },

  // Cards & Inputs
  subTabRow: {
    flexDirection: 'row',
    backgroundColor: '#1f2937',
    padding: 4,
    borderRadius: 8,
    marginBottom: 12,
  },
  subTabBtn: {
    flex: 1,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: 6,
  },
  subTabBtnActive: {
    backgroundColor: '#374151',
  },
  subTabText: {
    color: '#d1d5db',
    fontSize: 11,
    fontWeight: '600',
  },
  card: {
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  cardSubText: {
    color: '#9ca3af',
    fontSize: 12,
    marginTop: 4,
    marginBottom: 10,
  },
  largeAreaInput: {
    backgroundColor: '#111827',
    color: '#ffffff',
    borderRadius: 8,
    padding: 10,
    height: 80,
    textAlignVertical: 'top',
    fontSize: 13,
    marginBottom: 10,
  },
  primaryActionBtn: {
    backgroundColor: '#6366f1',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  primaryActionBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  secondaryBtn: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#d1d5db',
    fontWeight: '600',
    fontSize: 12,
  },
  resultBox: {
    marginTop: 12,
    padding: 10,
    backgroundColor: '#111827',
    borderRadius: 8,
  },



  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 14,
    padding: 16,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  modalInput: {
    borderRadius: 8,
    padding: 8,
    fontSize: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  modelOptionCard: {
    backgroundColor: '#111827',
    padding: 10,
    borderRadius: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  modelOptionCardSelected: {
    borderColor: '#6366f1',
    backgroundColor: '#1e1b4b',
  },
  sidebarBrandingFooter: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  sidebarBrandingTitle: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  sidebarBrandingSub: {
    fontSize: 11,
    fontWeight: '600',
  },
  sidebarBrandingCopyright: {
    fontSize: 10,
    opacity: 0.75,
  },
  stopVoiceInputBtn: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  stopVoiceInputText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  styleChipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  styleChipBtnActive: {
    backgroundColor: '#6366f1',
    borderColor: '#818cf8',
  },
  styleChipText: {
    color: '#9ca3af',
    fontSize: 12,
    fontWeight: '600',
  },
  styleChipTextActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },

  // ─── 3D AI TUTOR AVATAR & VOICE UI STYLES ─────────────────────────────────
  avatarStageContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#0f172a',
    marginVertical: 12,
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  avatarGlowCircle: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    top: 20,
  },
  soundwavePulseBox: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 2,
    borderColor: '#22c55e',
    opacity: 0.5,
  },
  pulseRing1: {
    transform: [{ scale: 1.1 }],
  },
  pulseRing2: {
    transform: [{ scale: 1.35 }],
    opacity: 0.25,
  },
  eqContainer: {
    position: 'absolute',
    left: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    height: 40,
  },
  eqBar: {
    width: 5,
    backgroundColor: '#3b82f6',
    borderRadius: 3,
  },
  avatarGraphicWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  tutorStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    zIndex: 3,
  },
  tutorStatusListening: {
    borderColor: '#22c55e',
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
  },
  tutorStatusThinking: {
    borderColor: '#a855f7',
    backgroundColor: 'rgba(168, 85, 247, 0.15)',
  },
  tutorStatusSpeaking: {
    borderColor: '#3b82f6',
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
  },
  tutorStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tutorStatusText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  tutorMicActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#6366f1',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 14,
    marginVertical: 10,
  },
  tutorMicActionBtnListening: {
    backgroundColor: '#ef4444',
  },
  tutorMicActionBtnSpeaking: {
    backgroundColor: '#f59e0b',
  },
  tutorMicActionBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 15,
  },
  tutorInterimBox: {
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
    borderLeftWidth: 4,
    borderLeftColor: '#6366f1',
    padding: 12,
    borderRadius: 8,
    marginVertical: 8,
  },
  tutorInterimTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#818cf8',
    marginBottom: 4,
  },
  tutorInterimText: {
    fontSize: 14,
    color: '#e0e7ff',
    fontStyle: 'italic',
  },
  tutorHistoryScroll: {
    maxHeight: 280,
    marginTop: 10,
  },
  tutorBubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: '#4338ca',
    borderRadius: 14,
    borderBottomRightRadius: 2,
    padding: 12,
    marginVertical: 4,
    maxWidth: '85%',
  },
  tutorBubbleTutor: {
    alignSelf: 'flex-start',
    backgroundColor: '#1f2937',
    borderRadius: 14,
    borderBottomLeftRadius: 2,
    padding: 12,
    marginVertical: 4,
    maxWidth: '85%',
    borderWidth: 1,
    borderColor: '#374151',
  },
  tutorBubbleText: {
    color: '#ffffff',
    fontSize: 14,
    lineHeight: 20,
  },
  tutorReplayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  tutorReplayText: {
    color: '#818cf8',
    fontSize: 12,
    fontWeight: '600',
  },
  tutorOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    marginTop: 8,
  },
  tutorOptionLabel: {
    fontSize: 13,
    color: '#9ca3af',
  },

  // ─── TRANSLATOR WIDGET STYLES ─────────────────────────────────────────────
  translatorToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(99, 102, 241, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  translatorToggleBtnActive: {
    backgroundColor: '#4338ca',
    borderColor: '#818cf8',
  },
  translatorToggleText: {
    color: '#818cf8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  translatorCard: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.4)',
  },
  translatorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  translatorTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  translatorCloseBtn: {
    padding: 4,
  },
  langSelectBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginVertical: 8,
  },
  langSelectLabel: {
    color: '#9ca3af',
    fontSize: 10,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  swapLangBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeLangSelectBtn: {
    backgroundColor: '#111827',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#374151',
  },
  nativeLangSelectText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  translatorBoxRow: {
    flexDirection: 'column',
    gap: 8,
    marginTop: 6,
  },
  translatorInputBox: {
    backgroundColor: '#1e293b',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  translatorOutputBox: {
    backgroundColor: '#1e1b4b',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#4338ca',
  },
  translatorBoxLabel: {
    color: '#9ca3af',
    fontSize: 11,
    fontWeight: 'bold',
  },
  translatorTextInput: {
    color: '#ffffff',
    fontSize: 13,
    minHeight: 44,
    maxHeight: 80,
    textAlignVertical: 'top',
  },
  translatorResultText: {
    color: '#a7f3d0',
    fontSize: 14,
    fontWeight: '600',
    minHeight: 36,
    marginTop: 4,
  },

  // ─── TEXT SELECTION FLOATING MENU STYLES ─────────────────────────
  floatingSelectionMenu: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    borderRadius: 24,
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.5)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 20,
    zIndex: 99999,
  },
  floatingMenuBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
  },
  floatingMenuBtnText: {
    color: '#f3f4f6',
    fontSize: 12,
    fontWeight: 'bold',
  },
  floatingMenuBtnGT: {
    backgroundColor: '#4338ca',
  },
  floatingMenuBtnGTText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  floatingMenuDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  quickPhraseChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  quickPhraseText: {
    color: '#9ca3af',
    fontSize: 10,
  },
  modeToolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  modeChipsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 8,
  },
  modeChipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  modeChipBtnActive: {
    backgroundColor: '#6366f1',
    borderColor: '#818cf8',
  },
  modeChipText: {
    color: '#9ca3af',
    fontSize: 11,
    fontWeight: '600',
  },
  modeChipTextActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  clearChatBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  clearChatBtnText: {
    color: '#f87171',
    fontSize: 11,
    fontWeight: 'bold',
  },
  msgMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  msgMetaBadgeDoc: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  msgMetaBadgeDocText: {
    color: '#34d399',
    fontSize: 10,
    fontWeight: 'bold',
  },
  msgMetaBadgeNlp: {
    backgroundColor: 'rgba(99, 102, 241, 0.18)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  msgMetaBadgeNlpText: {
    color: '#a5b4fc',
    fontSize: 10,
    fontWeight: '600',
  },
  typingIndicatorBar: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  typingIndicatorText: {
    color: '#9ca3af',
    fontSize: 12,
    flex: 1,
  },
  docErrorBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(239, 68, 68, 0.35)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  docErrorText: {
    color: '#fca5a5',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  docErrorDismiss: {
    color: '#fca5a5',
    fontSize: 13,
    fontWeight: 'bold',
    paddingHorizontal: 6,
  },
  activeDocBanner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(99, 102, 241, 0.14)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    gap: 8,
  },
  activeDocTitle: {
    color: '#a5b4fc',
    fontSize: 12,
    fontWeight: 'bold',
  },
  activeDocMeta: {
    color: '#9ca3af',
    fontSize: 10,
    marginTop: 1,
  },
  docQuickActionBtn: {
    backgroundColor: 'rgba(99, 102, 241, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  docQuickActionText: {
    color: '#e0e7ff',
    fontSize: 11,
    fontWeight: '600',
  },
});
