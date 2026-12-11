// Server-side Palmy proxy — runs ONLY on the computer hosting
// `npx expo start` (mounted as Metro middleware in metro.config.js), never
// on the phone. The app POSTs to the same tunnel origin it loaded the
// bundle from:
//   POST /api/palmy/chat       { messages, attachment? } -> { reply }
//   POST /api/palmy/transcribe { base64, mimeType }      -> { transcript }
//   POST /api/palmy/whatsapp   { text }                  -> { ok, detail }
//
// Replies/transcription come from the existing server-side Palmy Agent
// helper, which holds the Gemini brain/credential server-side. WhatsApp
// sends go through that helper's approved Palmy Agent WhatsApp route
// (notify = to Ji himself). No API key or secret is in this repo or the
// app. Override the helper location with PALMY_GEMINI_PYTHON /
// PALMY_GEMINI_HELPER; without that helper these endpoints answer honestly
// that they are not connected. Attachments/audio are written to a temp
// file for the helper and deleted right after — nothing is kept.
//
// Note: anyone who has the tunnel URL could call these endpoints, so treat
// the tunnel/QR link as private and do not share it. Requests are capped
// (body size, history length, one job at a time) to limit abuse.

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PYTHON =
  process.env.PALMY_GEMINI_PYTHON ||
  '/home/hatch/workspace/custom-connectors/custom.whatsapp-agent/venv/bin/python';
const HELPER =
  process.env.PALMY_GEMINI_HELPER ||
  '/home/hatch/workspace/custom-connectors/custom.whatsapp-agent-palmy-agent/bin/wa.py';

const MAX_CHAT_BODY_BYTES = 12 * 1024 * 1024; // attachment base64 included
const MAX_AUDIO_BODY_BYTES = 12 * 1024 * 1024;
const MAX_WHATSAPP_BODY_BYTES = 64 * 1024;
const MAX_MESSAGES = 12;
const MAX_CHARS_PER_MESSAGE = 4000;
const MAX_WHATSAPP_CHARS = 3500;
const HELPER_TIMEOUT_MS = 75 * 1000;

// File types the reply brain can actually read inline. Anything else is
// attached/saved on the phone only and the app says so — no fake upload.
const READABLE_MIME = /^(image\/(png|jpe?g|webp|gif|heic|heif)|application\/pdf|text\/plain|audio\/(mpeg|mp3|wav|x-wav|m4a|x-m4a|mp4|aac|ogg|webm|flac))$/i;
const AUDIO_MIME = /^audio\/(mpeg|mp3|wav|x-wav|m4a|x-m4a|mp4|aac|ogg|webm|flac)$/i;

let jobInFlight = false;

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function buildPrompt(messages, attachmentNote) {
  const lines = messages.map(
    (m) => `${m.role === 'assistant' ? 'Palmy' : 'Ji'}: ${m.content}`,
  );
  return [
    'Continue this Palmy Agent chat in the app. Reply as Palmy to the last message from Ji. Be brief, direct, and useful. Do not claim WhatsApp, ChatGPT, or Grok answered — they are not connected yet.',
    attachmentNote || '',
    '',
    ...lines,
    '',
    'Palmy:',
  ].join('\n');
}

function runHelper(args) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(PYTHON, [HELPER, ...args], {
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      resolve({ ok: false, error: `Reply helper could not start: ${e.message}` });
      return;
    }
    let stdout = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      resolve({ ok: false, error: 'Palmy server timed out.' });
    }, HELPER_TIMEOUT_MS);
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      if (stdout.length > 256 * 1024) child.kill('SIGKILL');
    });
    child.stderr.on('data', () => {});
    child.on('error', (e) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok: false, error: `Reply helper could not start: ${e.message}` });
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      let data = null;
      try {
        data = JSON.parse(stdout.trim());
      } catch {
        data = null;
      }
      resolve({ ok: code === 0, code, data, stdout: stdout.trim() });
    });
  });
}

