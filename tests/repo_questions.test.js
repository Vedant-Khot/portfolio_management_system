const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

const REPO = "=== FILE app.py ===\ndef find(xs, t):\n    for i, x in enumerate(xs):\n        if x == t:\n            return i\n    return -1\n";
const MOD = [{ file: "app.py", snippet: "def find(xs, t):\n    for i, x in enumerate(xs):\n        if x == t:\n            return i\n    return -1", instruction: "binary search", checks: ["sorted"], hint: "h", language: "Python" }];

function setup() {
  const gas = createGas();
  const { ctx } = gas;
  const links = { "A-01": "https://github.com/acme/a1", "A-02": "", "A-03": "https://github.com/acme/a3", "B-10": "https://github.com/acme/private" };
  ctx.getCohortProjects_ = () => Object.keys(links).map((id) => ({ team: { team_id: id } }));
  ctx.teamRepoUrl_ = (id) => links[ctx.resolveTeamId_(id)] || "";
  ctx.readTeamRepo_ = (id) => /private/.test(ctx.teamRepoUrl_(id)) ? { ok: false, error: "repository not found or private" }
    : { ok: true, url: ctx.teamRepoUrl_(id), summary: REPO };
  ctx.geminiKeyCandidates_ = () => ["k".repeat(39)];
  ctx.ensureGraderTrigger_ = () => { gas.triggered = true; };
  gas.calls = [];
  gas.fail = false;
  ctx.callGeminiParallel_ = (payloads) => {
    gas.calls.push(payloads.length);
    return payloads.map(() => gas.fail ? { ok: false, error: "503 overloaded" } : { ok: true, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      mcqs: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => ({ question: "Q" + n + " about add()", file: "app.py", options: ["a", "b", "c", "d"], correctIndex: 1 })),
      codeTasks: [{ prompt: "hash", starterCode: "", modelAnswer: "m", rubric: ["r"] }, { prompt: "dijkstra", starterCode: "", modelAnswer: "m", rubric: ["r"] }, { prompt: "slots", starterCode: "", modelAnswer: "m", rubric: ["r"] }], modTasks: MOD }) }] } }] }) });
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
  assert.deepEqual(Array.from(byTeam["A-01"].questions, (q) => q.type), ["mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "mcq", "code", "code", "code", "mod"]);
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
  assert.match(p, /ALGORITHMS AND DATA STRUCTURES their project.s CODE really uses[\s\S]*hash map[\s\S]*binary search[\s\S]*NEAREST simple algorithm/);
  assert.match(p, /no trees, graphs, BFS\/DFS, shortest paths or recursion/, "easy level only");
  assert.match(p, /Keep it EASY \(the easiest LeetCode level, 5-15 lines/);
  assert.match(p, /NEVER ask for things a library does for them \(generating a fingerprint/);
  assert.doesNotMatch(p, /Dijkstra/);
  ctx.ensureRepoQuestionsTable_();
  ctx.rqSave_("A-01", { status: "done", questionsJson: JSON.stringify([...Array(10)].map(() => ({ type: "mcq" })).concat([{ type: "code" }, { type: "code" }, { type: "code" }])) });
  let made = 0;
  ctx.callGeminiApiCascade_ = () => { made++; return { text: JSON.stringify({
    mcqs: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ question: "Q" + n, options: ["a", "b", "c", "d"], correctIndex: 0 })),
    codeTasks: [{ prompt: "own logic 1", starterCode: "", modelAnswer: "m", rubric: ["r"] }, { prompt: "own logic 2", starterCode: "", modelAnswer: "m", rubric: ["r"] }, { prompt: "own logic 3", starterCode: "", modelAnswer: "m", rubric: ["r"] }], modTasks: MOD }) }; };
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
    codeTasks: [{ prompt: "c1", modelAnswer: "m", rubric: ["r"], starterCode: "" }, { prompt: "c2", modelAnswer: "m", rubric: ["r"], starterCode: "" }, { prompt: "c3", modelAnswer: "m", rubric: ["r"], starterCode: "" }], modTasks: MOD }) }; };
  const set = ctx.getTeamRepoTestSet_("A-01");
  assert.equal(made, 1);
  assert.equal(set[0].title, "MCQ 1 · Key file");
});

