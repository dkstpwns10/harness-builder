import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { EDIT_TOOLS, ko } from "../i18n/ko";
import type { Block, Turn } from "../lib/types";
import { IconPage, IconSend, IconStop } from "./Icons";

const time = (ms: number) => new Date(ms).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });

function rel(path: string | null, folder: string | null): string {
  if (!path) return "";
  if (folder && path.startsWith(folder)) return path.slice(folder.length).replace(/^[\\/]/, "");
  return path;
}

function changedFiles(t: Turn, folder: string | null): string[] {
  const s = new Set<string>();
  for (const b of t.blocks) if (b.type === "tool" && EDIT_TOOLS.has(b.name) && b.state === "ok" && b.path) s.add(rel(b.path, folder));
  return [...s];
}

function ToolLine({ b, folder }: { b: Extract<Block, { type: "tool" }>; folder: string | null }) {
  const label = ko.tools[b.name] ?? b.name;
  const what = b.path ? rel(b.path, folder) : b.summary;
  return (
    <div className={`row row-tool state-${b.state}`}>
      <span className="cell-time" />
      <span className="cell-entry">
        <span className="tool-label">{label}</span>
        {what && <span className="tool-what">{what}</span>}
        {b.state === "running" && <span className="tool-running" aria-label={ko.ledger.working} />}
        {b.state === "error" && <span className="tool-failed">{ko.ledger.toolFailed}{b.result ? ` — ${b.result}` : ""}</span>}
      </span>
      <span className="cell-changes">{EDIT_TOOLS.has(b.name) && b.state === "ok" ? rel(b.path, folder) : ""}</span>
    </div>
  );
}

function TurnRows({ t, folder }: { t: Turn; folder: string | null }) {
  const files = changedFiles(t, folder);
  const lastText = [...t.blocks].reverse().find((b) => b.type === "text");
  const closing =
    t.status === "done" ? ko.ledger.done(((t.durationMs ?? 0) / 1000).toFixed(1)) : t.status === "stopped" ? ko.ledger.stopped : ko.ledger.failed;
  return (
    <section className="turn" aria-label={`${time(t.startedAt)} ${ko.ledger.me}`}>
      <div className="row row-me">
        <span className="cell-time">{time(t.startedAt)}</span>
        <span className="cell-entry">
          <span className="who">{ko.ledger.me}</span>
          <span className="prompt">{t.prompt}</span>
        </span>
        <span className="cell-changes" />
      </div>
      {t.blocks.map((b, i) =>
        b.type === "text" ? (
          <div className="row row-ai" key={`${b.messageId}-${i}`}>
            <span className="cell-time" />
            <span className="cell-entry">
              <span className="answer">
                {b.text}
                {t.status === "running" && b === lastText && i === t.blocks.length - 1 && <span className="pen-caret" aria-hidden />}
              </span>
            </span>
            <span className="cell-changes" />
          </div>
        ) : (
          <ToolLine key={b.id} b={b} folder={folder} />
        ),
      )}
      {t.status === "running" ? (
        <div className="row row-working" role="status">
          <span className="cell-time" />
          <span className="cell-entry">
            <span className="tool-running" aria-hidden />
            {ko.ledger.working}
          </span>
          <span className="cell-changes" />
        </div>
      ) : (
        <div className={`row row-closing ${t.status !== "done" ? "is-bad" : ""}`}>
          <span className="cell-time">{ko.ledger.closing}</span>
          <span className="cell-entry">
            <span className="closing-text">{closing}</span>
            {t.error && <span className="closing-error">{t.error}</span>}
          </span>
          <span className="cell-changes closing-files">{ko.ledger.changedFiles(files.length)}</span>
        </div>
      )}
    </section>
  );
}

interface Props {
  turns: Turn[];
  folder: string | null;
  blocked: string | null;
  running: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  onNewPage: () => void;
}

export function Ledger({ turns, folder, blocked, running, onSend, onStop, onNewPage }: Props) {
  const [text, setText] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);

  // 맨 아래를 보고 있을 때만 따라 내려간다 (위로 올려 읽는 중이면 그대로 둔다)
  useLayoutEffect(() => {
    const el = body.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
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
    stick.current = true;
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // 한글 조합 중 Enter는 글자 확정이지 보내기가 아니다
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <main className="page" aria-label={ko.ledger.title}>
      <header className="page-head">
        <h2>{ko.ledger.title}</h2>
        <button className="ghost-btn" onClick={onNewPage} disabled={running || turns.length === 0}>
          <IconPage />
          {ko.ledger.newPage}
        </button>
      </header>
      <div
        className="page-body"
        ref={body}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        <div className="cols" aria-hidden>
          <span className="cell-time">{ko.ledger.cols.time}</span>
          <span className="cell-entry">{ko.ledger.cols.entry}</span>
          <span className="cell-changes">{ko.ledger.cols.changes}</span>
        </div>
        {turns.length === 0 ? (
          <div className="empty">
            <h3>{ko.ledger.emptyTitle}</h3>
            <p>{ko.ledger.emptyBody}</p>
            <ul className="examples">
              {ko.ledger.examples.map((x) => (
                <li key={x}>
                  <button
                    className="example"
                    onClick={() => {
                      setText(x);
                      input.current?.focus();
                    }}
                  >
                    {x}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          turns.map((t) => <TurnRows key={t.id} t={t} folder={folder} />)
        )}
        <div className="rules-fill" aria-hidden />
      </div>
      <form
        className="write-line"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {blocked && <p className="write-blocked">{blocked}</p>}
        <div className="write-box">
          <textarea
            ref={input}
            value={text}
            rows={1}
            placeholder={ko.composer.placeholder}
            aria-label={ko.composer.placeholder}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            disabled={!!blocked}
          />
          {running ? (
            <button type="button" className="stop-btn" onClick={onStop}>
              <IconStop />
              {ko.composer.stop}
            </button>
          ) : (
            <button type="submit" className="send-btn" disabled={!text.trim() || !!blocked}>
              {ko.composer.send}
              <IconSend />
            </button>
          )}
        </div>
        <p className="write-hint">{ko.composer.hint}</p>
      </form>
    </main>
  );
}
