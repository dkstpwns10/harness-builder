//! 사용자 PC의 AI CLI 찾기와 상태 확인. 데스크톱에서 실행된 앱은 PATH가 짧을 수 있어 흔한 설치 위치도 본다.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tokio::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CliStatus {
    pub id: String,
    pub installed: bool,
    pub path: Option<String>,
    pub version: Option<String>,
    /// "yes" | "no" | "unknown"
    pub login: String,
}

fn home() -> Option<PathBuf> {
    std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")).map(PathBuf::from)
}

fn candidates(name: &str) -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    if let Some(h) = home() {
        for d in [".local/bin", ".claude/local", ".npm-global/bin", ".cargo/bin", ".bun/bin", "bin"] {
            dirs.push(h.join(d));
        }
        if let Some(a) = std::env::var_os("APPDATA") {
            dirs.push(PathBuf::from(a).join("npm"));
        }
    }
    for d in ["/usr/local/bin", "/opt/homebrew/bin", "/usr/bin"] {
        dirs.push(PathBuf::from(d));
    }
    let exts: &[&str] = if cfg!(windows) { &[".exe", ".cmd", ""] } else { &[""] };
    dirs.iter().flat_map(|d| exts.iter().map(move |e| d.join(format!("{name}{e}")))).collect()
}

pub fn find(name: &str) -> Option<PathBuf> {
    candidates(name).into_iter().find(|p| p.is_file())
}

async fn run(path: &Path, args: &[&str]) -> Option<(bool, String)> {
    let mut cmd = Command::new(path);
    crate::proc::quiet(&mut cmd);
    let fut = cmd.args(args).stdin(std::process::Stdio::null()).output();
    let out = tokio::time::timeout(Duration::from_secs(10), fut).await.ok()?.ok()?;
    let mut text = String::from_utf8_lossy(&out.stdout).into_owned();
    text.push_str(&String::from_utf8_lossy(&out.stderr));
    Some((out.status.success(), text))
}

pub async fn status(id: &str) -> CliStatus {
    let Some(path) = find(id) else {
        return CliStatus { id: id.into(), installed: false, path: None, version: None, login: "no".into() };
    };
    let version = run(&path, &["--version"]).await.and_then(|(_, t)| t.lines().next().map(|l| l.trim().to_string()));
    let login = match id {
        "claude" => match run(&path, &["auth", "status"]).await {
            Some((_, t)) => match serde_json::from_str::<serde_json::Value>(t.trim()) {
                Ok(v) if v["loggedIn"] == true => "yes",
                Ok(_) => "no",
                Err(_) => "unknown",
            },
            None => "unknown",
        },
        "codex" => match run(&path, &["login", "status"]).await {
            Some((true, t)) if t.contains("Logged in") => "yes",
            Some(_) => "no",
            None => "unknown",
        },
        _ => {
            let creds = home().map(|h| h.join(".gemini/oauth_creds.json").is_file()).unwrap_or(false);
            if creds || std::env::var_os("GEMINI_API_KEY").is_some() { "yes" } else { "unknown" }
        }
    };
    CliStatus { id: id.into(), installed: true, path: Some(path.to_string_lossy().into_owned()), version, login: login.into() }
}
