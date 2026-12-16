/**
 * ============================================================================
 * ProjectGate AI — Portfolio.gs
 * IEEE 1016 Recommended Practice for Software Design Descriptions (SDD)
 * Stage Governance (Stages 0 to 4), Submissions, & Faculty Reviews
 * Department of CSE(AI) - KLE Technological University, Hubballi
 * ============================================================================
 */

/*
 * StageSubmissions keeps every saved version (4+ MB). Reading all of it on every portfolio open made
 * those requests slow or fail under load (pages left empty). The latest rows per team are therefore
 * read once per request and kept in the script cache (cleared on every write to the tab). Inside the
 * lock (a save merging onto the latest version) the sheet is always read fresh.
 */
var STAGE_SUBS_CACHE_SECONDS_ = 600;
function stageSubsCacheKey_(teamId) {
  var ss = getMasterSpreadsheet_();
  var sid = ss && typeof ss.getId === "function" ? String(ss.getId()).slice(0, 12) : "";
  return "pg_lsub_" + sid + "_" + teamKey_(teamId);
}
/** Call after any write to StageSubmissions. */
function invalidateStageSubs_(teamId) {
  invalidateTable_("StageSubmissions");
  try { CacheService.getScriptCache().remove(stageSubsCacheKey_(teamId)); } catch (e) {}
}

function getLatestSubmissionRowsForTeam_(teamId) {
  var out = {};
  var ss = getMasterSpreadsheet_();
  if (!ss) return out;
  var useCache = LOCK_DEPTH_ === 0;
  if (useCache) {
    try {
      var hit = CacheService.getScriptCache().get(stageSubsCacheKey_(teamId));
      if (hit) return JSON.parse(hit);
    } catch (ce) {}
  }
  var table = readTableValues_("StageSubmissions");
  if (!table || table.values.length < 2) return out;

  var subData = table.values;
  for (var s = 1; s < subData.length; s++) {
    var sRow = subData[s];
    if (!isSameTeamId_(sRow[1], teamId)) continue;
    var stNum = String(sRow[2]);
    var rowTime = parseSheetIsoTime_(sRow[6]);
    if (!out[stNum] || rowTime >= out[stNum].time) {
      out[stNum] = { row: sRow, time: rowTime };
    }
  }
  if (useCache) {
    try { // shortcut: a team whose latest rows exceed the 100 KB cache limit is simply read each time
      var json = JSON.stringify(out);
      if (json.length < 95000) CacheService.getScriptCache().put(stageSubsCacheKey_(teamId), json, STAGE_SUBS_CACHE_SECONDS_);
    } catch (pe) {}
  }
  return JSON.parse(JSON.stringify(out)); // same plain values whether cached or read
}

/** Same content regardless of key order. */
function stableJson_(v) {
  if (Array.isArray(v)) return "[" + v.map(stableJson_).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ":" + stableJson_(v[k]); }).join(",") + "}";
  return JSON.stringify(v === undefined ? null : v);
}

function getLatestReviewRowsForTeam_(teamId) {
  var out = {};
  var ss = getMasterSpreadsheet_();
  if (!ss) return out;
  var revSheet = ss.getSheetByName("Reviews");
  if (!revSheet || revSheet.getLastRow() < 2) return out;

  var revData = revSheet.getDataRange().getValues();
  var tid = String(teamId).toUpperCase();
  for (var r = 1; r < revData.length; r++) {
    var rRow = revData[r];
    if (!isSameTeamId_(rRow[1], teamId)) continue;
    var rStNum = String(rRow[2]);
    var rowTime = parseSheetIsoTime_(rRow[7]);
    if (!out[rStNum] || rowTime >= out[rStNum].time) {
      out[rStNum] = { row: rRow, time: rowTime };
    }
  }
  return out;
}

/**
 * Retrieve team portfolio with full stage data, reviews, and documents
 */
/* ---------------------------------------------------------------------------
 * Stage images (diagrams) shared by the whole team.
 * The Documents sheet is the record of every upload (caption = field key). The
 * newest upload for a field always wins over an older upload or an empty value,
 * so a teammate's stale save can never hide an image someone else uploaded.
 * ------------------------------------------------------------------------- */
var IMAGE_FIELD_ALIASES_ = {
  workflowDiagram: "conceptualFlowImage", conceptualFlowImage: "workflowDiagram",
  useCaseImage: "useCaseDiagram", useCaseDiagram: "useCaseImage", usecase_image: "useCaseImage"
};

function isImageFieldKey_(key) {
  key = String(key || "");
  return Boolean(key) && (/(image|diagram)$/i.test(key) || IMAGE_FIELD_ALIASES_.hasOwnProperty(key));
}

