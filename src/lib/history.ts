import type { Engine, Turn } from "./types";
import { choiceSummary, parseChoices } from "./choices";

/** 끝난 일 하나의 요약. 폴더별로 localStorage에 남긴다. */
export interface HistoryFile {
  path: string;
  kind: "modified" | "created" | "deleted";
}
export interface HistoryEntry {
  id: string;
  prompt: string;
  engine: Engine;
  startedAt: number;
  seconds: number;
  status: "done" | "error" | "stopped";
  files: HistoryFile[];
  answer: string;
  /** 승인 카드에서 허용·거절한 수 (없으면 0) */
  approved?: number;
  denied?: number;
  /** 5시간 한도 대비 어림 % */
  usagePct?: number;
}

const KEY = (folder: string) => `hb.history.${folder}`;
const MAX = 200;

export function loadHistory(folder: string | null): HistoryEntry[] {
  if (!folder) return [];
  try {
    const raw = localStorage.getItem(KEY(folder));
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function save(folder: string, list: HistoryEntry[]) {
  try {
    localStorage.setItem(KEY(folder), JSON.stringify(list));
  } catch {
    /* 저장이 안 돼도 이번 실행에서는 보인다 */
  }
}

function rel(path: string, folder: string): string {
  return path.startsWith(folder) ? path.slice(folder.length).replace(/^[\\/]/, "") : path;
}

export function entryOf(t: Turn, folder: string): HistoryEntry | null {
  if (t.status === "running") return null;
  const parsed = t.blocks.filter((b) => b.type === "text").map((b) => parseChoices(b.type === "text" ? b.text : ""));
  const text = [...parsed.map((p) => p.body), choiceSummary(parsed.flatMap((p) => p.blocks))].filter(Boolean).join("\n\n");
  let files: HistoryFile[] = [];
  if (t.changes) files = t.changes.map((c) => ({ path: c.path, kind: c.change }));
  else {
    const s = new Set<string>();
    for (const b of t.blocks) if (b.type === "tool" && b.state === "ok" && b.path && /^(Write|Edit|MultiEdit|NotebookEdit)$/.test(b.name)) s.add(rel(b.path, folder));
    files = [...s].map((path) => ({ path, kind: "modified" as const }));
  }
  return {
    id: t.id,
    prompt: t.prompt,
    engine: t.engine ?? "claude",
    startedAt: t.startedAt,
    seconds: Math.max(1, Math.round((t.durationMs ?? 0) / 1000)),
    status: t.status,
    files,
    answer: text.slice(0, 300),
    approved: t.blocks.filter((b) => b.type === "approval" && b.state !== "pending" && b.state !== "denied").length,
    denied: t.blocks.filter((b) => b.type === "approval" && b.state === "denied").length,
    usagePct: t.usagePct,
  };
}

/** 같은 id는 덮어쓰고(바뀐 파일이 나중에 채워짐), 최근 200개만 남긴다. 새 목록을 돌려준다. */
export function upsertHistory(folder: string, e: HistoryEntry): HistoryEntry[] {
  const list = loadHistory(folder).filter((x) => x.id !== e.id);
  list.push(e);
  list.sort((a, b) => a.startedAt - b.startedAt);
  const next = list.slice(-MAX);
  save(folder, next);
  return next;
}

/** 개발용: 주소에 ?seed=history 가 있으면 범용 예시 기록을 심는다 (브라우저 mock에서만). */
export function seedHistory(folder: string | null) {
  if (!folder || typeof window === "undefined") return;
  if (new URLSearchParams(window.location.search).get("seed") !== "history") return;
  if ("__TAURI_INTERNALS__" in window) return;
  const asks: [string, string, "done" | "error" | "stopped", string[]][] = [
    ["지난주 회의록을 다섯 줄로 요약해 줘", "회의록 요약을 마쳤어요. 결정된 일 세 가지와 담당자를 맨 위에 적어 뒀어요.", "done", ["회의록/요약.md"]],
    ["매출 표에서 월별 합계를 맨 아래 줄에 넣어 줘", "월별 합계 줄을 넣고 숫자를 다시 맞춰 봤어요. 3월 합계는 원래 표와 100원 차이가 나서 표시해 뒀어요.", "done", ["매출/2024.csv"]],
    ["사진 파일 이름을 날짜_번호 순으로 바꿔 줘", "사진 이름 정리를 하다가 멈췄어요. 마흔 장 중 열두 장까지 바꿨어요.", "stopped", ["사진/IMG_001.jpg", "사진/IMG_002.jpg"]],
    ["거래처에 보낼 이메일 초안을 써 줘", "정중한 어투로 세 문단 초안을 만들었어요. 일정 부분은 비워 뒀어요.", "done", ["메일/초안.md"]],
    ["계약서에 적힌 날짜가 서로 맞는지 확인해 줘", "파일을 열지 못해 끝내지 못했어요.", "error", []],
    ["이 폴더의 파일을 종류별로 표로 정리해 줘", "문서 14개, 표 6개, 사진 40장으로 나눠 표로 정리했어요.", "done", ["정리표.md"]],
    ["보고서 맞춤법만 고쳐 줘", "맞춤법 열한 군데를 고쳤어요. 문장은 그대로 뒀어요.", "done", ["보고서/주간보고.md", "보고서/월간보고.md"]],
  ];
  const engines: Engine[] = ["claude", "codex"];
  const now = Date.now();
  const day = 86400000;
  const list: HistoryEntry[] = [];
  for (let i = 0; i < 30; i++) {
    const [prompt, answer, status, files] = asks[i % asks.length];
    list.push({
      id: `seed-${i}`,
      prompt: i === 4 ? `${prompt}. 서명란 옆에 적힌 날짜와 본문 첫 줄의 날짜, 부록에 나온 날짜까지 모두 비교해서 다른 곳이 있으면 쪽 번호와 함께 알려 주세요` : prompt,
      engine: engines[i % 2],
      startedAt: now - Math.floor(i / 5) * day - (i % 5) * 3600000 * 1.7 - 600000,
      seconds: 12 + ((i * 7) % 90),
      usagePct: 0.4 + ((i * 3) % 7) * 0.3,
      status,
      files: files.map((path, j) => ({ path, kind: (j === 0 && i % 3 === 0 ? "created" : "modified") as HistoryFile["kind"] })),
      answer,
    });
  }
  list.sort((a, b) => a.startedAt - b.startedAt);
  save(folder, list);
}
