/**
 * Portal fixes: Register Project removed for students, team-level portfolio sync,
 * HOD project selection for Team Portfolio / AI Mentor, Stage Tracking buttons.
 * Runs the real client app against a fake page. Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");
const { loadClientApp } = require("./client_harness");

const projects = JSON.parse(JSON.stringify(createGas().ctx.getCohortProjects_()));
const A03 = projects.find(p => p.team.team_id === "A-03");
const A01 = projects.find(p => p.team.team_id === "A-01");

const STUDENT = { role: "Team Lead", usn: "01FE24BCI028", teamId: "A-03", name: "Lead", token: "t" };
const HOD = { role: "HOD", name: "HOD", email: "hod.cseai@kletech.ac.in", token: "t" };

function app(role, session, page, opts) {
  const a = loadClientApp(opts || {});
  Object.assign(a.win.APP, { authenticated: true, role, page, session, overview: { projects: JSON.parse(JSON.stringify(projects)) } });
  a.win.ASSESSMENT_RESULTS_STATE.loaded = true;
  a.win.ASSESSMENT_RESULTS_STATE.data = { results: [] };
  a.win.renderApp();
  return a;
}
const flush = () => new Promise(r => setTimeout(r, 20));

/* ---------- Fix 1 ---------- */
test("fix 1: students have no Register Project in the sidebar and cannot open it", () => {
  for (const role of ["Student", "Team Lead"]) {
    const a = app(role, Object.assign({}, STUDENT, { role }), "portfolio");
    assert.doesNotMatch(a.nav(), /Register Project/, role + " sidebar");
    a.win.switchPage("register");
    assert.notEqual(a.win.APP.page, "register", role + " cannot reach the register page");
  }
});

test("fix 1: the server refuses project registration from students", () => {
  const g = createGas({ scriptProperties: { FEATURE_REGISTER_PROJECT_ENABLED: "true" } });
  const token = g.ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  const r = g.ctx.apiDispatcher({ action: "createProject", token, payload: { project_title: "x" } });
  assert.match(r.error, /^403/);
});

/* ---------- Fix 2 ---------- */
test("fix 2: a teammate's latest saved portfolio is shown, not this browser's old cache", async () => {
  const serverPortfolio = {
    stages: { 0: { status: "Draft", submitted_at: new Date().toISOString(), fields: { problem: "TEAMMATE LATEST VERSION", objectives: [] } } }
  };
  const a = app("Student", Object.assign({}, STUDENT, { role: "Student" }), "dashboard", {
    // This browser still holds an old copy from before the teammate's save
    storage: { "pg_stage_fields_A-03_0": JSON.stringify({ problem: "MY OLD STALE COPY" }), "pg_stage_status_A-03_0": "Submitted" },
    respond: req => (req.action === "getTeamPortfolio" ? serverPortfolio : undefined),
    runTimers: true
  });
  assert.equal(a.store["pg_stage_fields_A-03_0"], undefined, "old per-browser cache removed");
  a.win.openTeamPortfolio("PROJ-A03");
  await flush();
  assert.ok(a.calls.some(c => c.action === "getTeamPortfolio"), "portfolio re-fetched when opened");
  const proj = a.win.getCurrentProject();
  assert.equal(proj.stages.find(s => Number(s.stage_number) === 0).fields.problem, "TEAMMATE LATEST VERSION");
  assert.match(a.html(), /TEAMMATE LATEST VERSION/);
  assert.doesNotMatch(a.html(), /MY OLD STALE COPY/);
});

test("fix 2: an unsent local save is used only while it is newer than the server copy", async () => {
  const older = new Date(Date.now() - 60000).toISOString();
  const pendingNewer = JSON.stringify({ fields: { problem: "UNSENT LOCAL EDIT" }, status: "Draft", savedAt: Date.now() });
  const run = async (serverTime, pending) => {
    const a = app("Student", Object.assign({}, STUDENT, { role: "Student" }), "dashboard", {
      storage: { "pg_stage_pending_v2_A-03_0": pending },
      respond: req => (req.action === "getTeamPortfolio"
        ? { stages: { 0: { status: "Draft", submitted_at: serverTime, fields: { problem: "SERVER VERSION" } } } }
        : undefined),
      runTimers: true
    });
    a.win.openTeamPortfolio("PROJ-A03");
    await flush();
    return a.win.getCurrentProject().stages.find(s => Number(s.stage_number) === 0) && a.html();
  };
  assert.match(await run(older, pendingNewer), /UNSENT LOCAL EDIT/, "newer unsent edit kept");
  const pendingOld = JSON.stringify({ fields: { problem: "OLD UNSENT EDIT" }, status: "Draft", savedAt: Date.now() - 3600000 });
  const html = await run(new Date().toISOString(), pendingOld);
  assert.match(html, /SERVER VERSION/, "newer server copy wins");
  assert.doesNotMatch(html, /OLD UNSENT EDIT/);
});

