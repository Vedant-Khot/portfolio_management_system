/**
 * Descriptive answers are graded by AI: retries across keys on 429/503, keyword fallback only
 * after 3 failed tries (flagged for faculty review), faculty re-grade, and API keys accepted
 * when Gemini is busy. Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { createGas } = require("./gas_harness");

const ANSWER = "Fixed buffers prevent memory exhaustion by limiting queued observations to 10,000 slots. The 500 ms correlation window prevents indefinite waiting, while a 1 ms clock offset ensures delay calculations are reliable.";
const KEY_A = "A".repeat(39), KEY_B = "B".repeat(39);

/** Gemini mock: `plan(key, n)` returns an HTTP code for the n-th grading call (200 = graded). */
function setup(plan, opts) {
  opts = opts || {};
  const teamProps = opts.teamKeys ? { "TEAM_KEYS_A-03": JSON.stringify(opts.teamKeys) } : {};
  const g = createGas({ scriptProperties: Object.assign({ FEATURE_AI_MENTOR_ENABLED: "true" }, teamProps, opts.props || {}) });
  g.ctx.getStageSpecificPortfolioPayload_ = () => ({ hasDeliverables: true, title: "Probe" });
  g.ctx.Utilities.sleep = () => {};
  const seen = [];
  let n = 0;
  g.ctx.UrlFetchApp = {
    fetchAll(reqs) { return reqs.map(r => this.fetch(r.url, r)); },
    fetch(url, req) {
      const key = decodeURIComponent((url.match(/key=([^&]+)/) || [])[1] || "");
      const prompt = JSON.parse(req.payload).contents[0].parts[0].text;
      if (/EXAMINATION MANDATE/.test(prompt)) {
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ mcqs: [], descriptives: [] }) }] } }] }) };
      }
      seen.push(key);
      const code = plan(key, n++);
      if (code !== 200) return { getResponseCode: () => code, getContentText: () => '{"error":{"message":"busy"}}' };
      const body = { answersQuestion: true, relevanceReason: "", conceptMatches: [0, 1, 2, 3].map(i => ({ conceptIndex: i, matched: true })), criticalMisconceptions: [], progressiveHint: "good" };
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) };
    }
  };
  const token = g.ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  // The student's own key: entered once, kept in the ApiKeys sheet under their USN.
  const ownKey = opts.optKey === undefined ? KEY_A : opts.optKey;
  if (ownKey) { g.ctx.saveTeamApiKey_("A-03", ownKey, "Student", "01FE24BCI028"); g.ctx.clearTableMemo_(); }
  g.call = (action, p, tok) => g.ctx.apiDispatcher({ action, token: tok || token, payload: Object.assign({ stage: 1, personaId: "systems" }, p) });
  g.seen = seen;
  return g;
}

function answerFirst(g) {
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const qid = a.descriptives[0].questionId;
  const r = g.call("submitStudentDescriptive", { questionId: qid, studentAnswer: ANSWER });
  assert.equal(r.success, true, r.error);
  g.ctx.gradePendingDescAnswers_();
  g.ctx.clearTableMemo_();
  const s = g.ctx.summarizeQuestionAttempts_(g.ctx.getAllocationAttempts_(a.allocationId), qid, "descriptive");
  return { a, qid, attempt: s.last };
}

test("429/503 on the student's key: the next key is tried and the AI grades the answer", () => {
  const g = setup(key => (key === KEY_A ? 429 : 200), { teamKeys: [KEY_B] });
  const { attempt } = answerFirst(g);
  assert.equal(attempt.grader, "ai");
  assert.equal(Number(attempt.scoreAwarded), 1);
  assert.ok(g.seen.includes(KEY_A) && g.seen.includes(KEY_B), "failed over to the team key");
});

test("a busy single key is retried (back-off) before giving up", () => {
  let calls = 0;
  const g = setup(() => (++calls <= 3 ? 503 : 200)); // the first try's 3 model calls are busy
  const { attempt } = answerFirst(g);
  assert.equal(attempt.grader, "ai", "second try succeeds");
});

test("keyword fallback only after 3 failed AI tries, and flagged for faculty review", () => {
  const g = setup(() => 503, { teamKeys: [KEY_B] });
  g.ctx.MT_AI_RETRY_WINDOW_MS_ = 0; // this test is about the fallback itself, not the retry window
  const { a, qid, attempt } = answerFirst(g);
  assert.equal(attempt.grader, "rule");
  assert.match(String(attempt.progressiveHint), /Needs faculty review: graded by keyword fallback, not AI/);
  assert.match(String(attempt.progressiveHint), /after 3 tries/);
  const tries = g.seen.length;
  assert.ok(tries >= 3 && tries <= 15, "one batch call, one batch retry, then 3 tries (each over up to 3 models), got " + tries);

  // Faculty sees the flag; the student sees it after the final submit (with a short reason, not the rubric)
  const facTok = g.ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  const row = g.call("getAssessmentResults", { allocationId: a.allocationId }, facTok).data.results[0]; // full view of this test
  const q = row.questions.find(x => x.questionId === qid);
  assert.equal(q.needsReview, true);
  const listRow = g.call("getAssessmentResults", {}, facTok).data.results.find(r => r.allocationId === a.allocationId);
  assert.deepEqual([listRow.needsReview, listRow.flaggedCount, listRow.hasAudit, listRow.questions], [true, 1, true, undefined], "list: summary only");
  const fin = g.call("finalizeStudentDescriptive", {}).data;
  assert.equal(fin.results.find(r => r.questionId === qid).needsReview, true);
  assert.match(fin.results.find(r => r.questionId === qid).hint, /^Your answer does not (respond to what this question asks|yet explain all the key points the question asks for).$/, "a fixed reason, not the keyword list");
});

test("faculty re-grade with AI clears the flag; a manual mark also clears it; students cannot re-grade", () => {
  let aiUp = false;
  const g = setup(() => (aiUp ? 200 : 503), { teamKeys: [KEY_B] });
  g.ctx.MT_AI_RETRY_WINDOW_MS_ = 0; // this test is about the fallback itself, not the retry window
  const { a, qid, attempt } = answerFirst(g);
  const hod = g.ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;

  const still = g.call("regradeDescriptiveAttempt", { attemptId: attempt.attemptId }, hod).data;
  assert.equal(still.regraded, false, "AI still down: nothing changes");

  const student = g.call("regradeDescriptiveAttempt", { attemptId: attempt.attemptId });
  assert.match(String(student.error), /403/);

  aiUp = true;
  const done = g.call("regradeDescriptiveAttempt", { attemptId: attempt.attemptId }, hod).data;
  assert.equal(done.regraded, true);
  g.ctx.clearTableMemo_();
  const row = g.call("getAssessmentResults", { allocationId: a.allocationId }, hod).data.results[0];
  const q = row.questions.find(x => x.questionId === qid);
  assert.equal(q.needsReview, false);
  assert.equal(q.scoreAwarded, 1);
  assert.equal(q.grader, "ai");
});

