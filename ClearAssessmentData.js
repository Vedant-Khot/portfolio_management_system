/**
 * ClearAssessmentData.js — One-time administrative migration
 * Department of Computer Science & Engineering (Artificial Intelligence)
 * KLE Technological University, Hubballi
 *
 * Clears all student assessment attempts, scores, allocations, overrides,
 * and cached question banks so students start with a clean slate and receive
 * newly generated simplified questions.
 */

function clearAllStudentAssessmentData_() {
  var ss = getMasterSpreadsheet_();
  if (!ss) {
    throw new Error("Master database spreadsheet could not be opened.");
  }

  var targetTables = [].concat(
    "StudentAllocations",
    stageTabs_("StudentQuestionAttempts"), // one tab per stage once split (splitByStageNow)
    stageTabs_("QuestionBanks"),
    "FacultyScoreOverrides",
    "TestSessions",
    "TestQuestions",
    "TestAttempts"
  );

  // 1. Safety copy of every non-empty table first (tab "<table>_backup_<timestamp>").
  //    If any copy fails, nothing is cleared.
  var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmm");
  var backups = [];
  var toClear = [];
  var results = [];
  for (var i = 0; i < targetTables.length; i++) {
    var tableName = targetTables[i];
    var sheet = ss.getSheetByName(tableName);
    if (!sheet) {
      results.push({ table: tableName, status: "table_not_found", rowsDeleted: 0 });
      continue;
    }
    if (sheet.getLastRow() <= 1) {
      results.push({ table: tableName, status: "already_empty", rowsDeleted: 0 });
      continue;
    }
    try {
      var copy = sheet.copyTo(ss);
      copy.setName(tableName + "_backup_" + stamp);
      backups.push(copy.getName());
    } catch (be) {
      throw new Error("Backup of " + tableName + " failed, so nothing was cleared: " + be.message);
    }
    toClear.push(sheet);
  }

  // 2. Clear (headers stay).
  toClear.forEach(function (sh) {
    var rowsToDelete = sh.getLastRow() - 1;
    sh.deleteRows(2, rowsToDelete);
    results.push({ table: sh.getName(), status: "cleared", rowsDeleted: rowsToDelete });
  });
  try { if (typeof clearTableMemo_ === "function") clearTableMemo_(); } catch (me) {}
  try { CacheService.getScriptCache().removeAll(["pg_team_index_v1"]); } catch (ce) {}

  // Ensure table structures and headers remain properly formatted
  try {
    if (typeof ensureExaminationTables_ === "function") {
      ensureExaminationTables_();
    }
  } catch (e) {
    Logger.log("ensureExaminationTables_ notice: " + e.message);
  }

  var summary = {
    success: true,
    clearedAt: new Date().toISOString(),
    backups: backups,
    report: results
  };

  Logger.log("clearAllStudentAssessmentData completed: " + JSON.stringify(summary));
  return summary;
}

function clearQuestionBanksOnly_() {
  var ss = getMasterSpreadsheet_();
  if (!ss) throw new Error("Master database spreadsheet could not be opened.");
  var deleted = 0;
  stageTabs_("QuestionBanks").forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (sheet && sheet.getLastRow() > 1) {
      deleted += sheet.getLastRow() - 1;
      sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).clearContent(); // deleting every row is refused
    }
  });
  try { clearTableMemo_(); } catch (e) {}
  return { success: true, table: "QuestionBanks", rowsDeleted: deleted, clearedAt: new Date().toISOString() };
}

function getAssessmentDebugDump_() {
  var ss = getMasterSpreadsheet_();
  var tables = ["StudentAllocations"].concat(stageTabs_("StudentQuestionAttempts"), ["TestSessions", "TestAttempts"]);
  var out = {};
  for (var i = 0; i < tables.length; i++) {
    var sheet = ss.getSheetByName(tables[i]);
    if (!sheet) {
      out[tables[i]] = "not_found";
      continue;
    }
    var vals = sheet.getDataRange().getValues();
    out[tables[i]] = {
      count: vals.length > 1 ? (vals.length - 1) : 0,
      headers: vals.length > 0 ? vals[0] : [],
      recentRows: vals.slice(1).slice(-10)
    };
  }
  return out;
}

