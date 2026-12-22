/**
 * Performance budgets (spreadsheet round-trips per request) and Gemini request shape.
 * Each Sheets call is a network round-trip in Apps Script (~0.1-0.5 s), so these
 * budgets keep "Next" fast. Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas, STATS, resetStats } = require("./gas_harness");

function setup() {
  const g = createGas({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true" } });
  g.ctx.getStageSpecificPortfolioPayload_ = () => ({ hasDeliverables: true, title: "T", stagePayload: "x", hash: "h" });
  const token = g.ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  // Each Apps Script request starts with fresh globals: simulate that.
  g.fresh = () => Object.assign(g.ctx, {
    SS_MEMO_: null, TABLE_MEMO_: {}, BANK_MEMO_: {}, QUESTION_MEMO_: {},
    TEAM_ID_INDEX_MEMO_: null, TEAM_FACULTY_MEMO_: null, EXAM_SCHEMA_CHECKED_: false
  });
  g.call = (action, p) => { g.fresh(); return g.ctx.apiDispatcher({ action, token, payload: Object.assign({ stage: 1, personaId: "systems" }, p) }); };
  return g;
}

function measure(fn) {
  resetStats();
  const res = fn();
  assert.equal(res.success, true, res.error);
  return { res: res.data, stats: Object.assign({}, STATS) };
}

test("request budgets: one spreadsheet open, few round-trips", () => {
  const g = setup();
  const a = measure(() => g.call("getStudentPersonaAssessment", {})).res;
  const reload = measure(() => g.call("getStudentPersonaAssessment", {})).stats;
  const mcq = measure(() => g.call("submitStudentMcq", { questionId: a.mcqs[0].questionId, selectedIndex: 1 })).stats;
  const desc = measure(() => g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: "We cache rows because reads are hot." })).stats;
  for (const [name, s, budget] of [["reload", reload, 14], ["mcq", mcq, 20], ["desc", desc, 35]]) {
    assert.equal(s.opens, 1, name + ": spreadsheet opened once");
    assert.ok(s.calls <= budget, `${name}: ${s.calls} calls > budget ${budget}`);
  }
});

function geminiStub(ctx, handler) {
  const seen = [];
  ctx.generateBankWithAi_ = ctx.__realGenerateBankWithAi_;
  ctx.UrlFetchApp = {
    fetchAll(reqs) { seen.push(reqs.length); return reqs.map(r => this.fetch(r.url, r)); },
    fetch(url, req) {
      const body = JSON.parse(req.payload);
      const r = handler(url, body);
      return { getResponseCode: () => r[0], getContentText: () => r[1] };
    }
  };
  return seen;
}
const reply = obj => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] });

test("Gemini requests disable thinking; models that require it are retried with it", () => {
  const { ctx } = setup();
  const bodies = [];
  geminiStub(ctx, (url, body) => {
    bodies.push(body);
    if (body.generationConfig.thinkingConfig) return [400, "Budget 0 is invalid. This model only works in thinking mode."];
    return [200, reply({ ok: true })];
  });
  const res = ctx.callGeminiApiCascade_({ contents: [], generationConfig: { temperature: 0 } }, "k".repeat(30));
  assert.equal(res.success, true);
  assert.equal(bodies[0].generationConfig.thinkingConfig.thinkingBudget, 0);
  assert.equal(bodies[1].generationConfig.thinkingConfig, undefined, "retried same model without the thinking override");
  assert.match(String(res.model), /3\.5/);
});

test("bank generation sends MCQ and descriptive requests in parallel", () => {
  const { ctx } = setup();
  const batches = geminiStub(ctx, (url, body) => {
    const p = body.contents[0].parts[0].text;
    const n = 20;
    if (p.includes('ONLY the "mcqs"')) return [200, reply({ mcqs: Array.from({ length: n }, (_, i) => ({ difficulty: ["simple", "medium", "complex"][i % 3], question: "Q" + i + " about module " + i, options: ["a" + i, "b" + i, "c" + i, "d" + i], correctIndex: i % 4, explanation: "e", hint: "h", assessmentObjective: "o", sourceRef: "s" })) })];
    if (p.includes('ONLY the "descriptives"')) return [200, reply({ descriptives: Array.from({ length: n }, (_, i) => ({ difficulty: "medium", question: "Explain part " + i, expectedAnswer: "m", rubricConcepts: [{ concept: "c", weight: 1, acceptedTerms: ["c"] }], hint: "h", assessmentObjective: "o", sourceRef: "s" })) })];
    return [400, "unexpected"];
  });
  const bank = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", "k".repeat(30));
  assert.equal(batches[0], 2, "two requests in one parallel batch");
  assert.equal(bank.mcqs.length, 20);
  assert.equal(bank.descs.length, 20);
});

test("one failed bank request: nothing is saved and the student is asked to retry", () => {
  const { ctx } = setup();
  geminiStub(ctx, (url, body) => {
    const p = body.contents[0].parts[0].text;
    if (p.includes('ONLY the "mcqs"')) return [200, reply({ mcqs: Array.from({ length: 8 }, (_, i) => ({ difficulty: "simple", question: "AI question " + i, options: ["a" + i, "b" + i, "c" + i, "d" + i], correctIndex: 0, explanation: "e", hint: "h", assessmentObjective: "o", sourceRef: "s" })) })];
    return [503, "overloaded"];
  });
  assert.throws(() => ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", "k".repeat(30)), /being prepared/);
  assert.equal(ctx.batchReadTable_("QuestionBanks").length, 0, "no generic bank saved");
});

test("generated questions using jargon the team never wrote are dropped", () => {
  const { ctx } = setup();
  ctx.getStageSpecificPortfolioPayload_ = () => ({ hasDeliverables: true, title: "T", stagePayload: "Our scheduler uses a heartbeat timer.", hash: "h" });
  const mk = (text, i) => ({ difficulty: "simple", question: text + " " + i + "?", options: ["a" + i, "b" + i, "c" + i, "d" + i], correctIndex: 0, explanation: "e", hint: "h", assessmentObjective: "o", sourceRef: "s",
    expectedAnswer: "m", rubricConcepts: [] });
  geminiStub(ctx, (url, body) => {
    const p = body.contents[0].parts[0].text;
    const list = [0, 1, 2, 3, 4, 5].map(i => mk("How does your app use connection pooling", i))
      .concat([0, 1, 2, 3, 4, 5].map(i => mk("How does the heartbeat timer in your scheduler work", i)));
    return [200, reply(p.includes('ONLY the "mcqs"') ? { mcqs: list } : { descriptives: list })];
  });
  const bank = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", "k".repeat(30));
  assert.equal(bank.mcqs.length, 6);
  assert.ok(bank.mcqs.every(q => /heartbeat/.test(q.questionText)), "kept: the team wrote 'heartbeat' itself");
});

test("saved generic banks from the old offline catalog are ignored, so the team's own bank is generated", () => {
  const { ctx } = setup();
  const fixture = ctx.generateBankWithAi_;
  ctx.generateBankWithAi_ = (...a) => { // a bank as the old offline catalog saved it
    const b = fixture(...a);
    b.mcqs.concat(b.descs).forEach(q => { q.sourceRef = "Stage 1 Deliverables & Systems Thinking Standard Syllabus"; });
    return b;
  };
  const old = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", "");
  ctx.generateBankWithAi_ = fixture;
  ctx.BANK_MEMO_ = {};
  assert.equal(ctx.loadLatestBank_("A-03", 1, "systems"), null);
  const fresh = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", "");
  assert.notEqual(fresh.bankId, old.bankId);
});

test("a bank being generated elsewhere is awaited, not generated twice", () => {
  const { ctx } = setup();
  const key = ctx.bankMarkerKey_("A-03", 1, "systems");
  ctx.CacheService.getScriptCache().put(key, "1");
  let slept = 0;
  ctx.Utilities.sleep = () => {
    slept++;
    if (slept === 2) {
      // the other request finishes: bank appears, marker cleared
      ctx.CacheService.getScriptCache().remove(key);
      ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", "");
    }
  };
  const bank = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", "");
  assert.ok(bank.bankId);
  const banks = new Set(ctx.batchReadTable_("QuestionBanks").map(r => r.bankId));
  assert.equal(banks.size, 1, "only one bank created");
});

test("prepareAllQuestionBanks: generates missing banks for VIVA_PREP_STAGE, skips ready ones", () => {
  const g = setup();
  const ctx = g.ctx;
  assert.throws(() => ctx.prepareAllQuestionBanks(), /403/, "web visitors cannot run it");
  g.session.active = "owner@example.com"; // run from the editor by the owner
  assert.throws(() => ctx.prepareAllQuestionBanks(), /VIVA_PREP_STAGE/);
  ctx.PropertiesService.getScriptProperties().setProperty("VIVA_PREP_STAGE", "1");
  const first = ctx.prepareAllQuestionBanks();
  assert.ok(first.generated > 0);
  assert.deepEqual([first.failed.length, first.remaining], [0, 0]);
  g.fresh(); // the next run is a new execution
  const again = ctx.prepareAllQuestionBanks();
  assert.equal(again.generated, 0);
  assert.equal(again.ready, first.generated + first.ready);
});

test("bank generation tries the next key when one fails, keeping the part that worked", () => {
  const { ctx } = setup();
  const KEY_A = "AIzaSyAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", KEY_B = "AIzaSyBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";
  ctx.saveTeamApiKey_("SERVER", KEY_B, "Owner", "");
  const used = [];
  const q = (kind, i) => ({ difficulty: "simple", question: kind + " question about the booking table " + i, options: ["a" + i, "b" + i, "c" + i, "d" + i], correctIndex: 0,
    explanation: "e", hint: "h", assessmentObjective: "o", sourceRef: "s", expectedAnswer: "m", rubricConcepts: [] });
  geminiStub(ctx, (url, body) => {
    const key = (url.match(/key=([^&]+)/) || [])[1];
    const p = body.contents[0].parts[0].text;
    const mcq = p.includes('ONLY the "mcqs"');
    used.push(key + (mcq ? ":mcq" : ":desc"));
    if (key === KEY_A && !mcq) return [403, "API key not valid"]; // key A: descriptives fail
    const list = [0, 1, 2, 3, 4, 5].map(i => q(key === KEY_A ? "A" : "B", i));
    return [200, reply(mcq ? { mcqs: list } : { descriptives: list })];
  });
  const bank = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", KEY_A);
  assert.ok(used.some(u => u.startsWith(KEY_B)), "second key tried");
  assert.ok(bank.mcqs.every(x => /^A question/.test(x.questionText)), "MCQs from the first key kept");
  assert.ok(bank.descs.every(x => /^B question/.test(x.questionText)), "descriptives from the second key");
});

test("bank generation falls back to other teams' saved keys, after the team's own and the server key", () => {
  const { ctx } = setup();
  const OWN = "AIzaSyOWNOWNOWNOWNOWNOWNOWNOWNOWNOWNOWN", OTHER = "AIzaSyOTHEROTHEROTHEROTHEROTHEROTHEROT";
  ctx.saveTeamApiKey_("B-10", OTHER, "Student");
  assert.deepEqual(Array.from(ctx.geminiKeyCandidates_(OWN, "A-03")), [OWN], "grading keeps to its own team");
  assert.deepEqual(Array.from(ctx.geminiKeyCandidates_(OWN, "A-03", true)), [OWN, OTHER]);
  const used = [];
  geminiStub(ctx, (url, body) => {
    const key = (url.match(/key=([^&]+)/) || [])[1];
    used.push(key);
    if (key !== OTHER) return [429, "RESOURCE_EXHAUSTED"];
    const p = body.contents[0].parts[0].text;
    const list = [0, 1, 2, 3, 4, 5].map(i => ({ difficulty: "simple", question: "Question about the lab booking table " + i, options: ["a" + i, "b" + i, "c" + i, "d" + i], correctIndex: 0,
      explanation: "e", hint: "h", assessmentObjective: "o", sourceRef: "s", expectedAnswer: "m", rubricConcepts: [] }));
    return [200, reply(p.includes('ONLY the "mcqs"') ? { mcqs: list } : { descriptives: list })];
  });
  const bank = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", OWN);
  assert.ok(bank.mcqs.length >= 5 && bank.descs.length >= 5);
  assert.ok(used.indexOf(OWN) < used.indexOf(OTHER), "own key tried first");
});

test("archiveOldQuestionBanks moves retired banks out; old results still show their questions", () => {
  const g = setup();
  const ctx = g.ctx;
  const old = { bankId: "OLD_1", questionId: "QOLD1", type: "mcq", questionText: "Old generic question", teamId: "A03", stage: 1, persona: "systems",
    sourceRef: "Stage 1 Deliverables & Systems Standard" };
  const catalog = { bankId: "BK2_cat", questionId: "QCAT1", type: "descriptive", questionText: "Heartbeat monitoring?", teamId: "A03", stage: 1, persona: "systems",
    sourceRef: "Stage 1 Technical Documentation & Theme Standard Syllabus" };
  ctx.ensureExaminationTables_(true);
  ctx.appendRowsBatch_("QuestionBanks", [old, catalog]);
  ctx.getOrCreateProjectQuestionBank_("A03", 1, "systems", ""); // a real (kept) bank
  const total = ctx.batchReadTable_("QuestionBanks").length;
  assert.throws(() => ctx.archiveOldQuestionBanks(true), /403/, "web visitors cannot run it");
  g.session.active = "owner@example.com";
  const preview = ctx.archiveOldQuestionBanks(false);
  assert.deepEqual([preview.total, preview.archive, preview.keep], [total, 2, total - 2]);
  assert.equal(ctx.batchReadTable_("QuestionBanks").length, total, "preview changes nothing");
  const done = ctx.archiveOldQuestionBanks(true);
  assert.equal(done.archive, 2);
  g.fresh();
  const left = ctx.batchReadTable_("QuestionBanks");
  assert.equal(left.length, total - 2);
  assert.ok(left.every(r => String(r.bankId).startsWith("BK2_") && r.bankId !== "BK2_cat"));
  assert.deepEqual(Array.from(ctx.batchReadTable_("QuestionBanksArchive").map(r => r.questionId)).sort(), ["QCAT1", "QOLD1"]);
  assert.equal(ctx.getBankQuestion_("QOLD1").questionText, "Old generic question", "found in the archive");
  assert.ok(ctx.getBankQuestion_(left[0].questionId), "live questions still found");
  assert.equal(ctx.archiveOldQuestionBanks(true).archive, 0, "running again moves nothing");
  assert.equal(ctx.batchReadTable_("QuestionBanksArchive").length, 2);
});

test("archiveOldQuestionBanks also archives a bank replaced by a regeneration; the newest one stays", () => {
  const g = setup();
  const ctx = g.ctx;
  ctx.ensureExaminationTables_(true);
  const old = ctx.getOrCreateProjectQuestionBank_("A03", 1, "systems", "");
  const oldQ = old.mcqs[0].questionId;
  ctx.invalidateTable_("QuestionBanks");
  const rows = ctx.batchReadTable_("QuestionBanks").filter(r => r.bankId === old.bankId)
    .map(r => Object.assign({}, r, { bankId: "BK2_newer000001", questionId: "N_" + r.questionId, createdAt: "2099-01-01T00:00:00.000Z" }));
  ctx.appendRowsBatch_("QuestionBanks", rows);
  g.session.active = "owner@example.com";
  const done = ctx.archiveOldQuestionBanks(true);
  assert.ok(done.archive >= old.mcqs.length + old.descs.length, "the replaced bank is moved");
  g.fresh();
  const left = ctx.batchReadTable_("QuestionBanks");
  assert.ok(left.some(r => r.bankId === "BK2_newer000001") && !left.some(r => r.bankId === old.bankId), "newest kept, replaced one moved");
  assert.equal(ctx.loadLatestBank_("A03", 1, "systems").bankId, "BK2_newer000001", "new tests still get the newest bank");
  assert.ok(ctx.getBankQuestion_(oldQ), "a test given the old bank still shows its question (from the archive)");
});

test("split by stage: questions and answers move to one tab per stage; saves read only their stage; undo puts them back", () => {
  const g = setup();
  const ctx = g.ctx;
  const base = g.fresh;
  g.fresh = () => { base(); Object.assign(ctx, { STAGE_SPLIT_ON_: null, STAGE_TABS_MEMO_: null }); };
  const a = g.call("getStudentPersonaAssessment", {}).data;
  g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: "It keeps recent data close so reads are faster." });
  ctx.appendRow_("StudentQuestionAttempts", { attemptId: "ORPH1", allocationId: "GONE", questionId: "Q", type: "mcq" });
  g.fresh();
  const answersBefore = ctx.batchReadTable_("StudentQuestionAttempts").length;
  const questionsBefore = ctx.batchReadTable_("QuestionBanks").length;

  ctx.DriveApp.getFileById = () => ({ makeCopy: () => ({ getUrl: () => "https://drive/copy" }) });
  assert.throws(() => ctx.splitByStageNow(), /403/, "web visitors cannot run it");
  g.session.active = "owner@example.com";
  assert.match(ctx.previewSplitByStage(), /StudentQuestionAttempts_S1 \d+.*\n.*no longer exists.*: 1/s);
  assert.match(ctx.splitByStageNow(), /Copy saved first: https:\/\/drive\/copy/);
  g.fresh();
  const ss = ctx.getMasterSpreadsheet_();
  assert.equal(ss.getSheetByName("StudentQuestionAttempts"), null, "old tab renamed");
  assert.ok(ss.getSheetByName("StudentQuestionAttempts_presplit") && ss.getSheetByName("QuestionBanks_presplit"));
  assert.equal(ctx.batchReadTable_("StudentQuestionAttempts_S0").length, 1, "the orphan answer has its own tab");
  assert.equal(ctx.getSheetRows_("StudentQuestionAttempts").length, answersBefore, "every answer moved");
  assert.equal(ctx.getSheetRows_("QuestionBanks").length, questionsBefore, "every question moved");
  assert.equal(ctx.batchReadTable_("QuestionBanks_S1").length, questionsBefore);

  const res = g.call("submitStudentDescriptive", { questionId: a.descriptives[1].questionId, studentAnswer: "Indexes avoid scanning every row of the table on each read." });
  assert.equal(res.success, true, res.error);
  assert.equal(ctx.TABLE_MEMO_["StudentQuestionAttempts_S0"], undefined, "a save reads only its own stage's tab");
  g.fresh();
  assert.equal(ctx.batchReadTable_("StudentQuestionAttempts_S1").length, answersBefore, "the new answer went to the stage 1 tab");
  assert.equal(ctx.batchReadTable_("StudentQuestionAttempts_presplit").length, answersBefore, "old tab untouched");
  const id = ctx.batchReadTable_("StudentQuestionAttempts_S1").slice(-1)[0].attemptId;
  assert.equal(ctx.updateRow_("StudentQuestionAttempts", "attemptId", id, { grader: "rule" }), true, "updates find the stage tab");
  assert.equal(ctx.getSheetRows_("StudentQuestionAttempts").find(r => r.attemptId === id).grader, "rule");
  assert.equal(g.call("getStudentPersonaAssessment", {}).success, true, "reopening the test works");
  const list = g.call("getAssessmentResults", {});
  assert.equal(list.success, true, list.error);
  assert.match(ctx.splitByStageNow(), /Already split/);

  assert.match(ctx.undoSplitByStage(), /Split undone/);
  g.fresh();
  assert.equal(ctx.batchReadTable_("StudentQuestionAttempts").length, answersBefore + 1, "all answers back, the new one too");
  assert.equal(ctx.batchReadTable_("QuestionBanks").length, questionsBefore);
  assert.equal(ctx.stageSplitOn_(), false);
  assert.equal(ctx.getSheetRows_("StudentQuestionAttempts").find(r => r.attemptId === id).grader, "rule");
});

test("the results list does not read QuestionBanks; opening one test does (from cache or sheet)", () => {
  const g = setup();
  const a = g.call("getStudentPersonaAssessment", {}).data;
  g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: "It keeps recent data close so reads are faster." });
  const list = g.call("getAssessmentResults", {}).data.results;
  assert.equal(g.ctx.TABLE_MEMO_["QuestionBanks"], undefined, "list: no QuestionBanks read");
  const full = g.call("getAssessmentResults", { allocationId: list[0].allocationId }).data.results[0];
  assert.ok(full.questions.length > 0 && full.questions.every(q => !/unavailable/.test(q.questionText)), "full view has the question texts");
});

test("load testing: with SANDBOX_MASTER_SHEET_ID the sandbox writes only to the copy; the grader grades the copy too", () => {
  const g = setup();
  const copy = createGas().ss;
  copy.id = "COPY_SHEET";
  const ctx = g.ctx;
  const realOpen = ctx.SpreadsheetApp.openById;
  ctx.SpreadsheetApp.openById = id => (id === "COPY_SHEET" ? copy : realOpen(id));
  ctx.PropertiesService.getScriptProperties().setProperty("SANDBOX_MASTER_SHEET_ID", "COPY_SHEET");
  let sandbox = true;
  ctx.isSandboxDeployment_ = () => sandbox;
  const rowsIn = (ss, name) => { const sh = ss.getSheetByName(name); return sh ? Math.max(0, sh.getLastRow() - 1) : 0; };

  const a = g.call("getStudentPersonaAssessment", {}).data;
  const r = g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: "It keeps recent data close so reads are faster." });
  assert.equal(r.success, true, r.error);
  assert.equal(rowsIn(copy, "StudentAllocations"), 1, "allocation written to the copy");
  assert.equal(rowsIn(copy, "StudentQuestionAttempts"), 1);
  assert.equal(rowsIn(g.ss, "StudentAllocations"), 0, "nothing in the real sheet");
  assert.equal(rowsIn(g.ss, "StudentQuestionAttempts"), 0);

  // The trigger runs outside the sandbox deployment: it grades the real sheet, then the copy.
  sandbox = false;
  g.fresh();
  ctx.runVivaGrader({ triggerUid: "t1" });
  g.fresh();
  ctx.useSpreadsheet_(copy);
  const att = ctx.batchReadTable_("StudentQuestionAttempts")[0];
  assert.equal(ctx.isPendingDescAttempt_(att), false, "the copy's answer was graded");

  // Outside the sandbox deployment the real sheet is used even while the setting exists.
  g.fresh();
  assert.equal(ctx.getMasterSpreadsheet_(), g.ss);
  // A copy that cannot be opened stops the sandbox instead of falling back to the real sheet.
  sandbox = true;
  ctx.SpreadsheetApp.openById = id => (id === "COPY_SHEET" ? (() => { throw new Error("no access"); })() : realOpen(id));
  g.fresh();
  assert.throws(() => ctx.getMasterSpreadsheet_(), /SANDBOX_MASTER_SHEET_ID/);
});

/* ---------- stage data: no repeated rows, cached latest versions ---------- */
function stageSetup() {
  const g = setup();
  const ss = g.ctx.getMasterSpreadsheet_();
  const subs = ss.getSheetByName("StageSubmissions") || ss.insertSheet("StageSubmissions");
  if (!subs.rows.length) subs.appendRow(["submission_id", "project_id", "stage_number", "status", "fields_json", "faculty_feedback", "score", "inline_comments_json", "reviewed_by", "updated_at"]);
  g.subs = subs;
  g.save = (fields, extra) => { g.fresh(); return g.ctx.saveStageSubmission_({ email: "01fe24bci028@kletech.ac.in" }, Object.assign({ team_id: "A-03", stage_number: 1, fields }, extra || {})); };
  return g;
}

