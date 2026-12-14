import { useState } from "react";
import { ko } from "../i18n/ko";
import "../styles/harness.css";
import type { FlowCheck, FlowList, FlowStage, HarnessStatus, RuleDetail, RuleItem, RulesView } from "../lib/types";

interface Props {
  status: HarnessStatus | null;
  rules: RulesView | null;
  onInstall: (dev: boolean) => Promise<void>;
  onTrust: () => Promise<void>;
  /** 인터뷰를 시작할 수 없는 이유 (없으면 null) */
  interviewBlocked: string | null;
  onInterview: () => void;
  onTest: () => void;
  flows: FlowList | null;
  onFlowSend: (text: string) => void;
  onFlowCheck: () => Promise<FlowCheck>;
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
    <li className={`hx-rule${open ? " is-open" : ""}`}>
      <button className="hx-rule-toggle" aria-expanded={open} onClick={toggleOpen}>
        <span className="hx-rule-title">{r.title}</span>
        {r.detail && !open && <span className="hx-rule-detail">{r.detail}</span>}
        <span className="hx-rule-aside">{open ? m.close : m.open}</span>
      </button>
      {open && (
        <div className="hx-rule-body">
          <p className="hx-rule-when"><span>{m.when}</span> {r.when || "—"}</p>
          {body === null && !msg && <p className="hx-meta">{m.loading}</p>}
          {body !== null && draft === null && <SimpleMd text={body} />}
          {draft !== null && (
            <textarea className="textarea" aria-label={m.editLabel} value={draft} onChange={(e) => setDraft(e.target.value)} rows={Math.min(16, Math.max(5, draft.split("\n").length + 1))} disabled={busy} />
          )}
          {msg && <p className={msg.ok ? "hx-ok" : "hx-error"}>{msg.text}</p>}
          {confirmOff ? (
            <div className="notice notice-warn hx-confirm">
              <p>{m.confirmOff}</p>
              <div className="hx-actions">
                <button className="btn btn-primary" disabled={busy} onClick={() => run(() => onToggle(r.file, false), null)}>{m.confirmOffYes}</button>
                <button className="btn btn-quiet" disabled={busy} onClick={() => setConfirmOff(false)}>{m.confirmOffNo}</button>
              </div>
            </div>
          ) : draft !== null ? (
            <div className="hx-actions">
              <button className="btn btn-primary" disabled={busy} onClick={() => run(async () => { await onSave(r.file, draft); setBody(draft.trim()); setDraft(null); }, m.saved)}>
                {busy ? m.saving : m.save}
              </button>
              <button className="btn btn-quiet" disabled={busy} onClick={() => setDraft(null)}>{m.cancel}</button>
            </div>
          ) : (
            body !== null && (
              <div className="hx-actions">
                <button className="btn btn-quiet" onClick={() => { setMsg(null); setDraft(body); }}>{m.edit}</button>
                <button className="btn btn-quiet" onClick={() => { setMsg(null); setConfirmOff(true); }}>{m.turnOff}</button>
              </div>
            )
          )}
        </div>
      )}
    </li>
  );
}

const STAMP: Record<string, string> = { fail: "stamp-fail", pass: "stamp-ok", done: "stamp-run", empty: "stamp-idle" };

function stageState(s: FlowStage): { key: string; mark: string } {
  if (s.check === "fail") return { key: "fail", mark: "✕" };
  if (s.check === "pass") return { key: "pass", mark: "✓" };
  if (s.outputs > 0) return { key: "done", mark: "●" };
  return { key: "empty", mark: "○" };
}

