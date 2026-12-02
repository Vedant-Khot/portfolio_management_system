# Viva Full-Screen Proctoring Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The viva runs in full screen. Leaving full screen, split screen, switching tabs, or losing focus for more than 2 s each count as a warning in the existing server counter. The 3rd warning ends the test.

**Architecture:** On the client, one check function (`checkProctor`) runs every 1 s and on browser events (`visibilitychange`, `fullscreenchange`, `resize`, `blur`, `focus`). It opens an "away" episode on the first leave, which is reported once through the existing `reportTabSwitch`. It closes the episode when the student is fully back. While away, the questions are hidden. On the server, there is one new action that records "No full screen (device)".

**Tech Stack:** Apps Script (Mentor.js, Code.js, Security.js), browser JS in rag_mentor.html, client_app.source.js (rebuilt by `node _gen_client_scripts.js`), and `node --test`.

**Spec:** docs/superpowers/specs/2026-11-28-viva-fullscreen-proctoring-design.md

## Global Constraints
- Split screen is when `outerWidth < screen.availWidth * 0.85`, or when `outerHeight < screen.availHeight * 0.75`. Skip the height check while the focused element is a TEXTAREA or INPUT.
- Focus loss counts only after 2 consecutive failed checks (2 s at the 1 s interval).
- The limit stays at `MT_TAB_SWITCH_LIMIT_ = 3`. Remarks that end the test must still start with "Test ended", because `/^Test ended/` is used in four places.
- The device marker text is exactly `No full screen (device)`.
- Only roles Student and Team Lead are proctored (as `isTestInProgress` does today).
- No push or deploy without the user's explicit permission.

## Review Focus
- **A single split-screen action fires fullscreenchange, resize and blur together.** Expected: exactly one warning. Pinned by test "one leave counts once" (Task 2).
- **The fullscreen request is rejected when the page is reloaded without a click** (for example, the end-of-test results reload). Expected: no device marker is sent, because the test is no longer in progress. Pinned by test "no full screen" (Task 2).
- **Typing a descriptive answer on a phone**, where the keyboard shrinks the height. Expected: not counted. Pinned by test "keyboard height ignored" (Task 2).
- **The test ends while in full screen.** Expected: full screen is exited, and no warning is counted for that exit. Pinned by test "end exits full screen" (Task 2).
- **A later warning on a device without full screen.** Expected: the remark keeps "No full screen (device)". Pinned by the server test (Task 1).

---

### Task 1: Server marker for devices without full screen + faculty label

**Files:**
- Modify: `Mentor.js` (`reportVivaTabSwitch_` at ~L1563; add `reportVivaNoFullscreen_` right after it)
- Modify: `Code.js:378` (add a `case "reportVivaNoFullscreen"` with the same guards as `reportVivaTabSwitch`)
- Modify: `Security.js:227` (`"reportVivaNoFullscreen": STUDENT_ROLES_`)
- Modify: `client_app.source.js:5335`. Label: `⛔ Test ended: left the test window` / `⚠ Warnings: N`. Add a line `No full screen (device)` when `/No full screen \(device\)/.test(r.proctorRemarks)`, even when `tabSwitches` is 0. Then run `node _gen_client_scripts.js`.
- Test: `tests/integrity.test.js` (next to the server tab-switch test at ~L205)

**Interfaces:**
- Produces: the server action `reportVivaNoFullscreen` (payload same as `reportVivaTabSwitch`). It returns `{ success: true }`. It sets `proctorRemarks` to `No full screen (device)` only when the remarks are empty, and does nothing once both parts are submitted.
- Change in `reportVivaTabSwitch_`: when the current remarks contain `No full screen (device)`, append ` No full screen (device).` to the new remarks. This covers both the warning text and the "Test ended…" text, so the ended text still starts with "Test ended".

