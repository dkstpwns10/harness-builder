---
name: 하네스
platforms: [tauri]
primary-device: desktop window 1180×780 (min 860×560)
stack: React 19 + Vite, plain CSS (no Tailwind)
tokens: src/styles/tokens.css
showcase: showcase/index.html (vite dev: /showcase/)
index: components-index.md
updated: 2026-12-15
---

# Design — 하네스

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
Chosen (2026-12-15 2차): **"우리 어디 가"(데이트스팟 v3) 디자인 언어를 데스크톱 도구로 옮김** — 사용자가 "죄다 구림"으로 1차(A안 주문표 레일 포함 주방 시안 3개)를 기각하고 데이트스팟 v3가 마음에 든다고 지목. 기준 화면: `~/workspace/datespot/.design/v3-shots/`, 기준 문서: `~/workspace/datespot/web3/DESIGN.md`.
특징: 흰 바탕 + 따뜻한 회색, 강조는 잉크(검정) 채움 하나, 알약 탭·칩, 굵은 줄·테두리 상자 없음, 모서리 8/12/16, Pretendard, 넉넉한 여백, 상태는 작은 글씨(기호+낱말).
Rejected: 1차 주방 시안 3개 — 비유를 겉모양으로만 입혀 완성도가 낮음(회색 위 회색, 테두리 상자 남발, 약한 글자 위계). 기록: `.design/directions/`.

## Tokens (values in `src/styles/tokens.css`)
- Neutral: 흰 바탕 + 따뜻한 회색(hue 75–85, C ≤ 0.009). surface = 채운 칸·보조 버튼·입력, surface-2 = 누름, raised = 메뉴·대화상자.
- Accent: **ink-only** — 주 버튼·선택 탭·선택 칩·토스트 = 잉크(라이트 검정 / 다크 거의 흰색). focus도 잉크. 다른 채도 없음.
- AI 색(개성, 데이트스팟의 사람 색에 해당): `--color-ai1*` Claude Code 흙빛 주황, `--color-ai2*` Codex 청록 — 칠/ink/tint. 아바타 `클`/`코`, AI 고르기 칩, 답 머리, 끝낸 일 줄, 완료 체크. 그 밖엔 채도 없음.
- Status(작은 글씨로만): success(완료·통과·연결) · warning · danger(실패·위험) · info. 옛 이름 stamp/rail/bar는 호환용 별칭.
- Radius sm 8 · md 12(버튼·입력·칸) · lg 16(대화상자·큰 칸) · full(탭·칩). 그림자는 뜨는 것만(1 선택된 칸·스위치 손잡이, 2 메뉴·토스트, 3 대화상자), 다크는 hairline.
- Themes: system default, `html[data-theme]`로 앱에서 고정. 둘 다 `color.mjs check` 통과.

## Type
Pretendard Variable 하나(앱에 포함). 숫자는 body 전체 tabular. 굵기 400/500/600.
Scale: xs 12 · sm 13 메타 · md 15 본문 · lg 17 구역 제목 · xl 20 대화상자 제목 · 2xl 24 화면 제목 · 3xl 28. Leading 1.45/1.45/1.5/1.4/1.35/1.3/1.25, 읽는 답 1.7. Tracking lg −0.015em, xl·2xl −0.02em.

## Korean rules in effect
- keep-all + overflow-wrap(ui.css 바탕), 제목 balance, 본문 pretty. 버튼·탭 nowrap.
- 시각 `오후 2:19`(초까지는 상세 단계에서만 `2:19:05`), 날짜 `12월 15일`, 개수 `파일 3개`, 걸린 시간 `41초`.
- 해요체. 버튼은 동사형 짧게("되돌리기", "주문표 걸기"). 오류 = 무엇이 + 어떻게. B-20 단어 금지.

