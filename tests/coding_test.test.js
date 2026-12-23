const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

const LEAD_A03 = "01FE24BCI028";
const MEMBER_A03 = "01FE24BCI029";

const REPO = "=== FILE app.py ===\ndef find(xs, t):\n    for i, x in enumerate(xs):\n        if x == t:\n            return i\n    return -1\n" +
  "=== FILE store.py ===\ndef save(items):\n    out = []\n    for it in items:\n        out.append(it)\n    return out\n";
const SET = {
  mcqs: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ question: "What does f" + n + " do?", file: "app.py", options: ["a", "b", "c", "d"], correctIndex: n % 4, explanation: "SECRET_EXPL" })),
  codeTasks: [
    { title: "Hash lookup", prompt: "Write a hash map for orders", language: "Python", starterCode: "def h():\n    pass", modelAnswer: "SECRET_code1", rubric: ["works"] },
    { title: "Shortest path", prompt: "Dijkstra over routes", language: "Python", starterCode: "def sp():\n    pass", modelAnswer: "SECRET_code2", rubric: ["works"] },
    { title: "Free slots", prompt: "Print free slots", language: "Python", starterCode: "def fs():\n    pass", modelAnswer: "SECRET_code3", rubric: ["works"],
      examples: [{ input: "1 2", output: "3" }, { input: "2 2", output: "4" }] }
  ],
  modTasks: [
    { file: "app.py", snippet: "def find(xs, t):\n    for i, x in enumerate(xs):\n        if x == t:\n            return i\n    return -1", instruction: "Use binary search instead of the linear search.", checks: ["halves the range"], hint: "xs is sorted", language: "Python" },
    { file: "store.py", snippet: "def save(items):\n    out = []\n    for it in items:\n        out.append(it)\n    return out", instruction: "Store the items in a dict by id.", checks: ["uses a dict"], hint: "", language: "Python" },
    { file: "ghost.py", snippet: "def made_up():\n    invented = True\n    return invented\n    # nowhere", instruction: "x", checks: [] } // not in the repo: dropped
  ]
};

function setup(opts) {
  opts = opts || {};
  const props = Object.assign({ FEATURE_AI_MENTOR_ENABLED: "true", FEATURE_AI_MENTOR_STAGE_LOCKS: JSON.stringify({ 3: true }), STAGE3_REAL_OPEN: "true" }, opts.scriptProperties || {});
  const gas = createGas(Object.assign({}, opts, { scriptProperties: props }));
  const { ctx } = gas;
  ctx.MOCK_CLOSES_ = "2999-01-01T00:00:00Z";
  gas.made = 0;
  gas.graded = 0;
  gas.gradeFails = false;
  ctx.readTeamRepo_ = () => ({ ok: true, url: "https://github.com/acme/shop", owner: "acme", repo: "shop", summary: REPO });
  ctx.teamRepoUrl_ = () => "https://github.com/acme/shop";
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
const A = { part: "A" }, B = { part: "B" }, C = { part: "C" };
const RIGHT = ["0", "1", "2", "3", "0", "1", "2", "3", "0", "1"]; // all 10 MCQs right
const B_STARTERS = ["def h():\n    pass", "def sp():\n    pass", "def fs():\n    pass"];

test("Part A: 10 MCQs, 10 minutes, proctored, marked here (no AI), out of 10, no reattempt", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  const t = ok(call(ctx, "getCodingTest", A, token));
  assert.equal(t.part, "A");
  assert.equal(t.proctored, true);
  assert.deepEqual(Array.from(t.tasks, (x) => x.type), Array(10).fill("mcq"));
  assert.equal(t.maxScore, 10);
  assert.ok(t.secondsLeft > 9 * 60 && t.secondsLeft <= 10 * 60);
  assert.doesNotMatch(JSON.stringify(t), /SECRET_|correctIndex/, "answers never reach the student");
  assert.match(call(ctx, "getCodingTest", {}, token).error, /Choose a part \(A to E\)/);
  const done = ok(call(ctx, "submitCodingTest", { part: "A", answers: ["0", "1", "2", "0", "", "1", "2", "3", "0", "1"] }, token));
  assert.equal(done.status, "graded");
  assert.equal(done.score, 8);
  assert.equal(gas.graded, 0);
  assert.equal(done.reattemptsLeft, 0);
  assert.match(call(ctx, "reattemptCodingTest", A, token).error, /no reattempt/);
});

test("Part B: 3 coding choices, any 2 marked by the AI, the third not chosen, out of 20, 45 minutes", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  const t = ok(call(ctx, "getCodingTest", B, token));
  assert.deepEqual(Array.from(t.tasks, (x) => x.type), ["code", "code", "code"]);
  assert.deepEqual(Array.from(t.tasks, (x) => x.pick), [2, 2, 2]);
  assert.equal(t.maxScore, 20);
  assert.ok(t.secondsLeft > 44 * 60);
  const made = gas.made;
  ok(call(ctx, "getCodingTest", B, token));
  assert.equal(gas.made, made, "reopening makes nothing new");
  const done = ok(call(ctx, "submitCodingTest", { part: "B", answers: ["", "my code 2", "my code 3"] }, token));
  assert.deepEqual(Array.from(done.grades, (g) => g.score), [0, 3.5, 9]);
  assert.equal(done.grades[0].feedback, "Not chosen.");
  assert.equal(done.score, 12.5);
  assert.match(gas.lastGradePrompt, /=== TASK 1 \(code[^\n]*out of 10\)[\s\S]*=== TASK 2/);
  assert.doesNotMatch(gas.lastGradePrompt, /TASK 3/, "the unchosen one is not sent");
});

test("each student gets their own Part A + B set, told what teammates already got; Part C stays from the team set", () => {
  const gas = setup();
  const { ctx } = gas;
  const prompts = [], real = ctx.callGeminiApiCascade_;
  ctx.callGeminiApiCascade_ = (p) => { prompts.push(p.contents[0].parts[0].text); return real(p); };
  ok(call(ctx, "getCodingTest", B, login(ctx, LEAD_A03)));
  ok(call(ctx, "getCodingTest", A, login(ctx, LEAD_A03)));
  assert.equal(gas.made, 2, "team set + the lead's own set (A reuses it)");
  ok(call(ctx, "getCodingTest", B, login(ctx, MEMBER_A03)));
  assert.equal(gas.made, 3, "the member's own set");
  const last = prompts[prompts.length - 1];
  assert.match(last, /THIS SET IS FOR ONE STUDENT ONLY \(01FE24BCI029\)/);
  assert.match(last, /ALREADY USED:[\s\S]*Write a hash map for orders/, "teammates' questions are listed to avoid");
  assert.doesNotMatch(last, /\n4\. /, "no Part C tasks in a student set");
  assert.ok(ctx.srqDone_("A-03", LEAD_A03) && ctx.srqDone_("A-03", MEMBER_A03));
});

test("Part B: no code written -> AI not called, 0", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", B, token));
  const done = ok(call(ctx, "submitCodingTest", { part: "B", answers: B_STARTERS }, token));
  assert.equal(gas.graded, 0);
  assert.equal(done.score, 0);
});

test("missing repository is explained", () => {
  const gas = setup();
  gas.ctx.readTeamRepo_ = () => ({ ok: false, error: "no repository link saved" });
  assert.match(call(gas.ctx, "getCodingTest", A, login(gas.ctx, LEAD_A03)).error, /GitHub repository \(no repository link saved\)/);
});

