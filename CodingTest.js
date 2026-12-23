/**
 * Stage 3 GitHub test (AI Mentor Stage 3) in 3 separate parts from the team's set (RepoQuestions.js), 40 marks:
 * A = 10 MCQs (marked here), B = 3 code/SQL choices, the student answers any 2 (10 each), C = modify a real file of their repo on
 * C = change a real snippet of their code in the test editor (AI-marked, nothing is run). Each part is its own row with its own time, proctoring and attempts (CT_PARTS_). Students can run their code on the
 * examples (onlinecompiler.io, key in Script Property ONLINE_COMPILER_KEY); at grading the examples are run and the results go to the AI. Proctored editor; the AI grades the
 * code and SQL by reading it (nothing is run). Correct options and model answers never reach the student.
 */

var CT_SHEET_ = "CodingTests";
var CT_COLUMNS_ = ["testId", "teamId", "studentUsn", "studentName", "startedAt", "tasksJson", "answersJson",
  "gradesJson", "score", "status", "submittedAt", "gradedAt", "tabSwitches", "proctorRemarks", "gradeError", "part", "verifyJson", "language", "proctorEvents", "reattemptLost"];
var CT_MINUTES_ = 45;                      // old combined tests (no part)
// Each Stage 3 part: its own test. Change times, proctoring or attempts (first try + reattempts) here.
var CT_PARTS_ = {
  A: { name: "Code understanding", minutes: 10, proctored: true, attempts: 1 },
  B: { name: "Repository coding", minutes: 45, proctored: true, attempts: 2 },
  C: { name: "Modify and debug", minutes: 45, proctored: true, attempts: 2 },
  D: { name: "Debugging", minutes: 20, proctored: true, attempts: 1 },
  E: { name: "Change it on GitHub", minutes: 20, proctored: false, attempts: 1 } // the student works on GitHub
};
// Mock test (practice): MA, MB, MC = Parts A, B, C with the same rules, the student's own separate questions; never counted.
["A", "B", "C", "D", "E"].forEach(function (p) { CT_PARTS_["M" + p] = Object.assign({}, CT_PARTS_[p], { name: "Mock · " + CT_PARTS_[p].name, mock: true }); });
function baseP_(p) { return String(p || "").slice(-1); }       // MA -> A
function isMockP_(p) { return String(p || "").length === 2; }
function mockUsn_(usn) { return usn + "~MOCK"; }                 // the mock's own question set (StudentRepoQuestions)
// The real Parts A, B, C stay locked (only the mock opens) until the owner runs openRealStage3().
// Mock test can be started until this time (IST); one already started can still be finished.
var MOCK_CLOSES_ = "2026-12-16T12:00:00+05:30", MOCK_CLOSES_TEXT_ = "16 Dec, 12:00 noon";
// The HOD's on/off button (STAGE3_MOCK_OPEN) wins; without it the deadline decides.
function mockOpenAll_() {
  var sw = PropertiesService.getScriptProperties().getProperty("STAGE3_MOCK_OPEN");
  if (sw === "true" || sw === "false") return sw === "true";
  return Date.now() < new Date(MOCK_CLOSES_).getTime();
}
function realStage3OpenAll_() { return PropertiesService.getScriptProperties().getProperty("STAGE3_REAL_OPEN") === "true"; }
// For one division: the HOD may open or close it apart from the rest (featureLocks_, Code.js).
function mockOpen_(division) { return featureLocks_(division).stage3Mock; }
function realStage3Open_(division) { return featureLocks_(division).stage3Real; }
function openRealStage3() { assertOwnerContext_(); PropertiesService.getScriptProperties().setProperty("STAGE3_REAL_OPEN", "true"); Logger.log("Real Stage 3 test is OPEN."); }
function lockRealStage3() { assertOwnerContext_(); PropertiesService.getScriptProperties().deleteProperty("STAGE3_REAL_OPEN"); Logger.log("Real Stage 3 test is LOCKED (mock stays open)."); }
function ctPart_(p) { p = String(p || "").trim().toUpperCase(); return CT_PARTS_[p] ? p : ""; }
function partCfg_(row) { return CT_PARTS_[row && row.part] || { name: "Old combined test", minutes: CT_MINUTES_, proctored: true, attempts: 2 }; }
var CT_GRACE_MS_ = 2 * 60 * 1000;          // late saves still accepted (slow network)
var CT_MARKS_PER_TASK_ = 2.5;          // old 4-task tests only (no "marks" on their tasks)
var CT_MAX_CODE_CHARS_ = 12000; // Part C: a whole file (read up to 8,000 characters) plus the student's change
function codingAttempts_(usn, part) {
  return (getSheetRows_(CT_SHEET_) || []).filter(function (r) { return String(r.studentUsn || "").trim().toUpperCase() === usn && String(r.part || "") === part && !/_dup\d+$/.test(String(r.testId)) && r.status !== "earlier"; }).length; // earlier: a hidden older round (newStage3Round_) // _dup: a copied row, not an attempt (repairStage3Rows)
}

/** Student: after a graded part, start it once more (the old one stays for staff as "replaced"; the latest score counts). */
function reattemptCodingTest_(caller, payload) {
  var usn = String(caller.usn || "").trim().toUpperCase(), part = ctPart_(payload && payload.part), keepLang = "", old = null;
  withLock_(function () {
    var row = findCodingTest_(usn, part);
    if (!row || row.status !== "graded") throw new Error("You can reattempt only after your test is graded.");
    if (partCfg_(row).attempts < 2) throw new Error("This part has no reattempt.");
    if (hasCellValue_(row.reattemptLost)) throw new Error("Your reattempt was removed because you left the test window on the results screen.");
    if (codingAttempts_(usn, part) >= partCfg_(row).attempts) throw new Error("You have already used your reattempt.");
    if (Date.now() > codingDeadline_(row) - 60000) throw new Error("The " + partCfg_(row).minutes + " minutes for this part are over, so there is no time left for a reattempt.");
    updateRow_(CT_SHEET_, "testId", row.testId, { status: "replaced" });
    keepLang = String(row.language || "");
    old = row;
  });
  var view = getCodingTest_(caller, payload, keepLang); // same language again
  // The reattempt starts from the student's own last answers (to improve them), for every question that is unchanged.
  var oldTasks = parseJsonOr_(old.tasksJson, []), oldAns = parseJsonOr_(old.answersJson, []), fresh = findCodingTest_(usn, part);
  // The reattempt runs in the same window as the first try (one part = its minutes in all, so Stage 3 fits 2 hours).
  if (fresh && view) {
    updateRow_(CT_SHEET_, "testId", fresh.testId, { startedAt: old.startedAt });
    view.secondsLeft = Math.max(0, Math.round((codingDeadline_(old) - Date.now()) / 1000));
  }
  if (fresh && view && view.tasks) {
    var answers = view.tasks.map(function (t, i) {
      var o = oldTasks[i], a = oldAns[i];
      return o && o.prompt === t.prompt && o.type === t.type && a !== undefined && a !== null && String(a).trim() ? a : "";
    });
    if (answers.some(function (a) { return a !== ""; })) {
      updateRow_(CT_SHEET_, "testId", fresh.testId, { answersJson: JSON.stringify(answers) });
      view.answers = answers;
    }
  }
  return view;
}

function ensureCodingTestTable_() {
  var ss = getMasterSpreadsheet_();
  var sheet = ss.getSheetByName(CT_SHEET_);
  if (!sheet) sheet = ss.insertSheet(CT_SHEET_);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, CT_COLUMNS_.length).setValues([CT_COLUMNS_]);
    sheet.setFrozenRows(1);
    invalidateTable_(CT_SHEET_);
    return;
  }
  var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var missing = CT_COLUMNS_.filter(function (c) { return head.indexOf(c) === -1; });
  if (missing.length) { // sheets made before the parts: add the new columns
    sheet.getRange(1, head.length + 1, 1, missing.length).setValues([missing]);
    invalidateTable_(CT_SHEET_);
  }
}

function taskMarks_(t) { return Number(t && t.marks) || CT_MARKS_PER_TASK_; }
function maxCodingScore_(tasks) {
  var choice = tasks.filter(function (t) { return t.choice; });
  var pick = choice.length ? Number(choice[0].pick || 1) : 0; // only "pick" of the choice tasks are answered
  var best = choice.map(taskMarks_).sort(function (a, b) { return b - a; }).slice(0, pick);
  return tasks.reduce(function (s, t) { return t.choice ? s : s + taskMarks_(t); }, 0) + best.reduce(function (s, m) { return s + m; }, 0);
}

