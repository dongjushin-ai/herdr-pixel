// 픽셀 방 렌더러: 480x270 논리 해상도, 정수 배율로 확대
// 테마 배경·캐릭터는 에셋 PNG가 있으면 그것을 쓰고, 없으면 코드로 그린 임시 그림을 쓴다.

export const W = 480;
export const H = 270;
export const FLOOR_Y = 211; // 높이의 약 78%
export const SEAT_X = [96, 192, 288, 384]; // 책상 중심 (가로 20/40/60/80%)
const CHAIR_DX = -30; // 책상 중심 기준 의자 위치

// ───────── 공통 도구 ─────────
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const R = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x | 0, y | 0, w | 0, h | 0); };

// ───────── 테마 ─────────
// 각 테마: 팔레트 + 배경 그리기(scene) + 앞쪽 장식(front, 선택)
export const THEMES = {
  office: {
    name: '오피스',
    pal: { wall: '#e8e2d6', wallDark: '#d6cfc1', floor: '#b88b5e', floorDark: '#9c7148', desk: '#c9a272', deskDark: '#a07d51', chair: '#3d4652', chairDark: '#2a313a', monitor: '#2b2f36', screen: '#9fd3f0', screenOn: '#d8f1ff' },
    scene(c, t) {
      const p = this.pal;
      R(c, p.wall, 0, 0, W, FLOOR_Y);
      R(c, p.wallDark, 0, FLOOR_Y - 26, W, 2);
      // 큰 창 3개 + 스카이라인
      for (const wx of [34, 186, 338]) {
        R(c, '#8a7a66', wx - 3, 37, 114, 104);
        const sky = ['#a9d8f2', '#bfe3f6', '#d4ecf8', '#e6f4fa'];
        sky.forEach((col, i) => R(c, col, wx, 40 + i * 24, 108, 24));
        const r = rng(wx);
        for (let x = wx; x < wx + 108; x += 9) {
          const h = 18 + Math.floor(r() * 40);
          R(c, '#9fb3c4', x, 140 - h, 8, h);
          for (let y = 140 - h + 4; y < 136; y += 6) if (r() > 0.5) R(c, '#cfe0ea', x + 2, y, 2, 2);
        }
        R(c, '#8a7a66', wx + 53, 40, 2, 98);
        R(c, '#f2ead9', wx - 5, 141, 118, 4);
      }
      R(c, '#fff6c9', 70, 50, 10, 10); // 해
      // 벽시계 (숫자 없음)
      R(c, '#5a5047', 160, 14, 14, 14); R(c, '#f7f3ea', 162, 16, 10, 10);
      R(c, '#5a5047', 166, 18, 1, 4); R(c, '#5a5047', 166, 21, 3, 1);
      // 바닥
      floor(c, p);
      // 화분
      plant(c, 18, FLOOR_Y, '#4f8a5b', '#3b6b45', '#c77d52');
      plant(c, 462, FLOOR_Y, '#4f8a5b', '#3b6b45', '#c77d52');
    },
  },

  christmas: {
    name: '크리스마스',
    pal: { wall: '#4a2f2c', wallDark: '#3a2422', floor: '#6b4a34', floorDark: '#563a28', desk: '#8a5f3c', deskDark: '#6b462a', chair: '#2e3b33', chairDark: '#1f2923', monitor: '#1f2226', screen: '#ffd9a0', screenOn: '#fff0cf' },
    scene(c, t) {
      const p = this.pal;
      R(c, p.wall, 0, 0, W, FLOOR_Y);
      R(c, '#5a3a36', 0, FLOOR_Y - 26, W, 2);
      for (const wx of [34, 186, 338]) {
        R(c, '#2c1c1a', wx - 3, 37, 114, 104);
        ['#2a2d55', '#3b3766', '#5a4677', '#7a5a82'].forEach((col, i) => R(c, col, wx, 40 + i * 24, 108, 24));
        const r = rng(wx + 7);
        for (let x = wx; x < wx + 108; x += 9) {
          const h = 16 + Math.floor(r() * 36);
          R(c, '#262344', x, 140 - h, 8, h);
          for (let y = 140 - h + 4; y < 136; y += 6) if (r() > 0.6) R(c, '#f3c46b', x + 2, y, 2, 2);
        }
        // 눈 (천천히 내림)
        const s = rng(wx * 3);
        for (let i = 0; i < 26; i++) {
          const sx = wx + Math.floor(s() * 106);
          const sy = 40 + ((Math.floor(s() * 100) + Math.floor(t / 180)) % 100);
          R(c, '#f4f1ff', sx, sy, 1, 1);
        }
        R(c, '#2c1c1a', wx + 53, 40, 2, 98);
        R(c, '#e8d8c0', wx - 5, 141, 118, 4);
      }
      // 가랜드 + 전구
      for (let x = 0; x < W; x += 4) R(c, x % 8 ? '#2f5a3a' : '#3d7049', x, 10 + ((x / 4) % 2), 4, 4);
      for (let x = 6; x < W; x += 16) {
        const on = (Math.floor(t / 600) + x / 16) % 3 !== 0;
        R(c, on ? '#ffd27a' : '#a8813f', x, 15, 2, 2);
      }
      floor(c, p);
      // 트리 (왼쪽 구석)
      const tx = 22;
      for (let i = 0; i < 6; i++) R(c, i % 2 ? '#2f6b3e' : '#3a7d4a', tx - 4 - i * 2, 150 + i * 9, 8 + i * 4, 10);
      R(c, '#6b4a34', tx - 2, 204, 4, 7);
      R(c, '#f3d27a', tx - 1, 146, 2, 3);
      const r = rng(5);
      for (let i = 0; i < 10; i++) {
        const on = (Math.floor(t / 500) + i) % 2 === 0;
        R(c, on ? ['#ffd27a', '#ff9b8a', '#bfe3ff'][i % 3] : '#5d4a2c', tx - 10 + Math.floor(r() * 20), 156 + Math.floor(r() * 44), 1, 1);
      }
      // 선물
      R(c, '#7a2f35', 36, 200, 10, 11); R(c, '#d9b36a', 40, 200, 2, 11);
      R(c, '#2f5a3a', 48, 204, 8, 7); R(c, '#d9b36a', 51, 204, 2, 7);
      plant(c, 462, FLOOR_Y, '#2f6b3e', '#24543a', '#7a2f35');
    },
  },

  night: {
    name: '야간 시티',
    pal: { wall: '#1d2433', wallDark: '#151b27', floor: '#262b35', floorDark: '#1c2028', desk: '#3a4150', deskDark: '#2b313c', chair: '#11151c', chairDark: '#0b0e13', monitor: '#0e1116', screen: '#2c8fa3', screenOn: '#6fe1f0' },
    scene(c, t) {
      const p = this.pal;
      R(c, p.wall, 0, 0, W, FLOOR_Y);
      R(c, '#252e40', 0, FLOOR_Y - 26, W, 2);
      R(c, '#0d121c', 20, 34, 440, 110);
      ['#0f1830', '#142042', '#1a2850', '#1f2f58'].forEach((col, i) => R(c, col, 23, 37 + i * 26, 434, 26));
      const r = rng(11);
      for (let x = 23; x < 457; x += 10) {
        const h = 20 + Math.floor(r() * 60);
        R(c, '#0b1020', x, 141 - h, 9, h);
        for (let y = 141 - h + 4; y < 138; y += 5) if (r() > 0.55) R(c, r() > 0.5 ? '#f2b45a' : '#5fd6e8', x + 2 + Math.floor(r() * 4), y, 1, 2);
      }
      // 비
      const s = rng(99);
      for (let i = 0; i < 60; i++) {
        const rx = 23 + Math.floor(s() * 432);
        const ry = 37 + ((Math.floor(s() * 104) + Math.floor(t / 60) * 3) % 104);
        R(c, '#4f6a8f', rx, ry, 1, 3);
      }
      for (const fx of [130, 240, 350]) R(c, '#0d121c', fx, 37, 3, 104);
      R(c, '#2b3446', 16, 144, 448, 3);
      floor(c, p);
      plant(c, 18, FLOOR_Y, '#2f5a45', '#22443a', '#3a4150');
    },
    lamp: '#f2b45a',
  },

  library: {
    name: '도서관 서재',
    pal: { wall: '#5b3b26', wallDark: '#4a2f1e', floor: '#7a5233', floorDark: '#664329', desk: '#6e4426', deskDark: '#55331b', chair: '#3f2a1c', chairDark: '#2e1e14', monitor: '#24221f', screen: '#e8d9a8', screenOn: '#fff4cc' },
    scene(c, t) {
      const p = this.pal;
      R(c, p.wall, 0, 0, W, FLOOR_Y);
      // 책장 (아치형 창 양옆)
      // 아래쪽은 나무 징두리 벽(인물이 잘 보이도록 책장은 위쪽만)
      R(c, '#4a2f1e', 0, FLOOR_Y - 70, W, 70);
      R(c, '#3a2416', 0, FLOOR_Y - 70, W, 3);
      for (let x = 12; x < W; x += 40) R(c, '#553620', x, FLOOR_Y - 60, 30, 50);
      const shelf = (x0, x1) => {
        R(c, '#3f2716', x0, 18, x1 - x0, FLOOR_Y - 92);
        const r = rng(x0 + 3);
        for (let y = 24; y < FLOOR_Y - 95; y += 26) {
          R(c, '#2c1a0f', x0 + 2, y + 20, x1 - x0 - 4, 3);
          for (let x = x0 + 3; x < x1 - 4;) {
            const bw = 3 + Math.floor(r() * 3);
            const bh = 12 + Math.floor(r() * 7);
            R(c, ['#7a2f2f', '#2f5a45', '#c9a46a', '#3d4f7a', '#8a6a3f', '#e3d6b4'][Math.floor(r() * 6)], x, y + 20 - bh, bw, bh);
            x += bw + (r() > 0.85 ? 3 : 1);
          }
        }
      };
      shelf(8, 176);
      shelf(304, 472);
      // 아치 창
      R(c, '#3f2716', 184, 26, 112, 140);
      ['#f3d9a0', '#f6e3b6', '#f9ecca', '#fbf2dc'].forEach((col, i) => R(c, col, 188, 34 + i * 32, 104, 32));
      for (let i = 0; i < 12; i++) { R(c, '#3f2716', 184 + i * 2, 26, 4, 12 - i); R(c, '#3f2716', 292 - i * 2, 26, 4, 12 - i); }
      R(c, '#3f2716', 238, 30, 3, 134); R(c, '#3f2716', 188, 96, 104, 3);
      R(c, '#d8b46a', 180, 166, 120, 4);
      floor(c, p);
      // 지구본
      R(c, '#55331b', 238, 196, 4, 15); R(c, '#4f7f8f', 233, 186, 14, 12); R(c, '#7fae7a', 236, 189, 5, 4);
    },
    lamp: '#7fbf8a',
  },

  hanok: {
    name: '한옥 서재',
    pal: { wall: '#efe6d2', wallDark: '#d8ccb2', floor: '#b48a5c', floorDark: '#9a7349', desk: '#a77b4f', deskDark: '#86603b', chair: '#6b4e33', chairDark: '#523a25', monitor: '#2e2b27', screen: '#cfe3d6', screenOn: '#eef8f0' },
    scene(c, t) {
      const p = this.pal;
      R(c, p.wall, 0, 0, W, FLOOR_Y);
      // 서까래·보
      R(c, '#6b4a2e', 0, 0, W, 10);
      for (let x = 0; x < W; x += 24) R(c, '#5a3d25', x, 0, 8, 14);
      R(c, '#7a5536', 0, 14, W, 6);
      // 기둥
      for (const x of [0, 156, 320, 472]) R(c, '#7a5536', x, 20, 8, FLOOR_Y - 20);
      // 창호 (살 무늬) + 바깥 나무
      const panel = (x0, w) => {
        R(c, '#f7f0df', x0, 36, w, 118);
        R(c, '#cfe0c8', x0 + 6, 42, w - 12, 60); // 바깥이 비치는 부분
        R(c, '#9db58f', x0 + w / 2 - 14, 54, 28, 22); R(c, '#86a07a', x0 + w / 2 - 8, 48, 16, 10);
        R(c, '#7a5a3a', x0 + w / 2 - 1, 76, 3, 26);
        for (let x = x0; x <= x0 + w; x += 12) R(c, '#8a6440', x, 36, 2, 118);
        for (let y = 36; y <= 154; y += 14) R(c, '#8a6440', x0, y, w, 2);
      };
      panel(20, 120); panel(172, 132); panel(336, 120);
      // 병풍 느낌의 낮은 선반 + 청자
      floor(c, p);
      R(c, '#86603b', 410, 186, 46, 3); R(c, '#86603b', 412, 189, 3, 22); R(c, '#86603b', 451, 189, 3, 22);
      R(c, '#9cc3b0', 420, 174, 8, 12); R(c, '#9cc3b0', 422, 171, 4, 3);
      R(c, '#b8d3c4', 436, 178, 10, 8);
    },
  },
};
export const THEME_IDS = Object.keys(THEMES);

