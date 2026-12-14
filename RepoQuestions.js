/**
 * Stage 3 GitHub test sets (one per team), used by the 3 parts in CodingTest.js: A = 10 MCQ; B = 3 coding choices, the student
 * answers any 2 (run on onlinecompiler.io; 2 code + 1 SQL when the project uses a SQL database, else 3 code); C = 4 'modify this real
 * snippet' tasks (one per student). Made from the team's repo and checked
 * against their own Stage 1 requirements and Stage 2 design (which requirement is in which file; does the code match the design).
 * The HOD can queue teams (the background grader, runVivaGrader, makes RQ_BATCH_ per run in one parallel AI call);
 * a student opening the test first makes it on the spot. Only the set is stored (one row per team).
 */
var RQ_SHEET_ = "RepoQuestions";
var RQ_COLUMNS_ = ["teamId", "repoUrl", "status", "questionsJson", "error", "attempts", "queuedAt", "updatedAt"];
var RQ_BATCH_ = 5;
// Part B: the student picks one; every code task carries a checked starter template for each (schema key "Cpp" = C++).
var RQ_LANGS_ = ["Python", "Java", "C++", "C", "JavaScript"];
var RQ_LANG_KEYS_ = { Python: "Python", Java: "Java", "C++": "Cpp", C: "C", JavaScript: "JavaScript" };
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

var RQ_MCQ_ = 10, RQ_CODE_ = 3, RQ_CODE_MARKS_ = 10, RQ_PICK_ = 2, RQ_MOD_ = 4, RQ_RULES_ = 9; // A 10 x 1; B 2 of 3 x 10; C 1 x 10
// RQ_RULES_: bump when the set's shape changes, so saved sets are rebuilt

function rqStageDoc_(teamId, stage) {
  try { return String((getStageSpecificPortfolioPayload_(teamId, stage) || {}).text || "").slice(0, 6000); } catch (e) { return ""; }
}

