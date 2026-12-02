# Viva load test (sandbox only)

Virtual students take one persona quiz at the same time on the **Testing Sandbox**. Each one opens the real web app in a headless browser and calls the server through `google.script.run`, the same path a student's browser uses. The steps are:

1. Log in.
2. Open the quiz.
3. Answer 5 MCQs and submit them.
4. Answer 5 descriptive questions.
5. Wait for the AI grading.
6. Do the final submit.

## Before the test (owner)

1. **Copy the master sheet.** In Drive, open the master sheet, then File → Make a copy.
2. **Clear the copy only.** In the copy, delete every data row (keep the header row) of these 3 tabs:
   - `StudentAllocations`
   - `StudentQuestionAttempts`
   - `FacultyScoreOverrides`

   Every student can then take the test again. The copy still has the question banks.
3. **Point the sandbox at the copy.** In the Apps Script editor, go to Project Settings → Script Properties and add `SANDBOX_MASTER_SHEET_ID` = the copy's ID. The ID is the long part of the copy's URL.
   - From then on, only the sandbox deployment uses the copy. Production keeps using the real sheet.
   - The background grader grades both.
4. **Pick a stage whose question banks already exist in the copy.** A stage without banks makes the test also generate banks with the AI. That's a different, much heavier test.

## Run

The web app needs a signed-in Google account (deployment access is "anyone with a Google account"). So, once, run `node google-login.js` and sign in with any Google account in the window that opens. That saves `auth.json`, which every virtual student shares. Each student still logs in to the app separately. Keep `auth.json` private (it's git-ignored) and delete it after the test.

```
cd loadtest
npm install
npx playwright install chromium
node google-login.js
node run.js --students 10 --stage 3 --persona systems
node run.js --students 30 --stage 3 --persona core_cs
node run.js --students 60 --stage 3 --persona theme
```

Use a different persona for each round, so no student meets a quiz they already took in the copy. The other way is to clear the copy's allocations again between rounds.

**Options:**
- `--think S`: pause between answers (default 3 s; real students are slower).
- `--arrive S`: students arrive spread over S seconds (default 30).
- `--skip N`: start further down the roster.
- `--warmup no`: skip the 3 question-bank warm-up calls the AI Mentor page makes on opening (on by default).

**What it reports:**
- For each server action: calls, failures, and p50 / p95 / max time. `pageLoad` is until the page can call the server; `appReady` is until the app is drawn and the login form is usable.
- Error messages grouped by text.
- How many students finished.
- A JSON file of the round saved in this folder.

## After the test (owner)

**Delete the `SANDBOX_MASTER_SHEET_ID` property.** The sandbox then uses the real sheet again. The copy can be kept or deleted.

## Things to know

- **Logins:** each student's login is tried once. Students who set their own password fail to log in and are skipped. Failed logins count towards the 10-failure lockout, which is shared with production. Never re-run a round many times in a row.
- **Gemini keys:** the AI grading uses the real Gemini keys and quota. 60 students make about 300 gradings.
- **Script cache:** the sandbox and production share the script cache. It holds question texts, which are the same in the copy, and login counters.
