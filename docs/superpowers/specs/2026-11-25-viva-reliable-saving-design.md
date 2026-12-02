# AI Mentor viva: every answer saved with 60–70 students at once

Date: 2026-11-25 · Status: ready for approval (reviewed by a builder check) · Applies to v254 (production)

## 1. Intent

The next AI Mentor viva runs with **60–70 students in one session**. On the 60-student test
(2026-11-25), some students' MCQ and descriptive answers were never saved and showed as
"not attempted". v254 already makes lost answers recoverable, but the server still runs out
of capacity under that load.

**The one thing that must work: every answer a student gives is saved.** Marks may appear
later (within the hour is acceptable). Speed of feedback is secondary to not losing answers.

## 2. Why it fails today

- **30 slots.** The web app runs as the owner ("Execute as: me"). Google allows about **30
  simultaneous executions** for that account, shared by all students.
- **AI grading inside Next.** A descriptive Next grades the answer with Gemini inside the
  request (up to 25 s in v254, up to ~60 s before). A few dozen students on descriptive
  questions occupy all 30 slots, and every other request is refused ("too many simultaneous
  invocations").
- **One save at a time.** Every save takes the single script lock (`withLock_`, 30 s wait)
  and reads the whole attempts sheet while holding it. Long queues lead to "Server is busy".
- **Answers kept only in page memory.** Unsaved answers are lost on reload. A student can
  submit while answers are still unsaved (mitigated in v254 for MCQ only).

Short requests are the key: at ~1 s per request, 30 slots serve ~30 requests/s, and 70
students produce ~3–4 requests/s.

## 3. Goals, non-goals, anti-goals

**Goals**
1. **Kept on the device:** every MCQ choice and descriptive answer is stored on the student's
   device the moment it is given, and survives a reload or crash of the page.
2. **Retried until confirmed:** every stored answer is sent to the server and retried until
   the server confirms it.
3. **Submit waits for confirmation:** Submit (MCQ and descriptive) is only sent when the
   server has confirmed every answer. Until then the student sees what is still being saved.
4. **Next never waits:** Next never waits for grading; a save request takes about 1 s on the
   server.
5. **Background grading:** descriptive answers are graded in the background, and marks appear
   within minutes (well within the hour).
6. **Review flow unchanged:** the descriptive review (Correct / Partly / Incorrect →
   reattempt → final submit) works as today; the review screen waits for grading (decision
   below).

**Non-goals**
- A separate backend (Vercel + database). Considered and deferred (section 5).
- Portal-enforced start groups. Staggering is done by instruction (section 8).
- Changes to how answers are marked (rubric, AI prompt, scores), the MCQ flow rules (3
  changes, final answer counts) or what students see after submitting.

**Anti-goals** (the work fails if any of these happen, even if everything else works)
- An answer the student gave is missing on the server after the test.
- A student is told "submitted" while the server does not have all their answers.
- An ungraded answer is shown or recorded as 0 marks because grading has not finished.
- One answer is graded twice with different results, or graded twice and charged twice.

## 4. Constraints (platform)

- Apps Script: ~30 simultaneous executions for the owner account; 6 min per execution;
  time-driven triggers run at most once a minute. **Trigger runtime has a daily quota**
  (about 90 min/day for a personal Google account, about 6 h/day for Workspace; to be
  confirmed for the owner account). The owner is a personal account.
- One master spreadsheet (Sheets, no transactions); all writes go through `withLock_`.
- The browser code runs in Apps Script's sandboxed iframe; `localStorage` works there and is
  already wrapped by `SafeStorage` (it may be unavailable in some browsers; then behaviour
  falls back to today's in-memory queue).
- `clasp run` is not available, so anything the owner must authorise or run once happens in
  the Apps Script editor.
- Tests: Node (`node --test tests/*.test.js`) with the in-memory Apps Script fake
  (`tests/gas_harness.js`) and the real browser code against a fake page.

## 5. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| 1 | **Save on the device first, light server** (this design): device storage + confirmed-send queue + Submit gate; grading moved to a background trigger | A few days of work, no new systems; still bound by 30 slots and one lock, but each request is ~20× shorter | **Chosen** |
| 2 | Separate backend on Vercel with Postgres for quiz saving and grading | No 30-slot limit, real transactions; but a second system, results/transcript/override pages rewritten, weeks of work | Deferred; revisit if sessions grow well beyond 70 or run often |
| 3 | Stagger start in two groups | Halves the peak, no code | **Chosen**, combined with 1 |
| – | "Execute as user accessing" + a service account for the sheet | Moves the limit to the Sheets API (~60 requests/min per identity), keeps the single lock, requires Google sign-in and consent for every student, master key in the script | Rejected |

## 6. Design

### 6.1 Answers stored on the device

- One record per test in `SafeStorage`, key `pg_viva_<allocationId>`, holding:
  - MCQ: `{ questionId: selectedIndex }` for the latest choice of each question. Every click
    is stored on the device, but only the latest choice is sent, when the student moves on
    (as today). Sending every click would use up the 3 allowed changes (*builder's call
    after review*).
  - Descriptive: `{ questionId: { text, round } }` for the latest answer given on Next or
    Submit (round = answering or reattempt n).
  - A per-item state: `pending` (not yet confirmed) or `confirmed` (server answered OK).
- **When it is written:** on every MCQ selection and every descriptive Next / Submit,
  *before* any network call.
- **On page load / quiz reopen:** the record is restored into the quiz state. Unconfirmed
  items are queued again. Descriptive text being typed (not yet "Next") is also kept, so a
  reload does not lose a half-written answer.
- **When it is cleared:** after the final submit of that part is confirmed. Records older than
  7 days are removed on load.
- The device record is never trusted for marks; the server remains the source of truth.

### 6.2 Send queue

- One queue per student page; at most **one request in flight** per student (keeps load per
  student flat).
- Uses the existing endpoints (`submitStudentMcq`, `submitStudentDescriptive`). Both are
  already safe to repeat:
  - The same MCQ answer again is a no-op.
  - The same descriptive text again returns "saved" (v254).
- Retry on transient errors (busy / simultaneous / timeout / network) with back-off 3 s, 7 s,
  15 s, then every 30 s, **for as long as the page is open**.
- Non-transient refusals (e.g. "no attempts left", "already submitted") stop that item, mark
  it as failed and show it on the question (as today's red "!").
- **Next never waits:** it stores the answer, enqueues it, and moves on.

### 6.3 Visible state

- **Question number circles:**
  - dark grey: confirmed by the server;
  - dashed: stored on the device, not yet confirmed;
  - red "!": refused by the server.
- **Status bar:** "All answers saved", "Saving 3 answers…", or "Waiting for the server
  (retrying)… your answers are kept on this device. Do not close this page."

### 6.4 Submit gate

- **MCQ Submit:**
  1. Wait until the queue is empty and every answer is confirmed.
  2. Then send `submitStudentMcqBatch` with all answers (as v254 does).
  3. While waiting: "Saving N answers before submitting…". No time limit; the student can
     cancel and keep answering.
- **Descriptive Submit** (end of a round): the same wait, then the review.
- **Final descriptive submit:** the same wait first.

### 6.5 Descriptive save without grading

- `submitStudentDescriptive_`:
  - Keeps all current checks: assignment, length, duplicate-answer, answered-once /
    reattempt rules, max 3 attempts.
  - Stores the attempt as "Evaluation in progress..." and returns immediately. It no longer
    calls Gemini.

### 6.6 Background grading

- A time-driven trigger runs `gradePendingDescAnswers` every minute.
  - **Picks work:** it takes "in progress" descriptive attempts, oldest first.
  - **Grades in parallel:** groups of up to ~10 answers per batch using
    `UrlFetchApp.fetchAll` (the parallel path already exists in `callGeminiParallel_`), with
    the existing key failover and model failover.
  - **Stores results:** via `storeDescGrade_`. Keyword fallback + "needs faculty review" flag
    only when the AI fails (unchanged rules).
  - **Time limit:** each run stops starting new batches after ~4 min.
- **No double grading:**
  - A run claims its attempts before calling Gemini (claim marker + time, under the lock).
  - A claim older than ~6 min counts as abandoned and can be taken again.
  - Only one run at a time (script lock or cache flag); an overlapping run exits.
- **Self-managing trigger** (daily trigger-runtime quota; *builder's call after review*):
  - **Starts itself:** when a descriptive answer is saved and no grader trigger exists, the
    save installs it. A CacheService flag avoids checking `ScriptApp` on every save; creation
    happens under the lock so concurrent saves create only one trigger.
  - **Stops itself:** the trigger deletes itself after ~10 minutes with no pending answers.
  - **Why:** works on the sandbox and production alike (the sandbox bypasses the HOD switch),
    does not depend on how long the AI Mentor stays open, and spends no daily quota between
    sessions.
  - **Note:** time-driven triggers run the latest pushed code (HEAD), shared by the sandbox
    and production.
- **Keys (decision: students' saved keys):**
  - The grader has no student request, so it grades each answer with the keys of **that
    student's team**: the team key list students already save when they validate their key
    (`TEAM_KEYS_<team>` in script properties, up to 5 per team, never sent to browsers),
    then `GEMINI_API_KEY` if set (existing `geminiKeyCandidates_` order, without `optKey`).
  - So every student's key is in that list: when a descriptive answer is saved with a valid
    key (`optKey`) that is not yet in the team list, the save adds it (existing
    `saveTeamApiKey_`). This covers students whose key was only kept in their browser.
  - Keys stay in script properties: not in the spreadsheet, not readable by students.
- **Expected throughput:** 70 students × 5 descriptive answers ≈ 350 answers per session,
  spread over ~20–30 min. 10 answers in parallel at ~5–10 s per batch ≈ 60–120 answers per
  minute, far above need.

### 6.7 Review waits for grading (decision: option 1)

- **Polling:** after the descriptive Submit (and after each reattempt round), the review
  screen polls `reviewStudentDescriptive` while answers are "in progress".
- **Wait screen:** "Checking your answers… (n of 5 done)", polled every ~10 s with no fixed
  limit, and a message if it takes more than ~3 min.
- **Safety net:** the existing on-demand grading of answers stuck more than 2 min (v254) stays
  as a fallback if the trigger is late or missing.
- **No zeroing:** the old rule "in progress for 7 minutes → recorded as 0" is removed. An
  ungraded answer is never shown as 0 (anti-goal). If grading keeps failing, the answer ends
  as keyword-graded + "needs faculty review", as today.

### 6.8 Shorter work under the lock

- Save paths keep their checks but avoid repeated whole-sheet reads where the same request
  already read the data (memoised reads exist).
- Goal: save requests under ~1 s on the server. To be measured in the trial (section 9); no
  speculative restructuring beyond that.

## 7. Decisions made with the user

- Approach 1 + staggering; Vercel deferred.
- Marks may appear later (within the hour).
- Saving every answer is the priority.
- Descriptive review: **option 1**, the review screen waits for grading; reattempts stay.
- Staggering by instruction, not enforced by the portal.
- Background grading uses **students' saved keys** (their team's key list), not new server keys.
- Reattempts stay: descriptive reattempts (review → reattempt, max 3 attempts) and MCQ answer
  changes (3 per question) work as today.

## 8. Staggering procedure (no code)

- **Two groups**, split by theme so teams stay together:
  - group 1: themes 1–3;
  - group 2: themes 4–6;
  - about 33 students each (exact split from the roster).
- **Times:** group 1 starts at T, group 2 at T+10–15 min.
- **Briefing:** students are told to keep the page open until they see "All answers saved"
  and their submit confirmation.

## 9. How we know it works

- **Automated tests** (Node fakes):
  - device record written before network;
  - restore after reload;
  - queue retries until confirmed;
  - Submit blocked until all confirmed;
  - descriptive save does not call Gemini;
  - background grader grades pending answers, never twice, respects time limit;
  - review waits and never shows 0 for ungraded answers;
  - trigger installed/removed with the HOD toggle.
- **Rollout notes** (sandbox and production share one script project and spreadsheet):
  - The new trigger permission (`script.scriptapp` in appsscript.json) must be approved once
    by the owner in the editor before the version goes live; until then requests fail.
  - The trial uses a stage the real viva will not use, so trial records stay separate (*builder's
    call*).
- **Sandbox trial before the session:**
  1. 10–20 students take a test at once.
  2. Watch the Executions page: request durations, failures.
  3. Check that every answer is in `StudentQuestionAttempts`.
  4. Check that marks appear within minutes.

## 10. Left to the builder

- Exact retry timings, poll intervals, batch sizes and time limits (within the ranges above).
- How the claim marker is stored (new column vs. reuse of `progressiveHint` / `grader`).
- Exact wording of messages (plain, short; consistent with existing UI style).
- Whether the per-student queue sends one item or a small batch per request (one item is the
  default; a batch endpoint only if measurements show request count matters).
