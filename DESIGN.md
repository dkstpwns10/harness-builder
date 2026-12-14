---
name: 하네스 빌더
platforms: [tauri]
primary-device: desktop window 1180×780 (min 860×560)
stack: React 19 + Vite, plain CSS (no Tailwind)
tokens: src/styles/tokens.css
showcase: showcase/index.html (vite dev: /showcase/)
index: components-index.md
updated: 2026-12-15
---

# Design — 하네스 빌더

## Overview
AI 도구에 익숙하지 않은 지인들이 노트북에서 자기 폴더(원고, 문서)를 열어 두고 Claude Code·Codex에게 일을 맡기는 데스크톱 앱. 맡긴 일 하나하나와 AI가 한 일·바뀐 파일을 확인하고, 되돌리고, 규칙(하네스)과 스킬을 관리한다.

## Interview record (2026-12-15)
| Question | Answer |
|---|---|
| 방식 | "처음부터" (새 스킬 전체 절차, 이전 장부 느낌 버려도 됨) |
| 분위기 | 주방 주문표 레일 |
| 밀도 | 보통 (추정 채택) |
| 모션 | 의미 있는 전환만 (추정 채택) |
| 기본 테마 | 컴퓨터 설정 따라 (추정 채택), 앱 안에서 바꿀 수 있음 |
| 사용자 / 상황 | 비개발 지인, 낮에 책상에서 문서 작업하며 (추정, 이전 기록) |
| 문구 말투 | 해요체, 버튼은 동사/명사형 짧게 (기존 문구 유지) |

## Direction
Chosen: **A안 주문표 레일** — 맡긴 일 하나가 주문표 한 장. 위 레일에 주문표가 걸리고, 고른 주문표의 상세(AI가 한 일 · 답 · 바뀐 파일 · 되돌리기)가 아래에 펼쳐진다. 끝나면 빨간 "완료" 도장.
Rejected: B안 준비표 칠판 (어두운 바탕이 기본이라 문서 작업 중 눈이 바뀜, 세로 목록은 맡긴 일이 쌓일수록 지난 일이 묻힘); C안 식당 메뉴판 (명조 제목이 무겁고 나무색이 도구 화면에서 산만). Screenshots: `.design/directions/`. 이전 장부 디자인 기록: `.design/DESIGN-ledger-v1.md`.

## Tokens (values in `src/styles/tokens.css`)
- Neutrals: cool steel (hue 240, C ≤ 0.012). bg = 스테인리스 작업대, surface = 주문표 종이(살짝 따뜻한 흰색), rail-bg/rail = 레일 벽·막대.
- Top bar: `--color-bar`/`-hover`/`--color-on-bar` — 두 테마 모두 어두운 띠(주방 머리 선반). 다크에서 잉크 강조가 밝아져도 띠는 밝아지지 않게 따로 둠.
- Accent strategy: **ink-only**. accent = 잉크(라이트 거의 검정 / 다크 거의 흰색) — 주 버튼·선택·켜짐에만. focus = 파랑(유일한 파랑, 키보드 초점 전용).
- stamp = 빨강: 완료 도장 전용 표시. danger도 같은 빨강이지만 "못 끝냄"은 꽉 찬 도장, "완료"는 테두리 도장 + 글자로 구분.
- Status: success(점검 통과·연결됨), warning(주의·신뢰 필요), info(안내), danger(실패·삭제).
- Radius: sm 3 (버튼·입력·주문표 아래 모서리), md 6 (메뉴·토스트), lg 10 (대화상자). 둥근 알약 없음(스위치만).
- Shadow: 1 = 걸린 주문표, 2 = 메뉴·토스트, 3 = 대화상자. 다크는 그림자 없이 테두리 한 줄.
- Themes: system default, `[data-theme]` 로 앱에서 고정 가능. 둘 다 `color.mjs check` 통과.

## Type
IBM Plex Sans KR(본문·제목, 400/600/700) + IBM Plex Sans Condensed(주문 번호·시각·개수 숫자) — 같은 집안이라 한글·라틴 굵기와 높이가 맞고, 좁은 숫자가 주문표 번호 느낌. 글꼴은 `@fontsource`로 앱에 포함(오프라인).
Scale: xs 12 메타 · sm 13 라벨·목록 · md 15 본문 · lg 18 구역 제목·맡긴 일 문장 · xl 22 빈 화면 제목 · 2xl 28 주문 번호. Leading: 본문 1.6(다크 1.65), 읽는 답 1.7, 제목 1.3, 숫자 1.15. 숫자는 `.num`(tabular).

## Korean rules in effect
- keep-all + overflow-wrap(ui.css 바탕), 제목 balance, 본문 pretty. 버튼·탭 nowrap.
- 시각 `오후 2:19`(초까지는 상세 단계에서만 `2:19:05`), 날짜 `12월 15일`, 개수 `파일 3개`, 걸린 시간 `41초`.
- 해요체. 버튼은 동사형 짧게("되돌리기", "주문표 걸기"). 오류 = 무엇이 + 어떻게. B-20 단어 금지.