test("fix 2: the server merges a save onto the team's latest version (no lost fields)", () => {
  const g = createGas();
  g.ctx.initializeMasterDatabase_("TEST_SHEET"); // sheets with headers, as in production
  const a = g.ctx.authenticateUser_("01FE24BCI028", "12345").session.token; // teammate A
  const b = g.ctx.authenticateUser_("01FE24BCI029", "12345").session.token; // teammate B
  const save = (token, fields, cleared) => g.ctx.apiDispatcher({ action: "saveStageSubmission", token, payload: { team_id: "A-03", stage_number: 0, fields, cleared } });
  assert.equal(save(a, { problem: "A wrote the problem" }).success, true);
  assert.equal(save(b, { objectives: ["B added objectives"] }).success, true);
  const port = g.ctx.apiDispatcher({ action: "getTeamPortfolio", token: b, payload: { teamId: "A-03" } }).data;
  assert.equal(port.stages[0].fields.problem, "A wrote the problem", "A's field kept after B's save");
  assert.deepEqual(Array.from(port.stages[0].fields.objectives), ["B added objectives"]);
  save(a, { problem: "" }); // empty but not marked cleared (e.g. a form that never showed it): kept
  assert.equal(g.ctx.apiDispatcher({ action: "getTeamPortfolio", token: a, payload: { teamId: "A-03" } }).data.stages[0].fields.problem, "A wrote the problem");
  save(a, { problem: "" }, ["problem"]);
  const port2 = g.ctx.apiDispatcher({ action: "getTeamPortfolio", token: a, payload: { teamId: "A-03" } }).data;
  assert.equal(port2.stages[0].fields.problem, "", "an explicitly cleared field is cleared for everyone");
});

/* ---------- Fix 4 / 5 ---------- */
test("fix 4: HOD Team Portfolio does not open the last viewed project; subsections stay collapsed", () => {
  const a = loadClientApp();
  Object.assign(a.win.APP, { authenticated: true, role: "HOD", session: HOD, overview: { projects }, selectedProjectId: "PROJ-A03", page: "hod-dashboard" });
  a.win.renderApp();
  a.win.handlePortfolioNavClick();
  assert.equal(a.win.APP.page, "portfolio");
  assert.equal(a.win.getCurrentProject(), null, "no project until the HOD picks one");
  assert.match(a.text(), /Select a project/);
  assert.match(a.html(), /openThemeDetailPage\(1\)/, "chooser leads to the Themes");
  assert.doesNotMatch(a.nav(), /class="subnav"/, "portfolio subsections collapsed");
});

test("fix 4: after the HOD opens a project from a theme, its portfolio and subsections appear", () => {
  const a = app("HOD", HOD, "theme-detail");
  a.win.openThemeDetailPage(A01.theme_no);
  assert.match(a.html(), new RegExp("openTeamPortfolio\\(&quot;" + A01.project_id + "&quot;\\)|openTeamPortfolio\\(\"" + A01.project_id + "\"\\)"));
  a.win.openTeamPortfolio(A01.project_id);
  assert.equal(a.win.getCurrentProject().project_id, A01.project_id);
  assert.match(a.text(), new RegExp(A01.project_title.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(a.nav(), /class="subnav"/, "subsections expand for the selected project");
});

test("fix 5: HOD AI Mentor needs an opened project and always uses the selected one", () => {
  const a = app("HOD", HOD, "hod-dashboard");
  a.win.switchPage("mentor");
  assert.match(a.text(), /Open a project to use AI Mentor/);
  assert.match(a.nav(), /open a project from Themes first/);

  a.win.openTeamPortfolio(A01.project_id);
  a.win.RAG_STATE = { sessionActive: true, currentAllocation: { x: 1 }, assessment: { mcqs: [1], descriptives: [1] } };
  a.win.openTeamPortfolio(A03.project_id); // switch project
  assert.equal(a.win.RAG_STATE.sessionActive, false, "mentor state cleared on project change");
  a.win.openMentorSplit(A03.project_id);
  assert.equal(a.win.APP.page, "mentor");
  assert.equal(a.win.getCurrentProject().project_id, A03.project_id, "AI Mentor uses the selected project");
  assert.doesNotMatch(a.text(), /Open a project to use AI Mentor/);
});

test("fix 4/5: HOD selection is not remembered after logging out", () => {
  const a = app("HOD", HOD, "hod-dashboard");
  a.win.openTeamPortfolio(A01.project_id);
  a.win.logoutUser();
  Object.assign(a.win.APP, { authenticated: true, role: "HOD", session: HOD });
  assert.equal(a.win.getCurrentProject(), null);
});

/* ---------- Fix 6 ---------- */
test("fix 6: Stage Tracking header has exactly two actions: Sync Live Sheets and Back to Dashboard", () => {
  const a = app("HOD", HOD, "stage-tracking");
  a.win.STAGE_TRACKING_STATE && Object.assign(a.win.STAGE_TRACKING_STATE, { loaded: true, loading: false, data: { teams: [], summary: {} } });
  a.win.renderApp();
  const html = a.html();
  const start = html.indexOf("Cohort Stage Tracking");
  const header = html.slice(start, html.indexOf("<!-- Stage Summary Cards", start));
  const buttons = header.match(/<button[\s\S]*?<\/button>/g) || [];
  assert.equal(buttons.length, 2);
  assert.match(buttons[0], /Sync Live Sheets/);
  assert.match(buttons[0], /refreshHodStageTracking\(\)/);
  assert.match(buttons[1], /Back to Dashboard/);
  assert.match(buttons[1], /switchPage\('hod-dashboard'\)/);
});