test("no key at all: fallback is flagged with the reason", () => {
  const g = setup(() => 200, { optKey: "" });
  const { attempt } = answerFirst(g);
  assert.equal(attempt.grader, "rule");
  assert.match(String(attempt.progressiveHint), /no Gemini API key available/);
});

/* ---------- API key check in the browser ---------- */
function keyChecker(responses) {
  const src = fs.readFileSync(path.join(__dirname, "..", "rag_mentor.html"), "utf8");
  const start = src.indexOf("  async function checkGeminiKeyStatus(apiKey) {");
  const end = src.indexOf("  window.checkGeminiKeyStatus_ = checkGeminiKeyStatus;");
  const queue = responses.slice();
  const ctx = vm.createContext({
    window: {}, AbortController, setTimeout: (fn) => { fn && setImmediate(fn); return 0; }, clearTimeout() {},
    fetch: async () => {
      const r = queue.shift();
      if (r instanceof Error) throw r;
      return { ok: r.status === 200, status: r.status, json: async () => r.body || {} };
    }
  });
  vm.runInContext(src.slice(start, end) + "\nwindow.check = checkGeminiKeyStatus;", ctx);
  return ctx.window.check;
}

test("key check: 429 / 503 / timeouts accept the key; only a rejected key is invalid", async () => {
  const busy429 = { status: 429, body: { error: { message: "Resource has been exhausted (e.g. check quota)." } } };
  const busy503 = { status: 503, body: { error: { message: "The model is overloaded. Please try again later." } } };
  assert.equal((await keyChecker([busy429, busy503])("k"))?.status, "busy");
  const timeout = Object.assign(new Error("aborted"), { name: "AbortError" });
  assert.equal((await keyChecker([timeout, timeout])("k")).status, "busy");
  assert.equal((await keyChecker([busy503, { status: 200 }])("k")).status, "valid", "retried once");
  assert.equal((await keyChecker([{ status: 200 }])("k")).status, "valid");
  const bad = { status: 400, body: { error: { message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT", details: [{ reason: "API_KEY_INVALID" }] } } };
  assert.equal((await keyChecker([bad])("k")).status, "invalid");
  assert.equal((await keyChecker([{ status: 403, body: { error: { message: "Permission denied" } } }])("k")).status, "invalid");
});

test("both key dialogs use the lightweight check and accept a busy Gemini", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "rag_mentor.html"), "utf8");
  assert.equal((src.match(/await checkGeminiKeyStatus\(raw\)/g) || []).length, 2);
  assert.match(src, /Gemini is busy right now/);
  assert.doesNotMatch(src, /contents: \[\{ parts: \[\{ text: "Hello" \}\] \}\]/, "no generation call to validate a key");
});

/* ---------- Clearing all AI Mentor tests ---------- */
test("clear all tests: backs up every table first, then empties it; a failed backup clears nothing", () => {
  const g = setup(() => 200, { teamKeys: [KEY_B] });
  answerFirst(g);
  const ss = g.ctx.getMasterSpreadsheet_();
  const before = ss.getSheetByName("StudentQuestionAttempts").rows.length;
  assert.ok(before > 1);

  ss.failCopy = true;
  const hod = g.ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  const failed = g.ctx.apiDispatcher({ action: "adminClearAllAssessmentData", token: hod, payload: {} });
  assert.match(String(failed.error), /nothing was cleared/);
  assert.equal(ss.getSheetByName("StudentQuestionAttempts").rows.length, before, "untouched");

  ss.failCopy = false;
  const r = g.ctx.apiDispatcher({ action: "adminClearAllAssessmentData", token: hod, payload: {} }).data;
  assert.ok(r.backups.some(n => /^StudentQuestionAttempts_backup_\d{8}_\d{4}$/.test(n)));
  assert.ok(r.backups.some(n => /^StudentAllocations_backup_/.test(n)));
  for (const t of ["StudentAllocations", "StudentQuestionAttempts", "QuestionBanks"]) {
    assert.equal(ss.getSheetByName(t).rows.length, 1, t + " emptied (header kept)");
  }
  const backup = ss.getSheetByName(r.backups.find(n => /^StudentQuestionAttempts_backup_/.test(n)));
  assert.equal(backup.rows.length, before, "backup holds every row");

  // Students start fresh
  g.ctx.clearTableMemo_();
  const fresh = g.call("getStudentPersonaAssessment", {}).data;
  assert.equal(fresh.mcqSubmitted, false);
  assert.ok(fresh.descriptives.every(d => d.attemptsCount === 0));

  const student = g.ctx.apiDispatcher({ action: "adminClearAllAssessmentData", token: g.ctx.authenticateUser_("01FE24BCI029", "12345").session.token, payload: {} });
  assert.match(String(student.error), /403/);
});

/* ---------- Load problems seen in the 60-student test ---------- */
test("descriptive: an answer saved but not yet graded is not lost; a retry counts as saved; it is graded at Submit", () => {
  const g = setup(() => 200, { teamKeys: [KEY_B] });
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const qid = a.descriptives[0].questionId;
  const first = g.call("submitStudentDescriptive", { questionId: qid, studentAnswer: ANSWER });
  assert.equal(first.success, true, first.error);

  const retry = g.call("submitStudentDescriptive", { questionId: qid, studentAnswer: ANSWER });
  assert.equal(retry.success, true, "same answer again counts as saved: " + retry.error);
  assert.equal(retry.data.saved, true);
  const other = g.call("submitStudentDescriptive", { questionId: qid, studentAnswer: "A completely different answer about something else entirely here" });
  assert.match(String(other.error), /already been answered/, "a different answer still cannot replace it");

  // Make the stuck attempt older than the re-grade threshold, then Submit (review)
  const sheet = g.ctx.getMasterSpreadsheet_().getSheetByName("StudentQuestionAttempts");
  const h = sheet.rows[0].map(String);
  sheet.rows.forEach((r, i) => { if (i && r[h.indexOf("questionId")] === qid) r[h.indexOf("submittedAt")] = new Date(Date.now() - 3 * 60 * 1000).toISOString(); });
  g.ctx.clearTableMemo_();
  const review = g.call("reviewStudentDescriptive", {}).data;
  assert.equal(review.pending, false);
  const row = review.questions.find(q => q.questionId === qid);
  assert.equal(row.status, "correct", "graded at Submit, not recorded as 0");
  assert.equal(row.lastAnswer, ANSWER, "the student's own answer comes back for a reattempt");
});

