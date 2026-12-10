---
load: when
when: context=full
kind: rule
---
**메인 세션이 거의 찼다**: 새 작업에 들어가기 전에 `.harness/state/current.md`를 지금 상태로 갱신하고(Next 포함), 사용자에게 새 세션을 열거나 `/compact`로 줄이자고 **권한다** — 직접 실행하지 않고, 사용자가 원하지 않으면 그대로 이어 간다. 이어 가는 동안 작업은 크기와 상관없이 [작업 지시서](.harness/templates/brief.md)로 `worker`에 맡긴다.
