// AI 답 끝의 선택지를 선택 카드 데이터로 바꾼다.
// 1) 약속한 형식: ```선택 블록 (블록 하나에 질문이 여럿이어도 질문마다 나눈다)
// 2) AI가 형식을 안 지키고 본문 끝에 "질문 줄 + 선택지 목록"을 쓴 경우도 카드로 (예: **1. 어디에 올리나요?** / - ① 인스타그램)
export interface ChoiceOption {
  label: string;
  desc: string;
  recommended: boolean;
  /** "기타 / 그 외 / 직접 입력" — 고르면 글을 적는 칸이 열린다 */
  other: boolean;
}
export interface ChoiceBlock {
  question: string;
  multi: boolean;
  options: ChoiceOption[];
  /** 선택지 없이 적어서 답하는 질문 (`질문(적기):`) — 예시는 hint */
  write?: boolean;
  hint?: string;
}
export interface ParsedChoices {
  body: string;
  blocks: ChoiceBlock[];
  pending: boolean;
}

const FENCE = /```선택[ \t]*\r?\n([\s\S]*?)```[ \t]*(?:\r?\n|$)/g;
const OTHER = /^(기타|그\s?외|그\s?밖|직접\s?(입력|적|쓸)|다른\s?(것|답|방법|일|곳))/;
// 설명이 "적어 주세요"처럼 글을 요구하면 그 선택지도 적는 칸을 연다
const ASKS_TEXT = /적어\s?주세요|적어\s?주시면|직접\s?적|입력해\s?주세요|알려\s?주세요/;
const REC = /\s*\*{0,2}\(\s*추천[^)]*\)\*{0,2}\s*/;
const MULTI = /여러\s?개|모두\s?골라|모두\s?고르|복수|해당하는\s?(걸|것을)\s?모두/;

function option(raw: string): ChoiceOption | null {
  let t = raw.replace(/\*\*/g, "").trim();
  if (!t) return null;
  const recommended = /\(\s*추천/.test(t);
  const recNote = /\(\s*추천\s*[:：]\s*([^)]+)\)/.exec(t)?.[1]?.trim() ?? "";
  t = t.replace(REC, " ").replace(/\s{2,}/g, " ").trim();
  const [label, ...rest] = t.split("|");
  const l = label.trim();
  if (!l) return null;
  const desc = rest.join("|").trim() || recNote;
  const other = OTHER.test(l) || ASKS_TEXT.test(desc);
  // "기타 (직접 적어 주세요)" → 라벨 "기타", 괄호 안내는 설명으로
  const m = other ? /^(.+?)\s*\(([^)]*)\)\s*$/.exec(l) : null;
  return { label: m ? m[1].trim() : l, desc: desc || (m ? m[2].trim() : ""), recommended, other };
}

function finish(q: ChoiceBlock | null, out: ChoiceBlock[]) {
  if (q && (q.write || q.options.length >= 2)) out.push(q);
}

/** ```선택 블록 안: `질문:` 줄마다 새 질문, `- ` 줄은 선택지 */
function parseFenced(src: string): ChoiceBlock[] {
  const out: ChoiceBlock[] = [];
  let cur: ChoiceBlock | null = null;
  for (const line of src.split(/\r?\n/)) {
    const l = line.trim();
    if (!l) continue;
    const head = /^(?:\d+[.)]\s*)?질문\s*(\((?:여러\s?개|적기|직접\s?적기)\))?\s*[:：]\s*(.+)$/.exec(l);
    if (head) {
      finish(cur, out);
      const write = !!head[1] && /적기/.test(head[1]);
      cur = { question: head[2].trim(), multi: !write && (!!head[1] || MULTI.test(head[2])), options: [], write };
      continue;
    }
    if (cur?.write) {
      // 적기 질문의 다음 줄들은 예시·안내 (예: "- 예: 커피 – 스타벅스, 메가커피")
      const t = l.replace(/^[-*•]\s*/, "").trim();
      cur.hint = cur.hint ? `${cur.hint} · ${t}` : t;
      continue;
    }
    const m = /^(?:[-*•]|\d+[.)]|[①-⑩])\s*(.+)$/.exec(l);
    if (m && cur) {
      const o = option(m[1]);
      if (o) cur.options.push(o);
    }
  }
  finish(cur, out);
  return out;
}

