/**
 * Browser-side quiz logic (rag_mentor.html) run in Node with a minimal fake page.
 * Covers answers kept on the device, the one-at-a-time save queue (retry of transient
 * server errors), visible "not saved" state, and the attempted count / submit dialog.
 * Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

// opts.storageThrows: device storage is unavailable (private mode / quota): every write throws.
function loadClient(callServer, opts = {}) {
  const html = fs.readFileSync(path.join(__dirname, "..", "rag_mentor.html"), "utf8");
  const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n");
  const el = () => ({ style: {}, classList: { add() {}, remove() {}, contains() { return false; } }, appendChild() {}, addEventListener() {}, setAttribute() {}, querySelector() { return null; }, querySelectorAll() { return []; }, innerHTML: "", value: "", dataset: {} });
  const textarea = { value: "" };
  const pane = { innerHTML: "" };
  const toasts = [];
  const confirms = [];
  const storage = {};
  const delays = [];
  const doc = {
    getElementById(id) { return id === "desc-inp-active" ? textarea : (id === "mentor-split-pane" ? pane : null); },
    createElement: el, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {},
    body: el(), documentElement: el(), head: el()
  };
  const win = {
    document: doc, console, addEventListener() {}, setInterval() { return 0; }, clearInterval() {}, clearTimeout() {},
    setTimeout: (fn, ms) => { delays.push(ms); setImmediate(fn); }, // retries without real delays
    location: { search: "", href: "", hash: "" }, navigator: {}, scrollTo() {},
    APP: { session: { role: "Student", usn: "01FE24BCI028", teamId: "A-03" }, mentorSplitOpen: true },
    SafeStorage: {
      getItem: k => (k in storage ? storage[k] : null),
      setItem(k, v) { if (opts.storageThrows) throw new Error("QuotaExceededError"); storage[k] = String(v); },
      removeItem(k) { delete storage[k]; }
    },
    localStorage: { getItem() { return null; }, setItem() {} },
    esc: v => String(v === undefined || v === null ? "" : v), jsq: v => JSON.stringify(String(v)),
    toast: (m, isErr) => toasts.push({ m, isErr }), alert() {},
    confirm: m => { confirms.push(m); return true; },
    getCurrentProject: () => ({ project_title: "Mini Kernel", project_id: "PROJ-A03", team: { team_id: "A-03" }, stages: [] }),
    callServer
  };
  win.window = win;
  win.PG_PROCTORING_ON = true; // proctoring is paused in the app; its tests still run it
  vm.createContext(win);
  // Retry jitter is 0.75 + random * 0.5: random 0.5 keeps the delays exact (opts.random to change it).
  vm.runInContext("Math.random = () => " + (opts.random === undefined ? 0.5 : opts.random), win);
  vm.runInContext(code, win);
  return { win, state: win.RAG_STATE, textarea, pane, toasts, confirms, storage, delays };
}

const flush = () => new Promise(r => setTimeout(r, 30));

function startMcqQuiz(state) {
  Object.assign(state, { sessionActive: true, activePersona: "systems", currentStep: "mcq", mentorStage: 1, currentMcqIndex: 0, mcqSubmitted: false, quizAnswers: {}, currentAllocation: { allocationId: "ALLOC_T" } });
  state.assessment.mcqs = [1, 2, 3, 4, 5].map(i => ({ qid: "M" + i, prompt: "Q" + i, options: ["a", "b", "c", "d"], attemptsCount: 0, maxAttempts: 3, bestScore: 0, lastSelected: null, isLocked: false, resultHidden: true }));
}
const mcqSaved = payload => ({ resultHidden: true, recorded: true, selectedIndex: payload.selectedIndex, attemptsCount: 1, attemptsLeft: 2, isLocked: false });

function startDescQuiz(state) {
  Object.assign(state, {
    sessionActive: true, activePersona: "systems", currentStep: "descriptive", mentorStage: 1,
    currentDescIndex: 0, descSubmitted: false, descSubmitting: false, descriptiveAnswers: {}, pendingEvals: {},
    descPhase: "answering", descQueue: null, descQueuePos: 0, descFinalizing: false, reattemptPick: {}
  });
  state.assessment.descriptives = [1, 2, 3, 4, 5].map(i => ({
    id: "D" + i, prompt: "Explain distinct design topic number " + i, attemptsCount: 0, maxAttempts: 3,
    attemptsLeft: 3, bestScore: 0, isLocked: false, lastAnswer: ""
  }));
}

// Fake server for the descriptive flow: records calls, grades nothing visible.
function descServer(opts = {}) {
  const calls = [];
  const failOnce = new Set(opts.failOnce || []);
  let reviewPendingFirst = Boolean(opts.reviewPendingFirst);
  const handler = (action, payload) => {
    calls.push({ action, payload });
    if (action === "submitStudentDescriptive") {
      if (failOnce.has(payload.questionId)) {
        failOnce.delete(payload.questionId);
        return Promise.reject(new Error("Server is busy handling other submissions. Please try again in a few seconds."));
      }
      return Promise.resolve({ saved: true, recorded: true, resultHidden: true, attemptsCount: 1, attemptsLeft: 2 });
    }
    if (action === "reviewStudentDescriptive") {
      if (reviewPendingFirst) {
        reviewPendingFirst = false;
        return Promise.resolve({ pending: true, questions: [] });
      }
      return Promise.resolve({
        pending: false,
        questions: [
          { questionId: "D1", status: "correct", canReattempt: false, attemptsCount: 1, attemptsLeft: 2 },
          { questionId: "D2", status: "partial", canReattempt: true, attemptsCount: 1, attemptsLeft: 2 },
          { questionId: "D3", status: "incorrect", canReattempt: true, attemptsCount: 1, attemptsLeft: 2 },
          { questionId: "D4", status: "correct", canReattempt: false, attemptsCount: 1, attemptsLeft: 2 },
          { questionId: "D5", status: "not_attempted", canReattempt: true, attemptsCount: 0, attemptsLeft: 3 }
        ]
      });
    }
    if (action === "finalizeStudentDescriptive") {
      return Promise.resolve({
        descScore: 2.5,
        results: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, scoreAwarded: i === 1 || i === 4 ? 1 : (i === 2 ? 0.5 : 0), status: "x", answer: "ans " + i, hint: "feedback " + i, expectedAnswer: "model answer " + i, attemptsCount: 1 }))
      });
    }
    return Promise.resolve({});
  };
  handler.calls = calls;
  return handler;
}

test("descriptive answering: forward only, answers saved on Next, no feedback, neutral grey dots", async () => {
  const server = descServer({ failOnce: ["D2"] });
  const client = loadClient(server);
  const { win, state, textarea, pane } = client;
  startDescQuiz(state);

  for (let i = 0; i < 4; i++) {
    textarea.value = "My own answer about topic " + (i + 1) + " because it matters";
    win.descNext();
    await win.vivaQueueIdle();
    await flush();
    const html = pane.innerHTML;
    // The next question starts empty: the previous answer is not shown
    assert.equal(state.descriptiveAnswers["D" + (i + 2)], undefined);
    assert.doesNotMatch(html, /My own answer about topic/);
    assert.doesNotMatch(html, /Previous|Hint:|Model answer|\bCorrect\b|Incorrect|Partly correct|\/ 1 mark|Marks:/i, "no navigation back, no result or feedback");
    assert.doesNotMatch(html, /#22c55e|#dcfce7|#f59e0b|#fef3c7|#ef4444|#fee2e2/, "no green/orange/red indicators");
    assert.match(html, /#475569/, "answered questions shown in dark grey");
  }
  const saves = server.calls.filter(c => c.action === "submitStudentDescriptive");
  assert.equal(saves.filter(c => c.payload.questionId === "D2").length, 2, "busy error on D2 retried");
  assert.equal(state.assessment.descriptives[1].attemptsCount, 1);

  // Jump back to Q1: shown read-only, nothing is sent again
  const before = server.calls.length;
  textarea.value = ""; // Q5 left empty: moving with a question number saves nothing
  win.jumpToDesc(0);
  await flush();
  assert.equal(state.descQueuePos, 0);
  assert.match(pane.innerHTML, /This answer is saved and cannot be changed now/);
  assert.match(pane.innerHTML, /My own answer about topic 1/, "its own saved text is shown");
  assert.doesNotMatch(pane.innerHTML, /<textarea id="desc-inp-active"/, "no text box for a saved answer");
  win.jumpToDesc(4);
  await win.vivaQueueIdle();
  await flush();
  assert.equal(server.calls.length, before, "moving past saved answers sends nothing");
  assert.equal(state.descQueuePos, 4);
});

test("descriptive: a skipped question can be answered later by clicking its number", async () => {
  const server = descServer({});
  const client = loadClient(server);
  const { win, state, pane, textarea } = client;
  startDescQuiz(state);
  win.confirm = () => true;
  textarea.value = "";
  win.descNext(); // skip Q1
  await flush();
  assert.equal(state.descQueuePos, 1);
  win.jumpToDesc(3); // Q2 untouched and empty: moving away saves nothing
  await flush();
  assert.equal(state.descQueuePos, 3);
  textarea.value = "Answer for question four in my own words";
  win.jumpToDesc(0); // a question number only moves: Q4 is neither sent nor locked
  await win.vivaQueueIdle();
  await flush();
  assert.equal(state.descQueuePos, 0);
  assert.match(pane.innerHTML, /<textarea id="desc-inp-active"/, "the skipped Q1 is still open");
  const saves = () => server.calls.filter(c => c.action === "submitStudentDescriptive").map(c => c.payload.questionId);
  assert.deepEqual(saves(), [], "nothing sent by moving with the question numbers");
  assert.match(pane.innerHTML, /onclick="jumpToDesc\(1\)"/, "question numbers are clickable");

  textarea.value = ""; // Q1's own (empty) box, as the browser draws it
  win.jumpToDesc(3); // back on Q4: its text is still there and still editable
  await flush();
  assert.match(pane.innerHTML, /<textarea id="desc-inp-active"[^>]*>Answer for question four in my own words</);
  assert.doesNotMatch(pane.innerHTML, /cannot be changed now/);
  textarea.value = "Answer for question four, finished later";
  win.jumpToDesc(4);
  await flush();
  textarea.value = "";
  await win.submitDescriptiveQuiz(); // Submit sends the answer left with the question numbers
  await flush();
  assert.deepEqual(saves(), ["D4"]);
  assert.equal(server.calls.find(c => c.action === "submitStudentDescriptive").payload.studentAnswer, "Answer for question four, finished later");
});

test("descriptive submit: waits for grading, then review shows correctness only with reattempt options", async () => {
  const server = descServer({ reviewPendingFirst: true });
  const client = loadClient(server);
  const { win, state, textarea, pane } = client;
  startDescQuiz(state);
  for (let i = 0; i < 4; i++) { textarea.value = "Answer number " + (i + 1) + " because of design"; await win.descNext(); }
  textarea.value = "";
  await win.submitDescriptiveQuiz();
  await flush();
  assert.equal(server.calls.filter(c => c.action === "reviewStudentDescriptive").length, 2, "retried while grading was pending");
  assert.equal(state.currentStep, "descriptive_review");
  const html = pane.innerHTML;
  assert.match(html, /Correct/);
  assert.match(html, /Partly correct/);
  assert.match(html, /Incorrect/);
  assert.match(html, /Not attempted/);
  assert.match(html, /Reattempt selected \(3\)/);
  assert.match(html, /Submit &amp; view results|Submit & view results/);
  assert.doesNotMatch(html, /model answer|feedback \d|\/ 1 mark/i, "no marks, model answers or feedback at review");
  assert.equal(server.calls.filter(c => c.action === "finalizeStudentDescriptive").length, 0);
});

test("descriptive reattempt round, then a single final submit reveals results", async () => {
  const server = descServer();
  const client = loadClient(server);
  const { win, state, textarea, pane } = client;
  startDescQuiz(state);
  for (let i = 0; i < 4; i++) { textarea.value = "Answer number " + (i + 1) + " because of design"; await win.descNext(); }
  textarea.value = "Answer number 5 because of design";
  await win.submitDescriptiveQuiz();
  await flush();

  // Deselect Q5, reattempt Q2 and Q3 only
  win.toggleReattemptPick(4, false);
  state.assessment.descriptives[1].lastAnswer = "Answer number 2 because of design";
  win.startDescReattempt();
  assert.deepEqual(Array.from(state.descQueue), [1, 2]);
  assert.equal(state.currentStep, "descriptive");
  assert.match(pane.innerHTML, /Answer number 2 because of design/, "reattempt starts from the student's own previous answer");

  textarea.value = "Improved answer for question two because reasons";
  await win.descNext();
  textarea.value = "Improved answer for question three because reasons";
  await win.submitDescriptiveQuiz();
  await flush();
  const reattemptSaves = server.calls.filter(c => c.action === "submitStudentDescriptive").slice(-2).map(c => c.payload.questionId);
  assert.deepEqual(reattemptSaves, ["D2", "D3"]);
  assert.equal(state.currentStep, "descriptive_review");

  // Final submit: double click sends one request; results page shows marks and model answers
  const p1 = win.finalizeDescriptiveSubmission();
  const p2 = win.finalizeDescriptiveSubmission();
  await Promise.all([p1, p2]);
  await flush();
  assert.equal(server.calls.filter(c => c.action === "finalizeStudentDescriptive").length, 1);
  assert.equal(state.currentStep, "descriptive_report");
  const html = pane.innerHTML;
  assert.match(html, /model answer 1/);
  assert.match(html, /Why:<\/b> feedback 2/, "a short reason for answers without full marks");
  assert.doesNotMatch(html, /feedback 1/, "no reason for a full-mark answer");
  assert.match(html, /2\.5 \/ 5/);
});


test("MCQ: busy error on save is retried automatically", async () => {
  let n = 0;
  const client = loadClient(action => {
    if (action === "submitStudentMcq") {
      n++;
      if (n === 1) return Promise.reject(new Error("Too many simultaneous invocations"));
      return Promise.resolve({ attemptsCount: 1, attemptsLeft: 2, bestScore: 0, selectedIndex: 1, isCorrect: false, isLocked: false, hint: "think" });
    }
    return Promise.resolve({});
  });
  const { win, state } = client;
  Object.assign(state, { sessionActive: true, activePersona: "systems", currentStep: "mcq", mentorStage: 1, currentMcqIndex: 0, mcqSubmitted: false, quizAnswers: {}, pendingEvals: {} });
  state.assessment.mcqs = [1, 2, 3, 4, 5].map(i => ({ qid: "M" + i, prompt: "Q" + i, options: ["a", "b", "c", "d"], attemptsCount: 0, maxAttempts: 3, bestScore: 0, lastSelected: null, isLocked: false }));
  win.selectMcqOption(0, 1);
  win.mcqNext();
  await win.vivaQueueIdle();
  await flush();
  assert.equal(n, 2);
  assert.equal(state.assessment.mcqs[0].attemptsCount, 1);
  assert.equal(state.assessment.mcqs[0].hint, "think");
});

test("MCQ with hidden results: shows 'saved', never right/wrong, no marks until submit", async () => {
  const client = loadClient(action => {
    if (action === "submitStudentMcq") {
      return Promise.resolve({ resultHidden: true, recorded: true, selectedIndex: 2, attemptsCount: 1, attemptsLeft: 2, isLocked: false });
    }
    return Promise.resolve({});
  });
  const { win, state, toasts, pane } = client;
  Object.assign(state, { sessionActive: true, activePersona: "systems", currentStep: "mcq", mentorStage: 1, currentMcqIndex: 0, mcqSubmitted: false, quizAnswers: {}, pendingEvals: {} });
  state.assessment.mcqs = [1, 2, 3, 4, 5].map(i => ({ qid: "M" + i, prompt: "Q" + i, options: ["a", "b", "c", "d"], attemptsCount: 0, maxAttempts: 3, bestScore: 0, lastSelected: null, isLocked: false, resultHidden: true }));
  win.selectMcqOption(0, 2);
  win.mcqNext();
  await win.vivaQueueIdle();
  await flush();
  assert.ok(toasts.some(t => /answer saved/.test(t.m)));
  assert.ok(!toasts.some(t => /Correct|Not correct/.test(t.m)), "no right/wrong toast");

  win.jumpToMcq(0);
  await flush();
  const html = pane.innerHTML;
  assert.match(html, /SAVED/);
  assert.match(html, /Results are shown after you submit/);
  assert.match(html, /Marks shown after you submit/);
  assert.doesNotMatch(html, /NOT CORRECT|✓ CORRECT|Hint:/);
});

test("device: an MCQ choice is on the device before any request", () => {
  const calls = [];
  const { win, state, storage } = loadClient(action => { calls.push(action); return Promise.resolve({}); });
  startMcqQuiz(state);
  win.selectMcqOption(0, 2);
  const rec = JSON.parse(storage.pg_viva_ALLOC_T);
  assert.equal(rec.v, 1);
  assert.deepEqual(rec.mcq.M1, { sel: 2, state: "pending" });
  assert.deepEqual(calls.filter(a => a !== "getTeamApiKeys"), [], "nothing sent until the student moves on");
});

test("queue: retries a busy save until confirmed, one request at a time", async () => {
  let inFlight = 0, maxInFlight = 0, busy = 2;
  const sent = [], screens = [];
  let client;
  client = loadClient((action, payload) => {
    if (action !== "submitStudentMcq") return Promise.resolve({});
    sent.push(payload.questionId);
    screens.push(client.pane.innerHTML);
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    return new Promise((resolve, reject) => setTimeout(() => {
      inFlight--;
      if (busy-- > 0) reject(new Error("Server is busy handling other submissions. Please try again in a few seconds."));
      else resolve(mcqSaved(payload));
    }, 5));
  });
  const { win, state, storage, pane, delays } = client;
  startMcqQuiz(state);
  win.selectMcqOption(0, 1);
  win.mcqNext();
  win.selectMcqOption(1, 3);
  win.mcqNext(); // queued behind M1 while M1 is being retried
  await win.vivaQueueIdle();
  assert.deepEqual(sent, ["M1", "M1", "M1", "M2"], "M1 sent 3 times, then M2");
  assert.equal(maxInFlight, 1, "never 2 requests in flight");
  assert.deepEqual(delays, [3000, 7000], "retry back-off");
  assert.match(screens[1], /Saving 2 answers…/);
  assert.match(screens[2], /Waiting for the server \(retrying\)… your answers are kept on this device\. Do not close this page\./);
  const rec = JSON.parse(storage.pg_viva_ALLOC_T);
  assert.equal(rec.mcq.M1.state, "confirmed");
  assert.equal(rec.mcq.M2.state, "confirmed");
  assert.equal(state.assessment.mcqs[0].attemptsCount, 1);
  assert.match(pane.innerHTML, /All answers saved/);
});

test("queue: a choice changed while it is being sent is sent again, so the latest choice counts", async () => {
  const sent = [];
  let release;
  const { win, state, storage } = loadClient((action, payload) => {
    if (action !== "submitStudentMcq") return Promise.resolve({});
    sent.push(payload.selectedIndex);
    return sent.length === 1 ? new Promise(r => { release = () => r(mcqSaved(payload)); }) : Promise.resolve(mcqSaved(payload));
  });
  startMcqQuiz(state);
  win.selectMcqOption(0, 1);
  win.mcqNext();
  win.mcqPrev();
  win.selectMcqOption(0, 3); // changed while 1 is still being sent
  win.mcqNext();
  release();
  await win.vivaQueueIdle();
  assert.deepEqual(sent, [1, 3]);
  assert.equal(state.assessment.mcqs[0].lastSelected, 3);
  assert.deepEqual(JSON.parse(storage.pg_viva_ALLOC_T).mcq.M1, { sel: 3, state: "confirmed" });
});

test("queue: a retry sends the choice the student moved on with, not a later click (no change used up)", async () => {
  const sent = [];
  let failFirst;
  const { win, state, storage } = loadClient((action, payload) => {
    if (action !== "submitStudentMcq") return Promise.resolve({});
    sent.push(payload.selectedIndex);
    if (sent.length === 1) return new Promise((_, reject) => { failFirst = () => reject(new Error("Too many simultaneous invocations")); });
    return Promise.resolve(mcqSaved(payload));
  });
  startMcqQuiz(state);
  win.selectMcqOption(0, 1);
  win.mcqNext();
  win.mcqPrev();
  win.selectMcqOption(0, 2); // clicked, not moved on yet
  failFirst();
  await win.vivaQueueIdle();
  assert.deepEqual(sent, [1, 1], "the retry sends 1, not the unsent click");
  assert.deepEqual(JSON.parse(storage.pg_viva_ALLOC_T).mcq.M1, { sel: 2, state: "pending" }, "the click stays on the device");
  win.selectMcqOption(0, 3);
  win.mcqNext();
  await win.vivaQueueIdle();
  assert.deepEqual(sent, [1, 1, 3]);
  assert.deepEqual(JSON.parse(storage.pg_viva_ALLOC_T).mcq.M1, { sel: 3, state: "confirmed" });
});

test("queue: only the choice on screen is sent (a click left on the device after Back to personas is not)", async () => {
  const sent = [];
  const { win, state, storage } = loadClient((action, payload) => {
    if (action !== "submitStudentMcq") return Promise.resolve({});
    sent.push(payload.selectedIndex);
    return Promise.resolve(mcqSaved(payload));
  });
  // The server already has 1 for M1; the screen shows it (as startAssessmentQuiz sets quizAnswers).
  const open = () => { startMcqQuiz(state); Object.assign(state.assessment.mcqs[0], { attemptsCount: 1, lastSelected: 1 }); state.quizAnswers.M1 = 1; };
  open();
  win.selectMcqOption(0, 2); // clicked, never moved on
  win.cancelAssessmentSession();
  open(); // reopened: Q1 shows the saved 1
  win.mcqNext();
  await win.vivaQueueIdle();
  assert.deepEqual(sent, [], "the hidden click 2 is never sent");
  assert.equal(state.assessment.mcqs[0].lastSelected, 1);
  assert.deepEqual(JSON.parse(storage.pg_viva_ALLOC_T).mcq.M1, { sel: 1, state: "confirmed" });
});

test("queue: a render error during a save does not stop the queue", async () => {
  let boom = false;
  const { win, state, pane, storage } = loadClient((action, payload) => {
    if (action !== "submitStudentMcq") return Promise.resolve({});
    return new Promise(r => setTimeout(() => { boom = true; r(mcqSaved(payload)); }, 1));
  });
  let html = "";
  Object.defineProperty(pane, "innerHTML", {
    get: () => html,
    set: v => { if (boom) { boom = false; throw new Error("render failed"); } html = v; }
  });
  startMcqQuiz(state);
  win.selectMcqOption(0, 1);
  win.mcqNext();
  win.selectMcqOption(1, 2);
  win.mcqNext(); // M2 queued behind M1; the re-render after M1's save throws
  await win.vivaQueueIdle();
  const rec = JSON.parse(storage.pg_viva_ALLOC_T);
  assert.equal(rec.mcq.M1.state, "confirmed");
  assert.equal(rec.mcq.M2.state, "confirmed");
});

test("queue: any other error inside the worker restarts it instead of stopping the queue", async () => {
  const client = loadClient((action, payload) => {
    if (action !== "submitStudentMcq") return Promise.resolve({});
    return payload.questionId === "M1" ? Promise.reject(new Error("No attempts left for this question (maximum 3).")) : Promise.resolve(mcqSaved(payload));
  });
  const { win, state, storage } = client;
  let toastThrows = true;
  win.toast = () => { if (toastThrows) { toastThrows = false; throw new Error("toast failed"); } };
  startMcqQuiz(state);
  win.selectMcqOption(0, 1);
  win.mcqNext();
  win.selectMcqOption(1, 2);
  win.mcqNext();
  await win.vivaQueueIdle();
  assert.equal(JSON.parse(storage.pg_viva_ALLOC_T).mcq.M2.state, "confirmed");
});

test("queue: a refused descriptive answer is failed, shown, not retried", async () => {
  const calls = [];
  const { win, state, textarea, pane, storage } = loadClient(action => {
    calls.push(action);
    if (action === "submitStudentDescriptive") return Promise.reject(new Error("This is the same answer you gave for Question 1. Please answer this question specifically."));
    return Promise.resolve({});
  });
  startDescQuiz(state);
  state.currentAllocation = { allocationId: "ALLOC_D" };
  textarea.value = "My answer that the server will refuse for this question";
  win.descNext();
  await win.vivaQueueIdle();
  await flush();
  assert.equal(calls.filter(a => a === "submitStudentDescriptive").length, 1, "not retried");
  assert.equal(state.descQueuePos, 1, "the student moved on");
  const rec = JSON.parse(storage.pg_viva_ALLOC_D);
  assert.equal(rec.desc.D1.state, "failed");
  assert.match(rec.desc.D1.error, /same answer you gave for Question 1/);
  assert.match(pane.innerHTML, /#fee2e2[^>]*>!<\/button>/, "red ! on the question's circle");
  assert.match(pane.innerHTML, /Question 1 was not saved:<\/b> This is the same answer you gave for Question 1/);
});

test("descriptive Next does not wait", async () => {
  const { win, state, textarea, pane } = loadClient(action =>
    (action === "submitStudentDescriptive" ? new Promise(() => {}) : Promise.resolve({})));
  startDescQuiz(state);
  textarea.value = "First answer explaining the design in my own words";
  await win.descNext();
  assert.equal(state.descQueuePos, 1);
  textarea.value = "Second answer explaining another part of the design";
  await win.descNext();
  assert.equal(state.descQueuePos, 2);
  assert.match(pane.innerHTML, /Saving 2 answers…/);
  assert.doesNotMatch(pane.innerHTML, /disabled[^>]*onclick="descNext\(\)"/, "Next stays enabled");
  assert.match(pane.innerHTML, /2px dashed #475569[^>]*>1<\/button>/, "an unconfirmed answer is a dashed circle");
});

test("device storage unavailable: select, Next and the queue still send and confirm", async () => {
  const calls = [];
  const { win, state, textarea, pane, storage } = loadClient((action, payload) => {
    calls.push({ action, payload });
    if (action === "submitStudentMcq") return Promise.resolve(mcqSaved(payload));
    if (action === "submitStudentDescriptive") return Promise.resolve({ saved: true, recorded: true, attemptsCount: 1, attemptsLeft: 2 });
    return Promise.resolve({});
  }, { storageThrows: true });
  startMcqQuiz(state);
  win.selectMcqOption(0, 2);
  win.mcqNext();
  await win.vivaQueueIdle();
  assert.equal(calls.find(c => c.action === "submitStudentMcq").payload.selectedIndex, 2);
  assert.equal(state.assessment.mcqs[0].attemptsCount, 1);
  assert.match(pane.innerHTML, /All answers saved/);

  startDescQuiz(state);
  textarea.value = "An answer typed while device storage is blocked";
  win.descNext();
  await win.vivaQueueIdle();
  assert.equal(calls.find(c => c.action === "submitStudentDescriptive").payload.studentAnswer, "An answer typed while device storage is blocked");
  assert.equal(state.assessment.descriptives[0].attemptsCount, 1);
  assert.deepEqual(Object.keys(storage), [], "nothing could be stored");
});

test("MCQ under load: a failed background save keeps the selection, shows it, and Submit still sends it", async () => {
  const calls = [];
  const client = loadClient((action, payload) => {
    calls.push({ action, payload });
    if (action === "submitStudentMcq") return Promise.reject(new Error("Question [M1] is not assigned to this student.")); // a refusal: fails at once
    if (action === "submitStudentMcqBatch") return Promise.resolve({ mcqScore: 2, results: [] });
    return Promise.resolve({});
  });
  const { win, state, pane } = client;
  Object.assign(state, { sessionActive: true, activePersona: "systems", currentStep: "mcq", mentorStage: 1, mcqSubmitted: false, currentMcqIndex: 0, quizAnswers: {} });
  state.assessment.mcqs = [1, 2].map(i => ({ qid: "M" + i, prompt: "Q" + i, options: ["a", "b", "c", "d"], attemptsCount: 0, resultHidden: true, isLocked: false, lastSelected: null }));
  win.selectMcqOption(0, 2);
  win.mcqNext();
  await win.vivaQueueIdle();
  await flush();
  assert.equal(state.quizAnswers.M1, 2, "selection kept after the failed save");
  assert.match(pane.innerHTML, /not saved/i);
  win.selectMcqOption(1, 3);
  await win.submitMcqQuiz();
  const batch = calls.find(c => c.action === "submitStudentMcqBatch");
  assert.deepEqual(JSON.parse(JSON.stringify(batch.payload.answers)), { M1: 2, M2: 3 });
});

// Opens a test through startAssessmentQuiz (as after a page reload).
async function openAssessment(client, mode) {
  client.state.mentorStage = 1;
  client.state.geminiKey = "AIzaSyTEST_KEY_0123456789abcdefghijk";
  client.win.getCurrentProject = () => ({ project_title: "Mini Kernel", _portfolioSyncedAt: 1, team: { team_id: "A-03" }, stages: [{ stage_number: 1, fields: { summary: "Stage one deliverable text" } }] });
  await client.win.startAssessmentQuiz("systems", mode);
}

test("submit waits until every answer is confirmed", async () => {
  const calls = [], release = [];
  const { win, state, pane } = loadClient((action, payload) => {
    calls.push(action);
    if (action === "submitStudentMcq") return new Promise(r => release.push(() => r(mcqSaved(payload))));
    if (action === "submitStudentMcqBatch") return Promise.resolve({ mcqScore: 0, results: [] });
    return Promise.resolve({});
  });
  startMcqQuiz(state);
  win.selectMcqOption(0, 1);
  win.mcqNext();
  win.selectMcqOption(1, 2);
  win.mcqNext(); // 2 saves held by the server
  const batches = () => calls.filter(a => a === "submitStudentMcqBatch").length;

  const cancelled = win.submitMcqQuiz();
  await flush();
  assert.match(pane.innerHTML, /Saving 2 answers before submitting…/);
  win.cancelVivaWait(); // the student goes back to answering
  await cancelled;
  assert.equal(state.mcqSubmitting, false);
  assert.equal(batches(), 0);

  const submitted = win.submitMcqQuiz();
  await flush();
  release.shift()();
  await flush();
  assert.equal(batches(), 0, "one save still unconfirmed");
  release.shift()();
  await submitted;
  assert.equal(batches(), 1);
  assert.equal(state.mcqSubmitted, true);
});

test("reload restores unsent answers and sends them", async () => {
  const calls = [];
  const client = loadClient((action, payload) => {
    calls.push({ action, payload });
    if (action === "getStudentPersonaAssessment") {
      return Promise.resolve({
        success: true, allocationId: "ALLOC_R", descPhase: "answering",
        mcqs: [{ questionId: "M1", questionText: "Q1", options: ["a", "b", "c", "d"], attemptsCount: 1, attemptsLeft: 2, lastSelected: 1, resultHidden: true }],
        descriptives: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, questionText: "Explain distinct design topic number " + i, attemptsCount: i === 1 ? 1 : 0, attemptsLeft: 3 }))
      });
    }
    if (action === "submitStudentMcq") return Promise.resolve(mcqSaved(payload));
    if (action === "submitStudentDescriptive") return Promise.resolve({ saved: true, recorded: true, resultHidden: true, attemptsCount: 1, attemptsLeft: 2 });
    return Promise.resolve({});
  });
  const { win, state, storage, pane } = client;
  storage.pg_viva_ALLOC_R = JSON.stringify({ v: 1, updatedAt: Date.now(), mcq: { M1: { sel: 2, state: "pending" } }, desc: {
    D2: { text: "My unsent answer about the second design topic", state: "pending" },
    D3: { draft: "Half written answer" },
    D4: { text: "An answer the server refused", state: "failed", error: "Refused." }
  } });
  storage.pg_viva_OLD = JSON.stringify({ v: 1, updatedAt: Date.now() - 8 * 864e5, mcq: {}, desc: {} });
  win.localStorage = storage; // the page lists records through localStorage (SafeStorage cannot list keys)

  await openAssessment(client, "descriptive");
  await win.vivaQueueIdle();
  await flush();
  const descSends = calls.filter(c => c.action === "submitStudentDescriptive");
  assert.deepEqual(descSends.map(c => [c.payload.questionId, c.payload.studentAnswer]), [["D2", "My unsent answer about the second design topic"]], "D2 sent once; the refused D4 is not sent again");
  assert.deepEqual(calls.filter(c => c.action === "submitStudentMcq").map(c => c.payload.selectedIndex), [2], "the device choice differs from the server's: sent");
  assert.equal(state.quizAnswers.M1, 2);
  assert.equal(state.descQueuePos, 2, "resumes at the first question with nothing saved or sending");
  assert.match(pane.innerHTML, /Half written answer/, "the draft is back in the textarea");
  assert.equal(JSON.parse(storage.pg_viva_ALLOC_R).desc.D4.state, "failed");
  assert.equal(storage.pg_viva_OLD, undefined, "records older than 7 days are removed");
});

test("reload during a reattempt round resends the unsent answer; Submit waits for it", async () => {
  const base = descServer();
  const text = "Improved answer for question two after the reload";
  let release;
  const client = loadClient((action, payload) => {
    if (action === "getStudentPersonaAssessment") {
      return Promise.resolve({
        success: true, allocationId: "ALLOC_V", descPhase: "review", mcqs: [],
        descriptives: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, questionText: "Explain distinct design topic number " + i, attemptsCount: 1, attemptsLeft: 2, lastAnswer: "Old answer " + i, canReattempt: true, reviewStatus: "partial" }))
      });
    }
    if (action === "submitStudentDescriptive") {
      base.calls.push({ action, payload });
      return new Promise(r => { release = () => r({ saved: true, recorded: true, resultHidden: true, attemptsCount: 2, attemptsLeft: 1 }); });
    }
    return base(action, payload);
  });
  const { win, state, storage, pane, textarea } = client;
  storage.pg_viva_ALLOC_V = JSON.stringify({ v: 1, updatedAt: Date.now(), mcq: {}, desc: { D2: { text, state: "pending" } } });
  await openAssessment(client, "descriptive");
  await flush();
  const sends = () => base.calls.filter(c => c.action === "submitStudentDescriptive");
  assert.deepEqual(sends().map(c => [c.payload.questionId, c.payload.studentAnswer]), [["D2", text]]);
  assert.equal(state.currentStep, "descriptive", "back on the reattempt round");
  assert.match(pane.innerHTML, new RegExp(text), "the answer being sent is the one shown");

  textarea.value = text; // the textarea shows the restored answer
  const submitted = win.submitDescriptiveQuiz();
  await flush();
  assert.match(pane.innerHTML, /Saving 1 answer before submitting…/);
  assert.equal(base.calls.filter(c => c.action === "reviewStudentDescriptive").length, 0, "Submit waits for the save");
  release();
  await submitted;
  await flush();
  assert.equal(sends().length, 1, "not sent twice");
  assert.equal(state.currentStep, "descriptive_review");
});

test("review keeps waiting while grading is in progress", async () => {
  const base = descServer();
  const screens = [];
  let polls = 0, client;
  client = loadClient((action, payload) => {
    if (action === "reviewStudentDescriptive") {
      screens.push(client.pane.innerHTML);
      if (++polls <= 4) {
        if (polls === 3) client.win.__clockSkew = 181000; // more than 3 minutes since Submit
        return Promise.resolve({ pending: true, questions: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, position: i, status: i <= 2 ? "saved" : "evaluating" })) });
      }
    }
    return base(action, payload);
  });
  vm.runInContext("Date.now = (now => () => now() + (globalThis.__clockSkew || 0))(Date.now)", client.win);
  const { win, state, textarea, pane, toasts, delays } = client;
  startDescQuiz(state);
  for (let i = 0; i < 4; i++) { textarea.value = "Answer number " + (i + 1) + " because of design"; win.descNext(); }
  textarea.value = "Answer number 5 because of design";
  await win.submitDescriptiveQuiz();
  await flush();
  assert.equal(polls, 5);
  assert.equal(state.currentStep, "descriptive_review");
  assert.match(pane.innerHTML, /Partly correct/);
  assert.deepEqual(toasts.filter(t => t.isErr), [], "no error");
  assert.match(screens[1], /Checking your answers… \(2 of 5 done\)/);
  assert.doesNotMatch(screens[2], /taking longer/);
  assert.match(screens[3], /This is taking longer than usual: the AI checker is busy and keeps trying for a few minutes\. Your answers are saved\./);
  assert.equal(delays.filter(d => d === 4000).length, 4, "asked again every 4 s");
});

test("review: a student who left the test meanwhile is not moved to its review", async () => {
  const base = descServer();
  let client;
  client = loadClient((action, payload) => {
    if (action === "reviewStudentDescriptive") { client.win.RAG_STATE.proctorEnded = true; client.win.cancelAssessmentSession(); } // the test ended (3rd warning) while checking
    return base(action, payload);
  });
  const { win, state, textarea } = client;
  startDescQuiz(state);
  textarea.value = "Answer number 1 because of design";
  await win.submitDescriptiveQuiz();
  await flush();
  assert.equal(base.calls.filter(c => c.action === "reviewStudentDescriptive").length, 1);
  assert.equal(state.currentStep, "persona");
});

test("Back during the save wait of a round Submit: no review is asked for", async () => {
  const base = descServer();
  let release;
  const { win, state, textarea } = loadClient((action, payload) => {
    if (action === "submitStudentDescriptive") {
      base.calls.push({ action, payload });
      return new Promise(r => { release = () => r({ saved: true, recorded: true, resultHidden: true, attemptsCount: 1, attemptsLeft: 2 }); });
    }
    return base(action, payload);
  });
  startDescQuiz(state);
  textarea.value = "Answer number 1 because of design";
  const submitting = win.submitDescriptiveQuiz();
  await flush();
  state.proctorEnded = true; win.cancelAssessmentSession(); // the test ended while "Saving 1 answer before submitting…"
  release();
  await submitting;
  await win.vivaQueueIdle();
  await flush();
  assert.equal(base.calls.filter(c => c.action === "reviewStudentDescriptive").length, 0);
  assert.equal(state.currentStep, "persona");
  assert.equal(state.descSubmitting, false);
});

test("Back during the save wait of MCQ Submit: no dialog, no submit, the record is kept", async () => {
  const calls = [];
  let release;
  const { win, state, storage, confirms } = loadClient((action, payload) => {
    calls.push(action);
    if (action === "submitStudentMcq") return new Promise(r => { release = () => r(mcqSaved(payload)); });
    return Promise.resolve({ mcqScore: 0, results: [] });
  });
  startMcqQuiz(state);
  state.descSubmitted = true; // a submit would now clear the record
  win.selectMcqOption(0, 1);
  win.mcqNext();
  const submitting = win.submitMcqQuiz();
  await flush();
  state.proctorEnded = true; win.cancelAssessmentSession(); // the test ended during the save wait
  release();
  await submitting;
  await win.vivaQueueIdle();
  await flush();
  assert.equal(calls.filter(a => a === "submitStudentMcqBatch").length, 0);
  assert.deepEqual(confirms, [], "no confirm dialog on another screen");
  assert.ok(storage.pg_viva_ALLOC_T, "record not cleared");
  assert.equal(state.mcqSubmitting, false);
});

test("opening a test on its review waits while an answer is still being checked", async () => {
  const base = descServer();
  const screens = [];
  let reviews = 0, client;
  client = loadClient((action, payload) => {
    if (action === "getStudentPersonaAssessment") {
      return Promise.resolve({
        success: true, allocationId: "ALLOC_E", descPhase: "review", mcqs: [],
        descriptives: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, questionText: "Explain distinct design topic number " + i, attemptsCount: 1, attemptsLeft: 2, lastAnswer: "Answer " + i, reviewStatus: i === 3 ? "evaluating" : "correct" }))
      });
    }
    if (action === "reviewStudentDescriptive") {
      screens.push(client.pane.innerHTML);
      if (++reviews <= 2) return Promise.resolve({ pending: true, questions: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, position: i, status: i === 3 ? "evaluating" : "saved" })) });
    }
    return base(action, payload);
  });
  const { win, state, pane } = client;
  await openAssessment(client, "descriptive");
  assert.equal(state.currentStep, "descriptive_review");
  assert.match(pane.innerHTML, />Checking…<\/span>/, "the answer being graded is labelled Checking…");
  assert.doesNotMatch(pane.innerHTML, /Not attempted/);
  assert.match(pane.innerHTML, /Checking your answers… \(4 of 5 done\)/);
  assert.match(pane.innerHTML, /disabled[^>]*onclick="finalizeDescriptiveSubmission\(\)"/);
  await win.finalizeDescriptiveSubmission();
  assert.equal(base.calls.filter(c => c.action === "finalizeStudentDescriptive").length, 0, "final submit blocked while checking");
  for (let i = 0; i < 20 && state.descChecking; i++) await flush();
  assert.equal(reviews, 3, "asked again until graded");
  screens.forEach(s => assert.doesNotMatch(s, /Not attempted/));
  assert.match(pane.innerHTML, /Partly correct/, "the graded review is shown");
  assert.doesNotMatch(pane.innerHTML, /disabled[^>]*onclick="finalizeDescriptiveSubmission\(\)"/);
});

test("reattempt: text typed but not sent is back in the box after a reload", async () => {
  const client = loadClient(action => (action === "getStudentPersonaAssessment" ? Promise.resolve({
    success: true, allocationId: "ALLOC_W", descPhase: "review", mcqs: [],
    descriptives: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, questionText: "Explain distinct design topic number " + i, attemptsCount: 1, attemptsLeft: 2, lastAnswer: "Answer " + i, reviewStatus: i === 2 ? "partial" : "correct", canReattempt: i === 2 }))
  }) : Promise.resolve({})));
  const { win, state, storage, pane } = client;
  storage.pg_viva_ALLOC_W = JSON.stringify({ v: 1, updatedAt: Date.now(), mcq: {}, desc: { D2: { text: "Answer 2", state: "confirmed", draft: "A better answer I was still typing" } } });
  await openAssessment(client, "descriptive");
  win.startDescReattempt();
  assert.match(pane.innerHTML, /A better answer I was still typing/);
  assert.equal(state.assessment.descriptives[1].savedAnswer, "Answer 2", "the server's answer stays the saved one");
});

test("the device record is removed after both parts are submitted", async () => {
  const { win, state, storage, textarea } = loadClient(descServer());
  startMcqQuiz(state);
  win.selectMcqOption(0, 1);
  win.mcqNext();
  await win.submitMcqQuiz();
  assert.equal(state.mcqSubmitted, true);
  assert.ok(storage.pg_viva_ALLOC_T, "kept while the descriptive part is open");

  startDescQuiz(state);
  textarea.value = "An answer about the design of the kernel";
  win.descNext();
  state.descPhase = "review";
  state.currentStep = "descriptive_review";
  await win.finalizeDescriptiveSubmission();
  assert.equal(state.descSubmitted, true);
  assert.equal(storage.pg_viva_ALLOC_T, undefined);
});

test("reattempt: going back to the saved answer after a refusal lets Submit continue", async () => {
  const base = descServer();
  const { win, state, textarea } = loadClient((action, payload) =>
    (action === "submitStudentDescriptive" && payload.studentAnswer === "A changed answer the server refuses"
      ? Promise.reject(new Error("This is the same answer you gave for Question 1."))
      : base(action, payload)));
  startDescQuiz(state);
  state.descPhase = "review";
  Object.assign(state.assessment.descriptives[1], { canReattempt: true, attemptsCount: 1, lastAnswer: "The saved answer for question two" });
  win.startDescReattempt();
  textarea.value = "A changed answer the server refuses";
  await win.submitDescriptiveQuiz();
  assert.equal(state.currentStep, "descriptive", "refused: stays on the question");
  textarea.value = "The saved answer for question two"; // back to what the server has
  await win.submitDescriptiveQuiz();
  await flush();
  assert.equal(state.currentStep, "descriptive_review");
});

/* ---------- final review fixes ---------- */
// Errors seen under load from Sheets / Apps Script (and sign-in): retried, never a refusal.
const LOAD_ERRORS = [
  "Service Spreadsheets failed while accessing document with id 1AbC.",
  "Unexpected error while getting the method or property getValues on object SpreadsheetApp.Range.",
  "We're sorry, a server error occurred while reading from storage. Error code INTERNAL.",
  "There are too many LockService operations against the same script.",
  "Too many simultaneous invocations: Spreadsheets",
  "Service Spreadsheets timed out while accessing document with id 1AbC.",
  "Service Spreadsheets failed while accessing document with id 1x403Forbidden-too-long.", // id text is not a refusal
  "Server is busy handling other submissions. Please try again in a few seconds.",
  "Exceeded maximum execution time",
  "401 Unauthorized: Please sign in again.",
  "Authorization is required to perform that action."
];
// The server's own refusals on the save path (Mentor.js, Code.js, Security.js): not retried.
const REFUSALS = [
  "You have already submitted this MCQ quiz.",
  "You have already submitted this descriptive quiz.",
  "Question [M1] is not assigned to this student.",
  "Question not found in question bank.",
  "Please choose one of the listed options.",
  "No attempts left for this question (maximum 3).",
  "You have already changed this answer 3 times; it can no longer be changed.",
  "Invalid parameters for MCQ submission.",
  "Question is required.",
  "Student identity is required for an assessment allocation.",
  "Please write an answer before moving on.",
  "Answer is too long. Please keep it under 10000 characters.",
  "This is the same answer you gave for Question 1. Please answer this question specifically.",
  "This question has already been answered. After you submit the quiz you can reattempt the questions that were not fully correct.",
  "This question is already fully correct.",
  "AI Mentor Studio is currently locked by department policy. Access will open once permitted by the Head of Department (HOD).",
  "Stage 1 AI Mentor is currently locked by the Head of Department.",
  "403 Forbidden: Your role (Faculty) cannot perform [submitStudentMcq]."
];