function findCodingTest_(usn, part) {
  var rows = getSheetRows_(CT_SHEET_) || [];
  part = String(part || "");
  var found = rows.filter(function (r) { return String(r.studentUsn || "").trim().toUpperCase() === usn && String(r.part || "") === part && r.status !== "replaced" && r.status !== "earlier"; });
  if (found.length > 1) console.warn("CodingTests: " + found.length + " active rows for " + usn + " part " + part + ": " + found.map(function (r) { return r.testId + "/" + r.status; }).join(", "));
  // Stray extra rows: the finished one wins (graded, then submitted), so a done part never reopens
  var rank = { graded: 0, submitted: 1, in_progress: 2 };
  found.sort(function (a, b) { return (rank[a.status] == null ? 3 : rank[a.status]) - (rank[b.status] == null ? 3 : rank[b.status]); });
  return found[0] || null;
}

function parseJsonOr_(raw, fallback) {
  try { var v = JSON.parse(raw); return v == null ? fallback : v; } catch (e) { return fallback; }
}

function codingDeadline_(row) {
  return Date.parse(String(row.startedAt || "")) + partCfg_(row).minutes * 60000;
}

/** What the student sees: tasks without the model answer and rubric. */
function codingView_(row) {
  var tasks = parseJsonOr_(row.tasksJson, []);
  var grades = parseJsonOr_(row.gradesJson, []);
  var done = row.status !== "in_progress";
  var cfg = partCfg_(row);
  return {
    success: true,
    open: true,
    testId: row.testId,
    part: String(row.part || ""),
    partName: cfg.name,
    language: String(row.language || ""),
    proctored: cfg.proctored,
    status: row.status,
    minutes: cfg.minutes,
    secondsLeft: done ? 0 : Math.max(0, Math.round((codingDeadline_(row) - Date.now()) / 1000)),
    tasks: tasks.map(function (t) {
      return { type: t.type, title: t.type === "mcq" ? String(t.title || "").replace(/\s*·.*$/, "") : t.title, file: t.type === "mcq" ? "" : t.file, language: t.language, prompt: t.prompt, starterCode: t.starterCode,
        options: t.options, marks: taskMarks_(t), choice: Boolean(t.choice), pick: Number(t.pick || 1), examples: t.examples || [], constraints: t.constraints || [],
        snippet: t.snippet || "", hint: t.hint || "", repoUrl: t.repoUrl || "" };
    }),
    answers: parseJsonOr_(row.answersJson, []),
    grades: row.status === "graded" ? grades : [],
    score: row.status === "graded" ? Number(row.score || 0) : null,
    maxScore: maxCodingScore_(tasks),
    tabSwitches: Number(row.tabSwitches || 0),
    tabSwitchLimit: MT_TAB_SWITCH_LIMIT_,
    proctorRemarks: String(row.proctorRemarks || ""),
    // also while it is being graded: the results screen stays proctored when a reattempt is left
    reattemptsLeft: (row.status === "graded" || row.status === "submitted") && !hasCellValue_(row.reattemptLost) && Date.now() < codingDeadline_(row) - 60000 ? Math.max(0, cfg.attempts - codingAttempts_(String(row.studentUsn || "").trim().toUpperCase(), String(row.part || ""))) : 0
  };
}

var CT_PART_MAX_ = { A: 10, B: 20, C: 10, D: 10, E: 10, MA: 10, MB: 20, MC: 10, MD: 10, ME: 10 };

/** Student: each part's status without making one (for the AI Mentor page). Part C opens once Part B is submitted. */
function getCodingTestStatus_(caller) {
  ensureCodingTestTable_();
  var usn = String(caller.usn || "").trim().toUpperCase(), parts = {};
  Object.keys(CT_PARTS_).forEach(function (p) {
    var row = findCodingTest_(usn, p), cfg = CT_PARTS_[p];
    parts[p] = { name: cfg.name, minutes: cfg.minutes, proctored: cfg.proctored, reattempt: cfg.attempts > 1,
      status: row ? row.status : "", score: row && row.status === "graded" ? Number(row.score || 0) : null,
      maxScore: row ? maxCodingScore_(parseJsonOr_(row.tasksJson, [])) : CT_PART_MAX_[p] };
  });

  var div = divisionOf_(caller.teamId);
  if (!mockOpen_(div)) ["MA", "MB", "MC", "MD", "ME"].forEach(function (p) { if (!parts[p].status) parts[p].closed = true; });
  if (!realStage3Open_(div)) ["A", "B", "C", "D", "E"].forEach(function (p) { if (!parts[p].status) parts[p].closed = true; });
  // Part B is in the team's main language (a part already started keeps its own)
  ["B", "MB"].forEach(function (p) { var row = findCodingTest_(usn, p); parts[p].language = row && row.language || teamMainLanguage_(caller.teamId || ""); });
  return { success: true, open: true, parts: parts, mockOpen: mockOpen_(div), mockCloses: MOCK_CLOSES_TEXT_ };
}

/** The part's tasks from the team set. C: one task per student (teammates differ); the editor starts with the real snippet. */
function partTasks_(set, part, teamId, usn, language) {
  var mock = isMockP_(part);
  part = baseP_(part);
  if (part === "A") return shuffleForStudent_(set.filter(function (t) { return t.type === "mcq"; }));
  if (part === "B") return set.filter(function (t) { return t.type === "code" || t.type === "sql"; }).map(function (t) {
    t = JSON.parse(JSON.stringify(t));
    if (t.type === "code" && language && t.starters && t.starters[language]) { t.language = language; t.starterCode = t.starters[language]; t.starterAi = (t.starterAi || {})[language] || t.ai || ""; }
    delete t.starters; // only the chosen language is kept with the test
    return t;
  });
  var usns = [];
  try { usns = getTeamStudents_(teamId).map(function (m) { return String(m.usn || "").trim().toUpperCase(); }).sort(); } catch (e) {}
  var pos = mock ? usns.indexOf(usn) + 1 : usns.indexOf(usn); // mock on the team set: not the student's own real task
  if (pos < 0) pos = usn.split("").reduce(function (h, ch) { return h + ch.charCodeAt(0); }, 0);
  if (part === "D") { // one buggy program per student; the hidden tests and the correct code stay on the server
    var dbg = set.filter(function (t) { return t.type === "debug" && (!language || t.language === language) && !rqDebugLeaks_(t.buggyCode); }); // sets saved before the check
    if (!dbg.length) throw new Error(RQ_PREPARING_);
    var d = JSON.parse(JSON.stringify(dbg[pos % dbg.length]));
    d.starterCode = d.buggyCode;
    d.examples = (d.tests || []).slice(0, 2);
    return [d];
  }
  var mods = set.filter(function (t) { return t.type === "mod"; });
  if (!mods.length) throw new Error("Your team's Part " + part + " task is not ready. Ask your HOD to generate the GitHub test again.");
  if (part === "E") { // another change task than Part C's, made in the real repository and handed in as a commit
    var e = JSON.parse(JSON.stringify(mods[(pos + 1) % mods.length]));
    e.type = "commit";
    e.starterCode = "";
    e.repoUrl = teamRepoUrl_(teamId);
    return [e];
  }
  var t = JSON.parse(JSON.stringify(mods[pos % mods.length]));
  // The whole file goes in the editor (the student finds and changes the part). It is read from the
  // repository now (cached 6 h), never stored in the set: a set cell holds at most 50,000 characters.
  var file = "";
  try { file = rqFileText_(readTeamRepo_(teamId).summary, t.file); } catch (e) {}
  t.starterCode = file || t.snippet; // not readable: the snippet as before
  return [t];
}

