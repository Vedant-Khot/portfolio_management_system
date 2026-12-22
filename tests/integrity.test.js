/**
 * AI Mentor test integrity (copy/paste blocked, tab switches counted, test ended on the 3rd),
 * MCQ answered-question pills, and team-wide stage images. Run: node --test tests/
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { createGas } = require("./gas_harness");

const MENTOR_SRC = fs.readFileSync(path.join(__dirname, "..", "rag_mentor.html"), "utf8");

/* ---------------- client (rag_mentor.html) ---------------- */
function loadMentor(callServer) {
  const code = [...MENTOR_SRC.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n");
  const el = () => ({ style: {}, classList: { add() {}, remove() {}, contains() { return false; } }, appendChild() {}, addEventListener() {}, setAttribute() {}, querySelector() { return null; }, querySelectorAll() { return []; }, innerHTML: "", value: "", dataset: {} });
  const listeners = {};
  const pane = { innerHTML: "" };
  const alerts = [], toasts = [];
  const doc = {
    hidden: false,
    getElementById(id) { return id === "mentor-split-pane" ? pane : null; },
    createElement: el, querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    body: el(), documentElement: el(), head: el()
  };
  const win = {
    document: doc, console, addEventListener() {}, setInterval() { return 0; }, clearInterval() {}, clearTimeout() {},
    setTimeout: fn => setImmediate(fn), location: { search: "", href: "", hash: "" }, navigator: {}, scrollTo() {},
    APP: { role: "Student", session: { role: "Student", usn: "01FE24BCI028", teamId: "A-03" }, mentorSplitOpen: true },
    SafeStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    localStorage: { getItem() { return null; }, setItem() {} },
    esc: v => String(v === undefined || v === null ? "" : v), jsq: v => JSON.stringify(String(v)),
    toast: (m) => toasts.push(m), alert: m => alerts.push(m), confirm: m => (win.__confirmHook ? win.__confirmHook(m) : true),
    getCurrentProject: () => ({ project_title: "Mini Kernel", project_id: "PROJ-A03", team: { team_id: "A-03" }, stages: [] }),
    callServer
  };
  win.window = win;
  win.PG_PROCTORING_ON = true; // proctoring is paused in the app; its tests still run it
  vm.createContext(win);
  vm.runInContext(code, win);
  const fire = (ev, extra) => {
    const e = Object.assign({ defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} }, extra || {});
    (listeners[ev] || []).forEach(fn => fn(e));
    return e;
  };
  return { win, state: win.RAG_STATE, doc, fire, alerts, toasts, pane };
}
const flush = () => new Promise(r => setTimeout(r, 30));

function startMcq(state) {
  Object.assign(state, { sessionActive: true, activePersona: "systems", currentStep: "mcq", mentorStage: 1, mcqSubmitted: false, descSubmitted: false, currentMcqIndex: 0, quizAnswers: {} });
  state.assessment.mcqs = [1, 2, 3].map(i => ({ qid: "M" + i, prompt: "Question " + i, options: ["a", "b", "c", "d"], attemptsCount: 0, resultHidden: true, isLocked: false }));
}

test("copy, cut, paste, right-click and Ctrl+C/V are blocked only while a test is in progress", () => {
  const m = loadMentor(() => Promise.resolve({}));
  assert.equal(m.fire("paste").defaultPrevented, false, "not blocked outside a test");
  startMcq(m.state);
  for (const ev of ["copy", "cut", "paste", "contextmenu", "drop"]) assert.equal(m.fire(ev).defaultPrevented, true, ev);
  assert.equal(m.fire("keydown", { key: "v", ctrlKey: true }).defaultPrevented, true);
  assert.equal(m.fire("keydown", { key: "c", metaKey: true }).defaultPrevented, true);
  assert.equal(m.fire("keydown", { key: "a" }).defaultPrevented, false, "normal typing allowed");
  assert.match(m.toasts[0], /disabled/);
  m.state.mcqSubmitted = true;
  assert.equal(m.fire("paste").defaultPrevented, false, "allowed after submit");
});

test("faculty / HOD viewing the mentor are not restricted", () => {
  const m = loadMentor(() => Promise.resolve({}));
  m.win.APP.role = "HOD";
  startMcq(m.state);
  assert.equal(m.fire("paste").defaultPrevented, false);
});

test("tab switches: warnings, then the 3rd takes the student out of the test at once", async () => {
  let n = 0;
  const calls = [];
  const m = loadMentor((action) => {
    calls.push(action);
    if (action === "reportVivaTabSwitch") {
      n++;
      return Promise.resolve({ counted: true, count: n, limit: 3, ended: n >= 3, remarks: n >= 3 ? "Test ended automatically: left the test window 3 times" : "" });
    }
    return Promise.resolve({});
  });
  m.win.startAssessmentQuiz = async () => { calls.push("reload"); };
  startMcq(m.state);
  m.doc.hidden = true; m.fire("visibilitychange"); await flush();
  assert.equal(m.state.tabSwitches, 1);
  assert.match(m.pane.innerHTML, /Warning 1 of 3/);
  m.doc.hidden = false; m.fire("visibilitychange"); await flush();
  assert.equal(calls.filter(c => c === "reportVivaTabSwitch").length, 1, "coming back is not counted");
  assert.doesNotMatch(m.pane.innerHTML, /you left the test window/, "questions shown again");
  m.doc.hidden = true; m.fire("visibilitychange"); await flush();
  assert.match(m.pane.innerHTML, /Warning 2 of 3/);
  m.doc.hidden = false; m.fire("visibilitychange");
  m.doc.hidden = true; m.fire("visibilitychange");
  assert.equal(m.state.sessionActive, false, "out of the test before the server answers");
  assert.doesNotMatch(m.pane.innerHTML, /Warning 3 of 3/, "no waiting screen");
  assert.equal(m.alerts.length, 0, "no dialog to click");
  await flush();
  assert.equal(m.state.descSubmitted, false, "only the MCQ part ended");
  assert.equal(m.state.mcqSubmitted, true);
  m.fire("visibilitychange"); await flush();
  assert.equal(calls.filter(c => c === "reportVivaTabSwitch").length, 3, "nothing counted after the test ended");
});

// A descriptive test after 2 tab switches; the server ends it on the next one.
function lastSwitchBeforeEnd(holdSave) {
  const calls = [];
  let release;
  const m = loadMentor((action) => {
    if (action !== "getTeamApiKeys" && action !== "getMentorStatus") calls.push(action); // leaving loads the launch screen
    if (action === "submitStudentDescriptive") {
      const ok = { saved: true, recorded: true, resultHidden: true, attemptsCount: 1, attemptsLeft: 2 };
      return holdSave ? new Promise(r => { release = () => r(ok); }) : Promise.resolve(ok);
    }
    if (action === "reportVivaTabSwitch") return Promise.resolve({ counted: true, count: 3, limit: 3, ended: true, remarks: "Test ended automatically" });
    return Promise.resolve({});
  });
  m.win.startAssessmentQuiz = async () => { calls.push("reload"); };
  const longWaits = [];
  m.win.setTimeout = (fn, ms) => { if (ms === 20000) longWaits.push(fn); else setImmediate(fn); };
  Object.assign(m.state, { sessionActive: true, activePersona: "systems", currentStep: "descriptive", mentorStage: 1, mcqSubmitted: false, descSubmitted: false,
    descPhase: "answering", descQueue: null, descQueuePos: 0, descriptiveAnswers: {}, tabSwitches: 2, tabSwitchLimit: 3, currentAllocation: { allocationId: "ALLOC_X" } });
  m.state.assessment.descriptives = [1, 2, 3].map(i => ({ id: "D" + i, prompt: "Explain distinct design topic number " + i, attemptsCount: 0, attemptsLeft: 3, lastAnswer: "" }));
  m.state.descriptiveAnswers.D1 = "My answer about the scheduler design in my own words";
  m.win.descNext(); // queued
  return { m, calls, release: () => release(), longWaits };
}

