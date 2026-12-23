/**
 * Round 3: HOD portal clean-up, light theme only, faculty e-mail standardisation,
 * View Transcript loading/retrieval. Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { createGas } = require("./gas_harness");
const { loadClientApp } = require("./client_harness");

const ROOT = path.join(__dirname, "..");
const projects = JSON.parse(JSON.stringify(createGas().ctx.getCohortProjects_()));
const A01 = projects.find(p => p.team.team_id === "A-01");
const HOD = { role: "HOD", name: "Dr. HOD Name", email: "hod.cseai@kletech.ac.in", token: "t" };
const FACULTY = { role: "Faculty", name: "Ms. Jyothi Patil", email: "jyothi.patil@kletech.ac.in", facultyId: "FAC-01", token: "t" };

function app(role, session, page, opts) {
  const a = loadClientApp(opts || {});
  Object.assign(a.win.APP, { authenticated: true, role, page, session, overview: { projects: JSON.parse(JSON.stringify(projects)) } });
  a.win.ASSESSMENT_RESULTS_STATE.loaded = true;
  a.win.ASSESSMENT_RESULTS_STATE.data = {
    results: [{ studentUsn: "01FE24BCI028", studentName: "Lead", teamId: "A-03", stage: 1, persona: "systems", mcqScore: 4, descScore: 3, totalScore: 7, status: "Completed", questions: [] }]
  };
  a.win.renderApp();
  return a;
}

/* ---------- 1, 2: Admin & Roster gone from the HOD portal ---------- */
test("#1/#2: HOD has no Admin quick link, no Admin & Roster nav item, and cannot open it", () => {
  const a = app("HOD", HOD, "hod-dashboard");
  assert.doesNotMatch(a.html(), /switchPage\('admin'\)|Admin: roster/);
  assert.doesNotMatch(a.nav(), /Admin/);
  a.win.switchPage("admin");
  assert.notEqual(a.win.APP.page, "admin");
  const index = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.doesNotMatch(index, /data-page="admin"|Admin &amp; Roster|Admin & Roster/, "static pre-render has no Admin item");
});