test("MCQ: answers sent with Submit are recorded even if their background save failed", () => {
  const g = setup(() => 200);
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const answers = {};
  a.mcqs.forEach((q, i) => { answers[q.questionId] = Number(g.ctx.getBankQuestion_(q.questionId).correctIndex); });
  // only the first answer reached the server before Submit
  g.call("submitStudentMcq", { questionId: a.mcqs[0].questionId, selectedIndex: answers[a.mcqs[0].questionId] });
  const sub = g.call("submitStudentMcqBatch", { answers }).data;
  assert.equal(sub.mcqScore, a.mcqs.length, "all selected answers counted");
  assert.ok(sub.results.every(r => r.attemptsCount === 1), "no duplicate attempt for the answer that was already saved");
});

test("AI grading stops after ~25 s in total, so slow Gemini cannot hold a request for minutes", () => {
  const g = setup(() => 200);
  let now = Date.now();
  g.ctx.__fakeNow = () => now;
  vm.runInContext("Date.now = function () { return __fakeNow(); };", g.ctx);
  let fetches = 0;
  g.ctx.UrlFetchApp = {
    fetchAll(reqs) { return reqs.map(r => this.fetch(r.url, r)); },
    fetch() { fetches++; now += 10000; return { getResponseCode: () => 503, getContentText: () => "busy" }; }
  };
  const start = now;
  const r = g.ctx.gradeWithAiRetries_({ questionText: "q", expectedAnswer: "e" }, [{ concept: "c" }], "answer", KEY_A, "A-03");
  assert.equal(r.result, null);
  assert.ok(now - start <= 35000, "used " + (now - start) / 1000 + " s");
  assert.ok(fetches <= 4, fetches + " Gemini calls");
});

/* ---------- background batch grader ---------- */
function pendingAttempts(g, n) {
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const ids = [];
  for (let i = 0; i < n; i++) {
    const id = "ATT_P" + i;
    g.ctx.appendRow_(g.ctx.MT.SHEETS.attempts, {
      attemptId: id, allocationId: a.allocationId, questionId: a.descriptives[i % a.descriptives.length].questionId,
      studentUsn: "01FE24BCI028", type: "descriptive", attemptNumber: 1, responseAnswer: ANSWER + " " + i,
      isCorrect: false, scoreAwarded: 0, conceptMatchesJson: "[]", progressiveHint: g.ctx.DESC_PENDING_HINT_,
      grader: "", submittedAt: new Date(Date.now() - (n - i) * 1000).toISOString()
    });
    ids.push(id);
  }
  g.ctx.clearTableMemo_();
  return ids;
}
const attemptRow = (g, id) => { g.ctx.clearTableMemo_(); return g.ctx.getSheetRows_(g.ctx.MT.SHEETS.attempts).find(r => r.attemptId === id); };

test("grader: pending answers are graded in one parallel batch with the team's key", () => {
  const g = setup(() => 200, { teamKeys: [KEY_B], optKey: "" });
  const ids = pendingAttempts(g, 3);
  let calls = 0, reqs = 0;
  const fa = g.ctx.UrlFetchApp.fetchAll.bind(g.ctx.UrlFetchApp);
  g.ctx.UrlFetchApp.fetchAll = r => { calls++; reqs += r.length; return fa(r); };
  const r = g.ctx.gradePendingDescAnswers_();
  assert.deepEqual([r.graded, r.remaining], [3, 0]);
  ids.forEach(id => assert.equal(attemptRow(g, id).grader, "ai"));
  assert.deepEqual([calls, reqs], [1, 3]);
  assert.deepEqual(g.seen, [KEY_B, KEY_B, KEY_B]);
});

test("grader: an answer is graded once even if two graders run", () => {
  const g = setup(() => 503, { teamKeys: [KEY_B] });
  const [id] = pendingAttempts(g, 1);
  assert.deepEqual([...g.ctx.claimPendingDescAttempts_([id])], [id]);
  assert.equal(g.ctx.claimPendingDescAttempts_([id]).length, 0);
  const hod = g.ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  assert.equal(g.call("regradeDescriptiveAttempt", { attemptId: id }, hod).data.regraded, false);
  assert.equal(g.seen.length, 0, "no AI call for a claimed answer");
  // a claim lives 7 minutes (longer than the 6-minute run limit), then it can be retaken
  g.ctx.updateRow_(g.ctx.MT.SHEETS.attempts, "attemptId", id, { grader: "claim:" + new Date(Date.now() - 6.5 * 60000).toISOString() });
  g.ctx.clearTableMemo_();
  assert.equal(g.ctx.claimPendingDescAttempts_([id]).length, 0, "a run may still be grading it");
  g.ctx.updateRow_(g.ctx.MT.SHEETS.attempts, "attemptId", id, { grader: "claim:" + new Date(Date.now() - 7.5 * 60000).toISOString() });
  g.ctx.clearTableMemo_();
  assert.deepEqual([...g.ctx.claimPendingDescAttempts_([id])], [id]);
});

test("grader: Gemini down -> keyword-graded + needs review, nothing left in progress", () => {
  const g = setup(() => 503, { teamKeys: [KEY_B] });
  g.ctx.MT_AI_RETRY_WINDOW_MS_ = 0; // this test is about the fallback itself, not the retry window
  const ids = pendingAttempts(g, 3);
  g.ctx.gradePendingDescAnswers_();
  ids.forEach(id => {
    const a = attemptRow(g, id);
    assert.notEqual(a.progressiveHint, g.ctx.DESC_PENDING_HINT_);
    assert.equal(a.grader, "rule");
    assert.match(String(a.progressiveHint), /Needs faculty review/);
  });
});

test("grader: stops starting batches after the time budget", () => {
  const g = setup(() => 200, { teamKeys: [KEY_B] });
  pendingAttempts(g, 25);
  let now = Date.now();
  g.ctx.__now = () => now;
  vm.runInContext("Date.now = __now", g.ctx);
  const fetch = g.ctx.UrlFetchApp.fetch.bind(g.ctx.UrlFetchApp);
  g.ctx.UrlFetchApp.fetch = (u, r) => { now += 10000; return fetch(u, r); };
  const r = g.ctx.gradePendingDescAnswers_(15000);
  assert.ok(r.remaining > 0 && r.graded > 0, JSON.stringify(r));
});

test("grader: team key is used before the server GEMINI_API_KEY", () => {
  const g = setup(() => 200, { props: { GEMINI_API_KEY: KEY_A }, teamKeys: [KEY_B], optKey: "" });
  pendingAttempts(g, 2);
  g.ctx.gradePendingDescAnswers_();
  assert.deepEqual([...g.seen], [KEY_B, KEY_B]);
});

