import { NativeModules } from 'react-native';

// Live Palmy replies.
//
// The app never holds an API key. It POSTs the chat to a server-side proxy
// (server/palmy-proxy.js, mounted by metro.config.js on the same origin
// Expo Go loaded the bundle from — i.e. the tunnel origin). That proxy runs
// on the computer hosting `npx expo start` and reuses the server-side
// Gemini brain/credential there. No key/secret is in this app or the repo.
//
// A different proxy can be set in Settings ("Palmy reply server"); leave it
// blank to auto-derive the tunnel/dev-server origin.

export type PalmyMessage = { role: 'user' | 'assistant'; content: string };
export type AttachmentPayload = { name: string; mimeType: string; base64: string };

const CHAT_PATH = '/api/palmy/chat';

// Origin Expo Go loaded this bundle from (the tunnel origin when started
// with `npx expo start --tunnel`). Returns null in a production build,
// where there is no dev server — then the Settings override is required.
export function derivedServerOrigin(): string | null {
  try {
    const scriptURL: string | undefined =
      NativeModules?.SourceCode?.getConstants?.()?.scriptURL ??
      NativeModules?.SourceCode?.scriptURL;
    if (!scriptURL) return null;
    const match = /^(https?):\/\/([^/?#]+)/i.exec(scriptURL);
    if (!match) return null;
    return `${match[1].toLowerCase()}://${match[2]}`;
  } catch {
    return null;
  }
}

export function resolvePalmyEndpoint(override: string, path: string = CHAT_PATH): string | null {
  const trimmed = (override || '').trim().replace(/\/+$/, '');
  if (trimmed) {
    if (!/^https?:\/\//i.test(trimmed)) return null;
    const base = trimmed.endsWith(CHAT_PATH) ? trimmed.slice(0, -CHAT_PATH.length) : trimmed;
    return `${base}${path}`;
  }
  const origin = derivedServerOrigin();
  return origin ? `${origin}${path}` : null;
}

export class PalmyReplyError extends Error {}

export async function fetchPalmyReply(
  messages: PalmyMessage[],
  endpointOverride: string,
  attachment?: AttachmentPayload | null,
): Promise<string> {
  const endpoint = resolvePalmyEndpoint(endpointOverride);
  if (!endpoint) {
    throw new PalmyReplyError(
      'No Palmy reply server found. Start the app from the Expo tunnel, or set a reply server in Settings. Your message is saved on this iPhone — tap Retry once the server is reachable.',
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ messages: messages.slice(-12), attachment: attachment ?? undefined }),
      signal: controller.signal,
    });
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    throw new PalmyReplyError(
      aborted
        ? 'Palmy took too long to reply. Your message is saved — tap Retry.'
        : `Could not reach the Palmy reply server (${endpoint}). Is the Expo tunnel still running? Your message is saved — tap Retry.`,
    );
  } finally {
    clearTimeout(timer);
  }

  const data: any = await res.json().catch(() => null);
  if (!res.ok || !data || typeof data.reply !== 'string' || !data.reply.trim()) {
    const detail =
      data && typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : `Reply server answered HTTP ${res.status}.`;
    throw new PalmyReplyError(`${detail} Your message is saved — tap Retry.`);
  }
  return data.reply.trim();
}

async function postJson(path: string, override: string, payload: unknown, timeoutMs: number): Promise<any> {
  const endpoint = resolvePalmyEndpoint(override, path);
  if (!endpoint) {
    throw new PalmyReplyError(
      'No Palmy server found. Start the app from the Expo tunnel, or set a reply server in Settings.',
    );
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    throw new PalmyReplyError(
      aborted
        ? 'The Palmy server took too long. Try again.'
        : `Could not reach the Palmy server (${endpoint}). Is the Expo tunnel still running?`,
    );
  } finally {
    clearTimeout(timer);
  }
  const data: any = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const detail =
      data && typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : `Palmy server answered HTTP ${res.status}.`;
    throw new PalmyReplyError(detail);
  }
  return data;
}

// Voice input: recorded audio is transcribed server-side (no key in app).
// Returns the real transcript; throws with the real error if unavailable.
export async function transcribeVoice(
  audio: { base64: string; mimeType: string },
  endpointOverride: string,
): Promise<string> {
  const data = await postJson('/api/palmy/transcribe', endpointOverride, audio, 90000);
  if (typeof data.transcript !== 'string' || !data.transcript.trim()) {
    throw new PalmyReplyError('Transcription came back empty — try speaking again.');
  }
  return data.transcript.trim();
}

// WhatsApp mode: sends through the approved Palmy Agent WhatsApp route on
// the server (to Ji himself). Caller must confirm with Ji before calling.
export async function sendWhatsAppMessage(
  text: string,
  endpointOverride: string,
): Promise<string> {
  const data = await postJson('/api/palmy/whatsapp', endpointOverride, { text }, 60000);
  return typeof data.detail === 'string' && data.detail.trim()
    ? data.detail.trim()
    : 'Sent on WhatsApp via Palmy Agent.';
}