test("project with a SQL database: 2 code + 1 SQL choice (run on SQLite); without: 3 code", () => {
  const gas = setup(), { ctx } = gas;
  assert.match(ctx.rqPrompt_("A-01", { summary: "x" }), /ONLY IF the project uses a SQL database[\s\S]*SQLite 3[\s\S]*give NO sqlTask/);
  const mcqs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ question: "Q" + n, options: ["a", "b", "c", "d"], correctIndex: 0 }));
  const c = (p) => ({ prompt: p, starterCode: "", modelAnswer: "m", rubric: ["r"] });
  const withSql = ctx.rqNormalize_({ mcqs, codeTasks: [c("a"), c("b")], sqlTask: c("count orders"), modTasks: MOD }, REPO);
  assert.deepEqual(Array.from(withSql.slice(10), (t) => t.type), ["code", "code", "sql", "mod"]);
  assert.equal(withSql[12].choice, true);
  assert.equal(ctx.compilerFor_(withSql[12].language), "sqlite-3");
  assert.deepEqual(Array.from(ctx.rqNormalize_({ mcqs, codeTasks: [c("a"), c("b"), c("c")], modTasks: MOD }, REPO).slice(10), (t) => t.type), ["code", "code", "code", "mod"]);
  assert.equal(ctx.rqNormalize_({ mcqs, codeTasks: [c("a"), c("b")], modTasks: MOD }, REPO), null, "no SQL and only 2 code: incomplete");
});

test("Part C tasks: modify a real snippet; invented snippets are dropped; B tasks are 'any 2 of 3'; rules-7 sets are rebuilt", () => {
  const gas = setup(), { ctx } = gas;
  assert.match(ctx.rqPrompt_("A-01", { summary: "x" }), /'modTasks'[\s\S]*COPIED EXACTLY[\s\S]*binary search with a linear search/);
  const mcqs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ question: "Q" + n, options: ["a", "b", "c", "d"], correctIndex: 0 }));
  const c = (p) => ({ prompt: p, starterCode: "", modelAnswer: "m", rubric: ["r"] });
  const set = ctx.rqNormalize_({ mcqs, codeTasks: [c("a"), c("b"), c("c")], modTasks: MOD }, REPO);
  assert.equal(set[13].type, "mod");
  assert.equal(set[13].prompt, "binary search");
  assert.equal(set[13].snippet, MOD[0].snippet);
  assert.equal(set[10].pick, 2);
  const invented = [{ file: "x.py", snippet: "def nope():\n    made = 1\n    up = 2\n    return made + up", instruction: "x" }];
  assert.equal(ctx.rqNormalize_({ mcqs, codeTasks: [c("a"), c("b"), c("c")], modTasks: invented }, REPO), null, "no real snippet: set incomplete");
  ctx.ensureRepoQuestionsTable_();
  ctx.rqSave_("A-01", { status: "done", questionsJson: JSON.stringify([...Array(10)].map(() => ({ type: "mcq" })).concat([{ type: "code", rules: 7 }, { type: "code" }, { type: "code" }])) });
  let made = 0;
  ctx.callGeminiApiCascade_ = () => { made++; return { text: JSON.stringify({ mcqs, codeTasks: [c("a"), c("b"), c("c")], modTasks: MOD }) }; };
  assert.equal(ctx.getTeamRepoTestSet_("A-01").length, 14);
  ctx.getTeamRepoTestSet_("A-01");
  assert.equal(made, 1, "rebuilt once, then reused");
});

test("templates and tasks are asked to use beginner-level code only (no pair, struct, class)", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "RepoQuestions.js"), "utf8");
  assert.match(src, /Beginner-level code only[\s\S]*NEVER use pair, tuple, struct/);
  assert.match(src, /no pairs, structs or classes needed/);
});

test("a language template that already prints the right answer is rejected; explanations are cut from expected outputs", () => {
  const { ctx } = setup();
  const t = { type: "code", title: "T", examples: [{ input: "3 1 2", output: "1 2 3" }], starters: { Java: "solved", C: "empty" } };
  ctx.PropertiesService.getScriptProperties().setProperty("ONLINE_COMPILER_KEY", "k");
  ctx.runCodeOnline_ = (lang) => ({ ok: true, exitCode: 0, output: lang === "Java" ? "1 2 3\n" : "0\n" });
  ctx.rqCheckStarters_([t]);
  assert.deepEqual(Object.keys(t.starters), ["C"]);
  assert.equal(ctx.expectedOutput_("[64, 256]\n me Explanations: sorted."), "[64, 256]");
  assert.equal(ctx.expectedOutput_("2\nExplanation: found"), "2");
});

