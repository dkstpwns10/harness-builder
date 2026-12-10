// 화면 ↔ Rust 코어. Tauri 밖(브라우저 미리보기·시험)에서는 같은 모양의 가짜 응답을 쓴다.
import { ko } from "../i18n/ko";
import type { Change, Engine, CliStatus, FolderInfo, HarnessStatus, RuleDetail, RuleItem, RulesView, TurnEvent, UiEvent } from "./types";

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

async function call<T>(cmd: string, args: Record<string, unknown>, fallback: () => Promise<T>): Promise<T> {
  if (inTauri) return (await import("@tauri-apps/api/core")).invoke<T>(cmd, args);
  return fallback();
}

export const harnessStatus = (dir: string) => call<HarnessStatus>("harness_status", { dir }, () => mock.harnessStatus());
export const harnessInstall = (dir: string, dev: boolean) => call<string>("harness_install", { dir, dev }, () => mock.install(dev));
export const harnessTrust = (dir: string) => call<string>("harness_trust", { dir }, () => mock.trust());
export const harnessRules = (dir: string) => call<RulesView>("harness_rules", { dir }, () => mock.rules());
export const harnessGenerate = (dir: string) => call<string>("harness_generate", { dir }, () => mock.generate());
export const ruleRead = (dir: string, name: string) => call<RuleDetail>("project_rule_read", { dir, name }, () => mock.ruleRead(name));
export const ruleWrite = (dir: string, name: string, body: string) => call<string>("project_rule_write", { dir, name, body }, () => mock.ruleWrite(name, body));
export const ruleToggle = (dir: string, name: string, on: boolean) => call<string>("project_rule_toggle", { dir, name, on }, () => mock.ruleToggle(name, on));
export const turnChanges = (dir: string, since: number) => call<Change[]>("turn_changes", { dir, since }, () => mock.changes());
export const undoTurn = (dir: string, since: number) => call<string>("undo_turn", { dir, since }, () => mock.undo());

