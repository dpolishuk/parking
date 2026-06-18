const http = require('http');
const fs = require('fs');
const path = require('path');

const HOST = '127.0.0.1';
const DEFAULT_PORT = 8001;
const PORT = parsePort(process.env.PORT ?? String(DEFAULT_PORT));
const ROOT = path.resolve(__dirname, '..');
const BLOCKED_PATH_SEGMENTS = new Set([
  'node_modules',
  'test-results',
]);
const MAX_DECODE_PASSES = 4;

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
};

function parsePort(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    console.error(`Invalid PORT: ${value}`);
    process.exit(1);
  }
  return port;
}

function send(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/plain',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function getRawPath(reqUrl) {
  if (typeof reqUrl !== 'string' || reqUrl.length === 0) {
    return null;
  }

  const end = reqUrl.search(/[?#]/);
  return end === -1 ? reqUrl : reqUrl.slice(0, end);
}

function decodePath(rawPath) {
  let decoded = rawPath;
  for (let pass = 0; pass < MAX_DECODE_PASSES; pass++) {
    const next = decodeURIComponent(decoded);
    if (next === decoded) return next;
    decoded = next;
  }
  return decoded;
}

function isBlockedSegment(segment) {
  return segment.startsWith('.') || BLOCKED_PATH_SEGMENTS.has(segment);
}

function resolveRequestPath(reqUrl) {
  const rawPath = getRawPath(reqUrl);
  if (!rawPath || !rawPath.startsWith('/')) {
    return { statusCode: 400, body: 'Bad request' };
  }

  let pathname;
  try {
    pathname = decodePath(rawPath);
  } catch {
    return { statusCode: 400, body: 'Bad request' };
  }

  if (pathname.includes('\0')) {
    return { statusCode: 400, body: 'Bad request' };
  }

  const segments = pathname.split(/[\\/]+/).filter(Boolean);
  if (segments.some(isBlockedSegment)) {
    return { statusCode: 403, body: 'Forbidden' };
  }

  const relativePath = segments.length === 0 ? 'index.html' : path.join(...segments);
  const filePath = path.resolve(ROOT, relativePath);
  if (filePath !== ROOT && !filePath.startsWith(`${ROOT}${path.sep}`)) {
    return { statusCode: 403, body: 'Forbidden' };
  }

  return { filePath };
}

const server = http.createServer((req, res) => {
  const resolved = resolveRequestPath(req.url);
  if (!resolved.filePath) {
    send(res, resolved.statusCode, resolved.body);
    return;
  }

  fs.readFile(resolved.filePath, (err, data) => {
    if (err) {
      send(res, 404, 'Not found');
      return;
    }

    const ext = path.extname(resolved.filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  });
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Static server failed to bind ${HOST}:${PORT}: address already in use`);
  } else {
    console.error(`Static server failed to bind ${HOST}:${PORT}: ${error.message}`);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Static server running on http://${HOST}:${PORT}`);
});