test("queue: Sheets / Apps Script load errors are retried; only the server's own refusals stop an answer", async () => {
  for (const msg of LOAD_ERRORS.concat(REFUSALS)) {
    let n = 0;
    const { win, state, storage } = loadClient((action, payload) => {
      if (action !== "submitStudentMcq") return Promise.resolve({});
      return ++n === 1 ? Promise.reject(new Error(msg)) : Promise.resolve(mcqSaved(payload));
    });
    startMcqQuiz(state);
    win.selectMcqOption(0, 1);
    win.mcqNext();
    await win.vivaQueueIdle();
    const retried = LOAD_ERRORS.includes(msg);
    assert.equal(n, retried ? 2 : 1, msg);
    assert.equal(JSON.parse(storage.pg_viva_ALLOC_T).mcq.M1.state, retried ? "confirmed" : "failed", msg);
  }
});

test("queue: a descriptive answer failing once with a Sheets error is retried and confirmed", async () => {
  let n = 0;
  const { win, state, textarea, storage, toasts } = loadClient(action => {
    if (action !== "submitStudentDescriptive") return Promise.resolve({});
    return ++n === 1 ? Promise.reject(new Error("Service Spreadsheets failed while accessing document with id 1AbC."))
      : Promise.resolve({ saved: true, recorded: true, resultHidden: true, attemptsCount: 1, attemptsLeft: 2 });
  });
  startDescQuiz(state);
  state.currentAllocation = { allocationId: "ALLOC_S" };
  textarea.value = "My answer about caching hot rows in memory";
  win.descNext();
  await win.vivaQueueIdle();
  assert.equal(n, 2);
  assert.equal(JSON.parse(storage.pg_viva_ALLOC_S).desc.D1.state, "confirmed");
  assert.ok(!toasts.some(t => /NOT saved/.test(t.m)));
});

