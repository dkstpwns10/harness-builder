# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Tauri 2 데스크톱 앱. 화면은 WebView 안의 웹 UI이고 Linux·macOS·Windows에서 같은 디자인 언어를 쓴다.)

## Stack

Tauri 2 (Rust 코어) + React + TypeScript + Vite. Rust·Tauri는 사용자가 정했고(2026-12-10), 화면 프레임워크는 delegated: React — 생태계가 가장 넓고 Tauri 공식 템플릿이 있어서.

## Users

1차: 만든 사람 본인과 주변 지인. AI 코딩 에이전트(Claude Code, Codex, Gemini CLI)를 잘 쓰고 싶지만 "하네스"(지침·규칙·skill·권한 설정)를 직접 만들기 어려워하는 **비개발자**가 중심이다. 글쓰기(웹소설), 연구·정리, 사무, 장사·고객 응대 등 개발 외 분야 사람도 포함한다. 각자 자기 PC에서, 자기 계정(구독)으로 로그인한 CLI를 쓴다.

지인 베타 후 공개 배포 여부를 정한다 (미정).

## Product Purpose

대화(인터뷰)로 자기 일에 맞는 하네스를 만들고, 자기 PC의 Claude Code·Codex·Gemini CLI에 설치해 쓰게 한다. 터미널을 몰라도 하네스를 만들고, 고치고, 시험하고, 되돌릴 수 있으면 성공이다.

## Positioning

앱 자체는 AI를 부르지 않는다 — 인터뷰도 작업도 사용자가 이미 로그인한 CLI가 한다 (API 키를 받지 않는다). 하네스는 도구 중립 원본 하나(`harness.toml` + 규칙 파일)에서 각 CLI 형식으로 생성되며, 각 규칙이 어느 CLI에서 어느 수준으로 강제되는지(도구가 막음 / 스크립트가 막음 / 지침뿐)를 숨기지 않고 보여 준다. 기반은 harnessTemplate 0.3.0과 그 `harness` 바이너리다.

## Operating Context

- 사용자는 작업 폴더(원고 폴더, 프로젝트 폴더)를 하나 골라 그 안에서 일한다.
- 앱은 CLI를 자식 프로세스로 실행하고 출력 스트림(`claude -p --output-format stream-json` 등)을 받아 채팅으로 보여 준다.
- 하네스 설치·생성·되돌리기·신뢰 등록은 `harness` 바이너리(install / generate / restore / trust)를 부른다.
- 홈 화면에서 오래 머무는 작업 도구다: 몇 시간씩 원고·문서 작업을 하며 채팅을 주고받는다.

## Capabilities and Constraints

- M0 (지금): CLI 설치·로그인 감지, 작업 폴더 선택, Claude와 채팅(실시간 답변, 도구 사용 표시).
- 이후(계획서): 인터뷰로 하네스 생성(M2), 스킬 추천·검사·설치와 Gemini(M3), 지인 베타(M4).
- 서버·계정 시스템·결제 없음. 사용자 전역 설정(신뢰 등록 등)은 동의를 받은 뒤에만 바꾼다.
- 위험한 일(삭제, 발송, 작업 폴더 밖 수정)은 하네스가 막거나 되돌릴 수 있게 한다.

## Brand Commitments

이름은 가칭 "하네스 빌더" (미정). UI 언어는 한국어 먼저, 문자열은 처음부터 분리한다.

## Evidence on Hand

없음. 사용 후기·사용자 수·성능 수치를 만들어 넣지 않는다.

## Product Principles

1. 터미널 없이: 모든 동작은 버튼과 대화로 끝나야 한다. 명령어를 복사하라고 하지 않는다.
2. 정직한 강제 수준: 지켜질지 모르는 규칙을 지켜지는 것처럼 보이지 않는다.
3. 되돌릴 수 있게: AI가 바꾼 것은 언제든 목록에서 골라 되돌린다.
4. 사용자의 계정과 파일은 사용자 것: 앱은 키를 받지 않고, 전역 설정은 동의 후에만 바꾼다.

## Accessibility & Inclusion

(추론) 비개발자·중장년 지인 포함 가능 → 본문 15px 이상, 대비 WCAG AA, 키보드만으로 조작 가능, 상태를 색만으로 전달하지 않는다.
