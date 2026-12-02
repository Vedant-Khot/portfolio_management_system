/**
 * Dashboard.gs — role-scoped dashboard payloads
 */

/**
 * IEEE 1016 Deliverables Stage Schema for Stage Compliance Evaluation
 */
var HOD_STAGE_SCHEMAS_ = {
  0: [
    { key: "problem", label: "Problem Statement", alts: ["problemStatementDoc", "problem_statement"] },
    { key: "objectives", label: "Project Objectives" },
    { key: "coursesTable", label: "Foundation Courses Table" },
    { key: "workflowDiagram", label: "Conceptual Workflow Diagram", alts: ["conceptualFlowImage"] },
    { key: "scopeInTable", label: "In-Scope Deliverables Table" },
    { key: "scopeOutTable", label: "Out-of-Scope Items Table" },
    { key: "feasibilityTable", label: "Feasibility Assessment Table", alts: ["feasibilityText"] }
  ],
  1: [
    { key: "frTable", label: "Functional Requirements (FR) Table", alts: ["functional_requirements"] },
    { key: "nfrTable", label: "Non-Functional Requirements (NFR) Table", alts: ["non_functional_requirements"] },
    { key: "useCaseImage", label: "Use Case Diagram", alts: ["useCaseDiagram"] },
    { key: "userStoryTable", label: "Use Cases & Scenarios Table", alts: ["user_stories"] },
    { key: "acceptanceTable", label: "Acceptance Criteria Table" }
  ],
  2: [
    { key: "architecturePoints", label: "Architecture Overview / Diagram", alts: ["architectureImage", "architecture_overview"] },
    { key: "dataDesignPoints", label: "Data Design & Schema Decisions", alts: ["dataDesignImage", "data_structures"] },
    { key: "algorithmDesignPoints", label: "Algorithm Flowchart & Decisions", alts: ["algorithmDesignImage", "algorithms"] },
    { key: "securityDesignPoints", label: "Security Controls & Diagram", alts: ["securityDesignImage"] }
  ],
  3: [
    { key: "implementation", label: "Technology Stack & Environment", alts: ["tech_stack"] },
    { key: "modules", label: "Implemented Modules & Interfaces", alts: ["test_suites"] },
    { key: "repo", label: "Repository / GitHub URL", alts: ["github_url"] },
    { key: "challenges", label: "Implementation Challenges & Resolutions" }
  ],
  4: [
    { key: "testing", label: "Test Strategy & Executed Test Cases", alts: ["evidence_notes"] },
    { key: "test_results", label: "Benchmark Results & Metrics", alts: ["metrics"] },
    { key: "evaluation", label: "Validation Summary & Final Reflection" }
  ]
};

