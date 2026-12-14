import { useState } from "react";
import type { ChoiceBlock } from "../lib/choices";

export type Picked = Record<number, string[]>;

interface Props {
  blocks: ChoiceBlock[];
  pending: boolean;
  /** 이미 보낸 답(있으면 잠김) */
  picked?: Picked;
  /** 맨 마지막 답의 카드만 누를 수 있다 */
  latest: boolean;
  /** 일하는 중이거나 막힘 */
  disabled: boolean;
  onSubmit: (text: string, picked: Picked) => void;
  onOther: (question: string) => void;
}

export function Choices({ blocks, pending, picked, latest, disabled, onSubmit, onOther }: Props) {
  const [sel, setSel] = useState<Picked>({});
  const locked = !!picked;
  const inert = locked || !latest || disabled;
  const shown = picked ?? sel;
  const single = blocks.length === 1 && !blocks[0].multi;

  const toggle = (bi: number, label: string) => {
    if (inert) return;
    if (single) {
      onSubmit(label, { 0: [label] });
      return;
    }
    setSel((s) => {
      const cur = s[bi] ?? [];
      const next = blocks[bi].multi ? (cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label]) : [label];
      return { ...s, [bi]: next };
    });
  };
  const ready = blocks.every((_, i) => (sel[i] ?? []).length > 0);
  const sendAll = () => {
    if (inert || !ready) return;
    onSubmit(blocks.map((b, i) => `${b.question} → ${(sel[i] ?? []).join(", ")}`).join("\n"), sel);
  };

  return (
    <div className="choices" data-locked={locked || !latest ? "true" : undefined}>
      {blocks.map((b, bi) => (
        <fieldset key={bi} className="choice" disabled={inert && !locked ? true : undefined}>
          <legend className="choice-q">{b.question}</legend>
          {b.multi && <p className="choice-hint">여러 개를 고를 수 있어요</p>}
          <ul className="choice-list">
            {b.options.map((o) => {
              const on = (shown[bi] ?? []).includes(o.label);
              return (
                <li key={o.label}>
                  <button
                    type="button"
                    className="choice-opt"
                    aria-pressed={b.multi || !single ? on : undefined}
                    data-on={on ? "true" : undefined}
                    disabled={inert}
                    onClick={() => toggle(bi, o.label)}
                  >
                    <span className="choice-mark" aria-hidden>{on ? "✓" : b.multi ? "" : ""}</span>
                    <span className="choice-text">
                      <span className="choice-label">
                        {o.label}
                        {o.recommended && <span className="choice-rec">추천</span>}
                      </span>
                      {o.desc && <span className="choice-desc">{o.desc}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!locked && latest && (
            <button type="button" className="btn btn-quiet btn-sm choice-other" disabled={inert} onClick={() => onOther(b.question)}>
              직접 입력
            </button>
          )}
        </fieldset>
      ))}
      {pending && <p className="choice-pending" role="status">선택지를 준비하는 중…</p>}
      {!single && !locked && latest && blocks.length > 0 && (
        <button type="button" className="btn btn-primary choice-send" disabled={inert || !ready} onClick={sendAll}>
          고른 답 보내기
        </button>
      )}
    </div>
  );
}
