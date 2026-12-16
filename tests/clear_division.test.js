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

test("clearDivisionStageAttempts_ takes several stages at once", () => {
  const g = createGas();
  const ss = g.ctx.getMasterSpreadsheet_();
  const sh = ss.getSheetByName("StudentAllocations") || ss.insertSheet("StudentAllocations");
  sh.clearContents();
  [["allocationId", "teamId", "stage"], ["A0", "B-01", 0], ["A1", "B-01", 1], ["A2", "B-02", "2"], ["A3", "A-01", 1]].forEach(r => sh.appendRow(r));
  g.ctx.clearDivisionStageAttempts_("B", [1, 2]);
  assert.deepEqual(sh.getDataRange().getValues().slice(1).map(x => x[0]).filter(Boolean), ["A0", "A3"]);
});

test("restoreAssignedQuestionsFromBackups_ copies back only the questions tests point at", () => {
  const g = createGas();
  const ss = g.ctx.getMasterSpreadsheet_();
  const put = (name, head, rows) => { const sh = ss.getSheetByName(name) || ss.insertSheet(name); sh.clearContents(); sh.appendRow(head); rows.forEach(r => sh.appendRow(r)); };
  put("QuestionBanks", ["bankId", "questionId", "questionText"], [["B1", "Q1", "kept"]]);
  put("QuestionBanks_backup_x", ["bankId", "questionId", "questionText"], [["B0", "Q2", "old"], ["B0", "Q3", "unused"], ["B1", "Q1", "dup"]]);
  put("StudentAllocations", ["allocationId", "assignedMcqIds", "assignedDescIds"], [["A1", '["Q1","Q2"]', '["Q9"]']]);
  g.ctx.clearTableMemo_();
  const r = g.ctx.restoreAssignedQuestionsFromBackups_();
  assert.equal(r.restored, 1);
  assert.deepEqual(Array.from(r.notInAnyBackup), ["Q9"]);
  g.ctx.clearTableMemo_();
  assert.deepEqual(Array.from(g.ctx.getSheetRows_("QuestionBanks"), q => q.questionId), ["Q1", "Q2"]);
});

test("clearDivisionStageAttempts_ empties a sheet whose every row matches, without deleteRows (Sheets refuses that)", () => {
  const g = createGas();
  const ss = g.ctx.getMasterSpreadsheet_();
  const sh = ss.getSheetByName("StudentAllocations") || ss.insertSheet("StudentAllocations");
  sh.clearContents();
  [["allocationId", "teamId", "stage"], ["A1", "A-01", 1], ["A2", "A-02", 1]].forEach(r => sh.appendRow(r));
  sh.deleteRows = () => { throw new Error("Sorry, it is not possible to delete all non-frozen rows."); };
  g.ctx.clearDivisionStageAttempts_("A", 1);
  assert.deepEqual(sh.getDataRange().getValues().slice(1).map(x => x[0]).filter(Boolean), []);
  assert.equal(sh.getDataRange().getValues()[0][0], "allocationId", "header kept");
});

test("clearAllStage3_ empties CodingTests and both question-set tabs (headers kept, backups made)", () => {
  const g = createGas();
  const ss = g.ctx.getMasterSpreadsheet_();
  const put = (name, head, rows) => { const sh = ss.getSheetByName(name) || ss.insertSheet(name); sh.clearContents(); sh.appendRow(head); rows.forEach(r => sh.appendRow(r)); return sh; };
  const ct = put("CodingTests", ["testId", "part"], [["T1", "A"], ["T2", "B"]]);
  const rq = put("RepoQuestions", ["teamId", "status"], [["A-01", "done"]]);
  const srq = put("StudentRepoQuestions", ["key", "status"], [["A-01|X", "done"], ["A-01|Y", "queued"], ["A-01|Z", "done"]]);
  const r = g.ctx.clearAllStage3_();
  [ct, rq, srq].forEach(sh => {
    const v = sh.getDataRange().getValues();
    assert.ok(v[0][0], "header kept");
    assert.equal(v.slice(1).filter(row => row.some(c => c !== "" && c !== undefined && c !== null)).length, 0, sh.getName ? sh.getName() : "emptied");
  });
  assert.deepEqual(Array.from(r.report, x => x.rowsRemoved), [2, 1, 3]);
  assert.ok(r.report.every(x => /_backup_/.test(x.backup)));
});

test("clearDivisionQuestionBanks_ removes only Division B Stage 1-2 bank rows, after a backup", () => {
  const g = createGas();
  const ss = g.ctx.getMasterSpreadsheet_();
  const sh = ss.getSheetByName("QuestionBanks") || ss.insertSheet("QuestionBanks");
  sh.clearContents();
  [["bankId", "questionId", "teamId", "stage"], ["k", "Q0", "B-01", 0], ["k", "Q1", "B-01", 1], ["k", "Q2", "b-02", "2"], ["k", "Q3", "A-01", 1], ["k", "Q4", "B-03", 3]].forEach(r => sh.appendRow(r));
  const r = g.ctx.clearDivisionQuestionBanks_("B", [1, 2]);
  assert.equal(r.rowsRemoved, 2);
  assert.match(r.backup, /^QuestionBanks_backup_/);
  assert.deepEqual(sh.getDataRange().getValues().slice(1).map(x => x[1]).filter(Boolean), ["Q0", "Q3", "Q4"]);
});

test("regenerating Stage 3 sets clears only the question-set tabs; attempts stay", () => {
  const g = createGas();
  const ss = g.ctx.getMasterSpreadsheet_();
  const put = (name, head, rows) => { const sh = ss.getSheetByName(name) || ss.insertSheet(name); sh.clearContents(); sh.appendRow(head); rows.forEach(r => sh.appendRow(r)); return sh; };
  const ct = put("CodingTests", ["testId", "part"], [["T1", "A"]]);
  put("RepoQuestions", ["teamId", "status"], [["A-01", "done"]]);
  put("StudentRepoQuestions", ["key", "status"], [["A-01|X", "done"]]);
  const r = g.ctx.clearAllStage3_(["RepoQuestions", "StudentRepoQuestions"]);
  assert.deepEqual(Array.from(r.report, x => x.table), ["RepoQuestions", "StudentRepoQuestions"]);
  assert.equal(ct.getDataRange().getValues()[1][0], "T1", "attempts kept");
});

test("regenerateStage3Sets (real only): team sets and real per-student sets go; mock sets and attempts stay", () => {
  const g = createGas();
  const ss = g.ctx.getMasterSpreadsheet_();
  const put = (name, head, rows) => { const sh = ss.getSheetByName(name) || ss.insertSheet(name); sh.clearContents(); sh.appendRow(head); rows.forEach(r => sh.appendRow(r)); return sh; };
  const ct = put("CodingTests", ["testId", "part"], [["T1", "MA"]]);
  const rq = put("RepoQuestions", ["teamId", "status"], [["A-01", "done"]]);
  const srq = put("StudentRepoQuestions", ["key", "status"], [["A-01|X", "done"], ["A-01|X~MOCK", "done"], ["A-01|Y", "done"]]);
  g.ctx.regenerateRealStage3Sets_();
  assert.equal(rq.getDataRange().getValues().slice(1).filter(r => r[0]).length, 0);
  assert.deepEqual(srq.getDataRange().getValues().slice(1).map(r => r[0]).filter(Boolean), ["A-01|X~MOCK"]);
  assert.equal(ct.getDataRange().getValues()[1][0], "T1");
});
