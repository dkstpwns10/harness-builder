//! harnessTemplate의 `harness` 바이너리 호출 (앱과 함께 배포되는 sidecar).
//! 설치·생성·신뢰·보관·되돌리기는 직접 구현하지 않고 바이너리에 맡긴다 (project.md 고유 규칙).

use serde::{Deserialize, Serialize};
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
    let mut cmd = Command::new(bin);
    crate::proc::quiet(&mut cmd);
    let out = cmd.args(args).current_dir(dir).env_remove("HARNESS_ROOT").output().await.map_err(|e| e.to_string())?;
    let mut text = String::from_utf8_lossy(&out.stdout).into_owned();
    text.push_str(&String::from_utf8_lossy(&out.stderr));
    Ok((out.status.success(), text.trim().to_string()))
}

/// 문서 텍스트 층 (`harness text sync`): 새로 생기거나 바뀐 PDF·엑셀·워드·한글만 바꾼다. 하네스가 없거나 예전 버전이면 None.
#[derive(serde::Serialize, serde::Deserialize, Debug, Default, Clone)]
pub struct TextSync {
    pub converted: u64,
    pub total: u64,
    pub empty: u64,
    pub failed: u64,
    /// OCR이 아직 남은 문서 (다시 돌리면 이어서)
    #[serde(default)]
    pub pending: u64,
    /// 흐린 쪽이 남은 문서
    #[serde(default)]
    pub low: u64,
    /// 다른 변환이 OCR 중
    #[serde(default)]
    pub busy: bool,
}

pub async fn text_sync(dir: &Path) -> Option<TextSync> {
    if !installed(dir) {
        return None;
    }
    let (ok, out) = run(dir, &["text", "sync", "--json"]).await.ok()?;
    if !ok {
        return None;
    }
    serde_json::from_str(out.lines().last()?).ok()
}

/// 문서 몇 개의 앞부분 (파일 이름 없이): "- 표: 날짜 / 거래처 …" 줄들
pub async fn text_peek(dir: &Path) -> String {
    let Ok((true, out)) = run(dir, &["text", "peek", "--max", "5", "--chars", "200", "--json"]).await else { return String::new() };
    let Ok(v) = serde_json::from_str::<serde_json::Value>(out.lines().last().unwrap_or("")) else { return String::new() };
    v.as_array()
        .map(|a| a.iter().map(|x| format!("- {}: {}", x["kind"].as_str().unwrap_or(""), x["text"].as_str().unwrap_or("").replace('\t', " | "))).collect::<Vec<_>>().join("\n"))
        .unwrap_or_default()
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

// ---------------------------------------------------------------- 반복 업무 흐름 (`harness flow list|check --json`)

#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
pub struct FlowStage {
    pub dir: String,
    pub title: String,
    #[serde(default)]
    pub contract: bool,
    #[serde(default)]
    pub outputs: u32,
    /// "pass" | "fail" | None
    #[serde(default)]
    pub check: Option<String>,
    #[serde(default)]
    pub reason: Option<String>,
}

#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
pub struct Flow {
    pub dir: String,
    pub title: String,
    #[serde(default)]
    pub stages: Vec<FlowStage>,
}

#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
pub struct FlowList {
    #[serde(default)]
    pub flows: Vec<Flow>,
}

#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
pub struct FlowIssue {
    pub level: String,
    #[serde(default)]
    pub flow: String,
    #[serde(default)]
    pub file: String,
    pub msg: String,
}

#[derive(Serialize, Deserialize, Default, Clone, Debug, PartialEq)]
pub struct FlowCheck {
    #[serde(default)]
    pub ok: bool,
    #[serde(default)]
    pub issues: Vec<FlowIssue>,
    /// 점검을 못 했을 때 쉬운 안내 (하네스가 없거나 옛 버전)
    #[serde(default)]
    pub note: Option<String>,
}

/// 출력에서 JSON 줄을 찾아 읽는다. 종료 코드는 보지 않는다 (error가 있으면 1이어도 JSON은 나온다).
fn parse_json<T: serde::de::DeserializeOwned>(out: &str) -> Option<T> {
    out.lines().rev().map(str::trim).filter(|l| l.starts_with('{')).find_map(|l| serde_json::from_str(l).ok()).or_else(|| serde_json::from_str(out.trim()).ok())
}

pub fn parse_flow_list(out: &str) -> FlowList {
    parse_json(out).unwrap_or_default()
}

pub fn parse_flow_check(out: &str) -> FlowCheck {
    parse_json(out).unwrap_or_else(|| FlowCheck { ok: true, issues: vec![], note: Some("이 하네스 버전에는 흐름 점검이 아직 없어요. 하네스를 새로 설치하면 쓸 수 있어요.".into()) })
}

pub async fn flow_list(dir: &Path) -> FlowList {
    if !installed(dir) {
        return FlowList::default();
    }
    match run(dir, &["flow", "list", "--json"]).await {
        Ok((_, out)) => parse_flow_list(&out),
        Err(_) => FlowList::default(),
    }
}

#[derive(Debug, Clone, Default, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct PackList {
    #[serde(default)]
    pub packs: Vec<String>,
    #[serde(default)]
    pub available: Vec<String>,
    /// 하네스 도구에 묶음 명령이 없을 때 (구버전)
    #[serde(default)]
    pub unsupported: bool,
    /// project.md 결과물 구역에 코드·개발 흔적이 보이는가 (개발 팩 제안용)
    #[serde(default, rename = "devHint")]
    pub dev_hint: bool,
}

