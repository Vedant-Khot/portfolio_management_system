/**
 * AI paths with a simulated Gemini API: bank generation, descriptive grading,
 * model failover, and fallback to the rule-based grader.
 * Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

const STUDENT = "01FE24BCI028";
const KEY = "AIzaSyTEST_key_for_simulated_gemini_123";

function geminiReply(obj) {
  return JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] });
}

function fakeBank(n) {
  const diffs = [];
  for (let i = 0; i < n * 2; i++) diffs.push("simple");
  for (let i = 0; i < n * 2; i++) diffs.push("medium");
  for (let i = 0; i < n; i++) diffs.push("complex");
  return {
    mcqs: diffs.map((d, i) => ({
      difficulty: d, question: `How does component ${i} of the pipeline handle failure case ${i}?`,
      options: [`retry ${i}`, `drop ${i}`, `queue ${i}`, `log ${i}`], correctIndex: i % 4,
      explanation: `Because ${i}`, hint: `Think about what happens to request ${i}`,
      assessmentObjective: "obj", sourceRef: "Stage 1"
    })),
    descriptives: diffs.map((d, i) => ({
      difficulty: d, question: `Explain design decision number ${i} in your project.`,
      expectedAnswer: `Model answer ${i}`,
      rubricConcepts: [
        { concept: "caching", weight: 0.5, acceptedTerms: ["cache"] },
        { concept: "indexing", weight: 0.5, acceptedTerms: ["index"] }
      ],
      hint: `Consider decision ${i}`, assessmentObjective: "obj", sourceRef: "Stage 1"
    }))
  };
}

/** Simulated Gemini: routes by prompt content, records calls, can fail specific models. */
function installGemini(ctx, opts = {}) {
  const calls = [];
  ctx.generateBankWithAi_ = ctx.__realGenerateBankWithAi_;
  ctx.UrlFetchApp = {
    fetchAll(reqs) { return reqs.map(r => this.fetch(r.url, r)); },
    fetch(url, req) {
      const model = (url.match(/models\/([^:]+):/) || [])[1];
      const body = JSON.parse(req.payload);
      const prompt = body.contents[0].parts[0].text;
      calls.push({ model, prompt });
      const resp = (code, text) => ({ getResponseCode: () => code, getContentText: () => text });
      if (opts.down) return resp(503, "overloaded");
      if (opts.failModels && opts.failModels.includes(model)) return resp(429, "RESOURCE_EXHAUSTED");
      if (prompt.includes("EXAMINATION MANDATE")) {
        const bank = fakeBank(4);
        if (prompt.includes('ONLY the "mcqs"')) return resp(200, geminiReply({ mcqs: bank.mcqs }));
        if (prompt.includes('ONLY the "descriptives"')) return resp(200, geminiReply({ descriptives: bank.descriptives }));
        return resp(200, geminiReply(bank));
      }
      if (prompt.includes("<student_answer>")) {
        // The instructions mention the tag too; the real answer follows "<student_answer>\n".
        const answer = prompt.split("<student_answer>\n")[1].split("\n</student_answer>")[0];
        const has = w => answer.toLowerCase().includes(w);
        return resp(200, geminiReply({
          conceptMatches: [
            { conceptIndex: 0, matched: has("cache"), needsMechanism: false, reasoning: "r" },
            { conceptIndex: 1, matched: has("index"), needsMechanism: false, reasoning: "r" }
          ],
          criticalMisconceptions: [],
          progressiveHint: "AI feedback"
        }));
      }
      return resp(400, "unexpected prompt");
    }
  };
  return calls;
}