/* ---------- 3, extra 2: three summary cards, 3x2 theme grid ---------- */
test("#3/extra: three summary cards and a symmetric 3-column Teams by theme grid", () => {
  const a = app("HOD", HOD, "hod-dashboard");
  const html = a.html();
  assert.doesNotMatch(a.text(), /Viva tests completed|Average viva score|Stages waiting/);
  const themes = html.slice(html.indexOf("Teams by theme"));
  assert.match(themes, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.equal((themes.match(/openThemeDetailPage\(\d\)/g) || []).length, 6);
});

/* ---------- 4: no Overall Progress column ---------- */
test("#4: Stage Tracking has no Overall Progress column", () => {
  const a = app("HOD", HOD, "stage-tracking");
  assert.doesNotMatch(a.html(), /Overall Progress/);
});

/* ---------- 5, 6, 7: sidebar branding, header identity, theme ---------- */
test("#5/#6/#7: no sidebar branding, no name/role beside Sign Out, no theme toggle — every portal", () => {
  for (const [role, session, page] of [["HOD", HOD, "hod-dashboard"], ["Faculty", FACULTY, "faculty-dashboard"],
    ["Team Lead", { role: "Team Lead", usn: "01FE24BCI028", teamId: "A-03", name: "Lead Student", token: "t" }, "portfolio"]]) {
    const a = app(role, session, page);
    const top = String((a.els["topbar-right-actions"] || {}).innerHTML || "");
    const html = a.html() + a.nav() + top;
    assert.doesNotMatch(html, /sidebar-footer|KLE Technological University<\/(div|span|small)>/, role + " sidebar branding");
    assert.doesNotMatch(html, /topbar-identity-pill/, role + " header identity");
    assert.doesNotMatch(html, /topbar-theme-btn|theme-toggle-floating-btn|toggleTheme\(/, role + " theme toggle");
    assert.match(top, /Sign Out/, role + " keeps Sign Out");
    assert.doesNotMatch(top, new RegExp(session.name), role + " name not shown beside Sign Out");
  }
  const index = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.doesNotMatch(index, /sidebar-footer|topbar-identity-pill|topbar-theme-btn/);
});

test("#7: a saved dark preference is ignored and cleared; the theme cannot be switched", () => {
  const a = loadClientApp({ storage: { pg_theme: "dark" } });
  a.win.toggleTheme();
  assert.equal(a.store.pg_theme, undefined, "saved preference removed");
  assert.equal(a.win.APP.themeMode, "light");
});

/* ---------- 9: HOD results without captions or Status ---------- */
test("#9: HOD Assessment Results has no captions and no Status column; faculty view unchanged", () => {
  const hod = app("HOD", HOD, "assessment-results").html();
  const table = hod.slice(hod.indexOf("<table", hod.indexOf("01FE24BCI028") - 4000));
  assert.doesNotMatch(hod, /Live Examination Records|Examination Registry/);
  assert.doesNotMatch(table, /<th[^>]*>\s*Status\s*<\/th>/);
  const fac = app("Faculty", FACULTY, "assessment-results").html();
  assert.match(fac, /<th[^>]*>\s*Status\s*<\/th>/, "faculty still sees Status");
});

/* ---------- extra 1: HOD selection reset when leaving Team Portfolio ---------- */
test("extra: HOD leaving Team Portfolio for another tab returns to the Themes chooser", () => {
  const a = app("HOD", HOD, "hod-dashboard");
  a.win.openTeamPortfolio(A01.project_id);
  assert.equal(a.win.getCurrentProject().project_id, A01.project_id);
  a.win.switchPage("mentor"); // AI Mentor works on the selected project
  assert.equal(a.win.getCurrentProject().project_id, A01.project_id);
  a.win.switchPage("stage-tracking");
  a.win.handlePortfolioNavClick();
  assert.equal(a.win.getCurrentProject(), null, "previous project not kept");
  assert.match(a.text(), /Select a project/);
});

/* ---------- 8: faculty e-mail standardisation ---------- */
function seededGas() {
  const g = createGas();
  const hodToken = g.ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  g.ctx.apiDispatcher({ action: "adminMigrateRoster", token: hodToken, payload: { apply: true } });
  g.ctx.syncUsersFromRoster_();
  return g;
}
function setCell(ss, sheetName, match, col, value) {
  const sh = ss.getSheetByName(sheetName);
  const h = sh.rows[0].map(String);
  let n = 0;
  sh.rows.forEach((r, i) => { if (i && match(r, h)) { r[h.indexOf(col)] = value; n++; } });
  return n;
}

test("#8: directory and seed data use the official addresses", () => {
  const { ctx } = createGas();
  const emails = ctx.DEFAULT_FACULTY_DIRECTORY_.map(f => f.email);
  assert.equal(new Set(emails).size, 14, "no duplicates");
  assert.ok(emails.includes("jyothi.patil@kletech.ac.in") && emails.includes("amitk@kletech.ac.in"));
  const seedFac = ctx.getPreseededProjects_().map(p => String((p.faculty || {}).email || "").toLowerCase());
  assert.ok(seedFac.every(e => !e || emails.includes(e)), "every team guide e-mail is official");
});

test("#8: old sheet records migrate (preview, apply, idempotent) without losing password, sessions or teams", () => {
  const { ctx, ss } = seededGas();
  const OLD = "msjyothipatil@kletech.ac.in", NEW = "jyothi.patil@kletech.ac.in";
  // Simulate the live sheet before standardisation: Jyothi still under her old address
  assert.equal(setCell(ss, "Faculty", (r, h) => r[h.indexOf("faculty_id")] === "FAC-01", "email", OLD), 1);
  assert.ok(setCell(ss, "Teams", (r, h) => r[h.indexOf("faculty_id")] === "FAC-01", "faculty_email", OLD) >= 1);
  assert.equal(setCell(ss, "Users", (r, h) => String(r[h.indexOf("login_id")]) === NEW, "login_id", OLD), 1);
  ctx.clearTableMemo_();
  const user = ctx.findUserRowByLogin_(OLD);
  ctx.updateUserPasswordInSheet_(user.user_id, "cseai@123", true);
  ctx.clearTableMemo_();
  const hashBefore = ctx.findUserRowByLogin_(OLD).password_hash;

  // Before migration both addresses log in to the same account
  const before = ctx.authenticateUser_(NEW, "cseai@123");
  assert.equal(before.success, true, before.message);
  const oldSession = before.session.token;
  assert.equal(ctx.authenticateUser_(OLD, "cseai@123").success, true);
  assert.equal(ctx.syncUsersFromRoster_().added, 0, "no duplicate account for the official address");

  ctx.clearTableMemo_();
  const dry = ctx.standardizeFacultyEmails_(false);
  assert.equal(dry.applied, false);
  assert.equal(dry.facultyUpdated, 1);
  assert.equal(dry.loginsUpdated, 1);
  assert.ok(dry.teamsUpdated >= 1);
  assert.equal(dry.conflicts.length, 0);
  assert.equal(ctx.batchReadTable_("Faculty").find(f => f.faculty_id === "FAC-01").email, OLD, "dry run writes nothing");

  const applied = ctx.standardizeFacultyEmails_(true);
  assert.equal(applied.applied, true);
  ctx.clearTableMemo_();
  assert.equal(ctx.batchReadTable_("Faculty").find(f => f.faculty_id === "FAC-01").email, NEW);
  assert.ok(ctx.batchReadTable_("Teams").filter(t => t.faculty_id === "FAC-01").every(t => t.faculty_email === NEW));
  const row = ctx.findUserRowByLogin_(NEW);
  assert.equal(row.login_id, NEW);
  assert.equal(row.password_hash, hashBefore, "password kept");
  assert.equal(ctx.batchReadTable_("Users").filter(u => u.role === "Faculty").length, 14, "no duplicate faculty accounts");

  const again = ctx.standardizeFacultyEmails_(false);
  assert.equal(again.facultyUpdated + again.teamsUpdated + again.loginsUpdated, 0, "idempotent");

  // Logins (new and old address), the earlier session and team access all still work
  const after = ctx.authenticateUser_(NEW, "cseai@123");
  assert.equal(after.success, true, after.message);
  assert.equal(ctx.authenticateUser_(OLD, "cseai@123").success, true, "old address still accepted");
  const fac = ctx.resolveRequestCaller_(after.session.token);
  assert.equal(fac.email, NEW);
  assert.ok(ctx.resolveRequestCaller_(oldSession), "session from before the migration stays valid");
  const myTeams = ctx.batchReadTable_("Teams").filter(t => t.faculty_id === "FAC-01");
  for (const t of myTeams) assert.equal(ctx.callerCanAccessTeam_(fac, t.team_id), true, t.team_id);
});

test("#8: a conflicting Users row is reported, not overwritten", () => {
  const { ctx, ss } = seededGas();
  // Old-address account exists alongside an official-address account
  const users = ss.getSheetByName("Users");
  const h = users.rows[0].map(String);
  const src = users.rows.find(r => r[h.indexOf("login_id")] === "jyothi.patil@kletech.ac.in");
  const dup = src.slice(); dup[h.indexOf("user_id")] = "dup"; dup[h.indexOf("login_id")] = "msjyothipatil@kletech.ac.in";
  users.rows.push(dup);
  ctx.clearTableMemo_();
  const r = ctx.standardizeFacultyEmails_(true);
  assert.equal(r.conflicts.length, 1);
  ctx.clearTableMemo_();
  assert.equal(ctx.batchReadTable_("Users").filter(u => u.login_id === "jyothi.patil@kletech.ac.in").length, 1);
});

test("#8: the migration entry point is owner-only", () => {
  const { ctx } = createGas();
  ctx.assertOwnerContext_ = () => { throw new Error("403 owner only"); };
  assert.throws(() => ctx.standardizeFacultyEmails(true), /403/);
});

/* ---------- 10: View Transcript ---------- */
function vivaGas() {
  const g = createGas({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true" } });
  g.ctx.getStageSpecificPortfolioPayload_ = () => ({ hasDeliverables: true, title: "Test Project", theme: "Systems" });
  return g;
}
const call = (ctx, action, payload, token) =>
  ctx.apiDispatcher({ action, payload: Object.assign({ stage: 1, personaId: "systems" }, payload || {}), token });

test("#10: transcript is the student's own, hides results before submit, and reads only its questions", () => {
  const { ctx } = vivaGas();
  const lead = ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  const mate = ctx.authenticateUser_("01FE24BCI029", "12345").session.token;
  const a = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  const sId = a.allocationId || (a.allocation && a.allocation.allocationId);
  assert.ok(sId, "allocation id");
  const q = a.mcqs[0];
  call(ctx, "submitStudentMcq", { questionId: q.questionId, selectedIndex: 0 }, lead);

  const pre = call(ctx, "getSessionDetail", { sessionId: sId }, lead).data;
  assert.equal(pre.success, true);
  const preMcq = pre.questions.filter(x => x.type === "MCQ");
  assert.ok(preMcq.length > 0 && preMcq.every(x => x.locked && x.attempt === null && !x.rationale), "nothing revealed before submit");
  assert.equal(typeof pre.session.createdAt, "string");

  const other = call(ctx, "getSessionDetail", { sessionId: sId }, mate);
  assert.match(String(other.error || ""), /403/, "a teammate cannot read another student's transcript");

  call(ctx, "submitStudentMcqBatch", { answers: {} }, lead);
  ctx.clearTableMemo_();
  const post = call(ctx, "getSessionDetail", { sessionId: sId }, lead).data;
  const pq = post.questions.find(x => x.questionId === q.questionId);
  assert.equal(pq.locked, false);
  assert.ok(pq.attempt, "result shown after submit");
});

function loadTranscriptHandler(respond) {
  const src = fs.readFileSync(path.join(ROOT, "rag_mentor.html"), "utf8");
  const start = src.indexOf("window.viewSessionDetail = async function");
  const end = src.indexOf("\n  };", start) + 5;
  const renders = [];
  const toasts = [];
  const win = {};
  win.toast = (m) => toasts.push(m);
  const RAG_STATE = {};
  const ctx = vm.createContext({
    window: win, RAG_STATE,
    refreshMentorView: () => renders.push(JSON.stringify({ loading: RAG_STATE.transcriptLoadingId, err: RAG_STATE.transcriptError, has: !!RAG_STATE.selectedHistoryDetail })),
    callServer: respond
  });
  vm.runInContext(src.slice(start, end), ctx);
  return { view: win.viewSessionDetail, RAG_STATE, renders, toasts, counter: respond };
}

test("#10: one request per click, spinner state on the clicked row, cache, error and retry", async () => {
  let calls = 0;
  let fail = true;
  const h = loadTranscriptHandler(async () => {
    calls++;
    await new Promise(r => setTimeout(r, 5));
    if (fail) throw new Error("Network down");
    return { success: true, session: {}, questions: [] };
  });
  // Error: loading shown immediately, then restored with a message
  const p1 = h.view("S1");
  assert.equal(h.RAG_STATE.transcriptLoadingId, "S1", "loading state set before the response");
  h.view("S1"); h.view("S2"); // repeated clicks while loading are ignored
  await p1;
  assert.equal(calls, 1, "no duplicate requests");
  assert.equal(h.RAG_STATE.transcriptLoadingId, null, "button restored");
  assert.equal(h.RAG_STATE.transcriptError.id, "S1");
  assert.match(h.toasts[0], /Network down/);
  // Retry succeeds; a second view uses the cache
  fail = false;
  await h.view("S1");
  assert.equal(calls, 2);
  assert.equal(h.RAG_STATE.transcriptError, null);
  assert.ok(h.RAG_STATE.selectedHistoryDetail);
  h.RAG_STATE.selectedHistoryDetail = null;
  await h.view("S1");
  assert.equal(calls, 2, "cached transcript shown without another request");
  assert.ok(h.RAG_STATE.selectedHistoryDetail);

  // Button markup: spinner + text + disabled only for the loading row
  const src = fs.readFileSync(path.join(ROOT, "rag_mentor.html"), "utf8");
  assert.match(src, /loadingThis \? "disabled" : ""/);
  assert.match(src, /animation:pgSpin[^"]*"><\/span> Loading Transcript\.\.\./);
  assert.match(src, /Retry View Transcript/);
});

/* ---------- Staff passwords: always cseai@123, cannot be changed ---------- */
test("staff: faculty and HOD always use cseai@123 and cannot change it; students unaffected", () => {
  const { ctx, mail } = seededGas();
  const FAC = "jyothi.patil@kletech.ac.in", HODID = "hod.cseai@kletech.ac.in", STU = "01FE24BCI028";
  // Even an old stored own password (set before this change) is ignored for staff
  for (const [id, pw] of [[FAC, "Jyothi#2026"], [HODID, "Hod#Secret1"], [STU, "Student#2026"]]) {
    ctx.updateUserPasswordInSheet_(ctx.findUserRowByLogin_(id).user_id, pw, true);
    ctx.clearTableMemo_();
  }
  assert.equal(ctx.authenticateUser_(FAC, "cseai@123").success, true);
  assert.equal(ctx.authenticateUser_(HODID, "cseai@123").success, true);
  assert.equal(ctx.authenticateUser_("msjyothipatil@kletech.ac.in", "cseai@123").success, true, "old address too");
  assert.equal(ctx.authenticateUser_(FAC, "Jyothi#2026").success, false);
  assert.equal(ctx.authenticateUser_(STU, "Student#2026").success, true, "student keeps own password");
  assert.equal(ctx.authenticateUser_(STU, "cseai@123").success, false);

  const before = mail.length;
  const otp = ctx.sendOtpForAccount_(FAC, "cseai@123");
  assert.equal(otp.success, false);
  assert.match(otp.message, /cannot change/);
  assert.equal(mail.length, before, "no code e-mailed");
  const ch = ctx.changeUserPassword_(HODID, "cseai@123", "Another#Pass1", "123456");
  assert.equal(ch.success, false);
  assert.match(ch.message, /cannot change/);

  // Login screen: no Change Password link on the Faculty / HOD tabs
  for (const [r, shown] of [["Faculty", false], ["HOD", false], ["Student", true]]) {
    const a = loadClientApp();
    Object.assign(a.win.APP, { authenticated: false, loginRole: r });
    if (typeof a.win.setLoginRole === "function") a.win.setLoginRole(r);
    a.win.renderApp();
    const all = Object.values(a.els).map(e => String(e.innerHTML || "")).join("");
    assert.equal(/Change Password?/.test(all), shown, r + " login tab");
  }
});

test("faculty login with the official address works even when the sheet row doesn't match the directory", () => {
  for (const variant of ["odd-row", "missing-row"]) {
    const { ctx, ss } = seededGas();
    const fac = ss.getSheetByName("Faculty");
    const h = fac.rows[0].map(String);
    const i = fac.rows.findIndex((r, k) => k && r[h.indexOf("faculty_id")] === "FAC-11");
    if (variant === "odd-row") {
      fac.rows[i][h.indexOf("faculty_id")] = "F11";
      fac.rows[i][h.indexOf("full_name")] = "Prof Amit K";
      fac.rows[i][h.indexOf("email")] = "amit.kachavimath@kletech.ac.in";
    } else {
      fac.rows.splice(i, 1);
    }
    ctx.clearTableMemo_();
    for (const id of ["amitk@kletech.ac.in", "AMITK@kletech.ac.in ", "amit.k@kletech.ac.in"]) {
      const r = ctx.authenticateUser_(id, "cseai@123");
      assert.equal(r.success, true, variant + " " + id + ": " + r.message);
      assert.equal(r.session.role, "Faculty");
    }
    assert.equal(ctx.authenticateUser_("amitk@kletech.ac.in", "wrong").success, false);
  }
});

/* ---------- Student passwords back to 12345 ---------- */
test("student reset: every student is back on 12345; staff untouched; owner-only", () => {
  const { ctx } = seededGas();
  const A = "01FE24BCI028", B = "01FE24BCI029";
  ctx.updateUserPasswordInSheet_(ctx.findUserRowByLogin_(A).user_id, "OwnPass#2026", true);
  ctx.updateUserPasswordInSheet_(ctx.findUserRowByLogin_(B).user_id, "Another#2026", true);
  ctx.clearTableMemo_();
  assert.equal(ctx.authenticateUser_(A, "12345").success, false);

  const dry = ctx.resetStudentPasswordsToDefault_(false);
  assert.equal(dry.reset, 2);
  assert.equal(ctx.authenticateUser_(A, "12345").success, false, "dry run changes nothing");

  assert.equal(ctx.resetStudentPasswordsToDefault_(true).reset, 2);
  ctx.clearTableMemo_();
  for (const u of [A, B]) assert.equal(ctx.authenticateUser_(u, "12345").success, true, u);
  assert.equal(ctx.authenticateUser_(A, "OwnPass#2026").success, false);
  assert.equal(ctx.authenticateUser_("jyothi.patil@kletech.ac.in", "cseai@123").success, true);
  assert.equal(ctx.resetStudentPasswordsToDefault_(false).reset, 0, "idempotent");
  assert.ok(ctx.batchReadTable_("AuthAudit").some(r => r.action === "password_reset_bulk"), "audited");
  ctx.assertOwnerContext_ = () => { throw new Error("403 owner only"); };
  assert.throws(() => ctx.resetStudentPasswordsToDefault(true), /403/);
});

/* ---------- Change password: e-mail failures are explained and logged ---------- */
test("change password: e-mail failure gives the real reason and is logged; success still works", () => {
  const cases = [
    [{ mailError: "You do not have permission to call MailApp.sendEmail. Required permissions: https://www.googleapis.com/auth/script.send_mail" }, /not yet allowed to send e-mail/],
    [{ mailError: "Service invoked too many times for one day: email." }, /e-mail limit/],
    [{ mailQuota: 0 }, /e-mail limit/]
  ];
  for (const [opts, re] of cases) {
    const g = createGas(opts);
    const r = g.ctx.sendOtpForAccount_("01FE24BCI028", "12345");
    assert.equal(r.success, false);
    assert.match(r.message, re);
    assert.equal(g.mail.length, 0);
    assert.ok(g.ctx.batchReadTable_("AuthAudit").some(x => x.action === "otp_mail_failed"), "real error logged");
  }
  const ok = createGas();
  const r = ok.ctx.sendOtpForAccount_("01FE24BCI028", "12345");
  assert.equal(r.success, true, r.message);
  assert.equal(ok.mail.length, 1);
  assert.equal(ok.mail[0].to, "01fe24bci028@kletech.ac.in");
});

test("Stage Tracking: typing in search filters the loaded list without asking the server, even when the last load came back empty", async () => {
  const a = app("HOD", HOD, "stage-tracking", { runTimers: true, respond: (req) => req.action === "getHodStageTracking" ? { success: true, teams: [] } : undefined });
  await new Promise((r) => setTimeout(r, 20));
  const loads = () => a.calls.filter((c) => c.action === "getHodStageTracking").length;
  const before = loads();
  assert.ok(before >= 1, "loaded once on open");
  for (const ch of ["A", "A-", "A-0", "A-03"]) a.win.setStageTrackingSearch(ch);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(loads(), before, "search does not reload");
  assert.match(a.html(), /id="stageTrackingSearchBox"/);
});

test("HOD Test Locks page: all divisions row and each division's own value", () => {
  const a = app("HOD", HOD, "test-locks");
  Object.assign(a.win.APP.featureFlags, { stageLocks: { 0: true, 1: true, 2: true, 3: false, 4: false }, stage3Real: false, stage3Mock: true, divisionLocks: { B: { stage_3: true, stage3Real: true } } });
  a.win.renderApp();
  const h = a.html();
  for (const n of [0, 1, 2, 3, 4]) assert.match(h, new RegExp("toggleTestLock\\('stage_" + n + "',''\\)"));
  assert.match(h, /Division B/);
  assert.match(h, /toggleTestLock\('stage3Real','B'\)" aria-pressed="true"/, "B's own value: real test open");
  assert.match(h, /toggleTestLock\('stage3Real',''\)" aria-pressed="false"/);
});

test("stage locks from the server reach the student's page (they were dropped on load)", async () => {
  const a = app("Student", { role: "Student", usn: "01FE24BCI028", teamId: "A-03", name: "S", token: "t" }, "portfolio", {
    respond: (req) => req.action === "getAppBootstrap" ? { featureFlags: { aiMentorEnabled: true, registerProjectEnabled: false, stageLocks: { 0: true, 1: true, 2: true, 3: true, 4: false } } } : req.action === "getDepartmentOverview" ? {} : undefined
  });
  const p = a.win.refreshAll(true);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(a.win.APP.featureFlags.stageLocks["3"], true, "Stage 3 opened by the HOD");
  assert.equal(a.win.APP.featureFlags.stageLocks["4"], false);
  void p;
});

test("logout clears stored data and loaded pages but keeps a running viva's unsent answers; signing in again reloads data", async () => {
  const a = app("HOD", HOD, "assessment-results", { runTimers: true, respond: (req) => req.action === "getDepartmentOverview" ? {} : req.action === "getAppBootstrap" ? { featureFlags: {} } : undefined,
    storage: { pg_auth_session: "{}", pg_team_keys_A03: "[]", pg_viva_ALLOC1: '{"answers":1}', pg_viva_ALLOC1_left: "1" } });
  a.win.APP.bootstrap = { masterSheetUrl: "https://docs.google.com/x" };
  a.win.logoutUser();
  assert.equal(a.store.pg_auth_session, undefined);
  assert.equal(a.store.pg_team_keys_A03, undefined);
  assert.equal(a.store.pg_viva_ALLOC1, '{"answers":1}', "unsent viva answers kept");
  assert.equal(a.store.pg_viva_ALLOC1_left, "1", "proctoring mark kept");
  assert.equal(a.win.ASSESSMENT_RESULTS_STATE.data, null);
  assert.equal(a.win.ASSESSMENT_RESULTS_STATE.loaded, false);
  assert.equal(a.win.APP.bootstrap, null);
  const before = a.calls.filter((c) => c.action === "getAppBootstrap").length;
  a.win.loginAsGuest();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(a.calls.filter((c) => c.action === "getAppBootstrap").length > before, "data reloaded after signing in");
});
