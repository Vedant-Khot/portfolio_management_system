/**
 * ============================================================================
 * ProjectGate AI — Database.gs
 * Google Sheets Master Relational DB & Google Drive Evidence Vault
 * Department of CSE(AI) - KLE Technological University, Hubballi
 * ============================================================================
 */

var CONFIG = {
  INSTITUTION_NAME: "KLE Technological University",
  DEPARTMENT_NAME: "Department of CSE(AI)",
  DEPARTMENT_CODE: "CS(AI)",
  ACADEMIC_YEAR: "2026–27",
  HOD_NAME: "Dr. Narayan D G",
  HOD_EMAIL: "hod.cseai@kletech.ac.in",
  DRIVE_ROOT_FOLDER: "ProjectGate_CSE_AI_Evidence_Vault",
  GEMINI_MODEL: "gemini-3.8-flash",
  MAX_BASE64_UPLOAD_BYTES: 15 * 1024 * 1024, // 15MB safe threshold for Apps Script
  /** Published ProjectGate_Master_Database (user cohort data) */
  DEFAULT_MASTER_SHEET_ID: "1LXgIweDzgl-LWgmY70vYtnJN3PL55dOl4Tsl1egx2AU"
};

function parseSpreadsheetIdFromInput_(input) {
  var raw = String(input || "").trim();
  if (!raw) return "";
  var m = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m && m[1]) return m[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(raw)) return raw;
  return "";
}

function getMasterDbCounts_() {
  var teams = batchReadTable_("Teams");
  var members = batchReadTable_("TeamMembers");
  var faculty = batchReadTable_("Faculty");
  var students = batchReadTable_("Students");
  return {
    teams: teams.length,
    projects: teams.length,
    students: students.length > 0 ? students.length : members.length,
    faculty: faculty.length
  };
}

var SCHEMAS = {
  Students: [
    "student_id", "usn", "full_name", "email",
    "department", "semester", "academic_year", "status", "created_at"
  ],
  Teams: [
    "team_id", "project_title", "theme_no", "theme_name",
    "department", "faculty_id", "faculty_name", "faculty_email",
    "status", "gate_status", "academic_year", "created_at"
  ],
  TeamMembers: [
    "membership_id", "team_id", "usn", "full_name", "role", "email"
  ],
  Faculty: [
    "faculty_id", "full_name", "email", "department", "designation"
  ],
  StageSubmissions: [
    "submission_id", "team_id", "stage_number", "status",
    "fields_json", "created_by_email", "updated_at"
  ],
  Reviews: [
    "review_id", "team_id", "stage_number", "score",
    "rubric_scores_json", "feedback", "reviewer_email", "reviewed_at"
  ],
  Documents: [
    "document_id", "team_id", "stage_number", "document_type",
    "file_name", "drive_file_id", "drive_url", "external_url",
    "caption", "uploaded_by_email", "uploaded_at"
  ],
  Discussions: [
    "message_id", "team_id", "sender_email", "sender_name",
    "sender_role", "message", "timestamp"
  ],
  Users: [
    "user_id", "login_id", "role", "member_role", "display_name",
    "usn", "faculty_id", "team_id", "password_hash", "password_salt",
    "must_change_password", "status", "last_login_at", "created_at",
    "session_version"
  ],
  DepartmentSettings: [
    "setting_key", "setting_value", "updated_at"
  ],
  AuthAudit: [
    "audit_id", "user_id", "action", "detail", "timestamp"
  ],
  TestSessions: [
    "sessionId", "userId", "userName", "teamId", "persona", "stage", "type",
    "status", "docHash", "totalQuestions", "currentIndex", "totalScore",
    "maxScore", "overallFeedback", "createdAt", "completedAt"
  ],
  TestQuestions: [
    "questionId", "sessionId", "idx", "type", "questionText", "optionsJson",
    "correctIndex", "rationale", "defenseTip", "expectedPointsJson", "maxMarks",
    "sourceRef", "difficulty"
  ],
  TestAttempts: [
    "attemptId", "sessionId", "questionId", "userId", "answerText",
    "selectedIndex", "status", "score", "evalJson", "submittedAt", "evaluatedAt"
  ],
  StageDocs: [
    "stage", "docId", "title", "type", "updatedAt"
  ],
  QuestionBanks: [
    "bankId", "questionId", "teamId", "stage", "persona", "type",
    "difficulty", "questionText", "optionsJson", "correctIndex", "explanation",
    "expectedAnswer", "rubricConceptsJson", "assessmentObjective", "sourceRef",
    "artifactHash", "createdAt"
  ],
  StudentAllocations: [
    "allocationId", "bankId", "teamId", "studentUsn", "studentName",
    "stage", "persona", "assignedMcqIds", "assignedDescIds", "mcqScore",
    "descScore", "totalScore", "status", "allocatedAt", "completedAt"
  ],
  StudentQuestionAttempts: [
    "attemptId", "allocationId", "questionId", "studentUsn", "type",
    "attemptNumber", "responseAnswer", "isCorrect", "scoreAwarded",
    "conceptMatchesJson", "progressiveHint", "submittedAt"
  ],
  FacultyScoreOverrides: [
    "overrideId", "attemptId", "studentUsn", "questionId", "originalScore",
    "newScore", "facultyEmail", "reason", "timestamp"
  ]
};

/**
 * Concurrency guard using Apps Script LockService
 */
var LOCK_DEPTH_ = 0;

function withLock_(callback, timeoutMs) {
  // Re-entrant within one execution: nested calls reuse the held lock.
  if (LOCK_DEPTH_ > 0) {
    LOCK_DEPTH_++;
    try { return callback(); } finally { LOCK_DEPTH_--; }
  }
  // Data read before the lock may be stale: re-read inside it.
  clearTableMemo_();
  var lock = LockService.getScriptLock();
  var acquired = false;
  try {
    acquired = lock.tryLock(timeoutMs || 30000);
  } catch (e) {
    acquired = false;
  }
  if (!acquired) {
    // Never write unlocked: concurrent appends would overwrite each other.
    throw new Error("Server is busy handling other submissions. Please try again in a few seconds.");
  }
  LOCK_DEPTH_++;
  try {
    return callback();
  } finally {
    LOCK_DEPTH_--;
    // Apps Script holds sheet writes back; without a flush the next lock holder can read the old rows and
    // write by row number into the wrong row (2 Dec: test rows duplicated and overwritten).
    try { SpreadsheetApp.flush(); } catch (fe) {}
    // Writes made inside the lock may bypass the memo helpers: drop it.
    clearTableMemo_();
    try { lock.releaseLock(); } catch (e2) {}
  }
}

/**
 * Get or automatically create the Master Spreadsheet
 */
var SS_MEMO_ = null;

/** Master spreadsheet, opened once per execution (openById is a slow round-trip). */
function getMasterSpreadsheet_(customId) {
  if (customId) {
    SS_MEMO_ = null;
    clearTableMemo_();
    return getMasterSpreadsheetUncached_(customId);
  }
  if (!SS_MEMO_) SS_MEMO_ = getMasterSpreadsheetUncached_();
  return SS_MEMO_;
}

