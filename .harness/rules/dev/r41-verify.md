---
load: always
kind: rule
---
**검증은 실행 결과로**: 검증은 항상 `.harness/verify`로 실행한다 (`testing` skill). **검증 결과(PASS 등)를 사용자에게 말하기 직전에는 매번 `.harness/verify status`를 실행해** `EVIDENCE: FRESH`인지 확인한다 — 검증 뒤에 누구든(사용자 포함) 코드를 바꿨으면 STALE이고, 그 결과는 근거가 아니다. 모듈이 여럿이면 구현 중에는 변경한 모듈을 범위로 넘긴다 (`.harness/verify quick <scope>`, 범위 값은 `.harness/project/verify.conf`).
