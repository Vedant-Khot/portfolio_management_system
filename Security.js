/**
 * ============================================================================
 * ProjectGate AI — Security.gs
 * Signed session tokens, default-deny action policy, team scoping,
 * password verification, OTP helpers and brute-force throttling.
 *
 * Trust model:
 *   The web app runs as USER_DEPLOYING with access ANYONE, so Google does not
 *   tell us who the visitor is. Identity comes ONLY from a session token that
 *   the server signs at login (HMAC-SHA256 with a secret in Script Properties).
 *   Nothing in the request payload (role, email, usn, teamId, sandbox flags)
 *   is trusted for authorization.
 * ============================================================================
 */

var SESSION_TTL_MS_ = 12 * 60 * 60 * 1000; // 12 hours
var LOGIN_MAX_FAILURES_ = 10;
var LOGIN_LOCKOUT_SECONDS_ = 15 * 60;
var OTP_MAX_FAILURES_ = 5;

var DEFAULT_STUDENT_PASSWORD_ = "12345";
var DEFAULT_STAFF_PASSWORD_ = "cseai@123";
var HOD_LOGIN_ALIASES_ = ["hod", "emp_hod_01", "narayan"];

/* ------------------------------------------------------------------------ */
/* Session tokens                                                           */
/* ------------------------------------------------------------------------ */

function getSessionSigningSecret_() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty("SESSION_SIGNING_SECRET");
  if (secret) return secret;
  return withLock_(function () {
    var again = props.getProperty("SESSION_SIGNING_SECRET");
    if (again) return again;
    var fresh = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
    props.setProperty("SESSION_SIGNING_SECRET", fresh);
    return fresh;
  });
}

function signTokenBody_(body) {
  var sig = Utilities.computeHmacSha256Signature(body, getSessionSigningSecret_());
  return Utilities.base64EncodeWebSafe(sig);
}

function constantTimeEquals_(a, b) {
  a = String(a || "");
  b = String(b || "");
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Issue a signed token for an authenticated session profile.
 */
function issueSessionToken_(profile) {
  var now = Date.now();
  var claims = {
    v: 1,
    sub: String(profile.id || profile.identifier || ""),
    role: String(profile.role || ""),
    name: String(profile.name || profile.displayName || ""),
    email: String(profile.email || "").toLowerCase(),
    altEmail: String(profile.altEmail || "").toLowerCase(),
    usn: String(profile.usn || ""),
    teamId: String(profile.teamId || profile.team_id || ""),
    facultyId: String(profile.facultyId || profile.faculty_id || ""),
    lid: String(profile.loginId || ""),
    sv: Number(profile.sessionVersion || 0),
    iat: now,
    exp: now + SESSION_TTL_MS_
  };
  var body = Utilities.base64EncodeWebSafe(JSON.stringify(claims), Utilities.Charset.UTF_8);
  return { token: body + "." + signTokenBody_(body), expiresAt: claims.exp };
}

/**
 * Returns the claims of a valid, unexpired token, or null.
 */
function verifySessionToken_(token) {
  var raw = String(token || "");
  var dot = raw.indexOf(".");
  if (dot <= 0) return null;
  var body = raw.slice(0, dot);
  var sig = raw.slice(dot + 1);
  if (!constantTimeEquals_(sig, signTokenBody_(body))) return null;
  var claims;
  try {
    claims = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(body)).getDataAsString("UTF-8"));
  } catch (e) {
    return null;
  }
  if (!claims || claims.v !== 1 || !claims.role) return null;
  if (!claims.exp || Date.now() > Number(claims.exp)) return null;
  // Password change / HOD reset bumps the version, which invalidates older tokens.
  if (claims.lid && getSessionVersion_(claims.lid) !== Number(claims.sv || 0)) return null;
  return claims;
}

/* ------------------------------------------------------------------------ */
/* Session versions (sign out old sessions on password change / reset)      */
/* ------------------------------------------------------------------------ */

