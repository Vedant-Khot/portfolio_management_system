/**
 * AuthCredentials.gs — password hashing, Users sheet, OTP password change, roster sync
 */

function generateSalt_() {
  return Utilities.getUuid().replace(/-/g, "").slice(0, 16);
}

function hashPassword_(salt, password) {
  var raw = String(salt || "") + String(password || "");
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw);
  return digest.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
}

function verifyPassword_(salt, hash, password) {
  return hashPassword_(salt, password) === String(hash || "");
}

function getAuthSettingsMap_() {
  var rows = batchReadTable_("DepartmentSettings");
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    map[String(rows[i].setting_key)] = rows[i].setting_value;
  }
  return map;
}

function getDefaultInitialPassword_() {
  var map = getAuthSettingsMap_();
  return String(map.default_initial_password || "12345");
}

function getPasswordMinLength_() {
  var map = getAuthSettingsMap_();
  var n = Number(map.password_min_length || 8);
  return isNaN(n) ? 8 : n;
}

function logAuthAudit_(userId, action, detail) {
  try {
    var ss = getMasterSpreadsheet_();
    if (!ss) return;
    var sheet = ss.getSheetByName("AuthAudit") || ss.insertSheet("AuthAudit");
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(SCHEMAS.AuthAudit);
      sheet.setFrozenRows(1);
    }
    sheet.appendRow([
      Utilities.getUuid(),
      userId || "",
      action || "",
      String(detail || "").slice(0, 500),
      new Date().toISOString()
    ]);
  } catch (e) {
    Logger.log("AuthAudit: " + e.message);
  }
}

function findUserRowByLogin_(loginId) {
  var rows = batchReadTable_("Users");
  var lid = String(loginId || "").toUpperCase();
  var lidLower = String(loginId || "").toLowerCase();
  for (var i = 0; i < rows.length; i++) {
    var rowLogin = String(rows[i].login_id || "");
    if (rowLogin.toUpperCase() === lid || rowLogin.toLowerCase() === lidLower) {
      return rows[i];
    }
  }
  // Faculty account still stored under an older address (before standardizeFacultyEmails ran):
  // same person, same password — look it up by any of their known addresses.
  if (lidLower.indexOf("@") !== -1 && typeof facultyKnownEmails_ === "function") {
    var known = facultyKnownEmails_({ email: lidLower });
    if (known.length > 1) {
      for (var j = 0; j < rows.length; j++) {
        var rl = String(rows[j].login_id || "").toLowerCase();
        if (rl && known.indexOf(rl) !== -1 && String(rows[j].role) === "Faculty") return rows[j];
      }
    }
  }
  return null;
}

function updateUserPasswordInSheet_(userId, newPassword, clearMustChange) {
  var ss = getMasterSpreadsheet_();
  if (!ss) throw new Error("Database unavailable.");
  var sheet = ss.getSheetByName("Users");
  if (!sheet) throw new Error("Users table missing.");
  var data = sheet.getDataRange().getValues();
  var headers = data[0];
  var idx = {};
  for (var h = 0; h < headers.length; h++) idx[headers[h]] = h;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idx.user_id]) === String(userId)) {
      var salt = generateSalt_();
      var hash = hashPassword_(salt, newPassword);
      sheet.getRange(i + 1, idx.password_hash + 1).setValue(hash);
      sheet.getRange(i + 1, idx.password_salt + 1).setValue(salt);
      if (clearMustChange && idx.must_change_password !== undefined) {
        sheet.getRange(i + 1, idx.must_change_password + 1).setValue("FALSE");
      }
      return true;
    }
  }
  throw new Error("User not found.");
}

