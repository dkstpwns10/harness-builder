import { useState } from "react";
import { ko } from "../i18n/ko";
import "../styles/harness.css";
import type { Engine, HarnessStatus, RuleDetail, PackList, RuleItem, RulesView, StartResult } from "../lib/types";
import { StartForm } from "./StartForm";

interface Props {
  status: HarnessStatus | null;
  rules: RulesView | null;
  packs: PackList | null;
  onPackDev: () => Promise<void>;
  /** 인터뷰를 시작할 수 없는 이유 (없으면 null) */
  interviewBlocked: string | null;
  onInterview: () => void;
  onTest: () => void;
  onReadRule: (file: string) => Promise<RuleDetail>;
  onSaveRule: (file: string, body: string) => Promise<void>;
  onToggleRule: (file: string, on: boolean) => Promise<void>;
  /** 첫 규칙 만들기 (내 규칙이 아직 없을 때 화면에 바로 보인다) */
  folder: string | null;
  engine: Engine;
  onStartDone: (r: StartResult, sentence: string, startedAt: number) => Promise<void>;
  /** 첫 규칙 만들기 결과 한 줄 */
  startNote: { ok: boolean; text: string } | null;
  /** 다음 걸음: 이 일에 맞는 스킬 만들기 */
  onGoSkills: () => void;
}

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
        <span className="hx-rule-title">
          {r.title}
          {r.guess && <span className="hx-guess" title={ko.start.guessHint}>{ko.start.guess}</span>}
        </span>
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

/** 규칙 면: 인터뷰 카드 + 지금 적용되는 규칙(강제 수준별) */
function DevPack({ onPackDev }: { onPackDev: () => Promise<void> }) {
  const h = ko.harness;
  const [st, setSt] = useState<{ busy: boolean; err: string }>({ busy: false, err: "" });
  const go = async () => {
    setSt({ busy: true, err: "" });
    try {
      await onPackDev();
    } catch (e) {
      setSt({ busy: false, err: String(e).trim().split("\n").filter(Boolean).pop() ?? "" });
    }
  };
  return (
    <div className="hx-pack-on">
      <p className="hx-meta">{h.packDevOnNote}</p>
      <button type="button" className="btn btn-sm" disabled={st.busy} onClick={go}>{st.busy ? h.packDevBusy : h.packDevOn}</button>
      {st.err && <p className="notice notice-error" role="alert">{h.packDevFail} — {st.err}</p>}
    </div>
  );
}

export function RulesPanel({ status, rules, packs, onPackDev, interviewBlocked, onInterview, onTest, onReadRule, onSaveRule, onToggleRule, folder, engine, onStartDone, startNote, onGoSkills }: Props) {
  const h = ko.harness;
  const iv = ko.interview;
  if (!status) return <div className="hx" />;
  if (!status.installed) {
    return (
      <div className="hx">
        <h1 className="page-title">{h.rulesPage}</h1>
        <p className="hx-body">{h.needInstall}</p>
      </div>
    );
  }
  const isMine = (r: { source: string }) => r.source.startsWith("project ·");
  const mine = rules?.items.filter((r) => isMine(r) && !r.off) ?? [];
  const offRules = rules?.items.filter((r) => isMine(r) && r.off) ?? [];
  const groups = (["A", "B", "C"] as const).map((lv) => ({ lv, items: rules?.items.filter((r) => r.level === lv && !isMine(r) && !r.off) ?? [] }));

  return (
    <div className="hx">
      <h1 className="page-title">{h.rulesPage}</h1>
      {startNote && <p className={`notice ${startNote.ok ? "notice-ok" : "notice-error"}`} role="status">{startNote.text}</p>}
      {startNote?.ok && (
        <section className="hx-sec" aria-labelledby="next-skill-h">
          <div className="section-head"><h2 id="next-skill-h">{ko.newSkill.next}</h2></div>
          <p className="hx-body">{ko.newSkill.nextBody}</p>
          <div className="hx-actions">
            <button type="button" className="btn btn-primary" onClick={onGoSkills}>{ko.newSkill.nextButton}</button>
          </div>
        </section>
      )}
      {!mine.length && !offRules.length && folder ? (
        <StartForm folder={folder} engine={engine} blocked={interviewBlocked} onDone={onStartDone} />
      ) : (
        <section className="hx-sec" aria-labelledby="iv-h">
          <div className="section-head"><h2 id="iv-h">{mine.length ? iv.redoTitle : iv.startTitle}</h2></div>
          <p className="hx-body">{mine.length ? iv.redoBody : iv.startBody}</p>
          {interviewBlocked && <p className="hx-meta">{interviewBlocked}</p>}
          <div className="hx-actions">
            <button className={mine.length ? "btn" : "btn btn-primary"} onClick={onInterview} disabled={!!interviewBlocked}>
              {mine.length ? iv.redoButton : iv.startButton}
            </button>
          </div>
        </section>
      )}


      <section className="hx-rules" aria-labelledby="rules-h">
      <div className="section-head">
        <h2 id="rules-h">{h.rulesTitle}</h2>
        {rules && <span className="aside">{rules.packs.includes("dev") || !packs || packs.unsupported ? h.packs(rules.packs) : h.packDevOff}</span>}
      </div>
      {packs && !packs.unsupported && packs.available.includes("dev") && !packs.packs.includes("dev") && <DevPack onPackDev={onPackDev} />}
      {(mine.length > 0 || offRules.length > 0) && (
        <section className="hx-level" aria-labelledby="lv-mine">
          <header className="hx-level-head">
                        <h3 id="lv-mine">{iv.mineTitle}</h3>
            <p className="hx-meta">{iv.mineNote}</p>
          </header>
          {mine.length > 0 && (
            <div className="hx-test">
              <button className="btn btn-sm" onClick={onTest} disabled={!!interviewBlocked}>{iv.testButton}</button>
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
