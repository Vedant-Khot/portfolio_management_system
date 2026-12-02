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

// Form fields per stage; names after "|" are older names for the same item (as in HOD_STAGE_SCHEMAS_).
var STAGE_FIELD_GROUPS_ = {
  0: ["problem|problemStatementDoc|problem_statement", "objectives", "coursesTable", "workflowDiagram|conceptualFlowImage",
      "scopeInTable", "scopeOutTable", "feasibilityTable|feasibilityText"],
  1: ["frTable|functional_requirements", "nfrTable|non_functional_requirements", "useCaseImage|useCaseDiagram",
      "userStoryTable|user_stories", "acceptanceTable"],
  2: ["architectureImage", "architecturePoints|architecture_overview", "dataDesignImage", "dataDesignPoints|data_structures",
      "algorithmDesignImage", "algorithmDesignPoints|algorithms", "securityDesignImage", "securityDesignPoints"],
  3: ["implementation|tech_stack", "modules|test_suites", "repo|github_url", "challenges"],
  4: ["testing|evidence_notes", "test_results|metrics", "evaluation"]
};

/** Filled, and not a path on a student's own computer (nobody else can open those). */
function stageValueFilled_(v) {
  return checkValueFilled_(v) && !/^file:\/\//i.test(String(typeof v === "string" ? v : ""));
}

/**
 * For every team and stage: an item that is completely empty in the latest version but was filled in an
 * earlier version is taken from the newest earlier version that had it. One new version per team and stage;
 * nothing is deleted. apply=false only reports. Items filled in the latest version are never touched.
 */
function restoreEmptiedStageFields_(apply) {
  return withLock_(function () {
    var table = readTableValues_("StageSubmissions");
    var byKey = {};
    (table ? table.values.slice(1) : []).forEach(function (r) {
      var t = parseSheetIsoTime_(r[6]);
      if (!/^\d{4}-\d\d-\d\dT/.test(String(r[6] || "")) || !STAGE_FIELD_GROUPS_[String(r[2])]) return; // old demo rows: no time here
      var f;
      try { f = JSON.parse(r[4]); } catch (e) { return; }
      if (!f || typeof f !== "object" || Array.isArray(f)) return;
      var k = teamKey_(r[1]) + "|" + String(r[2]);
      (byKey[k] = byKey[k] || []).push({ t: t, row: r, f: f });
    });
    var changes = [], uploadsByTeam = {};
    Object.keys(byKey).sort().forEach(function (k) {
      var vs = byKey[k].sort(function (a, b) { return a.t - b.t; });
      var latest = vs[vs.length - 1], merged = Object.assign({}, latest.f), restored = [];
      // Images: the team's newest upload first (as a save does), so an old link never replaces it.
      var tk = teamKey_(latest.row[1]);
      var uploads = uploadsByTeam[tk] || (uploadsByTeam[tk] = teamImageUploads_(latest.row[1]));
      applyLatestImages_(merged, uploads.latest[String(latest.row[2])], uploads.files);
      STAGE_FIELD_GROUPS_[String(latest.row[2])].forEach(function (group) {
        var names = group.split("|");
        if (names.some(function (n) { return stageValueFilled_(latest.f[n]); })) return;
        var fromUpload = names.filter(function (n) { return stageValueFilled_(merged[n]); });
        if (fromUpload.length) { restored.push(fromUpload.join("/") + " (newest upload)"); return; }
        for (var i = vs.length - 2; i >= 0; i--) {
          var had = names.filter(function (n) { return stageValueFilled_(vs[i].f[n]); });
          if (had.length) {
            had.forEach(function (n) { merged[n] = vs[i].f[n]; });
            restored.push(had.join("/") + " (from " + new Date(vs[i].t).toISOString().slice(0, 16) + ")");
            break;
          }
        }
      });
      if (!restored.length) return;
      changes.push({ team: String(latest.row[1]), stage: String(latest.row[2]), restored: restored });
      if (apply) {
        getMasterSpreadsheet_().getSheetByName("StageSubmissions").appendRow([
          Utilities.getUuid(), latest.row[1], latest.row[2], latest.row[3] || "Draft", JSON.stringify(merged),
          "restore (earlier version)", new Date().toISOString()
        ]);
        invalidateStageSubs_(latest.row[1]);
      }
    });
    if (apply) invalidateTable_("StageSubmissions");
    return { apply: Boolean(apply), changes: changes };
  });
}

/**
 * Stage 0 on the portfolio page is the team's built-in project record with the team's saves on top, so the
 * page can show items the sheet does not have (B-01 never saved stage 0). For each team whose page shows a
 * filled stage-0 item missing from its latest sheet version, add a version holding exactly what the page
 * shows (fields and status). The page does not change; the sheet then has it. apply=false only reports.
 */
function syncStage0ToSheet_(apply) {
  return withLock_(function () {
    invalidateTable_("StageSubmissions");
    var changes = [];
    getCohortProjects_().forEach(function (p) {
      var tid = p.team && p.team.team_id;
      if (!tid) return;
      var page = getTeamPortfolio_(tid).stages["0"];
      var latest = getLatestSubmissionRowsForTeam_(tid)["0"];
      var sheet = {};
      try { sheet = latest ? JSON.parse(latest.row[4]) || {} : {}; } catch (e) { sheet = {}; }
      var added = Object.keys(page.fields || {}).filter(function (k) {
        return stageValueFilled_(page.fields[k]) && !stageValueFilled_(sheet[k]);
      });
      if (!added.length) return;
      changes.push({ team: tid, status: page.status, added: added });
      if (apply) {
        getMasterSpreadsheet_().getSheetByName("StageSubmissions").appendRow([
          Utilities.getUuid(), tid, 0, page.status || "Draft", JSON.stringify(page.fields),
          "copy of portfolio page (built-in record + saves)", new Date().toISOString()
        ]);
        invalidateTable_("StageSubmissions");
        invalidateStageSubs_(tid);
      }
    });
    return { apply: Boolean(apply), changes: changes };
  });
}

/** Owner, from the Apps Script editor: restore emptied items from earlier versions, then copy stage 0 as the page shows it. */
function restoreEmptiedStageFields() {
  assertOwnerContext_();
  var r = { earlierVersions: restoreEmptiedStageFields_(true), stage0: syncStage0ToSheet_(true) };
  Logger.log(JSON.stringify(r, null, 1));
  return r;
}
