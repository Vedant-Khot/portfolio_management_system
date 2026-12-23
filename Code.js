/**
 * Run this function ONCE in the Google Apps Script Editor to grant all required scopes (MailApp + DriveApp)!
 */
function authorizeMailApp() {
  assertOwnerContext_();
  return authorizeProjectGatePermissions();
}

function authorizeProjectGatePermissions() {
  assertOwnerContext_();
  var emailQuota = 0;
  try {
    emailQuota = MailApp.getRemainingDailyQuota();
    Logger.log("MailApp successfully authorized! Remaining daily email quota: " + emailQuota);
  } catch (mErr) {
    Logger.log("MailApp check error: " + mErr.message);
  }

  var rootFolderName = "";
  try {
    rootFolderName = DriveApp.getRootFolder().getName();
    Logger.log("DriveApp successfully authorized! Drive root folder: " + rootFolderName);
  } catch (dErr) {
    Logger.log("DriveApp check error: " + dErr.message);
  }

  return {
    status: "success",
    emailQuota: emailQuota,
    driveRoot: rootFolderName,
    message: "All ProjectGate scopes (MailApp + DriveApp + Sheets) successfully authorized!"
  };
}

/**
 * ============================================================================
 * ProjectGate AI — Code.gs
 * Web App Entry Point, URL Routing & Master RPC apiDispatcher
 * Department of Computer Science & Engineering (Artificial Intelligence) - 2026-11-20T07:27:48.378Z
 * KLE Technological University, Hubballi, Karnataka (2026–27)
 * ============================================================================
 */

/**
 * HTTP GET Handler (Web App & JSON API)
 */
