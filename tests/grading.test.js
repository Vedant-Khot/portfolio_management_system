/**
 * Descriptive grading integrity: reused answers, off-topic answers, fallback strictness.
 * Reproduces a real case: one generic answer submitted for 5 different questions.
 * Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

const GENERIC = `In the Mini Kernel with Process, Memory & File Management, input validation acts as a boundary defense by checking every request before allowing it to access kernel resources.
1. Process Validation: Checks process identity and valid state transitions before execution.
2. Memory Validation: Rejects invalid memory requests and prevents unsafe allocation or double-free operations.
3. File Validation: Checks file availability and permissions before read/write operations.
4. Service Validation: Ensures only supported requests pass through the kernel-service interface.
5. Error Handling: Invalid requests are rejected without corrupting existing kernel data or resource states.`;

function setup(gemini) {
  const g = createGas({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true" } });
  g.ctx.getStageSpecificPortfolioPayload_ = () => ({ hasDeliverables: true, title: "Mini Kernel" });
  if (gemini) {
    g.ctx.UrlFetchApp = {
      fetchAll(reqs) { return reqs.map(r => this.fetch(r.url, r)); },
      fetch(url, req) {
        const text = gemini(JSON.parse(req.payload).contents[0].parts[0].text);
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(text) }] } }] }) };
      }
    };
  }
  const token = g.ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  if (gemini) { g.ctx.saveTeamApiKey_("A-03", "k".repeat(30), "Student", "01FE24BCI028"); g.ctx.clearTableMemo_(); }
  g.call = (action, p) => g.ctx.apiDispatcher({ action, token, payload: Object.assign({ stage: 1, personaId: "systems" }, p) });
  return g;
}

test("the same answer cannot be reused for another question", () => {
  const g = setup();
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const first = g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: GENERIC });
  assert.equal(first.success, true, first.error);

  for (let i = 1; i < 5; i++) {
    const r = g.call("submitStudentDescriptive", { questionId: a.descriptives[i].questionId, studentAnswer: GENERIC });
    assert.equal(r.success, false);
    assert.match(r.error, /same answer you gave for Question 1/);
  }
  // Lightly edited copy is still caught
  const tweaked = g.call("submitStudentDescriptive", { questionId: a.descriptives[1].questionId, studentAnswer: GENERIC + " This keeps the kernel safe." });
  assert.match(tweaked.error, /same answer/);

  const after = g.call("getStudentPersonaAssessment", {}).data;
  assert.ok(after.descriptives.slice(1).every(d => d.attemptsCount === 0), "rejected reuse does not use an attempt");
});

test("AI relevance gate: an answer that does not address the question scores 0", () => {
  const g = setup(prompt => {
    if (prompt.includes("EXAMINATION MANDATE")) return { mcqs: [], descriptives: [] };
    // AI judges the generic kernel overview as not answering the specific question
    return {
      answersQuestion: false,
      relevanceReason: "General overview of input validation; does not explain what was asked.",
      conceptMatches: [{ conceptIndex: 0, matched: true }, { conceptIndex: 1, matched: true }],
      criticalMisconceptions: [], progressiveHint: "x"
    };
  });
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const r = g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: GENERIC });
  assert.equal(r.success, true, r.error);
  g.ctx.gradePendingDescAnswers_(); g.ctx.clearTableMemo_();
  // Graded in the background but not revealed; the stored attempt holds the result
  assert.equal(r.data.scoreAwarded, undefined);
  const st = g.ctx.summarizeQuestionAttempts_(g.ctx.getAllocationAttempts_(a.allocationId), a.descriptives[0].questionId, "descriptive");
  assert.equal(st.best, 0, "concept matches ignored when the answer is off-topic");
  assert.match(String(st.last.progressiveHint), /does not address this specific question/);
  // The student gets a fixed short reason, never the AI's own notes
  const fin = g.call("finalizeStudentDescriptive", {}).data;
  assert.equal(fin.results[0].hint, "Your answer does not respond to what this question asks.");
  assert.doesNotMatch(fin.results[0].hint, /input validation/);
});

test("a wrong answer shows the AI's short reason, never the missing concepts", () => {
  let evalPrompt = "";
  const g = setup(prompt => {
    if (prompt.includes("EXAMINATION MANDATE")) return { mcqs: [], descriptives: [] };
    evalPrompt = prompt;
    return {
      answersQuestion: true, relevanceReason: "",
      conceptMatches: [{ conceptIndex: 0, matched: false }, { conceptIndex: 1, matched: false }],
      criticalMisconceptions: [], progressiveHint: "x",
      studentReason: "You named the idea but did not explain how it works."
    };
  });
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const qid = a.descriptives[0].questionId;
  g.call("submitStudentDescriptive", { questionId: qid, studentAnswer: "It checks each request before the kernel runs it, so bad input is rejected early." });
  g.ctx.gradePendingDescAnswers_(); g.ctx.clearTableMemo_();
  assert.match(evalPrompt, /studentReason/);
  assert.match(evalPrompt, /NEVER state the correct answer/);
  const st = g.ctx.summarizeQuestionAttempts_(g.ctx.getAllocationAttempts_(a.allocationId), qid, "descriptive");
  assert.match(String(st.last.progressiveHint), /Missing: .+ • Why: You named the idea/, "faculty keep the full rubric note");
  for (let i = 1; i < 5; i++) {
    g.call("submitStudentDescriptive", { questionId: a.descriptives[i].questionId, studentAnswer: "Answer number " + i + " explains a different idea in its own words here." });
  }
  g.ctx.gradePendingDescAnswers_(); g.ctx.clearTableMemo_();
  const rev = g.call("reviewStudentDescriptive", {});
  assert.equal(rev.success, true, rev.error);
  const q = rev.data.questions.find(x => x.questionId === qid);
  assert.equal(q.status, "incorrect");
  assert.equal(q.hint, "You named the idea but did not explain how it works.");
  assert.doesNotMatch(q.hint, /Missing|Credited/);
});

test("AI prompt asks for the relevance decision", () => {
  let seen = "";
  const g = setup(prompt => {
    if (prompt.includes("EXAMINATION MANDATE")) return { mcqs: [], descriptives: [] };
    seen = prompt;
    return { answersQuestion: true, relevanceReason: "", conceptMatches: [{ conceptIndex: 0, matched: true }], criticalMisconceptions: [], progressiveHint: "" };
  });
  const a = g.call("getStudentPersonaAssessment", {}).data;
  g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: "We store each block in a cache because reads repeat." });
  g.ctx.gradePendingDescAnswers_();
  assert.match(seen, /RELEVANCE GATE/);
  assert.doesNotMatch(seen, /gives a practical explanation of what their system does, mark matched = true/);
});

test("keyword fallback: off-topic gets 0, partial coverage capped at 0.5", () => {
  const { ctx } = createGas();
  const q = {
    questionText: "How does your buffer pool decide which page to evict?",
    rubricConceptsJson: JSON.stringify([
      { concept: "eviction policy", weight: 0.5, acceptedTerms: ["lru", "evict"] },
      { concept: "dirty page write-back", weight: 0.5, acceptedTerms: ["dirty", "write back"] }
    ])
  };
  const off = ctx.evaluateDescriptiveAnswer_(q, "Our kernel validates every request because safety matters.", "", "A-03");
  assert.equal(off.scoreAwarded, 0);
  assert.equal(off.grader, "rule");
  const partial = ctx.evaluateDescriptiveAnswer_(q, "The buffer pool uses LRU to evict the least recently used page because it is unlikely to be needed.", "", "A-03");
  assert.equal(partial.scoreAwarded, 0.5, "one of two concepts via fallback is capped at 0.5");
  const full = ctx.evaluateDescriptiveAnswer_(q, "The buffer pool uses LRU to evict pages, and dirty pages are written back before eviction because changes must not be lost.", "", "A-03");
  assert.equal(full.scoreAwarded, 1);
});

test("faculty audit flags answers reused across questions (existing data)", () => {
  const g = setup();
  const a = g.call("getStudentPersonaAssessment", {}).data;
  // Simulate attempts recorded before this fix: same text on two questions, full marks
  g.ctx.appendRowsBatch_("StudentQuestionAttempts", [0, 1].map(i => ({
    attemptId: "OLD" + i, allocationId: a.allocationId, questionId: a.descriptives[i].questionId,
    studentUsn: "01FE24BCI028", type: "descriptive", attemptNumber: 1, responseAnswer: GENERIC,
    isCorrect: true, scoreAwarded: 1, progressiveHint: "", submittedAt: "2026-11-24"
  })));
  const hod = g.ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  const res = g.ctx.apiDispatcher({ action: "getAssessmentResults", token: hod, payload: {} }).data;
  const row = res.results.find(r => r.studentUsn === "01FE24BCI028");
  const d = g.ctx.apiDispatcher({ action: "getAssessmentResults", token: hod, payload: { allocationId: row.allocationId } }).data.results[0].questions.filter(q => q.type === "descriptive");
  assert.equal(d[0].duplicateOf, 2);
  assert.equal(d[1].duplicateOf, 1);
});

test("faculty edit sets the question's mark exactly; only their own students", () => {
  const g = setup();
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const qid = a.descriptives[0].questionId;
  // Two earlier attempts: 1.0 then 0 (best = 1)
  g.ctx.appendRowsBatch_("StudentQuestionAttempts", [
    { attemptId: "T1", allocationId: a.allocationId, questionId: qid, studentUsn: "01FE24BCI028", type: "descriptive", attemptNumber: 1, responseAnswer: "first", scoreAwarded: 1, isCorrect: true },
    { attemptId: "T2", allocationId: a.allocationId, questionId: qid, studentUsn: "01FE24BCI028", type: "descriptive", attemptNumber: 2, responseAnswer: "second", scoreAwarded: 0, isCorrect: false }
  ]);
  const hodToken = g.ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  const edit = (token, attemptId, newScore) => g.ctx.apiDispatcher({ action: "overrideFacultyDescriptiveScore", token, payload: { attemptId, newScore, reason: "reviewed" } });

  // Lowering via the 2nd attempt must still bring the question to 0.5 (not stay at best=1)
  const r = edit(hodToken, "T2", 0.5);
  assert.equal(r.success, true, r.error);
  assert.equal(r.data.originalScore, 1);
  const results = g.ctx.apiDispatcher({ action: "getAssessmentResults", token: hodToken, payload: {} }).data;
  const row = results.results.find(x => x.allocationId === a.allocationId);
  const dq = g.ctx.apiDispatcher({ action: "getAssessmentResults", token: hodToken, payload: { allocationId: row.allocationId } }).data.results[0].questions.find(x => x.questionId === qid);
  assert.equal(dq.scoreAwarded, 0.5);
  assert.equal(dq.facultyEdited, true);
  assert.equal(row.descScore, 0.5);

  // Raising works too
  assert.equal(edit(hodToken, "T2", 1).success, true);
  // A faculty member who does not guide team A-03 cannot edit
  const other = g.ctx.authenticateUser_("msjyothipatil@kletech.ac.in", "cseai@123").session.token; // guides A-01
  assert.match(edit(other, "T2", 0).error, /^403/);
});
