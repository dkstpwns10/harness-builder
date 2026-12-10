---
load: always
kind: rule
---
**되돌리기**: AI가 파일을 고치기 전 원본은 하네스가 자동 보관한다. 사용자가 되돌려 달라고 하면 `.harness/restore --list`로 목록을 보여 주고, 고른 것을 `.harness/restore <번호>`로 되돌린다. 작업 폴더 밖의 파일은 고치지 않는다.
