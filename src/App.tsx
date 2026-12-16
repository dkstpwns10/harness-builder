import { useCallback, useEffect, useRef, useState } from "react";
import { FlowsPanel } from "./components/FlowsPanel";
import { HomePanel } from "./components/HomePanel";
import { RulesPanel } from "./components/RulesPanel";
import { Orders } from "./components/Orders";
import { SkillsPanel } from "./components/SkillsPanel";
import { TopBar, type Tab } from "./components/TopBar";
import { ko } from "./i18n/ko";
import { entryOf, loadHistory, seedHistory, upsertHistory, type HistoryEntry } from "./lib/history";
import {
  detectClis,
  packList,
  packSet,
  flowCheck,
  flowList,
  textKeep,
  harnessCheck,
  textSync,
  harnessGenerate,
  harnessInstall,
  harnessRules,
  harnessStatus,
  harnessTrust,
  inspectFolder,
  onTurnEvent,
  pickFolder,
  ruleRead,
  ruleToggle,
  ruleWrite,
  sendMessage,
  answerApproval,
  skillsInstalled,
  stopTurn,
  turnChanges,
  undoTurn,
} from "./lib/bridge";
import { smokeConfig, smokeWatch } from "./lib/smoke";
import { applyEvent } from "./lib/turns";
import { approvalKey, loadPerm, savePerm, type PermLevel } from "./lib/permission";
import { formatPercent, usagePercent } from "./lib/usage";
import type { CliStatus, FlowList, Engine, FolderInfo, HarnessStatus, InstalledSkill, PackList, RulesView, SkillResult, StartResult, Turn } from "./lib/types";

const FOLDER_KEY = "hb.folder";
const ENGINE_KEY = "hb.engine";

function loadEngine(): Engine {
  try {
    return localStorage.getItem(ENGINE_KEY) === "codex" ? "codex" : "claude";
  } catch {
    return "claude";
  }
}

function loadFolder(): string | null {
  // 개발·검증용(브라우저 mock에서만): ?folder=<경로> 로 폴더를 고른 상태에서 시작
  if (!("__TAURI_INTERNALS__" in window)) {
    const f = new URLSearchParams(window.location.search).get("folder");
    if (f) return f;
  }
  try {
    return localStorage.getItem(FOLDER_KEY);
  } catch {
    return null;
  }
}

