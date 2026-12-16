//! 하네스 빌더 코어. 화면(WebView)은 아래 명령을 invoke로 부르고, Claude 출력은 "turn-event" 이벤트로 받는다.

pub mod cli;
pub mod harness;
pub mod proc;
pub mod skills;
pub mod start;
pub mod newskill;
pub mod stream;
pub mod textfill;

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use stream::{Parser, UiEvent};
use tauri::{Emitter, State};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::process::Command;
use tokio::sync::{mpsc, Notify};
use std::collections::HashMap;

/// 진행 중인 턴을 멈추는 신호 (한 번에 한 턴).
#[derive(Default)]
pub struct TurnControl {
    stop: Arc<Notify>,
    /// 진행 중인 Claude 턴에 승인 답을 보내는 통로 (턴마다 새로 만든다)
    answers: std::sync::Mutex<Option<mpsc::UnboundedSender<Answer>>>,
}

/// 승인 카드에 대한 사용자의 답.
#[derive(Debug, Clone)]
pub struct Answer {
    pub request_id: String,
    pub allow: bool,
    pub message: String,
}

/// Claude Code 권한 수준 → CLI 권한 모드. 모르는 값은 기본(파일 고치기는 알아서).
pub fn claude_mode(level: &str) -> &'static str {
    match level {
        "ask" => "default",
        "plan" => "plan",
        "all" => "bypassPermissions",
        _ => "acceptEdits",
    }
}

/// Codex 권한 수준 → sandbox_mode. 모르는 값은 작업 폴더 안에서만 고치기.
pub fn codex_sandbox(level: &str) -> &'static str {
    match level {
        "read" => "read-only",
        "all" => "danger-full-access",
        _ => "workspace-write",
    }
}

