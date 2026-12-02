# Viva Reliable Saving Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every viva answer is saved with 60–70 students at once: answers kept on the device and
retried until the server confirms, descriptive grading moved out of Next into a self-managing
background grader.

**Architecture:**
- **Server:** the descriptive save stores the attempt as "Evaluation in progress..." and returns.
  A time-driven trigger (`runVivaGrader`, every minute, installed by the first pending save and
  removed after 10 idle minutes) grades pending attempts in parallel batches with the team's
  saved keys.
- **Browser** (`rag_mentor.html`): every answer is written to `SafeStorage` first, then sent by a
  one-at-a-time retrying queue. Submit waits for the queue, and the review screen waits for
  grading.

**Tech Stack:** Google Apps Script (V8; server files use `var`/`function` style), browser JS in
`rag_mentor.html`, Node `node:test` with `tests/gas_harness.js` (server fake) and the browser
fakes in `tests/client_quiz.test.js` / `tests/integrity.test.js`.

**Spec:** `docs/superpowers/specs/2026-11-25-viva-reliable-saving-design.md`

## Global Constraints

- **Do not change:** marking rules (rubric, AI prompt, scores), MCQ rules (3 changes, final
  answer counts) and what students see after submitting.
- **Descriptive flow stays:** answer once in the answering phase → review (Correct / Partly /
  Incorrect) → reattempt (max 3 attempts) → final submit.
- **Never shown as 0:** an ungraded answer is never recorded or shown as 0. Remove the 7-minute
  zeroing.
- **Never graded twice:** each pending attempt is graded at most once (claim before grading;
  a claim older than 6 min may be retaken).
- **Keys:** grading uses the answering student's team keys (`TEAM_KEYS_<team>`), then
  `GEMINI_API_KEY`. Keys never go into the spreadsheet or to a browser.
- **No new dependencies.** Existing files keep their line endings (CRLF where present).
- **After editing `client_app.source.js`:** run `node _gen_client_scripts.js`. (`rag_mentor.html`
  is not in the bundle.)
- **Done means:** `node --test tests/*.test.js` passes in full (120 tests before this plan).
- **Commits:** the user commits only when asked; ask before the first commit, then commit per
  task.
- **User-facing text:** plain, short English, in the existing UI style.

## Review Focus

1. **Reload with unsent answers:** a student reloads the page while answers are unsent. They
   are restored from the device and sent; nothing is lost. (Task 4 test)
2. **Two graders at once:** the trigger run and the on-demand grading at review overlap. Each
   answer is graded exactly once. (Task 1 test)
3. **Refused after moving on:** the server refuses a descriptive answer after the student moved
   on (e.g. "same answer as Question 2"). The question shows red "!" with the reason, is not
   retried forever, and is offered again in the reattempt round. (Task 4 test)
4. **Device storage unavailable:** `SafeStorage` throws or returns null (private mode). The quiz
   still works with the in-memory queue. (Task 4 test)
5. **Gemini down all session:** answers end keyword-graded + "needs faculty review", never stuck
   "in progress" for more than ~2 runs and never 0 silently. (Task 1 test)

---

### Task 1: Batch grader with claims (server)

**Files:**
- Modify: `Mentor.js`. Split `evaluateDescriptiveAnswer_` (~L2177) into AI call + scoring. Add
  the grader next to `regradeUnfinishedDescAnswers_` (~L1987). Make
  `regradeUnfinishedDescAnswers_` claim before grading.
- Test: `tests/ai_grading.test.js` (reuse its `setup(plan, opts)` Gemini mock)

