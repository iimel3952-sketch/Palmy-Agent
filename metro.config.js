const { getDefaultConfig } = require('expo/metro-config');
const { backendProxyMiddleware } = require('./server/backend-proxy');

const config = getDefaultConfig(__dirname);
config.resolver.sourceExts.push('sql');

// Real backend lives in backend/ (Fastify). Metro only forwards /api/*
// from the Expo tunnel origin to that backend on this computer.
const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) =>
  backendProxyMiddleware(enhanceMiddleware ? enhanceMiddleware(middleware, server) : middleware);

module.exports = config;
