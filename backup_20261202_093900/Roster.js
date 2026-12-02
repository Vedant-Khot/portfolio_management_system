/**
 * ============================================================================
 * ProjectGate AI — Roster.gs
 * One-time migration of the hard-coded cohort (teams, members, faculty) into the
 * master spreadsheet, with canonical faculty IDs / e-mails.
 *
 * Run as a dry run first. From the HOD Admin page, or as the script owner from
 * the editor: migrateRosterToSheets(false) previews, migrateRosterToSheets(true) writes.
 * Safe to run repeatedly: it only adds missing rows and fixes faculty fields.
 * ============================================================================
 */

/** Editor entry point (script owner only). */
function migrateRosterToSheets(apply) {
  assertOwnerContext_();
  return migrateRosterToSheets_(apply === true);
}

/** Canonical faculty list: the curated directory plus anything already in the Faculty sheet. */
function canonicalFacultyDirectory_() {
  var list = [];
  var byName = {};
  DEFAULT_FACULTY_DIRECTORY_.concat(getFacultyDirectory_()).forEach(function (f) {
    var key = normalizePersonName_(f.full_name || f.name);
    if (!key) return;
    var email = String(f.email || "").toLowerCase().trim();
    if (byName[key]) {
      var existing = byName[key];
      if (email && email !== existing.email && existing.alt_emails.indexOf(email) === -1) existing.alt_emails.push(email);
      return;
    }
    var entry = {
      faculty_id: String(f.faculty_id || ""),
      name: f.full_name || f.name,
      email: email,
      alt_emails: [String(f.alt_email || f.altEmail || "").toLowerCase().trim()].concat(f.legacy_emails || []).filter(Boolean),
      designation: f.designation || "Assistant Professor"
    };
    byName[key] = entry;
    list.push(entry);
  });
  return list;
}

function findCanonicalFaculty_(dir, fac) {
  var email = String(fac.email || "").toLowerCase().trim();
  var name = normalizePersonName_(fac.name);
  var id = String(fac.faculty_id || "").toUpperCase().trim();
  for (var i = 0; i < dir.length; i++) {
    var d = dir[i];
    if (email && (d.email === email || d.alt_emails.indexOf(email) !== -1)) return d;
  }
  for (var j = 0; j < dir.length; j++) {
    if (name && normalizePersonName_(dir[j].name) === name) return dir[j];
  }
  for (var k = 0; k < dir.length; k++) {
    if (id && String(dir[k].faculty_id).toUpperCase() === id) return dir[k];
  }
  return null;
}

function rowFromObject_(headers, obj) {
  return headers.map(function (h) { return obj[h] !== undefined ? obj[h] : ""; });
}

function appendObjects_(sheet, objects) {
  if (!objects.length) return;
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
  var values = objects.map(function (o) { return rowFromObject_(headers, o); });
  sheet.getRange(sheet.getLastRow() + 1, 1, values.length, headers.length).setValues(values);
}

/**
 * Compute (and optionally apply) the roster migration.
 * Returns a report of what was / would be changed.
 */
