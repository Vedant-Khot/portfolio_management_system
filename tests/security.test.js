/**
 * Security regression tests for the ProjectGate server code.
 * Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { createGas, SERVER_FILES, ROOT } = require("./gas_harness");

const LEAD_A03 = "01FE24BCI028";    // Team Lead, team A-03
const MEMBER_A03 = "01FE24BCI029";  // Student, team A-03
const LEAD_A01 = "01FE24BCI044";    // Team Lead, team A-01
const FACULTY_A01 = "msjyothipatil@kletech.ac.in"; // guides A-01 in the cohort seed

function login(ctx, id, pass) {
  const res = ctx.authenticateUser_(id, pass);
  assert.equal(res.success, true, "login should succeed for " + id + ": " + res.message);
  return res.session.token;
}

function call(ctx, action, payload, token) {
  return ctx.apiDispatcher({ action, payload: payload || {}, token: token || "" });
}

/* ------------------------------------------------------------------ */

test("only intended entry points are callable through google.script.run", () => {
  const allowed = new Set([
    "doGet", "include", "loadPageHtml", "loadClientAppBundle", "apiDispatcher",
    "authorizeMailApp", "authorizeProjectGatePermissions",
    "clearAllStudentAssessmentData", "clearDivisionBStage0", "clearDivisionAStage1", "clearAllStage3", "regenerateStage3Sets", "clearDivisionBQuestionBanksStages1And2", "resetLanguageTemplates", "openRealStage3", "lockRealStage3", "repairStage3Rows", "previewRegradeFaultyPartB", "timeSheetReads", "addGeminiKeysFromProperty", "previewDeleteBackupTabs", "deleteBackupTabs", "archiveOldQuestionBanksNow", "previewSplitByStage", "splitByStageNow", "undoSplitByStage", "previewNewStage3RoundB", "newStage3RoundB", "regradeFaultyPartB", "clearDivisionBStages1And2", "regradeKeywordAnswersB", "regradeKeywordAnswersAll", "checkTeamRepos", "restoreAssignedQuestionsFromBackups", "clearQuestionBanksOnly", "migrateRosterToSheets",
    "standardizeFacultyEmails", "resetStudentPasswordsToDefault", "runVivaGrader", "prepareAllQuestionBanks", "archiveOldQuestionBanks",
    "checkAllGeminiKeys", "migrateGeminiKeysToSheet", "removeOldGeminiKeyProperties", "pauseVivaGrading", "resumeVivaGrading", "checkGroqConsistency", "checkCodeRunner"
  ]);
  const exposed = [];
  const files = SERVER_FILES;
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), "utf8");
    for (const m of src.matchAll(/^function ([A-Za-z0-9_$]+)\s*\(/gm)) {
      if (!m[1].endsWith("_") && !allowed.has(m[1])) exposed.push(f + ":" + m[1]);
    }
  }
  assert.deepEqual(exposed, [], "server functions without a trailing _ are callable by any visitor");
});

test("owner-only maintenance functions reject web visitors", () => {
  const { ctx } = createGas({ activeUser: "", effectiveUser: "owner@example.com" });
  assert.throws(() => ctx.clearAllStudentAssessmentData(), /403/);
  assert.throws(() => ctx.clearDivisionBStage0(), /403/);
  assert.throws(() => ctx.clearDivisionBStages1And2(), /403/);
  assert.throws(() => ctx.regradeKeywordAnswersB(), /403/);
  assert.throws(() => ctx.authorizeMailApp(), /403/);
  assert.throws(() => ctx.checkGroqConsistency(), /403/);
});

test("session tokens: valid, tampered and expired", () => {
  const { ctx } = createGas();
  const token = login(ctx, LEAD_A03, "12345");
  const caller = ctx.resolveRequestCaller_(token);
  assert.equal(caller.authenticated, true);
  assert.equal(caller.role, "Team Lead");
  assert.equal(caller.usn, LEAD_A03);
  assert.equal(caller.teamId, "A-03");

  const [body, sig] = token.split(".");
  const forgedClaims = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  forgedClaims.role = "HOD";
  const forgedBody = Buffer.from(JSON.stringify(forgedClaims)).toString("base64url");
  assert.equal(ctx.resolveRequestCaller_(forgedBody + "." + sig).authenticated, false, "forged role must be rejected");
  assert.equal(ctx.resolveRequestCaller_(token.slice(0, -2) + "xx").authenticated, false);
  assert.equal(ctx.resolveRequestCaller_("").role, "Guest");

  ctx.SESSION_TTL_MS_ = -1000;
  const expired = ctx.issueSessionToken_({ id: "x", role: "HOD" }).token;
  assert.equal(ctx.resolveRequestCaller_(expired).authenticated, false);
});