test("Part C modify tasks come only from the team's main programming language (no SQL/Prisma)", () => {
  const { ctx } = setup();
  const repo = "=== REPOSITORY ===\nFile tree:\nsrc/a.cpp\nsrc/b.cpp\nsrc/c.hpp\nweb/x.js\ndb/schema.sql\nprisma/schema.prisma\n\n=== FILE src/a.cpp ===";
  const mods = [{ file: "db/schema.sql" }, { file: "web/x.js" }, { file: "src/a.cpp" }, { file: "prisma/schema.prisma" }, { file: "src/c.hpp" }];
  assert.deepEqual(Array.from(ctx.rqMainLangMods_(mods, repo), (m) => m.file), ["src/a.cpp", "src/c.hpp"]);
  assert.deepEqual(Array.from(ctx.rqMainLangMods_([{ file: "db/schema.sql" }, { file: "web/x.js" }], repo), (m) => m.file), ["web/x.js"], "no main-language task: other program code");
  assert.deepEqual(Array.from(ctx.rqMainLangMods_([{ file: "db/schema.sql" }], repo), (m) => m.file), ["db/schema.sql"], "nothing else: kept");
});

test("every new task's solution is run: its real output becomes the expected one; bad tasks are replaced by spares, then team tasks", () => {
  const { ctx } = setup();
  ctx.PropertiesService.getScriptProperties().setProperty("ONLINE_COMPILER_KEY", "k");
  const T = "print(f(input()))";
  const mk = (p, o) => Object.assign({ type: "code", title: "Code 9: " + p, prompt: p, rules: ctx.RQ_RULES_, language: "Python", starterCode: T, modelAnswer: "SOLVED " + p, examples: [{ input: "1 2", output: "prose about it", explanation: "x" }] }, o);
  ctx.runCodeOnline_ = (l, code) => /down/.test(code) ? { ok: false, error: "502" } : { ok: true, exitCode: /crash/.test(code) ? 1 : 0, error: "", output: /SOLVED|SELECT/.test(code) ? "3\n" : "0\n" };
  const set = (tasks, spares) => Object.assign([{ type: "mcq" }].concat(tasks, [{ type: "mod" }]), { spares });
  const sql = mk("sql", { type: "sql", title: "SQL query", starterCode: "CREATE TABLE a(x);", modelAnswer: "SELECT 1", examples: [{ input: "", output: "rows" }] });
  let r = ctx.rqVerifyTasks_(set([mk("a"), mk("bare", { starterCode: "def f():\n    pass" }), sql], [mk("crash"), mk("spare")]));
  assert.deepEqual(Array.from(r, (t) => t.title || t.type), ["mcq", "Code 1: a", "Code 2: spare", "SQL query", "mod"]);
  assert.equal(r[1].examples[0].output, "3");
  assert.equal(r[1].examples[0].explanation, "", "it explained another answer");
  const noTables = Object.assign({}, sql, { starterCode: "-- query" }), code = mk("dict", { examples: [{ input: "rooms = [{'id': 1}], n = 2", output: "1" }] });
  assert.equal(ctx.rqVerifyTasks_(set([mk("a"), code, noTables], [])), null, "not enough good tasks");
  r = ctx.rqVerifyTasks_(set([mk("a"), code, mk("b")], []), [mk("team")]);
  assert.deepEqual(Array.from(r.slice(1, 4), (t) => t.prompt), ["a", "b", "team"]);
  assert.equal(ctx.rqVerifyTasks_(set([mk("a"), code, mk("b")], []), [mk("old", { rules: 12 })]), null, "old unchecked team tasks are not used");
  assert.throws(() => ctx.rqVerifyTasks_(set([mk("down")], [])), /code runner/, "runner down: not saved unchecked");
});

test("a template whose default value is right on only one example is kept", () => {
  const { ctx } = setup();
  ctx.runCodeOnline_ = () => ({ ok: true, exitCode: 0, output: "0\n" });
  const t = (b) => ({ examples: [{ input: "1", output: "0" }, { input: "2", output: b }] });
  assert.equal(ctx.rqTemplateSolves_(t("5"), "C", "x", "0\n"), false);
  assert.equal(ctx.rqTemplateSolves_(t("0"), "C", "x", "0\n"), true);
});
