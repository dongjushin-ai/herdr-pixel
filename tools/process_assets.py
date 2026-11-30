"""AI로 만든 '도트풍' 원본 그림을 대시보드용 진짜 도트 에셋으로 정리한다.

사용: python tools/process_assets.py [원본 폴더=assets/raw] [출력 폴더=public/assets]
필요: Python 3.9+, Pillow (pip install pillow)

- 배경  raw/themes/<테마>.png       → assets/themes/<테마>.png        (480x270, 최대 32색)
- 캐릭터 raw/characters/<에이전트>_<상태>.png → assets/characters/<같은 이름>.png
  마젠타 배경 제거 → 프레임 분리 → 의자 바닥 기준 정렬 → 48x48 프레임 가로 스트립
"""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image

W, H = 480, 270
FRAME = 48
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
    quantize_rgba(small).convert("RGB").save(dst, optimize=True)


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
    return img


def split_frames(img: Image.Image, expected: int) -> list[Image.Image]:
    """투명한 세로 줄로 나뉜 덩어리를 프레임으로. 개수가 안 맞으면 균등 분할."""
    alpha = img.getchannel("A")
    w, h = img.size
    cols = [any(alpha.getpixel((x, y)) for y in range(0, h, 2)) for x in range(w)]
    groups, start, gap = [], None, 0
    for x, filled in enumerate(cols + [False] * 8):
        if filled:
            if start is None:
                start = x
            gap = 0
        elif start is not None:
            gap += 1
            if gap >= 6:
                groups.append((start, x - gap + 1))
                start, gap = None, 0
    groups = [g for g in groups if g[1] - g[0] > w * 0.03]
    if len(groups) != expected:
        step = w / expected
        groups = [(round(i * step), round((i + 1) * step)) for i in range(expected)]
    frames = []
    for x0, x1 in groups:
        part = img.crop((x0, 0, x1, h))
        bbox = part.getbbox()
        if bbox:
            frames.append(part.crop(bbox))
    if len(frames) != expected:
        raise ValueError(f"프레임 {expected}개를 찾지 못했습니다 (찾은 수: {len(frames)})")
    return frames


def bottom_anchor_x(frame: Image.Image) -> float:
    """아래쪽 8줄(의자 다리·바퀴)의 불투명 픽셀 평균 x = 의자 중심"""
    alpha = frame.getchannel("A")
    w, h = frame.size
    xs = [x for y in range(max(0, h - 8), h) for x in range(w) if alpha.getpixel((x, y))]
    return sum(xs) / len(xs) if xs else w / 2


def process_character(src: Path, dst: Path, state: str) -> None:
    frames = split_frames(key_magenta(Image.open(src)), FRAMES[state])
    # 모든 프레임에 같은 배율을 써야 크기가 흔들리지 않는다
    scale = (FRAME - 2) / max(max(f.height for f in frames), max(f.width for f in frames))
    strip = Image.new("RGBA", (FRAME * len(frames), FRAME), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        ax = bottom_anchor_x(f) * scale
        small = f.resize((max(1, round(f.width * scale)), max(1, round(f.height * scale))), Image.Resampling.BOX)
        cell = Image.new("RGBA", (FRAME, FRAME), (0, 0, 0, 0))
        # 의자 중심을 칸 가운데에, 바닥을 칸 아래에 맞춘다 (칸 밖은 잘림)
        cell.paste(small, (round(FRAME / 2 - ax), FRAME - small.height), small)
        strip.paste(cell, (i * FRAME, 0))
    quantize_rgba(strip).save(dst, optimize=True)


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

    for src in sorted((raw / "characters").glob("*.png")):
        agent, _, state = src.stem.partition("_")
        if agent not in AGENTS or state not in FRAMES:
            print(f"건너뜀 (이름 형식은 <에이전트>_<상태>.png): {src.name}")
            continue
        try:
            process_character(src, out / "characters" / src.name, state)
            print(f"캐릭터 완료: {src.name}")
            done += 1
        except ValueError as e:
            print(f"실패: {src.name} — {e}")
            failed += 1

    print(f"\n완료 {done}개, 실패 {failed}개")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
