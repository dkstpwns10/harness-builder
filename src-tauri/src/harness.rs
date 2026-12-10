//! harnessTemplate의 `harness` 바이너리 호출 (앱과 함께 배포되는 sidecar).
//! 설치·생성·신뢰·보관·되돌리기는 직접 구현하지 않고 바이너리에 맡긴다 (project.md 고유 규칙).

use serde::Serialize;
use std::path::{Path, PathBuf};
use tokio::process::Command;

/// sidecar 위치: 앱 실행 파일 옆 → HB_HARNESS 환경 변수 → PATH.
pub fn binary() -> Option<PathBuf> {
    let name = if cfg!(windows) { "harness.exe" } else { "harness" };
    if let Some(p) = std::env::current_exe().ok().and_then(|e| e.parent().map(|d| d.join(name))).filter(|p| p.is_file()) {
        return Some(p);
    }
    if let Some(p) = std::env::var_os("HB_HARNESS").map(PathBuf::from).filter(|p| p.is_file()) {
        return Some(p);
    }
    crate::cli::find("harness")
}

/// 하네스 명령을 dir에서 실행한다. (성공 여부, 출력)
pub async fn run(dir: &Path, args: &[&str]) -> Result<(bool, String), String> {
    let bin = binary().ok_or("앱에 들어 있는 하네스 도구를 찾지 못했습니다. 앱을 다시 설치해 주세요.")?;
    let out = Command::new(bin).args(args).current_dir(dir).env_remove("HARNESS_ROOT").output().await.map_err(|e| e.to_string())?;
    let mut text = String::from_utf8_lossy(&out.stdout).into_owned();
    text.push_str(&String::from_utf8_lossy(&out.stderr));
    Ok((out.status.success(), text.trim().to_string()))
}

