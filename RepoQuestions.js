/**
 * Repo viva questions: the HOD queues teams; the background grader (runVivaGrader) reads RQ_BATCH_ repos per run,
 * asks Gemini for RQ_COUNT_ questions about each in one parallel call, and stores only the questions (one row per team).
 */
var RQ_SHEET_ = "RepoQuestions";
var RQ_COLUMNS_ = ["teamId", "repoUrl", "status", "questionsJson", "error", "attempts", "queuedAt", "updatedAt"];
var RQ_BATCH_ = 5;
var RQ_COUNT_ = 5;
var RQ_MAX_ATTEMPTS_ = 3;

function ensureRepoQuestionsTable_() {
  var ss = getMasterSpreadsheet_();
  var sheet = ss.getSheetByName(RQ_SHEET_) || ss.insertSheet(RQ_SHEET_);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, RQ_COLUMNS_.length).setValues([RQ_COLUMNS_]);
    sheet.setFrozenRows(1);
    invalidateTable_(RQ_SHEET_);
  }
}

function rqRow_(teamId) {
  var tid = resolveTeamId_(teamId);
  return (getSheetRows_(RQ_SHEET_) || []).filter(function (r) { return isSameTeamId_(r.teamId, tid); })[0] || null;
}

function rqSave_(teamId, fields) {
  var tid = resolveTeamId_(teamId);
  fields.updatedAt = new Date().toISOString();
  if (rqRow_(tid)) updateRow_(RQ_SHEET_, "teamId", tid, fields);
  else appendRow_(RQ_SHEET_, Object.assign({ teamId: tid, repoUrl: "", status: "", questionsJson: "", error: "", attempts: 0, queuedAt: "" }, fields));
}

/** HOD: queue the given teams (or every team) for question generation; the background run picks them up. */
function queueRepoQuestions_(caller, payload) {
  ensureRepoQuestionsTable_();
  var ids = (payload && Array.isArray(payload.teamIds) && payload.teamIds.length) ? payload.teamIds :
    getCohortProjects_().map(function (p) { return (p.team && p.team.team_id) || p.owner_id || ""; }).filter(Boolean);
  var queued = 0, noLink = [];
  withLock_(function () {
    ids.forEach(function (id) {
      var url = teamRepoUrl_(id);
      if (!url) { noLink.push(resolveTeamId_(id)); rqSave_(id, { status: "error", error: "no repository link saved", repoUrl: "" }); return; }
      rqSave_(id, { status: "queued", error: "", attempts: 0, repoUrl: url, queuedAt: new Date().toISOString() });
      queued++;
    });
  });
  if (queued) ensureGraderTrigger_();
  return { success: true, queued: queued, noLink: noLink };
}

function rqPrompt_(teamId, repo) {
  return "You are an examiner preparing a viva for a student project team (" + teamId + ").\n" +
    "Below is their GitHub repository: the file list and the main files.\n\n" + repo.summary + "\n\n" +
    "Write exactly " + RQ_COUNT_ + " viva questions that check whether the students understand THEIR OWN code and its logic:\n" +
    "- each question is about a specific function, query, table or flow in the files above; name that file in 'file';\n" +
    "- cover different parts: overall structure/flow, a key function's logic, the database tables and queries (if any), error handling or edge cases, and how a small change would be made;\n" +
    "- answerable orally in 2-3 minutes, plain English, no multiple choice;\n" +
    "- 'expectedAnswer' = the key points a correct answer must mention, based only on the code shown.";
}

function rqPayload_(teamId, repo) {
  return {
    contents: [{ role: "user", parts: [{ text: rqPrompt_(teamId, repo) }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: { type: "OBJECT", properties: { questions: { type: "ARRAY", items: { type: "OBJECT", properties: {
        question: { type: "STRING" }, file: { type: "STRING" }, expectedAnswer: { type: "STRING" }
      }, required: ["question", "expectedAnswer"] } } }, required: ["questions"] }
    }
  };
}

/** Background: up to RQ_BATCH_ queued teams; repos read one by one (cached 6 h), Gemini calls sent together. */
function processRepoQuestionQueue_(deadline) {
  ensureRepoQuestionsTable_();
  var queued = (getSheetRows_(RQ_SHEET_) || []).filter(function (r) { return r.status === "queued"; });
  var batch = queued.slice(0, RQ_BATCH_), ready = [], done = 0;
  batch.forEach(function (r) {
    if (deadline && Date.now() > deadline) return;
    var attempts = Number(r.attempts || 0) + 1;
    var repo = readTeamRepo_(r.teamId);
    if (!repo.ok) { rqSave_(r.teamId, { status: "error", error: repo.error, attempts: attempts }); done++; return; }
    ready.push({ teamId: r.teamId, repo: repo, attempts: attempts });
  });
  if (ready.length) {
    var key = geminiKeyCandidates_(null, ready[0].teamId, true)[0];
    var results = key ? callGeminiParallel_(ready.map(function (x) { return rqPayload_(x.teamId, x.repo); }), key, { deadlineMs: 150000 }) :
      ready.map(function () { return { ok: false, error: "no Gemini API key available" }; });
    ready.forEach(function (x, i) {
      var res = results[i], qs = [];
      try { if (res.ok) qs = (parseGeminiJson_(res.text).questions || []).filter(function (q) { return q && q.question; }); } catch (e) {}
      if (qs.length) {
        rqSave_(x.teamId, { status: "done", error: "", attempts: x.attempts, repoUrl: x.repo.url,
          questionsJson: JSON.stringify(qs.slice(0, RQ_COUNT_).map(function (q) {
            return { question: String(q.question), file: String(q.file || ""), expectedAnswer: String(q.expectedAnswer || "") };
          })) });
        done++;
      } else {
        var why = res.ok ? "AI returned no questions" : String(res.error || "AI failed").slice(0, 300);
        var giveUp = x.attempts >= RQ_MAX_ATTEMPTS_;
        rqSave_(x.teamId, { status: giveUp ? "error" : "queued", error: why, attempts: x.attempts });
        if (giveUp) done++;
      }
    });
  }
  return { done: done, remaining: Math.max(0, queued.length - done) };
}

/** HOD / Faculty (own teams): every team's status and questions. */
function getRepoQuestions_(caller) {
  ensureRepoQuestionsTable_();
  var rows = getSheetRows_(RQ_SHEET_) || [];
  if (caller.role !== "HOD") rows = rows.filter(function (r) { try { return callerCanAccessTeam_(caller, r.teamId); } catch (e) { return false; } });
  return {
    success: true,
    teams: rows.map(function (r) {
      return { teamId: r.teamId, repoUrl: r.repoUrl, status: r.status, error: r.error, updatedAt: r.updatedAt,
        questions: parseJsonOr_(r.questionsJson, []) };
    })
  };
}
