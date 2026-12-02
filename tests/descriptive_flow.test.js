/**
 * Descriptive quiz workflow enforced by the server:
 * answer once on Next (graded, nothing revealed) -> Submit = review (correctness only) ->
 * optional reattempts of questions not fully correct -> final submit (no re-grading).
 * Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

const USN = "01FE24BCI028";

function setup() {
  const g = createGas({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true" } });
  g.ctx.getStageSpecificPortfolioPayload_ = () => ({ hasDeliverables: true, title: "Mini Kernel" });
  // Deterministic grader: "full" -> 1, "half" -> 0.5, anything else -> 0. Counts calls.
  g.gradeCalls = 0;
  g.ctx.evaluateDescriptiveAnswer_ = (q, answer) => {
    g.gradeCalls++;
    const score = /full/.test(answer) ? 1 : (/half/.test(answer) ? 0.5 : 0);
    return { scoreAwarded: score, correctness: score, grader: "ai", conceptMatches: [], progressiveHint: "feedback for " + answer.slice(0, 20) };
  };
  const token = g.ctx.authenticateUser_(USN, "12345").session.token;
  g.call = (action, p) => g.ctx.apiDispatcher({ action, token, payload: Object.assign({ stage: 1, personaId: "systems" }, p || {}) });
  g.ok = (action, p) => { const r = g.call(action, p); assert.equal(r.success, true, action + ": " + r.error); return r.data; };
  g.a = g.ok("getStudentPersonaAssessment");
  g.qid = i => g.a.descriptives[i].questionId;
  g.grade = () => { g.ctx.gradePendingDescAnswers_(); g.ctx.clearTableMemo_(); };
  // The save only stores the answer; the background grader grades it.
  g.answer = (i, text) => { const r = g.ok("submitStudentDescriptive", { questionId: g.qid(i), studentAnswer: text }); g.grade(); return r; };
  return g;
}

const HIDDEN = ["scoreAwarded", "bestScore", "progressiveHint", "hint", "expectedAnswer", "correctness", "descScore", "totalScore", "conceptMatches"];
function assertNothingRevealed(obj, label) {
  for (const f of HIDDEN) {
    const v = obj[f];
    assert.ok(v === undefined || v === null || v === "", `${label}: ${f} must not be revealed before the final submit`);
  }
}

test("answering: graded in the background after Next, response only confirms the save", () => {
  const g = setup();
  const r = g.answer(0, "a full answer");
  assert.equal(r.saved, true);
  assert.equal(r.recorded, true);
  assertNothingRevealed(r, "save response");
  assert.equal(g.gradeCalls, 1, "graded by the background grader");
});

test("answering: a question cannot be answered again (no going back to edit)", () => {
  const g = setup();
  g.answer(0, "first answer here");
  const again = g.call("submitStudentDescriptive", { questionId: g.qid(0), studentAnswer: "edited answer text" });
  assert.equal(again.success, false);
  assert.match(again.error, /already been answered/);
  assert.equal(g.gradeCalls, 1);
});

test("quiz reload while answering reveals no answers, marks, feedback or correctness", () => {
  const g = setup();
  g.answer(0, "a full answer");
  const a = g.ok("getStudentPersonaAssessment");
  assert.equal(a.descPhase, "answering");
  assert.equal(a.descScore, null);
  const d0 = a.descriptives[0];
  assertNothingRevealed(d0, "reloaded question");
  assert.equal(d0.lastAnswer, "", "previous answer not shown while answering");
  assert.equal(d0.reviewStatus, "");
  assert.equal(d0.isLocked, true, "answered question is locked");
  assert.equal(a.descriptives[1].isLocked, false);
});

test("review after Submit: correctness only, then reattempt only what is not fully correct", () => {
  const g = setup();
  g.answer(0, "a full answer");
  g.answer(1, "a half answer");
  g.answer(2, "a wrong answer");
  // Q4, Q5 skipped
  const rv = g.ok("reviewStudentDescriptive");
  assert.equal(rv.pending, false);
  assert.deepEqual(Array.from(rv.questions.map(q => q.status)), ["correct", "partial", "incorrect", "not_attempted", "not_attempted"]);
  rv.questions.forEach(q => assertNothingRevealed(Object.assign({}, q, { hint: "" }), "review row"));
  rv.questions.forEach(q => assert.doesNotMatch(String(q.hint || ""), /Missing|Credited/, "review: a short reason only, never the rubric"));
  assert.equal(rv.questions[0].hint, "", "no reason for a fully correct answer");
  assert.deepEqual(Array.from(rv.questions.map(q => q.canReattempt)), [false, true, true, true, true]);

  // A fully correct question cannot be reattempted
  const no = g.call("submitStudentDescriptive", { questionId: g.qid(0), studentAnswer: "changing a correct one" });
  assert.match(no.error, /already fully correct/);

  // Reattempt Q3 (wrong) -> now full; best attempt counts
  const re = g.answer(2, "reworked indexing explanation, full marks expected");
  assertNothingRevealed(re, "reattempt response");
  const rv2 = g.ok("reviewStudentDescriptive");
  assert.equal(rv2.questions[2].status, "correct");

  // Reload in review phase: own previous answer available for reattempt, still no marks
  const a = g.ok("getStudentPersonaAssessment");
  assert.equal(a.descPhase, "review");
  assert.equal(a.descriptives[1].reviewStatus, "partial");
  assert.equal(a.descriptives[1].lastAnswer, "a half answer");
  assertNothingRevealed(a.descriptives[1], "review reload");
});

test("reattempts are limited to 3 attempts per question in total", () => {
  const g = setup();
  g.answer(0, "wrong one");
  g.ok("reviewStudentDescriptive");
  g.answer(0, "wrong two");
  g.answer(0, "wrong three");
  const fourth = g.call("submitStudentDescriptive", { questionId: g.qid(0), studentAnswer: "wrong four" });
  assert.match(fourth.error, /No attempts left/);
  const rv = g.ok("reviewStudentDescriptive");
  assert.equal(rv.questions[0].canReattempt, false);
});

test("final submit grades nothing, is idempotent, and only then reveals marks and model answers", () => {
  const g = setup();
  g.answer(0, "a full answer");
  g.answer(1, "a half answer");
  g.ok("reviewStudentDescriptive");
  const calls = g.gradeCalls;
  const fin = g.ok("finalizeStudentDescriptive", { answers: { [g.qid(3)]: "sneaky extra answer" } });
  assert.equal(g.gradeCalls, calls, "no evaluation at final submit (and extra answers are ignored)");
  assert.equal(fin.descScore, 1.5);
  assert.equal(fin.results[0].scoreAwarded, 1);
  assert.ok(fin.results[0].expectedAnswer.length > 0);
  assert.doesNotMatch(fin.results[1].hint, /Missing|Credited/, "a short reason only, never the rubric");
  assert.equal(fin.results[3].status, "not_attempted");

  const again = g.ok("finalizeStudentDescriptive");
  assert.equal(again.descScore, 1.5, "double submit returns the same result");
  assert.equal(g.gradeCalls, calls);

  const late = g.call("submitStudentDescriptive", { questionId: g.qid(3), studentAnswer: "after submit" });
  assert.match(late.error, /already submitted/);
  const a = g.ok("getStudentPersonaAssessment");
  assert.equal(a.descPhase, "submitted");
  assert.equal(a.descriptives[0].bestScore, 1);
  assert.ok(a.descriptives[0].expectedAnswer.length > 0);
});

test("an answer still being graded blocks review and final submit; a stuck one is graded on demand", () => {
  const g = setup();
  const alloc = g.a.allocationId;
  const pending = (id, ageMs) => ({
    attemptId: id, allocationId: alloc, questionId: g.qid(0), studentUsn: USN, type: "descriptive", attemptNumber: 1,
    responseAnswer: "x", scoreAwarded: 0, progressiveHint: "Evaluation in progress...", submittedAt: new Date(Date.now() - ageMs).toISOString()
  });
  g.ctx.appendRowsBatch_("StudentQuestionAttempts", [pending("P1", 1000)]);
  const rv = g.ok("reviewStudentDescriptive");
  assert.equal(rv.pending, true);
  assert.match(g.call("finalizeStudentDescriptive").error, /still being evaluated/);

  // Older than 2 minutes: graded on demand at review (never recorded as 0 without grading)
  g.ctx.updateRow_("StudentQuestionAttempts", "attemptId", "P1", { submittedAt: new Date(Date.now() - 8 * 60 * 1000).toISOString() });
  const rv2 = g.ok("reviewStudentDescriptive");
  assert.equal(rv2.pending, false);
  assert.equal(rv2.questions[0].status, "incorrect");
  assert.equal(rv2.questions[0].canReattempt, true);
});

test("student results page hides descriptive marks and feedback until the final submit", () => {
  const g = setup();
  g.answer(0, "a full answer");
  let row = g.ok("getAssessmentResults").results.find(r => r.studentUsn === USN);
  assert.equal(row.descScore, null);
  assert.equal(row.questions, undefined, "the list carries main scores only");
  assert.equal(row.hasAudit, true);
  row = g.ok("getAssessmentResults", { allocationId: row.allocationId }).results[0]; // full view of this test
  assert.ok(row.questions.every(q => typeof q.questionText === "string"));
  const dq = row.questions.find(q => q.type === "descriptive" && q.questionId === g.qid(0));
  assert.equal(dq.scoreAwarded, null);
  assert.equal(dq.hint, "");
  g.ok("finalizeStudentDescriptive");
  row = g.ok("getAssessmentResults").results.find(r => r.studentUsn === USN);
  assert.equal(row.descScore, 1);
});

test("results: allocationIds returns those tests in full (answers PDF batches), at most 25", () => {
  const g = setup();
  g.answer(0, "a full answer");
  const row = g.ok("getAssessmentResults").results.find(r => r.studentUsn === USN);
  const got = g.ok("getAssessmentResults", { allocationIds: [row.allocationId, "NOPE"] }).results;
  assert.equal(got.length, 1);
  assert.equal(got[0].allocationId, row.allocationId);
  assert.ok(got[0].questions.length > 0, "full questions");
  const many = Array.from({ length: 30 }, (_, i) => "X" + i).concat([row.allocationId]);
  assert.equal(g.ok("getAssessmentResults", { allocationIds: many }).results.length, 0, "only the first 25 ids are used");
});
