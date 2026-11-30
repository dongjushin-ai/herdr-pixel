# herdr-pixel

[herdr](https://herdr.dev)에서 돌아가는 코딩 에이전트들을 **픽셀아트 사무실**로 보여 주는 로컬 대시보드입니다.
herdr의 space 하나가 방 하나가 되고, 에이전트(Claude·Codex·Gemini·Grok…)가 책상에 앉아 상태에 따라 움직입니다.

| 상태 | 화면 |
|---|---|
| 작업 중 `working` | 타자를 치고 모니터가 켜짐 |
| 입력 대기 `blocked` | 손을 들고 `!` 말풍선, 방 테두리가 노랗게 깜빡임, 탭 제목에 `(N) 입력 대기` |
| 완료 `done` | 기지개, `✓` 말풍선 |
| 대기 `idle` | 커피를 마심 |

캐릭터나 아래 칩을 클릭하면 herdr에서 그 에이전트 창으로 바로 이동합니다.

## 실행

필요: Node.js 18.17 이상, 실행 중인 herdr

```powershell
cd C:\Users\<사용자>\projects\herdr-pixel
node src/server.js
```

브라우저에서 <http://127.0.0.1:4417> 을 엽니다.

| 옵션 | 설명 |
|---|---|
| `--port 4417` | 대시보드 포트 |
| `--session 이름` | herdr 이름 있는 세션(`herdr --session 이름`)에 연결 |
| `--socket 경로` | herdr 소켓 경로 직접 지정 (기본: Windows `%APPDATA%\herdr\herdr.sock`, Linux/macOS `~/.config/herdr/herdr.sock`) |

## herdr 데스크톱 앱 안에 넣기 (Pixel Office mod)

[herdr 데스크톱 앱](https://github.com/herdrdev/herdr-app)을 쓰면 같은 도트 방을 **앱 오른쪽 패널**로 넣을 수 있습니다.
데스크톱 앱은 터미널 herdr와 별개 프로그램(herdr-core)이라, 앱 안에서 실행한 에이전트가 표시됩니다.

```powershell
irm https://releases.herdr.dev/app/install.ps1 | iex
cd $HOME\projects\herdr-pixel
New-Item -ItemType Directory -Force "$HOME\.config\herdr-app\mods" | Out-Null
Copy-Item -Recurse -Force herdr-app-mod\pixel-office "$HOME\.config\herdr-app\mods\"
herdr-app check "$HOME\.config\herdr-app\mods\pixel-office"
```

- 캐릭터 클릭 → 그 창으로 이동, 방 이름 클릭 → 그 space로 이동, 오른쪽 위 테마 이름 클릭 → 테마 바꾸기
- 그림을 바꾼 뒤에는 `python tools/build_mod_assets.py`로 mod용 그림을 다시 만듭니다.

## 테마

방마다 오른쪽 위에서 고를 수 있고, 선택은 브라우저에 저장됩니다.
오피스 · 크리스마스 · 야간 시티 · 도서관 서재 · 한옥 서재

5개 테마와 캐릭터 4명(Claude·Codex·Gemini·Grok)의 도트 에셋이 들어 있습니다. 그 밖의 에이전트는 회색 캐릭터로 표시됩니다.

## 에셋 넣기

1. [`docs/asset-runner-gemini.md`](docs/asset-runner-gemini.md)를 이미지 생성 AI 채팅에 붙여 넣고 번호대로 생성
2. 원본을 `assets/raw/themes/<테마>.png`, `assets/raw/characters/<에이전트>_<상태>.png` 로 저장
3. 후처리 (Python 3.9+, `pip install pillow`)
   ```powershell
   cd C:\Users\<사용자>\projects\herdr-pixel
   python tools/process_assets.py
   ```
   → `public/assets/`에 480x270 배경(오른쪽 아래 생성 표시 제거), 112x112 프레임 스트립이 생깁니다.
   원본에서 인물이 겹치거나 잘린 프레임은 `assets/raw/frames.json`으로 빼고 쓸 수 있습니다: `{"codex_working": [0, 1]}`
4. `public/assets/themes/<테마>.json`으로 의자 위치와 보여 줄 세로 범위를 맞춥니다.
   ```json
   { "chairs": [[59, 230], [176, 230], [297, 230], [418, 230]], "crop": [46, 242] }
   ```
   chairs = 의자 바닥 접점 x, y (480x270 기준), crop = 화면에 보일 위·아래 범위
5. 원본 PNG(`assets/raw/**/*.png`)는 용량 때문에 저장소에 올리지 않습니다.

## 구조

```
src/herdr-client.js   herdr 소켓 API 클라이언트 (줄 단위 JSON, Windows named pipe 지원)
src/server.js         로컬 브리지: session.snapshot 폴링 → SSE, 포커스 API
public/               화면 (canvas 렌더러, 테마, 캐릭터)
tools/                에셋 후처리, mod용 그림 만들기
herdr-app-mod/        herdr 데스크톱 앱용 Pixel Office mod
scripts/mock-herdr.js herdr 없이 화면 확인용 가짜 서버
```

외부 의존성은 없습니다(Node 표준 라이브러리만).

## 보안

- `127.0.0.1`에만 열리고, `Host` 헤더가 로컬 주소가 아니면 거부합니다(DNS 리바인딩 방어).
- 포커스 API는 전용 헤더가 있어야 동작해서 다른 웹사이트가 대신 호출할 수 없습니다.
- 브라우저로는 에이전트 이름·상태·창 제목만 보내고 터미널 내용은 보내지 않습니다.

## 개발

```bash
npm test                                   # 테스트
node scripts/mock-herdr.js /tmp/mock.sock  # 가짜 herdr
node src/server.js --socket /tmp/mock.sock
```

## 라이선스

MIT