/**
 * Load testing: while Script Property SANDBOX_MASTER_SHEET_ID is set, the sandbox deployment uses that
 * copy of the master sheet, so production data is never touched. No fallback to the real sheet.
 */
function sandboxSheetId_() {
  var id = PropertiesService.getScriptProperties().getProperty("SANDBOX_MASTER_SHEET_ID");
  return id ? String(id).trim() : "";
}

/** Switch this execution to another spreadsheet (the background grader also grades the sandbox copy). */
function useSpreadsheet_(ss) {
  SS_MEMO_ = ss;
  clearTableMemo_();
}

function getMasterSpreadsheetUncached_(customId) {
  var props = PropertiesService.getScriptProperties();
  var parsedCustom = parseSpreadsheetIdFromInput_(customId);
  if (!parsedCustom && sandboxSheetId_() && isSandboxDeployment_()) {
    try {
      return SpreadsheetApp.openById(sandboxSheetId_());
    } catch (e) {
      throw new Error("The sandbox test sheet (SANDBOX_MASTER_SHEET_ID) could not be opened: " + e.message);
    }
  }
  var sheetId = parsedCustom || props.getProperty("MASTER_SHEET_ID");

  if (!sheetId && CONFIG.DEFAULT_MASTER_SHEET_ID) {
    sheetId = CONFIG.DEFAULT_MASTER_SHEET_ID;
  }

  if (sheetId) {
    try {
      var ss = SpreadsheetApp.openById(sheetId);
      if (!props.getProperty("MASTER_SHEET_ID")) {
        props.setProperty("MASTER_SHEET_ID", sheetId);
      }
      return ss;
    } catch (e) {
      Logger.log("Could not open spreadsheet ID " + sheetId + ": " + e.message);
    }
  }

  // Auto-discover existing sheet in Drive or create new
  var files = DriveApp.getFilesByName("ProjectGate_Master_Database");
  if (files.hasNext()) {
    var file = files.next();
    props.setProperty("MASTER_SHEET_ID", file.getId());
    return SpreadsheetApp.open(file);
  }

  var newSS = SpreadsheetApp.create("ProjectGate_Master_Database");
  props.setProperty("MASTER_SHEET_ID", newSS.getId());
  initializeMasterDatabase_(newSS.getId());
  return newSS;
}

/**
 * Initialize all database schema sheets with frozen headers
 */
function initializeMasterDatabase_(spreadsheetId) {
  var ss = spreadsheetId ? SpreadsheetApp.openById(spreadsheetId) : getMasterSpreadsheet_();
  if (!ss) return false;

  var schemaKeys = Object.keys(SCHEMAS);
  for (var i = 0; i < schemaKeys.length; i++) {
    var sheetName = schemaKeys[i];
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    
    // Check if headers need creation
    if (sheet.getLastRow() === 0) {
      var headers = SCHEMAS[sheetName];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setBackground("#0c1938")
        .setFontColor("#ffffff")
        .setFontWeight("bold");
      sheet.setFrozenRows(1);
    }
  }

  // Remove default "Sheet1" if present
  var defaultSheet = ss.getSheetByName("Sheet1");
  if (defaultSheet && ss.getSheets().length > 1) {
    try { ss.deleteSheet(defaultSheet); } catch (e) {}
  }

  return true;
}

/**
 * Read an entire table into an array of objects using batch memory operations
 */
/**
 * Per-execution table memo. Each table is read at most once per request; the memo is
 * dropped whenever the script lock is acquired or released, so code inside a lock
 * always sees fresh data, and lock-protected writes keep it in sync.
 */
var TABLE_MEMO_ = {};

function clearTableMemo_() {
  TABLE_MEMO_ = {};
}

function invalidateTable_(tableName) {
  delete TABLE_MEMO_[tableName];
  Object.keys(TABLE_MEMO_).forEach(function (k) { if (k.indexOf(tableName + "_S") === 0) delete TABLE_MEMO_[k]; }); // its stage tabs
}

/** { sheet, values } for a table (values includes the header row), or null if missing. */
/**
 * Tables written only through appendRowsBatch_ / updateRow_ (which keep the memo in sync).
 * Inside a lock, every other table is re-read fresh, because legacy code writes to those
 * sheets directly and may read them back in the same locked step.
 */
var LOCK_MEMO_TABLES_ = {
  StudentAllocations: true,
  StudentQuestionAttempts: true,
  QuestionBanks: true,
  FacultyScoreOverrides: true
};

function readTableValues_(tableName) {
  var useMemo = LOCK_DEPTH_ === 0 || LOCK_MEMO_TABLES_[String(tableName).replace(/_S\d+$/, "")] === true;
  if (useMemo && TABLE_MEMO_[tableName]) return TABLE_MEMO_[tableName];
  var ss = getMasterSpreadsheet_();
  if (!ss) return null;
  var sheet = ss.getSheetByName(tableName);
  if (!sheet) return null;
  var lastRow = sheet.getLastRow();
  var values = lastRow === 0 ? [] : sheet.getDataRange().getValues();
  var entry = { sheet: sheet, values: values };
  if (useMemo) TABLE_MEMO_[tableName] = entry;
  return entry;
}

function batchReadTable_(tableName) {
  var table = readTableValues_(tableName);
  if (!table || table.values.length < 2) return [];

  var data = table.values;
  var headers = data[0];
  var rows = [];

  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = row[j];
    }
    rows.push(obj);
  }
  return rows;
}

/**
 * Append a row under script lock
 */
/**
 * Normalize project id / team id to canonical team_id from cohort seed
 */
var TEAM_ID_INDEX_MEMO_ = null;

function resolveTeamId_(identifier) {
  var id = String(identifier || "").trim();
  if (!id) return "";
  if (!TEAM_ID_INDEX_MEMO_) {
    try {
      var cachedIndex = CacheService.getScriptCache().get(TEAM_INDEX_CACHE_KEY_);
      if (cachedIndex) TEAM_ID_INDEX_MEMO_ = JSON.parse(cachedIndex);
    } catch (ce) {}
  }
  if (!TEAM_ID_INDEX_MEMO_) {
    // Built at most once per 10 minutes; previously every call re-read two sheets.
    var index = {};
    var all = typeof getCohortProjects_ === "function" ? getCohortProjects_() : getPreseededProjects_();
    for (var i = 0; i < all.length; i++) {
      var p = all[i];
      var canonical = String((p.team && p.team.team_id) || p.owner_id || "");
      if (!canonical) continue;
      index[String(p.project_id || p.id || "").toUpperCase()] = canonical;
      index[canonical.toUpperCase()] = canonical;
      index["KEY:" + teamKey_(canonical)] = canonical;
    }
    TEAM_ID_INDEX_MEMO_ = index;
    try { CacheService.getScriptCache().put(TEAM_INDEX_CACHE_KEY_, JSON.stringify(index), 600); } catch (pe) {}
  }
  var upper = id.toUpperCase();
  return TEAM_ID_INDEX_MEMO_[upper] || TEAM_ID_INDEX_MEMO_["KEY:" + teamKey_(id)] || id;
}

