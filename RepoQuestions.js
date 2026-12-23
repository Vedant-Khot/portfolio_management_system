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
// The page sees this and keeps trying by itself (rag_mentor.html), so a slow set never fails the student.
var RQ_PREPARING_ = "PREPARING: Your team's GitHub test questions are being prepared. This page keeps trying by itself.";
var RQ_LANG_KEYS_ = { Python: "Python", Java: "Java", "C++": "Cpp", C: "C", JavaScript: "JavaScript" };
var RQ_MAX_ATTEMPTS_ = 3;
var RQ_CHECK_MS_ = 90000; // extra time after the queue's deadline for running new tasks (the whole run has 6 minutes)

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
      try { // each student's own set, made after the team set
        getTeamStudents_(resolveTeamId_(id)).forEach(function (m) {
          if (m && m.usn) srqSave_(id, m.usn, { status: "queued", error: "", attempts: 0, queuedAt: new Date().toISOString() });
        });
      } catch (e) {}
    });
  });
  if (queued) ensureGraderTrigger_();
  return { success: true, queued: queued, noLink: noLink };
}

var RQ_MCQ_ = 10, RQ_CODE_ = 3, RQ_CODE_MARKS_ = 10, RQ_PICK_ = 2, RQ_MOD_ = 4, RQ_RULES_ = 13, RQ_SPARE_ = 2; // A 10 x 1; B 2 of 3 x 10; C 1 x 10
// RQ_RULES_: bump when the set's shape changes, so saved sets are rebuilt

function rqStageDoc_(teamId, stage) {
  try { return String((getStageSpecificPortfolioPayload_(teamId, stage) || {}).text || "").slice(0, 6000); } catch (e) { return ""; }
}

function rqPrompt_(teamId, repo, opts) {
  var req = rqStageDoc_(teamId, 1), design = rqStageDoc_(teamId, 2);
  var text = rqPromptText_(teamId, repo, req, design);
  if (!opts || !opts.forStudent) return text;
  // One student's own Part A + B set (a mock set also has its own Part C tasks); every question differs from the other sets
  var cut = text.indexOf("\n4. ");
  if (cut !== -1 && !opts.withMods) text = text.slice(0, cut + 1);
  return text + "\nTHIS SET IS FOR ONE STUDENT ONLY (" + opts.forStudent + ")." + (opts.withMods ? "" : " Do NOT make modTasks.") + " Teammates already got the questions below: make EVERY MCQ and " +
    "coding task DIFFERENT from them (ask about other files, functions, requirements, tables and links; the same algorithm MAY be reused on different data, a different function or a different variation, or the nearest algorithm that fits their data). " +
    "Keep the same areas, order and difficulty.\nALREADY USED:\n- " + ((opts.avoid || []).join("\n- ") || "(none)");
}

function rqPromptText_(teamId, repo, req, design) {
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
    "2. " + (RQ_CODE_ + RQ_SPARE_) + " code tasks on the ALGORITHMS AND DATA STRUCTURES their project's CODE really uses: find, in the source files shown above (not the design documents, not the file names alone), where their code uses hashing / a hash map or dictionary " +
    "for lookups, searching (linear or binary search), sorting, a stack or queue, or counting/grouping/totals (no trees, graphs, BFS/DFS, shortest paths or recursion). " +
    "FIRST use algorithms you can SEE in the code shown, naming the exact file and function (one of the FILE blocks above). " +
    "Prefer a different algorithm for each task; if the code shows fewer, reuse one on different data or as a variation (sort by another field, search for another value, count another thing), " +
    "or else pick the NEAREST simple algorithm that naturally fits THEIR data and feature (e.g. their list of bookings could be sorted or searched), and say in the prompt that it is an extension of their feature in that file. Ask the student to write that algorithm by hand on THEIR data, " +
    "e.g. 'store bookings in a hash map by room id and print the bookings of a room', 'binary search the sorted slot list for a time', " +
    "'count the orders per customer', 'sort the patients by age with bubble or insertion sort'. Name the file/function where they use it and the requirement it serves. " +
    "The input and the function's parameters must be simple (numbers, strings, lists of numbers or strings), so the task can be written in any language with beginner code (no pairs, structs or classes needed). " +
    "Keep it EASY (the easiest LeetCode level, 5-15 lines, one or two simple loops, small input, no tricky edge cases or optimisation needed); they write the algorithm itself, not a library call (no built-in sort/search for the part being tested). " +
    "NEVER ask for things a library does for them (generating a fingerprint/hash value/token, encryption, parsing JSON, calling a model, UI or framework setup). " +
    "Always build the task on THEIR OWN data and a real file where that data is handled; never on data or features the project does not have. " +
    "Each student chooses their language later: write each task as a language-neutral problem, give 'starterCode' and 'modelAnswer' in Python 3 and set 'language' to Python. " +
    "Indent with 4 spaces, never tabs; the template must run as it is (the empty function returns a default value). " +
    "The code will be RUN: the program reads its input from standard input and prints the answer. Write each like a LeetCode problem: " +
    "The input is only PLAIN VALUES, one item or one list per line (numbers or words separated by spaces, counts first when needed), e.g. '3\\nR1 60\\nR2 30\\nR3 50\\n40'; " +
    "NEVER 'name = value', never Python/JSON text like [{'id': 1}], never empty. The output is plain values too (no lists in brackets, no dictionaries, no sentences). " +
    "'prompt' = the problem statement (what the program reads and must print, in their project's terms); 'examples' = 2-3 examples where 'input' is EXACTLY the text typed on standard input " +
    "(each example's 'output' holds ONLY the exact characters the program prints, nothing else, one format only; any explanation goes in its own 'explanation' field, never in 'output') " +
    "and 'output' is EXACTLY what the correct program prints (nothing else: the short explanation goes ONLY in 'explanation'); 'constraints' = 2-4 limits; " +
    "'starterCode' = a complete runnable template: the function to write (signature, a comment, empty body that returns a default) plus the main part that already reads " +
    "standard input, calls the function and prints the result (for Java: public class Main). The student only fills in the function. Solvable in about 5-10 minutes.\n" +
    "3. ONLY IF the project uses a SQL database (SQL files, CREATE TABLE, or SQL/ORM models): also make 1 'sqlTask' on THEIR tables " +
    "(an easy query: a filter, a count, or one simple join or group by; never nested subqueries). It is run on SQLite 3: 'starterCode' = CREATE TABLE statements for the needed tables (SQLite types) + INSERT of 4-8 sample rows " +
    "+ a comment '-- write your query below'; 'examples' = 1 example with input '' and 'output' = EXACTLY what SQLite prints for the correct query (columns separated by |, one row per line, no header); " +
    "language 'SQL'. If the project has NO SQL database, give NO sqlTask.\n" +
    "For code tasks 'modelAnswer' = the COMPLETE correct Python 3 program: the same as 'starterCode' (same input reading and printing) with the function written; we RUN it on every example, and a task whose program fails is thrown away. " +
    "For the sqlTask 'modelAnswer' = only the correct query. Also give 'rubric' (2-4 short points a correct answer must meet). Never put the answer in the prompt or starterCode. Plain English.\n" +
    "4. " + RQ_MOD_ + " 'modTasks' (each student gets one and changes that real code in the test editor), each on a DIFFERENT file or function: 'file' = the exact path shown above; " +
    "take them ONLY from program source files in the project's MAIN programming language (the one most of their source files use, e.g. Python, C++, C, Java, JavaScript/TypeScript); " +
    "NEVER from SQL, Prisma or other schema files, config, HTML/CSS, JSON/YAML or docs; " +
    "'snippet' = 10-30 lines COPIED EXACTLY, character for character, from that file in the repository text above (no edits, no '...'); " +
    "'instruction' = ONE simple change to that code, e.g. replace the binary search with a linear search (or the reverse), change the sort to another sort, " +
    "store the items in a dict/map instead of a list, change a value's data type (int to float, string to date), add a missing check or edge case, " +
    "or fix a bug you describe; it must be doable in 15-20 minutes and must not need new libraries; " +
    "'checks' = 2-3 short points the changed code must meet; 'hint' = one short hint; 'language' = the file's language.";
}

