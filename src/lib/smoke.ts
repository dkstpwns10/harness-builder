// 자동 점검 모드: 실제 앱이 HB_SMOKE_DIR/HB_SMOKE_PROMPT 와 함께 실행됐을 때만 동작한다.
// 화면 경로 그대로(보내기 → 이벤트 → 장부 렌더) 한 턴을 돌리고, 화면에 실제로 그려진 것을 보고한다.
import type { CliStatus, TurnEvent } from "./types";

const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface Smoke {
  dir: string;
  prompt: string;
  install: string | null;
  /** true면 설치 뒤 "규칙 만들기" 버튼과 같은 경로로 인터뷰 문장 + prompt(답변 묶음)를 보낸다 */
  interview: boolean;
  /** HB_SMOKE_ENGINE=codex|gemini 면 그 엔진으로 보낸다 (기본 claude) */
  engine: "claude" | "codex" | "gemini";
}

export async function smokeConfig(): Promise<Smoke | null> {
  if (!inTauri) return null;
  return (await import("@tauri-apps/api/core")).invoke("smoke_config");
}

export function smokeWatch(startedAt: number, clis: CliStatus[] | null, after?: () => Promise<Record<string, unknown>>) {
  const deltaTimes: number[] = [];
  const renderedLengths: number[] = [];
  const onEvent = async ({ event }: TurnEvent) => {
    if (event.kind === "textDelta") {
      deltaTimes.push(Date.now() - startedAt);
      // 이벤트 직후 화면에 실제로 그려진 답변 길이를 잰다 (흐름이 화면에 보이는지)
      requestAnimationFrame(() => renderedLengths.push(document.querySelector(".answer")?.textContent?.length ?? 0));
    }
    if (event.kind === "done" || event.kind === "error") {
      await new Promise((r) => setTimeout(r, 600));
      const report = {
        clis: clis?.map((c) => `${c.id}:${c.installed ? c.login : "none"}`),
        deltas: deltaTimes.length,
        firstDeltaMs: deltaTimes[0],
        lastDeltaMs: deltaTimes[deltaTimes.length - 1],
        renderedGrew: renderedLengths.filter((n, i) => i > 0 && n > renderedLengths[i - 1]).length,
        finalAnswerChars: document.querySelector(".answer")?.textContent?.length ?? 0,
        closing: document.querySelector(".row-closing")?.textContent ?? null,
        end: event.kind,
        ...(after ? await after() : {}),
      };
      (await import("@tauri-apps/api/core")).invoke("smoke_report", { report: JSON.stringify(report) });
    }
  };
  return onEvent;
}