var TEAM_INDEX_CACHE_KEY_ = "pg_team_index_v1";

function invalidateTeamCaches_() {
  TEAM_ID_INDEX_MEMO_ = null;
  try { CacheService.getScriptCache().remove(TEAM_INDEX_CACHE_KEY_); } catch (e) {}
  TEAM_FACULTY_MEMO_ = null;
}

function parseSheetIsoTime_(value) {
  if (!value) return 0;
  if (Object.prototype.toString.call(value) === "[object Date]") {
    return value.getTime();
  }
  var t = Date.parse(String(value));
  return isNaN(t) ? 0 : t;
}

function isImageDocument_(row) {
  var type = String(row.document_type || "").toUpperCase();
  var name = String(row.file_name || "").toLowerCase();
  if (type.indexOf("IMAGE") !== -1) return true;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(name);
}

/**
 * Map a Documents sheet row to the client evidence card shape
 */
function mapDocumentRowToClient_(row) {
  var driveId = String(row.drive_file_id || "").trim();
  var externalUrl = String(row.external_url || "").trim();
  var embed = String(row.drive_url || "").trim();
  var thumb = "";
  if (driveId) {
    embed = "https://drive.google.com/file/d/" + driveId + "/view";
    if (isImageDocument_(row)) {
      thumb = "https://drive.google.com/thumbnail?id=" + driveId + "&sz=w1600";
    }
  } else if (externalUrl) {
    embed = externalUrl;
  }
  return {
    document_id: row.document_id,
    file_name: row.file_name || "Evidence",
    document_type: row.document_type || "Document",
    caption: row.caption || "",
    stage: row.stage_number,
    stage_number: row.stage_number,
    drive_url: row.drive_url || embed,
    embed_url: embed,
    external_url: externalUrl,
    thumbnail_url: thumb,
    uploaded_at: row.uploaded_at
  };
}

/**
 * List evidence documents for a team from the Master Spreadsheet
 */
/**
 * Documents rows read by column POSITION in the canonical order. Every writer (upload, link) appends
 * in this order, but the live sheet still has an older 8-name header row (project_id, uploaded_by, ...),
 * so reading by header name found no team, stage or caption.
 */
var DOCUMENT_COLUMNS_ = ["document_id", "team_id", "stage_number", "document_type", "file_name", "drive_file_id",
  "drive_url", "external_url", "caption", "uploaded_by_email", "uploaded_at"];
function documentRows_() {
  var t = readTableValues_("Documents");
  if (!t || t.values.length < 2) return [];
  return t.values.slice(1).map(function (row) {
    var o = {};
    DOCUMENT_COLUMNS_.forEach(function (c, i) { o[c] = row[i] === undefined ? "" : row[i]; });
    return o;
  });
}

function getDocumentsForTeam_(teamId) {
  var tid = String(resolveTeamId_(teamId)).toUpperCase();
  var rows = documentRows_();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].team_id || "").toUpperCase() === tid) {
      out.push(mapDocumentRowToClient_(rows[i]));
    }
  }
  return out;
}

/**
 * Share uploaded Drive file for portfolio viewers (anyone with link can view)
 */
function applyEvidenceFileSharing_(file) {
  if (!file) return;
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    try {
      file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e2) {
      try {
        file.setSharing(DriveApp.Access.ANYONE, DriveApp.Permission.VIEW);
      } catch (e3) {
        Logger.log("Drive file sharing skipped: " + e3.message);
      }
    }
  }
}

function makeFolderPubliclyViewable_(folder) {
  if (!folder) return;
  try {
    folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e) {
    try {
      folder.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e2) {
      try {
        folder.setSharing(DriveApp.Access.ANYONE, DriveApp.Permission.VIEW);
      } catch (e3) {
        Logger.log("Folder sharing skipped: " + e3.message);
      }
    }
  }
}

function makeAllEvidenceVaultFilesPublic_() {
  try {
    var vault = getEvidenceVaultFolder_();
    makeFolderPubliclyViewable_(vault);
    var subfolders = vault.getFolders();
    while (subfolders.hasNext()) {
      var tf = subfolders.next();
      makeFolderPubliclyViewable_(tf);
      var files = tf.getFiles();
      while (files.hasNext()) {
        var f = files.next();
        applyEvidenceFileSharing_(f);
      }
    }
  } catch (e) {
    Logger.log("makeAllEvidenceVaultFilesPublic_ skipped: " + e.message);
  }
}

/**
 * Get or create Google Drive Evidence Vault folder
 */
function autoShareTeamFolderWithMembers_(teamFolder, teamId) {
  if (!teamFolder || !teamId) return;
  var emails = [];

  // 1. Resolve student emails from TeamMembers sheet
  try {
    var ss = getMasterSpreadsheet_();
    if (ss) {
      var tmSheet = ss.getSheetByName("TeamMembers");
      if (tmSheet && tmSheet.getLastRow() > 1) {
        var tmData = tmSheet.getDataRange().getValues();
        for (var i = 1; i < tmData.length; i++) {
          if (isSameTeamId_(tmData[i][0], teamId)) {
            var usn = String(tmData[i][1] || "").trim();
            var email = String(tmData[i][4] || "").trim();
            if (email && email.indexOf("@") !== -1) {
              emails.push(email.toLowerCase());
            } else if (usn) {
              emails.push((usn + "@kletech.ac.in").toLowerCase());
            }
          }
        }
      }
    }
  } catch (e) {
    Logger.log("Resolve team members sheet: " + e.message);
  }

  // 2. Resolve guide email from Teams sheet
  try {
    if (ss) {
      var tSheet = ss.getSheetByName("Teams");
      if (tSheet && tSheet.getLastRow() > 1) {
        var tData = tSheet.getDataRange().getValues();
        for (var j = 1; j < tData.length; j++) {
          if (isSameTeamId_(tData[j][0], teamId)) {
            var facId = String(tData[j][5] || "").trim();
            var fSheet = ss.getSheetByName("Faculty");
            if (fSheet && fSheet.getLastRow() > 1) {
              var fData = fSheet.getDataRange().getValues();
              for (var k = 1; k < fData.length; k++) {
                if (String(fData[k][0]).toUpperCase() === facId.toUpperCase()) {
                  var fEmail = String(fData[k][2] || "").trim();
                  if (fEmail && fEmail.indexOf("@") !== -1) {
                    emails.push(fEmail.toLowerCase());
                  }
                  break;
                }
              }
            }
            break;
          }
        }
      }
    }
  } catch (e) {
    Logger.log("Resolve guide email: " + e.message);
  }

  // 3. Fallback: Cohort seed matching for student USNs and guide
  try {
    if (typeof getCohortProjects_ === "function") {
      var projs = getCohortProjects_();
      for (var p = 0; p < projs.length; p++) {
        var pTeam = (projs[p].team && projs[p].team.team_id) || projs[p].owner_id || "";
        if (isSameTeamId_(pTeam, teamId)) {
          (projs[p].members || []).forEach(function(m) {
            if (m.usn) emails.push((String(m.usn).trim() + "@kletech.ac.in").toLowerCase());
            if (m.email) emails.push(String(m.email).trim().toLowerCase());
          });
          if (projs[p].faculty && projs[p].faculty.email) {
            emails.push(String(projs[p].faculty.email).trim().toLowerCase());
          }
          break;
        }
      }
    }
  } catch (e) {}

  // 4. Add each email as editor
  var uniqueEmails = [];
  emails.forEach(function(em) {
    em = em.trim().toLowerCase();
    if (em && em.indexOf("@") !== -1 && uniqueEmails.indexOf(em) === -1) {
      uniqueEmails.push(em);
    }
  });

  for (var u = 0; u < uniqueEmails.length; u++) {
    try {
      teamFolder.addEditor(uniqueEmails[u]);
    } catch (shareErr) {
      Logger.log("Could not share team folder with " + uniqueEmails[u] + ": " + shareErr.message);
    }
  }
}