function rqPayload_(teamId, repo, opts) {
  var task = { type: "OBJECT", properties: { title: { type: "STRING" }, prompt: { type: "STRING" }, file: { type: "STRING" }, language: { type: "STRING" },
    starterCode: { type: "STRING" }, modelAnswer: { type: "STRING" }, rubric: { type: "ARRAY", items: { type: "STRING" } },
    examples: { type: "ARRAY", items: { type: "OBJECT", properties: { input: { type: "STRING" }, output: { type: "STRING" }, explanation: { type: "STRING" } } } },
    constraints: { type: "ARRAY", items: { type: "STRING" } } },
    required: ["prompt", "modelAnswer", "rubric"] };
  return {
    contents: [{ role: "user", parts: [{ text: rqPrompt_(teamId, repo, opts) }] }],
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
      }, required: opts && opts.forStudent ? ["mcqs", "codeTasks"] : ["mcqs", "codeTasks", "modTasks"] }
    }
  };
}

/** The whole text of one file from the repository text (readTeamRepo_ summary), or "" if it was not read. */
function rqFileText_(repoText, path) {
  var text = String(repoText || ""), marker = "=== FILE " + path + " ===\n", i = text.indexOf(marker);
  if (!path || i === -1) return "";
  var rest = text.slice(i + marker.length), end = rest.indexOf("\n=== FILE ");
  return (end === -1 ? rest : rest.slice(0, end)).replace(/\s+$/, "").replace(/\n\.\.\. \(file cut here\)$/, "");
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
function rqSolves_(t, output, n) {
  var e = t.examples && t.examples[n || 0], want = expectedOutput_(e && e.output).replace(/\s+/g, " ").trim();
  return want !== "" && String(output || "").replace(/\s+/g, " ").trim() === want;
}
/** True when the template gives the right answer on EVERY example (a default "return 0" may be right on one by luck). */
function rqTemplateSolves_(t, language, code, firstOutput) {
  if (!rqSolves_(t, firstOutput)) return false;
  for (var i = 1; i < t.examples.length; i++) {
    var r = runCodeOnline_(language, code, t.examples[i].input, "", true);
    if (!r.ok || !rqSolves_(t, r.output, i)) return false;
  }
  return true;
}

// A template must read the input and print the answer itself; the student only writes the function.
var RQ_IO_ = {
  Python: [/\binput\s*\(|\bstdin\b|open\s*\(\s*0/, /\bprint\s*\(|\bstdout\b/],
  Java: [/System\.in\b/, /System\.out\b/],
  "C++": [/\bcin\b|\bgetline\s*\(|\bscanf\s*\(/, /\bcout\b|\bprintf\s*\(|\bputs\s*\(/],
  C: [/\bscanf\s*\(|\bfgets\s*\(|\bgetchar\s*\(|\bgetline\s*\(/, /\bprintf\s*\(|\bputs\s*\(|\bputchar\s*\(/],
  JavaScript: [/readFileSync|readline|\bstdin\b/, /console\.log|\bstdout\b/]
};
function rqReadsAndPrints_(language, code) {
  var io = RQ_IO_[language], c = String(code || "");
  return !io || (io[0].test(c) && io[1].test(c));
}
/** Example input written as Python/JSON code (rooms = [{'id': 1}]) instead of the text a program reads. */
function rqInputIsCode_(input) { return /(^|[\n,]\s*)[A-Za-z_]\w*\s*=\s*\S/.test(String(input || "")) || /[{}]/.test(String(input || "")); }

/**
 * Runs one new task's own solution on its examples. Returns "" when the task is good, else why not. The solution's real
 * output becomes the expected output, so what students are compared with is always what a correct program prints.
 */
function rqTaskProblem_(t) {
  var ex = t.examples || [], sql = t.type === "sql", lang = sql ? "SQL" : "Python";
  if (!ex.length) return "no examples";
  if (sql) {
    if (!/create\s+table/i.test(t.starterCode)) return "the SQL starter creates no tables";
  } else {
    if (ex.some(function (e) { return !e.input.trim() || rqInputIsCode_(e.input); })) return "an example input is empty or written as code";
    if (!rqReadsAndPrints_("Python", t.starterCode)) return "the template does not read input and print";
  }
  var answer = sql && !/create\s+table/i.test(t.modelAnswer) ? t.starterCode + "\n" + t.modelAnswer : t.modelAnswer;
  for (var i = 0; i < ex.length; i++) {
    var r = runCodeOnline_(lang, answer, ex[i].input, "", true);
    if (!r.ok) throw new Error("code runner: " + r.error);
    if (r.exitCode !== 0 || r.error.trim() || !r.output.trim()) return "its solution fails on example " + (i + 1) + " " + r.error.slice(0, 120);
    if (!sameOutput_(r.output, ex[i].output)) ex[i].explanation = ""; // it explained another answer
    ex[i].output = r.output.replace(/\s+$/, "");
  }
  var s = runCodeOnline_(lang, t.starterCode, ex[0].input, "", true);
  if (!s.ok) throw new Error("code runner: " + s.error);
  if (s.exitCode !== 0 || s.error.trim()) return "its template does not run " + s.error.slice(0, 120);
  if (rqTemplateSolves_(t, lang, t.starterCode, s.output)) return "its template already holds the solution";
  return "";
}

/**
 * Checks every Part B task of a new set by running it; a bad one is replaced by a spare the AI gave, then by one of the
 * team's checked tasks. Returns the set, or null when there are not enough good tasks. Throws when the runner is down.
 */
function rqVerifyTasks_(items, teamSet) {
  if (!items || !PropertiesService.getScriptProperties().getProperty("ONLINE_COMPILER_KEY")) return items;
  var isB = function (t) { return t.type === "code" || t.type === "sql"; };
  var spares = (items.spares || []).slice(), used = {};
  var backup = (teamSet || []).filter(function (t) { return isB(t) && t.rules === RQ_RULES_; }); // checked the same way
  var mine = items.filter(isB), good = [];
  mine.concat(spares).forEach(function (t) {
    if (good.length >= mine.length) return;
    var why = rqTaskProblem_(t);
    if (why) Logger.log("Task dropped (" + t.title + "): " + why); else { good.push(t); used[t.prompt] = 1; }
  });
  backup.forEach(function (t) {
    if (good.length >= mine.length || used[t.prompt] || (t.type === "sql" && good.some(function (g) { return g.type === "sql"; }))) return;
    good.push(JSON.parse(JSON.stringify(t)));
  });
  if (good.length < mine.length) return null;
  good.sort(function (a, b) { return (a.type === "sql" ? 1 : 0) - (b.type === "sql" ? 1 : 0); }); // SQL last, as before
  good.forEach(function (t, i) { if (t.type === "code") t.title = "Code " + (i + 1) + String(t.title).replace(/^Code \d+/, ""); });
  var k = 0;
  return items.map(function (t) { return isB(t) ? good[k++] : t; });
}
/** Owner, from the editor: drops every saved non-Python Part B template (some held the solution); each is made again, and checked, when next chosen. */
function resetLanguageTemplates() {
  assertOwnerContext_();
  var n = 0;
  [[RQ_SHEET_, "teamId"], [SRQ_SHEET_, "key"]].forEach(function (s) {
    (getSheetRows_(s[0]) || []).forEach(function (r) {
      var set = parseJsonOr_(r.questionsJson, []), changed = false;
      (Array.isArray(set) ? set : []).forEach(function (t) {
        if (t && t.starters) Object.keys(t.starters).forEach(function (l) { if (l !== "Python") { delete t.starters[l]; changed = true; n++; } });
      });
      if (changed) updateRow_(s[0], s[1], r[s[1]], { questionsJson: JSON.stringify(set) });
    });
  });
  Logger.log("Removed " + n + " saved templates; they are made again when a student picks the language.");
}
// Part C: only code in the team's main programming language (most common source extension in the file tree)
var RQ_LANG_FAMILY_ = { py: "py", cpp: "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", hh: "cpp", h: "c", c: "c", java: "java", kt: "kt", js: "js", jsx: "js", mjs: "js", ts: "js", tsx: "js", go: "go", cs: "cs", rb: "rb", php: "php", rs: "rs", dart: "dart", swift: "swift" };
function rqExtFamily_(path) { var m = String(path || "").toLowerCase().match(/\.([a-z0-9]+)$/); return m ? RQ_LANG_FAMILY_[m[1]] || "" : ""; }
function rqMainFamily_(repoText) {
  var tree = String(repoText || "").split("File tree:")[1] || "", count = {};
  tree.split("\n").forEach(function (l) { var f = rqExtFamily_(l.trim()); if (f) count[f] = (count[f] || 0) + 1; });
  return Object.keys(count).sort(function (a, b) { return count[b] - count[a]; })[0] || "";
}
/** Part B's language: the team's main programming language (Python when it is none of the five the runner supports). */
var RQ_FAMILY_LANG_ = { py: "Python", java: "Java", cpp: "C++", c: "C", js: "JavaScript" };
function teamMainLanguage_(teamId) {
  var tid = resolveTeamId_(teamId), cache = CacheService.getScriptCache(), ck = "pg_mainlang_" + tid;
  var hit = cache.get(ck);
  if (hit) return hit;
  var lang = "Python";
  try { var repo = readTeamRepo_(tid); if (repo && repo.ok) lang = RQ_FAMILY_LANG_[rqMainFamily_(repo.summary)] || "Python"; } catch (e) {}
  try { cache.put(ck, lang, 21600); } catch (e) {}
  return lang;
}
function rqMainLangMods_(mods, repoText) {
  var main = rqMainFamily_(repoText);
  var code = mods.filter(function (m) { return rqExtFamily_(m.file); });
  var mine = code.filter(function (m) { return rqExtFamily_(m.file) === main; });
  return mine.length ? mine : code.length ? code : mods; // a repo with no program code keeps what it has
}
function rqCheckStarters_(items, onlyLang) {
  if (!PropertiesService.getScriptProperties().getProperty("ONLINE_COMPILER_KEY")) return items;
  (items || []).forEach(function (t) {
    if (t.type !== "code" || !t.starters) return;
    var input = (t.examples && t.examples[0] && t.examples[0].input) || "";
    Object.keys(t.starters).filter(function (l) { return !onlyLang || l === onlyLang; }).forEach(function (l) {
      var r = null;
      try { r = runCodeOnline_(l, t.starters[l], input, "", true); } catch (e) {}
      if (r && r.ok && r.exitCode !== 0) {
        Logger.log("Starter removed (" + l + ", " + t.title + "): " + String(r.error).slice(0, 200));
        delete t.starters[l];
      } else if (r && r.ok && rqTemplateSolves_(t, l, t.starters[l], r.output)) { // the template already prints the right answer: it holds the solution
        Logger.log("Starter removed (" + l + ", " + t.title + "): it contains the solution");
        delete t.starters[l];
      }
    });
  });
  return items;
}

/**
 * Part B templates in one language, made when the first student of the team needs it (Gemini; Groq only when Gemini fails),
 * run once to check they work (one more try for any that fail), and saved in the team's set for the teammates.
 * Python comes from the set's own template. Returns the set; throws if a template still cannot be made.
 */
function rqEnsureStarters_(teamId, language, optKey, usn) {
  var tid = resolveTeamId_(teamId);
  var own = usn ? srqDone_(tid, usn) : null; // the student's own set, else the team's
  var set = usn ? getStudentRepoTestSet_(tid, usn, optKey) : getTeamRepoTestSet_(tid, optKey);
  if (usn && !own) own = srqDone_(tid, usn);
  var need = function () { return set.map(function (t, i) { return t.type === "code" && !(t.starters && t.starters[language]) ? i : -1; }).filter(function (i) { return i >= 0; }); };
  if (!need().length) return set;
  if (language === "Python") need().forEach(function (i) { if (set[i].starterCode) { set[i].starters = set[i].starters || {}; set[i].starters.Python = detab_(set[i].starterCode); } });
  var keys = geminiKeyCandidates_(optKey, tid, true);
  for (var attempt = 0; attempt < 2 && need().length; attempt++) {
    var idx = need(), payload = rqStarterPayload_(set, idx, language), res = [null];
    try {
      if (keys.length) res[0] = callGeminiApiCascade_(payload, keys[0], { deadlineMs: 45000 }); // falls back to Groq by itself
      else groqFallback_([payload], [0], res, null, "");
    } catch (e) { Logger.log("Starter templates (" + language + "): " + e.message); }
    var got = [];
    try { got = ((parseGeminiJson_(res[0] && res[0].text) || {}).templates || []).map(function (p) { return rqBuildStarter_(language, p); }); } catch (e) {}
    idx.forEach(function (i, k) { if (got[k] && rqReadsAndPrints_(language, got[k])) { set[i].starters = set[i].starters || {}; set[i].starters[language] = detab_(got[k]); (set[i].starterAi = set[i].starterAi || {})[language] = String(res[0].model || ""); } });
    rqCheckStarters_(idx.map(function (i) { return set[i]; }), language);
  }
  if (need().length) throw new Error(RQ_PREPARING_);
  withLock_(function () { // merge into the saved set (a teammate may have added another language meanwhile)
    var row = own ? srqRow_(tid, usn) : rqRow_(tid), saved = row ? parseJsonOr_(row.questionsJson, []) : [];
    if (saved.length !== set.length) return;
    set.forEach(function (t, i) { if (t.type === "code" && t.starters && t.starters[language]) { saved[i].starters = saved[i].starters || {}; saved[i].starters[language] = t.starters[language]; if (t.starterAi) saved[i].starterAi = Object.assign(saved[i].starterAi || {}, t.starterAi); } });
    if (own) srqSave_(tid, usn, { questionsJson: JSON.stringify(saved) }); else rqSave_(tid, { questionsJson: JSON.stringify(saved) });
    set = saved;
  });
  return set;
}

function rqStarterPayload_(set, idx, language) {
  var lang = { Python: "Python 3", Java: "Java", "C++": "C++17", C: "C (C11)", JavaScript: "JavaScript (Node.js)" }[language] || language;
  var tasks = idx.map(function (i, k) {
    var t = set[i];
    return "=== TASK " + (k + 1) + " ===\n" + t.prompt + "\nExamples (stdin -> stdout):\n" + (t.examples || []).map(function (e) { return e.input + "\n->\n" + expectedOutput_(e.output); }).join("\n---\n") +
      "\nPython template (same structure wanted):\n" + (t.starterCode || "");
  }).join("\n\n");
  var java = language === "Java";
  // The AI returns parts; rqBuildStarter_ puts them together around an EMPTY function body, so the solution can never be in it.
  var text = "You translate a Python starter template into " + lang + " for each task below, in the same order. Return JSON only: {\"templates\": [ one object per task ]}. Each object has:\n" +
    "- \"imports\": the import/include lines needed (" + (language === "C" ? "#include <stdio.h>, <string.h>, <stdlib.h> as needed" : language === "C++" ? "#include <iostream>, <vector>, <string>, <algorithm> as needed, plus 'using namespace std;'" : java ? "e.g. import java.util.*;" : language === "JavaScript" ? "usually empty" : "as needed") + ").\n" +
    "- \"signature\": ONLY the first line of the function the student writes, ending with '{'" + (java ? ", as 'public static <type> name(<params>) {'" : "") + ". Same name and parameters as the Python function.\n" +
    "- \"defaultReturn\": ONE statement returning a default value of the return type (e.g. 'return 0;', 'return -1;', 'return new ArrayList<>();', 'return \\\"\\\";'), or '' if it returns nothing.\n" +
    "- \"main\": the complete main " + (java ? "method ('public static void main(String[] args) { ... }', it goes inside class Main)" : language === "JavaScript" ? "code (reads all of stdin with require('fs').readFileSync(0, 'utf8'))" : "function") + " that reads standard input EXACTLY like the examples, calls the function and prints the result in EXACTLY the examples' output format.\n" +
    "RULES: never write the function body (we add '// Write your code here' and defaultReturn ourselves). Beginner-level code only: int, double, char, strings, booleans, plain arrays/lists" +
    " (C++: vector and string; Java: arrays, String, ArrayList, HashMap; C: arrays and char strings), if/else, loops. NEVER use pair, tuple, struct, typedef, extra classes, templates/generics you define, " +
    "pointers beyond what C's scanf needs, lambdas, streams, iterators or auto; pass data as simple parallel arrays. Indent with 4 spaces. Standard library only. The code must compile as it is.\n\n" + tasks;
  return {
    contents: [{ role: "user", parts: [{ text: text }] }],
    generationConfig: { temperature: 0.1, responseMimeType: "application/json",
      responseSchema: { type: "OBJECT", required: ["templates"], properties: { templates: { type: "ARRAY", items: { type: "OBJECT", required: ["signature", "defaultReturn", "main"],
        properties: { imports: { type: "STRING" }, signature: { type: "STRING" }, defaultReturn: { type: "STRING" }, main: { type: "STRING" } } } } } } }
  };
}

/** One template from the AI's parts, with an empty function body. "" if the parts are unusable. */
function rqBuildStarter_(language, p) {
  if (!p || typeof p !== "object") return "";
  var sig = String(p.signature || "").trim().split("\n")[0].replace(/\s*\{?\s*$/, " {"), main = detab_(String(p.main || "")).replace(/\s+$/, "");
  var ret = String(p.defaultReturn || "").trim().split("\n")[0];
  if (!/\(/.test(sig) || !main || /\b(for|while|if)\b/.test(ret)) return "";
  var ind = function (txt, n) { var pad = new Array(n + 1).join(" "); return txt.split("\n").map(function (l) { return l ? pad + l : l; }).join("\n"); };
  var body = "    // Write your code here" + (ret ? "\n    " + ret : "");
  var fn = sig + "\n" + body + "\n}";
  var imports = String(p.imports || "").trim();
  if (language === "Java") return (imports ? imports + "\n\n" : "") + "public class Main {\n" + ind(fn, 4) + "\n\n" + ind(main, 4) + "\n}\n";
  return (imports ? imports + "\n\n" : "") + fn + "\n\n" + main + "\n";
}

/** Notes on every task which AI model wrote it (staff see it; never sent to students). */
function rqMadeBy_(set, model) {
  (set || []).concat((set && set.spares) || []).forEach(function (t) { t.ai = String(model || ""); });
  return set;
}

/** AI reply -> 10 mcq + 3 code/sql (pick 2) + 1-4 mod tasks, or null when anything is missing. */
function rqNormalize_(raw, repoText, noMods) {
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
  var codes = (raw.codeTasks || []).slice(0, RQ_CODE_ + RQ_SPARE_).map(function (t, i) { return task(t, "code", "Code " + (i + 1) + (t && t.title ? ": " + t.title : ""), RQ_CODE_MARKS_); });
  var sql = raw.sqlTask && raw.sqlTask.prompt ? task(raw.sqlTask, "sql", "SQL query", RQ_CODE_MARKS_) : null;
  var nCode = sql ? RQ_CODE_ - 1 : RQ_CODE_, spares = codes.slice(nCode).filter(Boolean); // project uses SQL: 2 code + 1 SQL
  codes = codes.slice(0, nCode).concat(sql ? [sql] : []);
  var mods = rqMainLangMods_((raw.modTasks || []).filter(function (m) {
    return m && m.file && m.instruction && rqSnippetInRepo_(m.snippet, repoText);
  }), repoText).slice(0, RQ_MOD_).map(function (m) {
    return { type: "mod", title: "Modify " + String(m.file).split("/").pop(), file: String(m.file), snippet: String(m.snippet), prompt: String(m.instruction),
      rubric: (m.checks || []).map(String).slice(0, 4), hint: String(m.hint || ""), language: String(m.language || ""), marks: RQ_CODE_MARKS_, rules: RQ_RULES_ };
  });
  if (mcqs.length < RQ_MCQ_ || codes.length < RQ_CODE_ || codes.some(function (c) { return !c; }) || (!mods.length && !noMods)) return null;
  var set = mcqs.concat(codes, mods);
  set.spares = spares; // used by rqVerifyTasks_ only; never saved (JSON.stringify skips it)
  return set;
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
  // One quick try while the student waits; teammates arriving meanwhile wait for it. If it fails, the team is
  // queued for the background run and the page keeps asking until the set is ready (RQ_PREPARING_).
  var cache = CacheService.getScriptCache(), mk = "pg_rqgen_" + tid;
  if (cache.get(mk)) throw new Error(RQ_PREPARING_);
  cache.put(mk, "1", 150);
  var keys = geminiKeyCandidates_(optKey, tid, true), lastErr = "no Gemini API key available";
  for (var k = 0; k < keys.length && k < 1; k++) {
    try {
      var res = callGeminiApiCascade_(rqPayload_(tid, repo), keys[k], { deadlineMs: 75000 });
      var items = rqVerifyTasks_(rqMadeBy_(rqNormalize_(parseGeminiJson_(res.text), repo.summary), res.model));
      if (items) {
        rqSave_(tid, { status: "done", error: "", repoUrl: repo.url, questionsJson: JSON.stringify(items) });
        cache.remove(mk);
        return items;
      }
      lastErr = "AI returned an incomplete set";
    } catch (e) { lastErr = String(e.message || e); }
  }
  Logger.log("Team set " + tid + " not made on the spot (" + lastErr.slice(0, 120) + "); queued");
  try { if (!row || row.status !== "queued") rqSave_(tid, { status: "queued", error: "", queuedAt: new Date().toISOString(), attempts: 0 }); ensureGraderTrigger_(); } catch (qe) {}
  throw new Error(RQ_PREPARING_);
}

/**
 * Each student's own Part A + B set (StudentRepoQuestions tab): made from the same repo, told what teammates already got,
 * so teammates get different questions. Part C stays from the team set (one task per student there).
 * If it cannot be made now, the team set is used, so the test is never blocked.
 */
var SRQ_SHEET_ = "StudentRepoQuestions";
var SRQ_COLUMNS_ = ["key", "teamId", "studentUsn", "status", "questionsJson", "error", "attempts", "queuedAt", "updatedAt"];

function ensureStudentRepoQuestionsTable_() {
  var ss = getMasterSpreadsheet_();
  var sheet = ss.getSheetByName(SRQ_SHEET_) || ss.insertSheet(SRQ_SHEET_);
  if (sheet.getLastRow() === 0) { sheet.getRange(1, 1, 1, SRQ_COLUMNS_.length).setValues([SRQ_COLUMNS_]); sheet.setFrozenRows(1); invalidateTable_(SRQ_SHEET_); }
}
function srqKey_(tid, usn) { return resolveTeamId_(tid) + "|" + String(usn || "").trim().toUpperCase(); }
function srqRow_(tid, usn) {
  var k = srqKey_(tid, usn);
  return (getSheetRows_(SRQ_SHEET_) || []).filter(function (r) { return String(r.key) === k; })[0] || null;
}
function srqDone_(tid, usn) {
  var r = srqRow_(tid, usn), set = r && r.status === "done" ? parseJsonOr_(r.questionsJson, []) : [];
  return set.length >= RQ_MCQ_ + RQ_CODE_ && set[RQ_MCQ_] && set[RQ_MCQ_].rules === RQ_RULES_ ? set : null;
}
function srqSave_(tid, usn, fields) {
  ensureStudentRepoQuestionsTable_();
  var k = srqKey_(tid, usn);
  fields.updatedAt = new Date().toISOString();
  if (srqRow_(tid, usn)) updateRow_(SRQ_SHEET_, "key", k, fields);
  else appendRow_(SRQ_SHEET_, Object.assign({ key: k, teamId: resolveTeamId_(tid), studentUsn: String(usn).trim().toUpperCase(), status: "", questionsJson: "", error: "", attempts: 0, queuedAt: "" }, fields));
}

/** What teammates already got (team set + their own sets): the AI is told to ask about other things. */
function rqAvoidList_(tid, usn, teamSet) {
  var list = [], me = srqKey_(tid, usn), team = resolveTeamId_(tid);
  var add = function (set) { (set || []).forEach(function (t) { if (t.type === "mcq" || t.type === "code" || t.type === "sql") list.push(String(t.prompt || "").replace(/\s+/g, " ").slice(0, 140)); }); };
  add(teamSet);
  (getSheetRows_(SRQ_SHEET_) || []).forEach(function (r) { if (String(r.teamId) === team && String(r.key) !== me && r.status === "done") add(parseJsonOr_(r.questionsJson, [])); });
  return list.slice(-80);
}

function getStudentRepoTestSet_(teamId, usn, optKey) {
  ensureStudentRepoQuestionsTable_();
  var tid = resolveTeamId_(teamId);
  var mine = srqDone_(tid, usn);
  if (mine) return mine;
  var team = getTeamRepoTestSet_(tid, optKey);
  var repo = readTeamRepo_(tid);
  if (!repo.ok) return team;
  var opts = { forStudent: String(usn).trim().toUpperCase(), avoid: rqAvoidList_(tid, usn, team), withMods: /~MOCK$/i.test(String(usn)) };
  var keys = geminiKeyCandidates_(optKey, tid, true);
  for (var k = 0; k < keys.length && k < 1; k++) { // one quick try; otherwise the team's set, so the test opens now
    try {
      var res = callGeminiApiCascade_(rqPayload_(tid, repo, opts), keys[k], { deadlineMs: 60000 });
      var items = rqVerifyTasks_(rqMadeBy_(rqNormalize_(parseGeminiJson_(res.text), repo.summary, true), res.model), team);
      if (items) { srqSave_(tid, usn, { status: "done", error: "", questionsJson: JSON.stringify(items) }); return items; }
    } catch (e) { Logger.log("Student set " + opts.forStudent + ": " + e.message); }
  }
  return team; // could not be made now: the team's set, so the test still opens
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
      if (i && deadline && Date.now() > deadline + RQ_CHECK_MS_) return; // stays queued for the next run
      var res = results[i], items = null, runErr = "";
      try { if (res.ok) items = rqVerifyTasks_(rqMadeBy_(rqNormalize_(parseGeminiJson_(res.text), x.repo.summary), res.model)); } catch (e) { runErr = String(e.message || e).slice(0, 200); }
      if (items) {
        rqSave_(x.teamId, { status: "done", error: "", attempts: x.attempts, repoUrl: x.repo.url, questionsJson: JSON.stringify(items) });
        done++;
      } else {
        var why = res.ok ? runErr || "AI returned an incomplete set" : String(res.error || "AI failed").slice(0, 300);
        var giveUp = x.attempts >= RQ_MAX_ATTEMPTS_;
        rqSave_(x.teamId, { status: giveUp ? "error" : "queued", error: why, attempts: x.attempts });
        if (giveUp) done++;
      }
    });
  }
  var st = processStudentRepoQueue_(deadline, Math.max(0, RQ_BATCH_ - ready.length));
  return { done: done, remaining: Math.max(0, queued.length - done), studentsDone: st.done, studentsRemaining: st.remaining };
}

/** Background: queued student sets whose team set is ready, in one parallel AI call. */
function processStudentRepoQueue_(deadline, max) {
  if (!max || (deadline && Date.now() > deadline - 60000) || !getMasterSpreadsheet_().getSheetByName(SRQ_SHEET_)) return { done: 0, remaining: 0 };
  var queued = (getSheetRows_(SRQ_SHEET_) || []).filter(function (r) { return r.status === "queued"; });
  var ready = [];
  queued.slice(0, max * 3).forEach(function (r) {
    if (ready.length >= max) return;
    var teamRow = rqRow_(r.teamId), team = teamRow && teamRow.status === "done" ? parseJsonOr_(teamRow.questionsJson, []) : null;
    if (!team || !team.length) return; // team set first
    var repo = readTeamRepo_(r.teamId);
    if (!repo.ok) { srqSave_(r.teamId, r.studentUsn, { status: "error", error: repo.error }); return; }
    ready.push({ r: r, repo: repo, team: team, opts: { forStudent: String(r.studentUsn), avoid: rqAvoidList_(r.teamId, r.studentUsn, team) } });
  });
  if (!ready.length) return { done: 0, remaining: queued.length };
  var key = geminiKeyCandidates_(null, ready[0].r.teamId, true)[0];
  var results = key ? callGeminiParallel_(ready.map(function (x) { return rqPayload_(x.r.teamId, x.repo, x.opts); }), key, { deadlineMs: 150000 }) :
    ready.map(function () { return { ok: false, error: "no Gemini API key available" }; });
  var done = 0;
  ready.forEach(function (x, i) {
    if (i && deadline && Date.now() > deadline + RQ_CHECK_MS_) return; // stays queued for the next run
    var items = null, runErr = "", attempts = Number(x.r.attempts || 0) + 1;
    try { if (results[i].ok) items = rqVerifyTasks_(rqMadeBy_(rqNormalize_(parseGeminiJson_(results[i].text), x.repo.summary, true), results[i].model), x.team); } catch (e) { runErr = String(e.message || e).slice(0, 200); }
    if (items) { srqSave_(x.r.teamId, x.r.studentUsn, { status: "done", error: "", attempts: attempts, questionsJson: JSON.stringify(items) }); done++; }
    else srqSave_(x.r.teamId, x.r.studentUsn, { status: attempts >= RQ_MAX_ATTEMPTS_ ? "error" : "queued", attempts: attempts, error: results[i].ok ? runErr || "AI returned an incomplete set" : String(results[i].error || "").slice(0, 200) });
  });
  return { done: done, remaining: queued.length - done };
}

/** HOD / Faculty (own teams): every team's status and questions. */
function getRepoQuestions_(caller) {
  ensureRepoQuestionsTable_();
  var rows = getSheetRows_(RQ_SHEET_) || [];
  if (caller.role !== "HOD") rows = rows.filter(function (r) { try { return callerCanAccessTeam_(caller, r.teamId); } catch (e) { return false; } });
  var byTeam = {}; // each student's own Part A + B set
  if (getMasterSpreadsheet_().getSheetByName(SRQ_SHEET_)) (getSheetRows_(SRQ_SHEET_) || []).forEach(function (s) {
    (byTeam[String(s.teamId)] = byTeam[String(s.teamId)] || []).push({ usn: String(s.studentUsn || ""), status: s.status, error: s.error, updatedAt: s.updatedAt,
      questions: parseJsonOr_(s.questionsJson, []) });
  });
  return {
    success: true,
    teams: rows.map(function (r) {
      return { teamId: r.teamId, repoUrl: r.repoUrl, status: r.status, error: r.error, updatedAt: r.updatedAt,
        questions: parseJsonOr_(r.questionsJson, []),
        students: (byTeam[String(resolveTeamId_(r.teamId))] || []).sort(function (a, b) { return a.usn.localeCompare(b.usn); }) };
    })
  };
}

/**
 * Part D: the team's debugging programs in one language, made the first time a student opens Part D.
 * One AI call writes small stdin/stdout programs from the team's code, each with a correct and a buggy copy.
 * Kept only if the correct copy runs on every input (its output becomes the expected output)
 * and the buggy copy runs but fails at least one input. Saved at the end of the team set as type "debug".
 */
var RQ_DEBUG_TESTS_ = 5;
function rqEnsureDebugTasks_(teamId, language, optKey) {
  var tid = resolveTeamId_(teamId);
  var set = getTeamRepoTestSet_(tid, optKey);
  if (set.some(function (t) { return t.type === "debug" && t.language === language && !rqDebugLeaks_(t.buggyCode); })) return set;
  var cache = CacheService.getScriptCache(), flag = "rq_dbg_" + stableHash_(tid + "|" + language);
  if (cache.get(flag)) throw new Error(RQ_PREPARING_); // a teammate's request is making them now
  cache.put(flag, "1", 300);
  try {
    var repo = readTeamRepo_(tid), runKey = "";
    try { runKey = teamCompilerKey_(tid); } catch (e) {}
    var keys = geminiKeyCandidates_(optKey, tid, true), made = [];
    for (var attempt = 0; attempt < 2 && !made.length; attempt++) {
      var payload = rqDebugPayload_(repo.summary || "", language), res = [null];
      try {
        if (keys.length) res[0] = callGeminiApiCascade_(payload, keys[0], { deadlineMs: 60000 });
        else groqFallback_([payload], [0], res, null, "");
      } catch (e) { Logger.log("Debug tasks (" + language + "): " + e.message); }
      var progs = [];
      try { progs = (parseGeminiJson_(res[0] && res[0].text) || {}).programs || []; } catch (e) {}
      // shortcut: about 30 runs one after another (up to a minute); upgrade to fetchAll if teams wait too long
      progs.slice(0, 3).forEach(function (p) {
        var t = rqCheckDebug_(p, language, runKey);
        if (t) made.push(t);
      });
    }
    if (!made.length) throw new Error(RQ_PREPARING_);
    return withLock_(function () {
      var row = rqRow_(tid), saved = row ? parseJsonOr_(row.questionsJson, []) : set;
      if (saved.some(function (t) { return t.type === "debug" && t.language === language && !rqDebugLeaks_(t.buggyCode); })) return saved;
      saved = saved.filter(function (t) { return !(t.type === "debug" && t.language === language); }).concat(made); // leaking ones replaced
      rqSave_(tid, { questionsJson: JSON.stringify(saved) });
      return saved;
    });
  } finally { cache.remove(flag); }
}

/** One AI program checked by running it: the task, or null. */
function rqCheckDebug_(p, language, runKey) {
  if (!p || !p.correctCode || !p.buggyCode || String(p.correctCode).trim() === String(p.buggyCode).trim()) return null;
  if (rqDebugLeaks_(p.buggyCode)) return null; // a comment that points at the bug gives the answer away
  var tests = [], buggyFails = false, buggyRan = false;
  var inputs = (p.inputs || []).map(String).slice(0, RQ_DEBUG_TESTS_);
  if (inputs.length < 3) return null;
  for (var i = 0; i < inputs.length; i++) {
    var ok = runCodeOnline_(language, p.correctCode, inputs[i], runKey);
    if (!ok.ok && /not set up|not supported/.test(ok.error || "")) throw new Error("Part D needs the code runner: " + ok.error);
    if (!ok.ok || ok.exitCode !== 0 || ok.error || !String(ok.output || "").trim()) return null;
    tests.push({ input: inputs[i], output: String(ok.output).replace(/\s+$/, "") });
    var bad = runCodeOnline_(language, p.buggyCode, inputs[i], runKey);
    if (!bad.ok) return null;
    if (bad.exitCode === 0 && !/error/i.test(bad.error || "")) buggyRan = true;
    if (bad.exitCode !== 0 || !sameOutput_(bad.output, ok.output)) buggyFails = true;
  }
  if (!buggyRan || !buggyFails) return null; // must compile, and the bug must show on at least one input
  return { type: "debug", language: language, file: "", marks: 10, title: String(p.title || "Find and fix the bugs").slice(0, 120),
    prompt: String(p.prompt || "").slice(0, 2000), buggyCode: detab_(String(p.buggyCode)), correctCode: String(p.correctCode), tests: tests };
}

/** True if a comment in the buggy code talks about the bug (the AI sometimes writes "// bug: should be ..."). */
function rqDebugLeaks_(code) {
  return /([/][/]|#|[/][*]|--)[^\n]*\b(bugs?|fix(ed)?|should( be)?|wrong|off[- ]by[- ]one|correct(ly)?|mistake|error here)\b/i.test(String(code || ""));
}

function rqDebugPayload_(summary, language) {
  var text = "You write DEBUGGING tasks for a proctored test of 5th-semester B.E. CSE students, based on their own team project below.\n" +
    "Return JSON only: {\"programs\": [3 objects]}. Each object:\n" +
    "- \"title\": short name.\n- \"prompt\": what the program must do, its input format and output format (plain words, no hints about the bugs).\n" +
    "- \"correctCode\": a complete " + language + " program (" + (language === "Java" ? "class Main" : "with a main") + ") of 25-50 lines that reads standard input and prints the answer, " +
    "implementing an algorithm or data handling this project really uses (search, sort, filtering, scheduling, matching, counting...).\n" +
    "- \"buggyCode\": the SAME program with exactly 2 logic bugs added (wrong comparison, off-by-one, wrong variable, wrong initial value, missing update). " +
    "It MUST still compile and run; otherwise identical to correctCode. NEVER write any comment about the bugs (no \"bug\", \"fix\", \"should be\", \"wrong\"); the student must find them.\n" +
    "- \"inputs\": 5 different stdin inputs, including edge cases, where at least 2 make the buggy code print a wrong answer.\n" +
    "Beginner-level code only: basic types, arrays/lists, strings, if/else, loops, simple functions. Standard library only. Indent with 4 spaces.\n\n" +
    String(summary).slice(0, 30000);
  return {
    contents: [{ role: "user", parts: [{ text: text }] }],
    generationConfig: { temperature: 0.4, responseMimeType: "application/json",
      responseSchema: { type: "OBJECT", required: ["programs"], properties: { programs: { type: "ARRAY", items: { type: "OBJECT",
        required: ["title", "prompt", "correctCode", "buggyCode", "inputs"],
        properties: { title: { type: "STRING" }, prompt: { type: "STRING" }, correctCode: { type: "STRING" }, buggyCode: { type: "STRING" },
          inputs: { type: "ARRAY", items: { type: "STRING" } } } } } } } }
  };
}
