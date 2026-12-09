# ProjectGate AI — Comprehensive Technical & Operations Documentation

**Institution**: KLE Technological University, Hubballi  
**Department**: Department of Computer Science & Engineering (Artificial Intelligence) — CSE(AI)  
**Academic Year**: 2026–27  
**Department Head**: Dr. Narayan D. G. (`hod.cseai@kletech.ac.in`)  
**Current Production Version**: `v238` (Google Apps Script V8)

---

## 1. Executive Summary & Platform Identity

**ProjectGate AI** is an enterprise-grade academic capstone management, technical portfolio, and autonomous AI viva defense platform designed specifically for the Department of CSE(AI) at KLE Technological University.

### Core Problems Solved
1. **End-to-End Capstone Lifecycle**: Structured milestone tracking across 5 distinct engineering stages (Stage 0 to Stage 4), enforcing rigorous phase gates from requirements to final deployment.
2. **Autonomous Three-Persona AI Mentor & Viva Defense**: Scalable, disjoint technical viva assessments conducted by Gemini AI across three distinct engineering personas: *Systems Thinking*, *Foundational CS Knowledge*, and *Theme-Based Expertise*.
3. **Evidence Vault & Auditability**: Direct integration with Google Drive and Google Sheets to store immutable design documentation, architectural artifacts, code submissions, and rubric-driven evaluations.
4. **Role-Based Academic Governance**: Comprehensive Role-Based Access Control (RBAC) accommodating Students, Team Leads, Faculty Guides, and the Head of Department (HOD) with granular feature locks and live performance analytics.

---

## 2. System Architecture

```mermaid
flowchart TD
    subgraph Client ["Client Layer (Browser SPA)"]
        SPA["ProjectGate Web App (SPA)"]
        CHUNK["ClientScript Chunks (p1..p5)"]
        ROUTER["Client-side Router & RBAC Guard"]
        MODALS["Audit Modal & Viva Defense Engine"]
    end

    subgraph Serverless ["Compute Layer (Google Apps Script)"]
        DO_GET["doGet() & doPost() Gateway"]
        AUTH["Auth.js / AuthCredentials.js (Salted SHA-256)"]
        MENTOR["Mentor.js (AI Viva Assessment Engine)"]
        DASH["Dashboard.js / Portfolio.js (Stage Gates)"]
        LOCK["LockService Guard (Concurrency Control)"]
    end

    subgraph AI ["AI Engine (Google Gemini API)"]
        M35["gemini-3.5-flash (Primary Engine)"]
        M36["gemini-3.6-flash (Failover Tier 1)"]
        M38["gemini-3.8-flash (Failover Tier 2)"]
    end

    subgraph Storage ["Persistent Storage & Evidence"]
        SHEETS[("Google Sheets Master DB\n(17 Relational Tables)")]
        DRIVE[("Google Drive Evidence Vault\n(Team Isolated Folders)")]
    end

    SPA --> DO_GET
    DO_GET --> AUTH
    DO_GET --> MENTOR
    DO_GET --> DASH
    MENTOR --> LOCK
    DASH --> LOCK
    LOCK --> SHEETS
    DASH --> DRIVE
    MENTOR --> M35
    M35 -. Failover .-> M36
    M36 -. Failover .-> M38
```

### Architectural Pillars
- **Compute**: Serverless execution on Google Apps Script (V8 runtime), deployed as a web application executing as `USER_DEPLOYING` with universal access (`access: ANYONE`).
- **Database**: Relational Google Spreadsheet (`ProjectGate_Master_Database`) accessed via zero-latency batch read/write routines and guarded by `LockService.getScriptLock()` with a 25-second wait window for thread-safe atomicity.
- **Evidence Storage**: Google Drive folder hierarchy (`ProjectGate_CSE_AI_Evidence_Vault`) storing team deliverables partitioned by `Team_{teamId}`.
- **Frontend**: Vanilla JavaScript Single-Page Application (SPA) without third-party framework overhead, partitioned into 5 script chunks (`ClientScript_p1.js` through `p5.js`) to circumvent Apps Script HTML sanitize limits.

