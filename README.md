# 하네스 빌더 (가칭)

비개발자가 대화로 자기 일에 맞는 하네스(지침·규칙·skill·권한)를 만들고, 자기 PC의 Claude Code · Codex · Gemini CLI에 설치해 쓰게 하는 데스크톱 앱. 앱은 API 키를 받지 않는다 — 사용자가 로그인한 CLI를 그대로 실행한다. 하네스 원본·생성·되돌리기는 [harnessTemplate](https://github.com/dkstpwns10/harnessTemplate) 0.3.0의 `harness` 바이너리를 쓴다.

- 제품 사실: [PRODUCT.md](PRODUCT.md) · 시각 체계(금전출납부): [DESIGN.md](DESIGN.md) · 결정: [docs/decisions.md](docs/decisions.md)
- 계획서: https://claude.ai/artifact/DdYy85ievnJk3b42L2aFDE

## 지금 되는 것 (M0)

- Claude Code · Codex · Gemini CLI 설치·로그인 감지 (`src-tauri/src/cli.rs`)
- 작업 폴더 고르기, 그 폴더의 하네스 설치 여부
- Claude에게 일 맡기기: 답이 장부에 실시간으로 적히고, 도구 사용(파일 읽음·고침·명령 실행)이 줄로, 응답마다 결산(걸린 시간, 바뀐 파일)으로 닫힌다. 멈추기, 이어서 대화(같은 세션), 새 장
- 한글 입력 조합 중 Enter는 보내지 않는다

## 개발

```bash
npm install
npm run tauri dev          # 앱
npm run dev                # 화면만 (브라우저, 가짜 코어). ?state=noclaude 로 빈 상태
.harness/verify quick      # 타입 검사 + Rust 단위 시험
.harness/verify full       # + 화면 빌드 + 앱 빌드
```

Linux 빌드 의존성: `pkg-config libwebkit2gtk-4.1-dev librsvg2-dev libayatana-appindicator3-dev libssl-dev libgtk-3-dev libxdo-dev`.

## 확인 방법 (실제 Claude, 구독 사용량을 씀)

```bash
# 코어: 실제 Claude 한 턴이 여러 조각으로 흘러 들어오는가
cd src-tauri && cargo test --test live_claude -- --ignored --nocapture

# 앱 전체: 실제 앱이 화면 경로 그대로 한 턴을 돌리고, 화면에 그려진 것을 보고한 뒤 끝난다
npx tauri build --debug --no-bundle
HB_SMOKE_DIR=/tmp/hb-smoke HB_SMOKE_PROMPT="두 문단짜리 짧은 동화를 들려줘. 도구는 쓰지 마." \
  xvfb-run -a src-tauri/target/debug/harness-builder | grep HB_SMOKE_REPORT
```

2026-12-10 결과: 조각 129개가 6.6초에 걸쳐 도착, 화면의 답변이 105번 늘어남, 결산 줄 표시 (`"end":"done"`).

## 알려진 한계

- Claude가 Bash로 파일을 쓰면(`printf > 파일`) 하네스의 수정 전 보관을 거치지 않는다 — M1에서 다룬다
- Codex·Gemini 실행, 하네스 설치·인터뷰, 다크 모드, Windows·macOS 실제 실행은 아직
