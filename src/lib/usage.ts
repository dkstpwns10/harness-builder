import type { Engine, Usage } from "./types";

// 5시간 한도의 1%를 달러로 어림한 값 (2026-12 실측: 스킬 작성기 4턴 ≈ 1.7달러 ≈ 14%).
// 요금제마다 다르니 정확한 값이 아니라 "얼마나 무거운 일이었는지" 감을 주는 용도다.
const USD_PER_PERCENT = 0.12;
// Codex는 비용을 알려 주지 않아 토큰으로 어림한다 (100만 토큰당 달러: 입력, 캐시 입력, 출력)
const CODEX_RATE = { input: 1.25, cached: 0.125, output: 10 };

export function usageUsd(u: Usage, engine: Engine): number {
  if (u.costUsd != null) return u.costUsd;
  if (engine !== "codex") return 0;
  return (u.input * CODEX_RATE.input + u.cacheRead * CODEX_RATE.cached + u.output * CODEX_RATE.output) / 1_000_000;
}

/** 5시간 한도 대비 어림 % */
export function usagePercent(u: Usage, engine: Engine): number {
  return usageUsd(u, engine) / USD_PER_PERCENT;
}

export function formatPercent(p: number): string {
  if (p <= 0) return "";
  if (p < 0.1) return "0.1% 미만";
  return `약 ${p < 10 ? p.toFixed(1) : Math.round(p)}%`;
}
