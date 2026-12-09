const test = require("node:test");
const assert = require("node:assert");
const { createGas } = require("./gas_harness");

const res = (code, body) => ({ getResponseCode: () => code, getContentText: () => (typeof body === "string" ? body : JSON.stringify(body)) });

function fakeGithub(ctx, files, calls) {
  const tree = Object.keys(files).map(p => ({ path: p, type: "blob", size: files[p].length }));
  const answer = url => {
    calls.push(url);
    if (/\/repos\/acme\/shop$/.test(url)) return res(200, { default_branch: "dev" });
    if (/\/git\/trees\/dev\?recursive=1$/.test(url)) return res(200, { tree });
    const m = url.match(/\/contents\/(.+)\?ref=dev$/);
    if (m) return res(200, files[decodeURIComponent(m[1])]);
    return res(404, {});
  };
  ctx.UrlFetchApp = { fetch: url => answer(url), fetchAll: reqs => reqs.map(r => answer(r.url)) };
}

test("parseGithubRepo_ accepts common link forms and rejects others", () => {
  const { ctx } = createGas();
  assert.deepEqual(Array.from(Object.values(ctx.parseGithubRepo_("https://github.com/Acme/shop.git"))), ["Acme", "shop"]);
  assert.equal(ctx.parseGithubRepo_("github.com/acme/shop/tree/main/src").repo, "shop");
  assert.equal(ctx.parseGithubRepo_("git@github.com:acme/my.app.git").repo, "my.app");
  assert.equal(ctx.parseGithubRepo_("https://gitlab.com/acme/shop"), null);
  assert.equal(ctx.parseGithubRepo_(""), null);
});

test("readTeamRepo_ reads README, schema and main source files, skips junk, keeps the result", () => {
  const { ctx } = createGas();
  ctx.teamRepoUrl_ = () => "https://github.com/acme/shop";
  const files = {
    "README.md": "# Shop\nOnline store.",
    "db/schema.sql": "CREATE TABLE orders (id INT);",
    "src/app.py": "def main(): pass",
    "src/utils.py": "x = 1",
    "node_modules/lib/index.js": "junk",
    "static/logo.png": "binary",
    "package-lock.json": "{}"
  };
  const calls = [];
  fakeGithub(ctx, files, calls);
  const r = ctx.readTeamRepo_("A-01");
  assert.equal(r.ok, true, r.error);
  assert.equal(r.branch, "dev");
  assert.deepEqual(Array.from(r.files), ["README.md", "db/schema.sql", "src/app.py", "src/utils.py"]);
  assert.match(r.summary, /CREATE TABLE orders/);
  assert.doesNotMatch(r.summary, /node_modules/);
  const n = calls.length;
  ctx.readTeamRepo_("A-01");
  assert.equal(calls.length, n, "second read comes from the cache");
});

test("readTeamRepo_ explains missing, non-GitHub and private repos", () => {
  const { ctx } = createGas();
  ctx.teamRepoUrl_ = () => "";
  assert.equal(ctx.readTeamRepo_("A-01").error, "no repository link saved");
  ctx.teamRepoUrl_ = () => "https://drive.google.com/x";
  assert.equal(ctx.readTeamRepo_("A-01").error, "not a GitHub repository link");
  ctx.teamRepoUrl_ = () => "https://github.com/acme/secret";
  fakeGithub(ctx, {}, []);
  assert.equal(ctx.readTeamRepo_("A-01").error, "repository not found or private");
});

test("readTeamRepo_ sends GITHUB_TOKEN when set and keeps the summary under the size limit", () => {
  const { ctx, props } = createGas();
  props.set("GITHUB_TOKEN", "tok123");
  ctx.teamRepoUrl_ = () => "https://github.com/acme/shop";
  const big = "x".repeat(20000);
  const files = { "README.md": big, "a.py": big, "b.py": big, "c.py": big };
  const seenAuth = [];
  fakeGithub(ctx, files, []);
  const inner = ctx.UrlFetchApp;
  ctx.UrlFetchApp = {
    fetch: (u, o) => { seenAuth.push(o.headers.Authorization); return inner.fetch(u); },
    fetchAll: reqs => { reqs.forEach(r => seenAuth.push(r.headers.Authorization)); return inner.fetchAll(reqs); }
  };
  const r = ctx.readTeamRepo_("A-01");
  assert.ok(seenAuth.every(a => a === "Bearer tok123"));
  assert.ok(r.summary.length <= 30000, "summary " + r.summary.length);
  assert.match(r.summary, /file cut here/);
});

test("checkTeamRepos is owner-only", () => {
  const { ctx } = createGas({ activeUser: "", effectiveUser: "owner@example.com" });
  assert.throws(() => ctx.checkTeamRepos(), /403/);
});

test("Code Understanding section: questions are made from the repository, which is read only for that section", () => {
  const { ctx } = createGas();
  let reads = 0, info = null;
  ctx.readTeamRepo_ = () => { reads++; return { ok: true, owner: "acme", repo: "shop", summary: "=== FILE db/schema.sql ===\nCREATE TABLE orders" }; };
  const gen = ctx.generateBankWithAi_;
  ctx.generateBankWithAi_ = (tid, stg, pid, stageInfo, k, c) => { if (pid === "code") info = stageInfo; return gen(tid, stg, pid, stageInfo, k, c); };
  assert.equal(reads, 0);
  const bank = ctx.getOrCreateProjectQuestionBank_("A-03", 1, "code", "");
  assert.equal(reads, 1);
  assert.ok(bank.mcqs.length > 0);
  assert.match(info.stagePayload, /^=== FILE db\/schema.sql/);
  assert.equal(ctx.PERSONAS.code.name, "Code Understanding");
});

test("Code Understanding section explains a missing repository instead of making questions", () => {
  const { ctx } = createGas();
  ctx.readTeamRepo_ = () => ({ ok: false, error: "no repository link saved" });
  assert.throws(() => ctx.getOrCreateProjectQuestionBank_("A-03", 1, "code", ""), /GitHub repository \(no repository link saved\)/);
});

test("the AI prompt for Code Understanding carries the code rules and more of the repository", () => {
  const { ctx } = createGas();
  let prompt = "";
  ctx.callGeminiParallel_ = (payloads) => { prompt = JSON.stringify(payloads); throw new Error("stop"); };
  const info = { text: "R".repeat(30000), stagePayload: "R".repeat(30000), hasDeliverables: true, title: "Shop" };
  try { ctx.callGeminiGenerateBank_("A-03", 1, "code", info, "k".repeat(39), { simple: 1, medium: 1, complex: 1, total: 3 }, []); } catch (e) {}
  assert.match(prompt, /CODE UNDERSTANDING SECTION/);
  assert.match(prompt, /R{30000}/);
});