function resetUserPasswordToDefault_(loginId) {
  var user = findUserRowByLogin_(loginId);
  if (!user) throw new Error("User not found: " + loginId);
  var def = getDefaultInitialPassword_();
  updateUserPasswordInSheet_(user.user_id, def, false);
  var ss = getMasterSpreadsheet_();
  var sheet = ss.getSheetByName("Users");
  var data = sheet.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(user.user_id)) {
      sheet.getRange(i + 1, 11).setValue("TRUE");
      break;
    }
  }
  return { success: true, message: "Password reset to default. User must change on next login." };
}

/**
 * Put every student account (Student / Team Lead) back on the default password 12345.
 * Editor (script owner): resetStudentPasswordsToDefault(false) previews, (true) applies.
 * Only must_change_password is set to TRUE: the stored own password is then ignored and
 * 12345 is accepted again (see verifyAccountPassword_). The old hash stays in the row and
 * each reset is written to AuthAudit. Faculty / HOD always use cseai@123 anyway.
 */
function resetStudentPasswordsToDefault(apply) {
  assertOwnerContext_();
  return resetStudentPasswordsToDefault_(apply === true);
}

function resetStudentPasswordsToDefault_(apply) {
  var ss = getMasterSpreadsheet_();
  if (!ss) throw new Error("Database unavailable.");
  var sheet = ss.getSheetByName("Users");
  if (!sheet) throw new Error("Users table missing.");
  var data = sheet.getDataRange().getValues();
  var headers = data[0].map(String);
  var cRole = headers.indexOf("role"), cMust = headers.indexOf("must_change_password"), cLogin = headers.indexOf("login_id");
  if (cRole === -1 || cMust === -1) throw new Error("Users table is missing role / must_change_password.");
  var changed = [];
  for (var i = 1; i < data.length; i++) {
    var role = String(data[i][cRole]);
    if (role !== "Student" && role !== "Team Lead") continue;
    if (String(data[i][cMust]).toUpperCase() === "TRUE") continue; // already on 12345
    changed.push({ row: i + 1, login: String(data[i][cLogin]) });
  }
  if (apply && changed.length) {
    withLock_(function () {
      changed.forEach(function (c) {
        sheet.getRange(c.row, cMust + 1).setValue("TRUE");
        try { logAuthAudit_(c.login, "password_reset_bulk", "students reset to default"); } catch (e) {}
      });
    });
    clearTableMemo_();
  }
  return {
    success: true,
    applied: Boolean(apply),
    reset: changed.length,
    accounts: changed.map(function (c) { return c.login; }),
    message: (apply ? "Reset " : "Dry run: would reset ") + changed.length +
      " student account(s) to the default password " + DEFAULT_STUDENT_PASSWORD_ + "."
  };
}

