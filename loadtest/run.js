/**
 * Viva load test: N virtual students take one persona quiz on the SANDBOX at the same time.
 * Each student opens the real web app in a headless browser and calls the server through the page's
 * own google.script.run (the same path a student's browser uses): login, open the quiz, answer
 * 5 MCQs + submit, answer 5 descriptives, wait for the AI grading, review, final submit.
 *
 * SAFETY: run it only while Script Property SANDBOX_MASTER_SHEET_ID points to a COPY of the master
 * sheet (see loadtest/README.md). Each student's login is tried once (failed logins count towards the
 * 10-failure lockout, which is shared with production).
 *
 *   node loadtest/run.js --students 10 --stage 3 --persona systems
 * Options: --students N  --stage S  --persona systems|core_cs|theme  --think SECONDS (pause between answers, default 3)
 *          --arrive SECONDS (students arrive spread over this time, default 30)  --password 12345  --skip N (skip the first N students)  --warmup no (skip the Mentor page's 3 bank warm-up calls)
 */
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");

const SANDBOX_URL = "https://script.google.com/macros/s/AKfycbw73bDlEYE2z5yYdll6MzvQEILoSG37mUhTx4opK4AOGvNbQageWJ_2_jI3Smo5G63g/exec";

function arg(name, def) {
  const i = process.argv.indexOf("--" + name);
  return i === -1 ? def : process.argv[i + 1];
}
const N = Number(arg("students", 10));
const STAGE = Number(arg("stage", 3));
const PERSONA = arg("persona", "systems");
const THINK = Number(arg("think", 3)) * 1000;
const ARRIVE = Number(arg("arrive", 30)) * 1000;
const PASSWORD = arg("password", "12345");
const SKIP = Number(arg("skip", 0));
const WARMUP = arg("warmup", "yes") !== "no";

// Students from the app's own roster, taken team by team in turn so the load spreads over many teams like a real lab.
function rosterStudents() {
  const { createGas } = require(path.join(__dirname, "..", "tests", "gas_harness"));
  const teams = createGas().ctx.getCohortProjects_().map(p => (p.members || []).map(m => ({ usn: m.usn, team: p.team.team_id })));
  const out = [];
  for (let round = 0; out.length < 1000; round++) {
    const row = teams.map(t => t[round]).filter(Boolean);
    if (!row.length) break;
    out.push(...row);
  }
  return out;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const jitter = ms => ms * (0.5 + Math.random());

// One server call through the page's google.script.run; resolves with { ok, ms, data, error }.
async function call(frame, action, payload, token) {
  return frame.evaluate(({ action, payload, token }) => new Promise(resolve => {
    const t0 = performance.now();
    google.script.run
      .withSuccessHandler(r => resolve({ ok: Boolean(r && r.success !== false), ms: performance.now() - t0, data: r && r.data, error: r && (r.error || r.message) }))
      .withFailureHandler(e => resolve({ ok: false, ms: performance.now() - t0, error: String((e && e.message) || e) }))
      .apiDispatcher({ action, payload, token });
  }), { action, payload, token });
}

async function appFrame(page) {
  const until = Date.now() + 90000;
  while (Date.now() < until) {
    for (const f of page.frames()) {
      try { if (await f.evaluate(() => Boolean(window.google && google.script && google.script.run))) return f; } catch (e) {}
    }
    await sleep(500);
  }
  throw new Error("the app page did not load in 90 s");
}

const stats = {}; // action -> { n, fail, ms: [], errors: {} }
function record(action, r) {
  const s = stats[action] || (stats[action] = { n: 0, fail: 0, ms: [], errors: {} });
  s.n++; s.ms.push(r.ms);
  if (!r.ok) { s.fail++; const k = String(r.error || "unknown").slice(0, 120); s.errors[k] = (s.errors[k] || 0) + 1; }
  return r;
}

async function student(browser, st, idx, log) {
  const t0 = Date.now();
  const page = await browser.newPage();
  try {
    const loadStart = Date.now();
    await page.goto(SANDBOX_URL, { waitUntil: "domcontentloaded", timeout: 120000 });
    const frame = await appFrame(page);
    record("pageLoad", { ok: true, ms: Date.now() - loadStart });
    // App code injected and drawn (what a student waits for before the login form works).
    const readyBy = Date.now() + 90000;
    let ready = false;
    while (!ready && Date.now() < readyBy) {
      ready = await frame.evaluate(() => typeof window.renderApp === "function" && Boolean(document.querySelector("input"))).catch(() => false);
      if (!ready) await sleep(250);
    }
    record("appReady", { ok: ready, ms: Date.now() - loadStart, error: ready ? "" : "app not ready in 90 s" });
    const c = async (action, payload, token) => record(action, await call(frame, action, payload, token));

    const login = await c("authenticateUser", { identifier: st.usn, password: PASSWORD, role: "Student" });
    const token = login.ok && login.data && login.data.session && login.data.session.token;
    if (!token) return { usn: st.usn, result: "login failed (own password set?)" };
    const base = { stage: STAGE, personaId: PERSONA, optKey: "" };
    const p = extra => Object.assign({}, base, extra);

    // Opening the AI Mentor page prepares all 3 personas' banks, one request after another.
    if (WARMUP) for (const pid of ["systems", "core_cs", "theme"]) await c("prepareQuestionBank", { stage: STAGE, personaId: pid, optKey: "" }, token);

    const open = await c("getStudentPersonaAssessment", p({}), token);
    if (!open.ok) return { usn: st.usn, result: "could not open the quiz: " + open.error };
    const a = open.data;
    if (a.mcqSubmitted || a.descSubmitted) return { usn: st.usn, result: "this quiz was already taken in the copy (clear the copy's allocations)" };

    const answers = {};
    for (const q of a.mcqs || []) {
      await sleep(jitter(THINK));
      const pick = Math.floor(Math.random() * Math.max(1, (q.options || []).length || 4));
      answers[q.questionId] = pick;
      await c("submitStudentMcq", p({ questionId: q.questionId, selectedIndex: pick }), token);
    }
    await c("submitStudentMcqBatch", p({ answers }), token);

    for (const [i, q] of (a.descriptives || []).entries()) {
      await sleep(jitter(THINK));
      await c("submitStudentDescriptive", p({ questionId: q.questionId, studentAnswer:
        "Load test answer " + (i + 1) + " by " + st.usn + ": in our project this part checks the input, stores it, and returns the result to the user quickly." }), token);
    }
    // Wait for the AI grading the way the page does: ask every 10 s.
    const reviewStart = Date.now();
    let review;
    for (;;) {
      review = await c("reviewStudentDescriptive", p({}), token);
      if (!review.ok || !(review.data && review.data.pending)) break;
      if (Date.now() - reviewStart > 8 * 60000) { review = { ok: false, error: "still grading after 8 min" }; break; }
      await sleep(10000);
    }
    record("waitForGrading", { ok: review.ok, ms: Date.now() - reviewStart, error: review.error });
    const fin = await c("finalizeStudentDescriptive", p({}), token);
    return { usn: st.usn, result: fin.ok ? "done" : "final submit failed: " + fin.error, seconds: Math.round((Date.now() - t0) / 1000) };
  } catch (e) {
    return { usn: st.usn, result: "error: " + e.message };
  } finally {
    await page.close().catch(() => {});
    log(idx);
  }
}

function pct(arr, p) {
  if (!arr.length) return 0;
  const s = arr.slice().sort((x, y) => x - y);
  return Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]);
}