test("login: generic failure, default password only until changed, lockout", () => {
  const { ctx, ss } = createGas();
  const bad = ctx.authenticateUser_(LEAD_A03, "wrong");
  const unknown = ctx.authenticateUser_("NOBODY123", "12345");
  assert.equal(bad.success, false);
  assert.equal(unknown.message, bad.message, "unknown users and wrong passwords look identical");

  // User sets their own password -> default must stop working
  const users = ss.insertSheet("Users");
  users.appendRow(["user_id", "login_id", "role", "member_role", "display_name", "usn", "faculty_id", "team_id", "password_hash", "password_salt", "must_change_password", "status", "last_login_at", "created_at"]);
  const salt = "abc123";
  users.appendRow(["u1", LEAD_A03, "Student", "Team Lead", "Lead", LEAD_A03, "", "A-03", ctx.hashPassword_(salt, "myOwnSecret9"), salt, "FALSE", "active", "", ""]);
  assert.equal(ctx.authenticateUser_(LEAD_A03, "12345").success, false);
  assert.equal(ctx.authenticateUser_(LEAD_A03, "myOwnSecret9").success, true);

  // Staff (HOD/Faculty) always use the department password, whatever is stored; aliases too
  users.appendRow(["h1", "hod.cseai@kletech.ac.in", "HOD", "", "HOD", "", "", "", ctx.hashPassword_(salt, "hodSecret99"), salt, "FALSE", "active", "", ""]);
  assert.equal(ctx.authenticateUser_("hod", "cseai@123").success, true);
  assert.equal(ctx.authenticateUser_("hod", "hodSecret99").success, false, "a stored own password is not used for staff");

  // Lockout after repeated failures, even with the right password afterwards
  for (let i = 0; i < 10; i++) ctx.authenticateUser_(MEMBER_A03, "nope");
  assert.throws(() => ctx.authenticateUser_(MEMBER_A03, "12345"), /Too many failed attempts/);
});

test("team id matching is exact (no substring matches)", () => {
  const { ctx } = createGas();
  assert.equal(ctx.isSameTeamId_("PROJ-A03", "A-03"), true);
  assert.equal(ctx.isSameTeamId_("a03", "A-03"), true);
  assert.equal(ctx.isSameTeamId_("03", "A-03"), false);
  assert.equal(ctx.isSameTeamId_("A-0", "A-03"), false);
  assert.equal(ctx.isSameTeamId_("", ""), false);
  assert.equal(ctx.resolveTeamId_(""), "");
  assert.equal(ctx.resolveTeamId_("PROJ-A03"), "A-03");
});

test("dispatcher ignores client-supplied role and enforces the policy", () => {
  const { ctx, props } = createGas();
  const r1 = call(ctx, "getAssessmentResults", { role: "HOD", email: "hod.cseai@kletech.ac.in" });
  assert.equal(r1.success, false);
  assert.match(r1.error, /^401/);

  const r2 = call(ctx, "adminClearAllAssessmentData", { key: "PG_RESET_VIVA_CLEAR_ALL_DATA_2026" });
  assert.equal(r2.success, false, "the old published key must not work");
  assert.match(r2.error, /^403/);

  props.set("ADMIN_RESET_KEY", "a-long-random-admin-key-123");
  assert.equal(call(ctx, "adminClearAllAssessmentData", { key: "a-long-random-admin-key-123" }).success, true);

  const r3 = call(ctx, "clearAllStudentAssessmentData", {});
  assert.match(r3.error, /not available/, "unknown actions are denied by default");

  const student = login(ctx, LEAD_A03, "12345");
  assert.match(call(ctx, "getMentorData", { teamId: "A-03" }, student).error, /^403/, "answer keys are staff-only");
  assert.match(call(ctx, "getAssessmentDebugDump", {}, student).error, /^403/);
  assert.match(call(ctx, "getTeamDriveFolder", { teamId: "A-01" }, student).error, /^403/, "other team's folder");
  assert.match(call(ctx, "saveStageSubmission", { teamId: "A-01", stage: 0, fields: {} }, student).error, /^403/);
});

