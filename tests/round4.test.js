/**
 * Round 4: persona labels, platform name, no AI feedback for students on the Results page.
 * Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { createGas } = require("./gas_harness");
const { loadClientApp } = require("./client_harness");

const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const NAME = "CSE(AI) Mini Project Portfolio Management";

test("persona: 'Theme-Based Knowledge' everywhere in the UI; the AI prompt keeps its original wording", () => {
  const { ctx } = createGas();
  assert.equal(ctx.PERSONAS.theme.name, "Theme-Based Knowledge");
  assert.match(read("rag_mentor.html"), /name: "Theme-Based Knowledge"/);
  for (const f of ["rag_mentor.html", "client_app.source.js", "Mentor.js"]) {
    assert.doesNotMatch(read(f).replace(/promptName: 'Theme-Based Expertise'/, ""), /Theme-Based Expertise/, f);
  }
  assert.match(read("Mentor.js"), /persona\.promptName \|\| persona\.name/);
  assert.doesNotMatch(read("client_app.source.js"), /Persona Focus/);
  assert.match(read("client_app.source.js"), /<th[^>]*>Persona Type<\/th>/);
});

test("platform name: tab title, splash, loading text, header, login page and e-mails", () => {
  assert.match(read("Code.js"), new RegExp('setTitle\\(isSandbox \\? "🧪 ' + NAME.replace(/[()]/g, "\\$&") + ' \\(Testing Sandbox\\)" : "' + NAME.replace(/[()]/g, "\\$&") + '"\\)'));
  const index = read("index.html");
  assert.ok(index.includes("<title>" + NAME + "</title>"));
  assert.ok(index.includes(">" + NAME + "</div>"), "splash");
  assert.ok(index.includes("Loading " + NAME), "loading text");
  assert.ok(index.includes('text-overflow:ellipsis;min-width:0;cursor:pointer" title="' + NAME + '"'), "header shortens instead of overlapping");
  assert.doesNotMatch(index, /ProjectGate AI/);
  assert.ok(read("AuthCredentials.js").includes('subject: "' + NAME + ': Your password verification code"'));

  const a = loadClientApp();
  Object.assign(a.win.APP, { authenticated: false });
  a.win.renderApp();
  const all = Object.values(a.els).map(e => String(e.innerHTML || "")).join("");
  assert.ok(all.includes(NAME), "login page shows the platform name");
});

test("Results page: no AI feedback for students; faculty still see the evaluation note", () => {
  const { ctx } = createGas();
  const projects = JSON.parse(JSON.stringify(ctx.getCohortProjects_()));
  const result = {
    allocationId: "A1", studentUsn: "01FE24BCI028", studentName: "Lead", teamId: "A-03", stage: 1, personaId: "theme",
    personaName: "Knowledge", status: "completed", isCompleted: true, score: 1, maxScore: 10, mcqScore: 0, descScore: 1,
    mcqSubmitted: true, descSubmitted: true, questions: [{ questionId: "D1", type: "descriptive", questionText: "Explain X", answer: "because", scoreAwarded: 1, attemptsCount: 1, hint: "AI SAYS GOOD JOB", expectedAnswer: "model" }]
  };
  for (const [role, session, shown] of [
    ["Student", { role: "Student", usn: "01FE24BCI028", teamId: "A-03", name: "Lead", token: "t" }, false],
    ["Faculty", { role: "Faculty", email: "jyothi.patil@kletech.ac.in", name: "F", token: "t" }, true]
  ]) {
    const a = loadClientApp();
    Object.assign(a.win.APP, { authenticated: true, role, page: "assessment-results", session, overview: { projects } });
    a.win.ASSESSMENT_RESULTS_STATE.loaded = true;
    a.win.ASSESSMENT_RESULTS_STATE.data = { results: [result] };
    a.win.ASSESSMENT_RESULTS_STATE.selectedResult = result;
    a.win.renderApp();
    const html = a.html();
    assert.equal(/AI SAYS GOOD JOB/.test(html), shown, role);
  }
});

/* ---------- Lighter server code and overview response ---------- */
test("overview: one light project list (no stage contents), well under the old 919 KB", () => {
  const { ctx } = createGas();
  const ov = ctx.getDepartmentOverview_();
  assert.equal(ov.teams, undefined, "list sent once, not as teams + projects");
  assert.equal(ov.projects.length, 33);
  const st = ov.projects[0].stages;
  assert.ok(st.length > 0 && st.every(s => s.fields === undefined && "status" in s), "only number/status/score per stage");
  const kb = JSON.stringify(ov).length / 1024;
  assert.ok(kb < 200, "overview is " + Math.round(kb) + " KB");
  assert.deepEqual(ctx.getCohortSeedProjects_().map(p => p.project_id), ov.projects.map(p => p.project_id));
  // The full portfolio still has its stage contents
  const port = ctx.getTeamPortfolio_("A-01");
  assert.ok(Object.keys(port.stages[0].fields).length > 0);
  assert.ok(!fs.existsSync(path.join(ROOT, "CohortSeed.js")), "duplicate seed file removed");
});

