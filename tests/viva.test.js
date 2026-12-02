/**
 * Viva quiz behaviour: unique questions, per-question attempts, submit flow, marks.
 * Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

const LEAD_A03 = "01FE24BCI028";
const MEMBER_A03 = "01FE24BCI029";

function setup() {
  const gas = createGas({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true" } });
  // Deliverables exist; no Gemini key, so the offline catalog bank is used.
  gas.ctx.getStageSpecificPortfolioPayload_ = () => ({ hasDeliverables: true, title: "Test Project", theme: "Systems" });
  return gas;
}

function login(ctx, id) {
  const res = ctx.authenticateUser_(id, "12345");
  assert.equal(res.success, true, res.message);
  return res.session.token;
}

function call(ctx, action, payload, token) {
  const res = ctx.apiDispatcher({ action, payload: Object.assign({ stage: 1, personaId: "systems" }, payload || {}), token });
  return res;
}

function ok(res) {
  assert.equal(res.success, true, res.error);
  return res.data;
}

const norm = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

test("#1/#5: no student gets a repeated question; teammates get disjoint sets", () => {
  const { ctx } = setup();
  const team = ["S1", "S2", "S3", "S4", "S5"].map(u => ({ usn: u, name: u }));
  ctx.getTeamStudents_ = () => team;

  const sets = team.map(m => {
    const alloc = ctx.getStudentAllocation_("A-03", 1, "systems", m.usn, m.name, "");
    const mcq = ctx.parseIdList_(alloc.assignedMcqIds);
    const desc = ctx.parseIdList_(alloc.assignedDescIds);
    assert.equal(mcq.length, 5);
    assert.equal(desc.length, 5);
    for (const ids of [mcq, desc]) {
      assert.equal(new Set(ids).size, ids.length, "duplicate question id within one student");
      const texts = ids.map(id => norm(ctx.getBankQuestion_(id).questionText));
      assert.equal(new Set(texts).size, texts.length, "duplicate question text within one student");
    }
    return new Set(mcq.concat(desc));
  });

  // The offline bank has 20+20 questions, enough for 4 students with zero overlap.
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const shared = [...sets[i]].filter(id => sets[j].has(id));
      assert.deepEqual(shared, [], `students ${i + 1} and ${j + 1} share questions`);
    }
  }
});

test("question ids are unique and a bank is reused instead of re-appended", () => {
  const { ctx, ss } = setup();
  const b1 = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", "");
  const rowsAfterFirst = ss.getSheetByName("QuestionBanks").getLastRow();

  // Fresh execution (memo cleared) must reuse the stored bank, not generate another.
  ctx.BANK_MEMO_ = {};
  const b2 = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", "");
  assert.equal(b2.bankId, b1.bankId);
  assert.equal(ss.getSheetByName("QuestionBanks").getLastRow(), rowsAfterFirst);

  const regenerated = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "systems", "", true);
  const oldIds = new Set(b1.mcqs.concat(b1.descs).map(q => q.questionId));
  assert.ok(regenerated.mcqs.concat(regenerated.descs).every(q => !oldIds.has(q.questionId)), "regenerated ids must not collide");
});

test("generated banks drop repeated questions and broken MCQs", () => {
  const { ctx } = setup();
  const meta = { teamId: "A-03", stage: 1, persona: "systems", createdAt: "2026-01-01" };
  const mk = (text, opts, ci) => ({ questionText: text, optionsJson: JSON.stringify(opts), correctIndex: ci, difficulty: "Easy" });
  const out = ctx.finalizeBankQuestions_([
    mk("What does the cache do?", ["a", "b", "c", "d"], 1),
    mk("what does the CACHE do", ["a", "b", "c", "d"], 2),   // same question, different answer -> dropped
    mk("Pick one", ["x", "x", "y", "z"], 0),                 // duplicate options -> dropped
    mk("Out of range", ["a", "b"], 5)                         // invalid correct index -> dropped
  ], "mcq", "BK2_x", meta);
  assert.equal(out.length, 1);
  assert.equal(out[0].difficulty, "simple");
  assert.match(out[0].questionId, /^QM_/);
});

test("#2: MCQ answers saved silently (results only after submit), up to 3 changes, final answer counts", () => {
  const { ctx } = setup();
  const token = login(ctx, LEAD_A03);
  const a = ok(call(ctx, "getStudentPersonaAssessment", {}, token));
  const q = a.mcqs[0];
  assert.equal(q.correctIndex, null, "correct option hidden before submit");
  const correct = Number(ctx.getBankQuestion_(q.questionId).correctIndex);
  const wrong = [0, 1, 2, 3].filter(i => i !== correct);
  const noLeak = r => {
    for (const f of ["isCorrect", "hint", "bestScore", "correctIndex", "mcqScore", "totalScore", "explanation"]) {
      assert.ok(r[f] === undefined || r[f] === null || r[f] === "", `field ${f} must not reveal the result before submit`);
    }
  };

  // Correct first, then changed to wrong: the FINAL (wrong) answer counts
  const r1 = ok(call(ctx, "submitStudentMcq", { questionId: q.questionId, selectedIndex: correct }, token));
  noLeak(r1);
  assert.equal(r1.resultHidden, true);
  assert.equal(r1.isLocked, false, "a correct answer does not lock (that would reveal it)");
  assert.equal(r1.attemptsLeft, 2);

  const same = ok(call(ctx, "submitStudentMcq", { questionId: q.questionId, selectedIndex: correct }, token));
  assert.equal(same.recorded, false, "re-sending the same answer does not use a change");

  ok(call(ctx, "submitStudentMcq", { questionId: q.questionId, selectedIndex: wrong[0] }, token));
  const r3 = ok(call(ctx, "submitStudentMcq", { questionId: q.questionId, selectedIndex: wrong[1] }, token));
  noLeak(r3);
  assert.equal(r3.attemptsLeft, 0);
  const r4 = call(ctx, "submitStudentMcq", { questionId: q.questionId, selectedIndex: correct }, token);
  assert.match(r4.error, /can no longer be changed/);

  // Reloading the quiz does not reveal anything either
  const reload = ok(call(ctx, "getStudentPersonaAssessment", {}, token));
  noLeak(reload.mcqs[0]);
  assert.equal(reload.mcqScore, null);
  assert.equal(reload.totalScore, null);
  // ...nor does the student's results page
  const results = ok(call(ctx, "getAssessmentResults", {}, token));
  const listRow = results.results.find(r => r.studentUsn === LEAD_A03);
  const row = ok(call(ctx, "getAssessmentResults", { allocationId: listRow.allocationId }, token)).results[0];
  assert.equal(listRow.mcqScore, null);
  assert.equal(row.mcqScore, null);
  assert.ok(row.questions.filter(x => x.type === "mcq").every(x => x.isCorrect === null && x.correctIndex === null));

  // After submit: final answer (wrong) counts, so 0 for this question
  const sub = ok(call(ctx, "submitStudentMcqBatch", { answers: {} }, token));
  const res0 = sub.results.find(r => r.questionId === q.questionId);
  assert.equal(res0.selectedIndex, wrong[1]);
  assert.equal(res0.scoreAwarded, 0, "final answer counts, not an earlier correct one");
  assert.equal(res0.correctIndex, correct, "correct option revealed after submit");
});

test("#8: after submitting the MCQ quiz the correct option is shown", () => {
  const { ctx } = setup();
  const token = login(ctx, LEAD_A03);
  const a = ok(call(ctx, "getStudentPersonaAssessment", {}, token));
  const q = a.mcqs[0];
  const correct = Number(ctx.getBankQuestion_(q.questionId).correctIndex);
  const wrong = (correct + 1) % 4;
  ok(call(ctx, "submitStudentMcq", { questionId: q.questionId, selectedIndex: wrong }, token));

  const submitted = ok(call(ctx, "submitStudentMcqBatch", { answers: {} }, token));
  const r = submitted.results.find(x => x.questionId === q.questionId);
  assert.equal(r.correctIndex, correct);
  assert.equal(r.selectedIndex, wrong);

  const reloaded = ok(call(ctx, "getStudentPersonaAssessment", {}, token));
  assert.equal(reloaded.mcqSubmitted, true);
  assert.equal(reloaded.mcqs[0].correctIndex, correct, "correct option visible after reload");
  assert.equal(reloaded.mcqs[0].lastSelected, wrong);
  assert.ok(reloaded.mcqs.every(m => m.isLocked));
});

test("#6: doing the descriptive quiz first does not mark MCQs as wrong", () => {
  const { ctx } = setup();
  const token = login(ctx, MEMBER_A03);
  const a = ok(call(ctx, "getStudentPersonaAssessment", {}, token));
  ok(call(ctx, "submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: "We cache hot rows in memory to cut read latency." }, token));
  ctx.gradePendingDescAnswers_(); ctx.clearTableMemo_();
  ok(call(ctx, "finalizeStudentDescriptive", {}, token));

  const after = ok(call(ctx, "getStudentPersonaAssessment", {}, token));
  assert.equal(after.descSubmitted, true);
  assert.equal(after.mcqSubmitted, false);
  assert.ok(after.mcqs.every(m => !m.isLocked && m.attemptsCount === 0 && m.correctIndex === null), "MCQs untouched");
  assert.equal(after.mcqScore, null, "MCQ mark hidden until the MCQ quiz is submitted");

  // MCQs can still be answered and scored normally
  const answers = Object.fromEntries(after.mcqs.map(m => [m.questionId, Number(ctx.getBankQuestion_(m.questionId).correctIndex)]));
  const res = ok(call(ctx, "submitStudentMcqBatch", { answers }, token));
  assert.equal(res.mcqScore, 5);
});

test("#7/#9: blank answers are rejected, short answers are allowed (no word limit)", () => {
  const { ctx, ss } = setup();
  const token = login(ctx, LEAD_A03);
  const a = ok(call(ctx, "getStudentPersonaAssessment", {}, token));
  const qid = a.descriptives[0].questionId;

  const blank = call(ctx, "submitStudentDescriptive", { questionId: qid, studentAnswer: "   " }, token);
  assert.equal(blank.success, false);
  assert.match(blank.error, /write an answer/);
  const attemptsSheet = ss.getSheetByName("StudentQuestionAttempts");
  assert.equal(attemptsSheet.getLastRow(), 1, "no attempt recorded for a blank answer");

  const short = ok(call(ctx, "submitStudentDescriptive", { questionId: qid, studentAnswer: "Uses caching." }, token));
  ctx.gradePendingDescAnswers_(); ctx.clearTableMemo_();
  assert.equal(short.recorded, true);
  assert.equal(short.attemptsLeft, 2);

  const final = ok(call(ctx, "finalizeStudentDescriptive", {}, token));
  const untouched = final.results.filter(r => r.questionId !== qid);
  assert.ok(untouched.every(r => r.scoreAwarded === 0 && r.attemptsCount === 0), "unanswered questions score 0");
});

test("descriptive: echoing the question scores 0; model answer only after submit", () => {
  const { ctx } = setup();
  const token = login(ctx, LEAD_A03);
  const a = ok(call(ctx, "getStudentPersonaAssessment", {}, token));
  const d = a.descriptives[0];
  assert.equal(d.expectedAnswer, "");
  const echo = ok(call(ctx, "submitStudentDescriptive", { questionId: d.questionId, studentAnswer: d.questionText }, token));
  ctx.gradePendingDescAnswers_(); ctx.clearTableMemo_();
  assert.equal(echo.scoreAwarded, undefined, "not revealed before submit");
  const final = ok(call(ctx, "finalizeStudentDescriptive", {}, token));
  assert.equal(final.results[0].scoreAwarded, 0, "echoing the question scores 0");
  assert.ok(final.results[0].expectedAnswer.length > 0, "model answer revealed after submit");
  const again = call(ctx, "submitStudentDescriptive", { questionId: d.questionId, studentAnswer: "new text after submit" }, token);
  assert.match(again.error, /already submitted/);
});

test("#10: results show attempted counts and MCQ / descriptive marks", () => {
  const { ctx } = setup();
  const token = login(ctx, LEAD_A03);
  const a = ok(call(ctx, "getStudentPersonaAssessment", {}, token));
  const right = m => Number(ctx.getBankQuestion_(m.questionId).correctIndex);
  ok(call(ctx, "submitStudentMcq", { questionId: a.mcqs[0].questionId, selectedIndex: right(a.mcqs[0]) }, token));
  ok(call(ctx, "submitStudentMcq", { questionId: a.mcqs[1].questionId, selectedIndex: (right(a.mcqs[1]) + 1) % 4 }, token));
  ok(call(ctx, "submitStudentMcqBatch", { answers: {} }, token));

  const res = ok(call(ctx, "getAssessmentResults", {}, token));
  const row = res.results.find(r => r.studentUsn === LEAD_A03);
  assert.equal(row.mcqAttempted, 2);
  assert.equal(row.mcqScore, 1);
  assert.equal(row.descAttempted, 0);
  assert.equal(row.attempted, 2);
  assert.equal(row.attemptedMax, 10);
  assert.equal(row.status, "MCQ submitted");
  assert.equal(row.isCompleted, false);
  assert.ok(ok(call(ctx, "getAssessmentResults", { allocationId: row.allocationId }, token)).results[0].questions.some(q => q.type === "mcq" && q.correctIndex !== null));
  assert.doesNotThrow(() => JSON.stringify(res));
  assert.ok(!JSON.stringify(res).includes("[object Date]"));
});

test("a student's questions avoid concepts they already got in another persona", () => {
  const { ctx } = setup();
  const q = (id, d, text) => ({ questionId: id, difficulty: d, questionText: text });
  const bank = [
    q("A", "simple", "How does your scheduler pick the next process from the ready queue?"),
    q("B", "simple", "Which table stores the student booking records in your database?"),
    q("C", "simple", "What does the login page check before opening the dashboard?")
  ];
  const seen = ["Explain how your scheduler picks the next ready process from the queue."];
  const picked = ctx.pickQuestionsForStudent_(bank, { simple: 2, medium: 0, complex: 0 }, {}, "USN1", seen.slice());
  assert.ok(!picked.includes("A"), "the scheduler question was already asked in another persona");
  // Still picked when nothing else is left (soft preference, never fewer questions)
  const all = ctx.pickQuestionsForStudent_(bank, { simple: 3, medium: 0, complex: 0 }, {}, "USN1", seen.slice());
  assert.equal(all.length, 3);
});

test("a new persona bank is told what the other personas already ask", () => {
  const { ctx } = setup();
  ctx.getOrCreateProjectQuestionBank_("A03", 1, "systems", "");
  const systemsTexts = ctx.loadLatestBank_(ctx.resolveTeamId_("A03"), 1, "systems").mcqs.map(m => m.questionText);
  let avoid = null;
  ctx.callGeminiGenerateBank_ = (tid, stg, pid, info, key, counts, avoidTexts) => { avoid = avoidTexts; return null; };
  ctx.__realGenerateBankWithAi_(ctx.resolveTeamId_("A03"), 1, "theme", {}, "k".repeat(30), {});
  assert.ok(avoid && systemsTexts.every(t => avoid.includes(t)), "systems questions are passed to the theme bank prompt");
});
