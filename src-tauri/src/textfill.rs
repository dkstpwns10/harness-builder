//! 흐린 쪽 옮겨 적기 (계획서 v2 N5): OCR이 못 읽은 쪽을, AI가 그 파일을 처음 열었을 때(`harness text todo`)
//! 싼 모델이 한 번 옮겨 적고 `harness text fill`로 텍스트 층에 넣는다. 다음부터는 텍스트로 읽는다.
//! Claude는 Haiku + Read 도구(그림 또는 PDF의 그 쪽), Codex는 그림만(-i, 낮은 추론), Gemini는 하지 않는다.
//! 한 번에 20쪽까지 (한 쪽 약 0.02%).

use crate::stream::Usage;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::time::Duration;

pub const TX_SYSTEM: &str = r#"너는 문서 그림 속 글을 그대로 옮겨 적는다. Read 도구로 주어진 파일(그림, 또는 PDF의 지정한 쪽)을 읽고 보이는 글을 위에서 아래로 옮긴다. 요약·해석·맞춤법 교정·덧붙임 금지. 흐리거나 확실하지 않은 글자는 [판독 불가]로 적고 추측하지 않는다(숫자는 특히). 표는 한 행을 한 줄로, 칸은 " | "로 구분한다. 답은 JSON 객체 하나만: {"쪽 번호": "옮긴 글"}."#;

#[derive(Deserialize, Debug, Clone)]
pub struct TodoPage {
    pub n: u32,
    pub img: Option<String>,
}

#[derive(Deserialize, Debug, Clone)]
pub struct TodoFile {
    pub rel: String,
    pub abs: String,
    pub image: bool,
    pub pages: Vec<TodoPage>,
}

#[derive(Serialize, Debug, Default, Clone)]
pub struct Filled {
    pub pages: u32,
    pub usage: Option<Usage>,
}

/// 엔진이 옮길 수 있는 쪽과 요청 글 (없으면 None)
pub fn prompt_for(f: &TodoFile, engine: &str) -> Option<(String, Vec<u32>, Vec<String>)> {
    let mut lines = vec![];
    let mut ns = vec![];
    let mut imgs = vec![];
    for p in &f.pages {
        match (&p.img, engine) {
            (Some(i), "codex") => {
                lines.push(format!("- {}쪽: 붙인 그림 {}번째", p.n, imgs.len() + 1));
                imgs.push(i.clone());
            }
            (Some(i), _) => lines.push(format!("- {}쪽: {i}", p.n)),
            (None, "codex") => continue,
            (None, _) if !f.image => lines.push(format!("- {}쪽: {} 의 {}쪽 (Read 의 pages 인자로 그 쪽만)", p.n, f.abs, p.n)),
            (None, _) => continue,
        }
        ns.push(p.n);
    }
    (!ns.is_empty()).then(|| (format!("다음을 옮겨 적어라.\n{}\n", lines.join("\n")), ns, imgs))
}

/// 답에서 {"쪽": "글"} 만 남긴다 (요청한 쪽만)
pub fn parse_answer(text: &str, want: &[u32]) -> serde_json::Map<String, serde_json::Value> {
    let mut out = serde_json::Map::new();
    if let Some(serde_json::Value::Object(o)) = crate::skills::extract_json(text, '{', '}') {
        for (k, v) in o {
            if let (Ok(n), Some(t)) = (k.trim().trim_end_matches('쪽').parse::<u32>(), v.as_str()) {
                if want.contains(&n) && !t.trim().is_empty() {
                    out.insert(n.to_string(), serde_json::Value::String(t.to_string()));
                }
            }
        }
    }
    out
}

fn add(a: Option<Usage>, b: Option<Usage>) -> Option<Usage> {
    match (a, b) {
        (Some(a), Some(b)) => Some(Usage {
            input: a.input + b.input,
            output: a.output + b.output,
            cache_read: a.cache_read + b.cache_read,
            cache_write: a.cache_write + b.cache_write,
            cost_usd: match (a.cost_usd, b.cost_usd) {
                (Some(x), Some(y)) => Some(x + y),
                (x, y) => x.or(y),
            },
        }),
        (a, b) => a.or(b),
    }
}

async fn ask(cache: &Path, dir: &Path, engine: &str, prompt: &str, imgs: &[String]) -> Option<(String, Option<Usage>)> {
    use tokio::io::AsyncWriteExt;
    use tokio::process::Command;
    let scratch = cache.join("ai-scratch");
    std::fs::create_dir_all(&scratch).ok()?;
    let exe = crate::cli::find(if engine == "codex" { "codex" } else { "claude" })?;
    let mut cmd = Command::new(exe);
    crate::proc::quiet(&mut cmd);
    if engine == "codex" {
        cmd.args(["exec", "--json", "--sandbox", "read-only", "--skip-git-repo-check", "--ephemeral", "-c", "model_reasoning_effort=\"low\"", "-c"]).arg(format!("developer_instructions={}", serde_json::to_string(TX_SYSTEM).unwrap_or_default()));
        for i in imgs {
            cmd.arg(format!("--image={i}"));
        }
        cmd.arg("-");
    } else {
        cmd.args(["-p", "--model", "haiku", "--output-format", "json", "--no-session-persistence", "--setting-sources", "", "--tools", "Read", "--allowedTools", "Read", "--add-dir"]).arg(dir).args(["--system-prompt", TX_SYSTEM]);
    }
    cmd.current_dir(&scratch).stdin(std::process::Stdio::piped()).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::null()).kill_on_drop(true);
    let mut child = cmd.spawn().ok()?;
    if let Some(mut si) = child.stdin.take() {
        let _ = si.write_all(prompt.as_bytes()).await;
    }
    let out = tokio::time::timeout(Duration::from_secs(240), child.wait_with_output()).await.ok()?.ok()?;
    let stdout = String::from_utf8_lossy(&out.stdout).into_owned();
    if engine == "codex" {
        let usage = stdout.lines().filter_map(|l| serde_json::from_str::<serde_json::Value>(l).ok()).filter(|v| v["type"] == "turn.completed").last().and_then(|v| crate::stream::codex_usage(&v));
        Some((crate::skills::codex_answer(&stdout)?, usage))
    } else {
        let usage = serde_json::from_str::<serde_json::Value>(stdout.trim()).ok().and_then(|v| crate::stream::claude_usage(&v));
        Some((crate::skills::claude_answer(&stdout)?, usage))
    }
}

