import { useState } from "react";
import type { ChoiceBlock, ChoiceOption } from "../lib/choices";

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
}

const FREE = "직접 입력";
const FREE_OPT: ChoiceOption = { label: FREE, desc: "", recommended: false, other: true };

/** 질문마다 선택지 + (기타 선택지가 없으면) 직접 입력. 기타·직접 입력을 고르면 그 자리에 적는 칸이 열린다. */
export function Choices({ blocks, pending, picked, latest, disabled, onSubmit }: Props) {
  const [sel, setSel] = useState<Picked>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const locked = !!picked;
  const inert = locked || !latest || disabled;
  const shown = picked ?? sel;
  const opts = (b: ChoiceBlock) => (b.write ? [] : b.options.some((o) => o.other) ? b.options : [...b.options, FREE_OPT]);
  const otherOn = (bi: number) => !!blocks[bi].write || (sel[bi] ?? []).some((l) => opts(blocks[bi]).find((o) => o.label === l)?.other);

  const answer = (bi: number, s: Picked = sel) =>
    blocks[bi].write
      ? (notes[bi] ?? "").trim()
      : (s[bi] ?? [])
      .map((l) => {
        const o = opts(blocks[bi]).find((x) => x.label === l);
        const note = (notes[bi] ?? "").trim();
        return o?.other ? (l === FREE ? note : `${l}: ${note}`) : l;
      })
      .join(", ");
  const blockReady = (bi: number) => (blocks[bi].write || (sel[bi] ?? []).length > 0) && (!otherOn(bi) || (notes[bi] ?? "").trim().length > 0);
  const ready = blocks.every((_, i) => blockReady(i));
  const doneCount = blocks.filter((_, i) => blockReady(i)).length;

  const send = (s: Picked = sel) => {
    if (inert) return;
    const text = blocks.length === 1 ? answer(0, s) : blocks.map((b, i) => `${b.question} → ${answer(i, s)}`).join("\n");
    onSubmit(text, s);
  };

  const toggle = (bi: number, o: ChoiceOption) => {
    if (inert) return;
    const b = blocks[bi];
    const cur = sel[bi] ?? [];
    const next = b.multi ? (cur.includes(o.label) ? cur.filter((x) => x !== o.label) : [...cur, o.label]) : [o.label];
    const s = { ...sel, [bi]: next };
    setSel(s);
    // 질문 하나·하나 고르기·기타가 아니면 바로 보낸다
    if (blocks.length === 1 && !b.multi && !o.other) send(s);
  };

  const needSendButton = blocks.length > 1 || blocks.some((b) => b.multi) || blocks.some((_, i) => otherOn(i));

  return (
    <div className="choices" data-locked={locked || !latest ? "true" : undefined}>
      {blocks.map((b, bi) => (
        <fieldset key={bi} className="choice">
          <legend className="choice-q">
            {blocks.length > 1 && <span className="choice-no num">{bi + 1}</span>}
            {b.question}
          </legend>
          {b.multi && <p className="choice-hint">여러 개를 고를 수 있어요</p>}
          {b.write && <p className="choice-hint">적어서 답해요</p>}
          <ul className="choice-list">
            {opts(b).map((o) => {
              const on = (shown[bi] ?? []).includes(o.label);
              return (
                <li key={o.label}>
                  <button
                    type="button"
                    className="choice-opt"
                    aria-pressed={on}
                    data-on={on ? "true" : undefined}
                    data-other={o.other ? "true" : undefined}
                    disabled={inert}
                    onClick={() => toggle(bi, o)}
                  >
                    <span className="choice-mark" aria-hidden>{on ? "✓" : ""}</span>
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
          {!locked && otherOn(bi) && (
            <textarea
              className="textarea choice-note"
              aria-label={`${b.question} — 직접 적기`}
              rows={2}
              autoFocus={!b.write}
              placeholder={b.write && b.hint ? b.hint : undefined}
              value={notes[bi] ?? ""}
              disabled={inert}
              onChange={(e) => setNotes((n) => ({ ...n, [bi]: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && ready) {
                  e.preventDefault();
                  send();
                }
              }}
            />
          )}
        </fieldset>
      ))}
      {pending && <p className="choice-pending" role="status">선택지를 준비하는 중…</p>}
      {!locked && latest && blocks.length > 0 && needSendButton && (
        <div className="choice-foot">
          <button type="button" className="btn btn-primary choice-send" disabled={inert || !ready} onClick={() => send()}>
            고른 답 보내기
          </button>
          {blocks.length > 1 && (
            <span className="choice-progress num" role="status">
              {doneCount}/{blocks.length} 골랐어요
            </span>
          )}
        </div>
      )}
    </div>
  );
}