// 본문의 선택지 줄: "- ① 인스타그램", "① 인스타그램", "1) 인스타그램", "- 인스타그램"
const OPT_LINE = /^\s*(?:[-*•]\s*)?(?:[①-⑩]|\(?[1-9][)）]|[a-dA-D][.)])?\s*(.+)$/;
const IS_OPT = /^\s*(?:[-*•]\s+|[①-⑩]\s*|\(?[1-9][)）]\s+|[a-dA-D][.)]\s+)/;

function questionText(line: string): string | null {
  const t = line.replace(/\*\*/g, "").replace(/^#+\s*/, "").trim();
  const q = t.replace(/^(?:Q?\d+[.)]|[①-⑩])\s*/, "").trim();
  return /[?？]/.test(q) ? q : null;
}

/** 형식을 안 지킨 답: 끝부분의 "질문 줄 + 선택지 2개 이상" 묶음들을 찾아 떼어 낸다 */
function parseLoose(body: string): { body: string; blocks: ChoiceBlock[] } {
  const lines = body.split(/\r?\n/);
  const groups: { start: number; end: number; block: ChoiceBlock }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const q = questionText(lines[i]);
    if (!q || IS_OPT.test(lines[i])) continue;
    const opts: ChoiceOption[] = [];
    let j = i + 1;
    while (j < lines.length && lines[j].trim() === "") j++;
    while (j < lines.length && IS_OPT.test(lines[j])) {
      const o = option(OPT_LINE.exec(lines[j])?.[1] ?? "");
      if (o) opts.push(o);
      j++;
    }
    if (opts.length >= 2) {
      groups.push({ start: i, end: j, block: { question: q.replace(/\s*\([^)]*골라[^)]*\)\s*$/, "").trim(), multi: MULTI.test(q), options: opts } });
      i = j - 1;
    }
  }
  if (!groups.length) return { body, blocks: [] };
  // 마지막 묶음 뒤에는 짧은 맺음말만 허용 (본문 중간의 예시 목록을 잘못 떼지 않게)
  const tail = lines.slice(groups[groups.length - 1].end).join("\n").trim();
  if (tail.length > 240) return { body, blocks: [] };
  const drop = new Set<number>();
  for (const g of groups) for (let k = g.start; k < g.end; k++) drop.add(k);
  return { body: lines.filter((_, k) => !drop.has(k)).join("\n"), blocks: groups.map((g) => g.block) };
}

/** 답 첫머리의 "Triage: … — Workflow: …" 줄은 사용자에게 필요 없어 뺀다 (스트리밍 중 반쯤 온 줄 포함) */
export function stripTriage(text: string): string {
  return text.replace(/^\s*(?:\*\*|_)?Triage(?:\*\*|_)?\s*[:：][^\n]*(?:\n|$)/i, "");
}

export function parseChoices(text: string, opts: { loose?: boolean } = {}): ParsedChoices {
  const blocks: ChoiceBlock[] = [];
  let body = text.replace(FENCE, (all, inner: string) => {
    const bs = parseFenced(inner);
    if (!bs.length) return all;
    blocks.push(...bs);
    return "";
  });
  let pending = false;
  const open = body.lastIndexOf("```선택");
  if (open >= 0 && !body.includes("```", open + 6)) {
    // 아직 닫히지 않은 블록(스트리밍 중): 그 지점부터 숨긴다
    pending = true;
    body = body.slice(0, open);
  }
  if (!blocks.length && !pending && opts.loose) {
    const l = parseLoose(body);
    body = l.body;
    blocks.push(...l.blocks);
  }
  return { body: stripTriage(body).replace(/\n{3,}/g, "\n\n").trim(), blocks, pending };
}

/** 지난 답 요약용 한 줄 */
export function choiceSummary(blocks: ChoiceBlock[]): string {
  return blocks.map((b) => `질문: ${b.question} (선택지 ${b.options.length}개)`).join("\n");
}
