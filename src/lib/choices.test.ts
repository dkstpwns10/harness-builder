import assert from "node:assert/strict";
import { parseChoices } from "./choices.ts";

const blk = (q: string, ...o: string[]) => "```선택\n" + q + "\n" + o.map((x) => "- " + x).join("\n") + "\n```";

// 정상 + 추천
let r = parseChoices("본문이에요.\n\n" + blk("질문: 순서는?", "이름순 (추천) | 찾기 쉬워요", "매출순 | 중요한 곳 먼저"));
assert.equal(r.body, "본문이에요.");
assert.equal(r.blocks.length, 1);
assert.equal(r.blocks[0].question, "순서는?");
assert.equal(r.blocks[0].multi, false);
assert.deepEqual(r.blocks[0].options[0], { label: "이름순", desc: "찾기 쉬워요", recommended: true, other: false });
assert.equal(r.blocks[0].options[1].recommended, false);
assert.equal(r.pending, false);

// 설명 생략 + 여러 개
r = parseChoices(blk("질문(여러 개): 무엇을 넣을까요?", "표", "그래프", "요약"));
assert.equal(r.blocks[0].multi, true);
assert.equal(r.blocks[0].options[0].desc, "");
assert.equal(r.blocks[0].options.length, 3);

// 여러 블록
r = parseChoices("앞\n" + blk("질문: 하나?", "가", "나") + "\n" + blk("질문: 둘?", "다", "라"));
assert.equal(r.blocks.length, 2);
assert.equal(r.body, "앞");

// 미완성: 본문에서 숨기고 pending
r = parseChoices("앞부분\n\n```선택\n질문: 순서는?\n- 이름순 (추");
assert.equal(r.pending, true);
assert.equal(r.body, "앞부분");
assert.equal(r.blocks.length, 0);

// 깨진 블록(선택지 1개, 질문 없음)은 그대로 둔다
r = parseChoices(blk("질문: 혼자?", "가"));
assert.equal(r.blocks.length, 0);
assert.ok(r.body.includes("```선택"));
r = parseChoices(blk("제목: 없음", "가", "나"));
assert.equal(r.blocks.length, 0);
assert.equal(r.pending, false);

console.log("choices: ok");

// ---- 실제 AI 답(형식을 안 지킨 인터뷰 질문 3개) → 카드 3장
import { readFileSync } from "node:fs";
{
  const real = readFileSync(new URL("./fixtures/interview-loose.txt", import.meta.url), "utf8");
  const r = parseChoices(real, { loose: true });
  assert.equal(r.blocks.length, 3, "질문 3개 모두");
  assert.match(r.blocks[0].question, /어디에 올리시나요/);
  assert.equal(r.blocks[0].options.length, 3);
  assert.equal(r.blocks[0].options[2].other, true, "기타 (직접 적어 주세요) → 적는 칸");
  assert.equal(r.blocks[1].options[0].recommended, true);
  assert.equal(r.blocks[2].multi, true, "해당하는 걸 모두 → 여러 개");
  assert.equal(r.blocks[2].options.length, 4);
  assert.ok(!/\*\*/.test(r.blocks[2].options[0].label) && !/추천/.test(r.blocks[2].options[0].label));
  assert.match(r.body, /폴더를 먼저 살펴봤어요/);
  assert.match(r.body, /답해 주시면/);
  assert.ok(!/①/.test(r.body), "선택지 줄은 본문에서 빠짐");
  // 스트리밍 중(loose 아님)에는 손대지 않는다
  assert.equal(parseChoices(real).blocks.length, 0);
}

// ---- 블록 하나에 질문 여러 개 → 질문마다 카드
{
  const r = parseChoices("```선택\n질문: 하나?\n- 가\n- 나\n질문(여러 개): 둘?\n- 다\n- 라\n- 기타\n```");
  assert.equal(r.blocks.length, 2);
  assert.equal(r.blocks[1].multi, true);
  assert.equal(r.blocks[1].options[2].other, true);
}

// ---- 본문 중간의 평범한 목록은 카드로 바꾸지 않는다
{
  const r = parseChoices("이렇게 정리했어요.\n\n어떤 파일이 바뀌었나요?\n- 보고서.md\n- 요약.md\n\n" + "자세한 설명이 길게 이어집니다. ".repeat(20), { loose: true });
  assert.equal(r.blocks.length, 0);
}
console.log("choices: real-sample ok");

// ---- 실제 AI 답(새 안내문 뒤): Claude 3블록, Codex 3블록
{
  const c = parseChoices(readFileSync(new URL("./fixtures/interview-claude.txt", import.meta.url), "utf8"), { loose: true });
  assert.equal(c.blocks.length, 3);
  assert.equal(c.blocks[0].options[2].other, true, "다른 일이에요 | 아래 칸에 적어 주세요 → 적는 칸");
  assert.equal(c.blocks[2].options[2].other, true, "예: 300자 이내처럼 적어 주세요 → 적는 칸");
  assert.equal(c.blocks[1].options[0].other, false);
  assert.ok(!c.body.includes("```"));
  const x = parseChoices(readFileSync(new URL("./fixtures/interview-codex.txt", import.meta.url), "utf8"), { loose: true });
  assert.equal(x.blocks.length, 3);
  assert.ok(x.blocks.every((b) => b.options.length === 3));
}
console.log("choices: claude/codex samples ok");
{
  const r = parseChoices(readFileSync(new URL("./fixtures/interview-loose.txt", import.meta.url), "utf8"), { loose: true });
  assert.equal(r.blocks[0].options[2].label, "기타");
  assert.equal(r.blocks[0].options[2].desc, "직접 적어 주세요");
}
console.log("choices: other label ok");

// Triage 줄은 본문에서 뺀다
r = parseChoices("Triage: LIGHT (작은 일) — Workflow: feature\n\n안녕하세요.");
assert.equal(r.body, "안녕하세요.");
r = parseChoices("**Triage: STANDARD (이유)**\n본문");
assert.equal(r.body, "본문");
r = parseChoices("Triage: LIGH");
assert.equal(r.body, "");
r = parseChoices("앞\nTriage 얘기는 아니에요");
assert.equal(r.body, "앞\nTriage 얘기는 아니에요");
// ---- 적기 질문: 선택지 없이 적는 칸만
{
  const r = parseChoices("앞\n```선택\n질문(적기): 경쟁사 이름을 적어 주세요\n- 예: 커피 – 스타벅스, 메가커피\n```\n```선택\n질문: 어떤 모양으로 올리나요?\n- 메신저 글 (추천)\n- 문서 파일\n```");
  assert.equal(r.blocks.length, 2);
  assert.equal(r.blocks[0].write, true);
  assert.equal(r.blocks[0].options.length, 0);
  assert.match(r.blocks[0].hint ?? "", /스타벅스/);
  assert.equal(r.blocks[1].write, false);
}
console.log("choices: write-in ok");
{
  const r = parseChoices(readFileSync(new URL("./fixtures/skill-writein.txt", import.meta.url), "utf8"), { loose: true });
  assert.equal(r.blocks.length, 3);
  assert.equal(r.blocks.filter((b) => b.write).length, 1);
}
console.log("choices: real write-in ok");