function driveIdFromUrl_(url) {
  var m = String(url || "").match(/[?&]id=([A-Za-z0-9_-]{10,})|\/d\/([A-Za-z0-9_-]{10,})/);
  return m ? (m[1] || m[2]) : "";
}

/** { files: {driveId: time}, latest: {stage: {fieldKey: {url, time, fileId}}} } for a team's image uploads. */
function teamImageUploads_(teamId) {
  var tid = String(resolveTeamId_(teamId)).toUpperCase();
  var out = { files: {}, latest: {} };
  documentRows_().forEach(function (r) {
    if (String(r.team_id || "").toUpperCase() !== tid) return;
    var fileId = String(r.drive_file_id || "").trim();
    var t = Date.parse(String(r.uploaded_at || "")) || 0;
    if (fileId) out.files[fileId] = t;
    var key = String(r.caption || "").trim();
    if (!fileId || !isImageFieldKey_(key)) return;
    var st = String(r.stage_number);
    out.latest[st] = out.latest[st] || {};
    var cur = out.latest[st][key];
    if (!cur || t >= cur.time) {
      out.latest[st][key] = { url: "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w1600", time: t, fileId: fileId };
    }
  });
  return out;
}

/** Should this image field value be replaced by the newer upload? (empty, or an older uploaded file) */
function imageValueIsStale_(value, upload, files) {
  if (!upload) return false;
  var v = String(value || "").trim();
  if (!v) return true;
  var id = driveIdFromUrl_(v);
  if (!id || id === upload.fileId) return false;
  return files.hasOwnProperty(id) && files[id] < upload.time; // an older upload of this team
}

/** Apply the newest uploads to a stage's fields (also fills alias fields). */
function applyLatestImages_(fields, stageUploads, files) {
  Object.keys(stageUploads || {}).forEach(function (key) {
    var up = stageUploads[key];
    [key, IMAGE_FIELD_ALIASES_[key]].forEach(function (k) {
      if (k && imageValueIsStale_(fields[k], up, files)) fields[k] = up.url;
    });
  });
  return fields;
}

