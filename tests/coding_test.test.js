const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

const LEAD_A03 = "01FE24BCI028";
const MEMBER_A03 = "01FE24BCI029";
const TYPES = ["complete_function", "new_logic", "fix_bug", "write_query"];

function setup(opts) {
  const gas = createGas(Object.assign({ scriptProperties: { CODING_TEST_OPEN: "A" } }, opts || {}));
  const { ctx } = gas;
  gas.made = 0;
  gas.graded = 0;
  gas.gradeFails = false;
  ctx.readTeamRepo_ = () => ({ ok: true, owner: "acme", repo: "shop", summary: "=== FILE app.py ===\ndef add(a,b): return a+b" });
  ctx.geminiKeyCandidates_ = () => ["k".repeat(39)];
  ctx.callGeminiApiCascade_ = (payload) => {
    const prompt = payload.contents[0].parts[0].text;
    if (/setting a proctored coding test/.test(prompt)) {
      gas.made++;
      gas.lastMakePrompt = prompt;
      return { text: JSON.stringify({ tasks: TYPES.map(t => ({ type: t, file: "app.py", language: "Python", prompt: "Do " + t,
        starterCode: "def f():\n    pass", modelAnswer: "SECRET_" + t, rubric: ["works"] })) }) };
    }
    gas.graded++;
    if (gas.gradeFails) throw new Error("503 busy");
    return { text: JSON.stringify({ grades: TYPES.map(() => ({ score: 2.4, feedback: "Good." })) }) };
  };
  return gas;
}

function login(ctx, id) {
  const res = ctx.authenticateUser_(id, "12345");
  assert.equal(res.success, true, res.message);
  return res.session.token;
}
const call = (ctx, action, payload, token) => ctx.apiDispatcher({ action, payload: payload || {}, token });
const ok = res => { assert.equal(res.success, true, res.error); return res.data; };

test("Coding Test: 4 tasks from the repo, answers hidden, saved, submitted and graded out of 10", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  assert.equal(ok(call(ctx, "getCodingTestStatus", {}, token)).open, true);
  const t = ok(call(ctx, "getCodingTest", {}, token));
  assert.deepEqual(Array.from(t.tasks, x => x.type), TYPES);
  assert.equal(t.status, "in_progress");
  assert.ok(t.secondsLeft > 39 * 60);
  assert.doesNotMatch(JSON.stringify(t), /SECRET_/, "model answers never reach the student");
  // reopening gives the same test, no new AI call
  ok(call(ctx, "getCodingTest", {}, token));
  assert.equal(gas.made, 1);
  assert.equal(ok(call(ctx, "saveCodingAnswers", { answers: ["a", "b", "", "d"] }, token)).saved, true);
  const done = ok(call(ctx, "submitCodingTest", { answers: ["a1", "b1", "", "d1"] }, token));
  assert.equal(done.status, "graded");
  assert.deepEqual(Array.from(done.grades, g => g.score), [2.5, 2.5, 0, 2.5], "rounded to 0.5; empty answer is 0");
  assert.equal(done.score, 7.5);
  assert.equal(done.maxScore, 10);
  // after submit nothing more is saved
  assert.equal(ok(call(ctx, "saveCodingAnswers", { answers: ["x"] }, token)).saved, false);
});

test("Coding Test: teammates are told which tasks the team already got", () => {
  const gas = setup();
  const { ctx } = gas;
  ok(call(ctx, "getCodingTest", {}, login(ctx, LEAD_A03)));
  ok(call(ctx, "getCodingTest", {}, login(ctx, MEMBER_A03)));
  assert.equal(gas.made, 2);
  assert.match(gas.lastMakePrompt, /Do complete_function/);
});

test("Coding Test: closed for divisions the HOD has not opened", () => {
  const gas = setup({ scriptProperties: { CODING_TEST_OPEN: "B" } });
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  assert.equal(ok(call(ctx, "getCodingTestStatus", {}, token)).open, false);
  assert.match(call(ctx, "getCodingTest", {}, token).error, /not open/);
});

test("Coding Test: missing repository is explained", () => {
  const gas = setup();
  gas.ctx.readTeamRepo_ = () => ({ ok: false, error: "no repository link saved" });
  assert.match(call(gas.ctx, "getCodingTest", {}, login(gas.ctx, LEAD_A03)).error, /GitHub repository \(no repository link saved\)/);
});

test("Coding Test: failed AI grading stays submitted and the background grader finishes it", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", {}, token));
  gas.gradeFails = true;
  assert.equal(ok(call(ctx, "submitCodingTest", { answers: ["a", "b", "c", "d"] }, token)).status, "submitted");
  gas.gradeFails = false;
  const r = ctx.gradePendingCodingTests_(Date.now() + 60000);
  assert.equal(r.graded, 1);
  assert.equal(ok(call(ctx, "getCodingTest", {}, token)).score, 10);
});

test("Coding Test: the 3rd tab switch submits the test", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", {}, token));
  assert.equal(ok(call(ctx, "reportCodingTabSwitch", { reason: "tab", answers: ["a"] }, token)).ended, false);
  ok(call(ctx, "reportCodingTabSwitch", { reason: "tab" }, token));
  assert.equal(ok(call(ctx, "reportCodingTabSwitch", { reason: "tab" }, token)).ended, true);
  const t = ok(call(ctx, "getCodingTest", {}, token));
  assert.equal(t.status, "graded");
  assert.match(t.proctorRemarks, /ended automatically/);
});

test("Coding Test: time over is submitted with the saved answers", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", {}, token));
  ok(call(ctx, "saveCodingAnswers", { answers: ["saved"] }, token));
  ctx.updateRow_("CodingTests", "studentUsn", LEAD_A03, { startedAt: new Date(Date.now() - 50 * 60000).toISOString() });
  assert.equal(ok(call(ctx, "saveCodingAnswers", { answers: ["late"] }, token)).saved, false);
  const t = ok(call(ctx, "getCodingTest", {}, token));
  assert.equal(t.status, "graded");
  assert.equal(t.answers[0], "saved");
});

test("Coding Test results: HOD sees code and model answers, opens divisions; students cannot", () => {
  const gas = setup();
  const { ctx } = gas;
  const student = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", {}, student));
  assert.match(call(ctx, "getCodingTestResults", {}, student).error, /403|not allowed|permission/i);
  assert.match(call(ctx, "setCodingTestOpen", { divisions: ["A"] }, student).error, /403|not allowed|permission/i);
  const hod = { role: "HOD", authenticated: true };
  const res = ctx.getCodingTestResults_(hod);
  assert.equal(res.tests.length, 1);
  assert.match(res.tests[0].tasks[0].modelAnswer, /SECRET_/);
  assert.deepEqual(Array.from(ctx.setCodingTestOpen_(hod, { divisions: ["b", "x1", "A"] }).openDivisions), ["B", "A"]);
});
