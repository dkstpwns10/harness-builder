import { useState } from "react";
import { ko } from "../i18n/ko";
import type { HarnessStatus, RulesView } from "../lib/types";

interface Props {
  status: HarnessStatus | null;
  rules: RulesView | null;
  onInstall: (dev: boolean) => Promise<void>;
  onTrust: () => Promise<void>;
  /** 인터뷰를 시작할 수 없는 이유 (없으면 null) */
  interviewBlocked: string | null;
  onInterview: () => void;
}

/** 하네스 면: 설치 → 신뢰 등록 동의 → 적용 중인 규칙을 강제 수준별로 */
export function HarnessPanel({ status, rules, onInstall, onTrust, interviewBlocked, onInterview }: Props) {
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

  const { claude, codex } = status.trust;
  const missing = [!claude && "Claude Code", !codex && "Codex"].filter(Boolean).join("·");
  const isMine = (r: { source: string }) => r.source.startsWith("project ·");
  const mine = rules?.items.filter(isMine) ?? [];
  const groups = (["A", "B", "C"] as const).map((lv) => ({ lv, items: rules?.items.filter((r) => r.level === lv && !isMine(r)) ?? [] }));
  const iv = ko.interview;

  return (
    <div className="panel">
      {missing && !laterTrust ? (
        <section className="sheet sheet-consent" aria-labelledby="trust-h">
          <h3 id="trust-h">{h.trustTitle}</h3>
          <p className="sheet-body">{h.trustBody}</p>
          <p className="sheet-files">{h.trustFiles}</p>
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
          {missing ? h.trustPartial(missing) : h.trusted} {codex && h.codexHooks}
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
      {mine.length > 0 && (
        <section className="level level-mine" aria-labelledby="lv-mine">
          <header className="level-head">
            <span className="level-mark" aria-hidden>나</span>
            <h4 id="lv-mine">{iv.mineTitle}</h4>
            <p>{iv.mineNote}</p>
          </header>
          <ul className="rule-list">
            {mine.map((r) => (
              <li key={r.source + r.title} className="rule-row">
                <span className="rule-title">{r.title}</span>
                {r.detail && <span className="rule-detail">{r.detail}</span>}
                <span className="rule-source">{r.source.replace("project · ", "")}</span>
              </li>
            ))}
          </ul>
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
