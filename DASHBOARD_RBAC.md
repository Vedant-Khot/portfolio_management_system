# Role dashboards & access

## Student / Team Lead — `student-dashboard`

- **See only** the mini-project tied to login USN (or session `teamId`).
- **My Team & Progress**: stage 0–4 status, journey / portfolio / evidence shortcuts.
- **No team on roster**: empty state; **Team Lead** can open **Register Project**; other students contact their lead.
- **Team Lead** is determined by `Users.member_role` / roster `TeamMembers.role` containing “Lead”, or explicit `Team Lead` role after login.

## Faculty — `faculty-dashboard`

- Lists **all teams** where `Teams.faculty_email` / `Faculty.faculty_id` matches the logged-in guide.
- Progress pills per stage, pending submission count, links to **Review** and **Portfolio**.
- No department-wide theme browser (HOD only).

## HOD — `hod-dashboard` (+ `department`)

- Full **6 themes**, filters, cohort table — same as department oversight view.
- Admin, allocation, all teams.

## Navigation

| Role | Primary dashboard | Other nav (sidebar) |
|------|-------------------|---------------------|
| Student | student-dashboard | portfolio, journey, evidence, discussion, mentor |
| Team Lead | student-dashboard | + register |
| Faculty | faculty-dashboard | review, portfolio, discussion, mentor |
| HOD | hod-dashboard | department, admin, review, portfolio, mentor, allocation |
| Guest | overview | portfolio (read-only) |

`switchPage` blocks routes not listed for the current role.

## Login identifiers

- **Student / Team Lead**: USN (e.g. `01FE24BCI028`)
- **Faculty**: institutional email only
- **HOD**: `hod.cseai@kletech.ac.in`
- Default password (when `Users` sheet enabled): **12345**, change on first login

## Implementation files

- UI: [`client_app.source.js`](client_app.source.js) — `getProjectsForRole`, dashboard renderers, `ROLE_PAGES`
- Auth overlay: [`AuthCredentials.js`](AuthCredentials.js) — `Users` sheet, `landingPageForRole_`
- Schema: [`Database.js`](Database.js) — `Users`, `DepartmentSettings`, `AuthAudit`

After editing client: `node _gen_client_scripts.js` then `clasp push`.