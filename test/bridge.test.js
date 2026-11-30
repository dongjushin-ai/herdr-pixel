import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { HerdrClient, resolveSocketPath, connectTarget, toView } from '../src/herdr-client.js';
import { createBridge, createServer } from '../src/server.js';

// herdr 서버 흉내: 줄 단위 JSON 요청에 응답한다
function mockHerdr(handler) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hp-'));
  const sockPath = path.join(dir, 'herdr.sock');
  const calls = [];
  const server = net.createServer((sock) => {
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('data', (chunk) => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const req = JSON.parse(buf.slice(0, nl));
        buf = buf.slice(nl + 1);
        calls.push(req);
        const reply = handler(req);
        if (reply !== undefined) sock.write(JSON.stringify({ id: req.id, ...reply }) + '\n');
      }
    });
  });
  return new Promise((resolve) => server.listen(sockPath, () => resolve({ server, sockPath, calls, dir })));
}

const SNAPSHOT = {
  version: '0.9.5', protocol: 1,
  workspaces: [{ workspace_id: 'w1', number: 1, label: 'late', focused: true, pane_count: 2, tab_count: 1, active_tab_id: 'w1:t1', agent_status: 'blocked' }],
  tabs: [], panes: [], layouts: [],
  agents: [
    { terminal_id: 't1', agent: 'claude', display_agent: 'claude', agent_status: 'blocked', workspace_id: 'w1', tab_id: 'w1:t1', pane_id: 'w1:p1', focused: true, terminal_title_stripped: 'fix bug' },
    { terminal_id: 't2', agent: 'codex', agent_status: 'bogus', workspace_id: 'w1', tab_id: 'w1:t1', pane_id: 'w1:p2', focused: false },
  ],
};

test('소켓 경로: 플랫폼·세션·환경변수 우선순위', () => {
  assert.equal(
    resolveSocketPath({ platform: 'win32', env: { APPDATA: 'C:\\Users\\a\\AppData\\Roaming' } }),
    'C:\\Users\\a\\AppData\\Roaming\\herdr\\herdr.sock',
  );
  assert.equal(
    resolveSocketPath({ platform: 'win32', session: 'late', env: { APPDATA: 'C:\\R' } }),
    'C:\\R\\herdr\\sessions\\late\\herdr.sock',
  );
  assert.equal(resolveSocketPath({ platform: 'linux', env: { XDG_CONFIG_HOME: '/c' } }), '/c/herdr/herdr.sock');
  assert.equal(resolveSocketPath({ platform: 'linux', env: { HERDR_SOCKET_PATH: '/x.sock', HERDR_SESSION: 'a' } }), '/x.sock');
  assert.equal(resolveSocketPath({ platform: 'linux', env: { HERDR_SESSION: 'a', XDG_CONFIG_HOME: '/c' } }), '/c/herdr/sessions/a/herdr.sock');
  assert.throws(() => resolveSocketPath({ platform: 'linux', session: '../evil', env: {} }));
});

test('Windows named pipe 이름은 herdr와 같은 형식', () => {
  assert.equal(connectTarget('C:\\R\\herdr\\herdr.sock', 'win32'), '\\\\.\\pipe\\C:\\R\\herdr\\herdr.sock');
  assert.equal(connectTarget('/a/herdr.sock', 'linux'), '/a/herdr.sock');
});

test('toView: 필요한 값만 추리고 이상한 상태값은 unknown 처리', () => {
  const v = toView(SNAPSHOT);
  assert.equal(v.workspaces[0].label, 'late');
  assert.equal(v.agents[0].status, 'blocked');
  assert.equal(v.agents[0].title, 'fix bug');
  assert.equal(v.agents[1].status, 'unknown');
  assert.equal(v.agents[1].label, 'codex');
  assert.deepEqual(toView(null), { version: undefined, workspaces: [], agents: [] });
});

test('클라이언트: 요청/응답 짝짓기와 오류 전달', async () => {
  const m = await mockHerdr((req) => req.method === 'ping'
    ? { result: { type: 'pong' } }
    : { error: { code: 'not_found', message: 'nope' } });
  const c = new HerdrClient({ socketPath: m.sockPath, platform: 'linux' });
  assert.deepEqual(await c.request('ping'), { type: 'pong' });
  await assert.rejects(c.request('agent.focus', { target: 'x' }), (e) => e.code === 'not_found');
  c.close();
  m.server.close();
});