test("grader: a late AI result never overwrites a faculty mark", () => {
  const g = setup(() => 200, { teamKeys: [KEY_B] });
  const [id] = pendingAttempts(g, 1);
  g.ctx.claimPendingDescAttempts_([id]);
  const hod = g.ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  const o = g.call("overrideFacultyDescriptiveScore", { attemptId: id, newScore: 0.5, reason: "manual" }, hod);
  assert.equal(o.success, true, o.error);
  g.ctx.storeDescGrades_([{ attemptId: id, allocationId: attemptRow(g, id).allocationId, ev: { scoreAwarded: 1, conceptMatches: [], progressiveHint: "ai", grader: "ai" } }]);
  const a = attemptRow(g, id);
  assert.equal(Number(a.scoreAwarded), 0.5);
  assert.match(String(a.progressiveHint), /Score overridden by faculty/);
});

test("save: a descriptive answer is stored in progress without calling Gemini", () => {
  const g = setup(() => 200);
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const qid = a.descriptives[0].questionId;
  const r = g.call("submitStudentDescriptive", { questionId: qid, studentAnswer: ANSWER });
  assert.equal(r.data.saved, true);
  assert.equal(g.seen.length, 0, "no Gemini call during the save");
  const s = g.ctx.summarizeQuestionAttempts_(g.ctx.getAllocationAttempts_(a.allocationId), qid, "descriptive");
  assert.equal(s.last.progressiveHint, "Evaluation in progress...");
});

test("save: the student's key is added to the team list once", () => {
  const g = setup(() => 200);
  const a = g.call("getStudentPersonaAssessment", {}).data;
  g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: ANSWER });
  g.call("submitStudentDescriptive", { questionId: a.descriptives[1].questionId, studentAnswer: ANSWER + " Second question, different words entirely about timeouts and retries." });
  g.ctx.clearTableMemo_();
  assert.deepEqual(Array.from(g.ctx.getTeamApiKeys_("A-03").keys), [KEY_A]);
  assert.equal(g.ctx.apiKeyRows_().filter(r => r.key === KEY_A).length, 1, "saved once");
});

test("review: an answer in progress for 10 minutes is never recorded as 0", () => {
  const g = setup(() => 200);
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const qid = a.descriptives[0].questionId;
  g.call("submitStudentDescriptive", { questionId: qid, studentAnswer: ANSWER });
  const sheet = g.ctx.getMasterSpreadsheet_().getSheetByName("StudentQuestionAttempts");
  const h = sheet.rows[0].map(String);
  sheet.rows.forEach((r, i) => { if (i) r[h.indexOf("submittedAt")] = new Date(Date.now() - 10 * 60 * 1000).toISOString(); });
  g.ctx.clearTableMemo_();
  g.ctx.regradeUnfinishedDescAnswers_ = () => 0; // the grader has not run
  const r = g.call("reviewStudentDescriptive", {}).data;
  assert.equal(r.pending, true);
  assert.ok(!sheet.rows.some(row => row.some(c => /recorded as 0/.test(String(c)))));
});

function fakeClock(g) {
  let now = Date.now();
  g.ctx.__fakeNow = () => now;
  vm.runInContext("Date.now = function () { return __fakeNow(); };", g.ctx);
  return min => { now += min * 60000; };
}

test("trigger: the first pending save installs exactly one grader trigger", () => {
  const g = setup(() => 200);
  const { a, qid } = answerFirst(g);
  g.call("submitStudentDescriptive", { questionId: qid, studentAnswer: ANSWER + " again" });
  const t = g.ctx.ScriptApp.getProjectTriggers();
  assert.equal(t.length, 1);
  assert.equal(t[0].getHandlerFunction(), "runVivaGrader");
});

test("trigger: removes itself after 10 idle minutes, and the next save re-creates it", () => {
  const g = setup(() => 200);
  g.session.active = g.session.effective; // trigger runs as the owner
  const advance = fakeClock(g);
  g.ctx.ensureGraderTrigger_();
  g.ctx.runVivaGrader();
  assert.equal(g.triggers.length, 1, "still there while idle < 10 min");
  advance(11);
  g.ctx.runVivaGrader();
  assert.equal(g.triggers.length, 0);
  g.ctx.ensureGraderTrigger_();
  assert.equal(g.triggers.length, 1);
});

test("trigger: web visitors cannot run the grader", () => {
  const { ctx } = createGas({ activeUser: "", effectiveUser: "owner@example.com" });
  assert.throws(() => ctx.runVivaGrader(), /403/);
});

test("trigger: an existing trigger is not duplicated when the cache flag is gone", () => {
  const g = setup(() => 200);
  g.ctx.ensureGraderTrigger_();
  g.cache.delete("pg_grader_trigger");
  g.ctx.ensureGraderTrigger_();
  assert.equal(g.triggers.length, 1);
});

test("trigger: pending work keeps the trigger alive", () => {
  const g = setup(() => 200);
  g.session.active = g.session.effective;
  const advance = fakeClock(g);
  g.ctx.gradePendingDescAnswers_ = () => ({ graded: 0, remaining: 1 });
  g.ctx.ensureGraderTrigger_();
  g.ctx.runVivaGrader();
  advance(11);
  g.ctx.runVivaGrader();
  assert.equal(g.triggers.length, 1);
});

test("trigger: an overlapping run exits without grading", () => {
  const g = setup(() => 200);
  g.session.active = g.session.effective;
  let calls = 0;
  g.ctx.gradePendingDescAnswers_ = () => { calls++; return { graded: 0, remaining: 0 }; };
  g.cache.set("pg_grader_running", "1");
  g.ctx.runVivaGrader();
  assert.equal(calls, 0);
});

test("trigger: the idle window restarts after work", () => {
  const g = setup(() => 200);
  g.session.active = g.session.effective;
  const advance = fakeClock(g);
  let res = { graded: 0, remaining: 0 };
  g.ctx.gradePendingDescAnswers_ = () => res;
  g.ctx.ensureGraderTrigger_();
  g.ctx.runVivaGrader();            // idle window starts
  advance(11);
  res = { graded: 2, remaining: 0 };
  g.ctx.runVivaGrader();            // work: window reset
  assert.equal(g.props.get("GRADER_IDLE_SINCE"), undefined);
  res = { graded: 0, remaining: 0 };
  g.ctx.runVivaGrader();            // fresh window, not yet 10 min
  assert.equal(g.triggers.length, 1);
});

test("trigger: a time-driven trigger event is accepted when the active user is blank", () => {
  const g = setup(() => 200);
  g.session.active = "";
  let calls = 0;
  g.ctx.gradePendingDescAnswers_ = () => { calls++; return { graded: 0, remaining: 0 }; };
  assert.throws(() => g.ctx.runVivaGrader(), /403/);
  g.ctx.runVivaGrader({ triggerUid: "t1" });
  assert.equal(calls, 1);
});


