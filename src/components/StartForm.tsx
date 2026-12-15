import { useEffect, useMemo, useState } from "react";
import { ko } from "../i18n/ko";
import { startFacts, startMake } from "../lib/bridge";
import { AUTONOMY, CHECKS, DONTS, FIELDS, OUTPUTS, defaultPicks, detectField, factsLine, type Picks } from "../lib/fields";
import type { Engine, Facts, StartResult } from "../lib/types";

interface Props {
  folder: string;
  engine: Engine;
  /** 다른 일을 하는 중이면 그 이유 */
  blocked: string | null;
  onDone: (r: StartResult, sentence: string, startedAt: number) => Promise<void> | void;
}

/** 첫 규칙 만들기: 한 문장 + 추천이 골라진 선택 + 버튼 하나. AI는 버튼을 누를 때 한 번만 부른다. */
export function StartForm({ folder, engine, blocked, onDone }: Props) {
  const s = ko.start;
  const [facts, setFacts] = useState<Facts | null>(null);
  const [sentence, setSentence] = useState("");
  const [own, setOwn] = useState<Partial<Picks>>({});
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    startFacts(folder).then((f) => live && setFacts(f), () => {});
    return () => {
      live = false;
    };
  }, [folder]);

  const field = useMemo(() => detectField(sentence, facts), [sentence, facts]);
  const picks: Picks = { ...defaultPicks(field, facts), ...own };
  const ready = sentence.trim().length > 0 && !busy && !blocked;

  const toggle = (key: "outputs" | "donts" | "checks", v: string) => {
    const cur = picks[key];
    setOwn((o) => ({ ...o, [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }));
  };

  const make = async () => {
    if (!ready) return;
    setBusy(true);
    setErr(null);
    const at = Date.now();
    try {
      const r = await startMake(folder, engine, { sentence: sentence.trim(), ...picks, field: FIELDS[field].label, fieldHint: FIELDS[field].hint });
      await onDone(r, sentence.trim(), at);
    } catch (e) {
      setErr(String(e).trim().split("\n").filter(Boolean).pop() ?? s.failed);
    } finally {
      setBusy(false);
    }
  };

  const summary = [picks.outputs.join(", ") || s.none, picks.donts.length ? s.dontsCount(picks.donts.length) : s.none, picks.checks.length ? s.checksCount(picks.checks.length) : s.none, picks.autonomy];

  return (
    <section className="hx-sec start-form" aria-labelledby="start-h">
      <div className="section-head">
        <h2 id="start-h">{s.title}</h2>
      </div>
      <p className="hx-body">{s.body}</p>
      <label className="start-q" htmlFor="start-sentence">{s.question}</label>
      <input
        id="start-sentence"
        className="input start-input"
        value={sentence}
        placeholder={s.placeholder}
        disabled={busy}
        onChange={(e) => setSentence(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void make();
          }
        }}
      />
      {facts && <p className="hx-meta start-facts">{s.factsLabel} {factsLine(facts)}</p>}

      <div className="start-picks">
        <p className="start-sum">
          <span className="start-sum-label">{s.pickedLabel(FIELDS[field].label)}</span> {summary.join(" / ")}
        </p>
        <button type="button" className="link" aria-expanded={more} aria-controls="start-more" onClick={() => setMore((m) => !m)}>
          {more ? s.fold : s.change}
        </button>
      </div>

      {more && (
        <div id="start-more" className="start-more">
          <PickGroup legend={s.outputs} options={OUTPUTS} on={picks.outputs} onPick={(v) => toggle("outputs", v)} off={busy} />
          <PickGroup legend={s.donts} options={DONTS} on={picks.donts} onPick={(v) => toggle("donts", v)} off={busy} />
          <PickGroup legend={s.checks} options={CHECKS} on={picks.checks} onPick={(v) => toggle("checks", v)} off={busy} />
          <PickGroup legend={s.autonomy} options={AUTONOMY} on={[picks.autonomy]} onPick={(v) => setOwn((o) => ({ ...o, autonomy: v }))} off={busy} single />
        </div>
      )}

      <div className="hx-actions start-actions">
        <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => void make()}>
          {busy ? s.making : s.make}
        </button>
        <span className="hx-meta" role={busy ? "status" : undefined}>{busy ? s.makingNote : blocked ?? s.cost}</span>
      </div>
      {err && <p className="notice notice-error" role="alert">{err}</p>}
    </section>
  );
}

export function PickGroup({ legend, options, on, onPick, off, single }: { legend: string; options: readonly string[]; on: string[]; onPick: (v: string) => void; off: boolean; single?: boolean }) {
  return (
    <fieldset className="start-group">
      <legend className="start-legend">
        {legend}
        {!single && <span className="hx-meta"> {ko.start.many}</span>}
      </legend>
      <div className="chips" role={single ? "radiogroup" : undefined}>
        {options.map((o) => (
          <button
            key={o}
            type="button"
            className="chip"
            role={single ? "radio" : undefined}
            aria-checked={single ? on.includes(o) : undefined}
            aria-pressed={single ? undefined : on.includes(o)}
            disabled={off}
            onClick={() => onPick(o)}
          >
            {o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
