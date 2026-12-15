import { useEffect, useRef, useState } from "react";
import { ko } from "../i18n/ko";
import { LEVELS, type PermLevel } from "../lib/permission";
import type { Block, Engine } from "../lib/types";

const base = (e: Engine): "claude" | "codex" => (e === "codex" ? "codex" : "claude");

export function levelName(engine: Engine, level: PermLevel): string {
  return ko.perm.levels[base(engine)][level]?.name ?? "";
}

/** 써 보기 입력칸 위의 권한 수준 메뉴. "모두 알아서/모두 허용"은 경고를 확인한 뒤에만 바뀐다. */
export function PermMenu({ engine, level, disabled, onPick }: { engine: Engine; level: PermLevel; disabled: boolean; onPick: (l: PermLevel) => void }) {
  const [open, setOpen] = useState(false);
  const [warn, setWarn] = useState<PermLevel | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const b = base(engine);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const pick = (l: PermLevel) => {
    if (l === level) return setOpen(false);
    if (l === "all") {
      setWarn(l);
      return setOpen(false);
    }
    onPick(l);
    setOpen(false);
  };
  return (
    <div className="perm" ref={box}>
      <button type="button" className="btn btn-quiet btn-sm perm-btn" aria-haspopup="true" aria-expanded={open} disabled={disabled} onClick={() => setOpen((o) => !o)}>
        {ko.perm.current(levelName(engine, level))} <span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="menu perm-menu" role="radiogroup" aria-label={ko.perm.menuLabel}>
          {LEVELS[b].map((l) => (
            <label key={l} className="radio perm-opt">
              <input type="radio" name="perm" checked={l === level} onChange={() => pick(l)} />
              <span>
                {ko.perm.levels[b][l].name}
                <span className="sub">{ko.perm.levels[b][l].sub}</span>
              </span>
            </label>
          ))}
          {b === "codex" && <p className="field-help perm-note">{ko.perm.codexNote}</p>}
        </div>
      )}
      {warn && (
        <div className="overlay" role="presentation">
          <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="perm-warn-title">
            <h2 id="perm-warn-title">{ko.perm.warnTitle[b]}</h2>
            <p>{ko.perm.warnBody[b]}</p>
            <div className="actions">
              <button type="button" className="btn" autoFocus onClick={() => setWarn(null)}>{ko.perm.warnCancel}</button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onPick(warn);
                  setWarn(null);
                }}
              >
                {ko.perm.warnOk}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type Approval = Extract<Block, { type: "approval" }>;

export type Decide = (requestId: string, decision: "allow" | "always" | "deny", reason?: string) => void;

const toolLabel = (name: string) => ko.approval.tool[name] ?? ko.approval.toolOther(name);

/** 승인 카드: 답할 때까지 AI는 기다린다. 답한 뒤에는 한 줄로 줄어든다. */
export function ApprovalCard({ a, folder, engine, onDecide }: { a: Approval; folder: string | null; engine: Engine; onDecide: Decide }) {
  const [denying, setDenying] = useState(false);
  const [reason, setReason] = useState("");
  const what = a.path && folder && a.path.startsWith(folder) ? a.path.slice(folder.length).replace(/^[\\/]/, "") : a.summary;
  if (a.state !== "pending") {
    const st = a.state === "denied" ? ko.approval.stateDenied : a.state === "always" ? ko.approval.stateAlways : ko.approval.stateAllowed;
    return (
      <li className="ask-done">
        <span className={`stamp ${a.state === "denied" ? "stamp-warn" : "stamp-ok"}`}>{st}</span>
        <span className="ask-done-tool">{toolLabel(a.toolName)}</span>
        <span className="ask-done-what">{what}</span>
      </li>
    );
  }
  return (
    <li className="ask-card" role="group" aria-label={ko.approval.heading(ko.clis.names[engine])}>
      <p className="ask-head">{ko.approval.heading(ko.clis.names[engine])}</p>
      <p className="ask-what">
        <span className="ask-tool">{toolLabel(a.toolName)}</span>
        <code className="ask-target">{what}</code>
      </p>
      {a.description && <p className="ask-why">{a.description}</p>}
      {denying ? (
        <div className="ask-reason">
          <label className="field">
            <span className="field-label">{ko.approval.reasonLabel}</span>
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
            <span className="field-help">{ko.approval.reasonHelp}</span>
          </label>
          <div className="ask-actions">
            <button type="button" className="btn btn-danger btn-sm" onClick={() => onDecide(a.requestId, "deny", reason.trim())}>{ko.approval.denyGo}</button>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => setDenying(false)}>{ko.approval.denyCancel}</button>
          </div>
        </div>
      ) : (
        <div className="ask-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onDecide(a.requestId, "allow")}>{ko.approval.allow}</button>
          <button type="button" className="btn btn-sm" onClick={() => onDecide(a.requestId, "always")}>{ko.approval.allowSession}</button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setDenying(true)}>{ko.approval.deny}</button>
        </div>
      )}
    </li>
  );
}
