//! Claude Code `--output-format stream-json --include-partial-messages` 출력 한 줄을 화면용 이벤트로 바꾼다.
//! 순수 함수라서 실제 출력(tests/fixtures)으로 시험한다. Codex·Gemini 파서도 같은 UiEvent로 낸다.

use serde::Serialize;
use serde_json::Value;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum UiEvent {
    /// 세션이 시작됨 (다음 메시지를 이어 보낼 때 쓴다)
    Session { session_id: String, model: String },
    /// 답변 글자가 흘러 들어옴
    TextDelta { message_id: String, text: String },
    /// 완성된 답변 블록 (흘러 들어온 글자가 없을 때만 화면이 쓴다)
    TextBlock { message_id: String, text: String },
    /// 도구 사용 시작
    ToolUse { id: String, name: String, summary: String, path: Option<String> },
    /// 도구 결과
    ToolResult { id: String, is_error: bool, summary: String },
    /// 승인 요청: Claude Code가 이 도구를 써도 되는지 묻는다 (답할 때까지 AI는 기다린다)
    Approval { request_id: String, tool_name: String, summary: String, path: Option<String>, description: Option<String>, input: Value },
    /// 턴 끝
    Done { is_error: bool, result: String, duration_ms: u64, session_id: String, usage: Option<Usage> },
    /// 실행 실패 (CLI 없음, 비정상 종료 등)
    Error { message: String },
}

/// 한 턴에 쓴 양. 비용(cost_usd)은 Claude만 알려 준다.
#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Usage {
    pub input: u64,
    pub output: u64,
    pub cache_read: u64,
    pub cache_write: u64,
    pub cost_usd: Option<f64>,
}

fn n(v: &Value, k: &str) -> u64 {
    v.get(k).and_then(Value::as_u64).unwrap_or(0)
}

/// Claude `result`의 usage·total_cost_usd
pub(crate) fn claude_usage(v: &Value) -> Option<Usage> {
    let u = v.get("usage")?;
    Some(Usage {
        input: n(u, "input_tokens"),
        output: n(u, "output_tokens"),
        cache_read: n(u, "cache_read_input_tokens"),
        cache_write: n(u, "cache_creation_input_tokens"),
        cost_usd: v.get("total_cost_usd").and_then(Value::as_f64),
    })
}

/// Codex `turn.completed`의 usage (input_tokens 안에 cached_input_tokens가 들어 있다)
pub(crate) fn codex_usage(v: &Value) -> Option<Usage> {
    let u = v.get("usage")?;
    let cached = n(u, "cached_input_tokens");
    Some(Usage { input: n(u, "input_tokens").saturating_sub(cached), output: n(u, "output_tokens"), cache_read: cached, cache_write: 0, cost_usd: None })
}

#[derive(Default)]
pub struct Parser {
    message_id: String,
}

fn s(v: &Value, k: &str) -> String {
    v.get(k).and_then(Value::as_str).unwrap_or("").to_string()
}

fn first_line(t: &str, max: usize) -> String {
    let line = t.lines().find(|l| !l.trim().is_empty()).unwrap_or("").trim();
    if line.chars().count() > max {
        format!("{}…", line.chars().take(max).collect::<String>())
    } else {
        line.to_string()
    }
}

/// 도구 입력에서 사람이 읽을 한 줄과, 파일을 다룬다면 그 경로.
pub fn tool_summary(name: &str, input: &Value) -> (String, Option<String>) {
    let path = ["file_path", "notebook_path", "path"].iter().map(|k| s(input, k)).find(|p| !p.is_empty());
    let text = match name {
        "Bash" => {
            let d = s(input, "description");
            if d.is_empty() { first_line(&s(input, "command"), 80) } else { d }
        }
        "Grep" | "Glob" => s(input, "pattern"),
        "WebFetch" => s(input, "url"),
        "WebSearch" => s(input, "query"),
        "Task" | "Agent" => s(input, "description"),
        "TodoWrite" => String::new(),
        _ => path.clone().unwrap_or_default(),
    };
    (first_line(&text, 120), path)
}

