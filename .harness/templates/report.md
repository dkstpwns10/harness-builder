# 완료 판정 보고

```
STATUS: DONE | BLOCKED | NEEDS USER DECISION
Task / Triage / Workflow:

## 요청 충족
| 요청 항목 | 충족 | 근거 (결과물의 어느 부분 / 확인 방법) |

## 확인
완료 확인 방법: (project.md의 방법과 실행·점검 결과, 없으면 "정해진 방법 없음 — 직접 열어 확인")
(개발 팩) VERIFY: (마지막 VERIFY 줄 그대로)
(개발 팩) EVIDENCE: (`.harness/verify status`의 출력 그대로 — FRESH여야 한다)
(개발 팩) INTEGRITY: (경고 목록과 각각의 정당성, 없으면 "경고 없음")
(개발 팩) Baseline 대비 새 실패: 없음 | …

## Review
(개발 팩: 수행 여부와 BLOCKER/MAJOR 처리 결과. LIGHT는 "자체 diff 점검". 그 밖: 생략)

## 바뀐 파일

## 확인하지 못한 것 / 남은 위험 / Open Questions

## Workflow 축소 기록
(없으면 생략. 예: Downgraded FULL→STANDARD, accepted risk: …)

## Next
(사용자가 할 일: 검토, 결정 사항, commit 여부)
```

"(개발 팩)" 줄은 개발 팩을 켠 경우에만 쓴다. BLOCKED / NEEDS USER DECISION이면 [중단 보고 형식](../workflows/escalation.md#중단-보고-형식)을 함께 쓴다.