test("team API keys are masked and team-scoped", () => {
  const { ctx } = createGas();
  const realKey = "AIzaSyTESTKEY_abcdefghijklmnopqrstuvwxyz";
  ctx.saveTeamApiKey_("A-03", realKey, "Student", "");
  const token = login(ctx, LEAD_A03, "12345");
  const res = call(ctx, "getTeamApiKeys", { teamId: "A-03" }, token);
  assert.equal(res.success, true);
  assert.equal(res.data.totalKeys, 1);
  assert.notEqual(res.data.keys[0], realKey);
  assert.ok(!JSON.stringify(res).includes(realKey), "full key must never be returned");
  assert.match(call(ctx, "getTeamApiKeys", { teamId: "A-01" }, token).error, /^403/);
});

test("faculty can access only the teams they guide", () => {
  const { ctx } = createGas();
  const token = login(ctx, FACULTY_A01, "cseai@123");
  const fac = ctx.resolveRequestCaller_(token);
  assert.equal(fac.role, "Faculty");
  assert.equal(ctx.callerCanAccessTeam_(fac, "A-01"), true);
  assert.equal(ctx.callerCanAccessTeam_(fac, "B-04"), false);
  const hod = ctx.resolveRequestCaller_(login(ctx, "hod.cseai@kletech.ac.in", "cseai@123"));
  assert.equal(ctx.callerCanAccessTeam_(hod, "B-04"), true);
});

test("withLock_ never runs unlocked and is re-entrant", () => {
  const { ctx, lockState } = createGas();
  lockState.available = false;
  assert.throws(() => ctx.withLock_(() => 1), /busy/);
  lockState.available = true;
  lockState.tryLockCalls = 0;
  assert.equal(ctx.withLock_(() => ctx.withLock_(() => 42)), 42);
  assert.equal(lockState.tryLockCalls, 1, "nested call reuses the held lock");
});

/* ------------------------------------------------------------------ */
/* Viva integrity                                                      */
/* ------------------------------------------------------------------ */

function seedAssessment(ctx, usn, opts = {}) {
  ctx.ensureExaminationTables_();
  const qIds = [1, 2, 3, 4, 5].map(i => "Q_MCQ_" + i);
  const dIds = [1, 2, 3, 4, 5].map(i => "Q_DESC_" + i);
  ctx.appendRowsBatch_("QuestionBanks", qIds.map(id => ({
    bankId: "B1", questionId: id, teamId: "A-03", stage: 1, persona: "systems", type: "mcq",
    difficulty: "medium", questionText: "Q " + id, optionsJson: JSON.stringify(["a", "b", "c", "d"]),
    correctIndex: 2, explanation: "because"
  })).concat(dIds.map(id => ({
    bankId: "B1", questionId: id, teamId: "A-03", stage: 1, persona: "systems", type: "descriptive",
    difficulty: "medium", questionText: "Explain " + id, rubricConceptsJson: JSON.stringify([{ concept: "caching", keywords: ["cache"] }])
  }))));
  ctx.appendRowsBatch_("StudentAllocations", [{
    allocationId: opts.allocationId || "ALLOC_1", bankId: "B1", teamId: "A-03", studentUsn: usn, studentName: usn,
    stage: 1, persona: "systems", assignedMcqIds: JSON.stringify(qIds), assignedDescIds: JSON.stringify(dIds),
    mcqScore: 0, descScore: 0, totalScore: 0, status: "in_progress", allocatedAt: "", completedAt: ""
  }]);
  return { qIds, dIds };
}

