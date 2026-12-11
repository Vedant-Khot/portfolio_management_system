/**
 * Stage 3 GitHub test (AI Mentor Stage 3): the team's set from RepoQuestions.js, 10 MCQs (1 mark each, marked here)
 * + 3 code choices ("choice" tasks) of which the student answers ONE (10 marks), 20 marks. Students can run their code on the
 * examples (onlinecompiler.io, key in Script Property ONLINE_COMPILER_KEY); at grading the examples are run and the results go to the AI. Proctored editor; the AI grades the
 * code and SQL by reading it (nothing is run). Correct options and model answers never reach the student.
 */

var CT_SHEET_ = "CodingTests";
var CT_COLUMNS_ = ["testId", "teamId", "studentUsn", "studentName", "startedAt", "tasksJson", "answersJson",
  "gradesJson", "score", "status", "submittedAt", "gradedAt", "tabSwitches", "proctorRemarks", "gradeError"];
var CT_MINUTES_ = 45;
var CT_GRACE_MS_ = 2 * 60 * 1000;          // late saves still accepted (slow network)
var CT_MARKS_PER_TASK_ = 2.5;          // old 4-task tests only (no "marks" on their tasks)
var CT_MAX_CODE_CHARS_ = 8000;
var CT_MAX_ATTEMPTS_ = 2;                  // first attempt + 1 reattempt; the latest attempt's score counts

function codingAttempts_(usn) {
  return (getSheetRows_(CT_SHEET_) || []).filter(function (r) { return String(r.studentUsn || "").trim().toUpperCase() === usn; }).length;
}

/** Student: after a graded test, start once more (the old test stays for staff as "replaced"). */
function reattemptCodingTest_(caller, payload) {
  var usn = String(caller.usn || "").trim().toUpperCase();
  withLock_(function () {
    var row = findCodingTest_(usn);
    if (!row || row.status !== "graded") throw new Error("You can reattempt only after your test is graded.");
    if (codingAttempts_(usn) >= CT_MAX_ATTEMPTS_) throw new Error("You have already used your reattempt.");
    updateRow_(CT_SHEET_, "testId", row.testId, { status: "replaced" });
  });
  return getCodingTest_(caller, payload);
}

function ensureCodingTestTable_() {
  var ss = getMasterSpreadsheet_();
  var sheet = ss.getSheetByName(CT_SHEET_);
  if (!sheet) sheet = ss.insertSheet(CT_SHEET_);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, CT_COLUMNS_.length).setValues([CT_COLUMNS_]);
    sheet.setFrozenRows(1);
    invalidateTable_(CT_SHEET_);
  }
}

function taskMarks_(t) { return Number(t && t.marks) || CT_MARKS_PER_TASK_; }
function maxCodingScore_(tasks) {
  var best = 0; // choice tasks: only one is answered, so it counts once
  return tasks.reduce(function (s, t) { if (t.choice) { best = Math.max(best, taskMarks_(t)); return s; } return s + taskMarks_(t); }, 0) + best;
}

function findCodingTest_(usn) {
  var rows = getSheetRows_(CT_SHEET_) || [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].studentUsn || "").trim().toUpperCase() === usn && rows[i].status !== "replaced") return rows[i];
  }
  return null;
}

function parseJsonOr_(raw, fallback) {
  try { var v = JSON.parse(raw); return v == null ? fallback : v; } catch (e) { return fallback; }
}

function codingDeadline_(row) {
  return Date.parse(String(row.startedAt || "")) + CT_MINUTES_ * 60000;
}

/** What the student sees: tasks without the model answer and rubric. */
function codingView_(row) {
  var tasks = parseJsonOr_(row.tasksJson, []);
  var grades = parseJsonOr_(row.gradesJson, []);
  var done = row.status !== "in_progress";
  return {
    success: true,
    open: true,
    testId: row.testId,
    status: row.status,
    minutes: CT_MINUTES_,
    secondsLeft: done ? 0 : Math.max(0, Math.round((codingDeadline_(row) - Date.now()) / 1000)),
    tasks: tasks.map(function (t) {
      return { type: t.type, title: t.title, file: t.file, language: t.language, prompt: t.prompt, starterCode: t.starterCode,
        options: t.options, marks: taskMarks_(t), choice: Boolean(t.choice), examples: t.examples || [], constraints: t.constraints || [] };
    }),
    answers: parseJsonOr_(row.answersJson, []),
    grades: row.status === "graded" ? grades : [],
    score: row.status === "graded" ? Number(row.score || 0) : null,
    maxScore: maxCodingScore_(tasks),
    tabSwitches: Number(row.tabSwitches || 0),
    tabSwitchLimit: MT_TAB_SWITCH_LIMIT_,
    proctorRemarks: String(row.proctorRemarks || ""),
    reattemptsLeft: row.status === "graded" ? Math.max(0, CT_MAX_ATTEMPTS_ - codingAttempts_(String(row.studentUsn || "").trim().toUpperCase())) : 0
  };
}