fn result_text(content: &Value) -> String {
    match content {
        Value::String(t) => first_line(t, 160),
        Value::Array(items) => items.iter().filter_map(|i| i.get("text").and_then(Value::as_str)).map(|t| first_line(t, 160)).next().unwrap_or_default(),
        _ => String::new(),
    }
}

impl Parser {
    pub fn line(&mut self, line: &str) -> Vec<UiEvent> {
        let Ok(v) = serde_json::from_str::<Value>(line) else { return vec![] };
        // 하위 에이전트(Task)의 내부 메시지는 화면에 흘리지 않는다
        if v.get("parent_tool_use_id").map(|p| !p.is_null()).unwrap_or(false) {
            return vec![];
        }
        match v.get("type").and_then(Value::as_str).unwrap_or("") {
            "system" if s(&v, "subtype") == "init" => vec![UiEvent::Session { session_id: s(&v, "session_id"), model: s(&v, "model") }],
            "stream_event" => {
                let e = &v["event"];
                match e.get("type").and_then(Value::as_str).unwrap_or("") {
                    "message_start" => {
                        self.message_id = s(&e["message"], "id");
                        vec![]
                    }
                    "content_block_delta" if e["delta"]["type"] == "text_delta" => {
                        vec![UiEvent::TextDelta { message_id: self.message_id.clone(), text: s(&e["delta"], "text") }]
                    }
                    _ => vec![],
                }
            }
            "assistant" => {
                let mid = s(&v["message"], "id");
                let mut out = vec![];
                for c in v["message"]["content"].as_array().into_iter().flatten() {
                    match c.get("type").and_then(Value::as_str) {
                        Some("text") => out.push(UiEvent::TextBlock { message_id: mid.clone(), text: s(c, "text") }),
                        Some("tool_use") => {
                            let name = s(c, "name");
                            let (summary, path) = tool_summary(&name, &c["input"]);
                            out.push(UiEvent::ToolUse { id: s(c, "id"), name, summary, path });
                        }
                        _ => {}
                    }
                }
                out
            }
            "user" => v["message"]["content"]
                .as_array()
                .into_iter()
                .flatten()
                .filter(|c| c.get("type").and_then(Value::as_str) == Some("tool_result"))
                .map(|c| UiEvent::ToolResult {
                    id: s(c, "tool_use_id"),
                    is_error: c.get("is_error").and_then(Value::as_bool).unwrap_or(false),
                    summary: result_text(&c["content"]),
                })
                .collect(),
            "control_request" if v["request"]["subtype"] == "can_use_tool" => {
                let r = &v["request"];
                let name = s(r, "tool_name");
                let (summary, path) = tool_summary(&name, &r["input"]);
                let d = s(&r["input"], "description");
                vec![UiEvent::Approval {
                    request_id: s(&v, "request_id"),
                    summary: if name == "Bash" { first_line(&s(&r["input"], "command"), 200) } else { summary },
                    tool_name: name,
                    path,
                    description: if d.is_empty() { None } else { Some(d) },
                    input: r["input"].clone(),
                }]
            }
            "result" => vec![UiEvent::Done {
                is_error: v.get("is_error").and_then(Value::as_bool).unwrap_or(false),
                result: s(&v, "result"),
                duration_ms: v.get("duration_ms").and_then(Value::as_u64).unwrap_or(0),
                session_id: s(&v, "session_id"),
                usage: claude_usage(&v),
            }],
            _ => vec![],
        }
    }
}

/// 셸 한 줄을 사람이 읽을 모양으로: Codex는 `/bin/bash -lc "..."` 로 감싸서 낸다.
fn unwrap_shell(cmd: &str) -> String {
    let c = cmd.trim();
    for pre in ["/bin/bash -lc ", "/bin/sh -lc ", "bash -lc ", "sh -c ", "/bin/bash -c "] {
        if let Some(rest) = c.strip_prefix(pre) {
            let r = rest.trim();
            let inner = r.strip_prefix('"').and_then(|x| x.strip_suffix('"')).or_else(|| r.strip_prefix('\'').and_then(|x| x.strip_suffix('\''))).unwrap_or(r);
            return inner.replace("\\\"", "\"");
        }
    }
    c.to_string()
}

