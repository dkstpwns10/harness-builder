import type { Engine } from "./types";

/** 권한 수준 id. 백엔드 lib.rs 의 claude_mode / codex_sandbox 와 같은 값 */
export type ClaudeLevel = "ask" | "edits" | "plan" | "all";
export type CodexLevel = "read" | "write" | "all";
export type PermLevel = ClaudeLevel | CodexLevel;

export const LEVELS: Record<"claude" | "codex", PermLevel[]> = {
  claude: ["ask", "edits", "plan", "all"],
  codex: ["read", "write", "all"],
};
export const DEFAULT_LEVEL: Record<"claude" | "codex", PermLevel> = { claude: "edits", codex: "write" };

const key = (folder: string, engine: string) => `hb.perm.${engine}.${folder}`;

const base = (e: Engine): "claude" | "codex" => (e === "codex" ? "codex" : "claude");

export function loadPerm(folder: string | null, engine: Engine): PermLevel {
  const b = base(engine);
  if (!folder) return DEFAULT_LEVEL[b];
  try {
    const v = localStorage.getItem(key(folder, b)) as PermLevel | null;
    if (v && LEVELS[b].includes(v)) return v;
  } catch {
    /* 읽지 못하면 기본 수준 */
  }
  return DEFAULT_LEVEL[b];
}

export function savePerm(folder: string, engine: Engine, level: PermLevel) {
  try {
    localStorage.setItem(key(folder, base(engine)), level);
  } catch {
    /* 저장이 안 돼도 이번 실행에서는 쓴다 */
  }
}

/** 같은 도구 + 같은 대상이면 "이번 대화 동안 허용"이 적용된다 */
export const approvalKey = (toolName: string, summary: string) => `${toolName}|${summary}`;
