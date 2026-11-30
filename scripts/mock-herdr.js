// 개발용 가짜 herdr 서버: herdr 없이 화면을 확인할 때 사용
// 사용: node scripts/mock-herdr.js [소켓경로]  →  node src/server.js --socket <같은 경로>
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sockPath = process.argv[2] || path.join(os.tmpdir(), 'herdr-pixel-mock.sock');
if (process.platform !== 'win32' && fs.existsSync(sockPath)) fs.unlinkSync(sockPath);
const listenPath = process.platform === 'win32' ? `\\\\.\\pipe\\${sockPath}` : sockPath;

const STATUSES = ['working', 'blocked', 'done', 'idle'];
const spaces = [
  ['late', ['claude', 'codex']],
  ['세금제로', ['codex', 'gemini', 'grok']],
  ['herdr-pixel', ['claude', 'gemini', 'codex', 'grok', 'claude']],
  ['약관가드', ['grok']],
  ['duck-library', ['claude', 'gemini']],
];
const fixed = process.env.MOCK_FIXED === '1'; // 스크린샷용: 상태 고정

function snapshot() {
  const tick = fixed ? 0 : Math.floor(Date.now() / 3000);
  const workspaces = [];
  const agents = [];
  spaces.forEach(([label, kinds], wi) => {
    const id = `w${wi + 1}`;
    let rollup = 'idle';
    kinds.forEach((kind, pi) => {
      const st = STATUSES[(wi + pi + tick) % STATUSES.length];
      if (st === 'blocked') rollup = 'blocked';
      agents.push({
        terminal_id: `t${wi}${pi}`, agent: kind, display_agent: kind, agent_status: st,
        workspace_id: id, tab_id: `${id}:t1`, pane_id: `${id}:p${pi + 1}`, focused: wi === 0 && pi === 0,
        terminal_title_stripped: `${label} 작업 ${pi + 1}`,
      });
    });
    workspaces.push({ workspace_id: id, number: wi + 1, label, focused: wi === 0, pane_count: kinds.length, tab_count: 1, active_tab_id: `${id}:t1`, agent_status: rollup });
  });
  return { version: 'mock', protocol: 1, workspaces, tabs: [], panes: [], layouts: [], agents };
}

net.createServer((sock) => {
  let buf = '';
  sock.setEncoding('utf8');
  sock.on('error', () => {});
  sock.on('data', (chunk) => {
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      let req;
      try { req = JSON.parse(buf.slice(0, nl)); } catch { req = { id: '' }; }
      buf = buf.slice(nl + 1);
      let reply;
      if (req.method === 'session.snapshot') reply = { result: { type: 'session_snapshot', snapshot: snapshot() } };
      else if (req.method === 'agent.focus') { console.log('focus →', req.params?.target); reply = { result: { type: 'ok' } }; }
      else reply = { error: { code: 'unsupported', message: `mock: ${req.method}` } };
      sock.write(JSON.stringify({ id: req.id, ...reply }) + '\n');
    }
  });
}).listen(listenPath, () => console.log(`mock herdr: ${sockPath}`));