test('클라이언트: 응답이 없으면 시간 초과', async () => {
  const m = await mockHerdr(() => undefined);
  const c = new HerdrClient({ socketPath: m.sockPath, platform: 'linux', timeoutMs: 100 });
  await assert.rejects(c.request('ping'), /시간 초과/);
  c.close();
  m.server.close();
});

test('클라이언트: herdr가 꺼져 있으면 연결 실패', async () => {
  const c = new HerdrClient({ socketPath: path.join(os.tmpdir(), 'no-such-herdr.sock'), platform: 'linux' });
  await assert.rejects(c.request('ping'));
});

async function startStack(handler) {
  const m = await mockHerdr(handler);
  const bridge = createBridge({ socketPath: m.sockPath, platform: 'linux', pollMs: 50 });
  const server = createServer({ bridge });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  bridge.start();
  const base = `http://127.0.0.1:${server.address().port}`;
  const stop = () => { bridge.stop(); server.close(); m.server.close(); };
  return { m, bridge, server, base, stop };
}

const snapHandler = (req) => {
  if (req.method === 'session.snapshot') return { result: { type: 'session_snapshot', snapshot: SNAPSHOT } };
  if (req.method === 'agent.focus') return { result: { type: 'ok' } };
  return { error: { code: 'unknown', message: 'x' } };
};

test('브리지: SSE로 상태 전송', async () => {
  const s = await startStack(snapHandler);
  await new Promise((r) => setTimeout(r, 150));
  const ctrl = new AbortController();
  const res = await fetch(`${s.base}/events`, { signal: ctrl.signal });
  assert.equal(res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
  const reader = res.body.getReader();
  const { value } = await reader.read();
  const msg = JSON.parse(new TextDecoder().decode(value).replace(/^data: /, ''));
  assert.equal(msg.online, true);
  assert.equal(msg.view.agents.length, 2);
  ctrl.abort();
  s.stop();
});

test('브리지: 포커스 API 검증 (헤더·paneId·Host)', async () => {
  const s = await startStack(snapHandler);
  const post = (body, headers = { 'x-herdr-pixel': '1' }) =>
    fetch(`${s.base}/api/focus`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

  assert.equal((await post(JSON.stringify({ paneId: 'w1:p1' }))).status, 200);
  assert.deepEqual(s.m.calls.find((c) => c.method === 'agent.focus').params, { target: 'w1:p1' });
  assert.equal((await post(JSON.stringify({ paneId: 'w1:p1' }), {})).status, 403);
  assert.equal((await post(JSON.stringify({ paneId: 'bad id;rm' }))).status, 400);
  assert.equal((await post('{nope')).status, 400);
  assert.equal((await post('x'.repeat(5000))).status, 413);
  assert.equal((await fetch(`${s.base}/api/focus`)).status, 405);

  // 다른 Host 헤더(DNS 리바인딩)는 거부
  const http = await import('node:http');
  const status = await new Promise((resolve) => {
    http.get(`${s.base}/`, { headers: { host: 'evil.example:80' } }, (r) => { r.resume(); resolve(r.statusCode); });
  });
  assert.equal(status, 403);
  s.stop();
});

test('브리지: 정적 파일과 경로 탈출 차단', async () => {
  const s = await startStack(snapHandler);
  const index = await fetch(`${s.base}/`);
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal((await fetch(`${s.base}/..%2Fpackage.json`)).status, 404);
  assert.equal((await fetch(`${s.base}/%2e%2e/src/server.js`)).status, 404);
  s.stop();
});

test('브리지: herdr가 꺼져 있으면 offline 상태', async () => {
  const bridge = createBridge({ socketPath: path.join(os.tmpdir(), 'nope.sock'), platform: 'linux', pollMs: 30 });
  bridge.start();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(bridge.state.online, false);
  assert.ok(bridge.state.error);
  bridge.stop();
});