/* ---------- final review fixes ---------- */
const KEY_C = "C".repeat(39);
const keyOf = url => decodeURIComponent((url.match(/key=([^&]+)/) || [])[1] || "");
const hodToken = g => g.ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;

test("review poll: answers being graded (none stuck) take no script lock", () => {
  const g = setup(() => 200);
  const a = g.call("getStudentPersonaAssessment", {}).data;
  g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: ANSWER });
  g.ctx.clearTableMemo_();
  const before = g.lockState.tryLockCalls;
  const r = g.call("reviewStudentDescriptive", {}).data;
  assert.equal(r.pending, true);
  assert.equal(g.lockState.tryLockCalls - before, 0, "a pending poll only reads");

  g.ctx.gradePendingDescAnswers_();
  g.ctx.clearTableMemo_();
  const done = g.call("reviewStudentDescriptive", {}).data;
  assert.equal(done.pending, false);
  g.ctx.clearTableMemo_();
  assert.ok(g.ctx.getAllocationById_(a.allocationId).descReviewedAt, "the review step is still recorded (under the lock)");
});

test("grader: a batch of 10 is stored under one lock; a faculty mark set meanwhile stays", () => {
  const g = setup(() => 200, { teamKeys: [KEY_B], optKey: "" });
  const ids = pendingAttempts(g, 10);
  const hod = hodToken(g);
  let storeFrom = null;
  const fa = g.ctx.UrlFetchApp.fetchAll.bind(g.ctx.UrlFetchApp);
  g.ctx.UrlFetchApp.fetchAll = reqs => {
    if (storeFrom === null) { // faculty marks one answer while the AI grades the batch
      const o = g.call("overrideFacultyDescriptiveScore", { attemptId: ids[3], newScore: 0.5, reason: "manual" }, hod);
      assert.equal(o.success, true, o.error);
      storeFrom = g.lockState.tryLockCalls;
    }
    return fa(reqs);
  };
  const r = g.ctx.gradePendingDescAnswers_();
  assert.equal(g.lockState.tryLockCalls - storeFrom, 1, "one lock to store the whole batch");
  assert.equal(r.graded, 9);
  ids.forEach((id, i) => {
    const a = attemptRow(g, id);
    if (i === 3) {
      assert.equal(Number(a.scoreAwarded), 0.5);
      assert.match(String(a.progressiveHint), /Score overridden by faculty/);
    } else assert.equal(a.grader, "ai", id);
  });
});

test("grader: batches take turns over the team's keys, so a busy first key does not slow every batch", () => {
  const g = setup(key => (key === KEY_B ? 503 : 200), { teamKeys: [KEY_B, KEY_C], optKey: "", props: { GEMINI_API_KEY: KEY_A } });
  const ids = pendingAttempts(g, 12);
  const batches = [];
  const fa = g.ctx.UrlFetchApp.fetchAll.bind(g.ctx.UrlFetchApp);
  g.ctx.UrlFetchApp.fetchAll = reqs => { if (reqs.length > 1) batches.push([keyOf(reqs[0].url), reqs.length]); return fa(reqs); };
  g.ctx.gradePendingDescAnswers_();
  ids.forEach(id => assert.equal(attemptRow(g, id).grader, "ai", id));
  assert.ok(batches.some(b => b[0] === KEY_C && b[1] === 2), "second batch uses the second team key: " + JSON.stringify(batches));
  assert.ok(!g.seen.includes(KEY_A), "the server key is not used while team keys work");
});

test("grader: once the run's time is used up, a failed batch is not graded one by one; it waits for the next run", () => {
  const g = setup(() => 503, { teamKeys: [KEY_B], optKey: "" });
  const ids = pendingAttempts(g, 3);
  const advance = fakeClock(g);
  let single = 0;
  const fa = g.ctx.UrlFetchApp.fetchAll.bind(g.ctx.UrlFetchApp);
  g.ctx.UrlFetchApp.fetchAll = reqs => { if (reqs.length === 1) single++; advance(0.5); return fa(reqs); }; // 30 s per call
  const r = g.ctx.gradePendingDescAnswers_(20000);
  assert.equal(single, 0, "no one-by-one AI call after the deadline");
  assert.equal(r.remaining, 3);
  ids.forEach(id => {
    const a = attemptRow(g, id);
    assert.equal(a.progressiveHint, g.ctx.DESC_PENDING_HINT_, "still in progress, not 0");
    assert.equal(a.grader, "", "claim released for the next run");
  });
});

test("an answer whose question is gone settles as 0 for faculty review, so the student is not kept waiting", () => {
  const g = setup(() => 200, { teamKeys: [KEY_B] });
  const [id, stuckId] = pendingAttempts(g, 2);
  const allocationId = attemptRow(g, id).allocationId;
  g.ctx.updateRow_(g.ctx.MT.SHEETS.attempts, "attemptId", id, { questionId: "Q_GONE_1" });
  g.ctx.updateRow_(g.ctx.MT.SHEETS.attempts, "attemptId", stuckId, { questionId: "Q_GONE_2", grader: "claim:" + new Date().toISOString() });
  g.ctx.clearTableMemo_();
  g.ctx.gradePendingDescAnswers_(); // the grader
  // the on-demand path (review / finalize): an answer stuck for 3 minutes
  g.ctx.updateRow_(g.ctx.MT.SHEETS.attempts, "attemptId", stuckId, { grader: "", submittedAt: new Date(Date.now() - 3 * 60000).toISOString() });
  g.ctx.clearTableMemo_();
  assert.equal(g.ctx.regradeUnfinishedDescAnswers_(allocationId, "", "A-03"), 1);
  for (const x of [id, stuckId]) {
    const a = attemptRow(g, x);
    assert.equal(a.grader, "rule", x);
    assert.equal(Number(a.scoreAwarded), 0);
    assert.match(String(a.progressiveHint), /Needs faculty review: question no longer available/);
    assert.equal(g.ctx.attemptNeedsReview_(a), true);
  }
});

test("grader: while Gemini is overloaded (503) a fresh answer stays 'being checked' and is retried; keyword fallback only after 6 minutes", () => {
  const g = setup(() => 503, { teamKeys: [KEY_B] });
  const [id] = pendingAttempts(g, 1);
  g.ctx.gradePendingDescAnswers_();
  let a = attemptRow(g, id);
  assert.equal(a.progressiveHint, g.ctx.DESC_PENDING_HINT_, "still being checked, got: " + a.progressiveHint);
  assert.equal(a.grader, "", "released for the next grader run");
  // Still failing 7 minutes after the answer was saved: the keyword fallback, flagged for faculty
  g.ctx.updateRow_(g.ctx.MT.SHEETS.attempts, "attemptId", id, { submittedAt: new Date(Date.now() - 7 * 60000).toISOString() });
  g.ctx.clearTableMemo_();
  g.ctx.gradePendingDescAnswers_();
  a = attemptRow(g, id);
  assert.equal(a.grader, "rule");
  assert.match(String(a.progressiveHint), /Needs faculty review/);
  // Every model tried is recorded, and each try starts on a different model.
  assert.match(String(a.progressiveHint), /3 tries: 3\.5-flash 503, 3\.6-flash 503, 3\.8-flash 503, 3\.6-flash 503, 3\.8-flash 503, 3\.5-flash 503, 3\.8-flash 503/);
});

