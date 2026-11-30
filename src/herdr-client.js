// herdr 소켓 API 클라이언트 (Node 표준 라이브러리만 사용)
// 프로토콜: 줄 단위 JSON. Unix는 도메인 소켓, Windows는 `\\.\pipe\` + 소켓 경로 형태의 named pipe.
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const SESSION_NAME_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** herdr 문서의 해석 순서: --session → HERDR_SOCKET_PATH → HERDR_SESSION → 기본 소켓 */
export function resolveSocketPath({ session, env = process.env, platform = process.platform } = {}) {
  const name = session ?? (env.HERDR_SOCKET_PATH ? undefined : env.HERDR_SESSION);
  if (!session && env.HERDR_SOCKET_PATH) return env.HERDR_SOCKET_PATH;
  if (name !== undefined && !SESSION_NAME_RE.test(name)) {
    throw new Error(`잘못된 세션 이름: ${name}`);
  }
  const base = platform === 'win32'
    ? path.win32.join(env.APPDATA || path.win32.join(os.homedir(), 'AppData', 'Roaming'), 'herdr')
    : path.posix.join(env.XDG_CONFIG_HOME || path.posix.join(os.homedir(), '.config'), 'herdr');
  const join = platform === 'win32' ? path.win32.join : path.posix.join;
  return name ? join(base, 'sessions', name, 'herdr.sock') : join(base, 'herdr.sock');
}

/** Windows는 herdr와 같은 방식으로 named pipe 이름을 만든다 (src/platform/windows.rs 참고) */
export function connectTarget(socketPath, platform = process.platform) {
  return platform === 'win32' ? `\\\\.\\pipe\\${socketPath}` : socketPath;
}

/** 연결 하나를 유지하며 요청/응답을 id로 짝짓는다. */
export class HerdrClient {
  constructor({ socketPath, platform = process.platform, timeoutMs = 3000 } = {}) {
    this.target = connectTarget(socketPath, platform);
    this.timeoutMs = timeoutMs;
    this.sock = null;
    this.pending = new Map();
    this.buf = '';
    this.seq = 0;
  }

  connect() {
    if (this.sock) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const sock = net.connect(this.target);
      sock.setEncoding('utf8');
      const onError = (err) => { sock.destroy(); reject(err); };
      sock.once('error', onError);
      sock.once('connect', () => {
        sock.off('error', onError);
        this.sock = sock;
        sock.on('data', (chunk) => this.#onData(chunk));
        sock.on('error', () => {}); // close 핸들러에서 정리
        sock.on('close', () => this.#fail(new Error('herdr 연결이 끊겼습니다')));
        resolve();
      });
    });
  }

  #onData(chunk) {
    this.buf += chunk;
    if (this.buf.length > 32 * 1024 * 1024) { // 비정상적으로 큰 응답 방어
      this.sock?.destroy();
      return;
    }
    let nl;
    while ((nl = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, nl).trim();
      this.buf = this.buf.slice(nl + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      const p = this.pending.get(msg.id);
      if (!p) continue;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) {
        const e = new Error(msg.error.message || 'herdr 오류');
        e.code = msg.error.code;
        p.reject(e);
      } else {
        p.resolve(msg.result);
      }
    }
  }

  #fail(err) {
    this.sock = null;
    this.buf = '';
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(err); }
    this.pending.clear();
  }

  async request(method, params = {}) {
    await this.connect();
    const id = `herdr-pixel:${++this.seq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`herdr 응답 시간 초과: ${method}`));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.sock.write(JSON.stringify({ id, method, params }) + '\n');
    });
  }

  close() {
    this.sock?.destroy();
    this.#fail(new Error('closed'));
  }
}

const STATUSES = new Set(['idle', 'working', 'blocked', 'done', 'unknown']);
const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const status = (v) => (STATUSES.has(v) ? v : 'unknown');

/** session.snapshot 결과에서 화면에 필요한 값만 추려 낸다 (터미널 내용 등은 보내지 않음). */
export function toView(snapshot) {
  const s = snapshot ?? {};
  return {
    version: str(s.version, 40),
    workspaces: (Array.isArray(s.workspaces) ? s.workspaces : []).map((w) => ({
      id: str(w.workspace_id, 80),
      number: Number.isInteger(w.number) ? w.number : 0,
      label: str(w.label, 80) ?? '',
      focused: w.focused === true,
      status: status(w.agent_status),
    })).filter((w) => w.id),
    agents: (Array.isArray(s.agents) ? s.agents : []).map((a) => ({
      paneId: str(a.pane_id, 80),
      workspaceId: str(a.workspace_id, 80),
      tabId: str(a.tab_id, 80),
      kind: str(a.agent, 40) ?? 'unknown',
      label: str(a.display_agent, 60) ?? str(a.agent, 40) ?? 'agent',
      name: str(a.name, 40),
      title: str(a.terminal_title_stripped ?? a.title, 120),
      status: status(a.agent_status),
      focused: a.focused === true,
    })).filter((a) => a.paneId && a.workspaceId),
  };
}
