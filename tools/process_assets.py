"""AI로 만든 '도트풍' 원본 그림을 대시보드용 진짜 도트 에셋으로 정리한다.

사용: python tools/process_assets.py [원본 폴더=assets/raw] [출력 폴더=public/assets]
필요: Python 3.9+, Pillow (pip install pillow)

- 배경  raw/themes/<테마>.png       → assets/themes/<테마>.png        (480x270, 최대 32색)
- 캐릭터 raw/characters/<에이전트>_<상태>.png → assets/characters/<같은 이름>.png
  마젠타 배경 제거 → 프레임 분리 → 의자 바닥 기준 정렬
- raw/frames.json (선택): {"codex_working": [0, 1]} 처럼 쓸 프레임 번호만 고르기 → 112x112 프레임 가로 스트립
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

W, H = 480, 270
CELL = 112   # 캐릭터 프레임 한 칸 (정사각형)
FIG_H = 90   # idle 자세 기준 캐릭터 키(px). 배경 의자 높이(약 63px)에 맞춘 값
FRAMES = {"idle": 2, "working": 4, "blocked": 2, "done": 2}
THEMES = {"office", "christmas", "night", "library", "hanok"}
AGENTS = {"claude", "codex", "gemini", "grok"}
MAX_COLORS = 32


def quantize_rgba(img: Image.Image, colors: int = MAX_COLORS) -> Image.Image:
    """디더링 없이 색 수를 줄이고, 알파는 0/255로만 남긴다."""
    img = img.convert("RGBA")
    alpha = img.getchannel("A").point(lambda a: 255 if a >= 128 else 0)
    rgb = img.convert("RGB").quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    return out


def process_background(src: Path, dst: Path) -> None:
    img = Image.open(src).convert("RGB")
    # 비율이 16:9가 아니면 가운데 기준으로 잘라 낸다
    target = W / H
    w, h = img.size
    if w / h > target:
        nw = round(h * target)
        img = img.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    elif w / h < target:
        nh = round(w / target)
        img = img.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
    # BOX 축소: 원본의 '가짜 픽셀' 덩어리를 평균 내어 한 픽셀로
    small = img.resize((W, H), Image.Resampling.BOX)
    remove_corner_mark(small)
    quantize_rgba(small).convert("RGB").save(dst, optimize=True)


def lum(p) -> float:
    return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]


def remove_corner_mark(img: Image.Image, cx: int = 440, cy: int = 228, a: int = 13, b: int = 14) -> None:
    """이미지 생성 서비스가 오른쪽 아래에 찍는 반짝이(✦) 표시를 지운다.
    별 모양 범위 안에서 그 줄의 중앙값보다 확연히 밝은 픽셀만 표시로 보고,
    같은 줄에서 가장 가까운 표시 아닌 픽셀로 메운다. 표시가 없으면 거의 변하지 않는다."""
    px = img.load()
    for y in range(cy - b, cy + b + 1):
        span = a * (1 - abs(y - cy) / (b + 1))
        x0, x1 = max(0, int(cx - span) - 3), min(W - 1, int(cx + span) + 3)
        row = [lum(px[x, y]) for x in range(x0, x1 + 1)]
        med = sorted(row)[len(row) // 2]
        bad = {x for x in range(x0, x1 + 1) if lum(px[x, y]) > med + 14}
        good = [x for x in range(x0, x1 + 1) if x not in bad]
        if not bad or not good:
            continue
        for x in bad:
            nx = min(good, key=lambda g: abs(g - x))
            px[x, y] = px[nx, y]


def key_magenta(img: Image.Image) -> Image.Image:
    img = img.convert("RGBA")
    px = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            # 마젠타와 가깝거나(배경), 마젠타 쪽으로 번진 가장자리(빨강·파랑이 높고 초록이 낮음)
            if (r > 170 and b > 170 and g < 110) or (abs(r - 255) + abs(g) + abs(b - 255) < 150):
                px[x, y] = (0, 0, 0, 0)
            elif r - g > 40 and b - g > 40 and abs(r - b) < 70:
                # 마젠타가 비쳐 보이는 반투명 부분(의자 메시 등)은 같은 밝기의 회색으로
                v = int(0.3 * r + 0.59 * g + 0.11 * b)
                px[x, y] = (v, v, v + 6 if v < 250 else v, 255)
    return img


def components(img: Image.Image) -> list[tuple[int, tuple[int, int, int, int], list[tuple[int, int]]]]:
    """불투명 픽셀 덩어리(8방향 연결) 목록: (픽셀 수, bbox, 픽셀들)"""
    alpha = img.getchannel("A").load()
    w, h = img.size
    seen = bytearray(w * h)
    out = []
    for y0 in range(h):
        for x0 in range(w):
            if seen[y0 * w + x0] or not alpha[x0, y0]:
                continue
            stack, pts = [(x0, y0)], []
            seen[y0 * w + x0] = 1
            while stack:
                x, y = stack.pop()
                pts.append((x, y))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and alpha[nx, ny]:
                            seen[ny * w + nx] = 1
                            stack.append((nx, ny))
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            out.append((len(pts), (min(xs), min(ys), max(xs) + 1, max(ys) + 1), pts))
    return out


def split_frames(img: Image.Image, expected: int) -> list[Image.Image]:
    """큰 덩어리(인물+의자)를 프레임으로 삼는다. 작은 점·반짝이 표시는 버리고,
    중간 크기 조각(떨어진 손 등)은 x 범위가 겹치는 프레임에 붙인다."""
    comps = components(img)
    if comps:
        biggest = max(c[0] for c in comps)
        main = sorted([c for c in comps if c[0] >= biggest * 0.15], key=lambda c: c[1][0])
        if len(main) == expected:
            src = img.load()
            frames = []
            for _, (x0, y0, x1, y1), pts in main:
                parts = [pts] + [
                    c[2] for c in comps
                    if biggest * 0.004 <= c[0] < biggest * 0.15 and x0 <= (c[1][0] + c[1][2]) / 2 < x1
                ]
                bx0 = min(min(p[0] for p in ps) for ps in parts)
                by0 = min(min(p[1] for p in ps) for ps in parts)
                bx1 = max(max(p[0] for p in ps) for ps in parts) + 1
                by1 = max(max(p[1] for p in ps) for ps in parts) + 1
                f = Image.new("RGBA", (bx1 - bx0, by1 - by0), (0, 0, 0, 0))
                fp = f.load()
                for ps in parts:
                    for x, y in ps:
                        fp[x - bx0, y - by0] = src[x, y]
                frames.append(f)
            return frames
    return split_frames_by_gaps(img, expected)


def split_frames_by_gaps(img: Image.Image, expected: int) -> list[Image.Image]:
    """인물끼리 붙어 있을 때: 내용 범위를 균등하게 나눈 위치 근처에서 가장 비어 있는 세로줄로 자르고,
    각 조각에서 이웃 인물의 일부(조각 가장자리에 붙은 작은 덩어리)는 버린다."""
    bbox = img.getbbox()
    if not bbox:
        raise ValueError("그림이 비어 있습니다")
    alpha = img.getchannel("A").load()
    x0, y0, x1, y1 = bbox
    density = [sum(1 for y in range(y0, y1, 2) if alpha[x, y]) for x in range(x0, x1)]
    step = (x1 - x0) / expected
    cuts = [x0]
    for k in range(1, expected):
        lo, hi = int(x0 + step * (k - 0.25)), int(x0 + step * (k + 0.25))
        cuts.append(min(range(lo, hi), key=lambda x: density[x - x0]))
    cuts.append(x1)
    frames = []
    for a, b in zip(cuts, cuts[1:]):
        part = img.crop((a, 0, b, img.height))
        comps = components(part)
        if not comps:
            raise ValueError("빈 프레임이 있습니다")
        biggest = max(c[0] for c in comps)
        w = b - a
        keep = [c for c in comps if c[0] == biggest or (
            c[0] >= biggest * 0.004 and c[1][0] > 1 and c[1][2] < w - 1)]
        out = Image.new("RGBA", part.size, (0, 0, 0, 0))
        src, op = part.load(), out.load()
        for c in keep:
            for x, y in c[2]:
                op[x, y] = src[x, y]
        frames.append(out.crop(out.getbbox()))
    return frames


def bottom_anchor_x(frame: Image.Image) -> float:
    """아래쪽 8줄(의자 다리·바퀴)의 불투명 픽셀 평균 x = 의자 중심"""
    alpha = frame.getchannel("A")
    w, h = frame.size
    xs = [x for y in range(max(0, h - 8), h) for x in range(w) if alpha.getpixel((x, y))]
    return sum(xs) / len(xs) if xs else w / 2


def process_character(src: Path, dst: Path, state: str, scale: float, pick: list[int] | None = None) -> None:
    frames = split_frames(key_magenta(Image.open(src)), FRAMES[state])
    if pick:
        # 원본에서 인물이 겹치거나 잘린 프레임은 frames.json으로 빼고 쓴다
        if any(not isinstance(i, int) or not 0 <= i < len(frames) for i in pick):
            raise ValueError(f"frames.json 번호가 잘못됐습니다: {pick}")
        frames = [frames[i] for i in pick]
    strip = Image.new("RGBA", (CELL * len(frames), CELL), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        ax = bottom_anchor_x(f) * scale
        small = f.resize((max(1, round(f.width * scale)), max(1, round(f.height * scale))), Image.Resampling.BOX)
        cell = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
        # 바닥 접점 중심을 칸 가운데 아래에 맞춘다 (칸 밖은 잘림)
        cell.paste(small, (round(CELL / 2 - ax), CELL - small.height), small)
        strip.paste(cell, (i * CELL, 0))
    quantize_rgba(strip).save(dst, optimize=True)


def agent_scale(raw: Path, agent: str) -> float:
    """같은 에이전트의 모든 자세에 같은 배율을 써야 상태가 바뀔 때 키가 변하지 않는다.
    idle 그림의 프레임 키를 FIG_H로 맞추는 배율."""
    src = raw / "characters" / f"{agent}_idle.png"
    if not src.exists():
        raise ValueError(f"{agent}_idle.png 가 있어야 배율을 정할 수 있습니다")
    frames = split_frames(key_magenta(Image.open(src)), FRAMES["idle"])
    return FIG_H / max(f.height for f in frames)


def main() -> int:
    raw = Path(sys.argv[1] if len(sys.argv) > 1 else "assets/raw")
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "public/assets")
    (out / "themes").mkdir(parents=True, exist_ok=True)
    (out / "characters").mkdir(parents=True, exist_ok=True)
    done, failed = 0, 0

    for src in sorted((raw / "themes").glob("*.png")):
        if src.stem not in THEMES:
            print(f"건너뜀 (알 수 없는 테마): {src.name}")
            continue
        process_background(src, out / "themes" / src.name)
        print(f"배경 완료: {src.name}")
        done += 1

    scales: dict[str, float] = {}
    picks_file = raw / "frames.json"
    picks = json.loads(picks_file.read_text(encoding="utf-8")) if picks_file.exists() else {}
    for src in sorted((raw / "characters").glob("*.png")):
        agent, _, state = src.stem.partition("_")
        if agent not in AGENTS or state not in FRAMES:
            print(f"건너뜀 (이름 형식은 <에이전트>_<상태>.png): {src.name}")
            continue
        try:
            if agent not in scales:
                scales[agent] = agent_scale(raw, agent)
            process_character(src, out / "characters" / src.name, state, scales[agent], picks.get(src.stem))
            print(f"캐릭터 완료: {src.name}")
            done += 1
        except ValueError as e:
            print(f"실패: {src.name} — {e}")
            failed += 1

    print(f"\n완료 {done}개, 실패 {failed}개")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