**Interfaces:**
- Produces:
  - `scoreDescriptiveAnswer_(question, rubricConcepts, answer, aiResult, fallbackReason)` →
    same object `evaluateDescriptiveAnswer_` returns today (`{scoreAwarded, correctness, grader,
    conceptMatches, progressiveHint}`).
    - `aiResult === null` means keyword fallback with `fallbackReason`.
    - `evaluateDescriptiveAnswer_` keeps its signature and becomes echo guard +
      `gradeWithAiRetries_` + `scoreDescriptiveAnswer_`.
  - `buildEvaluatePayload_(question, rubricConcepts, answer)` → the Gemini request body
    `callGeminiEvaluateConcepts_` sends today. `callGeminiEvaluateConcepts_` uses it.
  - `claimPendingDescAttempts_(attemptIds)` → array of attemptIds actually claimed.
    - Runs under `withLock_`.
    - Sets `grader` to `"claim:" + ISO time` only where the attempt is pending and unclaimed,
      or its claim is older than `DESC_CLAIM_TTL_MS_ = 6 * 60 * 1000`.
  - `gradePendingDescAnswers_(budgetMs)` → `{ graded: number, remaining: number }`.
    - Takes all pending descriptive attempts, oldest first, and claims them.
    - Groups them by team, in batches of up to `GRADER_BATCH_ = 10`.
    - Sends each batch with `callGeminiParallel_(payloads, teamKey, { deadlineMs: 20000 })`,
      using the first key from `geminiKeyCandidates_("", teamId)`.
    - Answers that come back OK → `scoreDescriptiveAnswer_` → `storeDescGrade_`.
    - Failed items → `evaluateDescriptiveAnswer_(q, answer, "", teamId)` (key failover,
      keyword fallback) → `storeDescGrade_`.
    - Starts no new batch after `budgetMs` (default `4 * 60 * 1000`).

- [ ] **Step 1: Write the failing tests** in `tests/ai_grading.test.js`:
  - `grader: pending answers are graded in one parallel batch with the team's key`:
    - reserve 3 pending attempts (Task 2's save, or insert rows with
      `progressiveHint: "Evaluation in progress..."`);
    - call `gradePendingDescAnswers_()`;
    - assert `graded === 3`, `remaining === 0`, every attempt `grader === "ai"`, and
      `fetchAll` called once with 3 requests whose `key=` is the team key.
  - `grader: an answer is graded once even if two graders run`:
    - call `claimPendingDescAttempts_([id])` twice; the second returns `[]`;
    - with a claim older than 6 min, the second call returns `[id]`.
    - with a fresh claim, `regradeDescriptiveAttempt` (as HOD) returns `regraded:false`.
  - `grader: Gemini down → keyword-graded + needs review, nothing left in progress`:
    - mock returns 503 for everything;
    - after `gradePendingDescAnswers_()`, no attempt has `progressiveHint === DESC_PENDING_HINT_`;
    - all have `grader === "rule"` and a hint matching `/Needs faculty review/`.
  - `grader: stops starting batches after the time budget`:
    - fake `Date.now` advances 10 s per fetch;
    - `gradePendingDescAnswers_(15000)` with 25 pending answers returns `remaining > 0`.
- [ ] **Step 2: Run them, expect failures:** `node --test tests/ai_grading.test.js`. Expected:
  FAIL, `gradePendingDescAnswers_ is not a function`.
- [ ] **Step 3: Implement** the four functions with the signatures above in `Mentor.js`.
  Two existing graders also go through `claimPendingDescAttempts_`:
  - `regradeUnfinishedDescAnswers_` keeps its signature, but grades only the attempts it
    returns.
  - `regradeDescriptiveAttempt_` (faculty "Re-grade with AI") does the same for a still-pending
    attempt: if the claim fails, it returns
    `{ regraded:false, message:"This answer is being graded right now." }`.
- [ ] **Step 4: Run the whole suite:** `node --test tests/*.test.js`. Expected: all pass,
  including the existing grading and relevance-gate tests (scoring unchanged).