/// 승인 답을 Claude Code가 읽는 control_response 한 줄로 만든다.
pub fn approval_line(a: &Answer, input: &serde_json::Value) -> String {
    let response = if a.allow {
        serde_json::json!({"behavior": "allow", "updatedInput": input})
    } else {
        let m = if a.message.trim().is_empty() { "사용자가 거절했어요." } else { a.message.trim() };
        serde_json::json!({"behavior": "deny", "message": m})
    };
    serde_json::json!({"type": "control_response", "response": {"subtype": "success", "request_id": a.request_id, "response": response}}).to_string()
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct TurnEvent {
    turn_id: String,
    event: UiEvent,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderInfo {
    exists: bool,
    name: String,
    harness: bool,
    harness_version: Option<String>,
}

#[tauri::command]
async fn detect_clis() -> Vec<cli::CliStatus> {
    let (a, b, c) = tokio::join!(cli::status("claude"), cli::status("codex"), cli::status("gemini"));
    vec![a, b, c]
}

#[tauri::command]
fn inspect_folder(dir: String) -> FolderInfo {
    let p = Path::new(&dir);
    FolderInfo {
        exists: p.is_dir(),
        name: p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or(dir.clone()),
        harness: p.join(".harness/template.lock").is_file() || p.join(".harness/harness.toml").is_file(),
        harness_version: std::fs::read_to_string(p.join(".harness/VERSION")).ok().map(|v| v.trim().to_string()),
    }
}

/// 앱이 보내는 모든 턴에 붙이는 안내: 사용자에게 고르게 할 때 쓰는 선택 블록 형식 (화면이 버튼 카드로 그린다).
pub const CHOICE_GUIDE: &str = "사용자가 직접 골라야 하는 갈림길일 때만, 답 맨 끝에 아래 형식의 블록을 쓴다. 고를 필요 없는 일에는 쓰지 않는다.\n```선택\n질문: 보고서 표는 어떤 순서로 정리할까요?\n- 거래처 이름순 (추천) | 찾기 쉬워요\n- 매출 많은 순 | 중요한 곳이 먼저 보여요\n```\n규칙: 펜스 언어는 선택, 첫 줄은 `질문:`(여러 개 고르게 하려면 `질문(여러 개):`), 선택지는 `- 라벨 | 설명` 2~4개(설명은 생략 가능). 추천은 하나에만 라벨 끝에 `(추천)`. 질문을 여러 개 하면 모든 질문을 빠짐없이 각각 블록으로 쓴다(질문마다 블록 하나). 본문에는 질문이나 선택지를 번호 목록으로 따로 쓰지 않는다. '기타'·'직접 입력' 선택지는 넣지 않는다 — 앱이 적는 칸을 따로 준다. 고를 수 없고 적어서 답해야 하는 질문(이름·숫자·주소 등)도 본문에 쓰지 말고 블록으로: 첫 줄 `질문(적기): 경쟁사 이름을 적어 주세요`, 다음 줄 `- 예: 커피 – 스타벅스, 메가커피`(예시 한 줄, 생략 가능). 블록 뒤에는 아무것도 쓰지 않는다.";

/// 앱 안에서 대화 중임을 알리는 안내: 한국어만, 터미널 명령 금지, Triage 줄 금지.
pub const APP_GUIDE: &str = "너는 지금 하네스 앱 안에서 비개발자 사용자와 대화 중이다. ① 중간 진행 문장을 포함해 모든 글을 한국어로 쓴다. ② 규칙이나 스킬을 바꾸면 앱이 답이 끝난 뒤 자동으로 반영(generate·sync)한다. 사용자에게 터미널 명령을 실행하라고 시키지 말고, 필요하면 \"앱이 바로 반영해요\"라고만 말한다. ③ \"Triage: …\" 줄은 쓰지 않는다. 등급 판단은 속으로만 한다. ④ 사용량을 아낀다: 끝나면 한 일과 결과만 두세 줄로 쓴다. 바뀐 파일 목록과 점검 결과는 앱이 보여 주니 되풀이하지 않는다. 같은 파일을 다시 읽지 않는다.";

/// 엔진에 붙이는 앱 안내 전체 (앱 안내 + 선택 블록 형식).
pub fn app_instructions(asks: bool) -> String {
    if asks {
        format!("{APP_GUIDE}\n{APPROVAL_GUIDE}\n\n{CHOICE_GUIDE}")
    } else {
        format!("{APP_GUIDE}\n\n{CHOICE_GUIDE}")
    }
}

/// 물어보기 계열 권한 모드에서만 붙인다: 승인이 필요한 도구도 그냥 쓰면 앱이 사용자에게 묻는다.
pub const APPROVAL_GUIDE: &str = "승인이 필요한 도구(웹 검색·웹 읽기·명령 실행 등)는 그냥 써도 된다 — 앱이 사용자에게 승인 카드로 묻는다. 사용자에게 터미널에서 직접 실행하라고 시키지 않는다. 거절되면 같은 일을 다른 방법으로 할 수 있는지 제안한다.";

/// 앱 대화에서 Claude가 쓰는 도구 (하네스 skill·worker·계획 모드 포함). 그 밖의 도구 설명은 매 턴 읽히는 양만 늘린다.
pub const CLAUDE_TOOLS: &str = "Read,Write,Edit,Glob,Grep,Bash,WebSearch,WebFetch,Skill,Agent,ExitPlanMode";

/// Claude Code를 한 번 실행하고 출력 줄마다 sink로 화면 이벤트를 넘긴다. 멈춤 신호가 오면 프로세스를 끝낸다.
pub async fn run_claude(
    claude: &Path,
    dir: &Path,
    prompt: &str,
    session: Option<&str>,
    level: &str,
    answers: mpsc::UnboundedReceiver<Answer>,
    stop: Arc<Notify>,
    sink: impl FnMut(UiEvent),
) {
    let mut cmd = Command::new(claude);
    cmd.args(["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--permission-prompt-tool", "stdio", "--permission-mode", claude_mode(level), "--append-system-prompt", &app_instructions(matches!(level, "ask" | "edits" | "plan"))]);
    // 사용량 절약: 하네스가 쓰는 도구만 켜고, 이 컴퓨터의 MCP 서버 도구 설명은 싣지 않는다 (실측: 한 턴에 읽는 양 약 24% 감소)
    cmd.args(["--tools", CLAUDE_TOOLS, "--strict-mcp-config"]);
    if let Some(s) = session.filter(|s| !s.is_empty()) {
        cmd.args(["--resume", s]);
    }
    cmd.current_dir(dir);
    let mut parser = Parser::default();
    run_engine(cmd, "Claude Code", prompt, Some(answers), |_| None, move |l| parser.line(l), stop, sink).await;
}

/// Codex를 한 번 실행한다 (비대화형, 쓰기는 작업 폴더 안만, 승인 묻기 없음). 이어 말하기는 세션 id로 resume.
/// bypass_hook_trust: 하네스 파일이 승인된 상태일 때만 true — 하네스 시작 안내(SessionStart hook)가 돌게 한다.
pub async fn run_codex(
    codex: &Path,
    dir: &Path,
    prompt: &str,
    session: Option<&str>,
    bypass_hook_trust: bool,
    level: &str,
    stop: Arc<Notify>,
    sink: impl FnMut(UiEvent),
) {
    let mut cmd = Command::new(codex);
    cmd.arg("exec");
    let session = session.filter(|s| !s.is_empty());
    if session.is_some() {
        cmd.arg("resume");
    }
    cmd.args(["--json", "--skip-git-repo-check", "-c", &format!("sandbox_mode=\"{}\"", codex_sandbox(level)), "-c", "approval_policy=\"never\""]);
    cmd.arg("-c").arg(format!("developer_instructions={}", serde_json::to_string(&app_instructions(false)).unwrap_or_default())); // JSON 문자열은 TOML 문자열로도 유효
    if bypass_hook_trust {
        cmd.arg("--dangerously-bypass-hook-trust");
    }
    cmd.arg("--");
    if let Some(s) = session {
        cmd.arg(s);
    }
    cmd.arg("-").current_dir(dir); // "-" = 프롬프트를 표준 입력에서 읽는다
    let mut parser = stream::CodexParser::default();
    run_engine(cmd, "Codex", prompt, None, |_| None, move |l| parser.line(l), stop, sink).await;
}

/// Gemini CLI를 한 번 실행한다 (비대화형). 파일 고치기는 자동 승인(auto_edit), 셸 같은 그 밖의 도구는 Gemini 기본 정책에 맡긴다
/// (비대화형에서는 승인을 물을 수 없어 거부된다). 신뢰 안 된 폴더에서 `--skip-trust`로 하네스 hook을 끈 채 돌리지 않는다.
/// 프롬프트는 표준 입력으로 넘긴다 (`-p ""` + stdin = 입력 앞에 붙는다). 이어 말하기는 `--resume <세션 id>`.
pub async fn run_gemini(
    gemini: &Path,
    dir: &Path,
    prompt: &str,
    session: Option<&str>,
    stop: Arc<Notify>,
    sink: impl FnMut(UiEvent),
) {
    let mut cmd = Command::new(gemini);
    cmd.args(["-p", "", "--output-format", "stream-json", "--approval-mode", "auto_edit"]);
    if let Some(s) = session.filter(|s| !s.is_empty()) {
        cmd.args(["--resume", s]);
    }
    cmd.current_dir(dir);
    let mut parser = stream::GeminiParser::default();
    run_engine(cmd, "Gemini CLI", prompt, None, gemini_explain, move |l| parser.line(l), stop, sink).await;
}

/// Gemini가 남긴 오류 글을 쉬운 말로 바꾼다 (모르면 None → 원문 끝부분을 그대로 보인다).
fn gemini_explain(err: &str) -> Option<String> {
    let low = err.to_lowercase();
    if low.contains("trusted directory") || low.contains("untrusted") {
        return Some(GEMINI_TRUST_HELP.into());
    }
    if low.contains("auth method") || low.contains("gemini_api_key") || low.contains("login") {
        return Some("Gemini CLI에 로그인되어 있지 않아요. 터미널에서 gemini를 한 번 실행해 로그인한 뒤 다시 해 주세요.".into());
    }
    None
}

const GEMINI_TRUST_HELP: &str = "이 폴더가 Gemini CLI에 믿을 수 있는 폴더로 등록되어 있지 않아요. 하네스 탭의 '등록하기'를 눌러 등록한 뒤 다시 보내 주세요.";

async fn run_engine(
    mut cmd: Command,
    label: &str,
    prompt: &str,
    mut answers: Option<mpsc::UnboundedReceiver<Answer>>,
    explain: fn(&str) -> Option<String>,
    mut parse: impl FnMut(&str) -> Vec<UiEvent>,
    stop: Arc<Notify>,
    mut sink: impl FnMut(UiEvent),
) {
    proc::quiet(&mut cmd);
    cmd.stdin(std::process::Stdio::piped()).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).kill_on_drop(true);
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => return sink(UiEvent::Error { message: format!("{label}를 실행하지 못했습니다: {e}") }),
    };
    // 프롬프트는 명령줄이 아니라 표준 입력으로: 줄바꿈·따옴표·% 같은 글자와 길이 제한(특히 Windows의 .cmd 실행)을 피한다
    // 승인 통로(answers)가 있으면 입력을 열어 둔다: 사용자 메시지를 stream-json 한 줄로 넣고, 턴이 끝나면(Done) 닫는다.
    let mut keep_stdin: Option<tokio::process::ChildStdin> = None;
    if let Some(mut si) = child.stdin.take() {
        if answers.is_some() {
            let line = serde_json::json!({"type": "user", "message": {"role": "user", "content": prompt}}).to_string() + "\n";
            let _ = si.write_all(line.as_bytes()).await;
            let _ = si.flush().await;
            keep_stdin = Some(si);
        } else {
            let data = prompt.as_bytes().to_vec();
            tokio::spawn(async move {
                let _ = si.write_all(&data).await;
                // si가 여기서 닫혀 CLI가 입력 끝을 안다
            });
        }
    }
    let mut pending: HashMap<String, serde_json::Value> = HashMap::new();
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    let mut stderr = child.stderr.take().unwrap();
    let mut finished = false;
    loop {
        tokio::select! {
            next = lines.next_line() => match next {
                Ok(Some(l)) => {
                    for e in parse(&l) {
                        if let UiEvent::Approval { request_id, input, .. } = &e {
                            pending.insert(request_id.clone(), input.clone());
                        }
                        if matches!(e, UiEvent::Done { .. }) {
                            finished = true;
                            keep_stdin = None; // 입력을 닫으면 CLI가 마무리하고 끝난다
                        }
                        sink(e);
                    }
                }
                _ => break,
            },
            a = async {
                match answers.as_mut() {
                    Some(r) => r.recv().await,
                    None => std::future::pending().await,
                }
            } => {
                let Some(a) = a else { answers = None; continue };
                if let (Some(si), Some(input)) = (keep_stdin.as_mut(), pending.remove(&a.request_id)) {
                    let line = approval_line(&a, &input) + "\n";
                    let _ = si.write_all(line.as_bytes()).await;
                    let _ = si.flush().await;
                }
            }
            _ = stop.notified() => {
                let _ = child.start_kill();
                let _ = child.wait().await;
                return sink(UiEvent::Error { message: "멈췄습니다. 여기까지 한 일은 그대로 남아 있습니다.".into() });
            }
        }
    }
    let status = child.wait().await;
    if !finished {
        let mut err = String::new();
        let _ = stderr.read_to_string(&mut err).await;
        let code = status.ok().and_then(|s| s.code()).map(|c| c.to_string()).unwrap_or_else(|| "?".into());
        let tail: String = err.lines().rev().take(3).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join(" / ");
        if let Some(m) = explain(&err) {
            return sink(UiEvent::Error { message: m });
        }
        sink(UiEvent::Error { message: format!("{label}가 답을 끝내지 못하고 멈췄습니다 (종료 코드 {code}). {tail}").trim().to_string() });
    }
}

