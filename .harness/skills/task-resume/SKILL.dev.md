## 개발 팩

- 1단계에서 `current.md`가 없으면 `docs/tickets/*/`에 `Status: OPEN`·`IN PROGRESS` 티켓이 있는지 보고, 있으면 frontier(막는 티켓이 모두 DONE인 것) 목록을 보여 주고 어느 것을 시작할지 묻는다.
- 2단계에서 `.harness/project/codemap.md`도 읽는다.
- 3단계에서 `.harness/memory-check`를 실행하고 `git status`로 실제 변경 상태를 확인한다. "changed since" 경고가 이번 작업과 관련된 항목이면 그 codemap 항목을 실제 파일과 대조한 결과도 함께 알린다.