function floor(c, p) {
  R(c, p.floor, 0, FLOOR_Y, W, H - FLOOR_Y);
  for (let x = 0; x < W; x += 32) R(c, p.floorDark, x, FLOOR_Y, 1, H - FLOOR_Y);
  R(c, p.floorDark, 0, FLOOR_Y, W, 2);
  R(c, p.floorDark, 0, FLOOR_Y + 24, W, 1);
}

function plant(c, x, y, leaf, leafDark, pot) {
  R(c, pot, x - 6, y - 12, 12, 12);
  R(c, leafDark, x - 8, y - 26, 6, 14); R(c, leaf, x - 2, y - 32, 6, 20); R(c, leafDark, x + 3, y - 24, 6, 12);
}

// 책상·의자·모니터 (테마 팔레트 사용)
function workstation(c, theme, i, lit, chair = true) {
  const p = theme.pal;
  const cx = SEAT_X[i];
  // 의자 (캐릭터 스프라이트에 의자가 포함돼 있으면 생략)
  const ch = cx + CHAIR_DX;
  if (chair) {
  R(c, p.chairDark, ch - 1, FLOOR_Y - 4, 2, 4);
  R(c, p.chairDark, ch - 7, FLOOR_Y - 2, 14, 2);
  R(c, p.chair, ch - 8, FLOOR_Y - 22, 16, 4); // 좌석
  R(c, p.chairDark, ch - 1, FLOOR_Y - 18, 2, 14);
  R(c, p.chair, ch - 10, FLOOR_Y - 44, 4, 24); // 등받이
  }
  // 책상
  R(c, p.desk, cx - 22, FLOOR_Y - 32, 50, 4);
  R(c, p.deskDark, cx - 22, FLOOR_Y - 28, 50, 1);
  R(c, p.deskDark, cx - 20, FLOOR_Y - 28, 3, 28);
  R(c, p.deskDark, cx + 23, FLOOR_Y - 28, 3, 28);
  // 모니터 (왼쪽을 향함)
  R(c, p.monitor, cx + 6, FLOOR_Y - 34, 8, 2);
  R(c, p.monitor, cx + 9, FLOOR_Y - 40, 2, 6);
  R(c, p.monitor, cx + 2, FLOOR_Y - 58, 18, 18);
  R(c, lit ? p.screenOn : p.screen, cx + 4, FLOOR_Y - 56, 14, 13);
  if (lit) R(c, p.screen, cx + 5, FLOOR_Y - 53 + ((Date.now() / 300) % 8 | 0), 8, 1);
  // 키보드
  R(c, p.monitor, cx - 10, FLOOR_Y - 34, 12, 2);
  // 테마별 탁상 조명
  if (theme.lamp) {
    R(c, '#2a2a2a', cx + 26, FLOOR_Y - 46, 1, 14);
    R(c, '#2a2a2a', cx + 21, FLOOR_Y - 47, 6, 1);
    R(c, theme.lamp, cx + 20, FLOOR_Y - 46, 5, 3);
    R(c, theme.lamp, cx + 19, FLOOR_Y - 32, 9, 1); // 책상 위 불빛
  }
}

