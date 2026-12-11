const { getDefaultConfig } = require('expo/metro-config');
const { palmyProxyMiddleware } = require('./server/palmy-proxy');

const config = getDefaultConfig(__dirname);
config.resolver.sourceExts.push('sql');

// Live Palmy replies: serve POST /api/palmy/chat from this dev server (the
// tunnel origin Expo Go already talks to) via the server-side proxy. The
// Gemini credential stays on this computer — never in the app or repo.
const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) =>
  palmyProxyMiddleware(enhanceMiddleware ? enhanceMiddleware(middleware, server) : middleware);

module.exports = config;
