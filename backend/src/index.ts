import { pythonAgentHealth } from './agent.js';
import { buildApp } from './app.js';
import { config } from './config.js';
import { geminiConnected, palmyConnected, whatsappConnected } from './palmy.js';

const app = await buildApp();
await app.listen({ host: config.host, port: config.port });
const python = await pythonAgentHealth();
app.log.info(
  `Palmy Agent backend (Fastify + TypeScript gateway) on http://${config.host}:${config.port} — ` +
    `Python agent (${config.pythonAgentUrl}): ${python.ok ? 'connected' : 'NOT reachable — run npm run agent'}, ` +
    `Palmy replies: ${python.connections?.palmy || palmyConnected() ? 'connected' : 'NOT connected'}, ` +
    `Gemini replies: ${python.connections?.gemini || geminiConnected() ? 'connected' : 'NOT connected'}, ` +
    `WhatsApp route: ${python.connections?.whatsappSend || whatsappConnected() ? 'connected' : 'NOT connected'}, ` +
    `ChatGPT/Grok/Outlook/TestFlight: not connected`,
);