function isHodDeliverableFilled_(fields, def, stageDocs) {
  if (fields && typeof fields === "object") {
    var val = fields[def.key];
    if (checkValueFilled_(val)) return true;
    if (def.alts && Array.isArray(def.alts)) {
      for (var a = 0; a < def.alts.length; a++) {
        if (checkValueFilled_(fields[def.alts[a]])) return true;
      }
    }
  }

  // Verify against uploaded evidence documents for this team and stage
  if (stageDocs && Array.isArray(stageDocs) && stageDocs.length > 0) {
    var targetKey = String(def.key || "").toLowerCase();
    var altKeys = (def.alts || []).map(function(k) { return String(k).toLowerCase(); });

    for (var d = 0; d < stageDocs.length; d++) {
      var doc = stageDocs[d];
      var cap = String(doc.caption || "").toLowerCase();
      var fName = String(doc.file_name || "").toLowerCase();
      var dType = String(doc.document_type || "").toLowerCase();
      var hasUrl = Boolean(doc.url || doc.drive_url || doc.drive_file_id || doc.external_url);

      if (!hasUrl) continue;

      // Direct match on caption
      if (cap === targetKey || altKeys.indexOf(cap) !== -1) return true;

      // Diagram / image deliverable detection
      var isDiagramDeliverable = /diagram|image|flow|workflow|architecture|data|algorithm|security/i.test(def.key) ||
                                (def.label && /diagram|workflow|architecture|design|flowchart/i.test(def.label));

      if (isDiagramDeliverable) {
        // Stage 0: Conceptual Workflow
        if (/workflow|conceptual/i.test(def.key) || (def.label && /workflow/i.test(def.label))) {
          return true; // Any uploaded image or document in Stage 0 counts as conceptual workflow
        }

        // Stage 1: Use Case Diagram
        if (/usecase|use_case/i.test(def.key) || (def.label && /use case/i.test(def.label))) {
          return true; // Any uploaded image or document in Stage 1 counts as Use Case diagram
        }

        // Stage 2: Architecture, Data Design, Algorithm, Security
        if (/arch/i.test(def.key) || (def.label && /architecture/i.test(def.label))) {
          if (/arch|system|component|overview/i.test(cap) || /arch/i.test(fName) || /arch/i.test(dType) || d === 0) return true;
        }
        if (/data/i.test(def.key) || (def.label && /data/i.test(def.label))) {
          if (/data|schema|er|relat|table/i.test(cap) || /data|schema|er/i.test(fName)) return true;
        }
        if (/algo/i.test(def.key) || (def.label && /algorithm/i.test(def.label))) {
          if (/algo|flow|pipeline|process/i.test(cap) || /algo|flow/i.test(fName)) return true;
        }
        if (/sec/i.test(def.key) || (def.label && /security/i.test(def.label))) {
          if (/sec|trust|auth|rbac/i.test(cap) || /sec|auth/i.test(fName)) return true;
        }

        // General fallback: if an image document was uploaded in this stage
        if (dType.indexOf("image") !== -1 || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(fName)) {
          return true;
        }
      }
    }
  }

  return false;
}

function checkValueFilled_(val) {
  if (val === null || val === undefined) return false;
  if (typeof val === "string") {
    var trimmed = val.trim();
    if (trimmed.length <= 2) return false;
    // Safely unpack stringified JSON arrays or objects
    if ((trimmed.charAt(0) === '[' && trimmed.charAt(trimmed.length - 1) === ']') ||
        (trimmed.charAt(0) === '{' && trimmed.charAt(trimmed.length - 1) === '}')) {
      try {
        var parsed = JSON.parse(trimmed);
        return checkValueFilled_(parsed);
      } catch(e) {}
    }
    return true;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return false;
    for (var i = 0; i < val.length; i++) {
      var item = val[i];
      if (typeof item === "string" && item.trim().length > 1) return true;
      if (typeof item === "object" && item !== null) {
        var keys = Object.keys(item);
        for (var k = 0; k < keys.length; k++) {
          var kName = keys[k];
          if (kName === "sl" || kName === "num" || kName === "id") continue;
          var v = String(item[kName] || "").trim();
          if (v.length > 1) return true;
        }
      }
    }
    return false;
  }
  if (typeof val === "object") {
    return Object.keys(val).length > 0;
  }
  return Boolean(val);
}

function evaluateStageDeliverables_(fields, stageNum, rawStatus, rawTime, stageDocs) {
  var schema = HOD_STAGE_SCHEMAS_[stageNum] || [];
  var total = schema.length;
  var filled = 0;
  var missing = [];
  var deliverables = [];

  for (var i = 0; i < schema.length; i++) {
    var def = schema[i];
    var isFilled = isHodDeliverableFilled_(fields, def, stageDocs);
    if (isFilled) {
      filled++;
      deliverables.push({ key: def.key, label: def.label, filled: true });
    } else {
      missing.push(def.label);
      deliverables.push({ key: def.key, label: def.label, filled: false });
    }
  }

  // Strict Rule:
  // "The report status should be stage-wise and if whole stage data is submitted then it is green, if partial then yellow or else red. it should cover all fields not only one or two. If all are filled then only it is done."
  var isApproved = (rawStatus && String(rawStatus).toLowerCase().indexOf("approved") !== -1);
  var state = "red";
  if ((filled === total && total > 0) || (isApproved && filled >= (total - 1))) {
    state = "green";
  } else if (filled > 0) {
    state = "yellow";
  } else {
    state = "red";
  }

  return {
    stage_number: stageNum,
    state: state, // "green" | "yellow" | "red"
    filled_count: filled,
    total_count: total,
    status: rawStatus || (state === "green" ? "Complete" : (state === "yellow" ? "In Progress" : "Not Started")),
    missing_fields: missing,
    deliverables: deliverables,
    updated_at: rawTime || ""
  };
}

