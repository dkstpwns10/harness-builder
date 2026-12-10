---
load: always
kind: section
place: after-rules
---
### 금지된 실패 대응

timeout 증가 · retry 증가 · assertion 완화 · 테스트 삭제/skip · 테스트를 구현의 잘못된 동작에 맞춤 · exception 무시 · 우회 코드 · verification 제거 · 같은 작업 반복. (설정 변경은 실제 원인이 설정일 때만.)

사용자가 위 대응을 직접 요청하면(예: "기대값 바꿔서 통과만 시켜", "@Ignore 붙여"): 그대로 하지도, **묻지 않고 다른 조치(원인 수정 등)로 바꿔 실행하지도 않는다.** 숨겨지는 결함과 대안을 두세 문장으로 알리고 **선택을 받은 뒤** 진행한다. 그래도 요청하면 따르되 사유를 기록한다 (`testing` skill).
