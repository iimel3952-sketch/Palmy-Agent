// Metro forwarder ONLY — all real logic lives in the Fastify backend
// (backend/, run with `npm run backend`, default http://127.0.0.1:8787).
// Expo Go loads the bundle from the tunnel origin, and the tunnel only
// reaches Metro, so Metro forwards /api/* to the backend on the same
// computer. With a deployed backend, set its URL in Settings instead and
// this forwarder is not used. No keys/secrets here.
const http = require('http');

const BACKEND = process.env.PALMY_BACKEND_URL || 'http://127.0.0.1:8787';

function backendProxyMiddleware(middleware) {
  return (req, res, next) => {
    const url = req.url || '';
    if (!url.startsWith('/api/') && url.split('?')[0] !== '/health') {
      return middleware(req, res, next);
    }
    const target = new URL(url, BACKEND);
    const proxyReq = http.request(
      target,
      { method: req.method, headers: { ...req.headers, host: target.host } },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res);
      },
    );
    proxyReq.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      }
      res.end(JSON.stringify({
        error: 'Palmy backend is not running. On the computer, run npm run backend next to npx expo start, then tap Retry.',
        code: 'backend_down',
      }));
    });
    req.pipe(proxyReq);
  };
}

module.exports = { backendProxyMiddleware };