function doGet(e) {
  var action = e && e.parameter && e.parameter.action ? String(e.parameter.action).trim() : "";
  
  // Headless JSON API Endpoints
  if (action) {
    try {
      var payload = {};
      var params = e.parameter || {};
      for (var pk in params) {
        if (pk !== "token" && pk !== "action") payload[pk] = params[pk];
      }
      var res = apiDispatcher({ action: action, payload: payload, token: params.token || "" });
      return ContentService.createTextOutput(JSON.stringify(res))
        .setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.message }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  }

  // Extract routing parameters for Google Sites page-level embedding
  var routeParams = e && e.parameter ? e.parameter : {};
  var initialPage = String(routeParams.page || routeParams.view || "").toLowerCase().trim();
  var initialTeam = String(routeParams.team || routeParams.project || "").trim();
  var initialStage = String(routeParams.stage || "").trim();

  // Normalize page name
  var pageAliasMap = {
    home: "department",
    department: "department",
    hod: "department",
    portfolio: "portfolio",
    project: "portfolio",
    mentor: "mentor",
    review: "review",
    faculty: "review",
    student: "journey",
    journey: "journey",
    admin: "admin",
    overview: "overview"
  };
  var resolvedPage = initialPage ? (pageAliasMap[initialPage] || initialPage) : "";

  var serverRouteJson = JSON.stringify({
    page: resolvedPage,
    team: initialTeam,
    stage: initialStage,
    raw: routeParams
  });

  var routeScript = "<script>\n" +
    "  window.SERVER_ROUTE = " + serverRouteJson + ";\n" +
    "</script>\n";

  // Serve the interactive Web App directly via native HtmlOutputFromFile
  // (Prevents document.write syntax corruption caused by raw string manipulation on large HTML files)
  var SANDBOX_DEPLOYMENT_ID = "AKfycbxLuuxueSFY2ZJBuxraMMKEbxm_t0KkTVIG9VJbiZ6mNySBKjAlLcK1FqHU__KtS49m";
  var PROD_DEPLOYMENT_ID = "AKfycbwTnG4Inh61AoUojw_o6b8OHcoWxB66u1G62PZJed099wQbm4HyK4ZVoPMg09EcEZ_o";

  var currentUrl = "";
  try {
    currentUrl = ScriptApp.getService().getUrl() || "";
  } catch (urlErr) {}

  var isSandboxParam = Boolean(routeParams.sandbox === "1" || routeParams.sandbox === "true" || routeParams.mentor === "open" || routeParams.test === "1");
  var isSandboxUrl = currentUrl.indexOf(SANDBOX_DEPLOYMENT_ID) !== -1;
  var isSandbox = isSandboxParam || isSandboxUrl;

  var tmpl = HtmlService.createTemplateFromFile("index");
  tmpl.isSandbox = isSandbox;
  tmpl.sandboxDeploymentId = SANDBOX_DEPLOYMENT_ID;
  tmpl.prodDeploymentId = PROD_DEPLOYMENT_ID;
  tmpl.serverRouteJson = serverRouteJson;

  return tmpl.evaluate()
    .setTitle(isSandbox ? "🧪 CSE(AI) Mini Project Portfolio Management (Testing Sandbox)" : "CSE(AI) Mini Project Portfolio Management")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

/**
 * Template Helper: include sub-HTML files cleanly
 */
function include(filename) {
  filename = String(filename || "").trim();
  var candidates = [filename, filename.replace(/\.html$/i, ""), filename + ".html"];
  for (var i = 0; i < candidates.length; i++) {
    try {
      return HtmlService.createHtmlOutputFromFile(candidates[i]).getContent();
    } catch (e) {}
  }
  return "";
}

/**
 * Dynamic HTML Page Loader for Google Sites Single-Frame SPA.
 * Reads any separate .html file in the project and returns its content to the client frame.
 * Allows swapping pages inside the frame without changing the outer Google Sites URL.
 */
function loadPageHtml(pageName) {
  if (!pageName) return { success: false, error: "Page name is required." };
  var cleanName = String(pageName).trim().replace(/\.html$/i, "");
  // Pages with scripts are stored encoded as <name>_page.html. Served raw, HtmlService altered the
  // HTML inside their scripts (v267 AI Mentor: "Invalid or unexpected token"; Brave: link misread).
  if (/^[a-z_]+$/i.test(cleanName)) {
    var encoded = null;
    try { encoded = HtmlService.createHtmlOutputFromFile(cleanName + "_page"); } catch (eMissing) {}
    if (encoded) return { success: true, page: cleanName, html: readEncodedFile_(cleanName + "_page") };
  }
  var candidates = [cleanName, cleanName.toLowerCase(), cleanName + ".html"];
  for (var i = 0; i < candidates.length; i++) {
    try {
      var content = HtmlService.createHtmlOutputFromFile(candidates[i]).getContent();
      return { success: true, page: cleanName, html: content };
    } catch (e) {}
  }
  return { success: false, error: "File '" + cleanName + ".html' not found in Apps Script project." };
}

/**
 * Return the full client application script (split across small Html files for GAS limits).
 */
/**
 * Read a project file stored as "<length>:<base64>" (built by _gen_client_scripts.js). Base64 has
 * nothing HtmlService can interpret, so the text arrives intact; the length check catches a damaged copy.
 */
function readEncodedFile_(name) {
  var raw = HtmlService.createHtmlOutputFromFile(name).getContent().trim();
  var sep = raw.indexOf(":");
  var text = Utilities.newBlob(Utilities.base64Decode(raw.slice(sep + 1))).getDataAsString("UTF-8");
  if (sep < 1 || text.length !== Number(raw.slice(0, sep))) {
    throw new Error(name + " is damaged (" + text.length + " of " + raw.slice(0, sep) + " characters).");
  }
  return text;
}

function loadClientAppBundle() {
  try {
    // Browser code lives in client_bundle.html (wrapped in <script>), not in server .gs files,
    // so it is not loaded as server code on every request.
    var script = readEncodedFile_("client_bundle");
    if (!script || script.length < 1000) {
      return { success: false, error: "Client bundle empty after loading chunks." };
    }
    return { success: true, script: script, bytes: script.length };
  } catch (err) {
    return {
      success: false,
      error: "Client bundle assembly failed: " + (err && err.message ? err.message : String(err))
    };
  }
}

/**
 * ============================================================================
 * Master Server-Side RPC Dispatcher
 * Validates request, checks server-side authorization, and routes to modules.
 * ============================================================================
 */
function apiDispatcher(request) {
  if (!request || !request.action) {
    return { success: false, error: "Missing action in request." };
  }

  var action = String(request.action).trim();
  var payload = request.payload || {};

  try {
    // 1. Identity comes only from the server-signed session token
    var caller = resolveRequestCaller_(request.token);

    // 2. Default-deny role policy (see ACTION_POLICY_ in Security.js)
    authorizeAction_(caller, action, payload);
    if (typeof payload !== "object" || payload === null) payload = { value: payload };
    // Gemini keys come only from the ApiKeys sheet, never from the browser (scopeStudentPayload_ adds the student's own).
    delete payload.optKey;

    // 3. Dispatch to appropriate domain module
    var data = null;

    switch (action) {
      case "getAppBootstrap":
        var masterBootstrap = null;
        try {
          masterBootstrap = getMasterSpreadsheet_();
        } catch (bootErr) {
          Logger.log("getAppBootstrap master sheet: " + bootErr.message);
        }
        var isSandboxReq = Boolean(payload && (payload.sandbox === true || payload.sandbox === "1" || payload.mentor === "open" || payload.test === "1"));
        var scriptProps = PropertiesService.getScriptProperties();
        var aiMentorEn = Boolean(isSandboxReq) || isAiMentorAllowed_(caller);
        var isHodCaller = caller.role === "HOD";
        var regProjEn = scriptProps.getProperty("FEATURE_REGISTER_PROJECT_ENABLED") === "true";

        data = {
          user: caller,
          faculty: getFacultyDirectory_(),
          facultyList: getFacultyDirectory_(),
          themes: getThemesMetadata_(),
          counts: getMasterDbCounts_(),
          spreadsheetUrl: (isHodCaller && masterBootstrap) ? masterBootstrap.getUrl() : "",
          masterSheetUrl: (isHodCaller && masterBootstrap) ? masterBootstrap.getUrl() : "",
          masterSheetId: (isHodCaller && masterBootstrap) ? masterBootstrap.getId() : "",
          isSandbox: isSandboxReq,
          hasGeminiKey: Boolean(caller && caller.usn && studentGeminiKey_(caller.usn)),
          featureFlags: {
            aiMentorEnabled: aiMentorEn,
            registerProjectEnabled: regProjEn,
            // a student sees their division's locks; HOD/faculty the department's (plus each division's own for the HOD)
            stage3Real: featureLocks_(divisionOf_(caller.teamId)).stage3Real, stage3Mock: featureLocks_(divisionOf_(caller.teamId)).stage3Mock,
            stageLocks: featureLocks_(divisionOf_(caller.teamId)).stageLocks,
            divisionLocks: isHodCaller ? divisionLocksRaw_() : null
          },
          config: {
            institution: CONFIG.INSTITUTION_NAME,
            department: CONFIG.DEPARTMENT_NAME,
            academicYear: CONFIG.ACADEMIC_YEAR,
            hodName: CONFIG.HOD_NAME,
            hodEmail: CONFIG.HOD_EMAIL
          }
        };
        break;

      case "getDepartmentOverview":
        data = getDepartmentOverview_();
        break;

      case "getHodStageTracking":
        data = getHodStageTrackingData_();
        break;

      case "getCohortSeedProjects":
        data = getCohortSeedProjects_();
        break;

      case "getTeamPortfolio":
        data = getTeamPortfolio_(payload.teamId || payload.project_id || payload.team_id || "03");
        break;

      case "getTeamDriveFolder":
        var targetTeam = scopeTeamPayload_(caller, payload);
        var folderObj = getOrCreateTeamFolder_(targetTeam);
        data = {
          success: true,
          team_id: targetTeam,
          folder_id: folderObj.getId(),
          folder_url: folderObj.getUrl(),
          folder_name: folderObj.getName()
        };
        break;

      case "saveStageSubmission":
        scopeTeamPayload_(caller, payload);
        data = saveStageSubmission_(caller, payload);
        break;

      case "uploadDocument":
        scopeTeamPayload_(caller, payload);
        data = uploadDocumentFile_(payload, caller.email);
        break;

      case "addEvidenceLink":
        scopeTeamPayload_(caller, payload);
        data = addEvidenceLink_(payload, caller.email);
        break;

      case "deleteDocument":
        scopeTeamPayload_(caller, payload);
        data = deleteDocumentFile_(payload, caller.email);
        break;

      case "postDiscussionMessage":
        scopeTeamPayload_(caller, payload);
        data = postDiscussionMessage_(payload, caller.email, caller.name, caller.role);
        break;

      case "askMentorChat":
        data = callGeminiMentor_(
          payload.prompt || payload.question || "",
          payload.context || payload.portfolioContext || "",
          caller.teamId || "",
          payload.systemPrompt || ""
        );
        break;

      case "getStudentPersonaAssessment":
        if (!isAiMentorAllowed_(caller)) {
          throw new Error("AI Mentor Studio is currently locked by department policy. Access will open once permitted by the Head of Department (HOD).");
        }
        var targetStage = payload && (payload.stage !== undefined ? payload.stage : payload.mentorStage);
        if (!isAiMentorStageAllowed_(caller, targetStage)) {
          throw new Error("Stage " + targetStage + " AI Mentor is currently locked by the Head of Department.");
        }
        if (Number(targetStage) === 3 && String(caller.role) !== "HOD") throw new Error("Stage 3 has no Stage Viva. Take the GitHub Repo Test instead.");
        scopeStudentPayload_(caller, payload);
        data = getStudentPersonaAssessment_(caller, payload);
        break;

      case "submitStudentMcq":
        if (!isAiMentorAllowed_(caller)) {
          throw new Error("AI Mentor Studio is currently locked by department policy. Access will open once permitted by the Head of Department (HOD).");
        }
        scopeStudentPayload_(caller, payload);
        data = submitStudentMcq_(caller, payload);
        break;

      case "submitStudentMcqBatch":
        if (!isAiMentorAllowed_(caller)) {
          throw new Error("AI Mentor Studio is currently locked by department policy. Access will open once permitted by the Head of Department (HOD).");
        }
        scopeStudentPayload_(caller, payload);
        data = submitStudentMcqBatch_(caller, payload);
        break;

      case "submitStudentDescriptive":
        if (!isAiMentorAllowed_(caller)) {
          throw new Error("AI Mentor Studio is currently locked by department policy. Access will open once permitted by the Head of Department (HOD).");
        }
        scopeStudentPayload_(caller, payload);
        data = submitStudentDescriptive_(caller, payload);
        break;

      case "prepareQuestionBank":
        if (!isAiMentorAllowed_(caller)) {
          throw new Error("AI Mentor Studio is currently locked by department policy.");
        }
        scopeStudentPayload_(caller, payload);
        data = prepareQuestionBank_(caller, payload);
        break;

      case "reviewStudentDescriptive":
        if (!isAiMentorAllowed_(caller)) {
          throw new Error("AI Mentor Studio is currently locked by department policy.");
        }
        scopeStudentPayload_(caller, payload);
        data = reviewStudentDescriptive_(caller, payload);
        break;

      case "reportVivaTabSwitch":
        if (!isAiMentorAllowed_(caller)) {
          throw new Error("AI Mentor Studio is currently locked by department policy.");
        }
        scopeStudentPayload_(caller, payload);
        data = reportVivaTabSwitch_(caller, payload);
        break;

      case "reportVivaNoFullscreen":
        if (!isAiMentorAllowed_(caller)) {
          throw new Error("AI Mentor Studio is currently locked by department policy.");
        }
        scopeStudentPayload_(caller, payload);
        data = reportVivaNoFullscreen_(caller, payload);
        break;

      case "finalizeStudentDescriptive":
        if (!isAiMentorAllowed_(caller)) {
          throw new Error("AI Mentor Studio is currently locked by department policy. Access will open once permitted by the Head of Department (HOD).");
        }
        scopeStudentPayload_(caller, payload);
        data = finalizeStudentDescriptive_(caller, payload);
        break;

      case "getFacultyQuestionBanks":
        scopeTeamPayload_(caller, payload);
        data = getFacultyQuestionBanks_(caller, payload);
        break;

      case "getFacultyTeamAllocations":
        scopeTeamPayload_(caller, payload);
        data = getFacultyTeamAllocations_(caller, payload);
        break;

      case "getAssessmentResults":
        var isFacultyOrHod = caller.role === "Faculty" || caller.role === "HOD";
        if (!isFacultyOrHod && !isAiMentorAllowed_(caller)) {
          throw new Error("Assessment Results are currently locked by Department Administration. Access will open once permitted by the Head of Department (HOD).");
        }
        data = getAssessmentResults_(caller, payload);
        break;

      case "adminClearAllAssessmentData":
        // HOD session or ADMIN_RESET_KEY script property, enforced by authorizeAction_
        data = withLock_(function () { return clearAllStudentAssessmentData_(); });
        break;

      case "adminClearQuestionBanks":
        data = withLock_(function () { return clearQuestionBanksOnly_(); });
        break;

      case "getAssessmentDebugDump":
        data = getAssessmentDebugDump_();
        break;

      // Coding Test (CodingTest.js): separate from the stages; open per division (sandbox: always)
      case "getCodingTestStatus": data = getCodingTestStatus_(caller); break;
      case "getCodingTest": data = getCodingTest_(caller, payload); break;
      case "saveCodingAnswers": data = saveCodingAnswers_(caller, payload); break;
      case "runCodingCode": data = runCodingCode_(caller, payload); break;
      case "checkGithubCommit": data = checkGithubCommit_(caller, payload); break;
      case "reattemptCodingTest": data = reattemptCodingTest_(caller, payload); break;
      case "submitCodingTest": data = submitCodingTest_(caller, payload); break;
      case "reportCodingTabSwitch": data = reportCodingTabSwitch_(caller, payload); break;
      case "forfeitCodingReattempt": data = forfeitCodingReattempt_(caller, payload); break;
      case "getCodingTestResults": data = getCodingTestResults_(caller); break;
      case "deleteCodingTest": data = deleteCodingTest_(caller, payload); break;
      case "queueRepoQuestions": data = queueRepoQuestions_(caller, payload); break;
      case "getRepoQuestions": data = getRepoQuestions_(caller); break;
      case "getStageEditHistory": data = getStageEditHistory_(caller, payload); break;

      case "regradeDescriptiveAttempt":
        data = regradeDescriptiveAttempt_(caller, payload);
        break;

      case "overrideFacultyDescriptiveScore":
        data = overrideFacultyDescriptiveScore_(caller, payload);
        break;

      case "getMentorHistory":
        scopeStudentPayload_(caller, payload);
        data = getMentorHistory_(caller, payload);
        break;

      case "getMentorStatus": // one call for every card state (quiz attempts + GitHub test parts)
        scopeStudentPayload_(caller, payload);
        data = { history: getMentorHistory_(caller, payload), coding: getCodingTestStatus_(caller) };
        break;

      case "getSessionDetail":
        scopeStudentPayload_(caller, payload);
        data = getSessionDetail_(caller, payload);
        break;

      case "checkMyGeminiKey":
        data = checkStudentGeminiKey_(caller.usn || "");
        data.hasGroqKey = Boolean(studentGroqKey_(caller.usn || ""));
        try { data.hasCompilerKey = Boolean(teamCompilerKey_(caller.teamId)); } catch (ce) { data.hasCompilerKey = true; } // never block a test on this check
        break;

      case "saveGroqKey":
        data = saveGroqKey_(caller, payload);
        break;

      case "saveCompilerKey":
        data = saveCompilerKey_(caller, payload);
        break;

      case "saveTeamApiKey":
        var keyTeam = scopeTeamPayload_(caller, payload);
        data = saveTeamApiKey_(keyTeam, payload.key, caller.name || "Student", caller.usn || "");
        break;

      case "getTeamApiKeys":
        var poolTeam = scopeTeamPayload_(caller, payload);
        var pool = getTeamApiKeys_(poolTeam);
        // Keys never leave the server; the client only needs to know how many exist.
        data = { success: true, teamId: pool.teamId, keys: pool.keys.map(maskApiKey_), totalKeys: pool.keys.length };
        break;

      case "setupProjectGate":
      case "seedDemoData":
        data = seedDemoData_();
        break;

      case "sendPasswordResetCode":
        data = sendPasswordResetCode_(payload.identifier, payload.currentPassword);
        break;

      case "verifyPasswordResetCode":
        data = verifyPasswordResetCode_(payload.identifier, payload.code);
        break;

      case "saveNewPasswordWithVerification":
        data = saveNewPasswordWithVerification_(payload.identifier, payload.currentPassword, payload.newPassword, payload.code);
        break;

      case "sendPasswordOtp":
        data = sendPasswordOtpEmail_(payload.identifier, payload.currentPassword);
        break;

      case "verifyPasswordOtp":
        data = verifyPasswordOtpCode_(payload.identifier, payload.code);
        break;

      case "changePassword":
        data = changeUserPassword_(payload.identifier, payload.currentPassword, payload.newPassword, payload.code);
        break;

      case "authenticateUser":
        data = authenticateUser_(payload.identifier, payload.password || payload.passcode, payload.role);
        break;

      case "createProject":
        if (caller.role !== "HOD" && PropertiesService.getScriptProperties().getProperty("FEATURE_REGISTER_PROJECT_ENABLED") !== "true") {
          throw new Error("Project Registration is currently disabled by department administration. It will open once permitted by the Head of Department (HOD).");
        }
        data = registerNewProject_(payload, caller.email);
        break;

      case "updateDepartmentFeatureFlag":
        if (caller.role !== "HOD") {
          throw new Error("403 Forbidden: Only the Head of Department (HOD) can modify department feature gates.");
        }
        var featProps = PropertiesService.getScriptProperties();
        var targetFeat = String(payload.feature || "");
        var isEn = Boolean(payload.enabled);
        // One division (payload.division) gets its own value; the department value clears every division's own.
        var lockKey = targetFeat === "stage3Real" || targetFeat === "stage3Mock" ? targetFeat : /^(stageLock_|stage_)/.test(targetFeat) ? "stage_" + targetFeat.replace(/^(stageLock_|stage_)/, "") : "";
        var lockDiv = String(payload.division || "").trim().toUpperCase();
        if (lockKey && lockDiv && !/^[A-Z]$/.test(lockDiv)) throw new Error("Unknown division: " + lockDiv);
        if (lockKey) {
          var dLocks = divisionLocksRaw_();
          if (lockDiv) { dLocks[lockDiv] = dLocks[lockDiv] || {}; dLocks[lockDiv][lockKey] = isEn; }
          else Object.keys(dLocks).forEach(function (d) { delete dLocks[d][lockKey]; });
          featProps.setProperty("DIVISION_LOCKS", JSON.stringify(dLocks));
        }
        if (lockKey && lockDiv) {
          // the division's own value only (set above)
        } else if (targetFeat === "aiMentor") {
          featProps.setProperty("FEATURE_AI_MENTOR_ENABLED", isEn ? "true" : "false");
        } else if (targetFeat === "registerProject") {
          featProps.setProperty("FEATURE_REGISTER_PROJECT_ENABLED", isEn ? "true" : "false");
        } else if (targetFeat === "stage3Real") {
          if (isEn) featProps.setProperty("STAGE3_REAL_OPEN", "true"); else featProps.deleteProperty("STAGE3_REAL_OPEN");
        } else if (targetFeat === "stage3Mock") {
          featProps.setProperty("STAGE3_MOCK_OPEN", isEn ? "true" : "false");
        } else if (targetFeat.indexOf("stageLock_") === 0 || targetFeat.indexOf("stage_") === 0) {
          var sNum = targetFeat.replace(/^(stageLock_|stage_)/, "");
          var rawSL = featProps.getProperty("FEATURE_AI_MENTOR_STAGE_LOCKS");
          var curLocks = { "0": true, "1": true, "2": true, "3": false, "4": false };
          try { if (rawSL) Object.assign(curLocks, JSON.parse(rawSL)); } catch(e) {}
          curLocks[sNum] = isEn;
          featProps.setProperty("FEATURE_AI_MENTOR_STAGE_LOCKS", JSON.stringify(curLocks));
        }
        data = {
          success: true,
          feature: targetFeat,
          enabled: isEn,
          aiMentorEnabled: featProps.getProperty("FEATURE_AI_MENTOR_ENABLED") === "true",
          registerProjectEnabled: featProps.getProperty("FEATURE_REGISTER_PROJECT_ENABLED") === "true",
          stage3Real: realStage3OpenAll_(), stage3Mock: mockOpenAll_(),
          stageLocks: featureLocks_("").stageLocks,
          divisionLocks: divisionLocksRaw_()
        };
        break;

      case "adminAssignFaculty":
        data = withLock_(function () {
          var ss = getMasterSpreadsheet_();
          if (ss) {
            var tSheet = ss.getSheetByName("Teams");
            if (tSheet && tSheet.getLastRow() > 1) {
              var tData = tSheet.getDataRange().getValues();
              for (var t = 1; t < tData.length; t++) {
                if (String(tData[t][0]).toUpperCase() === String(payload.team_id).toUpperCase()) {
                  tSheet.getRange(t + 1, 6).setValue(payload.faculty_id);
                  invalidateTeamCaches_();
                  break;
                }
              }
            }
          }
          return { success: true, message: "Faculty assigned successfully." };
        });
        break;

      case "adminDiagnoseLogin":
        data = adminDiagnoseLogin_(payload.identifier);
        break;

      case "adminDeleteVivaTest":
        data = deleteVivaTest_(caller, payload);
        break;

      case "adminResetUserPassword":
        data = adminResetUserPassword_(caller, payload.identifier);
        break;

      case "adminMigrateRoster":
        data = migrateRosterToSheets_(payload.apply === true || payload.apply === "true");
        break;

      case "loadPageHtml":
        data = loadPageHtml(payload.page);
        break;
      case "parseStageDocToFields":
        data = parseStageDocToFields_(payload.docText || "", Number(payload.stageNumber || 0));
        break;

      default:
        return { success: false, error: "Unknown action: " + action };
    }

    return {
      success: true,
      data: data,
      user: caller.email,
      role: caller.role
    };

  } catch (err) {
    Logger.log("apiDispatcher error for action " + action + ": " + err.message);
    return {
      success: false,
      error: err.message
    };
  }
}

var SANDBOX_DEPLOYMENT_ID_ = "AKfycbxLuuxueSFY2ZJBuxraMMKEbxm_t0KkTVIG9VJbiZ6mNySBKjAlLcK1FqHU__KtS49m";

function isSandboxDeployment_() {
  try {
    return (ScriptApp.getService().getUrl() || "").indexOf(SANDBOX_DEPLOYMENT_ID_) !== -1;
  } catch (e) {
    return false;
  }
}

/**
 * AI Mentor gate, decided by the server only: the deployment URL, the HOD
 * feature flag, or an HOD session. Request flags such as ?sandbox=1 are ignored.
 */
function isAiMentorAllowed_(caller) {
  if (caller && caller.authenticated && caller.role === "HOD") return true;
  if (isSandboxDeployment_()) return true;
  try {
    return PropertiesService.getScriptProperties().getProperty("FEATURE_AI_MENTOR_ENABLED") === "true";
  } catch (e) {
    return false;
  }
}

function parseStageDocToFields_(docText, stageNum) {
  var text = String(docText || "").trim();
  var result = {};
  if (!text) return result;

  if (stageNum === 0) {
    var mProb = text.match(/(?:problem\s*statement|problem\s*definition)[\s\S]*?(?=(?:project\s*objectives|objectives|foundation\s*course|3[\).])|$)/i);
    if (mProb) result.problem = mProb[0].replace(/^(?:problem\s*statement|problem\s*definition)[:\s-]*/i, "").trim();

    var mObj = text.match(/(?:project\s*objectives|objectives)[\s\S]*?(?=(?:foundation\s*course|integration|conceptual\s*workflow|4[\).])|$)/i);
    if (mObj) {
      result.objectives = mObj[0].replace(/^(?:project\s*objectives|objectives)[:\s-]*/i, "")
        .split(/\r?\n/)
        .map(function(s) { return s.replace(/^[-*•\d.)\s]+/, "").trim(); })
        .filter(Boolean);
    }

    var mFeas = text.match(/(?:feasibility\s*(?:and|&)\s*constraints|constraints)[\s\S]*?$/i);
    if (mFeas) result.feasibilityText = mFeas[0].replace(/^(?:feasibility\s*(?:and|&)\s*constraints|constraints)[:\s-]*/i, "").trim();
  }

  return result;
}


