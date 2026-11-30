import { W, H, THEMES, THEME_IDS, drawRoom, seatRect } from './render.js';

const STATUS_KO = { working: '작업 중', blocked: '입력 대기', done: '완료', idle: '대기', unknown: '알 수 없음' };
const PRIORITY = { blocked: 0, working: 1, done: 2, unknown: 3, idle: 4 };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const $rooms = document.getElementById('rooms');
const $conn = document.getElementById('conn');
const $live = document.getElementById('live');
const $tip = document.getElementById('tip');
let view = { workspaces: [], agents: [] };
const roomEls = new Map(); // workspaceId → {el, canvas, ctx, seats}

// ───────── 테마 저장 (브라우저별 편의 기능) ─────────
const themeKey = (ws) => `herdr-pixel.theme.${ws.label || ws.id}`;
function getTheme(ws) {
  try { const v = localStorage.getItem(themeKey(ws)); if (THEME_IDS.includes(v)) return v; } catch {}
  return THEME_IDS[Math.max(0, ws.number - 1) % THEME_IDS.length]; // 저장된 값이 없으면 방마다 다른 테마
}
function setTheme(ws, id) {
  try { localStorage.setItem(themeKey(ws), id); } catch {}
}

// ───────── 좌석 배정: 4자리, 넘치면 상태가 급한 순으로 ─────────
function seatsFor(agents) {
  const sorted = [...agents].sort((a, b) => a.paneId.localeCompare(b.paneId, undefined, { numeric: true }));
  let shown = sorted;
  if (sorted.length > 4) {
    shown = [...sorted].sort((a, b) => PRIORITY[a.status] - PRIORITY[b.status]).slice(0, 4);
    shown.sort((a, b) => a.paneId.localeCompare(b.paneId, undefined, { numeric: true }));
  }
  const seats = [null, null, null, null];
  shown.forEach((a, i) => { seats[i] = a; });
  return { seats, hidden: sorted.length - shown.length };
}

// ───────── 방 카드 DOM ─────────
function buildRoom(ws) {
  const el = document.createElement('section');
  el.className = 'room';
  el.innerHTML = `
    <header class="room-head">
      <h2><span class="num"></span><span class="label"></span></h2>
      <label class="theme-pick"><span class="sr">테마</span><select></select></label>
    </header>
    <div class="stage"><canvas width="${W}" height="${H}" role="img"></canvas><span class="more" hidden></span></div>
    <ul class="chips"></ul>`;
  const select = el.querySelector('select');
  for (const id of THEME_IDS) select.add(new Option(THEMES[id].name, id));
  select.addEventListener('change', () => { setTheme(ws, select.value); });
  const canvas = el.querySelector('canvas');
  const room = { el, canvas, ctx: canvas.getContext('2d'), seats: [], ws, select };
  canvas.addEventListener('click', (e) => {
    const i = hitSeat(canvas, e, room.select.value);
    if (i >= 0 && room.seats[i]) focusAgent(room.seats[i]);
  });
  canvas.addEventListener('mousemove', (e) => {
    const i = hitSeat(canvas, e, room.select.value);
    const a = i >= 0 ? room.seats[i] : null;
    canvas.style.cursor = a ? 'pointer' : 'default';
    if (!a) { $tip.hidden = true; return; }
    $tip.textContent = `${a.name || a.label} · ${STATUS_KO[a.status]}${a.title ? ` — ${a.title}` : ''}`;
    $tip.hidden = false;
    $tip.style.left = `${e.clientX + 14}px`;
    $tip.style.top = `${e.clientY + 14}px`;
  });
  canvas.addEventListener('mouseleave', () => { $tip.hidden = true; });
  return room;
}

function hitSeat(canvas, e, themeId) {
  const r = canvas.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * W;
  const y = ((e.clientY - r.top) / r.height) * canvas.height;
  for (let i = 0; i < 4; i++) {
    const s = seatRect(themeId, i);
    if (x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) return i;
  }
  return -1;
}

async function focusAgent(a) {
  try {
    const res = await fetch('/api/focus', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-herdr-pixel': '1' },
      body: JSON.stringify({ paneId: a.paneId }),
    });
    if (!res.ok) throw new Error((await res.json()).error || res.status);
    announce(`${a.name || a.label} 창으로 이동했습니다`);
  } catch (err) {
    announce(`이동 실패: ${err.message}`);
  }
}