function getTeamPortfolio_(teamId) {
  var all = getCohortProjects_();
  var cleanId = String(teamId || "03").trim().toUpperCase();

  var project = null;
  for (var i = 0; i < all.length; i++) {
    var pid = String(all[i].id || all[i].project_id || "");
    var tid = String(all[i].teamId || (all[i].team && all[i].team.team_id) || all[i].owner_id || "");
    if (isSameTeamId_(pid, cleanId) || isSameTeamId_(tid, cleanId)) {
      project = all[i];
      break;
    }
  }

  if (!project) {
    for (var j = 0; j < all.length; j++) {
      var altTid = String((all[j].team && all[j].team.team_id) || all[j].owner_id || "").toUpperCase();
      if (altTid === cleanId) {
        project = all[j];
        break;
      }
    }
  }

  if (!project) {
    var fallbackTid = resolveTeamId_(teamId);
    project = {
      project_title: "Team " + fallbackTid,
      owner_id: fallbackTid,
      team: { team_id: fallbackTid },
      theme_no: 1
    };
  }

  var actualTeamId = resolveTeamId_((project.team && project.team.team_id) || project.owner_id || project.teamId || teamId || "03");
  var stagesData = getDefaultStagesData_(project);
  // The team's imported deliverables (project.stages) are the base of each stage. Since the overview
  // stopped carrying them (v250) they reached no editor, so teams saw empty tables and a save stored
  // the empties (team A-06 stage 0, 28 Nov). A saved EMPTY value therefore never hides imported content.
  // Only stage 0 is each team's real imported content; stages 1-4 in the seed are shared sample text
  // ("88% unit test coverage" for every team) and must never appear as a team's work.
  var imported = {};
  (project.stages || []).forEach(function (st) {
    var n = String(st && st.stage_number);
    if (n !== "0" || !stagesData[n] || !st.fields) return;
    imported[n] = st.fields;
    stagesData[n].fields = Object.assign(stagesData[n].fields || {}, st.fields);
    if (st.status) stagesData[n].status = st.status; // the imported stage 0 was reviewed (Approved)
  });
  var gateStatus = project.gate_status || "Stage 0 Complete";
  var documents = [];

  try {
    var latestSubs = getLatestSubmissionRowsForTeam_(actualTeamId);
    Object.keys(latestSubs).forEach(function (stNum) {
      var pack = latestSubs[stNum];
      var sRow = pack.row;
      if (stagesData[stNum]) {
        try {
          var parsedFields = JSON.parse(sRow[4]);
          var base = imported[stNum] || {};
          Object.keys(parsedFields).forEach(function (k) {
            if (isEmptyFieldValue_(parsedFields[k]) && !isEmptyFieldValue_(base[k])) delete parsedFields[k];
          });
          stagesData[stNum].fields = Object.assign(stagesData[stNum].fields || {}, parsedFields);
        } catch (pe) {}
        stagesData[stNum].status = sRow[3] || stagesData[stNum].status;
        stagesData[stNum].submitted_at = sRow[6];
        stagesData[stNum].saved_by = sRow[5];
      }
    });

    var latestRevs = getLatestReviewRowsForTeam_(actualTeamId);
    Object.keys(latestRevs).forEach(function (rStNum) {
      var pack = latestRevs[rStNum];
      var rRow = pack.row;
      if (stagesData[rStNum]) {
        stagesData[rStNum].score = rRow[3];
        stagesData[rStNum].feedback = rRow[5];
        stagesData[rStNum].faculty_feedback = rRow[5];
        stagesData[rStNum].reviewer_email = rRow[6];
        stagesData[rStNum].reviewed_at = rRow[7];
        var fb = String(rRow[5] || "");
        if (fb) {
          var low = fb.toLowerCase();
          if (low.indexOf("approved") !== -1) {
            stagesData[rStNum].status = "Approved";
          } else if (low.indexOf("revision") !== -1) {
            stagesData[rStNum].status = "Revision Requested";
          } else if (stagesData[rStNum].status === "Submitted") {
            stagesData[rStNum].status = "In Review";
          }
        }
      }
    });

    documents = getDocumentsForTeam_(actualTeamId);

    // Every stage image shows the team's newest upload for that field, even if a
    // teammate's older save still points to a previous image or to nothing.
    var uploads = teamImageUploads_(actualTeamId);
    Object.keys(uploads.latest).forEach(function (stNum) {
      if (!stagesData[stNum]) return;
      stagesData[stNum].fields = applyLatestImages_(stagesData[stNum].fields || {}, uploads.latest[stNum], uploads.files);
    });

  } catch (err) {
    Logger.log("Dynamic portfolio fetch skipped: " + err.message);
  }
  if (stagesData["0"]) normalizeFeasibilityFields_(stagesData["0"].fields);

  return {
    success: true,
    teamId: actualTeamId,
    id: project.project_id || project.id,
    project_id: project.project_id || project.id,
    title: project.project_title || project.title,
    theme_no: project.theme_no || 1,
    theme_name: project.theme_name || "",
    faculty: project.faculty,
    members: project.members,
    stages: stagesData,
    documents: documents,
    gate_status: gateStatus,
    timestamp: new Date().toISOString()
  };
}

/**
 * HOD: every save of the stage pages (StageSubmissions keeps one row per save, by position:
 * id, team, stage, status, fields_json, saver's email, time), newest first, with the fields that
 * changed since that team's previous save of the same stage (short before/after text).
 */
function getStageEditHistory_(caller, payload) {
  if (!caller || caller.role !== "HOD") throw new Error("403 Forbidden: only the HOD can see the edit history.");
  payload = payload || {};
  // project ids (PRJ-B01) are the team (B-01)
  var norm = function (id) { id = String(id || "").trim().toUpperCase().replace(/^PRJ-/, ""); try { return String(resolveTeamId_(id) || id).toUpperCase(); } catch (e) { return id; } };
  var team = payload.teamId ? norm(payload.teamId) : "", stage = String(payload.stage == null ? "" : payload.stage);
  // Date range in IST days: from 00:00 to 23:59:59.999 (either end optional)
  var day = function (d, end) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? Date.parse(d + (end ? "T23:59:59.999+05:30" : "T00:00:00+05:30")) : NaN; };
  var fromMs = day(payload.from, false), toMs = day(payload.to, true);
  var limit = Math.min(Number(payload.limit) || 300, 1000);
  var table = readTableValues_("StageSubmissions");
  if (!table || table.values.length < 2) return { success: true, entries: [], total: 0 };
  var short = function (v) { v = typeof v === "string" ? v : JSON.stringify(v == null ? "" : v); return v.length > 160 ? v.slice(0, 157) + "…" : v; };
  var prev = {}, prevSizes = {}, entries = [], names = {};
  table.values.slice(1).forEach(function (r) {
    if (!r[0] || !r[1]) return;
    var tid = norm(r[1]), stg = String(Number(r[2])), key = tid + "|" + stg, f = {}, size = String(r[4] || "").length;
    try { f = JSON.parse(r[4] || "{}") || {}; } catch (e) {}
    var before = prev[key], changes = [];
    if (before) {
      Object.keys(Object.assign({}, before, f)).forEach(function (k) {
        if (JSON.stringify(before[k]) !== JSON.stringify(f[k])) changes.push({ field: k, before: short(before[k]), after: short(f[k]) });
      });
    }
    var prevSize = prevSizes[key];
    prev[key] = f; prevSizes[key] = size;
    if ((team && tid !== team) || (stage !== "" && stg !== String(Number(stage)))) return;
    var atMs = r[6] instanceof Date ? r[6].getTime() : Date.parse(String(r[6] || ""));
    if ((!isNaN(fromMs) && !(atMs >= fromMs)) || (!isNaN(toMs) && !(atMs <= toMs))) return; // the range only filters what is shown
    var email = String(r[5] || ""), usn = email.split("@")[0].toUpperCase();
    if (!(usn in names)) { try { names[usn] = lookupStudentNameByUsn_(usn) || ""; } catch (e) { names[usn] = ""; } }
    var name = names[usn];
    entries.push({ teamId: tid, stage: Number(stg), status: String(r[3] || ""), by: email, name: name, at: r[6] instanceof Date ? r[6].toISOString() : String(r[6] || ""),
      first: !before, changes: changes.slice(0, 30), changedCount: changes.length, size: size, sizeChange: prevSize == null ? null : size - prevSize });
  });
  entries.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
  return { success: true, total: entries.length, entries: entries.slice(0, limit) };
}