#[tauri::command]
async fn send_message(
    app: tauri::AppHandle,
    control: State<'_, TurnControl>,
    turn_id: String,
    dir: String,
    prompt: String,
    session_id: Option<String>,
    engine: Option<String>,
    permission: Option<String>,
) -> Result<i64, String> {
    let level = permission.unwrap_or_default();
    let codex_mode = engine.as_deref() == Some("codex");
    let gemini_mode = engine.as_deref() == Some("gemini");
    let exe: PathBuf = if codex_mode {
        cli::find("codex").ok_or("Codex를 찾지 못했습니다. 설치한 뒤 다시 확인을 눌러 주세요.")?
    } else if gemini_mode {
        if !GEMINI_ENABLED {
            return Err("Gemini CLI는 2026년 6월 개인 계정 서비스가 끝났어요. Claude Code나 Codex를 골라 주세요.".into());
        }
        cli::find("gemini").ok_or("Gemini CLI를 찾지 못했습니다. 설치한 뒤 다시 확인을 눌러 주세요.")?
    } else {
        cli::find("claude").ok_or("Claude Code를 찾지 못했습니다. 설치한 뒤 다시 확인을 눌러 주세요.")?
    };
    if !Path::new(&dir).is_dir() {
        return Err("작업 폴더가 없습니다. 폴더를 다시 골라 주세요.".into());
    }
    // Gemini는 믿을 수 있다고 등록하지 않은 폴더에서는 하네스 hook·규칙을 읽지 않는다. 우회(--skip-trust)로 몰래 돌리지 않고 등록을 안내한다.
    if gemini_mode && harness::installed(Path::new(&dir)) {
        let abs = std::fs::canonicalize(&dir).map(|p| p.to_string_lossy().trim_start_matches(r"\\?\").to_string()).unwrap_or_default();
        if !harness::gemini_trusted(&abs) {
            return Err(GEMINI_TRUST_HELP.into());
        }
    }
    // 하네스가 있으면 턴 직전 상태를 보관한다 — 어떤 방법으로 파일이 바뀌어도 이 시각 기준으로 되돌릴 수 있게
    let mut since = 0;
    if harness::installed(Path::new(&dir)) {
        let _ = harness::run(Path::new(&dir), &["checkpoint", "-q"]).await;
        since = now_secs();
        tokio::time::sleep(std::time::Duration::from_millis(1100)).await; // 같은 초에 바뀐 파일과 섞이지 않게
    }
    // Codex: 하네스 파일이 승인된 상태(manifest 경고 없음)일 때만 hook 신뢰 우회를 붙인다
    let mut bypass = false;
    let mut notice = false;
    if codex_mode && harness::installed(Path::new(&dir)) {
        match harness::run(Path::new(&dir), &["manifest", "-q"]).await {
            Ok((true, out)) if !out.to_lowercase().contains("warn") => bypass = true,
            _ => notice = true,
        }
    }
    let stop = control.stop.clone();
    let (tx, rx) = mpsc::unbounded_channel::<Answer>();
    *control.answers.lock().unwrap() = Some(tx);
    tauri::async_runtime::spawn(async move {
        let emit = |event: UiEvent| {
            let _ = app.emit("turn-event", TurnEvent { turn_id: turn_id.clone(), event });
        };
        if notice {
            emit(UiEvent::TextBlock { message_id: "hb-notice".into(), text: "하네스 파일이 바뀌어 있어 하네스 시작 안내를 끄고 실행했어요.".into() });
        }
        if gemini_mode {
            run_gemini(&exe, Path::new(&dir), &prompt, session_id.as_deref(), stop, emit).await;
        } else if codex_mode {
            run_codex(&exe, Path::new(&dir), &prompt, session_id.as_deref(), bypass, &level, stop, emit).await;
        } else {
            run_claude(&exe, Path::new(&dir), &prompt, session_id.as_deref(), &level, rx, stop, emit).await;
        }
    });
    Ok(since)
}

fn now_secs() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct HarnessStatus {
    installed: bool,
    version: Option<String>,
    trust: harness::Trust,
    gemini_installed: bool,
}

#[tauri::command]
fn harness_status(dir: String) -> HarnessStatus {
    let p = Path::new(&dir);
    HarnessStatus {
        installed: harness::installed(p),
        version: std::fs::read_to_string(p.join(".harness/VERSION")).ok().map(|v| v.trim().to_string()),
        trust: harness::trust_state(p),
        gemini_installed: gemini_on(),
    }
}

/// Gemini CLI는 2026-06-18부터 개인 계정 요청을 받지 않는다 (Antigravity CLI로 전환). 지인 베타(개인 계정)에서는 끈다.
/// 코드는 유료 API 키 사용자용으로 남겨 두고, Antigravity 지원 때 다시 정한다.
pub const GEMINI_ENABLED: bool = false;

fn gemini_on() -> bool {
    GEMINI_ENABLED && cli::find("gemini").is_some()
}

fn install_targets(gemini_installed: bool) -> &'static str {
    if gemini_installed { "claude,codex,gemini" } else { "claude,codex" }
}

/// 하네스 설치: 기본(core)은 항상, 개발 팩은 선택.
#[tauri::command]
async fn harness_install(dir: String, dev: bool) -> Result<String, String> {
    let packs = if dev { "core,dev" } else { "core" };
    // 설치된 AI 도구에 맞춰 (claude·codex는 항상, gemini는 설치돼 있을 때만)
    let targets = install_targets(gemini_on());
    let (ok, out) = harness::run(Path::new(&dir), &["install", ".", "--packs", packs, "--targets", targets]).await?;
    if ok { Ok(out) } else { Err(out) }
}

/// 사용자가 동의한 뒤에만 부른다: ~/.claude.json, ~/.codex/config.toml (Gemini가 설치돼 있으면 ~/.gemini/trustedFolders.json 도)에 이 폴더를 신뢰함으로 등록.
#[tauri::command]
async fn harness_trust(dir: String) -> Result<String, String> {
    let mut args = vec!["trust", ".", "--claude", "--codex"];
    if gemini_on() {
        args.push("--gemini");
    }
    let (ok, out) = harness::run(Path::new(&dir), &args).await?;
    if ok { Ok(out) } else { Err(out) }
}

/// 프로젝트 규칙이 바뀐 뒤 하네스 생성물(CLAUDE.md·AGENTS.md 등)에 반영한다.
#[tauri::command]
async fn harness_generate(dir: String) -> Result<String, String> {
    let (ok, out) = harness::run(Path::new(&dir), &["generate"]).await?;
    if ok { Ok(out) } else { Err(out) }
}

/// 규칙 파일을 바꾸기 전 원본을 보관한다 (하네스 checkpoint, 되돌리기 가능). 실패해도 막지 않는다.
async fn keep_original(dir: &str) {
    if harness::installed(Path::new(dir)) {
        let _ = harness::run(Path::new(dir), &["checkpoint", "-q"]).await;
    }
}

pub(crate) async fn keep_original_pub(dir: &str) {
    keep_original(dir).await
}

pub(crate) async fn generate_pub(dir: String) -> Result<String, String> {
    harness_generate(dir).await
}

#[tauri::command]
fn project_rule_read(dir: String, name: String) -> Result<harness::RuleDetail, String> {
    harness::rule_read(Path::new(&dir), &name)
}

#[tauri::command]
async fn project_rule_write(dir: String, name: String, body: String) -> Result<String, String> {
    keep_original(&dir).await;
    harness::rule_write(Path::new(&dir), &name, &body)?;
    harness_generate(dir).await
}

#[tauri::command]
async fn project_rule_toggle(dir: String, name: String, on: bool) -> Result<String, String> {
    keep_original(&dir).await;
    harness::rule_toggle(Path::new(&dir), &name, on)?;
    harness_generate(dir).await
}

#[tauri::command]
async fn pack_list(dir: String) -> harness::PackList {
    harness::pack_list(Path::new(&dir)).await
}

/// 묶음(개발 팩 등)을 켜거나 끈다. 앞뒤로 checkpoint, 끝나면 반영(generate).
#[tauri::command]
async fn pack_set(dir: String, name: String, on: bool) -> Result<String, String> {
    if !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') || name.is_empty() {
        return Err("묶음 이름이 올바르지 않아요.".into());
    }
    keep_original(&dir).await;
    let (ok, out) = harness::run(Path::new(&dir), &["pack", if on { "add" } else { "remove" }, &name]).await?;
    if !ok {
        let low = out.to_lowercase();
        return Err(if low.contains("unknown") || low.contains("usage") || low.contains("unrecognized") || low.contains("invalid") && low.contains("command") {
            "이 하네스 도구는 아직 묶음 켜기를 몰라요. 앱을 새로 설치하면 쓸 수 있어요.".into()
        } else { out });
    }
    let gen = harness_generate(dir.clone()).await.unwrap_or_default();
    keep_original(&dir).await;
    Ok(format!("{out}\n{gen}").trim().to_string())
}

