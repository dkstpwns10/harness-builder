---
load: always
kind: section
targets: [claude]
---
- 권한 규칙과 Hook은 `.claude/settings.json`에 있다 (`.harness/harness.toml`에서 생성). 개인 설정은 `.claude/settings.local.json`, 개인 지침은 `CLAUDE.local.md`에 둔다 (둘 다 git 제외).
- 작업을 맡길 때는 `Agent` 도구에 `subagent_type: worker`, prompt에는 작업 지시서 경로와 한 줄 요약만 넣는다.
