import { NativeModules } from 'react-native';

// Live Palmy + Gemini replies.
//
// The app never holds an API key and talks only to the Fastify +
// TypeScript backend (backend/, the API gateway). Fastify calls the
// Python agent service (agent/main.py) for the agent work — replies,
// voice transcription, attachment reading, WhatsApp preparation/send,
// coding/task planning. In Expo Go dev, Metro forwards /api/* from the
// tunnel origin to the backend on the same computer
// (server/backend-proxy.js), so the auto-derived tunnel origin works; a
// deployed backend URL can be set in Settings ("Backend API URL") instead.
// Gemini runs server-side in the Python agent — no key/secret in app/repo.

export type PalmyMessage = { role: 'user' | 'assistant'; content: string };
export type AttachmentPayload = { name: string; mimeType: string; base64: string };

const CHAT_PATH = '/api/palmy/chat';
const GEMINI_CHAT_PATH = '/api/gemini/chat';
export type LiveReplyMode = 'Palmy' | 'Gemini';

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
    const base = trimmed.endsWith(CHAT_PATH)
      ? trimmed.slice(0, -CHAT_PATH.length)
      : trimmed.endsWith(GEMINI_CHAT_PATH)
        ? trimmed.slice(0, -GEMINI_CHAT_PATH.length)
        : trimmed;
    return `${base}${path}`;
  }
  const origin = derivedServerOrigin();
  return origin ? `${origin}${path}` : null;
}

export class PalmyReplyError extends Error {}

async function fetchLiveReply(
  replyMode: LiveReplyMode,
  messages: PalmyMessage[],
  endpointOverride: string,
  attachment?: AttachmentPayload | null,
): Promise<string> {
  const endpoint = resolvePalmyEndpoint(
    endpointOverride,
    replyMode === 'Gemini' ? GEMINI_CHAT_PATH : CHAT_PATH,
  );
  if (!endpoint) {
    throw new PalmyReplyError(
      `No ${replyMode} reply server found. Start the app from the Expo tunnel, or set a reply server in Settings. Your message is saved on this iPhone — tap Retry once the server is reachable.`,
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
        ? `${replyMode} took too long to reply. Your message is saved — tap Retry.`
        : `Could not reach the Palmy backend (${endpoint}) for ${replyMode}. Are the Python agent (npm run agent), backend (npm run backend), and Expo tunnel still running? Your message is saved — tap Retry.`,
    );
  } finally {
    clearTimeout(timer);
  }

  const data: any = await res.json().catch(() => null);
  if (!res.ok || !data || typeof data.reply !== 'string' || !data.reply.trim()) {
    const detail =
      data && typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : `Backend answered HTTP ${res.status}.`;
    throw new PalmyReplyError(`${detail} Your message is saved — tap Retry.`);
  }
  return data.reply.trim();
}

export async function fetchPalmyReply(
  messages: PalmyMessage[],
  endpointOverride: string,
  attachment?: AttachmentPayload | null,
): Promise<string> {
  return fetchLiveReply('Palmy', messages, endpointOverride, attachment);
}

// Gemini mode: live replies through the same server-side backend/proxy and
// existing server-side Gemini credential/model. No API key in the app.
export async function fetchGeminiReply(
  messages: PalmyMessage[],
  endpointOverride: string,
  attachment?: AttachmentPayload | null,
): Promise<string> {
  return fetchLiveReply('Gemini', messages, endpointOverride, attachment);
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
        : `Could not reach the Palmy backend (${endpoint}). Are the Python agent (npm run agent), backend (npm run backend), and Expo tunnel still running?`,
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

// Backend health check for Settings: real GET /api/health, plain-words result.
export async function checkBackendHealth(endpointOverride: string): Promise<string> {
  const endpoint = resolvePalmyEndpoint(endpointOverride, '/api/health');
  if (!endpoint) return 'No backend found. Start the app from the Expo tunnel, or set a backend URL above.';
  try {
    const res = await fetch(endpoint, { headers: { Accept: 'application/json' } });
    const data: any = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return `Backend answered HTTP ${res.status}${data?.error ? `: ${data.error}` : ''}. Are npm run agent and npm run backend running?`;
    }
    const c = data.connections ?? {};
    const on = (v: unknown) => (v ? 'connected' : 'not connected');
    const pythonOk = data.pythonAgent?.ok ?? c.pythonAgent;
    const pythonText = pythonOk
      ? 'Python agent: connected'
      : 'Python agent: NOT connected (run npm run agent)';
    return `Backend OK. Fastify (${data.language ?? 'TypeScript'}): connected · ${pythonText} · Palmy: ${on(c.palmy)} · Gemini: ${on(c.gemini)} · WhatsApp: ${on(c.whatsapp)} · Voice: ${on(c.voiceTranscription)} · ChatGPT/Grok/Outlook/TestFlight: not connected.`;
  } catch {
    return `Could not reach the backend (${endpoint}). Run npm run agent and npm run backend on the computer, keep the Expo tunnel running, then try again.`;
  }
}
