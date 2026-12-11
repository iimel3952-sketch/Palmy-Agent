// Palmy Agent backend — Fastify + TypeScript API gateway.
// Why Fastify over Express: typed routes/schemas, built-in structured
// logging with secret redaction, first-class CORS + rate-limit plugins,
// and faster JSON handling. The app talks only to this gateway; the
// agent work (Palmy/Gemini replies, voice transcription, attachment
// reading, WhatsApp preparation/send, coding/task planning) runs in
// the Python agent service (agent/main.py), which this gateway calls
// over HTTP (PYTHON_AGENT_URL). If the Python agent is unreachable on
// this computer, chat/voice/WhatsApp fall back to the local server-side
// helper so local dev keeps working; health always reports both.
// Routes:
//   GET  /health | /api/health          Fastify + Python agent status
//   GET  /api/connections               what is really connected
//   POST /api/chat            (alias /api/palmy/chat)      Palmy replies
//   POST /api/gemini/chat                                  Gemini replies
//   POST /api/voice/transcribe (alias /api/palmy/transcribe)
//   POST /api/whatsapp/prepare          prepare only, never sends
//   POST /api/whatsapp/send   (alias /api/palmy/whatsapp)  approved route
//   POST /api/attachments               metadata + Python attachment read
//   POST /api/agent/plan                Python coding/task planning
//   POST /api/github/verify             verify a GitHub session token
//   POST /api/integrations/:name        honest not-connected (chatgpt,
//                                       grok, outlook, testflight)
// Errors are structured: { error: "plain words", code: "machine_code" }.
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyReply } from 'fastify';
import {
  AgentRequestError,
  AgentUnavailableError,
  agentChat,
  agentPlan,
  agentPrepareWhatsApp,
  agentReadAttachment,
  agentSendWhatsApp,
  agentTranscribe,
  pythonAgentHealth,
} from './agent.js';
import { config } from './config.js';
import { db, logEvent } from './db/client.js';
import { attachmentMetadata, githubSessions } from './db/schema.js';
import {
  AUDIO_MIME,
  READABLE_MIME,
  geminiChat,
  geminiConnected,
  palmyChat,
  palmyConnected,
  sendWhatsApp,
  transcribe,
  whatsappConnected,
  type ChatMessage,
  type Media,
} from './palmy.js';

const MAX_MESSAGES = 12;
const MAX_CHARS_PER_MESSAGE = 4000;
const MAX_WHATSAPP_CHARS = 3500;

function fail(reply: FastifyReply, status: number, code: string, error: string) {
  return reply.code(status).send({ error, code });
}

async function connections(python?: Awaited<ReturnType<typeof pythonAgentHealth>>) {
  python = python ?? (await pythonAgentHealth());
  const pc = python.connections ?? {};
  return {
    // Connected if the Python agent can do it, or the local fallback can.
    palmy: Boolean(pc.palmy) || palmyConnected(),
    gemini: Boolean(pc.gemini) || geminiConnected(),
    whatsapp: Boolean(pc.whatsappSend) || whatsappConnected(),
    voiceTranscription: Boolean(pc.voiceTranscription) || palmyConnected(),
    pythonAgent: python.ok,
    githubVerify: true,
    chatgpt: false,
    grok: false,
    outlook: false,
    testflight: false,
  };
}

