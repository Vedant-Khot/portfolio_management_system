/**
 * Coding Test: separate from the 5 stages. Each student gets 4 coding tasks made by the AI from the
 * team's GitHub repository (GitHub.js): complete a function, write new logic, fix a bug, write a query.
 * The student writes code in a proctored editor; the AI grades it (nothing is run). 2.5 marks per task, 10 in all.
 * Open in production only for the divisions the HOD opens (Script Property CODING_TEST_OPEN, e.g. "A,B");
 * always open on the sandbox deployment.
 */

var CT_SHEET_ = "CodingTests";
var CT_COLUMNS_ = ["testId", "teamId", "studentUsn", "studentName", "startedAt", "tasksJson", "answersJson",
  "gradesJson", "score", "status", "submittedAt", "gradedAt", "tabSwitches", "proctorRemarks", "gradeError"];
var CT_MINUTES_ = 40;
var CT_GRACE_MS_ = 2 * 60 * 1000;          // late saves still accepted (slow network)
var CT_MARKS_PER_TASK_ = 2.5;
var CT_MAX_CODE_CHARS_ = 8000;
var CT_TASK_TYPES_ = [
  { type: "complete_function", title: "Complete the function", checks: "understanding of their own code" },
  { type: "new_logic", title: "Write new logic", checks: "building logic" },
  { type: "fix_bug", title: "Fix the bug", checks: "reading logic" },
  { type: "write_query", title: "Write the query", checks: "knowing their own data" }
];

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

function codingDivision_(teamId) {
  return String(teamId || "").toUpperCase().replace(/^(PROJ|TEAM)[-_\s]?/, "").charAt(0);
}

function codingOpenDivisions_() {
  return String(PropertiesService.getScriptProperties().getProperty("CODING_TEST_OPEN") || "")
    .toUpperCase().split(/[\s,]+/).filter(Boolean);
}

function isCodingTestOpenFor_(caller) {
  if (caller && caller.role === "HOD") return true;
  if (isSandboxDeployment_()) return true;
  return codingOpenDivisions_().indexOf(codingDivision_(caller && caller.teamId)) !== -1;
}

function findCodingTest_(usn) {
  var rows = getSheetRows_(CT_SHEET_) || [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].studentUsn || "").trim().toUpperCase() === usn) return rows[i];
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
      return { type: t.type, title: t.title, file: t.file, language: t.language, prompt: t.prompt, starterCode: t.starterCode };
    }),
    answers: parseJsonOr_(row.answersJson, []),
    grades: row.status === "graded" ? grades : [],
    score: row.status === "graded" ? Number(row.score || 0) : null,
    maxScore: CT_MARKS_PER_TASK_ * CT_TASK_TYPES_.length,
    tabSwitches: Number(row.tabSwitches || 0),
    tabSwitchLimit: MT_TAB_SWITCH_LIMIT_,
    proctorRemarks: String(row.proctorRemarks || "")
  };
}

/** Student: their Coding Test status without making one (for the AI Mentor page). */
function getCodingTestStatus_(caller) {
  if (!isCodingTestOpenFor_(caller)) return { success: true, open: false };
  ensureCodingTestTable_();
  var row = findCodingTest_(String(caller.usn || "").trim().toUpperCase());
  return { success: true, open: true, status: row ? row.status : "", score: row && row.status === "graded" ? Number(row.score || 0) : null,
    maxScore: CT_MARKS_PER_TASK_ * CT_TASK_TYPES_.length };
}

