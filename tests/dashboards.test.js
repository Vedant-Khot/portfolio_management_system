/**
 * Faculty and HOD dashboards, and faculty access to results / editing descriptive marks.
 * Renders the real client app with the real cohort data.
 * Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");
const { loadClientApp } = require("./client_harness");

const projects = JSON.parse(JSON.stringify(createGas().ctx.getCohortProjects_()));
const jyothiTeams = projects.filter(p => /jyothi/i.test((p.faculty || {}).full_name || "")).map(p => p.team.team_id);

function resultsFixture() {
  return {
    results: [
      {
        allocationId: "a1", teamId: jyothiTeams[0], studentUsn: "U1", studentName: "Student One", guideName: "Ms. Jyothi Patil",
        status: "Completed", isCompleted: true, percentage: 80, score: 8, maxScore: 10, mcqScore: 4, descScore: 4,
        mcqTotal: 5, descTotal: 5, attempted: 10, attemptedMax: 10, stage: 1, personaId: "systems", personaName: "Systems",
        needsReview: false, flaggedCount: 1, hasAudit: true,
        questions: [
          { type: "descriptive", questionId: "D1", questionText: "Explain the cache", answer: "copied", attemptId: "ATT1", attemptsCount: 1, scoreAwarded: 1, duplicateOf: 2, grader: "ai", hint: "" },
          { type: "descriptive", questionId: "D2", questionText: "Explain the index", answer: "", attemptId: "", attemptsCount: 0, scoreAwarded: 0 }
        ]
      },
      { allocationId: "a2", teamId: "Z-99", studentUsn: "U9", studentName: "Other", guideName: "Someone Else", status: "Completed", isCompleted: true, percentage: 20, questions: [] }
    ]
  };
}

function render(role, session, page) {
  const app = loadClientApp();
  const { win } = app;
  Object.assign(win.APP, { authenticated: true, role, page, session, overview: { projects } });
  win.ASSESSMENT_RESULTS_STATE.loaded = true;
  win.ASSESSMENT_RESULTS_STATE.data = resultsFixture();
  win.renderApp();
  return app;
}

const FACULTY = { role: "Faculty", name: "Ms. Jyothi Patil", displayName: "Ms. Jyothi Patil", email: "msjyothipatil@kletech.ac.in", facultyId: "FAC-01", token: "t" };

test("faculty dashboard: own teams only, progress, viva summary, attention items", () => {
  assert.ok(jyothiTeams.length > 0);
  const { text } = render("Faculty", FACULTY, "faculty-dashboard");
  const t = text();
  assert.match(t, /Welcome, Ms\. Jyothi Patil/);
  for (const id of jyothiTeams) assert.ok(t.includes(id), "shows own team " + id);
  const otherTeam = projects.find(p => !jyothiTeams.includes(p.team.team_id)).team.team_id;
  assert.ok(!t.includes(" " + otherTeam + " "), "does not show another guide's team");
  assert.match(t, /1 of 1 completed · avg 80%/, "viva summary for own students only");
  assert.match(t, /1 descriptive answer\(s\) should be checked/);
  assert.match(t, /Results & marks/);
});

test("faculty matching agrees with the server (no substring guesses)", () => {
  const { text } = render("Faculty", { role: "Faculty", name: "Ms. Patil", displayName: "Ms. Patil", email: "nobody@kletech.ac.in", token: "t" }, "faculty-dashboard");
  assert.match(text(), /No teams are assigned to you yet/);
});

test("HOD dashboard: KPIs, controls, themes; the Faculty guides table is no longer here", () => {
  const { text, html } = render("HOD", { role: "HOD", name: "HOD", email: "hod.cseai@kletech.ac.in", token: "t" }, "hod-dashboard");
  const t = text();
  assert.match(t, /Department Dashboard/);
  assert.match(t, new RegExp("Teams " + projects.length + " "));
  assert.match(t, /Department controls/);
  assert.match(t, /AI Mentor \(viva tests\)/);
  assert.doesNotMatch(t, /Guide Teams Students AI viva/, "Faculty guides table moved to Assessment Results");
  assert.doesNotMatch(html(), /openResultsForGuide\(/);
  assert.match(t, /Teams by theme/);
  assert.match(t, /Students 131 Faculty guides 14 /, "three summary cards");
  assert.doesNotMatch(t, /Viva tests completed|Average viva score|Stages waiting/, "removed summary cards");
});

test("HOD Assessment Results: no Faculty guides table; summary cards, result count and one score column (no persona)", () => {
  const app = render("HOD", { role: "HOD", name: "HOD", email: "hod.cseai@kletech.ac.in", token: "t" }, "assessment-results");
  const { win } = app;
  win.ASSESSMENT_RESULTS_STATE.loaded = true;
  win.ASSESSMENT_RESULTS_STATE.data = resultsFixture();
  win.renderApp();
  const t = app.text();
  assert.doesNotMatch(t, /Faculty guides/);
  assert.doesNotMatch(app.html(), /openResultsForGuide\(/);
  assert.match(t, /Viva Results/);
  assert.match(t, /Tests started/);
  assert.match(t, /Showing 2 of 2/);
  assert.match(t, /Score \/ 10/);
  assert.doesNotMatch(t, /Persona Type/);
});

test("faculty results: audit window offers Edit mark for attempted descriptive answers", async () => {
  const app = render("Faculty", FACULTY, "assessment-results");
  const { win } = app;
  win.ASSESSMENT_RESULTS_STATE.selectedResult = resultsFixture().results[0];
  win.renderApp();
  const h = app.html();
  assert.match(h, /Edit mark:/);
  assert.match(h, /saveDescriptiveMark\(0\)/);
  assert.match(h, /Not attempted, so there is no mark to edit/);
  assert.match(h, /Same answer as D2/);

  // Saving without a reason is refused; with a reason it calls the server
  app.els["ovr-score-0"] = { value: "0" };
  app.els["ovr-reason-0"] = { value: "" };
  await win.saveDescriptiveMark(0);
  assert.equal(app.calls.filter(c => c.action === "overrideFacultyDescriptiveScore").length, 0);
  app.els["ovr-reason-0"] = { value: "Reused answer" };
  win.saveDescriptiveMark(0);
  const req = app.calls.find(c => c.action === "overrideFacultyDescriptiveScore");
  assert.ok(req, "server called");
  assert.equal(req.payload.attemptId, "ATT1");
  assert.equal(req.payload.newScore, 0);
});

test("students do not see the Edit mark control", () => {
  const app = render("Student", { role: "Student", usn: "U1", teamId: jyothiTeams[0], token: "t" }, "assessment-results");
  app.win.ASSESSMENT_RESULTS_STATE.selectedResult = resultsFixture().results[0];
  app.win.renderApp();
  assert.doesNotMatch(app.html(), /Edit mark:/);
});

test("faculty do not see the Faculty guides table on Assessment Results", () => {
  const a = render("Faculty", FACULTY, "assessment-results");
  assert.doesNotMatch(a.text(), /Guide Teams Students AI viva/);
});

test("HOD results: Download PDF prints the filtered results table only", () => {
  const app = render("HOD", { role: "HOD", name: "HOD", email: "hod.cseai@kletech.ac.in", token: "t" }, "assessment-results");
  const { win } = app;
  assert.match(app.html(), /onclick="downloadResultsPdf\(\)"/);
  const rows = win.ASSESSMENT_RESULTS_STATE.filteredResults;
  rows[1].studentName = "<b>Other</b>";
  rows[1].tabSwitches = 3;
  rows[1].proctorRemarks = "Test ended automatically (MCQ part): left the test window 3 times. No full screen (device).";
  const html = win.__resultsPrintHtml(rows);
  assert.match(html, /AI Viva Results/);
  assert.match(html, /All results · 2 record\(s\)/);
  assert.match(html, /Student One.*U1.*Systems.*4\/5.*4\/5.*8 \/ 10.*80%/s);
  assert.match(html, /Test ended: left the test window; No full screen \(device\)/);
  assert.match(html, /&lt;b&gt;Other&lt;\/b&gt;/, "names are escaped");
  assert.doesNotMatch(html, /Explain the cache|copied|Inspect|Delete test/, "results table only: no answers, no buttons");
});

test("faculty do not get the Download PDF button", () => {
  const a = render("Faculty", FACULTY, "assessment-results");
  assert.doesNotMatch(a.html(), /downloadResultsPdf/);
});

test("Division filter (A/B) narrows the results and the PDF", () => {
  const app = render("HOD", { role: "HOD", name: "HOD", email: "hod.cseai@kletech.ac.in", token: "t" }, "assessment-results");
  const { win } = app;
  win.ASSESSMENT_RESULTS_STATE.data.results.push(
    { allocationId: "a3", teamId: "A-05", studentUsn: "U3", studentName: "Div A", status: "Completed", isCompleted: true, score: 9, percentage: 90 },
    { allocationId: "a4", teamId: "PROJ-B-02", studentUsn: "U4", studentName: "Div B", status: "Completed", isCompleted: true, score: 7, percentage: 70 });
  assert.match(app.html(), /onchange="setAssessmentDivisionFilter\(this\.value\)"/);
  win.setAssessmentDivisionFilter("B");
  const shown = Array.from(win.ASSESSMENT_RESULTS_STATE.filteredResults.map(r => r.teamId));
  assert.ok(shown.length > 0 && shown.every(t => /^(PROJ-)?B/.test(t)), "division B only: " + shown);
  assert.ok(shown.includes("PROJ-B-02"));
  assert.match(win.__resultsPrintHtml(win.ASSESSMENT_RESULTS_STATE.filteredResults), /Division B · \d+ record\(s\)/);
  win.setAssessmentDivisionFilter("A");
  assert.ok(win.ASSESSMENT_RESULTS_STATE.filteredResults.every(r => /^A/.test(r.teamId)));
  win.setAssessmentDivisionFilter("all");
  assert.equal(win.ASSESSMENT_RESULTS_STATE.filteredResults.length, 4);
});

test("HOD results: PDF with answers shows each student's questions, answers and marks", () => {
  const app = render("HOD", { role: "HOD", name: "HOD", email: "hod.cseai@kletech.ac.in", token: "t" }, "assessment-results");
  const { win } = app;
  assert.match(app.html(), /onclick="downloadResultsPdfWithAnswers\(\)"/);
  const r = JSON.parse(JSON.stringify(win.ASSESSMENT_RESULTS_STATE.data.results[0]));
  r.questions.unshift({ type: "mcq", questionText: "Which queue?", options: ["FIFO", "LIFO", "Priority", "<Ring>"], selectedAnswer: 3, correctIndex: 0, scoreAwarded: 0 });
  r.questions[1].expectedAnswer = "A cache keeps recent data close.";
  r.questions[1].hint = "✓ Credited: speed";
  const other = { allocationId: "a2", studentName: "Other", studentUsn: "U9", teamId: "Z-99", score: 2, questions: [] };
  const html = win.__resultsAnswersPrintHtml([r, Object.assign({}, other, { _loadError: "not returned by the server" })]);
  assert.match(html, /Student One \(U1\)/);
  assert.match(html, /M1\.<\/b> Which queue\?/);
  assert.match(html, /Student: D\. &lt;Ring&gt; · Correct: A\. FIFO · Mark: 0 \/ 1/);
  assert.match(html, /D1\.<\/b> Explain the cache · <b>Mark: 1 \/ 1/);
  assert.match(html, /Answer:<\/b> copied/);
  assert.match(html, /Model answer:<\/b> A cache keeps recent data close\./);
  assert.match(html, /Evaluation:<\/b> ✓ Credited: speed/);
  assert.match(html, /Answer:<\/b> <i>not answered<\/i>/);
  assert.match(html, /page-break-before:always/, "one student per page");
  assert.match(html, /Answers could not be loaded: not returned by the server/);
});

test("PDF with answers loads the filtered tests in batches of 20, then prints", async () => {
  const batches = [];
  const app = loadClientApp({ respond: req => {
    if (req.action !== "getAssessmentResults" || !req.payload.allocationIds) return undefined;
    batches.push(req.payload.allocationIds.length);
    return { results: req.payload.allocationIds.map(id => ({ allocationId: id, studentName: "S" + id, questions: [] })) };
  } });
  const { win } = app;
  Object.assign(win.APP, { authenticated: true, role: "HOD", page: "assessment-results", session: { role: "HOD", token: "t" }, overview: { projects } });
  win.ASSESSMENT_RESULTS_STATE.filteredResults = Array.from({ length: 45 }, (_, i) => ({ allocationId: "A" + i, teamId: "A-01" }));
  let printed = 0;
  win.print = () => { printed++; };
  await win.downloadResultsPdfWithAnswers();
  assert.deepEqual(batches, [20, 20, 5]);
  assert.equal(printed, 1);
  assert.equal(win.ASSESSMENT_RESULTS_STATE.pdfLoading, "");
});

test("during a running viva quiz only Team Portfolio (and back to the quiz) can be opened", () => {
  const app = render("Student", { role: "Student", name: "S", usn: "01FE24BCI028", token: "t" }, "mentor");
  const { win } = app;
  win.isVivaTestInProgress_ = () => true;
  win.switchPage("assessment-results");
  assert.equal(win.APP.page, "mentor", "other pages stay blocked");
  win.switchPage("portfolio");
  assert.equal(win.APP.page, "portfolio", "Team Portfolio is allowed");
  win.switchPage("mentor");
  assert.equal(win.APP.page, "mentor", "and back to the quiz");
});

test("Assessment Results show times in IST", () => {
  const app = render("HOD", { role: "HOD", name: "HOD", email: "hod.cseai@kletech.ac.in", token: "t" }, "assessment-results");
  const { win } = app;
  assert.equal(win.__istTime("2026-11-30T17:10:26.000Z"), "2026-11-30 22:40 IST");
  assert.equal(win.__istTime("2026-11-30T20:00:00.000Z"), "2026-12-01 01:30 IST", "crosses midnight correctly");
  win.ASSESSMENT_RESULTS_STATE.data.results[0].submittedAt = "2026-11-30T05:23:16.979Z";
  win.renderApp();
  assert.match(app.text(), /2026-11-30 10:53 IST/);
  assert.match(win.__resultsPrintHtml([win.ASSESSMENT_RESULTS_STATE.data.results[0]]), /2026-11-30 10:53 IST/);
});

test("portfolio: a failed stage-data load retries once, then shows an error with Retry instead of an empty page", async () => {
  const { createGas } = require("./gas_harness");
  const server = createGas().ctx;
  let failures = 0;
  const app = loadClientApp({ runTimers: true, respond: req => {
    if (req.action !== "getTeamPortfolio") return undefined;
    if (failures > 0) { failures--; throw new Error("Network error"); }
    return JSON.parse(JSON.stringify(server.getTeamPortfolio_(req.payload.teamId)));
  } });
  const { win } = app;
  const list = JSON.parse(JSON.stringify(server.lightProjects_(server.getCohortProjects_())));
  const proj = list.find(p => p.team.team_id === "A-06");
  Object.assign(win.APP, { authenticated: true, role: "HOD", page: "portfolio", session: { role: "HOD", token: "t" }, overview: { projects: list }, hodProjectId: proj.project_id, selectedProjectId: proj.project_id });
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };

  // Before the stage data arrives the page says it is loading (empty sections are not "no data")
  win.renderApp();
  assert.match(app.text(), /Loading this team's stage data/);

  // First try fails, the automatic retry succeeds: no error shown
  failures = 1;
  await win.refreshCurrentPortfolio_(); await settle();
  win.renderApp();
  assert.doesNotMatch(app.text(), /Could not load|Loading this team's stage data/);
  assert.match(app.text(), /Data Structures and Algorithms/, "stage 0 content shown");

  // Both tries fail: an error with Retry, not a silently empty page
  delete proj._portfolioSyncedAt;
  failures = 2;
  await win.refreshCurrentPortfolio_(); await settle();
  win.renderApp();
  assert.match(app.text(), /Could not load this team's stage data/);
  assert.match(app.html(), /onclick="retryPortfolioLoad\(\)"/);

  // Retry works
  await win.retryPortfolioLoad(); await settle();
  win.renderApp();
  assert.doesNotMatch(app.text(), /Could not load/);
});

test("portfolio: sections say 'Loading data…' while the stage data is on its way, 'No … yet' only after it loaded", async () => {
  const server = createGas().ctx;
  const app = loadClientApp({ runTimers: true, respond: req => {
    if (req.action !== "getTeamPortfolio") return undefined;
    const port = JSON.parse(JSON.stringify(server.getTeamPortfolio_(req.payload.teamId)));
    Object.keys(port.stages).forEach(n => { port.stages[n].fields = {}; }); // a team with nothing saved
    return port;
  } });
  const { win } = app;
  const list = JSON.parse(JSON.stringify(server.lightProjects_(server.getCohortProjects_())));
  const proj = list.find(p => p.team.team_id === "A-09");
  Object.assign(win.APP, { authenticated: true, role: "HOD", page: "portfolio", session: { role: "HOD", token: "t" }, overview: { projects: list }, hodProjectId: proj.project_id, selectedProjectId: proj.project_id });
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };
  const EMPTY = /No In-Scope items documented yet|No Out-of-Scope exclusions|No Feasibility &amp; Constraints documented yet|No use cases documented yet|No acceptance criteria documented yet|not yet documented|Pending test strategy/;

  for (const stage of [0, 1, 4]) {
    win.APP.activePortfolioStage = stage;
    win.renderApp();
    assert.match(app.html(), /Loading data…/, "stage " + stage + " shows the loading note");
  }
  assert.doesNotMatch(app.html(), EMPTY, "no 'no data' text while loading");
  assert.doesNotMatch(app.html(), /UML USE CASE DIAGRAM/, "no sample diagram while loading");

  await win.refreshCurrentPortfolio_(); await settle();
  win.APP.activePortfolioStage = 0;
  win.renderApp();
  assert.doesNotMatch(app.html(), /Loading data…/);
  assert.match(app.html(), /No Out-of-Scope exclusions documented yet/, "empty sections say so once loaded");
  assert.match(app.html(), /No use cases documented yet/);
});

test("callServer: 'Server is busy' (nothing written) is sent again automatically until it goes through", async () => {
  let busy = 3, calls = 0, others = 0;
  const app = loadClientApp({ runTimers: true, respond: req => {
    if (req.action === "other") { others++; throw new Error("Network error"); }
    if (req.action !== "saveCodingAnswers") return undefined;
    calls++;
    if (busy > 0) { busy--; throw new Error("Server is busy handling other submissions. Please try again in a few seconds."); }
    return { success: true, saved: true };
  } });
  const res = await app.win.callServer("saveCodingAnswers", {});
  assert.equal(res.saved, true);
  assert.equal(calls, 4);
  await assert.rejects(app.win.callServer("other", {}), /Network error/);
  assert.equal(others, 1, "other errors are not retried");
});

test("HOD stage edit history: every save, newest first, with the fields changed since the team's previous save", () => {
  const { createGas } = require("./gas_harness");
  const g = createGas();
  const ss = g.ctx.getMasterSpreadsheet_();
  const sh = ss.getSheetByName("StageSubmissions") || ss.insertSheet("StageSubmissions");
  sh.clearContents();
  [["submission_id", "project_id", "stage_number", "status", "fields_json", "faculty_feedback", "updated_at"],
   ["s1", "B-11", 1, "Draft", JSON.stringify({ title: "A", goal: "x" }), "01fe24bci008@kletech.ac.in", "2026-12-15T10:00:00Z"],
   ["s2", "A-01", 1, "Draft", JSON.stringify({ title: "Z" }), "01fe24bci001@kletech.ac.in", "2026-12-15T11:00:00Z"],
   ["s3", "B-11", 1, "Submitted", JSON.stringify({ title: "B", goal: "x" }), "01fe24bci009@kletech.ac.in", "2026-12-15T12:00:00Z"]].forEach(r => sh.appendRow(r));
  g.ctx.clearTableMemo_();
  const r = g.ctx.getStageEditHistory_({ role: "HOD" }, { teamId: "b-11" });
  assert.equal(r.total, 2);
  assert.equal(r.entries[0].status, "Submitted");
  assert.deepEqual(Array.from(r.entries[0].changes, c => c.field), ["title"]);
  assert.equal(r.entries[0].changes[0].before, "A");
  assert.equal(r.entries[1].first, true);
  assert.throws(() => g.ctx.getStageEditHistory_({ role: "Faculty" }, {}), /403/);
  sh.appendRow(["s4", "PRJ-B11", 1, "Draft", JSON.stringify({ title: "C" }), "01fe24bci008@kletech.ac.in", "2026-12-16T05:00:00Z"]);
  g.ctx.clearTableMemo_();
  const all = g.ctx.getStageEditHistory_({ role: "HOD" }, { teamId: "B-11" });
  assert.equal(all.total, 3, "PRJ-B11 grouped with B-11");
  const ranged = g.ctx.getStageEditHistory_({ role: "HOD" }, { teamId: "B-11", from: "2026-12-16", to: "2026-12-16" });
  assert.equal(ranged.total, 1);
  assert.deepEqual(Array.from(ranged.entries[0].changes, c => c.field), ["title", "goal"], "compared with the save before the range");
  assert.ok(ranged.entries[0].sizeChange < 0, "content was cut");
  assert.equal(g.ctx.getStageEditHistory_({ role: "HOD" }, { teamId: "B-11", to: "2026-12-15" }).total, 2);
});

test("GitHub results: filters narrow the list; PDF with answers has code, reference and MCQ picks", () => {
  const app = render("HOD", { role: "HOD", name: "HOD", email: "hod.cseai@kletech.ac.in", token: "t" }, "assessment-results");
  const { win } = app;
  const st = win.ASSESSMENT_RESULTS_STATE;
  st.coding = { tests: [
    { testId: "t1", teamId: "A-01", studentUsn: "U1", studentName: "Asha", part: "A", status: "graded", score: 9, maxScore: 10, tabSwitches: 0,
      tasks: [{ type: "mcq", title: "Q", prompt: "Which?", options: ["x", "<y>"], correctIndex: 0, answer: 1, score: 0, marks: 1 }] },
    { testId: "t2", teamId: "B-02", studentUsn: "U2", studentName: "Ravi", part: "B", status: "graded", score: 4, maxScore: 20, tabSwitches: 2,
      tasks: [{ type: "code", title: "Sum", language: "C", prompt: "Add", answer: "int main(){}", modelAnswer: "REF_SOL", runs: [{ ran: true, passed: false }], score: 4, marks: 10 }] },
    { testId: "t3", teamId: "B-02", studentUsn: "U3", studentName: "Mina", part: "B", status: "in_progress", tabSwitches: 0, tasks: [] }] };
  st.ghTab = "results";
  assert.equal(win.__filteredCodingTests().length, 3);
  win.setGithubFilter("div", "B"); assert.deepEqual(Array.from(win.__filteredCodingTests(), t => t.testId), ["t2", "t3"]);
  win.setGithubFilter("score", "lt50"); assert.deepEqual(Array.from(win.__filteredCodingTests(), t => t.testId), ["t2"]);
  win.setGithubFilter(); win.setGithubFilter("warn", "yes"); assert.deepEqual(Array.from(win.__filteredCodingTests(), t => t.testId), ["t2"]);
  win.setGithubFilter(); win.setGithubFilter("part", "A");
  const html = win.__codingPrintHtml(win.__filteredCodingTests(), true);
  assert.match(html, /Part A · 1 attempt\(s\)/);
  assert.match(html, /Student: B\. &lt;y&gt; · Correct: A\. x/);
  win.setGithubFilter();
  const all = win.__codingPrintHtml(win.__filteredCodingTests(), true);
  assert.match(all, /REF_SOL/); assert.match(all, /Example 1: failed/);
  assert.match(win.__codingPrintHtml(win.__filteredCodingTests(), false), /<th[^>]*>Result<\/th>/);
});