function getEvidenceVaultFolder_() {
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty("EVIDENCE_FOLDER_ID");
  if (folderId) {
    try {
      var folder = DriveApp.getFolderById(folderId);
      // Validate write access by checking folder name
      folder.getName();
      return folder;
    } catch (e) {
      Logger.log("Cached EVIDENCE_FOLDER_ID invalid or inaccessible: " + e.message);
      try { props.deleteProperty("EVIDENCE_FOLDER_ID"); } catch (delErr) {}
    }
  }

  try {
    var folders = DriveApp.getFoldersByName(CONFIG.DRIVE_ROOT_FOLDER);
    if (folders.hasNext()) {
      var existingFolder = folders.next();
      props.setProperty("EVIDENCE_FOLDER_ID", existingFolder.getId());
      return existingFolder;
    }
  } catch (searchErr) {
    Logger.log("Search for root evidence folder failed: " + searchErr.message);
  }

  try {
    var newFolder = DriveApp.createFolder(CONFIG.DRIVE_ROOT_FOLDER);
    props.setProperty("EVIDENCE_FOLDER_ID", newFolder.getId());
    makeFolderPubliclyViewable_(newFolder);
    return newFolder;
  } catch (createErr) {
    Logger.log("Create root evidence folder failed, falling back to Drive root: " + createErr.message);
    try {
      return DriveApp.getRootFolder();
    } catch (rootErr) {
      throw new Error("Google Drive access denied. Please open Google Apps Script and authorize DriveApp permissions.");
    }
  }
}

function getOrCreateTeamFolder_(teamId) {
  var vault = getEvidenceVaultFolder_();
  var cleanTeamId = resolveTeamId_(teamId);
  var teamFolderName = "Team_" + cleanTeamId;
  var teamFolder;
  var isNew = false;

  try {
    var subfolders = vault.getFoldersByName(teamFolderName);
    if (subfolders.hasNext()) {
      teamFolder = subfolders.next();
    } else {
      teamFolder = vault.createFolder(teamFolderName);
      isNew = true;
    }
  } catch (folderErr) {
    Logger.log("Could not get or create subfolder in vault: " + folderErr.message);
    teamFolder = vault; // fallback directly to vault folder
  }

  // Only run Drive sharing on new folder creation to keep uploads instant (< 1s)
  if (isNew && teamFolder !== vault) {
    try {
      autoShareTeamFolderWithMembers_(teamFolder, cleanTeamId);
    } catch (e) {}
    try {
      teamFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e) {}
  }

  try {
    makeFolderPubliclyViewable_(teamFolder);
  } catch (e) {}
  return teamFolder;
}

/**
 * Upload a document or image to Google Drive and log in Documents table
 */
function uploadDocumentFile_(payload, userEmail) {
  var base64 = payload.base64;
  var fileName = payload.file_name || "evidence_file";
  var mimeType = payload.mime_type || "application/octet-stream";
  var teamId = resolveTeamId_(payload.team_id || payload.project_id || payload.teamId || "03");
  var stageNum = Number(payload.stage || payload.stage_number || 0);
  var caption = payload.caption || "";
  var docType = payload.document_type || "Diagram / Document";

  if (!base64) {
    throw new Error("No file content provided.");
  }

  // Guard against exceeding Apps Script payload memory
  if (base64.length > (CONFIG.MAX_BASE64_UPLOAD_BYTES * 1.37)) {
    throw new Error("File exceeds the safe upload size of 15 MB. Please use an external Google Drive link or video URL instead.");
  }

  // 1. Perform Drive operations outside lock so upload never encounters concurrency contention
  var teamFolder = getOrCreateTeamFolder_(teamId);
  var decoded = Utilities.base64Decode(base64);
  var blob = Utilities.newBlob(decoded, mimeType, fileName);
  var file;
  try {
    file = teamFolder.createFile(blob);
  } catch (createErr) {
    Logger.log("teamFolder.createFile failed, attempting DriveApp root folder fallback: " + createErr.message);
    try {
      file = DriveApp.createFile(blob);
    } catch (rootCreateErr) {
      throw new Error("Drive access denied when saving file: " + rootCreateErr.message + ". Please authorize Google Drive permissions in Apps Script.");
    }
  }

  try {
    file.setDescription("Uploaded for Stage " + stageNum + " by " + userEmail);
  } catch (e) {}
  applyEvidenceFileSharing_(file);

  var fileId = file.getId();
  var thumb = "";
  if (/^image\//i.test(mimeType) || /^IMAGE/i.test(String(docType))) {
    thumb = "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w400";
  }
  var docId = Utilities.getUuid();

  // 2. Append row to Documents sheet AND patch StageSubmissions fields_json
  withLock_(function () {
    var ss = getMasterSpreadsheet_();
    if (!ss) return;

    // 2a. Log in Documents sheet
    var docsSheet = ss.getSheetByName("Documents") || ss.insertSheet("Documents");
    docsSheet.appendRow([
      docId,
      teamId,
      stageNum,
      docType,
      fileName,
      file.getId(),
      file.getUrl(),
      "", // external_url
      caption,
      userEmail,
      new Date().toISOString()
    ]);

    // 2b. Auto-patch the StageSubmissions fields_json so the diagram URL is
    //     immediately visible to ALL teammates without requiring a manual "Save".
    //     The caption is the field key (e.g. "workflowDiagram", "useCaseImage").
    var fieldKey = String(caption || "").trim();
    if (!fieldKey) return; // only patch when we know which field to update

    var thumbUrl = thumb || ("https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1600");
    var subSheet = ss.getSheetByName("StageSubmissions") || ss.insertSheet("StageSubmissions");

    // Find the latest StageSubmissions row for this team + stage
    var latestRowIndex = -1;
    var latestTime = 0;
    var latestFields = {};
    var latestStatus = "Draft";
    if (subSheet.getLastRow() > 1) {
      var subData = subSheet.getDataRange().getValues();
      for (var si = 1; si < subData.length; si++) {
        var sRow = subData[si];
        var rowTeam = String(sRow[1] || "").toUpperCase();
        var rowStage = Number(sRow[2]);
        var cleanTeam = teamId.replace(/^(PROJ|TEAM)[-_]?/i, "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
        var cleanRow  = rowTeam.replace(/^(PROJ|TEAM)[-_]?/i, "").replace(/[^a-zA-Z0-9]/g, "");
        if ((cleanRow === cleanTeam || cleanRow.indexOf(cleanTeam) !== -1 || cleanTeam.indexOf(cleanRow) !== -1) &&
            rowStage === stageNum) {
          var t = Date.parse(String(sRow[6] || "")) || 0;
          if (t >= latestTime) {
            latestTime = t;
            latestRowIndex = si + 1; // 1-based sheet row
            latestStatus = String(sRow[3] || "Draft");
            try { latestFields = JSON.parse(sRow[4] || "{}"); } catch(pe) { latestFields = {}; }
          }
        }
      }
    }

    // Merge new URL into existing fields
    latestFields[fieldKey] = thumbUrl;

    if (latestRowIndex > 0) {
      // Update the fields_json cell of the existing latest row in-place
      subSheet.getRange(latestRowIndex, 5).setValue(JSON.stringify(latestFields));
      subSheet.getRange(latestRowIndex, 7).setValue(new Date().toISOString()); // update timestamp
      invalidateStageSubs_(teamId);
    } else {
      // No submission yet — create a new Draft row seeding the diagram URL
      var newSubId = Utilities.getUuid();
      subSheet.appendRow([
        newSubId,
        teamId,
        stageNum,
        "Draft",
        JSON.stringify(latestFields),
        userEmail,
        new Date().toISOString()
      ]);
      invalidateStageSubs_(teamId);
    }
  }, 10000);

  return {
    success: true,
    message: "File uploaded to Google Drive.",
    document_id: docId,
    file_id: fileId,
    drive_url: "https://drive.google.com/file/d/" + fileId + "/view",
    thumbnail_url: thumb,
    file_name: fileName,
    caption: caption
  };
}

/**
 * Remove document metadata from Sheets and trash Drive file when present
 */
function deleteDocumentFile_(payload, userEmail) {
  var docId = String(payload.document_id || "").trim();
  if (!docId) {
    throw new Error("document_id is required.");
  }
  var teamId = resolveTeamId_(payload.team_id || payload.project_id || payload.teamId || "");

  return withLock_(function () {
    var ss = getMasterSpreadsheet_();
    if (!ss) throw new Error("Master database unavailable.");
    var sheet = ss.getSheetByName("Documents");
    if (!sheet || sheet.getLastRow() < 2) {
      throw new Error("Document not found.");
    }
    var data = sheet.getDataRange().getValues();
    var rowIndex = -1;
    var driveFileId = "";
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0]) === docId) {
        if (teamId && String(data[i][1]).toUpperCase() !== String(teamId).toUpperCase()) {
          throw new Error("403 Forbidden: Document does not belong to this team.");
        }
        rowIndex = i + 1;
        driveFileId = String(data[i][5] || "");
        break;
      }
    }
    if (rowIndex < 0) {
      throw new Error("Document not found.");
    }
    if (driveFileId) {
      try {
        DriveApp.getFileById(driveFileId).setTrashed(true);
      } catch (de) {
        Logger.log("Drive trash skipped: " + de.message);
      }
    }
    sheet.deleteRow(rowIndex);
    return {
      success: true,
      message: "Document removed from evidence library.",
      document_id: docId
    };
  });
}

