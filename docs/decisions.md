# Decisions

한 줄씩 추가한다 (최신이 아래). 결정, 이유, 근거 위치(PRD/이슈/조사).

| 날짜 | 결정 | 이유 | 근거 |
|---|---|---|---|
| 2026-12-10 | Tauri 2 + React/TypeScript + Vite | Rust·Tauri는 사용자 지정, 화면 프레임워크는 위임받아 생태계가 가장 넓은 React | `PRODUCT.md` Stack |
| 2026-12-10 | 시각 체계: 금전출납부(장부) — 시각·적요·바뀐 것 열, 응답마다 결산 두 줄 | 사용자 위임으로 roll 배정을 따름. 기록·되돌리기 원칙을 형식으로 보여 줌 | `DESIGN.md` |
| 2026-12-10 | Claude는 `claude -p --output-format stream-json --include-partial-messages --permission-mode acceptEdits`로 실행, 파서는 실제 출력 fixture로 시험 | 앱이 API 키를 받지 않음. 파일 수정은 하네스의 수정 전 보관으로 되돌릴 수 있음 | `src-tauri/src/stream.rs`, `src-tauri/tests/fixtures/` |
| 2026-12-10 | 실제 앱 점검은 HB_SMOKE_DIR/HB_SMOKE_PROMPT 자동 점검 모드 | 이 서버에 창 캡처 도구가 없음. 화면 경로 그대로 한 턴을 돌려 렌더 결과를 보고 | `src/lib/smoke.ts`, README |
| 2026-12-10 | 되돌리기는 CLI hook이 아니라 앱이 턴마다 `harness checkpoint` → `turn-diff`/`undo-turn` | Claude의 셸 쓰기, Codex code-mode exec는 파일 도구 hook을 거치지 않음 (실측). 턴 전후 비교는 도구와 무관 | harnessTemplate README 3-2 |
| 2026-12-10 | 신뢰 등록(사용자 전역 설정 변경)은 바뀌는 파일 두 곳을 보여 주는 동의 화면 뒤에만 | PRODUCT.md 원칙 4, project.md 위험 신호 | `src/components/HarnessPanel.tsx` |