/* ---------- faster grading must not change any mark ---------- */
// Gemini stand-in whose verdict depends only on the student's answer text.
function verdictSetup() {
  const g = setup(() => 200, { teamKeys: [KEY_B] });
  g.aiCalls = [];
  g.onAiCall = null;
  g.ctx.UrlFetchApp = {
    fetchAll(reqs) { return reqs.map(r => this.fetch(r.url, r)); },
    fetch(url, req) {
      const prompt = JSON.parse(req.payload).contents[0].parts[0].text;
      if (/EXAMINATION MANDATE/.test(prompt)) {
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ mcqs: [], descriptives: [] }) }] } }] }) };
      }
      const ans = (prompt.match(/<student_answer>\n([\s\S]*?)\n<\/student_answer>/) || [])[1] || "";
      g.aiCalls.push(ans);
      if (g.onAiCall) g.onAiCall(ans);
      const full = /full/.test(ans), off = /offtopic/.test(ans);
      const body = { answersQuestion: !off, relevanceReason: off ? "about something else" : "",
        conceptMatches: [0, 1, 2, 3].map(i => ({ conceptIndex: i, matched: full })), criticalMisconceptions: [],
        progressiveHint: "x", studentReason: full ? "" : "It does not explain how it works." };
      return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] }) };
    }
  };
  return g;
}
const VERDICT_ANSWERS = ["full answer explaining the cache step by step", "none of the needed parts are here at all",
  "offtopic text about the weather in the city today", "another full answer with the whole mechanism", "none again for this one"];
function savePending(g, agoMs) {
  const a = g.call("getStudentPersonaAssessment", {}).data;
  a.descriptives.forEach((d, i) => g.ctx.appendRow_(g.ctx.MT.SHEETS.attempts, {
    attemptId: "ATT_V" + i, allocationId: a.allocationId, questionId: d.questionId, studentUsn: "01FE24BCI028", type: "descriptive",
    attemptNumber: 1, responseAnswer: VERDICT_ANSWERS[i], isCorrect: false, scoreAwarded: 0, conceptMatchesJson: "[]",
    progressiveHint: g.ctx.DESC_PENDING_HINT_, grader: "", submittedAt: new Date(Date.now() - agoMs).toISOString()
  }));
  g.ctx.clearTableMemo_();
  return a;
}
const marks = g => VERDICT_ANSWERS.map((_, i) => { const r = attemptRow(g, "ATT_V" + i); return [Number(r.scoreAwarded), String(r.grader), String(r.progressiveHint)]; });

// The old path, one answer at a time, on the same questions and answers.
function oldGrading(g) {
  return VERDICT_ANSWERS.map((_, i) => {
    const r = attemptRow(g, "ATT_V" + i);
    const ev = g.ctx.evaluateDescriptiveAnswer_(g.ctx.getBankQuestion_(r.questionId), VERDICT_ANSWERS[i], "", "A-03");
    return [Number(ev.scoreAwarded), String(ev.grader), String(ev.progressiveHint)];
  });
}

test("faster grading gives exactly the marks of the old one-by-one grading (background run and review screen alike)", () => {
  const bg = verdictSetup();
  savePending(bg, 5000);
  bg.ctx.gradePendingDescAnswers_();
  bg.ctx.clearTableMemo_();
  assert.deepEqual(Array.from(marks(bg).map(m => m[0])), [1, 0, 0, 1, 0], "the stand-in grades as intended");
  assert.deepEqual(marks(bg), oldGrading(bg), "background run: same marks and notes");

  const rv = verdictSetup();
  savePending(rv, 50000); // waited longer than 45 s: the review screen grades them
  const review = rv.call("reviewStudentDescriptive", {});
  assert.equal(review.success, true, review.error);
  rv.ctx.clearTableMemo_();
  assert.equal(rv.aiCalls.length, 5, "one AI call per answer");
  assert.deepEqual(marks(rv), oldGrading(rv), "review screen: same marks and notes");
});

test("an answer is graded once when the background run and the review screen race", () => {
  const g = verdictSetup();
  savePending(g, 50000);
  // The review screen starts grading while the background run is mid-way: whoever claims first grades.
  g.onAiCall = () => { if (g.aiCalls.length === 1) { g.onAiCall = null; g.call("reviewStudentDescriptive", {}); } };
  g.ctx.gradePendingDescAnswers_();
  g.ctx.clearTableMemo_();
  assert.equal(g.aiCalls.length, 5, "5 answers, 5 AI calls: none graded twice");
  assert.deepEqual(marks(g).map(m => m[0]), [1, 0, 0, 1, 0]);
});

test("the background run also grades answers saved while it is working", () => {
  const g = verdictSetup();
  const a = g.call("getStudentPersonaAssessment", {}).data;
  g.ctx.appendRow_(g.ctx.MT.SHEETS.attempts, {
    attemptId: "ATT_V0", allocationId: a.allocationId, questionId: a.descriptives[0].questionId, studentUsn: "01FE24BCI028", type: "descriptive",
    attemptNumber: 1, responseAnswer: VERDICT_ANSWERS[0], isCorrect: false, scoreAwarded: 0, conceptMatchesJson: "[]",
    progressiveHint: g.ctx.DESC_PENDING_HINT_, grader: "", submittedAt: new Date().toISOString()
  });
  g.ctx.clearTableMemo_();
  // While the first answer is with the AI, the student saves the next one.
  g.onAiCall = () => {
    g.onAiCall = null;
    g.ctx.appendRow_(g.ctx.MT.SHEETS.attempts, {
      attemptId: "ATT_V1", allocationId: a.allocationId, questionId: a.descriptives[1].questionId, studentUsn: "01FE24BCI028", type: "descriptive",
      attemptNumber: 1, responseAnswer: VERDICT_ANSWERS[1], isCorrect: false, scoreAwarded: 0, conceptMatchesJson: "[]",
      progressiveHint: g.ctx.DESC_PENDING_HINT_, grader: "", submittedAt: new Date().toISOString()
    });
  };
  g.ctx.gradePendingDescAnswers_();
  g.ctx.clearTableMemo_();
  assert.equal(attemptRow(g, "ATT_V0").grader, "ai");
  assert.equal(attemptRow(g, "ATT_V1").grader, "ai", "graded in the same run, not left for the next");
  assert.equal(attemptRow(g, "ATT_V1").scoreAwarded, 0);
});