function migrateRosterToSheets_(apply) {
  var ss = getMasterSpreadsheet_();
  if (!ss) throw new Error("Master database unavailable.");
  var dir = canonicalFacultyDirectory_();
  var now = new Date().toISOString();

  var facultyRows = batchReadTable_("Faculty");
  var teamRows = batchReadTable_("Teams");
  var memberRows = batchReadTable_("TeamMembers");

  // Faculty: add canonical entries missing from the sheet
  var facEmails = {};
  facultyRows.forEach(function (f) {
    facEmails[String(f.email || "").toLowerCase().trim()] = true;
    var canonRow = findCanonicalFaculty_(dir, { email: f.email, name: f.full_name || f.name, faculty_id: f.faculty_id });
    if (canonRow) facEmails[canonRow.email] = true; // same person under an older address: not a new row
  });
  var newFaculty = dir.filter(function (d) { return d.email && !facEmails[d.email]; }).map(function (d) {
    return { faculty_id: d.faculty_id, full_name: d.name, email: d.email, department: "CSE(AI)", designation: d.designation };
  });

  // Teams: add missing seed teams; fix faculty fields on every team to the canonical record
  var existingTeams = {};
  teamRows.forEach(function (t) { existingTeams[teamKey_(t.team_id)] = true; });
  var unmatched = [];
  var newTeams = [];
  getPreseededProjects_().forEach(function (p) {
    var tid = String((p.team && p.team.team_id) || p.owner_id || "");
    if (!tid || existingTeams[teamKey_(tid)]) return;
    var f = p.faculty || {};
    var canon = findCanonicalFaculty_(dir, { email: f.email, name: f.full_name || f.name, faculty_id: f.faculty_id });
    if (!canon) unmatched.push(tid + ": " + (f.full_name || f.name || "?") + " <" + (f.email || "?") + ">");
    newTeams.push({
      team_id: tid,
      project_title: p.project_title || p.title || "",
      theme_no: p.theme_no || "",
      theme_name: p.theme_name || "",
      department: "CSE(AI)",
      faculty_id: canon ? canon.faculty_id : (f.faculty_id || ""),
      faculty_name: canon ? canon.name : (f.full_name || f.name || ""),
      faculty_email: canon ? canon.email : (f.email || ""),
      status: p.status || "Active",
      gate_status: p.gate_status || "",
      academic_year: CONFIG.ACADEMIC_YEAR,
      created_at: now
    });
  });

  var teamFixes = [];
  teamRows.forEach(function (t, i) {
    var canon = findCanonicalFaculty_(dir, { email: t.faculty_email, name: t.faculty_name, faculty_id: t.faculty_id });
    if (!canon) {
      if (t.faculty_email || t.faculty_name) unmatched.push(t.team_id + ": " + (t.faculty_name || "?") + " <" + (t.faculty_email || "?") + ">");
      return;
    }
    if (String(t.faculty_id) !== canon.faculty_id || String(t.faculty_email || "").toLowerCase() !== canon.email || String(t.faculty_name) !== canon.name) {
      teamFixes.push({
        rowIndex: i + 2,
        team_id: String(t.team_id),
        from: String(t.faculty_id) + " / " + String(t.faculty_email),
        to: canon
      });
    }
  });

  // Members: add every cohort student missing from TeamMembers
  var memberUsns = {};
  memberRows.forEach(function (m) { memberUsns[String(m.usn || "").toUpperCase().trim()] = true; });
  var newMembers = COHORT_STUDENTS_COMPACT.filter(function (r) {
    return !memberUsns[String(r[0]).toUpperCase()];
  }).map(function (r) {
    var usn = String(r[0]).toUpperCase();
    return {
      membership_id: Utilities.getUuid(),
      team_id: r[2],
      usn: usn,
      full_name: r[1],
      role: r[3] === 1 ? "Team Lead" : "Team Member",
      email: usn.toLowerCase() + "@kletech.ac.in"
    };
  });

  var report = {
    success: true,
    applied: Boolean(apply),
    facultyAdded: newFaculty.length,
    teamsAdded: newTeams.length,
    teamFacultyFixed: teamFixes.length,
    membersAdded: newMembers.length,
    teamFixes: teamFixes.map(function (f) { return f.team_id + ": " + f.from + " -> " + f.to.faculty_id + " / " + f.to.email; }),
    unmatchedFaculty: unmatched,
    message: ""
  };

  if (!apply) {
    report.message = "Dry run: would add " + newFaculty.length + " faculty, " + newTeams.length + " teams, " +
      newMembers.length + " members and fix faculty on " + teamFixes.length + " teams.";
    return report;
  }

  withLock_(function () {
    initializeMasterDatabase_(ss.getId()); // only creates missing sheets / headers
    appendObjects_(ss.getSheetByName("Faculty"), newFaculty);
    appendObjects_(ss.getSheetByName("Teams"), newTeams);
    appendObjects_(ss.getSheetByName("TeamMembers"), newMembers);
    if (teamFixes.length) {
      var teams = ss.getSheetByName("Teams");
      var headers = teams.getRange(1, 1, 1, teams.getLastColumn()).getValues()[0].map(String);
      teamFixes.forEach(function (f) {
        teams.getRange(f.rowIndex, headers.indexOf("faculty_id") + 1).setValue(f.to.faculty_id);
        teams.getRange(f.rowIndex, headers.indexOf("faculty_name") + 1).setValue(f.to.name);
        teams.getRange(f.rowIndex, headers.indexOf("faculty_email") + 1).setValue(f.to.email);
      });
    }
    invalidateTeamCaches_();
  });

  report.message = "Added " + newFaculty.length + " faculty, " + newTeams.length + " teams, " +
    newMembers.length + " members; fixed faculty on " + teamFixes.length + " teams.";
  return report;
}