#[derive(serde::Serialize)]
struct TextResult {
    #[serde(flatten)]
    sync: harness::TextSync,
    /// AI가 옮겨 적은 흐린 쪽 수와 사용량
    filled: textfill::Filled,
}

/// 폴더를 열 때와 답이 끝날 때 앱이 조용히 부른다 (바뀐 문서만 바꾼다).
/// 스캔 문서 OCR은 한 번에 60초까지라 남으면 몇 번 더 돌리고, AI가 열어 본 문서의 흐린 쪽은 싼 모델로 옮겨 적는다.
#[tauri::command]
async fn text_sync(app: tauri::AppHandle, dir: String, engine: Option<String>) -> Option<TextResult> {
    use tauri::Manager;
    let d = Path::new(&dir);
    let mut sync = harness::text_sync(d).await?;
    for _ in 0..5 {
        if sync.pending == 0 || sync.busy || sync.converted == 0 {
            break;
        }
        sync = harness::text_sync(d).await?;
    }
    let filled = match (engine, app.path().app_cache_dir()) {
        (Some(e), Ok(cache)) => textfill::fill_wanted(&cache, d, &e).await,
        _ => textfill::Filled::default(),
    };
    Some(TextResult { sync, filled })
}

#[tauri::command]
async fn flow_list(dir: String) -> harness::FlowList {
    harness::flow_list(Path::new(&dir)).await
}