function rqPrompt_(teamId, repo) {
  var req = rqStageDoc_(teamId, 1), design = rqStageDoc_(teamId, 2);
  return "You are setting the Stage 3 (Implementation) GitHub test for a 5th-semester B.E. CSE (AI) project team (" + teamId + ").\n" +
    "The test checks whether their CODE matches what THEY WROTE: which requirement is implemented in which file, and whether the architecture/design matches the code.\n\n" +
    "THEIR STAGE 1 REQUIREMENTS:\n" + (req || "(not written)") + "\n\n" +
    "THEIR STAGE 2 DESIGN / ARCHITECTURE:\n" + (design || "(not written)") + "\n\n" +
    "THEIR REPOSITORY (file list and main files):\n" + String(repo.summary || "").slice(0, 40000) + "\n\n" +
    "Make exactly:\n" +
    "1. " + RQ_MCQ_ + " MCQs, in this order, each with 'area' set to the name given (4 options, one clearly correct, correctIndex 0-3):\n" +
    "   1) 'Repository structure': where a part lives, e.g. 'Which folder contains the backend API code?' (options = real folder/file paths)\n" +
    "   2) 'Key file': what one important file does, e.g. 'What does <entry file> set up when the app starts?'\n" +
    "   3) 'Database': 'Which table stores <data>?' or 'Which file defines the tables?' (no database: 'where does the project save <data>?')\n" +
    "   4) 'Requirements': how the code delivers one feature end to end, e.g. 'When a patient books a slot, which page -> API route -> function -> table chain runs?'\n" +
    "   5) 'Key function': 'Which function <does a given job>?' (all 4 options are real function names, each with its file)\n" +
    "   6) 'Data model': how the main data is linked, e.g. 'How are patients and appointments linked?' (options name tables/models and link fields)\n" +
    "   7) 'Requirement to file': 'The requirement <one of THEIR Stage 1 requirements> is implemented mainly in which file?' (4 real files)\n" +
    "   8) 'Design to code': 'Your design has <entity/class/use case/screen from THEIR Stage 2 design>. Which table, model or class implements it, and how is the link made?'\n" +
    "   9) 'Architecture style': 'What architecture does this project use?' options: Monolith / Microservices / Separate frontend + one backend API / Serverless or Firebase-Supabase only; the explanation names the evidence (folders, entry file)\n" +
    "  10) 'Architecture to code': how the parts are split and talk, e.g. 'How does the frontend talk to the backend?' (options name parts and how they communicate: REST, queue, database)\n" +
    "   Use only names that really appear in the repo or their documents. Simple English, nothing about libraries. " +
    "If their documents are not written, ask questions 7 and 8 about the code alone.\n" +
    "2. " + RQ_CODE_ + " code tasks on the ALGORITHMS AND DATA STRUCTURES their project uses: find where their code (or their design) uses hashing / a hash map or dictionary " +
    "for lookups, searching (linear or binary search), a binary tree or BST, sorting, a stack or queue, a graph with BFS/DFS or shortest path, or counting/grouping. " +
    "Pick a different one for each task, the ones that matter most in their project, and ask the student to write that algorithm by hand on THEIR data, " +
    "e.g. 'store bookings in a hash map by room id and print the bookings of a room', 'binary search the sorted slot list for a time', " +
    "'insert doctors into a BST by id and print them in order', 'BFS over the route graph to find the fewest stops'. Name the file/function where they use it and the requirement it serves. " +
    "Keep it EASY to MEDIUM (LeetCode-easy, 10-25 lines); they write the algorithm itself, not a library call (no built-in sort/search for the part being tested). " +
    "NEVER ask for things a library does for them (generating a fingerprint/hash value/token, encryption, parsing JSON, calling a model, UI or framework setup). " +
    "If their code uses fewer such algorithms, pick the closest one that fits their data. " +
    "Each student chooses the language: write each task as a language-neutral problem and give 'starters' with a template in EACH of Python 3 (key Python), Java (key Java), " +
    "C++17 (key Cpp), C (key C) and JavaScript/Node.js (key JavaScript); give 'modelAnswer' in Python 3 and set 'language' to Python. " +
    "Indent every template with 4 spaces, never tabs; each template must compile and run as it is (the empty function returns a default value). " +
    "The code will be RUN: the program reads its input from standard input and prints the answer. Write each like a LeetCode problem: " +
    "'prompt' = the problem statement (what the program reads and must print, in their project's terms); 'examples' = 2-3 examples where 'input' is EXACTLY the text typed on standard input " +
    "and 'output' is EXACTLY what the correct program prints (nothing else: the short explanation goes ONLY in 'explanation'); 'constraints' = 2-4 limits; " +
    "each starter = a complete runnable template: the function to write (signature, a comment, empty body that returns a default) plus the main part that already reads " +
    "standard input, calls the function and prints the result (for Java: public class Main). The student only fills in the function. Solvable in about 10 minutes.\n" +
    "3. ONLY IF the project uses a SQL database (SQL files, CREATE TABLE, or SQL/ORM models): make just 2 code tasks above plus 1 'sqlTask' on THEIR tables " +
    "(a filter, join, group by or count). It is run on SQLite 3: 'starterCode' = CREATE TABLE statements for the needed tables (SQLite types) + INSERT of 4-8 sample rows " +
    "+ a comment '-- write your query below'; 'examples' = 1 example with input '' and 'output' = EXACTLY what SQLite prints for the correct query (columns separated by |, one row per line, no header); " +
    "language 'SQL'. If the project has NO SQL database, make 3 code tasks and NO sqlTask.\n" +
    "For tasks give 'modelAnswer' (a correct solution) and 'rubric' (2-4 short points a correct answer must meet). Never put the answer in the prompt or starterCode. Plain English.\n" +
    "4. " + RQ_MOD_ + " 'modTasks' (each student gets one and changes that real code in the test editor), each on a DIFFERENT file or function: 'file' = the exact path shown above; " +
    "'snippet' = 10-30 lines COPIED EXACTLY, character for character, from that file in the repository text above (no edits, no '...'); " +
    "'instruction' = ONE simple change to that code, e.g. replace the binary search with a linear search (or the reverse), change the sort to another sort, " +
    "store the items in a dict/map instead of a list, change a value's data type (int to float, string to date), add a missing check or edge case, " +
    "or fix a bug you describe; it must be doable in 15-20 minutes and must not need new libraries; " +
    "'checks' = 2-3 short points the changed code must meet; 'hint' = one short hint; 'language' = the file's language.";
}