/* ============================================================================
 * Faculty e-mail standardisation (official institutional addresses)
 *
 * Moves every faculty record from an old address to the official one in
 * DEFAULT_FACULTY_DIRECTORY_: the Faculty sheet, each team's guide e-mail and the
 * faculty login IDs in Users. Passwords, sessions, team mappings and assessment
 * records are untouched (only the e-mail / login_id cells change). Old addresses
 * keep working at login as aliases.
 *
 * Editor (script owner): standardizeFacultyEmails(false) previews, (true) applies.
 * Safe to run repeatedly. A conflict (official address already used by another
 * Users row) is reported and skipped, never overwritten.
 * ========================================================================== */

/** Editor entry point (script owner only). */
function standardizeFacultyEmails(apply) {
  assertOwnerContext_();
  return standardizeFacultyEmails_(apply === true);
}

function standardizeFacultyEmails_(apply) {
  var ss = getMasterSpreadsheet_();
  if (!ss) throw new Error("Master database unavailable.");

  function official(rec) {
    var d = defaultFacultyEntryFor_(rec);
    return d ? String(d.email).toLowerCase() : "";
  }
  function lower(v) { return String(v || "").toLowerCase().trim(); }

  var plan = { Faculty: [], Teams: [], Users: [] };
  var conflicts = [];

  batchReadTable_("Faculty").forEach(function (f, i) {
    var to = official({ email: f.email, faculty_id: f.faculty_id, name: f.full_name || f.name });
    if (to && lower(f.email) !== to) plan.Faculty.push({ row: i + 2, col: "email", from: lower(f.email), to: to, who: f.full_name || f.name });
  });
  batchReadTable_("Teams").forEach(function (t, i) {
    if (!t.faculty_email && !t.faculty_name) return;
    var to = official({ email: t.faculty_email, faculty_id: t.faculty_id, name: t.faculty_name });
    if (to && lower(t.faculty_email) !== to) plan.Teams.push({ row: i + 2, col: "faculty_email", from: lower(t.faculty_email), to: to, who: t.team_id });
  });
  var users = batchReadTable_("Users");
  var taken = {};
  users.forEach(function (u) { taken[lower(u.login_id)] = true; });
  users.forEach(function (u, i) {
    if (String(u.role) !== "Faculty") return;
    var to = official({ email: u.login_id, faculty_id: u.faculty_id, name: u.display_name });
    var from = lower(u.login_id);
    if (!to || from === to) return;
    if (taken[to]) {
      conflicts.push("Users: " + from + " -> " + to + " skipped (an account with the official address already exists)");
      return;
    }
    taken[to] = true;
    plan.Users.push({ row: i + 2, col: "login_id", from: from, to: to, who: u.display_name });
  });

  var total = plan.Faculty.length + plan.Teams.length + plan.Users.length;
  var report = {
    success: true,
    applied: Boolean(apply),
    facultyUpdated: plan.Faculty.length,
    teamsUpdated: plan.Teams.length,
    loginsUpdated: plan.Users.length,
    changes: [].concat(
      plan.Faculty.map(function (c) { return "Faculty: " + c.who + ": " + c.from + " -> " + c.to; }),
      plan.Teams.map(function (c) { return "Teams " + c.who + ": " + c.from + " -> " + c.to; }),
      plan.Users.map(function (c) { return "Users " + c.who + ": " + c.from + " -> " + c.to; })),
    conflicts: conflicts,
    message: ""
  };
  if (!apply) {
    report.message = "Dry run: would update " + plan.Faculty.length + " faculty e-mail(s), " + plan.Teams.length +
      " team guide e-mail(s) and " + plan.Users.length + " login ID(s); " + conflicts.length + " conflict(s).";
    return report;
  }
  if (total) {
    withLock_(function () {
      ["Faculty", "Teams", "Users"].forEach(function (name) {
        if (!plan[name].length) return;
        var sheet = ss.getSheetByName(name);
        var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
        plan[name].forEach(function (c) {
          var col = headers.indexOf(c.col);
          if (col !== -1) sheet.getRange(c.row, col + 1).setValue(c.to);
        });
      });
      invalidateTeamCaches_();
    });
  }
  report.message = "Updated " + plan.Faculty.length + " faculty e-mail(s), " + plan.Teams.length +
    " team guide e-mail(s) and " + plan.Users.length + " login ID(s); " + conflicts.length + " conflict(s) skipped.";
  return report;
}