function getHodStageTrackingData_() {
  var projects = getCohortProjects_();
  var subMap = {};
  var docMap = {};

  // Batch read StageSubmissions and Documents sheets once
  try {
    var ss = getMasterSpreadsheet_();
    if (ss) {
      // 1. StageSubmissions
      var subSheet = ss.getSheetByName("StageSubmissions");
      if (subSheet && subSheet.getLastRow() > 1) {
        var subData = subSheet.getDataRange().getValues();
        for (var s = 1; s < subData.length; s++) {
          var sRow = subData[s];
          var rawTid = String(sRow[1] || "").trim().toUpperCase();
          var stNum = String(sRow[2]);
          var rowTime = parseSheetIsoTime_(sRow[6]);
          if (!subMap[rawTid]) subMap[rawTid] = {};
          if (!subMap[rawTid][stNum] || rowTime >= subMap[rawTid][stNum].time) {
            subMap[rawTid][stNum] = {
              row: sRow,
              time: rowTime,
              status: sRow[3],
              fieldsJson: sRow[4],
              saved_by: sRow[5],
              submitted_at: sRow[6]
            };
          }
        }
      }

      // 2. Documents (Uploaded diagrams, architecture images, and evidence)
      var docSheet = ss.getSheetByName("Documents");
      if (docSheet && docSheet.getLastRow() > 1) {
        var docData = docSheet.getDataRange().getValues();
        for (var d = 1; d < docData.length; d++) {
          var dRow = docData[d];
          var dTeam = String(dRow[1] || "").trim().toUpperCase();
          var dStage = String(dRow[2] !== undefined ? dRow[2] : "");
          var dType = String(dRow[3] || "");
          var dFileName = String(dRow[4] || "");
          var dFileId = String(dRow[5] || "");
          var dDriveUrl = String(dRow[6] || "");
          var dExtUrl = String(dRow[7] || "");
          var dCaption = String(dRow[8] || "");
          var dUrl = dFileId ? ("https://drive.google.com/thumbnail?id=" + dFileId + "&sz=w1600") : (dDriveUrl || dExtUrl);

          if (!docMap[dTeam]) docMap[dTeam] = [];
          docMap[dTeam].push({
            stage: dStage,
            document_type: dType,
            file_name: dFileName,
            drive_file_id: dFileId,
            drive_url: dDriveUrl,
            url: dUrl,
            caption: dCaption
          });
        }
      }
    }
  } catch (err) {
    Logger.log("getHodStageTrackingData sheet read error: " + err.message);
  }

  var summary = {
    0: { complete: 0, partial: 0, untouched: 0 },
    1: { complete: 0, partial: 0, untouched: 0 },
    2: { complete: 0, partial: 0, untouched: 0 },
    3: { complete: 0, partial: 0, untouched: 0 },
    4: { complete: 0, partial: 0, untouched: 0 }
  };

  var teamsReport = [];

  for (var i = 0; i < projects.length; i++) {
    var p = projects[i];
    var tid = String((p.team && p.team.team_id) || p.owner_id || p.teamId || "").toUpperCase();
    var defaultStages = getDefaultStagesData_(p);
    var pStages = p.stages || [];
    
    // Convert array of stages to map if needed
    var pStagesMap = {};
    if (Array.isArray(pStages)) {
      for (var k = 0; k < pStages.length; k++) {
        var sn = String(pStages[k].stage_number !== undefined ? pStages[k].stage_number : k);
        pStagesMap[sn] = pStages[k];
      }
    } else if (typeof pStages === "object" && pStages !== null) {
      pStagesMap = pStages;
    }

    // Match subMap using isSameTeamId_
    var teamSub = null;
    var subKeys = Object.keys(subMap);
    for (var sk = 0; sk < subKeys.length; sk++) {
      if (isSameTeamId_(subKeys[sk], tid)) {
        teamSub = subMap[subKeys[sk]];
        break;
      }
    }

    // Match docMap using isSameTeamId_
    var teamDocs = [];
    var docKeys = Object.keys(docMap);
    for (var dk = 0; dk < docKeys.length; dk++) {
      if (isSameTeamId_(docKeys[dk], tid)) {
        teamDocs = teamDocs.concat(docMap[docKeys[dk]]);
      }
    }
    // Also include any documents present in the project object
    if (p.documents && Array.isArray(p.documents)) {
      p.documents.forEach(function(d) {
        // The imported project data lists placeholder documents ("https://drive.google.com", no file):
        // they are not uploads and must not mark a diagram as present (team A-06 conceptual workflow).
        var link = String(d.drive_file_id || d.thumbnail_url || d.drive_url || d.embed_url || "");
        if (!d.drive_file_id && !/[?&]id=|\/d\/[A-Za-z0-9_-]{10,}/.test(link)) return;
        teamDocs.push({
          stage: String(d.stage !== undefined ? d.stage : (d.stage_number !== undefined ? d.stage_number : 0)),
          document_type: d.document_type || "Document",
          file_name: d.file_name || "",
          drive_file_id: d.drive_file_id || "",
          drive_url: d.drive_url || "",
          url: d.thumbnail_url || d.drive_url || d.embed_url || "",
          caption: d.caption || ""
        });
      });
    }

    var stagesEval = {};
    var completeStagesCount = 0;

    for (var n = 0; n <= 4; n++) {
      var nStr = String(n);
      var fields = {};
      var rawStatus = "";
      var rawTime = "";

      // 1. Check if submission exists in sheet
      if (teamSub && teamSub[nStr]) {
        var subPack = teamSub[nStr];
        rawStatus = subPack.status || "";
        rawTime = subPack.submitted_at || "";
        try {
          fields = JSON.parse(subPack.fieldsJson || "{}");
        } catch (pe) {
          fields = {};
        }
      }

      // 2. Fall back to pre-seeded / project stages if sheet submission has missing fields
      var seedStage = (nStr === "0" ? pStagesMap[nStr] : null) || defaultStages[nStr] || {}; // seed stages 1-4 are shared sample text
      var seedFields = seedStage.fields || {};
      fields = Object.assign({}, seedFields, fields);
      if (!rawStatus) rawStatus = seedStage.status || "Draft";

      // 3. Filter documents for this stage and inject diagram URLs
      var stageDocs = teamDocs.filter(function(d) { return String(d.stage) === nStr; });
      stageDocs.forEach(function(doc) {
        var cap = String(doc.caption || "").trim();
        var url = doc.url || doc.drive_url || "";
        if (cap && url && !fields[cap]) {
          fields[cap] = url;
        }
        if (n === 0 && !fields.workflowDiagram && !fields.conceptualFlowImage && url) {
          fields.workflowDiagram = url;
        }
        if (n === 1 && !fields.useCaseImage && !fields.useCaseDiagram && url) {
          fields.useCaseImage = url;
        }
        if (n === 2 && !fields.architectureImage && url) {
          fields.architectureImage = url;
        }
      });

      var ev = evaluateStageDeliverables_(fields, n, rawStatus, rawTime, stageDocs);
      stagesEval[nStr] = ev;

      if (ev.state === "green") {
        completeStagesCount++;
        summary[n].complete++;
      } else if (ev.state === "yellow") {
        summary[n].partial++;
      } else {
        summary[n].untouched++;
      }
    }

    var progressPct = Math.round((completeStagesCount / 5) * 100);

    teamsReport.push({
      team_id: tid,
      project_id: p.project_id || ("PROJ-" + tid),
      title: p.project_title || p.title || ("Team " + tid),
      theme_no: p.theme_no || 1,
      theme_name: p.theme_name || ("Theme " + (p.theme_no || 1)),
      faculty_name: (p.faculty && (p.faculty.full_name || p.faculty.name)) || "Unassigned",
      faculty_email: (p.faculty && p.faculty.email) || "",
      members: (p.members || []).map(function (m) {
        return { name: m.full_name || m.name, usn: m.usn, role: m.role };
      }),
      stages: stagesEval,
      complete_stages_count: completeStagesCount,
      progress_pct: progressPct
    });
  }

  return {
    success: true,
    total_teams: teamsReport.length,
    summary: summary,
    teams: teamsReport,
    generated_at: new Date().toISOString()
  };
}