function sessionVersionCacheKey_(loginId) {
  return "pg_sv_" + String(loginId || "").toUpperCase().slice(0, 200);
}

/** Current session version of an account (cached 10 min; 0 when never bumped). */
function getSessionVersion_(loginId) {
  var cache = CacheService.getScriptCache();
  var cached = cache.get(sessionVersionCacheKey_(loginId));
  if (cached !== null && cached !== undefined) return Number(cached) || 0;
  var row = null;
  try { row = findUserRowByLogin_(loginId); } catch (e) {}
  var version = row ? (Number(row.session_version) || 0) : 0;
  cache.put(sessionVersionCacheKey_(loginId), String(version), 600);
  return version;
}

/** Increment the account's session version. Call while holding the lock. */
function bumpSessionVersion_(loginId) {
  ensureUsersColumn_("session_version");
  var row = findUserRowByLogin_(loginId);
  if (!row) return 0;
  var next = (Number(row.session_version) || 0) + 1;
  setUsersRowField_(row.user_id, "session_version", next);
  CacheService.getScriptCache().put(sessionVersionCacheKey_(loginId), String(next), 600);
  return next;
}

function guestCaller_() {
  return {
    authenticated: false,
    email: "",
    name: "Guest Visitor",
    role: "Guest",
    department: "CSE(AI)",
    institution: "KLE Technological University"
  };
}

/**
 * Resolve the caller for this request strictly from the signed token.
 */
function resolveRequestCaller_(token) {
  var claims = token ? verifySessionToken_(token) : null;
  if (!claims) return guestCaller_();
  return {
    authenticated: true,
    id: claims.sub,
    identifier: claims.sub,
    role: claims.role,
    name: claims.name,
    email: claims.email,
    altEmail: claims.altEmail,
    usn: claims.usn,
    teamId: claims.teamId,
    team_id: claims.teamId,
    facultyId: claims.facultyId,
    faculty_id: claims.facultyId,
    department: "CSE(AI)",
    institution: "KLE Technological University"
  };
}

/* ------------------------------------------------------------------------ */
/* Action policy (default deny)                                             */
/* ------------------------------------------------------------------------ */

var STUDENT_ROLES_ = ["Student", "Team Lead"];
var STAFF_ROLES_ = ["Faculty", "HOD"];
var TEAM_EDITOR_ROLES_ = ["Student", "Team Lead", "HOD"];

/**
 * "public"  : no session required
 * "auth"    : any signed-in role
 * [roles]   : signed-in with one of these roles
 * "hodOrKey": HOD session, or the ADMIN_RESET_KEY script property (runbook URLs)
 * Actions missing from this table are rejected.
 */