- [ ] **Step 5: Commit** (after the user's OK): `feat: batch background grader with claims`.

### Task 2: Descriptive save without grading; students' keys remembered; no zeroing (server)

**Files:**
- Modify: `Mentor.js`.
  - `submitStudentDescriptive_` (~L1881): remove the inline `evaluateDescriptiveAnswer_` +
    `storeDescGrade_` after the reservation.
  - Delete `settleStalePendingAttempts_` (~L2031), `DESC_PENDING_STALE_MS_`, and their calls in
    `reviewStudentDescriptive_` / `finalizeStudentDescriptive_`.
- Test: `tests/ai_grading.test.js`, `tests/descriptive_flow.test.js`, `tests/grading.test.js`
  (update tests that expected an immediate grade: they now call `gradePendingDescAnswers_()`
  after saving).

**Interfaces:**
- Consumes: `gradePendingDescAnswers_` (Task 1). `ensureGraderTrigger_()` (Task 3) is called
  here behind `typeof ensureGraderTrigger_ === "function"`, so this task stands alone.
- Produces:
  - `submitStudentDescriptive_` returns `descSavedResult_(…, recorded=true)` with the attempt
    pending. Every existing check stays (assignment, length, duplicate, answered-once,
    reattempt rules, max 3, same-text retry).
  - `rememberStudentKey_(teamId, optKey)`: when `isValidGeminiKey_(optKey)` and the key is not
    in the team list, calls `saveTeamApiKey_(teamId, optKey, "Student")`. Errors are swallowed;
    saving the answer never fails because of a key.

- [ ] **Step 1: Write the failing tests**:
  - `save: a descriptive answer is stored in progress without calling Gemini`:
    - after `submitStudentDescriptive`, the Gemini fetch count is 0;
    - the attempt `progressiveHint === "Evaluation in progress..."`;
    - the response has `saved: true`.
  - `save: the student's key is added to the team list once`:
    - two saves with `optKey: KEY_A`;
    - `TEAM_KEYS_A-03` in script properties contains KEY_A exactly once.
  - `review: an answer in progress for 10 minutes is never recorded as 0`:
    - with the grader not run and the attempt time set 10 min back, `reviewStudentDescriptive`
      returns `pending: true`;
    - no row has `"recorded as 0"`.
- [ ] **Step 2: Run, expect failures:** `node --test tests/ai_grading.test.js`.
- [ ] **Step 3: Implement** the changes above, plus `rememberStudentKey_` in `Mentor.js`.
- [ ] **Step 4: Update the existing tests** that assumed grading inside the save: call
  `gradePendingDescAnswers_()` before asserting marks. Run `node --test tests/*.test.js`.
  Expected: all pass.
- [ ] **Step 5: Commit** (after OK): `feat: descriptive save stores only; grading in background`.

### Task 3: Self-managing grader trigger (server + manifest)

**Files:**
- Modify: `Mentor.js` (trigger functions)
- Modify: `appsscript.json` (add scope `https://www.googleapis.com/auth/script.scriptapp`)
- Modify: `tests/gas_harness.js`. Fake `ScriptApp` trigger API:
  - `getProjectTriggers()` returns objects with `getHandlerFunction()`;
  - `newTrigger(h).timeBased().everyMinutes(n).create()` records the trigger;
  - `deleteTrigger(t)` removes it.
- Modify: `tests/security.test.js` (add `runVivaGrader` to the allowed public entry points)
- Test: `tests/ai_grading.test.js`

**Interfaces:**
- Consumes: `gradePendingDescAnswers_` (Task 1).
- Produces:
  - `ensureGraderTrigger_()`:
    - returns immediately if CacheService has `pg_grader_trigger`;
    - otherwise, under `withLock_`, creates the `runVivaGrader` trigger (every 1 minute) if no
      project trigger has that handler;
    - then sets the cache flag for 600 s.
  - `runVivaGrader()`: public trigger handler.
    - Calls `assertOwnerContext_()`, so web visitors get 403.
    - Skips the run if the cache flag `pg_grader_running` is set (TTL 330 s); otherwise sets it.
    - Calls `gradePendingDescAnswers_()`.
    - Tracks idle time in script property `GRADER_IDLE_SINCE`. After 10 minutes with
      `graded === 0 && remaining === 0`, it deletes its trigger(s) and clears
      `pg_grader_trigger`.

- [ ] **Step 1: Write the failing tests**:
  - `trigger: the first pending save installs exactly one grader trigger`:
    - two saves;
    - `ScriptApp.getProjectTriggers()` has exactly 1 trigger, with handler `runVivaGrader`.
  - `trigger: removes itself after 10 idle minutes`:
    - run `runVivaGrader` with nothing pending, fake clock +11 min, run again;
    - 0 triggers remain;
    - the next save re-creates it.
  - `trigger: web visitors cannot run the grader`:
    - with `activeUser: ""`, `runVivaGrader()` throws `/403/`.
- [ ] **Step 2: Run, expect failures:** `node --test tests/ai_grading.test.js`.
- [ ] **Step 3: Implement** `ensureGraderTrigger_`, `runVivaGrader`, the scope and the
  harness fakes.
- [ ] **Step 4: Run** `node --test tests/*.test.js`. Expected: all pass.
- [ ] **Step 5: Commit** (after OK): `feat: grader trigger starts and stops itself`.

### Task 4: Answers stored on the device + one-at-a-time send queue (browser)

**Files:**
- Modify: `rag_mentor.html`:
  - new block after `callServerWithRetry` (~L1451);
  - `selectMcqOption` (~L1313), `startMcqEvaluation` (~L1404), `goToMcq` (~L1466);
  - `onDescriptiveInput` (~L146), `startDescEvaluation` (~L1578), `descAdvance` (~L1621);
  - `quizMarksBar` (~L695), `quizDot` (~L716), `descDot` (~L859).
- Test: `tests/client_quiz.test.js` (its `loadClient(callServer)` fake; add a `storage` object to
  the fake `SafeStorage`), `tests/integrity.test.js` (circle tests)

**Interfaces:**
- Produces (all inside the `rag_mentor.html` script; `vivaQueueIdle` also on `window` for tests):
  - **Device record:** key `vivaStoreKey()` → `"pg_viva_" + allocationId`. Shape:

    ```js
    {
      v: 1,
      updatedAt: Date.now(),
      mcq: { [qid]: { sel, state } },
      desc: { [qid]: { text, draft, state, error } }
    }
    ```

    `state` is one of `"pending" | "confirmed" | "failed"`.
  - **Device record helpers:**
    - `vivaStoreRead()` → the record (empty record if storage is missing or broken);
    - `vivaStoreWrite(record)` → never throws.
  - **Queue entry point:** `enqueueVivaSave(kind, qid)`, where `kind` is `"mcq" | "desc"`. It
    marks the item `pending` in the record and starts `runVivaQueue()`.
  - **Queue worker:** `runVivaQueue()`.
    - Sends one request at a time, oldest item first:
      - MCQ → `submitStudentMcq {questionId, selectedIndex}`;
      - descriptive → `submitStudentDescriptive {questionId, studentAnswer}`.
    - **Transient errors** (`TRANSIENT_ERROR_RE`): retry after 3 s, 7 s, 15 s, then every 30 s,
      while the page is open.
    - **Other errors:** item `failed` with `error` text, not retried.
    - **On success:** item `confirmed`; the question state is updated from the response as today.
  - **Idle signal:** `vivaQueueIdle()` → Promise that resolves when no item is `pending`.
  - **Counter:** `vivaPendingCount()` → number of pending items.
- **Behaviour changes:**
  - `selectMcqOption` writes `{sel, state:"pending"}` to the record. It does not send.
  - Moving on (`goToMcq`, Submit) enqueues the latest choice. This replaces the direct
    `callServerWithRetry` in `startMcqEvaluation`.
  - `onDescriptiveInput` stores `draft`.
  - `startDescEvaluation` stores `text` and enqueues.
  - `descAdvance` moves on immediately: it no longer awaits the save or grading.
  - **Circles:** dark grey when confirmed; dashed when pending; red "!" when failed, with the
    error shown on the question.
  - **Marks bar status:** "All answers saved" / "Saving N answers…" / "Waiting for the server
    (retrying)… your answers are kept on this device. Do not close this page." (the last one
    after the first failed retry).