test("stage save: an unchanged save adds no row; a change or a submit does", () => {
  const g = stageSetup();
  const n0 = g.subs.rows.length;
  assert.equal(g.save({ notes: "first", frTable: [{ id: "FR-01", desc: "a" }] }).success, true);
  assert.equal(g.subs.rows.length, n0 + 1);
  const same = g.save({ frTable: [{ desc: "a", id: "FR-01" }], notes: "first" }); // same content, other key order
  assert.equal(same.success, true);
  assert.equal(same.unchanged, true);
  assert.equal(g.subs.rows.length, n0 + 1, "no repeated row");
  g.save({ notes: "second" });
  assert.equal(g.subs.rows.length, n0 + 2, "a change is saved");
  g.save({}, { submit: true });
  assert.equal(g.subs.rows.length, n0 + 3, "submitting (status change) is saved");
  g.fresh();
  assert.equal(g.ctx.getTeamPortfolio_("A-03").stages[1].fields.notes, "second");
});

test("stage data: a portfolio open in a new request uses the cache; every save clears it; a save merges onto the fresh sheet", () => {
  const g = stageSetup();
  g.save({ notes: "v1" });
  g.fresh();
  assert.equal(g.ctx.getTeamPortfolio_("A-03").stages[1].fields.notes, "v1"); // fills the cache
  g.fresh();
  let reads = 0;
  const realRead = g.ctx.readTableValues_;
  g.ctx.readTableValues_ = (name) => { if (name === "StageSubmissions") reads++; return realRead(name); };
  assert.equal(g.ctx.getTeamPortfolio_("A-03").stages[1].fields.notes, "v1");
  assert.equal(reads, 0, "served from the cache, StageSubmissions not read");
  // A teammate saves: the next open shows it at once
  g.save({ notes: "v2" });
  g.fresh();
  assert.equal(g.ctx.getTeamPortfolio_("A-03").stages[1].fields.notes, "v2");
  // Even with a stale cache entry, a save merges onto the latest version in the sheet
  const key = [...g.cache.keys()].find(k => k.startsWith("pg_lsub_"));
  const stale = JSON.parse(g.cache.get(key).value || g.cache.get(key));
  g.subs.appendRow(["x", "A-03", 1, "Draft", JSON.stringify({ notes: "v2", added: "by another device" }), "y", new Date().toISOString()]);
  g.ctx.CacheService.getScriptCache().put(key, JSON.stringify(stale), 600); // pretend the cache missed that write
  g.save({ notes: "v3" });
  g.fresh();
  const f = g.ctx.getTeamPortfolio_("A-03").stages[1].fields;
  assert.equal(f.notes, "v3");
  assert.equal(f.added, "by another device", "the save merged onto the fresh sheet, not the stale cache");
});

test("stage save: an empty table/text replaces saved content only when the student cleared it (A-06: a form opened before the data loaded wiped 4 tables)", () => {
  const g = stageSetup();
  const rows = [{ id: "FR-01", desc: "a" }];
  g.save({ frTable: rows, notes: "kept", extra: "x" });
  // A form that never showed the data sends everything empty: nothing is lost.
  g.save({ frTable: [], notes: "", useCaseImage: "https://drive.google.com/thumbnail?id=NEW1&sz=w400" });
  g.fresh();
  let f = g.ctx.getTeamPortfolio_("A-03").stages[1].fields;
  assert.deepEqual(Array.from(f.frTable, r => r.id), ["FR-01"]);
  assert.equal(f.notes, "kept");
  // The student empties a field the form showed: it is cleared.
  g.save({ frTable: [], notes: "", extra: "x" }, { cleared: ["notes"] });
  g.fresh();
  f = g.ctx.getTeamPortfolio_("A-03").stages[1].fields;
  assert.equal(f.notes, "");
  assert.equal(f.frTable.length, 1, "not in cleared: kept");
});