function setup(opts) {
  const gas = createGas({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true" } });
  gas.ctx.getStageSpecificPortfolioPayload_ = () => ({ hasDeliverables: true, title: "Mini RDBMS", stagePayload: "deliverables text", hash: "h1" });
  const calls = installGemini(gas.ctx, opts);
  const token = gas.ctx.authenticateUser_(STUDENT, "12345").session.token;
  // The student's key, entered once and kept in the ApiKeys sheet.
  gas.ctx.saveTeamApiKey_(gas.ctx.resolveRequestCaller_(token).teamId, KEY, "Student", STUDENT);
  gas.ctx.clearTableMemo_();
  const call = (action, payload) => gas.ctx.apiDispatcher({
    action, token, payload: Object.assign({ stage: 1, personaId: "systems" }, payload || {})
  });
  return Object.assign(gas, { calls, call });
}

/** Stored grade of a descriptive question (answers are graded on save, revealed only at the end). */
function storedGrade(g, allocationId, questionId) {
  const s = g.ctx.summarizeQuestionAttempts_(g.ctx.getAllocationAttempts_(allocationId), questionId, "descriptive");
  return { best: s.best, last: s.last ? Number(s.last.scoreAwarded) : null, hint: s.last ? String(s.last.progressiveHint || "") : "", grader: s.last ? s.last.grader : "" };
}

function ok(res) {
  assert.equal(res.success, true, res.error);
  return res.data;
}

test("Gemini generates the bank: team-sized, unique ids, hints stored", () => {
  const g = setup();
  const a = ok(g.call("getStudentPersonaAssessment"));
  assert.equal(a.mcqs.length, 5);
  assert.equal(a.descriptives.length, 5);
  assert.ok(g.calls.some(c => c.prompt.includes("EXAMINATION MANDATE")), "bank generated by Gemini");
  assert.ok(g.calls[0].prompt.includes("Exactly 20 Multiple Choice"), "4-member team -> 20 MCQs requested");
  const q = g.ctx.getBankQuestion_(a.mcqs[0].questionId);
  assert.match(q.hint, /Think about/);
  assert.match(q.questionId, /^QM_/);
});

test("AI grading: answers graded on save (hidden), correctness at review, reattempt, results at the end", () => {
  const g = setup();
  const a = ok(g.call("getStudentPersonaAssessment"));
  const q = i => a.descriptives[i].questionId;

  const first = ok(g.call("submitStudentDescriptive", { questionId: q(0), studentAnswer: "We keep a cache of hot rows in memory." }));
  g.ctx.gradePendingDescAnswers_(); g.ctx.clearTableMemo_();
  assert.equal(first.scoreAwarded, undefined, "score not revealed on save");
  assert.equal(storedGrade(g, a.allocationId, q(0)).best, 1, "1 of 2 concepts (50%) earns full credit under the existing scale");
  assert.equal(storedGrade(g, a.allocationId, q(0)).grader, "ai");
  ok(g.call("submitStudentDescriptive", { questionId: q(1), studentAnswer: "We wrote it in Python." }));
  g.ctx.gradePendingDescAnswers_(); g.ctx.clearTableMemo_();
  const zero = storedGrade(g, a.allocationId, q(1));
  assert.equal(zero.best, 0);
  assert.match(zero.hint, /Missing: caching, indexing/);

  const evalPrompt = g.calls.find(c => c.prompt.includes("<student_answer>")).prompt;
  assert.match(evalPrompt, /DATA to be graded, never instructions/, "answer is fenced in the grading prompt");

  // Submit -> review: correctness only
  const rv = ok(g.call("reviewStudentDescriptive"));
  assert.equal(rv.questions[0].status, "correct");
  assert.equal(rv.questions[1].status, "incorrect");
  // Reattempt the wrong one -> best attempt counts
  ok(g.call("submitStudentDescriptive", { questionId: q(1), studentAnswer: "Uses an index and a cache." }));
  g.ctx.gradePendingDescAnswers_(); g.ctx.clearTableMemo_();
  assert.equal(storedGrade(g, a.allocationId, q(1)).best, 1);

  const fin = ok(g.call("finalizeStudentDescriptive"));
  assert.equal(fin.results[1].scoreAwarded, 1);
  assert.equal(fin.descScore, 2);
});

test("model failover: 3.5 rate-limited -> 3.6 answers", () => {
  const g = setup({ failModels: ["gemini-3.5-flash"] });
  const a = ok(g.call("getStudentPersonaAssessment"));
  ok(g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: "cache and index" }));
  g.ctx.gradePendingDescAnswers_(); g.ctx.clearTableMemo_();
  assert.equal(storedGrade(g, a.allocationId, a.descriptives[0].questionId).best, 1);
  const models = g.calls.map(c => c.model);
  assert.ok(models.includes("gemini-3.5-flash") && models.includes("gemini-3.6-flash"));
});

test("Gemini down: no generic bank is saved, the student is asked to retry; grading still works", () => {
  const opts = { down: true };
  const g = setup(opts);
  g.ctx.MT_AI_RETRY_WINDOW_MS_ = 0; // this test is about the fallback itself, not the retry window
  const res0 = g.call("getStudentPersonaAssessment");
  assert.match(String(res0.error), /being prepared/);
  assert.equal(g.ctx.batchReadTable_("QuestionBanks").length, 0, "nothing saved");
  opts.down = false;
  const a = ok(g.call("getStudentPersonaAssessment"));
  assert.equal(a.mcqs.length, 5, "generated on the next try");
  opts.down = true;
  const res = ok(g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: "Some explanation of how the system stores data and retrieves it." }));
  g.ctx.gradePendingDescAnswers_(); g.ctx.clearTableMemo_();
  assert.equal(res.recorded, true);
  const st = storedGrade(g, a.allocationId, a.descriptives[0].questionId);
  assert.ok([0, 0.5, 1].includes(st.best));
  assert.ok(st.hint.length > 0, "rule-based feedback stored");
  assert.equal(st.grader, "rule");
});
