// 하네스 마크: 서로 걸린 두 고리 — 주황 = Claude Code, 청록 = Codex.
// 위쪽 교차점은 청록이, 아래쪽 교차점은 주황이 위로 지나가 서로 걸려 보인다.
export function Mark({ size = 24, title }: { size?: number; title?: string }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 32 32" role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <circle cx="21" cy="16" r="7" fill="none" stroke="var(--color-ai2)" strokeWidth="3.4" />
      <circle cx="11" cy="16" r="7" fill="none" stroke="var(--color-ai1)" strokeWidth="3.4" />
      <path d="M14.66 13.04 A7 7 0 0 1 18.04 9.66" fill="none" stroke="var(--color-bar)" strokeWidth="5.6" />
      <path d="M14.66 13.04 A7 7 0 0 1 18.04 9.66" fill="none" stroke="var(--color-ai2)" strokeWidth="3.4" />
    </svg>
  );
}
