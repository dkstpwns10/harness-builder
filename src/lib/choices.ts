// AI 답 끝의 ```선택 블록을 떼어 선택 카드 데이터로 바꾼다.
export interface ChoiceOption {
  label: string;
  desc: string;
  recommended: boolean;
}
export interface ChoiceBlock {
  question: string;
  multi: boolean;
  options: ChoiceOption[];
}
export interface ParsedChoices {
  body: string;
  blocks: ChoiceBlock[];
  pending: boolean;
}

const FENCE = /```선택[ \t]*\r?\n([\s\S]*?)```[ \t]*(?:\r?\n|$)/g;

function parseBlock(src: string): ChoiceBlock | null {
  const lines = src.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const head = /^질문(\(여러 ?개\))?\s*[:：]\s*(.+)$/.exec(lines[0] ?? "");
  if (!head) return null;
  const options: ChoiceOption[] = [];
  for (const l of lines.slice(1)) {
    const m = /^[-*]\s+(.+)$/.exec(l);
    if (!m) continue;
    const [rawLabel, ...rest] = m[1].split("|");
    let label = rawLabel.trim();
    const recommended = /\(추천\)\s*$/.test(label);
    if (recommended) label = label.replace(/\s*\(추천\)\s*$/, "").trim();
    if (label) options.push({ label, desc: rest.join("|").trim(), recommended });
  }
  if (options.length < 2) return null;
  return { question: head[2].trim(), multi: !!head[1], options };
}

export function parseChoices(text: string): ParsedChoices {
  const blocks: ChoiceBlock[] = [];
  let body = text.replace(FENCE, (all, inner: string) => {
    const b = parseBlock(inner);
    if (!b) return all;
    blocks.push(b);
    return "";
  });
  let pending = false;
  const open = body.lastIndexOf("```선택");
  if (open >= 0 && !body.includes("```", open + 6)) {
    // 아직 닫히지 않은 블록(스트리밍 중): 그 지점부터 숨긴다
    pending = true;
    body = body.slice(0, open);
  }
  return { body: body.replace(/\n{3,}/g, "\n\n").trim(), blocks, pending };
}

/** 지난 답 요약용 한 줄 */
export function choiceSummary(blocks: ChoiceBlock[]): string {
  return blocks.map((b) => `질문: ${b.question} (선택지 ${b.options.length}개)`).join("\n");
}