function rqPayload_(teamId, repo) {
  var starters = { type: "OBJECT", properties: {} };
  RQ_LANGS_.forEach(function (l) { starters.properties[RQ_LANG_KEYS_[l]] = { type: "STRING" }; });
  var task = { type: "OBJECT", properties: { title: { type: "STRING" }, prompt: { type: "STRING" }, file: { type: "STRING" }, language: { type: "STRING" },
    starterCode: { type: "STRING" }, starters: starters, modelAnswer: { type: "STRING" }, rubric: { type: "ARRAY", items: { type: "STRING" } },
    examples: { type: "ARRAY", items: { type: "OBJECT", properties: { input: { type: "STRING" }, output: { type: "STRING" }, explanation: { type: "STRING" } } } },
    constraints: { type: "ARRAY", items: { type: "STRING" } } },
    required: ["prompt", "modelAnswer", "rubric"] };
  return {
    contents: [{ role: "user", parts: [{ text: rqPrompt_(teamId, repo) }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: { type: "OBJECT", properties: {
        mcqs: { type: "ARRAY", items: { type: "OBJECT", properties: { area: { type: "STRING" }, question: { type: "STRING" }, file: { type: "STRING" },
          options: { type: "ARRAY", items: { type: "STRING" } }, correctIndex: { type: "INTEGER" }, explanation: { type: "STRING" } },
          required: ["question", "options", "correctIndex"] } },
        codeTasks: { type: "ARRAY", items: task },
        sqlTask: task,
        modTasks: { type: "ARRAY", items: { type: "OBJECT", properties: { file: { type: "STRING" }, snippet: { type: "STRING" }, instruction: { type: "STRING" },
          checks: { type: "ARRAY", items: { type: "STRING" } }, hint: { type: "STRING" }, language: { type: "STRING" } }, required: ["file", "snippet", "instruction"] } }
      }, required: ["mcqs", "codeTasks", "modTasks"] }
    }
  };
}

/** A Part C snippet must really be in the repository text (80% of its lines), so students change code that exists. */
function rqSnippetInRepo_(snippet, repoText) {
  var hay = String(repoText || "").replace(/\s+/g, " ");
  var lines = String(snippet || "").split("\n").map(function (l) { return l.replace(/\s+/g, " ").trim(); }).filter(function (l) { return l.length > 3; });
  if (lines.length < 3) return false;
  return lines.filter(function (l) { return hay.indexOf(l) !== -1; }).length >= 0.8 * lines.length;
}

function detab_(code) { return String(code || "").replace(/\t/g, "    ").replace(/\r/g, ""); }

/** The AI's starters ({Python, Java, Cpp, C, JavaScript}) -> { "Python": code, ..., "C++": code }, tabs made spaces. */
function rqStarters_(raw) {
  var out = {};
  RQ_LANGS_.forEach(function (l) { var c = raw && raw[RQ_LANG_KEYS_[l]]; if (c && String(c).trim()) out[l] = detab_(c); });
  return out;
}

/** Languages a student can choose for Part B: those every code task has a starter for (old sets: none, no choice). */
function rqLanguages_(set) {
  var codes = (set || []).filter(function (t) { return t.type === "code"; });
  if (!codes.length) return [];
  return RQ_LANGS_.filter(function (l) { return codes.every(function (t) { return t.starters && t.starters[l]; }); });
}

/**
 * Each starter must run as it is (exit 0 on the first example; the empty function's answer may be wrong):
 * a template with an indentation, syntax or compile error is removed, so that language is not offered.
 * Runner not set up or not reachable: kept (checked when the student presses Run).
 */
function rqCheckStarters_(items) {
  if (!PropertiesService.getScriptProperties().getProperty("ONLINE_COMPILER_KEY")) return items;
  (items || []).forEach(function (t) {
    if (t.type !== "code" || !t.starters) return;
    var input = (t.examples && t.examples[0] && t.examples[0].input) || "";
    Object.keys(t.starters).forEach(function (l) {
      var r = null;
      try { r = runCodeOnline_(l, t.starters[l], input, "", true); } catch (e) {}
      if (r && r.ok && r.exitCode !== 0) {
        Logger.log("Starter removed (" + l + ", " + t.title + "): " + String(r.error).slice(0, 200));
        delete t.starters[l];
      }
    });
  });
  return items;
}

/** AI reply -> 10 mcq + 3 code/sql (pick 2) + 1-4 mod tasks, or null when anything is missing. */
function rqNormalize_(raw, repoText) {
  raw = raw || {};
  var mcqs = (raw.mcqs || []).filter(function (m) {
    var ci = Number(m && m.correctIndex);
    return m && m.question && Array.isArray(m.options) && m.options.length === 4 && ci >= 0 && ci <= 3 && Math.floor(ci) === ci;
  }).slice(0, RQ_MCQ_).map(function (m, i) {
    return { type: "mcq", title: "MCQ " + (i + 1) + (m.area ? " · " + String(m.area) : ""), area: String(m.area || ""), prompt: String(m.question), file: String(m.file || ""), options: m.options.map(String),
      correctIndex: Number(m.correctIndex), explanation: String(m.explanation || ""), marks: 1 };
  });
  function task(t, type, title, marks) {
    return t && t.prompt ? { type: type, title: title, prompt: String(t.prompt), file: String(t.file || ""), language: String(t.language || (type === "sql" ? "SQL" : "")),
      starterCode: detab_(t.starterCode), starters: type === "code" ? rqStarters_(t.starters) : undefined, modelAnswer: String(t.modelAnswer || ""), rubric: (t.rubric || []).map(String).slice(0, 5), marks: marks,
      rules: RQ_RULES_, choice: true, pick: RQ_PICK_,
      examples: (t.examples || []).slice(0, 3).map(function (e) { return { input: String(e.input || ""), output: expectedOutput_(e.output), explanation: String(e.explanation || "") }; }),
      constraints: (t.constraints || []).map(String).slice(0, 6) } : null;
  }
  var codes = (raw.codeTasks || []).slice(0, RQ_CODE_).map(function (t, i) { return task(t, "code", "Code " + (i + 1) + (t && t.title ? ": " + t.title : ""), RQ_CODE_MARKS_); });
  var sql = raw.sqlTask && raw.sqlTask.prompt ? task(raw.sqlTask, "sql", "SQL query", RQ_CODE_MARKS_) : null;
  if (sql) codes = codes.slice(0, RQ_CODE_ - 1).concat([sql]); // project uses SQL: 2 code + 1 SQL
  var mods = (raw.modTasks || []).filter(function (m) {
    return m && m.file && m.instruction && rqSnippetInRepo_(m.snippet, repoText);
  }).slice(0, RQ_MOD_).map(function (m) {
    return { type: "mod", title: "Modify " + String(m.file).split("/").pop(), file: String(m.file), snippet: String(m.snippet), prompt: String(m.instruction),
      rubric: (m.checks || []).map(String).slice(0, 4), hint: String(m.hint || ""), language: String(m.language || ""), marks: RQ_CODE_MARKS_, rules: RQ_RULES_ };
  });
  if (mcqs.length < RQ_MCQ_ || codes.length < RQ_CODE_ || codes.some(function (c) { return !c; }) || !mods.length) return null;
  return mcqs.concat(codes, mods);
}

/** The team's Stage 3 test set: the saved one, or made now (a student opening the test before the HOD queued it). */
function getTeamRepoTestSet_(teamId, optKey) {
  ensureRepoQuestionsTable_();
  var tid = resolveTeamId_(teamId);
  var row = rqRow_(tid);
  var saved = row && row.status === "done" ? parseJsonOr_(row.questionsJson, []) : [];
  if (saved.length > RQ_MCQ_ + RQ_CODE_ && saved[0].type === "mcq" && saved[RQ_MCQ_].rules === RQ_RULES_) return saved;
  var repo = readTeamRepo_(tid);
  if (!repo.ok) {
    throw new Error("Assessment generation blocked: the Stage 3 GitHub test needs your team's public GitHub repository (" + repo.error +
      "). Ask your team lead to save the GitHub link in the Stage 3 Repository field, then try again.");
  }
  var keys = geminiKeyCandidates_(optKey, tid, true), lastErr = "no Gemini API key available";
  for (var k = 0; k < keys.length && k < 4; k++) {
    try {
      var res = callGeminiApiCascade_(rqPayload_(tid, repo), keys[k], { deadlineMs: 120000, noGroq: k < Math.min(keys.length, 4) - 1 });
      var items = rqNormalize_(parseGeminiJson_(res.text), repo.summary);
      if (items) rqCheckStarters_(items);
      if (items) {
        rqSave_(tid, { status: "done", error: "", repoUrl: repo.url, questionsJson: JSON.stringify(items) });
        return items;
      }
      lastErr = "AI returned an incomplete set";
    } catch (e) { lastErr = String(e.message || e); }
  }
  throw new Error("Your GitHub test could not be prepared right now (" + lastErr.slice(0, 120) + "). Please try again in a minute.");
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
      var res = results[i], items = null;
      try { if (res.ok) items = rqNormalize_(parseGeminiJson_(res.text), x.repo.summary); } catch (e) {}
      if (items) rqCheckStarters_(items);
      if (items) {
        rqSave_(x.teamId, { status: "done", error: "", attempts: x.attempts, repoUrl: x.repo.url, questionsJson: JSON.stringify(items) });
        done++;
      } else {
        var why = res.ok ? "AI returned an incomplete set" : String(res.error || "AI failed").slice(0, 300);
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