- [ ] **Step 1: Write the failing tests** in `tests/client_quiz.test.js`:
  - `device: an MCQ choice is on the device before any request`:
    - `selectMcqOption(0, 2)`;
    - the storage key `pg_viva_<allocationId>` holds `mcq[qid].sel === 2`;
    - 0 server calls.
  - `queue: retries a busy save until confirmed, one request at a time`:
    - the server rejects twice with "Server is busy" then succeeds;
    - after the fake timers run, the item is `confirmed`, there were 3 calls, and never 2 in
      flight at once.
  - `queue: a refused descriptive answer is failed, shown, not retried`:
    - the server rejects with "This is the same answer you gave for Question 1";
    - there is 1 call;
    - the circle shows "!" and the question shows the message.
  - `descriptive Next does not wait`:
    - with the save promise never resolving, `await descNext()` returns;
    - `descQueuePos` advanced.
  - `device storage unavailable`:
    - `SafeStorage.setItem` throws;
    - select, Next and the queue still send and confirm.
- [ ] **Step 2: Run, expect failures:** `node --test tests/client_quiz.test.js`.
- [ ] **Step 3: Implement** the block and the behaviour changes above.
- [ ] **Step 4: Update** the existing client tests that relied on immediate saves (await
  `vivaQueueIdle()` before asserting) and the circle tests in `tests/integrity.test.js`. Run
  `node --test tests/*.test.js`. Expected: all pass.
- [ ] **Step 5: Commit** (after OK): `feat: answers kept on device and sent by retrying queue`.

