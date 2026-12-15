// node --experimental-strip-types src/lib/fields.test.ts
import assert from "node:assert/strict";
import { defaultPicks, detectField, factsLine } from "./fields.ts";
import type { Facts } from "./types.ts";

const facts = (kinds: [string, number][]): Facts => ({ total: kinds.reduce((n, [, c]) => n + c, 0), kinds: kinds.map(([kind, count]) => ({ kind, count })), recent: [], dirs: [], truncated: false });
const sheets = facts([["표", 2], ["글", 1]]);

// 한 문장의 낱말로 고른다
assert.equal(detectField("민원 들어오면 답장 쓰는 거", null), "service");
assert.equal(detectField("교양 과제 리포트 쓰는데 출처 정리가 귀찮음", null), "study");
assert.equal(detectField("매달 거래처 정산표", null), "office");
assert.equal(detectField("아파트 공지문 쓰는 일", sheets), "docs");
// 파일 종류로 분야를 짐작하지 않는다: 엑셀이 많아도 맞는 낱말이 없으면 일반(AI가 정함)
assert.equal(detectField("관리사무소에서 이것저것 쓰는 일", sheets), "general");
// 예외: 파일 절반 이상이 코드
assert.equal(detectField("이것저것", facts([["코드", 6], ["글", 2]])), "dev");
assert.equal(detectField("이것저것", facts([["코드", 1], ["글", 5]])), "general");

// 추천: 폴더 파일의 20% 이상인 종류만 결과물 모양에 더한다
assert.deepEqual(defaultPicks("office", facts([["표", 61], ["PDF", 40], ["이미지", 19], ["문서", 22]])).outputs, ["표(엑셀)", "글·문서"]);
assert.ok(defaultPicks("general", null).donts.includes("원본 파일 지우기·덮어쓰기"));
assert.equal(factsLine(facts([])), "빈 폴더예요.");
console.log("fields ok");