test("tab switch that ends the test: the queued answers are sent first", async () => {
  const t = lastSwitchBeforeEnd(true);
  t.m.doc.hidden = true; t.m.fire("visibilitychange"); await flush();
  assert.deepEqual(t.calls, ["submitStudentDescriptive"], "the report waits for the save");
  assert.equal(t.m.state.sessionActive, false, "the student is already out of the test");
  t.release(); await flush();
  assert.deepEqual(t.calls.slice(0, 2), ["submitStudentDescriptive", "reportVivaTabSwitch"]);

  const late = lastSwitchBeforeEnd(true); // the save never confirms: the report goes after ~20 s
  late.m.doc.hidden = true; late.m.fire("visibilitychange"); await flush();
  assert.equal(late.calls.includes("reportVivaTabSwitch"), false);
  assert.equal(late.longWaits.length, 1);
  late.longWaits[0](); await flush();
  assert.ok(late.calls.includes("reportVivaTabSwitch"));
});

test("the rules banner is shown on the MCQ, descriptive and review screens", () => {
  assert.match(MENTOR_SRC, /proctored\(\(\) => renderSequentialMcqScreen/);
  assert.match(MENTOR_SRC, /proctored\(\(\) => renderSequentialDescriptiveScreen/);
  assert.match(MENTOR_SRC, /proctored\(\(\) => renderDescriptiveReviewScreen/);
  assert.match(MENTOR_SRC, /Warnings: \$\{n\} \/ \$\{limit\}/);
  assert.match(MENTOR_SRC, /RAG_STATE\.proctorRulesOpen = proctorThis; \/\/ keys are fine/, "the rules popup opens once the keys are fine");
  assert.match(MENTOR_SRC, /RAG_STATE\.proctorRulesOpen \? proctorRulesPopup\(\)/);
  assert.doesNotMatch(MENTOR_SRC, /<b>🔒 Test rules:<\/b>/, "the long rules line is no longer in the header");
});

// The circles read each question's state from the device record (stubbed here).
function dotContext(fnName, endMarker, items) {
  const code = MENTOR_SRC.slice(MENTOR_SRC.indexOf("function " + fnName + "("), MENTOR_SRC.indexOf(endMarker));
  const ctx = vm.createContext({ RAG_STATE: {}, vivaItem: (kind, q) => items[q.qid || q.id] || {} });
  vm.runInContext(code, ctx);
  return ctx;
}

test("MCQ circles: dark grey when confirmed; dashed while only on the device; red ! when refused", () => {
  const ctx = dotContext("quizDot", "// ---------- MCQ quiz screen", {
    M1: { sel: 2, state: "confirmed" },
    M2: { sel: 1, state: "pending" },
    M4: { sel: 0, state: "failed", error: "No attempts left" },
    M6: { sel: 3, state: "pending" }
  });
  const dot = (q, i) => ctx.quizDot(q, i, 9, "jumpToMcq");
  assert.match(dot({ qid: "M1", resultHidden: true, attemptsCount: 1, lastSelected: 2 }, 0), /2px solid #475569;background:#475569;color:#ffffff/, "confirmed");
  assert.match(dot({ qid: "M2", resultHidden: true, attemptsCount: 0, lastSelected: null }, 1), /2px dashed #475569;background:#ffffff/, "selected, not confirmed");
  assert.match(dot({ qid: "M3", resultHidden: true, attemptsCount: 0 }, 2), /background:#f1f5f9/, "not answered");
  assert.match(dot({ qid: "M4", resultHidden: true, attemptsCount: 1, lastSelected: 0 }, 3), /background:#fee2e2.*>!<\/button>/, "refused");
  assert.match(dot({ qid: "M5", resultHidden: true, attemptsCount: 1, lastSelected: 1 }, 4), /2px solid #475569;background:#475569/, "saved on the server, nothing on this device");
  assert.match(dot({ qid: "M6", resultHidden: true, attemptsCount: 1, lastSelected: 0 }, 5), /dashed/, "changed answer not confirmed yet");
});

test("descriptive circles: dark grey when confirmed; dashed while only on the device; red ! when refused", () => {
  const ctx = dotContext("descDot", "function currentDescQueue(", {
    D1: { text: "a", state: "confirmed" },
    D2: { text: "b", state: "pending" },
    D3: { text: "c", state: "failed", error: "This is the same answer you gave for Question 1." }
  });
  const dot = (dq, current) => ctx.descDot(Object.assign({ _pos: dq.id.slice(1) }, dq), Boolean(current));
  assert.match(dot({ id: "D1", attemptsCount: 1 }), /2px solid #475569;background:#475569;color:#ffffff[^>]*>1</, "confirmed");
  assert.match(dot({ id: "D2", attemptsCount: 0 }), /2px dashed #475569;background:#ffffff[^>]*>2</, "pending");
  assert.match(dot({ id: "D3", attemptsCount: 0 }), /#dc2626;background:#fee2e2[^>]*>!</, "refused");
  assert.match(dot({ id: "D4", attemptsCount: 0 }), /background:#e2e8f0[^>]*>4</, "not answered");
  assert.match(dot({ id: "D5", attemptsCount: 1 }), /background:#475569/, "saved on the server, nothing on this device");
  assert.match(dot({ id: "D2", attemptsCount: 0 }, true), /dashed #2563eb/, "current question keeps the blue ring");
});

/* ---------------- server ---------------- */
function vivaGas() {
  const g = createGas({ scriptProperties: { FEATURE_AI_MENTOR_ENABLED: "true" } });
  g.ctx.getStageSpecificPortfolioPayload_ = () => ({ hasDeliverables: true, title: "Test Project", theme: "Systems" });
  return g;
}
const call = (ctx, action, payload, token) =>
  ctx.apiDispatcher({ action, payload: Object.assign({ stage: 1, personaId: "systems" }, payload || {}), token });

test("server: the screen's last warning (final) ends the part even if the server missed an earlier one", () => {
  const { ctx } = vivaGas();
  const lead = ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  call(ctx, "getStudentPersonaAssessment", {}, lead);
  call(ctx, "reportVivaTabSwitch", { part: "mcq" }, lead);
  const r = call(ctx, "reportVivaTabSwitch", { part: "mcq", final: true }, lead).data;
  assert.equal(r.ended, true);
  ctx.clearTableMemo_();
  assert.equal(call(ctx, "getStudentPersonaAssessment", {}, lead).data.mcqSubmitted, true);
});

test("server: MCQ choices kept on the device come with the ending warning and count", () => {
  const { ctx } = vivaGas();
  const lead = ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  const a = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  const q = a.mcqs[0];
  const answers = { [q.questionId]: Number(ctx.getBankQuestion_(q.questionId).correctIndex) };
  call(ctx, "reportVivaTabSwitch", { part: "mcq", answers }, lead);
  call(ctx, "reportVivaTabSwitch", { part: "mcq", answers }, lead);
  assert.equal(call(ctx, "reportVivaTabSwitch", { part: "mcq", answers }, lead).data.ended, true);
  ctx.clearTableMemo_();
  const after = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  assert.equal(after.mcqSubmitted, true);
  assert.equal(after.mcqScore, 1, "the choice sent with the 3rd warning is marked");
});

test("server: tab switches are counted per student; the 3rd ends MCQ and descriptive with a remark", () => {
  const { ctx } = vivaGas();
  const lead = ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  const a = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  assert.equal(a.tabSwitches, 0);
  assert.equal(a.tabSwitchLimit, 3);
  const q = a.mcqs[0];
  const correct = Number(ctx.getBankQuestion_(q.questionId).correctIndex);
  call(ctx, "submitStudentMcq", { questionId: q.questionId, selectedIndex: correct }, lead);

  const r1 = call(ctx, "reportVivaTabSwitch", { reason: "tab" }, lead).data;
  assert.deepEqual([r1.count, r1.ended], [1, false]);
  ctx.clearTableMemo_();
  assert.equal(call(ctx, "getStudentPersonaAssessment", {}, lead).data.tabSwitches, 1, "survives a reload");
  call(ctx, "reportVivaTabSwitch", {}, lead);
  const r3 = call(ctx, "reportVivaTabSwitch", {}, lead).data;
  assert.equal(r3.ended, true);
  assert.match(r3.remarks, /^Test ended automatically \(MCQ and descriptive\): left the test window 3 times/, "an older page sends no part: both end");

  ctx.clearTableMemo_();
  const after = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  assert.equal(after.mcqSubmitted, true);
  assert.equal(after.descSubmitted, true);
  assert.equal(after.mcqScore, 1, "the saved answer still counts");
  assert.ok(call(ctx, "submitStudentMcq", { questionId: a.mcqs[1].questionId, selectedIndex: 0 }, lead).error, "no more answers accepted");
  assert.equal(call(ctx, "reportVivaTabSwitch", {}, lead).data.counted, false, "not counted after the test ended");

  const hod = ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  const row = call(ctx, "getAssessmentResults", {}, hod).data.results.find(r => r.studentUsn === "01FE24BCI028");
  assert.equal(row.tabSwitches, 3);
  assert.match(row.proctorRemarks, /Test ended/);

  const mate = ctx.authenticateUser_("01FE24BCI029", "12345").session.token;
  assert.equal(call(ctx, "getStudentPersonaAssessment", {}, mate).data.tabSwitches, 0, "counted per student");
});

/* ---------------- team-wide stage images ---------------- */
// Record an image upload as uploadDocumentFile_ does (the fake environment has no Drive folders).
let fileSeq = 0;
function upload(ctx, name, stage, caption, when) {
  const ss = ctx.getMasterSpreadsheet_();
  const sheet = ss.getSheetByName("Documents") || ss.insertSheet("Documents");
  if (!sheet.rows.length) sheet.appendRow(ctx.SCHEMAS.Documents);
  const fileId = "FILE" + name.toUpperCase() + "_" + (++fileSeq) + "_xxxxxxxx";
  sheet.appendRow(["doc-" + fileId, "A-03", stage, "IMAGE", name + ".png", fileId, "https://drive.google.com/file/d/" + fileId + "/view", "", caption, "01fe24bci028@kletech.ac.in", when]);
  ctx.clearTableMemo_();
  return { file_id: fileId, thumbnail_url: "https://drive.google.com/thumbnail?id=" + fileId + "&sz=w400" };
}

test("images: a teammate's stale save cannot hide a newer upload; everyone sees the newest image", () => {
  const { ctx } = createGas();
  const v1 = upload(ctx, "v1", 2, "architectureImage", "2026-11-01T10:00:00Z");
  const v2 = upload(ctx, "v2", 2, "architectureImage", "2026-11-02T10:00:00Z");

  // Teammates whose pages still show v1 / nothing save the stage
  ctx.saveStageSubmission_({ email: "01fe24bci029@kletech.ac.in" }, { team_id: "A-03", stage_number: 2, fields: { architectureImage: v1.thumbnail_url, notes: "x" } });
  ctx.clearTableMemo_();
  ctx.saveStageSubmission_({ email: "01fe24bci030@kletech.ac.in" }, { team_id: "A-03", stage_number: 2, fields: { architectureImage: "", notes: "y" } });
  ctx.clearTableMemo_();

  const f = ctx.getTeamPortfolio_("A-03").stages[2].fields;
  assert.ok(f.architectureImage.includes(v2.file_id), "newest upload shown, got " + f.architectureImage);
  assert.equal(f.notes, "y", "other fields still saved");

  // An external link pasted on purpose is kept
  ctx.saveStageSubmission_({ email: "01fe24bci028@kletech.ac.in" }, { team_id: "A-03", stage_number: 2, fields: { architectureImage: "https://example.org/arch.png" } });
  ctx.clearTableMemo_();
  assert.equal(ctx.getTeamPortfolio_("A-03").stages[2].fields.architectureImage, "https://example.org/arch.png");
});

test("images: a field already pointing to an older upload is repaired when the portfolio loads", () => {
  const { ctx } = createGas();
  const v1 = upload(ctx, "v1", 1, "useCaseImage", "2026-11-01T10:00:00Z");
  const v2 = upload(ctx, "v2", 1, "useCaseImage", "2026-11-02T10:00:00Z");
  // Data already damaged by an old stale save (written straight to the sheet)
  ctx.saveStageSubmission_({ email: "z@kletech.ac.in" }, { team_id: "A-03", stage_number: 1, fields: { other: "1" } });
  ctx.getMasterSpreadsheet_().getSheetByName("StageSubmissions")
    .appendRow(["s-old", "A-03", 1, "Draft", JSON.stringify({ useCaseImage: v1.thumbnail_url }), "y@kletech.ac.in", "2026-11-03T10:00:00Z"]);
  ctx.clearTableMemo_();
  const f = ctx.getTeamPortfolio_("A-03").stages[1].fields;
  assert.ok(f.useCaseImage.includes(v2.file_id));
  assert.ok(f.useCaseDiagram.includes(v2.file_id), "alias field too");
});

test("server: no full screen marker is recorded and kept through warnings", () => {
  const { ctx } = vivaGas();
  const lead = ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  const a = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  assert.equal(call(ctx, "reportVivaNoFullscreen", {}, lead).data.success, true);
  const remarks = () => { ctx.clearTableMemo_(); return String(ctx.getAllocationById_(a.allocationId).proctorRemarks); };
  assert.equal(remarks(), "No full screen (device)");
  call(ctx, "reportVivaTabSwitch", { reason: "split screen" }, lead);
  assert.match(remarks(), /^Left the test window 1 time/);
  assert.match(remarks(), /No full screen \(device\)/);
  call(ctx, "reportVivaTabSwitch", {}, lead);
  call(ctx, "reportVivaTabSwitch", {}, lead);
  assert.match(remarks(), /^Test ended/);
  assert.match(remarks(), /No full screen \(device\)/);
});

/* ---------------- full screen / split screen ---------------- */
function proctorMentor(opts) {
  opts = opts || {};
  const reports = [], others = [];
  const m = loadMentor((action, payload) => {
    if (action === "reportVivaTabSwitch") { reports.push(payload.reason); assert.equal(payload.part, opts.part || "mcq", "the part being taken is sent"); return Promise.resolve({ counted: true, count: reports.length, limit: 3, ended: false }); }
    others.push(action);
    if (action === "getStudentPersonaAssessment") return Promise.resolve(opts.load || {});
    return Promise.resolve({});
  });
  let fsCalls = 0, exits = 0;
  m.doc.documentElement.requestFullscreen = () => { fsCalls++; return opts.fsRejects ? Promise.reject(new Error("denied")) : Promise.resolve(); };
  m.doc.exitFullscreen = () => { exits++; m.doc.fullscreenElement = null; return Promise.resolve(); };
  m.doc.fullscreenElement = null;
  m.win.screen = { availWidth: 1920, availHeight: 1040 };
  m.win.outerWidth = 1920; m.win.outerHeight = 1040;
  m.win.APP.mentorSplitOpen = true;
  m.state.mentorStage = 1;
  m.state.geminiKey = "AIzaSyTEST_KEY_0123456789abcdefghijk";
  m.win.getCurrentProject = () => ({ project_title: "Mini Kernel", _portfolioSyncedAt: 1, team: { team_id: "A-03" }, stages: [{ stage_number: 1, fields: { summary: "Stage one deliverable text" } }] });
  return { m, reports, others, check: tick => m.win.__pgProctorCheck(tick), fs: () => fsCalls, exits: () => exits };
}

test("start: keys first and no full screen; the rules popup's click enters full screen (students only)", async () => {
  const mcq = { questionId: "M1", questionText: "Q1", options: ["a", "b", "c", "d"] };
  const t = proctorMentor({ load: { success: true, mcqs: [mcq], descriptives: [] } });
  await t.m.win.startAssessmentQuiz("systems", "mcq"); await flush();
  assert.equal(t.fs(), 0, "no full screen before the rules");
  assert.equal(t.m.state.proctorRulesOpen, true);
  t.m.win.closeProctorRules(); await flush();
  assert.equal(t.fs(), 1);
  const h = proctorMentor({ load: { success: true, mcqs: [mcq], descriptives: [] } });
  h.m.win.APP.role = "HOD"; h.m.win.APP.session.role = "HOD";
  await h.m.win.startAssessmentQuiz("systems", "mcq"); await flush();
  assert.equal(h.fs(), 0);
  assert.equal(h.m.state.proctorRulesOpen, false);
});

test("leaving full screen is a warning and hides the questions until back", async () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.state.fsByTest = true; t.m.doc.fullscreenElement = {};
  t.check(); assert.equal(t.reports.length, 0);
  t.m.doc.fullscreenElement = null;
  t.check(true); await flush();
  assert.equal(t.reports.length, 0, "one reading is not enough");
  t.check(true); await flush();
  assert.deepEqual(t.reports, ["left full screen"]);
  assert.match(t.m.pane.innerHTML, /Reason: left full screen/);
  assert.match(t.m.pane.innerHTML, /Warning 1 of 3/);
  assert.match(t.m.pane.innerHTML, /Return to full screen/);
  t.m.doc.fullscreenElement = {};
  t.check(); await flush();
  assert.equal(t.m.state.proctorAway, false);
  assert.doesNotMatch(t.m.pane.innerHTML, /you left the test window/);
  assert.equal(t.reports.length, 1);
});

test("one leave counts once: split screen seen by several checks", async () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.win.outerWidth = 900;
  t.check(); t.check(true); t.check(true); await flush();
  assert.deepEqual(t.reports, ["split screen"]);
});

test("focus lost (Alt+Tab, Win+Tab) counts on the first timer check", async () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.doc.hasFocus = () => false;
  t.check(); await flush();
  assert.equal(t.reports.length, 0, "the blur event alone is not enough");
  t.check(true); await flush();
  assert.deepEqual(t.reports, ["left the test window"]);
});

test("leaving while the descriptive answers are being checked counts (the review still allows answering)", async () => {
  const t = proctorMentor({ part: "descriptive" });
  startMcq(t.m.state);
  t.m.state.currentStep = "descriptive"; t.m.state.descSubmitted = false;
  t.m.state.descSubmitting = true;
  t.m.doc.hasFocus = () => false;
  t.check(true); await flush();
  assert.equal(t.reports.length, 1);
});

test("keyboard height ignored while typing; short window counts otherwise", async () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.win.outerHeight = 400;
  t.m.doc.activeElement = { tagName: "TEXTAREA" };
  t.check(true); t.check(true); await flush();
  assert.equal(t.reports.length, 0);
  t.m.doc.activeElement = { tagName: "BODY" };
  t.check(true); t.check(true); await flush();
  assert.deepEqual(t.reports, ["split screen"]);
});

test("no full screen: reported once the test opens, not when it opens on results", async () => {
  const mcq = { questionId: "M1", questionText: "Q1", options: ["a", "b", "c", "d"] };
  const t = proctorMentor({ fsRejects: true, load: { success: true, mcqs: [mcq], descriptives: [] } });
  await t.m.win.startAssessmentQuiz("systems", "mcq"); await flush();
  t.m.win.closeProctorRules(); await flush(); // the rules' start click asks for full screen; this device refuses
  assert.equal(t.m.state.noFullscreen, true);
  assert.ok(t.others.includes("reportVivaNoFullscreen"));
  const done = proctorMentor({ fsRejects: true, load: { success: true, mcqs: [mcq], descriptives: [], mcqSubmitted: true } });
  await done.m.win.startAssessmentQuiz("systems", "mcq"); await flush();
  assert.equal(done.others.includes("reportVivaNoFullscreen"), false);
});

test("end of test exits full screen without a warning", () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.state.fsByTest = true; t.m.doc.fullscreenElement = {};
  t.m.state.mcqSubmitted = true;
  t.check();
  assert.equal(t.exits(), 1);
  assert.equal(t.reports.length, 0);
});

test("the page's own confirm closing full screen is not a warning; submitting is never counted", async () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.state.fsByTest = true; t.m.doc.fullscreenElement = {};
  t.m.win.__confirmHook = () => { t.m.doc.fullscreenElement = null; return false; }; // Chrome exits full screen for the dialog
  assert.equal(t.m.win.confirm("Skip it?"), false);
  t.check(true); t.check(true); await flush();
  assert.equal(t.reports.length, 0, "not counted");
  assert.match(t.m.pane.innerHTML, /Full screen was closed/);
  assert.match(t.m.pane.innerHTML, /Return to full screen/);

  const u = proctorMentor();
  startMcq(u.m.state);
  u.m.state.mcqSubmitting = true;
  u.m.doc.hidden = true;
  u.check(); await flush();
  assert.equal(u.reports.length, 0, "nothing counted while submitting");
});

test("a momentary wrong reading (redraw, browser glitch) is not a warning; split check is off in full screen", async () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.state.fsByTest = true; t.m.doc.fullscreenElement = {};
  t.m.doc.fullscreenElement = null; t.check(true); // one bad reading, e.g. while the question number redraws
  t.m.doc.fullscreenElement = {}; t.check(true); t.check(true); await flush();
  assert.equal(t.reports.length, 0);
  t.m.win.outerWidth = 900; // Linux/Mac multi-monitor: wrong screen size reported while in full screen
  t.check(true); t.check(true); t.check(true); await flush();
  assert.equal(t.reports.length, 0, "no split-screen warning while really in full screen");
});

test("server: HOD deletes one student's test (archived first); the student then gets a fresh test", () => {
  const { ctx, ss } = vivaGas();
  const lead = ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  const a = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  call(ctx, "submitStudentMcq", { questionId: a.mcqs[0].questionId, selectedIndex: 0 }, lead);
  call(ctx, "reportVivaTabSwitch", {}, lead);
  assert.ok(call(ctx, "adminDeleteVivaTest", { allocationId: a.allocationId }, lead).error, "students cannot delete");
  const fac = ctx.authenticateUser_("amitk@kletech.ac.in", "cseai@123");
  if (fac && fac.session) assert.ok(call(ctx, "adminDeleteVivaTest", { allocationId: a.allocationId }, fac.session.token).error, "faculty cannot delete");

  const hod = ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  const del = call(ctx, "adminDeleteVivaTest", { allocationId: a.allocationId }, hod).data;
  assert.equal(del.success, true);
  assert.ok(del.rowsDeleted >= 2, "allocation + attempt removed");
  const archive = ss.getSheetByName("DeletedVivaTests").getDataRange().getValues();
  assert.ok(archive.some(r => r[4] === "StudentAllocations" && r[2] === a.allocationId), "copy kept");
  assert.ok(archive.some(r => r[4] === "StudentQuestionAttempts"));

  ctx.clearTableMemo_();
  const b = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  assert.notEqual(b.allocationId, a.allocationId);
  assert.equal(b.tabSwitches, 0);
  assert.equal(b.mcqSubmitted, false);
  assert.ok(call(ctx, "adminDeleteVivaTest", { allocationId: a.allocationId }, hod).error, "already deleted");
});

test("server: deleting one student's test leaves other students' results untouched", () => {
  const { ctx } = vivaGas();
  const s1 = ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  const s2 = ctx.authenticateUser_("01FE24BCI029", "12345").session.token;
  const a1 = call(ctx, "getStudentPersonaAssessment", {}, s1).data;
  const a2 = call(ctx, "getStudentPersonaAssessment", {}, s2).data;
  call(ctx, "submitStudentMcq", { questionId: a2.mcqs[0].questionId, selectedIndex: 0 }, s2);
  call(ctx, "submitStudentMcq", { questionId: a1.mcqs[0].questionId, selectedIndex: 0 }, s1);
  call(ctx, "submitStudentMcq", { questionId: a2.mcqs[1].questionId, selectedIndex: 1 }, s2);
  const hod = ctx.authenticateUser_("hod.cseai@kletech.ac.in", "cseai@123").session.token;
  assert.equal(call(ctx, "getAssessmentResults", {}, hod).data.results.length, 2);
  call(ctx, "adminDeleteVivaTest", { allocationId: a1.allocationId }, hod);
  ctx.clearTableMemo_();
  const rows = call(ctx, "getAssessmentResults", {}, hod).data.results;
  assert.deepEqual(Array.from(rows, r => r.studentUsn), ["01FE24BCI029"]);
  assert.equal(ctx.getAllocationAttempts_(a2.allocationId).length, 2, "the other student's answers are all still there");
});

test("server: the 3rd warning ends only the part being taken; the other part keeps its own 3 warnings", () => {
  const { ctx } = vivaGas();
  const lead = ctx.authenticateUser_("01FE24BCI028", "12345").session.token;
  const a = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  const sw = part => call(ctx, "reportVivaTabSwitch", { reason: "tab", part }, lead).data;
  sw("mcq"); sw("mcq");
  const end = sw("mcq");
  assert.deepEqual([end.ended, end.count], [true, 3]);
  assert.match(end.remarks, /^Test ended automatically \(MCQ part\)/);
  ctx.clearTableMemo_();
  let s = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  assert.deepEqual([s.mcqSubmitted, s.descSubmitted, s.tabSwitches], [true, false, 0], "descriptive still open, fresh warnings");
  assert.equal(call(ctx, "submitStudentDescriptive", { questionId: a.descriptives[0].questionId, studentAnswer: "Our booking module checks overlaps before saving a slot." }, lead).success, true);
  assert.equal(sw("mcq").counted, false, "the ended MCQ part counts nothing more");

  const w1 = sw("descriptive");
  assert.equal(w1.ended, false);
  assert.match(w1.remarks, /^Test ended automatically \(MCQ part\).* \|\| Left the test window 1 time/, "the MCQ end stays on record");
  sw("descriptive");
  const end2 = sw("descriptive");
  assert.equal(end2.ended, true);
  assert.match(end2.remarks, /^Test ended automatically \(MCQ part\).* \|\| Test ended automatically \(descriptive part\)/);
  ctx.clearTableMemo_();
  s = call(ctx, "getStudentPersonaAssessment", {}, lead).data;
  assert.deepEqual([s.mcqSubmitted, s.descSubmitted], [true, true]);
});

test("in full screen the test asks with an in-page box, not the browser's confirm (which closes full screen)", async () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  let native = 0;
  t.m.win.__confirmHook = () => { native++; return true; };
  const made = [];
  const baseCreate = t.m.doc.createElement;
  t.m.doc.createElement = tag => { const e = baseCreate(tag); e.tag = tag; made.push(e); return e; };
  let shown = 0;
  t.m.doc.body.appendChild = () => { shown++; };
  t.m.doc.fullscreenElement = {};
  const ask = t.m.win.__pgConfirm("Submit the MCQ quiz?", "Submit MCQ quiz");
  assert.equal(native, 0, "no browser dialog in full screen");
  assert.equal(shown, 1, "the in-page box is shown");
  const second = await t.m.win.__pgConfirm("again?");
  assert.equal(second, false, "only one box at a time");
  made.find(e => e.textContent === "Submit MCQ quiz").onclick();
  assert.equal(await ask, true);
  const ask2 = t.m.win.__pgConfirm("Skip it?", "Skip");
  made.filter(e => e.textContent === "Cancel").pop().onclick();
  assert.equal(await ask2, false);
  t.m.doc.fullscreenElement = null;
  assert.equal(await t.m.win.__pgConfirm("Outside full screen"), true);
  assert.equal(native, 1, "outside full screen the browser box is used");
});

test("if the browser refuses to return to full screen, the test continues without it (not stuck)", async () => {
  const t = proctorMentor({ fsRejects: true });
  startMcq(t.m.state);
  t.m.state.fsByTest = true;
  t.m.state.proctorAway = true;
  t.m.state.proctorAwayCounted = false;
  t.m.win.resumeVivaFullscreen();
  await flush();
  assert.equal(t.m.state.proctorAway, false, "questions shown again");
  assert.equal(t.m.state.noFullscreen, true);
  assert.equal(t.m.state.fsByTest, false, "leaving full screen is no longer checked");
  assert.ok(t.others.includes("reportVivaNoFullscreen"), "faculty see No full screen (device)");
  t.check(true); t.check(true); await flush();
  assert.equal(t.reports.length, 0, "no warning for being out of full screen");
});

test("images: the live sheet's old Documents header (project_id, uploaded_by, ...) still finds uploads (team A-01 case)", () => {
  const { ctx } = createGas();
  const ss = ctx.getMasterSpreadsheet_();
  const docs = ss.insertSheet("Documents");
  // The real sheet's header row: 8 older names, while every upload appends 11 values in the canonical order.
  docs.appendRow(["document_id", "project_id", "uploaded_by", "document_type", "file_name", "drive_file_id", "drive_url", "uploaded_at"]);
  const row = (id, stage, caption, when) => ["doc-" + id, "A-03", stage, "IMAGE", id + ".png", id, "https://drive.google.com/file/d/" + id + "/view", "", caption, "01fe24bci028@kletech.ac.in", when];
  docs.appendRow(row("FLOW1_xxxxxxxxxx", 0, "workflowDiagram", "2026-11-22T10:34:57.722Z"));
  docs.appendRow(row("FLOW2_xxxxxxxxxx", 0, "workflowDiagram", "2026-11-22T11:38:30.900Z"));
  ctx.clearTableMemo_();
  // As happened on 22 Nov: a page without a proper login saved stage 0 with the flowchart empty.
  ctx.saveStageSubmission_({ email: "guest@kletech.ac.in" }, { team_id: "A-03", stage_number: 0, fields: { workflowDiagram: "", notes: "kept" } });
  ctx.clearTableMemo_();
  const f = ctx.getTeamPortfolio_("A-03").stages[0].fields;
  assert.ok(String(f.workflowDiagram).includes("FLOW2_xxxxxxxxxx"), "the newest flowchart upload is shown, got " + f.workflowDiagram);
  assert.ok(ctx.getDocumentsForTeam_("A-03").length === 2, "the evidence list finds the team's uploads too");
});

test("AI Mentor loader shows the quiz, persona and progress while a quiz opens", async () => {
  let release;
  const m = loadMentor((action) => action === "getStudentPersonaAssessment" ? new Promise(r => { release = r; }) : Promise.resolve({}));
  m.win.APP.mentorSplitOpen = true;
  m.state.mentorStage = 1;
  m.state.geminiKey = "AIzaSyTEST_KEY_0123456789abcdefghijk";
  m.win.getCurrentProject = () => ({ project_title: "Mini Kernel", _portfolioSyncedAt: 1, team: { team_id: "A-03" }, stages: [{ stage_number: 1, fields: { summary: "Stage one deliverable text" } }] });
  const p = m.win.startAssessmentQuiz("theme", "descriptive");
  await flush();
  const html = m.pane.innerHTML;
  assert.match(html, /Preparing your Descriptive quiz/);
  assert.match(html, /Stage Viva · Stage 1/);
  assert.match(html, /mentor-loader-step-text/);
  assert.doesNotMatch(html, /LOADING\.\.\./);
  if (release) release({});
  await p.catch(() => {});
});

test("a running quiz cannot be left with Back; it shows no Back button; reload/close counts one warning when it reopens", async () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.win.selectMcqOption(0, 1); // renders the quiz
  assert.doesNotMatch(t.m.pane.innerHTML, /Back to Personas/, "no Back button during the quiz");
  t.m.win.cancelAssessmentSession();
  assert.equal(t.m.state.currentStep, "mcq", "still in the quiz");
  assert.ok(t.m.toasts.some(m => /Submit your quiz/.test(m)));

  // Reload/close during the quiz: the page left a note on the device; reopening the quiz reports it once.
  const mcq = { questionId: "M1", questionText: "Q1", options: ["a", "b", "c", "d"] };
  const r = proctorMentor({ load: { success: true, allocationId: "ALLOC_X", mcqs: [mcq], descriptives: [] } });
  const store = { "pg_viva_ALLOC_X_left": String(Date.now()) };
  r.m.win.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  await r.m.win.startAssessmentQuiz("systems", "mcq"); await flush();
  assert.deepEqual(r.reports, ["left the test page (reload or closed)"]);
  assert.equal(store["pg_viva_ALLOC_X_left"], undefined, "counted once");
  await r.m.win.startAssessmentQuiz("systems", "mcq"); await flush();
  assert.equal(r.reports.length, 1);
});

test("AI Studio links open the real address through script (Brave misread the link inside Google's frame)", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "rag_mentor.html"), "utf8");
  const links = src.match(/<a href="https:\/\/aistudio\.google\.com\/app\/apikey"[^>]*>/g) || [];
  assert.equal(links.length, 3);
  links.forEach(a => assert.match(a, /onclick="openAiStudioKeys\(\)"/, "the app's click handler cancels the link and opens it itself"));
  const m = loadMentor(() => Promise.resolve({}));
  let opened = "";
  m.win.open = (u, t) => { opened = u + " " + t; return {}; };
  m.win.openAiStudioKeys();
  assert.equal(opened, "https://aistudio.google.com/app/apikey _blank");
  m.win.open = () => null; // pop-up blocked: the address is shown instead
  m.win.openAiStudioKeys();
  assert.ok(m.toasts.some(t => /aistudio\.google\.com\/app\/apikey/.test(t)));
});


test("start rules: the questions are hidden, and 'I understand, start' (a real click) enters full screen again", async () => {
  const mcq = { questionId: "M1", questionText: "Q1", options: ["a", "b", "c", "d"] };
  // Opened after the API key box: no click, the browser refused full screen
  const t = proctorMentor({ fsRejects: true, load: { success: true, allocationId: "ALLOC_R", mcqs: [mcq], descriptives: [] } });
  await t.m.win.startAssessmentQuiz("systems", "mcq"); await flush();
  assert.equal(t.m.state.proctorRulesOpen, true);
  assert.match(t.m.pane.innerHTML, /background:#0f172a;z-index:9999/, "rules cover the questions");
  t.check(true); t.check(true); await flush();
  assert.equal(t.reports.length, 0, "nothing counted before the start click");
  // The start click: the browser now allows full screen
  let fsCalls = 0;
  t.m.doc.documentElement.requestFullscreen = () => { fsCalls++; t.m.doc.fullscreenElement = {}; return Promise.resolve(); };
  t.m.win.closeProctorRules();
  await flush();
  assert.equal(fsCalls, 1, "full screen requested by the click");
  assert.equal(t.m.state.fsByTest, true);
  assert.equal(t.m.state.noFullscreen, false);
  // Leaving it now is a warning
  t.m.doc.fullscreenElement = null;
  t.check(true); t.check(true); await flush();
  assert.deepEqual(t.reports, ["left full screen"]);
});

test("portfolio: imported deliverables are shown, and a saved EMPTY table does not hide them (team A-06 stage 0)", () => {
  const { ctx } = createGas();
  const ss = ctx.getMasterSpreadsheet_();
  const subs = ss.getSheetByName("StageSubmissions") || ss.insertSheet("StageSubmissions");
  if (!subs.rows.length) subs.appendRow(["submission_id", "project_id", "stage_number", "status", "fields_json", "faculty_feedback", "score", "inline_comments_json", "reviewed_by", "updated_at"]);
  ctx.clearTableMemo_();
  let f = ctx.getTeamPortfolio_("A-06").stages[0].fields;
  assert.ok(f.coursesTable.length > 0 && f.scopeInTable.length > 0 && f.scopeOutTable.length > 0, "imported tables reach the editor");
  // 28 Nov: the editor showed empty tables and a save stored them empty
  ctx.saveStageSubmission_({ email: "01fe24bci010@kletech.ac.in" }, { team_id: "A-06", stage_number: 0,
    fields: { workflowDiagram: "", coursesTable: [], scopeInTable: [], scopeOutTable: [], objectives: ["Our own objective"] } });
  ctx.clearTableMemo_();
  f = ctx.getTeamPortfolio_("A-06").stages[0].fields;
  assert.ok(f.coursesTable.length > 0 && f.scopeInTable.length > 0 && f.scopeOutTable.length > 0, "empty saves do not hide imported tables");
  assert.deepEqual(Array.from(f.objectives), ["Our own objective"], "saved content still replaces imported content");
  // The AI Mentor reads the same data
  const payload = String(ctx.getStageSpecificPortfolioPayload_("A-06", 0).stagePayload || "");
  assert.match(payload, /Data Structures and Algorithms/, "the AI's question source includes the courses table");
});

test("portfolio: the seed's shared sample text for stages 1-4 never appears as a team's work", () => {
  const { ctx } = createGas();
  const st = ctx.getTeamPortfolio_("A-06").stages;
  assert.doesNotMatch(JSON.stringify(st[2].fields) + JSON.stringify(st[3].fields) + JSON.stringify(st[4].fields),
    /88% unit test coverage|42 automated regression tests|Layered service architecture isolating/);
});

test("never-saved stages are empty: no invented text, status or score (portfolio, AI Mentor, stage tracking)", () => {
  const { ctx } = createGas();
  const st = ctx.getTeamPortfolio_("A-06").stages;
  [1, 2, 3, 4].forEach(n => {
    assert.deepEqual(Object.keys(st[n].fields), [], "stage " + n + " has no invented fields");
    assert.equal(st[n].status, "Not Started");
    assert.equal(st[n].score, "");
  });
  assert.doesNotMatch(JSON.stringify(st), /94% branch coverage|12,000 ops\/sec|18 \/ 20|B-Tree indexing, concurrent hash map/);
  // Stage 0 keeps the team's real imported content and its review status
  assert.equal(st[0].status, "Approved");
  assert.ok(st[0].fields.coursesTable.length > 0);
  // The AI Mentor does not treat an empty stage as deliverables
  assert.equal(ctx.getStageSpecificPortfolioPayload_("A-06", 2).hasDeliverables, false);
  assert.equal(ctx.getStageSpecificPortfolioPayload_("A-06", 0).hasDeliverables, true);
});

test("stage tracking: imported placeholder documents (no file) do not count as an uploaded diagram", () => {
  const { ctx } = createGas();
  const t = ctx.getHodStageTrackingData_().teams.find(x => /A-?06/.test(x.teamId || x.team_id || ""));
  const s0 = t.stages["0"] || t.stages[0];
  const wf = s0.deliverables.find(d => d.key === "workflowDiagram");
  assert.equal(wf.filled, false, "A-06 never uploaded a conceptual workflow");
});


test("during a quiz the Team Portfolio stays on screen: quiz updates do not draw over it", () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.win.APP.mentorSplitOpen = false;
  t.m.win.APP.page = "portfolio";
  let rendered = 0;
  t.m.win.renderApp = () => { rendered++; };
  const view = { innerHTML: "PORTFOLIO PAGE" };
  const realGet = t.m.doc.getElementById;
  t.m.doc.getElementById = id => (id === "main-view" ? view : realGet(id));
  t.m.win.selectMcqOption(0, 1); // a quiz update while the portfolio is open
  assert.equal(view.innerHTML, "PORTFOLIO PAGE", "the portfolio is not replaced by the quiz");
  assert.equal(t.m.state.quizAnswers.M1, 1, "the quiz state is kept for when the student returns");
});

test("leaves while a warning is still being sent are queued, not lost; the count shows at once", async () => {
  const sent = [];
  let release;
  const m = loadMentor((action, payload) => {
    if (action === "reportVivaTabSwitch") {
      sent.push(payload.reason);
      const n = sent.length;
      return new Promise(r => { release = () => r({ counted: true, count: n, limit: 3, ended: false }); });
    }
    return Promise.resolve({});
  });
  m.doc.fullscreenElement = null;
  m.win.screen = { availWidth: 1920, availHeight: 1040 };
  m.win.outerWidth = 1920; m.win.outerHeight = 1040;
  startMcq(m.state);
  const check = tick => m.win.__pgProctorCheck(tick);
  m.doc.hidden = true; check(); await flush();
  assert.equal(m.state.tabSwitches, 1, "shown before the server answers");
  m.doc.hidden = false; check(); await flush();   // back
  m.doc.hidden = true; check(); await flush();    // Alt+Tab again while the first report is still in flight
  assert.equal(sent.length, 1);
  release(); await flush(); await flush();
  assert.equal(sent.length, 2, "the second leave was sent after the first");
  release(); await flush(); await flush();
  assert.equal(m.state.tabSwitches, 2);
});

test("Stage 3 GitHub test: code questions get a LeetCode-style screen (examples, constraints, editor, reset); MCQs get options", () => {
  const m = loadMentor(() => Promise.resolve({}));
  const tasks = [
    { type: "mcq", title: "MCQ 1", prompt: "What does save() do?", options: ["a", "b", "c", "d"], marks: 1 },
    { type: "code", title: "Code 1: Shortest path", prompt: "Find the cheapest route", language: "Python", starterCode: "class Solution:\n    def route(self, g):\n        pass", marks: 4,
      examples: [{ input: "g = [[0,1,4]]", output: "4", explanation: "one edge" }], constraints: ["1 <= n <= 1000"] }
  ];
  Object.assign(m.state, { sessionActive: true, activePersona: "coding", currentStep: "coding", codingIndex: 1,
    coding: { status: "in_progress", secondsLeft: 2700, tasks, answers: ["", tasks[1].starterCode] } });
  let html = m.win.renderMentorStudioPage();
  assert.match(html, /Example 1:/);
  assert.match(html, /Input:<\/b> g = \[\[0,1,4\]\]/);
  assert.match(html, /Constraints:/);
  assert.match(html, /id="coding-editor" data-lang="Python"/);
  assert.match(html, /Reset to template/);
  assert.match(html, /id="ct-question"[\s\S]*ct-bar-v[\s\S]*id="ct-monaco"[\s\S]*ct-bar-h[\s\S]*Run examples[\s\S]*Run my input/, "problem left; editor over output on the right");
  m.state.codingIndex = 0;
  html = m.win.renderMentorStudioPage();
  assert.match(html, /role="radio"/);
  assert.doesNotMatch(html, /coding-editor/);
});

test("warnings stop at the limit: after 3 a further leave is not counted and the banner never shows 4 / 3", async () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.state.fsByTest = true; t.m.doc.fullscreenElement = {};
  t.m.state.tabSwitches = 3; t.m.state.tabSwitchLimit = 3;
  t.m.doc.fullscreenElement = null;
  t.check(true); t.check(true); await flush();
  assert.equal(t.reports.length, 0, "no 4th report");
  assert.doesNotMatch(t.m.pane.innerHTML, /4 \/ 3|Warning 4 of 3/);
});

test("sidebar: hidden while a test runs (quiz or GitHub part), back after submit / leaving, collapsed choice kept", () => {
  const m = loadMentor(() => Promise.resolve({}));
  const cls = new Set();
  m.doc.documentElement.classList = { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) };
  const mkEl = () => { const st = {}; return { style: { setProperty: (k, v) => { st[k] = v; }, removeProperty: k => { delete st[k]; } }, st }; };
  const sb = mkEl(), shell = mkEl();
  m.doc.getElementById = id => (id === "app-sidebar" ? sb : id === "app-shell" ? shell : null);
  cls.add("sidebar-collapsed"); // the student's own collapsed choice
  const sync = () => m.win.syncTestFocus_();
  const hidden = () => cls.has("pg-test-focus") && sb.st.display === "none" && shell.st["padding-left"] === "0px";
  const shown = () => !cls.has("pg-test-focus") && sb.st.display === undefined && shell.st["padding-left"] === undefined;

  startMcq(m.state); sync();
  assert.ok(hidden(), "hidden during the MCQ quiz");
  m.state.mcqSubmitted = true; sync();
  assert.ok(shown(), "back on the quiz result");
  Object.assign(m.state, { sessionActive: false, currentStep: null }); sync();
  assert.ok(shown(), "back on the menu");

  Object.assign(m.state, { sessionActive: true, currentStep: "coding", coding: { status: "in_progress", part: "C", proctored: true } }); sync();
  assert.ok(hidden(), "hidden during a GitHub part");
  m.state.coding.status = "graded"; sync();
  assert.ok(shown(), "back after the part is submitted");
  Object.assign(m.state, { currentStep: "coding_report" }); sync();
  assert.ok(shown(), "back on the report");
  assert.ok(cls.has("sidebar-collapsed"), "the collapsed choice is untouched");
});

