'use strict';
require('./src/env');
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const { env } = require('./src/env');
const { Router } = require('./src/router');
const { sessionMiddleware } = require('./src/session');
const { loadCurrentUser } = require('./src/middleware');
const { sendNotFound } = require('./src/http');

const { registerAuthRoutes } = require('./src/routes/authRoutes');
const { registerAdminRoutes } = require('./src/routes/adminRoutes');
const { registerAgentRoutes } = require('./src/routes/agentRoutes');
const { registerFileRoutes } = require('./src/routes/fileRoutes');
const { registerApiRoutes } = require('./src/routes/apiRoutes');

const router = new Router();
registerAuthRoutes(router);
registerAdminRoutes(router);
registerAgentRoutes(router);
registerFileRoutes(router);
registerApiRoutes(router);

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  const rel = pathname.replace(/^\/public\//, '');
  const filePath = path.join(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) return false;
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'public, max-age=300' });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  try {
    const parsed = url.parse(req.url);
    const pathname = decodeURIComponent(parsed.pathname);

    if (pathname.startsWith('/public/')) {
      if (serveStatic(req, res, pathname)) return;
      return sendNotFound(req, res);
    }

    await new Promise((resolve) => sessionMiddleware(req, res, resolve));
    await new Promise((resolve) => loadCurrentUser(req, res, resolve));

    const handled = await router.handle(req, res, pathname);
    if (!handled) sendNotFound(req, res);
  } catch (err) {
    console.error('Request error:', err);
    if (!res.headersSent) {
      res.writeHead(err.statusCode || 500, { 'Content-Type': 'text/plain' });
      res.end('Internal Server Error');
    } else {
      res.end();
    }
  }
});

const PORT = Number(env('PORT', '3000'));
server.listen(PORT, () => {
  console.log(`Everest Agent Onboarding running at http://localhost:${PORT}`);
});