/** 반복 업무 흐름: 단계 사슬과 상태, 이어서·새로 시작·점검 */
function FlowSection({ flows, blocked, onSend, onCheck }: { flows: FlowList | null; blocked: string | null; onSend: (t: string) => void; onCheck: () => Promise<FlowCheck> }) {
  const f = ko.flow;
  const [result, setResult] = useState<FlowCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const list = flows?.flows ?? [];
  const lock = !!blocked;
  const runCheck = async () => {
    setChecking(true);
    try {
      setResult(await onCheck());
    } finally {
      setChecking(false);
    }
  };
  return (
    <section className="hx-sec" aria-labelledby="flow-h">
      <div className="section-head"><h2 id="flow-h">{f.title}</h2></div>
      {list.length === 0 && (
        <>
          <p className="hx-body">{f.intro}</p>
          {blocked && <p className="hx-meta">{blocked}</p>}
          <div className="hx-actions">
            <button className="btn btn-primary" onClick={() => onSend(f.sendMake)} disabled={lock}>{f.make}</button>
            <button className="btn btn-quiet" onClick={() => onSend(f.sendTidy)} disabled={lock}>{f.tidy}</button>
          </div>
        </>
      )}
      {list.map((fl) => (
        <div className="hx-flow" key={fl.dir}>
          <h3 className="hx-flow-title">{fl.title}</h3>
          <ol className="hx-chain">
            {fl.stages.map((s) => {
              const st = stageState(s);
              return (
                <li key={s.dir} className={`hx-stage is-${st.key}`}>
                  <span className="hx-stage-name">{s.dir.replace(/_/g, " ")}</span>
                  <span className={`stamp ${STAMP[st.key]}`}><span aria-hidden="true">{st.mark}</span> {f.stageState[st.key]}</span>
                  {st.key === "fail" && s.reason && <span className="hx-meta">{s.reason}</span>}
                </li>
              );
            })}
          </ol>
          {blocked && <p className="hx-meta">{blocked}</p>}
          <div className="hx-actions">
            <button className="btn btn-primary" onClick={() => onSend(f.sendResume(fl.title))} disabled={lock}>{f.resume}</button>
            <button className="btn btn-quiet" onClick={() => onSend(f.sendFresh(fl.title))} disabled={lock}>{f.fresh}</button>
            <button className="btn btn-quiet" onClick={runCheck} disabled={checking}>{checking ? f.checking : f.check}</button>
          </div>
        </div>
      ))}
      {result && (
        <div className={`notice ${result.issues.length === 0 ? "notice-ok" : result.issues.some((i) => i.level === "error") ? "notice-error" : "notice-warn"}`} role="status">
          <div className="grow">
          {result.issues.length === 0 ? (
            <p>{result.note ?? f.allGood}</p>
          ) : (
            <ul className="hx-issues">
              {result.issues.map((i, n) => (
                <li key={n}>
                  <span className={`stamp ${i.level === "error" ? "stamp-fail" : "stamp-warn"}`}>{i.level === "error" ? f.error : f.warn}</span> {i.msg}
                  {i.file && <span className="hx-meta"> {i.file}</span>}
                </li>
              ))}
            </ul>
          )}
          </div>
          <button className="btn btn-quiet btn-sm" onClick={() => setResult(null)}>{f.close}</button>
        </div>
      )}
      {list.length > 0 && (
        <div className="hx-actions">
          <button className="btn btn-quiet" onClick={() => onSend(f.sendMake)} disabled={lock}>{f.makeMore}</button>
          <button className="btn btn-quiet" onClick={() => onSend(f.sendTidy)} disabled={lock}>{f.tidy}</button>
        </div>
      )}
    </section>
  );
}