async function askHelper(prompt, media) {
  // media: { base64, mimeType } — temp file for the helper, deleted after.
  let tmpFile = null;
  try {
    let result;
    if (media) {
      tmpFile = path.join(
        os.tmpdir(),
        `palmy-attach-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      );
      fs.writeFileSync(tmpFile, Buffer.from(media.base64, 'base64'));
      result = await runHelper(['ask-media', prompt, tmpFile, media.mimeType]);
    } else {
      result = await runHelper(['ask', prompt]);
    }
    const data = result.data;
    if (data && typeof data.reply === 'string' && data.reply.trim()) {
      return { ok: true, reply: data.reply.trim() };
    }
    if (data && typeof data.error === 'string' && data.error.trim()) {
      return { ok: false, error: data.error.trim() };
    }
    if (/unknown command/i.test(result.stdout || '')) {
      return {
        ok: false,
        error: 'The server-side Palmy helper on this computer does not support attachments yet.',
      };
    }
    return { ok: false, error: result.error || 'Palmy reply server returned no reply.' };
  } finally {
    if (tmpFile) fs.rmSync(tmpFile, { force: true });
  }
}

async function readJsonBody(req, res, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      sendJson(res, 413, { error: 'That is too large for the Palmy server (about 8 MB max).' });
      return null;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    sendJson(res, 400, { error: 'Palmy server got a bad request.' });
    return null;
  }
}

function helperMissing(res) {
  if (fs.existsSync(PYTHON) && fs.existsSync(HELPER)) return false;
  sendJson(res, 503, {
    error:
      'Live Palmy is not connected on this server (the server-side Palmy helper is not here). Start Expo from the computer that has it, or set a reply server in Settings.',
  });
  return true;
}

async function handlePalmyChat(req, res) {
  if (helperMissing(res)) return;
  const payload = await readJsonBody(req, res, MAX_CHAT_BODY_BYTES);
  if (!payload) return;
  const raw = Array.isArray(payload.messages) ? payload.messages : [];
  const messages = raw
    .filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim(),
    )
    .slice(-MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, MAX_CHARS_PER_MESSAGE) }));
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    sendJson(res, 400, { error: 'Reply server needs a message from Ji to answer.' });
    return;
  }
  let media = null;
  let attachmentNote = '';
  const att = payload.attachment;
  if (att && typeof att.base64 === 'string' && att.base64) {
    const mimeType = String(att.mimeType || '');
    if (!READABLE_MIME.test(mimeType)) {
      sendJson(res, 415, {
        error: `Palmy cannot read ${mimeType || 'that file type'} yet. It stays attached on your iPhone only.`,
      });
      return;
    }
    media = { base64: att.base64, mimeType };
    attachmentNote = `Ji attached a file (${String(att.name || 'attachment').slice(0, 120)}, ${mimeType}). It is included with this prompt — look at/read it and answer about it.`;
  }
  const prompt = buildPrompt(messages, attachmentNote);
  let result = await askHelper(prompt, media);
  // Gemini sometimes answers 503 "high demand" — one honest retry.
  if (!result.ok && /503|high demand/i.test(result.error)) {
    await new Promise((r) => setTimeout(r, 2500));
    result = await askHelper(prompt, media);
  }
  if (result.ok) {
    sendJson(res, 200, { reply: result.reply });
  } else {
    sendJson(res, 502, { error: `Palmy could not reply right now: ${result.error}` });
  }
}

async function handleTranscribe(req, res) {
  if (helperMissing(res)) return;
  const payload = await readJsonBody(req, res, MAX_AUDIO_BODY_BYTES);
  if (!payload) return;
  const mimeType = String(payload.mimeType || '');
  if (typeof payload.base64 !== 'string' || !payload.base64 || !AUDIO_MIME.test(mimeType)) {
    sendJson(res, 400, { error: 'Voice transcription needs recorded audio from the app.' });
    return;
  }
  const tmpFile = path.join(
    os.tmpdir(),
    `palmy-voice-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  try {
    fs.writeFileSync(tmpFile, Buffer.from(payload.base64, 'base64'));
    let result = await runHelper(['transcribe', tmpFile, mimeType]);
    if (
      !(result.data && result.data.transcript) &&
      result.data &&
      /503|high demand/i.test(String(result.data.error || ''))
    ) {
      await new Promise((r) => setTimeout(r, 2500));
      result = await runHelper(['transcribe', tmpFile, mimeType]);
    }
    const data = result.data;
    if (data && typeof data.transcript === 'string' && data.transcript.trim()) {
      sendJson(res, 200, { transcript: data.transcript.trim() });
    } else if (/unknown command/i.test(result.stdout || '')) {
      sendJson(res, 503, {
        error: 'Voice transcription is not connected on this server yet (helper needs updating).',
      });
    } else {
      const detail =
        data && typeof data.error === 'string' && data.error.trim()
          ? data.error.trim()
          : 'Transcription returned nothing.';
      sendJson(res, 502, { error: `Could not transcribe: ${detail}` });
    }
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
}

async function handleWhatsApp(req, res) {
  if (helperMissing(res)) return;
  const payload = await readJsonBody(req, res, MAX_WHATSAPP_BODY_BYTES);
  if (!payload) return;
  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  if (!text) {
    sendJson(res, 400, { error: 'WhatsApp mode needs a message to send.' });
    return;
  }
  // Approved Palmy Agent WhatsApp route: notify sends to Ji himself.
  // The app confirms with Ji before calling this. Never echo the
  // recipient id or raw provider result back to the phone.
  const result = await runHelper([
    'notify',
    `From Palmy Agent app (WhatsApp mode):\n${text.slice(0, MAX_WHATSAPP_CHARS)}`,
  ]);
  if (result.ok) {
    sendJson(res, 200, {
      ok: true,
      detail: 'Sent to you on WhatsApp via Palmy Agent.',
    });
  } else {
    sendJson(res, 502, {
      error: 'WhatsApp send failed on the server — nothing was sent. Try again, or check the Palmy Agent WhatsApp route.',
    });
  }
}

const ROUTES = {
  '/api/palmy/chat': handlePalmyChat,
  '/api/palmy/transcribe': handleTranscribe,
  '/api/palmy/whatsapp': handleWhatsApp,
};

// Metro middleware: intercept only the Palmy paths, pass everything else
// (bundle, assets, HMR) through untouched.
function palmyProxyMiddleware(middleware) {
  return (req, res, next) => {
    const url = (req.url || '').split('?')[0];
    const handler = ROUTES[url];
    if (!handler) return middleware(req, res, next);
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST.' });
      return;
    }
    if (jobInFlight) {
      sendJson(res, 429, { error: 'Palmy is already working — wait a moment.' });
      return;
    }
    jobInFlight = true;
    handler(req, res)
      .catch(() => {
        if (!res.headersSent) sendJson(res, 500, { error: 'Palmy server hit a problem.' });
      })
      .finally(() => {
        jobInFlight = false;
      });
  };
}

module.exports = { palmyProxyMiddleware };