/**
 * Add an external hosted link (Drive, YouTube, Loom, GitHub) to Documents table
 */
function addEvidenceLink_(payload, userEmail) {
  var teamId = resolveTeamId_(payload.team_id || payload.project_id || payload.teamId || "03");
  var stageNum = Number(payload.stage || payload.stage_number || 0);
  var externalUrl = String(payload.external_url || payload.url || "").trim();
  var fileName = payload.file_name || payload.title || "External Evidence Link";
  var caption = payload.caption || "";
  var docType = payload.document_type || "External Link / Video";

  if (!externalUrl) {
    throw new Error("A valid URL is required.");
  }

  return withLock_(function () {
    var docId = Utilities.getUuid();
    var ss = getMasterSpreadsheet_();
    if (ss) {
      var sheet = ss.getSheetByName("Documents") || ss.insertSheet("Documents");
      sheet.appendRow([
        docId,
        teamId,
        stageNum,
        docType,
        fileName,
        "", // drive_file_id
        "", // drive_url
        externalUrl,
        caption,
        userEmail,
        new Date().toISOString()
      ]);
    }
    return {
      success: true,
      message: "Evidence link saved.",
      document_id: docId,
      external_url: externalUrl,
      caption: caption
    };
  });
}

/**
 * Check whether a team ID already exists in Google Sheets or preseeded cohort
 */
function checkTeamExists_(teamId) {
  if (!teamId) return false;
  var target = String(teamId).trim().toUpperCase();
  var ss = null;
  try { ss = getMasterSpreadsheet_(); } catch (e) {}

  if (ss) {
    var tSheet = ss.getSheetByName("Teams");
    if (tSheet && tSheet.getLastRow() > 1) {
      var vals = tSheet.getRange(2, 1, tSheet.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < vals.length; i++) {
        if (String(vals[i][0]).trim().toUpperCase() === target) {
          return true;
        }
      }
    }
  }

  // Also check preseeded cohort projects
  var seed = typeof getPreseededProjects_ === "function" ? getPreseededProjects_() : [];
  for (var s = 0; s < seed.length; s++) {
    var sp = seed[s];
    var sId = String((sp.team && sp.team.team_id) || sp.owner_id || sp.id || "").trim().toUpperCase();
    if (sId === target) return true;
  }
  return false;
}

/**
 * Register a new project and initialize Stage 0, rejecting duplicate teams
 */
function registerNewProject_(payload, callerEmail) {
  var rawTeamId = String(payload.team_id || payload.teamId || "").trim();
  if (!rawTeamId) {
    throw new Error("Validation Error: Team ID is required.");
  }
  var cleanTeamId = rawTeamId.toUpperCase();

  if (checkTeamExists_(cleanTeamId)) {
    throw new Error("Validation Error: Team '" + cleanTeamId + "' already exists in the cohort roster. Duplicate team creation is strictly prohibited.");
  }

  var title = String(payload.project_title || "Untitled Mini-Project").trim();
  var themeNo = Number(payload.theme_no || 1);
  var themeName = payload.theme_name || "Data Storage and Retrieval Systems";

  return withLock_(function () {
    var ss = getMasterSpreadsheet_();
    var now = new Date().toISOString();
    var projId = "PROJ-" + cleanTeamId.replace(/[^A-Z0-9]/gi, "");

    if (ss) {
      var tSheet = ss.getSheetByName("Teams") || ss.insertSheet("Teams");
      tSheet.appendRow([
        cleanTeamId,
        title,
        themeNo,
        themeName,
        CONFIG.DEPARTMENT_NAME,
        payload.faculty_id || "FAC-01",
        payload.faculty_name || "Dr. Narayan D G",
        payload.faculty_email || "hod.cseai@kletech.ac.in",
        "Active",
        "Stage 0 (Draft)",
        CONFIG.ACADEMIC_YEAR,
        now
      ]);

      var subSheet = ss.getSheetByName("StageSubmissions") || ss.insertSheet("StageSubmissions");
      var initialFields = {
        abstractTitle: title,
        problem: payload.problem_statement || "",
        scope: payload.abstract || "",
        technologies: payload.technologies || ""
      };
      subSheet.appendRow([
        Utilities.getUuid(),
        cleanTeamId,
        0,
        "Draft",
        JSON.stringify(initialFields),
        callerEmail,
        now
      ]);
      invalidateStageSubs_(cleanTeamId);
    }

    return {
      success: true,
      message: "Team " + cleanTeamId + " registered successfully and initialized to Stage 0.",
      project_id: projId,
      team_id: cleanTeamId
    };
  });
}

