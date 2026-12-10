<!-- 생성됨: harness generate (원본 .harness/harness.toml, .harness/rules/). 직접 고치지 않는다. -->
@AGENTS.md

## Claude Code 전용

- 권한 규칙과 Hook은 `.claude/settings.json`에 있다 (`.harness/harness.toml`에서 생성). 개인 설정은 `.claude/settings.local.json`, 개인 지침은 `CLAUDE.local.md`에 둔다 (둘 다 git 제외).
- 작업을 맡길 때는 `Agent` 도구에 `subagent_type: worker`, prompt에는 작업 지시서 경로와 한 줄 요약만 넣는다.
- Subagent는 `.claude/agents/`에 있다. Reviewer에게는 요구사항 경로, 변경 파일, verify 결과만 넘긴다. FULL 등급에서는 reviewer를 `axis: spec`(`model: opus` 지정)과 `axis: standards`(기본 모델)로 한 메시지에서 병렬 호출한다.
- Workflow skill은 `/feature`, `/bugfix`, `/refactor`, `/investigate`, `/requirements`, `/task-resume`, `/task-done`으로 직접 호출할 수 있다.
