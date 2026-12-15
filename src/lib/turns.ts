import type { Turn, UiEvent } from "./types";
import { usagePercent } from "./usage";

/** 화면 이벤트 하나를 턴에 반영한다 (순수 함수). */
export function applyEvent(t: Turn, e: UiEvent): Turn {
  switch (e.kind) {
    case "textDelta": {
      const blocks = [...t.blocks];
      const last = blocks[blocks.length - 1];
      if (last && last.type === "text" && last.messageId === e.messageId) blocks[blocks.length - 1] = { ...last, text: last.text + e.text };
      else blocks.push({ type: "text", messageId: e.messageId, text: e.text });
      return { ...t, blocks };
    }
    case "textBlock": {
      // 흘러 들어온 글자가 이미 있으면 완성 블록은 버린다
      if (t.blocks.some((b) => b.type === "text" && b.messageId === e.messageId && b.text.length > 0)) return t;
      return { ...t, blocks: [...t.blocks, { type: "text", messageId: e.messageId, text: e.text }] };
    }
    case "toolUse":
      return { ...t, blocks: [...t.blocks, { type: "tool", id: e.id, name: e.name, summary: e.summary, path: e.path, state: "running" }] };
    case "toolResult":
      return {
        ...t,
        blocks: t.blocks.map((b) => (b.type === "tool" && b.id === e.id ? { ...b, state: e.isError ? "error" : "ok", result: e.summary } : b)),
      };
    case "approval":
      return { ...t, blocks: [...t.blocks, { type: "approval", requestId: e.requestId, toolName: e.toolName, summary: e.summary, path: e.path, description: e.description, state: "pending" }] };
    case "done":
      return {
        ...t,
        status: e.isError ? "error" : "done",
        durationMs: e.durationMs || Date.now() - t.startedAt,
        usagePct: e.usage ? usagePercent(e.usage, t.engine ?? "claude") : undefined,
        error: e.isError ? e.result : undefined,
        blocks: t.blocks.map((b) => (b.type === "tool" && b.state === "running" ? { ...b, state: "ok" } : b)),
      };
    case "error":
      return {
        ...t,
        status: e.message.startsWith("멈췄") ? "stopped" : "error",
        error: e.message,
        blocks: t.blocks.map((b) => (b.type === "tool" && b.state === "running" ? { ...b, state: "error" } : b.type === "approval" && b.state === "pending" ? { ...b, state: "denied" } : b)),
      };
    default:
      return t;
  }
}