test("Part B: failed AI grading stays submitted and the background grader finishes it", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", B, token));
  gas.gradeFails = true;
  assert.equal(ok(call(ctx, "submitCodingTest", { part: "B", answers: ["a", "", ""] }, token)).status, "submitted");
  gas.gradeFails = false;
  assert.equal(ctx.gradePendingCodingTests_(Date.now() + 60000).graded, 1);
  assert.equal(ok(call(ctx, "getCodingTest", B, token)).score, 3.5);
});

test("the screen's last warning (final) ends the test even if the server missed an earlier one", () => {
  const { ctx } = setup();
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", A, token));
  ok(call(ctx, "reportCodingTabSwitch", { part: "A", reason: "tab" }, token)); // the 2nd never arrived
  const r = ok(call(ctx, "reportCodingTabSwitch", { part: "A", reason: "tab", final: true }, token));
  assert.equal(r.ended, true);
  ctx.clearTableMemo_();
  assert.equal(ctx.getSheetRows_("CodingTests").find(x => x.part === "A").status, "submitted");
});

test("Part B: every coding answer written is marked; the best 2 of the 3 count", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", A, token));
  ok(call(ctx, "submitCodingTest", { part: "A", answers: RIGHT }, token));
  ok(call(ctx, "getCodingTest", B, token));
  const done = ok(call(ctx, "submitCodingTest", { part: "B", answers: ["print(1)", "print(2)", "print(3)"] }, token));
  assert.equal(done.score, 12.5, "9 + 3.5 count; the 2 is left out");
  assert.match(done.grades[2].feedback, /Not counted: only your best 2/);
  assert.equal(done.grades[2].score, 0);
});

test("new round: finished real attempts are hidden, the sets are made again, the best attempt counts", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", A, token));
  ok(call(ctx, "submitCodingTest", { part: "A", answers: RIGHT }, token)); // 10 / 10
  const made = gas.made;
  assert.throws(() => ctx.newStage3RoundB(), /403/, "web visitors cannot run it");
  gas.session.active = "owner@example.com";
  const preview = ctx.newStage3Round_("A", false);
  assert.equal(preview.attemptsHidden, 1);
  ctx.clearTableMemo_();
  assert.equal(ok(call(ctx, "getCodingTest", A, token)).status, "graded", "preview changes nothing");
  ctx.newStage3Round_("A", true);
  ctx.clearTableMemo_();
  const again = ok(call(ctx, "getCodingTest", A, token));
  assert.equal(again.status, "in_progress", "a new attempt opens even though Part A has 1 attempt");
  assert.ok(gas.made > made, "new questions were made");
  ok(call(ctx, "submitCodingTest", { part: "A", answers: Array(10).fill("") }, token)); // 0 this time
  const hod = ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  const mine = ok(call(ctx, "getCodingTestResults", {}, hod)).tests.filter(t => t.part === "A");
  assert.equal(JSON.stringify(mine.map(t => [t.status, t.score, t.counted]).sort()), JSON.stringify([["earlier", 10, true], ["graded", 0, false]]));
});

test("leaving the results screen removes the reattempt; the score stands", () => {
  const { ctx } = setup();
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", A, token));
  ok(call(ctx, "submitCodingTest", { part: "A", answers: RIGHT }, token));
  ok(call(ctx, "getCodingTest", B, token));
  const done = ok(call(ctx, "submitCodingTest", { part: "B", answers: ["print(1)", "", ""] }, token));
  assert.equal(done.reattemptsLeft, 1);
  assert.equal(ok(call(ctx, "forfeitCodingReattempt", { part: "B", reason: "left full screen" }, token)).changed, true);
  ctx.clearTableMemo_();
  const after = ok(call(ctx, "getCodingTest", B, token));
  assert.equal(after.reattemptsLeft, 0);
  assert.equal(after.score, done.score, "the score stands");
  assert.match(after.proctorRemarks, /Reattempt removed: left full screen on the results screen/);
  assert.match(call(ctx, "reattemptCodingTest", B, token).error, /reattempt was removed/);
  assert.equal(ok(call(ctx, "forfeitCodingReattempt", { part: "B" }, token)).changed, false, "once only");
});

test("Part A: the 3rd tab switch submits; time over (10 min) submits the saved answers", () => {
  let gas = setup(), { ctx } = gas;
  let token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", A, token));
  ok(call(ctx, "reportCodingTabSwitch", { part: "A", reason: "tab" }, token));
  ok(call(ctx, "reportCodingTabSwitch", { part: "A", reason: "tab" }, token));
  assert.equal(ok(call(ctx, "reportCodingTabSwitch", { part: "A", reason: "tab" }, token)).ended, true);
  ctx.clearTableMemo_();
  assert.equal(ctx.getSheetRows_("CodingTests").find(r => r.part === "A").status, "submitted", "ended at once; not marked inside the warning request");
  assert.match(ok(call(ctx, "getCodingTest", A, token)).proctorRemarks, /ended automatically/);

  gas = setup(); ({ ctx } = gas);
  token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", A, token));
  ok(call(ctx, "saveCodingAnswers", { part: "A", answers: ["0"] }, token));
  ctx.updateRow_("CodingTests", "studentUsn", LEAD_A03, { startedAt: new Date(Date.now() - 15 * 60000).toISOString() });
  assert.equal(ok(call(ctx, "saveCodingAnswers", { part: "A", answers: ["1"] }, token)).saved, false);
  const t = ok(call(ctx, "getCodingTest", A, token));
  assert.equal(t.status, "graded");
  assert.equal(t.score, 1);
});

test("results: HOD sees each part, correct options and model answers; students cannot", () => {
  const gas = setup();
  const { ctx } = gas;
  const student = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", A, student));
  ok(call(ctx, "getCodingTest", B, student));
  assert.match(call(ctx, "getCodingTestResults", {}, student).error, /403|not allowed|permission/i);
  const res = ctx.getCodingTestResults_({ role: "HOD", authenticated: true });
  const a = res.tests.find((t) => t.part === "A"), b = res.tests.find((t) => t.part === "B");
  assert.equal(a.maxScore, 10);
  assert.equal(a.partName, "Code understanding");
  assert.equal(a.tasks[1].correctIndex, 1);
  assert.equal(b.maxScore, 20);
  assert.match(b.tasks[2].modelAnswer, /SECRET_code3/);
});

