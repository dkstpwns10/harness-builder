import { useState } from "react";
import { ko } from "../i18n/ko";
import "../styles/harness.css";
import type { HarnessStatus } from "../lib/types";

function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (f: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, act };
}

/** 하네스가 아직 없을 때 설치 안내. 설치돼 있으면 아무것도 그리지 않는다. */
export function InstallCard({ status, onInstall }: { status: HarnessStatus | null; onInstall: (dev: boolean) => Promise<void> }) {
  const [dev, setDev] = useState(false);
  const { busy, error, act } = useAct();
  const h = ko.harness;
  if (!status || status.installed) return null;
  return (
    <section className="hx-sec">
      <div className="section-head"><h2>{h.installTitle}</h2></div>
      <p className="hx-body">{h.installBody}</p>
      <fieldset className="hx-packs" disabled={busy}>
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
        <button className="btn btn-primary" onClick={() => act(() => onInstall(dev))} disabled={busy}>
          {busy ? h.installing : h.install}
        </button>
      </div>
    </section>
  );
}

/** 신뢰 등록이 안 된 AI가 있을 때 안내. 다 됐으면 null. */
export function TrustCard({ status, onTrust, onLater }: { status: HarnessStatus | null; onTrust: () => Promise<void>; onLater?: () => void }) {
  const [later, setLater] = useState(false);
  const { busy, error, act } = useAct();
  const h = ko.harness;
  if (!status || !status.installed) return null;
  const { claude, codex, gemini } = status.trust;
  const gi = status.geminiInstalled;
  const missing = [!claude && "Claude Code", !codex && "Codex", gi && !gemini && "Gemini CLI"].filter(Boolean).join("·");
  if (!missing || later) return null;
  return (
    <section className="notice notice-warn hx-notice" aria-labelledby="trust-h">
      <div className="grow hx-stack">
        <h2 id="trust-h" className="hx-notice-title">{h.trustTitle}</h2>
        <p className="hx-body">{h.trustBody}</p>
        <p className="hx-meta">{gi ? h.trustFilesGemini : h.trustFiles}</p>
        {error && <p className="hx-error">{error}</p>}
        <div className="hx-actions">
          <button className="btn btn-primary" onClick={() => act(onTrust)} disabled={busy}>
            {h.trustYes}
          </button>
          <button className="btn btn-quiet" onClick={() => { setLater(true); onLater?.(); }} disabled={busy}>
            {h.trustLater}
          </button>
        </div>
      </div>
    </section>
  );
}

/** 신뢰 상태 한 줄 요약 (HarnessPanel 호환용) */
export function TrustLine({ status }: { status: HarnessStatus | null }) {
  const h = ko.harness;
  if (!status || !status.installed) return null;
  const { claude, codex, gemini } = status.trust;
  const gi = status.geminiInstalled;
  const missing = [!claude && "Claude Code", !codex && "Codex", gi && !gemini && "Gemini CLI"].filter(Boolean).join("·");
  const trustedWho = gi ? "Claude Code, Codex, Gemini CLI" : "Claude Code와 Codex";
  return (
    <p className="hx-meta">
      {missing ? h.trustPartial(missing) : h.trusted(trustedWho)} {codex && h.codexHooks}
    </p>
  );
}