---

## 3. Deployments & Environment Configuration

### Google Apps Script Project
- **Script ID**: `1VgYA_JHitlowY1ixBN9mAult1I9TUxlx8RPqOrpIn9PATSttKef-DRvI`
- **Time Zone**: `Asia/Kolkata`
- **OAuth Scopes**:
  - `https://www.googleapis.com/auth/spreadsheets` (Master DB)
  - `https://www.googleapis.com/auth/drive` (Evidence Vault)
  - `https://www.googleapis.com/auth/script.external_request` (Gemini API & external calls)
  - `https://www.googleapis.com/auth/userinfo.email` (Google session authentication)
  - `https://www.googleapis.com/auth/script.send_mail` (Password recovery OTP via Gmail)

### Active Deployment Registry

| Environment | Deployment ID | Current Version | Access URL |
| :--- | :--- | :--- | :--- |
| **Testing Sandbox** | `AKfycbxLuuxueSFY2ZJBuxraMMKEbxm_t0KkTVIG9VJbiZ6mNySBKjAlLcK1FqHU__KtS49m` | `@238` | [Open Sandbox Web App](https://script.google.com/macros/s/AKfycbxLuuxueSFY2ZJBuxraMMKEbxm_t0KkTVIG9VJbiZ6mNySBKjAlLcK1FqHU__KtS49m/exec) |
| **Production** | `AKfycbwTnG4Inh61AoUojw_o6b8OHcoWxB66u1G62PZJed099wQbm4HyK4ZVoPMg09EcEZ_o` | `@238` | [Open Production Web App](https://script.google.com/macros/s/AKfycbwTnG4Inh61AoUojw_o6b8OHcoWxB66u1G62PZJed099wQbm4HyK4ZVoPMg09EcEZ_o/exec) |
| **Development Head**| `AKfycbxY37RQ4RJq85_SR8iN7sMl5A8i4eP2eLFq1WGipNw` | `@HEAD` | Internal Development Stream |

### Build & Deployment Pipeline

Whenever client files or backend scripts are modified, execute the deployment pipeline in order:

```powershell
# 1. Rebuild partitioned client script chunks from source
node _gen_client_scripts.js

# 2. Push all code to Google Apps Script
npx clasp push --force

# 3. Create an immutable version tag
npx clasp version "v236: Description of update"

# 4. Deploy the created version to Sandbox and Production
npx clasp deploy -i AKfycbxLuuxueSFY2ZJBuxraMMKEbxm_t0KkTVIG9VJbiZ6mNySBKjAlLcK1FqHU__KtS49m -V 236 -d "v236: Testing Sandbox"
npx clasp deploy -i AKfycbwTnG4Inh61AoUojw_o6b8OHcoWxB66u1G62PZJed099wQbm4HyK4ZVoPMg09EcEZ_o -V 236 -d "v236: Production"
```

---

## 4. Master Relational Database & Schemas

**Master Spreadsheet ID**: `1LXgIweDzgl-LWgmY70vYtnJN3PL55dOl4Tsl1egx2AU`  
**Direct Sheet Access**: [Google Sheets Master Relational DB](https://docs.google.com/spreadsheets/d/1LXgIweDzgl-LWgmY70vYtnJN3PL55dOl4Tsl1egx2AU/edit)

The database consists of 17 relational sheets initialized automatically with `#0c1938` midnight-blue frozen headers:

### Table Schemas Reference

#### Core Identity & Authentication
- **`Users`**: `user_id`, `login_id`, `role`, `member_role`, `display_name`, `usn`, `faculty_id`, `team_id`, `password_hash`, `password_salt`, `must_change_password`, `status`, `last_login_at`, `created_at`
- **`DepartmentSettings`**: `setting_key`, `setting_value`, `updated_at` (Manages global feature gates, such as `AI_MENTOR_LOCKED`, `STAGE_X_MENTOR_LOCKED`)
- **`AuthAudit`**: `audit_id`, `user_id`, `action`, `detail`, `timestamp`

#### Department & Cohort Management
- **`Students`**: `student_id`, `usn`, `full_name`, `email`, `department`, `semester`, `academic_year`, `status`, `created_at`
- **`Teams`**: `team_id`, `project_title`, `theme_no`, `theme_name`, `department`, `faculty_id`, `faculty_name`, `faculty_email`, `status`, `gate_status`, `academic_year`, `created_at`
- **`TeamMembers`**: `membership_id`, `team_id`, `usn`, `full_name`, `role`, `email`
- **`Faculty`**: `faculty_id`, `full_name`, `email`, `department`, `designation`

#### Capstone Milestone Workflow & Portfolios
- **`StageSubmissions`**: `submission_id`, `team_id`, `stage_number`, `status`, `fields_json`, `created_by_email`, `updated_at`
- **`Reviews`**: `review_id`, `team_id`, `stage_number`, `score`, `rubric_scores_json`, `feedback`, `reviewer_email`, `reviewed_at`
- **`Documents`**: `document_id`, `team_id`, `stage_number`, `document_type`, `file_name`, `drive_file_id`, `drive_url`, `external_url`, `caption`, `uploaded_by_email`, `uploaded_at`
- **`Discussions`**: `message_id`, `team_id`, `sender_email`, `sender_name`, `sender_role`, `message`, `timestamp`

#### Three-Persona AI Mentor & Assessment Engine
- **`QuestionBanks`**: `bankId`, `questionId`, `teamId`, `stage`, `persona`, `type`, `difficulty`, `questionText`, `optionsJson`, `correctIndex`, `explanation`, `expectedAnswer`, `rubricConceptsJson`, `assessmentObjective`, `sourceRef`, `artifactHash`, `createdAt`
- **`StudentAllocations`**: `allocationId`, `bankId`, `teamId`, `studentUsn`, `studentName`, `stage`, `persona`, `assignedMcqIds`, `assignedDescIds`, `mcqScore`, `descScore`, `totalScore`, `status`, `allocatedAt`, `completedAt`
- **`StudentQuestionAttempts`**: `attemptId`, `allocationId`, `questionId`, `studentUsn`, `type`, `attemptNumber`, `responseAnswer`, `isCorrect`, `scoreAwarded`, `conceptMatchesJson`, `progressiveHint`, `submittedAt`
- **`FacultyScoreOverrides`**: `overrideId`, `attemptId`, `studentUsn`, `questionId`, `originalScore`, `newScore`, `facultyEmail`, `reason`, `timestamp`
- **`TestSessions`**, **`TestQuestions`**, **`TestAttempts`**: Legacy assessment tables maintained for retrospective compatibility.

---

## 5. Three-Persona AI Viva Assessment Engine

### Three Pedagogical Personas

| Persona ID | Persona Name | Pedagogical Focus | Core Questions Evaluated |
| :--- | :--- | :--- | :--- |
| `systems` | **Systems Thinking** | Subsystem interaction, end-to-end data pipelines, failure modes, scalability limits, and recovery patterns. | *How components interact, concurrency trade-offs, bottleneck prevention, rollback safety.* |
| `core_cs` | **Foundational CS Knowledge** | Data structures, algorithmic complexity, OS memory/file-system internals, network transport semantics, and state machine consistency. | *Time/space trade-offs, disk I/O, cache locality, locking semantics, synchronization.* |
| `theme` | **Theme-Based Expertise** | Domain-specific architectural patterns, specialized engine designs, query optimization, streaming topologies, and domain data models. | *Specialized indexing, query execution pipelines, streaming event guarantees, schema normalization.* |

### Assessment Lifecycle (v2 quiz flow)

1. **Question bank** (per team + stage + persona): generated once (Gemini, or the offline catalog), sized to the team (5 MCQ + 5 descriptive per member), stored with unique question IDs (`QM_…` / `QD_…`) under a `BK2_…` bank ID, and reused. Repeated questions (same text) and broken MCQs are removed. Every question has a `hint`.
2. **Allocation**: each student gets 5 MCQ + 5 descriptive questions, never the same question twice, and preferring questions no teammate has received (disjoint sets while the bank allows).
3. **Answering**: when the student clicks **Next**, the server grades that question (`submitStudentMcq` / `submitStudentDescriptive`). Up to **3 attempts per question**; re-sending the same answer does not use an attempt; the **best attempt counts**. The student sees right / not yet and a **hint**, never the correct option or model answer.
4. **Submit** (only on question 5): `submitStudentMcqBatch` / `finalizeStudentDescriptive` lock that quiz and reveal correct options, explanations and model answers. MCQ and descriptive quizzes are submitted independently.
5. **Marks**: always derived from the attempt rows. Results show MCQ x/5, descriptive y/5, total /10 and questions attempted /10. Status is *Completed* only when both quizzes are submitted.
6. **Answers**: no word limit (10,000-character cap); blank answers are rejected; answers that only repeat the question score 0.

### Strict Anti-Trivia & Engineering Grounding Standards (v235+)
To eliminate static textbook trivia, the AI prompt enforces:
1. **Explicit Ban on Standard Numbers**: Questions **MUST NOT** ask for document codes, standard numbers (e.g. `IEEE 1016`, `ISO 9001`, `IEEE 830`), or section citation trivia.
2. **Applied Engineering Scenarios Only**: Every question presents a concrete implementation scenario based on the team's project deliverables (e.g., buffer overflows, transaction isolation levels, partition splits, cache eviction policies).
3. **Scoring Bounds**: Exactly **10 Marks Maximum** per persona (5 Marks for MCQ + 5 Marks for Descriptive), normalized across all reporting surfaces to **0–100%**.

---

## 6. AI Multi-Model Architecture & Fallback Strategy

The engine leverages Google Gemini with transparent multi-model fallback to guarantee uninterrupted availability even under quotas or regional rate limits:

```mermaid
flowchart LR
    REQ["Viva Generation / Evaluation Request"] --> M1["gemini-3.5-flash\n(Primary Engine)"]
    M1 -- Success --> OUT["Parsed Assessment Payload"]
    M1 -- Rate Limit / 429 / 503 --> M2["gemini-3.6-flash\n(Tier 1 Fallback)"]
    M2 -- Success --> OUT
    M2 -- Quota Limit / 429 --> M3["gemini-3.8-flash\n(Tier 2 Fallback)"]
    M3 -- Success --> OUT
    M3 -- Exhausted --> OFFLINE["Offline Fallback Catalog\n(Deterministic Engineering Scenarios)"]
    OFFLINE --> OUT
```

### Key Management Hierarchy
1. **Server Script Properties**: Primary key stored under `GEMINI_API_KEY` in Google Apps Script Script Properties.
2. **Team API Key Pool**: Students and faculty can register alternative keys in the **AI Settings** tab (`saveTeamApiKey`), which automatically load if the server key reaches quota.
3. **Diagnostic Connection Health**: The `getGeminiConnectionStatus` endpoint inspects the active key, runs a synthetic generation probe against the fallback model stack, and reports pool health to the user.

---

## 7. Role-Based Access Control (RBAC) & Security

ProjectGate AI implements strict multi-role authorization both at the client routing layer and server-side entry points:

### Academic Role Matrix

| Capability / Resource | Student | Team Lead | Faculty Guide | Head of Department (HOD) |
| :--- | :---: | :---: | :---: | :---: |
| **View Assigned Capstone Project** | ✅ (Own) | ✅ (Own) | ✅ (Guided Teams) | ✅ (All 33 Teams) |
| **Edit Stage Deliverables (0–4)** | ❌ | ✅ | ❌ | ✅ |
| **Upload Evidence / Architecture Docs**| ✅ | ✅ | ❌ | ✅ |
| **Review & Grade Deliverables** | ❌ | ❌ | ✅ | ✅ |
| **Attempt AI Viva Defense** | ✅ | ✅ | ❌ | ❌ |
| **View Viva Defense Gradebook** | ✅ (Own) | ✅ (Own) | ✅ (Guided Teams) | ✅ (All 33 Teams) |
| **Inspect Individual Viva Question Audits**| ✅ (Own) | ✅ (Own) | ✅ (Guided Teams) | ✅ (All 33 Teams) |
| **Override Descriptive Viva Scores** | ❌ | ❌ | ✅ | ✅ |
| **Global Stage Lock / Unlock** | ❌ | ❌ | ❌ | ✅ |
| **Clear / Reset Assessment Database** | ❌ | ❌ | ❌ | ✅ (Requires Secret Key) |

### Authentication & Session Security
The web app runs as the deployer with access `ANYONE`, so Google does not identify visitors. All identity therefore comes from a **server-signed session token**:

1. `authenticateUser` checks the password on the server and returns a token (HMAC-SHA256, signed with the `SESSION_SIGNING_SECRET` script property, valid 12 hours).
2. The client sends the token with every `apiDispatcher` call. The server rebuilds the caller's role, USN, team and faculty ID from the token. **Role, email, USN, team and sandbox flags in the request payload are never trusted.**
3. Every action is checked against `ACTION_POLICY_` in `Security.js` (default deny). Team-scoped actions also call `assertTeamAccess_`: students reach only their own team, faculty only teams they guide, HOD everything.
4. Only `doGet`, `include`, `loadPageHtml`, `loadClientAppBundle` and `apiDispatcher` are callable from the browser. Every other server function ends in `_` (private in Apps Script). Editor maintenance functions (`clearAllStudentAssessmentData`, `applyDivisionAUSNUpdates`, `authorizeMailApp`) refuse to run unless the script owner runs them from the editor.

Passwords:
- **Hashing**: salted SHA-256 in the `Users` sheet.
- **Default password** (`12345` students, `cseai@123` staff) works **only until the user sets their own password**. Login aliases (`hod`, `emp_hod_01`, faculty ID) map to one canonical account, so an alias cannot fall back to the default.
- **Throttling**: 10 failed logins lock the identifier for 15 minutes; failure messages do not reveal whether an account exists.
- **Password change**: current password + a 6-digit code (generated from a cryptographic UUID) e-mailed to the institutional address. The code is never returned in any response and is invalidated after 5 wrong guesses. New passwords need at least 8 characters and must not be a default password.
- A token stays valid until it expires (12 h) even after a password change. Rotate `SESSION_SIGNING_SECRET` to sign everyone out immediately.

### Required Script Properties
| Property | Purpose |
| :--- | :--- |
| `SESSION_SIGNING_SECRET` | Created automatically on first login. Delete/rotate it to invalidate all sessions. |
| `ADMIN_RESET_KEY` | Optional. A long random string (16+ characters) that enables the runbook reset URL. Without it, only an HOD session can clear data. |
| `GEMINI_API_KEY` | Server Gemini key. |
| `FEATURE_AI_MENTOR_ENABLED` | `true` opens the AI Mentor in production (HOD toggle). |

---

## 8. Server Actions & API Reference

All client-server interactions funnel through the central router `callServer(action, payload)` in `Code.js`:

### Authentication & Account
- `loginUser(identifier, password)`: Validates credentials, verifies role, records timestamp in `Users` and returns session token.
- `changePassword(oldPass, newPass)`: Changes password and unsets `must_change_password`.
- `sendPasswordResetCode(identifier, currentPassword)`: Dispatches 6-digit verification code.
- `saveNewPasswordWithVerification(identifier, code, newPassword)`: Updates password with valid OTP.

### Portfolio & Stage Submissions
- `getProjectsForRole()`: Returns projects scoped to user authorization level.
- `getTeamPortfolio(teamId)`: Retrieves full milestone history, uploaded documents, reviews, and rubric scores.
- `saveStageSubmission(teamId, stage, fieldsJson)`: Stores milestone submission draft or final submission.
- `uploadDocumentFile(payload)`: Uploads base64 encoded document to Google Drive Evidence Vault and links record in `Documents`.

### AI Mentor & Viva Defense
- `getStudentPersonaAssessment(payload)`: Fetches or creates question bank and assigns 5+5 disjoint allocation.
- `submitStudentMcqBatch(payload)`: Submits all MCQ responses simultaneously, calculates score, records attempt log, and marks status as `completed`.
- `submitStudentDescriptive(payload)`: Evaluates descriptive answer against key concepts and awards marks (0.0, 0.5, 1.0).
- `getAssessmentResults(payload)`: Generates comprehensive department or team gradebook with full per-question audit trails.
- `overrideFacultyDescriptiveScore(payload)`: Allows guides and HOD to manually update descriptive evaluation with justification.

### Administrative & Maintenance
- `getAssessmentDebugDump()`: Returns full row counts and recent rows across all assessment sheets for diagnostics (HOD only).
- `adminClearAllAssessmentData()`: Resets `StudentAllocations`, `StudentQuestionAttempts`, and `QuestionBanks` (HOD session, or the `ADMIN_RESET_KEY` script property).
- `adminClearQuestionBanks()`: Clears cached question banks while preserving student scores.
- `connectExistingSheet(sheetId)`: Repoints application to a new Google Spreadsheet and initializes schemas.

---

## 9. Operations Runbook & Maintenance

### 1. Clearing Student Attempts for a Fresh Exam
Choose one:
- **Apps Script editor (recommended)**: run `clearAllStudentAssessmentData` from the Run menu as the script owner.
- **Web runbook URL**: set the `ADMIN_RESET_KEY` script property to a long random value, then open
  `<deployment-url>/exec?action=adminClearAllAssessmentData&key=<ADMIN_RESET_KEY>`.
  Change the key after use: URLs end up in browser history and logs.

Verify the returned JSON confirms `rowsDeleted` across `StudentAllocations`, `StudentQuestionAttempts`, and `QuestionBanks`.

### 2. Monitoring Assessment Synchronisation
If an assessment attempt is reported missing from the HOD dashboard:
1. Sign in as HOD and call `getAssessmentDebugDump` (HOD-only), or inspect the `StudentAllocations` sheet directly.
2. Check that `status === "completed"` and that the student's USN and team ID are correct.
3. In the HOD Gradebook UI, click **↻ Refresh Data**.

### 3. Account and roster administration (HOD → Admin page)
- **Reset a User's Password**: resets to the default, signs the user out everywhere, clears login lockout.
- **Sync Roster & Faculty to Sheets**: copies the official cohort into the Teams / TeamMembers / Faculty sheets and fixes faculty IDs and e-mails to the canonical directory (`FAC-01`…). Preview first; safe to repeat. Also available to the script owner in the editor as `migrateRosterToSheets(true)`.
- Changing a password signs out the user's other sessions (session version in the `Users` sheet).

### 4. Running the test suite
```powershell
node --test tests/security.test.js tests/viva.test.js tests/accounts.test.js
```
The suite loads the real server files into an in-memory Apps Script mock (`tests/gas_harness.js`) and checks the authorization policy, session tokens, team scoping, MCQ resubmission, locking and the OTP flow.

---
*Documentation compiled for KLE Technological University, Department of CSE(AI).*  
*ProjectGate AI Technical Architecture Reference — 2026–27.*
