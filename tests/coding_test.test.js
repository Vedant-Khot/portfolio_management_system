const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

const LEAD_A03 = "01FE24BCI028";
const MEMBER_A03 = "01FE24BCI029";

const SET = {
  mcqs: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ question: "What does f" + n + " do?", file: "app.py", options: ["a", "b", "c", "d"], correctIndex: n % 4, explanation: "SECRET_EXPL" })),
  codeTasks: [
    { title: "Hash lookup", prompt: "Write a hash map for orders", language: "Python", starterCode: "def h():\n    pass", modelAnswer: "SECRET_code1", rubric: ["works"] },
    { title: "Shortest path", prompt: "Dijkstra over routes", language: "Python", starterCode: "def sp():\n    pass", modelAnswer: "SECRET_code2", rubric: ["works"] },
    { title: "Free slots", prompt: "Print free slots", language: "Python", starterCode: "def fs():\n    pass", modelAnswer: "SECRET_code3", rubric: ["works"],
      examples: [{ input: "1 2", output: "3" }, { input: "2 2", output: "4" }] }
  ]
};

function setup(opts) {
  opts = opts || {};
  const props = Object.assign({ FEATURE_AI_MENTOR_ENABLED: "true", FEATURE_AI_MENTOR_STAGE_LOCKS: JSON.stringify({ 3: true }) }, opts.scriptProperties || {});
  const gas = createGas(Object.assign({}, opts, { scriptProperties: props }));
  const { ctx } = gas;
  gas.made = 0;
  gas.graded = 0;
  gas.gradeFails = false;
  ctx.readTeamRepo_ = () => ({ ok: true, url: "https://github.com/acme/shop", owner: "acme", repo: "shop", summary: "=== FILE app.py ===\ndef add(a,b): return a+b" });
  ctx.geminiKeyCandidates_ = () => ["k".repeat(39)];
  if (!opts.shuffle) { gas.realShuffle = ctx.shuffleForStudent_; ctx.shuffleForStudent_ = (t) => t; } // fixed order for the answer keys below
  ctx.callGeminiApiCascade_ = (payload) => {
    const prompt = payload.contents[0].parts[0].text;
    if (/Stage 3 \(Implementation\) GitHub test/.test(prompt)) {
      gas.made++;
      return { text: JSON.stringify(SET) };
    }
    gas.graded++;
    gas.lastGradePrompt = prompt;
    if (gas.gradeFails) throw new Error("503 busy");
    return { text: JSON.stringify({ grades: [{ score: 3.4, feedback: "Good." }, { score: 9, feedback: "Great." }, { score: 2.2, feedback: "Partly." }] }) };
  };
  return gas;
}

function login(ctx, id) {
  const res = ctx.authenticateUser_(id, "12345");
  assert.equal(res.success, true, res.message);
  return res.session.token;
}
const call = (ctx, action, payload, token) => ctx.apiDispatcher({ action, payload: payload || {}, token });
const ok = (res) => { assert.equal(res.success, true, res.error); return res.data; };
// all 10 MCQs right
const RIGHT = ["0", "1", "2", "3", "0", "1", "2", "3", "0", "1"];

test("Stage 3 GitHub test: 10 MCQ + 3 coding choices (answer one), answers hidden, MCQs marked here, the chosen one by AI, out of 20", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  const t = ok(call(ctx, "getCodingTest", {}, token));
  assert.deepEqual(Array.from(t.tasks, (x) => x.type), ["mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "code", "code", "code"]);
  assert.deepEqual(Array.from(t.tasks, (x) => x.marks), [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 10, 10, 10]);
  assert.deepEqual(Array.from(t.tasks.slice(10), (x) => x.choice), [true, true, true]);
  assert.equal(t.maxScore, 20);
  assert.ok(t.secondsLeft > 44 * 60);
  assert.doesNotMatch(JSON.stringify(t), /SECRET_|correctIndex/, "answers never reach the student");
  ok(call(ctx, "getCodingTest", {}, token));
  assert.equal(gas.made, 1, "reopening makes nothing new");
  const answers = ["0", "1", "2", "0", "", "1", "2", "3", "0", "1", "", "my code 2", "my code 3"]; // 8 right, 1 wrong, 1 blank; 2 choices written
  const done = ok(call(ctx, "submitCodingTest", { answers }, token));
  assert.equal(done.status, "graded");
  assert.deepEqual(Array.from(done.grades, (g) => g.score), [1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 3.5, 0], "only the first written choice is marked");
  assert.equal(done.grades[12].feedback, "Not chosen.");
  assert.equal(done.score, 11.5);
  assert.match(gas.lastGradePrompt, /=== TASK 1 \(code[^\n]*out of 10\)/);
  assert.doesNotMatch(gas.lastGradePrompt, /TASK 2/, "unchosen ones are not sent");
  assert.doesNotMatch(gas.lastGradePrompt, /What does f0 do/, "MCQs are not sent to the AI");
});

test("Stage 3 GitHub test: teammates get the same team set (made once); the HOD's queued set is used when ready", () => {
  const gas = setup();
  const { ctx } = gas;
  const a = ok(call(ctx, "getCodingTest", {}, login(ctx, LEAD_A03)));
  const b = ok(call(ctx, "getCodingTest", {}, login(ctx, MEMBER_A03)));
  assert.equal(gas.made, 1);
  assert.equal(JSON.stringify(a.tasks), JSON.stringify(b.tasks));
});

test("Stage 3 GitHub test: no code written -> AI not called, MCQs still marked", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  const t = ok(call(ctx, "getCodingTest", {}, token));
  const done = ok(call(ctx, "submitCodingTest", { answers: RIGHT.concat(t.tasks.slice(10).map((x) => x.starterCode)) }, token));
  assert.equal(gas.graded, 0);
  assert.equal(done.score, 10);
});