test("queue: retry delays are spread by up to 25% so students do not retry in step", async () => {
  for (const [random, want] of [[0, [2250, 5250]], [1, [3750, 8750]]]) {
    let busy = 2;
    const { win, state, delays } = loadClient((action, payload) => {
      if (action !== "submitStudentMcq") return Promise.resolve({});
      return busy-- > 0 ? Promise.reject(new Error("Too many simultaneous invocations")) : Promise.resolve(mcqSaved(payload));
    }, { random });
    startMcqQuiz(state);
    win.selectMcqOption(0, 1);
    win.mcqNext();
    await win.vivaQueueIdle();
    assert.deepEqual(delays, want);
  }
});

test("reattempt: an answer refused in round 1, kept as it was, is sent again and confirmed only by the server", async () => {
  const TEXT = "My answer to question one about the cache design";
  let d1 = 0, release;
  const sent = [];
  const { win, state, textarea, storage } = loadClient((action, payload) => {
    if (action === "submitStudentDescriptive") {
      sent.push(payload.questionId);
      if (payload.questionId !== "D1") return Promise.resolve({ saved: true, recorded: true, resultHidden: true, attemptsCount: 1, attemptsLeft: 2 });
      if (++d1 === 1) return Promise.reject(new Error("This is the same answer you gave for Question 2. Please answer this question specifically."));
      return new Promise(r => { release = () => r({ saved: true, recorded: true, resultHidden: true, attemptsCount: 1, attemptsLeft: 2 }); });
    }
    if (action === "reviewStudentDescriptive") {
      const d1Saved = d1 > 1;
      return Promise.resolve({ pending: false, questions: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, position: i,
        status: i === 1 && !d1Saved ? "not_attempted" : "correct", canReattempt: i === 1 && !d1Saved,
        attemptsCount: i === 1 && !d1Saved ? 0 : 1, attemptsLeft: 3, lastAnswer: i === 1 ? "" : "a" + i })) });
    }
    return Promise.resolve({});
  });
  startDescQuiz(state);
  state.currentAllocation = { allocationId: "ALLOC_P" };
  textarea.value = TEXT;
  win.descNext();
  await win.vivaQueueIdle();
  for (let i = 1; i < 4; i++) { textarea.value = "Answer number " + (i + 1) + " because of design"; win.descNext(); }
  textarea.value = "Answer number 5 because of design";
  await win.submitDescriptiveQuiz();
  await flush();
  assert.equal(state.currentStep, "descriptive_review");
  assert.equal(JSON.parse(storage.pg_viva_ALLOC_P).desc.D1.state, "failed");

  win.startDescReattempt();
  assert.equal(state.descriptiveAnswers.D1, TEXT, "the box shows the text that was not saved");
  assert.equal(state.assessment.descriptives[0].savedAnswer, "", "the server has no answer for it");
  textarea.value = TEXT; // kept as it was
  const submitting = win.submitDescriptiveQuiz();
  await flush();
  assert.equal(d1, 2, "sent again");
  assert.equal(JSON.parse(storage.pg_viva_ALLOC_P).desc.D1.state, "pending", "not confirmed before the server says so");
  release();
  await submitting;
  await flush();
  assert.equal(JSON.parse(storage.pg_viva_ALLOC_P).desc.D1.state, "confirmed");
  assert.equal(sent.filter(q => q === "D1").length, 2);
  assert.equal(state.assessment.descriptives[0].reviewStatus, "correct");
});

