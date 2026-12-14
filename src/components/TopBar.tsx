import { Mark } from "./Mark";
import { Avatar } from "./Avatar";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ko } from "../i18n/ko";
import type { CliStatus, FolderInfo } from "../lib/types";
import { loadTheme, saveTheme, type Theme } from "../lib/theme";
import { IconChevron, IconFolder, IconMonitor, IconMoon, IconRefresh, IconSun } from "./Icons";

export type Tab = "home" | "rules" | "flows" | "skills" | "try";

function lampOf(c: CliStatus | undefined, loading: boolean): "" | "off" | "warn" {
  if (loading || !c || !c.installed) return "off";
  return c.login === "yes" ? "" : "warn";
}

function statusText(c: CliStatus | undefined, loading: boolean): string {
  if (loading || !c) return ko.clis.checking;
  if (!c.installed) return ko.clis.notInstalled;
  if (c.login === "no") return ko.clis.needLogin;
  if (c.login === "unknown") return ko.clis.loginUnknown;
  return ko.clis.ready;
}

/** 바깥을 누르거나 Esc 를 누르면 닫히는 작은 메뉴 */
function Popover({ label, trigger, children, align = "right", className = "bar-btn" }: { label: string; trigger: ReactNode; children: (close: () => void) => ReactNode; align?: "left" | "right"; className?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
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
  return (
    <div className="pop" ref={box}>
      <button type="button" className={className} aria-haspopup="true" aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)}>
        {trigger}
      </button>
      {open && <div className={`menu pop-menu pop-${align}`} role="group" aria-label={label}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

function CliLamp({ id, c, loading, onRecheck }: { id: "claude" | "codex"; c?: CliStatus; loading: boolean; onRecheck: () => void }) {
  const name = ko.clis.names[id];
  const v = c?.version?.match(/\d+\.\d+\.\d+/)?.[0];
  return (
    <Popover
      label={ko.clis.menuLabel(name)}
      trigger={
        <span className={`ai-lamp ${lampOf(c, loading)}`}>
          <Avatar engine={id} size="sm" />
          {name}
        </span>
      }
    >
      {() => (
        <div className="pop-body">
          <p className="pop-title">{name}</p>
          <p>{statusText(c, loading)}</p>
          {v && !loading && <p className="muted num">{ko.clis.version(v)}</p>}
          <button type="button" className="btn btn-sm" onClick={onRecheck} disabled={loading}>
            <IconRefresh className={loading ? "spin" : undefined} width={16} height={16} />
            {ko.clis.recheck}
          </button>
          <p className="pop-note muted">{ko.clis.geminiEnded}</p>
        </div>
      )}
    </Popover>
  );
}

const THEMES: Theme[] = ["system", "light", "dark"];

function ThemePicker() {
  const [theme, setTheme] = useState<Theme>(loadTheme);
  return (
    <Popover label={ko.theme.current(ko.theme[theme])} className="icon-btn" trigger={theme === "dark" ? <IconMoon /> : theme === "light" ? <IconSun /> : <IconMonitor />}>
      {(close) => (
        <div className="pop-body" role="radiogroup" aria-label={ko.theme.label}>
          {THEMES.map((t) => (
            <label key={t} className="radio">
              <input
                type="radio"
                name="theme"
                checked={theme === t}
                onChange={() => {
                  setTheme(t);
                  saveTheme(t);
                  close();
                }}
              />
              {ko.theme[t]}
            </label>
          ))}
        </div>
      )}
    </Popover>
  );
}

interface Props {
  tab: Tab;
  onTab: (t: Tab) => void;
  clis: CliStatus[] | null;
  onRecheck: () => void;
  folder: string | null;
  folderInfo: FolderInfo | null;
  onPickFolder: () => void;
}

export function TopBar({ tab, onTab, clis, onRecheck, folder, folderInfo, onPickFolder }: Props) {
  const name = folderInfo?.name ?? folder?.split(/[\\/]/).pop() ?? "";
  const missing = !!folder && !!folderInfo && !folderInfo.exists;
  return (
    <header className="topbar chrome">
      <h1 className="topbar-title"><Mark size={26} />{ko.appName}</h1>
      <div className="tabs" role="tablist" aria-label="화면 고르기">
        {(["home", "rules", "flows", "skills", "try"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className="tab" onClick={() => onTab(k)}>
            {ko.tabs[k]}
          </button>
        ))}
      </div>
      <div className="topbar-gap" />
      <div className="lamps" role="group" aria-label={ko.clis.heading}>
        {(["claude", "codex"] as const).map((id) => (
          <CliLamp key={id} id={id} c={clis?.find((x) => x.id === id)} loading={clis === null} onRecheck={onRecheck} />
        ))}
      </div>
      {folder ? (
        <Popover label={ko.folder.button(name)} className="btn btn-pill folder-btn" trigger={<><IconFolder width={16} height={16} /><span className="folder-name">{name}</span><IconChevron width={16} height={16} /></>}>
          {(close) => (
            <div className="pop-body">
              <p className="pop-title">{ko.folder.heading}</p>
              <p className="pop-path num">{folder}</p>
              <p className={missing ? "stamp stamp-fail" : folderInfo?.harness ? "stamp stamp-done" : "stamp stamp-idle"}>
                {missing ? ko.folder.stateMissing : folderInfo ? (folderInfo.harness ? ko.folder.harness(folderInfo.harnessVersion) : ko.folder.noHarnessShort) : ko.clis.checking}
              </p>
              <button type="button" className="btn btn-sm" onClick={() => { close(); onPickFolder(); }}>
                {ko.folder.change}
              </button>
            </div>
          )}
        </Popover>
      ) : (
        <button type="button" className="btn btn-pill btn-primary folder-btn" onClick={onPickFolder} aria-label={ko.folder.pickLong}>
          <IconFolder width={16} height={16} />
          <span className="folder-name">{ko.folder.pick}</span>
        </button>
      )}
      <ThemePicker />
    </header>
  );
}