test("proctoring: a quick switch to another window counts at once; text put in without a paste event is refused", async () => {
  const t = proctorMentor();
  startMcq(t.m.state);
  t.m.state.fsByTest = true; t.m.doc.fullscreenElement = {};
  t.m.doc.hasFocus = () => false;
  t.m.win.__pgProctorCheck(false, true); await flush(); // the blur check (no 1 s timer tick)
  assert.deepEqual(t.reports, ["left the test window"]);
  const ev = (inputType, data) => t.m.fire("beforeinput", { inputType, data });
  assert.equal(ev("insertFromPaste", "x").defaultPrevented, true);
  assert.equal(ev("insertText", "a phone clipboard chip pasting a long answer").defaultPrevented, true);
  assert.equal(ev("insertText", "a").defaultPrevented, false, "typing works");
});

/* Stage 3 editor: a fake Monaco, just enough to check our side of it */
function editorMentor(callServer) {
  const m = loadMentor(callServer || (() => Promise.resolve({})));
  const made = { editors: 0, disposed: 0 };
  const model = (text, lang) => {
    const subs = [];
    const fire = (e) => subs.forEach((f) => f(Object.assign({ changes: [] }, e)));
    return { lang, getValue: () => text, updateOptions() {}, dispose() { made.disposed++; }, onDidChangeContent: (f) => subs.push(f),
      setValue(v) { text = v; fire({ isFlush: true }); }, put(v) { text += v; fire({ changes: [{ text: v }] }); } };
  };
  m.win.monaco = { KeyMod: { CtrlCmd: 2048 }, KeyCode: { Enter: 3 }, editor: { createModel: model, setTheme() {}, create() {
    made.editors++;
    return (made.ed = { addCommand() {}, setModel(x) { made.model = x; }, saveViewState() { return {}; }, restoreViewState() {}, layout() {}, focus() {}, updateOptions() {}, getPosition() { return null; }, setPosition() {} });
  } } };
  const box = () => ({ style: {}, kids: [], appendChild(h) { h.parentNode = this; this.kids.push(h); } });
  let cur = box();
  const ta = { style: {} };
  m.doc.getElementById = (id) => (id === "ct-monaco" ? cur : id === "coding-editor" ? ta : id === "mentor-split-pane" ? m.pane : null);
  const code = (l, s, x) => Object.assign({ type: "code", title: "Code", prompt: "p", language: l, starterCode: s, examples: [{ input: "5 6", output: "11" }], marks: 10 }, x);
  Object.assign(m.state, { sessionActive: true, activePersona: "coding", currentStep: "coding", codingIndex: 0, codingPart: "B",
    coding: { part: "B", status: "in_progress", secondsLeft: 2700, tasks: [code("Python", "start A"), code("C++", "start B")], answers: ["start A", "start B"] } });
  const draw = async () => { cur = box(); m.win.renderMentorStudioPage(); await flush(); return cur; };
  return { m, made, ta, draw };
}