/** Student: their Stage 3 GitHub test status without making one (for the AI Mentor page). */
function getCodingTestStatus_(caller) {
  ensureCodingTestTable_();
  var row = findCodingTest_(String(caller.usn || "").trim().toUpperCase());
  return { success: true, open: true, status: row ? row.status : "", score: row && row.status === "graded" ? Number(row.score || 0) : null,
    maxScore: row ? maxCodingScore_(parseJsonOr_(row.tasksJson, [])) : 20 };
}

/** Student: opens (or makes) their Coding Test. Time over: it is submitted first. */
function getCodingTest_(caller, payload) {
  ensureCodingTestTable_();
  var usn = String(caller.usn || "").trim().toUpperCase();
  if (!usn) throw new Error("Only students take the Stage 3 GitHub test.");
  var tid = resolveTeamId_(caller.teamId || "");
  var row = findCodingTest_(usn);
  if (!row) { // starting: same gates as the stage viva (a test already running can still be finished)
    if (!isAiMentorAllowed_(caller)) throw new Error("AI Mentor Studio is currently locked by department policy. Access will open once permitted by the Head of Department (HOD).");
    if (!isAiMentorStageAllowed_(caller, 3)) throw new Error("Stage 3 AI Mentor is currently locked by the Head of Department.");
    var tasks = getTeamRepoTestSet_(tid, payload && payload.optKey);
    row = withLock_(function () {
      var raced = findCodingTest_(usn);
      if (raced) return raced;
      var fresh = { testId: "CT_" + Utilities.getUuid().replace(/-/g, "").slice(0, 12), teamId: tid, studentUsn: usn,
        studentName: String(caller.name || caller.studentName || ""), startedAt: new Date().toISOString(),
        tasksJson: JSON.stringify(shuffleForStudent_(tasks)), answersJson: "[]", gradesJson: "[]", score: "", status: "in_progress",
        submittedAt: "", gradedAt: "", tabSwitches: 0, proctorRemarks: "", gradeError: "" };
      appendRow_(CT_SHEET_, fresh);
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
    copy.title = "MCQ " + (n + 1) + (t.area ? " · " + t.area : "");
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
function saveCodingAnswers_(caller, payload) {
  var usn = String(caller.usn || "").trim().toUpperCase();
  return withLock_(function () {
    var row = findCodingTest_(usn);
    if (!row) throw new Error("Your GitHub test is no longer saved (it may have been deleted by the HOD). Go back and open the GitHub test again to start a new one.");
    if (row.status !== "in_progress") return { success: true, saved: false, status: row.status };
    if (Date.now() > codingDeadline_(row) + CT_GRACE_MS_) return { success: true, saved: false, status: row.status, timeOver: true };
    updateRow_(CT_SHEET_, "testId", row.testId, { answersJson: JSON.stringify(cleanCodingAnswers_(payload && payload.answers)) });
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
function runCodeOnline_(language, code, input) {
  var key = PropertiesService.getScriptProperties().getProperty("ONLINE_COMPILER_KEY");
  if (!key) return { ok: false, error: "Code running is not set up (no ONLINE_COMPILER_KEY)." };
  var compiler = compilerFor_(language);
  if (!compiler) return { ok: false, error: "Running " + language + " is not supported." };
  var res = UrlFetchApp.fetch("https://api.onlinecompiler.io/api/run-code-sync/", {
    method: "post", contentType: "application/json", muteHttpExceptions: true, headers: { Authorization: key },
    payload: JSON.stringify({ compiler: compiler, code: String(code || ""), input: String(input || ""), time_limit: 5 })
  });
  var http = res.getResponseCode(), body = parseJsonOr_(res.getContentText(), {});
  if (http === 429) return { ok: false, error: "The code runner is busy. Try again in a few seconds." };
  if (http !== 200) return { ok: false, error: "Code runner error " + http + ": " + String(body.error || body.detail || "").slice(0, 160) };
  var exit = Number(body.exit_code || 0), err = String(body.error || "").slice(0, 2000);
  // a timeout or crash with no message still tells the student why it failed
  if (!err.trim() && exit !== 0) err = "Program stopped with exit code " + exit + (body.status ? " (" + body.status + ")" : "") + ".";
  return { ok: true, output: String(body.output || "").slice(0, 4000), error: err, exitCode: exit, time: String(body.time || "") };
}

function sameOutput_(a, b) {
  var norm = function (s) { return String(s || "").replace(/\r/g, "").split("\n").map(function (l) { return l.replace(/\s+$/, ""); }).join("\n").trim(); };
  return norm(a) === norm(b);
}

/** The AI sometimes puts its "(Explanation: ...)" inside the expected output; it is not program output. */
function expectedOutput_(out) {
  return String(out || "").replace(/\n?\s*\(?\s*Explanation\s*:[\s\S]*$/i, "").replace(/\s+$/, "");
}

/** Runs the code on each example of a task: [{input, expected, ran, output, error, passed}]. */
function runTaskExamples_(task, code) {
  return (task.examples || []).slice(0, 3).map(function (e) {
    var r = runCodeOnline_(task.language, code, e.input);
    var expected = expectedOutput_(e.output);
    return { input: e.input, expected: expected, ran: r.ok, output: r.output || "", error: r.error || "",
      passed: r.ok && r.exitCode === 0 && sameOutput_(r.output, expected) };
  });
}

/** Student: run their code for one task on its examples (test must be in progress). */
function runCodingCode_(caller, payload) {
  var row = findCodingTest_(String(caller.usn || "").trim().toUpperCase());
  if (!row || row.status !== "in_progress" || Date.now() > codingDeadline_(row) + CT_GRACE_MS_) throw new Error("The test is not running.");
  var tasks = parseJsonOr_(row.tasksJson, []), t = tasks[Number(payload && payload.index)];
  if (!t || t.type === "mcq") throw new Error("Only code questions can be run.");
  var code = String(payload && payload.code || "").slice(0, CT_MAX_CODE_CHARS_);
  if (!code.trim()) throw new Error("Write some code first.");
  return { success: true, results: runTaskExamples_(t, code) };
}

/** Student: final submit (then graded by the AI). */
function submitCodingTest_(caller, payload) {
  var row = findCodingTest_(String(caller.usn || "").trim().toUpperCase());
  if (!row) throw new Error("Your GitHub test is no longer saved (it may have been deleted by the HOD). Go back and open the GitHub test again to start a new one.");
  var late = Date.now() > codingDeadline_(row) + CT_GRACE_MS_;
  return codingView_(submitCodingRow_(row.testId, late ? null : payload && payload.answers, "", payload && payload.optKey));
}

/** answers null: keep the saved ones. Then grades it (a failed grading stays "submitted" and is retried). */
function submitCodingRow_(testId, answers, remark, optKey) {
  withLock_(function () {
    var row = codingRowById_(testId);
    if (!row || row.status !== "in_progress") return;
    var update = { status: "submitted", submittedAt: new Date().toISOString() };
    if (answers) update.answersJson = JSON.stringify(cleanCodingAnswers_(answers));
    if (remark) update.proctorRemarks = (row.proctorRemarks ? row.proctorRemarks + " || " : "") + remark;
    updateRow_(CT_SHEET_, "testId", testId, update);
  });
  return gradeCodingRow_(testId, optKey);
}

/** Student left the test window: warnings 1..limit-1, the last one submits the test. */
function reportCodingTabSwitch_(caller, payload) {
  var usn = String(caller.usn || "").trim().toUpperCase();
  var res = withLock_(function () {
    var row = findCodingTest_(usn);
    if (!row || row.status !== "in_progress") return { counted: false, ended: true, count: row ? Number(row.tabSwitches || 0) : 0 };
    var count = Number(row.tabSwitches || 0) + 1;
    var when = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 16).replace("T", " ") + " IST";
    var line = "Left the test window " + count + " time(s); last: " + String(payload && payload.reason || "tab switch").slice(0, 40) + ", " + when + ".";
    var update = { tabSwitches: count, proctorRemarks: line };
    if (payload && payload.answers) update.answersJson = JSON.stringify(cleanCodingAnswers_(payload.answers));
    updateRow_(CT_SHEET_, "testId", row.testId, update);
    return { counted: true, count: count, ended: count >= MT_TAB_SWITCH_LIMIT_, testId: row.testId };
  });
  if (res.counted && res.ended) {
    submitCodingRow_(res.testId, null, "Test ended automatically: left the test window " + res.count + " times.", payload && payload.optKey);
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
  var aiIdx = tasks.map(function (t, i) { return i; }).filter(function (i) { return tasks[i].type !== "mcq"; });
  var written = aiIdx.filter(function (i) { return String(answers[i] || "").trim() && String(answers[i]).trim() !== String(tasks[i].starterCode || "").trim(); });
  // Choice tasks: only the first one written is marked; the others are not chosen.
  var chosen = written.filter(function (i) { return tasks[i].choice; })[0];
  aiIdx = aiIdx.filter(function (i) {
    if (!tasks[i].choice || i === chosen || (chosen === undefined && i === aiIdx.filter(function (j) { return tasks[j].choice; })[0])) return true;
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
      if (t.type === "mcq" || !compilerFor_(t.language) || String(answers[i] || "").trim() === String(t.starterCode || "").trim()) return t;
      try { return Object.assign({}, t, { runs: runTaskExamples_(t, answers[i]) }); } catch (e) { return t; } // run results help the AI; never block grading
    }), aiAnswers = aiIdx.map(function (i) { return answers[i]; });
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
  (getSheetRows_(CT_SHEET_) || []).forEach(function (r) {
    if (r.status === "in_progress" && Date.now() > codingDeadline_(r) + CT_GRACE_MS_) {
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
    return "=== TASK " + (i + 1) + " (" + t.type + ", " + (t.language || "") + ", file " + (t.file || "-") + ", out of " + taskMarks_(t) + ") ===\n" +
      "Task given to the student:\n" + t.prompt + "\n" +
      (t.starterCode ? "Code shown to the student:\n" + t.starterCode + "\n" : "") +
      "Reference solution:\n" + (t.modelAnswer || "") + "\n" +
      "What a correct answer must do:\n- " + (t.rubric || []).join("\n- ") + "\n" +
      "STUDENT'S CODE:\n" + (String(answers[i] || "").trim() || "(nothing written)") +
      (t.runs && t.runs.some(function (r) { return r.ran; }) ? "\nRESULT OF RUNNING IT ON THE EXAMPLES:\n" + t.runs.map(function (r, k) {
        return "Example " + (k + 1) + ": " + (r.passed ? "PASSED" : "FAILED") + "; printed: " + String(r.output).slice(0, 300) + (r.error ? "; error: " + String(r.error).slice(0, 300) : "");
      }).join("\n") : "");
  });
  var prompt = "You are grading a proctored coding test of 5th-semester B.E. CSE (AI) students. The tasks come from their own team's project.\n" +
    "The code is NOT run: judge by reading it. Grade each task out of the marks shown for it, in steps of 0.5:\n" +
    "- full marks: logic correct for all cases in the rubric; tiny slips (a missing semicolon, a typo in a name) do not lose marks.\n" +
    "- about 60-80%: main logic right, an edge case or one rubric point missing.\n" +
    "- about 20-40%: partly right idea, but it would not work as asked.\n" +
    "- 0: empty, unrelated, only the given code copied back, or only comments.\n" +
    "Any correct approach counts, not only the reference solution. When run results are given, use them: all examples passed and the logic is general = full marks; " +
    "a compile or runtime error loses marks unless it is a tiny slip.\n" +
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
  return {
    success: true,
    tests: rows.map(function (r) {
      var tasks = parseJsonOr_(r.tasksJson, []), answers = parseJsonOr_(r.answersJson, []), grades = parseJsonOr_(r.gradesJson, []);
      return {
        testId: r.testId, teamId: r.teamId, studentUsn: r.studentUsn, studentName: r.studentName || lookupStudentNameByUsn_(r.studentUsn),
        maxScore: maxCodingScore_(tasks), startedAt: r.startedAt, submittedAt: r.submittedAt, status: r.status, score: r.status === "graded" || r.status === "replaced" ? Number(r.score || 0) : null,
        tabSwitches: Number(r.tabSwitches || 0), proctorRemarks: String(r.proctorRemarks || ""), gradeError: String(r.gradeError || ""),
        tasks: tasks.map(function (t, i) {
          return { type: t.type, title: t.title, file: t.file, language: t.language, prompt: t.prompt, starterCode: t.starterCode,
            options: t.options, correctIndex: t.correctIndex, marks: taskMarks_(t),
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