var ACTION_POLICY_ = {
  // Login / account recovery (each verifies credentials itself and is throttled)
  "authenticateUser": "public",
  "sendPasswordResetCode": "public",
  "verifyPasswordResetCode": "public",
  "saveNewPasswordWithVerification": "public",
  "sendPasswordOtp": "public",
  "verifyPasswordOtp": "public",
  "changePassword": "public",

  // Read-only showcase data (Guest portfolio browsing)
  "getAppBootstrap": "public",
  "getDepartmentOverview": "public",
  "getCohortSeedProjects": "public",
  "getTeamPortfolio": "public",
  "loadPageHtml": "public",

  // Any signed-in user (team-scoped inside the dispatcher)
  "getTeamDriveFolder": "auth",
  "askMentorChat": "auth",
  "getTeamApiKeys": "auth",
  "saveTeamApiKey": "auth",
  "saveGroqKey": "auth",
  "saveCompilerKey": STUDENT_ROLES_,
  "checkMyGeminiKey": "auth",
  "getAssessmentResults": "auth",
  "parseStageDocToFields": "auth",
  "postDiscussionMessage": "auth",

  // Team editing
  "saveStageSubmission": TEAM_EDITOR_ROLES_,
  "uploadDocument": TEAM_EDITOR_ROLES_,
  "addEvidenceLink": TEAM_EDITOR_ROLES_,
  "deleteDocument": TEAM_EDITOR_ROLES_,
  "createProject": ["HOD"], // project registration removed from the student portal

  // Student viva (identity forced from the session)
  "getStudentPersonaAssessment": STUDENT_ROLES_,
  "submitStudentMcq": STUDENT_ROLES_,
  "submitStudentMcqBatch": STUDENT_ROLES_,
  "submitStudentDescriptive": STUDENT_ROLES_,
  "finalizeStudentDescriptive": STUDENT_ROLES_,
  "reviewStudentDescriptive": STUDENT_ROLES_,
  "prepareQuestionBank": STUDENT_ROLES_,
  "getMentorHistory": STUDENT_ROLES_,
  "getMentorStatus": STUDENT_ROLES_,
  "getSessionDetail": STUDENT_ROLES_,
  "reportVivaTabSwitch": STUDENT_ROLES_,
  "reportVivaNoFullscreen": STUDENT_ROLES_,
  "getCodingTestStatus": STUDENT_ROLES_,
  "getCodingTest": STUDENT_ROLES_,
  "saveCodingAnswers": STUDENT_ROLES_,
  "runCodingCode": STUDENT_ROLES_,
  "checkGithubCommit": STUDENT_ROLES_,
  "reattemptCodingTest": STUDENT_ROLES_,
  "submitCodingTest": STUDENT_ROLES_,
  "reportCodingTabSwitch": STUDENT_ROLES_,
  "forfeitCodingReattempt": STUDENT_ROLES_,

  // Faculty / HOD (team-scoped inside the dispatcher)
  "getFacultyQuestionBanks": STAFF_ROLES_,
  "getFacultyTeamAllocations": STAFF_ROLES_,
  "overrideFacultyDescriptiveScore": STAFF_ROLES_,
  "regradeDescriptiveAttempt": STAFF_ROLES_,
  "getCodingTestResults": STAFF_ROLES_,
  "deleteCodingTest": ["HOD"],
  "queueRepoQuestions": ["HOD"],
  "getRepoQuestions": STAFF_ROLES_,
  "getStageEditHistory": ["HOD"],
  "getHodStageTracking": STAFF_ROLES_,

  // HOD administration
  "setupProjectGate": ["HOD"],
  "seedDemoData": ["HOD"],
  "adminAssignFaculty": ["HOD"],
  "updateDepartmentFeatureFlag": ["HOD"],
  "getAssessmentDebugDump": ["HOD"],
  "adminResetUserPassword": ["HOD"],
  "adminDeleteVivaTest": ["HOD"],
  "adminDiagnoseLogin": ["HOD"],
  "adminMigrateRoster": ["HOD"],
  "adminClearAllAssessmentData": "hodOrKey",
  "adminClearQuestionBanks": "hodOrKey"
};

function hasValidAdminKey_(payload) {
  var configured = PropertiesService.getScriptProperties().getProperty("ADMIN_RESET_KEY");
  if (!configured || configured.length < 16) return false; // key path disabled until configured
  var supplied = payload && (payload.adminKey || payload.key);
  return Boolean(supplied) && constantTimeEquals_(String(supplied), configured);
}

/**
 * Throws 401/403 unless the caller may invoke the action.
 */
function authorizeAction_(caller, action, payload) {
  if (!Object.prototype.hasOwnProperty.call(ACTION_POLICY_, action)) {
    throw new Error("403 Forbidden: Action [" + action + "] is not available.");
  }
  var rule = ACTION_POLICY_[action];
  if (rule === "public") return true;
  if (rule === "hodOrKey") {
    if ((caller && caller.authenticated && caller.role === "HOD") || hasValidAdminKey_(payload)) return true;
    throw new Error("403 Forbidden: Administrative clearance required.");
  }
  if (!caller || !caller.authenticated) {
    throw new Error("401 Unauthorized: Please sign in again.");
  }
  if (rule === "auth") return true;
  if (rule.indexOf(caller.role) === -1) {
    throw new Error("403 Forbidden: Your role (" + caller.role + ") cannot perform [" + action + "].");
  }
  return true;
}