test("a new part cannot start while the HOD has Stage 3 locked", () => {
  const gas = setup({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true", FEATURE_AI_MENTOR_STAGE_LOCKS: JSON.stringify({ 3: false }) } });
  assert.match(call(gas.ctx, "getCodingTest", A, login(gas.ctx, LEAD_A03)).error, /Stage 3 AI Mentor is currently locked/);
  assert.equal(gas.made, 0);
});

test("Stage 3 has no Stage Viva: the server refuses it", () => {
  const gas = setup();
  assert.match(call(gas.ctx, "getStudentPersonaAssessment", { stage: 3, persona: "systems" }, login(gas.ctx, LEAD_A03)).error, /Stage 3 has no Stage Viva/);
});

test("Part B: Run executes the student's code on the examples (onlinecompiler.io); results also go to the AI grader", () => {
  const gas = setup({ scriptProperties: { ONLINE_COMPILER_KEY: "ock_test" } });
  const { ctx } = gas;
  ctx.rqVerifyTasks_ = (x) => x; // tested on its own
  const sent = [];
  ctx.UrlFetchApp.fetch = (url, opt) => {
    sent.push({ url, opt });
    const b = JSON.parse(opt.payload);
    const out = b.input === "1 2" ? "3\n" : "5\n";
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ output: out, error: "", status: "success", exit_code: 0 }) };
  };
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", B, token));
  const res = ok(call(ctx, "runCodingCode", { part: "B", index: 2, code: "print(sum(map(int,input().split())))" }, token));
  assert.deepEqual(Array.from(res.results, (r) => r.passed), [true, false]);
  assert.equal(sent[0].url, "https://api.onlinecompiler.io/api/run-code-sync/");
  assert.equal(sent[0].opt.headers.Authorization, "ock_test");
  assert.equal(JSON.parse(sent[0].opt.payload).compiler, "python-3.14");
  ok(call(ctx, "submitCodingTest", { part: "B", answers: ["", "", "print(1)"] }, token));
  assert.match(gas.lastGradePrompt, /RESULT OF RUNNING IT ON THE EXAMPLES:\nExample 1: PASSED[\s\S]*Example 2: FAILED/);
  const runs = ok(call(ctx, "getCodingTest", B, token)).grades[2].runs;
  assert.deepEqual(Array.from(runs, (r) => r.passed), [true, false], "run log kept for the student");
  assert.equal(runs[1].output, "5\n");
  const hod = ctx.getCodingTestResults_({ role: "HOD", authenticated: true });
  assert.equal(hod.tests.find((t) => t.part === "B").tasks[2].runs.length, 2, "and for staff");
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
      assert.equal(t.title, "MCQ " + (n + 1), "the question type is not shown");
    });
  }
  assert.equal(tasks[0].options[2], "right0", "the team set is not changed");
});

test("Part B: one reattempt after grading; the old one is kept as replaced, the new one counts, no third try", () => {
  const { ctx } = setup();
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", B, token));
  assert.match(call(ctx, "reattemptCodingTest", B, token).error, /only after your test is graded/);
  const first = ok(call(ctx, "submitCodingTest", { part: "B", answers: ["print(1)", "", ""] }, token));
  assert.equal(first.status, "graded");
  assert.equal(first.reattemptsLeft, 1);
  const again = ok(call(ctx, "reattemptCodingTest", B, token));
  assert.equal(again.status, "in_progress");
  assert.notEqual(again.testId, first.testId);
  assert.equal(again.answers[0], "print(1)", "the reattempt starts from the student's own code");
  assert.equal(ok(call(ctx, "getCodingTest", B, token)).answers[0], "print(1)", "and it is saved with the new test");
  const second = ok(call(ctx, "submitCodingTest", { part: "B", answers: [] }, token));
  assert.equal(second.reattemptsLeft, 0);
  assert.equal(ok(call(ctx, "getCodingTest", B, token)).testId, again.testId, "the reattempt is the student's test now");
  assert.match(call(ctx, "reattemptCodingTest", B, token).error, /already used your reattempt/);
  const hod = ctx.getCodingTestResults_({ role: "HOD", authenticated: true });
  assert.deepEqual(Array.from(hod.tests, (t) => t.status).sort(), ["graded", "replaced"]);
});

test("Part B: the reattempt shares the first try's 45 minutes; none once they are over", () => {
  const { ctx } = setup();
  const token = login(ctx, LEAD_A03);
  const t0 = ok(call(ctx, "getCodingTest", B, token));
  ctx.updateRow_(ctx.CT_SHEET_, "testId", t0.testId, { startedAt: new Date(Date.now() - 30 * 60000).toISOString() });
  ok(call(ctx, "submitCodingTest", { part: "B", answers: ["print(1)", "", ""] }, token));
  const again = ok(call(ctx, "reattemptCodingTest", B, token));
  assert.ok(again.secondsLeft <= 15 * 60 && again.secondsLeft > 14 * 60, "only the 15 minutes left: " + again.secondsLeft);
  const s2 = setup(), tok2 = login(s2.ctx, LEAD_A03);
  const u = ok(call(s2.ctx, "getCodingTest", B, tok2));
  s2.ctx.updateRow_(s2.ctx.CT_SHEET_, "testId", u.testId, { startedAt: new Date(Date.now() - 44.5 * 60000).toISOString() });
  const done = ok(call(s2.ctx, "submitCodingTest", { part: "B", answers: ["print(1)", "", ""] }, tok2));
  assert.equal(done.reattemptsLeft, 0);
  assert.match(call(s2.ctx, "reattemptCodingTest", B, tok2).error, /no time left/);
});

test("Part C: the editor gets the whole file the snippet comes from; older sets read it from the repository", () => {
  const { ctx } = setup();
  const repo = "=== REPOSITORY x ===\nFile tree:\na.py\n\n=== FILE a.py ===\nimport os\n\ndef f():\n    return 1\n\n=== FILE b.py ===\nx = 2\n... (file cut here)";
  assert.equal(ctx.rqFileText_(repo, "a.py"), "import os\n\ndef f():\n    return 1");
  assert.equal(ctx.rqFileText_(repo, "b.py"), "x = 2", "the cut marker is removed");
  assert.equal(ctx.rqFileText_(repo, "c.py"), "");
  ctx.readTeamRepo_ = () => ({ ok: true, summary: repo });
  ctx.getTeamStudents_ = () => [{ usn: "U1" }];
  const set = [{ type: "mod", file: "a.py", snippet: "def f():\n    return 1", prompt: "p" }];
  const t = ctx.partTasks_(set, "C", "A-03", "U1")[0];
  assert.equal(t.starterCode, "import os\n\ndef f():\n    return 1", "whole file, read now for an older set");
  assert.equal(t.fileText, undefined, "kept once, as starterCode");
  const t2 = ctx.partTasks_([Object.assign({}, set[0], { file: "gone.py" })], "C", "A-03", "U1")[0];
  assert.equal(t2.starterCode, "def f():\n    return 1", "file not readable: the snippet as before");
});

test("Part C: opens after Part B is submitted; not proctored; one task per student, the editor starts with the real snippet; invented snippets are dropped", () => {
  const gas = setup();
  const { ctx } = gas;
  const lead = login(ctx, LEAD_A03), member = login(ctx, MEMBER_A03);
  ok(call(ctx, "getCodingTest", B, lead));
  assert.ok(!ok(call(ctx, "getCodingTestStatus", {}, lead)).parts.C.locked, "Part C is open before Part B is submitted");
  ok(call(ctx, "submitCodingTest", { part: "B", answers: B_STARTERS }, lead));
  const c = ok(call(ctx, "getCodingTest", C, lead));
  assert.equal(c.proctored, true);
  assert.equal(c.tasks.length, 1);
  assert.equal(c.tasks[0].type, "mod");
  assert.equal(c.tasks[0].starterCode, c.tasks[0].snippet, "the student edits the real snippet");
  assert.equal(c.maxScore, 10);
  assert.equal(ok(call(ctx, "reportCodingTabSwitch", { part: "C", reason: "tab" }, lead)).counted, true, "Part C is proctored too");
  assert.match(call(ctx, "runCodingCode", { part: "C", index: 0, code: "x" }, lead).error, /Only code questions/);
  ok(call(ctx, "getCodingTest", B, member));
  ok(call(ctx, "submitCodingTest", { part: "B", answers: B_STARTERS }, member));
  const m = ok(call(ctx, "getCodingTest", C, member));
  assert.notEqual(m.tasks[0].file, c.tasks[0].file, "teammates change different code");
  assert.ok(["app.py", "store.py"].includes(m.tasks[0].file), "the invented ghost.py task is never given");
});

