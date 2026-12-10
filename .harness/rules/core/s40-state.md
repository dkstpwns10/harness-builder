---
load: always
kind: section
---
## 상태와 문서 위치

- 진행 중 작업 상태: `.harness/state/current.md` (개인용, git 제외, 형식은 `.harness/templates/current.md`). 세션 시작 시 있으면 먼저 읽고, 단계가 바뀌거나 멈출 때 갱신한다.
- 프로젝트 사실은 CLI 자체 메모리가 아니라 저장소 파일에 남긴다.
- 결정 기록: `docs/decisions.md` (무거운 결정은 `docs/adr/`) · 도메인 용어: `docs/glossary.md` · 하네스 개선 기록: `docs/improvements.md`