test("AI Mentor loads the team's portfolio before checking stage deliverables", () => {
  const src = read("rag_mentor.html");
  const i = src.indexOf("window.startAssessmentQuiz = async function");
  const block = src.slice(i, src.indexOf("checkStageHasDeliverables(projCheck", i));
  assert.match(block, /!projCheck\._portfolioSyncedAt[\s\S]*await window\.refreshCurrentPortfolio_\(\)/);
});

test("after a save/review/evidence action only that team's portfolio is reloaded", async () => {
  const projects = JSON.parse(JSON.stringify(createGas().ctx.getDepartmentOverview_().projects));
  const a = loadClientApp({ respond: req => (req.action === "getTeamPortfolio" ? { stages: {}, documents: [] } : undefined) });
  Object.assign(a.win.APP, { authenticated: true, role: "HOD", page: "hod-dashboard", session: { role: "HOD", token: "t" }, overview: { projects } });
  a.calls.length = 0;
  await a.win.refreshProject_("PROJ-A01");
  const actions = a.calls.map(c => c.action);
  assert.deepEqual(actions, ["getTeamPortfolio"], "no full department reload");
  assert.equal(a.calls[0].payload.teamId, "A-01");
  const src = read("client_app.source.js");
  for (const fn of ["saveJourneyStage"]) {
    const i = src.indexOf("window." + fn + " = ");
    const body = src.slice(i, src.indexOf("\n  };\n", i));
    assert.match(body, /refreshProject_\(/, fn);
    assert.doesNotMatch(body, /refreshAll\(/, fn);
  }
});

test("dead code removed: no register/admin pages, logo embedded once, no dark-theme CSS", () => {
  const src = read("client_app.source.js");
  for (const gone of ["registerUser", "renderAdminPage", "renderRegisterPage", "adminImportRosterRows", "adminAddStudent", "adminAddFaculty", "getProjectPortfolioExport", "Create Account</button>", "Register here"]) {
    assert.ok(!src.includes(gone), gone);
  }
  const index = read("index.html");
  assert.equal((index.match(/data:image\/png;base64/g) || []).length, 1);
  assert.match(index, /getElementById\("sidebar-logo-img"\)\.src = document\.getElementById\("pg-logo-src"\)\.src/);
  assert.doesNotMatch(read("styles.html").replace(/\/\*[\s\S]*?\*\//g, ""), /data-theme=["']?dark/);
});

test("browser code and seed live in HTML files, not in server code; the bundle matches the source", () => {
  const { ctx } = createGas();
  const src = read("client_app.source.js");
  assert.equal(read("client_bundle.html"), src.length + ":" + Buffer.from(src, "utf8").toString("base64") + "\n", "run node _gen_client_scripts.js");
  assert.match(read("client_bundle.html"), /^\d+:[A-Za-z0-9+/=]+\n$/, "nothing HtmlService can interpret");
  const b = ctx.loadClientAppBundle();
  assert.equal(b.success, true, b.error);
  assert.equal(b.script, src);
  // a truncated copy is reported, not served
  const full = read("client_bundle.html");
  const realFile = ctx.HtmlService.createHtmlOutputFromFile;
  ctx.HtmlService.createHtmlOutputFromFile = n => (n === "client_bundle" ? { getContent: () => full.slice(0, full.length - 400) } : realFile(n));
  assert.match(String(ctx.loadClientAppBundle().error), /damaged/);
  ctx.HtmlService.createHtmlOutputFromFile = realFile;
  assert.equal(ctx.getPreseededProjects_().length, 33);
  assert.equal(ctx.getPreseededProjects_(), ctx.getPreseededProjects_(), "parsed once per request");
  const serverKb = fs.readdirSync(ROOT).filter(f => /\.js$/.test(f) && !/^_|client_app\.source/.test(f))
    .reduce((n, f) => n + fs.statSync(path.join(ROOT, f)).size, 0) / 1024;
  assert.ok(serverKb < 500, "server code is " + Math.round(serverKb) + " KB");
});

test("login: startup redraws no longer wipe what the user typed; a sign-in clears the form", () => {
  const a = loadClientApp();
  Object.assign(a.win.APP, { authenticated: false, loginRole: "Student", loginError: "" });
  const loginEl = a.win.document.getElementById("login-screen");
  loginEl.dataset.renderedFor = ""; // the app already drew it once while loading
  let writes = 0, html = "";
  Object.defineProperty(loginEl, "innerHTML", { get: () => html, set: v => { writes++; html = v; } });
  a.win.renderApp();
  assert.equal(writes, 1);
  a.win.document.getElementById("login-identifier").value = "01FE24BCI028";
  // the app keeps loading: team list, first sync, ... each calls renderApp()
  a.win.renderApp(); a.win.renderApp();
  assert.equal(writes, 1, "form not redrawn while nothing on it changed");
  assert.equal(a.win.document.getElementById("login-identifier").value, "01FE24BCI028");

  // a wrong password shows the error and keeps the typed ID
  a.win.APP.loginError = "Invalid credentials.";
  a.win.renderApp();
  assert.equal(writes, 2);
  assert.equal(a.win.document.getElementById("login-identifier").value, "01FE24BCI028");
  // switching role redraws an empty form
  a.win.setLoginRole("Faculty");
  assert.equal(writes, 3);

  // after signing in the hidden form is emptied, so the next sign-out starts clean
  Object.assign(a.win.APP, { authenticated: true, role: "Student", page: "portfolio", session: { role: "Student", usn: "01FE24BCI028", teamId: "A-03", token: "t" } });
  a.win.renderApp();
  assert.equal(html, "");
  assert.equal(loginEl.dataset.renderedFor, "");
});

test("the AI Mentor page is served from its encoded copy (HtmlService altered its scripts when served raw)", () => {
  const { ctx } = createGas();
  const src = read("rag_mentor.html");
  assert.equal(read("rag_mentor_page.html"), src.length + ":" + Buffer.from(src, "utf8").toString("base64") + "\n", "run node _gen_client_scripts.js");
  const r = ctx.loadPageHtml("rag_mentor");
  assert.equal(r.success, true, r.error);
  assert.equal(r.html, src, "exactly the source, untouched");
  const viaApi = ctx.apiDispatcher({ action: "loadPageHtml", payload: { page: "rag_mentor" } });
  assert.equal(viaApi.data && viaApi.data.html, src, "the dispatcher route returns the page (it fell through to the doc parser before)");
  assert.match(read(".claspignore"), /^rag_mentor\.html$/m, "the raw page is not pushed");
});

test("stage save: waits for the team's data before saving, and sends only the fields the student cleared", async () => {
  const projects = JSON.parse(JSON.stringify(createGas().ctx.getDepartmentOverview_().projects));
  const port = { stages: { "1": { fields: { notes: "saved", frTable: [{ id: "FR-01" }] }, status: "Draft", submitted_at: "2026-12-01T04:50:50Z" } }, documents: [] };
  const a = loadClientApp({ respond: req => (req.action === "getTeamPortfolio" ? port : req.action === "saveStageSubmission" ? { message: "ok" } : undefined) });
  const proj = projects.find(p => p.team.team_id === "A-06");
  Object.assign(a.win.APP, { authenticated: true, role: "HOD", page: "journey", activeJourneyStage: 1, session: { role: "HOD", token: "t" }, overview: { projects }, hodProjectId: proj.project_id, selectedProjectId: proj.project_id });
  const form = a.win.document.getElementById("journey-stage-form");
  form.querySelectorAll = sel => (sel.includes("stage-table-editor") ? [] : [
    { getAttribute: () => "notes", value: "" },      // shown, then emptied by the student
    { getAttribute: () => "challenges", value: "" }  // never had a value
  ]);
  const cur = a.win.getAllProjects().find(p => p.project_id === proj.project_id);
  // Not loaded yet: the save loads the data and does not save.
  await a.win.saveJourneyStage(1, false);
  let actions = a.calls.map(c => c.action);
  assert.ok(actions.includes("getTeamPortfolio"));
  assert.ok(!actions.includes("saveStageSubmission"), "a form drawn before the data arrived is not saved");
  assert.ok(cur._portfolioSyncedAt);
  // Loaded and drawn: the save says which fields the student cleared.
  a.win.renderApp();
  a.calls.length = 0;
  await a.win.saveJourneyStage(1, false);
  const save = a.calls.find(c => c.action === "saveStageSubmission");
  assert.ok(save, "saved");
  assert.deepEqual(Array.from(save.payload.cleared), ["notes"]);
});

test("a Save that never reached the server is shown as 'Not sent to the server' on the portfolio and in the stage editor", async () => {
  const projects = JSON.parse(JSON.stringify(createGas().ctx.getDepartmentOverview_().projects));
  const proj = projects.find(p => p.team.team_id === "A-08");
  const storage = { "pg_stage_pending_v2_A-08_1": JSON.stringify({ fields: { frTable: [{ id: "FR-01", desc: "profile columns" }] }, status: "Draft", savedAt: Date.now() }) };
  const a = loadClientApp({ storage, respond: req => (req.action === "getTeamPortfolio" ? { stages: { "0": { fields: { problem: "p" }, status: "Draft", submitted_at: "2026-11-22T14:01:02Z" } }, documents: [] } : undefined) });
  Object.assign(a.win.APP, { authenticated: true, role: "HOD", page: "portfolio", session: { role: "HOD", token: "t" }, overview: { projects }, hodProjectId: proj.project_id, selectedProjectId: proj.project_id });
  await a.win.refreshCurrentPortfolio_();
  for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0));
  a.win.renderApp();
  assert.match(a.text(), /Not sent to the server: Stage 1/);
  assert.match(a.html(), /openPortfolioEditor\(1\)/);
  Object.assign(a.win.APP, { page: "journey", activeJourneyStage: 1 });
  a.win.renderApp();
  assert.match(a.text(), /Not sent to the server: Stage 1[\s\S]*Press Save below/);
  // Once the server has a newer version, the warning goes away.
  Object.assign(a.win.APP, { page: "portfolio" });
  const cur = a.win.getAllProjects().find(p => p.project_id === proj.project_id);
  cur.stages.find(s => Number(s.stage_number) === 1)._serverUpdatedAt = Date.now() + 1000;
  a.win.renderApp();
  assert.doesNotMatch(a.text(), /Not sent to the server/);
});

test("an unsent Save is sent automatically when its student opens the team again, only if the server has nothing newer", async () => {
  const projects = JSON.parse(JSON.stringify(createGas().ctx.getDepartmentOverview_().projects));
  const proj = projects.find(p => p.team.team_id === "A-08");
  const usn = proj.members[0].usn;
  const pendingAt = Date.parse("2026-11-22T14:30:00Z");
  const run = async (serverStage1At) => {
    const storage = { "pg_stage_pending_v2_A-08_1": JSON.stringify({ fields: { frTable: [{ id: "FR-01", desc: "profile columns" }], nfrTable: [] }, status: "Draft", savedAt: pendingAt }) };
    const stages = { "0": { fields: { problem: "p" }, status: "Draft", submitted_at: "2026-11-22T14:01:02Z" } };
    if (serverStage1At) stages["1"] = { fields: { frTable: [{ id: "FR-09" }] }, status: "Draft", submitted_at: serverStage1At };
    const a = loadClientApp({ storage, respond: req => (req.action === "getTeamPortfolio" ? { stages, documents: [] } : req.action === "saveStageSubmission" ? { message: "ok" } : undefined) });
    Object.assign(a.win.APP, { authenticated: true, role: "Student", page: "portfolio", session: { role: "Student", token: "t", usn }, selectedStudentUsn: usn, overview: { projects }, selectedProjectId: proj.project_id });
    await a.win.refreshCurrentPortfolio_();
    for (let i = 0; i < 8; i++) await new Promise(r => setTimeout(r, 0));
    return { a, save: a.calls.find(c => c.action === "saveStageSubmission"), left: a.store["pg_stage_pending_v2_A-08_1"] };
  };
  const r1 = await run(null);
  assert.ok(r1.save, "sent");
  assert.equal(r1.save.payload.stage_number, 1);
  assert.deepEqual(Array.from(r1.save.payload.cleared), [], "empty values never clear the team's data");
  assert.equal(r1.left, undefined, "removed from the browser once saved");
  const r2 = await run("2026-11-25T10:00:00Z"); // a teammate saved stage 1 after the failed save
  assert.equal(r2.save, undefined, "a newer team version is never overwritten");
});
