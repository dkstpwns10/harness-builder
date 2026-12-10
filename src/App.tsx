import { useCallback, useEffect, useRef, useState } from "react";
import { HarnessPanel } from "./components/HarnessPanel";
import { Ledger } from "./components/Ledger";
import { Sidebar } from "./components/Sidebar";
import { ko } from "./i18n/ko";
import { detectClis, harnessInstall, harnessRules, harnessStatus, harnessTrust, inspectFolder, onTurnEvent, pickFolder, sendMessage, stopTurn, turnChanges, undoTurn } from "./lib/bridge";
import { smokeConfig, smokeWatch } from "./lib/smoke";
import { applyEvent } from "./lib/turns";
import type { CliStatus, FolderInfo, HarnessStatus, RulesView, Turn } from "./lib/types";

const FOLDER_KEY = "hb.folder";

function loadFolder(): string | null {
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
  const [turns, setTurns] = useState<Turn[]>([]);
  const [tab, setTab] = useState<"ledger" | "harness">("ledger");
  const [hStatus, setHStatus] = useState<HarnessStatus | null>(null);
  const [hRules, setHRules] = useState<RulesView | null>(null);
  const folderRef = useRef<string | null>(folder);
  folderRef.current = folder;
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
    inspectFolder(dir).then(setFolderInfo, () => setFolderInfo({ exists: false, name: dir, harness: false, harnessVersion: null }));
  }, []);

  useEffect(() => {
    setFolderInfo(null);
    setHStatus(null);
    setHRules(null);
    if (folder) refreshHarness(folder);
  }, [folder, refreshHarness]);

  useEffect(() => {
    const p = onTurnEvent(({ turnId, event }) => {
      const id = turnId === "*" ? active.current : turnId;
      if (event.kind === "session" || event.kind === "done") session.current = event.sessionId || session.current;
      if (event.kind === "done" || event.kind === "error") active.current = null;
      setTurns((ts) => ts.map((t) => (t.id === id ? applyEvent(t, event) : t)));
      // 턴이 끝나면 하네스로 턴 전후를 비교한다 (어떤 방법으로 바뀐 파일이든)
      if (event.kind === "done" || event.kind === "error") {
        setTurns((ts) => {
          const t = ts.find((x) => x.id === id);
          const dir = folderRef.current;
          if (t?.since && dir) {
            turnChanges(dir, t.since).then(
              (changes) => setTurns((cur) => cur.map((x) => (x.id === t.id ? { ...x, changes } : x))),
              () => {},
            );
          }
          return ts;
        });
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
        const changes = Array.from(document.querySelectorAll(".change")).map((e) => e.textContent);
        const btn = document.querySelector<HTMLButtonElement>(".undo-btn");
        btn?.click();
        await new Promise((r) => setTimeout(r, 2500));
        return { changes, undoButton: !!btn, undone: document.querySelector(".undone")?.textContent ?? null };
      };
      onTurnEvent(smokeWatch(Date.now(), clis, after));
      send(c.prompt);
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
    }
    setFolder(dir);
  };

  const claude = clis?.find((c) => c.id === "claude");
  const blocked = !folder
    ? ko.composer.needFolder
    : folderInfo && !folderInfo.exists
      ? ko.folder.missing
      : clis && (!claude?.installed || claude.login === "no")
        ? ko.composer.needClaude
        : null;

  const send = async (prompt: string) => {
    if (!folder) return;
    const id = crypto.randomUUID();
    active.current = id;
    setTurns((ts) => [...ts, { id, prompt, startedAt: Date.now(), status: "running", blocks: [] }]);
    try {
      const since = await sendMessage(id, folder, prompt, session.current);
      setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, since } : t)));
    } catch (err) {
      active.current = null;
      setTurns((ts) => ts.map((t) => (t.id === id ? applyEvent(t, { kind: "error", message: String(err) }) : t)));
    }
  };

  return (
    <div className="app">
      <Sidebar clis={clis} onRecheck={recheck} folder={folder} folderInfo={folderInfo} onPickFolder={choose} />
      <Ledger
        tab={tab}
        onTab={setTab}
        panel={
          <HarnessPanel
            status={hStatus}
            rules={hRules}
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
          />
        }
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
        onStop={() => stopTurn()}
        onNewPage={() => {
          setTurns([]);
          session.current = null;
        }}
      />
    </div>
  );
}
