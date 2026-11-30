"""public/assets(웹 대시보드용)에서 herdr 데스크톱 앱 mod용 그림을 만든다.

사용: python tools/build_mod_assets.py
결과: herdr-app-mod/pixel-office/art/
  <테마>.png               배경 (crop 범위만, 3배 확대)
  <에이전트>_<상태>_<n>.png  캐릭터 프레임 한 장씩 (3배 확대)
  ../art.js                테마별 의자 위치(잘라 낸 뒤, 1배 기준)·프레임 수
앱은 이미지를 부드럽게 늘려 그리므로, 미리 정수배로 키워 두어야 도트가 덜 번진다.
"""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

SCALE = 3
ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public" / "assets"
OUT = ROOT / "herdr-app-mod" / "pixel-office" / "art"


def up(img: Image.Image) -> Image.Image:
    return img.resize((img.width * SCALE, img.height * SCALE), Image.Resampling.NEAREST)


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    layout = {}
    for bg in sorted((SRC / "themes").glob("*.png")):
        meta = json.loads(bg.with_suffix(".json").read_text(encoding="utf-8"))
        top, bottom = meta["crop"]
        img = Image.open(bg).convert("RGB").crop((0, top, 480, bottom))
        up(img).save(OUT / bg.name, optimize=True)
        layout[bg.stem] = {"height": bottom - top, "chairs": [[x, y - top] for x, y in meta["chairs"]]}
    frames = {}
    for strip in sorted((SRC / "characters").glob("*.png")):
        img = Image.open(strip).convert("RGBA")
        n = img.width // img.height
        for i in range(n):
            cell = img.crop((i * img.height, 0, (i + 1) * img.height, img.height))
            up(cell).save(OUT / f"{strip.stem}_{i}.png", optimize=True)
        frames[strip.stem] = n
    data = json.dumps({"cell": 112, "scale": SCALE, "themes": layout, "frames": frames}, ensure_ascii=False)
    (OUT.parent / "art.js").write_text(
        "// tools/build_mod_assets.py가 만든 파일입니다. 직접 고치지 마세요.\nexport default " + data + ";\n",
        encoding="utf-8",
    )
    print(f"완료: 테마 {len(layout)}개, 캐릭터 스트립 {len(frames)}개 → {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