function syncUsersFromRoster_() {
  return withLock_(function () {
    initializeMasterDatabase_(getMasterSpreadsheet_().getId());
    var ss = getMasterSpreadsheet_();
    var userSheet = ss.getSheetByName("Users") || ss.insertSheet("Users");
    if (userSheet.getLastRow() === 0) {
      userSheet.appendRow(SCHEMAS.Users);
      userSheet.setFrozenRows(1);
    }

    var existing = {};
    batchReadTable_("Users").forEach(function (u) {
      existing[String(u.login_id).toLowerCase()] = true;
      // A faculty account under an old address also covers the official one (no duplicate account)
      if (String(u.role) === "Faculty" && typeof facultyKnownEmails_ === "function") {
        facultyKnownEmails_({ email: u.login_id, faculty_id: u.faculty_id, name: u.display_name }).forEach(function (e) { existing[e] = true; });
      }
    });

    var defPass = getDefaultInitialPassword_();
    var now = new Date().toISOString();
    var added = 0;

    function appendUser(row) {
      var lid = String(row.login_id);
      if (existing[lid.toLowerCase()]) return;
      var salt = generateSalt_();
      userSheet.appendRow([
        Utilities.getUuid(),
        row.login_id,
        row.role,
        row.member_role || "",
        row.display_name,
        row.usn || "",
        row.faculty_id || "",
        row.team_id || "",
        hashPassword_(salt, defPass),
        salt,
        "TRUE",
        "active",
        "",
        now
      ]);
      existing[lid.toLowerCase()] = true;
      added++;
    }

    var members = batchReadTable_("TeamMembers");
    for (var m = 0; m < members.length; m++) {
      var mem = members[m];
      var usn = String(mem.usn || "").toUpperCase();
      if (!usn) continue;
      appendUser({
        login_id: usn,
        role: "Student",
        member_role: mem.role || "Team Member",
        display_name: mem.full_name || usn,
        usn: usn,
        team_id: mem.team_id || ""
      });
    }

    var faculty = batchReadTable_("Faculty");
    for (var f = 0; f < faculty.length; f++) {
      var fac = faculty[f];
      var email = String(fac.email || "").toLowerCase();
      if (!email) continue;
      appendUser({
        login_id: email,
        role: "Faculty",
        member_role: "",
        display_name: fac.full_name || email,
        faculty_id: fac.faculty_id || ""
      });
    }

    appendUser({
      login_id: String(CONFIG.HOD_EMAIL).toLowerCase(),
      role: "HOD",
      member_role: "",
      display_name: CONFIG.HOD_NAME,
      faculty_id: "FAC-00"
    });

    var cohort = typeof getCohortProjects_ === "function" ? getCohortProjects_() : getPreseededProjects_();
    for (var p = 0; p < cohort.length; p++) {
      var proj = cohort[p];
      var mems = proj.members || [];
      for (var j = 0; j < mems.length; j++) {
        var mu = String(mems[j].usn || "").toUpperCase();
        if (!mu || existing[mu.toLowerCase()]) continue;
        appendUser({
          login_id: mu,
          role: "Student",
          member_role: mems[j].role || (j === 0 ? "Team Lead" : "Team Member"),
          display_name: mems[j].full_name || mems[j].name || mu,
          usn: mu,
          team_id: (proj.team && proj.team.team_id) || proj.owner_id || ""
        });
      }
    }

    var facDir = getFacultyDirectory_();
    for (var k = 0; k < facDir.length; k++) {
      var fd = facDir[k];
      var em = String(fd.email || "").toLowerCase();
      if (!em || existing[em]) continue;
      appendUser({
        login_id: em,
        role: fd.role === "HOD" ? "HOD" : "Faculty",
        member_role: "",
        display_name: fd.name || em,
        faculty_id: fd.faculty_id || ""
      });
    }

    return { success: true, message: "Synced " + added + " new user account(s).", added: added };
  });
}

/**
 * ============================================================================
 * Password change with e-mailed one-time code (single unified OTP flow)
 *
 * 1. send*      : verify current password -> e-mail a 6-digit code
 * 2. verify*    : check the code (max OTP_MAX_FAILURES_ wrong guesses)
 * 3. change/save: verify current password + verified code -> store new hash
 *
 * The OTP is keyed by the CANONICAL login id, so "hod", "emp_hod_01" and the
 * HOD e-mail all refer to the same account and the same code.
 * ============================================================================
 */

var OTP_TTL_SECONDS_ = 600;

function otpCacheKey_(loginId) {
  return "pg_otp_" + String(loginId || "").toUpperCase();
}

