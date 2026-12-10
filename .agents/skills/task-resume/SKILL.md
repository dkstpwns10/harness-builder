---
name: task-resume
description: 새 세션에서 진행 중이던 하네스 작업을 .harness/state/current.md 로부터 재개한다. 사용자가 이어서 하자거나 이전 작업 재개를 요청할 때 사용.
---

1. `.harness/state/current.md`를 읽는다. 없으면 그렇다고 말하고 종료.
2. 거기 적힌 요구사항·계획 파일만 읽는다. 이전 대화는 없다고 가정한다.
3. 기록과 실제를 대조한다: 적힌 파일이 있는가, 체크된 단계의 결과가 실제로 보이는가, 적히지 않은 변경이 있는가. 어긋나는 점이 있으면 먼저 알린다.
4. 현재 단계와 다음 행동 한 가지를 요약해 사용자 확인을 받은 뒤 이어서 진행한다.

## 개발 팩

- 1단계에서 `current.md`가 없으면 `docs/tickets/*/`에 `Status: OPEN`·`IN PROGRESS` 티켓이 있는지 보고, 있으면 frontier(막는 티켓이 모두 DONE인 것) 목록을 보여 주고 어느 것을 시작할지 묻는다.
- 2단계에서 `.harness/project/codemap.md`도 읽는다.
- 3단계에서 `.harness/memory-check`를 실행하고 `git status`로 실제 변경 상태를 확인한다. "changed since" 경고가 이번 작업과 관련된 항목이면 그 codemap 항목을 실제 파일과 대조한 결과도 함께 알린다.
