//! 실제 Claude Code로 한 턴을 돌린다 (구독 사용량을 쓰므로 기본 실행에서 빠진다).
//! cargo test --test live_claude -- --ignored --nocapture

use harness_builder_lib::{cli, run_claude, stream::UiEvent, Answer};
use tokio::sync::mpsc;
use std::sync::Arc;
use std::time::Instant;

#[tokio::test(flavor = "multi_thread")]
#[ignore]
async fn streams_a_real_turn() {
    let claude = cli::find("claude").expect("claude 설치 필요");
    let dir = std::env::temp_dir().join(format!("hb-live-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let start = Instant::now();
    let mut seen: Vec<(u128, UiEvent)> = vec![];
    run_claude(&claude, &dir, "한국어로 세 문장짜리 짧은 이야기를 들려줘. 도구는 쓰지 마.", None, "edits", mpsc::unbounded_channel().1, Arc::new(Default::default()), |e| {
        seen.push((start.elapsed().as_millis(), e));
    })
    .await;
    let deltas: Vec<u128> = seen.iter().filter(|(_, e)| matches!(e, UiEvent::TextDelta { .. })).map(|(t, _)| *t).collect();
    for (t, e) in &seen {
        if !matches!(e, UiEvent::TextDelta { .. }) {
            println!("{t:>6}ms {e:?}");
        }
    }
    println!("text deltas: {} (first {:?}ms, last {:?}ms)", deltas.len(), deltas.first(), deltas.last());
    assert!(matches!(seen.first().map(|s| &s.1), Some(UiEvent::Session { .. })));
    assert!(deltas.len() >= 2, "답이 여러 조각으로 흘러 들어와야 한다");
    assert!(deltas.last().unwrap() > deltas.first().unwrap(), "조각이 시간차를 두고 도착해야 한다");
    assert!(matches!(seen.last().map(|s| &s.1), Some(UiEvent::Done { is_error: false, .. })));
    let _ = std::fs::remove_dir_all(&dir);
}

/// 승인 통로 실제 확인: 물어보기 모드에서 파일 만들기를 시키고 허용/거절을 각각 반영하는지 본다.
async fn approval_turn(allow: bool) -> (bool, Vec<UiEvent>) {
    let claude = cli::find("claude").expect("claude 설치 필요");
    let dir = std::env::temp_dir().join(format!("hb-live-perm-{}-{}", allow, std::process::id()));
    std::fs::create_dir_all(dir.join(".claude")).unwrap();
    // 개발 PC의 전역 허용 규칙을 이기도록 ask 규칙을 둔다 (하네스의 .harness/sync ask 규칙과 같은 경로)
    std::fs::write(dir.join(".claude/settings.json"), r#"{"permissions":{"ask":["Bash"]}}"#).unwrap();
    let (tx, rx) = mpsc::unbounded_channel();
    let mut seen = vec![];
    run_claude(&claude, &dir, "Bash 도구로 `cp /etc/hostname hello.txt` 를 실행해 줘. 다른 말은 짧게.", None, "ask", rx, Arc::new(Default::default()), |e| {
        if let UiEvent::Approval { request_id, .. } = &e {
            let _ = tx.send(Answer { request_id: request_id.clone(), allow, message: "시험에서 거절".into() });
        }
        seen.push(e);
    })
    .await;
    let exists = dir.join("hello.txt").exists();
    let _ = std::fs::remove_dir_all(&dir);
    (exists, seen)
}

#[tokio::test(flavor = "multi_thread")]
#[ignore]
async fn approval_allow_runs_the_tool() {
    let (exists, seen) = approval_turn(true).await;
    assert!(seen.iter().any(|e| matches!(e, UiEvent::Approval { .. })), "승인 요청이 와야 한다: {seen:?}");
    assert!(exists, "허용하면 파일이 만들어져야 한다");
    assert!(matches!(seen.last(), Some(UiEvent::Done { is_error: false, .. })));
}

#[tokio::test(flavor = "multi_thread")]
#[ignore]
async fn approval_deny_blocks_the_tool() {
    let (exists, seen) = approval_turn(false).await;
    assert!(seen.iter().any(|e| matches!(e, UiEvent::Approval { .. })), "승인 요청이 와야 한다: {seen:?}");
    assert!(!exists, "거절하면 파일이 없어야 한다");
    assert!(matches!(seen.last(), Some(UiEvent::Done { .. })));
}
