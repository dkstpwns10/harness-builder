import { useState } from "react";
import { ko } from "../i18n/ko";
import type { HarnessStatus, RuleDetail, RuleItem, RulesView } from "../lib/types";

interface Props {
  status: HarnessStatus | null;
  rules: RulesView | null;
  onInstall: (dev: boolean) => Promise<void>;
  onTrust: () => Promise<void>;
  /** 인터뷰를 시작할 수 없는 이유 (없으면 null) */
  interviewBlocked: string | null;
  onInterview: () => void;
  onTest: () => void;
  onReadRule: (file: string) => Promise<RuleDetail>;
  onSaveRule: (file: string, body: string) => Promise<void>;
  onToggleRule: (file: string, on: boolean) => Promise<void>;
}

/** 아주 단순한 표시: 제목(#), 목록(-), **굵게**, 문단 */
function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
        p.startsWith("**") && p.endsWith("**") && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong> : <span key={i}>{p}</span>,
      )}
    </>
  );
}

export function SimpleMd({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`u${out.length}`}>{list.map((l, i) => <li key={i}><Inline text={l} /></li>)}</ul>);
    list = [];
  };
  text.split("\n").forEach((raw) => {
    const l = raw.trim();
    const li = /^[-*]\s+(.*)$/.exec(l);
    if (li) return void list.push(li[1]);
    flush();
    const h = /^(#{1,6})\s+(.*)$/.exec(l);
    if (h) out.push(<h5 key={`h${out.length}`}><Inline text={h[2]} /></h5>);
    else if (l) out.push(<p key={`p${out.length}`}><Inline text={l} /></p>);
  });
  flush();
  return <div className="md">{out}</div>;
}