/** Student: opens (or makes) their Coding Test. Time over: it is submitted first. */
function getCodingTest_(caller, payload) {
  if (!isCodingTestOpenFor_(caller)) throw new Error("The Coding Test is not open for your division yet.");
  ensureCodingTestTable_();
  var usn = String(caller.usn || "").trim().toUpperCase();
  if (!usn) throw new Error("Only students take the Coding Test.");
  var tid = resolveTeamId_(caller.teamId || "");
  var row = findCodingTest_(usn);
  if (!row) {
    var repo = readTeamRepo_(tid);
    if (!repo.ok) {
      throw new Error("Assessment generation blocked: the Coding Test needs your team's public GitHub repository (" + repo.error +
        "). Ask your team lead to save the GitHub link in the Stage 3 Repository field, then try again.");
    }
    var given = (getSheetRows_(CT_SHEET_) || []).filter(function (r) { return isSameTeamId_(r.teamId, tid); })
      .map(function (r) { return parseJsonOr_(r.tasksJson, []).map(function (t) { return t.title + ": " + String(t.prompt || "").slice(0, 120); }).join(" | "); });
    var tasks = generateCodingTasks_(tid, usn, repo, given, payload && payload.optKey);
    row = withLock_(function () {
      var raced = findCodingTest_(usn);
      if (raced) return raced;
      var fresh = { testId: "CT_" + Utilities.getUuid().replace(/-/g, "").slice(0, 12), teamId: tid, studentUsn: usn,
        studentName: String(caller.name || caller.studentName || ""), startedAt: new Date().toISOString(),
        tasksJson: JSON.stringify(tasks), answersJson: "[]", gradesJson: "[]", score: "", status: "in_progress",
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

function codingRowById_(testId) {
  var rows = getSheetRows_(CT_SHEET_) || [];
  for (var i = 0; i < rows.length; i++) if (String(rows[i].testId) === String(testId)) return rows[i];
  return null;
}

function cleanCodingAnswers_(answers) {
  return (Array.isArray(answers) ? answers : []).slice(0, CT_TASK_TYPES_.length).map(function (a) {
    return String(a == null ? "" : a).slice(0, CT_MAX_CODE_CHARS_);
  });
}

/** Student: keeps the code written so far (every few seconds and when moving between tasks). */
function saveCodingAnswers_(caller, payload) {
  var usn = String(caller.usn || "").trim().toUpperCase();
  return withLock_(function () {
    var row = findCodingTest_(usn);
    if (!row) throw new Error("No Coding Test found. Please open it again.");
    if (row.status !== "in_progress") return { success: true, saved: false, status: row.status };
    if (Date.now() > codingDeadline_(row) + CT_GRACE_MS_) return { success: true, saved: false, status: row.status, timeOver: true };
    updateRow_(CT_SHEET_, "testId", row.testId, { answersJson: JSON.stringify(cleanCodingAnswers_(payload && payload.answers)) });
    return { success: true, saved: true };
  });
}

/** Student: final submit (then graded by the AI). */
function submitCodingTest_(caller, payload) {
  var row = findCodingTest_(String(caller.usn || "").trim().toUpperCase());
  if (!row) throw new Error("No Coding Test found. Please open it again.");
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

/** Grades a submitted test with the AI (all 4 tasks in one request). Empty answers get 0 without the AI. */
function gradeCodingRow_(testId, optKey) {
  var row = codingRowById_(testId);
  if (!row || row.status !== "submitted") return row;
  var tasks = parseJsonOr_(row.tasksJson, []);
  var answers = cleanCodingAnswers_(parseJsonOr_(row.answersJson, []));
  var grades = null, error = "";
  var written = tasks.filter(function (t, i) { return String(answers[i] || "").trim() && String(answers[i]).trim() !== String(t.starterCode || "").trim(); });
  if (!written.length) {
    grades = tasks.map(function () { return { score: 0, feedback: "No code was written." }; });
  } else {
    var keys = geminiKeyCandidates_(optKey, row.teamId, true);
    for (var k = 0; k < keys.length && k < 4 && !grades; k++) {
      try { grades = callGeminiGradeCoding_(tasks, answers, keys[k], k < Math.min(keys.length, 4) - 1); } catch (e) { error = String(e.message || e).slice(0, 200); }
    }
    if (!keys.length) error = "no Gemini API key available";
  }
  if (!grades) {
    updateRow_(CT_SHEET_, "testId", testId, { gradeError: error || "AI grading failed" });
    try { ensureGraderTrigger_(); } catch (te) {}
    return codingRowById_(testId);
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

function roundHalf_(n) {
  return Math.round(Math.max(0, Math.min(CT_MARKS_PER_TASK_, Number(n) || 0)) * 2) / 2;
}

function callGeminiGradeCoding_(tasks, answers, apiKey, noGroq) {
  var parts = tasks.map(function (t, i) {
    return "=== TASK " + (i + 1) + " (" + t.type + ", " + (t.language || "") + ", file " + (t.file || "-") + ") ===\n" +
      "Task given to the student:\n" + t.prompt + "\n" +
      (t.starterCode ? "Code shown to the student:\n" + t.starterCode + "\n" : "") +
      "Reference solution:\n" + (t.modelAnswer || "") + "\n" +
      "What a correct answer must do:\n- " + (t.rubric || []).join("\n- ") + "\n" +
      "STUDENT'S CODE:\n" + (String(answers[i] || "").trim() || "(nothing written)");
  });
  var prompt = "You are grading a proctored coding test of 5th-semester B.E. CSE (AI) students. The tasks come from their own team's project.\n" +
    "The code is NOT run: judge by reading it. Grade each task out of " + CT_MARKS_PER_TASK_ + " in steps of 0.5:\n" +
    "- 2.5: logic correct for all cases in the rubric; tiny slips (a missing semicolon, a typo in a name) do not lose marks.\n" +
    "- 1.5 to 2: main logic right, an edge case or one rubric point missing.\n" +
    "- 0.5 to 1: partly right idea, but it would not work as asked.\n" +
    "- 0: empty, unrelated, only the given code copied back, or only comments.\n" +
    "Any correct approach counts, not only the reference solution. For SQL, judge whether the query returns the asked rows from their tables.\n" +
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
    return { score: blank ? 0 : roundHalf_(out[i].score), feedback: blank ? "No code was written." : String(out[i].feedback || "").slice(0, 600) };
  });
}

/** One task of each type from the repository, different from the tasks teammates already got. */
function generateCodingTasks_(tid, usn, repo, givenToTeam, optKey) {
  var prompt = "You are setting a proctored coding test for one 5th-semester B.E. CSE (AI) student about their OWN team project.\n" +
    "Goal: check that the student understands their team's code and can write logic. Their repository:\n\n" +
    repo.summary.slice(0, 40000) + "\n\n" +
    "Make exactly 4 tasks, in this order, one of each type:\n" +
    "1. complete_function: take a real function from the files above, show its signature and a one-line description with the body removed " +
    "(starterCode = signature + empty body). The student writes the body.\n" +
    "2. new_logic: a small new function their project could use (10-25 lines), in the project's main language, using their own data names. starterCode = the signature only.\n" +
    "3. fix_bug: copy a real function from the files (at most 25 lines) and put ONE logic bug in it (wrong condition, off-by-one, wrong variable). " +
    "starterCode = the buggy code. Ask them to fix it and add a comment saying what was wrong. Do not mark where the bug is.\n" +
    "4. write_query: one SQL query (or the project's database query style if it has no SQL) about their own tables/models, e.g. a filter, join or count. " +
    "starterCode = a comment listing the relevant tables and columns.\n" +
    "Rules: every task must be solvable in about 8 minutes without running code; plain English; name the real file in 'file'. " +
    "Give 'modelAnswer' (a correct solution) and 'rubric' (2-4 short points a correct answer must meet). Never put the answer in the prompt or starterCode.\n" +
    "Variety: this is student " + usn + ". Pick different functions and ideas from the ones teammates already got" +
    (givenToTeam.length ? ":\n- " + givenToTeam.slice(0, 12).join("\n- ") : " (none yet).") + "\n";
  var payload = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: { type: "OBJECT", properties: { tasks: { type: "ARRAY", items: { type: "OBJECT", properties: {
        type: { type: "STRING" }, file: { type: "STRING" }, language: { type: "STRING" }, prompt: { type: "STRING" },
        starterCode: { type: "STRING" }, modelAnswer: { type: "STRING" }, rubric: { type: "ARRAY", items: { type: "STRING" } }
      }, required: ["type", "prompt", "starterCode", "modelAnswer", "rubric"] } } }, required: ["tasks"] }
    }
  };
  var keys = geminiKeyCandidates_(optKey, tid, true);
  if (!keys.length) throw new Error("No working Gemini API key is available. Please add your key and try again.");
  var lastErr = "";
  for (var k = 0; k < keys.length && k < 4; k++) {
    try {
      var res = callGeminiApiCascade_(payload, keys[k], { deadlineMs: 120000, noGroq: k < Math.min(keys.length, 4) - 1 });
      var tasks = ((parseGeminiJson_(res.text) || {}).tasks || []);
      var byType = {};
      tasks.forEach(function (t) { var ty = String(t.type || "").trim(); if (!byType[ty] && t.prompt) byType[ty] = t; });
      var out = CT_TASK_TYPES_.map(function (d) {
        var t = byType[d.type];
        return t && { type: d.type, title: d.title, file: String(t.file || ""), language: String(t.language || ""),
          prompt: String(t.prompt), starterCode: String(t.starterCode || ""), modelAnswer: String(t.modelAnswer || ""),
          rubric: (t.rubric || []).map(String).slice(0, 5) };
      });
      if (out.every(Boolean)) return out;
      lastErr = "AI did not return all 4 task types";
    } catch (e) {
      lastErr = String(e.message || e);
      Logger.log("Coding test generation failed (key " + (k + 1) + "): " + lastErr);
    }
  }
  throw new Error("Your coding tasks could not be prepared right now (" + lastErr.slice(0, 120) + "). Please try again in a minute.");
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
    openDivisions: codingOpenDivisions_(),
    tests: rows.map(function (r) {
      var tasks = parseJsonOr_(r.tasksJson, []), answers = parseJsonOr_(r.answersJson, []), grades = parseJsonOr_(r.gradesJson, []);
      return {
        testId: r.testId, teamId: r.teamId, studentUsn: r.studentUsn, studentName: r.studentName || lookupStudentNameByUsn_(r.studentUsn),
        startedAt: r.startedAt, submittedAt: r.submittedAt, status: r.status, score: r.status === "graded" ? Number(r.score || 0) : null,
        tabSwitches: Number(r.tabSwitches || 0), proctorRemarks: String(r.proctorRemarks || ""), gradeError: String(r.gradeError || ""),
        tasks: tasks.map(function (t, i) {
          return { title: t.title, file: t.file, language: t.language, prompt: t.prompt, starterCode: t.starterCode,
            modelAnswer: t.modelAnswer, answer: answers[i] || "", score: grades[i] ? grades[i].score : null, feedback: grades[i] ? grades[i].feedback : "" };
        })
      };
    })
  };
}

/** HOD: which divisions may take the Coding Test in production, e.g. ["A"] or [] (closed). */
function setCodingTestOpen_(caller, payload) {
  var divs = (Array.isArray(payload && payload.divisions) ? payload.divisions : [])
    .map(function (d) { return String(d).trim().toUpperCase(); }).filter(function (d) { return /^[A-Z]$/.test(d); });
  PropertiesService.getScriptProperties().setProperty("CODING_TEST_OPEN", divs.join(","));
  return { success: true, openDivisions: divs };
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