/**
 * Editor-only entry points (Run menu). Web visitors cannot call these:
 * assertOwnerContext_ rejects anyone who is not the script owner.
 * The web app reaches the same logic through apiDispatcher (HOD session or ADMIN_RESET_KEY).
 */
function clearAllStudentAssessmentData() {
  assertOwnerContext_();
  return withLock_(function () { return clearAllStudentAssessmentData_(); });
}

function clearQuestionBanksOnly() {
  assertOwnerContext_();
  return withLock_(function () { return clearQuestionBanksOnly_(); });
}

/**
 * Remove every test attempt of one division in one stage: its allocations, their answers and any faculty
 * overrides of those answers. Question banks stay. Each touched table is copied first
 * ("<table>_backup_<timestamp>"); if a copy fails, nothing is removed.
 */
function clearDivisionStageAttempts_(division, stage) { // stage: a number or a list of numbers
  var prefix = String(division || "").trim().toUpperCase() + "-";
  var stg = [].concat(stage).map(Number);
  if (prefix.length < 2 || !stg.length || stg.some(isNaN)) throw new Error("Division and stage are required.");
  var ss = getMasterSpreadsheet_();
  var allocIds = {}, attemptIds = {};
  var plan = [
    ["StudentAllocations", function (r) {
      var hit = String(r.teamId || "").trim().toUpperCase().indexOf(prefix) === 0 && hasCellValue_(r.stage) && stg.indexOf(Number(r.stage)) !== -1;
      if (hit) allocIds[String(r.allocationId)] = 1;
      return hit;
    }],
  ].concat(stageTabs_("StudentQuestionAttempts").map(function (tab) {
    return [tab, function (r) {
      var hit = Boolean(allocIds[String(r.allocationId)]);
      if (hit) attemptIds[String(r.attemptId)] = 1;
      return hit;
    }];
  }), [
    ["FacultyScoreOverrides", function (r) { return Boolean(attemptIds[String(r.attemptId)]); }]
  ]);
  var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmmss");
  var work = [];
  plan.forEach(function (p) {
    var sheet = ss.getSheetByName(p[0]);
    if (!sheet || sheet.getLastRow() <= 1) return;
    var values = sheet.getDataRange().getValues(), head = values[0], keep = [head], removed = 0;
    values.slice(1).forEach(function (row) {
      var obj = {};
      head.forEach(function (h, i) { obj[h] = row[i]; });
      if (p[1](obj)) removed++; else keep.push(row);
    });
    if (removed) work.push({ sheet: sheet, keep: keep, removed: removed, width: head.length });
  });
  var backups = work.map(function (w) {
    try {
      var copy = w.sheet.copyTo(ss);
      copy.setName(w.sheet.getName() + "_backup_" + stamp);
      return copy.getName();
    } catch (e) {
      throw new Error("Backup of " + w.sheet.getName() + " failed, so nothing was removed: " + e.message);
    }
  });
  var report = work.map(function (w) {
    // Clear and rewrite (deleteRows fails when it would remove every unfrozen row of the sheet)
    var last = w.sheet.getLastRow();
    if (w.keep.length > 1) {
      w.sheet.getRange(2, 1, w.keep.length - 1, w.width).setValues(w.keep.slice(1));
      if (last > w.keep.length) w.sheet.deleteRows(w.keep.length + 1, last - w.keep.length); // rows stay above, so allowed
    } else if (last > 1) {
      w.sheet.getRange(2, 1, last - 1, w.width).clearContent(); // nothing left: clear, deleting them all is refused
    }
    return { table: w.sheet.getName(), rowsRemoved: w.removed };
  });
  try { clearTableMemo_(); } catch (me) {}
  var summary = { success: true, division: prefix.slice(0, -1), stage: stg.join(","), backups: backups, report: report };
  Logger.log("clearDivisionStageAttempts: " + JSON.stringify(summary));
  return summary;
}

/**
 * Editor (Run menu): remove the Division B question banks of Stages 1 and 2 (backed up first), so new
 * banks are made from the current rules when a test next needs them. Attempts are not touched: tests
 * still assigned to these questions are counted in the log (clear them with clearDivisionBStages1And2).
 */