const NOT_CONNECTED: Record<string, string> = {
  chatgpt: 'ChatGPT is not connected yet — it needs OpenAI API access/credits connected on the server.',
  grok: 'Grok is not connected yet — it needs xAI API access added through the secure page.',
  outlook: 'Outlook is not connected yet — it needs Microsoft account sign-in connected on the server.',
  testflight: 'TestFlight is not connected yet — it needs Apple Developer enrollment and App Store Connect access.',
};

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: config.logLevel,
      // Never log tokens/secrets.
      redact: [
        'req.headers.authorization',
        'req.headers["x-goog-api-key"]',
        'req.headers["x-agent-token"]',
      ],
    },
    bodyLimit: 12 * 1024 * 1024, // attachment/audio base64 included
  });

  await app.register(cors, {
    origin: config.corsOrigins.includes('*') ? true : config.corsOrigins,
  });
  await app.register(rateLimit, { max: 60, timeWindow: '1 minute' });

  app.setErrorHandler((err: any, _req, reply) => {
    const status = err.statusCode ?? 500;
    if (status === 429) return fail(reply, 429, 'rate_limited', 'Palmy is already working — wait a moment.');
    if (status === 413) return fail(reply, 413, 'too_large', 'That is too large for the Palmy server (about 8 MB max).');
    if (status < 500) return fail(reply, status, 'bad_request', 'Palmy server got a bad request.');
    app.log.error({ err: err.message }, 'unhandled error');
    return fail(reply, 500, 'server_error', 'Palmy server hit a problem.');
  });
  app.setNotFoundHandler((_req, reply) => fail(reply, 404, 'not_found', 'No such Palmy backend route.'));

  const health = async () => {
    const pythonAgent = await pythonAgentHealth();
    return {
      ok: true,
      service: 'palmy-agent-backend',
      framework: 'fastify',
      language: 'typescript',
      database: 'sqlite (drizzle)',
      // Settings → Check backend shows Fastify + Python agent status.
      pythonAgent,
      connections: await connections(pythonAgent),
    };
  };
  app.get('/health', health);
  app.get('/api/health', health);
  app.get('/api/connections', async () => ({ connections: await connections() }));

  // One heavy job at a time (Gemini/helper), like the old proxy.
  let jobInFlight = false;
  async function exclusive<T>(reply: FastifyReply, run: () => Promise<T>): Promise<T | undefined> {
    if (jobInFlight) {
      fail(reply, 429, 'busy', 'Palmy is already working — wait a moment.');
      return undefined;
    }
    jobInFlight = true;
    try {
      return await run();
    } finally {
      jobInFlight = false;
    }
  }

  const makeChatHandler = (replyMode: 'Palmy' | 'Gemini') => async (req: any, reply: FastifyReply) => {
    const eventName = replyMode === 'Gemini' ? 'gemini-chat' : 'chat';
    const payload = req.body ?? {};
    const raw = Array.isArray(payload.messages) ? payload.messages : [];
    const messages: ChatMessage[] = raw
      .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .slice(-MAX_MESSAGES)
      .map((m: any) => ({ role: m.role, content: m.content.trim().slice(0, MAX_CHARS_PER_MESSAGE) }));
    if (!messages.length || messages[messages.length - 1].role !== 'user') {
      return fail(reply, 400, 'bad_request', 'Backend needs a message from Ji to answer.');
    }
    let media: Media | null = null;
    const att = payload.attachment;
    if (att && typeof att.base64 === 'string' && att.base64) {
      const mimeType = String(att.mimeType || '');
      if (!READABLE_MIME.test(mimeType)) {
        return fail(reply, 415, 'unsupported_attachment',
          `${replyMode} cannot read ${mimeType || 'that file type'} yet. It stays attached on your iPhone only.`);
      }
      media = { base64: att.base64, mimeType, name: String(att.name || 'attachment').slice(0, 200) };
      db.insert(attachmentMetadata).values({
        name: media.name!, mimeType,
        sizeBytes: Math.floor((att.base64.length * 3) / 4),
        createdAt: Date.now(),
      }).run();
    }
    return exclusive(reply, async () => {
      try {
        // Python agent does the reply work; local fallback only if it is
        // unreachable on this computer (health reports that honestly).
        let replyText: string;
        try {
          replyText = await agentChat(replyMode, messages, media);
        } catch (e) {
          if (!(e instanceof AgentUnavailableError)) throw e;
          if (!palmyConnected()) {
            logEvent(eventName, 'not_connected');
            return fail(reply, 503, 'not_connected',
              `Live ${replyMode} is not connected on this server. Start the Python agent (npm run agent) and backend (npm run backend) on the computer that has the Palmy helper, set GEMINI_API_KEY in the Python agent environment, or set a backend URL in Settings.`);
          }
          replyText = replyMode === 'Gemini'
            ? await geminiChat(messages, media)
            : await palmyChat(messages, media);
        }
        logEvent(eventName, 'ok');
        return { reply: replyText };
      } catch (e) {
        logEvent(eventName, 'error', (e as Error).message);
        if (e instanceof AgentRequestError) {
          return fail(reply, e.status, e.code, `${replyMode} could not reply right now: ${e.message}`);
        }
        return fail(reply, 502, `${replyMode.toLowerCase()}_failed`, `${replyMode} could not reply right now: ${(e as Error).message}`);
      }
    });
  };
  const chatHandler = makeChatHandler('Palmy');
  app.post('/api/chat', chatHandler);
  app.post('/api/palmy/chat', chatHandler);
  app.post('/api/gemini/chat', makeChatHandler('Gemini'));

  const transcribeHandler = async (req: any, reply: FastifyReply) => {
    const payload = req.body ?? {};
    const mimeType = String(payload.mimeType || '');
    if (typeof payload.base64 !== 'string' || !payload.base64 || !AUDIO_MIME.test(mimeType)) {
      return fail(reply, 400, 'bad_request', 'Voice transcription needs recorded audio from the app.');
    }
    return exclusive(reply, async () => {
      try {
        let transcript: string;
        try {
          transcript = await agentTranscribe({ base64: payload.base64, mimeType });
        } catch (e) {
          if (!(e instanceof AgentUnavailableError)) throw e;
          if (!palmyConnected()) {
            logEvent('transcribe', 'not_connected');
            return fail(reply, 503, 'not_connected',
              'Voice transcription is not connected on this server yet. Start the Python agent (npm run agent) on the computer that has the Palmy helper.');
          }
          transcript = await transcribe({ base64: payload.base64, mimeType });
        }
        logEvent('transcribe', 'ok');
        return { transcript };
      } catch (e) {
        logEvent('transcribe', 'error', (e as Error).message);
        if (e instanceof AgentRequestError) return fail(reply, e.status, e.code, `Could not transcribe: ${e.message}`);
        return fail(reply, 502, 'transcribe_failed', `Could not transcribe: ${(e as Error).message}`);
      }
    });
  };
  app.post('/api/voice/transcribe', transcribeHandler);
  app.post('/api/palmy/transcribe', transcribeHandler);

  // WhatsApp preparation only (Python agent) — never sends. The app
  // confirms with Ji, then calls /api/whatsapp/send.
  app.post('/api/whatsapp/prepare', async (req: any, reply) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) return fail(reply, 400, 'bad_request', 'WhatsApp mode needs a message to prepare.');
    try {
      return await agentPrepareWhatsApp(text.slice(0, MAX_WHATSAPP_CHARS));
    } catch (e) {
      if (e instanceof AgentUnavailableError) {
        return fail(reply, 503, 'not_connected',
          'Python agent is not reachable for WhatsApp preparation. Run npm run agent. Nothing was sent.');
      }
      if (e instanceof AgentRequestError) return fail(reply, e.status, e.code, e.message);
      return fail(reply, 502, 'whatsapp_failed', 'WhatsApp preparation failed — nothing was sent.');
    }
  });

  const whatsappHandler = async (req: any, reply: FastifyReply) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) return fail(reply, 400, 'bad_request', 'WhatsApp mode needs a message to send.');
    return exclusive(reply, async () => {
      try {
        // Python agent prepares + sends via the approved route; local
        // fallback only if the agent is unreachable on this computer.
        let detail: string;
        try {
          detail = await agentSendWhatsApp(text.slice(0, MAX_WHATSAPP_CHARS));
        } catch (e) {
          if (!(e instanceof AgentUnavailableError)) throw e;
          if (!whatsappConnected()) {
            logEvent('whatsapp', 'not_connected');
            return fail(reply, 503, 'not_connected',
              'WhatsApp is not connected on this server (the approved Palmy Agent WhatsApp route is not here). Nothing was sent.');
          }
          await sendWhatsApp(text.slice(0, MAX_WHATSAPP_CHARS));
          detail = 'Sent to you on WhatsApp via Palmy Agent.';
        }
        logEvent('whatsapp', 'ok');
        return { ok: true, detail };
      } catch (e) {
        logEvent('whatsapp', 'error', (e as Error).message);
        if (e instanceof AgentRequestError) return fail(reply, e.status, e.code, e.message);
        return fail(reply, 502, 'whatsapp_failed',
          'WhatsApp send failed on the server — nothing was sent. Try again, or check the Palmy Agent WhatsApp route.');
      }
    });
  };
  app.post('/api/whatsapp/send', whatsappHandler);
  app.post('/api/palmy/whatsapp', whatsappHandler);

  // Coding/task planning (Python agent). Plans only — never executes,
  // and flags deploy/publish/send/spend steps as needing Ji's approval.
  app.post('/api/agent/plan', async (req: any, reply) => {
    const task = typeof req.body?.task === 'string' ? req.body.task.trim() : '';
    if (!task) return fail(reply, 400, 'bad_request', 'Planning needs a task to plan.');
    const context = typeof req.body?.context === 'string' ? req.body.context : undefined;
    try {
      const plan = await agentPlan(task.slice(0, 2000), context?.slice(0, 2000));
      logEvent('agent-plan', 'ok');
      return plan;
    } catch (e) {
      logEvent('agent-plan', 'error', (e as Error).message);
      if (e instanceof AgentUnavailableError) {
        return fail(reply, 503, 'not_connected',
          'Python agent is not reachable for planning. Run npm run agent.');
      }
      if (e instanceof AgentRequestError) return fail(reply, e.status, e.code, e.message);
      return fail(reply, 502, 'plan_failed', 'Python agent could not make a plan right now.');
    }
  });

  // Attachment upload metadata (the file itself travels with /api/chat for
  // readable types; metadata is recorded here for clients that pre-register).
  // When base64 is included, the Python agent reads/describes it (text
  // excerpt for text/plain); the file itself is never stored here.
  app.post('/api/attachments', async (req: any, reply) => {
    const { name, mimeType, sizeBytes, base64 } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || typeof mimeType !== 'string' || !mimeType.trim()) {
      return fail(reply, 400, 'bad_request', 'Attachment metadata needs a name and mimeType.');
    }
    const row = db.insert(attachmentMetadata).values({
      name: name.trim().slice(0, 200),
      mimeType: mimeType.trim().slice(0, 120),
      sizeBytes: typeof sizeBytes === 'number' && sizeBytes >= 0 ? Math.floor(sizeBytes) : null,
      createdAt: Date.now(),
    }).returning({ id: attachmentMetadata.id }).get();
    let agentReading: unknown = null;
    if (typeof base64 === 'string' && base64) {
      try {
        agentReading = await agentReadAttachment({
          name: name.trim().slice(0, 200),
          mimeType: mimeType.trim().slice(0, 120),
          base64,
        });
      } catch {
        agentReading = null; // metadata still recorded; reading is best-effort here
      }
    }
    return reply.code(201).send({
      ok: true,
      id: row.id,
      readableByPalmy: READABLE_MIME.test(mimeType),
      agentReading,
    });
  });

  // Verify the GitHub session the app saved (token sent once over the
  // request, checked with GitHub, never stored or logged).
  app.post('/api/github/verify', async (req: any, reply) => {
    const auth = String(req.headers.authorization || '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) return fail(reply, 401, 'unauthorized', 'GitHub verification needs the saved sign-in token.');
    let res: Response;
    try {
      res = await fetch('https://api.github.com/user', {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });
    } catch {
      return fail(reply, 502, 'github_unreachable', 'Could not reach GitHub to verify the sign-in.');
    }
    if (res.status === 401) {
      logEvent('github-verify', 'error', 'expired');
      return fail(reply, 401, 'expired', 'GitHub sign-in expired or was revoked — sign in again.');
    }
    if (!res.ok) return fail(reply, 502, 'github_failed', `GitHub answered HTTP ${res.status}.`);
    const u: any = await res.json().catch(() => null);
    if (!u?.login) return fail(reply, 502, 'github_failed', 'GitHub returned no profile.');
    db.insert(githubSessions).values({ login: u.login, verifiedAt: Date.now() }).run();
    logEvent('github-verify', 'ok', u.login);
    return {
      ok: true,
      profile: {
        login: u.login,
        name: u.name ?? null,
        avatarUrl: u.avatar_url ?? '',
        htmlUrl: u.html_url ?? `https://github.com/${u.login}`,
      },
    };
  });

  // Honest not-connected integrations — no fake success.
  app.post('/api/integrations/:name', async (req: any, reply) => {
    const name = String(req.params.name || '').toLowerCase();
    const message = NOT_CONNECTED[name];
    if (!message) return fail(reply, 404, 'not_found', 'No such integration.');
    logEvent(name, 'not_connected');
    return fail(reply, 501, 'not_connected', message);
  });

  return app;
}
