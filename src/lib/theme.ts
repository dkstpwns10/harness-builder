export type Theme = "system" | "light" | "dark";
const KEY = "hb.theme";

export function loadTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

/** html[data-theme] 에 반영한다. system 이면 속성을 지워 컴퓨터 설정을 따른다 */
export function applyTheme(t: Theme): void {
  const el = document.documentElement;
  if (t === "system") el.removeAttribute("data-theme");
  else el.setAttribute("data-theme", t);
}

export function saveTheme(t: Theme): void {
  try {
    if (t === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, t);
  } catch {
    /* 저장이 안 돼도 이번 실행에서는 쓴다 */
  }
  applyTheme(t);
}