pub fn installed(dir: &Path) -> bool {
    dir.join(".harness/harness.toml").is_file()
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Change {
    pub path: String,
    pub change: String,
}

pub async fn turn_diff(dir: &Path, since: i64) -> Result<Vec<Change>, String> {
    let (_, out) = run(dir, &["turn-diff", "--since", &since.to_string(), "--json"]).await?;
    let v: Vec<serde_json::Value> = serde_json::from_str(out.lines().last().unwrap_or("[]")).map_err(|e| format!("{e}: {out}"))?;
    Ok(v.iter().map(|c| Change { path: c["path"].as_str().unwrap_or("").into(), change: c["change"].as_str().unwrap_or("").into() }).collect())
}

// ---------------------------------------------------------------- 신뢰 등록 여부

fn home() -> Option<PathBuf> {
    std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")).map(PathBuf::from)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Trust {
    pub claude: bool,
    pub codex: bool,
}

pub fn trust_state(dir: &Path) -> Trust {
    let abs = std::fs::canonicalize(dir).map(|p| p.to_string_lossy().into_owned()).unwrap_or_default();
    let claude = home()
        .and_then(|h| std::fs::read_to_string(h.join(".claude.json")).ok())
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .map(|v| v["projects"][&abs]["hasTrustDialogAccepted"] == true)
        .unwrap_or(false);
    let codex_dir = std::env::var_os("CODEX_HOME").map(PathBuf::from).or_else(|| home().map(|h| h.join(".codex")));
    let header = format!("[projects.\"{}\"]", abs.replace('\\', "\\\\").replace('"', "\\\""));
    let codex = codex_dir
        .and_then(|d| std::fs::read_to_string(d.join("config.toml")).ok())
        .map(|t| {
            let mut in_sec = false;
            t.lines().any(|l| {
                if l.trim().starts_with('[') {
                    in_sec = l.trim() == header;
                }
                in_sec && l.replace(' ', "") == "trust_level=\"trusted\""
            })
        })
        .unwrap_or(false);
    Trust { claude, codex }
}

// ---------------------------------------------------------------- 규칙과 강제 수준

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleItem {
    /// "A" 도구가 막음 · "B" 하네스가 막거나 보관 · "C" AI에게 요청 (지침)
    pub level: String,
    pub title: String,
    pub detail: String,
    pub source: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RulesView {
    pub packs: Vec<String>,
    pub items: Vec<RuleItem>,
}

fn frontmatter(text: &str) -> (Vec<(String, String)>, String) {
    let Some(rest) = text.strip_prefix("---\n") else { return (vec![], text.into()) };
    let Some(end) = rest.find("\n---\n") else { return (vec![], text.into()) };
    let fm = rest[..end].lines().filter_map(|l| l.split_once(':').map(|(k, v)| (k.trim().to_string(), v.trim().to_string()))).collect();
    (fm, rest[end + 5..].to_string())
}

/// 규칙 본문의 첫 굵은 글씨(제목)와 나머지 첫 문장.
fn title_of(body: &str) -> (String, String) {
    let b = body.trim();
    if let Some(s) = b.strip_prefix("**") {
        if let Some(end) = s.find("**") {
            let title = s[..end].trim_end_matches(['.', ':']).to_string();
            let rest = s[end + 2..].trim_start_matches([':', ' ', '.']).lines().next().unwrap_or("").to_string();
            return (title, rest);
        }
    }
    // "# 제목" 형식 (인터뷰로 만든 규칙에 흔하다): 제목 다음 첫 내용 줄을 설명으로
    if b.starts_with('#') {
        let mut lines = b.lines();
        let title = lines.next().unwrap_or("").trim_start_matches('#').trim().to_string();
        let rest = lines.map(|l| l.trim().trim_start_matches(['-', '*', ' '])).find(|l| !l.is_empty()).unwrap_or("");
        return (title, rest.to_string());
    }
    (b.lines().next().unwrap_or("").chars().take(60).collect(), String::new())
}

fn clip(s: &str, n: usize) -> String {
    if s.chars().count() > n { format!("{}…", s.chars().take(n).collect::<String>()) } else { s.to_string() }
}

pub fn rules(dir: &Path) -> RulesView {
    let def: toml::Table = std::fs::read_to_string(dir.join(".harness/harness.toml")).ok().and_then(|t| t.parse().ok()).unwrap_or_default();
    let packs: Vec<String> = def.get("packs").and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()).unwrap_or_default();
    let on = |p: &str| p == "project" || packs.iter().any(|x| x == p);
    let mut items = Vec::new();

    // A: CLI가 직접 막는 것 (권한 deny)
    for p in def.get("permissions").and_then(|v| v.as_array()).into_iter().flatten().filter_map(|x| x.as_table()) {
        let pack = p.get("pack").and_then(|v| v.as_str()).unwrap_or("");
        if p.get("decision").and_then(|v| v.as_str()) == Some("deny") && on(pack) {
            let cmd = p.get("command").and_then(|v| v.as_str()).unwrap_or("").replace(['{', '}'], "").replace('|', " / ");
            let why = p.get("reason").and_then(|v| v.as_str()).unwrap_or("");
            items.push(RuleItem { level: "A".into(), title: format!("명령 금지: {cmd}"), detail: why.into(), source: format!("harness.toml · {pack}") });
        }
    }
    if def.get("files").and_then(|v| v.as_array()).map(|a| !a.is_empty()).unwrap_or(false) {
        items.push(RuleItem { level: "A".into(), title: "비밀 파일 읽기·수정 금지".into(), detail: ".env, 키 파일 (Claude Code)".into(), source: "harness.toml · core".into() });
    }

    // B: 하네스 hook·도구가 막거나 보관하는 것
    let safety = |k: &str| def.get("safety").and_then(|s| s.get(k)).and_then(|v| v.as_bool()).unwrap_or(true);
    if safety("backup") {
        items.push(RuleItem { level: "B".into(), title: "고치기 전 원본 보관".into(), detail: "AI가 파일을 고치거나 지우기 전 내용을 보관해, 답마다 되돌릴 수 있어요".into(), source: "하네스 안전망".into() });
    }
    if safety("workspace_only") {
        items.push(RuleItem { level: "B".into(), title: "작업 폴더 밖 수정 막기".into(), detail: "이 폴더 밖의 파일은 고치지 못하게 해요".into(), source: "하네스 안전망".into() });
    }
    items.push(RuleItem { level: "B".into(), title: "되돌릴 수 없는 명령 막기".into(), detail: "통째 삭제, 이력 지우기, 비밀 정보 출력 같은 명령".into(), source: "하네스 안전망".into() });
    items.push(RuleItem { level: "B".into(), title: "하네스 규칙 파일 보호".into(), detail: "AI가 스스로 규칙을 고치지 못하게 해요".into(), source: "하네스 안전망".into() });

    // 규칙 파일: always/paths/on-demand = C(지침), when = B(조건일 때 하네스가 넣음)
    let mut dirs: Vec<(String, PathBuf)> = packs.iter().map(|p| (p.clone(), dir.join(".harness/rules").join(p))).collect();
    dirs.push(("project".into(), dir.join(".harness/project/rules")));
    for (pack, d) in dirs {
        let Ok(rd) = std::fs::read_dir(&d) else { continue };
        let mut files: Vec<PathBuf> = rd.flatten().map(|e| e.path()).filter(|p| p.extension().and_then(|x| x.to_str()) == Some("md")).collect();
        files.sort();
        for f in files {
            let Ok(text) = std::fs::read_to_string(&f) else { continue };
            let (fm, body) = frontmatter(&text);
            let get = |k: &str| fm.iter().find(|(a, _)| a == k).map(|(_, v)| v.clone()).unwrap_or_default();
            let kind = get("kind");
            if !(kind == "rule" || kind.is_empty() && pack == "project") {
                continue;
            }
            let (title, rest) = title_of(&body);
            let load = get("load");
            let (level, when) = match load.as_str() {
                "when" => ("B", match get("when").as_str() {
                    "context=heavy" => "대화가 길어지면 하네스가 알려 줘요 (기본 50% 이상)".to_string(),
                    "context=full" => "대화가 거의 차면 하네스가 알려 줘요 (기본 75% 이상)".to_string(),
                    w => format!("조건이 되면 하네스가 넣어요 ({w})"),
                }),
                "paths" => ("C", format!("이 파일들을 다룰 때: {}", get("paths").trim_matches(['[', ']']))),
                "on-demand" => ("C", "필요할 때 AI가 찾아 읽어요".into()),
                _ => ("C", String::new()),
            };
            let detail = if when.is_empty() { clip(&rest, 90) } else { when };
            items.push(RuleItem { level: level.into(), title, detail, source: format!("{pack} · {}", f.file_stem().unwrap_or_default().to_string_lossy()) });
        }
    }
    RulesView { packs, items }
}

#[cfg(test)]
mod tests {
    use super::title_of;

    #[test]
    fn title_from_bold_or_heading() {
        assert_eq!(title_of("**되돌리기**: 원본을 보관한다.").0, "되돌리기");
        let (t, d) = title_of("# 기존 회차는 허락 없이 고치지 않는다\n\n- 작가가 허락하기 전에는 수정하지 않는다.\n- 둘째");
        assert_eq!(t, "기존 회차는 허락 없이 고치지 않는다");
        assert_eq!(d, "작가가 허락하기 전에는 수정하지 않는다.");
    }
}