test("MCQs can be submitted once, under the session's own identity", () => {
  const { ctx, ss } = createGas({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true" } });
  const { qIds } = seedAssessment(ctx, LEAD_A03);
  const token = login(ctx, LEAD_A03, "12345");
  const answers = Object.fromEntries(qIds.map(id => [id, 2]));

  const first = call(ctx, "submitStudentMcqBatch", { stage: 1, personaId: "systems", answers, studentUsn: MEMBER_A03, teamId: "A-01" }, token);
  assert.equal(first.success, true, first.error);
  assert.equal(first.data.mcqScore, 5);

  const attempts = ss.getSheetByName("StudentQuestionAttempts").getDataRange().getValues();
  const usnCol = attempts[0].indexOf("studentUsn");
  assert.ok(attempts.slice(1).every(r => r[usnCol] === LEAD_A03), "payload studentUsn must be ignored");

  // A repeated submit (e.g. a retry after a lost response) returns the same result and changes nothing
  const rowsBefore = ss.getSheetByName("StudentQuestionAttempts").getDataRange().getValues().length;
  const other = Object.fromEntries(qIds.map(id => [id, 0]));
  const again = call(ctx, "submitStudentMcqBatch", { stage: 1, personaId: "systems", answers: other }, token);
  assert.equal(again.success, true, again.error);
  assert.equal(again.data.mcqScore, 5, "answers cannot be changed after submit");
  assert.equal(ss.getSheetByName("StudentQuestionAttempts").getDataRange().getValues().length, rowsBefore);
});

test("descriptive answers must target a question assigned to the student", () => {
  const { ctx } = createGas({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true" } });
  seedAssessment(ctx, LEAD_A03);
  const token = login(ctx, LEAD_A03, "12345");
  const res = call(ctx, "submitStudentDescriptive", {
    stage: 1, personaId: "systems", questionId: "Q_NOT_MINE",
    studentAnswer: "This is a long enough answer about caching layers and eviction policy for the system design."
  }, token);
  assert.equal(res.success, false);
  assert.match(res.error, /not assigned/);
});

test("assessment results are scoped by the session, not the payload", () => {
  const { ctx } = createGas({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true" } });
  seedAssessment(ctx, LEAD_A03, { allocationId: "ALLOC_A03" });
  // A completed allocation in another team
  ctx.appendRowsBatch_("StudentAllocations", [{
    allocationId: "ALLOC_A01", bankId: "B1", teamId: "A-01", studentUsn: LEAD_A01, studentName: "x",
    stage: 1, persona: "systems", assignedMcqIds: "[]", assignedDescIds: "[]",
    mcqScore: 3, descScore: 0, totalScore: 3, status: "completed", allocatedAt: "", completedAt: "2026-01-01",
    mcqSubmittedAt: "2026-01-01", descSubmittedAt: "2026-01-01"
  }]);
  const student = login(ctx, LEAD_A03, "12345");
  const res = call(ctx, "getAssessmentResults", { role: "HOD", teamId: "A-01" }, student);
  assert.equal(res.success, true, res.error);
  assert.ok(res.data.results.every(r => r.teamId === "A-03"), "student must not see A-01 results");

  const hod = login(ctx, "hod.cseai@kletech.ac.in", "cseai@123");
  const all = call(ctx, "getAssessmentResults", {}, hod);
  assert.ok(all.data.results.some(r => r.teamId === "A-01"));
});

test("faculty cannot override scores for teams they do not guide", () => {
  const { ctx } = createGas();
  seedAssessment(ctx, LEAD_A03);
  ctx.appendRowsBatch_("StudentQuestionAttempts", [{
    attemptId: "ATT_X", allocationId: "ALLOC_1", questionId: "Q_DESC_1", studentUsn: LEAD_A03,
    type: "descriptive", attemptNumber: 1, responseAnswer: "x", scoreAwarded: 0
  }]);
  const fac = login(ctx, FACULTY_A01, "cseai@123"); // guides A-01, not A-03
  const res = call(ctx, "overrideFacultyDescriptiveScore", { attemptId: "ATT_X", newScore: 1, reason: "r" }, fac);
  assert.equal(res.success, false);
  assert.match(res.error, /^403/);
});

test("password change: OTP required, code never returned, wrong guesses limited", () => {
  const { ctx, mail } = createGas();
  const sent = ctx.sendOtpForAccount_(MEMBER_A03, "12345");
  assert.equal(sent.success, true, sent.message);
  assert.equal(mail.length, 1);
  const code = mail[0].htmlBody.match(/>(\d{6})</)[1];
  assert.ok(!JSON.stringify(sent).includes(code), "OTP must not be in the response");

  assert.equal(ctx.changeUserPassword_(MEMBER_A03, "12345", "brandNewPass1", "000000").success, false);
  for (let i = 0; i < 5; i++) ctx.verifyOtpForAccount_(MEMBER_A03, "999999");
  assert.equal(ctx.verifyOtpForAccount_(MEMBER_A03, code).success, false, "code is burned after 5 wrong guesses");
});

test("withLock_ flushes sheet writes before releasing the lock (the next lock holder must see them)", () => {
  const { ctx } = createGas();
  const log = [];
  ctx.SpreadsheetApp.flush = () => log.push("flush");
  ctx.LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => log.push("release") });
  ctx.withLock_(() => log.push("write"));
  assert.deepEqual(log, ["write", "flush", "release"]);
});
