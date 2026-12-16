export type Login = "yes" | "no" | "unknown";

export interface CliStatus {
  id: "claude" | "codex" | "gemini";
  installed: boolean;
  path: string | null;
  version: string | null;
  login: Login;
}

export interface FolderInfo {
  exists: boolean;
  name: string;
  harness: boolean;
  harnessVersion: string | null;
}

/** 한 턴에 쓴 양 (백엔드 stream.rs 의 Usage). 비용은 Claude만 */
export interface Usage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  costUsd: number | null;
}

/** 백엔드 stream.rs 의 UiEvent 와 같은 모양 */
export type UiEvent =
  | { kind: "session"; sessionId: string; model: string }
  | { kind: "textDelta"; messageId: string; text: string }
  | { kind: "textBlock"; messageId: string; text: string }
  | { kind: "toolUse"; id: string; name: string; summary: string; path: string | null }
  | { kind: "toolResult"; id: string; isError: boolean; summary: string }
  | { kind: "approval"; requestId: string; toolName: string; summary: string; path: string | null; description: string | null; input: unknown }
  | { kind: "done"; isError: boolean; result: string; durationMs: number; sessionId: string; usage: Usage | null }
  | { kind: "error"; message: string };

export interface TurnEvent {
  turnId: string;
  event: UiEvent;
}

export type ApprovalState = "pending" | "allowed" | "always" | "denied";

export type Block =
  | { type: "text"; messageId: string; text: string }
  | { type: "approval"; requestId: string; toolName: string; summary: string; path: string | null; description: string | null; state: ApprovalState; reason?: string }
  | { type: "tool"; id: string; name: string; summary: string; path: string | null; state: "running" | "ok" | "error"; result?: string };

export interface HarnessStatus {
  installed: boolean;
  version: string | null;
  trust: { claude: boolean; codex: boolean; gemini: boolean };
  /** Gemini CLI가 이 PC에 설치돼 있는가 (신뢰 등록 카드에 Gemini를 보일지 정한다) */
  geminiInstalled: boolean;
}

export interface RuleItem {
  level: "A" | "B" | "C";
  title: string;
  detail: string;
  source: string;
  /** 내 규칙 파일 이름 (내 규칙이 아니면 빈 문자열) */
  file: string;
  /** 꺼 둔 규칙 */
  off: boolean;
  /** 언제 읽히는지 (규칙 파일만) */
  when: string;
  /** 첫 규칙 만들기에서 AI가 짐작으로 더한 규칙 */
  guess?: boolean;
}

export interface RuleDetail {
  body: string;
  off: boolean;
}

export interface PackList {
  packs: string[];
  available: string[];
  /** 하네스 도구가 묶음 명령을 모르는 구버전 */
  unsupported: boolean;
  /** project.md 결과물에 코드·개발 흔적이 있는가 */
  devHint: boolean;
}

/** 사용자가 AI와 만든 프로젝트 스킬 (설치 기록에 없는 것) */
export interface MineSkill {
  name: string;
  description: string;
  off: boolean;
}

export interface RulesView {
  packs: string[];
  items: RuleItem[];
}

export interface FlowStage {
  dir: string;
  title: string;
  contract: boolean;
  outputs: number;
  check: "pass" | "fail" | null;
  reason: string | null;
}

export interface Flow {
  dir: string;
  title: string;
  stages: FlowStage[];
}

export interface FlowList {
  flows: Flow[];
}

export interface FlowIssue {
  level: "error" | "warn";
  flow: string;
  file: string;
  msg: string;
}

export interface FlowCheck {
  ok: boolean;
  issues: FlowIssue[];
  note?: string | null;
}

export interface Change {
  path: string;
  change: "modified" | "created" | "deleted";
}

export type Engine = "claude" | "codex" | "gemini";

export interface Turn {
  id: string;
  /** 이 턴을 맡은 AI */
  engine?: Engine;
  /** 턴 직전 checkpoint 시각 (유닉스 초). 0이면 하네스 없음 → 되돌리기 불가 */
  since?: number;
  changes?: Change[];
  undone?: string;
  /** 이 답에서 바뀐 규칙을 하네스에 반영한 결과 (결산 줄에 보임) */
  rulesNote?: { ok: boolean; text: string };
  /** 이 답에서 처음 파일을 보관한 경로 (_보관/처음/…) */
  kept?: string[];
  /** 이 답의 결과물 점검 (코드로 잰 것) */
  check?: CheckResult;
  prompt: string;
  startedAt: number;
  status: "running" | "done" | "error" | "stopped";
  blocks: Block[];
  durationMs?: number;
  /** 5시간 한도 대비 어림 % (끝난 턴만) */
  usagePct?: number;
  error?: string;
}

// ---------------------------------------------------------------- 스킬 (백엔드 skills.rs 와 같은 모양)
export type Badge = "safe" | "caution" | "danger";

export interface SkillSource {
  id: string;
  repo: string;
  path: string;
  official: boolean;
}

export interface SkillEntry {
  name: string;
  description: string;
  path: string;
  installed: boolean;
}

export interface SourceListing {
  source: SkillSource;
  commit: string;
  skills: SkillEntry[];
  error: string | null;
}

export interface SkillFinding {
  category: "network" | "delete" | "secret" | "env" | "shell" | "obfuscation";
  file: string;
  line: number;
  snippet: string;
  level: "caution" | "danger";
  inScript: boolean;
  /** 설명 글에서 나온 것 (실행되지 않음, 배지에 영향 없음) */
  doc: boolean;
}

export interface SkillInspection {
  name: string;
  source: string;
  path: string;
  commit: string;
  sha256: string;
  description: string;
  files: { path: string; size: number; script: boolean }[];
  scripts: string[];
  findings: SkillFinding[];
  badge: Badge;
  reasons: string[];
  canInstall: boolean;
}

export interface InstalledSkill {
  name: string;
  source: string;
  path: string;
  commit: string;
  sha256: string;
  installedAt: string;
  badge: Badge;
  off: boolean;
  present: boolean;
}

export interface SkillRecommendation {
  name: string;
  why: string;
  fit: number;
  source: string;
}

export interface SkillAiSummary {
  does: string;
  runs: string;
  careful: string;
}

export interface SkillUpdateCheck {
  hasUpdate: boolean;
  commit: string;
}

// ---------------------------------------------------------------- 첫 규칙 만들기 (백엔드 start.rs)
export interface Facts {
  total: number;
  kinds: { kind: string; count: number }[];
  recent: string[];
  dirs: string[];
  truncated: boolean;
}
export interface StartInput {
  sentence: string;
  outputs: string[];
  donts: string[];
  checks: string[];
  autonomy: string;
  field: string;
  fieldHint: string;
}
export interface StartResult {
  rules: string[];
  guesses: number;
  name: string;
  usage: Usage | null;
  syncError: string | null;
}
export interface SkillInput {
  sentence: string;
  outputs: string[];
  musts: string[];
  research: boolean;
  field: string;
  fieldHint: string;
}
export interface SkillResult {
  name: string;
  title: string;
  description: string;
  example: string;
  sources: number;
  unverified: string[];
  usage: Usage | null;
  syncError: string | null;
}

/** harness check --json */
export interface CheckResult {
  files: string[];
  kinds: string[];
  findings: { file: string; kind: string; msg: string }[];
}