(async () => {
  const people = rosterStudents().slice(SKIP, SKIP + N);
  console.log(`Load test: ${people.length} students, stage ${STAGE}, persona ${PERSONA}, think ~${THINK / 1000}s, arriving over ${ARRIVE / 1000}s`);
  const authFile = path.join(__dirname, "auth.json");
  if (!fs.existsSync(authFile)) { console.log("First run: node google-login.js (the web app needs a signed-in Google account)."); return; }
  const browserApp = await chromium.launch();
  // Every virtual student shares this Google session; the app's own login is per student.
  const browser = await browserApp.newContext({ storageState: authFile });
  let done = 0;
  const log = () => { done++; process.stdout.write(`\r${done}/${people.length} finished`); };
  const started = Date.now();
  const results = await Promise.all(people.map(async (st, i) => {
    await sleep((ARRIVE * i) / Math.max(1, people.length));
    return student(browser, st, i, log);
  }));
  await browserApp.close();
  console.log("\n\nPer action (ms):");
  const rows = Object.entries(stats).map(([action, s]) => ({
    action, calls: s.n, failed: s.fail, p50: pct(s.ms, 0.5), p95: pct(s.ms, 0.95), max: pct(s.ms, 1)
  }));
  console.table(rows);
  for (const [action, s] of Object.entries(stats)) {
    for (const [msg, n] of Object.entries(s.errors)) console.log(`  ${action}: ${n} x ${msg}`);
  }
  const byResult = {};
  results.forEach(r => { byResult[r.result] = (byResult[r.result] || 0) + 1; });
  console.log("\nStudents:", byResult);
  console.log(`Total time: ${Math.round((Date.now() - started) / 1000)} s`);
  const out = path.join(__dirname, `result_${people.length}_${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(out, JSON.stringify({ students: people.length, stage: STAGE, persona: PERSONA, stats: rows, errors: Object.fromEntries(Object.entries(stats).map(([a, s]) => [a, s.errors])), results }, null, 2));
  console.log("Saved:", out);
})();
