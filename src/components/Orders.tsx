import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { EDIT_TOOLS, ko } from "../i18n/ko";
import type { Block, CliStatus, Engine, Turn } from "../lib/types";
import { IconSend, IconStop } from "./Icons";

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

function Stamp({ t }: { t: Turn }) {
  if (t.status === "running") return <span className="stamp stamp-run">{ko.ledger.stampRun}</span>;
  if (t.status === "done") return <span className="stamp stamp-done">{ko.ledger.stampDone}</span>;
  if (t.status === "error") return <span className="stamp stamp-fail">{ko.ledger.stampFail}</span>;
  return <span className="stamp stamp-warn">{ko.ledger.stampStopped}</span>;
}

function Step({ b, folder }: { b: Extract<Block, { type: "tool" }>; folder: string | null }) {
  const label = ko.tools[b.name] ?? b.name;
  const what = b.path ? rel(b.path, folder) : b.summary;
  return (
    <li className={`row step step-${b.state}`}>
      <span className="step-label">{label}</span>
      <span className="step-what grow">{what}</span>
      {b.state === "running" && <span className="stamp stamp-run">{ko.ledger.working}</span>}
      {b.state === "error" && (
        <span className="step-fail">
          {ko.ledger.toolFailed}
          {b.result ? ` — ${b.result}` : ""}
        </span>
      )}
    </li>
  );
}

