import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { EDIT_TOOLS, ko } from "../i18n/ko";
import type { HistoryEntry } from "../lib/history";
import type { Block, CheckResult, CliStatus, Engine, FlowList, Turn } from "../lib/types";
import { Avatar } from "./Avatar";
import { Home, RecentSide, buildTodo } from "./OrdersHome";
import { Choices, type Picked } from "./Choices";
import { formatPercent } from "../lib/usage";
import { textUnkeep } from "../lib/bridge";
import { parseChoices } from "../lib/choices";
import { IconSend, IconStop } from "./Icons";
import { ApprovalCard, PermMenu, type Decide } from "./Permission";
import type { PermLevel } from "../lib/permission";

const time = (ms: number) => new Date(ms).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit", hour12: true });

function rel(path: string | null, folder: string | null): string {
  if (!path) return "";
  if (folder && path.startsWith(folder)) return path.slice(folder.length).replace(/^[\\/]/, "");
  return path;
}

function changedFiles(t: Turn, folder: string | null): { path: string; kind?: "modified" | "created" | "deleted" }[] {
  if (t.changes) return t.changes.map((c) => ({ path: c.path, kind: c.change }));
  const s = new Set<string>();
  for (const b of t.blocks) if (b.type === "tool" && EDIT_TOOLS.has(b.name) && b.state === "ok" && b.path) s.add(rel(b.path, folder));
  return [...s].map((path) => ({ path }));
}

type Kind = "modified" | "created" | "deleted";

function Step({ b, folder }: { b: Extract<Block, { type: "tool" }>; folder: string | null }) {
  const label = ko.tools[b.name] ?? b.name;
  const what = b.path ? rel(b.path, folder) : b.summary;
  return (
    <li className={`step step-${b.state}`}>
      <span className="step-label">{label}</span>
      <span className="step-what">{what}</span>
      {b.state === "running" && <span className="step-dot" aria-label={ko.ledger.working} />}
      {b.state === "error" && (
        <span className="step-fail">
          {ko.ledger.toolFailed}
          {b.result ? ` — ${b.result}` : ""}
        </span>
      )}
    </li>
  );
}

