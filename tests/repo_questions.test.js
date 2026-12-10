const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

function setup() {
  const gas = createGas();
  const { ctx } = gas;
  const links = { "A-01": "https://github.com/acme/a1", "A-02": "", "A-03": "https://github.com/acme/a3", "B-10": "https://github.com/acme/private" };
  ctx.getCohortProjects_ = () => Object.keys(links).map((id) => ({ team: { team_id: id } }));
  ctx.teamRepoUrl_ = (id) => links[ctx.resolveTeamId_(id)] || "";
  ctx.readTeamRepo_ = (id) => /private/.test(ctx.teamRepoUrl_(id)) ? { ok: false, error: "repository not found or private" }
    : { ok: true, url: ctx.teamRepoUrl_(id), summary: "=== FILE app.py ===\ndef add(a,b): return a+b" };
  ctx.geminiKeyCandidates_ = () => ["k".repeat(39)];
  ctx.ensureGraderTrigger_ = () => { gas.triggered = true; };
  gas.calls = [];
  gas.fail = false;
  ctx.callGeminiParallel_ = (payloads) => {
    gas.calls.push(payloads.length);
    return payloads.map(() => gas.fail ? { ok: false, error: "503 overloaded" } : { ok: true, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      mcqs: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => ({ question: "Q" + n + " about add()", file: "app.py", options: ["a", "b", "c", "d"], correctIndex: 1 })),
      codeTasks: [{ prompt: "hash", starterCode: "", modelAnswer: "m", rubric: ["r"] }, { prompt: "dijkstra", starterCode: "", modelAnswer: "m", rubric: ["r"] }, { prompt: "slots", starterCode: "", modelAnswer: "m", rubric: ["r"] }] }) }] } }] }) });
  };
  return gas;
}
const HOD = { role: "HOD" };

test("HOD queues all teams; teams without a link are marked; one background run makes each readable repo's 10 MCQ + 3 coding-choice set in one parallel call", () => {
  const gas = setup(), { ctx } = gas;
  const q = ctx.queueRepoQuestions_(HOD, {});
  assert.equal(q.queued, 3);
  assert.deepEqual(Array.from(q.noLink), ["A-02"]);
  assert.equal(gas.triggered, true);

  const r = ctx.processRepoQuestionQueue_(Date.now() + 60000);
  assert.deepEqual(gas.calls, [2], "A-01 and A-03 sent to Gemini together");
  assert.equal(r.remaining, 0);
  const byTeam = Object.fromEntries(ctx.getRepoQuestions_(HOD).teams.map((t) => [t.teamId, t]));
  assert.equal(byTeam["A-01"].status, "done");
  assert.deepEqual(Array.from(byTeam["A-01"].questions, (q) => q.type), ["mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "code", "code", "code"]);
  assert.equal(byTeam["A-01"].questions[0].file, "app.py");
  assert.equal(byTeam["B-10"].status, "error");
  assert.match(byTeam["B-10"].error, /private/);
  assert.equal(byTeam["A-02"].status, "error");
});

test("a failed AI call stays queued and is retried; after 3 attempts it becomes an error", () => {
  const gas = setup(), { ctx } = gas;
  ctx.queueRepoQuestions_(HOD, { teamIds: ["A-01"] });
  gas.fail = true;
  assert.equal(ctx.processRepoQuestionQueue_(0).remaining, 1);
  assert.equal(ctx.getRepoQuestions_(HOD).teams[0].status, "queued");
  ctx.processRepoQuestionQueue_(0);
  ctx.processRepoQuestionQueue_(0);
  const t = ctx.getRepoQuestions_(HOD).teams[0];
  assert.equal(t.status, "error");
  assert.match(t.error, /503/);
  gas.fail = false;
  ctx.queueRepoQuestions_(HOD, { teamIds: ["A-01"] });
  ctx.processRepoQuestionQueue_(0);
  assert.equal(ctx.getRepoQuestions_(HOD).teams.length, 1, "regenerate reuses the team's row");
  assert.equal(ctx.getRepoQuestions_(HOD).teams[0].status, "done");
});

test("only the HOD can queue; staff can read", () => {
  const sec = require("fs").readFileSync(require("path").join(__dirname, "..", "Security.js"), "utf8");
  assert.match(sec, /"queueRepoQuestions": \["HOD"\]/);
  assert.match(sec, /"getRepoQuestions": STAFF_ROLES_/);
});

test("code tasks ask for the team's own logic, never library work; older sets are rebuilt on next use", () => {
  const gas = setup(), { ctx } = gas;
  const p = ctx.rqPrompt_("A-01", { summary: "x" });
  assert.match(p, /ALGORITHMS AND DATA STRUCTURES their project uses[\s\S]*hash map[\s\S]*binary search[\s\S]*BST/);
  assert.match(p, /NEVER ask for things a library does for them \(generating a fingerprint/);
  assert.doesNotMatch(p, /Dijkstra/);
  ctx.ensureRepoQuestionsTable_();
  ctx.rqSave_("A-01", { status: "done", questionsJson: JSON.stringify([...Array(10)].map(() => ({ type: "mcq" })).concat([{ type: "code" }, { type: "code" }, { type: "code" }])) });
  let made = 0;
  ctx.callGeminiApiCascade_ = () => { made++; return { text: JSON.stringify({
    mcqs: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ question: "Q" + n, options: ["a", "b", "c", "d"], correctIndex: 0 })),
    codeTasks: [{ prompt: "own logic 1", starterCode: "", modelAnswer: "m", rubric: ["r"] }, { prompt: "own logic 2", starterCode: "", modelAnswer: "m", rubric: ["r"] }, { prompt: "own logic 3", starterCode: "", modelAnswer: "m", rubric: ["r"] }] }) }; };
  const set = ctx.getTeamRepoTestSet_("A-01");
  assert.equal(made, 1, "old set rebuilt");
  assert.equal(set[10].prompt, "own logic 1");
  ctx.getTeamRepoTestSet_("A-01");
  assert.equal(made, 1, "new set reused");
});