test("Stage 3 editor: one editor survives redraws; each question keeps its own text; typing is saved as the answer", async () => {
  const { m, made, ta, draw } = editorMentor();
  await draw();
  assert.equal(made.model.lang, "python");
  assert.equal(ta.style.display, "none", "the plain box is hidden once the editor is there");
  made.model.put("\nx = 1");
  assert.equal(m.state.coding.answers[0], "start A\nx = 1");
  const first = made.model;
  assert.equal((await draw()).kids.length, 1, "put back after a redraw");
  m.state.codingIndex = 1; await draw();
  assert.equal(made.model.lang, "cpp"); assert.equal(made.model.getValue(), "start B");
  m.state.codingIndex = 0; await draw();
  assert.equal(made.model, first);
  assert.equal(made.editors, 1);
  await m.win.codingResetTemplate();
  assert.equal(first.getValue(), "start A"); assert.equal(m.state.coding.answers[0], "start A");
  m.state.coding = Object.assign({}, m.state.coding, { answers: ["new test", ""] }); await draw();
  assert.equal(made.disposed, 2, "another test starts with fresh text"); assert.equal(made.model.getValue(), "new test");
});

test("Stage 3 editor: long text put in at once is refused; moving a line already there is allowed", async () => {
  const { m, made, draw } = editorMentor();
  await draw();
  const line = "total = first + second";
  for (const ch of line) made.model.put(ch);
  made.model.put("\n" + line + "                    ");
  const before = m.state.coding.answers[0];
  assert.match(before, /second\ntotal/);
  made.model.put("def solve(a, b):\n    return sorted(a + b)[0] # from somewhere");
  await flush();
  assert.equal(m.state.coding.answers[0], before);
  assert.equal(made.model.getValue(), before);
  assert.match(m.toasts.join(), /disabled during the test/);
});

