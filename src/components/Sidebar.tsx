import { ko } from "../i18n/ko";
import type { CliStatus, Engine, FolderInfo } from "../lib/types";
import { IconFolder, IconRefresh } from "./Icons";

type Mark = "ready" | "check" | "none";

/** 긴 경로는 앞을 줄인다 (폴더 이름 쪽이 중요하다) */
function tailPath(p: string, max = 34): string {
  return p.length <= max ? p : `…${p.slice(p.length - max + 1)}`;
}

function markOf(c: CliStatus): Mark {
  if (!c.installed) return "none";
  return c.login === "yes" ? "ready" : "check";
}

function statusText(c: CliStatus): string {
  if (!c.installed) return ko.clis.notInstalled;
  if (c.login === "no") return ko.clis.needLogin;
  if (c.login === "unknown") return ko.clis.loginUnknown;
  const v = c.version?.match(/\d+\.\d+\.\d+/)?.[0];
  return v ? `${ko.clis.ready} · ${v}` : ko.clis.ready;
}

/** 상태는 고정된 칸의 표시: 찬 원 = 준비됨, 빈 원 = 확인 필요, 사선 = 없음 (색만으로 전하지 않는다) */
function MarkCell({ mark }: { mark: Mark }) {
  return (
    <svg className={`mark mark-${mark}`} width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      {mark === "ready" && <circle cx="7" cy="7" r="5.5" />}
      {mark === "check" && <circle cx="7" cy="7" r="4.8" fill="none" strokeWidth="1.6" />}
      {mark === "none" && <path d="M3 11 11 3" strokeWidth="1.6" strokeLinecap="round" />}
    </svg>
  );
}

interface Props {
  engine: Engine;
  engineNote: string | null;
  onEngine: (e: Engine) => void;
  clis: CliStatus[] | null;
  onRecheck: () => void;
  folder: string | null;
  folderInfo: FolderInfo | null;
  onPickFolder: () => void;
}

export function Sidebar({ engine, engineNote, onEngine, clis, onRecheck, folder, folderInfo, onPickFolder }: Props) {
  return (
    <aside className="cover" aria-label="연결 상태와 작업 폴더">
      <h1 className="cover-title">{ko.appName}</h1>

      <section className="cover-section" aria-labelledby="clis-h">
        <div className="cover-row-head">
          <h2 id="clis-h">{ko.clis.heading}</h2>
          <button className="icon-btn" onClick={onRecheck} disabled={clis === null} aria-label={ko.clis.recheck} title={ko.clis.recheck}>
            <IconRefresh className={clis === null ? "spin" : undefined} />
          </button>
        </div>
        <ul className="cli-list">
          {(clis?.filter((c) => c.id !== "gemini") ?? (["claude", "codex"] as const).map((id) => ({ id, installed: false, path: null, version: null, login: "unknown" as const }))).map((c) => (
            <li key={c.id} className="cli-row">
              {clis === null ? <span className="mark-pending" aria-hidden /> : <MarkCell mark={markOf(c)} />}
              <span className="cli-name">{ko.clis.names[c.id]}</span>
              <span className="cli-status">{clis === null ? ko.clis.checking : statusText(c)}</span>
            </li>
          ))}
        </ul>
      </section>

      <fieldset className="cover-section engine" disabled={clis === null}>
        <legend>{ko.clis.engineHeading}</legend>
        {(["claude", "codex"] as const).map((id) => {
          const c = clis?.find((x) => x.id === id);
          const usable = !!c?.installed && c.login !== "no";
          return (
            <label key={id} className={`engine-opt ${engine === id ? "is-on" : ""} ${usable ? "" : "is-off"}`}>
              <input type="radio" name="engine" value={id} checked={engine === id} disabled={!usable} onChange={() => onEngine(id as Engine)} />
              <span className="engine-dot" aria-hidden />
              <span className="engine-name">{ko.clis.names[id]}</span>
              {!usable && <span className="engine-sub">{ko.clis.engineUnavailable}</span>}
            </label>
          );
        })}
        <p className="engine-sub gemini-note">{ko.clis.geminiEnded}</p>
        {engineNote && <p className="engine-note" role="status">{engineNote}</p>}
      </fieldset>

      <section className="cover-section" aria-labelledby="folder-h">
        <h2 id="folder-h">{ko.folder.heading}</h2>
        {folder ? (
          <div className="folder">
            <p className="folder-name">{folderInfo?.name ?? folder.split(/[\\/]/).pop()}</p>
            <p className="folder-path" title={folder}>{tailPath(folder)}</p>
            {folderInfo && !folderInfo.exists ? (
              <p className="folder-note warn">{ko.folder.missing}</p>
            ) : folderInfo ? (
              <p className="folder-note">
                <MarkCell mark={folderInfo.harness ? "ready" : "check"} />
                {folderInfo.harness ? ko.folder.harness(folderInfo.harnessVersion) : ko.folder.noHarness}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="folder-empty">{ko.folder.none}</p>
        )}
        <button className="cover-btn" onClick={onPickFolder}>
          <IconFolder />
          {folder ? ko.folder.change : ko.folder.pick}
        </button>
      </section>

      <p className="cover-foot">0.3.0 · M2</p>
    </aside>
  );
}