test("review: busy errors while waiting for grading are waited out (no 'Could not submit')", async () => {
  const base = descServer();
  let fails = 3, reviews = 0;
  const { win, state, textarea, pane, toasts, delays } = loadClient((action, payload) => {
    if (action === "reviewStudentDescriptive") {
      reviews++;
      if (fails-- > 0) return Promise.reject(new Error("Server is busy handling other submissions. Please try again in a few seconds."));
    }
    return base(action, payload);
  });
  startDescQuiz(state);
  for (let i = 0; i < 4; i++) { textarea.value = "Answer number " + (i + 1) + " because of design"; win.descNext(); }
  textarea.value = "Answer number 5 because of design";
  await win.submitDescriptiveQuiz();
  await flush();
  assert.equal(reviews, 4);
  assert.equal(state.currentStep, "descriptive_review");
  assert.match(pane.innerHTML, /Partly correct/);
  assert.deepEqual(toasts.filter(t => t.isErr), [], "no error shown");
  assert.equal(delays.filter(d => d === 4000).length, 3, "asked again every 4 s, as while grading");
});

test("opening on the review: busy errors keep final submit blocked until the review arrives", async () => {
  const base = descServer();
  const screens = [];
  let reviews = 0, client;
  client = loadClient((action, payload) => {
    if (action === "getStudentPersonaAssessment") {
      return Promise.resolve({
        success: true, allocationId: "ALLOC_E", descPhase: "review", mcqs: [],
        descriptives: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, questionText: "Explain distinct design topic number " + i, attemptsCount: 1, attemptsLeft: 2, lastAnswer: "Answer " + i, reviewStatus: i === 3 ? "evaluating" : "correct" }))
      });
    }
    if (action === "reviewStudentDescriptive") {
      screens.push(client.pane.innerHTML);
      if (++reviews <= 3) return Promise.reject(new Error("Too many simultaneous invocations: Spreadsheets"));
    }
    return base(action, payload);
  });
  const { win, state, pane, toasts } = client;
  await openAssessment(client, "descriptive");
  await win.finalizeDescriptiveSubmission();
  for (let i = 0; i < 20 && state.descChecking; i++) await flush();
  assert.equal(reviews, 4, "asked again until it answered");
  screens.slice(1).forEach(s => assert.match(s, /disabled[^>]*onclick="finalizeDescriptiveSubmission\(\)"/, "final submit blocked meanwhile")); // [0]: still loading
  assert.equal(base.calls.filter(c => c.action === "finalizeStudentDescriptive").length, 0);
  assert.deepEqual(toasts.filter(t => t.isErr), []);
  assert.match(pane.innerHTML, /Partly correct/);
  assert.doesNotMatch(pane.innerHTML, /disabled[^>]*onclick="finalizeDescriptiveSubmission\(\)"/);
});

