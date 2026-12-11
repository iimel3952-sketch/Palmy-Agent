// Client for the Python agent service (agent/main.py).
//
// Architecture: the Expo app talks only to this Fastify backend (the API
// gateway). Fastify calls the Python agent over HTTP for the agent work —
// Palmy/Gemini replies, voice transcription, attachment reading, WhatsApp
// send preparation/send, and coding/task planning. The app never calls
// Python directly and never holds an API key.
//
// Local dev: PYTHON_AGENT_URL defaults to http://127.0.0.1:8788
// (run it with `npm run agent`). On Google Cloud Run the Python agent is
// its own service: set PYTHON_AGENT_URL to its service URL and
// PYTHON_AGENT_AUDIENCE to the same URL so Fastify fetches a Google
// identity token from the metadata server (the agent service stays
// private; grant this backend's service account roles/run.invoker on
// it). AGENT_SHARED_TOKEN is an optional extra shared-secret header.
// No secret values live in the app or repo — env/Secret Manager only.
import { config } from './config.js';
import type { ChatMessage, Media } from './palmy.js';

export class AgentUnavailableError extends Error {}
export class AgentRequestError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

let cachedIdToken: { token: string; expiresAt: number } | null = null;

async function googleIdToken(): Promise<string | null> {
  const audience = config.pythonAgentAudience;
  if (!audience) return null;
  if (cachedIdToken && cachedIdToken.expiresAt > Date.now() + 60_000) {
    return cachedIdToken.token;
  }
  try {
    const res = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity' +
        `?audience=${encodeURIComponent(audience)}`,
      { headers: { 'Metadata-Flavor': 'Google' } },
    );
    if (!res.ok) return null;
    const token = (await res.text()).trim();
    if (!token) return null;
    // Google identity tokens last about an hour; refresh well before that.
    cachedIdToken = { token, expiresAt: Date.now() + 30 * 60_000 };
    return token;
  } catch {
    return null;
  }
}

async function agentHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (config.agentSharedToken) headers['x-agent-token'] = config.agentSharedToken;
  const idToken = await googleIdToken();
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  return headers;
}

async function callAgent(path: string, payload: unknown, timeoutMs: number): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${config.pythonAgentUrl}${path}`, {
      method: 'POST',
      headers: await agentHeaders(),
      body: JSON.stringify(payload ?? {}),
      signal: controller.signal,
    });
  } catch (e) {
    // Connection refused / timeout / DNS: the Python agent is not running
    // or not reachable. Callers may fall back locally; health reports it.
    throw new AgentUnavailableError(
      `Python agent unreachable at ${config.pythonAgentUrl}: ${(e as Error).message}`,
    );
  } finally {
    clearTimeout(timer);
  }
  const data: any = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new AgentRequestError(
      res.status,
      typeof data?.code === 'string' ? data.code : 'agent_failed',
      typeof data?.error === 'string' && data.error.trim()
        ? data.error.trim()
        : `Python agent answered HTTP ${res.status}.`,
    );
  }
  return data;
}

export type PythonAgentHealth = {
  ok: boolean;
  service?: string;
  runtime?: string;
  connections?: Record<string, boolean>;
  capabilities?: string[];
  error?: string;
};

export async function pythonAgentHealth(): Promise<PythonAgentHealth> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${config.pythonAgentUrl}/health`, {
      headers: await agentHeaders(),
      signal: controller.signal,
    });
    const data: any = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return { ok: false, error: `Python agent answered HTTP ${res.status}.` };
    }
    return {
      ok: true,
      service: data.service,
      runtime: data.runtime,
      connections: data.connections ?? {},
      capabilities: data.capabilities ?? [],
    };
  } catch {
    return {
      ok: false,
      error: `Python agent not reachable at ${config.pythonAgentUrl} — run npm run agent.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function agentChat(
  mode: 'Palmy' | 'Gemini',
  messages: ChatMessage[],
  attachment?: Media | null,
): Promise<string> {
  const data = await callAgent(
    '/agent/chat',
    { mode, messages, attachment: attachment ?? undefined },
    90_000,
  );
  if (typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new AgentRequestError(502, 'agent_failed', 'Python agent returned no reply.');
  }
  return data.reply.trim();
}

export async function agentTranscribe(audio: Media): Promise<string> {
  const data = await callAgent('/agent/transcribe', audio, 90_000);
  if (typeof data.transcript !== 'string' || !data.transcript.trim()) {
    throw new AgentRequestError(502, 'transcribe_failed', 'Transcription returned nothing.');
  }
  return data.transcript.trim();
}

export async function agentReadAttachment(attachment: {
  name: string;
  mimeType: string;
  base64?: string;
}): Promise<any> {
  return callAgent('/agent/attachments/read', attachment, 15_000);
}

export async function agentPrepareWhatsApp(text: string): Promise<any> {
  return callAgent('/agent/whatsapp/prepare', { text }, 15_000);
}

export async function agentSendWhatsApp(text: string): Promise<string> {
  const data = await callAgent('/agent/whatsapp/send', { text }, 90_000);
  return typeof data.detail === 'string' && data.detail.trim()
    ? data.detail.trim()
    : 'Sent to you on WhatsApp via Palmy Agent.';
}

export async function agentPlan(task: string, context?: string): Promise<any> {
  return callAgent('/agent/plan', { task, context }, 15_000);
}