// ───────── 캐릭터 (임시 도트) ─────────
const LOOKS = {
  claude: { top: '#c46a4a', topDark: '#9c4f35', hair: '#2b2420', skin: '#f0c9a8' },
  codex: { top: '#3f6b4c', topDark: '#2d5038', hair: '#141414', skin: '#e9c19d', glasses: true },
  gemini: { top: '#86b3e0', topDark: '#6491bf', hair: '#6b4a32', skin: '#f3d0b2' },
  grok: { top: '#3c4148', topDark: '#2a2e33', hair: '#c9ccd1', skin: '#e8c4a2' },
};
const DEFAULT_LOOK = { top: '#8d939c', topDark: '#6d727a', hair: '#3a332e', skin: '#ecc6a4' };
export const lookFor = (kind) => LOOKS[kind] ?? DEFAULT_LOOK;

// 의자 좌석 위(엉덩이 기준점)에 앉은 사람을 그린다. f = 프레임 번호
function person(c, x, y, look, status, f) {
  const L = look;
  const front = status === 'blocked';
  // 다리 (앉은 자세, 오른쪽으로)
  R(c, '#3a3f4a', x - 4, y - 4, 14, 4);
  R(c, '#3a3f4a', x + 8, y - 4, 4, 16);
  R(c, '#222', x + 8, y + 11, 6, 2);
  // 몸통
  const lean = status === 'done' ? -1 : 0;
  R(c, L.topDark, x - 5 + lean, y - 20, 10, 16);
  R(c, L.top, x - 4 + lean, y - 20, 8, 15);
  // 머리
  const hx = x - 4 + lean;
  const hy = y - 31;
  R(c, L.skin, hx, hy, 9, 9);
  R(c, L.hair, hx - 1, hy - 1, 10, 4);
  if (front) {
    R(c, L.hair, hx - 1, hy + 2, 2, 5); R(c, L.hair, hx + 8, hy + 2, 2, 5);
    R(c, '#2a2a2a', hx + 2, hy + 5, 1, 1); R(c, '#2a2a2a', hx + 6, hy + 5, 1, 1);
  } else {
    R(c, L.hair, hx - 1, hy + 2, 4, 5); // 뒷머리
    R(c, '#2a2a2a', hx + 7, hy + 4, 1, 1); // 눈 (옆모습)
    if (L.glasses) R(c, '#1a1a1a', hx + 6, hy + 3, 3, 1);
  }
  // 팔
  if (status === 'working') {
    const up = f % 2;
    R(c, L.topDark, x + 3, y - 17, 8, 3);
    R(c, L.skin, x + 11, y - 16 - up, 3, 2);
    R(c, L.top, x + 2, y - 15, 9, 3);
    R(c, L.skin, x + 11, y - 13 - (1 - up), 3, 2);
  } else if (status === 'blocked') {
    const hand = f % 2;
    R(c, L.top, x + 3, y - 30 - hand, 3, 12);
    R(c, L.skin, x + 3, y - 33 - hand, 3, 3);
    R(c, L.top, x - 2, y - 15, 6, 3);
  } else if (status === 'done') {
    const hi = f % 2;
    R(c, L.top, x - 7, y - 30 - hi, 3, 12); R(c, L.skin, x - 7, y - 33 - hi, 3, 3);
    R(c, L.top, x + 4, y - 30 - hi, 3, 12); R(c, L.skin, x + 4, y - 33 - hi, 3, 3);
  } else {
    // idle / unknown: 머그컵
    const sip = status === 'idle' && f % 4 === 3;
    R(c, L.top, x + 1, y - 15, 7, 3);
    R(c, '#f2efe8', x + 7, sip ? y - 26 : y - 18, 4, 5);
    R(c, '#c9c4b8', x + 11, sip ? y - 25 : y - 17, 1, 3);
  }
}