/// project.md의 "## 결과물" 구역에 코드/개발 낱말이 있는가
pub fn dev_hint_of(md: &str) -> bool {
    let mut on = false;
    for l in md.lines() {
        if l.starts_with("## ") { on = l.contains("결과물"); continue; }
        if on && (l.contains("코드") || l.contains("개발")) { return true; }
    }
    false
}

/// `harness pack list --json` → `{"packs":[{"name","enabled","description"}],"enabled":["core",…]}`
pub fn parse_pack_list(out: &str) -> PackList {
    let Some(v) = parse_json::<serde_json::Value>(out) else {
        return PackList { unsupported: true, ..Default::default() };
    };
    let available: Vec<String> = v["packs"].as_array().map(|a| a.iter().filter_map(|p| p["name"].as_str().map(str::to_string)).collect()).unwrap_or_default();
    let packs: Vec<String> = v["enabled"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()).unwrap_or_default();
    if available.is_empty() && packs.is_empty() {
        return PackList { unsupported: true, ..Default::default() };
    }
    PackList { packs, available, ..Default::default() }
}

pub async fn pack_list(dir: &Path) -> PackList {
    if !installed(dir) {
        return PackList { unsupported: true, ..Default::default() };
    }
    match run(dir, &["pack", "list", "--json"]).await {
        Ok((_, out)) => {
            let mut p = parse_pack_list(&out);
            p.dev_hint = std::fs::read_to_string(dir.join(".harness/project/project.md")).map(|m| dev_hint_of(&m)).unwrap_or(false);
            p
        }
        Err(_) => PackList { unsupported: true, ..Default::default() },
    }
}

pub async fn flow_check(dir: &Path) -> FlowCheck {
    match run(dir, &["flow", "check", "--json"]).await {
        Ok((_, out)) => parse_flow_check(&out),
        Err(_) => FlowCheck { ok: true, issues: vec![], note: Some("하네스 도구를 찾지 못해 점검하지 못했어요.".into()) },
    }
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
    pub gemini: bool,
}