/**
 * Post a team-faculty discussion message
 */
function postDiscussionMessage_(payload, userEmail, userName, userRole) {
  var teamId = String(payload.team_id || payload.project_id || "03").trim();
  var message = String(payload.message || "").trim();
  if (!message) throw new Error("Message cannot be empty.");

  return withLock_(function () {
    var msgId = Utilities.getUuid();
    var ss = getMasterSpreadsheet_();
    if (ss) {
      var sheet = ss.getSheetByName("Discussions") || ss.insertSheet("Discussions");
      sheet.appendRow([
        msgId,
        teamId,
        userEmail,
        userName || userEmail.split("@")[0],
        userRole || "Student",
        message,
        new Date().toISOString()
      ]);
    }
    return {
      success: true,
      message_id: msgId,
      timestamp: new Date().toISOString()
    };
  });
}

/**
 * Gemini keys live in the ApiKeys tab of the master database (owner's decision, Dec 2026: anyone who can
 * open the spreadsheet sees them). One row per key and owner: key, teamId, ownerId (student USN, blank for
 * team/server keys), addedBy, addedAt. teamId SERVER holds the server-wide key.
 */
var API_KEYS_SHEET_ = "ApiKeys";
var SERVER_KEY_TEAM_ = "SERVER";

/** Usable rows of the ApiKeys tab, newest first (rows Google rejected, invalidAt set, are left out). */
function apiKeyRows_() {
  return getSheetRows_(API_KEYS_SHEET_).filter(function (r) { return !hasCellValue_(r.invalidAt); }).map(function (r) {
    return { key: String(r.key || "").trim(), teamId: String(r.teamId || "").trim().toUpperCase(), ownerId: String(r.ownerId || "").trim().toUpperCase() };
  }).filter(function (r) { return isValidGeminiKey_(r.key); }).reverse();
}

/** Every row holding this key gets invalidAt / invalidReason: it is no longer used anywhere. */
function markGeminiKeyInvalid_(key, reason) {
  withLock_(function () {
    var table = readTableValues_(API_KEYS_SHEET_);
    if (!table || table.values.length < 2) return;
    if (table.values[0].indexOf("invalidAt") === -1) { // tab made before these columns existed
      ensureExaminationTables_(true);
      table = readTableValues_(API_KEYS_SHEET_);
    }
    var h = table.values[0], kc = h.indexOf("key"), ic = h.indexOf("invalidAt"), rc = h.indexOf("invalidReason");
    var now = new Date().toISOString();
    for (var i = 1; i < table.values.length; i++) {
      if (String(table.values[i][kc]).trim() !== key || hasCellValue_(table.values[i][ic])) continue;
      table.sheet.getRange(i + 1, ic + 1).setValue(now);
      table.sheet.getRange(i + 1, rc + 1).setValue(String(reason || "").slice(0, 200));
    }
  });
  invalidateTable_(API_KEYS_SHEET_);
}

/**
 * Before a test: does this student's saved key still work? Google's "list models" call (no generation
 * quota). Only a clear rejection (400 invalid key, 401, 403: deleted, expired or restricted) marks the key
 * not working; 429 / 5xx / no answer mean Gemini is busy, and the key is kept.
 * Returns { hasKey, ok, reason }.
 */
function checkStudentGeminiKey_(usn) {
  var key = studentGeminiKey_(usn);
  if (!key) return { success: true, hasKey: false, ok: false, reason: "" };
  var res;
  try {
    res = UrlFetchApp.fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=" + encodeURIComponent(key), { muteHttpExceptions: true });
  } catch (e) {
    return { success: true, hasKey: true, ok: true, busy: true, reason: "" };
  }
  var code = res.getResponseCode(), text = res.getContentText() || "";
  var rejected = code === 401 || code === 403 ||
    (code === 400 && /API_KEY_INVALID|API key not valid|API key expired|INVALID_ARGUMENT.*key/i.test(text));
  if (!rejected) return { success: true, hasKey: true, ok: true, busy: code !== 200, reason: "" };
  var reason = geminiErrorSummary_(code, text);
  markGeminiKeyInvalid_(key, reason);
  Logger.log("Gemini key …" + key.slice(-4) + " of " + usn + " not working: " + reason);
  return { success: true, hasKey: true, ok: false, reason: reason };
}

/** The distinct keys of rows matching `test`, newest first. */
function apiKeysWhere_(test) {
  var out = [];
  apiKeyRows_().forEach(function (r) { if (test(r) && out.indexOf(r.key) === -1) out.push(r.key); });
  return out;
}

/** The server-wide key (teamId SERVER), or "". */
function serverGeminiKey_() {
  return apiKeysWhere_(function (r) { return r.teamId === SERVER_KEY_TEAM_; })[0] || "";
}

/** The newest key this student entered, or "". */
function studentGeminiKey_(usn) {
  var id = String(usn || "").trim().toUpperCase();
  return id ? (apiKeysWhere_(function (r) { return r.ownerId === id; })[0] || "") : "";
}

/** Every team's keys (not the server key), in sheet order by team: [{ teamId, key }]. */
function allTeamGeminiKeys_() {
  var seen = {}, out = [];
  apiKeyRows_().slice().reverse().forEach(function (r) {
    if (r.teamId === SERVER_KEY_TEAM_ || seen[r.teamId + "|" + r.key]) return;
    seen[r.teamId + "|" + r.key] = 1;
    out.push({ teamId: r.teamId, key: r.key });
  });
  return out.sort(function (a, b) { return a.teamId < b.teamId ? -1 : a.teamId > b.teamId ? 1 : 0; });
}

/**
 * Save an API key to the team's pool (ApiKeys tab). ownerId: the student who entered it, so their
 * next test finds it without asking again.
 */
/**
 * Owner, from the editor: adds the Gemini keys put in the script property NEW_GEMINI_KEYS, one per line as
 * "key TEAM" (TEAM optional: SERVER), at the bottom of ApiKeys (newest = tried first), then clears the property.
 * Keys never go in the code. Logs only each key's last 4 characters.
 */
