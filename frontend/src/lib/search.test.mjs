import assert from "node:assert/strict";
import test from "node:test";
import { matchesSearch } from "./search.ts";

test("빈 검색어는 모두 보인다", () => {
  assert.equal(matchesSearch("", "운영체제 과제"), true);
  assert.equal(matchesSearch("   ", "운영체제 과제"), true);
});

test("모든 낱말이 제목이나 설명 중 하나에 있으면 찾는다", () => {
  assert.equal(matchesSearch("운영", "운영체제 과제", "스케줄링"), true);
  assert.equal(
    matchesSearch("과제 스케줄링", "운영체제 과제", "스케줄링"),
    true,
  );
  assert.equal(
    matchesSearch("과제 네트워크", "운영체제 과제", "스케줄링"),
    false,
  );
  assert.equal(matchesSearch("REPORT", "final report.pdf", null), true);
});