- [ ] **Step 1: Write the failing test** `"no full screen marker is recorded and kept through warnings"`. Call `reportVivaNoFullscreen`, then check that `proctorRemarks === "No full screen (device)"`. Make one `reportVivaTabSwitch` call, then check the remarks match `/^Left the test window 1 time/` and `/No full screen \(device\)/`. Make two more calls, then check the remarks match `/^Test ended/` and `/No full screen \(device\)/`. Use the same setup as the existing server tab-switch test.
- [ ] **Step 2:** Run `node --test tests/integrity.test.js`. Expected: FAIL (unknown action).
- [ ] **Step 3:** Implement the server side, the route, the role, and the faculty label, as listed above.
- [ ] **Step 4:** Run `node --test tests/*.test.js`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat: record viva taken without full screen`.

### Task 2: Client full screen, split/focus detection, away screen

**Files:**
- Modify: `rag_mentor.html`. Changes go in `proctorBanner` (~L1351), `reportTabSwitch` (~L1361), the `__pgProctorBound` block (~L1397), `startAssessmentQuiz` (~L2256 and the success path ~L2400), and the render switch (~L420-434).
- Test: `tests/integrity.test.js`. Update the existing tab-switch test, and extend `loadMentor`'s fake `doc`/`win` with `fullscreenElement`, `documentElement.requestFullscreen`, `exitFullscreen`, `hasFocus()`, `activeElement`, `screen {availWidth, availHeight}`, `outerWidth` and `outerHeight`. Capture `win.addEventListener` listeners as well.

**Interfaces:**
- Consumes: the `reportVivaNoFullscreen` action from Task 1.
- Produces:
  - `RAG_STATE.proctorAway` (bool): set while an away episode is open.
  - `RAG_STATE.fsByTest` (bool): set when this test entered full screen.
  - `RAG_STATE.noFullscreen` (bool).
  - `window.__pgProctorCheck()`: runs one check, so tests can call it directly.
  - `window.resumeVivaFullscreen()`: the button handler.

**Behaviour to build:**
- **Request full screen at the top of `startAssessmentQuiz`**, synchronously after `leaveVivaTest()`, and only for Student or Team Lead. Call `document.documentElement.requestFullscreen()`. If it resolves, set `fsByTest = true` and `noFullscreen = false`. If it is missing or rejects, set `fsByTest = false` and `noFullscreen = true`.
- **After a successful load** (after `restoreVivaFromDevice`): if `noFullscreen && isTestInProgress()`, send `callServer("reportVivaNoFullscreen", vivaPayload())` without waiting for it and without letting a failure stop anything.
- **`checkProctor()`:**
  - If `!isTestInProgress()`: if `document.fullscreenElement && fsByTest`, exit full screen and set `fsByTest = false`. Clear `proctorAway`, then return.
  - Otherwise, take the first matching reason:
    - `document.hidden` → "tab switched or minimised"
    - `fsByTest && !document.fullscreenElement` → "left full screen"
    - split (Global Constraints) → "split screen"
    - 2 failed `document.hasFocus()` checks in a row → "left the test window"
  - If there is a reason and the student is not away: set `proctorAway = true`, call `refreshMentorView()`, then `reportTabSwitch(reason)`.
  - If there is no reason and the student is away: set `proctorAway = false` and call `refreshMentorView()`.
  - Bind it once in `__pgProctorBound` to `setInterval(…, 1000)` and to the events listed under Architecture. The existing `visibilitychange` handler becomes `checkProctor`.
- **`reportTabSwitch`:** remove the warning `alert`. The away screen shows the warning instead. Keep the end-of-test alert and the reload.
- **Render:** on the mcq, descriptive and descriptive_review screens, show `proctorBanner()` + `proctorAwayScreen()` instead of the questions when `isTestInProgress() && RAG_STATE.proctorAway`.
  - `proctorAwayScreen()` heading: `⚠ Warning ${tabSwitches} of ${limit}: you left the test window`.
  - Text: `Your answers are saved. Return to continue.`
  - If `fsByTest`, add a button `Return to full screen` → `resumeVivaFullscreen()`, which requests full screen and then runs `checkProctor()`.
- **Banner copy:**
  - `🔒 Test rules: full screen required. Copy and paste are disabled. Leaving full screen, split screen or switching tabs counts as a warning — the ${limit}rd warning ends the test.`
  - Counter: `Warnings: n / limit`.
  - If `noFullscreen`, add: `Full screen is not available on this device — keep this window maximised.`

- [ ] **Step 1: Write the failing tests** in `tests/integrity.test.js`:
  - "start requests full screen for a student": `startAssessmentQuiz` calls `requestFullscreen` once. Not called for HOD.
  - "leaving full screen is a warning and hides the questions": set `fsByTest`, `fullscreenElement = null`, then `__pgProctorCheck()` → one `reportVivaTabSwitch` with reason `"left full screen"`. `pane.innerHTML` matches `/Warning 1 of 3/` and `/Return to full screen/`. Set `fullscreenElement` again and run the check → `proctorAway === false`, still 1 report.
  - "one leave counts once": `outerWidth = 900`, `availWidth = 1920`, blur. Check ×3 → 1 report, reason `"split screen"`.
  - "focus lost counts after 2 s": `hasFocus() → false`. 1st check → 0 reports. 2nd check → 1 report.
  - "keyboard height ignored": `outerHeight = 400` of 900, `activeElement.tagName = "TEXTAREA"` → 0 reports. With `activeElement = body` → 1 report.
  - "no full screen": `requestFullscreen` rejects and the load succeeds with the test in progress → `reportVivaNoFullscreen` is called. If the load opens on submitted results instead → not called.
  - "end exits full screen": `fsByTest` set, `fullscreenElement` set, `mcqSubmitted = true` → check calls `exitFullscreen` and makes no report.
  - Update "tab switches: warnings…": warnings are now `/Warning N of 3/` in `pane.innerHTML`, not alerts. Set `doc.hidden = false` plus a check between leaves, so each leave is a new episode. The end alert is unchanged.
- [ ] **Step 2:** Run `node --test tests/integrity.test.js`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement the behaviour listed above in `rag_mentor.html`.
- [ ] **Step 4:** Run `node --test tests/*.test.js`. Expected: all pass (172 plus the new ones).
- [ ] **Step 5:** Commit: `feat: viva full screen with split-screen and focus warnings`.

### After both tasks
- Push to the sandbox **only after the user says so**. On the sandbox, first check whether full screen works inside Google's frame. If it doesn't, every student shows "No full screen (device)", but the split, focus and tab warnings still work.