function FileList({ files }: { files: { path: string; kind?: Kind }[] }) {
  return (
    <ul className="file-list">
      {files.map((f) => {
        const i = Math.max(f.path.lastIndexOf("/"), f.path.lastIndexOf("\\"));
        const name = f.path.slice(i + 1);
        const dir = i >= 0 ? f.path.slice(0, i) : "";
        return (
          <li key={f.path} className="file">
            <span className="file-name">{name}</span>
            {f.kind && <span className="file-kind">{ko.undo[f.kind]}</span>}
            {dir && <span className="file-path">{dir}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** 코드 점검 결과: 걸린 것이 있으면 목록, 없으면 한 줄 */
function CheckNote({ check }: { check: CheckResult }) {
  if (check.findings.length === 0) {
    return check.kinds.length > 0 ? <p className="notice notice-ok">{ko.check.passed(check.kinds, check.files.length)}</p> : null;
  }
  return (
    <div className="notice notice-warn check-note">
      <p className="check-title">{ko.check.found(check.findings.length)}</p>
      <ul className="check-list">
        {check.findings.slice(0, 8).map((f, i) => (
          <li key={i}>
            <span className="check-where">
              {f.file.split("/").pop()} · {f.kind}
            </span>{" "}
            {f.msg}
          </li>
        ))}
      </ul>
      <p className="check-hint">{ko.check.hint}</p>
    </div>
  );
}

/** 처음 파일 보관 한 줄 + 지우기 (지워도 되돌리기 보관소에 2주 남는다) */
function KeptNote({ paths, folder }: { paths: string[]; folder: string }) {
  const [state, setState] = useState<"kept" | "busy" | "removed" | "failed">("kept");
  if (state === "removed") return <p className="notice">{ko.keep.removed}</p>;
  return (
    <p className="notice notice-ok kept-note">
      <span>{state === "failed" ? ko.keep.failed : ko.keep.note(paths)}</span>
      <button
        type="button"
        className="btn btn-quiet btn-sm"
        disabled={state === "busy"}
        onClick={() => {
          setState("busy");
          textUnkeep(folder, paths).then(
            () => setState("removed"),
            () => setState("failed"),
          );
        }}
      >
        {state === "busy" ? ko.keep.removing : ko.keep.remove}
      </button>
    </p>
  );
}

interface JobProps {
  t: Turn;
  folder: string | null;
  latest: boolean;
  onUndo: (id: string) => void;
  filesOpen: boolean;
  onFiles: () => void;
  picked?: Picked;
  chooseOff: boolean;
  onChoose: (text: string, picked: Picked) => void;
  onDecide: Decide;
}

function Job({ t, folder, latest, onUndo, filesOpen, onFiles, picked, chooseOff, onChoose, onDecide }: JobProps) {
  const files = changedFiles(t, folder);
  const canUndo = latest && t.status === "done" && !!t.since && !!t.changes?.length && !t.undone;
  const tools = t.blocks.filter((b): b is Extract<Block, { type: "tool" }> => b.type === "tool");
  const texts = t.blocks.filter((b): b is Extract<Block, { type: "text" }> => b.type === "text");
  const asks = t.blocks.filter((b): b is Extract<Block, { type: "approval" }> => b.type === "approval");
  const waiting = asks.some((a) => a.state === "pending");
  const approved = asks.filter((a) => a.state === "allowed" || a.state === "always").length;
  const denied = asks.filter((a) => a.state === "denied").length;
  const running = t.status === "running";
  const parsed = texts.map((b, i) => parseChoices(b.text, { loose: !running && i === texts.length - 1 }));
  const choiceBlocks = parsed.flatMap((p) => p.blocks);
  const choicePending = running && parsed.some((p) => p.pending);
  const closeText = t.status === "done" ? ko.ledger.closeDoneText : t.status === "error" ? ko.ledger.closeFail : ko.ledger.closeStopped;
  const closeCls = t.status === "done" ? "stamp-done" : t.status === "error" ? "stamp-fail" : "stamp-warn";
  return (
    <article className="job" data-status={t.status}>
      <header className="job-head">
        <h2 className="job-ask">{t.prompt}</h2>
        <span className="job-when num">{time(t.startedAt)}</span>
      </header>
      {tools.length > 0 && (
        <ul className="steps" aria-label={ko.ledger.stepsHeading}>
          {tools.map((b) => (
            <Step key={b.id} b={b} folder={folder} />
          ))}
        </ul>
      )}
      {asks.length > 0 && (
        <ul className="asks" aria-label={ko.approval.waiting}>
          {asks.map((a) => (
            <ApprovalCard key={a.requestId} a={a} folder={folder} engine={t.engine ?? "claude"} onDecide={onDecide} />
          ))}
        </ul>
      )}
      {texts.length > 0 && (
        <div className="answer">
          <p className="answer-head">
            <Avatar engine={t.engine ?? "claude"} size="sm" />
            <span>{ko.ledger.answerHeading(ko.clis.names[t.engine ?? "claude"])}</span>
          </p>
          {texts.map((b, i) => (parsed[i].body || (running && i === texts.length - 1)) && (
            <p key={`${b.messageId}-${i}`}>
              {parsed[i].body}
              {running && i === texts.length - 1 && t.blocks[t.blocks.length - 1] === b && <span className="caret" aria-hidden />}
            </p>
          ))}
        </div>
      )}
      {(choiceBlocks.length > 0 || choicePending) && (
        <Choices blocks={choiceBlocks} pending={choicePending} picked={picked} latest={latest} disabled={chooseOff || running} onSubmit={onChoose} />
      )}
      {running ? (
        <p className="job-wait stamp stamp-run" role="status">
          {waiting ? ko.approval.waiting : ko.ledger.working}…
        </p>
      ) : (
        <footer className="job-close">
          {t.status === "error" && t.error && <p className="notice notice-error">{`${ko.ledger.failed} ${t.error}`}</p>}
          {t.status === "stopped" && <p className="notice notice-warn">{ko.ledger.stopped}</p>}
          {t.rulesNote && <p className={`notice ${t.rulesNote.ok ? "notice-ok" : "notice-error"}`}>{t.rulesNote.text}</p>}
          {t.check && <CheckNote check={t.check} />}
          {t.kept && t.kept.length > 0 && folder && <KeptNote paths={t.kept} folder={folder} />}
          <div className="close-line">
            <p className="close-facts">
              {t.status === "done" ? (
                <span className="close-ok" data-ai={t.engine ?? "claude"}>
                  <span className="tick" aria-hidden>✓</span>
                  {ko.ledger.closeDoneText}
                </span>
              ) : (
                <span className={`stamp ${closeCls}`}>{closeText}</span>
              )}
              {files.length > 0 ? (
                <button type="button" className="link close-files" aria-expanded={filesOpen} onClick={onFiles}>
                  {ko.ledger.changedFiles(files.length)}
                </button>
              ) : (
                <span>{ko.ledger.changedFiles(0)}</span>
              )}
              {t.durationMs != null && <span className="num">{ko.ledger.tookShort(Math.max(1, Math.round(t.durationMs / 1000)))}</span>}
              {!!t.usagePct && (
                <span className="num close-usage" title={ko.usage.hint}>
                  {ko.usage.label} {formatPercent(t.usagePct)}
                </span>
              )}
              {approved + denied > 0 && (
                <span className="ask-count num">{[approved > 0 && ko.approval.countApproved(approved), denied > 0 && ko.approval.countDenied(denied)].filter(Boolean).join(" · ")}</span>
              )}
            </p>
            {canUndo && (
              <button type="button" className="btn btn-sm" onClick={() => onUndo(t.id)}>
                {ko.undo.latest}
              </button>
            )}
          </div>
          {filesOpen && files.length > 0 && (
            <div className="inline-files">
              <FileList files={files} />
            </div>
          )}
          {t.undone && <p className="undone" role="status">{t.undone}</p>}
        </footer>
      )}
    </article>
  );
}

interface Props {
  onUndo: (id: string) => void;
  turns: Turn[];
  folder: string | null;
  blocked: string | null;
  running: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  onNewPage: () => void;
  engine: Engine;
  engineNote: string | null;
  onEngine: (e: Engine) => void;
  clis: CliStatus[] | null;
  history: HistoryEntry[];
  flows: FlowList | null;
  onGoHarness: () => void;
  perm: PermLevel;
  onPerm: (l: PermLevel) => void;
  onDecide: (turnId: string, requestId: string, decision: "allow" | "always" | "deny", reason?: string) => void;
}

export function Orders({ perm, onPerm, onDecide, onUndo, turns, folder, blocked, running, onSend, onStop, onNewPage, engine, engineNote, onEngine, clis, history, flows, onGoHarness }: Props) {
  const [text, setText] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [picks, setPicks] = useState<Record<string, Picked>>({});
  const input = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const prevCount = useRef(turns.length);

  useEffect(() => {
    if (turns.length === 0) {
      setSel(null);
      setOpen(null);
      setPicks({});
    }
  }, [turns.length]);

  // 새 답이 오면 아래로. 위로 올려 읽는 중이면 따라가지 않는다(새 일이 걸릴 때만 내려감)
  useLayoutEffect(() => {
    const el = scroller.current;
    const grew = turns.length > prevCount.current;
    prevCount.current = turns.length;
    if (el && (grew || stick.current)) {
      el.scrollTop = el.scrollHeight;
      stick.current = true;
    }
  }, [turns]);

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  const submit = () => {
    const v = text.trim();
    if (!v || running || blocked) return;
    onSend(v);
    setText("");
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // 한글 조합 중 Enter는 글자 확정이지 보내기가 아니다
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      submit();
    }
  };

  const sideTurn = turns.find((x) => x.id === sel) ?? [...turns].reverse().find((x) => changedFiles(x, folder).length > 0) ?? turns[turns.length - 1];
  const sideFiles = sideTurn ? changedFiles(sideTurn, folder) : [];
  const fill = (x: string) => {
    setText(x);
    input.current?.focus();
  };

  const todo = buildTodo(history, flows);
  return (
    <div className={turns.length === 0 ? "orders is-home" : "orders"}>
      <div className="talk">
        <div
          className="talk-scroll"
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
        >
          <div className="talk-col">
            {turns.length === 0 ? (
              <Home
                folder={folder}
                history={history}
                todo={todo}
                running={running}
                onFill={fill}
                onSend={onSend}
                onGoHarness={onGoHarness}
              />
            ) : (
              <ol className="jobs" aria-label={ko.ledger.jobsLabel}>
                {turns.map((x, i) => (
                  <li key={x.id}>
                    <Job
                      t={x}
                      folder={folder}
                      latest={i === turns.length - 1}
                      picked={picks[x.id]}
                      chooseOff={running || !!blocked}
                      onChoose={(msg, p) => {
                        if (running || blocked) return;
                        setPicks((m) => ({ ...m, [x.id]: p }));
                        onSend(msg);
                      }}
                      onUndo={onUndo}
                      onDecide={(rid, d, r) => onDecide(x.id, rid, d, r)}
                      filesOpen={open === x.id}
                      onFiles={() => {
                        setSel(x.id);
                        setOpen(open === x.id ? null : x.id);
                      }}
                    />
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        <form
          className="compose"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="compose-col">
            <div className="engine-line" role="group" aria-label={ko.clis.engineHeading}>
              <span className="engine-label">{ko.clis.engineHeading}</span>
              <div className="chips">
                {(["claude", "codex"] as const).map((id) => {
                  const c = clis?.find((x) => x.id === id);
                  const usable = !!c?.installed && c.login !== "no";
                  return (
                    <span key={id} className="engine-opt">
                      <button type="button" className="engine-chip" data-ai={id} aria-pressed={engine === id} disabled={clis === null || !usable} onClick={() => onEngine(id)}>
                        <Avatar engine={id} size="sm" />
                        {ko.clis.names[id]}
                      </button>
                      {!usable && clis && <span className="engine-why">{ko.clis.engineWhy}</span>}
                    </span>
                  );
                })}
              </div>
              <PermMenu engine={engine} level={perm} disabled={running} onPick={onPerm} />
            </div>
            {engineNote && <p className="field-help" role="status">{engineNote}</p>}
            {blocked && <p className="notice notice-warn">{blocked}</p>}
            <div className="compose-box">
              <textarea
                ref={input}
                className="compose-input"
                value={text}
                rows={1}
                placeholder={ko.composer.placeholder}
                aria-label={ko.composer.label}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKey}
                disabled={!!blocked}
              />
              {running ? (
                <button type="button" className="btn btn-primary compose-go" onClick={onStop} aria-label={ko.composer.stop}>
                  <IconStop width={18} height={18} />
                </button>
              ) : (
                <button type="submit" className="btn btn-primary compose-go" disabled={!text.trim() || !!blocked} aria-label={ko.composer.sendLabel}>
                  <IconSend width={18} height={18} />
                </button>
              )}
            </div>
            <p className="field-help compose-hint">{ko.composer.hint}</p>
          </div>
        </form>
      </div>

      {turns.length > 0 && (
      <aside className="side" aria-label={ko.ledger.filesTitle}>
        <button type="button" className="btn btn-quiet btn-sm side-new" onClick={onNewPage} disabled={running || turns.length === 0}>
          {ko.ledger.newPage}
        </button>
        {turns.length > 0 && (
          <section className="side-files">
            <h3 className="side-title">{ko.ledger.filesTitle}</h3>
            {sideFiles.length === 0 ? <p className="muted side-none">{ko.ledger.filesNone}</p> : <FileList files={sideFiles} />}
          </section>
        )}
        <RecentSide history={history} todo={todo} folder={folder} running={running} onSend={onSend} onFill={fill} onGoHarness={onGoHarness} />
      </aside>
      )}
    </div>
  );
}
