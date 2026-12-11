# Stage 3 GitHub test: three separate parts A, B and C (40 marks)

## Decisions (from the user)
- **Part A, Code understanding:** 10 MCQs, 1 mark each = 10. These are the current MCQs, unchanged and still shuffled for each student.
- **Part B, Repository-based coding:** 3 questions (2 code + 1 SQL if the project uses SQL, else 3 code). The student answers **any 2 of 3**, 10 marks each = 20. Only the first 2 they write are marked; the third gets "Not chosen".
- **Part C, Modify and debug:** 1 task = 10.
  - We show a real snippet from their repo, with its file path, and ask for one simple change (for example: binary search → linear search, a list to a dict or set, int → float or long, add a check, fix a planted bug).
  - The student edits **the real file in their GitHub repo** and pushes.
  - In the test they press **Verify**: we fetch that file from GitHub and check that the change was made.
- **Three separate tests** (3 cards under Stage 3), each started, timed, submitted and reattempted on its own. Total 40:

  | Part | Time | Proctoring | Reattempt |
  |---|---|---|---|
  | A · Code understanding (10 MCQ) | 10 min | **On** (full screen, warnings, no copy/paste) | none |
  | B · Repository coding (2 of 3) | 45 min | **On** | 1 |
  | C · Modify and debug (push + Verify) | 45 min | **Off** (they need their editor, git and GitHub) | 1 |

  The settings for each part sit in one table in CodingTest.js (`CT_PARTS_ = { A: {minutes, proctored, marks}, ... }`), so they're easy to change later.
- Part C opens only after Part B has been submitted, so nobody can work on code outside the test while B is still running.

## Problem: teammates share one repo
If everyone edits the same file on `main`, they overwrite each other and can copy each other's work. So:
- the team set has **3 to 4 Part C tasks**, each on a different file or function, and each student gets one, picked by their position in the team;
- the student pushes to their own branch, **`stage3-<USN>`** (for example `stage3-01FE24BCI028`), so `main` isn't changed and teammates can't overwrite each other. The task text says exactly which branch and file.

## Server changes
1. **RepoQuestions.js** (making the set)
   - Add `modTasks` (3 to 4) to the prompt and schema: `{ file, snippet (taken from the repo, 10-30 lines), instruction, checks: [what must be true after the change], hint }`.
   - Kinds of change: swap the algorithm, change a data type or structure, add validation or an edge case, fix a planted bug.
   - Each snippet must be copied **exactly** from a file we read (`readTeamRepo_`); `rqNormalize_` drops any task whose snippet isn't found in the repo text.
   - The `rules` marker goes to 8, so old sets are rebuilt. B's tasks get `pick: 2` instead of the single choice.
2. **CodingTest.js**
   - **One row per student per part**: add a `part` column (A/B/C) to the CodingTests sheet; the header is added to existing sheets, and old rows count as the old combined test. `findCodingTest_(usn, part)`, and attempts are counted per part.
   - Each part's row keeps only that part's tasks (A: the 10 MCQs; B: the 3 coding questions; C: the student's 1 modification task). Its time and marks come from `CT_PARTS_[part]`.
   - `getCodingTest_`, submit, save, run and reattempt take `part`. Every part comes from the same team set.
   - Part B: `maxCodingScore_` counts the 2 best possible choice tasks. `gradeCodingRow_` marks the first 2 that were written; the others are "Not chosen".
   - Part C: the student's copy gets one mod task (`shuffleForStudent_` picks it by the student's position in the team) and saves `branch: "stage3-" + usn`.
   - New action `verifyModTask_(caller, {index})`, test running only:
     - fetch `GET /repos/{owner}/{repo}/contents/{file}?ref=stage3-<USN>` through `githubRequest_` (GitHub.js);
     - errors: branch missing / file missing / file unchanged compared with `main`, each with a clear message;
     - save `{ fetchedAt, sha, content (cut to 8k), diff summary }` in the answer for that task. Verify can be pressed again until submit.
   - Grading C: the AI gets the original snippet, the instruction, the checks and the **fetched file**, and gives marks out of 10 with feedback (did they make exactly the requested change? is the code still correct?). If they never verified, we fetch once more at submit time; if the file is still missing or unchanged, the mark is 0 with that reason.
   - Wiring: Code.js `case "verifyModTask"`, Security.js `STUDENT_ROLES_`.
3. **Marks and results:** `maxScore` becomes 40. The status card and staff Student Results show subtotals for A, B and C.

## Client changes (rag_mentor.html, client_app.source.js)
- Stage 3 shows **3 cards**, each with its own status and score: "Part A · Code understanding · 10 MCQ · 15 min · 10 marks", "Part B · Repository coding · 2 of 3 · 45 min · 20 marks", "Part C · Modify and debug · 45 min · 10 marks · not proctored". The total shows as x / 40 once all three are graded.
- Proctoring is applied per part: `isTestInProgress` and proctoring check the part's `proctored` setting, which the server sends with the test. The global `PROCTORING_PAUSED` switch still overrides it.
- Part B note: "Answer any 2 of these 3."
- Part C screen:
  - the snippet (read-only), the file path, and the instruction;
  - the steps: "1. `git checkout -b stage3-<USN>` 2. edit `<file>` 3. commit and push 4. press Verify";
  - a **Verify** button with the result (✓ change found, last commit time, and a diff preview, or an error such as branch or file missing).
- Result page and staff view: subtotals A/B/C, the fetched file or diff for C, and the AI feedback.
- Card badge: "A 10 MCQ · B 2 of 3 coding · C modify · 40 marks".

## Tests
- repo_questions: mod tasks normalised; a snippet not found in the repo is dropped; `rules: 8` rebuilds old sets.
- coding_test:
  - Part B: 2 of 3 are marked, and the third is "Not chosen";
  - each part is a separate row with its own time, marks and attempts; Part C is refused until Part B is submitted; Part C reports `proctored: false`;
  - mod task picked by team position (teammates get different tasks);
  - `verifyModTask` with a stubbed GitHub fetch: branch missing, file unchanged, success;
  - Part C grading prompt includes the fetched file;
  - a student who never verified gets one fetch at submit.
- The existing tests are updated for 40 marks and 75 minutes.

## Not changed
- Code runner, run logs, reattempt, shuffle and the Groq fallback work as now.

## Open risks
- Students need git skills and repo access during a 75-minute test.
- Part C isn't proctored, so a student could get help. The defence is that each student gets a different task and pushes to their own branch.
- `GITHUB_TOKEN` must be able to read their repos, including branches (it expires 2027-01-08).
- Part C isn't run in the code runner, because a single snippet from a real project usually can't run on its own; the AI judges it by reading.