function addGeminiKeysFromProperty() {
  assertOwnerContext_();
  var props = PropertiesService.getScriptProperties(), raw = props.getProperty("NEW_GEMINI_KEYS") || "", out = [];
  raw.split(/[\n;]+/).forEach(function (line) {
    var p = line.trim().split(/[\s,]+/), key = p[0] || "";
    if (!key) return;
    var team = String(p[1] || SERVER_KEY_TEAM_).trim().toUpperCase();
    if (!isValidGeminiKey_(key)) { out.push("…" + key.slice(-4) + ": not a Gemini key, skipped"); return; }
    withLock_(function () { appendRow_(API_KEYS_SHEET_, { key: key, teamId: team, ownerId: "", addedBy: "HOD", addedAt: new Date().toISOString() }); });
    out.push("…" + key.slice(-4) + " -> " + team);
  });
  props.deleteProperty("NEW_GEMINI_KEYS");
  invalidateTable_(API_KEYS_SHEET_);
  Logger.log(out.length ? "Added:\n" + out.join("\n") : "NEW_GEMINI_KEYS was empty: nothing added.");
  return out;
}

function saveTeamApiKey_(teamId, key, memberName, ownerId) {
  var cleanTeam = String(teamId || "03").trim().toUpperCase();
  var cleanKey = String(key || "").trim();
  if (!isValidGeminiKey_(cleanKey)) {
    throw new Error("Validation Error: Invalid Gemini API key format.");
  }
  var owner = String(ownerId || "").trim().toUpperCase();
  withLock_(function () {
    var exists = apiKeyRows_().some(function (r) { return r.key === cleanKey && r.teamId === cleanTeam && r.ownerId === owner; });
    if (!exists) {
      appendRow_(API_KEYS_SHEET_, { key: cleanKey, teamId: cleanTeam, ownerId: owner, addedBy: String(memberName || ""), addedAt: new Date().toISOString() });
    }
  });
  var total = getTeamApiKeys_(cleanTeam).keys.length;
  return {
    success: true,
    teamId: cleanTeam,
    totalKeys: total,
    message: "API key registered in Team " + cleanTeam + " fallback pool."
  };
}

/**
 * Retrieve the team's API key pool (newest first)
 */
function getTeamApiKeys_(teamId) {
  var cleanTeam = String(teamId || "03").trim().toUpperCase();
  return {
    success: true,
    teamId: cleanTeam,
    keys: apiKeysWhere_(function (r) { return r.teamId === cleanTeam; })
  };
}

/**
 * Groq keys (backup AI): GroqKeys tab, one row per key and student, like ApiKeys. Each student is asked for one
 * before a test; the backup uses the Groq key of whoever owns the Gemini key that failed.
 */
var GROQ_KEYS_SHEET_ = "GroqKeys";
var GROQ_KEY_COLUMNS_ = ["key", "teamId", "ownerId", "addedBy", "addedAt"];

function isValidGroqKey_(k) { return /^gsk_[A-Za-z0-9]{20,}$/.test(String(k || "").trim()); }

function groqKeyRows_() {
  var ss = getMasterSpreadsheet_();
  if (!ss.getSheetByName(GROQ_KEYS_SHEET_)) return [];
  return (getSheetRows_(GROQ_KEYS_SHEET_) || []).map(function (r) {
    return { key: String(r.key || "").trim(), teamId: String(r.teamId || "").trim().toUpperCase(), ownerId: String(r.ownerId || "").trim().toUpperCase() };
  }).filter(function (r) { return isValidGroqKey_(r.key); }).reverse(); // newest first
}

function studentGroqKey_(usn) {
  var id = String(usn || "").trim().toUpperCase();
  var hit = id && groqKeyRows_().filter(function (r) { return r.ownerId === id; })[0];
  return hit ? hit.key : "";
}

/** Groq key for a failed Gemini key: its owner's, else its team's, else any student's, else Script Property GROQ_API_KEY. */
function groqKeyFor_(geminiKey) {
  var rows = groqKeyRows_();
  var g = String(geminiKey || "").trim();
  var owner = g && apiKeyRows_().filter(function (r) { return r.key === g; })[0];
  var pick = owner && (rows.filter(function (r) { return owner.ownerId && r.ownerId === owner.ownerId; })[0] ||
    rows.filter(function (r) { return r.teamId === owner.teamId; })[0]);
  pick = pick || rows[0];
  return pick ? pick.key : String(PropertiesService.getScriptProperties().getProperty("GROQ_API_KEY") || "").trim();
}

/** Student: save their Groq key after Groq accepts it (list models: no usage quota). */
function saveGroqKey_(caller, payload) {
  var key = String((payload && payload.key) || "").trim();
  if (!isValidGroqKey_(key)) throw new Error("That is not a Groq API key (it starts with gsk_).");
  var code = 0;
  try {
    code = UrlFetchApp.fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: "Bearer " + key }, muteHttpExceptions: true }).getResponseCode();
  } catch (e) {} // Groq unreachable: accept, as with a busy Gemini
  if (code === 401 || code === 403) throw new Error("Groq rejected this key (HTTP " + code + "). Please check it and try again.");
  var ss = getMasterSpreadsheet_();
  var sheet = ss.getSheetByName(GROQ_KEYS_SHEET_) || ss.insertSheet(GROQ_KEYS_SHEET_);
  if (sheet.getLastRow() === 0) { sheet.getRange(1, 1, 1, GROQ_KEY_COLUMNS_.length).setValues([GROQ_KEY_COLUMNS_]); sheet.setFrozenRows(1); invalidateTable_(GROQ_KEYS_SHEET_); }
  var usn = String(caller.usn || "").trim().toUpperCase();
  var team = caller.teamId ? String(resolveTeamId_(caller.teamId)).toUpperCase() : "";
  withLock_(function () {
    var exists = groqKeyRows_().some(function (r) { return r.key === key && r.ownerId === usn; });
    if (!exists) appendRow_(GROQ_KEYS_SHEET_, { key: key, teamId: team, ownerId: usn, addedBy: String(caller.name || ""), addedAt: new Date().toISOString() });
  });
  return { success: true };
}

/**
 * Code runner keys (onlinecompiler.io, 4 runs at once per key): CompilerKeys tab, one key per team, given once by
 * any member before Part B. Runs use the team's key; the Script Property ONLINE_COMPILER_KEY is the backup.
 */
var COMPILER_KEYS_SHEET_ = "CompilerKeys";
var COMPILER_KEY_COLUMNS_ = ["key", "teamId", "addedBy", "addedAt"];

function teamCompilerKey_(teamId) {
  var team = teamId ? String(resolveTeamId_(teamId)).toUpperCase() : "";
  if (!team || !getMasterSpreadsheet_().getSheetByName(COMPILER_KEYS_SHEET_)) return "";
  var hit = (getSheetRows_(COMPILER_KEYS_SHEET_) || []).filter(function (r) {
    return String(r.teamId || "").trim().toUpperCase() === team && String(r.key || "").trim();
  }).pop(); // newest
  return hit ? String(hit.key).trim() : "";
}