/* ------------------------------------------------------------------------ */
/* Team scoping                                                             */
/* ------------------------------------------------------------------------ */

/** Canonical comparable key for a team / project id: "PROJ-A03", "A-03", "a03" -> "A03". */
function teamKey_(id) {
  return String(id || "")
    .trim()
    .replace(/^(PROJ|TEAM)[-_\s]?/i, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();
}

/** Exact team-id equality after normalisation (no substring matching). */
function isSameTeamId_(a, b) {
  var x = teamKey_(a);
  var y = teamKey_(b);
  return x !== "" && x === y;
}

function normalizePersonName_(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/^\s*(mr|ms|mrs|dr|prof)(\.\s*|\s+)/, "")
    .replace(/[^a-z]/g, "");
}

var TEAM_FACULTY_MEMO_ = null;

/** team key -> faculty object, built once per execution. */
function getTeamFacultyIndex_() {
  if (TEAM_FACULTY_MEMO_) return TEAM_FACULTY_MEMO_;
  var index = {};
  var all = getCohortProjects_();
  for (var i = 0; i < all.length; i++) {
    var p = all[i];
    var key = teamKey_((p.team && p.team.team_id) || p.owner_id || "");
    if (key) index[key] = p.faculty || {};
  }
  TEAM_FACULTY_MEMO_ = index;
  return index;
}

/** Curated directory entry for a faculty record (by id, any known email, or name). */
function defaultFacultyEntryFor_(fac) {
  if (!fac || typeof DEFAULT_FACULTY_DIRECTORY_ === "undefined") return null;
  var id = String(fac.faculty_id || fac.facultyId || "").toUpperCase().trim();
  var emails = [fac.email, fac.alt_email, fac.altEmail].map(function (e) { return String(e || "").toLowerCase().trim(); }).filter(Boolean);
  var name = normalizePersonName_(fac.full_name || fac.name);
  for (var i = 0; i < DEFAULT_FACULTY_DIRECTORY_.length; i++) {
    var d = DEFAULT_FACULTY_DIRECTORY_[i];
    var known = [d.email].concat(d.legacy_emails || []).map(function (e) { return String(e).toLowerCase(); });
    if ((id && String(d.faculty_id).toUpperCase() === id) ||
        emails.some(function (e) { return known.indexOf(e) !== -1; }) ||
        (name && normalizePersonName_(d.full_name || d.name) === name)) return d;
  }
  return null;
}

/** Every address that identifies this faculty member: official, alternate and legacy. */
function facultyKnownEmails_(fac) {
  var list = [fac && fac.email, fac && (fac.alt_email || fac.altEmail)];
  var d = defaultFacultyEntryFor_(fac);
  if (d) list = list.concat([d.email]).concat(d.legacy_emails || []);
  var out = [];
  list.forEach(function (e) {
    e = String(e || "").toLowerCase().trim();
    if (e && out.indexOf(e) === -1) out.push(e);
  });
  return out;
}

function facultyRecordMatchesCaller_(fac, caller) {
  if (!fac || !caller) return false;
  var facEmail = String(fac.email || "").toLowerCase().trim();
  // Caller's official, alternate and legacy addresses (teams may still list an old address)
  var callerEmails = facultyKnownEmails_({ email: caller.email, alt_email: caller.altEmail, faculty_id: caller.facultyId, name: caller.name });
  if (facEmail && callerEmails.indexOf(facEmail) !== -1) return true;
  var facId = String(fac.faculty_id || "").toUpperCase().trim();
  if (facId && caller.facultyId && facId === String(caller.facultyId).toUpperCase().trim()) return true;
  var facName = normalizePersonName_(fac.full_name || fac.name);
  return facName !== "" && facName === normalizePersonName_(caller.name);
}

