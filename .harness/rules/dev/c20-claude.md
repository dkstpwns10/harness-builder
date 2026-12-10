---
load: always
kind: section
targets: [claude]
---
- Subagent는 `.claude/agents/`에 있다. Reviewer에게는 요구사항 경로, 변경 파일, verify 결과만 넘긴다. FULL 등급에서는 reviewer를 `axis: spec`(`model: opus` 지정)과 `axis: standards`(기본 모델)로 한 메시지에서 병렬 호출한다.
- Workflow skill은 `/feature`, `/bugfix`, `/refactor`, `/investigate`, `/requirements`, `/task-resume`, `/task-done`으로 직접 호출할 수 있다.