/** 내 규칙 한 장: 펼치면 본문, 고치기, 끄기 */
function MyRuleCard({ r, onRead, onSave, onToggle }: { r: RuleItem; onRead: Props["onReadRule"]; onSave: Props["onSaveRule"]; onToggle: Props["onToggleRule"] }) {
  const m = ko.myRules;
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const toggleOpen = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      setMsg(null);
      try {
        setBody((await onRead(r.file)).body);
      } catch (e) {
        setMsg({ ok: false, text: `${m.failed} — ${e}` });
      }
    } else {
      setDraft(null);
      setConfirmOff(false);
    }
  };
  const run = async (f: () => Promise<void>, okText: string | null) => {
    setBusy(true);
    setMsg(null);
    try {
      await f();
      if (okText) setMsg({ ok: true, text: okText });
    } catch (e) {
      setMsg({ ok: false, text: `${m.failed} — ${String(e).trim().split("\n").filter(Boolean).pop() ?? ""}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={`rule-row rule-card${open ? " is-open" : ""}`}>
      <button className="rule-toggle" aria-expanded={open} onClick={toggleOpen}>
        <span className="rule-title">{r.title}</span>
        {r.detail && !open && <span className="rule-detail">{r.detail}</span>}
        <span className="rule-source">{open ? m.close : m.open}</span>
      </button>
      {open && (
        <div className="rule-body">
          <p className="rule-when"><span>{m.when}</span> {r.when || "—"}</p>
          {body === null && !msg && <p className="rule-detail">{m.loading}</p>}
          {body !== null && draft === null && <SimpleMd text={body} />}
          {draft !== null && (
            <textarea className="rule-edit" aria-label={m.editLabel} value={draft} onChange={(e) => setDraft(e.target.value)} rows={Math.min(16, Math.max(5, draft.split("\n").length + 1))} disabled={busy} />
          )}
          {msg && <p className={msg.ok ? "rule-ok" : "sheet-error"}>{msg.text}</p>}
          {confirmOff ? (
            <div className="rule-confirm">
              <p>{m.confirmOff}</p>
              <div className="sheet-actions">
                <button className="primary-btn" disabled={busy} onClick={() => run(() => onToggle(r.file, false), null)}>{m.confirmOffYes}</button>
                <button className="ghost-btn" disabled={busy} onClick={() => setConfirmOff(false)}>{m.confirmOffNo}</button>
              </div>
            </div>
          ) : draft !== null ? (
            <div className="sheet-actions">
              <button className="primary-btn" disabled={busy} onClick={() => run(async () => { await onSave(r.file, draft); setBody(draft.trim()); setDraft(null); }, m.saved)}>
                {busy ? m.saving : m.save}
              </button>
              <button className="ghost-btn" disabled={busy} onClick={() => setDraft(null)}>{m.cancel}</button>
            </div>
          ) : (
            body !== null && (
              <div className="sheet-actions">
                <button className="ghost-btn" onClick={() => { setMsg(null); setDraft(body); }}>{m.edit}</button>
                <button className="ghost-btn" onClick={() => { setMsg(null); setConfirmOff(true); }}>{m.turnOff}</button>
              </div>
            )
          )}
        </div>
      )}
    </li>
  );
}

/** 하네스 면: 설치 → 신뢰 등록 동의 → 적용 중인 규칙을 강제 수준별로 */
export function HarnessPanel({ status, rules, onInstall, onTrust, interviewBlocked, onInterview, onTest, onReadRule, onSaveRule, onToggleRule }: Props) {
  const [dev, setDev] = useState(false);
  const [busy, setBusy] = useState<"install" | "trust" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [laterTrust, setLaterTrust] = useState(false);
  const h = ko.harness;

  const act = async (kind: "install" | "trust", f: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(null);
    }
  };

  if (!status) return <div className="panel" />;

  if (!status.installed) {
    return (
      <div className="panel">
        <section className="sheet">
          <h3>{h.installTitle}</h3>
          <p className="sheet-body">{h.installBody}</p>
          <fieldset className="packs" disabled={busy !== null}>
            <label className="pack is-fixed">
              <input type="checkbox" checked readOnly disabled />
              <span className="pack-name">{h.core}</span>
              <span className="pack-note">{h.coreNote}</span>
            </label>
            <label className="pack">
              <input type="checkbox" checked={dev} onChange={(e) => setDev(e.target.checked)} />
              <span className="pack-name">{h.dev}</span>
              <span className="pack-note">{h.devNote}</span>
            </label>
          </fieldset>
          {error && <p className="sheet-error">{h.installFailed} — {error}</p>}
          <div className="sheet-actions">
            <button className="primary-btn" onClick={() => act("install", () => onInstall(dev))} disabled={busy !== null}>
              {busy === "install" ? h.installing : h.install}
            </button>
          </div>
        </section>
      </div>
    );
  }

  const { claude, codex, gemini } = status.trust;
  const gi = status.geminiInstalled;
  const missing = [!claude && "Claude Code", !codex && "Codex", gi && !gemini && "Gemini CLI"].filter(Boolean).join("·");
  const trustedWho = gi ? "Claude Code, Codex, Gemini CLI" : "Claude Code와 Codex";
  const isMine = (r: { source: string }) => r.source.startsWith("project ·");
  const mine = rules?.items.filter((r) => isMine(r) && !r.off) ?? [];
  const offRules = rules?.items.filter((r) => isMine(r) && r.off) ?? [];
  const groups = (["A", "B", "C"] as const).map((lv) => ({ lv, items: rules?.items.filter((r) => r.level === lv && !isMine(r) && !r.off) ?? [] }));
  const iv = ko.interview;

  return (
    <div className="panel">
      {missing && !laterTrust ? (
        <section className="sheet sheet-consent" aria-labelledby="trust-h">
          <h3 id="trust-h">{h.trustTitle}</h3>
          <p className="sheet-body">{h.trustBody}</p>
          <p className="sheet-files">{gi ? h.trustFilesGemini : h.trustFiles}</p>
          {error && <p className="sheet-error">{error}</p>}
          <div className="sheet-actions">
            <button className="primary-btn" onClick={() => act("trust", onTrust)} disabled={busy !== null}>
              {h.trustYes}
            </button>
            <button className="ghost-btn" onClick={() => setLaterTrust(true)} disabled={busy !== null}>
              {h.trustLater}
            </button>
          </div>
        </section>
      ) : (
        <p className="trust-line">
          {missing ? h.trustPartial(missing) : h.trusted(trustedWho)} {codex && h.codexHooks}
        </p>
      )}

      <section className="sheet sheet-interview" aria-labelledby="iv-h">
        <h3 id="iv-h">{mine.length ? iv.redoTitle : iv.startTitle}</h3>
        <p className="sheet-body">{mine.length ? iv.redoBody : iv.startBody}</p>
        {interviewBlocked && <p className="sheet-files">{interviewBlocked}</p>}
        <div className="sheet-actions">
          <button className={mine.length ? "ghost-btn" : "primary-btn"} onClick={onInterview} disabled={!!interviewBlocked || busy !== null}>
            {mine.length ? iv.redoButton : iv.startButton}
          </button>
        </div>
      </section>

      <div className="rules-head">
        <h3>{h.rulesTitle}</h3>
        {rules && <span className="rules-packs">{h.packs(rules.packs)}</span>}
      </div>
      {(mine.length > 0 || offRules.length > 0) && (
        <section className="level level-mine" aria-labelledby="lv-mine">
          <header className="level-head">
            <span className="level-mark" aria-hidden>나</span>
            <h4 id="lv-mine">{iv.mineTitle}</h4>
            <p>{iv.mineNote}</p>
          </header>
          {mine.length > 0 && (
            <div className="rule-test">
              <button className="ghost-btn" onClick={onTest} disabled={!!interviewBlocked || busy !== null}>{iv.testButton}</button>
              <span>{iv.testNote}</span>
            </div>
          )}
          <ul className="rule-list">
            {mine.map((r) => (
              <MyRuleCard key={r.file || r.source} r={r} onRead={onReadRule} onSave={onSaveRule} onToggle={onToggleRule} />
            ))}
          </ul>
          {offRules.length > 0 && (
            <details className="rule-off">
              <summary>{ko.myRules.offHeading(offRules.length)}</summary>
              <ul className="rule-list">
                {offRules.map((r) => (
                  <li key={r.file} className="rule-row rule-row-off">
                    <span className="rule-title">{r.title}</span>
                    <OffButton onClick={() => onToggleRule(r.file, true)} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
      {groups.map(({ lv, items }) =>
        items.length === 0 ? null : (
          <section key={lv} className={`level level-${lv}`} aria-labelledby={`lv-${lv}`}>
            <header className="level-head">
              <span className="level-mark" aria-hidden>{lv}</span>
              <h4 id={`lv-${lv}`}>{h.levels[lv].title}</h4>
              <p>{h.levels[lv].note}</p>
            </header>
            <ul className="rule-list">
              {items.map((r) => (
                <li key={r.source + r.title} className="rule-row">
                  <span className="rule-title">{r.title}</span>
                  {r.detail && <span className="rule-detail">{r.detail}</span>}
                  <span className="rule-source">{r.source}</span>
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
    </div>
  );
}

function OffButton({ onClick }: { onClick: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="rule-on">
      <button
        className="ghost-btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            await onClick();
          } catch (e) {
            setErr(`${ko.myRules.failed} — ${String(e).trim().split("\n").filter(Boolean).pop() ?? ""}`);
            setBusy(false);
          }
        }}
      >
        {ko.myRules.turnOn}
      </button>
      {err && <span className="sheet-error">{err}</span>}
    </span>
  );
}