/// Codex `exec --json` 출력 한 줄 → 화면 이벤트. Claude 파서와 같은 UiEvent를 낸다.
#[derive(Default)]
pub struct CodexParser {
    thread_id: String,
    last_text: String,
    started: std::collections::HashSet<String>,
}

impl CodexParser {
    fn tool_start(item: &Value) -> Option<UiEvent> {
        let id = s(item, "id");
        match item.get("type").and_then(Value::as_str)? {
            "command_execution" => Some(UiEvent::ToolUse { id, name: "Bash".into(), summary: first_line(&unwrap_shell(&s(item, "command")), 120), path: None }),
            "file_change" => {
                let ch = item["changes"].as_array().and_then(|a| a.first());
                let path = ch.map(|c| s(c, "path")).filter(|p| !p.is_empty());
                let name = match ch.map(|c| s(c, "kind")).as_deref() {
                    Some("add") => "Write",
                    _ => "Edit",
                };
                Some(UiEvent::ToolUse { id, name: name.into(), summary: path.clone().unwrap_or_default(), path })
            }
            "web_search" => Some(UiEvent::ToolUse { id, name: "WebSearch".into(), summary: first_line(&s(item, "query"), 120), path: None }),
            "mcp_tool_call" => Some(UiEvent::ToolUse { id, name: format!("{}.{}", s(item, "server"), s(item, "tool")), summary: String::new(), path: None }),
            _ => None,
        }
    }

    fn tool_end(item: &Value) -> UiEvent {
        let id = s(item, "id");
        let failed = s(item, "status") == "failed";
        match s(item, "type").as_str() {
            "command_execution" => {
                let code = item.get("exit_code").and_then(Value::as_i64);
                UiEvent::ToolResult { id, is_error: failed || code.is_some_and(|c| c != 0), summary: first_line(&s(item, "aggregated_output"), 160) }
            }
            _ => UiEvent::ToolResult { id, is_error: failed, summary: String::new() },
        }
    }

    pub fn line(&mut self, line: &str) -> Vec<UiEvent> {
        let Ok(v) = serde_json::from_str::<Value>(line) else { return vec![] };
        match v.get("type").and_then(Value::as_str).unwrap_or("") {
            "thread.started" => {
                self.thread_id = s(&v, "thread_id");
                vec![UiEvent::Session { session_id: self.thread_id.clone(), model: "codex".into() }]
            }
            "item.started" => match Self::tool_start(&v["item"]) {
                Some(e) => {
                    self.started.insert(s(&v["item"], "id"));
                    vec![e]
                }
                None => vec![],
            },
            "item.completed" => {
                let item = &v["item"];
                if s(item, "type") == "agent_message" {
                    self.last_text = s(item, "text");
                    return vec![UiEvent::TextBlock { message_id: s(item, "id"), text: self.last_text.clone() }];
                }
                let mut out = vec![];
                if !self.started.contains(&s(item, "id")) {
                    out.extend(Self::tool_start(item));
                }
                if Self::tool_start(item).is_some() {
                    out.push(Self::tool_end(item));
                }
                out
            }
            "turn.completed" => vec![UiEvent::Done { is_error: false, result: self.last_text.clone(), duration_ms: 0, session_id: self.thread_id.clone(), usage: codex_usage(&v) }],
            "turn.failed" => vec![UiEvent::Done { is_error: true, result: s(&v["error"], "message"), duration_ms: 0, session_id: self.thread_id.clone(), usage: None }],
            _ => vec![],
        }
    }
}

/// Gemini 도구 이름 → 화면에 쓰는 이름(Claude 도구 이름과 같은 말). 모르는 도구는 그대로.
fn gemini_tool_name(name: &str) -> String {
    match name {
        "write_file" => "Write",
        "replace" => "Edit",
        "run_shell_command" => "Bash",
        "read_file" | "read_many_files" => "Read",
        "glob" => "Glob",
        "grep_search" | "search_file_content" => "Grep",
        "google_web_search" => "WebSearch",
        "web_fetch" => "WebFetch",
        "write_todos" => "TodoWrite",
        other => other,
    }
    .to_string()
}