pub fn trust_state(dir: &Path) -> Trust {
    let abs = std::fs::canonicalize(dir).map(|p| p.to_string_lossy().trim_start_matches(r"\\?\").to_string()).unwrap_or_default();
    // 같은 폴더가 CLI마다 다른 글자로 적힌다(Windows: Claude Code는 `C:/Users/x`, 우리는 `C:\Users\x`). 글자를 맞춰 견준다.
    let claude = home()
        .and_then(|h| std::fs::read_to_string(h.join(".claude.json")).ok())
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v["projects"].as_object().map(|m| m.iter().any(|(k, p)| same_folder(k, &abs) && p["hasTrustDialogAccepted"] == true)))
        .unwrap_or(false);
    let codex_dir = std::env::var_os("CODEX_HOME").map(PathBuf::from).or_else(|| home().map(|h| h.join(".codex")));
    let codex = codex_dir
        .and_then(|d| std::fs::read_to_string(d.join("config.toml")).ok())
        .map(|t| {
            let mut in_sec = false;
            t.lines().any(|l| {
                if l.trim().starts_with('[') {
                    in_sec = codex_header_folder(l).is_some_and(|f| same_folder(&f, &abs));
                }
                in_sec && l.replace(' ', "") == "trust_level=\"trusted\""
            })
        })
        .unwrap_or(false);
    Trust { claude, codex, gemini: gemini_trusted(&abs) }
}

/// 같은 폴더인지 글자로 견준다 (하네스 `trust`와 같은 규칙): `\\?\` 접두사를 떼고, Windows 경로는 빗금·대소문자를 무시한다.
pub fn same_folder(a: &str, b: &str) -> bool {
    fn norm(s: &str) -> String {
        let s = s.trim_start_matches(r"\\?\");
        if cfg!(windows) || s.contains('\\') || s.as_bytes().get(1) == Some(&b':') {
            s.replace('\\', "/").trim_end_matches('/').to_lowercase()
        } else {
            s.trim_end_matches('/').to_string()
        }
    }
    norm(a) == norm(b)
}

/// `[projects."C:\\x"]` 또는 `[projects.'C:\x']` 줄에서 폴더 값을 꺼낸다.
pub fn codex_header_folder(line: &str) -> Option<String> {
    let inner = line.trim().strip_prefix("[projects.")?.strip_suffix(']')?.trim();
    if let Some(q) = inner.strip_prefix('\'').and_then(|x| x.strip_suffix('\'')) {
        return Some(q.to_string());
    }
    let q = inner.strip_prefix('"')?.strip_suffix('"')?;
    Some(q.replace("\\\\", "\u{0}").replace("\\\"", "\"").replace('\u{0}', "\\"))
}

/// Gemini 신뢰 목록(`$GEMINI_CLI_TRUSTED_FOLDERS_PATH` 또는 `~/.gemini/trustedFolders.json`, `{"경로": "TRUST_FOLDER"}`)에 이 폴더가 있는가.
/// TRUST_PARENT는 그 경로의 윗 폴더 전체를 믿는다는 뜻이다.
pub fn gemini_trusted(abs: &str) -> bool {
    let path = std::env::var_os("GEMINI_CLI_TRUSTED_FOLDERS_PATH").filter(|v| !v.is_empty()).map(PathBuf::from).or_else(|| home().map(|h| h.join(".gemini/trustedFolders.json")));
    let Some(v) = path.and_then(|p| std::fs::read_to_string(p).ok()).and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()) else { return false };
    trusted_in(&v, abs)
}

fn trusted_in(v: &serde_json::Value, abs: &str) -> bool {
    let norm = |s: &str| {
        let t = s.replace('\\', "/").trim_end_matches('/').to_string();
        if cfg!(windows) { t.to_lowercase() } else { t }
    };
    let me = norm(abs);
    v.as_object().is_some_and(|m| {
        m.iter().any(|(k, val)| {
            let k = norm(k);
            match val.as_str() {
                Some("TRUST_FOLDER") => k == me,
                Some("TRUST_PARENT") => {
                    let parent = k.rsplit_once('/').map(|(p, _)| p.to_string()).unwrap_or_default();
                    !parent.is_empty() && (me == parent || me.starts_with(&format!("{parent}/")))
                }
                _ => false,
            }
        })
    })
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
    /// 내 규칙 파일 이름 (예: names.md). 내 규칙이 아니면 빈 문자열
    pub file: String,
    /// 꺼 둔 규칙인가 (`.harness/project/rules-off/`)
    pub off: bool,
    /// 언제 읽히는지 쉬운 말 (규칙 파일만)
    pub when: String,
    /// 첫 규칙 만들기에서 AI가 짐작으로 더한 규칙 (frontmatter `guess: true`)
    pub guess: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RulesView {
    pub packs: Vec<String>,
    pub items: Vec<RuleItem>,
}

fn frontmatter(text: &str) -> (Vec<(String, String)>, String) {
    // 줄 끝이 CRLF인 파일(Windows에서 만든 규칙)도 같은 규칙으로 읽는다 — 본문은 항상 원문의 끝부분(쓰기가 앞부분을 보존한다)
    let Some(rest) = text.strip_prefix("---\n").or_else(|| text.strip_prefix("---\r\n")) else { return (vec![], text.into()) };
    let close = ["\n---\n", "\n---\r\n", "\r\n---\r\n"].iter().filter_map(|m| rest.find(m).map(|i| (i, m.len()))).min();
    let Some((end, len)) = close else { return (vec![], text.into()) };
    let fm = rest[..end].lines().filter_map(|l| l.split_once(':').map(|(k, v)| (k.trim().to_string(), v.trim().to_string()))).collect();
    (fm, rest[end + len..].to_string())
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

/// 경로 패턴을 쉬운 말로: `보고서/**` → "보고서 폴더 안 파일", `**/*.kt` → ".kt 파일", 그 밖은 그대로.
fn paths_text(raw: &str) -> String {
    let parts: Vec<String> = raw
        .trim_matches(['[', ']'])
        .split(',')
        .map(|p| p.trim().trim_matches(['"', '\'']).to_string())
        .filter(|p| !p.is_empty())
        .map(|p| {
            if let Some(ext) = p.strip_prefix("**/*.").filter(|e| !e.contains(['/', '*'])) {
                format!(".{ext} 파일")
            } else if let Some(d) = p.strip_suffix("/**").or_else(|| p.strip_suffix("/**/*")).filter(|d| !d.contains('*')) {
                format!("{d} 폴더 안 파일")
            } else {
                p
            }
        })
        .collect();
    if parts.is_empty() { "특정 파일".into() } else { parts.join(", ") }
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
            items.push(RuleItem { level: "A".into(), title: format!("명령 금지: {cmd}"), detail: why.into(), source: format!("harness.toml · {pack}"), file: String::new(), off: false, when: String::new(), guess: false });
        }
    }
    if def.get("files").and_then(|v| v.as_array()).map(|a| !a.is_empty()).unwrap_or(false) {
        items.push(RuleItem { level: "A".into(), title: "비밀 파일 읽기·수정 금지".into(), detail: ".env, 키 파일 (Claude Code)".into(), source: "harness.toml · core".into(), file: String::new(), off: false, when: String::new(), guess: false });
    }

    // B: 하네스 hook·도구가 막거나 보관하는 것
    let safety = |k: &str| def.get("safety").and_then(|s| s.get(k)).and_then(|v| v.as_bool()).unwrap_or(true);
    if safety("backup") {
        items.push(RuleItem { level: "B".into(), title: "고치기 전 원본 보관".into(), detail: "AI가 파일을 고치거나 지우기 전 내용을 보관해, 답마다 되돌릴 수 있어요".into(), source: "하네스 안전망".into(), file: String::new(), off: false, when: String::new(), guess: false });
    }
    if safety("workspace_only") {
        items.push(RuleItem { level: "B".into(), title: "작업 폴더 밖 수정 막기".into(), detail: "이 폴더 밖의 파일은 고치지 못하게 해요".into(), source: "하네스 안전망".into(), file: String::new(), off: false, when: String::new(), guess: false });
    }
    items.push(RuleItem { level: "B".into(), title: "되돌릴 수 없는 명령 막기".into(), detail: "통째 삭제, 이력 지우기, 비밀 정보 출력 같은 명령".into(), source: "하네스 안전망".into(), file: String::new(), off: false, when: String::new(), guess: false });
    items.push(RuleItem { level: "B".into(), title: "하네스 규칙 파일 보호".into(), detail: "AI가 스스로 규칙을 고치지 못하게 해요".into(), source: "하네스 안전망".into(), file: String::new(), off: false, when: String::new(), guess: false });

    // 규칙 파일: always/paths/on-demand = C(지침), when = B(조건일 때 하네스가 넣음)
    let mut dirs: Vec<(String, PathBuf, bool)> = packs.iter().map(|p| (p.clone(), dir.join(".harness/rules").join(p), false)).collect();
    dirs.push(("project".into(), dir.join(".harness/project/rules"), false));
    dirs.push(("project".into(), dir.join(".harness/project").join(RULES_OFF), true));
    for (pack, d, off) in dirs {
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
                "paths" => ("C", format!("{}을 다룰 때", paths_text(&get("paths")))),
                "on-demand" => ("C", "필요할 때 AI가 찾아 읽어요".into()),
                _ => ("C", String::new()),
            };
            let when_text = if load == "paths" || load == "on-demand" || load == "when" { when.clone() } else { "항상 읽혀요".to_string() };
            let detail = if when.is_empty() { clip(&rest, 90) } else { when };
            let file = if pack == "project" { f.file_name().unwrap_or_default().to_string_lossy().into_owned() } else { String::new() };
            items.push(RuleItem { level: level.into(), title, detail, source: format!("{pack} · {}", f.file_stem().unwrap_or_default().to_string_lossy()), file, off, when: when_text, guess: get("guess") == "true" });
        }
    }
    RulesView { packs, items }
}

