/**
 * Account management (session versions, HOD reset) and roster migration.
 * Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

const STUDENT = "01FE24BCI029";
const HOD = "hod.cseai@kletech.ac.in";

function call(ctx, action, payload, token) {
  return ctx.apiDispatcher({ action, payload: payload || {}, token: token || "" });
}

function changePassword(gas, id, current, next) {
  const sent = gas.ctx.sendOtpForAccount_(id, current);
  assert.equal(sent.success, true, sent.message);
  const code = gas.mail[gas.mail.length - 1].htmlBody.match(/>(\d{6})</)[1];
  return gas.ctx.changeUserPassword_(id, current, next, code);
}

test("C1: changing the password signs out older sessions and returns a fresh token", () => {
  const gas = createGas();
  const { ctx } = gas;
  const oldToken = ctx.authenticateUser_(STUDENT, "12345").session.token;
  assert.equal(ctx.resolveRequestCaller_(oldToken).authenticated, true);

  const res = changePassword(gas, STUDENT, "12345", "myNewPassword9");
  assert.equal(res.success, true, res.message);
  assert.equal(ctx.resolveRequestCaller_(oldToken).authenticated, false, "old session revoked");
  assert.equal(ctx.resolveRequestCaller_(res.token).authenticated, true, "fresh token works");
  assert.equal(ctx.authenticateUser_(STUDENT, "12345").success, false);
  assert.equal(ctx.authenticateUser_(STUDENT, "myNewPassword9").success, true);
});

test("C1: HOD can reset a user's password; others cannot", () => {
  const gas = createGas();
  const { ctx } = gas;
  changePassword(gas, STUDENT, "12345", "forgotThis99");
  const studentToken = ctx.authenticateUser_(STUDENT, "forgotThis99").session.token;

  const denied = call(ctx, "adminResetUserPassword", { identifier: STUDENT }, studentToken);
  assert.match(denied.error, /^403/);

  const hodToken = ctx.authenticateUser_(HOD, "cseai@123").session.token;
  const res = call(ctx, "adminResetUserPassword", { identifier: STUDENT }, hodToken);
  assert.equal(res.success, true, res.error);
  assert.equal(ctx.resolveRequestCaller_(studentToken).authenticated, false, "student signed out");
  assert.equal(ctx.authenticateUser_(STUDENT, "12345").success, true, "default works again");
});

test("C2: faculty listed as 'Ms.Pooja P Shettar' (no space, misspelled email) reaches her teams", () => {
  const { ctx } = createGas();
  const teams = ctx.getPreseededProjects_().filter(p => /pooja/i.test((p.faculty || {}).full_name || ""));
  assert.ok(teams.length > 0);
  const token = ctx.authenticateUser_("mspoorjashettar@kletech.ac.in", "cseai@123").session.token;
  const fac = ctx.resolveRequestCaller_(token);
  for (const p of teams) {
    assert.equal(ctx.callerCanAccessTeam_(fac, p.team.team_id), true, p.team.team_id);
  }
});

test("C2/C3: roster migration dry run, apply, then idempotent", () => {
  const { ctx, ss } = createGas();
  const hodToken = ctx.authenticateUser_(HOD, "cseai@123").session.token;

  const dry = call(ctx, "adminMigrateRoster", { apply: false }, hodToken).data;
  assert.equal(dry.applied, false);
  assert.equal(dry.teamsAdded, 33);
  assert.equal(dry.membersAdded, 131); // 130 + Ishani (B-11, new admission)
  assert.equal(dry.facultyAdded, 14);
  assert.equal(dry.unmatchedFaculty.length, 0, JSON.stringify(dry.unmatchedFaculty));
  assert.equal(ss.getSheetByName("Teams"), null, "dry run writes nothing");

  const applied = call(ctx, "adminMigrateRoster", { apply: true }, hodToken).data;
  assert.equal(applied.applied, true);
  const teams = ctx.batchReadTable_("Teams");
  assert.equal(teams.length, 33);
  assert.ok(teams.every(t => /^FAC-\d\d$/.test(t.faculty_id)), "canonical faculty ids");
  assert.ok(!teams.some(t => /mspooajpshettar/.test(t.faculty_email)), "misspelled email fixed");
  assert.equal(ctx.batchReadTable_("TeamMembers").length, 131);

  const again = call(ctx, "adminMigrateRoster", { apply: false }, hodToken).data;
  assert.equal(again.teamsAdded + again.membersAdded + again.facultyAdded + again.teamFacultyFixed, 0);

  // Logins and team access now come from the sheets
  const student = ctx.resolveRequestCaller_(ctx.authenticateUser_(STUDENT, "12345").session.token);
  assert.equal(student.teamId, "A-03");
});

test("login diagnostics: reasons are logged and the HOD check pinpoints the cause", () => {
  const gas = createGas();
  const { ctx } = gas;
  const hod = ctx.authenticateUser_(HOD, "cseai@123").session.token;
  const diag = id => call(ctx, "adminDiagnoseLogin", { identifier: id }, hod).data;

  // Default password still active
  let d = diag(STUDENT.toLowerCase());
  assert.equal(d.accountFound, true);
  assert.equal(d.defaultPasswordWorks, true);
  assert.match(d.verdict, /^DEFAULT PASSWORD ACTIVE/);

  // Student sets own password, then keeps typing 12345
  changePassword(gas, STUDENT, "12345", "herOwnPassword1");
  assert.equal(ctx.authenticateUser_(STUDENT, "12345").success, false);
  d = diag(STUDENT);
  assert.match(d.verdict, /^OWN PASSWORD SET/);
  assert.ok(d.recentAuthEvents.some(e => /login_failed\s+wrong_password_own_set/.test(e)), "failure reason logged");
  assert.ok(!d.recentAuthEvents.some(e => /12345/.test(e)), "typed password never logged");

  // Lockout
  for (let i = 0; i < 9; i++) ctx.authenticateUser_(STUDENT, "nope");
  d = diag(STUDENT);
  assert.equal(d.lockedOut, true);
  assert.match(d.verdict, /^LOCKED OUT/);

  // Unknown id
  assert.match(diag("01FE24BCI999").verdict, /^NO ACCOUNT/);

  // Only HOD may run it
  const student = ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  assert.match(call(ctx, "adminDiagnoseLogin", { identifier: STUDENT }, student).error, /^403/);
});

test("new admission Ishani (01FE22BCI009) logs in as a member of team B-11", () => {
  const { ctx } = createGas();
  const r = ctx.authenticateUser_("01fe22bci009", "12345");
  assert.equal(r.success, true, r.message);
  assert.equal(r.session.role, "Student");
  assert.equal(r.session.teamId, "B-11");
  const team = ctx.getCohortProjects_().find(p => p.team.team_id === "B-11");
  assert.ok(team.members.some(m => m.usn === "01FE22BCI009" && m.name === "Ishani"));
});