### Task 5: Submit waits for confirmation; review waits for grading; restore on reload (browser)

**Files:**
- Modify: `rag_mentor.html`:
  - `submitMcqQuiz` (~L1479), `submitDescriptiveQuiz` (~L1739), `loadDescReview` (~L1647),
    `finalizeDescriptiveSubmission` (~L1698), `startDescReattempt` (~L1679);
  - assessment load in `startAssessmentQuiz` (~L2078, after `RAG_STATE.currentAllocation = res`).
- Test: `tests/client_quiz.test.js`

**Interfaces:**
- Consumes: `vivaStoreRead`, `vivaStoreWrite`, `enqueueVivaSave`, `vivaQueueIdle`,
  `vivaPendingCount` (Task 4).
- Produces:
  - **Submit waits:** each of the three submits first shows "Saving N answers before
    submitting…" and awaits `vivaQueueIdle()`. The student can cancel; there's no time limit.
    MCQ Submit then sends all answers as v254 does.
  - **Review polling:** `loadDescReview()` polls `reviewStudentDescriptive` every 10 s while
    `pending: true`, with no fixed limit.
    - It shows "Checking your answers… (n of N done)" from the `questions` statuses.
    - After 3 min it adds "This is taking longer than usual; your answers are saved."
  - **Restore on load:** after the assessment loads, `restoreVivaFromDevice()`:
    - MCQ: a pending device choice that differs from the server's `lastSelected` is put back in
      `quizAnswers` and enqueued.
    - Descriptive (answering phase): a pending device `text` with server `attemptsCount === 0` is
      enqueued.
    - The current question's `draft` goes back into its textarea.
  - **Cleanup:**
    - The record is removed after both parts are submitted.
    - Records with `updatedAt` older than 7 days are removed on load.

- [ ] **Step 1: Write the failing tests**:
  - `submit waits until every answer is confirmed`:
    - 2 pending saves held by the fake server;
    - `submitMcqQuiz()` sends no `submitStudentMcqBatch` until both resolve, then exactly 1.
  - `reload restores unsent answers and sends them`:
    - pre-fill storage with a pending descriptive `text` for D2;
    - load an assessment where D2 `attemptsCount === 0`;
    - one `submitStudentDescriptive` for D2 is sent.
  - `review keeps waiting while grading is in progress`:
    - the server returns `pending: true` 4 times, then the review;
    - the review shows;
    - no error; the text "Checking your answers" was rendered.
  - `the device record is removed after both parts are submitted`.
- [ ] **Step 2: Run, expect failures:** `node --test tests/client_quiz.test.js`.
- [ ] **Step 3: Implement** the changes above.
- [ ] **Step 4: Run** `node --test tests/*.test.js`. Expected: all pass.
- [ ] **Step 5: Commit** (after OK): `feat: submit waits for saves; review waits for grading`.

### Task 6: Release to the sandbox and trial checklist

**Files:**
- Modify: `claude_sessions.md` (session log entry)

- [ ] **Step 1: Full check:**
  - run `node _gen_client_scripts.js`;
  - run `for f in *.js; do node --check "$f"; done`;
  - run `node --test tests/*.test.js`.
  - Expected: everything passes.
- [ ] **Step 2: Owner authorises the new scope.** Ask the user: open the Apps Script editor, run
  any function (e.g. `authorizeMailApp`) and accept the new "manage triggers" permission.
  *Do this before the push.* The web app runs as the owner, so requests fail until it is
  approved.
- [ ] **Step 3: Push and deploy to the sandbox only** (after the user's OK):
  - `npx clasp push --force`;
  - `npx clasp version "<desc>"`;
  - `npx clasp deploy -i AKfycbw73bDlEYE2z5yYdll6MzvQEILoSG37mUhTx4opK4AOGvNbQageWJ_2_jI3Smo5G63g -V <n>`.
  - Note: the trigger runs HEAD, which production also uses.
- [ ] **Step 4: Trial checklist for the user:**
  1. 10–20 students take one test at once, on a stage the real viva won't use.
  2. Watch the editor's Executions page (request durations, failures).
  3. Check every answer is in `StudentQuestionAttempts`.
  4. Check marks appear within minutes.
  5. Check the trigger disappears ~10 min after the last answer.
- [ ] **Step 5: Log** the release in `claude_sessions.md`. Commit (after OK).
