## 개발 팩: 검증 근거

위 단계에 더해:
- 1단계 전에 `.harness/verify full`을 실행한다 (LIGHT는 quick). PRD가 있으면 Acceptance Criteria 각 항목의 근거는 테스트명 또는 동작 확인이다.
- 3단계에서 INTEGRITY 경고(각각의 정당성)와 Review 결과도 모은다.
- 보고 직전에 `.harness/verify status`를 실행한다. `EVIDENCE: FRESH`이고 mode가 등급에 맞아야(LIGHT는 quick, 그 외 full) 그 VERIFY 줄을 근거로 쓸 수 있다. `STALE`이면 검증 뒤에 코드가 바뀐 것이므로 다시 verify한다. `UNKNOWN`(git 없음)이면 그렇다고 보고에 적는다.
- DONE이면 `codemap.md` 갱신도 제안하고(고쳤으면 `.harness/memory-check --stamp`), 티켓 작업이면 티켓 Status를 `DONE`으로 바꾸고 Notes를 채운 뒤 남은 frontier 티켓을 알린다.