function facultyGuidesTeam_(caller, teamId) {
  var fac = getTeamFacultyIndex_()[teamKey_(teamId)];
  return facultyRecordMatchesCaller_(fac, caller);
}

/** Team keys guided by a faculty caller. */
function getFacultyTeamKeys_(caller) {
  var index = getTeamFacultyIndex_();
  return Object.keys(index).filter(function (k) {
    return facultyRecordMatchesCaller_(index[k], caller);
  });
}

function callerCanAccessTeam_(caller, teamId) {
  if (!caller || !caller.authenticated) return false;
  if (caller.role === "HOD") return true;
  if (!teamKey_(teamId)) return false;
  if (caller.role === "Faculty") return facultyGuidesTeam_(caller, teamId);
  if (STUDENT_ROLES_.indexOf(caller.role) !== -1) return isSameTeamId_(caller.teamId, teamId);
  return false;
}

function assertTeamAccess_(caller, teamId) {
  if (!callerCanAccessTeam_(caller, teamId)) {
    throw new Error("403 Forbidden: You do not have access to team " + (teamId || "(none)") + ".");
  }
}

/**
 * Resolve the team a request targets, enforce access, and write the canonical id
 * back into every payload alias the domain functions read.
 */
function scopeTeamPayload_(caller, payload) {
  var raw = payload.teamId || payload.team_id || payload.project_id || "";
  if (!raw && caller && STUDENT_ROLES_.indexOf(caller.role) !== -1) raw = caller.teamId;
  var tid = resolveTeamId_(raw);
  assertTeamAccess_(caller, tid);
  payload.teamId = tid;
  payload.team_id = tid;
  payload.project_id = tid;
  return tid;
}

/**
 * For student viva actions: identity comes from the session, never the payload.
 */
function scopeStudentPayload_(caller, payload) {
  if (!caller.usn || !caller.teamId) {
    throw new Error("403 Forbidden: Your account is not linked to a project team.");
  }
  payload.teamId = String(caller.teamId);
  payload.studentUsn = String(caller.usn).toUpperCase();
  payload.studentName = caller.name || caller.usn;
  payload.optKey = studentGeminiKey_(caller.usn); // the key this student entered, from the ApiKeys sheet
  return payload;
}

/* ------------------------------------------------------------------------ */
/* Account identity & passwords                                             */
/* ------------------------------------------------------------------------ */

/**
 * Map any accepted login identifier to one canonical account.
 * Returns null when no account exists.
 *   { kind, loginId, defaultPassword, role, profile }
 */
/** The Faculty sheet row for a curated directory entry (same id, any known e-mail, or same name). */
function facultySheetRowFor_(sheetList, d) {
  var known = facultyKnownEmails_(d);
  var name = normalizePersonName_(d.full_name || d.name);
  for (var i = 0; i < sheetList.length; i++) {
    var r = sheetList[i];
    var e = String(r.email || "").toLowerCase().trim();
    if ((e && known.indexOf(e) !== -1) || (name && normalizePersonName_(r.full_name || r.name) === name)) return r;
  }
  return null;
}

function facultyAccount_(fac, idLower) {
  var fEmail = String(fac.email || "").toLowerCase().trim();
  var fAlt = String(fac.alt_email || fac.altEmail || "").toLowerCase().trim();
  var facName = fac.name || fac.full_name || fEmail;
  return {
    kind: "Faculty",
    role: "Faculty",
    loginId: fEmail || idLower,
    defaultPassword: DEFAULT_STAFF_PASSWORD_,
    profile: {
      id: fac.faculty_id || fEmail,
      identifier: fEmail,
      email: fEmail,
      altEmail: fAlt,
      name: facName,
      displayName: facName,
      role: "Faculty",
      facultyId: fac.faculty_id || "",
      faculty_id: fac.faculty_id || "",
      department: "Department of CSE(AI)",
      designation: fac.designation || "Guide",
      landingPage: "faculty-dashboard"
    }
  };
}

