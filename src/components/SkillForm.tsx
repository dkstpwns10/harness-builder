import { useEffect, useMemo, useState } from "react";
import { ko } from "../i18n/ko";
import { skillMake } from "../lib/bridge";
import { CHECKS, FIELDS, OUTPUTS, defaultPicks, detectField } from "../lib/fields";
import type { Engine, SkillResult } from "../lib/types";
import { PickGroup } from "./StartForm";

interface Props {
  folder: string;
  engine: Engine;
  /** 미리 채울 한 문장 (첫 규칙 만들기에서 적은 일) */
  seed: string;
  blocked: string | null;
  onDone: (r: SkillResult, sentence: string, startedAt: number) => Promise<void> | void;
}

/** 이 일에 맞는 스킬 만들기: 한 문장 + 추천이 골라진 선택 + 버튼 하나. AI는 조사와 작성을 한 번에. */
export function SkillForm({ folder, engine, seed, blocked, onDone }: Props) {
  const s = ko.newSkill;
  const [sentence, setSentence] = useState(seed);
  const [own, setOwn] = useState<{ outputs?: string[]; musts?: string[] }>({});
  const [research, setResearch] = useState(true);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setSentence((cur) => cur || seed), [seed]);

  const field = useMemo(() => detectField(sentence, null), [sentence]);
  const d = defaultPicks(field, null);
  const outputs = own.outputs ?? d.outputs;
  const musts = own.musts ?? d.checks;
  const web = research && engine === "claude";
  const ready = sentence.trim().length > 0 && !busy && !blocked;
  const toggle = (key: "outputs" | "musts", cur: string[], v: string) => setOwn((o) => ({ ...o, [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }));

  const make = async () => {
    if (!ready) return;
    setBusy(true);
    setErr(null);
    const at = Date.now();
    try {
      const r = await skillMake(folder, engine, { sentence: sentence.trim(), outputs, musts, research: web, field: FIELDS[field].label, fieldHint: FIELDS[field].hint });
      await onDone(r, sentence.trim(), at);
    } catch (e) {
      setErr(String(e).trim().split("\n").filter(Boolean).pop() ?? s.failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="start-form skill-form">
      <label className="start-q" htmlFor="skill-sentence">{s.question}</label>
      <input
        id="skill-sentence"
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
      <div className="start-picks">
        <p className="start-sum">
          <span className="start-sum-label">{ko.start.pickedLabel(FIELDS[field].label)}</span> {[outputs.join(", ") || ko.start.none, musts.length ? ko.start.checksCount(musts.length) : ko.start.none, web ? s.researchOn : s.researchOff].join(" / ")}
        </p>
        <button type="button" className="link" aria-expanded={more} aria-controls="skill-more" onClick={() => setMore((m) => !m)}>
          {more ? ko.start.fold : ko.start.change}
        </button>
      </div>
      {more && (
        <div id="skill-more" className="start-more">
          <PickGroup legend={ko.start.outputs} options={OUTPUTS} on={outputs} onPick={(v) => toggle("outputs", outputs, v)} off={busy} />
          <PickGroup legend={s.musts} options={CHECKS} on={musts} onPick={(v) => toggle("musts", musts, v)} off={busy} />
          <label className="skill-research">
            <input type="checkbox" checked={web} disabled={busy || engine !== "claude"} onChange={(e) => setResearch(e.target.checked)} />
            <span>{s.research}</span>
            {engine !== "claude" && <span className="hx-meta"> {s.researchClaudeOnly}</span>}
          </label>
        </div>
      )}
      <div className="hx-actions start-actions">
        <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => void make()}>
          {busy ? s.making : s.make}
        </button>
        <span className="hx-meta" role={busy ? "status" : undefined}>{busy ? (web ? s.makingNoteWeb : s.makingNote) : blocked ?? s.cost}</span>
      </div>
      {err && <p className="notice notice-error" role="alert">{err}</p>}
    </div>
  );
}