#[tauri::command]
async fn flow_check(dir: String) -> harness::FlowCheck {
    harness::flow_check(Path::new(&dir)).await
}

#[tauri::command]
fn harness_rules(dir: String) -> harness::RulesView {
    harness::rules(Path::new(&dir))
}

/// 답에서 고쳐진 문서의 처음 파일을 `_보관/처음/`에 둔다 (이미 있으면 그대로). 새로 보관한 경로
#[tauri::command]
async fn text_keep(dir: String, since: i64) -> Vec<String> {
    if since <= 0 || !harness::installed(Path::new(&dir)) {
        return vec![];
    }
    match harness::run(Path::new(&dir), &["text", "keep", "--since", &since.to_string(), "--json"]).await {
        Ok((true, out)) => serde_json::from_str(out.lines().last().unwrap_or("[]")).unwrap_or_default(),
        _ => vec![],
    }
}

/// 답에서 생기거나 바뀐 결과물을 코드로 점검한다 (합계·날짜·분량 등, AI 사용량 0). 하네스가 없거나 예전 버전이면 None
#[tauri::command]
async fn harness_check(dir: String, since: i64) -> Option<serde_json::Value> {
    if since <= 0 || !harness::installed(Path::new(&dir)) {
        return None;
    }
    // 걸린 것이 있으면 종료 코드가 1 — 출력은 같다
    let (_, out) = harness::run(Path::new(&dir), &["check", "--since", &since.to_string(), "--json"]).await.ok()?;
    serde_json::from_str(out.lines().last()?).ok()
}

