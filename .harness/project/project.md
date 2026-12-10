# Project Info (프로젝트 소유 — `harness-start`로 채운다. 개발 프로젝트는 이어서 `harness-init`)

## 식별
- Name: 하네스 빌더 (가칭)
- 한 줄 설명: 비개발자가 대화로 하네스를 만들어 자기 PC의 Claude Code·Codex·Gemini CLI에 설치해 쓰는 Tauri 데스크톱 앱
- 분야: 소프트웨어 개발 (제품 사실은 `PRODUCT.md`, 시각 체계는 `DESIGN.md`)

## 결과물
- 형태: 앱 코드 — 화면 `src/` (React/TS), 코어 `src-tauri/` (Rust)
- 위치: `src/`, `src-tauri/src/`

## 완료 확인 방법 (task-done이 실행·점검한다)
- `.harness/verify full` PASS. 화면을 바꿨으면 브라우저 미리보기 상태 캡처를 직접 본다. Claude 연동을 바꿨으면 README의 실제 점검(smoke)을 돌린다

## 위험 신호 (하나라도 있으면 FULL — 계획을 보여 주고 기다린다)
- 사용자 전역 설정(~/.claude.json, ~/.codex/config.toml) 변경 · CLI 실행 인자(권한 모드) 변경 · 사용자 파일을 지우거나 덮는 기능

## 프로젝트 고유 규칙 (보기만 해서는 알 수 없는 것만. 반드시 지킬 것은 `.harness/project/rules/*.md`로)
- 앱은 API 키를 받지 않는다. 모든 AI 호출은 사용자가 로그인한 CLI로 한다 (`PRODUCT.md` Positioning)
- 화면 문자열은 `src/i18n/ko.ts`에만 둔다
- 하네스 설치·생성·되돌리기·신뢰는 harnessTemplate의 `harness` 바이너리를 부른다 (직접 구현하지 않는다)

---
## 개발 팩 (소프트웨어 개발일 때만)
### 기술
- 언어/프레임워크: Tauri 2 (Rust), React 19 + TypeScript + Vite 7
- 모듈 구조: 단일 — 화면 `src/`, 코어 `src-tauri/`

### 검증
- 진입점: `.harness/verify quick|full [scope]` (설정: [verify.conf](verify.conf))
- 알려진 baseline 실패: [baseline.md](baseline.md)

### 활성 Skill
- 사용: coding, testing, reviewing, git-rules
- 미사용: (kotlin 제거함)
- 프로젝트 전용 Skill: (없음) — 추가하면 `.harness/project/skills/<name>/SKILL.md`(frontmatter: `name`, `description`)를 만들고 `.harness/sync`를 실행한다.

### 보호 대상 (운영 환경)
- <예: prod DB 호스트명, 운영 클라우드 프로필. guard-bash.sh의 PROD_PATTERN에도 추가>
