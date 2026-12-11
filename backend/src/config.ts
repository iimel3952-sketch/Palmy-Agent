// Backend configuration — every secret comes from the environment of the
// computer/server running the backend. Nothing secret is in the app or repo.
// See backend/.env.example for the placeholder names.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const backendRoot = path.resolve(here, '..');

export const config = {
  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT || 8787),
  // SQLite file for local/dev. Postgres-ready schema/config live in
  // src/db/schema.pg.ts + drizzle.config.pg.ts (set DATABASE_URL there).
  databasePath:
    process.env.DATABASE_PATH || path.join(backendRoot, 'data', 'palmy-agent.db'),
  corsOrigins: (process.env.CORS_ORIGINS || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  // Python agent service (agent/main.py) — does the agent work; this
  // Fastify backend is the API gateway the app talks to. Local default
  // matches `npm run agent`; on Cloud Run set PYTHON_AGENT_URL (and
  // PYTHON_AGENT_AUDIENCE to the same URL for Google identity tokens).
  pythonAgentUrl: (process.env.PYTHON_AGENT_URL || 'http://127.0.0.1:8788').replace(/\/+$/, ''),
  pythonAgentAudience: process.env.PYTHON_AGENT_AUDIENCE || '',
  agentSharedToken: process.env.AGENT_SHARED_TOKEN || '',
  // Local fallback only, used if the Python agent is unreachable on this
  // computer: a GEMINI_API_KEY in this server's environment, or the
  // existing Palmy Agent helper (holds its own credential server-side).
  // On Cloud Run the key belongs to the Python agent (Secret Manager),
  // not to this gateway. Never in the app/repo either way.
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  helperPython:
    process.env.PALMY_GEMINI_PYTHON ||
    '/home/hatch/workspace/custom-connectors/custom.whatsapp-agent/venv/bin/python',
  helperPath:
    process.env.PALMY_GEMINI_HELPER ||
    '/home/hatch/workspace/custom-connectors/custom.whatsapp-agent-palmy-agent/bin/wa.py',
  logLevel: process.env.LOG_LEVEL || 'info',
};
