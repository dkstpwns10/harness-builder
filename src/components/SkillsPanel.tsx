import { useCallback, useEffect, useState } from "react";
import { ko } from "../i18n/ko";
import "../styles/skills.css";
import {
  skillAiSummary,
  skillCheckUpdate,
  skillInspect,
  skillInstall,
  skillSourceAdd,
  skillSourceRemove,
  skillToggle,
  skillsInstalled,
  skillsMine,
  skillsList,
  skillsRecommend,
} from "../lib/bridge";
import { skillKo } from "../lib/skills-ko";
import { SkillForm } from "./SkillForm";
import type { Badge, MineSkill, Engine, SkillResult, InstalledSkill, SkillAiSummary, SkillInspection, SkillRecommendation, SourceListing } from "../lib/types";

const s = ko.skills;
const aiCache = new Map<string, SkillAiSummary>();
const lastLine = (e: unknown) => String(e).trim().split("\n").filter(Boolean).pop() ?? "";

function BadgeMark({ badge }: { badge: Badge }) {
  const cls = badge === "safe" ? "stamp-ok" : badge === "caution" ? "stamp-warn" : "stamp-fail";
  return <span className={`stamp ${cls}`}>{s.badge[badge]}</span>;
}

interface Target {
  source: string;
  path: string;
  name: string;
  commit: string;
  /** 이미 설치된 것을 새 버전으로 바꾸는 중인가 */
  replace?: boolean;
  /** 추천 사유 */
  why?: string;
}

