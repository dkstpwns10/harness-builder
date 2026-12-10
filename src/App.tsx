import { useCallback, useEffect, useRef, useState } from "react";
import { Ledger } from "./components/Ledger";
import { Sidebar } from "./components/Sidebar";
import { ko } from "./i18n/ko";
import { detectClis, inspectFolder, onTurnEvent, pickFolder, sendMessage, stopTurn } from "./lib/bridge";
import { smokeConfig, smokeWatch } from "./lib/smoke";
import { applyEvent } from "./lib/turns";
import type { CliStatus, FolderInfo, Turn } from "./lib/types";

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
  const session = useRef<string | null>(null);
  const active = useRef<string | null>(null);

  const recheck = useCallback(() => {
    setClis(null);
    detectClis().then(setClis, () => setClis([]));
  }, []);

  useEffect(recheck, [recheck]);

  useEffect(() => {
    setFolderInfo(null);
    if (folder) inspectFolder(folder).then(setFolderInfo, () => setFolderInfo({ exists: false, name: folder, harness: false, harnessVersion: null }));
  }, [folder]);

  useEffect(() => {
    const p = onTurnEvent(({ turnId, event }) => {
      const id = turnId === "*" ? active.current : turnId;
      if (event.kind === "session" || event.kind === "done") session.current = event.sessionId || session.current;
      if (event.kind === "done" || event.kind === "error") active.current = null;
      setTurns((ts) => ts.map((t) => (t.id === id ? applyEvent(t, event) : t)));
    });
    return () => {
      p.then((un) => un());
    };
  }, []);

  // 자동 점검 모드 (실제 앱 + 환경 변수일 때만)
  const smoke = useRef<{ dir: string; prompt: string } | null>(null);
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
    const watch = smokeWatch(Date.now(), clis);
    onTurnEvent(watch);
    send(c.prompt);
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
      await sendMessage(id, folder, prompt, session.current);
    } catch (err) {
      active.current = null;
      setTurns((ts) => ts.map((t) => (t.id === id ? applyEvent(t, { kind: "error", message: String(err) }) : t)));
    }
  };

  return (
    <div className="app">
      <Sidebar clis={clis} onRecheck={recheck} folder={folder} folderInfo={folderInfo} onPickFolder={choose} />
      <Ledger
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