function readOtp_(loginId) {
  var raw = CacheService.getScriptCache().get(otpCacheKey_(loginId));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function clearOtp_(loginId) {
  CacheService.getScriptCache().remove(otpCacheKey_(loginId));
  clearThrottle_("otp", loginId);
}

function maskEmail_(email) {
  return String(email || "").replace(/^(.)(.*)(@.*)$/, function (_, f, m, end) {
    return f + "***" + end;
  });
}

/**
 * Resolve the account and check its current password, with login throttling.
 * Returns the account or throws a user-facing error.
 */
function requireAccountWithPassword_(identifier, currentPassword) {
  var id = String(identifier || "").trim();
  if (!id) throw new Error("User identifier is required.");
  if (!String(currentPassword || "").trim()) throw new Error("Current password is required.");
  var throttleId = id.toLowerCase();
  assertNotThrottled_("login", throttleId, LOGIN_MAX_FAILURES_);
  var account = resolveAccountIdentity_(id);
  if (!account || !verifyAccountPassword_(account, currentPassword)) {
    recordThrottleFailure_("login", throttleId);
    throw new Error("Current password is incorrect. Please verify and try again.");
  }
  return account;
}

/**
 * Resolves registered college email for any student, faculty or HOD
 */
/** User-facing reason for a MailApp failure (the full error goes to AuthAudit). */
function mailFailureMessage_(err) {
  var m = String((err && err.message) || err || "");
  if (/permission|authoriz|scope/i.test(m)) {
    return "The portal is not yet allowed to send e-mail. Please ask the department admin to authorize e-mail sending, then try again.";
  }
  if (/limit|quota|too many/i.test(m)) {
    return "Today's e-mail limit for the portal has been reached, so the code could not be sent. Please try again tomorrow or contact the department.";
  }
  if (/invalid email|recipient/i.test(m)) {
    return "Your registered college e-mail address could not receive the code. Please contact the department.";
  }
  return "Could not send the verification email. Please try again later or contact the department.";
}

function sendOtpForAccount_(identifier, currentPassword) {
  var account;
  try {
    account = requireAccountWithPassword_(identifier, currentPassword);
  } catch (e) {
    return { success: false, message: e.message };
  }
  if (isStaffAccount_(account)) return { success: false, message: "Faculty and HOD accounts use the department password and cannot change it." };

  var email = String(account.profile.email || "").toLowerCase();
  if (!email || email.indexOf("@") === -1) {
    return { success: false, message: "No college email address is registered for this account. Please contact the department." };
  }

  var quota = -1;
  try { quota = MailApp.getRemainingDailyQuota(); } catch (qErr) {
    try { logAuthAudit_(account.loginId, "otp_mail_failed", "quota check: " + String(qErr.message || qErr).slice(0, 300)); } catch (e0) {}
    return { success: false, message: mailFailureMessage_(qErr) };
  }
  if (quota === 0) {
    try { logAuthAudit_(account.loginId, "otp_mail_failed", "daily quota used up"); } catch (e1) {}
    return { success: false, message: "Today's e-mail limit for the portal has been reached, so the code could not be sent. Please try again tomorrow or contact the department." };
  }

  var otp = generateSecureOtp_();
  CacheService.getScriptCache().put(otpCacheKey_(account.loginId), JSON.stringify({
    code: otp,
    verified: false,
    issuedAt: Date.now()
  }), OTP_TTL_SECONDS_);
  clearThrottle_("otp", account.loginId);

  var htmlBody = "" +
    "<div style='font-family:Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff'>" +
      "<div style='text-align:center;margin-bottom:20px'>" +
        "<h2 style='color:#0f172a;margin:0 0 6px'>Department of CSE(AI)</h2>" +
        "<p style='color:#64748b;margin:0;font-size:14px'>KLE Technological University • CSE(AI) Mini Project Portfolio Management</p>" +
      "</div>" +
      "<div style='padding:20px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;text-align:center;margin-bottom:20px'>" +
        "<p style='margin:0 0 10px;font-size:14px;color:#334155;font-weight:600'>Your 6-Digit Password Change Verification Code:</p>" +
        "<div style='font-size:32px;font-weight:800;letter-spacing:6px;color:#2563eb;font-family:monospace'>" + otp + "</div>" +
        "<p style='margin:10px 0 0;font-size:12px;color:#94a3b8'>Valid for 10 minutes. Do not share this code with anyone.</p>" +
      "</div>" +
      "<p style='font-size:13px;color:#475569;line-height:1.5;margin:0'>If you did not request this password change, please contact your faculty coordinator or department administrator immediately.</p>" +
    "</div>";

  try {
    MailApp.sendEmail({
      to: email,
      subject: "CSE(AI) Mini Project Portfolio Management: Your password verification code",
      htmlBody: htmlBody
    });
  } catch (err) {
    Logger.log("MailApp error: " + (err.message || err));
    clearOtp_(account.loginId);
    try { logAuthAudit_(account.loginId, "otp_mail_failed", "to=" + maskEmail_(email) + " " + String(err.message || err).slice(0, 300)); } catch (e3) {}
    // Never return the code itself: that would bypass the e-mail check.
    return { success: false, message: mailFailureMessage_(err) };
  }

  try { logAuthAudit_(account.loginId, "otp_sent", ""); } catch (e2) {}
  var masked = maskEmail_(email);
  return {
    success: true,
    email: masked,
    maskedEmail: masked,
    message: "Verification code sent to college email (" + masked + "). Please check your inbox."
  };
}

function verifyOtpForAccount_(identifier, code) {
  var account = resolveAccountIdentity_(identifier);
  var inputCode = String(code || "").trim();
  if (!account || !inputCode) {
    return { success: false, message: "Identifier and verification code are required." };
  }
  var data = readOtp_(account.loginId);
  if (!data) {
    return { success: false, message: "Verification code has expired or was not requested. Please request a new code." };
  }
  if (!constantTimeEquals_(String(data.code), inputCode)) {
    var fails = recordThrottleFailure_("otp", account.loginId);
    if (fails >= OTP_MAX_FAILURES_) {
      clearOtp_(account.loginId);
      return { success: false, message: "Too many incorrect codes. Please request a new verification code." };
    }
    return { success: false, message: "Invalid verification code. Please check your inbox and try again." };
  }
  data.verified = true;
  CacheService.getScriptCache().put(otpCacheKey_(account.loginId), JSON.stringify(data), OTP_TTL_SECONDS_);
  return { success: true, message: "Code verified successfully! You may now save your new password." };
}

/**
 * Change a user's password after current-password and OTP verification.
 */
function changeUserPassword_(identifier, currentPassword, newPassword, otpCode) {
  var newPass = String(newPassword || "").trim();
  if (!newPass) return { success: false, message: "New password is required." };

  var account;
  try {
    account = requireAccountWithPassword_(identifier, currentPassword);
  } catch (e) {
    return { success: false, message: e.message };
  }
  if (isStaffAccount_(account)) return { success: false, message: "Faculty and HOD accounts use the department password and cannot change it." };

  var otp = readOtp_(account.loginId);
  if (!otp) {
    return { success: false, message: "Verification code has expired or was not sent. Please click 'Send code to college email'." };
  }
  if (!otp.verified) {
    var check = verifyOtpForAccount_(identifier, otpCode);
    if (!check.success) {
      return { success: false, message: "Please verify the code sent to your college email before saving. " + check.message };
    }
  }

  var minLen = Math.max(8, getPasswordMinLength_());
  if (newPass.length < minLen) {
    return { success: false, message: "New password must be at least " + minLen + " characters long." };
  }
  if (newPass === DEFAULT_STUDENT_PASSWORD_ || newPass === DEFAULT_STAFF_PASSWORD_) {
    return { success: false, message: "Please choose a password other than the default password." };
  }
  if (newPass === String(currentPassword || "").trim()) {
    return { success: false, message: "The new password must be different from the current password." };
  }

  return withLock_(function () {
    var user = findUserRowByLogin_(account.loginId);
    if (!user) {
      try {
        syncUsersFromRoster_();
      } catch (syncErr) {
        Logger.log("syncUsersFromRoster notice: " + syncErr.message);
      }
      user = findUserRowByLogin_(account.loginId);
    }

    if (!user) {
      var ss = getMasterSpreadsheet_();
      var userSheet = ss.getSheetByName("Users") || ss.insertSheet("Users");
      var salt = generateSalt_();
      var now = new Date().toISOString();
      var p = account.profile;
      userSheet.appendRow([
        Utilities.getUuid(),
        account.loginId,
        account.role === "Team Lead" ? "Student" : account.role,
        p.member_role || "",
        p.name || account.loginId,
        p.usn || "",
        p.facultyId || "",
        p.teamId || "",
        hashPassword_(salt, newPass),
        salt,
        "FALSE",
        "active",
        now,
        now
      ]);
    } else {
      updateUserPasswordInSheet_(user.user_id, newPass, true);
    }

    clearOtp_(account.loginId);
    // Sign out every other session of this account, then give this browser a fresh token.
    var version = bumpSessionVersion_(account.loginId);
    try { logAuthAudit_(account.loginId, "password_changed", ""); } catch (e3) {}
    var profile = account.profile;
    profile.loginId = account.loginId;
    profile.sessionVersion = version;
    var issued = issueSessionToken_(profile);
    return {
      success: true,
      message: "Password updated successfully! Other signed-in devices have been signed out.",
      token: issued.token,
      tokenExpiresAt: issued.expiresAt
    };
  });
}

/* ------------------------------------------------------------------------ */
/* Users sheet helpers                                                      */
/* ------------------------------------------------------------------------ */

/** Add a header column to the Users sheet if it is missing. */
function ensureUsersColumn_(column) {
  var ss = getMasterSpreadsheet_();
  var sheet = ss && ss.getSheetByName("Users");
  if (!sheet || sheet.getLastRow() === 0) return;
  var lastCol = sheet.getLastColumn();
  var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  if (header.indexOf(column) === -1) sheet.getRange(1, lastCol + 1).setValue(column);
}

function setUsersRowField_(userId, column, value) {
  var sheet = getMasterSpreadsheet_().getSheetByName("Users");
  var data = sheet.getDataRange().getValues();
  var col = data[0].map(String).indexOf(column);
  if (col === -1) throw new Error("Users column missing: " + column);
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(userId)) {
      sheet.getRange(i + 1, col + 1).setValue(value);
      return true;
    }
  }
  return false;
}

