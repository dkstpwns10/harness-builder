//! 하네스 빌더 코어. 화면(WebView)은 아래 명령을 invoke로 부르고, Claude 출력은 "turn-event" 이벤트로 받는다.

pub mod cli;
pub mod stream;

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use stream::{Parser, UiEvent};
use tauri::{Emitter, State};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::Notify;

/// 진행 중인 턴을 멈추는 신호 (한 번에 한 턴).
#[derive(Default)]
pub struct TurnControl {
    stop: Arc<Notify>,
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

/// Claude Code를 한 번 실행하고 출력 줄마다 sink로 화면 이벤트를 넘긴다. 멈춤 신호가 오면 프로세스를 끝낸다.
pub async fn run_claude(
    claude: &Path,
    dir: &Path,
    prompt: &str,
    session: Option<&str>,
    stop: Arc<Notify>,
    mut sink: impl FnMut(UiEvent),
) {
    let mut cmd = Command::new(claude);
    cmd.args(["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--permission-mode", "acceptEdits"]);
    if let Some(s) = session.filter(|s| !s.is_empty()) {
        cmd.args(["--resume", s]);
    }
    cmd.arg("--").arg(prompt).current_dir(dir);
    cmd.stdin(std::process::Stdio::null()).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::piped()).kill_on_drop(true);
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => return sink(UiEvent::Error { message: format!("Claude Code를 실행하지 못했습니다: {e}") }),
    };
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    let mut stderr = child.stderr.take().unwrap();
    let mut parser = Parser::default();
    let mut finished = false;
    loop {
        tokio::select! {
            next = lines.next_line() => match next {
                Ok(Some(l)) => {
                    for e in parser.line(&l) {
                        finished |= matches!(e, UiEvent::Done { .. });
                        sink(e);
                    }
                }
                _ => break,
            },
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
        sink(UiEvent::Error { message: format!("Claude Code가 답을 끝내지 못하고 멈췄습니다 (종료 코드 {code}). {tail}").trim().to_string() });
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
) -> Result<(), String> {
    let claude: PathBuf = cli::find("claude").ok_or("Claude Code를 찾지 못했습니다. 설치한 뒤 다시 확인을 눌러 주세요.")?;
    if !Path::new(&dir).is_dir() {
        return Err("작업 폴더가 없습니다. 폴더를 다시 골라 주세요.".into());
    }
    let stop = control.stop.clone();
    tauri::async_runtime::spawn(async move {
        run_claude(&claude, Path::new(&dir), &prompt, session_id.as_deref(), stop, |event| {
            let _ = app.emit("turn-event", TurnEvent { turn_id: turn_id.clone(), event });
        })
        .await;
    });
    Ok(())
}

/// 자동 점검 모드 (HB_SMOKE_DIR, HB_SMOKE_PROMPT 가 있을 때만): 화면이 실제 프롬프트를 보내고 결과를 보고한 뒤 앱이 끝난다.
#[derive(Serialize)]
struct SmokeConfig {
    dir: String,
    prompt: String,
}

#[tauri::command]
fn smoke_config() -> Option<SmokeConfig> {
    Some(SmokeConfig { dir: std::env::var("HB_SMOKE_DIR").ok()?, prompt: std::env::var("HB_SMOKE_PROMPT").ok()? })
}

#[tauri::command]
fn smoke_report(app: tauri::AppHandle, report: String) {
    if std::env::var_os("HB_SMOKE_DIR").is_some() {
        println!("HB_SMOKE_REPORT {report}");
        app.exit(0);
    }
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
        .invoke_handler(tauri::generate_handler![detect_clis, inspect_folder, send_message, stop_turn, smoke_config, smoke_report])
        .run(tauri::generate_context!())
        .expect("하네스 빌더를 시작하지 못했습니다");
}