function clearDivisionBQuestionBanksStages1And2() {
  assertOwnerContext_();
  return withLock_(function () { return clearDivisionQuestionBanks_("B", [1, 2]); });
}
function clearDivisionQuestionBanks_(division, stages) {
  var tabs = stageTabs_("QuestionBanks");
  if (tabs.length === 1) return clearDivisionQuestionBanksIn_(division, stages, tabs[0]);
  var out = { success: true, rowsRemoved: 0, backups: [] };
  tabs.forEach(function (t) {
    var r = clearDivisionQuestionBanksIn_(division, stages, t);
    out.rowsRemoved += r.rowsRemoved || 0;
    if (r.backup) out.backups.push(r.backup);
  });
  return out;
}
function clearDivisionQuestionBanksIn_(division, stages, tab) {
  var prefix = String(division || "").trim().toUpperCase() + "-", stg = [].concat(stages).map(Number);
  var ss = getMasterSpreadsheet_(), sheet = ss.getSheetByName(tab);
  if (!sheet || sheet.getLastRow() <= 1) return { success: true, rowsRemoved: 0 };
  var values = sheet.getDataRange().getValues(), head = values[0], ti = head.indexOf("teamId"), si = head.indexOf("stage");
  if (ti === -1 || si === -1) throw new Error("QuestionBanks has no teamId/stage column.");
  var hit = function (row) { return String(row[ti] || "").trim().toUpperCase().indexOf(prefix) === 0 && stg.indexOf(Number(row[si])) !== -1; };
  var keep = [head].concat(values.slice(1).filter(function (r) { return !hit(r); })), removed = values.length - keep.length;
  if (!removed) return { success: true, rowsRemoved: 0 };
  var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmmss");
  var backup = sheet.copyTo(ss); backup.setName(tab + "_backup_" + stamp); // fails before anything is removed
  var last = sheet.getLastRow();
  if (keep.length > 1) {
    sheet.getRange(2, 1, keep.length - 1, head.length).setValues(keep.slice(1));
    if (last > keep.length) sheet.deleteRows(keep.length + 1, last - keep.length);
  } else sheet.getRange(2, 1, last - 1, head.length).clearContent();
  try { clearTableMemo_(); } catch (e) {}
  var stillAssigned = 0;
  try {
    stillAssigned = (getSheetRows_("StudentAllocations") || []).filter(function (r) {
      return String(r.teamId || "").trim().toUpperCase().indexOf(prefix) === 0 && stg.indexOf(Number(r.stage)) !== -1;
    }).length;
  } catch (e) {}
  var out = { success: true, division: prefix.slice(0, -1), stages: stg.join(","), rowsRemoved: removed, backup: backup.getName(), testsStillAssigned: stillAssigned };
  Logger.log("clearDivisionQuestionBanks: " + JSON.stringify(out) + (stillAssigned ? "  NOTE: " + stillAssigned + " assigned test(s) still use these questions; run clearDivisionBStages1And2 to reset them." : ""));
  return out;
}

/** Editor (Run menu): remove all Division B attempts of stage 0. */
function clearDivisionBStage0() {
  assertOwnerContext_();
  return withLock_(function () { return clearDivisionStageAttempts_("B", 0); });
}

/**
 * Editor (Run menu): remove ALL Stage 3 GitHub test data: every student's attempts (CodingTests: Parts A, B, C and
 * their scores) and every question set (RepoQuestions = team sets, StudentRepoQuestions = each student's own).
 * Each sheet is copied first ("<sheet>_backup_<time>"); headers stay. Generate the sets again afterwards.
 */
function clearAllStage3() {
  assertOwnerContext_();
  return withLock_(function () { return clearAllStage3_(); });
}
/**
 * Editor (Run menu): remove the REAL test's Stage 3 question sets (team and per-student; mock sets stay), after backups, so each is
 * made again with the current rules. Students' test attempts (CodingTests) are kept; a part already
 * started keeps its own questions. Then press "Generate for all teams" on the GitHub Repo Test page.
 */