/**
 * HOD action: reset a user's password to the default and sign out all their sessions.
 */
function adminResetUserPassword_(caller, identifier) {
  var account = resolveAccountIdentity_(identifier);
  if (!account) throw new Error("No account found for \"" + String(identifier || "") + "\".");
  return withLock_(function () {
    var hadOwnPassword = false;
    var row = findUserRowByLogin_(account.loginId);
    if (row && row.password_hash && String(row.must_change_password).toUpperCase() === "FALSE") {
      resetUserPasswordToDefault_(account.loginId);
      hadOwnPassword = true;
    }
    bumpSessionVersion_(account.loginId);
    clearThrottle_("login", String(account.loginId).toLowerCase());
    clearThrottle_("login", String(identifier || "").trim().toLowerCase());
    try { logAuthAudit_(account.loginId, "password_reset_by_hod", "by=" + (caller && caller.email)); } catch (e) {}
    return {
      success: true,
      loginId: account.loginId,
      message: hadOwnPassword
        ? "Password for " + account.loginId + " was reset to the default. They should sign in and change it."
        : account.loginId + " was still on the default password. Their sessions were signed out and any lockout cleared."
    };
  });
}

/* Public names used by the dispatcher (kept for client compatibility) */

function sendPasswordResetCode_(identifier, currentPassword) {
  return sendOtpForAccount_(identifier, currentPassword);
}

function verifyPasswordResetCode_(identifier, code) {
  return verifyOtpForAccount_(identifier, code);
}

function saveNewPasswordWithVerification_(identifier, currentPassword, newPassword, code) {
  return changeUserPassword_(identifier, currentPassword, newPassword, code);
}

function sendPasswordOtpEmail_(identifier, currentPassword) {
  return sendOtpForAccount_(identifier, currentPassword);
}

function verifyPasswordOtpCode_(identifier, code) {
  return verifyOtpForAccount_(identifier, code);
}
