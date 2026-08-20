// React hook for VAPI real-time voice calls in Haven.
// Falls back to the existing record-upload-wait flow when VAPI is unavailable.
// Call identity is bound by a short-lived HMAC token from fn-vapi-session — never by LLM-supplied elder_id.

import { useCallback, useEffect, useRef, useState } from 'react';
import { VapiVoiceService, type VapiCallState, type VapiConfig } from './vapiClient';
import { VapiError } from './VapiError';

export interface UseVapiCallReturn {
  state: VapiCallState;
  start: () => Promise<void>;
  stop: () => void;
  isAvailable: boolean;
}

export type UseVapiCallConfig = Omit<VapiConfig, 'apiKey' | 'assistantId' | 'bindingToken'> & {
  accessToken: string;
};

const IDLE_STATE: VapiCallState = {
  status: 'idle',
  isSpeaking: false,
  volumeLevel: 0,
  transcript: '',
  messages: [],
};

async function mintBindingToken(config: UseVapiCallConfig): Promise<string> {
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  const headers: Record<string, string> = {
    authorization: `Bearer ${config.accessToken}`,
    'content-type': 'application/json',
    accept: 'application/json',
  };
  if (anonKey) headers.apikey = anonKey;

  const response = await fetch(`${config.supabaseUrl}/functions/v1/fn-vapi-session`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ elder_id: config.elderId, locale: config.locale }),
  });
  const json = await response.json().catch(() => ({})) as { binding_token?: string; error?: string };
  if (!response.ok || !json.binding_token) {
    throw new Error(json.error ?? 'VAPI session could not be created');
  }
  return json.binding_token;
}

export function useVapiCall(config: UseVapiCallConfig | null): UseVapiCallReturn {
  const [state, setState] = useState<VapiCallState>(IDLE_STATE);
  const serviceRef = useRef<VapiVoiceService | null>(null);
  const isAvailable = VapiVoiceService.isAvailable();

  useEffect(() => {
    return () => {
      if (serviceRef.current) {
        serviceRef.current.stop();
        serviceRef.current.removeAllListeners();
        serviceRef.current = null;
      }
    };
  }, []);

  const start = useCallback(async () => {
    if (!config) return;

    const apiKey = process.env.EXPO_PUBLIC_VAPI_API_KEY;
    const assistantId = config.locale === 'nl-NL'
      ? (process.env.EXPO_PUBLIC_VAPI_ASSISTANT_ID_NL ?? process.env.EXPO_PUBLIC_VAPI_ASSISTANT_ID)
      : (process.env.EXPO_PUBLIC_VAPI_ASSISTANT_ID_EN ?? process.env.EXPO_PUBLIC_VAPI_ASSISTANT_ID);

    if (!apiKey || !assistantId) {
      throw new VapiError('VAPI_NOT_CONFIGURED');
    }

    const bindingToken = await mintBindingToken(config);

    const service = new VapiVoiceService({
      locale: config.locale,
      elderId: config.elderId,
      supabaseUrl: config.supabaseUrl,
      elderName: config.elderName,
      apiKey,
      assistantId,
      bindingToken,
    });

    service.on('state-change', (newState: VapiCallState) => {
      setState({ ...newState });
    });

    service.on('error', (error: unknown) => {
      console.warn('[VAPI] Call error:', error);
    });

    serviceRef.current = service;
    await service.start();
  }, [config]);

  const stop = useCallback(() => {
    if (serviceRef.current) {
      serviceRef.current.stop();
    }
  }, []);

  return { state, start, stop, isAvailable };
}