/** 하네스 면: 설치 → 신뢰 등록 동의 → 적용 중인 규칙을 강제 수준별로 */
export function HarnessPanel({ status, rules, onInstall, onTrust, interviewBlocked, onInterview, onTest, flows, onFlowSend, onFlowCheck, onReadRule, onSaveRule, onToggleRule }: Props) {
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

  if (!status) return <div className="hx" />;

  if (!status.installed) {
    return (
      <div className="hx">
        <h1 className="page-title">{ko.tabs.harness}</h1>
        <section className="hx-sec">
          <div className="section-head"><h2>{h.installTitle}</h2></div>
          <p className="hx-body">{h.installBody}</p>
          <fieldset className="hx-packs" disabled={busy !== null}>
            <label className="check hx-pack">
              <input type="checkbox" checked readOnly disabled />
              <span className="hx-pack-name">{h.core}</span>
              <span className="hx-meta">{h.coreNote}</span>
            </label>
            <label className="check hx-pack">
              <input type="checkbox" checked={dev} onChange={(e) => setDev(e.target.checked)} />
              <span className="hx-pack-name">{h.dev}</span>
              <span className="hx-meta">{h.devNote}</span>
            </label>
          </fieldset>
          {error && <p className="hx-error">{h.installFailed} — {error}</p>}
          <div className="hx-actions">
            <button className="btn btn-primary" onClick={() => act("install", () => onInstall(dev))} disabled={busy !== null}>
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
    <div className="hx">
      <h1 className="page-title">{ko.tabs.harness}</h1>
      {missing && !laterTrust ? (
        <section className="notice notice-warn hx-notice" aria-labelledby="trust-h">
          <div className="grow hx-stack">
          <h2 id="trust-h" className="hx-notice-title">{h.trustTitle}</h2>
          <p className="hx-body">{h.trustBody}</p>
          <p className="hx-meta">{gi ? h.trustFilesGemini : h.trustFiles}</p>
          {error && <p className="hx-error">{error}</p>}
          <div className="hx-actions">
            <button className="btn btn-primary" onClick={() => act("trust", onTrust)} disabled={busy !== null}>
              {h.trustYes}
            </button>
            <button className="btn btn-quiet" onClick={() => setLaterTrust(true)} disabled={busy !== null}>
              {h.trustLater}
            </button>
          </div>
          </div>
        </section>
      ) : (
        <p className="hx-meta">
          {missing ? h.trustPartial(missing) : h.trusted(trustedWho)} {codex && h.codexHooks}
        </p>
      )}

      <section className="hx-sec" aria-labelledby="iv-h">
        <div className="section-head"><h2 id="iv-h">{mine.length ? iv.redoTitle : iv.startTitle}</h2></div>
        <p className="hx-body">{mine.length ? iv.redoBody : iv.startBody}</p>
        {interviewBlocked && <p className="hx-meta">{interviewBlocked}</p>}
        <div className="hx-actions">
          <button className={mine.length ? "btn" : "btn btn-primary"} onClick={onInterview} disabled={!!interviewBlocked || busy !== null}>
            {mine.length ? iv.redoButton : iv.startButton}
          </button>
        </div>
      </section>

      <FlowSection flows={flows} blocked={interviewBlocked} onSend={onFlowSend} onCheck={onFlowCheck} />

      <section className="hx-rules" aria-labelledby="rules-h">
      <div className="section-head">
        <h2 id="rules-h">{h.rulesTitle}</h2>
        {rules && <span className="aside">{h.packs(rules.packs)}</span>}
      </div>
      {(mine.length > 0 || offRules.length > 0) && (
        <section className="hx-level" aria-labelledby="lv-mine">
          <header className="hx-level-head">
                        <h3 id="lv-mine">{iv.mineTitle}</h3>
            <p className="hx-meta">{iv.mineNote}</p>
          </header>
          {mine.length > 0 && (
            <div className="hx-test">
              <button className="btn btn-sm" onClick={onTest} disabled={!!interviewBlocked || busy !== null}>{iv.testButton}</button>
              <span className="hx-meta">{iv.testNote}</span>
            </div>
          )}
          <ul className="hx-list">
            {mine.map((r) => (
              <MyRuleCard key={r.file || r.source} r={r} onRead={onReadRule} onSave={onSaveRule} onToggle={onToggleRule} />
            ))}
          </ul>
          {offRules.length > 0 && (
            <details className="hx-off">
              <summary>{ko.myRules.offHeading(offRules.length)}</summary>
              <ul className="hx-list">
                {offRules.map((r) => (
                  <li key={r.file} className="row is-disabled">
                    <span className="grow">{r.title}</span>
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
          <section key={lv} className="hx-level" aria-labelledby={`lv-${lv}`}>
            <header className="hx-level-head">
                            <h3 id={`lv-${lv}`}>{h.levels[lv].title}</h3>
              <p className="hx-meta">{h.levels[lv].note}</p>
            </header>
            <ul className="hx-list">
              {items.map((r) => (
                <li key={r.source + r.title} className="hx-rule-line">
                  <span className="hx-rule-title">{r.title}</span>
                  {r.detail && <span className="hx-rule-detail">{r.detail}</span>}
                  <span className="hx-rule-aside">{r.source}</span>
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
      </section>
    </div>
  );
}

function OffButton({ onClick }: { onClick: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="hx-on">
      <button
        className="btn btn-quiet btn-sm"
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
      {err && <span className="hx-error">{err}</span>}
    </span>
  );
}
