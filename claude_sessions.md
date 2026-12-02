# Claude Sessions Log

## Current status (updated 2026-12-02)

| Item | State |
|---|---|
| Production | **v288** (`AKfycbwTnG4…EZ_o @288`) |
| Testing Sandbox | **v288** (`AKfycbw73bD…5G63g @288`) |
| Third deployment (teammate) | v284 (`AKfycbwr20f…NNQP`, "Feasibility table shows team's own text") |
| Code | GitHub `Vedant-Khot/portfolio_management_system`, branch `feature/apikeys-sheet` (not yet merged into `main`) |
| Tests | 237 / 241: `node --test tests/*.test.js` (4 known failures, see "6. Still open") |
| Workflow | pull from GitHub → code → push to GitHub → reconcile again (fetch, rebase, tests) → `clasp push` / version / deploy |
| Gemini keys | Only students' own keys, in the `ApiKeys` tab; checked with Google before every test |


## Session — 2026-11-24 · Security hardening + viva quiz rework

**Branch:** `security-hardening` (created from `master`).

**Current status (end of session):**

| Item | State |
|---|---|
| Production | **v238** (`AKfycbwTnG4…EZ_o @238`) |
| Testing Sandbox | **v242** (`AKfycbw73bD…5G63g @242`) |
| Latest commit | `27a9a70` "Simpler HOD and faculty dashboards; faculty can edit descriptive marks" |
| Tests | **53 / 53 passing**: `node --test tests/*.test.js` |
| Next step | Try v242 on the sandbox (each role), then deploy v242 to production |

---

### 1. Audit findings (start of session)

The audit found these problems:

- **Server identity:** `getCallerIdentity()` relied on `Session.getActiveUser()`, which returns an empty email for most visitors because the app runs as the deployer with access `ANYONE`. The login session never reached the server.
- **Trusted request fields:** the server trusted `payload.role`, `email`, `studentUsn` and `isSandbox`. For example, sending `{role:"HOD"}` returned every student's results with the answer keys.
- **Public admin endpoints:** the wipe endpoint, the debug dump and `getTeamApiKeys` were public. `getTeamApiKeys` returned full Gemini keys, and the wipe key `PG_RESET_VIVA_CLEAR_ALL_DATA_2026` was published in the docs.
- **Weak authorization:** `assertAuthorized` ended in `return true`, and any email containing "hod" counted as HOD.
- **Direct function calls:** `google.script.run` could call any global function not ending in `_`, which bypassed `apiDispatcher` completely.
- **Passwords:**
  - The browser checked passwords itself against `12345` / `cseai@123`.
  - The defaults kept working after a password change.
  - The one-time codes used `Math.random`, had no attempt limit, and the code was returned in the response when email failed.
- **Retakes and grading:** MCQ retakes revealed the answers, and the grading prompt was open to prompt injection.
- **Concurrency:** writes had no locking, `withLock` fell back to running unlocked, and `appendRowsBatch_` raced on `lastRow`.
- **Team IDs:** matching used substrings, so `"03"` matched both A-03 and B-03.
- **Speed:** `resolveTeamId` re-read two sheets on every call.
- **Code quality:** duplicate global functions existed, a `?usn=` URL logged anyone in, and an `onclick` handler had an injection bug.

### 2. Security fixes implemented (Phases 0–3)

**`Security.js` (new):**
- HMAC-signed session tokens (12 h, secret auto-created in `SESSION_SIGNING_SECRET`).
- Default-deny `ACTION_POLICY_`, plus `assertTeamAccess_` and `scopeTeamPayload_`.
- `scopeStudentPayload_` takes the student's identity from the session, never the request.
- Canonical account resolution (`resolveAccountIdentity_`).
- Password check where the default works only until the user sets their own.
- Login lockout (10 failures → 15 min), secure OTP, key masking, and an `assertOwnerContext_` guard for editor-only functions.

**Other changes:**
- **`Code.js` dispatcher:** caller comes from the token, every action passes the policy, the sandbox bypass only works on the sandbox deployment, the admin reset needs an HOD session or the `ADMIN_RESET_KEY` property, and the unauthenticated pass-through wrappers are removed.
- **Private functions:** 58 server functions were renamed with a trailing `_`. Only `doGet`, `include`, `loadPageHtml`, `loadClientAppBundle` and `apiDispatcher` are public, plus owner-guarded editor tools.
- **`Auth.js` / `AuthCredentials.js`:** login rewritten and the two OTP flows merged into one. Dead cache-session code removed.
- **Locking:** `withLock_` is now strict and re-entrant, and all assessment writes are locked.
- **Lookups:** `resolveTeamId_` is memoized and team-ID matching is exact. Duplicate `isSameTeamId_` and `getOrCreateTeamFolder_` definitions removed.
- **Client:**
  - The token is sent on every call.
  - A 401 logs the user out.
  - The browser-side password check is removed, and the `?usn=` URL no longer logs anyone in.
  - The `jsq()` helper fixes 41 injectable `onclick` arguments.
  - The RAG chat no longer uses team pool keys in the browser.
- **Fixed in passing:** `askMentorChat` now returns `answer`; the server fallback had never worked.
- **Docs:** `PROJECT_DOCUMENTATION.md` security and runbook sections rewritten; the published key removed.
- **Repo:**
  - `scratch/` untracked (`git rm --cached`) and added to `.gitignore`.
  - `tests/**` added to `.claspignore`.
- **Tests:** `tests/gas_harness.js` (in-memory Apps Script mock) and `tests/security.test.js`.

### 3. Quiz issues reported by user (10 items) and decisions

| # | Issue | Root cause found |
|---|---|---|
| 1, 5 | Identical questions; same answer marked right once, wrong once | Allocation reused `arr[0]` when a bucket ran short; slot `idx % 4` gave a 5th member the 1st member's set; question IDs were deterministic, and banks were regenerated and **appended with the same IDs** (the reuse check needed a `[v235]` tag), so grading used a different row than the one displayed |
| 6 | Descriptive first → all MCQs marked wrong | First descriptive answer set the allocation `status = completed`, so the MCQ screen treated the MCQs as graded |
| 7 | Blank descriptive answer showed 1 mark | Duplicate question IDs on the client: answering one slot marked the twin slot complete |
| 8 | Correct option not shown after attempting | Client set `correct = -1` on reload; the server only sent `correctIndex` when the whole allocation was complete |
| 2, 3, 4, 9, 10 | Feature requests | — |

**User decisions:**
- **Attempts:** a question is evaluated when the student clicks **Next**, with **3 attempts per question**. The student sees right/wrong plus a **hint**, never the correct option or model answer, until **Submit**.
- **Scoring:** the **best attempt** counts.
- **Descriptive:** same flow as MCQ (grade on Next, 3 attempts).
- **Submit:** button appears only on question 5 of each quiz; it locks the quiz and reveals answers and marks.
- **Existing results:** clear them and run a **fresh viva cycle**.
- **Evidence files:** keep "anyone with the link", visible to all site visitors; only team members and HOD can upload or delete.

### 4. Quiz rework implemented