test("Stage 3 GitHub test: missing repository is explained", () => {
  const gas = setup();
  gas.ctx.readTeamRepo_ = () => ({ ok: false, error: "no repository link saved" });
  assert.match(call(gas.ctx, "getCodingTest", {}, login(gas.ctx, LEAD_A03)).error, /GitHub repository \(no repository link saved\)/);
});

test("Stage 3 GitHub test: failed AI grading stays submitted and the background grader finishes it", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", {}, token));
  gas.gradeFails = true;
  assert.equal(ok(call(ctx, "submitCodingTest", { answers: RIGHT.concat(["a", "", ""]) }, token)).status, "submitted");
  gas.gradeFails = false;
  assert.equal(ctx.gradePendingCodingTests_(Date.now() + 60000).graded, 1);
  assert.equal(ok(call(ctx, "getCodingTest", {}, token)).score, 10 + 3.5);
});

test("Stage 3 GitHub test: the 3rd tab switch submits; time over submits the saved answers", () => {
  let gas = setup(), { ctx } = gas;
  let token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", {}, token));
  ok(call(ctx, "reportCodingTabSwitch", { reason: "tab" }, token));
  ok(call(ctx, "reportCodingTabSwitch", { reason: "tab" }, token));
  assert.equal(ok(call(ctx, "reportCodingTabSwitch", { reason: "tab" }, token)).ended, true);
  assert.match(ok(call(ctx, "getCodingTest", {}, token)).proctorRemarks, /ended automatically/);

  gas = setup(); ({ ctx } = gas);
  token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", {}, token));
  ok(call(ctx, "saveCodingAnswers", { answers: ["0"] }, token));
  ctx.updateRow_("CodingTests", "studentUsn", LEAD_A03, { startedAt: new Date(Date.now() - 50 * 60000).toISOString() });
  assert.equal(ok(call(ctx, "saveCodingAnswers", { answers: ["1"] }, token)).saved, false);
  const t = ok(call(ctx, "getCodingTest", {}, token));
  assert.equal(t.status, "graded");
  assert.equal(t.score, 1);
});

test("Stage 3 GitHub test results: HOD sees correct options and model answers; students cannot", () => {
  const gas = setup();
  const { ctx } = gas;
  const student = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", {}, student));
  assert.match(call(ctx, "getCodingTestResults", {}, student).error, /403|not allowed|permission/i);
  const res = ctx.getCodingTestResults_({ role: "HOD", authenticated: true });
  assert.equal(res.tests[0].maxScore, 20);
  assert.equal(res.tests[0].tasks[1].correctIndex, 1);
  assert.match(res.tests[0].tasks[12].modelAnswer, /SECRET_code3/);
});

