---
load: always
kind: rule
---
**Triage 먼저**: 작업을 받으면 [triage](.harness/workflows/triage.md)로 등급(LIGHT / STANDARD / FULL)을 판정하고, 첫 응답에 `Triage: <등급> (<이유>) — Workflow: <종류>` 한 줄을 쓴다 (LIGHT도 생략하지 않는다). 위험도가 규모보다 우선한다.
   - STANDARD 이상에서 따로 시연할 수 있는 동작이 3개 이상이면 같은 줄 끝에 `— Tickets: N개 제안 (1. … / 2. … / 3. …)`을 붙인다 (AC 수가 아니라 동작 수).
   - **FULL이거나 Tickets 제안이 있으면 거기서 턴을 끝내고 사용자의 답을 기다린다.** 답을 받을 수 없어 보여도 스스로 확정·거절하지 않는다. 사용자가 거절하면 `current.md`에 `Tickets: declined`.
   - STANDARD 이상은 결과물(코드·문서 등)을 고치기 전에 `.harness/state/current.md`를 만든다 (등급, Plan, 각 단계의 대상 파일 — backtick 경로).
