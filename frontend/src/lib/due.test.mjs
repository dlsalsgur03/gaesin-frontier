import assert from "node:assert/strict";
import test from "node:test";
import { dueState } from "./due.ts";

const today = "2026-12-30";

test("완료했거나 마감일이 없으면 표시하지 않는다", () => {
  assert.equal(dueState("2026-12-29", "DONE", today), null);
  assert.equal(dueState("", "TODO", today), null);
});

test("지난 마감, 오늘 마감, D-3까지를 구분한다", () => {
  assert.deepEqual(dueState("2026-12-29", "TODO", today), {
    tone: "overdue",
    label: "마감 지남",
  });
  assert.deepEqual(dueState("2026-12-30", "IN_PROGRESS", today), {
    tone: "today",
    label: "오늘 마감",
  });
  assert.deepEqual(dueState("2026-12-31", "TODO", today), {
    tone: "soon",
    label: "D-1",
  });
  // 해를 넘겨도 날짜 차이로 센다.
  assert.deepEqual(dueState("2027-01-02", "TODO", today), {
    tone: "soon",
    label: "D-3",
  });
  assert.equal(dueState("2027-01-03", "TODO", today), null);
});