// 말풍선 아이콘
function bubble(c, x, y, status, t) {
  const icon = { blocked: '!', done: '✓', unknown: '?', working: '…' }[status];
  if (!icon) return;
  if (status === 'blocked' && Math.floor(t / 450) % 2) y -= 1;
  const bg = status === 'blocked' ? '#ffcf4a' : status === 'done' ? '#9be08f' : '#ffffff';
  R(c, '#1b1b1b', x - 6, y - 10, 13, 11);
  R(c, bg, x - 5, y - 9, 11, 9);
  R(c, bg, x - 1, y, 3, 2); R(c, '#1b1b1b', x - 2, y, 1, 2); R(c, '#1b1b1b', x + 2, y, 1, 2); R(c, '#1b1b1b', x - 1, y + 2, 3, 1);
  c.fillStyle = '#1b1b1b';
  if (icon === '!') { R(c, '#1b1b1b', x, y - 8, 1, 4); R(c, '#1b1b1b', x, y - 3, 1, 1); }
  else if (icon === '✓') { R(c, '#1b1b1b', x - 3, y - 5, 1, 1); R(c, '#1b1b1b', x - 2, y - 4, 1, 1); R(c, '#1b1b1b', x - 1, y - 5, 1, 1); R(c, '#1b1b1b', x, y - 6, 1, 1); R(c, '#1b1b1b', x + 1, y - 7, 1, 1); }
  else if (icon === '?') { R(c, '#1b1b1b', x - 1, y - 8, 3, 1); R(c, '#1b1b1b', x + 1, y - 7, 1, 2); R(c, '#1b1b1b', x, y - 5, 1, 1); R(c, '#1b1b1b', x, y - 3, 1, 1); }
  else { const k = Math.floor(t / 250) % 4; for (let i = 0; i < Math.min(k, 3); i++) R(c, '#1b1b1b', x - 3 + i * 3, y - 4, 1, 1); }
}

