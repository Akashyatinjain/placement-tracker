import { createServer } from 'node:http';
import { readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadWorkspaceEnv } from '../../scripts/load-workspace-env.mjs';

// Load root .env BEFORE dynamically importing config, auth, prisma, or route modules.
loadWorkspaceEnv();

const API_ROOT_DIR = fileURLToPath(new URL('./api', import.meta.url));
const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

function parseRouteSegment(segment) {
  if (segment.startsWith('[[...') && segment.endsWith(']]')) {
    return { type: 'optionalCatchAll', name: segment.slice(5, -2), weight: 1 };
  }
  if (segment.startsWith('[...') && segment.endsWith(']')) {
    return { type: 'catchAll', name: segment.slice(4, -1), weight: 1 };
  }
  if (segment.startsWith('[') && segment.endsWith(']')) {
    return { type: 'dynamic', name: segment.slice(1, -1), weight: 2 };
  }
  return { type: 'static', value: segment, weight: 3 };
}

function compareRoutes(a, b) {
  const len = Math.max(a.segments.length, b.segments.length);
  for (let i = 0; i < len; i += 1) {
    const segA = a.segments[i];
    const segB = b.segments[i];
    if (!segA) return 1;
    if (!segB) return -1;
    if (segA.weight !== segB.weight) {
      return segB.weight - segA.weight;
    }
  }
  return b.segments.length - a.segments.length;
}

async function collectRouteFiles(dir) {
  const entries = await readdir(dir);
  const files = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const info = await stat(fullPath);
    if (info.isDirectory()) {
      files.push(...(await collectRouteFiles(fullPath)));
    } else if (entry === 'route.js') {
      files.push(fullPath);
    }
  }
  return files;
}

async function loadApiRoutes() {
  const files = await collectRouteFiles(API_ROOT_DIR);
  const routes = [];

  for (const filePath of files) {
    const relDir = relative(API_ROOT_DIR, filePath)
      .split(sep)
      .slice(0, -1)
      .filter(Boolean);
    const segments = ['api', ...relDir].map(parseRouteSegment);
    const routeModule = await import(pathToFileURL(filePath).href);
    routes.push({
      pattern: '/' + ['api', ...relDir].join('/'),
      segments,
      module: routeModule,
    });
  }

  routes.sort(compareRoutes);
  return routes;
}

function matchRoute(routes, pathname) {
  const parts = pathname.split('/').filter(Boolean);

  for (const route of routes) {
    const params = {};
    let idx = 0;
    let matched = true;

    for (let s = 0; s < route.segments.length; s += 1) {
      const seg = route.segments[s];

      if (seg.type === 'catchAll') {
        if (idx >= parts.length) {
          matched = false;
          break;
        }
        params[seg.name] = parts.slice(idx).map((p) => decodeURIComponent(p));
        idx = parts.length;
        break;
      }

      if (seg.type === 'optionalCatchAll') {
        params[seg.name] = parts.slice(idx).map((p) => decodeURIComponent(p));
        idx = parts.length;
        break;
      }

      if (idx >= parts.length) {
        matched = false;
        break;
      }

      const actual = decodeURIComponent(parts[idx]);
      if (seg.type === 'static' && actual !== seg.value) {
        matched = false;
        break;
      }
      if (seg.type === 'dynamic') {
        params[seg.name] = actual;
      }
      idx += 1;
    }

    if (matched && idx === parts.length) {
      return { route, params };
    }
  }

  return null;
}

function getAllowedOrigins(env) {
  const origins = new Set();
  if (env.NEXT_PUBLIC_APP_URL) {
    try {
      origins.add(new URL(env.NEXT_PUBLIC_APP_URL).origin);
    } catch {
      // Ignore malformed optional origin
    }
  }
  if (process.env.BACKEND_CORS_ORIGINS) {
    for (const item of process.env.BACKEND_CORS_ORIGINS.split(',')) {
      const trimmed = item.trim();
      if (trimmed) origins.add(trimmed);
    }
  }
  if (env.NODE_ENV !== 'production') {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
  }
  return origins;
}

function applyCorsHeaders(req, res, allowedOrigins) {
  const origin = req.headers.origin;
  if (!origin || !allowedOrigins.has(origin)) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Turnstile-Token, X-Requested-With');
  res.setHeader('Vary', 'Origin');
}