## Layout
- 하네스가 주인공(2026-12-15 사용자: "하네스 만들려고 만든 앱인데 메인이 아닌 느낌"). 탭(알약) = **내 하네스**(기본) · 규칙 · 흐름 · 스킬 · 써 보기.
- 위 띠(`--bar-h` 60, 흰 바탕 + hairline): 마크+워드마크 · 탭 · 연결된 AI(클/코 아바타, 메뉴) · 폴더 알약 버튼 · 테마. 창은 스크롤하지 않고 내용 칸만.
- 내 하네스: 폴더 이름 + 한 줄 → 완성 단계 6칸(설치·AI 등록·내 일 인터뷰·흐름(선택)·스킬(선택)·시험) → 다음 한 걸음 카드(주 버튼 하나) → 구성 4칸(규칙·흐름·스킬·안전장치 숫자) → AI별 적용 상태 → 이어서 할 일.
- 규칙·흐름·스킬: 화면 제목(2xl) + 구역(줄 없음, 사이 space-8). 채운 칸은 독립 물건에만(B-04).
- 써 보기: 대화형 한 단(요청 → AI가 한 일 → 답 → 마감 줄) + 아래 고정 입력 + 오른쪽 칸. 대화가 비면 끝낸 일 기록(날짜별)·이어서 할 일. AI에게 보내는 버튼은 어느 탭에서든 보낸 뒤 써 보기로 이동.

## Components (`src/styles/ui.css`, 클래스)
| Component | Class | Variants / states |
|---|---|---|
| Button | `.btn` | `-primary` `-quiet` `-danger` `-sm` `-lg`; hover active focus disabled `.is-loading` |
| Icon button | `.icon-btn` | aria-label 필수 |
| Link | `.link` | 문장 안 행동 |
| Field | `.field` `.field-label` `.input` `.textarea` `.select` `.field-help` `.field-error` | focus, `aria-invalid`, readonly, disabled |
| Choice | `.radio` `.check` `.switch` (+`.sub`) | on off disabled |
| Status text | `.stamp` | `-done` `-run` `-fail` `-ok` `-warn` `-idle` — 작은 글씨, 기호+낱말, 상자 없음 |
| Chip | `.chips` > `.chip` | `.on`/`[aria-pressed]` 잉크 채움 |
| Lamp | `.lamp` | `.off` `.warn` — 연결된 AI |
| Tabs | `.tabs` `.tab[aria-selected]` | 위 띠 위에서 |
| Row | `.row` (`button.row`) | `[aria-selected]` `.is-disabled`, `.grow` `.ellipsis` |
| Section head | `.section-head` (+`.aside`) | |
| Request cell | `.ticket` (`.no` `.when` `.ask` + `.stamp`) | 채운 칸, `[aria-current]` 흰 바탕+잉크 테두리 |
| Toast | `.toasts` > `.toast` | `-error` (+ `.link` 행동) |
| Dialog / menu | `.overlay` > `.dialog` (`.actions`), `.menu` | |
| States | `.empty` `.skeleton` `.notice` | notice `-error` `-warn` `-info` `-ok` |
| Utils | `.num` `.muted` `.nowrap` `.sr-only` `.chrome` | |

## Motion
의미 있는 전환만: 새 주문표가 레일에 걸릴 때 아래로 내려오며 등장(`--dur-base`), 진행 도장 깜빡임, 토스트 올라옴, 주문표 hover 살짝 내려감. reduced-motion이면 0.

## Brand
- 이름 **하네스**(2026-12-15 사용자 선택, 이전 "하네스 빌더"). 워드마크: Pretendard 800(`--weight-heavy`), 자간 −0.035em(`--tracking-mark`), 마크 왼쪽.
- 마크: 서로 걸린 두 고리 — 주황(ai1, Claude Code)·청록(ai2, Codex). 위 교차점은 청록, 아래는 주황이 위. `src/components/Mark.tsx`(토큰 색), 앱 아이콘 `src-tauri/icons/`(흰 둥근 타일), `public/favicon.svg`.
- 설치 파일 이름·식별자(productName `harness-builder`, `dev.harnessbuilder.app`)는 그대로 — 바꾸면 기존 설치와 갈라지고 한글 파일 이름은 MSI 빌드 확인이 필요.

