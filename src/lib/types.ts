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

export interface Turn {
  id: string;
  prompt: string;
  startedAt: number;
  status: "running" | "done" | "error" | "stopped";
  blocks: Block[];
  durationMs?: number;
  error?: string;
}
