import type { Engine } from "../lib/types";
import { ko } from "../i18n/ko";

const LETTER: Record<string, string> = { claude: "클", codex: "코", gemini: "제" };

/** 두 AI를 색으로 가르는 작은 원: 클 = Claude Code(흙빛 주황), 코 = Codex(청록) */
export function Avatar({ engine, size = "md" }: { engine: Engine | string; size?: "sm" | "md" }) {
  return (
    <span className={`ai-av ai-av-${size}`} data-ai={engine} role="img" aria-label={ko.clis.names[engine] ?? engine}>
      {LETTER[engine] ?? "·"}
    </span>
  );
}
