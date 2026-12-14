import { useState } from "react";
import { ko } from "../i18n/ko";
import "../styles/harness.css";
import type { FlowCheck, FlowList, FlowStage } from "../lib/types";

const STAMP: Record<string, string> = { fail: "stamp-fail", pass: "stamp-ok", done: "stamp-run", empty: "stamp-idle" };

function stageState(s: FlowStage): { key: string; mark: string } {
  if (s.check === "fail") return { key: "fail", mark: "✕" };
  if (s.check === "pass") return { key: "pass", mark: "✓" };
  if (s.outputs > 0) return { key: "done", mark: "●" };
  return { key: "empty", mark: "○" };
}

/** 반복 업무 흐름: 단계 사슬과 상태, 이어서·새로 시작·점검 */
export function FlowsPanel({ flows, interviewBlocked: blocked, onFlowSend: onSend, onFlowCheck: onCheck }: { flows: FlowList | null; interviewBlocked: string | null; onFlowSend: (t: string) => void; onFlowCheck: () => Promise<FlowCheck> }) {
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
    <div className="hx">
      <h1 className="page-title">{f.title}</h1>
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
    </div>
  );
}