test("Part C: the changed code is marked by the AI against the original; unchanged code gets 0 without the AI", () => {
  const gas = setup();
  const { ctx } = gas;
  const lead = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", B, lead));
  ok(call(ctx, "submitCodingTest", { part: "B", answers: B_STARTERS }, lead));
  const c = ok(call(ctx, "getCodingTest", C, lead));
  const graded = gas.graded;
  let done = ok(call(ctx, "submitCodingTest", { part: "C", answers: [c.tasks[0].snippet.replace(/\n/g, "\n  ")] }, lead));
  assert.equal(done.score, 0);
  assert.equal(gas.graded, graded, "unchanged (spaces only): no AI call");
  assert.equal(done.grades[0].feedback, "The code was not changed.");
  done = ok(call(ctx, "reattemptCodingTest", C, lead));
  done = ok(call(ctx, "submitCodingTest", { part: "C", answers: ["MY CHANGED VERSION\n" + done.tasks[0].snippet] }, lead));
  assert.equal(done.score, 3.5);
  assert.match(gas.lastGradePrompt, /MODIFY code from their file[\s\S]*ORIGINAL code[\s\S]*THE STUDENT'S CHANGED CODE:\nMY CHANGED VERSION/);
});

test("Run accepts small format differences (spaces around |, 13000 vs 13000.0, case) but not a different answer", () => {
  const { ctx } = setup();
  assert.equal(ctx.sameOutput_("late |2|13000.0\nmatched|2|5000.0\n", "late |2|13000\nmatched | 2|5000"), true);
  assert.equal(ctx.sameOutput_("True\n\n", "true"), true);
  assert.equal(ctx.sameOutput_("1, 2, 3", "1 2 3"), true);
  assert.equal(ctx.sameOutput_("late|2|13001", "late|2|13000"), false);
  assert.equal(ctx.sameOutput_("late|2", "late|2|13000"), false);
  assert.equal(ctx.sameOutput_("a\nb", "b\na"), false, "line order still matters");
});

test("team code runner key: saved once per team, used for Run; busy (429) falls back to the department key", () => {
  const gas = setup({ scriptProperties: { ONLINE_COMPILER_KEY: "ock_department" } });
  const { ctx } = gas;
  ctx.rqVerifyTasks_ = (x) => x; // tested on its own
  const auth = [];
  let busy = false;
  ctx.UrlFetchApp.fetch = (url, opt) => {
    auth.push(opt.headers.Authorization);
    if (busy && opt.headers.Authorization === "teamkey_A03_0123456789") return { getResponseCode: () => 429, getContentText: () => "{}" };
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ output: "3\n", error: "", exit_code: 0 }) };
  };
  const token = login(ctx, LEAD_A03);
  assert.equal(ok(call(ctx, "checkMyGeminiKey", {}, token)).hasCompilerKey, false);
  ok(call(ctx, "saveCompilerKey", { key: "teamkey_A03_0123456789" }, token));
  assert.equal(ok(call(ctx, "checkMyGeminiKey", {}, token)).hasCompilerKey, true);
  ok(call(ctx, "getCodingTest", B, token));
  auth.length = 0;
  ok(call(ctx, "runCodingCode", { part: "B", index: 2, code: "print(3)" }, token));
  assert.ok(auth.length && auth.every(a => a === "teamkey_A03_0123456789"), "the team's key runs it");
  busy = true; auth.length = 0;
  const res = ok(call(ctx, "runCodingCode", { part: "B", index: 2, code: "print(3)" }, token));
  assert.deepEqual(auth.slice(0, 2), ["teamkey_A03_0123456789", "ock_department"]);
  assert.ok(res.results.every(r => r.ran), "still ran on the department key");
  assert.throws(() => ok(call(ctx, "saveCompilerKey", { key: "x" }, token)), /does not look like/);
});

test("Part B language: the team's main language (no choice); templates made on first use (Gemini; Groq only if it fails), saved for teammates", () => {
  const gas = setup();
  const { ctx } = gas;
  ctx.teamMainLanguage_ = () => "Java";
  const real = ctx.callGeminiApiCascade_;
  let starterCalls = 0, groqCalls = 0;
  const templates = { text: JSON.stringify({ templates: [0, 1, 2].map(k => ({ imports: "import java.util.*;", signature: "public static int f" + k + "(int[] a) {", defaultReturn: "return 0;", main: "public static void main(String[] args) {\n\tScanner s = new Scanner(System.in);\n\tSystem.out.println(f" + k + "(new int[0]));\n}" })) }) };
  ctx.groqFallback_ = () => { groqCalls++; };
  ctx.callGeminiApiCascade_ = (payload) => (/translate a Python starter template/.test(payload.contents[0].parts[0].text) ? (starterCalls++, Object.assign({ model: "gemini-x" }, templates)) : Object.assign({ model: "groq:y" }, real(payload)));
  const lead = login(ctx, LEAD_A03), member = login(ctx, MEMBER_A03);
  const t = ok(call(ctx, "getCodingTest", { part: "B", language: "Python" }, lead)); // the student's choice is ignored
  assert.equal(t.language, "Java");
  assert.deepEqual(Array.from(t.tasks, (x) => x.language), ["Java", "Java", "Java"]);
  assert.equal(t.tasks[2].starterCode, "import java.util.*;\n\npublic class Main {\n    public static int f2(int[] a) {\n        // Write your code here\n        return 0;\n    }\n\n    public static void main(String[] args) {\n        Scanner s = new Scanner(System.in);\n        System.out.println(f2(new int[0]));\n    }\n}\n", "built around an empty body; tabs become spaces");
  assert.doesNotMatch(JSON.stringify(t), /"starters"/, "other languages are not sent");
  assert.equal(starterCalls, 1); assert.equal(groqCalls, 0, "Gemini answered: Groq not needed");
  assert.doesNotMatch(JSON.stringify(t), /gemini-x|groq:y/, "students are not told which AI wrote it");
  const kept = JSON.parse(ctx.findCodingTest_(LEAD_A03, "B").tasksJson)[0], own = ctx.srqDone_("A-03", LEAD_A03).find((x) => x.type === "code");
  assert.deepEqual([kept.ai, kept.starterAi, own.starterAi.Java], ["groq:y", "gemini-x", "gemini-x"], "but it is saved for staff");
  ok(call(ctx, "getCodingTest", { part: "B", language: "Java" }, member));
  assert.equal(starterCalls, 2, "the teammate has their own questions, so their own Java templates");
  ok(call(ctx, "getCodingTest", { part: "B", language: "Java" }, member));
  assert.equal(starterCalls, 2, "reopening reuses the saved templates");
  assert.equal(ok(call(ctx, "getCodingTestStatus", {}, lead)).parts.B.language, "Java");
});

