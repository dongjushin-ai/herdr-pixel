# herdr 도트 대시보드 — 에셋 제작 프롬프트 v1

## 0. 맡기기 전에 꼭 지킬 것 (모든 그림 공통)
- **배경과 캐릭터는 따로 만듭니다.** 배경에는 사람과 의자를 그리지 않고(책상 왼쪽은 빈 공간), 캐릭터는 의자째로 단색 배경 위에 그립니다. 의자가 양쪽에 다 있으면 겹쳐 보이기 때문입니다.
- **같은 대화(세션)에서 테마 5개를 이어서 만들면** 화풍이 통일됩니다. 첫 장이 마음에 들면 "same style as before"로 이어 가세요.
- 결과물 비율이 틀려도 괜찮습니다. 받은 그림은 제가 **픽셀 격자 맞추기 → 색 수 줄이기 → 위치 보정** 후처리를 해서 씁니다. 원본 그대로 주세요.
- 마음에 안 들면 같은 프롬프트로 3~4장 뽑아서 제일 나은 걸 고르세요.

### 공통 스타일 블록 (모든 프롬프트 앞에 붙이기)
```
High-quality 2D pixel art, crisp hard-edged pixels, no anti-aliasing, no blur, no gradients, minimal dithering with clean color clusters, limited palette of about 24-32 colors, soft directional lighting, colored dark outlines (not pure black), calm and professional mood suitable for a workplace dashboard, tasteful and understated decoration, not cartoonish or childish. No text, no letters, no numbers, no logos, no brand marks, no watermark, no UI elements.
```

---

## 1. 배경 (테마 5종)

### 배경 공통 구도 블록 (공통 스타일 블록 뒤에 붙이기)
```
Side-view cutaway interior of a single room, flat 2D orthographic view (like a side-scrolling game), 16:9 landscape. The floor line sits at about 78% of the image height. Along the floor there are exactly four identical empty workstations, evenly spaced, centered at about 20%, 40%, 60% and 80% of the image width. Each workstation is a simple desk with one monitor and a keyboard. Do NOT draw any chairs: leave a clear empty floor space about one desk-width wide on the left side of every desk (a seated person will be placed there later). No people, no characters, no animals. Keep the top 12% of the image calm and uncluttered. Decorations stay behind and between the desks and never fill the empty space to the left of each desk.
```

### 1-1. 오피스 (기본, 낮)
```
Theme: modern Seoul office in the daytime. Large windows on the back wall showing a soft city skyline with gentle morning sunlight. Light oak desks, white walls, a few potted plants, a slim bookshelf, a wall clock with no numbers, warm neutral tones with a sky-blue accent.
```

### 1-2. 크리스마스 (저녁)
```
Theme: the same kind of modern office on a quiet Christmas evening. Windows show light snowfall over a city at dusk. A small, elegant Christmas tree in one corner with warm white lights, a thin pine garland along the top of the back wall, a few wrapped gifts in muted red and green near the tree, warm lamp light. Festive but restrained and professional, deep green, burgundy and warm gold palette.
```

### 1-3. 야간 시티 (밤, 다크 모드)
```
Theme: late-night focus office on a high floor. Windows show a rainy city at night with blurred-looking light reflections rendered as pixel clusters. Dark navy and charcoal room, desk lamps casting small warm pools of light, monitors glowing softly cyan. Quiet, focused, low-contrast dark palette with cyan and amber accents.
```

### 1-4. 도서관 서재 (오후)
```
Theme: quiet library study room in the afternoon. Tall wooden bookshelves along the back wall, green banker's lamps on each desk, a large arched window with warm afternoon light, wooden floor, a reading armchair and a globe in the background. Rich walnut brown, forest green and cream palette, calm and scholarly.
```

### 1-5. 한옥 서재 (아침)
```
Theme: modern workspace inside a traditional Korean hanok. Wooden beam ceiling, hanji paper sliding doors and lattice windows letting in soft diffused morning light, a small courtyard tree visible outside, low wooden shelves with ceramics, a calligraphy-free plain folding screen. Desks are simple modern wood that blends with the hanok. Warm wood, ivory hanji and muted celadon palette, serene and refined.
```

---

## 2. 캐릭터 (4명, 모든 테마 공용)
에이전트별 캐릭터입니다. 회사 로고·브랜드 마스코트는 쓰지 않고 **포인트 색**으로만 구분합니다.

| 파일명 | 에이전트 | 외형 |
|---|---|---|
| `claude` | Claude | warm terracotta cardigan over a cream shirt, short dark hair |
| `codex` | Codex | dark green hoodie, glasses, medium black hair |
| `gemini` | Gemini | light blue button-up shirt, neat brown bob hair |
| `grok` | Grok | charcoal jacket over a gray t-shirt, short silver hair |

### 캐릭터 공통 블록 (공통 스타일 블록 뒤에 붙이기)
```
Pixel art character sprite strip for an office dashboard. One adult office worker, side view facing right, sitting on an office chair (draw the chair too) as if working at a desk just off-frame to the right. Calm, friendly, professional proportions (about 3 heads tall, slightly stylized, not chibi). Frames are placed side by side in one horizontal row, equal spacing, identical scale and identical position of the chair in every frame, only the character's pose changes. Plain flat solid magenta background (#FF00FF) everywhere behind the character, no shadows on the background, no floor, no desk.
```

### 상태별 블록 (캐릭터 1명당 4장 생성)
캐릭터 외형 한 줄 + 아래 상태 하나를 붙여서 한 장씩 만드세요. (예: 공통 스타일 + 캐릭터 공통 + `Character: warm terracotta cardigan ...` + working)

- **working (작업 중)**
```
State: typing on a keyboard, focused. 4 frames: hands alternate up and down slightly, head still, small natural motion.
```
- **blocked (입력 대기)**
```
State: needs the user's attention. 2 frames: turns head toward the viewer and raises one hand politely; frame 2 hand slightly higher.
```
- **done (끝남)**
```
State: task finished. 2 frames: leans back and stretches arms gently; frame 2 arms a little higher, relaxed satisfied expression.
```
- **idle (쉬는 중)**
```
State: waiting calmly. 2 frames: holding a coffee mug, frame 1 mug at chest, frame 2 mug raised to sip.
```

---

## 3. 넘겨줄 때 파일 이름
```
assets/raw/themes/office.png
assets/raw/themes/christmas.png
assets/raw/themes/night.png
assets/raw/themes/library.png
assets/raw/themes/hanok.png
assets/raw/characters/claude_working.png   (claude/codex/gemini/grok × working/blocked/done/idle = 16장)
```
총 **21장**입니다. 테마 1장 + 캐릭터 1명(4장)을 먼저 받아서 후처리 파이프라인을 검증한 다음 나머지를 진행하면 버리는 그림이 줄어듭니다.
