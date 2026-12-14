import { useState } from "react";
import { ko } from "../i18n/ko";
import type { HistoryEntry } from "../lib/history";
import type { FlowList, HarnessStatus, RulesView } from "../lib/types";
import { Avatar } from "./Avatar";

const H = ko.ledger.home;
const clock = (ms: number) => new Date(ms).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit", hour12: true });
const dayStart = (ms: number) => new Date(new Date(ms).toDateString()).getTime();
const DAY = 86400000;

function dayLabel(ms: number, now: number): string {
  const d = dayStart(now) - dayStart(ms);
  if (d <= 0) return H.today;
  if (d === DAY || Math.round(d / DAY) === 1) return H.yesterday;
  const x = new Date(ms);
  const wd = ["일", "월", "화", "수", "목", "금", "토"][x.getDay()];
  return `${x.getMonth() + 1}. ${x.getDate()}.(${wd})`;
}

export interface Todo {
  key: string;
  state: string;
  title: string;
  action: string;
  run: "fill" | "send" | "harness";
  text?: string;
}

/** 이어서 할 일: 멈춘·못 끝낸 일, 흐름의 다음 단계, 덜 된 준비 */
export function buildTodo(history: HistoryEntry[], flows: FlowList | null, hStatus: HarnessStatus | null, hRules: RulesView | null): Todo[] {
  const out: Todo[] = [];
  const newest = [...history].sort((a, b) => b.startedAt - a.startedAt);
  const seen = new Set<string>();
  for (const e of newest) {
    if (seen.has(e.prompt)) continue;
    seen.add(e.prompt);
    if (e.status === "done") continue;
    out.push({ key: e.id, state: e.status === "stopped" ? H.stateStopped : H.stateFailed, title: e.prompt, action: H.redo, run: "fill", text: e.prompt });
    if (out.length >= 2) break;
  }
  for (const f of flows?.flows ?? []) {
    const i = f.stages.findIndex((st) => st.check !== "pass");
    if (i < 0) continue;
    const st = f.stages[i];
    const no = String(i + 1).padStart(2, "0");
    out.push({
      key: `flow-${f.dir}`,
      state: H.stateNext,
      title: H.flowNext(f.title, `${no} ${st.title}`, st.check === "fail" ? H.checkFailed : H.waitingCheck),
      action: H_RESUME,
      run: "send",
      text: ko.flow.sendResume(f.title),
    });
    if (out.length >= 4) break;
  }
  if (hStatus) {
    const why = !hStatus.installed
      ? H.setupInstall
      : !hStatus.trust.claude || !hStatus.trust.codex
        ? H.setupTrust
        : hRules && !hRules.items.some((r) => r.source.startsWith("project ·"))
          ? H.setupRules
          : null;
    if (why) out.push({ key: "setup", state: H.stateSetup, title: why, action: H.goHarness, run: "harness" });
  }
  return out;
}
const H_RESUME = ko.flow.resume;

interface ActProps {
  running: boolean;
  onFill: (t: string) => void;
  onSend: (t: string) => void;
  onGoHarness: () => void;
}

function TodoCard({ t, a }: { t: Todo; a: ActProps }) {
  return (
    <li className="todo">
      <span className="todo-state">{t.state}</span>
      <p className="todo-title">{t.title}</p>
      <button
        type="button"
        className="btn btn-sm"
        disabled={a.running && t.run === "send"}
        onClick={() => (t.run === "fill" ? a.onFill(t.text ?? "") : t.run === "send" ? a.onSend(t.text ?? "") : a.onGoHarness())}
      >
        {t.action}
      </button>
    </li>
  );
}

function rel(path: string, folder: string | null) {
  return folder && path.startsWith(folder) ? path.slice(folder.length).replace(/^[\\/]/, "") : path;
}

function factLine(e: HistoryEntry) {
  const mark = e.status === "done" ? "✓" : e.status === "error" ? "✕" : "⏸";
  const files = e.status === "error" ? ko.ledger.failed : e.status === "stopped" ? H.stoppedLine.slice(2) : ko.ledger.changedFiles(e.files.length);
  return `${mark} ${files} · ${clock(e.startedAt)} · ${ko.ledger.tookShort(e.seconds)}`;
}