function toWebRequest(req, port) {
  const forwardedProto = typeof req.headers['x-forwarded-proto'] === 'string'
    ? req.headers['x-forwarded-proto'].split(',')[0].trim()
    : null;
  const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string'
    ? req.headers['x-forwarded-host'].split(',')[0].trim()
    : null;
  const proto = forwardedProto || 'http';
  const host = forwardedHost || req.headers.host || `127.0.0.1:${port}`;
  const url = new URL(req.url || '/', `${proto}://${host}`);

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }

  const method = (req.method || 'GET').toUpperCase();
  const init = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = Readable.toWeb(req);
    init.duplex = 'half';
  }

  return new Request(url.toString(), init);
}

async function sendWebResponse(webRes, req, res, allowedOrigins) {
  res.statusCode = webRes.status;

  if (typeof webRes.headers.getSetCookie === 'function') {
    const cookies = webRes.headers.getSetCookie();
    if (cookies.length > 0) {
      res.setHeader('set-cookie', cookies);
    }
  }

  webRes.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie') return;
    res.setHeader(key, value);
  });

  applyCorsHeaders(req, res, allowedOrigins);

  if (!webRes.body || (req.method || '').toUpperCase() === 'HEAD') {
    await webRes.body?.cancel?.().catch(() => {});
    res.end();
    return;
  }

  const reader = webRes.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        res.write(value);
      }
    }
  } finally {
    res.end();
  }
}

async function startServer() {
  const { getEnv } = await import('@placepilot/backend/config/env');
  const { prisma } = await import('@placepilot/backend/lib/prisma');
  const env = getEnv();
  const allowedOrigins = getAllowedOrigins(env);
  const routes = await loadApiRoutes();

  const port = Number.parseInt(process.env.BACKEND_PORT || process.env.PORT || '4000', 10);
  const host = process.env.BACKEND_HOST || undefined;

  const server = createServer(async (req, res) => {
    try {
      const method = (req.method || 'GET').toUpperCase();
      if (!ALLOWED_METHODS.has(method)) {
        await sendWebResponse(
          Response.json({ success: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' } }, { status: 405 }),
          req,
          res,
          allowedOrigins
        );
        return;
      }

      if (method === 'OPTIONS') {
        res.statusCode = 204;
        applyCorsHeaders(req, res, allowedOrigins);
        res.end();
        return;
      }

      const webRequest = toWebRequest(req, port);
      const { pathname } = new URL(webRequest.url);

      if (pathname === '/' && method === 'GET') {
        await sendWebResponse(
          Response.json({
            service: '@placepilot/backend',
            status: 'ok',
            health: '/api/v1/health',
            openapi: '/api/v1/openapi.json',
            routesCount: routes.length,
          }),
          req,
          res,
          allowedOrigins
        );
        return;
      }

      const match = matchRoute(routes, pathname);
      if (!match) {
        await sendWebResponse(
          Response.json({ success: false, error: { code: 'NOT_FOUND', message: 'API route not found' } }, { status: 404 }),
          req,
          res,
          allowedOrigins
        );
        return;
      }

      const handler = match.route.module[method] || (method === 'HEAD' ? match.route.module.GET : null);
      if (typeof handler !== 'function') {
        const supported = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']
          .filter((m) => typeof match.route.module[m] === 'function')
          .join(', ');
        await sendWebResponse(
          Response.json(
            { success: false, error: { code: 'METHOD_NOT_ALLOWED', message: `Method ${method} not allowed` } },
            { status: 405, headers: supported ? { Allow: supported } : undefined }
          ),
          req,
          res,
          allowedOrigins
        );
        return;
      }

      const response = await handler(webRequest, { params: Promise.resolve(match.params) });
      await sendWebResponse(response, req, res, allowedOrigins);
    } catch (error) {
      console.error('[BACKEND_SERVER_ERROR]', error);
      if (!res.headersSent) {
        await sendWebResponse(
          Response.json(
            { success: false, error: { code: 'INTERNAL_SERVER_ERROR', message: 'Unexpected backend server error' } },
            { status: 500 }
          ),
          req,
          res,
          allowedOrigins
        );
      } else {
        res.end();
      }
    }
  });

  await new Promise((resolve) => {
    if (host) {
      server.listen(port, host, resolve);
    } else {
      server.listen(port, resolve);
    }
  });

  const displayHost = host || 'localhost';
  console.log(`[placepilot-backend] Listening on http://${displayHost}:${port} (${routes.length} API route modules loaded)`);

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[placepilot-backend] Received ${signal}, closing server...`);
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((error) => {
  console.error('[placepilot-backend] Failed to start:', error);
  process.exit(1);
});