function resolveAccountIdentity_(identifier) {
  var id = String(identifier || "").trim();
  if (!id) return null;
  var idLower = id.toLowerCase();
  var idUpper = id.toUpperCase();
  var hodEmail = String(CONFIG.HOD_EMAIL).toLowerCase();

  if (idLower === hodEmail || HOD_LOGIN_ALIASES_.indexOf(idLower) !== -1) {
    return {
      kind: "HOD",
      role: "HOD",
      loginId: hodEmail,
      defaultPassword: DEFAULT_STAFF_PASSWORD_,
      profile: {
        id: "usr_hod_01",
        identifier: hodEmail,
        email: hodEmail,
        name: CONFIG.HOD_NAME,
        displayName: CONFIG.HOD_NAME,
        role: "HOD",
        department: "Department of CSE(AI)",
        designation: "Head of Department",
        landingPage: "hod-dashboard"
      }
    };
  }

  // Faculty: the Faculty sheet (or the curated directory when the sheet is empty), then the
  // curated directory as a fallback, so the official address and every old address always
  // reach the account even if the sheet row has a different id, name or e-mail.
  var facultyList = getFacultyDirectory_();
  var facultyPasses = [facultyList];
  if (facultyList !== DEFAULT_FACULTY_DIRECTORY_) facultyPasses.push(DEFAULT_FACULTY_DIRECTORY_);
  for (var pass = 0; pass < facultyPasses.length; pass++) {
    var list = facultyPasses[pass];
    for (var f = 0; f < list.length; f++) {
      var fac = list[f];
      var fId = String(fac.faculty_id || "").toLowerCase().trim();
      var fName = String(fac.name || fac.full_name || "").toLowerCase().trim();
      var fKnown = facultyKnownEmails_(fac); // official, alternate and old addresses
      if (fKnown.indexOf(idLower) !== -1 || (fId && idLower === fId) || (fName && idLower === fName) ||
          (fName && normalizePersonName_(fName) && normalizePersonName_(fName) === normalizePersonName_(idLower))) {
        if (pass > 0) fac = facultySheetRowFor_(facultyList, fac) || fac; // prefer the sheet's record
        return facultyAccount_(fac, idLower);
      }
    }
  }

  var student = null;
  try {
    var members = batchReadTable_("TeamMembers");
    for (var m = 0; m < members.length; m++) {
      var mem = members[m];
      var mUsn = String(mem.usn || "").toUpperCase().trim();
      var mEmail = String(mem.email || "").toLowerCase().trim();
      if ((mUsn && mUsn === idUpper) || (mEmail && mEmail === idLower)) {
        student = {
          usn: mUsn,
          name: mem.full_name || mem.name || mUsn,
          email: mEmail || (mUsn.toLowerCase() + "@kletech.ac.in"),
          teamId: String(mem.team_id || ""),
          isLead: String(mem.role || "").toLowerCase().indexOf("lead") !== -1
        };
        break;
      }
    }
  } catch (e) {
    Logger.log("resolveAccountIdentity_ TeamMembers notice: " + e.message);
  }

  if (!student && typeof COHORT_STUDENTS_COMPACT !== "undefined") {
    for (var c = 0; c < COHORT_STUDENTS_COMPACT.length; c++) {
      var row = COHORT_STUDENTS_COMPACT[c];
      var cUsn = String(row[0] || "").toUpperCase();
      if (cUsn && cUsn === idUpper) {
        student = {
          usn: cUsn,
          name: String(row[1] || cUsn),
          email: cUsn.toLowerCase() + "@kletech.ac.in",
          teamId: String(row[2] || ""),
          isLead: row[3] === 1,
          themeNo: row[4]
        };
        break;
      }
    }
  }

  if (!student) return null;
  var sRole = student.isLead ? "Team Lead" : "Student";
  return {
    kind: "Student",
    role: sRole,
    loginId: student.usn,
    defaultPassword: DEFAULT_STUDENT_PASSWORD_,
    profile: {
      id: student.usn,
      identifier: student.usn,
      student_id: student.usn,
      usn: student.usn,
      name: student.name,
      displayName: student.name,
      email: student.email,
      role: sRole,
      member_role: student.isLead ? "Team Lead" : "Team Member",
      teamId: student.teamId,
      team_id: student.teamId,
      theme_no: student.themeNo,
      projectId: "PROJ-" + student.teamId.replace(/[^A-Z0-9]/gi, "").toUpperCase(),
      department: "Department of CSE(AI)",
      landingPage: "portfolio"
    }
  };
}