test("a starter template that does not run (indentation/compile error) is removed, so that language is not offered", () => {
  const gas = setup({ scriptProperties: { ONLINE_COMPILER_KEY: "ock" } });
  const { ctx } = gas;
  ctx.UrlFetchApp.fetch = (url, opt) => {
    const code = JSON.parse(opt.payload).code;
    const bad = /BROKEN/.test(code);
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify(bad ? { output: "", error: "IndentationError: expected an indented block", exit_code: 1 } : { output: "0\n", error: "", exit_code: 0 }) };
  };
  const mk = (py) => ({ type: "code", title: "T", examples: [{ input: "1" }], starters: { Python: py, Java: "class Main{}", "C++": "x", C: "x", JavaScript: "x" } });
  const items = ctx.rqCheckStarters_([mk("def f():\npass  # BROKEN"), mk("def f():\n    pass")]);
  assert.equal(items[0].starters.Python, undefined);
  assert.equal(items[1].starters.Python, "def f():\n    pass");
  assert.deepEqual(Array.from(ctx.rqLanguages_(items)), ["Java", "C++", "C", "JavaScript"], "Python offered only if every task has it");
});

test("viva questions: FR / NFR / UC IDs get the team's own description (first mention, not when already explained)", () => {
  const { ctx } = setup();
  ctx.getStageSpecificPortfolioPayload_ = (tid, n) => ({ text: n === 1 ? "FR-01: Patient books a slot\nFR02 | Doctor sees bookings\nNFR-1 Response under 2 s\nUC-03 - Cancel booking" : "" });
  const gl = ctx.requirementGlossary_("A-03");
  assert.equal(ctx.explainIds_("How is FR-01 implemented? Compare FR-01 and FR-2.", gl),
    "How is FR-01 (Patient books a slot) implemented? Compare FR-01 and FR-2 (Doctor sees bookings).");
  assert.equal(ctx.explainIds_("Test NFR-01 and UC-3.", gl), "Test NFR-01 (Response under 2 s) and UC-3 (Cancel booking).");
  assert.equal(ctx.explainIds_("FR-01 (booking) and FR-09 stay", gl), "FR-01 (booking) and FR-09 stay");
});

test("mock test: MA / MB / MC with the same rules, its own question set (with its own Part C task), separate from the real parts", () => {
  const gas = setup();
  const { ctx } = gas;
  const prompts = [], real = ctx.callGeminiApiCascade_;
  ctx.callGeminiApiCascade_ = (p) => { prompts.push(p.contents[0].parts[0].text); return real(p); };
  const token = login(ctx, LEAD_A03);
  const st = ok(call(ctx, "getCodingTestStatus", {}, token)).parts;
  assert.equal(st.MA.name, "Mock · Code understanding");
  assert.equal(st.MA.minutes, 10); assert.equal(st.MB.minutes, 45);
  const ma = ok(call(ctx, "getCodingTest", { part: "MA" }, token));
  assert.equal(ma.part, "MA"); assert.equal(ma.proctored, true);
  assert.equal(ma.tasks.length, 10);
  assert.match(prompts.find(p => /~MOCK/.test(p)), /THIS SET IS FOR ONE STUDENT ONLY \(01FE24BCI028~MOCK\)\. Teammates/, "mock set asks for its own Part C tasks too");
  assert.ok(ctx.srqDone_("A-03", LEAD_A03 + "~MOCK"));
  assert.equal(ok(call(ctx, "getCodingTestStatus", {}, token)).parts.A.status, "", "the real Part A is untouched");
  ok(call(ctx, "getCodingTest", { part: "MB", language: "Python" }, token));
  ok(call(ctx, "submitCodingTest", { part: "MB", answers: ["", "x", "y"] }, token));
  const mc = ok(call(ctx, "getCodingTest", { part: "MC" }, token));
  assert.equal(mc.tasks[0].type, "mod");
});

test("real Stage 3 parts stay locked (mock open) until openRealStage3", () => {
  const gas = setup({ scriptProperties: { STAGE3_REAL_OPEN: "" } });
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  const st = ok(call(ctx, "getCodingTestStatus", {}, token)).parts;
  assert.equal(st.A.closed, true); assert.equal(st.MA.closed, undefined);
  assert.match(call(ctx, "getCodingTest", { part: "A" }, token).error, /not open yet/);
  ok(call(ctx, "getCodingTest", { part: "MA" }, token));
});

test("mock test closes at its deadline (shown on the card); a closed mock cannot be started", () => {
  const gas = setup();
  const { ctx } = gas;
  ctx.MOCK_CLOSES_ = "2000-01-01T00:00:00Z";
  const token = login(ctx, LEAD_A03);
  const st = ok(call(ctx, "getCodingTestStatus", {}, token));
  assert.equal(st.mockOpen, false); assert.equal(st.mockCloses, "16 Dec, 12:00 noon");
  assert.equal(st.parts.MA.closed, true);
  assert.match(call(ctx, "getCodingTest", { part: "MA" }, token).error, /Mock test closed/);
});

test("stray extra rows for a part: the graded row wins, so a finished part never reopens", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  const ma = ok(call(ctx, "getCodingTest", { part: "MA" }, token));
  ok(call(ctx, "submitCodingTest", { part: "MA", answers: [] }, token));
  ctx.appendRow_(ctx.CT_SHEET_, { testId: "CT_stray", studentUsn: LEAD_A03, part: "MA", status: "in_progress", tasksJson: "[]", answersJson: "[]", startedAt: new Date().toISOString() });
  ctx.clearTableMemo_();
  const row = ctx.findCodingTest_(LEAD_A03, "MA");
  assert.equal(row.testId, ma.testId);
  assert.notEqual(row.status, "in_progress");
});

test("abandoned attempt: submitted as 0 by the background grader once time is over; stray rows retired; unfinished ones keep the grader on", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", { part: "MA" }, token));
  let r = ctx.gradePendingCodingTests_(Date.now() + 60000);
  assert.equal(r.remaining, 1, "still within time: grader stays on");
  const row = ctx.findCodingTest_(LEAD_A03, "MA");
  ctx.updateRow_(ctx.CT_SHEET_, "testId", row.testId, { startedAt: new Date(Date.now() - 3600000).toISOString() });
  ctx.appendRow_(ctx.CT_SHEET_, { testId: "CT_stray2", studentUsn: LEAD_A03, part: "MA", status: "in_progress", tasksJson: "[]", answersJson: "[]", startedAt: new Date().toISOString() });
  ctx.clearTableMemo_();
  ctx.gradePendingCodingTests_(Date.now() + 60000);
  ctx.clearTableMemo_();
  const done = ctx.codingRowById_(row.testId);
  assert.equal(done.status, "graded"); assert.equal(Number(done.score), 0);
  assert.equal(ctx.codingRowById_("CT_stray2").status, "replaced");
});

test("templates are built from JSON parts with an empty body; logic in the return line is refused", () => {
  const { ctx } = setup();
  assert.equal(ctx.rqBuildStarter_("C", { imports: "#include <stdio.h>", signature: "int f(int a[], int n)", defaultReturn: "return 0;", main: "int main() {\n    printf(\"%d\\n\", f(0, 0));\n    return 0;\n}" }),
    "#include <stdio.h>\n\nint f(int a[], int n) {\n    // Write your code here\n    return 0;\n}\n\nint main() {\n    printf(\"%d\\n\", f(0, 0));\n    return 0;\n}\n");
  assert.equal(ctx.rqBuildStarter_("C", { signature: "int f()", defaultReturn: "for(;;){}", main: "int main(){}" }), "");
  assert.equal(ctx.rqBuildStarter_("C", { signature: "int f()", defaultReturn: "return 0;", main: "" }), "");
});

