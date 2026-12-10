// 화면 ↔ Rust 코어. Tauri 밖(브라우저 미리보기·시험)에서는 같은 모양의 가짜 응답을 쓴다.
import type { CliStatus, FolderInfo, TurnEvent, UiEvent } from "./types";

const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

type Unlisten = () => void;

export async function detectClis(): Promise<CliStatus[]> {
  if (inTauri) return (await import("@tauri-apps/api/core")).invoke("detect_clis");
  return mock.detect();
}

export async function inspectFolder(dir: string): Promise<FolderInfo> {
  if (inTauri) return (await import("@tauri-apps/api/core")).invoke("inspect_folder", { dir });
  return mock.inspect(dir);
}

export async function pickFolder(): Promise<string | null> {
  if (inTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const r = await open({ directory: true, multiple: false, title: "작업 폴더 고르기" });
    return typeof r === "string" ? r : null;
  }
  return mock.pick();
}

export async function sendMessage(turnId: string, dir: string, prompt: string, sessionId: string | null): Promise<void> {
  if (inTauri) return (await import("@tauri-apps/api/core")).invoke("send_message", { turnId, dir, prompt, sessionId });
  return mock.send(turnId, prompt);
}

export async function stopTurn(): Promise<void> {
  if (inTauri) return (await import("@tauri-apps/api/core")).invoke("stop_turn");
  return mock.stop();
}

export async function onTurnEvent(cb: (e: TurnEvent) => void): Promise<Unlisten> {
  if (inTauri) {
    const { listen } = await import("@tauri-apps/api/event");
    return listen<TurnEvent>("turn-event", (m) => cb(m.payload));
  }
  mock.listeners.add(cb);
  return () => mock.listeners.delete(cb);
}

// ---------------------------------------------------------------- 미리보기용 가짜 코어
// ?state=noclaude | nofolder 로 빈 상태를 볼 수 있다.
const params = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
const mock = {
  listeners: new Set<(e: TurnEvent) => void>(),
  timers: [] as number[],
  async detect(): Promise<CliStatus[]> {
    await wait(400);
    const noClaude = params.get("state") === "noclaude";
    return [
      { id: "claude", installed: !noClaude, path: noClaude ? null : "~/.local/bin/claude", version: noClaude ? null : "2.1.333 (Claude Code)", login: noClaude ? "no" : "yes" },
      { id: "codex", installed: true, path: "~/.local/bin/codex", version: "codex-cli 0.169.0", login: "yes" },
      { id: "gemini", installed: false, path: null, version: null, login: "no" },
    ];
  },
  async inspect(dir: string): Promise<FolderInfo> {
    return { exists: true, name: dir.split("/").pop() || dir, harness: true, harnessVersion: "0.3.0" };
  },
  async pick() {
    return "/Users/me/문서/웹소설-염동력";
  },
  emit(turnId: string, event: UiEvent, at: number) {
    this.timers.push(window.setTimeout(() => this.listeners.forEach((l) => l({ turnId, event })), at));
  },
  async send(turnId: string, _prompt: string) {
    const m1 = "msg_mock_1";
    const m2 = "msg_mock_2";
    this.emit(turnId, { kind: "session", sessionId: "mock-session", model: "mock" }, 300);
    const first = "1화 원고를 먼저 읽어 볼게요.";
    [...first].forEach((ch, i) => this.emit(turnId, { kind: "textDelta", messageId: m1, text: ch }, 600 + i * 28));
    this.emit(turnId, { kind: "toolUse", id: "t1", name: "Read", summary: "원고/1화.md", path: "/Users/me/문서/웹소설-염동력/원고/1화.md" }, 1500);
    this.emit(turnId, { kind: "toolResult", id: "t1", isError: false, summary: "# 1화" }, 1900);
    this.emit(turnId, { kind: "toolUse", id: "t2", name: "Edit", summary: "원고/1화.md", path: "/Users/me/문서/웹소설-염동력/원고/1화.md" }, 2300);
    this.emit(turnId, { kind: "toolResult", id: "t2", isError: false, summary: "수정됨" }, 2800);
    const second =
      "맞춤법 일곱 군데를 고쳤어요. '됬다'를 '됐다'로, '왠지'의 띄어쓰기를 바로잡는 식이에요. 문장 순서나 표현은 건드리지 않았어요.\n\n인물 이름 '강민준'이 3장에서 '강민중'으로 한 번 다르게 적혀 있었는데, 이건 오타인지 의도인지 몰라서 그대로 두었어요.";
    [...second].forEach((ch, i) => this.emit(turnId, { kind: "textDelta", messageId: m2, text: ch }, 3000 + i * 18));
    const end = 3000 + second.length * 18 + 300;
    this.emit(turnId, { kind: "done", isError: false, result: second, durationMs: end, sessionId: "mock-session" }, end);
  },
  async stop() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.listeners.forEach((l) => l({ turnId: "*", event: { kind: "error", message: "멈췄습니다. 여기까지 한 일은 그대로 남아 있습니다." } }));
  },
};

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
