import { useState } from "react";
import { ko } from "../i18n/ko";
import type { HistoryEntry } from "../lib/history";
import type { CliStatus, FlowList, HarnessStatus, InstalledSkill, PackList, RulesView } from "../lib/types";
import { levelName } from "./Permission";
import { loadPerm } from "../lib/permission";
import { Avatar } from "./Avatar";
import { buildTodo } from "./OrdersHome";
import { InstallCard } from "./SetupCards";
import "../styles/home.css";

export type HomeTab = "rules" | "flows" | "skills" | "try";

interface Props {
  folder: string | null;
  folderName: string;
  status: HarnessStatus | null;
  rules: RulesView | null;
  packs: PackList | null;
  onPackDev: () => Promise<void>;
  flows: FlowList | null;
  skills: InstalledSkill[];
  clis: CliStatus[] | null;
  history: HistoryEntry[];
  running: boolean;
  skipped: string[];
  interviewBlocked: string | null;
  onSkip: (k: "flows" | "skills") => void;
  onPickFolder: () => void;
  onInstall: (dev: boolean) => Promise<void>;
  onTrust: () => Promise<void>;
  onInterview: () => void;
  onSend: (text: string) => void;
  onGo: (t: HomeTab) => void;
}

const H = ko.home;
const PARTS = ["rules", "flows", "skills", "safety"] as const;

