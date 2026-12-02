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

  var targetTables = [
    "StudentAllocations",
    "StudentQuestionAttempts",
    "QuestionBanks",
    "FacultyScoreOverrides",
    "TestSessions",
    "TestQuestions",
    "TestAttempts"
  ];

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
  var sheet = ss.getSheetByName("QuestionBanks");
  var deleted = 0;
  if (sheet && sheet.getLastRow() > 1) {
    deleted = sheet.getLastRow() - 1;
    sheet.deleteRows(2, deleted);
  }
  return { success: true, table: "QuestionBanks", rowsDeleted: deleted, clearedAt: new Date().toISOString() };
}

function getAssessmentDebugDump_() {
  var ss = getMasterSpreadsheet_();
  var tables = ["StudentAllocations", "StudentQuestionAttempts", "TestSessions", "TestAttempts"];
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