test("results: an answer still being checked shows 'Being checked' and is not counted as 0", async () => {
  const client = loadClient(action => (action === "getStudentPersonaAssessment" ? Promise.resolve({
    success: true, allocationId: "ALLOC_B", descPhase: "submitted", descSubmitted: true, mcqSubmitted: true, mcqs: [],
    descriptives: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, questionText: "Explain distinct design topic number " + i, attemptsCount: i === 1 ? 2 : 1, attemptsLeft: 1,
      lastAnswer: "Answer " + i, bestScore: i === 1 ? 0.5 : 1, reviewStatus: i === 1 ? "evaluating" : "correct", resultHidden: false, isLocked: true }))
  }) : Promise.resolve({})));
  const { state, pane } = client;
  await openAssessment(client, "descriptive");
  assert.equal(state.currentStep, "descriptive_report");
  const html = pane.innerHTML;
  const q1 = html.slice(html.indexOf("Q1."), html.indexOf("Q2."));
  assert.match(q1, /Being checked/);
  assert.doesNotMatch(q1, /\/ 1 mark/, "no mark for it yet");
  assert.match(html, />4 \/ 5</, "not counted in the marks");
});

test("the device record is kept while answers are still queued (test ended by tab switches, then reloaded)", async () => {
  let release;
  const client = loadClient((action, payload) => {
    if (action === "submitStudentDescriptive") return new Promise(r => { release = () => r({ saved: true, recorded: true, resultHidden: true, attemptsCount: 1, attemptsLeft: 2 }); });
    if (action === "getStudentPersonaAssessment") {
      return Promise.resolve({ success: true, allocationId: "ALLOC_Z", descPhase: "submitted", descSubmitted: true, mcqSubmitted: true, mcqs: [],
        descriptives: [1, 2, 3, 4, 5].map(i => ({ questionId: "D" + i, questionText: "Explain distinct design topic number " + i, attemptsCount: 0, attemptsLeft: 3 })) });
    }
    return Promise.resolve({});
  });
  const { win, state, textarea, storage } = client;
  startDescQuiz(state);
  state.currentAllocation = { allocationId: "ALLOC_Z" };
  textarea.value = "An answer still being sent when the test ended";
  win.descNext();
  await openAssessment(client, "descriptive"); // both parts submitted by the server
  assert.ok(storage.pg_viva_ALLOC_Z, "not cleared while an answer is queued");
  assert.equal(JSON.parse(storage.pg_viva_ALLOC_Z).desc.D1.text, "An answer still being sent when the test ended");
  release();
  await win.vivaQueueIdle();
});