test("HOD buttons turn the real and mock Stage 3 tests on and off", () => {
  const gas = setup({ scriptProperties: { STAGE3_REAL_OPEN: "" } });
  const { ctx } = gas;
  ctx.MOCK_CLOSES_ = "2000-01-01T00:00:00Z";
  const hod = ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  const student = login(ctx, LEAD_A03);
  let r = ok(call(ctx, "updateDepartmentFeatureFlag", { feature: "stage3Mock", enabled: true }, hod));
  assert.equal(r.stage3Mock, true, "the button wins over the deadline");
  ok(call(ctx, "getCodingTest", { part: "MA" }, student));
  r = ok(call(ctx, "updateDepartmentFeatureFlag", { feature: "stage3Real", enabled: true }, hod));
  assert.equal(r.stage3Real, true);
  ok(call(ctx, "getCodingTest", { part: "A" }, student));
  r = ok(call(ctx, "updateDepartmentFeatureFlag", { feature: "stage3Real", enabled: false }, hod));
  assert.equal(r.stage3Real, false);
  assert.match(call(ctx, "updateDepartmentFeatureFlag", { feature: "stage3Real", enabled: true }, student).error, /403/);
});

test("viva: every requirement ID style is explained; recall-style questions are assigned last", () => {
  const { ctx } = setup();
  const gl = { "FR-01": "Patient books a slot", "NFR-01": "Throughput of at least 10 Mbps", "US-02": "Request with missing details is returned for correction" };
  assert.equal(ctx.explainIds_("Why does FR ID-01 matter?", gl), "Why does FR ID-01 (Patient books a slot) matter?");
  assert.match(ctx.explainIds_("How is NFRID-01 met?", gl), /NFRID-01 \(Throughput of at least 10 Mbps\)/);
  assert.match(ctx.explainIds_("In US-02, what happens?", gl), /US-02 \(Request with missing details/);
  assert.match(ctx.explainIds_("Explain User Story 2 in your app", gl), /User Story 2 \(Request with missing details/);
  assert.equal(ctx.explainIds_("FR-01 (Patient books a slot) is key", gl), "FR-01 (Patient books a slot) is key", "already explained");
  const q1 = "What exception handling flow is specified in US-02 when a user submits incomplete request details?";
  const q2 = "What target throughput metric must the monitoring system sustain according to NFRID-01?";
  assert.equal(ctx.isRecallQuestion_(q1), true);
  assert.equal(ctx.isRecallQuestion_(q2), true);
  assert.equal(ctx.isRecallQuestion_("Why does your app need FR-01 (patient books a slot)?"), false);
  const qs = [q1, q2, "According to FR-03, what is listed?"].map((t, i) => ({ questionId: "R" + i, questionText: t, difficulty: "simple" }))
    .concat([0, 1, 2, 3, 4].map(i => ({ questionId: "N" + i, questionText: "Why did your team choose design option number " + i + " for storing data?", difficulty: "simple" })));
  const five = Array.from(ctx.pickQuestionsForStudent_(qs, { simple: 5, medium: 0, complex: 0 }, {}, "seed", []));
  assert.ok(five.every(id => id[0] === "N"), five.join());
  assert.equal(ctx.pickQuestionsForStudent_(qs, { simple: 8, medium: 0, complex: 0 }, {}, "seed", []).length, 8, "a small bank still fills the test");
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "Mentor.js"), "utf8");
  assert.match(src, /Never refer to a requirement, user story or use case by its ID alone/);
  assert.match(src, /Do NOT ask what a requirement, user story or use case says/);
});

test("team main language: most common source type in the repo tree; others fall back to Python", () => {
  const { ctx } = setup();
  const tree = files => "=== REPOSITORY ===\nFile tree:\n" + files.join("\n") + "\n\n=== FILE x ===";
  assert.equal(ctx.rqMainFamily_(tree(["a.cpp", "b.hpp", "c.py", "d.sql", "e.sql", "f.sql"])), "cpp");
  assert.equal(ctx.rqMainFamily_(tree(["a.ts", "b.tsx", "c.py"])), "js");
  const lang = files => { ctx.readTeamRepo_ = () => ({ ok: true, summary: tree(files) }); ctx.CacheService.getScriptCache().remove("pg_mainlang_A-03"); return ctx.teamMainLanguage_("A-03"); };
  assert.equal(lang(["a.cpp", "b.cpp", "c.js"]), "C++");
  assert.equal(lang(["Main.java", "B.java"]), "Java");
  assert.equal(lang(["a.ts", "b.ts"]), "JavaScript");
  assert.equal(lang(["main.go", "x.go"]), "Python");
});

test("slow set: one quick try, then the team is queued and the page is told to keep trying (PREPARING)", () => {
  const gas = setup();
  const { ctx } = gas;
  ctx.callGeminiApiCascade_ = () => { throw new Error("deadline exceeded"); };
  const token = login(ctx, LEAD_A03);
  assert.match(call(ctx, "getCodingTest", { part: "A" }, token).error, /PREPARING/);
  assert.equal(ctx.rqRow_("A-03").status, "queued", "the background run will make it");
  assert.match(call(ctx, "getCodingTest", { part: "A" }, token).error, /PREPARING/, "a teammate meanwhile waits too");
});

test("Run: [1, 2] is the same as 1 2; another order, or nothing printed for [], is not", () => {
  const { ctx } = setup();
  assert.equal(ctx.sameOutput_("1 2", "[1, 2]"), true);
  assert.equal(ctx.sameOutput_('{"a":1}', "{'a': 1}"), true);
  assert.equal(ctx.sameOutput_("2 1", "[1, 2]"), false);
  assert.equal(ctx.sameOutput_("", "[]"), false);
});

test("a switched-off team runner key (404) uses the department key; a 502 is tried once more", () => {
  const { ctx } = setup({ scriptProperties: { ONLINE_COMPILER_KEY: "dept" } });
  const seen = [];
  let dept = [502, 200];
  ctx.UrlFetchApp.fetch = (url, o) => {
    const key = o.headers.Authorization, http = key === "dead" ? 404 : dept.shift();
    seen.push(key);
    return { getResponseCode: () => http, getContentText: () => JSON.stringify({ output: "1", error: http === 404 ? "Invalid or inactive API key" : "", exit_code: 0 }) };
  };
  assert.equal(ctx.runCodeOnline_("Python", "x", "", "dead").ok, true);
  assert.deepEqual(seen, ["dead", "dept", "dept"]);
});

test("a save never lands on another student's line when a row was removed in the sheet meanwhile", () => {
  const { ctx } = setup();
  ctx.ensureCodingTestTable_();
  ["T1", "T2", "T3"].forEach((id) => ctx.appendRow_("CodingTests", { testId: id, studentUsn: "U" + id, status: "in_progress" }));
  const real = ctx.readTableValues_, sheet = ctx.getMasterSpreadsheet_().getSheetByName("CodingTests");
  const after = (cut) => { let once = true; ctx.readTableValues_ = (n) => { const t = real(n); if (once) { once = false; cut(); return { sheet: t.sheet, values: t.values.map((r) => r.slice()) }; } return t; }; };
  after(() => sheet.deleteRow(2)); // T1 removed by hand
  assert.equal(ctx.updateRow_("CodingTests", "testId", "T2", { status: "graded" }), true);
  const rows = () => sheet.getDataRange().getValues().slice(1).map((r) => r[0] + ":" + r[9]);
  assert.deepEqual(rows(), ["T2:graded", "T3:in_progress"]);
  after(() => sheet.deleteRow(3));
  assert.throws(() => ctx.updateRow_("CodingTests", "testId", "T3", { status: "graded" }), /moved or deleted/);
  assert.deepEqual(rows(), ["T2:graded"]);
});