/** Student: opens (or makes) one part of the test. Time over: it is submitted first. */
function getCodingTest_(caller, payload, keepLang) { // keepLang: server-side only (a reattempt), never from the student
  ensureCodingTestTable_();
  var usn = String(caller.usn || "").trim().toUpperCase(), part = ctPart_(payload && payload.part);
  if (!usn) throw new Error("Only students take the Stage 3 GitHub test.");
  if (!part) throw new Error("Choose a part (A to E) of the GitHub test.");
  var tid = resolveTeamId_(caller.teamId || "");
  var row = findCodingTest_(usn, part);
  if (!row) { // starting: same gates as the stage viva (a test already running can still be finished)
    if (!isAiMentorAllowed_(caller)) throw new Error("AI Mentor Studio is currently locked by department policy. Access will open once permitted by the Head of Department (HOD).");
    if (!isAiMentorStageAllowed_(caller, 3)) throw new Error("Stage 3 AI Mentor is currently locked by the Head of Department.");
    var bp = baseP_(part), mock = isMockP_(part), setUsn = mock ? mockUsn_(usn) : usn;
    if (mock && !mockOpen_(divisionOf_(caller.teamId))) throw new Error("The Mock test closed on " + MOCK_CLOSES_TEXT_ + ".");
    if (!mock && !realStage3Open_(divisionOf_(caller.teamId))) throw new Error("The real GitHub test is not open yet. You can take the Mock test now.");
    // Part B: always the team's main language, never the student's choice (a reattempt keeps its first language)
    var keep = String(keepLang || "");
    var language = bp === "B" || bp === "D" ? (RQ_LANGS_.indexOf(keep) !== -1 ? keep : teamMainLanguage_(tid)) : "";
    // Part B: the chosen language's templates are made now if no teammate chose it before
    // A and B: the student's own set (teammates get different questions); C: the team set (one task per student there)
    // the mock has its own set (with its own Part C task), so it never shows the real questions
    // D: the team's debug programs (made on first use); E: the team set's change tasks
    var set = bp === "D" ? rqEnsureDebugTasks_(tid, language, payload && payload.optKey) : bp === "E" ? getTeamRepoTestSet_(tid, payload && payload.optKey)
      : bp === "B" ? rqEnsureStarters_(tid, language, payload && payload.optKey, setUsn)
      : bp === "A" || mock ? getStudentRepoTestSet_(tid, setUsn, payload && payload.optKey) : getTeamRepoTestSet_(tid, payload && payload.optKey);
    if (mock && bp === "C" && !set.some(function (t) { return t.type === "mod"; })) set = getTeamRepoTestSet_(tid, payload && payload.optKey);
    var langs = language ? [language] : [];
    var tasks = partTasks_(set, part, tid, usn, language);
    row = withLock_(function () {
      var raced = findCodingTest_(usn, part);
      if (raced) return raced;
      var fresh = { testId: "CT_" + Utilities.getUuid().replace(/-/g, "").slice(0, 12), teamId: tid, studentUsn: usn,
        studentName: String(caller.name || caller.studentName || ""), startedAt: new Date().toISOString(),
        tasksJson: JSON.stringify(tasks), answersJson: "[]", gradesJson: "[]", score: "", status: "in_progress",
        submittedAt: "", gradedAt: "", tabSwitches: 0, proctorRemarks: "", gradeError: "", part: part, verifyJson: "", language: langs.length ? language : "" };
      appendRow_(CT_SHEET_, fresh);
      try { ensureGraderTrigger_(); } catch (e) {} // it submits the part when time runs out, even if the student never comes back
      return fresh;
    });
  }
  if (row.status === "in_progress" && Date.now() > codingDeadline_(row) + CT_GRACE_MS_) {
    row = submitCodingRow_(row.testId, null, "Time over: submitted automatically.", payload && payload.optKey);
  } else if (row.status === "submitted") {
    row = gradeCodingRow_(row.testId, payload && payload.optKey); // grading failed earlier: try again
  }
  return codingView_(row);
}

/** Each student's copy: MCQs in a random order with A-D reordered (answer key follows); coding questions stay last. */
function shuffleForStudent_(tasks) {
  var mix = function (arr) { for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = arr[i]; arr[i] = arr[j]; arr[j] = x; } return arr; };
  var mcqs = mix(tasks.filter(function (t) { return t.type === "mcq"; })).map(function (t, n) {
    var order = mix(t.options.map(function (o, k) { return k; }));
    var copy = JSON.parse(JSON.stringify(t));
    copy.options = order.map(function (k) { return t.options[k]; });
    copy.correctIndex = order.indexOf(Number(t.correctIndex));
    copy.title = "MCQ " + (n + 1); // the question type (area) is not shown to students
    return copy;
  });
  return mcqs.concat(tasks.filter(function (t) { return t.type !== "mcq"; }));
}

function codingRowById_(testId) {
  var rows = getSheetRows_(CT_SHEET_) || [];
  for (var i = 0; i < rows.length; i++) if (String(rows[i].testId) === String(testId)) return rows[i];
  return null;
}

function cleanCodingAnswers_(answers) {
  return (Array.isArray(answers) ? answers : []).slice(0, 20).map(function (a) {
    return String(a == null ? "" : a).slice(0, CT_MAX_CODE_CHARS_);
  });
}

/** Student: keeps the code written so far (every few seconds and when moving between tasks). */
/** Blocked attempts the page counted (not warnings), e.g. {paste: 7}: kept per kind, never lowered. */
var CT_EVENT_KINDS_ = ["paste", "copy", "cut", "rightClick", "drop", "offlineExit"];
function ctEvents_(row, payload) {
  var old = parseJsonOr_(row.proctorEvents, {}) || {}, got = (payload && payload.events) || {}, out = {}, changed = false;
  CT_EVENT_KINDS_.forEach(function (k) {
    var n = Math.min(100000, Math.max(Number(old[k]) || 0, Math.floor(Number(got[k]) || 0)));
    if (n) out[k] = n;
    if (n !== (Number(old[k]) || 0)) changed = true;
  });
  return changed ? JSON.stringify(out) : null;
}

function saveCodingAnswers_(caller, payload) {
  var usn = String(caller.usn || "").trim().toUpperCase();
  return withLock_(function () {
    var row = findCodingTest_(usn, ctPart_(payload && payload.part));
    if (!row) throw new Error("Your GitHub test is no longer saved (it may have been deleted by the HOD). Go back and open the GitHub test again to start a new one.");
    if (row.status !== "in_progress") return { success: true, saved: false, status: row.status };
    if (Date.now() > codingDeadline_(row) + CT_GRACE_MS_) return { success: true, saved: false, status: row.status, timeOver: true };
    var update = { answersJson: JSON.stringify(cleanCodingAnswers_(payload && payload.answers)) }, ev = ctEvents_(row, payload);
    if (ev) update.proctorEvents = ev;
    updateRow_(CT_SHEET_, "testId", row.testId, update);
    return { success: true, saved: true };
  });
}

var CT_COMPILERS_ = { sql: "sqlite-3", sqlite: "sqlite-3", python: "python-3.14", javascript: "nodejs-24", js: "nodejs-24", typescript: "typescript-deno", java: "openjdk-25",
  "c++": "g++-15", cpp: "g++-15", c: "gcc-15", "c#": "dotnet-csharp-10", go: "go-1.26", kotlin: "kotlin-2.4", php: "php-8.5" };

function compilerFor_(language) {
  var l = String(language || "").toLowerCase().trim();
  if (CT_COMPILERS_[l]) return CT_COMPILERS_[l];
  if (/sql/.test(l)) return "sqlite-3";
  if (/python/.test(l)) return "python-3.14";
  if (/java(?!script)/.test(l)) return "openjdk-25";
  if (/javascript|node/.test(l)) return "nodejs-24";
  return "";
}

