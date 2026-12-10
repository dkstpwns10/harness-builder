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
    /// 턴 끝
    Done { is_error: bool, result: String, duration_ms: u64, session_id: String },
    /// 실행 실패 (CLI 없음, 비정상 종료 등)
    Error { message: String },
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
            "result" => vec![UiEvent::Done {
                is_error: v.get("is_error").and_then(Value::as_bool).unwrap_or(false),
                result: s(&v, "result"),
                duration_ms: v.get("duration_ms").and_then(Value::as_u64).unwrap_or(0),
                session_id: s(&v, "session_id"),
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
            "turn.completed" => vec![UiEvent::Done { is_error: false, result: self.last_text.clone(), duration_ms: 0, session_id: self.thread_id.clone() }],
            "turn.failed" => vec![UiEvent::Done { is_error: true, result: s(&v["error"], "message"), duration_ms: 0, session_id: self.thread_id.clone() }],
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
    fn ignores_garbage_and_subagents() {
        let mut p = Parser::default();
        assert!(p.line("not json").is_empty());
        assert!(p.line(r#"{"type":"assistant","parent_tool_use_id":"toolu_1","message":{"id":"m","content":[{"type":"text","text":"x"}]}}"#).is_empty());
    }

    #[test]
    fn summaries() {
        let (t, p) = tool_summary("Edit", &serde_json::json!({"file_path": "/w/원고/1화.md", "old_string": "a"}));
        assert_eq!((t.as_str(), p.as_deref()), ("/w/원고/1화.md", Some("/w/원고/1화.md")));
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
}