test("repair: one line per test stays (graded, best score); copies are retired and are not counted as attempts", () => {
  const { ctx } = setup();
  ctx.ensureCodingTestTable_();
  const add = (o) => ctx.appendRow_("CodingTests", Object.assign({ studentUsn: "U1", part: "B" }, o));
  add({ testId: "X", status: "submitted" }); add({ testId: "X", status: "graded", score: 12 }); add({ testId: "X", status: "graded", score: 15 });
  add({ testId: "Y", status: "graded", score: 5, studentUsn: "U2", part: "A" });
  const r = ctx.repairStage3Rows_();
  assert.equal(r.retired, 2);
  const row = ctx.findCodingTest_("U1", "B");
  assert.equal(row.testId, "X"); assert.equal(row.score, 15);
  assert.equal(ctx.codingAttempts_("U1", "B"), 1);
  assert.deepEqual(Array.from(r.check), ["U1 part A: no row"]);
  assert.ok(Object.keys(ctx.getMasterSpreadsheet_().sheets).some((n) => /^CodingTests_backup_/.test(n)));
  assert.equal(ctx.repairStage3Rows_().retired, 0, "safe to run again");
});

test("re-marking faulty Part B questions: preview changes nothing; a mark only goes up; done once", () => {
  const { ctx } = setup();
  ctx.ensureCodingTestTable_();
  const bare = { type: "code", language: "Python", prompt: "p", starterCode: "def f():\n    pass", marks: 10, examples: [{ input: "1", output: "1" }] };
  const fine = Object.assign({}, bare, { starterCode: "print(input())" });
  const fail = { ran: true, passed: false };
  ctx.appendRow_("CodingTests", { testId: "X", studentUsn: "U1", part: "B", status: "graded", score: 12, tasksJson: JSON.stringify([bare, bare, fine]), answersJson: JSON.stringify(["a1", "a2", "a3"]),
    gradesJson: JSON.stringify([{ score: 3, feedback: "f", runs: [fail] }, { score: 7, feedback: "f", runs: [fail] }, { score: 2, feedback: "f", runs: [fail] }]) });
  assert.deepEqual(Array.from(ctx.regradeFaultyPartB_(false).list, (x) => x.question), [1, 2], "the good question is left alone");
  assert.equal(ctx.codingRowById_("X").score, 12);
  let prompt = "", calls = 0;
  ctx.callGeminiApiCascade_ = (p) => { calls++; prompt = p.contents[0].parts[0].text; return { text: JSON.stringify({ grades: [{ score: 9, feedback: "ok" }, { score: 4, feedback: "lower" }] }) }; };
  ctx.regradeFaultyPartB_(true);
  assert.match(prompt, /faulty on our side/); assert.doesNotMatch(prompt, /RESULT OF RUNNING/);
  const g = JSON.parse(ctx.codingRowById_("X").gradesJson);
  assert.deepEqual(g.map((x) => x.score), [9, 7, 2]);
  assert.equal(ctx.codingRowById_("X").score, 18);
  ctx.regradeFaultyPartB_(true);
  assert.equal(calls, 1);
});

test("Run on the student's own input: once, cut at 4000 characters, not compared; only for code questions in a running Part B", () => {
  const gas = setup();
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03), runs = [];
  ok(call(ctx, "getCodingTest", B, token));
  ctx.runCodeOnline_ = (lang, code, input) => { runs.push(input); return { ok: true, output: "7\n", error: "", exitCode: 0 }; };
  const res = ok(call(ctx, "runCodingCode", { part: "B", index: 2, code: "print(7)", input: "3 4" }, token));
  assert.deepEqual(JSON.parse(JSON.stringify(res.own)), { ran: true, output: "7\n", error: "", exitCode: 0 });
  assert.equal(res.results, undefined);
  ok(call(ctx, "runCodingCode", { part: "B", index: 2, code: "print(7)", input: "x".repeat(9000) }, token));
  assert.deepEqual(runs.map((x) => x.length), [3, 4000]);
  ok(call(ctx, "submitCodingTest", { part: "B", answers: ["", "", "print(7)"] }, token));
  const graded = runs.length; // marking ran the examples
  assert.match(call(ctx, "runCodingCode", { part: "B", index: 2, code: "print(7)", input: "1" }, token).error, /already submitted/);
  ok(call(ctx, "getCodingTest", C, token));
  assert.match(call(ctx, "runCodingCode", { part: "C", index: 0, code: "x", input: "1" }, token).error, /Only code questions/);
  assert.equal(runs.length, graded, "refused before anything is run");
});

test("templates with no Gemini key: Groq makes them", () => {
  const { ctx } = setup();
  const set = [{ type: "code", prompt: "p", starterCode: "x", examples: [] }];
  ctx.srqDone_ = () => set; ctx.getStudentRepoTestSet_ = () => set; ctx.geminiKeyCandidates_ = () => []; ctx.srqRow_ = () => null;
  ctx.callGeminiApiCascade_ = () => { throw new Error("not called"); };
  ctx.groqFallback_ = (p, i, r) => { r[0] = { ok: true, model: "groq:z", text: JSON.stringify({ templates: [{ signature: "int f(int n) {", defaultReturn: "return 0;", main: 'int main() { int n; scanf("%d", &n); printf("%d", f(n)); }' }] }) }; };
  ctx.rqEnsureStarters_("A-03", "C", "", LEAD_A03);
  assert.equal(set[0].starterAi.C, "groq:z");
});

test("blocked attempts sent by the page are stored per kind (never lowered) and shown to staff", () => {
  const gas = setup();
  const { ctx } = gas;
  const student = login(ctx, LEAD_A03);
  ok(call(ctx, "getCodingTest", A, student));
  ok(call(ctx, "saveCodingAnswers", { part: "A", answers: [], events: { paste: 3, rightClick: 1, bogus: 9 } }, student));
  ok(call(ctx, "saveCodingAnswers", { part: "A", answers: [], events: { paste: 1, offlineExit: 2 } }, student));
  const t = ctx.getCodingTestResults_({ role: "HOD", authenticated: true }).tests.find((x) => x.part === "A");
  assert.deepEqual(JSON.parse(JSON.stringify(t.events)), { paste: 3, rightClick: 1, offlineExit: 2 });
  assert.equal(t.tabSwitches, 0, "not warnings");
});

test("Division locks: the HOD opens the real test for one division only; all divisions clears it", () => {
  const gas = setup({ scriptProperties: { STAGE3_REAL_OPEN: "" } });
  const { ctx } = gas;
  const token = login(ctx, LEAD_A03);
  assert.match(call(ctx, "getCodingTest", { part: "A" }, token).error, /not open yet/);
  const hod = { role: "HOD", authenticated: true };
  ctx.PropertiesService.getScriptProperties().setProperty("DIVISION_LOCKS", JSON.stringify({ B: { stage3Real: true } }));
  assert.match(call(ctx, "getCodingTest", { part: "A" }, token).error, /not open yet/, "B open, A-03 still closed");
  assert.equal(ctx.realStage3Open_("B"), true);
  ctx.PropertiesService.getScriptProperties().setProperty("DIVISION_LOCKS", JSON.stringify({ A: { stage3Real: true, stage_3: false } }));
  assert.equal(ctx.realStage3Open_("A"), true);
  assert.equal(ctx.isAiMentorStageAllowed_({ role: "Student", teamId: "A-03" }, 3), false, "A's own Stage 3 lock");
  assert.equal(ctx.isAiMentorStageAllowed_({ role: "Student", teamId: "B-01" }, 3), true, "B follows all divisions");
  assert.equal(ctx.isAiMentorStageAllowed_(hod, 3), true);
});