/**
 * Verify a password against the account's stored hash. The default password is
 * accepted ONLY while the account has never set its own password.
 */
/** Faculty and HOD accounts: fixed shared password (cseai@123), cannot be changed. */
function isStaffAccount_(account) {
  return Boolean(account) && (account.kind === "HOD" || account.kind === "Faculty" ||
    account.role === "HOD" || account.role === "Faculty");
}

function verifyAccountPassword_(account, password) {
  if (!account) return false;
  var pass = String(password || "").trim();
  if (!pass) return false;
  // Department decision: every Faculty and HOD account uses the shared staff password.
  if (isStaffAccount_(account)) return constantTimeEquals_(pass, DEFAULT_STAFF_PASSWORD_);
  var user = null;
  try {
    user = findUserRowByLogin_(account.loginId);
  } catch (e) {
    Logger.log("verifyAccountPassword_ Users lookup: " + e.message);
  }
  var hasOwnPassword = user && user.password_hash && user.password_salt &&
    String(user.must_change_password).toUpperCase() === "FALSE";
  if (hasOwnPassword) {
    return verifyPassword_(user.password_salt, user.password_hash, pass);
  }
  return constantTimeEquals_(pass, account.defaultPassword);
}

/* ------------------------------------------------------------------------ */
/* Throttling & OTP                                                         */
/* ------------------------------------------------------------------------ */

function throttleKey_(scope, id) {
  return "pg_thr_" + scope + "_" + String(id || "").toUpperCase().replace(/[^A-Z0-9@._-]/g, "").slice(0, 120);
}

function assertNotThrottled_(scope, id, maxFailures) {
  var n = Number(CacheService.getScriptCache().get(throttleKey_(scope, id)) || 0);
  if (n >= maxFailures) {
    throw new Error("Too many failed attempts. Please wait 15 minutes and try again.");
  }
}

function recordThrottleFailure_(scope, id) {
  var cache = CacheService.getScriptCache();
  var key = throttleKey_(scope, id);
  var n = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(n), LOGIN_LOCKOUT_SECONDS_);
  return n;
}

function clearThrottle_(scope, id) {
  CacheService.getScriptCache().remove(throttleKey_(scope, id));
}

/** 6-digit code from a cryptographically random UUID (not Math.random). */
function generateSecureOtp_() {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid());
  var n = 0;
  for (var i = 0; i < 4; i++) n = (n * 256) + (digest[i] & 0xff);
  return ("000000" + String(n % 1000000)).slice(-6);
}

/* ------------------------------------------------------------------------ */
/* Misc                                                                     */
/* ------------------------------------------------------------------------ */

function maskApiKey_(key) {
  var k = String(key || "");
  if (k.length < 12) return "••••";
  return k.slice(0, 4) + "…" + k.slice(-4);
}

/**
 * Guard for maintenance functions that stay callable from the Apps Script editor.
 * Web visitors run with an empty/different active user, so they are rejected.
 */
function assertOwnerContext_() {
  var active = "";
  var effective = "";
  try { active = Session.getActiveUser().getEmail() || ""; } catch (e) {}
  try { effective = Session.getEffectiveUser().getEmail() || ""; } catch (e2) {}
  if (!active || active.toLowerCase() !== effective.toLowerCase()) {
    throw new Error("403 Forbidden: This maintenance function can only be run by the script owner from the Apps Script editor.");
  }
}
