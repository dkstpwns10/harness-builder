//! 실제 Claude Code로 한 턴을 돌린다 (구독 사용량을 쓰므로 기본 실행에서 빠진다).
//! cargo test --test live_claude -- --ignored --nocapture

use harness_builder_lib::{cli, run_claude, stream::UiEvent};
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
    run_claude(&claude, &dir, "한국어로 세 문장짜리 짧은 이야기를 들려줘. 도구는 쓰지 마.", None, Arc::new(Default::default()), |e| {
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