/** Runs code once on onlinecompiler.io. Returns {ok, output, error, exitCode, time} (ok false: could not run). */
function runCodeOnline_(language, code, input, teamKey, onlyThisKey) {
  var spare = PropertiesService.getScriptProperties().getProperty("ONLINE_COMPILER_KEY") || "";
  var key = teamKey || spare;
  if (!key) return { ok: false, error: "Code running is not set up (no ONLINE_COMPILER_KEY)." };
  var compiler = compilerFor_(language);
  if (!compiler) return { ok: false, error: "Running " + language + " is not supported." };
  var res, http, body, canUseSpare = teamKey && !onlyThisKey && spare && spare !== teamKey;
  for (var attempt = 0; attempt < 2; attempt++) {
    res = UrlFetchApp.fetch("https://api.onlinecompiler.io/api/run-code-sync/", {
      method: "post", contentType: "application/json", muteHttpExceptions: true, headers: { Authorization: key },
      payload: JSON.stringify({ compiler: compiler, code: String(code || ""), input: String(input || ""), time_limit: 5 })
    });
    http = res.getResponseCode(); body = parseJsonOr_(res.getContentText(), {});
    if (attempt || !(http >= 500 || (http === 429 && !canUseSpare))) break;
    Utilities.sleep(1500); // busy or down for a moment: once more
  }
  // the team's key is busy (4 at once) or not working: try the department's key once
  // (the runner answers 404 "Invalid or inactive API key" for a switched-off key)
  if (canUseSpare && (http === 429 || http === 401 || http === 403 || http === 402 || http === 404 || http >= 500)) return runCodeOnline_(language, code, input, spare, true);
  if (http === 429) return { ok: false, error: "The code runner is busy. Try again in a few seconds." };
  if (http !== 200) return { ok: false, error: "Code runner error " + http + ": " + String(body.error || body.detail || "").slice(0, 160) };
  var exit = Number(body.exit_code || 0), err = String(body.error || "").slice(0, 2000);
  // a timeout or crash with no message still tells the student why it failed
  if (!err.trim() && exit !== 0) err = "Program stopped with exit code " + exit + (body.status ? " (" + body.status + ")" : "") + ".";
  return { ok: true, output: String(body.output || "").slice(0, 4000), error: err, exitCode: exit, time: String(body.time || "") };
}