function regenerateStage3Sets() {
  assertOwnerContext_();
  return withLock_(function () { return regenerateRealStage3Sets_(); });
}
/** Real test only: every team set, and the per-student sets except the mock ones (key ends with ~MOCK). */
function regenerateRealStage3Sets_() {
  var report = clearAllStage3_(["RepoQuestions"]).report;
  var ss = getMasterSpreadsheet_(), sheet = ss.getSheetByName("StudentRepoQuestions");
  if (sheet && sheet.getLastRow() > 1) {
    var values = sheet.getDataRange().getValues(), head = values[0], ki = head.indexOf("key");
    var keep = [head].concat(values.slice(1).filter(function (r) { return /~MOCK$/i.test(String(r[ki] || "")); }));
    var removed = values.length - keep.length;
    if (removed) {
      var copy = sheet.copyTo(ss); // backup first; if it fails, nothing is removed
      copy.setName("StudentRepoQuestions_backup_" + Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmmss"));
      var last = sheet.getLastRow();
      if (keep.length > 1) {
        sheet.getRange(2, 1, keep.length - 1, head.length).setValues(keep.slice(1));
        if (last > keep.length) sheet.deleteRows(keep.length + 1, last - keep.length);
      } else sheet.getRange(2, 1, last - 1, head.length).clearContent();
      report.push({ table: "StudentRepoQuestions", rowsRemoved: removed, mockSetsKept: keep.length - 1, backup: copy.getName() });
    }
  }
  try { clearTableMemo_(); } catch (e) {}
  Logger.log("regenerateStage3Sets (real test only): " + JSON.stringify(report));
  return { success: true, report: report };
}

function clearAllStage3_(tables) {
  var ss = getMasterSpreadsheet_(), stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmmss");
  var report = [];
  (tables || ["CodingTests", "RepoQuestions", "StudentRepoQuestions"]).forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (!sheet || sheet.getLastRow() <= 1) { report.push({ table: name, rowsRemoved: 0 }); return; }
    var copy = sheet.copyTo(ss); // backup first; if it fails, nothing is removed
    copy.setName(name + "_backup_" + stamp);
    var n = sheet.getLastRow() - 1;
    sheet.getRange(2, 1, n, sheet.getLastColumn()).clearContent(); // deleting every data row is refused by Sheets
    try { if (n > 1) sheet.deleteRows(3, n - 1); } catch (e) {}
    invalidateTable_(name);
    report.push({ table: name, rowsRemoved: n, backup: copy.getName() });
  });
  try { clearTableMemo_(); } catch (e) {}
  Logger.log("clearAllStage3: " + JSON.stringify(report));
  return { success: true, report: report };
}

/** Editor (Run menu): remove all Division A attempts of stage 1. */
function clearDivisionAStage1() {
  assertOwnerContext_();
  return withLock_(function () { return clearDivisionStageAttempts_("A", 1); });
}

/** Editor (Run menu): remove all Division B attempts of stages 1 and 2. */
function clearDivisionBStages1And2() {
  assertOwnerContext_();
  return withLock_(function () { return clearDivisionStageAttempts_("B", [1, 2]); });
}

/**
 * Questions that tests still point at but QuestionBanks no longer holds (the bank was cleared or
 * regenerated) are copied back from the QuestionBanks_backup_* tabs. Only questions some test uses
 * are copied; nothing is deleted. Reports the ids found in no backup (those tests need a reset).
 */
function restoreAssignedQuestionsFromBackups_() {
  var ss = getMasterSpreadsheet_();
  var have = {}, need = {};
  getSheetRows_("QuestionBanks").forEach(function (q) { have[String(q.questionId)] = 1; });
  getSheetRows_("StudentAllocations").forEach(function (a) {
    parseIdList_(a.assignedMcqIds).concat(parseIdList_(a.assignedDescIds)).forEach(function (id) {
      if (!have[id]) need[id] = 1;
    });
  });
  var found = [];
  ss.getSheets().forEach(function (sh) {
    if (sh.getName().indexOf("QuestionBanks_backup_") !== 0 || sh.getLastRow() < 2) return;
    var values = sh.getDataRange().getValues(), head = values[0];
    values.slice(1).forEach(function (row) {
      var obj = {};
      head.forEach(function (h, i) { obj[h] = row[i]; });
      var id = String(obj.questionId || "");
      if (need[id]) { found.push(obj); delete need[id]; }
    });
  });
  if (found.length) appendRowsBatch_("QuestionBanks", found);
  try { clearTableMemo_(); } catch (e) {}
  var summary = { restored: found.length, notInAnyBackup: Object.keys(need) };
  Logger.log("restoreAssignedQuestionsFromBackups: " + JSON.stringify(summary));
  return summary;
}