// ---------------------------------------------------------------- 내 규칙 읽기·고치기·끄기

pub const RULES_OFF: &str = "rules-off";

/// 파일 이름만 허용한다 (경로 구분자·`..`·숨김 파일 거부, `.md`만).
pub fn valid_name(name: &str) -> Result<(), String> {
    let bad = name.is_empty() || name.contains(['/', '\\', '\0']) || name.contains("..") || name.starts_with('.') || !name.ends_with(".md") || name == ".md";
    if bad { Err("규칙 파일 이름이 올바르지 않아요.".into()) } else { Ok(()) }
}

/// 규칙 파일 위치: 켜진 쪽 → 꺼진 쪽. (경로, 꺼짐 여부)
fn rule_file(dir: &Path, name: &str) -> Result<(PathBuf, bool), String> {
    valid_name(name)?;
    let base = dir.join(".harness/project");
    let on = base.join("rules").join(name);
    if on.is_file() {
        return Ok((on, false));
    }
    let off = base.join(RULES_OFF).join(name);
    if off.is_file() {
        return Ok((off, true));
    }
    Err("그 규칙 파일을 찾지 못했어요.".into())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleDetail {
    pub body: String,
    pub off: bool,
}

pub fn rule_read(dir: &Path, name: &str) -> Result<RuleDetail, String> {
    let (p, off) = rule_file(dir, name)?;
    let text = std::fs::read_to_string(&p).map_err(|e| e.to_string())?;
    Ok(RuleDetail { body: frontmatter(&text).1.trim_start_matches('\n').trim_end().to_string(), off })
}

/// 본문만 바꿔 쓴다. 맨 위의 설정 부분(`---`로 둘러싼 곳)은 그대로 둔다.
pub fn rule_write(dir: &Path, name: &str, body: &str) -> Result<(), String> {
    let (p, _) = rule_file(dir, name)?;
    let text = std::fs::read_to_string(&p).map_err(|e| e.to_string())?;
    let (_, old_body) = frontmatter(&text);
    let head = &text[..text.len() - old_body.len()];
    let new = format!("{head}{}\n", body.trim_end());
    std::fs::write(&p, new).map_err(|e| e.to_string())
}

/// on=true 다시 켜기, false 끄기 (지우지 않고 rules-off로 옮긴다).
pub fn rule_toggle(dir: &Path, name: &str, on: bool) -> Result<(), String> {
    let (p, is_off) = rule_file(dir, name)?;
    if on != is_off {
        return Ok(()); // 이미 원하는 상태
    }
    let base = dir.join(".harness/project");
    let to_dir = base.join(if on { "rules" } else { RULES_OFF });
    std::fs::create_dir_all(&to_dir).map_err(|e| e.to_string())?;
    let to = to_dir.join(name);
    if to.exists() {
        return Err("같은 이름의 규칙이 이미 있어요.".into());
    }
    std::fs::rename(&p, &to).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    #[test]
    fn trust_matches_other_spellings() {
        assert!(super::same_folder(r"\\?\C:\Users\Me\w", "C:/Users/Me/w"));
        assert!(super::same_folder(r"C:\Users\Me\w", "c:/users/me/w"));
        if !cfg!(windows) {
            assert!(!super::same_folder("/home/a/W", "/home/a/w"));
        }
        assert_eq!(super::codex_header_folder(r#"[projects."C:\\Users\\x"]"#).as_deref(), Some(r"C:\Users\x"));
        assert_eq!(super::codex_header_folder(r"[projects.'C:\Users\x']").as_deref(), Some(r"C:\Users\x"));
    }

    #[test]
    fn gemini_trust_list() {
        let v = serde_json::json!({"/w/a": "TRUST_FOLDER", "/w/b": "DO_NOT_TRUST", "/w/p/x": "TRUST_PARENT"});
        assert!(trusted_in(&v, "/w/a"));
        assert!(!trusted_in(&v, "/w/a/sub"), "TRUST_FOLDER는 그 폴더만");
        assert!(!trusted_in(&v, "/w/b"));
        assert!(trusted_in(&v, "/w/p/y"), "TRUST_PARENT는 윗 폴더 아래 전체");
        assert!(!trusted_in(&v, "/w/q"));
    }

    use super::*;

    #[test]
    fn pack_json_parses() {
        let p = parse_pack_list("{\"packs\":[{\"name\":\"core\",\"enabled\":true,\"description\":\"x\"},{\"name\":\"dev\",\"enabled\":false,\"description\":\"y\"}],\"enabled\":[\"core\"]}");
        assert!(!p.unsupported && p.packs == vec!["core"] && p.available.len() == 2);
        assert!(parse_pack_list("알 수 없는 명령이에요").unsupported);
        assert!(dev_hint_of("# x\n## 결과물\n- 웹 앱 코드\n## 다른\n"));
        assert!(!dev_hint_of("## 일\n개발\n## 결과물\n- 보고서\n"));
    }

    #[test]
    fn flow_json_parses() {
        let l = parse_flow_list("{\"flows\":[{\"dir\":\"블로그-글\",\"title\":\"블로그 글\",\"stages\":[{\"dir\":\"01_조사\",\"title\":\"조사\",\"contract\":true,\"outputs\":2,\"check\":\"fail\",\"reason\":\"분량 초과\"},{\"dir\":\"02_초안\",\"title\":\"초안\",\"contract\":true,\"outputs\":0,\"check\":null,\"reason\":null}]}]}");
        assert_eq!(l.flows.len(), 1);
        assert_eq!(l.flows[0].stages[0].check.as_deref(), Some("fail"));
        assert_eq!(l.flows[0].stages[0].reason.as_deref(), Some("분량 초과"));
        assert_eq!(l.flows[0].stages[1].check, None);
        // 옛 하네스(알 수 없는 명령)·깨진 출력은 빈 목록
        assert!(parse_flow_list("unknown command: flow").flows.is_empty());
        assert!(parse_flow_list("").flows.is_empty());
    }

    #[test]
    fn flow_check_parses_even_with_noise() {
        let c = parse_flow_check("경고\n{\"ok\":false,\"issues\":[{\"level\":\"error\",\"flow\":\"a\",\"file\":\"a/02/단계.md\",\"msg\":\"없어요\"}]}");
        assert!(!c.ok && c.issues.len() == 1 && c.issues[0].level == "error" && c.note.is_none());
        let old = parse_flow_check("unknown command");
        assert!(old.ok && old.note.is_some());
    }

    fn tmp(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("hb-rules-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(d.join(".harness/project/rules")).unwrap();
        d
    }

    #[test]
    fn name_rejects_escapes() {
        for bad in ["", "../x.md", "a/b.md", "a\\b.md", "..md", ".hidden.md", "x.txt", ".md", "x.md/.."] {
            assert!(valid_name(bad).is_err(), "{bad}");
        }
        assert!(valid_name("names.md").is_ok());
        assert!(valid_name("등장인물.md").is_ok());
        let d = tmp("esc");
        assert!(rule_read(&d, "../harness.toml").is_err());
        assert!(rule_write(&d, "../../x.md", "a").is_err());
        assert!(rule_toggle(&d, "a/b.md", false).is_err());
    }

    #[test]
    fn write_keeps_frontmatter() {
        let d = tmp("fm");
        let f = d.join(".harness/project/rules/names.md");
        std::fs::write(&f, "---\nkind: rule\nload: paths\npaths: [\"보고서/**\"]\n---\n# 이름\n\n- 옛 내용\n").unwrap();
        assert_eq!(rule_read(&d, "names.md").unwrap().body, "# 이름\n\n- 옛 내용");
        rule_write(&d, "names.md", "# 이름\n\n- 새 내용").unwrap();
        let t = std::fs::read_to_string(&f).unwrap();
        assert_eq!(t, "---\nkind: rule\nload: paths\npaths: [\"보고서/**\"]\n---\n# 이름\n\n- 새 내용\n");
        // 설정 부분이 없는 파일은 본문만
        std::fs::write(d.join(".harness/project/rules/plain.md"), "옛\n").unwrap();
        rule_write(&d, "plain.md", "새").unwrap();
        assert_eq!(std::fs::read_to_string(d.join(".harness/project/rules/plain.md")).unwrap(), "새\n");
        // Windows 줄 끝(CRLF)으로 만든 규칙도 설정 부분을 지키고 경로 규칙으로 읽힌다
        let w = d.join(".harness/project/rules/win.md");
        std::fs::write(&w, "---\r\nkind: rule\r\nload: paths\r\npaths: [\"보고서/**\"]\r\n---\r\n# 윈도\r\n- 옛\r\n").unwrap();
        rule_write(&d, "win.md", "# 윈도\n- 새").unwrap();
        let t = std::fs::read_to_string(&w).unwrap();
        assert!(t.starts_with("---\r\nkind: rule\r\nload: paths\r\npaths: [\"보고서/**\"]\r\n---\r\n"), "{t:?}");
        assert!(t.contains("- 새"));
        assert!(rules(&d).items.iter().any(|r| r.title == "윈도" && r.detail.contains("보고서 폴더")), "CRLF 규칙이 경로 규칙으로 읽힘");
    }

    #[test]
    fn toggle_roundtrip() {
        let d = tmp("tg");
        let on = d.join(".harness/project/rules/a.md");
        std::fs::write(&on, "# 규칙\n").unwrap();
        rule_toggle(&d, "a.md", false).unwrap();
        assert!(!on.exists() && d.join(".harness/project/rules-off/a.md").is_file());
        assert!(rules(&d).items.iter().any(|r| r.file == "a.md" && r.off));
        assert!(rule_read(&d, "a.md").unwrap().off);
        rule_toggle(&d, "a.md", true).unwrap();
        assert!(on.is_file() && !d.join(".harness/project/rules-off/a.md").exists());
        assert!(rules(&d).items.iter().any(|r| r.file == "a.md" && !r.off));
    }

    #[test]
    fn paths_in_plain_words() {
        assert_eq!(super::paths_text("[\"보고서/**\"]"), "보고서 폴더 안 파일");
        assert_eq!(super::paths_text("[\"**/*.kt\", \"build.gradle.kts\"]"), ".kt 파일, build.gradle.kts");
    }

    #[test]
    fn title_from_bold_or_heading() {
        assert_eq!(title_of("**되돌리기**: 원본을 보관한다.").0, "되돌리기");
        let (t, d) = title_of("# 보낸 보고서는 허락 없이 고치지 않는다\n\n- 이미 보낸 파일은 고치기 전에 먼저 묻는다.\n- 둘째");
        assert_eq!(t, "보낸 보고서는 허락 없이 고치지 않는다");
        assert_eq!(d, "이미 보낸 파일은 고치기 전에 먼저 묻는다.");
    }
}