/** Student: save the team's onlinecompiler.io key after a tiny test run with it works. */
function saveCompilerKey_(caller, payload) {
  var key = String((payload && payload.key) || "").trim();
  if (!/^[A-Za-z0-9_\-]{16,128}$/.test(key)) throw new Error("That does not look like an onlinecompiler.io API key.");
  var team = caller.teamId ? String(resolveTeamId_(caller.teamId)).toUpperCase() : "";
  if (!team) throw new Error("Your team was not found.");
  var r = runCodeOnline_("python", "print(6*7)", "", key, true);
  if (!r.ok && /\b(401|403|404)\b/.test(r.error)) throw new Error("onlinecompiler.io rejected this key. Please check it and try again.");
  var ss = getMasterSpreadsheet_();
  var sheet = ss.getSheetByName(COMPILER_KEYS_SHEET_) || ss.insertSheet(COMPILER_KEYS_SHEET_);
  if (sheet.getLastRow() === 0) { sheet.getRange(1, 1, 1, COMPILER_KEY_COLUMNS_.length).setValues([COMPILER_KEY_COLUMNS_]); sheet.setFrozenRows(1); invalidateTable_(COMPILER_KEYS_SHEET_); }
  withLock_(function () {
    if (teamCompilerKey_(team) !== key) appendRow_(COMPILER_KEYS_SHEET_, { key: key, teamId: team, addedBy: String(caller.usn || caller.name || ""), addedAt: new Date().toISOString() });
  });
  return { success: true };
}

/** Script Properties that held keys before the ApiKeys tab: { name: [keys] } (unreadable JSON -> null). */
function oldGeminiKeyProperties_() {
  var all = PropertiesService.getScriptProperties().getProperties(), out = {};
  Object.keys(all).forEach(function (name) {
    if (name === "GEMINI_API_KEY") out[name] = [String(all[name] || "").trim()];
    else if (name.indexOf("TEAM_KEYS_") === 0) {
      try { out[name] = JSON.parse(all[name]) || []; } catch (e) { out[name] = null; }
    }
  });
  return out;
}

/**
 * Owner, from the Apps Script editor, once: copy GEMINI_API_KEY and every TEAM_KEYS_* pool from Script
 * Properties into the ApiKeys tab. Safe to run again (copies are skipped). The properties are kept, because
 * sandbox and production share them and an older deployment still reads them: once every deployment runs
 * the ApiKeys code, run removeOldGeminiKeyProperties.
 */
function migrateGeminiKeysToSheet() {
  assertOwnerContext_();
  ensureExaminationTables_(true);
  var all = PropertiesService.getScriptProperties().getProperties();
  var copied = 0, names = [];
  function copy(teamId, key) {
    key = String(key || "").trim();
    if (!isValidGeminiKey_(key)) return;
    var before = apiKeyRows_().length;
    saveTeamApiKey_(teamId, key, "Migrated from Script Properties", "");
    invalidateTable_(API_KEYS_SHEET_);
    if (apiKeyRows_().length > before) copied++;
  }
  if (all.GEMINI_API_KEY) { copy(SERVER_KEY_TEAM_, all.GEMINI_API_KEY); names.push("GEMINI_API_KEY"); }
  Object.keys(all).sort().forEach(function (name) {
    if (name.indexOf("TEAM_KEYS_") !== 0) return;
    var list = [];
    try { list = JSON.parse(all[name]) || []; } catch (e) { Logger.log(name + " is not valid JSON; left in place."); return; }
    // Oldest first, so the newest key ends up newest in the sheet too.
    list.slice().reverse().forEach(function (k) { copy(name.slice(10), k); });
    names.push(name);
  });
  invalidateTable_(API_KEYS_SHEET_);
  var summary = { copied: copied, properties: names.length, keysInSheet: apiKeyRows_().length };
  Logger.log(JSON.stringify(summary));
  return summary;
}

/**
 * Owner, after production and sandbox both run the ApiKeys code: delete GEMINI_API_KEY and TEAM_KEYS_*.
 * Refuses (deletes nothing) while any of their keys is missing from the ApiKeys tab.
 */
function removeOldGeminiKeyProperties() {
  assertOwnerContext_();
  var old = oldGeminiKeyProperties_();
  var inSheet = {};
  apiKeyRows_().forEach(function (r) { inSheet[r.key] = 1; });
  var missing = Object.keys(old).filter(function (name) {
    return old[name] === null || old[name].some(function (k) { return isValidGeminiKey_(k) && !inSheet[String(k).trim()]; });
  });
  if (missing.length) throw new Error("Not deleted: run migrateGeminiKeysToSheet first (not yet in the ApiKeys tab: " + missing.join(", ") + ").");
  var props = PropertiesService.getScriptProperties();
  Object.keys(old).forEach(function (n) { props.deleteProperty(n); });
  Logger.log("Deleted " + Object.keys(old).length + " key properties.");
  return { deleted: Object.keys(old).length };
}

/**
 * Owner-only, run from the editor: how long each tab of the database takes to read in full
 * (every request reads a whole tab before it finds its row). Read-only; slowest first.
 */
function timeSheetReads() {
  assertOwnerContext_();
  var t0 = Date.now(), ss = getMasterSpreadsheet_(), open = Date.now() - t0;
  var out = ss.getSheets().map(function (sh) {
    var t = Date.now(), v = sh.getDataRange().getValues();
    return { tab: sh.getName(), rows: v.length, cols: v[0] ? v[0].length : 0, ms: Date.now() - t };
  }).sort(function (a, b) { return b.ms - a.ms; });
  var text = "Opening the spreadsheet: " + open + " ms\n" + out.map(function (r) {
    return r.tab + ": " + r.ms + " ms (" + r.rows + " rows x " + r.cols + " columns)";
  }).join("\n");
  Logger.log(text);
  return text;
}

// Tabs the app never reads: dated backups and "Copy of …" tabs.
function isBackupTab_(name) { return /_backup_\d{8}/.test(name) || /^Copy of /.test(name); }

/** Owner-only, run from the editor: lists the backup tabs deleteBackupTabs() would remove. Changes nothing. */
function previewDeleteBackupTabs() {
  assertOwnerContext_();
  var names = getMasterSpreadsheet_().getSheets().map(function (s) { return s.getName(); }).filter(isBackupTab_);
  var text = "Would delete " + names.length + " tabs:\n" + names.join("\n");
  Logger.log(text);
  return text;
}

/**
 * Owner-only, run from the editor: makes a full copy of the database in Drive first, then deletes the
 * backup tabs from the live database. The copy keeps everything, so nothing is lost.
 */
function deleteBackupTabs() {
  assertOwnerContext_();
  var ss = getMasterSpreadsheet_();
  var names = ss.getSheets().map(function (s) { return s.getName(); }).filter(isBackupTab_);
  if (!names.length) { Logger.log("No backup tabs to delete."); return "No backup tabs to delete."; }
  var copy = DriveApp.getFileById(ss.getId()).makeCopy(ss.getName() + " - backups " + Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd HHmm"));
  names.forEach(function (n) { var sh = ss.getSheetByName(n); if (sh) ss.deleteSheet(sh); });
  var text = "Copy saved first: " + copy.getUrl() + "\nDeleted " + names.length + " tabs:\n" + names.join("\n");
  Logger.log(text);
  return text;
}