function Detail({ t, no, folder, latest, onUndo }: { t: Turn; no: number; folder: string | null; latest: boolean; onUndo: (id: string) => void }) {
  const files = changedFiles(t, folder);
  const canUndo = latest && t.status === "done" && !!t.since && !!t.changes?.length && !t.undone;
  const tools = t.blocks.filter((b): b is Extract<Block, { type: "tool" }> => b.type === "tool");
  const texts = t.blocks.filter((b): b is Extract<Block, { type: "text" }> => b.type === "text");
  const engineName = ko.clis.names[t.engine ?? "claude"];
  return (
    <article className="detail" aria-label={ko.ledger.orderNo(no)}>
      <header className="detail-head">
        <span className="no num">{no}</span>
        <span className="when num">{time(t.startedAt)}</span>
        <Stamp t={t} />
      </header>
      <section aria-label={ko.ledger.me}>
        <h2 className="detail-ask">{t.prompt}</h2>
      </section>
      {tools.length > 0 && (
        <section>
          <div className="section-head">
            <h3>{ko.ledger.stepsHeading}</h3>
          </div>
          <ul className="steps">
            {tools.map((b) => (
              <Step key={b.id} b={b} folder={folder} />
            ))}
          </ul>
        </section>
      )}
      {texts.length > 0 && (
        <section>
          <div className="section-head">
            <h3>{ko.ledger.answerHeading(engineName)}</h3>
          </div>
          <div className="answer">
            {texts.map((b, i) => (
              <p key={`${b.messageId}-${i}`}>
                {b.text}
                {t.status === "running" && i === texts.length - 1 && t.blocks[t.blocks.length - 1] === b && <span className="caret" aria-hidden />}
              </p>
            ))}
          </div>
        </section>
      )}
      {t.status === "running" ? (
        tools.length === 0 && texts.length === 0 && (
          <p className="muted" role="status">
            {ko.ledger.working}…
          </p>
        )
      ) : (
        <footer className="closing">
          {t.status === "error" && <p className="notice notice-error">{t.error ? `${ko.ledger.failed} ${t.error}` : ko.ledger.failed}</p>}
          {t.status === "stopped" && <p className="notice notice-warn">{ko.ledger.stopped}</p>}
          {t.rulesNote && <p className={`notice ${t.rulesNote.ok ? "notice-ok" : "notice-error"}`}>{t.rulesNote.text}</p>}
          <div className="closing-line">
            <span className="closing-facts">
              <span>{ko.ledger.changedFiles(files.length)}</span>
              {t.durationMs != null && <span className="num">{ko.ledger.took(Math.max(1, Math.round(t.durationMs / 1000)))}</span>}
            </span>
            {canUndo && (
              <button type="button" className="btn btn-sm" onClick={() => onUndo(t.id)}>
                {ko.undo.button}
              </button>
            )}
          </div>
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
}

export function Orders({ onUndo, turns, folder, blocked, running, onSend, onStop, onNewPage, engine, engineNote, onEngine, clis }: Props) {
  const [text, setText] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const railRef = useRef<HTMLOListElement>(null);
  const prevCount = useRef(turns.length);

  // 새 일이 걸리면 그 주문표로, 대화가 비면 선택을 푼다
  useEffect(() => {
    if (turns.length > prevCount.current) setSel(turns[turns.length - 1].id);
    if (turns.length === 0) setSel(null);
    prevCount.current = turns.length;
  }, [turns]);

  const idx = Math.max(0, turns.findIndex((t) => t.id === sel));
  const cur = sel && turns.some((t) => t.id === sel) ? idx : turns.length - 1;
  const t = turns[cur];

  useLayoutEffect(() => {
    railRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [cur, turns.length]);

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

  const files = t ? changedFiles(t, folder) : [];

  return (
    <div className="orders">
      <section className="railzone" aria-label={ko.ledger.railLabel}>
        <div className="railbar" aria-hidden />
        <div className="rail">
          <button type="button" className="newt" onClick={onNewPage} disabled={running || turns.length === 0}>
            {ko.ledger.newPage}
          </button>
          <ol className="tickets" ref={railRef}>
            {turns.map((x, i) => (
              <li key={x.id}>
                <button type="button" className="ticket" aria-current={i === cur} onClick={() => setSel(x.id)} aria-label={`${ko.ledger.orderNo(i + 1)} ${time(x.startedAt)}`}>
                  <span className="no num">{i + 1}</span>
                  <span className="when num">{time(x.startedAt)}</span>
                  <span className="ask">{x.prompt}</span>
                  <Stamp t={x} />
                </button>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="work">
        <div className="work-main">
          {t ? (
            <Detail t={t} no={cur + 1} folder={folder} latest={cur === turns.length - 1} onUndo={onUndo} />
          ) : (
            <div className="empty">
              <h2>{ko.ledger.emptyTitle}</h2>
              <p>{ko.ledger.emptyBody}</p>
              <ul className="examples">
                {ko.ledger.examples.map((x) => (
                  <li key={x}>
                    <button
                      type="button"
                      className="row example"
                      onClick={() => {
                        setText(x);
                        input.current?.focus();
                      }}
                    >
                      <span className="grow">{x}</span>
                      <span className="link nowrap">{ko.ledger.tryExample}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <aside className="side" aria-label={ko.composer.label}>
          {t && (
            <section className="side-files">
              <div className="section-head">
                <h3>{ko.ledger.sideFiles}</h3>
              </div>
              {files.length === 0 ? (
                <p className="muted side-none">{ko.ledger.noChanges}</p>
              ) : (
                <ul className="file-list">
                  {files.map((f) => (
                    <li key={f.path} className="file">
                      {f.kind && <span className="file-kind">{ko.undo[f.kind]}</span>}
                      <span className="file-path">{f.path}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <form
            className="compose"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <fieldset className="engine" disabled={clis === null}>
              <legend className="field-label">{ko.clis.engineHeading}</legend>
              <div className="engine-opts">
                {(["claude", "codex"] as const).map((id) => {
                  const c = clis?.find((x) => x.id === id);
                  const usable = !!c?.installed && c.login !== "no";
                  return (
                    <label key={id} className="radio">
                      <input type="radio" name="engine" value={id} checked={engine === id} disabled={!usable} onChange={() => onEngine(id)} />
                      <span>
                        {ko.clis.names[id]}
                        {!usable && clis && <span className="sub">{ko.clis.engineUnavailable}</span>}
                      </span>
                    </label>
                  );
                })}
              </div>
              {engineNote && <p className="field-help" role="status">{engineNote}</p>}
            </fieldset>
            {blocked && <p className="notice notice-warn">{blocked}</p>}
            <textarea
              ref={input}
              className="textarea"
              value={text}
              rows={3}
              placeholder={ko.composer.placeholder}
              aria-label={ko.composer.label}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKey}
              disabled={!!blocked}
            />
            <div className="compose-actions">
              <p className="field-help">{ko.composer.hint}</p>
              {running ? (
                <button type="button" className="btn btn-danger" onClick={onStop}>
                  <IconStop width={16} height={16} />
                  {ko.composer.stop}
                </button>
              ) : (
                <button type="submit" className="btn btn-primary" disabled={!text.trim() || !!blocked}>
                  {ko.composer.send}
                  <IconSend width={16} height={16} />
                </button>
              )}
            </div>
          </form>
        </aside>
      </div>
    </div>
  );
}
