# 작업 지시서

메인 세션이 `worker` subagent(또는 새 세션)에 일을 맡길 때 쓴다. `.harness/state/briefs/<slug>.md`에 저장하고 경로만 넘긴다. **대화를 옮겨 적지 않는다** — 작업자는 이 파일만 보고 일한다.

```
# 작업 지시서: <제목>
- 등급: LIGHT | STANDARD | FULL · 상위 계획: `.harness/state/current.md` 의 Plan N단계

## 목표
(한두 문장. 무엇을 만들거나 바꾸는가)

## 완료 기준 (작업자가 직접 확인할 수 있는 것만)
- [ ] …

## 대상 (backtick 경로 — 이 밖은 고치지 않는다)
- `…`

## 지킬 것
- 규칙: (해당 규칙·skill·workflow 파일 경로)
- 이 작업에서 특히: (한두 줄)

## 하지 말 것
- …

## 참고 (필요한 사실만)
- …

## 보고
`.harness/templates/handoff.md` — Changed Files, Verified / Not Verified, 남은 질문. 과정 설명은 빼고 짧게.
```

메인 세션의 검토: 보고를 믿지 않고 Changed Files를 직접 열어 완료 기준과 대조한다. 어긋나면 이 지시서를 고쳐 다시 맡긴다 (같은 작업자에게 대화로 덧붙이지 않는다 — context가 다시 커진다).
