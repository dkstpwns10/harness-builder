import assert from "node:assert/strict";
import { parseChoices } from "./choices.ts";

const blk = (q: string, ...o: string[]) => "```선택\n" + q + "\n" + o.map((x) => "- " + x).join("\n") + "\n```";

// 정상 + 추천
let r = parseChoices("본문이에요.\n\n" + blk("질문: 순서는?", "이름순 (추천) | 찾기 쉬워요", "매출순 | 중요한 곳 먼저"));
assert.equal(r.body, "본문이에요.");
assert.equal(r.blocks.length, 1);
assert.equal(r.blocks[0].question, "순서는?");
assert.equal(r.blocks[0].multi, false);
assert.deepEqual(r.blocks[0].options[0], { label: "이름순", desc: "찾기 쉬워요", recommended: true });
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
