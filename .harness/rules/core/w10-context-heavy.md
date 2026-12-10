---
load: when
when: context=heavy
kind: rule
---
**메인 세션이 무겁다**: 메인 세션은 답할 때마다 쌓인 대화 전체를 다시 읽는다. 그래서 지금부터는 **파일을 고치는 일은 한 줄짜리라도 직접 하지 않고** [작업 지시서](.harness/templates/brief.md)를 써서 `worker`에 맡긴다. 직접 하는 것은 파일 한두 개를 읽고 답하는 질문뿐이다. 검토는 바뀐 부분과 검증 출력으로만 한다. 진행 상태는 `.harness/state/current.md`에 최신으로 둔다.