export default function App() {
  const [clis, setClis] = useState<CliStatus[] | null>(null);
  const [folder, setFolder] = useState<string | null>(loadFolder);
  const [folderInfo, setFolderInfo] = useState<FolderInfo | null>(null);
  const [engine, setEngine] = useState<Engine>(loadEngine);
  const [engineNote, setEngineNote] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [permTick, setPermTick] = useState(0);
  // "이번 대화 동안 허용": 같은 도구 + 같은 대상. 메모리에만 두고 새 대화·폴더·AI를 바꾸면 비운다
  const sessionAllow = useRef(new Set<string>());
  // 개발·검증용: 주소의 ?tab=home|rules|flows|skills|try 로 첫 탭을 고른다
  const [tab, setTab] = useState<Tab>(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    return t === "rules" || t === "flows" || t === "skills" || t === "try" ? t : "home";
  });
  const [skills, setSkills] = useState<InstalledSkill[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const saved = useRef(new Map<string, string>());
  const [hStatus, setHStatus] = useState<HarnessStatus | null>(null);
  const [hRules, setHRules] = useState<RulesView | null>(null);
  const [hPacks, setHPacks] = useState<PackList | null>(null);
  const [hFlows, setHFlows] = useState<FlowList | null>(null);
  const folderRef = useRef<string | null>(folder);
  folderRef.current = folder;
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const turnsRef = useRef<Turn[]>([]);
  turnsRef.current = turns;
  // 마지막 규칙 반영 작업 (자동 점검이 끝까지 기다린다)
  const ruleSync = useRef<Promise<{ ok: boolean; rules: number; text: string }> | null>(null);
  const session = useRef<string | null>(null);
  const active = useRef<string | null>(null);

  const recheck = useCallback(() => {
    setClis(null);
    detectClis().then(setClis, () => setClis([]));
  }, []);

  useEffect(recheck, [recheck]);

  const refreshHarness = useCallback(async (dir: string) => {
    const s = await harnessStatus(dir).catch(() => null);
    setHStatus(s);
    setHRules(s?.installed ? await harnessRules(dir).catch(() => null) : null);
    setHFlows(s?.installed ? await flowList(dir).catch(() => null) : null);
    setHPacks(s?.installed ? await packList(dir).catch(() => null) : null);
    inspectFolder(dir).then(setFolderInfo, () => setFolderInfo({ exists: false, name: dir, harness: false, harnessVersion: null }));
  }, []);

  // 설치된 스킬: 폴더·설치 상태가 바뀔 때, 스킬 탭에서 돌아올 때 다시 읽는다
  const installed = !!hStatus?.installed;
  useEffect(() => {
    if (!folder || !installed || tab === "skills") return;
    let live = true;
    skillsInstalled(folder).then((l) => live && setSkills(l), () => live && setSkills([]));
    return () => {
      live = false;
    };
  }, [folder, installed, tab]);
  useEffect(() => {
    if (!installed) setSkills([]);
  }, [installed]);
  // 건너뛴 선택 단계(흐름·스킬)는 폴더마다 기억한다
  useEffect(() => {
    try {
      setSkipped(JSON.parse(localStorage.getItem(`hb.skip.${folder}`) ?? "[]"));
    } catch {
      setSkipped([]);
    }
  }, [folder]);

  useEffect(() => {
    setFolderInfo(null);
    setHStatus(null);
    setHRules(null);
    setHFlows(null);
    if (folder) {
      refreshHarness(folder);
      syncText(folder); // 문서 텍스트 층: AI가 원본 대신 읽을 글을 미리 (바뀐 것만)
    }
  }, [folder, refreshHarness]);

  useEffect(() => {
    const p = onTurnEvent(({ turnId, event }) => {
      const id = turnId === "*" ? active.current : turnId;
      if (event.kind === "session" || event.kind === "done") session.current = event.sessionId || session.current;
      if (event.kind === "done" || event.kind === "error") active.current = null;
      setTurns((ts) => ts.map((t) => (t.id === id ? applyEvent(t, event) : t)));
      if (event.kind === "approval" && sessionAllow.current.has(approvalKey(event.toolName, event.summary))) {
        void answerApproval(event.requestId, true);
        setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, blocks: t.blocks.map((b) => (b.type === "approval" && b.requestId === event.requestId ? { ...b, state: "always" as const } : b)) } : t)));
      }
      // 턴이 끝나면 하네스로 턴 전후를 비교한다 (어떤 방법으로 바뀐 파일이든)
      if (event.kind === "done" || event.kind === "error") {
        const t = turnsRef.current.find((x) => x.id === id);
        const dir = folderRef.current;
        // 답에서 새로 생기거나 바뀐 문서도 텍스트로 (다음 답이 원본 대신 읽게)
        if (dir) syncText(dir);
        // 흐름 폴더는 사용자 작업 폴더에 있어서, 어떤 답이든 끝나면 단계 상태를 새로 읽는다
        if (dir)
          flowList(dir).then(
            (l) => folderRef.current === dir && setHFlows(l),
            () => {},
          );
        if (t?.since && dir) {
          const sync = turnChanges(dir, t.since)
            .then(async (changes) => {
              setTurns((cur) => cur.map((x) => (x.id === t.id ? { ...x, changes } : x)));
              // 결과물 점검 (합계·날짜 등, 코드로 — AI 사용량 0)
              if (changes.some((c) => c.change !== "deleted"))
                harnessCheck(dir, t.since!).then(
                  (check) => check && check.files.length > 0 && setTurns((cur) => cur.map((x) => (x.id === t.id ? { ...x, check } : x))),
                  () => {},
                );
              // 고쳐진 문서의 처음 파일은 묻지 않고 _보관/처음/ 에 (지우기는 답 카드에서 한 번에)
              if (changes.some((c) => c.change === "modified"))
                textKeep(dir, t.since!).then(
                  (kept) => kept.length && setTurns((cur) => cur.map((x) => (x.id === t.id ? { ...x, kept } : x))),
                  () => {},
                );
              // 이 답에서 프로젝트 규칙이 바뀌었으면 하네스에 반영하고 규칙 화면을 새로 읽는다
              if (!changes.some((c) => c.path.replace(/\\/g, "/").replace(/^\.\//, "").startsWith(".harness/project/"))) return null;
              let ok = true;
              let text = "";
              try {
                await harnessGenerate(dir);
              } catch (e) {
                ok = false;
                text = String(e).trim().split("\n").filter(Boolean).pop() ?? "";
              }
              const view = await harnessRules(dir).catch(() => null);
              if (view) setHRules(view);
              const rules = view?.items.filter((r) => r.source.startsWith("project ·") && !r.off).length ?? 0;
              const note = { ok, text: ok ? ko.interview.synced(rules) : ko.interview.syncFailed(text) };
              setTurns((cur) => cur.map((x) => (x.id === t.id ? { ...x, rulesNote: note } : x)));
              return { ok, rules, text: note.text };
            })
            .catch(() => null);
          ruleSync.current = sync.then((r) => r ?? { ok: false, rules: 0, text: "" });
        }
      }
    });
    return () => {
      p.then((un) => un());
    };
  }, []);

  // 자동 점검 모드 (실제 앱 + 환경 변수일 때만)
  const smoke = useRef<import("./lib/smoke").Smoke | null>(null);
  useEffect(() => {
    smokeConfig().then((c) => {
      if (c) {
        smoke.current = c;
        setEngine(c.engine);
        setFolder(c.dir);
      }
    });
  }, []);
  useEffect(() => {
    const c = smoke.current;
    if (!c || !clis || folder !== c.dir || turns.length > 0) return;
    smoke.current = null;
    (async () => {
      if (c.install) {
        await harnessInstall(c.dir, c.install === "dev");
        await refreshHarness(c.dir);
      }
      // 끝난 뒤: 결산에 잡힌 변경(턴 전후 비교)과 '이번 답 되돌리기' 결과까지 보고한다
      const after = async () => {
        if (!c.install) return {};
        await new Promise((r) => setTimeout(r, 1500));
        if (c.interview) {
          // 인터뷰 점검: 규칙 반영 결과를 보고한다 (되돌리지 않는다 — 만든 규칙이 남아 있어야 한다)
          const r = await ruleSync.current;
          const changes = Array.from(document.querySelectorAll(".change")).map((e) => e.textContent);
          return { changes, rulesCount: r?.rules ?? 0, generateOk: r?.ok ?? null, rulesNote: r?.text ?? null };
        }
        const changes = Array.from(document.querySelectorAll(".change")).map((e) => e.textContent);
        const btn = document.querySelector<HTMLButtonElement>(".undo-btn");
        btn?.click();
        await new Promise((r) => setTimeout(r, 2500));
        return { changes, undoButton: !!btn, undone: document.querySelector(".undone")?.textContent ?? null };
      };
      onTurnEvent(smokeWatch(Date.now(), clis, after));
      setTab("try"); // 규칙 만들기 버튼과 같은 경로: 써 보기 화면에서 답을 본다
      send(c.interview ? `${ko.interview.start}\n\n${c.prompt}` : c.prompt, c.engine);
    })();
  });

  const choose = async () => {
    const dir = await pickFolder();
    if (!dir) return;
    try {
      localStorage.setItem(FOLDER_KEY, dir);
    } catch {
      /* 저장이 안 돼도 이번 실행에서는 쓴다 */
    }
    if (dir !== folder) {
      setTurns([]);
      session.current = null;
      sessionAllow.current.clear();
    }
    setFolder(dir);
  };

  const claude = clis?.find((c) => c.id === engine);
  const blocked = !folder
    ? ko.composer.needFolder
    : folderInfo && !folderInfo.exists
      ? ko.folder.missing
      : clis && (!claude?.installed || claude.login === "no")
        ? engine === "codex"
          ? ko.composer.needCodex
          : engine === "gemini"
            ? ko.composer.needGemini
            : ko.composer.needClaude
        : null;

  // 폴더를 열면 그 폴더의 끝낸 일 기록을 읽는다
  useEffect(() => {
    seedHistory(folder);
    setHistory(loadHistory(folder));
    saved.current.clear();
  }, [folder]);

  // 턴이 끝나면(그리고 바뀐 파일이 채워지면) 기록에 저장한다
  useEffect(() => {
    if (!folder) return;
    for (const t of turns) {
      const e = entryOf(t, folder);
      if (!e) continue;
      const sig = `${e.status}|${e.files.length}|${e.answer.length}|${e.seconds}`;
      if (saved.current.get(e.id) === sig) continue;
      saved.current.set(e.id, sig);
      setHistory(upsertHistory(folder, e));
    }
  }, [turns, folder]);

  const send = async (prompt: string, useEngine: Engine = engine) => {
    if (!folder) return;
    const id = crypto.randomUUID();
    active.current = id;
    setTurns((ts) => [...ts, { id, prompt, startedAt: Date.now(), status: "running", blocks: [], engine: useEngine }]);
    setEngineNote(null);
    try {
      const since = await sendMessage(id, folder, prompt, session.current, useEngine, loadPerm(folder, useEngine));
      setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, since } : t)));
    } catch (err) {
      active.current = null;
      setTurns((ts) => ts.map((t) => (t.id === id ? applyEvent(t, { kind: "error", message: String(err) }) : t)));
    }
  };

  void permTick; // 권한 수준을 바꾸면 다시 읽는다
  const perm = loadPerm(folder, engine);
  const decide = (turnId: string, requestId: string, decision: "allow" | "always" | "deny", reason = "") => {
    const t = turnsRef.current.find((x) => x.id === turnId);
    const a = t?.blocks.find((b) => b.type === "approval" && b.requestId === requestId);
    if (!a || a.type !== "approval" || a.state !== "pending") return;
    if (decision === "always") sessionAllow.current.add(approvalKey(a.toolName, a.summary));
    void answerApproval(requestId, decision !== "deny", reason);
    const state = decision === "allow" ? "allowed" : decision === "always" ? "always" : "denied";
    setTurns((ts) => ts.map((x) => (x.id === turnId ? { ...x, blocks: x.blocks.map((b) => (b.type === "approval" && b.requestId === requestId ? { ...b, state, reason } : b)) } : x)));
  };
  // 멈추기: 답을 기다리던 승인은 거절로 처리한 뒤 멈춘다
  const stop = () => {
    for (const t of turnsRef.current) for (const b of t.blocks) if (b.type === "approval" && b.state === "pending") decide(t.id, b.requestId, "deny", "사용자가 멈췄어요.");
    void stopTurn();
  };

  const interviewBlocked = blocked ?? (turns.some((t) => t.status === "running") ? ko.interview.busy : null);
  // AI에게 보내는 버튼은 보낸 뒤 써 보기로 넘어가 답을 보여 준다
  const sendTry = (text: string) => {
    setTab("try");
    send(text);
  };
  const enableDev = async () => {
    if (!folder) return;
    await packSet(folder, "dev", true);
    await refreshHarness(folder);
  };
  const hasMyRules = !!hRules?.items.some((r) => r.source.startsWith("project ·"));
  // 내 규칙이 없으면 규칙 화면의 "첫 규칙 만들기"로 (AI 한 번), 있으면 대화로 다듬기
  const startInterview = () => (hasMyRules ? sendTry(ko.interview.start) : setTab("rules"));
  const [startNote, setStartNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [skillNote, setSkillNote] = useState<{ ok: boolean; text: string; extra?: string } | null>(null);
  useEffect(() => {
    setStartNote(null);
    setSkillNote(null);
  }, [folder]);
  // 스킬 만들기에 미리 채울 한 문장: 첫 규칙 만들기에서 적은 일
  const startPrefix = ko.start.historyPrompt("");
  const skillSeed = history.find((e) => e.id.startsWith("start-"))?.prompt.replace(startPrefix, "") ?? "";
  /** 문서 텍스트 층을 맞추고, AI가 열어 본 스캔 문서의 흐린 쪽을 싼 모델로 옮겨 적는다 (옮겼으면 맡긴 일에 사용량과 함께 남긴다) */
  const syncText = useCallback((dir: string) => {
    const at = Date.now();
    const eng = engineRef.current;
    textSync(dir, eng).then(
      (r) => {
        if (!r?.filled.pages) return;
        const pct = r.filled.usage ? usagePercent(r.filled.usage, eng) : undefined;
        const text = `${ko.textFill.done(r.filled.pages)}${pct ? ` (${ko.usage.label} ${formatPercent(pct)})` : ""}`;
        setHistory(
          upsertHistory(dir, {
            id: `textfill-${at}`,
            prompt: ko.textFill.historyPrompt,
            engine: eng,
            startedAt: at,
            seconds: Math.max(1, Math.round((Date.now() - at) / 1000)),
            status: "done",
            files: [],
            answer: text,
            usagePct: pct,
          }),
        );
      },
      () => {},
    );
  }, []);
  const onSkillDone = async (r: SkillResult, sentence: string, at: number) => {
    const dir = folder;
    if (!dir) return;
    const pct = r.usage ? usagePercent(r.usage, engine) : undefined;
    const text = r.syncError ? ko.newSkill.syncFailed(r.syncError) : `${ko.newSkill.done(r.title || r.name, r.example, r.sources)}${pct ? ` (${ko.usage.label} ${formatPercent(pct)})` : ""}`;
    setSkillNote({ ok: !r.syncError, text, extra: r.unverified.length ? ko.newSkill.unverified(r.unverified) : undefined });
    setHistory(
      upsertHistory(dir, {
        id: `skill-${at}`,
        prompt: ko.newSkill.historyPrompt(sentence),
        engine,
        startedAt: at,
        seconds: Math.max(1, Math.round((Date.now() - at) / 1000)),
        status: "done",
        files: [{ path: `.harness/project/skills/${r.name}/SKILL.md`, kind: "created" as const }],
        answer: text,
        usagePct: pct,
      }),
    );
    await refreshHarness(dir);
  };
  const onStartDone = async (r: StartResult, sentence: string, at: number) => {
    const dir = folder;
    if (!dir) return;
    const pct = r.usage ? usagePercent(r.usage, engine) : undefined;
    const text = r.syncError ? ko.start.syncFailed(r.syncError) : `${ko.start.done(r.rules.length, r.guesses)}${pct ? ` (${ko.usage.label} ${formatPercent(pct)})` : ""}`;
    setStartNote({ ok: !r.syncError, text });
    setHistory(
      upsertHistory(dir, {
        id: `start-${at}`,
        prompt: ko.start.historyPrompt(sentence),
        engine,
        startedAt: at,
        seconds: Math.max(1, Math.round((Date.now() - at) / 1000)),
        status: "done",
        files: r.rules.map((f) => ({ path: `.harness/project/rules/${f}`, kind: "created" as const })),
        answer: text,
        usagePct: pct,
      }),
    );
    await refreshHarness(dir);
  };

  return (
    <div className="app">
      <TopBar tab={tab} onTab={setTab} clis={clis} onRecheck={recheck} folder={folder} folderInfo={folderInfo} onPickFolder={choose} />
      <main className="tab-body" aria-label={ko.tabs[tab]}>
        {tab === "try" ? (
          <Orders
            history={history}
            flows={hFlows}
            onGoHarness={() => setTab("home")}
            engine={engine}
            engineNote={engineNote}
            onEngine={(e) => {
              if (e === engine) return;
              try {
                localStorage.setItem(ENGINE_KEY, e);
              } catch {
                /* 저장이 안 돼도 이번 실행에서는 쓴다 */
              }
              // 다른 AI는 이전 대화를 이어받지 못하므로 새 대화로 시작한다
              setEngine(e);
              setTurns([]);
              session.current = null;
              sessionAllow.current.clear();
              setEngineNote(ko.clis.engineSwitched(ko.clis.names[e]));
            }}
            clis={clis}
            onUndo={async (id) => {
              const t = turns.find((x) => x.id === id);
              if (!folder || !t?.since) return;
              setTurns((ts) => ts.map((x) => (x.id === id ? { ...x, undone: ko.undo.working } : x)));
              try {
                await undoTurn(folder, t.since);
                setTurns((ts) => ts.map((x) => (x.id === id ? { ...x, undone: ko.undo.done(t.changes?.length ?? 0) } : x)));
              } catch (e) {
                setTurns((ts) => ts.map((x) => (x.id === id ? { ...x, undone: `${ko.undo.failed} — ${e}` } : x)));
              }
            }}
            turns={turns}
            folder={folder}
            blocked={blocked}
            running={turns.some((t) => t.status === "running")}
            onSend={send}
            onStop={stop}
            perm={perm}
            onPerm={(l: PermLevel) => {
              if (!folder) return;
              savePerm(folder, engine, l);
              setPermTick((n) => n + 1);
            }}
            onDecide={decide}
            onNewPage={() => {
              setTurns([]);
              session.current = null;
              sessionAllow.current.clear();
            }}
          />
        ) : (
          <div className="tab-scroll">
            {tab === "skills" ? (
              <SkillsPanel
                folder={folder}
                harnessInstalled={!!hStatus?.installed}
                engine={engine}
                seed={skillSeed}
                blocked={interviewBlocked}
                onSkillDone={onSkillDone}
                skillNote={skillNote}
                onChanged={async () => {
                  if (folder) await refreshHarness(folder);
                }}
              />
            ) : tab === "rules" ? (
              <RulesPanel
                status={hStatus}
                rules={hRules}
                packs={hPacks}
                onPackDev={enableDev}
                interviewBlocked={interviewBlocked}
                onInterview={startInterview}
                onTest={() => sendTry(ko.interview.test)}
                folder={folder}
                engine={engine}
                onStartDone={onStartDone}
                startNote={startNote}
                onGoSkills={() => setTab("skills")}
                onReadRule={(name) => ruleRead(folder ?? "", name)}
                onSaveRule={async (name, body) => {
                  if (!folder) return;
                  try {
                    await ruleWrite(folder, name, body);
                  } finally {
                    await refreshHarness(folder);
                  }
                }}
                onToggleRule={async (name, on) => {
                  if (!folder) return;
                  try {
                    await ruleToggle(folder, name, on);
                  } finally {
                    await refreshHarness(folder);
                  }
                }}
              />
            ) : tab === "flows" ? (
              <FlowsPanel flows={hFlows} interviewBlocked={interviewBlocked} onFlowSend={sendTry} onFlowCheck={() => flowCheck(folder ?? "")} />
            ) : (
              <HomePanel
                folder={folder}
                folderName={folderInfo?.name ?? folder?.split(/[\\/]/).filter(Boolean).pop() ?? ""}
                status={hStatus}
                rules={hRules}
                packs={hPacks}
                onPackDev={enableDev}
                flows={hFlows}
                skills={skills}
                clis={clis}
                history={history}
                running={turns.some((t) => t.status === "running")}
                skipped={skipped}
                interviewBlocked={interviewBlocked}
                onSkip={(k) => {
                  const next = [...skipped, k];
                  setSkipped(next);
                  try {
                    localStorage.setItem(`hb.skip.${folder}`, JSON.stringify(next));
                  } catch {
                    /* 저장이 안 돼도 이번 실행에서는 쓴다 */
                  }
                }}
                onPickFolder={choose}
                onInstall={async (dev) => {
                  if (!folder) return;
                  await harnessInstall(folder, dev);
                  await refreshHarness(folder);
                }}
                onTrust={async () => {
                  if (!folder) return;
                  await harnessTrust(folder);
                  await refreshHarness(folder);
                }}
                onInterview={startInterview}
                onSend={sendTry}
                onGo={setTab}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