/// Gemini CLI `-p --output-format stream-json` 한 줄 → 화면 이벤트.
/// 종류: init{session_id,model} message{role,content,delta} tool_use{tool_name,tool_id,parameters}
/// tool_result{tool_id,status,output,error{message}} error{severity,message} result{status,error{message},stats{duration_ms}}
#[derive(Default)]
pub struct GeminiParser {
    session_id: String,
    text: String,
    segment: u32,
    last_error: String,
}

impl GeminiParser {
    pub fn line(&mut self, line: &str) -> Vec<UiEvent> {
        let Ok(v) = serde_json::from_str::<Value>(line) else { return vec![] };
        match v.get("type").and_then(Value::as_str).unwrap_or("") {
            "init" => {
                self.session_id = s(&v, "session_id");
                vec![UiEvent::Session { session_id: self.session_id.clone(), model: s(&v, "model") }]
            }
            // role "user"는 방금 보낸 프롬프트의 메아리라 화면에 내지 않는다
            "message" if s(&v, "role") == "assistant" => {
                let text = s(&v, "content");
                if text.is_empty() {
                    return vec![];
                }
                self.text.push_str(&text);
                vec![UiEvent::TextDelta { message_id: format!("gemini-{}", self.segment), text }]
            }
            "tool_use" => {
                self.segment += 1; // 도구 뒤에 이어지는 글은 새 블록
                let raw = s(&v, "tool_name");
                let name = gemini_tool_name(&raw);
                let (summary, path) = tool_summary(&name, &v["parameters"]);
                let summary = if summary.is_empty() { first_line(&s(&v["parameters"], "command"), 120) } else { summary };
                vec![UiEvent::ToolUse { id: s(&v, "tool_id"), name, summary, path }]
            }
            "tool_result" => {
                let failed = s(&v, "status") == "error";
                let summary = if failed { first_line(&s(&v["error"], "message"), 160) } else { first_line(&s(&v, "output"), 160) };
                vec![UiEvent::ToolResult { id: s(&v, "tool_id"), is_error: failed, summary }]
            }
            "error" => {
                if s(&v, "severity") == "error" {
                    self.last_error = s(&v, "message");
                }
                vec![]
            }
            "result" => {
                let failed = s(&v, "status") == "error";
                let msg = s(&v["error"], "message");
                let result = if failed { if msg.is_empty() { self.last_error.clone() } else { msg } } else { self.text.clone() };
                vec![UiEvent::Done { is_error: failed, result, duration_ms: v["stats"].get("duration_ms").and_then(Value::as_u64).unwrap_or(0), session_id: self.session_id.clone(), usage: None }]
            }
            _ => vec![],
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn all(fixture: &str) -> Vec<UiEvent> {
        let mut p = Parser::default();
        fixture.lines().flat_map(|l| p.line(l)).collect()
    }

    #[test]
    fn real_claude_stream() {
        let ev = all(include_str!("../tests/fixtures/claude-stream.jsonl"));
        assert!(matches!(&ev[0], UiEvent::Session { session_id, .. } if !session_id.is_empty()));
        let deltas: String = ev.iter().filter_map(|e| if let UiEvent::TextDelta { text, .. } = e { Some(text.as_str()) } else { None }).collect();
        let blocks: String = ev.iter().filter_map(|e| if let UiEvent::TextBlock { text, .. } = e { Some(text.as_str()) } else { None }).collect();
        assert!(!deltas.is_empty(), "글자가 흘러 들어와야 한다");
        assert_eq!(deltas, blocks, "흘러 들어온 글자를 모으면 완성 블록과 같다");
        let tool = ev.iter().find_map(|e| if let UiEvent::ToolUse { id, name, summary, .. } = e { Some((id.clone(), name.clone(), summary.clone())) } else { None }).unwrap();
        assert_eq!(tool.1, "Bash");
        assert!(!tool.2.is_empty());
        assert!(ev.iter().any(|e| matches!(e, UiEvent::ToolResult { id, is_error: false, .. } if *id == tool.0)));
        assert!(matches!(ev.last().unwrap(), UiEvent::Done { is_error: false, duration_ms, .. } if *duration_ms > 0));
        let UiEvent::Done { usage: Some(u), .. } = ev.last().unwrap() else { panic!("사용량이 있어야 한다") };
        assert_eq!((u.input, u.output, u.cache_read, u.cache_write), (4, 177, 35098, 12178));
        assert!((u.cost_usd.unwrap() - 0.1079996).abs() < 1e-9);
    }

    #[test]
    fn text_delta_carries_message_id() {
        let ev = all(include_str!("../tests/fixtures/claude-stream.jsonl"));
        for e in ev {
            if let UiEvent::TextDelta { message_id, .. } = e {
                assert!(message_id.starts_with("msg"), "{message_id}");
            }
        }
    }

    #[test]
    fn control_request_becomes_approval() {
        let line = r#"{"type":"control_request","request_id":"r1","request":{"subtype":"can_use_tool","tool_name":"Bash","input":{"command":"touch x.txt","description":"빈 파일 만들기"}}}"#;
        let ev = Parser::default().line(line);
        assert_eq!(ev.len(), 1);
        match &ev[0] {
            UiEvent::Approval { request_id, tool_name, summary, description, input, .. } => {
                assert_eq!(request_id, "r1");
                assert_eq!(tool_name, "Bash");
                assert_eq!(summary, "touch x.txt");
                assert_eq!(description.as_deref(), Some("빈 파일 만들기"));
                assert_eq!(input["command"], "touch x.txt");
            }
            other => panic!("승인 요청이어야 한다: {other:?}"),
        }
        let web = r#"{"type":"control_request","request_id":"r2","request":{"subtype":"can_use_tool","tool_name":"WebFetch","input":{"url":"https://example.com"}}}"#;
        assert!(matches!(&Parser::default().line(web)[0], UiEvent::Approval { summary, .. } if summary == "https://example.com"));
        let other = r#"{"type":"control_request","request_id":"r3","request":{"subtype":"hook_callback"}}"#;
        assert!(Parser::default().line(other).is_empty());
    }

    #[test]
    fn ignores_garbage_and_subagents() {
        let mut p = Parser::default();
        assert!(p.line("not json").is_empty());
        assert!(p.line(r#"{"type":"assistant","parent_tool_use_id":"toolu_1","message":{"id":"m","content":[{"type":"text","text":"x"}]}}"#).is_empty());
    }

    #[test]
    fn summaries() {
        let (t, p) = tool_summary("Edit", &serde_json::json!({"file_path": "/w/보고서/주간보고.md", "old_string": "a"}));
        assert_eq!((t.as_str(), p.as_deref()), ("/w/보고서/주간보고.md", Some("/w/보고서/주간보고.md")));
        let (t, _) = tool_summary("Bash", &serde_json::json!({"command": "ls -la\nmore"}));
        assert_eq!(t, "ls -la");
    }

    #[test]
    fn real_codex_stream() {
        let mut p = CodexParser::default();
        let ev: Vec<UiEvent> = include_str!("../tests/fixtures/codex-stream.jsonl").lines().flat_map(|l| p.line(l)).collect();
        assert!(matches!(&ev[0], UiEvent::Session { session_id, .. } if !session_id.is_empty()));
        let bash = ev.iter().find_map(|e| if let UiEvent::ToolUse { id, name, summary, .. } = e { (name == "Bash").then(|| (id.clone(), summary.clone())) } else { None }).unwrap();
        assert_eq!(bash.1, "printf 'hi' > hello.txt && ls");
        assert!(ev.iter().any(|e| matches!(e, UiEvent::ToolResult { id, is_error: false, summary } if *id == bash.0 && summary == "hello.txt")));
        assert!(ev.iter().any(|e| matches!(e, UiEvent::ToolUse { name, path: Some(p), .. } if name == "Write" && p == "/work/hello.txt")));
        assert!(ev.iter().any(|e| matches!(e, UiEvent::TextBlock { text, .. } if text.contains("hello.txt"))));
        let dones: Vec<_> = ev.iter().filter(|e| matches!(e, UiEvent::Done { is_error: false, .. })).collect();
        assert_eq!(dones.len(), 2);
        let UiEvent::Done { usage: Some(u), .. } = dones[0] else { panic!("사용량이 있어야 한다") };
        assert_eq!((u.input, u.cache_read, u.output, u.cost_usd), (27564 - 10752, 10752, 98, None));
        // 도구 사용마다 결과가 하나씩
        let uses = ev.iter().filter(|e| matches!(e, UiEvent::ToolUse { .. })).count();
        let results = ev.iter().filter(|e| matches!(e, UiEvent::ToolResult { .. })).count();
        assert_eq!(uses, results);
    }

    #[test]
    fn codex_failure_is_done_with_error() {
        let mut p = CodexParser::default();
        let ev = p.line(r#"{"type":"turn.failed","error":{"message":"model not supported"}}"#);
        assert!(matches!(&ev[0], UiEvent::Done { is_error: true, result, .. } if result == "model not supported"));
        assert!(p.line("garbage").is_empty());
    }

    fn gemini_events() -> Vec<UiEvent> {
        let mut p = GeminiParser::default();
        include_str!("../tests/fixtures/gemini-stream.jsonl").lines().flat_map(|l| p.line(l)).collect()
    }

    #[test]
    fn gemini_stream_maps_to_ui_events() {
        let ev = gemini_events();
        assert!(matches!(&ev[0], UiEvent::Session { session_id, model } if session_id == "6f2c1d0e-0000-4000-8000-000000000001" && model.starts_with("gemini")));
        let text: String = ev.iter().filter_map(|e| if let UiEvent::TextDelta { text, .. } = e { Some(text.as_str()) } else { None }).collect();
        assert_eq!(text, "파일을 만들게요.만들었어요: hello.txt");
        assert!(!text.contains("hello.txt를 만들어 줘"), "사용자 메시지는 내지 않는다");
        assert!(ev.iter().any(|e| matches!(e, UiEvent::ToolUse { id, name, path: Some(p), .. } if id == "write_file-1" && name == "Write" && p == "/work/hello.txt")));
        assert!(ev.iter().any(|e| matches!(e, UiEvent::ToolUse { name, summary, .. } if name == "Bash" && summary == "List files")));
        assert!(ev.iter().any(|e| matches!(e, UiEvent::ToolResult { id, is_error: true, summary } if id == "run_shell_command-2" && summary.contains("거부"))));
        let uses = ev.iter().filter(|e| matches!(e, UiEvent::ToolUse { .. })).count();
        let results = ev.iter().filter(|e| matches!(e, UiEvent::ToolResult { .. })).count();
        assert_eq!(uses, results);
        assert!(matches!(ev.last().unwrap(), UiEvent::Done { is_error: false, duration_ms: 4210, result, session_id, .. } if result.ends_with("hello.txt") && session_id == "6f2c1d0e-0000-4000-8000-000000000001"));
    }

    #[test]
    fn gemini_text_after_tool_is_a_new_block() {
        let ev = gemini_events();
        let ids: Vec<&str> = ev.iter().filter_map(|e| if let UiEvent::TextDelta { message_id, .. } = e { Some(message_id.as_str()) } else { None }).collect();
        assert_eq!(ids.first(), Some(&"gemini-0"));
        assert_ne!(ids.first(), ids.last());
    }

    #[test]
    fn gemini_error_result_is_done_with_error() {
        let mut p = GeminiParser::default();
        let ev = p.line(r#"{"type":"result","status":"error","error":{"type":"Error","message":"quota exceeded"},"stats":{"duration_ms":10}}"#);
        assert!(matches!(&ev[0], UiEvent::Done { is_error: true, result, .. } if result == "quota exceeded"));
        assert!(p.line("garbage").is_empty());
        assert!(p.line(r#"{"type":"error","severity":"warning","message":"x"}"#).is_empty());
    }
}
