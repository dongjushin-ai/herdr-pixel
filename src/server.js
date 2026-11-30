// herdr 상태를 브라우저로 실시간 전달하는 로컬 브리지 서버
// - 127.0.0.1에만 바인딩
// - GET /events : SSE로 상태 스냅샷 전송 (바뀔 때만)
// - POST /api/focus : 해당 에이전트 창으로 herdr 포커스 이동
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HerdrClient, resolveSocketPath, toView } from './herdr-client.js';

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
const PANE_ID_RE = /^[A-Za-z0-9:_-]{1,80}$/;
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
};

export function createBridge({ socketPath, client, pollMs = 800, platform } = {}) {
  const herdr = client ?? new HerdrClient({ socketPath, platform });
  const subscribers = new Set();
  let state = { online: false, error: null, view: { workspaces: [], agents: [] } };
  let lastJson = '';
  let timer = null;
  let failures = 0;

  const broadcast = () => {
    const json = JSON.stringify(state);
    if (json === lastJson) return;
    lastJson = json;
    for (const res of subscribers) res.write(`data: ${json}\n\n`);
  };

  const tick = async () => {
    try {
      const result = await herdr.request('session.snapshot');
      state = { online: true, error: null, view: toView(result?.snapshot) };
      failures = 0;
    } catch (err) {
      failures += 1;
      state = { online: false, error: String(err.message || err).slice(0, 200), view: state.view };
    }
    broadcast();
    const delay = failures ? Math.min(5000, pollMs * 2 ** Math.min(failures, 3)) : pollMs;
    timer = setTimeout(tick, delay);
  };

  return {
    start() { if (!timer) tick(); },
    stop() { clearTimeout(timer); timer = null; herdr.close?.(); for (const r of subscribers) r.end(); },
    get state() { return state; },
    subscribe(res) {
      subscribers.add(res);
      res.write(`data: ${JSON.stringify(state)}\n\n`);
      return () => subscribers.delete(res);
    },
    focus(paneId) { return herdr.request('agent.focus', { target: paneId }); },
  };
}

function allowedHost(req, port) {
  const host = req.headers.host || '';
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

async function readJson(req, limit = 4096) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) throw Object.assign(new Error('too large'), { status: 413 });
  }
  try { return JSON.parse(body); } catch { throw Object.assign(new Error('bad json'), { status: 400 }); }
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

export function createServer({ bridge }) {
  const server = http.createServer(async (req, res) => {
    // DNS 리바인딩 방어: 로컬 호스트 이름으로 온 요청만 받는다
    if (!allowedHost(req, server.address()?.port)) return send(res, 403, { error: 'forbidden host' });
    const url = new URL(req.url, `http://${req.headers.host}`);

    try {
      if (req.method === 'GET' && url.pathname === '/events') {
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          Connection: 'keep-alive',
        });
        const unsubscribe = bridge.subscribe(res);
        const ping = setInterval(() => res.write(': ping\n\n'), 15000);
        req.on('close', () => { clearInterval(ping); unsubscribe(); });
        return;
      }

      if (url.pathname === '/api/focus') {
        if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' });
        // 다른 사이트에서 보낸 요청 차단: 사용자 지정 헤더는 CORS 사전 요청을 강제한다(허용 안 함)
        if (req.headers['x-herdr-pixel'] !== '1') return send(res, 403, { error: 'missing header' });
        const { paneId } = await readJson(req);
        if (typeof paneId !== 'string' || !PANE_ID_RE.test(paneId)) return send(res, 400, { error: 'invalid paneId' });
        try {
          await bridge.focus(paneId);
          return send(res, 200, { ok: true });
        } catch (err) {
          return send(res, 502, { error: String(err.message || err).slice(0, 200) });
        }
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method not allowed' });
      const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
      const file = path.resolve(PUBLIC_DIR, rel);
      if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 404, { error: 'not found' });
      const type = MIME[path.extname(file).toLowerCase()];
      if (!type) return send(res, 404, { error: 'not found' });
      const data = await fs.readFile(file);
      return send(res, 200, data, type);
    } catch (err) {
      if (err.code === 'ENOENT' || err.code === 'EISDIR') return send(res, 404, { error: 'not found' });
      return send(res, err.status || 500, { error: err.status ? err.message : 'internal error' });
    }
  });
  return server;
}

function parseArgs(argv) {
  const out = { port: 4417 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--port') out.port = Number(argv[++i]);
    else if (a === '--session') out.session = argv[++i];
    else if (a === '--socket') out.socketPath = argv[++i];
    else if (a === '-h' || a === '--help') out.help = true;
    else throw new Error(`알 수 없는 옵션: ${a}`);
  }
  if (!Number.isInteger(out.port) || out.port < 1 || out.port > 65535) throw new Error('--port 값이 잘못됐습니다');
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  if (args.help) {
    console.log('사용법: node src/server.js [--port 4417] [--session 이름] [--socket 소켓경로]');
    process.exit(0);
  }
  const socketPath = args.socketPath ?? resolveSocketPath({ session: args.session });
  const bridge = createBridge({ socketPath });
  const server = createServer({ bridge });
  server.listen(args.port, '127.0.0.1', () => {
    console.log(`herdr-pixel: http://127.0.0.1:${args.port}`);
    console.log(`herdr 소켓: ${socketPath}`);
    bridge.start();
  });
  const shutdown = () => { bridge.stop(); server.close(() => process.exit(0)); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