function isAiMentorStageAllowed_(caller, stageNum) {
  var s = String(stageNum !== undefined ? stageNum : 0);
  if (caller && caller.role === "HOD") return true;
  return featureLocks_(divisionOf_(caller && caller.teamId)).stageLocks[s] !== false;
}

// Division = the letter of the team id (A-01 -> A). Locks: the department's value, unless the HOD set the division's own.
function divisionOf_(teamId) { return String(teamId || "").toUpperCase().replace(/^(PROJ|TEAM)[-_\s]?/, "").charAt(0); }
function divisionLocksRaw_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("DIVISION_LOCKS") || "{}") || {}; } catch (e) { return {}; }
}
function featureLocks_(division) {
  var stageLocks = { "0": true, "1": true, "2": true, "3": false, "4": false };
  try { Object.assign(stageLocks, JSON.parse(PropertiesService.getScriptProperties().getProperty("FEATURE_AI_MENTOR_STAGE_LOCKS") || "{}")); } catch (e) {}
  var out = { stageLocks: stageLocks, stage3Real: realStage3OpenAll_(), stage3Mock: mockOpenAll_() };
  var own = division ? divisionLocksRaw_()[division] : null;
  if (own) Object.keys(own).forEach(function (k) {
    if (k.indexOf("stage_") === 0) out.stageLocks[k.slice(6)] = own[k] === true;
    else if (k === "stage3Real" || k === "stage3Mock") out[k] = own[k] === true;
  });
  return out;
}