test("the team's only key is out of quota (429): grading borrows another team's key and the AI grades the answer", () => {
  const KEY_OTHER = "C".repeat(39);
  const g = setup(key => (key === KEY_B ? 429 : 200), { optKey: "", teamKeys: [KEY_B], props: { "TEAM_KEYS_B-07": JSON.stringify([KEY_OTHER]) } });
  const { attempt } = answerFirst(g);
  assert.equal(attempt.grader, "ai", attempt.progressiveHint);
  assert.equal(g.seen[0], KEY_B, "the team's own key goes first");
  assert.ok(g.seen.includes(KEY_OTHER), "then another team's key");
});

test("a refused Gemini call keeps Google's reason (which quota, its limit, the wait), not just 429", () => {
  const g = createGas();
  const body = JSON.stringify({ error: { code: 429, message: "You exceeded your current quota.", status: "RESOURCE_EXHAUSTED", details: [
    { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests", quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier", quotaValue: "10" }] },
    { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "23.512s" }] } });
  assert.equal(g.ctx.geminiErrorSummary_(429, body), "429 per-minute limit 10, retry 23s");
  const day = body.replace("PerMinute", "PerDay").replace('"10"', '"0"');
  assert.match(g.ctx.geminiErrorSummary_(429, day), /^429 per-day limit 0/);
  assert.equal(g.ctx.geminiErrorSummary_(400, JSON.stringify({ error: { message: "API key not valid. Please pass a valid API key." } })), "400 API key not valid");
  assert.equal(g.ctx.geminiErrorSummary_(503, "<html>"), "503");
});

test("owner key check: every stored key x model, one row each, only the last 4 characters written", () => {
  const KEY_C = "C".repeat(35) + "WXYZ";
  const g = createGas({ scriptProperties: { GEMINI_API_KEY: KEY_A, "TEAM_KEYS_A-03": JSON.stringify([KEY_B, KEY_A]), "TEAM_KEYS_B-07": JSON.stringify([KEY_C]) } });
  g.ctx.Utilities.sleep = () => {};
  g.ctx.Session.getActiveUser = () => ({ getEmail: () => "o@x" }); g.ctx.Session.getEffectiveUser = () => ({ getEmail: () => "o@x" });
  const quota = JSON.stringify({ error: { details: [{ "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", quotaValue: "250" }] }] } });
  g.ctx.UrlFetchApp = { fetchAll: reqs => reqs.map(r => (/key=C/.test(r.url) ? { getResponseCode: () => 429, getContentText: () => quota } : { getResponseCode: () => 200, getContentText: () => "{}" })) };
  const r = g.ctx.checkAllGeminiKeys();
  assert.deepEqual(JSON.parse(JSON.stringify(r)), { keys: 3, ok: 6, failed: 3 }, "duplicate keys checked once");
  const rows = g.ctx.getMasterSpreadsheet_().getSheetByName("GeminiKeyCheck").getDataRange().getValues();
  assert.equal(rows.length, 1 + 9);
  assert.ok(rows.some(x => x[1] === "SERVER A-03" && x[2] === "…" + KEY_A.slice(-4)));
  assert.ok(rows.some(x => x[1] === "B-07" && x[2] === "…WXYZ" && x[5] === "429 per-day limit 250"));
  assert.ok(!JSON.stringify(rows).includes(KEY_C), "full keys are never written");
});

test("API keys live in the ApiKeys sheet: migration copies them there, a browser key is ignored, the student's saved key is used", () => {
  const KEY_C = "C".repeat(39), BROWSER = "Z".repeat(39);
  const g = setup(() => 200, { optKey: "", teamKeys: [KEY_B], props: { GEMINI_API_KEY: KEY_C } });
  const props = g.ctx.PropertiesService.getScriptProperties();
  assert.equal(props.getProperty("GEMINI_API_KEY"), KEY_C, "migration only copies: an older deployment still reads the properties");
  assert.equal(g.ctx.serverGeminiKey_(), KEY_C);
  assert.deepEqual(Array.from(g.ctx.getTeamApiKeys_("A-03").keys), [KEY_B]);

  // No key of their own yet: the app asks for one; a key sent by the browser is never used.
  assert.equal(g.call("getAppBootstrap", {}).data.hasGeminiKey, false);
  const a = g.call("getStudentPersonaAssessment", { optKey: BROWSER }).data;
  g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: ANSWER, optKey: BROWSER });
  g.ctx.gradePendingDescAnswers_();
  assert.ok(!g.seen.includes(BROWSER), "browser key ignored");
  assert.ok(!g.ctx.apiKeyRows_().some(r => r.key === BROWSER), "and not saved");

  // Entering a key saves it under the student; the next visit (any device) finds it.
  assert.equal(g.call("saveTeamApiKey", { key: KEY_A }).success, true);
  g.ctx.clearTableMemo_();
  assert.equal(g.call("getAppBootstrap", {}).data.hasGeminiKey, true);
  assert.equal(g.ctx.studentGeminiKey_("01fe24bci028"), KEY_A);
});

test("old key properties are deleted only once every key is in the ApiKeys sheet", () => {
  const g = setup(() => 200, { optKey: "", teamKeys: [KEY_B], props: { GEMINI_API_KEY: KEY_A } });
  const props = g.ctx.PropertiesService.getScriptProperties();
  g.ctx.Session.getActiveUser = () => ({ getEmail: () => "o@x" }); g.ctx.Session.getEffectiveUser = () => ({ getEmail: () => "o@x" });
  props.setProperty("TEAM_KEYS_B-07", JSON.stringify(["C".repeat(39)])); // added after the migration
  assert.throws(() => g.ctx.removeOldGeminiKeyProperties(), /TEAM_KEYS_B-07/);
  assert.equal(props.getProperty("GEMINI_API_KEY"), KEY_A, "nothing deleted");
  g.ctx.migrateGeminiKeysToSheet();
  g.ctx.clearTableMemo_();
  assert.equal(g.ctx.removeOldGeminiKeyProperties().deleted, 3);
  assert.equal(props.getProperty("GEMINI_API_KEY"), null);
  assert.equal(props.getProperty("TEAM_KEYS_A-03"), null);
  assert.equal(g.ctx.serverGeminiKey_(), KEY_A, "keys still served from the sheet");
});

