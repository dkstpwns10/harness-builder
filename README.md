# 하네스 빌더 (가칭)

비개발자가 대화로 자기 일에 맞는 하네스(지침·규칙·skill·권한)를 만들고, 자기 PC의 Claude Code · Codex · Gemini CLI에 설치해 쓰게 하는 데스크톱 앱. 앱은 API 키를 받지 않는다 — 사용자가 로그인한 CLI를 그대로 실행한다. 하네스 원본·생성·되돌리기는 [harnessTemplate](https://github.com/dkstpwns10/harnessTemplate) 0.3.0의 `harness` 바이너리를 쓴다.

- 제품 사실: [PRODUCT.md](PRODUCT.md) · 시각 체계(금전출납부): [DESIGN.md](DESIGN.md) · 결정: [docs/decisions.md](docs/decisions.md)
- 계획서: https://claude.ai/artifact/DdYy85ievnJk3b42L2aFDE

## 지금 되는 것 (MVP: M0~M3)

- Claude Code · Codex · Gemini CLI 설치·로그인 감지 (`src-tauri/src/cli.rs`)
- 작업 폴더 고르기, 그 폴더의 하네스 설치 여부
- AI에게 일 맡기기: 답이 장부에 실시간으로 적히고, 도구 사용(파일 읽음·고침·명령 실행)이 줄로, 응답마다 결산(걸린 시간, 바뀐 파일)으로 닫힌다. 멈추기, 이어서 대화(같은 세션), 새 장
- 한글 입력 조합 중 Enter는 보내지 않는다
- **화면 구성**: 탭은 내 하네스(첫 화면: 완성 단계 6칸·다음 한 걸음·구성 숫자·AI별 적용 상태·이어서 할 일) · 규칙 · 흐름 · 스킬 · 써 보기(AI에게 일 맡기기, 끝낸 일 기록). AI에게 보내는 버튼은 보낸 뒤 써 보기로 넘어간다
- **내 하네스·규칙**: 작업 폴더에 하네스 설치(기본 + 선택: 개발), 신뢰 등록(바뀌는 파일 두 곳을 보여 주고 동의를 받은 뒤 `harness trust`), 적용 중인 규칙을 강제 수준별로 — 도구가 막음(A) · 하네스가 막거나 보관(B) · AI에게 요청(C)
- **이번 답 되돌리기**: 하네스가 있으면 보내기 직전에 `harness checkpoint`, 끝나면 `turn-diff`로 턴 전후를 비교해 결산에 바뀐 파일(고침·새로 만듦·지움)을 적고, 가장 최근 답은 `undo-turn`으로 통째로 되돌린다. Claude가 셸 명령으로 바꾼 파일도 잡힌다
- **함께 일할 AI 고르기 (M2·M3)**: 설치·로그인된 Claude Code·Codex (Gemini CLI는 개인 계정 서비스 종료로 꺼 둠). Codex는 `codex exec --json`(쓰기는 작업 폴더 안만, 승인 묻기 없음, 이어 말하기는 `exec resume`)으로 돌리고 같은 장부·결산·되돌리기를 쓴다. hook 신뢰 우회(`--dangerously-bypass-hook-trust`)는 `harness manifest`가 경고 없이 끝날 때만 붙인다
- **인터뷰로 내 규칙 만들기 (M2)**: 규칙 탭·내 하네스의 인터뷰 → AI가 `harness-start` skill로 일·결과물·지킬 것·완료 확인을 묻고 `.harness/project/` 에 규칙을 쓴다 → 턴이 끝나면 앱이 `harness generate`로 반영하고 "내가 정한 규칙" 묶음에 보인다
- **내 규칙 카드 (M2)**: 펼쳐 읽기, 고치기(맨 위 설정 부분은 보존, CRLF 포함), 끄기(지우지 않고 `.harness/project/rules-off/`로)·다시 켜기, "규칙 시험해 보기"(작은 일을 실제로 시키고 따른 규칙을 적게 함). 바꿀 때마다 checkpoint 뒤 `harness generate`
- **스킬 (M3)**: 스킬 탭. 출처는 공식 `anthropics/skills` + 사용자가 등록한 GitHub 저장소. 인터뷰 결과(`project.md`)로 AI가 읽기 전용 실행에서 최대 5개 추천. 설치 전 검사 — 커밋 고정으로 받아 정적 검사(스크립트, 네트워크, 삭제, 비밀, 셸, 난독화. LICENSE 제외, 설명 글 속 표현은 참고만) + AI 쉬운 요약 → 안전/주의/위험 배지, **위험은 설치 불가**. 설치는 `.harness/project/skills/` + `skills.lock`(출처·커밋·내용 지문) → generate가 각 CLI 위치로 복사. 끄기, 새 버전 확인(자동 업데이트 없음)
- **반복 업무 흐름 카드**: 흐름 탭에서 `harness flow list --json`으로 흐름·단계 상태(비어 있음/결과 있음/점검 통과/점검 실패)를 보여 주고, 이어서 하기·새 회차 시작·흐름 점검(`flow check --json`)과 흐름 만들기·폴더 정리 제안(채팅으로 harness-flow·harness-tidy skill 요청). 하네스가 옛 버전이면 조용히 빈 목록
- `harness` 바이너리는 sidecar(`src-tauri/binaries/harness-<target>`)로 함께 배포한다 — `scripts/sync-harness.sh`로 harnessTemplate에서 빌드해 넣는다

## 개발

```bash
npm install
scripts/sync-harness.sh   # harness 바이너리를 sidecar 자리에 (../harnesstemplate)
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

```bash
# M1: 설치 → Claude가 파일 도구와 셸로 고침 → 결산의 바뀐 것 → 이번 답 되돌리기
HB_SMOKE_DIR=/tmp/hb-smoke2 HB_SMOKE_INSTALL=core \
HB_SMOKE_PROMPT="원고/1화.md 의 첫 줄을 바꾸고, 셸 명령(printf)으로 원고/메모.txt 를 만들어 줘." \
  xvfb-run -a src-tauri/target/debug/harness-builder | grep HB_SMOKE_REPORT
```

2026-12-10 결과: 결산에 `고침 원고/1화.md`, `새로 만듦 원고/메모.txt`, 되돌린 뒤 1화.md가 원래 내용과 같음(md5), 메모.txt 없어짐.

```bash
# M2: 인터뷰 (답을 미리 묶어 보냄) → 규칙 생성 → 하네스 반영
HB_SMOKE_DIR=/tmp/hb-int HB_SMOKE_INSTALL=core HB_SMOKE_INTERVIEW=1 HB_SMOKE_PROMPT="(일·지킬 것·완료 확인 답)" \
  xvfb-run -a src-tauri/target/debug/harness-builder | grep HB_SMOKE_REPORT
# M2: Codex로 M1과 같은 턴
HB_SMOKE_ENGINE=codex HB_SMOKE_DIR=/tmp/hb-cx HB_SMOKE_INSTALL=core HB_SMOKE_PROMPT="원고/1화.md 의 첫 줄을 바꾸고, 셸 명령(printf)으로 원고/메모.txt 를 만들어 줘." \
  xvfb-run -a src-tauri/target/debug/harness-builder | grep HB_SMOKE_REPORT
```

2026-12-10 결과: 인터뷰 49초, 규칙 2개(`원고/**` 경로 규칙: 기존 회차 보호, 완료 전 분량·설정 충돌 확인) 생성 → 반영 성공, AGENTS.md 경로 목록에 연결. Codex 18.8초, 결산 `고침 원고/1화.md` `새로 만듦 원고/메모.txt`, 되돌린 뒤 md5 같음. (앱 점검은 `npx tauri build --debug --no-bundle` 빌드로 — `cargo build`만 한 디버그 빌드는 개발 서버를 기다리며 멈춘다)

## 알려진 한계

- 되돌리기는 가장 최근 답만 (그 전 답을 되돌리면 이후 답의 변경까지 섞인다). 파일 3,000개·300MB를 넘는 폴더는 checkpoint를 건너뛰어 파일 도구로 고친 것만 되돌릴 수 있다
- **Gemini CLI는 앱에서 꺼 둠 (2026-12-11)**: Gemini CLI는 2026-06-18부터 개인 계정(무료·AI Pro·Ultra) 요청을 받지 않고 Antigravity CLI(`agy`)로 바뀌었다 ([Google 공지](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/)). 지인 베타는 개인 계정이라 `GEMINI_ENABLED = false`(`src-tauri/src/lib.rs`)로 선택지·설치 대상·신뢰 등록에서 뺐다. 아래 Gemini 경로 코드는 유료 API 키용으로 남겨 두고, Antigravity 지원은 베타 뒤 새 단계로.
- **Gemini CLI (0.73, M3-E, 현재 꺼짐)**: `gemini -p "" --output-format stream-json --approval-mode auto_edit [--resume <세션 id>]`, 프롬프트는 표준 입력(`-p`는 stdin 앞에 붙는다). 승인 모드는 확인한 `default | auto_edit | yolo | plan` 중 파일 고치기만 자동 승인하는 `auto_edit`이 가장 보수적으로 일할 수 있는 값이다 (비대화형에서 셸 등은 승인을 물을 수 없어 Gemini 기본 정책대로 거부된다). 신뢰 등록이 안 된 폴더에는 `--skip-trust`를 붙이지 않고 하네스 면의 '등록하기'(`harness trust --claude --codex --gemini`, `~/.gemini/trustedFolders.json`)를 안내한다. 이어 말하기 `--resume`은 init의 `session_id`(UUID)를 받는다. 이 PC에는 로그인된 Gemini가 없어 **실제 답은 확인하지 못했다** — 이벤트 모양은 설치본 번들 소스(`@google/gemini-cli` 0.73 `JsonStreamEventType`·`StreamJsonFormatter`)에서 읽은 것이다.
  - `src-tauri/tests/fixtures/gemini-stream.jsonl`은 위 소스의 필드(`init{session_id,model}` `message{role,content,delta}` `tool_use{tool_name,tool_id,parameters}` `tool_result{tool_id,status,output,error}` `error{severity,message}` `result{status,error,stats{duration_ms}}`)대로 **손으로 쓴 것**이다 (실제 출력이 아님). 로그인된 PC에서 실제 출력으로 교체해야 한다.
- 모든 엔진에서 프롬프트는 명령줄이 아니라 표준 입력으로 넘긴다 (Claude `-p`, Codex `exec -`, Gemini `-p ""`). Windows에서 자식 프로세스는 `CREATE_NO_WINDOW`로 띄운다 (`src-tauri/src/proc.rs`). Windows 실제 실행은 아직 미확인.
- Codex 0.169: 답이 글자 단위로 흘러오지 않고 완성본으로 온다. Codex 쪽 hook은 `/hooks` 신뢰가 필요하고 code-mode `exec`에는 PreToolUse가 불리지 않는다 (harnessTemplate README 3-2) — 앱이 턴마다 checkpoint를 직접 하는 이유
- 인터뷰 여러 턴은 Claude CLI로만 점검했다 (2026-12-10: 질문 3개+추천 → 초안, 저장 안 함 → "저장해 주세요" 뒤에 규칙 3개). 앱 버튼으로 여러 턴은 사람이 직접 확인 필요. Codex 인터뷰(답 묶음 한 턴, 앱 점검)는 2026-12-11 통과 — 규칙 1개 생성·반영
- 스킬 배지 (2026-12-11 공식 19개 실측): 안전 8, 주의 10(docx·xlsx·pptx·pdf 포함 — 스크립트가 있음), 위험 1(claude-api — 스크립트가 API 키 환경 변수를 꼭 집어 읽음). 정적 검사는 패턴 기반이라 보안 경계가 아니다 (출처를 좁게 두는 이유)
- Windows: `x86_64-pc-windows-gnu` 대상 `cargo check` 통과(리소스 컴파일러는 가짜로). Windows·macOS 실제 빌드·실행은 `.github/workflows/app.yml`(3 OS) — 저장소를 GitHub에 올려야 돈다
- 다크 모드, MCP 연결 도구, 권한 수준(보수/보통/자유) 화면은 MVP 밖 (베타 피드백 뒤)