test("launchpad greens completed MCQ / descriptive buttons without changing their text to Completed", async () => {
  const client = loadClient((action) => {
    if (action === "getMentorStatus") {
      return Promise.resolve({ history: [
        { stage: 0, personaId: "systems", mcqSubmitted: true, descSubmitted: false },
        { stage: 0, personaId: "core_cs", mcqSubmitted: false, descSubmitted: true }
      ] });
    }
    return Promise.resolve({});
  });
  const { win, state, pane } = client;
  win.getCurrentProject = () => ({
    project_title: "Mini Kernel",
    project_id: "PROJ-A03",
    team: { team_id: "A-03" },
    stages: [{ stage_number: 0, fields: { problem: "Valid problem statement with enough detail" } }]
  });
  state.mentorStage = 0;
  state.sessionActive = false;
  pane.innerHTML = win.renderMentorStudioPage();
  await flush();

  const html = pane.innerHTML;
  assert.doesNotMatch(html, /Completed/i, "no 'Completed' label added to quiz buttons");
  const sysMcq = html.match(/<button[^>]*onclick="startAssessmentQuiz\('systems', 'mcq'\)"[^>]*>[\s\S]*?<\/button>/)[0];
  const sysDesc = html.match(/<button[^>]*onclick="startAssessmentQuiz\('systems', 'descriptive'\)"[^>]*>[\s\S]*?<\/button>/)[0];
  assert.doesNotMatch(html, /startAssessmentQuiz\('core_cs'/, "only one test card per stage");

  assert.match(sysMcq, /data-quiz-done="1"/);
  assert.match(sysMcq, /background:#16a34a/);
  assert.match(sysMcq, /MCQ \(5 Qs · 5M\)/);
  assert.match(sysDesc, /data-quiz-done="0"/);
  assert.match(sysDesc, /background:#2563eb/);

});

test("callServer retries 'Server is busy' automatically (nothing was written), other errors fail at once", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "client_app.source.js"), "utf8");
  const re = new Function(src.match(/const SERVER_BUSY_RE = (\/.*\/i);/)[0] + "; return SERVER_BUSY_RE;")();
  assert.ok(re.test("Server is busy handling other submissions. Please try again in a few seconds."));
  assert.ok(re.test("Service invoked too many times for one day"));
  assert.ok(!re.test("Part C opens after you submit Part B."));
  assert.match(src, /: callServerOnce\(fnName, payload\);[^\n]*\n\s*return sent\.catch/);
});