// ───────── 에셋 로더 (있으면 교체) ─────────
const cache = new Map();
function asset(src) {
  if (!cache.has(src)) {
    const img = new Image();
    const entry = { img, ok: false };
    img.onload = () => { entry.ok = true; };
    img.onerror = () => { entry.ok = false; };
    img.src = src;
    cache.set(src, entry);
  }
  const e = cache.get(src);
  return e.ok ? e.img : null;
}

const KNOWN = new Set(['claude', 'codex', 'gemini', 'grok']);
const SPRITE_STATE = { idle: 'idle', working: 'working', blocked: 'blocked', done: 'done', unknown: 'idle' };

// 테마별 배치 보정: assets/themes/<id>.json
//   {"chairs": [[x, y], ×4], "crop": [위, 아래]}
//   chairs = 의자 바닥 접점(그림 속 책상 위치에 맞춤), crop = 화면에 보여 줄 세로 범위(빈 위·아래 띠 잘라 내기)
// 없으면 기본 배치·전체 높이.
const DEFAULT_LAYOUT = { chairs: SEAT_X.map((x) => [x + CHAIR_DX, FLOOR_Y]), crop: [0, H] };
const layouts = new Map();
const inRange = (n, max) => Number.isFinite(n) && n >= 0 && n <= max;
function layoutFor(themeId) {
  if (!layouts.has(themeId)) {
    layouts.set(themeId, DEFAULT_LAYOUT);
    fetch(`assets/themes/${themeId}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const chairsOk = Array.isArray(j?.chairs) && j.chairs.length === 4 && j.chairs.every(
          (p) => Array.isArray(p) && p.length === 2 && inRange(p[0], W) && inRange(p[1], H),
        );
        const crop = Array.isArray(j?.crop) && j.crop.length === 2 && inRange(j.crop[0], H) && inRange(j.crop[1], H)
          && j.crop[1] - j.crop[0] >= 100 ? j.crop : DEFAULT_LAYOUT.crop;
        if (chairsOk) layouts.set(themeId, { chairs: j.chairs, crop });
      })
      .catch(() => {});
  }
  return layouts.get(themeId);
}

// ───────── 방 하나 그리기 ─────────
// seats: [{kind, status, ...}] 4칸, null은 빈자리
export function drawRoom(c, themeId, seats, t, reduced) {
  const theme = THEMES[themeId] ?? THEMES.office;
  const bg = asset(`assets/themes/${themeId}.png`);
  const { chairs, crop } = bg ? layoutFor(themeId) : DEFAULT_LAYOUT;
  const viewH = crop[1] - crop[0];
  if (c.canvas.height !== viewH) c.canvas.height = viewH; // 크기를 바꾸면 상태가 초기화되므로 바뀔 때만
  c.imageSmoothingEnabled = false;
  c.save();
  c.translate(0, -crop[0]);
  if (bg) c.drawImage(bg, 0, 0, W, H);
  else theme.scene(c, reduced ? 0 : t);

  const frame = reduced ? 0 : Math.floor(t / 180);
  seats.forEach((seat, i) => {
    const lit = seat && (seat.status === 'working' || seat.status === 'blocked');
    const sprite = seat && asset(`assets/characters/${KNOWN.has(seat.kind) ? seat.kind : 'codex'}_${SPRITE_STATE[seat.status]}.png`);
    if (!bg) workstation(c, theme, i, lit, !sprite);
    if (!seat) return;
    const [ax, ay] = chairs[i];
    let headY = ay - 62;
    if (sprite) {
      // 프레임은 가로로 이어 붙인 정사각형, 아래 가운데 = 의자 바닥 접점. 원래 크기 그대로(1:1) 그린다
      const n = Math.max(1, Math.round(sprite.width / sprite.height));
      const fw = sprite.width / n;
      c.save();
      if (!KNOWN.has(seat.kind)) c.filter = 'grayscale(1) brightness(1.05)'; // 그림이 없는 에이전트는 회색 대역
      c.drawImage(sprite, (frame % n) * fw, 0, fw, sprite.height, Math.round(ax - fw / 2), ay - sprite.height, fw, sprite.height);
      c.restore();
      headY = ay - 98;
    } else {
      if (bg) R(c, '#00000033', ax - 9, ay - 1, 18, 2); // 에셋 배경 위 임시 캐릭터 그림자
      person(c, ax, ay - 22, lookFor(seat.kind), seat.status, frame);
    }
    if (sprite) {
      // 큰 캐릭터에 맞춰 말풍선도 2배로
      c.save();
      c.translate(ax + 4, headY);
      c.scale(2, 2);
      bubble(c, 0, 0, seat.status, reduced ? 0 : t);
      c.restore();
    } else {
      bubble(c, ax + 2, headY, seat.status, reduced ? 0 : t);
    }
  });
  c.restore();
}

// 클릭 판정용 좌석 영역 (화면 좌표 = 잘라 낸 뒤 기준)
export function seatRect(themeId, i) {
  const { chairs, crop } = asset(`assets/themes/${themeId}.png`) ? layoutFor(themeId) : DEFAULT_LAYOUT;
  const [ax, ay] = chairs[i];
  return { x: ax - 30, y: ay - 100 - crop[0], w: 70, h: 100 };
}