function announce(msg) { $live.textContent = msg; }

// ───────── 상태 반영 ─────────
function update() {
  const byWs = new Map(view.workspaces.map((w) => [w.id, []]));
  for (const a of view.agents) byWs.get(a.workspaceId)?.push(a);

  for (const [id, room] of roomEls) {
    if (!byWs.has(id)) { room.el.remove(); roomEls.delete(id); }
  }
  const sorted = [...view.workspaces].sort((a, b) => a.number - b.number);
  sorted.forEach((ws, idx) => {
    let room = roomEls.get(ws.id);
    if (!room) { room = buildRoom(ws); roomEls.set(ws.id, room); }
    room.ws = ws;
    if ($rooms.children[idx] !== room.el) $rooms.insertBefore(room.el, $rooms.children[idx] ?? null);
    room.select.value = getTheme(ws);

    const agents = byWs.get(ws.id) ?? [];
    const { seats, hidden } = seatsFor(agents);
    room.seats = seats;
    room.el.querySelector('.num').textContent = `${ws.number}`;
    room.el.querySelector('.label').textContent = ws.label || ws.id;
    room.el.classList.toggle('focused', ws.focused);
    room.el.classList.toggle('alert', agents.some((a) => a.status === 'blocked'));
    const more = room.el.querySelector('.more');
    more.hidden = hidden === 0;
    more.textContent = `+${hidden}`;
    room.canvas.setAttribute('aria-label', `${ws.label || ws.id} 방: 에이전트 ${agents.length}명`);

    const chips = room.el.querySelector('.chips');
    chips.replaceChildren(...(agents.length ? agents : [null]).map((a) => {
      const li = document.createElement('li');
      if (!a) { li.className = 'empty'; li.textContent = '에이전트 없음'; return li; }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `chip s-${a.status}`;
      b.title = a.title || '';
      b.innerHTML = '<i></i><span class="n"></span><span class="s"></span>';
      b.querySelector('.n').textContent = a.name || a.label;
      b.querySelector('.s').textContent = STATUS_KO[a.status];
      b.addEventListener('click', () => focusAgent(a));
      li.append(b);
      return li;
    }));
  });

  document.getElementById('empty').hidden = view.workspaces.length > 0;
  const waiting = view.agents.filter((a) => a.status === 'blocked').length;
  document.title = waiting ? `(${waiting}) 입력 대기 · herdr-pixel` : 'herdr-pixel';
}

// ───────── 연결 (SSE, 자동 재연결) ─────────
let lastBlocked = new Set();
function connect() {
  const es = new EventSource('/events');
  es.onmessage = (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    $conn.dataset.state = msg.online ? 'on' : 'off';
    $conn.textContent = msg.online ? `herdr 연결됨${msg.view.version ? ` · v${msg.view.version}` : ''}` : 'herdr 연결 안 됨 — herdr가 실행 중인지 확인하세요';
    view = msg.view;
    const blocked = new Set(view.agents.filter((a) => a.status === 'blocked').map((a) => a.paneId));
    const fresh = [...blocked].filter((id) => !lastBlocked.has(id));
    if (fresh.length) {
      const names = view.agents.filter((a) => fresh.includes(a.paneId)).map((a) => a.name || a.label);
      announce(`입력 대기: ${names.join(', ')}`);
    }
    lastBlocked = blocked;
    update();
  };
  es.onerror = () => {
    $conn.dataset.state = 'off';
    $conn.textContent = '대시보드 서버 연결 끊김 — 다시 연결하는 중';
  };
}

// ───────── 그리기 루프 (8fps, 탭이 숨으면 멈춤) ─────────
let lastDraw = 0;
function loop(t) {
  if (!document.hidden && t - lastDraw > 120) {
    lastDraw = t;
    for (const room of roomEls.values()) {
      drawRoom(room.ctx, room.select.value, room.seats, t, reducedMotion.matches);
    }
  }
  requestAnimationFrame(loop);
}

connect();
requestAnimationFrame(loop);