test("addGeminiKeysFromProperty: keys from the script property go to the bottom of ApiKeys, then the property is cleared", () => {
  const { ctx } = setup();
  assert.throws(() => ctx.addGeminiKeysFromProperty(), /403/, "web visitors cannot run it");
  ctx.assertOwnerContext_ = () => {};
  const props = ctx.PropertiesService.getScriptProperties();
  props.setProperty("NEW_GEMINI_KEYS", "AIzaSy" + "A".repeat(33) + " b-14\nnot-a-key B-06\nAIzaSy" + "B".repeat(33));
  const out = ctx.addGeminiKeysFromProperty();
  assert.equal(out.length, 3);
  assert.match(out[1], /skipped/);
  assert.equal(props.getProperty("NEW_GEMINI_KEYS"), null);
  const rows = ctx.apiKeyRows_();
  assert.equal(rows[0].teamId, "SERVER", "the last one added is tried first");
  assert.ok(rows.some(r => r.teamId === "B-14" && r.ownerId === ""));
});

const DEBUG_PROGS = { programs: [{ title: "Seat search", prompt: "Print the input doubled.", correctCode: "CORRECT", buggyCode: "BUGGY", inputs: ["1", "2", "3", "4", "5"] }] };
// the code runner: CORRECT / FIXED double the input; BUGGY gets 3 wrong
function fakeRunner(ctx, gh) {
  ctx.UrlFetchApp.fetch = (url, opt) => {
    if (/api\.github\.com/.test(url)) return gh(url);
    const b = JSON.parse(opt.payload), n = Number(b.input);
    const out = b.code === "BUGGY" && n === 3 ? "7" : String(n * 2);
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ output: out + "\n", error: "", exit_code: 0 }) };
  };
}
function debugSetup() {
  const gas = setup({ scriptProperties: { ONLINE_COMPILER_KEY: "ock_test" } });
  const { ctx } = gas, ai = ctx.callGeminiApiCascade_;
  ctx.teamMainLanguage_ = () => "Python";
  ctx.rqVerifyTasks_ = (x) => x; // tested on its own
  ctx.callGeminiApiCascade_ = (payload) => /DEBUGGING tasks/.test(payload.contents[0].parts[0].text) ? { text: JSON.stringify(DEBUG_PROGS) } : ai(payload);
  return gas;
}

test("Part D: a buggy program checked by running (correct passes, buggy fails); marked on all tests, hidden ones never sent; unchanged = 0", () => {
  const gas = debugSetup();
  const { ctx } = gas;
  fakeRunner(ctx);
  const lead = login(ctx, LEAD_A03), member = login(ctx, MEMBER_A03);
  const d = ok(call(ctx, "getCodingTest", { part: "D" }, lead));
  assert.equal(d.proctored, true);
  assert.equal(d.minutes, 20);
  assert.equal(d.maxScore, 10);
  assert.equal(d.tasks[0].starterCode, "BUGGY");
  assert.equal(d.tasks[0].examples.length, 2, "only 2 tests shown");
  assert.ok(!JSON.stringify(d).includes("CORRECT"), "the correct code stays on the server");
  const graded = gas.graded;
  const done = ok(call(ctx, "submitCodingTest", { part: "D", answers: ["FIXED"] }, lead));
  assert.equal(done.score, 10);
  assert.equal(gas.graded, graded, "no AI marking");
  assert.equal(done.grades[0].runs[4].input, "(hidden test)");
  ok(call(ctx, "getCodingTest", { part: "D" }, member));
  assert.equal(ok(call(ctx, "submitCodingTest", { part: "D", answers: ["BUGGY"] }, member)).score, 0);
});

test("Part D: a buggy program with a comment that points at the bug is not used", () => {
  const gas = debugSetup();
  const { ctx } = gas;
  DEBUG_PROGS.programs[0].buggyCode = "BUGGY // bug: off-by-one, should be i < n";
  try {
    fakeRunner(ctx);
    assert.match(call(ctx, "getCodingTest", { part: "D" }, login(ctx, LEAD_A03)).error, /PREPARING/);
  } finally { DEBUG_PROGS.programs[0].buggyCode = "BUGGY"; }
  assert.equal(ctx.rqDebugLeaks_("x = 1  # total of the seats"), false, "ordinary comments are fine");
});

test("Part D: a program whose bug never shows is not used", () => {
  const gas = debugSetup();
  const { ctx } = gas;
  DEBUG_PROGS.programs[0].inputs = ["1", "2", "4"]; // 3 never tested: buggy passes all
  try {
    fakeRunner(ctx);
    assert.match(call(ctx, "getCodingTest", { part: "D" }, login(ctx, LEAD_A03)).error, /PREPARING/);
  } finally { DEBUG_PROGS.programs[0].inputs = ["1", "2", "3", "4", "5"]; }
});

test("Part E: not proctored; the commit must be in the team repo, made after the part started, and not handed in by another student", () => {
  const gas = setup();
  const { ctx } = gas;
  let when = new Date(Date.now() + 1000).toISOString();
  const sha = "a".repeat(40);
  fakeRunner(ctx, () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ sha, html_url: "https://github.com/acme/shop/commit/" + sha,
    author: { login: "lead-gh" }, commit: { message: "binary search", author: { date: when }, committer: { date: when } },
    files: [{ filename: "app.py", status: "modified", additions: 3, deletions: 2, patch: "-for i\n+lo, hi = 0, len(xs)" }] }) }));
  const lead = login(ctx, LEAD_A03), member = login(ctx, MEMBER_A03);
  const e = ok(call(ctx, "getCodingTest", { part: "E" }, lead));
  assert.equal(e.proctored, false);
  assert.equal(e.tasks[0].type, "commit");
  assert.equal(e.tasks[0].repoUrl, "https://github.com/acme/shop");
  assert.match(call(ctx, "checkGithubCommit", { part: "E", link: "https://github.com/other/repo/commit/" + sha }, lead).error, /not in your team's repository/);
  when = "2020-01-01T00:00:00Z";
  assert.match(call(ctx, "checkGithubCommit", { part: "E", link: sha }, lead).error, /before your Part E started/);
  when = new Date(Date.now() + 1000).toISOString();
  const got = ok(call(ctx, "checkGithubCommit", { part: "E", link: "https://github.com/acme/shop/commit/" + sha }, lead));
  assert.equal(got.commit.author, "lead-gh");
  ok(call(ctx, "getCodingTest", { part: "E" }, member));
  assert.match(call(ctx, "checkGithubCommit", { part: "E", link: sha }, member).error, /already handed in/);
  const done = ok(call(ctx, "submitCodingTest", { part: "E" }, lead));
  assert.equal(done.score, 3.5);
  assert.match(gas.lastGradePrompt, /CHANGE made on GitHub[\s\S]*THE STUDENT'S COMMIT[\s\S]*\+lo, hi = 0, len\(xs\)/);
  assert.equal(ok(call(ctx, "submitCodingTest", { part: "E" }, member)).score, 0, "no commit checked: 0");
});