test("questions check the code against the team's own requirements and design; rules-2 sets are rebuilt", () => {
  const gas = setup(), { ctx } = gas;
  ctx.getStageSpecificPortfolioPayload_ = (t, s) => ({ text: s === 1 ? "FR-01 book a room" : "Layers: API, DB" });
  const p = ctx.rqPrompt_("A-01", { summary: "x" });
  assert.match(p, /FR-01 book a room/);
  assert.match(p, /Layers: API, DB/);
  assert.match(p, /is implemented mainly in which file/);
  assert.match(p, /Architecture style/);
  assert.match(p, /Which folder contains the backend API code/);
  ctx.ensureRepoQuestionsTable_();
  ctx.rqSave_("A-01", { status: "done", questionsJson: JSON.stringify([...Array(10)].map(() => ({ type: "mcq" })).concat([{ type: "code", rules: 2 }, { type: "code" }, { type: "code" }])) });
  let made = 0;
  ctx.callGeminiApiCascade_ = () => { made++; return { text: JSON.stringify({
    mcqs: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ area: "Key file", question: "Q" + n, options: ["a", "b", "c", "d"], correctIndex: 0 })),
    codeTasks: [{ prompt: "c1", modelAnswer: "m", rubric: ["r"], starterCode: "" }, { prompt: "c2", modelAnswer: "m", rubric: ["r"], starterCode: "" }, { prompt: "c3", modelAnswer: "m", rubric: ["r"], starterCode: "" }] }) }; };
  const set = ctx.getTeamRepoTestSet_("A-01");
  assert.equal(made, 1);
  assert.equal(set[0].title, "MCQ 1 · Key file");
});

test("project with a SQL database: 2 code + 1 SQL choice (run on SQLite); without: 3 code", () => {
  const gas = setup(), { ctx } = gas;
  assert.match(ctx.rqPrompt_("A-01", { summary: "x" }), /ONLY IF the project uses a SQL database[\s\S]*SQLite 3[\s\S]*make 3 code tasks and NO sqlTask/);
  const mcqs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ question: "Q" + n, options: ["a", "b", "c", "d"], correctIndex: 0 }));
  const c = (p) => ({ prompt: p, starterCode: "", modelAnswer: "m", rubric: ["r"] });
  const withSql = ctx.rqNormalize_({ mcqs, codeTasks: [c("a"), c("b")], sqlTask: c("count orders") });
  assert.deepEqual(Array.from(withSql.slice(10), (t) => t.type), ["code", "code", "sql"]);
  assert.equal(withSql[12].choice, true);
  assert.equal(ctx.compilerFor_(withSql[12].language), "sqlite-3");
  assert.deepEqual(Array.from(ctx.rqNormalize_({ mcqs, codeTasks: [c("a"), c("b"), c("c")] }).slice(10), (t) => t.type), ["code", "code", "code"]);
  assert.equal(ctx.rqNormalize_({ mcqs, codeTasks: [c("a"), c("b")] }), null, "no SQL and only 2 code: incomplete");
});