/** Same answer, small format differences accepted: spaces, separators, brackets and quotes ([1, 2] = 1 2), letter case, 13000 vs 13000.0, blank lines. */
function sameOutput_(a, b) {
  var lines = function (s) {
    return String(s || "").replace(/\r/g, "").split("\n").map(function (l) { return l.trim(); }).filter(function (l) { return l; })
      .map(function (l) { var t = l.split(/[\s|,:;\[\](){}'"]+/).filter(function (x) { return x !== ""; }); return t.length ? t : [l]; }); // only punctuation, e.g. []: kept
  };
  var num = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
  var x = lines(a), y = lines(b);
  if (x.length !== y.length) return false;
  return x.every(function (row, i) {
    return row.length === y[i].length && row.every(function (t, k) {
      var u = y[i][k];
      if (num.test(t) && num.test(u)) return Math.abs(Number(t) - Number(u)) <= 1e-6 * Math.max(1, Math.abs(Number(u)));
      return t.toLowerCase() === u.toLowerCase();
    });
  });
}

/** The AI sometimes puts its "(Explanation: ...)" inside the expected output; it is not program output. */
function expectedOutput_(out) {
  // the AI sometimes adds an explanation after the output ("Explanation:", "me Explanations: ..."): never part of it
  return String(out || "").replace(/(^|\n)[^\n]*?\(?[ \t]*\bExplanations?[ \t]*:[\s\S]*$/i, "").replace(/\s+$/, "");
}

/** Runs the code on each example of a task: [{input, expected, ran, output, error, passed}]. */
function runTaskExamples_(task, code, teamId, all) { // all: every test (Part D marking), else the first 3 examples
  var teamKey = "";
  try { teamKey = teamCompilerKey_(teamId); } catch (e) {}
  return (all ? task.tests || [] : (task.examples || []).slice(0, 3)).map(function (e) {
    var r = runCodeOnline_(task.language, code, e.input, teamKey);
    var expected = expectedOutput_(e.output);
    return { input: e.input, expected: expected, ran: r.ok, output: r.output || "", error: r.error || "", exitCode: r.exitCode,
      passed: r.ok && r.exitCode === 0 && sameOutput_(r.output, expected) };
  });
}

/** Student: run their code for one task on its examples (test must be in progress). */
function runCodingCode_(caller, payload) {
  var row = findCodingTest_(String(caller.usn || "").trim().toUpperCase(), ctPart_(payload && payload.part));
  if (!row) throw new Error("This test is no longer saved. Go back and open it again.");
  if (row.status !== "in_progress") throw new Error("This part is already submitted, so code can no longer be run. Go back to see your result.");
  if (Date.now() > codingDeadline_(row) + CT_GRACE_MS_) throw new Error("Time is over for this part, so code can no longer be run. Press Submit to save your answers.");
  var tasks = parseJsonOr_(row.tasksJson, []), t = tasks[Number(payload && payload.index)];
  if (!t || t.type === "mcq" || t.type === "mod" || t.type === "commit") throw new Error("Only code questions can be run.");
  var code = String(payload && payload.code || "").slice(0, CT_MAX_CODE_CHARS_);
  if (!code.trim()) throw new Error("Write some code first.");
  if (payload && typeof payload.input === "string") { // the student's own input: run once, not compared, not saved
    if (t.type === "sql") throw new Error("SQL questions run on the given tables only.");
    var key = "";
    try { key = teamCompilerKey_(row.teamId); } catch (e) {}
    var o = runCodeOnline_(t.language, code, payload.input.slice(0, 4000), key);
    return { success: true, own: { ran: o.ok, output: o.output || "", error: o.error || "", exitCode: o.exitCode || 0 } };
  }
  return { success: true, results: runTaskExamples_(t, code, row.teamId) };
}

/** Student: final submit (then graded by the AI). */
function submitCodingTest_(caller, payload) {
  var row = findCodingTest_(String(caller.usn || "").trim().toUpperCase(), ctPart_(payload && payload.part));
  if (!row) throw new Error("Your GitHub test is no longer saved (it may have been deleted by the HOD). Go back and open the GitHub test again to start a new one.");
  var late = Date.now() > codingDeadline_(row) + CT_GRACE_MS_;
  return codingView_(submitCodingRow_(row.testId, late ? null : payload && payload.answers, "", payload && payload.optKey, payload));
}

/** answers null: keep the saved ones. Then grades it (a failed grading stays "submitted" and is retried). */
function submitCodingRow_(testId, answers, remark, optKey, payload, noGrade) {
  withLock_(function () {
    var row = codingRowById_(testId);
    if (!row || row.status !== "in_progress") return;
    var update = { status: "submitted", submittedAt: new Date().toISOString() };
    if (answers) update.answersJson = JSON.stringify(cleanCodingAnswers_(answers));
    if (remark) update.proctorRemarks = (row.proctorRemarks ? row.proctorRemarks + " || " : "") + remark;
    var ev = ctEvents_(row, payload);
    if (ev) update.proctorEvents = ev;
    updateRow_(CT_SHEET_, "testId", testId, update);
  });
  if (noGrade) return null; // the background grader (gradePendingCodingTests_) marks it
  return gradeCodingRow_(testId, optKey);
}

/**
 * Student left full screen / the tab (or closed it) on the results screen of a part that still had a
 * reattempt: the reattempt is removed and the graded score stands (they could ask an AI meanwhile).
 */
function forfeitCodingReattempt_(caller, payload) {
  var usn = String(caller.usn || "").trim().toUpperCase();
  return withLock_(function () {
    var row = findCodingTest_(usn, ctPart_(payload && payload.part));
    if (!row || (row.status !== "graded" && row.status !== "submitted") || hasCellValue_(row.reattemptLost)) return { success: true, changed: false };
    var when = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 16).replace("T", " ") + " IST";
    var line = "Reattempt removed: " + String(payload && payload.reason || "left the test window").slice(0, 40) + " on the results screen, " + when + ".";
    updateRow_(CT_SHEET_, "testId", row.testId, { reattemptLost: new Date().toISOString(),
      proctorRemarks: (row.proctorRemarks ? row.proctorRemarks + " || " : "") + line });
    return { success: true, changed: true };
  });
}

/** Student left the test window: warnings 1..limit-1, the last one submits the test. */
function reportCodingTabSwitch_(caller, payload) {
  var usn = String(caller.usn || "").trim().toUpperCase();
  var res = withLock_(function () {
    var row = findCodingTest_(usn, ctPart_(payload && payload.part));
    if (row && row.status === "in_progress" && !partCfg_(row).proctored) return { counted: false, ended: false, count: 0 }; // e.g. Part C
    if (!row || row.status !== "in_progress") return { counted: false, ended: true, count: row ? Number(row.tabSwitches || 0) : 0 };
    var count = Number(row.tabSwitches || 0) + 1;
    // final: the student's screen counted the last warning (a busy server may have missed one): end it.
    if (payload && payload.final === true) count = Math.max(count, MT_TAB_SWITCH_LIMIT_);
    var when = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 16).replace("T", " ") + " IST";
    var line = "Left the test window " + count + " time(s); last: " + String(payload && payload.reason || "tab switch").slice(0, 40) + ", " + when + ".";
    var update = { tabSwitches: count, proctorRemarks: line };
    if (payload && payload.answers) update.answersJson = JSON.stringify(cleanCodingAnswers_(payload.answers));
    var ev = ctEvents_(row, payload);
    if (ev) update.proctorEvents = ev;
    updateRow_(CT_SHEET_, "testId", row.testId, update);
    return { counted: true, count: count, ended: count >= MT_TAB_SWITCH_LIMIT_, testId: row.testId };
  });
  if (res.counted && res.ended) {
    // Ended at once; AI marking here made the student wait (or time out and keep working) on the last warning.
    submitCodingRow_(res.testId, null, "Test ended automatically: left the test window " + res.count + " times.", payload && payload.optKey, null, true);
  }
  return { success: true, counted: res.counted, count: res.count, limit: MT_TAB_SWITCH_LIMIT_, ended: res.ended };
}

/** MCQs are marked here; code and SQL by the AI in one request. Nothing written there: 0 without the AI. */
function gradeCodingRow_(testId, optKey) {
  var row = codingRowById_(testId);
  if (!row || row.status !== "submitted") return row;
  var tasks = parseJsonOr_(row.tasksJson, []);
  var answers = cleanCodingAnswers_(parseJsonOr_(row.answersJson, []));
  var grades = tasks.map(function (t, i) {
    if (t.type !== "mcq") return null;
    var a = String(answers[i] || "").trim(), right = a !== "" && Number(a) === Number(t.correctIndex);
    return { score: right ? taskMarks_(t) : 0, feedback: a === "" ? "Not answered." : right ? "Correct." : "Not correct." };
  });
  // Part C: the code left exactly as given (spaces ignored) = 0 without the AI.
  var squash = function (x) { return String(x || "").replace(/\s+/g, ""); };
  tasks.forEach(function (t, i) {
    if (t.type === "mod" && squash(answers[i]) === squash(t.starterCode || t.snippet)) grades[i] = { score: 0, feedback: "The code was not changed." };
  });
  // Part D: marked by running every test (hidden ones too), no AI. Runner down: stays "submitted" and is retried.
  var runDown = "";
  tasks.forEach(function (t, i) {
    if (t.type !== "debug") return;
    if (!String(answers[i] || "").trim() || squash(answers[i]) === squash(t.buggyCode)) { grades[i] = { score: 0, feedback: "The code was not changed." }; return; }
    var runs = runTaskExamples_(t, answers[i], row.teamId, true);
    if (runs.some(function (r) { return !r.ran; })) { runDown = "code runner: " + String((runs.filter(function (r) { return !r.ran; })[0] || {}).error || "").slice(0, 150); return; }
    var passed = runs.filter(function (r) { return r.passed; }).length;
    grades[i] = { score: roundHalf_(taskMarks_(t) * passed / runs.length, taskMarks_(t)), feedback: passed + " of " + runs.length + " tests passed (the hidden tests included).",
      runs: runs.map(function (r, k) { // hidden tests: only whether they passed
        var shown = k < 2;
        return { input: shown ? String(r.input || "").slice(0, 300) : "(hidden test)", expected: shown ? String(r.expected || "").slice(0, 300) : "", ran: r.ran, passed: r.passed,
          output: shown ? String(r.output || "").slice(0, 600) : "", error: shown ? String(r.error || "").slice(0, 600) : "" };
      }) };
  });
  if (runDown) {
    updateRow_(CT_SHEET_, "testId", testId, { gradeError: runDown });
    try { ensureGraderTrigger_(); } catch (te) {}
    return codingRowById_(testId);
  }
  // Part E: no checked commit = 0 without the AI
  tasks.forEach(function (t, i) { if (t.type === "commit" && !(parseJsonOr_(answers[i], {}) || {}).sha) grades[i] = { score: 0, feedback: "No commit was checked." }; });
  var aiIdx = tasks.map(function (t, i) { return i; }).filter(function (i) { return tasks[i].type !== "mcq" && !grades[i]; });
  var written = aiIdx.filter(function (i) { return String(answers[i] || "").trim() && String(answers[i]).trim() !== String(tasks[i].starterCode || "").trim(); });
  // Choice tasks: every one written is marked and the best "pick" count (fewer written: the next ones get 0).
  var choiceIdx = aiIdx.filter(function (i) { return tasks[i].choice; });
  var pick = choiceIdx.length ? Number(tasks[choiceIdx[0]].pick || 1) : 0;
  var chosen = written.filter(function (i) { return tasks[i].choice; });
  choiceIdx.forEach(function (i) { if (chosen.length < pick && chosen.indexOf(i) === -1) chosen.push(i); });
  aiIdx = aiIdx.filter(function (i) {
    if (!tasks[i].choice || chosen.indexOf(i) !== -1) return true;
    grades[i] = { score: 0, feedback: "Not chosen." };
    return false;
  });
  written = written.filter(function (i) { return aiIdx.indexOf(i) !== -1; });
  var error = "";
  if (!written.length) {
    aiIdx.forEach(function (i) { grades[i] = { score: 0, feedback: "No code was written." }; });
  } else {
    var aiGrades = null, keys = geminiKeyCandidates_(optKey, row.teamId, true);
    var aiTasks = aiIdx.map(function (i) {
      var t = tasks[i];
      if (t.type === "mcq" || t.type === "mod" || t.type === "commit" || !compilerFor_(t.language) || String(answers[i] || "").trim() === String(t.starterCode || "").trim()) return t;
      try { return Object.assign({}, t, { runs: runTaskExamples_(t, answers[i], row.teamId) }); } catch (e) { return t; } // run results help the AI; never block grading
    }), aiAnswers = aiIdx.map(function (i) { // Part E: the commit's message and diff
      if (tasks[i].type !== "commit") return answers[i];
      var c = parseJsonOr_(answers[i], {}) || {};
      return "Commit " + c.sha + " by " + c.author + " (" + c.date + "): " + c.message + "\n" + c.patch;
    });
    for (var k = 0; k < keys.length && k < 4 && !aiGrades; k++) {
      try { aiGrades = callGeminiGradeCoding_(aiTasks, aiAnswers, keys[k], k < Math.min(keys.length, 4) - 1); } catch (e) { error = String(e.message || e).slice(0, 200); }
    }
    if (!keys.length) error = "no Gemini API key available";
    if (!aiGrades) {
      updateRow_(CT_SHEET_, "testId", testId, { gradeError: error || "AI grading failed" });
      try { ensureGraderTrigger_(); } catch (te) {}
      return codingRowById_(testId);
    }
    aiIdx.forEach(function (i, j) {
      grades[i] = aiGrades[j];
      if (aiTasks[j].runs) grades[i].runs = aiTasks[j].runs.map(function (r) { // the run log, shown to the student and staff
        return { input: String(r.input || "").slice(0, 300), expected: String(r.expected || "").slice(0, 300), ran: r.ran, passed: r.passed,
          output: String(r.output || "").slice(0, 600), error: String(r.error || "").slice(0, 600) };
      });
    });
  }
  // Best "pick" of the choice tasks count; the others keep their mark for the record but add 0.
  var marked = tasks.map(function (t, i) { return i; }).filter(function (i) { return tasks[i].choice && grades[i] && grades[i].feedback !== "Not chosen."; })
    .sort(function (a, b) { return grades[b].score - grades[a].score || a - b; });
  marked.slice(pick).forEach(function (i) {
    grades[i] = { score: 0, notCounted: grades[i].score, runs: grades[i].runs,
      feedback: "Not counted: only your best " + pick + " coding answers count (this one scored " + grades[i].score + "). " + grades[i].feedback };
  });
  var total = grades.reduce(function (s, g) { return s + g.score; }, 0);
  updateRow_(CT_SHEET_, "testId", testId, { gradesJson: JSON.stringify(grades), score: total, status: "graded",
    gradedAt: new Date().toISOString(), gradeError: "" });
  return codingRowById_(testId);
}

/** Background grader (runVivaGrader): tests whose grading failed earlier. */
function gradePendingCodingTests_(deadline) {
  var graded = 0, remaining = 0;
  var sheet = getMasterSpreadsheet_().getSheetByName(CT_SHEET_);
  if (!sheet) return { graded: 0, remaining: 0 };
  var all = getSheetRows_(CT_SHEET_) || [];
  all.forEach(function (r) {
    if (r.status === "in_progress") {
      var key = String(r.studentUsn || "").trim().toUpperCase();
      var done = all.some(function (o) { return o !== r && String(o.studentUsn || "").trim().toUpperCase() === key && o.part === r.part && (o.status === "graded" || o.status === "submitted" || (o.status === "in_progress" && String(o.startedAt) < String(r.startedAt))); }); // the first one is the real attempt
      if (done) { updateRow_(CT_SHEET_, "testId", r.testId, { status: "replaced", gradeError: "Stray extra row: the student already finished this part." }); return; }
      if (Date.now() <= codingDeadline_(r) + CT_GRACE_MS_) { remaining++; return; } // still writing: keep the grader on until it ends
    }
    if (r.status === "in_progress") { // time over and never submitted: submitted as it is (blank answers score 0)
      submitCodingRow_(r.testId, null, "Time over: submitted automatically.");
      r = codingRowById_(r.testId);
    }
    if (r.status !== "submitted") return;
    if (Date.now() > deadline) { remaining++; return; }
    var after = gradeCodingRow_(r.testId);
    if (after && after.status === "graded") graded++; else remaining++;
  });
  return { graded: graded, remaining: remaining };
}

function roundHalf_(n, max) {
  return Math.round(Math.max(0, Math.min(max, Number(n) || 0)) * 2) / 2;
}

function callGeminiGradeCoding_(tasks, answers, apiKey, noGroq) {
  var parts = tasks.map(function (t, i) {
    if (t.type === "commit") return "=== TASK " + (i + 1) + " (CHANGE made on GitHub in their file " + t.file + ", out of " + taskMarks_(t) + ") ===\n" +
      "Change asked for:\n" + t.prompt + "\nORIGINAL code (before the change):\n" + (t.snippet || "") + "\n" +
      "What the change must do:\n- " + (t.rubric || []).join("\n- ") + "\n" +
      "THE STUDENT'S COMMIT (git diff: lines starting with + were added, - removed):\n" + String(answers[i] || "").slice(0, CT_MAX_CODE_CHARS_);
    if (t.type === "mod") return "=== TASK " + (i + 1) + " (MODIFY code from their file " + t.file + ", out of " + taskMarks_(t) + ") ===\n" +
      "Change asked for:\n" + t.prompt + "\nORIGINAL code from their repository (the part the change is about; the student was given the whole file and returns the whole file, judge only this change):\n" + (t.snippet || "") + "\n" +
      "What the changed code must do:\n- " + (t.rubric || []).join("\n- ") + "\n" +
      "THE STUDENT'S CHANGED CODE:\n" + String(answers[i] || "").slice(0, CT_MAX_CODE_CHARS_);
    return "=== TASK " + (i + 1) + " (" + t.type + ", " + (t.language || "") + ", file " + (t.file || "-") + ", out of " + taskMarks_(t) + ") ===\n" +
      "Task given to the student:\n" + t.prompt + "\n" +
      (t.starterCode ? "Code shown to the student:\n" + t.starterCode + "\n" : "") +
      "Reference solution (may be in another language; judge the student's code in " + (t.language || "its language") + "):\n" + (t.modelAnswer || "") + "\n" +
      "What a correct answer must do:\n- " + (t.rubric || []).join("\n- ") + "\n" +
      "STUDENT'S CODE:\n" + (String(answers[i] || "").trim() || "(nothing written)") +
      (t.runs && t.runs.some(function (r) { return r.ran; }) ? "\nRESULT OF RUNNING IT ON THE EXAMPLES:\n" + t.runs.map(function (r, k) {
        return "Example " + (k + 1) + ": " + (r.passed ? "PASSED" : "FAILED") + "; printed: " + String(r.output).slice(0, 300) + (r.error ? "; error: " + String(r.error).slice(0, 300) : "");
      }).join("\n") : "") +
      (t.runs && t.runs.length && !t.runs.some(function (r) { return r.ran; }) ? "\nThe code runner was not available for this answer. That is not the student's fault: judge by reading." : "") +
      (t.note ? "\nNOTE: " + t.note : "");
  });
  var prompt = "You are grading a proctored coding test of 5th-semester B.E. CSE (AI) students. The tasks come from their own team's project.\n" +
    "The code is NOT run: judge by reading it. Grade each task out of the marks shown for it, in steps of 0.5:\n" +
    "- full marks: logic correct for all cases in the rubric; tiny slips (a missing semicolon, a typo in a name) do not lose marks.\n" +
    "- about 60-80%: main logic right, an edge case or one rubric point missing.\n" +
    "- about 20-40%: partly right idea, but it would not work as asked.\n" +
    "- 0: empty, unrelated, only the given code copied back, or only comments.\n" +
    "Any correct approach counts, not only the reference solution. When run results are given, use them: all examples passed and the logic is general = full marks; " +
    "a compile or runtime error loses marks unless it is a tiny slip.\n" +
    "For a GITHUB COMMIT task: judge only the diff; full marks if it makes exactly the asked change in the right file and still works; 0 if the diff does not make the asked change (other files, unrelated edits).\n" +
    "For a MODIFY task: compare the changed code with the original; full marks if exactly the asked change was made and the code still works; less if only partly changed or it broke something; 0 if the asked change is not there.\n" +
    "Feedback: one or two plain sentences to the student: what was right and what was missing.\n\n" + parts.join("\n\n");
  var payload = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: { type: "OBJECT", properties: { grades: { type: "ARRAY", items: { type: "OBJECT",
        properties: { score: { type: "NUMBER" }, feedback: { type: "STRING" } }, required: ["score", "feedback"] } } }, required: ["grades"] }
    }
  };
  var res = callGeminiApiCascade_(payload, apiKey, { deadlineMs: 90000, noGroq: noGroq });
  var out = (parseGeminiJson_(res.text) || {}).grades || [];
  if (out.length < tasks.length) throw new Error("AI returned " + out.length + " grades for " + tasks.length + " tasks");
  return tasks.map(function (t, i) {
    var blank = !String(answers[i] || "").trim();
    return { score: blank ? 0 : roundHalf_(out[i].score, taskMarks_(t)), feedback: blank ? "No code was written." : String(out[i].feedback || "").slice(0, 600) };
  });
}

/** HOD / faculty: every Coding Test with code and marks (faculty: only the teams they guide). */
function getCodingTestResults_(caller) {
  ensureCodingTestTable_();
  var rows = getSheetRows_(CT_SHEET_) || [];
  if (caller.role !== "HOD") {
    rows = rows.filter(function (r) { try { return callerCanAccessTeam_(caller, r.teamId); } catch (e) { return false; } });
  }
  // Per student and part, one attempt counts: the current one while it is still open or being graded,
  // then the best graded one (reattempts and an earlier round included).
  var best = {};
  rows.forEach(function (r) {
    var k = String(r.studentUsn || "").trim().toUpperCase() + "|" + r.part, b = best[k];
    var open = r.status === "in_progress" || r.status === "submitted", done = r.status === "graded" || r.status === "replaced" || r.status === "earlier";
    if (open) best[k] = { id: r.testId, open: true };
    else if (done && !(b && b.open) && (!b || Number(r.score || 0) >= b.score)) best[k] = { id: r.testId, score: Number(r.score || 0) };
  });
  return {
    success: true,
    tests: rows.map(function (r) {
      var tasks = parseJsonOr_(r.tasksJson, []), answers = parseJsonOr_(r.answersJson, []), grades = parseJsonOr_(r.gradesJson, []);
      return {
        testId: r.testId, part: String(r.part || ""), partName: partCfg_(r).name, teamId: r.teamId, studentUsn: r.studentUsn, studentName: r.studentName || lookupStudentNameByUsn_(r.studentUsn),
        maxScore: maxCodingScore_(tasks), startedAt: r.startedAt, submittedAt: r.submittedAt, status: r.status, score: r.status === "graded" || r.status === "replaced" || r.status === "earlier" ? Number(r.score || 0) : null,
        counted: (best[String(r.studentUsn || "").trim().toUpperCase() + "|" + r.part] || {}).id === r.testId,
        tabSwitches: Number(r.tabSwitches || 0), proctorRemarks: String(r.proctorRemarks || ""), gradeError: String(r.gradeError || ""),
        events: parseJsonOr_(r.proctorEvents, {}) || {},
        tasks: tasks.map(function (t, i) {
          return { type: t.type, title: t.title, file: t.file, language: t.language, prompt: t.prompt, starterCode: t.starterCode,
            options: t.options, correctIndex: t.correctIndex, marks: taskMarks_(t), snippet: t.snippet || "",
            modelAnswer: t.modelAnswer, answer: answers[i] || "", score: grades[i] ? grades[i].score : null, feedback: grades[i] ? grades[i].feedback : "", runs: grades[i] && grades[i].runs || [] };
        })
      };
    })
  };
}

/** HOD: deletes one student's Coding Test so they can take it again with new tasks. */
function deleteCodingTest_(caller, payload) {
  var testId = String(payload && payload.testId || "");
  return withLock_(function () {
    var table = readTableValues_(CT_SHEET_);
    var col = table.values[0].indexOf("testId");
    for (var i = 1; i < table.values.length; i++) {
      if (String(table.values[i][col]) === testId) {
        table.sheet.deleteRow(i + 1);
        invalidateTable_(CT_SHEET_);
        return { success: true };
      }
    }
    throw new Error("Coding Test not found.");
  });
}

/**
 * Run from the Apps Script editor (Run > checkGroqConsistency): grades the same two sample answers 5 times
 * with Groq and 5 times with Gemini and logs each score, the spread, and failed or unreadable replies.
 */
/** Owner, from the editor: why does Run fail? Runs a tiny program per language and logs the answer. */
function checkCodeRunner() {
  assertOwnerContext_();
  var key = PropertiesService.getScriptProperties().getProperty("ONLINE_COMPILER_KEY");
  Logger.log("ONLINE_COMPILER_KEY: " + (key ? "set (" + key.length + " characters)" : "MISSING - add it in Project Settings > Script Properties"));
  var tries = [["python", "print(int(input()) * 2)", "21"], ["java", "import java.util.*;\npublic class Main { public static void main(String[] a) { System.out.println(new Scanner(System.in).nextInt() * 2); } }", "21"],
    ["sql", "CREATE TABLE t(x INT); INSERT INTO t VALUES (42); SELECT x FROM t;", ""]];
  var out = tries.map(function (t) {
    var r; try { r = runCodeOnline_(t[0], t[1], t[2]); } catch (e) { r = { ok: false, error: "Exception: " + e.message }; }
    var line = t[0] + ": " + (r.ok ? "ran, exit " + r.exitCode + ", output " + JSON.stringify(r.output) + (r.error ? ", error " + r.error : "") : "FAILED - " + r.error);
    Logger.log(line);
    return line;
  });
  return out;
}

function checkGroqConsistency() {
  assertOwnerContext_();
  var tasks = [{ type: "code", language: "Python", marks: 10, prompt: "Read n, then n sorted integers, then a target. Print the index of target using binary search, or -1.",
    modelAnswer: "n=int(input());a=list(map(int,input().split()));t=int(input())\nlo,hi=0,n-1\nwhile lo<=hi:\n m=(lo+hi)//2\n if a[m]==t: print(m);break\n if a[m]<t: lo=m+1\n else: hi=m-1\nelse: print(-1)",
    rubric: ["halves the range each step", "prints -1 when not found", "handles 1 element"] }];
  tasks.push(JSON.parse(JSON.stringify(tasks[0])));
  var answers = [tasks[0].modelAnswer, // correct
    "n=int(input());a=list(map(int,input().split()));t=int(input())\nlo,hi=0,n-1\nwhile lo<hi:\n m=(lo+hi)//2\n if a[m]==t: print(m);break\n if a[m]<t: lo=m+1\n else: hi=m-1"]; // misses last element and never prints -1
  var orig = callGeminiApiCascade_, out = [];
  function runs(label, viaGroq) {
    var scores = [[], []], fails = 0;
    for (var k = 0; k < 5; k++) {
      try {
        if (viaGroq) callGeminiApiCascade_ = function (payload) {
          var results = [null]; groqFallback_([payload], [0], results, [[]], "");
          if (!results[0] || !results[0].ok) throw new Error("Groq failed");
          return results[0];
        };
        var g = callGeminiGradeCoding_(tasks, answers, geminiKeyCandidates_()[0], true);
        scores[0].push(g[0].score); scores[1].push(g[1].score);
      } catch (e) { fails++; Logger.log(label + " run " + (k + 1) + " failed: " + e.message); }
      finally { callGeminiApiCascade_ = orig; }
      Utilities.sleep(viaGroq ? 15000 : 2000); // Groq free plan: 8K tokens a minute
    }
    var line = function (s) { return s.length ? s.join(", ") + "  (spread " + (Math.max.apply(null, s) - Math.min.apply(null, s)) + ")" : "-"; };
    out.push(label + "\n  correct answer:  " + line(scores[0]) + "\n  buggy answer:    " + line(scores[1]) + "\n  failed runs: " + fails + " of 5");
  }
  runs("GROQ (" + String(PropertiesService.getScriptProperties().getProperty("GROQ_MODEL") || GROQ_DEFAULT_MODEL_) + ")", true);
  runs("GEMINI", false);
  Logger.log(out.join("\n\n"));
  return out.join("\n\n");
}

/* ---------- Clean-up after the 16 Dec test (owner, from the editor) ---------- */

/** Owner: one test saved on several lines (a write landed one line off) -> the best line stays, the copies become "replaced". Backs up first. */
function repairStage3Rows() { assertOwnerContext_(); return repairStage3Rows_(); }
function repairStage3Rows_() {
  return withLock_(function () {
    var table = readTableValues_(CT_SHEET_), v = table.values, h = v[0], col = {}, byId = {};
    h.forEach(function (n, i) { col[n] = i; });
    var get = function (i, n) { return String(v[i][col[n]] == null ? "" : v[i][col[n]]); };
    for (var i = 1; i < v.length; i++) if (get(i, "testId")) (byId[get(i, "testId")] = byId[get(i, "testId")] || []).push(i);
    var rank = { graded: 0, submitted: 1, in_progress: 2 }, fixed = [];
    var better = function (a, b) { // graded first, then the higher score, then the newer
      var ra = rank[get(a, "status")], rb = rank[get(b, "status")];
      return (ra == null ? 3 : ra) - (rb == null ? 3 : rb) || Number(get(b, "score") || 0) - Number(get(a, "score") || 0) || (get(a, "submittedAt") < get(b, "submittedAt") ? 1 : -1);
    };
    var ids = Object.keys(byId).filter(function (id) { return byId[id].length > 1; });
    if (ids.length) table.sheet.copyTo(getMasterSpreadsheet_()).setName("CodingTests_backup_" + Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyyMMdd_HHmmss"));
    ids.forEach(function (id) {
      byId[id].slice().sort(better).slice(1).forEach(function (i, k) {
        v[i][col.testId] = id + "_dup" + (k + 1); // its own id, so later saves always reach the kept line
        v[i][col.status] = "replaced";
        v[i][col.gradeError] = "Copy of " + id + " (saved twice by mistake).";
        table.sheet.getRange(i + 1, 1, 1, h.length).setValues([v[i]]);
        fixed.push(id);
      });
    });
    invalidateTable_(CT_SHEET_);
    // Only a look: students whose part may have been written over (compare with File > Version history)
    var seen = {}, check = [];
    for (i = 1; i < v.length; i++) {
      var p = get(i, "part"), u = get(i, "studentUsn");
      if (!p || isMockP_(p) || !u) continue;
      seen[u] = seen[u] || {};
      if (seen[u][p] !== "ok") seen[u][p] = get(i, "status") === "replaced" ? "replaced" : "ok";
    }
    Object.keys(seen).forEach(function (u) {
      ["A", "B", "C"].forEach(function (p) { if (seen[u][p] === "replaced") check.push(u + " part " + p + ": only old attempts left"); });
      if (!seen[u].A) check.push(u + " part A: no row");
      if (seen[u].C && !seen[u].B) check.push(u + " part B: no row");
    });
    try { ensureGraderTrigger_(); } catch (e) {} // a kept "submitted" line is marked by the background grader
    Logger.log("Copies retired: " + fixed.length + " (" + ids.length + " tests). Please check:\n" + (check.join("\n") || "nobody"));
    return { retired: fixed.length, tests: ids.length, check: check };
  });
}

/** Why a marked Part B answer may have been failed by OUR question or runner, or "". */
function partBFault_(t, grade) {
  var ex = t.examples || [], why = [], sql = t.type === "sql", runs = grade.runs || [];
  if (runs.length && runs.every(function (r) { return r.passed; })) return "";
  if (sql && !/create\s+table/i.test(t.starterCode || "")) why.push("the SQL question had no tables");
  if (!sql && ex.some(function (e) { return rqInputIsCode_(e.input); })) why.push("the example input was not real input");
  if (!sql && !rqReadsAndPrints_(t.language, t.starterCode)) why.push("the template did not read input or print");
  if (ex.some(function (e) { return /EXPLANATION|actual output|expected format|function returns|correctly|\bbecomes\b|\(and |sorted by|ordered by|ordered from|filtered/i.test(String(e.output)); })) why.push("the expected output had text in it");
  if (runs.some(function (r) { return !r.ran; })) why.push("the code runner did not work");
  return why.join("; ");
}

/** Owner: lists the Part B answers our faults may have cost marks. Changes nothing. */
function previewRegradeFaultyPartB() { assertOwnerContext_(); return regradeFaultyPartB_(false); }
/** Owner: marks those answers again by reading them, without the faulty run results. A mark can only go up. Run again if it says some are left. */
function regradeFaultyPartB() { assertOwnerContext_(); return regradeFaultyPartB_(true); }
function regradeFaultyPartB_(apply) {
  var until = Date.now() + 240000, list = [], left = 0;
  (getSheetRows_(CT_SHEET_) || []).filter(function (r) { return r.part === "B" && r.status === "graded"; }).forEach(function (r) {
    var tasks = parseJsonOr_(r.tasksJson, []), answers = cleanCodingAnswers_(parseJsonOr_(r.answersJson, [])), grades = parseJsonOr_(r.gradesJson, []);
    var todo = [];
    tasks.forEach(function (t, i) {
      var g = grades[i], a = String(answers[i] || "").trim();
      if (!g || g.rechecked !== undefined || g.feedback === "Not chosen." || !a || a === String(t.starterCode || "").trim() || Number(g.score) >= taskMarks_(t)) return;
      var why = partBFault_(t, g);
      if (why) todo.push({ i: i, why: why });
    });
    if (!todo.length) return;
    var line = function (x, now) { return { student: r.studentUsn, team: r.teamId, testId: r.testId, question: x.i + 1, old: Number(grades[x.i].score), now: now, why: x.why }; };
    if (!apply) { todo.forEach(function (x) { list.push(line(x)); }); return; }
    if (Date.now() > until) { left += todo.length; return; }
    var fresh = null, keys = geminiKeyCandidates_(null, r.teamId, true);
    for (var k = 0; k < keys.length && k < 3 && !fresh; k++) {
      try {
        fresh = callGeminiGradeCoding_(todo.map(function (x) {
          return Object.assign({}, tasks[x.i], { note: "this question was faulty on our side (" + x.why + "). Judge only whether the student's logic solves the task described; do not take marks for input reading, printing or output format." });
        }), todo.map(function (x) { return answers[x.i]; }), keys[k], true);
      } catch (e) { Logger.log(r.testId + ": " + e.message); }
    }
    if (!fresh) { left += todo.length; return; }
    todo.forEach(function (x, j) {
      var g = grades[x.i], old = Number(g.score) || 0, up = fresh[j].score > old;
      list.push(line(x, up ? fresh[j].score : old));
      if (up) { g.score = fresh[j].score; g.feedback = fresh[j].feedback + " (Marked again: " + x.why + ".)"; }
      g.rechecked = old; // the mark before; also: never marked again
    });
    updateRow_(CT_SHEET_, "testId", r.testId, { gradesJson: JSON.stringify(grades), score: grades.reduce(function (s, g) { return s + (Number(g && g.score) || 0); }, 0) });
  });
  Logger.log((apply ? "Marked again: " : "Would be marked again: ") + list.length + (left ? ", left for the next run: " + left : "") + "\n" +
    list.map(function (x) { return x.team + " " + x.student + " Q" + x.question + ": " + x.old + (apply ? " -> " + x.now : "") + " (" + x.why + ")"; }).join("\n"));
  return { list: list, left: left };
}

/**
 * Student (Part E): checks the commit they made on GitHub and keeps it as their answer.
 * It must be in the team's repository, made after this part started (and before it ended), and not used by anyone else.
 * shortcut: the commit date comes from the student's git and could be faked, and the author is not proven (no GitHub
 * usernames saved); staff see both. Upgrade: save each student's GitHub login and compare.
 */
function checkGithubCommit_(caller, payload) {
  var usn = String(caller.usn || "").trim().toUpperCase();
  var row = findCodingTest_(usn, ctPart_(payload && payload.part));
  if (!row || row.status !== "in_progress") throw new Error("This part is not open. Go back and open it again.");
  if (Date.now() > codingDeadline_(row) + CT_GRACE_MS_) throw new Error("Time is over for this part.");
  var tasks = parseJsonOr_(row.tasksJson, []), idx = -1;
  tasks.forEach(function (t, i) { if (t.type === "commit" && idx < 0) idx = i; });
  if (idx < 0) throw new Error("This part has no GitHub task.");
  var link = String(payload && payload.link || "").trim();
  var m = link.match(/\/commit\/([0-9a-f]{7,40})/i) || link.match(/^([0-9a-f]{7,40})$/i);
  if (!m) throw new Error("Paste the link of your commit (https://github.com/<owner>/<repo>/commit/<id>) or its id.");
  var team = parseGithubRepo_(teamRepoUrl_(row.teamId));
  if (!team) throw new Error("Your team's GitHub link is not saved. Ask your team lead to add it in Stage 3.");
  var given = /github\.com/i.test(link) ? parseGithubRepo_(link) : null;
  if (given && (given.owner.toLowerCase() !== team.owner.toLowerCase() || given.repo.toLowerCase() !== team.repo.toLowerCase())) {
    throw new Error("This commit is not in your team's repository (" + team.owner + "/" + team.repo + ").");
  }
  var req = githubRequest_("/repos/" + team.owner + "/" + team.repo + "/commits/" + m[1]);
  var res = UrlFetchApp.fetch(req.url, req), code = res.getResponseCode();
  if (code === 404 || code === 422) throw new Error("No such commit in " + team.owner + "/" + team.repo + ". Push it first, then paste its link.");
  if (code !== 200) throw new Error("GitHub could not be read: " + githubError_(code) + ". Try again in a minute.");
  var c = JSON.parse(res.getContentText()), info = c.commit || {};
  var when = Math.max(Date.parse((info.author || {}).date || "") || 0, Date.parse((info.committer || {}).date || "") || 0);
  if (when < Date.parse(String(row.startedAt)) - CT_GRACE_MS_) throw new Error("This commit was made before your Part E started. Make the change now and commit it.");
  if (when > codingDeadline_(row) + CT_GRACE_MS_) throw new Error("This commit was made after the time for this part.");
  var sha = String(c.sha || "");
  var used = (getSheetRows_(CT_SHEET_) || []).some(function (r) {
    return r.testId !== row.testId && baseP_(r.part) === "E" && String(r.answersJson || "").indexOf(sha) !== -1;
  });
  if (used) throw new Error("This commit was already handed in by another student. Each student makes their own commit.");
  var files = c.files || [];
  var out = { sha: sha, url: String(c.html_url || ""), author: String((c.author && c.author.login) || (info.author || {}).name || ""),
    date: new Date(when).toISOString(), message: String(info.message || "").slice(0, 300),
    files: files.slice(0, 30).map(function (f) { return f.filename; }),
    patch: files.map(function (f) { return "--- " + f.filename + " (" + f.status + ", +" + f.additions + " -" + f.deletions + ")\n" + (f.patch || "(no text diff)"); })
      .join("\n\n").slice(0, 6000) }; // the JSON answer must stay under CT_MAX_CODE_CHARS_
  withLock_(function () {
    var fresh = codingRowById_(row.testId);
    if (!fresh || fresh.status !== "in_progress") throw new Error("This part was already submitted.");
    var answers = cleanCodingAnswers_(parseJsonOr_(fresh.answersJson, []));
    while (answers.length < tasks.length) answers.push("");
    answers[idx] = JSON.stringify(out);
    updateRow_(CT_SHEET_, "testId", row.testId, { answersJson: JSON.stringify(answers) });
  });
  return { success: true, commit: out, index: idx };
}