/** 스킬 한 개의 검사 결과 + AI 요약 + 동의 + 설치. 위험이면 설치 버튼이 없다. */
function Detail({ target, folder, engine, onInstalled }: { target: Target; folder: string; engine: Engine; onInstalled: () => Promise<void> }) {
  const [insp, setInsp] = useState<SkillInspection | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cacheKey = `${target.source}|${target.path}|${target.commit}|${engine}`;
  const [ai, setAi] = useState<SkillAiSummary | null>(aiCache.get(cacheKey) ?? null);
  const [aiState, setAiState] = useState<"idle" | "loading" | "failed">("idle");
  const [aiErr, setAiErr] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const askAi = useCallback(() => {
    setAiState("loading");
    skillAiSummary(target.source, target.path, target.commit, engine).then(
      (r) => {
        aiCache.set(cacheKey, r);
        setAi(r);
        setAiState("idle");
      },
      (e) => {
        setAiErr(lastLine(e));
        setAiState("failed");
      },
    );
  }, [target.source, target.path, target.commit, engine, cacheKey]);

  useEffect(() => {
    let live = true;
    skillInspect(target.source, target.path, target.commit).then(
      (r) => {
        if (!live) return;
        setInsp(r);
      },
      (e) => live && setErr(lastLine(e)),
    );
    return () => {
      live = false;
    };
  }, [target.source, target.path, target.commit]);

  if (err) return <div className="skill-detail"><p className="notice notice-error" role="alert">{err}</p></div>;
  if (!insp) return <div className="skill-detail"><p className="muted">{s.inspecting}</p></div>;

  const install = async () => {
    setBusy(true);
    setErr(null);
    try {
      await skillInstall(folder, insp.source, insp.path, insp.commit, insp.sha256);
      await onInstalled();
      setDone(true);
    } catch (e) {
      setErr(lastLine(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="skill-detail">
      {target.why && (
        <p className="skill-why"><span>{s.why}</span> {target.why}</p>
      )}
      <div className="skill-verdict">
        <BadgeMark badge={insp.badge} />
        <ul className="skill-reasons">
          {insp.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>

      <div className="skill-ai">
        <h5>{s.aiTitle}</h5>
        {ai && (
          <dl>
            <dt>{s.does}</dt><dd>{ai.does}</dd>
            <dt>{s.runs}</dt><dd>{ai.runs}</dd>
            <dt>{s.careful}</dt><dd>{ai.careful}</dd>
          </dl>
        )}
        {!ai && aiState !== "loading" && (
          <div className="skill-actions">
            <button className="btn btn-sm" onClick={askAi}>{s.aiAsk}</button>
            <span className="muted">{s.aiAskNote}</span>
          </div>
        )}
        {aiState === "loading" && <p className="muted">{s.aiLoading}</p>}
        {aiState === "failed" && (
          <p className="muted">
            {aiErr} <button className="link" onClick={askAi}>{s.aiRetry}</button>
          </p>
        )}
        {ai && <p className="muted">{s.aiNote}</p>}
      </div>

      <details className="skill-files">
        <summary>{s.filesTitle(insp.files.length)}</summary>
        <ul>
          {insp.files.map((f) => (
            <li key={f.path}>
              {f.path} {f.script && <span className="stamp stamp-warn">{s.script}</span>}
            </li>
          ))}
        </ul>
      </details>
      {insp.findings.some((f) => !f.doc) && (
        <details className="skill-files">
          <summary>{s.findingsTitle} {insp.findings.filter((f) => !f.doc).length}</summary>
          <ul>
            {insp.findings.filter((f) => !f.doc).slice(0, 40).map((f, i) => (
              <li key={i}>
                <span className={`skill-cat is-${f.level}`}>{s.cat[f.category]}</span> {f.file}:{f.line} <code>{f.snippet}</code>
              </li>
            ))}
          </ul>
        </details>
      )}
      {insp.findings.some((f) => f.doc) && (
        <details className="skill-files">
          <summary>{s.docFindingsTitle} {insp.findings.filter((f) => f.doc).length}</summary>
          <ul>
            {insp.findings.filter((f) => f.doc).slice(0, 40).map((f, i) => (
              <li key={i}>
                {f.file}:{f.line} <code>{f.snippet}</code>
              </li>
            ))}
          </ul>
        </details>
      )}

      {done ? (
        <p className="notice notice-ok">{target.replace ? s.updated : s.done}</p>
      ) : !insp.canInstall ? (
        <p className="notice notice-error" role="alert">{s.dangerNoInstall}</p>
      ) : (
        <div className="skill-consent">
          <label className="check">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} disabled={busy} />
            {s.consent}
          </label>
          {target.replace && <p className="muted">{s.replaceNote}</p>}
          <div className="skill-actions">
            <button className="btn btn-primary" disabled={!agree || busy} onClick={install}>
              {busy ? s.installing : target.replace ? s.replace : s.install}
            </button>
          </div>
        </div>
      )}
      {err && <p className="notice notice-error" role="alert">{err}</p>}
    </div>
  );
}

/** 공식 출처는 미리 번역해 둔 한국어 설명 + 접힌 원문, 그 밖의 출처는 원문 그대로 */
function Desc({ official, name, text }: { official: boolean; name: string; text: string }) {
  const ko = skillKo(official, name, text);
  if (!ko) return <p className="muted skill-desc" lang="en">{text || s.noDescription}</p>;
  return (
    <>
      <p className="skill-desc"><strong>{ko.name}</strong> — {ko.desc}</p>
      <details className="skill-files">
        <summary>{s.original}</summary>
        <p className="muted skill-desc" lang="en">{text}</p>
      </details>
    </>
  );
}

function InstalledRow({ it, folder, engine, onChanged }: { it: InstalledSkill; folder: string; engine: Engine; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [upd, setUpd] = useState<{ commit: string } | null>(null);
  const [open, setOpen] = useState(false);

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await f();
    } catch (e) {
      setMsg({ ok: false, text: `${s.failed} — ${lastLine(e)}` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={`skill${it.off ? " is-off" : ""}`}>
      <div className="skill-line">
        <span className="skill-name">{it.name}</span>
        <BadgeMark badge={it.badge} />
        <span className="muted">{it.off ? s.installedOff : s.installedOn} · {s.installedAt(it.installedAt)}{!it.present && ` · ${s.missing}`}</span>
      </div>
      <div className="skill-actions">
        <button className="btn btn-quiet btn-sm" disabled={busy} onClick={() => run(async () => { await skillToggle(folder, it.name, it.off); await onChanged(); })}>
          {it.off ? s.turnOn : s.turnOff}
        </button>
        <button
          className="btn btn-quiet btn-sm"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const r = await skillCheckUpdate(folder, it.name);
              if (r.hasUpdate) setUpd({ commit: r.commit });
              else setMsg({ ok: true, text: s.upToDate });
            })
          }
        >
          {busy ? s.checking : s.checkUpdate}
        </button>
        {upd && !open && <button className="btn" onClick={() => setOpen(true)}>{s.hasUpdate} — {s.recheck}</button>}
      </div>
      {msg && <p className={msg.ok ? "notice notice-ok" : "notice notice-error"}>{msg.text}</p>}
      {open && upd && (
        <Detail
          target={{ source: it.source, path: it.path, name: it.name, commit: upd.commit, replace: true }}
          folder={folder}
          engine={engine}
          onInstalled={async () => {
            await onChanged();
          }}
        />
      )}
    </li>
  );
}

interface Props {
  folder: string | null;
  harnessInstalled: boolean;
  engine: Engine;
  /** 이 일에 맞는 스킬 만들기 (AI 한 번) */
  seed: string;
  blocked: string | null;
  onSkillDone: (r: SkillResult, sentence: string, startedAt: number) => Promise<void>;
  skillNote: { ok: boolean; text: string; extra?: string } | null;
  /** 설치·끄기 뒤 규칙/하네스 화면을 새로 읽게 한다 */
  onChanged: () => Promise<void>;
}

export function SkillsPanel({ folder, harnessInstalled, engine, seed, blocked, onSkillDone, skillNote, onChanged }: Props) {
  const [listing, setListing] = useState<SourceListing[] | null>(null);
  const [installed, setInstalled] = useState<InstalledSkill[]>([]);
  const [mine, setMine] = useState<MineSkill[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [recs, setRecs] = useState<SkillRecommendation[] | null>(null);
  const [recBusy, setRecBusy] = useState(false);
  const [recErr, setRecErr] = useState<string | null>(null);
  const [spec, setSpec] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [addErr, setAddErr] = useState<string | null>(null);
  const [confirmRm, setConfirmRm] = useState<string | null>(null);

  const load = useCallback(
    async (refresh: boolean) => {
      if (!folder) return;
      setInstalled(await skillsInstalled(folder).catch(() => []));
      setMine(await skillsMine(folder).catch(() => []));
      setListing(await skillsList(folder, refresh).catch((e) => [{ source: { id: "", repo: "", path: "", official: false }, commit: "", skills: [], error: lastLine(e) }]));
    },
    [folder],
  );

  useEffect(() => {
    setListing(null);
    setRecs(null);
    setOpen(null);
    if (folder && harnessInstalled) load(false);
  }, [folder, harnessInstalled, load]);

  if (!folder) return <div className="skills-panel"><div className="empty"><p>{s.needFolder}</p></div></div>;
  if (!harnessInstalled) return <div className="skills-panel"><div className="empty"><p>{s.needHarness}</p></div></div>;

  const changed = async () => {
    await load(false);
    await onChanged();
  };
  const commitOf = (source: string) => listing?.find((l) => l.source.id === source)?.commit ?? "";
  const pathOf = (source: string, name: string) => listing?.find((l) => l.source.id === source)?.skills.find((k) => k.name === name)?.path ?? name;

  const find = async () => {
    setRecBusy(true);
    setRecErr(null);
    try {
      setRecs(await skillsRecommend(folder, engine));
    } catch (e) {
      setRecErr(lastLine(e));
    } finally {
      setRecBusy(false);
    }
  };

  const add = async () => {
    setAddBusy(true);
    setAddErr(null);
    try {
      await skillSourceAdd(spec);
      setSpec("");
      await load(false);
    } catch (e) {
      setAddErr(lastLine(e));
    } finally {
      setAddBusy(false);
    }
  };

  return (
    <div className="skills-panel">
      <header className="skills-head">
        <h1 className="page-title">{ko.tabs.skills}</h1>
      <p className="skills-intro">{s.intro}</p>
      </header>

      <section className="skills-sec" aria-labelledby="sk-new">
        <div className="section-head"><h2 id="sk-new">{s.createTitle}</h2></div>
        <p className="skills-text">{s.createBody}</p>
        {skillNote && (
          <div className={`notice ${skillNote.ok ? "notice-ok" : "notice-error"}`} role="status">
            <p>{skillNote.text}</p>
            {skillNote.extra && <p className="muted">{skillNote.extra}</p>}
          </div>
        )}
        {harnessInstalled && folder ? (
          <SkillForm folder={folder} engine={engine} seed={seed} blocked={blocked} onDone={onSkillDone} />
        ) : (
          <p className="muted">{s.createNeed}</p>
        )}
      </section>

      <section className="skills-sec" aria-labelledby="sk-find">
        <div className="section-head"><h2 id="sk-find">{s.findTitle}</h2></div>
        <p className="skills-text">{s.findBody}</p>
        <div className="skill-actions">
          <button className={recs ? "btn btn-quiet" : "btn btn-primary"} onClick={find} disabled={recBusy}>
            {recBusy ? s.finding : recs ? s.findAgain : s.findButton}
          </button>
        </div>
        {recErr && <p className="notice notice-error" role="alert">{recErr}</p>}
        {recs && (
          <ul className="skill-list">
            <li className="skill-subhead" aria-hidden="true">{s.recTitle}</li>
            {recs.map((r) => {
              const key = `rec|${r.source}|${r.name}`;
              return (
                <li key={key} className="skill">
                  <div className="skill-line">
                    <span className="skill-name">{r.name}</span>
                    <span className={`stamp ${r.fit >= 3 ? "stamp-ok" : "stamp-idle"}`}>{s.fit[r.fit]}</span>
                    <button className="link" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>{open === key ? s.close : s.details}</button>
                  </div>
                  <p className="muted skill-desc">{r.why}</p>
                  {open === key && (
                    <Detail target={{ source: r.source, path: pathOf(r.source, r.name), name: r.name, commit: commitOf(r.source), why: r.why }} folder={folder} engine={engine} onInstalled={changed} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="skills-sec" aria-labelledby="sk-mine">
        <div className="section-head"><h2 id="sk-mine">{s.mineTitle}</h2></div>
        {mine.length === 0 && <p className="muted">{s.mineNone}</p>}
        {mine.length > 0 && (
          <ul className="skill-list">
            {mine.map((m) => (
              <li key={m.name} className={`skill${m.off ? " is-off" : ""}`}>
                <div className="skill-line">
                  <span className="skill-name">{m.name}</span>
                  <span className="stamp">{s.mineTag}</span>
                  {m.off && <span className="muted">{s.installedOff}</span>}
                </div>
                {m.description && <p className="skill-desc">{m.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="skills-sec" aria-labelledby="sk-inst">
        <div className="section-head">
          <h2 id="sk-inst">{s.installedTitle}</h2>
        </div>
        {installed.length === 0 && <p className="muted">{s.installedNone}</p>}
        {installed.length > 0 && (
          <ul className="skill-list">
            {installed.map((it) => (
              <InstalledRow key={it.name} it={it} folder={folder} engine={engine} onChanged={changed} />
            ))}
          </ul>
        )}
      </section>

      <section className="skills-sec" aria-labelledby="sk-src">
      <div className="section-head">
        <h2 id="sk-src">{s.sourcesTitle}</h2>
        <span className="aside"><button className="link" onClick={() => load(true)}>{s.refresh}</button></span>
      </div>
      {listing === null && (
        <div role="status" aria-label={s.loading}>
          <div className="skeleton skill-skel" /><div className="skeleton skill-skel" /><div className="skeleton skill-skel" />
        </div>
      )}
      {listing?.map((l) => (
        <section key={l.source.id || "err"} className="skill-source" aria-label={l.source.repo}>
          <header className="skill-source-head">
            <h4>{l.source.official ? s.officialName : l.source.id || s.sourcesTitle}</h4>
            {l.source.official && <span className="stamp stamp-idle" title={l.source.id}>{s.official}</span>}
            <p className="skill-source-act">
              {!l.source.official && l.source.id && (
                confirmRm === l.source.id ? (
                  <span className="skill-confirm">
                    {s.removeConfirm}{" "}
                    <button className="link" onClick={async () => { await skillSourceRemove(l.source.id); setConfirmRm(null); await load(false); }}>{s.removeYes}</button>{" "}
                    <button className="link" onClick={() => setConfirmRm(null)}>{s.removeNo}</button>
                  </span>
                ) : (
                  <button className="link" onClick={() => setConfirmRm(l.source.id)}>{s.removeSource}</button>
                )
              )}
            </p>
          </header>
          {l.error ? (
            <div className="notice notice-error skill-err" role="alert">
              <span>{l.error}</span> <button className="link" onClick={() => load(true)}>{s.refresh}</button>
            </div>
          ) : l.skills.length === 0 ? (
            <p className="muted skill-err">{s.none}</p>
          ) : (
            <ul className="skill-list">
              {l.skills.map((k) => {
                const key = `${l.source.id}|${k.name}`;
                return (
                  <li key={key} className="skill">
                    <div className="skill-line">
                      <span className="skill-name">{k.name}</span>
                      {k.installed && <span className="stamp stamp-ok">{s.installedTag}</span>}
                      <button className="link" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>{open === key ? s.close : s.details}</button>
                    </div>
                    <Desc official={l.source.official} name={k.name} text={k.description} />
                    {open === key && <Detail target={{ source: l.source.id, path: k.path, name: k.name, commit: l.commit }} folder={folder} engine={engine} onInstalled={changed} />}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
      </section>

      <section className="skills-sec" aria-labelledby="sk-add">
        <div className="section-head"><h2 id="sk-add">{s.addTitle}</h2></div>
        <p className="skills-text">{s.addNote}</p>
        <form
          className="skill-add"
          onSubmit={(e) => {
            e.preventDefault();
            if (spec.trim() && !addBusy) add();
          }}
        >
          <input className="input" value={spec} onChange={(e) => setSpec(e.target.value)} placeholder={s.addPlaceholder} aria-label={s.addTitle} disabled={addBusy} spellCheck={false} />
          <button className="btn" type="submit" disabled={!spec.trim() || addBusy}>{addBusy ? s.adding : s.addButton}</button>
        </form>
        {addErr && <p className="notice notice-error" role="alert">{addErr}</p>}
      </section>
    </div>
  );
}
