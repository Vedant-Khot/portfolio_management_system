const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

test("clearDivisionStageAttempts_ removes only that division's stage rows, after backups", () => {
  const g = createGas();
  const ss = g.ctx.getMasterSpreadsheet_();
  const put = (name, head, rows) => { const sh = ss.getSheetByName(name) || ss.insertSheet(name); sh.clearContents(); sh.appendRow(head); rows.forEach(r => sh.appendRow(r)); };
  put("StudentAllocations", ["allocationId", "teamId", "stage"], [["A1", "B-03", 0], ["A2", "B-03", 1], ["A3", "A-03", 0], ["A4", "b-11", "0"]]);
  put("StudentQuestionAttempts", ["attemptId", "allocationId"], [["T1", "A1"], ["T2", "A2"], ["T3", "A3"], ["T4", "A4"]]);
  put("FacultyScoreOverrides", ["overrideId", "attemptId"], [["O1", "T1"], ["O3", "T3"]]);
  const r = g.ctx.clearDivisionStageAttempts_("B", 0);
  const ids = name => ss.getSheetByName(name).getDataRange().getValues().slice(1).map(x => x[0]).filter(Boolean);
  assert.deepEqual(ids("StudentAllocations"), ["A2", "A3"]);
  assert.deepEqual(ids("StudentQuestionAttempts"), ["T2", "T3"]);
  assert.deepEqual(ids("FacultyScoreOverrides"), ["O3"]);
  assert.equal(r.backups.length, 3);
});