/// 보관한 처음 파일 지우기 (지우기 전에 되돌리기 보관소에 넣는다)
#[tauri::command]
async fn text_unkeep(dir: String, paths: Vec<String>) -> Result<(), String> {
    let mut args = vec!["text", "unkeep"];
    args.extend(paths.iter().map(String::as_str));
    match harness::run(Path::new(&dir), &args).await? {
        (true, _) => Ok(()),
        (false, out) => Err(out),
    }
}

#[tauri::command]
async fn turn_changes(dir: String, since: i64) -> Result<Vec<harness::Change>, String> {
    if since <= 0 || !harness::installed(Path::new(&dir)) {
        return Ok(vec![]);
    }
    harness::turn_diff(Path::new(&dir), since).await
}

#[tauri::command]
async fn undo_turn(dir: String, since: i64) -> Result<String, String> {
    let (ok, out) = harness::run(Path::new(&dir), &["undo-turn", "--since", &since.to_string()]).await?;
    if ok { Ok(out) } else { Err(out) }
}

/// 자동 점검 모드 (HB_SMOKE_DIR, HB_SMOKE_PROMPT 가 있을 때만): 화면이 실제 프롬프트를 보내고 결과를 보고한 뒤 앱이 끝난다.
#[derive(Serialize)]
struct SmokeConfig {
    dir: String,
    prompt: String,
    /// "core" 또는 "dev"면 보내기 전에 앱의 설치 버튼과 같은 경로로 하네스를 설치하고, 끝난 뒤 '이번 답 되돌리기'까지 한다
    install: Option<String>,
    /// HB_SMOKE_INTERVIEW=1 이면 설치 뒤 인터뷰 문장 + prompt(답변 묶음)를 보내고 반영 결과를 보고한다
    interview: bool,
    engine: String,
}