## Icons
글자 우선. 아이콘은 폴더·다시 확인·닫기처럼 관례가 있는 곳에만 `src/components/Icons.tsx`의 선 아이콘(1.5px).

## Screen files
- 위 띠 `TopBar.tsx`+`shell.css` · 내 하네스 `HomePanel.tsx`+`home.css` · 규칙 `RulesPanel.tsx` · 흐름 `FlowsPanel.tsx` · 설치/신뢰 `SetupCards.tsx`(+`harness.css`) · 스킬 `SkillsPanel.tsx`+`skills.css` · 써 보기 `Orders.tsx`·`OrdersHome.tsx`+`orders.css` · 기록 `src/lib/history.ts` · 마크 `Mark.tsx` · AI 아바타 `Avatar.tsx`.
- 공통 후보(세 번째 쓰임이 생기면 ui.css로): `.skill` 칸 ≈ `.ticket` 모양, `.bar-btn`/`.pop-menu`.
- 검증 주소(브라우저 mock): `/?folder=<경로>`, `&tab=rules|flows|skills|try`, `&stage=1..6`(완성 단계), `&seed=history`(끝낸 일), `&flows=none`, `/showcase/`.

## 미정
- 레일에 주문표가 수십 장일 때의 묶음(날짜별 접기) — 실제 사용량을 보고.

## Content
- 범용 앱: 예시·mock·문구는 누구나 하는 일(보고서, 회의록, 표, 사진·파일 정리, 이메일)만. 소설·원고 같은 특정 분야 낱말 금지(사용자 지적 2026-12-15).

## Do / Don't
- Do: 상태는 도장(글자+테두리)으로, 한 사실은 한 곳에만(B-24) — 바뀐 파일 수는 상세 마감 줄에만, 레일 주문표엔 도장만.
- Don't: 회색 상자 안에 상자(B-04), 설명을 되풀이하는 부제(B-21), 주 버튼 둘 이상.

## Decisions log
| Date | Decision | Why | Replaces |
|---|---|---|---|
| 2026-12-15 | A안 주문표 레일, ink-only 강조, IBM Plex KR+Condensed | 사용자 선택, 맡긴 일=주문표가 "누가 무엇을 맡겼고 끝났나"를 바로 보여 줌 | 금전출납부(장부) 세계, Pretendard |
| 2026-12-15 | 1차(주방 주문표) 기각 → 데이트스팟 v3 언어로 전환, Pretendard | 사용자: "죄다 구림", 데이트스팟이 마음에 듦 | A안 토큰·IBM Plex |
| 2026-12-15 | 탭 구조를 하네스 중심으로(내 하네스 첫 화면, 맡긴 일 → 써 보기) | 사용자 지적 "메인이 아닌 느낌" | 맡긴 일 첫 화면 |
| 2026-12-15 | 이름 하네스 + 걸린 두 고리 마크 | 사용자: "A안 로고에 B안의 이름" | 하네스 빌더 |
| 2026-12-15 | AI 두 색(클/코), 끝낸 일 기록·이어서 할 일 홈, 범용 예시 | 사용자: "특색이 없어졌어", 완료·이어서 할 일 표시 요청, "범용이라니까" | — |
| 2026-12-15 | 모든 탭 내용 왼쪽 정렬(같은 여백), 위 띠 전용 토큰 | 자체 점검: 탭마다 시작선이 달랐고 다크에서 띠가 밝게 튐 | — |
| 2026-12-15 | verify 폭 860/1180/1600 | 데스크톱 창 전용(최소 860), 터치 없음 | 기본 400/768/1366 |
