// Server-side Palmy brain. Two ways to reach Gemini, both server-side only:
//  A) GEMINI_API_KEY in this server's environment -> Gemini REST API.
//  B) The existing Palmy Agent helper on this computer (holds its own
//     credential; also provides the approved WhatsApp route to Ji himself).
// No API key or secret is in the app or this repo. If neither is available
// the routes answer honestly that Palmy is not connected on this server.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from './config.js';

export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type Media = { base64: string; mimeType: string; name?: string };

export const READABLE_MIME =
  /^(image\/(png|jpe?g|webp|gif|heic|heif)|application\/pdf|text\/plain|audio\/(mpeg|mp3|wav|x-wav|m4a|x-m4a|mp4|aac|ogg|webm|flac))$/i;
export const AUDIO_MIME = /^audio\/(mpeg|mp3|wav|x-wav|m4a|x-m4a|mp4|aac|ogg|webm|flac)$/i;

export function helperAvailable(): boolean {
  return fs.existsSync(config.helperPython) && fs.existsSync(config.helperPath);
}
export function palmyConnected(): boolean {
  return Boolean(config.geminiApiKey) || helperAvailable();
}
export function geminiConnected(): boolean {
  // Gemini mode uses the same existing server-side credential/model/helper.
  return palmyConnected();
}
export function whatsappConnected(): boolean {
  // WhatsApp sends go through the helper's approved Palmy Agent route.
  return helperAvailable();
}

const HELPER_TIMEOUT_MS = 75_000;

function runHelper(args: string[]): Promise<{ ok: boolean; data: any; stdout: string; error?: string }> {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(config.helperPython, [config.helperPath, ...args], {
        env: process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      resolve({ ok: false, data: null, stdout: '', error: `Reply helper could not start: ${(e as Error).message}` });
      return;
    }
    let stdout = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      resolve({ ok: false, data: null, stdout: '', error: 'Palmy server timed out.' });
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
      resolve({ ok: false, data: null, stdout: '', error: `Reply helper could not start: ${e.message}` });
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
      resolve({ ok: code === 0, data, stdout: stdout.trim() });
    });
  });
}

async function askHelper(prompt: string, media?: Media | null): Promise<string> {
  let tmpFile: string | null = null;
  try {
    let result;
    if (media) {
      tmpFile = path.join(os.tmpdir(), `palmy-attach-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      fs.writeFileSync(tmpFile, Buffer.from(media.base64, 'base64'));
      result = await runHelper(['ask-media', prompt, tmpFile, media.mimeType]);
    } else {
      result = await runHelper(['ask', prompt]);
    }
    const data = result.data;
    if (data && typeof data.reply === 'string' && data.reply.trim()) return data.reply.trim();
    if (data && typeof data.error === 'string' && data.error.trim()) throw new Error(data.error.trim());
    if (/unknown command/i.test(result.stdout || '')) {
      throw new Error('The server-side Palmy helper on this computer does not support attachments yet.');
    }
    throw new Error(result.error || 'Palmy reply server returned no reply.');
  } finally {
    if (tmpFile) fs.rmSync(tmpFile, { force: true });
  }
}

async function askGeminiDirect(prompt: string, media?: Media | null): Promise<string> {
  const parts: any[] = [{ text: prompt }];
  if (media) parts.push({ inlineData: { mimeType: media.mimeType, data: media.base64 } });
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.geminiApiKey },
      body: JSON.stringify({ contents: [{ parts }] }),
    },
  );
  const data: any = await res.json().catch(() => null);
  const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('').trim();
  if (!res.ok || !text) {
    throw new Error(data?.error?.message || `Gemini answered HTTP ${res.status}.`);
  }
  return text;
}

async function ask(prompt: string, media?: Media | null): Promise<string> {
  const run = () => (config.geminiApiKey ? askGeminiDirect(prompt, media) : askHelper(prompt, media));
  try {
    return await run();
  } catch (e) {
    // Gemini sometimes answers 503 "high demand" — one honest retry.
    if (/503|high demand/i.test((e as Error).message)) {
      await new Promise((r) => setTimeout(r, 2500));
      return run();
    }
    throw e;
  }
}

async function chatAs(
  persona: 'Palmy' | 'Gemini',
  messages: ChatMessage[],
  attachment?: Media | null,
): Promise<string> {
  const lines = messages.map((m) => `${m.role === 'assistant' ? persona : 'Ji'}: ${m.content}`);
  const note = attachment
    ? `Ji attached a file (${String(attachment.name || 'attachment').slice(0, 120)}, ${attachment.mimeType}). It is included with this prompt — look at/read it and answer about it.`
    : '';
  const instruction =
    persona === 'Gemini'
      ? 'Continue this Gemini chat in the Palmy Agent app. Reply as Gemini to the last message from Ji. Be brief, direct, and useful. Do not claim Palmy, WhatsApp, ChatGPT, or Grok answered.'
      : 'Continue this Palmy Agent chat in the app. Reply as Palmy to the last message from Ji. Be brief, direct, and useful. Do not claim WhatsApp, ChatGPT, or Grok answered — they are not connected yet.';
  const prompt = [instruction, note, '', ...lines, '', `${persona}:`].join('\n');
  return ask(prompt, attachment);
}

export async function palmyChat(messages: ChatMessage[], attachment?: Media | null): Promise<string> {
  return chatAs('Palmy', messages, attachment);
}

export async function geminiChat(messages: ChatMessage[], attachment?: Media | null): Promise<string> {
  return chatAs('Gemini', messages, attachment);
}

export async function transcribe(audio: Media): Promise<string> {
  if (config.geminiApiKey) {
    return askGeminiDirect('Transcribe this audio exactly. Reply with the transcript only.', audio);
  }
  const tmpFile = path.join(os.tmpdir(), `palmy-voice-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  try {
    fs.writeFileSync(tmpFile, Buffer.from(audio.base64, 'base64'));
    let result = await runHelper(['transcribe', tmpFile, audio.mimeType]);
    if (!(result.data && result.data.transcript) && /503|high demand/i.test(String(result.data?.error || ''))) {
      await new Promise((r) => setTimeout(r, 2500));
      result = await runHelper(['transcribe', tmpFile, audio.mimeType]);
    }
    const data = result.data;
    if (data && typeof data.transcript === 'string' && data.transcript.trim()) return data.transcript.trim();
    if (/unknown command/i.test(result.stdout || '')) {
      throw new Error('Voice transcription is not connected on this server yet (helper needs updating).');
    }
    throw new Error(
      data && typeof data.error === 'string' && data.error.trim() ? data.error.trim() : 'Transcription returned nothing.',
    );
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
}

// Approved Palmy Agent WhatsApp route: notify sends to Ji himself. The app
// confirms with Ji before calling. Never echo recipient/provider details.
export async function sendWhatsApp(text: string): Promise<void> {
  const result = await runHelper(['notify', `From Palmy Agent app (WhatsApp mode):\n${text}`]);
  if (!result.ok) throw new Error('WhatsApp send failed on the server — nothing was sent.');
}