**Server (`Mentor.js`):**
- **Banks:** unique IDs (`QM_…`/`QD_…`), bank ID prefix `BK2_`, the latest complete bank is reused (never re-appended), banks are sized to the team (`5 × members`), repeated or broken questions are removed, and every question has a `hint` field.
- **Allocation:** least-used questions first; never repeats within a student; teammates get disjoint sets while the bank allows.
- **Per-question endpoints:** `submitStudentMcq_` and `submitStudentDescriptive_` grade one question on Next (3 attempts max; an unchanged answer doesn't use an attempt).
- **Submit endpoints:** `submitStudentMcqBatch_` (MCQ) and the new `finalizeStudentDescriptive_` set `mcqSubmittedAt` / `descSubmittedAt`.
- **Scores:** derived from attempt rows (`computeAllocationScores_` / `recomputeAllocationScores_`).
- **Sheet schema:** new columns (`hint`, `mcqSubmittedAt`, `descSubmittedAt`) are added to existing sheets automatically.
- **Answers:** no word limit (10,000-character cap) and blank answers rejected.
- **`getAssessmentResults_`:** returns `mcqScore`, `descScore`, attempted counts and a status label, with no raw Date values. Students see answer keys only for their own submitted quiz.
- **Score overrides:** now recompute totals from the attempt rows.

**Wiring and client:**
- `Code.js` and `Security.js`: new action `finalizeStudentDescriptive`.
- `rag_mentor.html`:
  - New MCQ and descriptive screens with evaluate-on-Next, hints, attempts left, marks bar and submit only on Q5, plus results screens showing the correct option and model answer.
  - Old handlers and the dead browser-only quiz generator removed.
- **Tests:** `tests/viva.test.js`, 9 tests covering #1, #2, #5–#10.

**Test status:** `node --test tests/security.test.js tests/viva.test.js` → **23 / 23 passing**.

### 5. Continued after the interruption (same day)

- [x] **Results page (#10)** (`client_app.source.js`):
  - The table always shows total marks plus "MCQ x/5 · Desc y/5 · Attempted n/10".
  - Status is the real label (*Completed*, *MCQ submitted*, *In progress*), and the status filter uses it.
  - The audit window opens for any attempted row and shows descriptive answers (score, attempts, feedback, model answer).
- [x] Removed the stale old `selectMcqOption` / `jumpToMcq` definitions in `rag_mentor.html`; they came later in the file and would have overridden the new handlers.
- [x] **C1, session versions:**
  - Tokens carry `lid` (canonical login) and `sv` (session version). The version is stored in the new `Users.session_version` column, cached for 10 minutes.
  - A password change bumps the version, which signs out other sessions, and returns a fresh token that the client stores (`applyRefreshedSessionToken_`).
  - New HOD action `adminResetUserPassword`, with a card on the Admin page: resets to the default, signs the user out and clears the lockout.
- [x] **C2, faculty data:**
  - Live bug fixed: a guide listed as `"Ms.Pooja P Shettar"` (no space after the title, misspelled email) couldn't reach her teams. The name normalizer now handles "Ms." with no space.
  - The curated list is now `DEFAULT_FACULTY_DIRECTORY_` in `Auth.js`.
- [x] **C3, roster in Sheets:**
  - New `Roster.js` with `migrateRosterToSheets_(apply)`. It adds missing Faculty, Teams and TeamMembers rows and rewrites team faculty to the canonical `FAC-xx` IDs and emails. Dry-run first, and safe to repeat.
  - HOD action `adminMigrateRoster` with an Admin card ("Preview Changes" / "Apply"); the editor entry point is `migrateRosterToSheets(true)` (owner only).
  - Checked: the two hard-coded rosters agree (130 students, 33 teams).
- [x] Docs updated: v2 quiz flow and the admin tools.
- **Tests:** added `tests/accounts.test.js` (4 tests). **27 / 27 passing:** `node --test tests/security.test.js tests/viva.test.js tests/accounts.test.js`

- [x] **AI paths tested against a simulated Gemini** (`tests/gemini.test.js`, 4 tests): bank generation (team-sized, unique IDs, hints), AI grading (full / zero credit, fenced prompt, best attempt, lock on full marks), failover from 3.5 to 3.6 on HTTP 429, and the Gemini-down fallback (offline bank + rule-based grading). **31 / 31 passing.**

### Deployment (done in a separate session)

- **v238** was pushed and deployed to **both** the Testing Sandbox and **Production** (`@238`); verified with `clasp deployments`.
- `.claspignore` now also lists `*.md` and `.gitignore`.
- **Committed:** `9e0fdbd` "v238: Security hardening, multi-attempt viva, roster sync" on `security-hardening`.
- `clasp run` is not available (no linked GCP project / API-executable deployment → `NOT_FOUND`), so the remaining steps must be done by the owner/HOD in Google:
  - [ ] Back up the master sheet, then run `clearAllStudentAssessmentData` in the Apps Script editor
  - [ ] Rotate team Gemini keys and delete old `TEAM_KEYS_*` script properties
  - [ ] HOD → Admin → Sync Roster & Faculty to Sheets (Preview → Apply)
  - [ ] Production smoke test (student MCQ + descriptive, then faculty/HOD results)

### Performance fix (after the v238 production feedback)

**Reported in production:** question generation took about 1 min; an MCQ answer check took more than 5 s; descriptive evaluation took 13 s to 5 min.

**Causes:**
- **Spreadsheet access:** one MCQ "Next" made about 53 Sheets calls, including 9 separate spreadsheet opens.
- **Gemini:**
  - Model "thinking" was on by default, which is slow.
  - The bank was one huge request (40–50 questions).
  - Failover tried models one after another with no time limit (3 slow tiers ≈ several minutes).
- **Browser:** the student had to wait on every Next.

**Fixes:**
- **Database:** the spreadsheet is opened once per request. Each table is read once per request, and the cache is re-read at every lock boundary; inside a lock, only the 4 quiz tables are cached. The team index and schema check are cached (10 min / 6 h), and questions are cached by ID (6 h).
- **Gemini:**
  - `thinkingBudget: 0`, with an automatic retry without it if a model requires thinking.
  - Bank generated as 2 parallel requests (MCQ + descriptive) via `UrlFetchApp.fetchAll`.
  - Grading has a 25 s budget, then falls back to the rule-based grader.
  - If one bank request fails, only that part falls back to the offline catalog.
  - A "generating" marker stops the same bank being generated twice.
- **New action** `prepareQuestionBank`: the client generates all 3 persona banks in the background when the AI Mentor page opens.
- **Client:** Next moves on instantly and grading runs in the background; the result and hint appear on the question when the student returns. Submit waits for pending checks.

**Measured (Sheets calls per request):**

| Action | Before | After |
|---|---|---|
| MCQ Next | 53 | 16 |
| Descriptive Next | 61 | 29 |
| Submit MCQ | 50 | 20 |
| Reload quiz | 21 | 10 |
| Spreadsheet opens per request | up to 15 | 1 |

**Tests:** `tests/performance.test.js` (budgets, thinking flag + retry, parallel bank, per-part fallback, no double generation). **36 / 36 passing.**

**Not yet:** deployed, committed, or timed on the real Gemini API.

### Login diagnostics (student 01FE24BCI029 could not log in)

**Likely cause:** before v238 the browser accepted `12345` even after a student had set their own password, so students kept using `12345`. Since v238 the server rejects it once a password has been set. The other possible cause is the 10-failure lockout.

**Changes:**
- Failed logins are now written to `AuthAudit` as `login_failed` with a reason: `no_account`, `wrong_default_password`, `wrong_password_own_set` or `locked_out`, plus the failure count. Passwords are never logged.
- New HOD action `adminDiagnoseLogin`, with a **Check Login Status** button on the Admin "Login Help" card. It shows:
  - a verdict;
  - the roster source;
  - whether the student has set their own password;
  - whether the default password still works;
  - failed attempts and lockout state;
  - the last 10 login events.
- Test added to `tests/accounts.test.js`. **37 / 37 passing.** Not yet deployed or committed.

### v239 deployment

- Committed `66d9cc0` "v239: Faster AI Mentor and login diagnostics".
- Pushed, created **version 239** and deployed it to the **Testing Sandbox only** (`@239`). **Production stays on `@238`** until v239 has been tried in a browser.
- Sandbox and production share the same spreadsheet, script properties and cache, so the HOD can use the sandbox's Check Login Status / Reset Password on production accounts.
- [ ] Try one MCQ and one descriptive quiz on the sandbox (timing, background checks, hints, submit on Q5).
- [ ] Then deploy v239 to production: `npx clasp deploy -i AKfycbwTnG4Inh61AoUojw_o6b8OHcoWxB66u1G62PZJed099wQbm4HyK4ZVoPMg09EcEZ_o -V 239 -d "v239: Production"`

### Descriptive grading fix (one generic answer got 1 mark on 5 different questions)

**Causes:**
- The AI prompt told it to credit any "practical explanation of what their system does".
- There was no check that the answer addresses *this* question.
- Answers were never compared across questions.
- 1 of 2 concepts already gives the full mark.
- The keyword fallback credited single words of a concept's name (e.g. "page") and matched "by" inside other words.

**Fixes:**
- **AI relevance gate:** new `answersQuestion` + `relevanceReason` fields. An off-topic answer, a general project overview, or an answer written for another question gets 0 with the reason shown.
- **Reused answers:** an answer ≥80% similar to the student's answer for another question is rejected ("same answer you gave for Question N") without using an attempt.
- **Keyword fallback:**
  - must use a word from the question;
  - full marks only if every concept is covered, otherwise at most 0.5;
  - accepted terms and the full concept phrase only;
  - explaining words matched as whole words.
- **Attempts now record `grader`** (`ai` / `rule`); the schema cache key moved to v3 so the column gets added.
- **Faculty audit** shows "Graded by" and flags "⚠ Same answer as D<n>", including attempts recorded before this fix.
- New `tests/grading.test.js` (5 tests, using the real answer). **42 / 42 passing.**
- Existing marks are not changed automatically; faculty review the flagged ones and override.

### "Attempted 3 of 5" although all 5 descriptive questions were answered

"Attempted" = questions with a saved attempt on the server, so 2 answers were not saved.

**Likely cause (v239 sandbox):** background saves failed, and the failure only showed as a brief toast. The probable trigger is Apps Script's ~30 simultaneous-executions limit: the web app runs as the owner, so all students share it. The background bank warm-up (3 parallel long requests per student, waiting on each other's generation) makes that worse.

**Fixes:**
- `prepareQuestionBank_` returns immediately if the bank exists or is already being generated; the client prepares personas **one at a time**.
- Background saves **retry automatically** on transient errors (busy / simultaneous / timeout / network): 2 retries after 3 s and 7 s.
- A failed save stays **visible**: a red "!" on the question number, a "⚠ This answer was NOT saved" box on the question (the text is kept; clicking Next again retries), and "⚠ N answer(s) not saved" in the marks bar. The bar also shows "N being checked…".
- The Submit dialog lists exactly which questions are "NOT attempted / not saved", so the student can cancel and fix them.
- New `tests/client_quiz.test.js`: runs the real `rag_mentor.html` script in Node with a fake page (3 tests). **45 / 45 passing.**

**To pinpoint a specific case:** Apps Script editor → **Executions** shows failed runs with the error text (e.g. "Too many simultaneous invocations", "Server is busy"). Also check that student's audit (Assessment Results → Inspect Audit) for which questions have 0 attempts.

### v240 deployment

- **Version 240** (grading relevance gate, reused-answer block, reliable quiz saves, plus everything from v239) deployed to the **Testing Sandbox** (`@240`). **Production still on `@238`.**
- [ ] Re-test on the sandbox: descriptive quiz (reuse an answer → rejected; off-topic → 0; all 5 saved and counted), MCQ quiz, faculty audit flags.
- [ ] Then production: `npx clasp deploy -i AKfycbwTnG4Inh61AoUojw_o6b8OHcoWxB66u1G62PZJed099wQbm4HyK4ZVoPMg09EcEZ_o -V 240 -d "v240: Production"`

### MCQ: results only at the end (v241)

- New setting `MT.MCQ_SHOW_FEEDBACK = false`: after each MCQ the student only sees **"✓ Answer saved"** (blue). No right/wrong, no hint, no running MCQ marks.
- With results hidden, **the final answer counts** (best-of-3 would reward cycling through options). The 3 attempts are now "change your answer up to 3 times". A correct answer no longer locks the question, because that would reveal it.
- Nothing reveals the MCQ result before Submit: per-question responses, quiz reload, the student's results page, and descriptive responses (no `totalScore`) were all checked by tests.
- After Submit: correct options, explanations and marks shown as before. Descriptive questions unchanged (hints + best attempt).
- Tests updated / added. **46 / 46 passing.** Committed `1bda8e6`; deployed as **v241** to the Testing Sandbox (production still `@238`).

### Simpler HOD / Faculty dashboards + faculty edit of descriptive marks (v242)

- **Faculty dashboard:**
  - "Welcome, <name>" and 4 tiles: my teams, my students, viva tests completed, average viva score.
  - **Needs your attention:** stages waiting for review, plus descriptive answers flagged for checking (reused answer or keyword-graded).
  - **My teams** table: S0–S4 stage chips with a legend, viva summary, and **Portfolio** / **Results & marks** buttons.
  - A one-line hint on how to edit marks.
- **HOD dashboard** (no longer the long department/themes page):
  - 6 tiles: teams, students, guides, stages waiting for review, viva completed, average score.
  - Quick links (stage tracking, results, admin) and **Department controls** (AI Mentor / registration open-close).
  - **Faculty guides** table: teams, students and viva per guide; **Results** filters by that guide's team list.
  - **Teams by theme.**
- **Faculty access to results:** already server-scoped to the teams they guide. The client team list now uses the same matching rules as the server (e-mail / id / normalised name, no substring guesses).
- **Edit descriptive marks:** results → Inspect → "Edit mark" (0 / 0.5 / 1, reason required) for faculty and HOD.
  - The edit sets the question's mark exactly; other attempts of that question are capped, since best attempt counts.
  - Marked "✎ Mark edited by faculty".
  - Faculty can only edit marks of the teams they guide (server 403 otherwise).
- **Tests:** new `tests/client_harness.js` (loads the real client app in Node) and `tests/dashboards.test.js` (6 tests), plus a server test for edit semantics. **53 / 53 passing.**
- Bug found while building it: the guide "Results" filter used names, which are spelled differently across sources ("Ms.Jyothi" vs "Ms. Jyothi"). It now filters by the guide's team list, and guide names are displayed as "Ms. Jyothi Patil".
- Committed `27a9a70`; deployed as **v242** to the Testing Sandbox (`@242`). **Production still `@238`.**

### Versions deployed this session

| Version | Contents | Where |
|---|---|---|
| v238 | Security hardening, multi-attempt viva, roster sync | Sandbox + **Production** |
| v239 | Performance (Sheets caching, faster Gemini, background checks), login diagnostics | Sandbox |
| v240 | Grading relevance gate, reused-answer block, reliable quiz saves | Sandbox |
| v241 | MCQ results only after submit (final answer counts) | Sandbox |
| v242 | Simpler HOD / Faculty dashboards, faculty edit of descriptive marks | Sandbox |
| v243 | Portal fixes 1–7 | Sandbox |
| v244 | Round 3: HOD clean-up, light theme only, official faculty e-mails, faster transcripts | Sandbox |
| v245 | Faculty/HOD always use cseai@123; staff cannot change their password | Sandbox |
| v246 | Faculty login also checks the curated directory, so official and old addresses always work | Sandbox |
| v247 | Student password reset tool, clear e-mail error reasons, team-wide stage images, AI Mentor test integrity, dark MCQ answered pills | Sandbox + **Production** |
| v248 | Rounds 4–5: Next evaluation loader, no student feedback, persona labels, platform rename, AI-only grading with retries + review flags, busy-tolerant key check, backup-before-clear. (Created and deployed to Production outside this session with the stale label "v239: Latest portal updates…"; verified identical to the local code.) | Sandbox + **Production** |
| v249 | Identical copy of v248 (created by this session; not deployed) | none |
| v250 | Efficiency 1+2: duplicate seed file removed, overview 919 KB → 131 KB | Sandbox |
| v251 | Efficiency 3+6: single-team refresh after actions, dead register/admin code removed, logo once, no dark CSS | Sandbox |
| v252–v253 | Bundle/seed as HTML files (v252 blank page → v253 base64 fix), test-day fixes, cleanup | Sandbox |
| v254 | Cleanup 4+5 (CSS, index.html) | Sandbox + **Production** (current production) |
| v255 | Viva reliable saving (device-first queue, background grader) | Sandbox |
| v256–v257 | Full-screen proctoring; submit-dialog fix; team-grounded questions, no offline fallback | Sandbox |
| v258 | Key rotation, steadier proctoring, HOD delete test | Sandbox |
| v259 | Results list main scores only, details on Inspect | Sandbox |
| v260 | 3rd warning ends only the current quiz, descriptive Why reason, persona variety, rules popup, descriptive jump | Sandbox |
| v261 | HOD results: Download PDF (filtered table, browser Save as PDF) + Division A/B filter | Sandbox |
| v262 | HOD results: PDF with answers (one student per page) | Sandbox + **Production** (2026-11-30) |
| v263 | Mac full-screen fix (in-page dialogs, continue without full screen if re-entry fails) + question-bank archive tool | Sandbox + **Production** (2026-11-30) |

To put the latest on production (includes everything since v238):
`npx clasp deploy -i AKfycbwTnG4Inh61AoUojw_o6b8OHcoWxB66u1G62PZJed099wQbm4HyK4ZVoPMg09EcEZ_o -V <version> -d "v<version>: Production"` (production is on v254)

### Portal fixes 1–7 (2026-11-25) — deployed to the Testing Sandbox as **v243** (`@243`); production still `@238`; not committed to git yet

1. **Register Project removed from the student portal:**
   - Sidebar entry removed for Student / Team Lead and the page made unreachable.
   - "Register one in Register Project" text replaced.
   - Server: `createProject` is now HOD-only.
2. **Portfolio synchronisation between teammates.** Cause: each browser cached stages in `localStorage` (`pg_stage_fields_*`) and laid that copy over the server data on every read, and the merge never cleared fields.
   - The old cache is deleted on load.
   - The server copy is authoritative.
   - A local copy is kept only for a save that hasn't reached the server, and only while it's newer than the server copy.
   - Opening a portfolio re-fetches it.
   - Server: each save is merged onto the team's latest saved version under the lock, so a partial save never wipes a teammate's fields; a field sent as "" clears it.
3. **Faculty Guides table** moved from the HOD Department Dashboard to **Assessment Results** (HOD only), with the same columns, data and Results button.
4. **HOD Team Portfolio:**
   - No auto-opening of the last project; `APP.hodProjectId` is set only when the HOD explicitly opens a project and is never restored from a previous session.
   - Until then Team Portfolio shows a theme chooser and its sidebar subsections stay collapsed.
5. **HOD AI Mentor:**
   - Unavailable until a project is opened (sidebar shows "open a project from Themes first").
   - Always uses the selected project; mentor state is reset when the project changes.
6. **Stage Tracking header:** already had exactly Sync Live Sheets + Back to Dashboard in every version; verified by a test.
   - Also fixed a pre-existing crash there: the page's fallback called `getProjects()`, which isn't visible from that part of the file.
7. **Descriptive quiz, backend + frontend:**
   - **Answering:** each question is answered once, on Next, and graded immediately. The response is "saved" only; a second answer is refused (no going back).
   - **Submit:** `reviewStudentDescriptive` returns Correct / Partly correct / Incorrect / Not attempted only (no marks, feedback or model answers). Only questions that aren't fully correct, with attempts left (max 3), can be reattempted.
   - **Final submit:** `finalizeStudentDescriptive` grades nothing (no duplicate evaluation) and is idempotent; marks, model answers and feedback are released only then. Answers stuck "in progress" for more than 7 minutes are recorded as 0 and can be reattempted.
   - **UI:** forward-only, dark grey dots = answered and light grey = not answered (no correctness colours), no saved answers shown for other questions. A review screen offers reattempting the selected questions or Submit & view results; the results page shows marks, feedback and model answers.
   - **Data:** new allocation column `descReviewedAt`; schema cache key v4. Students' results page hides descriptive marks until the final submit.
- **Bug caught by the new tests:** helpers defined in one scope of `client_app.source.js` weren't visible in others (`isHodRole_`, `getProjects`); they're now exposed on `window`.
- **Tests:** new `tests/descriptive_flow.test.js` (8) and `tests/portal_fixes.test.js` (10); `client_harness.js` now supports stored data and server replies; older tests updated. **73 / 73 passing.**

### Round 3 (2026-11-25): HOD portal clean-up, light theme only, official faculty e-mails, faster transcripts. Deployed to the Testing Sandbox as **v244** (`@244`); production still `@238`; not committed.

1. **HOD Quick Links:** the "Admin: roster, passwords, database" button is removed.
2. **Admin & Roster** is removed from the HOD sidebar, the static pre-render and `ROLE_PAGES.HOD`.
   - No data or auth code was removed.
   - The Admin page tools (password reset, login check, roster sync) are now unreachable from the UI.
3. **HOD summary cards:** only Teams, Students and Faculty guides remain, in a 3-column grid. Stages waiting, Viva tests completed and Average viva score are gone.
4. **Stage Tracking:** the Overall Progress column is removed (the empty-state colspan is now 8).
5. **Sidebar:** the KLE branding footer is removed and the profile sits at the bottom. The splash screen and top logo are unchanged.
6. **Header:** the name/role pill beside Sign Out is removed. The sandbox pill and Sign Out remain.
7. **Light theme only:**
   - All theme toggles are removed.
   - `applyTheme` and `toggleTheme` always apply light.
   - A saved `pg_theme` is deleted, both in the early script in `index.html` and in the client.
8. **Faculty e-mails** now use the department's official addresses:
   - `DEFAULT_FACULTY_DIRECTORY_` has `email` = the official address and `legacy_emails` = the old ones. The seed data (Department.js, CohortSeed.js) and the client copy were updated too.
   - **Login:** the old addresses are still accepted. `facultyKnownEmails_` is used in `resolveAccountIdentity_` and in team matching. `findUserRowByLogin_` falls back to the legacy addresses, so an account not yet migrated keeps its password, and old sessions stay valid.
   - `syncUsersFromRoster_` no longer creates a duplicate account for the official address. The roster migration no longer adds a duplicate Faculty row.
   - **Migration of the live sheet (Roster.js):** the owner runs `standardizeFacultyEmails(false)` (preview) and then `standardizeFacultyEmails(true)` in the Apps Script editor.
     - It updates Faculty.email, Teams.faculty_email and the faculty Users.login_id.
     - Passwords and hashes are untouched. Conflicts are reported and skipped. It is idempotent.
   - **Not added:** narayan_dg (probably the HOD), uday_kulkarni, aishwarya.netagal, megha.javoor and veena.hunasimarad have no matching faculty record.
9. **HOD Assessment Results:** the captions/subtitles and the Status column are hidden for the HOD (UI only). The faculty view is unchanged.
10. **View Transcript:**
    - **Cause of the delay:** `getSessionDetail_` read the whole QuestionBanks and attempts sheets on every click. It now uses cached question lookups (`getBankQuestions_`) and the memoized attempts read. The client also caches each transcript while the history modal is open.
    - **Button:** spinner, "Loading Transcript...", and only the clicked button is disabled. Repeated clicks are ignored. On error the button is restored, an inline message is shown and Retry is offered.
    - **Also fixed (beyond the ask):** students can now open only their own transcripts (403 otherwise). Results of a quiz not yet submitted stay hidden in the transcript and history ("Result after submit"). Dates are returned as ISO strings.
- **Extra 1:** when the HOD leaves Team Portfolio or AI Mentor for another tab, the selected project is cleared, so Team Portfolio shows the Themes chooser again.
- **Extra 2:** Teams by theme is now a 3×2 grid with equal-height cards.
- **Tests:** new `tests/round3.test.js` (13). The dashboards and security tests were updated. **86 / 86 passing.**

### Staff password (v245, Testing Sandbox `@245`; not committed)

- Every Faculty and HOD account always uses **cseai@123**, including old faculty addresses. `isStaffAccount_` in `verifyAccountPassword_` ignores any stored own password.
- Staff cannot change it: `sendOtpForAccount_` and `changeUserPassword_` refuse, and the login screen hides "Change Password?" on the Faculty and HOD tabs. Students are unchanged.
- `resetStaffPasswordsToDefault(false|true)` (owner, editor) also exists, to clear the stored flags; it is optional now.
- Tests: 87 / 87.
- **v246 fix:** amitk@ was refused on the sandbox. When the Faculty sheet has rows, login checked only the sheet, so a row with an unrecognised id, name or e-mail (or a missing row) blocked the official address. `resolveAccountIdentity_` now falls back to `DEFAULT_FACULTY_DIRECTORY_` (`facultySheetRowFor_`, `facultyAccount_`). Tests: 88 / 88.

### v247: Sandbox **and Production** (`@247`); not committed

- **Student passwords:** run `resetStudentPasswordsToDefault(false)` then `(true)` as the owner in the editor. It sets must_change_password=TRUE for Student/Team Lead rows, so **12345** works again. Hashes are kept and each reset is audited. (Replaces the staff reset; staff always use cseai@123.)
- **Change Password e-mail error:**
  - The real MailApp error is now logged to AuthAudit (`otp_mail_failed`). The quota is checked first.
  - The student sees the cause: not authorized, daily limit, or bad address.
  - The likely fix is for the owner to run `authorizeMailApp` in the editor.
- **Teammates not seeing images:**
  - **Cause:** a teammate's stale page auto-saved an empty or older image value over the new upload. The Documents backfill also picked the oldest upload.
  - **Fix:** `teamImageUploads_`, `applyLatestImages_` and `imageValueIsStale_` in Portfolio.js. On save, an empty or older upload never replaces a newer one. On load, every image field shows the team's newest upload, which repairs already-affected teams. Pasted external links are kept.
- **AI Mentor integrity:**
  - Copy, cut, paste, right-click, drag/drop and Ctrl/Cmd+C/V/X are blocked while an MCQ, descriptive or review screen is in progress (students only).
  - Leaving the tab (visibilitychange) is reported to `reportVivaTabSwitch`. The server counts per allocation (new columns `tabSwitches`, `proctorRemarks`; schema key v5).
  - Warnings are shown at 1 and 2. On the 3rd switch the server submits both parts (unanswered = 0) and stores the remark "Test ended automatically...".
  - The Results page shows the remark to faculty/HOD. The rules banner shows "Tab switches: n / 3".
- **MCQ pills:** answered or selected questions are now dark grey (#475569) like the descriptive dots.
- Tests: new `tests/integrity.test.js` (8). **98 / 98 passing.**

### Round 4 (2026-11-25): not deployed, not committed

1. **Descriptive evaluation on Next:**
   - The server already grades each answer inside `submitStudentDescriptive`. Attempts are counted in StudentQuestionAttempts and capped at `MT.MAX_DESC_ATTEMPTS = 3` (the initial answer + 2 reattempts), so a refresh cannot bypass the limit.
   - The client now **waits** for that evaluation:
     - `descAdvance` is async with a `descAdvancing` guard, so repeated clicks are ignored and only one request is sent.
     - A spinner shows "Evaluating your answer…", and Next/Submit and the textarea are disabled.
     - On failure the student stays on the question, sees the error, and can retry.
     - Submit on the last question evaluates it first and stops if that failed.
   - Best attempt still counts (unchanged).
2. **No AI feedback for students:**
   - Removed the "Feedback:" block from the descriptive results screen and "Strengths" from the transcript.
   - The server no longer sends `progressiveHint` to students (`latestHint`, finalize `hint`, transcript `strengths`, results `hint` = faculty/HOD only).
   - On the Results page the "Evaluation" note is shown only to faculty/HOD. Scores, marks and model answers are unchanged.
3. **Persona labels:**
   - Theme-Based Expertise → **Knowledge** (Mentor.js PERSONAS and getMentorPersonas_, rag_mentor.html).
   - Persona Focus → **Persona Type** (results table header).
   - The AI prompt and the offline sourceRef keep the original wording via `promptName`, so persona behaviour is unchanged.
4. **Platform name "CSE(AI) Mini Project Portfolio Management":**
   - Applied to the browser tab title (Code.js setTitle; the sandbox title keeps "Testing Sandbox", which is used for sandbox detection), the index.html `<title>`, the splash (17px, balanced wrap), the loading text, the header (ellipsis on narrow screens; `.topbar-left` can shrink), the login card, the register text, the legacy dashboard hero and the OTP e-mail.
- Tests: `tests/round4.test.js` (3) and a new Next-evaluation test in client_quiz; tests expecting student feedback updated. **102 / 102 passing.**

### AI-only grading + API keys accepted when Gemini is busy (2026-11-25): not deployed, not committed

- **Case:** answer D10 (10,000-slot buffers / 500 ms window / ≤1 ms clock sync) got 0 with "Graded by: keyword fallback".
  - The AI never ran: only ONE key was tried (student key → server key → team key, the first found).
  - The keyword matcher cannot recognise paraphrases; word overlap with the model answer was only 20%.
- **Grading now AI-first** (Mentor.js):
  - `gradeWithAiRetries_` makes up to `MT_AI_GRADING_TRIES_ = 3` tries, each with the next key from `geminiKeyCandidates_` (student key, `GEMINI_API_KEY`, every team key) and a short back-off. Each try also fails over across the 3 models, with a 20 s deadline per try.
  - Only after 3 failed tries is the keyword fallback used. The answer is then flagged: `progressiveHint` starts "⚠ Needs faculty review: graded by keyword fallback, not AI (AI unavailable after 3 tries: HTTP 503, …)".
  - `needsReview` is shown on the Results page (orange notice, and a row flag "Needs faculty review") and to the student after the final submit ("This mark will be reviewed by your faculty"). AI feedback is still never shown to students.
  - New action `regradeDescriptiveAttempt` (staff, team-scoped) behind a "Re-grade with AI ↻" button. If the AI is still down nothing changes. A manual mark edit also clears the flag.
- **API keys** (rag_mentor.html): `checkGeminiKeyStatus` uses `GET v1beta/models?pageSize=1`, which uses no generation quota, and retries once.
  - Only 400 API_KEY_INVALID / 401 / 403 reject a key.
  - 429, 5xx, timeouts and network errors accept it with the note "Gemini is busy right now". Both the settings panel and the Start Quiz dialog use it.
  - Before: the quiz dialog rejected valid keys whenever Gemini returned 429/503.
- Tests: new `tests/ai_grading.test.js` (7). **109 / 109 passing.**

### v248 deployment check (2026-11-25)

- The user asked NOT to clear any AI Mentor tests; nothing was cleared.
- `clasp deployments`: Sandbox `@248`, Production `@248`. Version 248 was pulled to a scratch folder: all 22 files are identical to the local code.

### Efficiency 1 + 2 (2026-11-25): not deployed, not committed

1. **Deleted `CohortSeed.js`** (610 KB). It was an exact copy of `SEED_DATA_PROJECTS` in Department.js (all 33 projects compared) and was never reached, because its function returned the Department.js copy first. `getCohortSeedProjects_` moved to Department.js. Server script code loaded on every call: about 2.1 MB → about 1.5 MB (the client chunks are still included).
2. **Overview response 919 KB → 131 KB:**
   - `getDepartmentOverview_` sent the team list twice (`teams` + `projects`); now only `projects`.
   - New `lightProjects_` keeps only stage_number/status/score per stage, also for `getCohortSeedProjects`.
   - The full stage contents arrive with `getTeamPortfolio` when a portfolio is opened, and `mergeServerPortfolioIntoProject` already replaced them anyway.
   - The AI Mentor now loads the team's portfolio before its deliverables check (`startAssessmentQuiz`).
   - The client fallback Stage Tracking (used only if the server tracking call fails) now evaluates real saved data instead of seed sample content.
- Tests: 2 new in round4.test.js. **112 / 112 passing.**
- **Next candidates:** 3 refresh only the saved team after a save (`refreshAll(true)`, 18 call sites); 4 move the 480 KB client chunks out of server .gs files (needs a sandbox trial); 5 move the 608 KB seed out of server code; 6 embed the logo once (-68 KB), dead dark-theme CSS and admin/register code.

### Efficiency 3 + 6 (2026-11-25): not deployed, not committed

- **3:** new `refreshProject_(pid)` reloads only that team's portfolio (`getTeamPortfolio`). It is used after saving or withdrawing a stage, faculty review, evidence upload, adding a link, removing evidence and document import (7 places that used to reload the whole department). Admin/setup actions and discussion posts still use `refreshAll`.
- **6:**
  - Deleted about 560 lines (31 KB) of unreachable client code: the register modal + login register view + "Register here"/"Create Account", the Register and Admin pages with their handlers (roster import, add student/faculty, settings: their server actions never existed), `downloadPortfolioJson`, and the `pendingRosterImport` state. The server admin actions stay (editor/HOD use).
  - index.html: the KLE logo is embedded once (-68 KB); the sidebar image copies its src from the splash logo.
  - styles.html: 100 dark-theme rules removed (-16 KB). Verified: 0 light rules lost, all 139 comments kept, braces balanced.
- Tests: 2 new in round4.test.js. **114 / 114 passing.**

### Efficiency 4 + 5 (2026-11-25): done locally; NOT deployed (deploy was blocked by the permission check)

- **4:** the browser code is now in `client_bundle.html` (`<script>`-wrapped, built by `node _gen_client_scripts.js`). `loadClientAppBundle` reads it with `HtmlService.createHtmlOutputFromFile("client_bundle").getContent()`. Deleted `ClientScript_p1–p5.js` (480 KB of server code).
- **5:** the seed is now in `seed_data.html` (JSON in `<script type="application/json">`). `getPreseededProjects_` parses it on first use per request (`SEED_PROJECTS_MEMO_`). `SEED_DATA_PROJECTS` was removed from Department.js (608 KB of server code). The content is unchanged.
- Server code loaded per request: **~2.1 MB → 427 KB**.
- Tests: the harness has an `HtmlService` fake that reads project files. A new test checks that the bundle matches the source (guards against forgetting to regenerate), that the bundle and seed load, and that server code is under 500 KB. **115 / 115 passing.**
- **Sandbox trial needed:** confirm the page loads (bundle) and the department list appears (seed). If HtmlService rejects either file, the app shows a blank page; roll back with `npx clasp deploy -i <sandbox id> -V 251`.
- **Open question:** the server Stage Tracking still falls back to the seed's sample stage fields for teams with no saved stage (Dashboard.js around L449), so sample content counts as deliverables.

### 60-student test (2026-11-25, 1:30–3 pm): some MCQ/descriptive answers not saved: diagnosis and fixes (pushed, NOT deployed: 200-version limit)

**Cause:** load plus failure handling. Logs and data were not readable from here: no GCP project for `clasp logs`, and the production URL requires Google sign-in.
- **Capacity:**
  - All requests run as the owner: about 30 run at once. AI grading kept requests open for up to about 60 s (3 tries x 20 s), which filled the slots.
  - Every save waits for one global LockService script lock, and the work done while holding it reads the whole attempts sheet and does 2 writes per MCQ. With 60 students the lock wait passed 30 s, giving "Server is busy" or "too many simultaneous invocations" for some requests.
- **Client handling:**
  - (a) v247 turned an MCQ circle dark grey on selection even if the save failed.
  - (b) MCQ Submit sent `answers: {}`, so selections never saved were dropped (shown as not attempted).
  - (c) A failed MCQ save cleared the selection.
  - (d) A descriptive answer is reserved, then graded, then the mark is stored under a second lock. A busy second lock left it "Evaluation in progress..." and the client got an error; the retry was refused ("already answered"), and after 7 min it was recorded as 0.
  - (e) The review returned no answer text, so the reattempt box was empty.

**Fixes (119 / 119 tests):**
1. MCQ Submit sends every selected answer (`submitStudentMcqBatch` records the missing ones under one lock). A failed save keeps the selection. A repeated submit returns the same results (idempotent), and the client uses `callServerWithRetry`.
2. Circles: dark grey only when saved; dashed for selected-but-not-saved or in flight; red "!" for a failed save. Tooltips added.
3. Descriptive:
   - A retry with the same text returns "saved".
   - `storeDescGrade_` waits up to 45 s for the lock and retries once.
   - `regradeUnfinishedDescAnswers_` grades answers still "in progress" after 2 min, at review/final submit, outside the lock, instead of recording 0.
4. `buildDescReview_` returns `lastAnswer`; the client fills the reattempt box with it.
5. AI grading has a 25 s total budget (12 s per try). MCQ saves no longer rewrite the allocation scores (recomputed at submit).
6. `attemptNeedsReview_` also flags "Evaluation in progress..." and "Evaluation did not complete..." answers, so faculty get "Re-grade with AI" for the answers affected today.

**To deploy:** delete old versions in the Apps Script editor (Project History), then `npx clasp version` + deploy to the sandbox. The owner can try HEAD now at `https://script.google.com/macros/s/AKfycbxY37RQ4RJq85_SR8iN7sMl5A8i4eP2eLFq1WGipNw/dev`. This includes efficiency steps 4+5 (code and seed moved to client_bundle.html / seed_data.html), which still need their first real run.

### Login fields cleared after 1–2 s (2026-11-25): fixed locally, not deployed

- **Cause:** for a signed-out user, `renderApp()` redraws the login screen (innerHTML) 2–3 times while the app loads: on bundle injection, after `ensureCohortSeedLoaded` in `bootApplication`, and in the `refreshAll` finally. Each redraw wiped the typed ID/password and any browser autofill.
- **Fix:** `renderLoginScreen` redraws only when the role or error message changes (`dataset.renderedFor` signature) and keeps the typed ID on an error redraw. `showAuthenticatedShell_(true)` empties the hidden form, so no ID or password stays in the page after login.
- Test in round4.test.js. **120 / 120 passing.**

### Cleanup step 1: server (2026-11-25): done locally, not deployed (version limit)

- **Offline question catalog** moved out of Mentor.js into `offline_catalog.html` (JSON with `{{title}}` / `{{theme}}` placeholders, 78 KB). `buildOfflineQuestionCatalog_` reads it only when Gemini cannot generate a bank. The old and new output were compared and are identical, including quotes, backslashes, Unicode and empty values. Mentor.js: 231 → 134 KB.
- **Removed 13 server actions no browser code calls**, with their dispatcher cases and ACTION_POLICY_ entries: getDepartmentTeams, getMentorData, createTestSession, getSessionState, submitMcqAnswer, submitDescriptiveAnswer, retryEvaluation, getFacultyMentorOverview, getGeminiConnectionStatus, connectExistingSheet, getDepartmentFeatureFlags, adminSaveDepartmentSettings, getPageHtml.
- **Removed 27 dead functions:** the old v1 quiz stubs, getFullTeamPortfolioPayload_, getStageDocs_, ensureMentorTables_, getTeamQuizzes_, getTeamVivaQuestions_, getMentorPersonas_, the old Dashboard.js builders (student/faculty/HOD + buildTeamProgressCard_), batchAppendRow_, connectAndPrepareMasterSpreadsheet_, getDepartmentTeams_, and the old login helpers (roleMatchesTab_, normalizeLoginId_, effectiveRoleFromUser_, landingPageForRole_, getUserCollegeEmail_, ensureAuthDefaults_). Each was checked to have no reference anywhere before deletion.
- **Deleted UpdateUSNs.js** (one-time USN migration, already run, per the user).
- Server code loaded per request: **427 → 312 KB** (from ~2.1 MB at the start of the efficiency work). **120 / 120 tests.**
- **Faculty review page:** `renderFacultyPage` / `submitReview` → `submitFacultyReview` is the only Approve / Request-revision UI, but no role can open it (not in ROLE_PAGES). The user asked for an explanation before re-linking.

### Cleanup step 2 + faculty review page removed (2026-11-25): done locally, not deployed

- **Faculty review page removed (user decision):** `renderFacultyPage`, `submitReview`, the `review` route, the server action `submitFacultyReview` + `submitFacultyReview_` and its policy entry. Existing Reviews rows are still read and shown (feedback on stages).
- **Unreachable pages removed:** student-dashboard, department, allocation, evidence, discussion (and their routes; the `overview` route too, while `renderOverviewPage` stays as the fallback of `renderExternalHtmlPage`).
- **Browser data copies removed:** `THEME_WISE_PROJECTS_MAP` and `COHORT_STUDENTS_COMPACT` (the server copy in Auth.js stays).
- **Uncalled functions removed:** 3 passes until none were left (only `toggleTheme`, a no-op used by tests). Includes the evidence/discussion/doc-import handlers that only the removed pages used, plus `withdrawStageSubmission`, `assignTeamGuide`, `runOneClickSetup` and `openTeamDriveFolder`.
- **Verification:** the definitions before and after were compared; only the intended top-level names are gone.
- client_app.source.js: **427 KB → 342 KB, 8.0k → 6.2k lines**. **120 / 120 tests.**
- **Left for later:** step 3 (rag_mentor.html dead functions, about 220 lines), step 4 (unused CSS), step 5 (index.html pre-load stubs).

### v252 deployed to the Testing Sandbox (2026-11-25)

- The user deleted versions 52–91 (158 left). Version **252** = test-day fixes + login fix + efficiency 4/5 (client_bundle.html, seed_data.html) + cleanup 1/2 (offline_catalog.html, dead code, review page removed). Sandbox `@252`; Production still `@248`. 120 / 120 tests.
- **First real run of the HTML-file loading (bundle, seed, offline catalog):** check that the page loads, the team list shows, and a quiz starts.

### v252 blank screen → rolled back to v251; fix ready (not pushed)

- **Symptom on the sandbox:** blank page, `SyntaxError: Unexpected end of input` while appending the bundle. HtmlService returned `client_bundle.html` (raw JS wrapped in `<script>`) truncated, probably because it interprets HTML-like text inside it. The sandbox was redeployed to **@251**.
- **Fix:**
  - client_bundle.html, seed_data.html and offline_catalog.html are stored as `<length>:<base64>`, built by `node _gen_client_scripts.js`.
  - The readable sources are `client_app.source.js`, `seed_data.source.json` and `offline_catalog.source.json` (added to .claspignore).
  - `readEncodedFile_` in Code.js decodes the file and checks the length: a damaged copy gives an error instead of a broken page.
  - index.html now shows "The app could not load…" with the reason instead of a blank page, including when appending the script throws.
- Tests updated (bundle format, truncation is detected). **120 / 120.**
- **Deployed:** version 253 → Testing Sandbox `@253` (Production still `@248`). To roll back: `npx clasp deploy -i <sandbox id> -V 251`.

### Cleanup step 3: rag_mentor.html (2026-11-25): done locally, not deployed

- v253 confirmed working on the sandbox by the user.
- **Removed 11 unused definitions (about 220 lines):**
  - the browser-side Gemini callers: `executeGeminiWithFallback`, `callGeminiWithCascade`, `GEMINI_MODELS_CASCADE` and the old cascade comments, unused since the key check uses `checkGeminiKeyStatus`;
  - `scoreChunksBM25`, `renderReviewWorkPanel`, `promptScoreOverride`, `proceedToDescriptiveStage`, `finalizeDescriptiveReport`, `finalizeAssessmentReport`, `openAiSettingsModal`, `setSidebarTab`.
  - Kept: `descPrev` / `jumpToDesc` (deliberate no-ops: no going back in the descriptive quiz; a test checks them).
- Definitions before/after compared: only those 11 are gone. rag_mentor.html: 139 → 131 KB. **120 / 120.**

### Cleanup steps 4 + 5 → v254 on the Testing Sandbox (2026-11-25)

- **4, CSS:**
  - A selector is removed when it needs a class whose name appears nowhere in any server or client file. Classes under `:not()` are ignored, and prefixes the code completes at runtime (`x-${…}`, `"x-" + y`) are kept.
  - 967 → 565 rules: 537 unchanged, 27 selector lists trimmed. Brace balance checked. styles.html 177 → 120 KB.
- **5, index.html:**
  - Removed the department-page helpers (`filterDeptRows`, `selectThemeFilter`, `applyDeptSearch`, `applyDeptStageFilter`), the duplicate `toggleTheme` stub, the `navigateToPage` alias, and `exportDepartmentCsv` (no button calls it; removed from the client too).
  - Kept the pre-load stubs for switchPage / openTeamPortfolio / openMentorSplit / refreshAll and the onclick runner (needed for the Apps Script page-security rules).
  - Click debug logging is now off by default (`?debug=1` or the `pg_debug_clicks` setting turns it on).
- **v254 deployed to the sandbox** (`@254`); Production still `@248`. 120 / 120 tests.

### v254 deployed to Production (2026-11-25)

- After the user confirmed the sandbox: **Production `@254`**, Sandbox `@254`. Roll back with `npx clasp deploy -i AKfycbwTnG4Inh61AoUojw_o6b8OHcoWxB66u1G62PZJed099wQbm4HyK4ZVoPMg09EcEZ_o -V 248`.
- Not committed to git yet (rounds 2–5, test-day fixes, efficiency and cleanup).

### Viva reliable saving → v255 on the Testing Sandbox (2026-11-26)

- **Design and plan:** `docs/superpowers/specs/2026-11-25-viva-reliable-saving-design.md`, `docs/superpowers/plans/2026-11-25-viva-reliable-saving.md`. Built task by task with a review after each, plus a final whole-branch review and fix wave. 172 / 172 tests. Commits 45f9d05 (v254 baseline) → d1d16d2.
- **Browser:**
  - Answers are stored on the device first (`pg_viva_<allocationId>`).
  - A one-at-a-time queue retries until confirmed; only server refusals stop it.
  - Next never waits. Submit waits for all saves (with cancel, tied to its test).
  - The review polls while grading, also on reopen.
  - Unsent answers are restored after a reload.
- **Server:**
  - The descriptive save only stores the answer; the student key is added to the team list.
  - Background grader `gradePendingDescAnswers_`: batches of 10, claims with a 7-min TTL, team keys rotated, one lock per batch store.
  - Self-managing trigger `runVivaGrader` (removes itself after 10 idle minutes).
  - No 7-minute zeroing.
- **Owner action done:** project access removed and all scopes re-granted (the email scope had never been granted, which caused the earlier "Could not send the verification email"). The daily MailApp quota is 1500, so this is a Workspace account.
- **Sandbox `@255`; Production still `@254`.**
- **Next:**
  - 10–20 student trial on the sandbox (unused stage); watch Executions.
  - Fix the image-upload team matching (`Database.js:746`) as a separate change.

### Full-screen proctoring → v256, submit fix → v257 (2026-11-28)

- **Why:** students copied answers using split screen.
- **Design and plan:** `docs/superpowers/specs/2026-11-28-viva-fullscreen-proctoring-design.md`, `docs/superpowers/plans/2026-11-28-viva-fullscreen-proctoring.md`. Built inline (the user asked: no subagents).
- **Browser (rag_mentor.html):**
  - Start requests full screen.
  - `checkProctor` runs every 1 s and on window events. A warning is counted for: tab hidden, left full screen, split screen (window < 85% of the screen width or < 75% of the height; the height check is skipped while typing), or focus lost for 2 checks.
  - One leave = one warning: an "away" episode lasts until the student is fully back.
  - While away, the questions are hidden behind "⚠ Warning N of 3" with a Return to full screen button. The old warning alert is removed.
  - The 3rd warning ends the test (server counter, unchanged).
  - Full screen is exited when the test ends.
- **Server:** action `reportVivaNoFullscreen` stores the remark "No full screen (device)", which is kept through later warnings. Faculty label: "⚠ Warnings: N" / "⛔ Test ended: left the test window".
- **v257 fix (`06a77f5`):** Chrome closes full screen for the page's own confirm/alert. Students got a warning when submitting at question 5. Our own dialogs no longer count ("Full screen was closed. This is not a warning"), and nothing counts while a submit is in progress.
- **Not yet verified in a real browser:** whether Google's frame allows full screen. If it doesn't, everyone shows "No full screen (device)" and the other warnings still work.

### Questions too high-level / not about the team's project → v257 (2026-11-28)

- **Finding** (from `ProjectGate_Master_Database (1).xlsx`): 72% of bank rows and 67% of the questions handed out came from the **offline catalog**. These are generic production-systems questions with only the title swapped in (e.g. "heartbeat monitoring…", labelled simple). They were used silently whenever AI generation failed, and saved permanently.
- **Fix (`ae504f2`):**
  - **No fallback:** an AI failure saves nothing; the student sees "questions are still being prepared… try again in a minute".
  - **Old banks ignored:** banks saved from the old catalog are skipped by `loadLatestBank_` (`isOfflineCatalogRow_`, by sourceRef), so they regenerate from the team's documents. They are not deleted, so old results still show their questions.
  - **Prompt:** 5th-semester CSE(AI) level; only words from the deliverables plus DSA/DAA/OS/DBMS/CN/theme course; plain meaning in brackets; under 30 words; difficulty defined; wrong options clearly wrong.
  - **Jargon filter:** `MT_JARGON_` drops a question using a term the team never wrote.
  - **Catalog:** removed from the app; kept only as the test fixture `tests/fixtures/question_catalog.json`, which `gas_harness.js` uses as a stand-in for the AI.
  - **Owner editor tool:** `prepareAllQuestionBanks`. Set Script Property `VIVA_PREP_STAGE`, run it, and rerun until `remaining` is 0. It logs teams with no deliverables and any failures.
- **Key rotation (`6bad75e`, `ee140e2`), NOT deployed:** bank generation tries every key in turn: the student's key, the team pool, `GEMINI_API_KEY`, then other teams' `TEAM_KEYS_*` (last resort, with a start point that varies per team). A part that already succeeded is kept, and no new key is started after 3 min. Grading still uses only its own team's keys.

**Status:** Sandbox **@257**, Production **@254**. Commits `ee140e2` and earlier on `security-hardening` (not pushed to GitHub). **186 / 186 tests.** Next: deploy v258 (key rotation) when the user asks; run `prepareAllQuestionBanks` before the next viva; pilot 2–3 students first. The sandbox and production share the sheet, so sandbox tests are real attempts.
- **Still pending:** image-upload team matching (`Database.js:746`, use `getLatestSubmissionRowsForTeam_`); an optional HOD "Prepare banks" button.

### v258 + v259 on the Testing Sandbox (2026-11-28/29)

- **v258** (key rotation, steadier proctoring, HOD delete test):
  - Key rotation for bank generation (`6bad75e`, `ee140e2`, above).
  - **Proctoring after the 55-student test (`7ae9ecd`):**
    - Linux/Mac (Safari, Chrome/Opera) reported a slow submit and full screen not closing properly. Number keys, Enter or Shift were treated as leaving full screen.
    - Fixed so far:
      - "Lasting" reasons (left full screen, split screen, focus lost) count only after 2 checks in a row.
      - There is no split-screen check while in full screen.
      - The height check is skipped while typing.
      - The reason is recorded with each warning.
    - The exact cause on Linux/Mac is unconfirmed. Still waiting for the students' browser, version, screen text and the step where it happened.
  - **HOD deletes one student's viva test (`1e81e0d`, `e41431b`):**
    - Results → Delete test (HOD only, with a confirm).
    - Server: `adminDeleteVivaTest` → `deleteVivaTest_`. Under the lock it removes that allocation's overrides, attempts and allocation rows.
    - Each removed row is copied first to the new `DeletedVivaTests` sheet (deletedAt, deletedBy, allocationId, studentUsn, table, rowJson).
    - The student can then take the test again. Other students' results are untouched (tested).
- **v259** (HOD results were empty: "No Assessment Records Found", while students saw theirs):
  - The full HOD list was about 3 MB, and `google.script.run` returned nothing.
  - **First fix (`3b55362`):** the list was cut to light question fields (0.8 MB).
  - **Then (`99e55d6`):** the list carries only the main scores plus `needsReview`, `flaggedCount` and `hasAudit`, about 255 KB.
  - Inspect / Edit mark / Re-grade load the one test in full (`getAssessmentResults` with `allocationId`).
  - An empty server reply now shows as an error with Refresh, not as "no records".
  - The user still has to confirm on the sandbox that the HOD list shows.

### v260 on the Testing Sandbox (2026-11-30; production @254), 194 / 194 tests

- **`c1e2deb`: the 3rd warning ends only the current quiz.**
  - Before, it submitted both parts and blocked the persona's other quiz.
  - The client now sends `part` ("mcq" / "descriptive"). Only that part is submitted, and `tabSwitches` resets to 0, so the other part gets its own 3 warnings.
  - Remarks are chained: "Test ended automatically (MCQ part)… || …". An old client that sends no part still ends both.
  - Copy/paste attempts are blocked, but never counted.
- **`481b76b`: a short "Why:" for a descriptive answer that is not fully correct.**
  - It shows on the review step and on the results page.
  - The AI grader returns `studentReason`: one sentence that must not state the answer, a missing concept or any rubric term. It is stored in `progressiveHint` after "Why: ".
  - `studentDescReason_` gives fixed wording for a blank answer, an echoed question, an off-topic answer or the keyword fallback (never the keyword list). It gives none for full marks or a faculty-edited mark.
  - Faculty still see the full Credited/Missing note.
- **`b179ff3` + `c5ffb4b`: the same concept repeated across personas.**
  - **Allocation:** a question similar to one the student already got in another persona (word similarity ≥ 0.5) is picked after unlike ones, among questions used equally often.
  - **Priority:** teammates getting different questions still comes first. `b179ff3` had put similarity first, which could make teammates share questions; `c5ffb4b` fixed it.
  - **Bank generation:** the prompt lists up to 80 of the other personas' questions to avoid and says to stay in the persona's own focus. This applies to new banks only.
- **`bd18e57`: test rules in a popup.**
  - The rules are shown once, in an in-page popup, when a quiz starts ("I understand, start"). A browser alert would close full screen.
  - The header keeps only "🔒 Warnings: n / 3".
- **`c5ffb4b`: the descriptive quiz can jump between questions.**
  - The question numbers are buttons. Leaving a question saves what was typed (like Next).
  - An empty question stays open for later.
  - A saved answer is read-only ("🔒 … improve it after you submit") and is never sent again.
  - In the reattempt round, the student moves only among the chosen questions, and each locks once saved in that round (`descRoundSaved`).
  - Risk: a half-written answer is saved and locked when the student clicks another number. Brief the students.
- **Deployed** as version 260 to the sandbox (`@260`). Roll back: `npx clasp deploy -i AKfycbw73bDlEYE2z5yYdll6MzvQEILoSG37mUhTx4opK4AOGvNbQageWJ_2_jI3Smo5G63g -V 259`. Production only on request.

### v261 on the Testing Sandbox (2026-11-30), 197 / 197 tests

- **Download PDF (`71e067b`):** HOD only, on Assessment Results. It prints the filtered results table through the browser print dialog (Save as PDF), A4 landscape: #, Team, Student, USN, Stage, Persona, MCQ, Desc, Score, %, Submitted, Remarks. No answers. No library: a print-only `#pg-print-area` plus `@media print` rules.
- **Division filter (`d57b792`):** A/B, from the first letter of the team ID, for faculty and HOD. The PDF header and file name name the division.
- Not yet tried in a real browser (the print dialog inside Google's frame). Roll back: `-V 260`.

### v262 on the Testing Sandbox (2026-11-30), 200 / 200 tests

- **PDF with answers (`f60ea76`):** HOD button. It loads the filtered tests 20 at a time (`getAssessmentResults` with `allocationIds`, max 25 per call, same access rules), then prints one student per page. Each page has the header (score, remarks), each MCQ (student / correct option / mark) and each descriptive (answer, mark, model answer, AI evaluation note). It asks for confirmation above 20 tests. A test that fails to load is labelled, not dropped. Roll back: `-V 261`.

### v263 on the Testing Sandbox (2026-11-30), 204 / 204 tests

- **Question-bank archive (`0a68285`):**
  - New owner editor tool `archiveOldQuestionBanks(false|true)`. It moves retired bank rows (no `BK2_` id, or old offline catalog) to `QuestionBanksArchive`. The archive is written and checked first.
  - `getBankQuestions_` falls back to the archive, so old results still show their questions.
  - The results list and `getFacultyTeamAllocations_` no longer read QuestionBanks (it was 6.3 MB, 9,361 rows; about 72% retired).
  - Owner steps still to do: back up the sheet, run with false (preview), then true.
- **Mac full screen (`c702c45`):**
  - Browser confirm/alert close full screen (Chrome policy), and Safari may then refuse to re-enter (WebKit 239071 / 255142). The student was stuck behind "Return to full screen".
  - Now: while in full screen, the test uses in-page dialogs (`pgConfirm`). If re-entry is refused, the test continues without full screen and reports "No full screen (device)".
  - To verify: Mac Safari and Mac Chrome on the sandbox.

| v264 | Stage images found again (Documents by column position: A-01 flowchart, B-04, B-05, B-13) + SANDBOX_MASTER_SHEET_ID for load tests | Production (2026-11-30) |
| v265 | UI: Theme-Based Knowledge, persona name beside icon, new AI Mentor loader, AI Studio link in settings, login "Enter USN" | Production (2026-11-30) |
| v266 | AI grading through Gemini outages: 6-min retry window for 503/429/timeouts, each try starts on a different model, reason names every model tried | Production (2026-11-30) |
| v267 | A running quiz cannot be left and re-entered (no Back button, sidebar blocked, reload/close = 1 warning); AI Studio links open via script (Brave opened the frame address + HTML) | Sandbox + Production (2026-11-30) - AI Mentor broken (script altered by HtmlService) |
| v268 | AI Mentor page served from encoded rag_mentor_page.html; dispatcher loadPageHtml fixed | Sandbox + Production (2026-11-30) |
| v269 | Start rules enter full screen with the click; faster grading (same marks) | Sandbox + Production (2026-11-30) |
| v270 | Stage 0 imported deliverables shown again (team A-06); empty saves never hide them | Sandbox + Production (2026-11-30) |
| v271 | Never-saved stages empty, Not Started (no invented text/status/score); tracking ignores seed sample stages 1-4 | Sandbox + Production (2026-11-30) |
| v272 | One-off A-06 import tool (Review 1/2 docs), editor dropdown options, tracking ignores placeholder docs | Sandbox + Production (2026-11-30) |
| v273 | Portfolio stage-data load retries once, then shows an error with Retry; A-06 import tool removed | Sandbox + Production (2026-11-30) |
| v274 | `5f6a80b` + `6f4e003`: no repeated stage rows, per-team stage cache; Ishani in B-11; IST times; Team Portfolio during a quiz | Sandbox + Production (2026-12-01) |
| v275 | Saving a stage form never wipes fields the form never showed (`cleared` list; Save waits for the team's data) | Sandbox + Production (2026-12-01) |
| v276 | Unsent stage saves shown and sent automatically; owner tool `restoreEmptiedStageFields` | Sandbox + Production (2026-12-01) |
| v277 | Restore tool removed after its run (sheet = portfolio for all teams) | Sandbox + Production (2026-12-01) |
| v278 | Descriptive grading borrows the server key and other teams' keys when the team's keys hit 429 | Sandbox + Production (2026-12-01) |
| v279 | Proctoring: the grading wait counts, focus loss after ~1 s, warnings queued not lost; Gemini error reasons kept; owner `checkAllGeminiKeys` | Sandbox + Production (2026-12-01) |
| v280-v283 | Teammate deploys, not logged here; v283 had a HOD dashboard redesign that was never committed (merged into the source on 2 Dec) | Sandbox + Production |
| v284 | Teammate: feasibility table shows the team's own text (A-02, A-04, A-05, A-09, A-12, A-16, B-06) | Production + third deployment (2026-12-02) |
| v285 | ApiKeys sheet (keys from the sheet only, browser keys ignored), two-step key migration, v283 UI | Sandbox (2026-12-02) |
| v286 | Owner pause switch `pauseVivaGrading` / `resumeVivaGrading` | Sandbox (2026-12-02) |
| v287 | Teammate deploy of GitHub before `b069c00` (v286 + Nupur's "Loading data…") | Sandbox + Production (2026-12-02) |
| v288 | `45d5a05`: key check with Google before every test; `checkAllGeminiKeys` writes per key | Sandbox + **Production** (2026-12-02, current) |

### v264 on Production (2026-11-30), 206 / 206 tests

- **Team A-01 flowchart empty (`25577b4`):**
  - Uploaded 22 Nov 11:38 UTC (Documents row, file `1-QIYnE…`).
  - It was wiped by 5 saves from `guest@kletech.ac.in` (a page without a proper login, from before v238) between 12:26 and 15:33 UTC.
  - The v247 protection and the load repair (`teamImageUploads_`) read Documents by header name, but the live tab still has an older 8-name header (project_id, uploaded_by, …). So they never found an upload.
  - Now `documentRows_()` reads by column position; `getDocumentsForTeam_` uses it too.
  - Same damage repaired for B-04 (S1 use case), B-05 (S1 use case) and B-13 (4 × S2). The fix is in the display; the sheet row is corrected on the next save.
- **Load test (`701a679`):** `loadtest/` (Playwright) and `SANDBOX_MASTER_SHEET_ID`. Not run yet; the sandbox needs v264 first.

### v266 on Production (2026-11-30), 208 / 208 tests

- **Incident (sandbox, 01FE24BCI029):** 4 descriptive answers were keyword-graded. Gemini returned HTTP 503 (overloaded) from 11:08 to 11:11 UTC, and was back by 11:22. The cause was Google's side, not the keys; grading uses the team pool `TEAM_KEYS_<team>` plus `GEMINI_API_KEY`.
- **`0f4752a`:** for temporary failures (429/5xx/timeouts) an answer stays pending and the minute grader retries it for up to `MT_AI_RETRY_WINDOW_MS_` = 6 min before the keyword fallback (`keepTryingAi_`, `ev.aiError`). A missing key falls back at once.
- **`aaa5b0b`:** try t starts on model t (3.5 / 3.6 / 3.8) via `callGeminiParallel_` `opts.startModel`. The reason lists every model tried, e.g. "3.5-flash 503, 3.6-flash 503".
- **To do:** HOD should re-grade 01FE24BCI029's 4 flagged answers with "Re-grade with AI".

### v267 on Sandbox + Production (2026-11-30), 211 / 211 tests

- **`4875177`: leaving a running quiz.** Back to Mentor Persona and the sidebar let a student leave a quiz unsubmitted, browse (e.g. their own portfolio) and come back.
  - Now, during a proctored quiz, the Back button is hidden, `cancelAssessmentSession` refuses, and `switchPage` refuses ("Submit your quiz before leaving the AI Mentor").
  - `pagehide` leaves `pg_viva_<alloc>_left` on the device; when the quiz reopens it counts one warning, "left the test page (reload or closed)".
- **`adc078e`: Brave.** Clicking "Get a free API key from Google AI Studio" opened `…script.googleusercontent.com/%20…Get a free API key…</a>…` (Page not found). The 3 AI Studio links now use `onclick="openAiStudioKeys()"`; the index.html click runner cancels the link, then `window.open` opens the real URL, with a toast if pop-ups are blocked. The exact Brave cause is unconfirmed; check in Brave.
- Brave incognito asking for a Google login is expected (deployment access "ANYONE" = any signed-in Google account).

### v268 on Sandbox + Production (2026-11-30), 212 / 212 tests

- **v267 broke the AI Mentor:** "Uncaught SyntaxError … Invalid or unexpected token" in `executeEmbeddedScripts`, so the old page stayed. `loadPageHtml` served rag_mentor.html raw via `HtmlService…getContent()`, which alters HTML-like text inside scripts (same as client_bundle in v252); the new onclick and link code triggered it. Most likely also the earlier Brave link bug.
- **Fix (`5381006`):** `_gen_client_scripts.js` also builds `rag_mentor_page.html` (`<length>:<base64>`) from rag_mentor.html. `loadPageHtml` serves `<name>_page` through `readEncodedFile_` when it exists, and rag_mentor.html is in .claspignore. The dispatcher case `loadPageHtml` no longer falls through to `parseStageDocToFields`, so there is one round trip instead of two.
- **Rule:** after editing rag_mentor.html, run `node _gen_client_scripts.js` (a test checks this).

### v269 on Sandbox + Production (2026-11-30), 216 / 216 tests

- **`0613a9c`: full screen at the start.** A quiz opened after the API key box (delayed, no click) ran without full screen, so leaving it did nothing. `closeProctorRules` ("I understand, start in full screen") now requests full screen with the click and reports `reportVivaNoFullscreen` if it is refused. The rules overlay is opaque, and nothing counts while the rules are open.
- **`fe9abdb`: grading speed.** Live data from 28 Nov: median wait 2.6 min, p90 7.6 min from last answer to review.
  - Changes: (a) `gradePendingDescAnswers_` rescans for new answers until 30 s are left; (b) a failed batch is retried together with the next key and `startModel: 1`; (c) `DESC_REGRADE_AFTER_MS_` = 45 s, and `regradeUnfinishedDescAnswers_` uses `gradeDescBatch_` (parallel, with the student key first).
  - Tests prove marks and notes are identical to the one-by-one `evaluateDescriptiveAnswer_`, with one AI call per answer when grader and review race.
- **Next:** measure the review wait again from the sheet (`descReviewedAt` minus the last desc answer), or with the load test.

### v270 on Sandbox + Production (2026-11-30), 218 / 218 tests

- **Team A-06 stage 0 tables not visible (`6f8f78d`):**
  - Since v250 (lightProjects_), the seed's stage fields no longer reached the editor; `getTeamPortfolio_` only had `getDefaultStagesData_` placeholders.
  - A-06 had never saved stage 0, so the courses, scope-in and scope-out tables showed empty. On 28 Nov at 05:23 UTC, 01FE24BCI010 and 01FE24BCI020 saved them as `[]`.
  - Fix: stage 0 starts from `project.stages[0].fields`, and a saved empty value (`isEmptyFieldValue_`) never hides imported content, in `getTeamPortfolio_` and in `getStageSpecificPortfolioPayload_`.
  - Seed stages 1-4 are shared sample text ("88% unit test coverage") and are never used.
- **Only A-06 was affected** (B-08 S3 repo is a sample link and stays empty). A-06 should Save stage 0 once so the sheet holds the tables; their S0 question banks were built without the tables.
- **Done in v271 (`d9b3ff2`):** `getDefaultStagesData_` returns empty fields, "Not Started" and no score. Stage 0 keeps the project record (problem, objectives, abstract) and the imported status. Dashboard stage tracking uses seed fields for stage 0 only. The AI Mentor now blocks never-saved stages ("deliverables required").

### v272 on Sandbox + Production (2026-11-30), 221 / 221 tests

- **A-06 conceptual workflow:** never uploaded. There is no Documents row and no stage 0 image in either sheet copy; the A-18 upload at 05:18 was A-18's own (01FE24BCI069). The imported "Fig 1…" text was a caption only.
- **Stage tracking (`278658a`):** imported placeholder documents (bare drive.google.com, no file) no longer count as uploads.
- **Import (`76e927b`):** `ImportA06.js` with `importTeamA06FromDocs()` (preview) and `importTeamA06FromDocsApply()`; data and both PNGs are in `import_a06_page.html` (encoded).
  - Stage 0 from Review 1: problem, 6 objectives, courses 6, workflow image, scope-in 10, scope-out 5, feasibility 7.
  - Stage 1 from Review 2, replacing the team's 25 Nov version per the user ("documents are source of truth"): FR 9, NFR 7, UC 10, use-case image, acceptance 9.
  - It uploads through `uploadDocumentFile_` and saves through `saveStageSubmission_` as "hod-import (Review 1/2 documents)". It is idempotent for images.
  - New editor options: "Challenge / Stretch", "Correctness", "Maintainability".
  - **Done 30 Nov 17:10 UTC:** the owner ran Apply. Checked in the sheet: S0 courses 6, scope-in 10, scope-out 5, feasibility 7, workflow image; S1 FR 9, NFR 7, UC 10, acceptance 9, use-case image. Both Drive files are anyoneWithLink reader.
  - The tool was then removed from the code. The .docx files stay untracked and must not be committed.

### "Team data not visible" (B-04, B-05, A-17, A-08, A-09, A-13, B-10): root cause (2026-11-30)

- **The data is complete.** The live sheet, replayed through the real server and page code (`scratchpad/live_sheets.json` + harness), renders every saved field and diagram for these teams, for both HOD and each guide. All diagram files are anyoneWithLink. Only A-17 S1-S2 and A-08 S1 were never saved.
- **Ruled out:** team-ID mismatch, faculty matching (all 14 faculty see exactly their teams), Users.team_id, reply size (11-45 KB), Date values, the old `PRJ-` rows (they never match a team).
- **The reports cluster by guide:** Umadevi F M, Sneha Varur, Shrushti Gani, Pooja P Shettar. That is who checked, not a team property.
- **Root cause, in three steps:**
  1. Since v250 the page draws from the slim list, then loads the stage data with a second request (`getTeamPortfolio`).
  2. That request read the whole StageSubmissions tab every time: 806 rows, 4.1 MB. Only 139 rows are current versions; 667 are older copies, and 396 (2.2 MB) are exact repeats from unchanged autosaves. The same full read runs inside the global lock on every save. Under load these calls are slow or fail.
  3. The v272 client swallowed the failure (`console.warn`), and `callServer` resolves a `null` reply as success. So the page stayed silently empty.
- **v273 (`368f819`):** the load retries once. On failure (or an empty reply) the page shows "Could not load this team's stage data" with the reason and a Retry button, and a "Loading…" note shows until the data arrives.

### v274 on Sandbox + Production (2026-12-01; committed on 30 Nov), 226 / 226 tests

- **`5f6a80b`: faster stage data.**
  - An unchanged save (same fields in any key order, same status) appends no row.
  - `getLatestSubmissionRowsForTeam_` reads the tab once per request via `readTableValues_`, and caches a team's latest rows for 10 min (`pg_lsub_<sheetId>_<team>`, all well under 100 KB; the largest is B-14 at 35 KB).
  - `invalidateStageSubs_` clears the cache on every write: save, withdraw, the upload patch, and registration. Inside the lock the sheet is always read fresh.
- **`6f4e003`: three user requests.**
  - **New student:** Ishani (01FE22BCI007) joins B-11, added to `COHORT_STUDENTS_COMPACT` and to the seed members (cohort is now 131). B-11's banks were sized for 3, so her questions may overlap more with her teammates'.
  - **IST:** Assessment Results, Download PDF and PDF with answers show IST via `istTime()`. New warning remarks are written in IST; old remarks keep their "UTC" label.
  - **Portfolio during a quiz:** `switchPage` allows `portfolio` and `mentor` during a quiz; other pages stay blocked. `refreshMentorView` no longer draws the quiz over another page. Returning to the AI Mentor resumes the quiz from `renderMentorStudioPage`.

### Whole-repo audit (2026-12-01): findings, nothing changed yet

- **Must fix:**
  1. Faculty and HOD share the fixed password `cseai@123`, so any faculty member (or anyone who learns it) can log in as the HOD.
  2. 125 of 137 student accounts still accept `12345`, and USNs are public (`getDepartmentOverview` needs no login). Nothing forces a new password at first login.
- **Should fix:**
  3. The upload patch (`Database.js:756-820`) does its own "contains" team matching, edits rows in place and rewrites their timestamps. Replace it with `saveStageSubmission_`.
  4. `callServer` resolves a `null` reply as success. Reject it.
  5. 16 places default a missing team to `"03"`, e.g. A-03's Gemini keys in `Mentor.js:2406` and A-03's portfolio in `Portfolio.js:286`.
  6. Every save still reads the 4.1 MB tab inside the global lock. Archive the 667 older copies.
  7. The live Documents heading row is wrong. Rewrite it from `SCHEMAS.Documents`.
  8. The roster lives in up to 8 places. Apply `Roster.js`, then delete the hard-coded list.
  9. The browser's stage-tracking fallback (`client_app.source.js:5739-5870`) marks every stage untouched. Delete it and show Retry.
  10. The upload path has no test.
- **Nice to have:**
  11. The old TestSessions, TestQuestions, TestAttempts and StageDocs tables (empty) are still created and read.
  12. Line endings: add `.gitattributes`.
- **Lean:** about -400 lines possible. Next step agreed with the user: the consistency plan (rules in CLAUDE.md, lint tests, schema doctor, live-data replay, `predeploy`), starting from these findings.

### Stage data lost or not in the sheet (2026-12-01), v274-v276, 232 / 232 tests (230 after the restore tool was removed)

- **Load test:** the runner now also records `appReady` and the AI Mentor's 3 bank warm-up calls (`4a23f3c`, `--warmup no` to skip). It has **not been run**: it needs the owner's sheet copy, the `SANDBOX_MASTER_SHEET_ID` property and `node google-login.js`.
- **A-06 Stage 1 tables wiped (1 Dec 04:50 UTC):**
  - **What happened:** a student uploaded the use-case image, and the upload kept all tables (row 807). Nine seconds later the student saved a form drawn before the team's data had loaded. Every table was sent empty, and the save let an empty value overwrite saved content (row 809).
  - **Fix, v275 (`db62dcd`):** the server replaces saved content with an empty value only if the field is in `payload.cleared`. The browser records what the form showed (`JOURNEY_FORM_BASE`) and sends the fields the student actually emptied. A form drawn before the team's data loaded is not saved: Save loads the data first and asks the student to check it.
  - **Restored:** the owner deleted row 809 by hand. Checked: FR 9, NFR 7, UC 10, acceptance 9, new image.
- **Missing-data report:** `Missing_Stage_Data_2026-12-01.pdf` (not committed, student data). Scripts are in the scratchpad: `gaps.py`, `gaps_pdf.py`, `xlraw.py`.
  - **Method:** each team's latest sheet version is compared with the Design Journey fields, accepting the older field names Stage Tracking accepts (`HOD_STAGE_SCHEMAS_` alts, e.g. `feasibilityText`). The result is cross-checked against `getTeamPortfolio_`. Where a field is completely empty in the latest version, an earlier version's value is used.
  - **Still missing in Stages 0-2 (never filled in any version):**
    - A-17: Stages 1-2.
    - B-01: Stages 0-1 (now in the sheet from the built-in record, see below).
    - A-08: Stage 1.
    - A-18: use cases and acceptance tables.
    - B-03: acceptance table.
    - B-04: security controls.
    - A-04: security diagram.
    - B-08 and B-15: workflow and use-case diagrams.
- **B-01 visible on the site but not in the sheet:** the page builds Stage 0 from the team's built-in project record (`seed_data`) plus its saves. B-01 never saved Stage 0. Every team's page also shows record-only items: scope, abstract, problemStatementDoc, pipelineTable, enginesTable.
- **A-08 Stage 1 "inserted but not visible":** there is no Stage 1 row in the sheet under any team or stage, and A-09's Stage 1 is A-09's own work.
  - **Likely cause:** a failed Save. It was kept in the student's browser (`pg_stage_pending_v2_<team>_<n>`) and shown as if saved, so only that device saw it.
  - **Fix, v276 (`fcdc49b`, `df43c4e`):** an amber "Not sent to the server: Stage N" warning on the portfolio and in the editor, and a failed save says so plainly. A student's unsent save is sent automatically when they open their team again, only if nobody saved that stage since, and with `cleared: []`.
  - **To recover:** the A-08 student opens the app on the same device and browser.
- **Owner tool `restoreEmptiedStageFields` (Portfolio.js; `c440b6d`, `247c765`, `c0400a0`):**
  1. **Earlier versions:** an item completely empty in the latest version is taken from the newest earlier version that had it. Images use the team's newest upload link. Groups are in `STAGE_FIELD_GROUPS_`.
  2. **Stage 0 copy:** each team's Stage 0 exactly as the page shows it, fields and status.
  - Nothing is deleted, filled items are untouched, and a second run does nothing. A replay on live data confirmed that no page's fields or status change.
  - **Done (1 Dec, 06:29:40-06:31:05 UTC):** the owner's first run (v276) completed. It wrote 5 earlier-version rows (A-01 S0 workflow, B-05 S1 use case, B-05 S2 security controls, B-08 S4 validation summary, B-15 S3 technology stack and challenges) and 33 Stage 0 copies (B-01: Approved, 12 fields).
    - **My mistake:** I said "step 2 stopped after A-01" because my sheet download (06:29:59) was taken during the run. `c0400a0` (read once, one `setValues`, per-team errors) was pushed and run a second time, which changed nothing.
    - **Checked in the 21:10 IST export:** for all 33 teams, every Stage 0 item on the page is in the sheet with the same status; both steps report nothing left to do.
    - **Then removed** (revert of `c0400a0`, `247c765`, `c440b6d`; 230 / 230 tests). It ships with the next deploy; v276 still contains it (owner-only).
  - **PDF regenerated** from the 21:10 IST export: Stage 0 30 complete / 3 partly filled (B-01, B-08 and B-15 each lack the conceptual workflow diagram); Stage 1 26 / 4 / never saved 3 (A-08, A-17, B-01); Stage 2 30 / 2 / never saved 1 (A-17).

### "Checking your answers… taking longer than usual" (2026-12-01), v278, 231 / 231 tests

- **When it shows:** more than 3 minutes after Submit with answers still ungraded (`rag_mentor.html:2087`).
- **A-03:** at 10:36 IST every model returned 429 (one 503) on the team's keys, so an answer fell back to keyword marks ("Needs faculty review"). At 21:37 IST, A-03 S0 theme: 3 answers were still "Evaluation in progress" about 7 minutes later.
- **Why:** grading used only the student's key, the team's keys and the server key. Bank generation already borrowed other teams' keys.
- **Fix, v278 (`992e1fe`):** the batch retry uses the next own key if the team has 2 or more; otherwise the server key, then other teams' keys. `gradeWithAiRetries_` uses `geminiKeyCandidates_(…, true)`. Own keys always go first. A test checks that a 429 on the team's key leads to another team's key.
- **Not done (options):** more student keys or a paid server key; grading a student's 5 answers in one request (needs accuracy testing).

### Proctoring gaps + Gemini key check (2026-12-01), v279, 235 / 235 tests

- **Alt+Tab / Win+Tab:** these can't be blocked from a page, only detected. On v278 the user's test (A-03 S0 theme) recorded 0 warnings for about 13 minutes of "Checking your answers…", because `checkProctor` skipped while `descSubmitting`. Warnings counted only after the review opened (21:51 IST), and the test ended at 21:53.
- **Fixes (`1108c1d`, `2c00b92`):** the grading wait is proctored (only `mcqSubmitting` / `descFinalizing` skip). Focus loss counts on the first 1 s tick (full screen / split screen still need 2). A leave while a report is in flight is queued, not dropped. The count is shown at once and undone if the report fails.
- **429s were never diagnosed:** only the code was kept, and grading sends up to 10 parallel requests to one key and model (`fetchAll`), so per-minute bursts are possible. `geminiErrorSummary_` now keeps the quota (per-minute / per-day), the limit and the retry wait in the review note and the log (`249607e`).
- **Owner tool `checkAllGeminiKeys`:** each stored key (`TEAM_KEYS_*` + `GEMINI_API_KEY`) × 3 models, one key at a time, written to the **GeminiKeyCheck** tab (last 4 characters only). **Not run yet.**
- **Grok / FreeLLMAPI:** advised against. xAI has no free API tier. FreeLLMAPI needs a hosted server and its README says "not production"; a different model also marks inconsistently. Suggested instead: billing on `GEMINI_API_KEY`, or a direct Groq/Cerebras last-resort fallback. Key-rotation with cooldown is proposed, pending the key check results.
- **A-03's 3 stuck answers:** keyword-graded at 21:51 IST, at review (all models 429).
- **Grader trigger:** it did not grade them for about 13 minutes. Suspect the 90 min/day trigger runtime limit on a consumer account; Executions not checked yet.

### Work moved onto the GitHub repo (2026-12-02)

- The team now works from GitHub `Vedant-Khot/portfolio_management_system` (`main` = `b48a033` "Initial project upload", a `clasp pull` of the live project with no shared history; kept locally as branch `github-main`).
- It contains a teammate fix not yet deployed: `normalizeFeasibilityFields_` (Portfolio.js, called in Mentor.js; 7 teams' feasibilityText hidden behind a placeholder table) and `rag_feasibility.md`.
- **Live v283 had UI not in git** (HOD dashboard redesign: toggle and KPI cards). It is merged into `client_app.source.js` (3-way, no conflicts). 3 dashboard tests that expect the old layout fail on live v283 too; not fixed yet.
- Branch `feature/apikeys-sheet` = `github-main` + the ApiKeys work + the sources and tests GitHub lacked (`client_app.source.js`, `rag_mentor.html`, `seed_data.source.json`, `_gen_client_scripts.js`, `tests/`, `loadtest/`). `.claspignore` extended so `clasp push` uploads only the 17 server files.

### Gemini keys moved to the ApiKeys sheet (2026-12-02): deployed in v285-v288 (see below)

- **User's decision:** keys are kept in a new `ApiKeys` tab of the master database (`key, teamId, ownerId, addedBy, addedAt`; teamId `SERVER` = server key). The user accepted that anyone who can open the spreadsheet sees every key in full.
- **Browser keys ignored:** the dispatcher deletes `payload.optKey`; `scopeStudentPayload_` sets it to the student's own key from the sheet (`studentGeminiKey_`). Nothing is read from or written to localStorage (`pg_gemini_key*`) any more.
- **Test gate:** `getAppBootstrap` returns `hasGeminiKey` (a row with `ownerId` = the student's USN). Without it the Start Quiz key box opens; the key is checked with Google and saved (`saveTeamApiKey` now records the owner), and only a successful save starts the test. Team/server keys do not count for the gate; the check is in the client only.
- **Readers changed:** `getTeamApiKeys_`, `resolveGeminiApiKey_`, `geminiKeyCandidates_`, `gradeDescBatch_`, `checkAllGeminiKeys` (Database.js / Mentor.js). The 5-keys-per-team cap is gone.
- **Owner tools:** `migrateGeminiKeysToSheet` copies `GEMINI_API_KEY` + `TEAM_KEYS_*` into the tab and keeps the properties (sandbox and production share them; an older deployment still reads them); a second run does nothing. `removeOldGeminiKeyProperties` deletes them afterwards and refuses while any of their keys is missing from the tab. The test harness runs the migration for keys given as Script Properties.
- **Effect:** migrated keys have no owner, so each student enters their key once more.

### v285-v288 (2026-12-02): ApiKeys rollout, grading pause, key check before every test; v288 on Sandbox + Production

- v285 sandbox: ApiKeys sheet. Owner ran `migrateGeminiKeysToSheet`; later deleted all server/team keys, so only students' own keys are used.
- v286 sandbox: owner switch `pauseVivaGrading` / `resumeVivaGrading` (Script Property `GRADER_PAUSED`).
- Slow grading diagnosed from the attempt rows: 3.5/3.8-flash 503, 3.6-flash `429 per-day limit 20` (free tier); answers waited 7-9 min (6-min retry window + 7-min claims). Gemini capacity is the cause; billing on a key or many student keys is the fix.
- `checkAllGeminiKeys` hung on a 3.6-flash request and lost everything at 6 min; now writes per key and records "no answer" (`b069c00`). Its timeout error printed a full key: that key must be replaced.
- v287 (teammate) = GitHub before `b069c00`. v288 (`45d5a05`): before every test the server checks the student's key with Google (`checkMyGeminiKey`, list-models call); a rejected key (400/401/403) opens the key box with the reason and is marked `invalidAt` / `invalidReason` in ApiKeys and never used again; 429/5xx keep it.
- Workflow agreed: pull from GitHub → code → push GitHub → reconcile again → clasp push / deploy.

### 6. Still open

- [x] **ApiKeys rollout:** migrated (owner ran `migrateGeminiKeysToSheet`), v288 on sandbox + production. The owner then deleted all server/team keys.
- [ ] **Confirm the old key properties are gone** (`GEMINI_API_KEY`, `TEAM_KEYS_*` in Script Properties); if any remain, run `removeOldGeminiKeyProperties`.
- [ ] **Replace the key that leaked** in the `checkAllGeminiKeys` timeout error (starts `AQ.Ab8RN6…`) if a student still uses it.
- [ ] **Gemini capacity:** free keys allow ~20 requests/day per model, so grading waits and falls back to keyword marks. Fix: billing on one key (then add it as a `SERVER` row in ApiKeys) or many student keys. Optional code: score gibberish answers without an AI call; skip a key/model for the rest of a run after a per-day 429; shorter claims.
- [ ] **Grading pause state:** check Script Property `GRADER_PAUSED`; if it is `true`, nothing is graded on either site until `resumeVivaGrading` is run.
- [ ] **Merge `feature/apikeys-sheet` into `main`** on GitHub (pull request), so the team's default branch matches production.
- [ ] **Failing tests (4):** 3 dashboard tests expect the layout before the v283 redesign; Nupur's `b058979` ("Loading data…") fails "after a save only that team's portfolio is reloaded". Update the tests or the code.
- [ ] **Sandbox sheet copy:** if `SANDBOX_MASTER_SHEET_ID` is set, that copy needs its own `ApiKeys` tab.

- [ ] **Load test (step 0):** owner sets up the sheet copy, the Script Property and `google-login.js`; then run 10 → 30 → 60.
- [ ] **Mentor concurrency plan (A1-A3):** no 150 s wait (return "preparing" and poll), one status call instead of 3 warm-ups, an atomic "generating" marker. **Startup (B1-B2):** splash hides on first render; seed/bootstrap/overview after login, in parallel.
- [ ] **Master-prompt Phase 1 decisions:** descriptive marking threshold, the Extract & Populate button, the faculty review workflow, and the password risk.
- [ ] **Archive old StageSubmissions versions** to `StageSubmissionsArchive` (one row per team per stage stays). Recommended over per-stage tabs.
- [ ] **A-08 Stage 1:** ask the student who entered it to open the app on the same device and browser (v276 sends an unsent save automatically); otherwise it has to be re-entered.
- [ ] **Audit Must fix 1 and 2:** a separate HOD password, and forcing a password change on first login.
- [ ] **Audit Should fix 3-10**, then the consistency guardrails.
- [ ] **Regenerate B-11's banks** for Ishani (optional), and **A-06's stage 0 banks** (built before the tables were restored).
- [ ] **Browser testing on the sandbox (v242):** the quiz screens, results page, dashboards and admin cards are covered by Node tests (the real client code runs against a fake page), but not yet by a real browser session for each role.
- [ ] **Owner steps not yet confirmed done:** back up the sheet and run `clearAllStudentAssessmentData`; rotate the team Gemini keys; Admin → Sync Roster (Preview → Apply); the Admin page is no longer linked, so run `migrateRosterToSheets` then `standardizeFacultyEmails` (false → true) in the editor.
- [ ] **Optional:** stricter descriptive marking (currently 1 of 2 concepts = full mark when the AI grades and the answer is on-topic); an HOD per-student "reset quiz" tool.
- [ ] **Hard-coded rosters:** they're still kept as a login fallback (`COHORT_STUDENTS_COMPACT` in Auth.js, `SEED_DATA_PROJECTS`, plus the client copy). Remove them only after the roster sync has been **applied in production** and logins are verified. The faculty name-match fallback stays until then too.
- [ ] Optional: per-stage subfolders in the evidence vault; remove the 5 client buttons whose server actions never existed (`registerUser`, `adminAddStudent`, `adminAddFaculty`, `adminImportRosterRows`, `getProjectPortfolioExport`).

### 7. Deployment checklist (when ready)

1. `git fetch origin` and rebase onto any new teammate commits (the team works on GitHub; never deploy code that is not there).
2. `node _gen_client_scripts.js` → `node --test tests/*.test.js` (237 / 241 on 2 Dec, 4 known failures).
3. Commit → `git push origin feature/apikeys-sheet` → fetch once more (reconcile) → `npx clasp push --force` → `npx clasp version "<description> (GitHub <sha>)"`.
4. `npx clasp deployments` first: a teammate may have deployed a newer version; check it is contained in GitHub before replacing it. Deploy to the **sandbox**, test, then production:
   `npx clasp deploy -i <deployment id> -V <version> -d "v<version>: …"` (ids in "Current status" at the top).
5. Optionally set the `ADMIN_RESET_KEY` script property (16+ random characters).
6. As HOD: **Admin → Sync Roster & Faculty to Sheets → Preview**, check the report, then **Apply**.
7. **Fresh viva cycle:** run `clearAllStudentAssessmentData` from the Apps Script editor as the owner. This clears allocations, attempts and banks.
8. Expect every user to be logged out once. Users who changed their password must now use it; `12345` no longer works for them. Forgotten passwords: **Admin → Reset a User's Password**.
9. Gemini keys are no longer in Script Properties or browsers: students enter their own key, kept in the `ApiKeys` tab.
