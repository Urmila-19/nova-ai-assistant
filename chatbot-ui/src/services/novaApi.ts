// ============================================================
//  Project  : Nova AI Assistant
//  Author   : Sarvaiya Urmila B.
//  Copyright © 2026 Sarvaiya Urmila B. All rights reserved.
// ============================================================

import { Platform } from 'react-native';
import { ActiveDocumentInfo } from '../types/chat';

export const ALLOWED_DOC_EXTENSIONS = ['pdf', 'docx', 'txt'] as const;
export const MAX_DOC_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export interface ChatRequestPayload {
  message: string;
  model: string;
  mode: string;
  systemPrompt: string;
  history: { sender: string; text: string }[];
  userId: string;
  sessionId: string;
  signal?: AbortSignal;
}

export class NovaApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  public setBaseUrl(url: string): void {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  public static validateDocumentFile(fileName: string, size?: number): string | null {
    const cleanName = (fileName || '').trim();
    const ext = cleanName.includes('.') ? cleanName.split('.').pop()?.toLowerCase() || '' : '';
    if (!ALLOWED_DOC_EXTENSIONS.includes(ext as any)) {
      return `Unsupported file ".${ext || 'unknown'}". Please upload a PDF, DOCX, or TXT document.`;
    }
    if (typeof size === 'number') {
      if (size <= 0) {
        return 'The selected file is empty (0 bytes).';
      }
      if (size > MAX_DOC_SIZE_BYTES) {
        const mb = (size / (1024 * 1024)).toFixed(2);
        return `File is too large (${mb} MB). Maximum supported size is 15 MB.`;
      }
    }
    return null;
  }

  private async fetchWithTimeout(
    url: string,
    options: RequestInit,
    timeoutMs: number,
    externalSignal?: AbortSignal
  ): Promise<Response> {
    const controller = new AbortController();
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      return response;
    } catch (err: any) {
      if (timedOut) {
        const timeoutErr = new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`);
        timeoutErr.name = 'TimeoutError';
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  public async checkHealth(): Promise<{
    online: boolean;
    nlpOnline: boolean;
    availableModels?: any[];
  }> {
    try {
      const res = await this.fetchWithTimeout(
        `${this.baseUrl}/api/health`,
        { method: 'GET' },
        5000
      );
      if (!res.ok) {
        return { online: false, nlpOnline: false };
      }
      const data = await res.json();
      return {
        online: true,
        nlpOnline: Boolean(data?.nlp_service_online),
        availableModels: Array.isArray(data?.available_models) ? data.available_models : undefined,
      };
    } catch {
      return { online: false, nlpOnline: false };
    }
  }

  public async uploadDocument(
    fileOrAsset: { file?: File; uri?: string; name: string; mimeType?: string; size?: number },
    userId: string,
    sessionId: string
  ): Promise<{ ok: boolean; document?: ActiveDocumentInfo; error?: string }> {
    const validationErr = NovaApiClient.validateDocumentFile(fileOrAsset.name, fileOrAsset.size);
    if (validationErr) {
      return { ok: false, error: validationErr };
    }

    const formData = new FormData();
    formData.append('user_id', userId || 'guest');
    formData.append('session_id', sessionId || 'default');

    if (Platform.OS === 'web' && fileOrAsset.file) {
      formData.append('file', fileOrAsset.file, fileOrAsset.name);
    } else {
      formData.append('file', {
        uri: fileOrAsset.uri,
        name: fileOrAsset.name,
        type: fileOrAsset.mimeType || 'application/octet-stream',
      } as any);
    }

    try {
      const res = await this.fetchWithTimeout(
        `${this.baseUrl}/api/documents/upload`,
        {
          method: 'POST',
          body: formData,
        },
        90000
      );

      let data: any = null;
      try {
        data = await res.json();
      } catch {
        return { ok: false, error: 'Malformed server response while processing document.' };
      }

      if (!res.ok || data?.status !== 'success' || !data?.document) {
        return {
          ok: false,
          error: data?.message || data?.error || `Document upload failed (HTTP ${res.status}).`,
        };
      }

      return { ok: true, document: data.document as ActiveDocumentInfo };
    } catch (err: any) {
      if (err?.name === 'TimeoutError') {
        return {
          ok: false,
          error: 'Document processing timed out. Try a smaller PDF or fewer scanned pages.',
        };
      }
      return {
        ok: false,
        error: `Unable to reach backend at ${this.baseUrl} for document upload.`,
      };
    }
  }

  public async removeDocument(userId: string, sessionId: string): Promise<boolean> {
    try {
      const res = await this.fetchWithTimeout(
        `${this.baseUrl}/api/documents/remove`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: userId || 'guest',
            session_id: sessionId || 'default',
          }),
        },
        5000
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  public async getDocumentStatus(
    userId: string,
    sessionId: string
  ): Promise<{ hasDocument: boolean; document: ActiveDocumentInfo | null }> {
    try {
      const url = `${this.baseUrl}/api/documents/status?user_id=${encodeURIComponent(userId || 'guest')}&session_id=${encodeURIComponent(sessionId || 'default')}`;
      const res = await this.fetchWithTimeout(url, { method: 'GET' }, 5000);
      if (!res.ok) return { hasDocument: false, document: null };
      const data = await res.json();
      return {
        hasDocument: Boolean(data?.has_document),
        document: (data?.document as ActiveDocumentInfo) || null,
      };
    } catch {
      return { hasDocument: false, document: null };
    }
  }

  public async sendChat(payload: ChatRequestPayload): Promise<{
    ok: boolean;
    status: number;
    data: any;
  }> {
    const res = await this.fetchWithTimeout(
      `${this.baseUrl}/api/chat`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: payload.message,
          model: payload.model,
          mode: payload.mode,
          system_prompt: payload.systemPrompt,
          history: payload.history,
          user_id: payload.userId || 'guest',
          session_id: payload.sessionId || 'default',
        }),
      },
      45000,
      payload.signal
    );

    let data: any = null;
    try {
      data = await res.json();
    } catch {
      data = {
        status: 'error',
        reply: '⚠️ Received an invalid response from the backend server.',
        error: 'Malformed JSON response',
      };
    }

    return {
      ok: res.ok,
      status: res.status,
      data,
    };
  }
}
