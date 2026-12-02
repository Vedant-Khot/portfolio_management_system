# Portfolio edits — Sheets & Drive setup

## One-time (HOD / deployer)

1. Open the Apps Script project and **Run** `initializeMasterDatabase` (or use **Admin → Connect Sheet** in the web app).
2. After `clasp push`, open the web app URL and **approve OAuth** when prompted (Spreadsheets + Drive scopes in `appsscript.json`).
3. Optional: **Admin → Populate 31-Team Cohort** to seed the `Teams` / `TeamMembers` tabs.

## Data flow

- **Stage 0–4 forms** → `StageSubmissions` sheet (`fields_json` column).
- **Images & docs** → `ProjectGate_CSE_AI_Evidence_Vault/Team_{id}/` in Drive + `Documents` sheet.
- **Load on refresh** → `getTeamPortfolio` merges latest submission per stage and all team documents.

## Regenerate client bundle after UI edits

```powershell
node _gen_client_scripts.js
clasp push --force
clasp deploy -i <DEPLOYMENT_ID> -d "Portfolio Sheets/Drive"
```

Edit [`client_app.source.js`](client_app.source.js), not `ClientScript_p*.js` directly.