function DoneRow({ e, folder, open, onToggle }: { e: HistoryEntry; folder: string | null; open: boolean; onToggle: () => void }) {
  return (
    <li className="done" data-status={e.status}>
      <Avatar engine={e.engine} />
      <div className="done-main">
        <p className="done-ask">{e.prompt}</p>
        <p className={`done-fact num${e.status === "error" ? " is-fail" : ""}`}>{factLine(e)}</p>
        {open && (
          <div className="done-detail">
            <p className="done-detail-label">{H.answerLabel}</p>
            <p className="done-answer">{e.answer || H.noAnswer}</p>
            {e.files.length > 0 && (
              <>
                <p className="done-detail-label">{H.filesLabel}</p>
                <ul className="done-files">
                  {e.files.map((f) => (
                    <li key={f.path}>
                      <span className="done-file">{rel(f.path, folder)}</span>
                      <span className="muted">{ko.undo[f.kind]}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
      <button type="button" className="link done-more" aria-expanded={open} onClick={onToggle}>
        {open ? H.hideDetails : H.details}
      </button>
    </li>
  );
}

const PAGE = 10;

export function Home({ folder, history, todo, running, onFill, onSend, onGoHarness }: { folder: string | null; history: HistoryEntry[]; todo: Todo[] } & ActProps & { folder: string | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const now = Date.now();
  const list = [...history].sort((a, b) => b.startedAt - a.startedAt);
  const today = list.filter((e) => dayStart(e.startedAt) === dayStart(now));
  const filesToday = today.reduce((n, e) => n + e.files.length, 0);
  const name = folder ? (folder.split(/[\\/]/).filter(Boolean).pop() ?? folder) : "";
  const first = list.length === 0;
  const groups: { label: string; items: HistoryEntry[] }[] = [];
  for (const e of list.slice(0, shown)) {
    const label = dayLabel(e.startedAt, now);
    const g = groups[groups.length - 1];
    if (g && g.label === label) g.items.push(e);
    else groups.push({ label, items: [e] });
  }
  const a = { running, onFill, onSend, onGoHarness };
  return (
    <div className="home">
      <header className="home-head">
        {first ? (
          <h2 className="page-title">{ko.ledger.emptyTitle}</h2>
        ) : (
          <>
            <h2 className="page-title">{name}</h2>
            <p className="home-sum muted">
              {H.todayDone} <b className="num">{today.filter((e) => e.status === "done").length}</b> · {H.changedFilesLabel} <b className="num">{filesToday}</b>
            </p>
          </>
        )}
        {first && <p className="muted home-body">{ko.ledger.emptyBody}</p>}
      </header>

      {todo.length > 0 && (
        <section className="home-sec" aria-label={H.todoTitle}>
          <h3 className="section-head">{H.todoTitle}</h3>
          <ul className="todo-grid">
            {todo.map((t) => (
              <TodoCard key={t.key} t={t} a={a} />
            ))}
          </ul>
        </section>
      )}

      {!first && (
        <section className="home-sec" aria-label={H.doneTitle}>
          <h3 className="section-head">{H.doneTitle}</h3>
          {groups.map((g) => (
            <div key={g.label} className="done-group">
              <h4 className="done-day">{g.label}</h4>
              <ul className="done-list">
                {g.items.map((e) => (
                  <DoneRow key={e.id} e={e} folder={folder} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)} />
                ))}
              </ul>
            </div>
          ))}
          {list.length > shown && (
            <button type="button" className="link" onClick={() => setShown(shown + PAGE)}>
              {H.more(list.length - shown)}
            </button>
          )}
        </section>
      )}

      <div className="chips examples" role="group" aria-label={ko.ledger.examplesLabel}>
        {ko.ledger.examples.map((x) => (
          <button key={x} type="button" className="chip" onClick={() => onFill(x)}>
            {x}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 대화 중 오른쪽 칸: 이어서 할 일 요약 + 최근 끝낸 일 5개 */
export function RecentSide({ history, todo, folder, running, onSend, onFill, onGoHarness }: { history: HistoryEntry[]; todo: Todo[]; folder: string | null } & ActProps) {
  void folder;
  const recent = [...history].sort((a, b) => b.startedAt - a.startedAt).slice(0, 5);
  const a = { running, onFill, onSend, onGoHarness };
  return (
    <>
      {todo.length > 0 && (
        <section className="side-sec">
          <h3 className="side-title">{H.todoTitle}</h3>
          <ul className="todo-mini">
            {todo.slice(0, 3).map((t) => (
              <li key={t.key}>
                <span className="todo-state">{t.state}</span>
                <p className="todo-mini-title">{t.title}</p>
                <button type="button" className="link" onClick={() => (t.run === "fill" ? a.onFill(t.text ?? "") : t.run === "send" ? a.onSend(t.text ?? "") : a.onGoHarness())}>
                  {t.action}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {recent.length > 0 && (
        <section className="side-sec">
          <h3 className="side-title">{H.recentTitle}</h3>
          <ul className="recent">
            {recent.map((e) => (
              <li key={e.id}>
                <Avatar engine={e.engine} size="sm" />
                <span className="recent-ask">{e.prompt}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