test("owner pause: no grading by the background run or the review screen; resume grades the queue", () => {
  const g = setup(() => 200);
  g.ctx.Session.getActiveUser = () => ({ getEmail: () => "o@x" }); g.ctx.Session.getEffectiveUser = () => ({ getEmail: () => "o@x" });
  g.ctx.pauseVivaGrading();
  const a = g.call("getStudentPersonaAssessment", {}).data;
  const qid = a.descriptives[0].questionId;
  g.call("submitStudentDescriptive", { questionId: qid, studentAnswer: ANSWER });
  g.ctx.runVivaGrader({ triggerUid: "t" });
  const att = () => { g.ctx.clearTableMemo_(); return g.ctx.summarizeQuestionAttempts_(g.ctx.getAllocationAttempts_(a.allocationId), qid, "descriptive").last; };
  assert.equal(g.seen.length, 0, "no Gemini call while paused");
  const old = new Date(Date.now() - 10 * 60 * 1000).toISOString(); // old enough for the review screen to grade it itself
  g.ctx.updateRow_("StudentQuestionAttempts", "attemptId", att().attemptId, { submittedAt: old });
  assert.equal(g.call("reviewStudentDescriptive", {}).data.pending, true, "review waits while paused");
  assert.equal(g.seen.length, 0);
  g.ctx.resumeVivaGrading();
  g.ctx.runVivaGrader({ triggerUid: "t" });
  assert.equal(att().grader, "ai", "graded after resume");
});

test("owner key check: a key whose request hangs is recorded without its full key and the others are kept", () => {
  const KEY_C = "C".repeat(35) + "WXYZ";
  const g = createGas({ scriptProperties: { "TEAM_KEYS_A-03": JSON.stringify([KEY_A]), "TEAM_KEYS_B-07": JSON.stringify([KEY_C]) } });
  g.ctx.Utilities.sleep = () => {};
  g.ctx.Session.getActiveUser = () => ({ getEmail: () => "o@x" }); g.ctx.Session.getEffectiveUser = () => ({ getEmail: () => "o@x" });
  g.ctx.UrlFetchApp = { fetchAll: reqs => {
    if (/key=C/.test(reqs[0].url)) throw new Error("Timeout: " + reqs[0].url);
    return reqs.map(() => ({ getResponseCode: () => 200, getContentText: () => "{}" }));
  } };
  const r = g.ctx.checkAllGeminiKeys();
  assert.deepEqual(JSON.parse(JSON.stringify(r)), { keys: 2, ok: 3, failed: 3 });
  const rows = g.ctx.getMasterSpreadsheet_().getSheetByName("GeminiKeyCheck").getDataRange().getValues();
  assert.ok(rows.some(x => x[2] === "…WXYZ" && x[5] === "no answer: Timeout"));
  assert.equal(rows.filter(x => x[5] === "OK").length, 3, "the other key's results are written");
  assert.ok(!JSON.stringify(rows).includes(KEY_C), "full keys are never written");
});

test("key check before a test: a key Google rejects is reported, marked not working and no longer used; a busy key is kept", () => {
  const g = setup(() => 200, { teamKeys: [KEY_B] }); // student's own key is KEY_A
  let listCode = 429;
  const gem = g.ctx.UrlFetchApp;
  g.ctx.UrlFetchApp = { fetchAll: gem.fetchAll.bind(gem), fetch(url, req) {
    if (/\/models\?pageSize=1/.test(url)) return { getResponseCode: () => listCode, getContentText: () => listCode === 400 ? '{"error":{"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}' : "{}" };
    return gem.fetch(url, req);
  } };
  let r = g.call("checkMyGeminiKey", {}).data;
  assert.equal(r.ok, true, "busy (429) is not a broken key");
  listCode = 400;
  r = g.call("checkMyGeminiKey", {}).data;
  assert.equal(r.hasKey, true);
  assert.equal(r.ok, false);
  assert.match(r.reason, /API key not valid/);
  g.ctx.clearTableMemo_();
  assert.equal(g.ctx.studentGeminiKey_("01FE24BCI028"), "", "dead key no longer the student's key");
  assert.ok(!g.ctx.geminiKeyCandidates_("", "A-03", true).includes(KEY_A), "and not used for grading");
  const row = g.ctx.getSheetRows_("ApiKeys").find(x => x.key === KEY_A);
  assert.ok(row.invalidAt && /API key not valid/.test(row.invalidReason), "reported in the sheet");
  assert.equal(g.call("checkMyGeminiKey", {}).data.hasKey, false, "next start asks for a new key");
  // A new key entered in the key box is used again.
  g.call("saveTeamApiKey", { key: "N".repeat(39) });
  g.ctx.clearTableMemo_();
  listCode = 200;
  assert.equal(g.call("checkMyGeminiKey", {}).data.ok, true);
});

test("a per-day quota is not retried for minutes; a busy model still is", () => {
  const g = setup(() => 200);
  const fresh = { submittedAt: new Date().toISOString() };
  const ev = err => ({ grader: "rule", aiError: err });
  assert.ok(g.ctx.keepTryingAi_(ev("3.6-flash 429 per-day limit 20"), fresh), "per-day only: fall back now");
  assert.equal(g.ctx.keepTryingAi_(ev("3.5-flash 503; 3.6-flash 429 per-day limit 20"), fresh), null, "503 too: keep trying");
  assert.equal(g.ctx.keepTryingAi_(ev("429 per-minute limit 10, retry 23s"), fresh), null);
});

test("while Gemini is busy, the waiting student is told why and the answer stays queued", () => {
  const g = setup(() => 503);
  const a = g.call("getStudentPersonaAssessment", {}).data;
  g.call("submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: ANSWER });
  g.ctx.gradePendingDescAnswers_();
  g.ctx.clearTableMemo_();
  const r = g.call("reviewStudentDescriptive", {}).data;
  assert.equal(r.pending, true);
  assert.match(r.aiError, /503/);
});

test("bulk re-grade: keyword-graded answers get the AI mark when the AI answers; otherwise they stay as they are", () => {
  let aiUp = false;
  const g = setup(() => (aiUp ? 200 : 503), { teamKeys: [KEY_B] });
  g.ctx.MT_AI_RETRY_WINDOW_MS_ = 0;
  const { attempt } = answerFirst(g);
  assert.equal(attempt.grader, "rule");
  g.ctx.clearTableMemo_();
  const down = g.ctx.regradeKeywordAnswers_(60000, "");
  assert.deepEqual([down.regraded, down.remaining], [0, 1], "AI still down: the keyword mark stays");
  aiUp = true;
  g.ctx.clearTableMemo_();
  assert.deepEqual([g.ctx.regradeKeywordAnswers_(60000, "B-").regraded], [0], "another division is not touched");
  const up = g.ctx.regradeKeywordAnswers_(60000, "");
  assert.deepEqual([up.regraded, up.remaining], [1, 0]);
  g.ctx.clearTableMemo_();
  const row = g.ctx.getSheetRows_("StudentQuestionAttempts").find(r => r.attemptId === attempt.attemptId);
  assert.equal(row.grader, "ai");
  assert.doesNotMatch(String(row.progressiveHint), /Needs faculty review/);
});
