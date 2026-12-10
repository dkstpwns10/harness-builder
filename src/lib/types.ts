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

/** 백엔드 stream.rs 의 UiEvent 와 같은 모양 */
export type UiEvent =
  | { kind: "session"; sessionId: string; model: string }
  | { kind: "textDelta"; messageId: string; text: string }
  | { kind: "textBlock"; messageId: string; text: string }
  | { kind: "toolUse"; id: string; name: string; summary: string; path: string | null }
  | { kind: "toolResult"; id: string; isError: boolean; summary: string }
  | { kind: "done"; isError: boolean; result: string; durationMs: number; sessionId: string }
  | { kind: "error"; message: string };

export interface TurnEvent {
  turnId: string;
  event: UiEvent;
}

export type Block =
  | { type: "text"; messageId: string; text: string }
  | { type: "tool"; id: string; name: string; summary: string; path: string | null; state: "running" | "ok" | "error"; result?: string };

export interface HarnessStatus {
  installed: boolean;
  version: string | null;
  trust: { claude: boolean; codex: boolean };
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
}

export interface RuleDetail {
  body: string;
  off: boolean;
}

export interface RulesView {
  packs: string[];
  items: RuleItem[];
}

export interface Change {
  path: string;
  change: "modified" | "created" | "deleted";
}

export type Engine = "claude" | "codex";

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
  prompt: string;
  startedAt: number;
  status: "running" | "done" | "error" | "stopped";
  blocks: Block[];
  durationMs?: number;
  error?: string;
}