export async function sendMessage(turnId: string, dir: string, prompt: string, sessionId: string | null, engine: Engine = "claude"): Promise<number> {
  if (inTauri) return (await import("@tauri-apps/api/core")).invoke("send_message", { turnId, dir, prompt, sessionId, engine });
  return mock.send(turnId, prompt, engine);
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
  installed: params.get("state") !== "noharness",
  hasRules: params.get("state") !== "norules",
  interviewTurn: false,
  trusted: false,
  async inspect(dir: string): Promise<FolderInfo> {
    return { exists: true, name: dir.split("/").pop() || dir, harness: this.installed, harnessVersion: this.installed ? "0.3.0" : null };
  },
  async harnessStatus(): Promise<HarnessStatus> {
    return { installed: this.installed, version: this.installed ? "0.3.0" : null, trust: { claude: this.trusted, codex: this.trusted } };
  },
  async install(_dev: boolean) {
    await wait(900);
    this.installed = true;
    return "HARNESS INSTALL: harness 0.3.0 를 설치했습니다.";
  },
  async trust() {
    await wait(400);
    this.trusted = true;
    return "HARNESS TRUST: 등록했습니다.";
  },
  ruleFiles: {
    "names.md": { body: "# 등장인물 이름은 설정집을 따른다\n\n- **강민준**, **서하린**처럼 설정집에 적힌 이름만 쓴다.\n- 새 인물이 필요하면 먼저 물어본다.", off: false, when: "원고 폴더 안 파일을 다룰 때" },
    "old-episodes.md": { body: "# 기존 회차는 허락 없이 고치지 않는다\n\n- 작가가 허락하기 전에는 수정하지 않는다.", off: true, when: "항상 읽혀요" },
  } as Record<string, { body: string; off: boolean; when: string }>,
  async ruleRead(name: string): Promise<RuleDetail> {
    const f = this.ruleFiles[name];
    if (!f || /[\\/]|\.\./.test(name)) throw "그 규칙 파일을 찾지 못했어요.";
    return { body: f.body, off: f.off };
  },
  async ruleWrite(name: string, body: string) {
    await wait(400);
    if (!this.ruleFiles[name]) throw "그 규칙 파일을 찾지 못했어요.";
    this.ruleFiles[name].body = body;
    return "HARNESS GENERATE: 반영했습니다.";
  },
  async ruleToggle(name: string, on: boolean) {
    await wait(400);
    if (!this.ruleFiles[name]) throw "그 규칙 파일을 찾지 못했어요.";
    this.ruleFiles[name].off = !on;
    return "HARNESS GENERATE: 반영했습니다.";
  },
  async rules(): Promise<RulesView> {
    const title = (b: string) => b.split("\n")[0].replace(/^#+\s*/, "");
    const mine: RuleItem[] = this.hasRules
      ? Object.entries(this.ruleFiles).map(([file, f]) => ({
          level: "C" as const, title: title(f.body), detail: f.when === "항상 읽혀요" ? "" : f.when,
          source: `project · ${file.replace(/\.md$/, "")}`, file, off: f.off, when: f.when,
        }))
      : [];
    const base = await this.rulesBase();
    return { packs: base.packs, items: [...base.items.map((i) => ({ ...i, file: "", off: false, when: "" })), ...mine] };
  },
  async rulesBase(): Promise<{ packs: string[]; items: Omit<RuleItem, "file" | "off" | "when">[] }> {
    return {
      packs: ["core"],
      items: [
        { level: "A", title: "비밀 파일 읽기·수정 금지", detail: ".env, 키 파일 (Claude Code)", source: "harness.toml · core" },
        { level: "B", title: "고치기 전 원본 보관", detail: "AI가 파일을 고치거나 지우기 전 내용을 보관해, 답마다 되돌릴 수 있어요", source: "하네스 안전망" },
        { level: "B", title: "작업 폴더 밖 수정 막기", detail: "이 폴더 밖의 파일은 고치지 못하게 해요", source: "하네스 안전망" },
        { level: "B", title: "되돌릴 수 없는 명령 막기", detail: "통째 삭제, 이력 지우기, 비밀 정보 출력 같은 명령", source: "하네스 안전망" },
        { level: "C", title: "Triage 먼저", detail: "작업을 받으면 등급(LIGHT / STANDARD / FULL)을 판정하고, 첫 응답에 한 줄을 쓴다", source: "core · r10-triage" },
        { level: "C", title: "결정은 사용자 몫", detail: "요구사항, trade-off, 정책, 최종 승인을 AI가 임의로 확정하지 않는다", source: "core · r20-decisions" },
        { level: "C", title: "완료는 근거로 판정", detail: "\"완료했습니다\"는 근거가 아니다", source: "core · r40-done" },
      ],
    };
  },
  async generate() {
    await wait(500);
    this.hasRules = true;
    return "HARNESS GENERATE: 반영했습니다.";
  },
  async changes(): Promise<Change[]> {
    if (this.interviewTurn) return [{ path: ".harness/project/rules/names.md", change: "created" }];
    return [{ path: "원고/1화.md", change: "modified" }];
  },
  async undo() {
    await wait(300);
    return "UNDO: 1개 파일을 되돌렸습니다.";
  },
  async pick() {
    return "/Users/me/문서/웹소설-염동력";
  },
  emit(turnId: string, event: UiEvent, at: number) {
    this.timers.push(window.setTimeout(() => this.listeners.forEach((l) => l({ turnId, event })), at));
  },
  async send(turnId: string, prompt: string, engine: Engine): Promise<number> {
    this.interviewTurn = prompt.startsWith(ko.interview.start);
    const m1 = "msg_mock_1";
    const m2 = "msg_mock_2";
    if (engine === "codex") return this.sendCodex(turnId);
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
    return this.installed ? Math.floor(Date.now() / 1000) : 0;
  },
  /** Codex는 글자가 흘러 들어오지 않고 한 문단씩 완성되어 온다 (실제 출력 모양) */
  async sendCodex(turnId: string): Promise<number> {
    this.emit(turnId, { kind: "session", sessionId: "mock-codex-thread", model: "codex" }, 300);
    this.emit(turnId, { kind: "textBlock", messageId: "item_0", text: "1화 원고를 읽고 맞춤법을 고칠게요." }, 800);
    this.emit(turnId, { kind: "toolUse", id: "c1", name: "Edit", summary: "/Users/me/문서/웹소설-염동력/원고/1화.md", path: "/Users/me/문서/웹소설-염동력/원고/1화.md" }, 1300);
    this.emit(turnId, { kind: "toolResult", id: "c1", isError: false, summary: "" }, 1900);
    const text = "맞춤법 일곱 군데를 고쳤어요. 문장 순서나 표현은 건드리지 않았어요.";
    this.emit(turnId, { kind: "textBlock", messageId: "item_2", text }, 2300);
    this.emit(turnId, { kind: "done", isError: false, result: text, durationMs: 0, sessionId: "mock-codex-thread" }, 2500);
    return this.installed ? Math.floor(Date.now() / 1000) : 0;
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