export function HomePanel(p: Props) {
  const [open, setOpen] = useState(false);
  const [devBusy, setDevBusy] = useState(false);
  const [devErr, setDevErr] = useState("");
  const enableDev = async () => {
    setDevBusy(true);
    setDevErr("");
    try {
      await p.onPackDev();
    } catch (e) {
      setDevErr(String(e).trim().split("\n").filter(Boolean).pop() ?? "");
    } finally {
      setDevBusy(false);
    }
  };
  const [trustBusy, setTrustBusy] = useState(false);
  const [trustMsg, setTrustMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const trust = async () => {
    setTrustBusy(true);
    setTrustMsg(null);
    try {
      await p.onTrust();
      setTrustMsg({ ok: true, text: H.trusted });
    } catch (e) {
      setTrustMsg({ ok: false, text: `${H.trustFailed} — ${String(e)}` });
    } finally {
      setTrustBusy(false);
    }
  };
  const { status, rules, flows } = p;
  if (!p.folder) {
    return (
      <div className="home-panel">
        <h1 className="page-title">{H.noFolderTitle}</h1>
        <p className="home-sub">{H.noFolderBody}</p>
        <div className="home-actions">
          <button type="button" className="btn btn-primary" onClick={p.onPickFolder}>{ko.folder.pick}</button>
        </div>
      </div>
    );
  }
  if (!status) {
    return (
      <div className="home-panel">
        <h1 className="page-title">{p.folderName}</h1>
        <p className="home-sub muted">{H.loading}</p>
      </div>
    );
  }

  const mine = (rules?.items ?? []).filter((r) => r.source.startsWith("project ·") && !r.off);
  const safety = (rules?.items ?? []).filter((r) => r.level !== "C" && !r.off);
  const flowList = flows?.flows ?? [];
  const skillList = p.skills.filter((s) => s.present);
  const { claude, codex, gemini } = status.trust;
  // 이 PC에 설치된 AI만 등록을 기다린다 (Codex가 없으면 Claude Code만으로 다음 단계)
  const need = (id: "claude" | "codex") => !p.clis || !!p.clis.find((x) => x.id === id)?.installed;
  const anyAi = !p.clis || p.clis.some((x) => x.id !== "gemini" && x.installed);
  const trustOk = anyAi && (!need("claude") || claude) && (!need("codex") || codex) && (!status.geminiInstalled || gemini);
  const done = [
    status.installed,
    status.installed && trustOk,
    mine.length > 0,
    flowList.length > 0 || p.skipped.includes("flows"),
    skillList.length > 0 || p.skipped.includes("skills"),
    p.history.some((e) => e.status === "done"),
  ];
  const cur = done.indexOf(false);
  const optional = [false, false, false, true, true, false];
  const counts: Record<(typeof PARTS)[number], number> = { rules: mine.length, flows: flowList.length, skills: skillList.length, safety: safety.length };
  const go: Record<(typeof PARTS)[number], HomeTab> = { rules: "rules", flows: "flows", skills: "skills", safety: "rules" };
  const todo = buildTodo(p.history, flows);
  const blocked = !!p.interviewBlocked;

  const action = (): { label: string; run: () => void; off?: boolean } | null => {
    switch (cur) {
      case 0: return { label: H.doInstall, run: () => setOpen((o) => !o) };
      case 1: return { label: trustBusy ? H.trusting : H.doTrust, run: () => void trust(), off: trustBusy };
      case 2: return { label: H.doInterview, run: p.onInterview, off: blocked };
      case 3: return { label: H.doFlows, run: () => p.onGo("flows") };
      case 4: return { label: H.doSkills, run: () => p.onGo("skills") };
      case 5: return { label: H.doTest, run: () => p.onGo("try"), off: false };
      default: return null;
    }
  };
  const act = action();

  return (
    <div className="home-panel">
      <h1 className="page-title">{p.folderName}</h1>
      <p className="home-sub">{H.sub}</p>

      <section className="home-sec" aria-label={H.progress}>
        <ol className="home-steps">
          {H.steps.map((name, i) => {
            const isCur = i === cur;
            const skippedOnly = (i === 3 && p.skipped.includes("flows") && flowList.length === 0) || (i === 4 && p.skipped.includes("skills") && skillList.length === 0);
            const state = done[i] ? (skippedOnly ? H.skipped : "✓") : "";
            return (
              <li key={name} className="home-step" aria-current={isCur ? "step" : undefined} data-done={done[i] ? "1" : undefined}>
                <span className="home-step-mark num">{state || String(i + 1)}</span>
                <span className="home-step-name">{name}</span>
                {optional[i] && !done[i] && <span className="home-step-opt">{H.optional}</span>}
              </li>
            );
          })}
        </ol>

        <div className="home-next">
          {cur < 0 ? (
            <>
              <h2 className="home-next-title">{H.doneTitle}</h2>
              <p className="home-next-body">{H.doneBody}</p>
              <div className="home-actions">
                <button type="button" className="btn btn-primary" onClick={() => p.onGo("try")}>{H.doneGo}</button>
              </div>
            </>
          ) : (
            <>
              <p className="home-next-label">{H.nextTitle} · {cur + 1}/6 {H.steps[cur]}</p>
              <p className="home-next-body">{H.next[cur]}</p>
              {cur === 2 && p.interviewBlocked && <p className="hx-meta">{p.interviewBlocked}</p>}
              <div className="home-actions">
                {act && (
                  <button type="button" className="btn btn-primary btn-lg" disabled={act.off} onClick={act.run} aria-expanded={cur === 0 ? open : undefined}>
                    {act.label}
                  </button>
                )}
                {optional[cur] && (
                  <button type="button" className="btn btn-quiet" onClick={() => p.onSkip(cur === 3 ? "flows" : "skills")}>{H.skip}</button>
                )}
              </div>
              {open && cur === 0 && <InstallCard status={status} onInstall={p.onInstall} />}
              {cur === 1 && <p className="hx-meta">{ko.harness.trustFiles}</p>}
              {trustMsg && <p className={trustMsg.ok ? "stamp stamp-ok" : "hx-error"} role="status">{trustMsg.text}</p>}
            </>
          )}
        </div>
        {p.packs && !p.packs.unsupported && p.packs.devHint && p.packs.available.includes("dev") && !p.packs.packs.includes("dev") && (
          <div className="notice notice-warn">
            <p>{ko.harness.packDevHint}</p>
            <button type="button" className="btn btn-sm" disabled={devBusy} onClick={enableDev}>{devBusy ? ko.harness.packDevBusy : ko.harness.packDevOn}</button>
            {devErr && <p className="hx-error" role="alert">{ko.harness.packDevFail} — {devErr}</p>}
          </div>
        )}
      </section>

      <section className="home-sec" aria-label={H.partsTitle}>
        <div className="section-head"><h2>{H.partsTitle}</h2></div>
        <ul className="home-parts">
          {PARTS.map((k) => (
            <li key={k}>
              <button type="button" className="home-part" onClick={() => p.onGo(go[k])}>
                <span className="home-part-n num">{counts[k]}</span>
                <span className="home-part-name">{H.parts[k]}</span>
              </button>
            </li>
          ))}
        </ul>
        <ul className="home-lines">
          <li><span className="home-lines-k">{H.parts.rules}</span>{lineOf(mine.map((r) => r.title))}</li>
          <li><span className="home-lines-k">{H.parts.flows}</span>{lineOf(flowList.map((f) => nextStage(f)))}</li>
          <li><span className="home-lines-k">{H.parts.skills}</span>{lineOf(skillList.map((s) => s.name))}</li>
        </ul>
      </section>

      <section className="home-sec" aria-label={H.aiTitle}>
        <div className="section-head"><h2>{H.aiTitle}</h2></div>
        <ul className="home-ai">
          {(["claude", "codex"] as const).map((id) => {
            const c = p.clis?.find((x) => x.id === id);
            let text: string = H.follow;
            let cls = "stamp stamp-done";
            let btn = false;
            if (p.clis && !c?.installed) { text = H.notInstalled; cls = "stamp stamp-idle"; }
            else if (c?.login === "no") { text = H.needLogin; cls = "stamp stamp-warn"; }
            else if (!status.installed) { text = H.needHarness; cls = "stamp stamp-idle"; }
            else if (!status.trust[id]) { text = H.needTrust; cls = "stamp stamp-warn"; btn = true; }
            return (
              <li key={id} className="home-ai-row">
                <Avatar engine={id} />
                <span className="home-ai-name">{ko.clis.names[id]}</span>
                <span className={cls}>{text}</span>
                {c?.installed && <span className="muted home-ai-perm">{H.permLine(levelName(id, loadPerm(p.folder, id)))}</span>}
                {btn && <button type="button" className="btn btn-sm" onClick={() => void trust()} disabled={trustBusy}>{H.register}</button>}
              </li>
            );
          })}
        </ul>
      </section>

      {todo.length > 0 && (
        <section className="home-sec" aria-label={H.todoTitle}>
          <div className="section-head"><h2>{H.todoTitle}</h2></div>
          <ul className="home-todo">
            {todo.map((t) => (
              <li key={t.key}>
                <span className="home-todo-state">{t.state}</span>
                <span className="home-todo-title">{t.title}</span>
                <button type="button" className="btn btn-sm" disabled={p.running || !!p.interviewBlocked} onClick={() => p.onSend(t.text ?? "")}>{t.action}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function nextStage(f: FlowList["flows"][number]): string {
  const i = f.stages.findIndex((s) => s.check !== "pass");
  return i < 0 ? f.title : `${f.title} · ${f.stages[i].title}`;
}

function lineOf(items: string[]) {
  if (items.length === 0) return <span className="muted">{H.noneYet}</span>;
  const shown = items.slice(0, 3);
  return (
    <span>
      {shown.join(" · ")}
      {items.length > shown.length && <span className="muted"> {H.more(items.length - shown.length)}</span>}
    </span>
  );
}