/// 열어 본 문서의 흐린 쪽을 옮겨 적는다. 옮긴 쪽 수와 사용량
pub async fn fill_wanted(cache: &Path, dir: &Path, engine: &str) -> Filled {
    let mut r = Filled::default();
    if !(engine == "claude" || engine == "codex") {
        return r;
    }
    let Ok((true, out)) = crate::harness::run(dir, &["text", "todo", "--max", "20", "--json"]).await else { return r };
    let Ok(todo) = serde_json::from_str::<Vec<TodoFile>>(out.lines().last().unwrap_or("[]")) else { return r };
    for f in todo {
        // 한 번에 5쪽씩 (답이 너무 길어지지 않게)
        for chunk in f.pages.chunks(5) {
            let part = TodoFile { pages: chunk.to_vec(), ..f.clone() };
            let Some((prompt, want, imgs)) = prompt_for(&part, engine) else { continue };
            let Some((answer, usage)) = ask(cache, dir, engine, &prompt, &imgs).await else { continue };
            r.usage = add(r.usage.take(), usage);
            let got = parse_answer(&answer, &want);
            if got.is_empty() {
                continue;
            }
            let tmp = cache.join("ai-scratch").join("fill.json");
            if std::fs::write(&tmp, serde_json::Value::Object(got.clone()).to_string()).is_err() {
                continue;
            }
            if let Ok((true, _)) = crate::harness::run(dir, &["text", "fill", &f.rel, &tmp.to_string_lossy()]).await {
                r.pages += got.len() as u32;
            }
            let _ = std::fs::remove_file(&tmp);
        }
    }
    r
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(image: bool, pages: &[(u32, Option<&str>)]) -> TodoFile {
        TodoFile { rel: "a.pdf".into(), abs: "/p/a.pdf".into(), image, pages: pages.iter().map(|(n, i)| TodoPage { n: *n, img: i.map(String::from) }).collect() }
    }

    #[test]
    fn prompts_per_engine() {
        let f = file(false, &[(2, Some("/p/.harness/text/a.pdf.img/2.jpg")), (5, None)]);
        let (p, ns, imgs) = prompt_for(&f, "claude").unwrap();
        assert_eq!(ns, vec![2, 5]);
        assert!(imgs.is_empty());
        assert!(p.contains("- 2쪽: /p/.harness/text/a.pdf.img/2.jpg") && p.contains("- 5쪽: /p/a.pdf 의 5쪽"));
        // Codex는 그림만, 붙여서 넘긴다
        let (p, ns, imgs) = prompt_for(&f, "codex").unwrap();
        assert_eq!((ns, imgs), (vec![2], vec!["/p/.harness/text/a.pdf.img/2.jpg".to_string()]));
        assert!(p.contains("붙인 그림 1번째"));
        assert!(prompt_for(&file(false, &[(5, None)]), "codex").is_none());
        // 읽을 수 없는 그림 파일(tif 등)은 건너뛴다
        assert!(prompt_for(&file(true, &[(1, None)]), "claude").is_none());
    }

    #[test]
    fn answer_only_requested_pages() {
        let a = "```json\n{\"2\": \"소독 실시 안내\", \"3쪽\": \"x\", \"9\": \"요청 안 함\", \"5\": \"  \"}\n```";
        let m = parse_answer(a, &[2, 3, 5]);
        assert_eq!(m.len(), 2);
        assert_eq!(m["2"], "소독 실시 안내");
        assert_eq!(m["3"], "x");
        assert!(parse_answer("모르겠어요", &[1]).is_empty());
    }

    /// 실제 CLI로 옮겨 적기: HB_DIR=<폴더> HB_ENGINE=claude HB_HARNESS=<harness> cargo test --lib live_fill -- --ignored --nocapture
    #[tokio::test]
    #[ignore]
    async fn live_fill() {
        let dir = std::path::PathBuf::from(std::env::var("HB_DIR").unwrap());
        let cache = std::env::temp_dir().join("hb-live-fill");
        let r = fill_wanted(&cache, &dir, &std::env::var("HB_ENGINE").unwrap_or("claude".into())).await;
        println!("{}", serde_json::to_string(&r).unwrap());
    }
}