/** Editor (Run menu): copy back the questions that tests point at from the backup tabs. */
function restoreAssignedQuestionsFromBackups() {
  assertOwnerContext_();
  return withLock_(function () { return restoreAssignedQuestionsFromBackups_(); });
}

/**
 * Owner-only (editor): a new round of the real Stage 3 test for one division. Every finished real attempt
 * (Parts A, B, C) of that division becomes "earlier": hidden from the student, kept for staff, and its
 * score still counts if it is the student's best. The division's real question sets are removed (backed up
 * first), so each student gets new questions made on the spot. Mock attempts and sets are not touched.
 * Attempts still open or not graded yet are listed and left as they are: grade them, then run again.
 */
function previewNewStage3RoundB() { assertOwnerContext_(); return newStage3Round_("B", false); }
function newStage3RoundB() { assertOwnerContext_(); return newStage3Round_("B", true); }
function newStage3Round_(division, apply) {
  var prefix = String(division).trim().toUpperCase() + "-";
  var inDiv = function (team) { return String(team || "").trim().toUpperCase().indexOf(prefix) === 0; };
  return withLock_(function () {
    var rows = (getSheetRows_(CT_SHEET_) || []).filter(function (r) { return inDiv(r.teamId) && !isMockP_(r.part); });
    var hide = rows.filter(function (r) { return r.status === "graded" || r.status === "replaced"; });
    var open = rows.filter(function (r) { return r.status === "in_progress" || r.status === "submitted"; });
    var ss = getMasterSpreadsheet_(), teams = {}, sets = 0;
    (getSheetRows_(RQ_SHEET_) || []).forEach(function (r) { if (inDiv(r.teamId)) { teams[r.teamId] = 1; sets++; } });
    var studentSets = (getSheetRows_(SRQ_SHEET_) || []).filter(function (r) { return inDiv(r.teamId) && !/~MOCK$/i.test(String(r.key || "")); }).length;
    var report = { division: division, apply: apply, attemptsHidden: hide.length, teamSetsRemoved: sets, studentSetsRemoved: studentSets,
      notFinished: open.map(function (r) { return r.studentUsn + " part " + r.part + " (" + r.status + ")"; }) };
    if (apply) {
      var stamp = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmmss");
      [CT_SHEET_, RQ_SHEET_, SRQ_SHEET_].forEach(function (n) { // backups first: if one fails, nothing is changed
        var sh = ss.getSheetByName(n);
        if (sh) sh.copyTo(ss).setName(n + "_backup_" + stamp);
      });
      hide.forEach(function (r) { updateRow_(CT_SHEET_, "testId", r.testId, { status: "earlier" }); });
      [RQ_SHEET_, SRQ_SHEET_].forEach(function (name) {
        var sh = ss.getSheetByName(name);
        if (!sh || sh.getLastRow() <= 1) return;
        var v = sh.getDataRange().getValues(), h = v[0], ti = h.indexOf("teamId"), ki = h.indexOf("key");
        var drop = function (row) { return inDiv(row[ti]) && (name === RQ_SHEET_ || !/~MOCK$/i.test(String(row[ki] || ""))); };
        var keep = v.slice(1).filter(function (row) { return !drop(row); }), last = sh.getLastRow();
        if (keep.length) sh.getRange(2, 1, keep.length, h.length).setValues(keep);
        if (last - 1 > keep.length) sh.getRange(keep.length + 2, 1, last - 1 - keep.length, h.length).clearContent();
      });
      clearTableMemo_();
    }
    var text = JSON.stringify(report, null, 1);
    Logger.log(text);
    return report;
  });
}