/**
 * Save stage submission draft or final submission (Open editing enabled for all teams)
 */
function saveStageSubmission_(user, payload) {
  var teamId = resolveTeamId_(payload.team_id || payload.project_id || payload.teamId || "03");
  var stageNum = Number(payload.stage_number !== undefined ? payload.stage_number : payload.stage || 0);
  var fields = payload.fields || {};
  var isFinalSubmit = !!payload.submit;

  // Handle student or mentor withdraw action to revert "Submitted" back to "Draft"
  if (payload.action === "withdraw") {
    var latestSubs = getLatestSubmissionRowsForTeam_(teamId);
    var latest = latestSubs[String(stageNum)];
    return withLock_(function () {
      var ss = getMasterSpreadsheet_();
      var subId = Utilities.getUuid();
      var now = new Date().toISOString();
      var prevFields = (latest && latest.row && latest.row[4]) ? latest.row[4] : (JSON.stringify(fields) || "{}");
      if (ss) {
        var sheet = ss.getSheetByName("StageSubmissions") || ss.insertSheet("StageSubmissions");
        sheet.appendRow([
          subId,
          teamId,
          stageNum,
          "Draft",
          prevFields,
          user.email,
          now
        ]);
        invalidateStageSubs_(teamId);
      }
      return {
        success: true,
        message: "Stage " + stageNum + " has been withdrawn to Draft mode and unlocked for editing.",
        submission_id: subId,
        status: "Draft"
      };
    });
  }

  // Open Edit Mode: Allow saving drafts and submissions regardless of approved status or stage sequence
  return withLock_(function () {
    var ss = getMasterSpreadsheet_();
    var subId = Utilities.getUuid();
    var now = new Date().toISOString();
    var status = isFinalSubmit ? "Submitted" : "Draft";

    // Merge onto the team's latest saved version (read inside the lock), so a save that
    // carries only some fields never wipes what a teammate saved.
    var prev = getLatestSubmissionRowsForTeam_(teamId)[String(stageNum)];
    var prevFields = {};
    if (prev && prev.row && prev.row[4]) {
      try { prevFields = JSON.parse(prev.row[4]) || {}; } catch (pe) { prevFields = {}; }
    }
    var mergedFields = Object.assign({}, prevFields, fields || {});
    // An empty value replaces saved content only if the student cleared it in a form that showed it
    // (payload.cleared). A form opened before the data loaded sends every table empty: without this,
    // saving it wiped the team's tables (A-06 stage 1, 1 Dec, right after an image upload).
    var cleared = {};
    (Array.isArray(payload.cleared) ? payload.cleared : []).forEach(function (k) { cleared[String(k)] = true; });
    Object.keys(fields || {}).forEach(function (k) {
      if (isEmptyFieldValue_(fields[k]) && !isEmptyFieldValue_(prevFields[k]) && !cleared[k]) mergedFields[k] = prevFields[k];
    });
    // Stage images: a save from a page that still shows an older image (or none) must not
    // replace a newer upload. New uploads and pasted external links are kept.
    var uploads = teamImageUploads_(teamId);
    Object.keys(fields || {}).forEach(function (k) {
      if (!isImageFieldKey_(k)) return;
      var incoming = String(fields[k] || "").trim();
      var prevVal = prevFields[k];
      if (!incoming && prevVal) { mergedFields[k] = prevVal; return; }
      var inId = driveIdFromUrl_(incoming), prevId = driveIdFromUrl_(prevVal);
      if (inId && prevId && inId !== prevId && uploads.files.hasOwnProperty(inId) && uploads.files.hasOwnProperty(prevId) &&
          uploads.files[inId] < uploads.files[prevId]) {
        mergedFields[k] = prevVal; // older upload than what the team already has
      }
    });
    applyLatestImages_(mergedFields, uploads.latest[String(stageNum)], uploads.files);

    // Nothing changed (an autosave of the same content): no new row. 49% of the tab was such repeats.
    if (prev && prev.row && String(prev.row[3] || "") === status && stableJson_(prevFields) === stableJson_(mergedFields)) {
      return {
        success: true,
        unchanged: true,
        submission_id: String(prev.row[0] || ""),
        team_id: teamId,
        stage_number: stageNum,
        status: status,
        message: "Stage " + stageNum + " is already saved (no changes).",
        timestamp: now
      };
    }

    if (ss) {
      var sheet = ss.getSheetByName("StageSubmissions") || ss.insertSheet("StageSubmissions");
      sheet.appendRow([
        subId,
        teamId,
        stageNum,
        status,
        JSON.stringify(mergedFields),
        user.email,
        now
      ]);
      invalidateStageSubs_(teamId);
    }

    return {
      success: true,
      submission_id: subId,
      team_id: teamId,
      stage_number: stageNum,
      status: status,
      message: (isFinalSubmit ? "Stage " + stageNum + " submitted for faculty review." : "Stage " + stageNum + " draft saved successfully."),
      timestamp: now
    };
  });
}