## Layout
- 창 = 위 띠(`--bar-h`: 앱 이름 · 탭 맡긴 일/하네스/스킬 · 연결 표시등 · 폴더) + 탭 내용. 창 자체는 스크롤하지 않고 내용 칸만 스크롤.
- 맡긴 일 탭: 레일 칸(주문표 가로 줄, 넘치면 가로 스크롤, 최근이 오른쪽) / 아래 상세(읽는 폭 `--read-max`) + 오른쪽 칸(`--side-w`: 바뀐 파일 + 맡길 일 입력).
- 하네스·스킬 탭: 한 단 읽는 폭, 구역은 `section-head`(굵은 아래선)로 나눔. 카드 상자는 독립 물건(주문표, 흐름 단계 칸, 스킬 하나)에만 (B-04).
- 창 최소 860: 오른쪽 칸은 1000 미만에서 상세 아래로 내려감.

## Components (`src/styles/ui.css`, 클래스)
| Component | Class | Variants / states |
|---|---|---|
| Button | `.btn` | `-primary` `-quiet` `-danger` `-sm` `-lg`; hover active focus disabled `.is-loading` |
| Icon button | `.icon-btn` | aria-label 필수 |
| Link | `.link` | 문장 안 행동 |
| Field | `.field` `.field-label` `.input` `.textarea` `.select` `.field-help` `.field-error` | focus, `aria-invalid`, readonly, disabled |
| Choice | `.radio` `.check` `.switch` (+`.sub`) | on off disabled |
| Stamp | `.stamp` | `-done` `-run` `-fail` `-ok` `-warn` `-idle` — 상태는 항상 글자로 |
| Lamp | `.lamp` | `.off` `.warn` — 연결된 AI |
| Tabs | `.tabs` `.tab[aria-selected]` | 위 띠 위에서 |
| Row | `.row` (`button.row`) | `[aria-selected]` `.is-disabled`, `.grow` `.ellipsis` |
| Section head | `.section-head` (+`.aside`) | |
| Ticket | `.ticket` (`.no` `.when` `.ask` + `.stamp`) | `[aria-current]` 선택 |
| Toast | `.toasts` > `.toast` | `-error` (+ `.link` 행동) |
| Dialog / menu | `.overlay` > `.dialog` (`.actions`), `.menu` | |
| States | `.empty` `.skeleton` `.notice` | notice `-error` `-warn` `-info` `-ok` |
| Utils | `.num` `.muted` `.nowrap` `.sr-only` `.chrome` | |

## Motion
의미 있는 전환만: 새 주문표가 레일에 걸릴 때 아래로 내려오며 등장(`--dur-base`), 진행 도장 깜빡임, 토스트 올라옴, 주문표 hover 살짝 내려감. reduced-motion이면 0.

## Icons
글자 우선. 아이콘은 폴더·다시 확인·닫기처럼 관례가 있는 곳에만 `src/components/Icons.tsx`의 선 아이콘(1.5px).

## Screen files
- 위 띠 `src/components/TopBar.tsx` + `src/styles/shell.css` (`.bar-btn`, `.pop-menu`) · 맡긴 일 `Orders.tsx` + `orders.css` · 하네스 `HarnessPanel.tsx` + `harness.css`(`.hx-*`) · 스킬 `SkillsPanel.tsx` + `skills.css`(`.skill*`) · 테마 `src/lib/theme.ts`.
- 공통 후보(세 번째 쓰임이 생기면 ui.css로): `.skill` 칸 ≈ `.ticket` 모양, `.bar-btn`/`.pop-menu`.
- 검증 주소(브라우저 mock): `/?folder=<경로>`, `&tab=harness|skills`, `&flows=none`, `/showcase/`.

## 미정
- 레일에 주문표가 수십 장일 때의 묶음(날짜별 접기) — 실제 사용량을 보고.

## Do / Don't
- Do: 상태는 도장(글자+테두리)으로, 한 사실은 한 곳에만(B-24) — 바뀐 파일 수는 상세 마감 줄에만, 레일 주문표엔 도장만.
- Don't: 회색 상자 안에 상자(B-04), 설명을 되풀이하는 부제(B-21), 주 버튼 둘 이상.

## Decisions log
| Date | Decision | Why | Replaces |
|---|---|---|---|
| 2026-12-15 | A안 주문표 레일, ink-only 강조, IBM Plex KR+Condensed | 사용자 선택, 맡긴 일=주문표가 "누가 무엇을 맡겼고 끝났나"를 바로 보여 줌 | 금전출납부(장부) 세계, Pretendard |
| 2026-12-15 | 모든 탭 내용 왼쪽 정렬(같은 여백), 위 띠 전용 토큰 | 자체 점검: 탭마다 시작선이 달랐고 다크에서 띠가 밝게 튐 | — |
| 2026-12-15 | verify 폭 860/1180/1600 | 데스크톱 창 전용(최소 860), 터치 없음 | 기본 400/768/1366 |