test("Stage 3 editor: if it cannot load, the plain text box still works", async () => {
  const { m, ta, draw } = editorMentor();
  delete m.win.monaco;
  m.doc.createElement = () => ({ style: {} });
  m.doc.head.appendChild = (s) => s.onerror && s.onerror(new Error("blocked"));
  await draw();
  assert.notEqual(ta.style.display, "none");
  m.win.codingInput({ value: "typed" });
  assert.equal(m.state.coding.answers[0], "typed");
});

test("Run my input sends the student's input (first example by default) and shows the output without pass/fail", async () => {
  const sent = [];
  const { m } = editorMentor((a, p) => { if (a === "runCodingCode") sent.push(p); return Promise.resolve({ own: { ran: true, output: "11 <b>", exitCode: 0 } }); });
  const c = m.win.RAG_STATE.coding;
  c.answers[0] = c.tasks[0].starterCode;
  await m.win.codingRun(true);
  assert.equal(sent.length, 0, "the untouched template is not run");
  c.answers[0] = "print(11)";
  await m.win.codingRun(true);
  assert.equal(sent[0].input, "5 6");
  m.win.codingStdin({ value: "1 2" });
  await m.win.codingRun(true);
  assert.equal(sent[1].input, "1 2");
  const html = m.win.renderMentorStudioPage();
  assert.match(html, /Ran on your input/); assert.match(html, />1 2<\/textarea>/); assert.doesNotMatch(html, /examples passed/);
  await m.win.codingRun();
  assert.equal("input" in sent[2], false);
});

test("Stage 3 editor: the page's .main padding is undone inside the editor (it cut the suggestions in half)", () => {
  const css = require("fs").readFileSync(require("path").join(__dirname, "..", "styles.html"), "utf8");
  assert.match(css, /html body \.monaco-editor \.main \{ padding: 0 !important;/);
});

test("a program that ran shows compiler warnings in amber, not as a red error; blank error text is hidden", async () => {
  const { m } = editorMentor(() => Promise.resolve({ results: [
    { ran: true, passed: true, exitCode: 0, output: "3", expected: "3", error: "main.c:2: warning: unused variable" },
    { ran: true, passed: false, exitCode: 1, output: "", expected: "4", error: "Segmentation fault" },
    { ran: true, passed: true, exitCode: 0, output: "5", expected: "5", error: "  \n" }] }));
  m.win.RAG_STATE.coding.answers[0] = "print(3)";
  await m.win.codingRun();
  const html = m.win.renderMentorStudioPage();
  assert.equal((html.match(/COMPILER WARNINGS \(YOUR PROGRAM STILL RAN\)/g) || []).length, 1);
  assert.equal((html.match(/>ERROR</g) || []).length, 1);
});