/**
 * The feasibility table as the page draws it: rows of { aspect, assessment }.
 * 16 teams' built-in stage 0 record holds one generic row keyed { factor, evaluation }, and the stage 0
 * copy of 1 Dec saved it into the sheet. The page drew it as one empty row, which hid the team's own
 * feasibilityText (A-02, A-04, A-05, A-09, A-12, A-16, B-06). Rows with other keys are renamed; a table
 * left with no content, or one made only of { factor, evaluation } rows while the team wrote
 * feasibilityText, is removed so the team's text shows. The sheet itself is not changed.
 */
function normalizeFeasibilityFields_(fields) {
  if (!fields || !Array.isArray(fields.feasibilityTable)) return fields;
  var placeholderOnly = fields.feasibilityTable.length > 0;
  var rows = fields.feasibilityTable.map(function (r) {
    if (!r || typeof r !== "object") return null;
    if (!(r.aspect || r.assessment) && (r.factor || r.evaluation)) {
      return { aspect: r.factor || "", assessment: r.evaluation || "" };
    }
    placeholderOnly = false;
    var out = Object.assign({}, r);
    if (!out.assessment && (r.detail || r.details)) out.assessment = r.detail || r.details;
    return out;
  }).filter(function (r) {
    return r && String(r.aspect || "").trim() + String(r.assessment || "").trim() !== "";
  });
  var hasText = !isEmptyFieldValue_(fields.feasibilityText);
  if (!rows.length || (placeholderOnly && hasText)) delete fields.feasibilityTable;
  else fields.feasibilityTable = rows;
  return fields;
}

/**
 * Standard IEEE 1016 SDD Stage Template Data
 */
function isEmptyFieldValue_(v) {
  if (v === undefined || v === null) return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.keys(v).length === 0;
  return String(v).trim() === "";
}

/**
 * Stages a team has not saved yet: empty, "Not Started", no score. This used to invent content such as
 * "94% branch coverage" and statuses like "Approved 18 / 20", which the AI Mentor and stage tracking
 * then treated as the team's work. Stage 0 keeps the team's own project record (problem, objectives,
 * abstract) and its imported content (added by getTeamPortfolio_).
 */
function getDefaultStagesData_(project) {
  var names = ["Stage 0: Problem Definition and Scope", "Stage 1: Requirement Analysis", "Stage 2: System Design",
    "Stage 3: Testing & Experimental Validation", "Stage 4: Cloud Evidence Verification & Deployment"];
  var out = {};
  names.forEach(function (name, n) { out[String(n)] = { name: name, status: "Not Started", score: "", fields: {} }; });
  if (project.problem_statement) out["0"].fields.problem = project.problem_statement;
  if (project.objectives) out["0"].fields.objectives = project.objectives;
  if (project.abstract) out["0"].fields.scope = project.abstract;
  return out;
}