test("Stage 3 GitHub test: a new test cannot start while the HOD has Stage 3 locked", () => {
  const gas = setup({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true", FEATURE_AI_MENTOR_STAGE_LOCKS: JSON.stringify({ 3: false }) } });
  assert.match(call(gas.ctx, "getCodingTest", {}, login(gas.ctx, LEAD_A03)).error, /Stage 3 AI Mentor is currently locked/);
  assert.equal(gas.made, 0);
});

test("Stage 3 has no Stage Viva: the server refuses it", () => {
  const gas = setup();
  assert.match(call(gas.ctx, "getStudentPersonaAssessment", { stage: 3, persona: "systems" }, login(gas.ctx, LEAD_A03)).error, /Stage 3 has no Stage Viva/);
});

test("Stage 3 GitHub test: Run executes the student's code on the examples (onlinecompiler.io); results also go to the AI grader", () => {
  const gas = setup({ scriptProperties: { ONLINE_COMPILER_KEY: "ock_test" } });
  const { ctx } = gas;
  const sent = [];
  ctx.UrlFetchApp.fetch = (url, opt) => {
    sent.push({ url, opt });
    const b = JSON.parse(opt.payload);
    const out = b.input === "1 2" ? "3\n" : "5\n";
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ output: out, error: "", status: "success", exit_code: 0 }) };
  };
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", {}, token));
  const res = ok(call(ctx, "runCodingCode", { index: 12, code: "print(sum(map(int,input().split())))" }, token));
  assert.deepEqual(Array.from(res.results, (r) => r.passed), [true, false]);
  assert.equal(sent[0].url, "https://api.onlinecompiler.io/api/run-code-sync/");
  assert.equal(sent[0].opt.headers.Authorization, "ock_test");
  assert.equal(JSON.parse(sent[0].opt.payload).compiler, "python-3.14");
  assert.match(call(ctx, "runCodingCode", { index: 0, code: "x" }, token).error, /Only code questions/);
  ok(call(ctx, "submitCodingTest", { answers: RIGHT.concat(["", "", "print(1)"]) }, token));
  assert.match(gas.lastGradePrompt, /RESULT OF RUNNING IT ON THE EXAMPLES:\nExample 1: PASSED[\s\S]*Example 2: FAILED/);
  const runs = ok(call(ctx, "getCodingTest", {}, token)).grades[12].runs;
  assert.deepEqual(Array.from(runs, (r) => r.passed), [true, false], "run log kept for the student");
  assert.equal(runs[1].output, "5\n");
  const hod = ctx.getCodingTestResults_({ role: "HOD", authenticated: true });
  assert.equal(hod.tests[0].tasks[12].runs.length, 2, "and for staff");
});

test("an explanation the AI put in the expected output is not compared", () => {
  const { ctx } = setup();
  assert.equal(ctx.expectedOutput_("1001: [A]\n1002: [B]\n(Explanation: 1001 was seen twice.)"), "1001: [A]\n1002: [B]");
  assert.equal(ctx.expectedOutput_("42\nExplanation: sum"), "42");
  assert.equal(ctx.expectedOutput_("42"), "42");
});

test("each student's copy: MCQs and their A-D options shuffled, answer key follows, coding last", () => {
  const { ctx } = setup({ shuffle: true });
  const tasks = [0, 1, 2].map((n) => ({ type: "mcq", area: "A" + n, options: ["w" + n, "x" + n, "right" + n, "z" + n], correctIndex: 2 }))
    .concat([{ type: "code", title: "Code 1" }]);
  for (let k = 0; k < 20; k++) {
    const out = ctx.shuffleForStudent_(tasks);
    assert.equal(out.length, 4);
    assert.equal(out[3].type, "code");
    out.slice(0, 3).forEach((t, n) => {
      assert.match(t.options[t.correctIndex], /^right/);
      assert.equal(t.title, "MCQ " + (n + 1) + " · " + t.area);
    });
  }
  assert.equal(tasks[0].options[2], "right0", "the team set is not changed");
});

test("one reattempt after grading: the old test is kept as replaced, the new one counts, no third try", () => {
  const { ctx } = setup();
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", {}, token));
  assert.match(call(ctx, "reattemptCodingTest", {}, token).error, /only after your test is graded/);
  const first = ok(call(ctx, "submitCodingTest", { answers: RIGHT.concat(["print(1)", "", ""]) }, token));
  assert.equal(first.status, "graded");
  assert.equal(first.reattemptsLeft, 1);
  const again = ok(call(ctx, "reattemptCodingTest", {}, token));
  assert.equal(again.status, "in_progress");
  assert.notEqual(again.testId, first.testId);
  const second = ok(call(ctx, "submitCodingTest", { answers: [] }, token));
  assert.equal(second.reattemptsLeft, 0);
  assert.equal(ok(call(ctx, "getCodingTest", {}, token)).testId, again.testId, "the reattempt is the student's test now");
  assert.match(call(ctx, "reattemptCodingTest", {}, token).error, /already used your reattempt/);
  const hod = ctx.getCodingTestResults_({ role: "HOD", authenticated: true });
  assert.deepEqual(Array.from(hod.tests, (t) => t.status).sort(), ["graded", "replaced"]);
});