#[tauri::command]
fn smoke_config() -> Option<SmokeConfig> {
    Some(SmokeConfig { dir: std::env::var("HB_SMOKE_DIR").ok()?, prompt: std::env::var("HB_SMOKE_PROMPT").ok()?, install: std::env::var("HB_SMOKE_INSTALL").ok(), interview: std::env::var("HB_SMOKE_INTERVIEW").is_ok_and(|v| v == "1"), engine: match std::env::var("HB_SMOKE_ENGINE").as_deref() { Ok("codex") => "codex".into(), Ok("gemini") => "gemini".into(), _ => "claude".into() } })
}

#[tauri::command]
fn smoke_report(app: tauri::AppHandle, report: String) {
    if std::env::var_os("HB_SMOKE_DIR").is_some() {
        println!("HB_SMOKE_REPORT {report}");
        app.exit(0);
    }
}

/// 승인 카드에 대한 답 (허용/거절). 진행 중인 Claude 턴이 이어서 움직인다.
#[tauri::command]
fn answer_approval(control: State<'_, TurnControl>, request_id: String, allow: bool, message: Option<String>) -> Result<(), String> {
    let g = control.answers.lock().unwrap();
    let tx = g.as_ref().ok_or("답을 기다리는 일이 없어요.")?;
    tx.send(Answer { request_id, allow, message: message.unwrap_or_default() }).map_err(|_| "이미 끝난 일이에요.".to_string())
}

#[tauri::command]
fn stop_turn(control: State<'_, TurnControl>) {
    control.stop.notify_waiters();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(TurnControl::default())
        .invoke_handler(tauri::generate_handler![
            detect_clis, inspect_folder, send_message, answer_approval, stop_turn, smoke_config, smoke_report,
            harness_status, harness_install, harness_trust, harness_rules, pack_list, pack_set, flow_list, flow_check, text_sync, text_keep, text_unkeep, harness_check, harness_generate, project_rule_read, project_rule_write, project_rule_toggle, turn_changes, undo_turn,
            skills::skills_sources, skills::skills_source_add, skills::skills_source_remove, skills::skills_list, skills::skill_inspect, skills::skills_installed, skills::skills_mine, skills::skill_install, skills::skill_toggle, skills::skill_check_update, skills::skills_recommend, skills::skill_ai_summary, start::start_facts, start::start_make, newskill::skill_make
        ])
        .run(tauri::generate_context!())
        .expect("하네스 빌더를 시작하지 못했습니다");
}
