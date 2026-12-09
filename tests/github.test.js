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
