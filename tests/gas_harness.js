/**
 * Minimal in-memory Google Apps Script runtime for testing the server code with Node.
 * Loads every server .js file into one shared global context (as Apps Script does)
 * and provides fakes for the services those files touch.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const SERVER_FILES = [
  "Database.js", "Security.js", "Auth.js", "AuthCredentials.js", "Department.js",
  "Portfolio.js", "Dashboard.js", "Mentor.js", "ClearAssessmentData.js",
  "Roster.js", "Code.js", "GitHub.js", "CodingTest.js", "RepoQuestions.js"
];

// Counts spreadsheet API calls (each is a network round-trip in real Apps Script).
// Stand-in for the AI question bank: tests/fixtures/question_catalog.json with the project title filled in.
const CATALOG = fs.readFileSync(path.join(__dirname, "fixtures", "question_catalog.json"), "utf8");
function fixtureBank(teamId, stage, personaId, info) {
  const fill = v => JSON.stringify(String(v)).slice(1, -1);
  const cat = JSON.parse(CATALOG.split("{{title}}").join(fill((info && info.title) || "Project " + teamId))
    .split("{{theme}}").join(fill((info && info.theme) || "Computer Science")));
  const data = cat[personaId] || cat.systems;
  const mcqs = [], descs = [];
  for (const diff of ["simple", "medium", "complex"]) {
    (data.mcqs[diff] || []).forEach((item, i) => {
      const opts = item.opts.slice(1);
      opts.splice(i % 4, 0, item.opts[0]); // correct option moved to position i % 4
      mcqs.push({ difficulty: diff, questionText: item.text, optionsJson: JSON.stringify(opts), correctIndex: i % 4,
        explanation: item.exp, assessmentObjective: item.obj, sourceRef: "Stage " + stage + " fixture" });
    });
    (data.descs[diff] || []).forEach(d => descs.push({ difficulty: diff, questionText: d.text, optionsJson: "[]", correctIndex: -1,
      expectedAnswer: d.ans, rubricConceptsJson: JSON.stringify(d.concepts), assessmentObjective: d.obj, sourceRef: "Stage " + stage + " fixture" }));
  }
  return { mcqs, descs };
}

const STATS = { calls: 0, opens: 0, reads: 0, writes: 0 };
function resetStats() { STATS.calls = STATS.opens = STATS.reads = STATS.writes = 0; }

const toSigned = buf => Array.from(buf, b => (b > 127 ? b - 256 : b));
const toBuffer = data => (typeof data === "string" ? Buffer.from(data, "utf8") : Buffer.from(data.map(b => b & 255)));

class FakeRange {
  constructor(sheet, row, col, numRows, numCols) {
    Object.assign(this, { sheet, row, col, numRows: numRows || 1, numCols: numCols || 1 });
  }
  setValues(values) {
    STATS.calls++; STATS.writes++;
    values.forEach((vals, r) => vals.forEach((v, c) => this.sheet._set(this.row + r, this.col + c, v)));
    return this;
  }
  clearContent() { for (let r = 0; r < this.numRows; r++) for (let c = 0; c < this.numCols; c++) this.sheet._set(this.row + r, this.col + c, ""); return this; }
  setValue(v) { STATS.calls++; STATS.writes++; this.sheet._set(this.row, this.col, v); return this; }
  getValues() {
    STATS.calls++; STATS.reads++;
    const out = [];
    for (let r = 0; r < this.numRows; r++) {
      const line = [];
      for (let c = 0; c < this.numCols; c++) line.push(this.sheet._get(this.row + r, this.col + c));
      out.push(line);
    }
    return out;
  }
  getValue() { STATS.calls++; STATS.reads++; return this.sheet._get(this.row, this.col); }
  setBackground() { return this; }
  setFontColor() { return this; }
  setFontWeight() { return this; }
}

class FakeSheet {
  constructor(name) { this.name = name; this.rows = []; }
  _set(r, c, v) {
    while (this.rows.length < r) this.rows.push([]);
    const line = this.rows[r - 1];
    while (line.length < c) line.push("");
    line[c - 1] = v;
  }
  _get(r, c) { const line = this.rows[r - 1] || []; return line[c - 1] === undefined ? "" : line[c - 1]; }
  getName() { return this.name; }
  getLastRow() { STATS.calls++; return this.rows.length; }
  getLastColumn() { return this.rows.reduce((m, r) => Math.max(m, r.length), 0); }
  getRange(r, c, nr, nc) { return new FakeRange(this, r, c, nr, nc); }
  getDataRange() { return new FakeRange(this, 1, 1, this.getLastRow(), this.getLastColumn()); }
  appendRow(vals) { STATS.calls++; STATS.writes++; this.rows.push(vals.slice()); return this; }
  deleteRows(start, count) { this.rows.splice(start - 1, count); }
  deleteRow(r) { this.rows.splice(r - 1, 1); }
  clearContents() { this.rows = []; return this; }
  setFrozenRows() {}
  copyTo(ss) {
    if (ss.failCopy) throw new Error("copy failed");
    const c = new FakeSheet("Copy of " + this.name);
    c.rows = this.rows.map(r => r.slice());
    c._ss = ss;
    ss.sheets[c.name] = c;
    return c;
  }
  setName(n) {
    if (this._ss) { delete this._ss.sheets[this.name]; this._ss.sheets[n] = this; }
    this.name = n;
    return this;
  }
}

class FakeSpreadsheet {
  constructor(id) { this.id = id; this.sheets = {}; }
  getSheetByName(n) { STATS.calls++; const s = this.sheets[n] || null; if (s) s._ss = this; return s; }
  insertSheet(n) { this.sheets[n] = new FakeSheet(n); this.sheets[n]._ss = this; return this.sheets[n]; }
  getSheets() { return Object.values(this.sheets).map(s => { s._ss = this; return s; }); }
  getId() { return this.id; }
  getName() { return "Master DB"; }
  getUrl() { return "https://docs.google.com/spreadsheets/d/" + this.id; }
}

function createGas(options = {}) {
  const props = new Map(Object.entries(options.scriptProperties || {}));
  const cache = new Map();
  const mail = [];
  const lockState = { available: true, tryLockCalls: 0 };
  const session = { active: options.activeUser || "", effective: options.effectiveUser || "owner@example.com" };
  const ss = new FakeSpreadsheet("TEST_SHEET");
  props.set("MASTER_SHEET_ID", "TEST_SHEET");

  const triggers = [];
  const ctx = {
    console,
    Logger: { log() {} },
    HtmlService: {
      createHtmlOutputFromFile: name => {
        const file = path.join(ROOT, String(name).replace(/\.html$/i, "") + ".html");
        const text = fs.readFileSync(file, "utf8");
        return { getContent: () => text };
      }
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => (props.has(k) ? props.get(k) : null),
        getProperties: () => Object.fromEntries(props),
        setProperty: (k, v) => { props.set(k, String(v)); },
        deleteProperty: k => { props.delete(k); }
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: k => (cache.has(k) ? cache.get(k) : null),
        put: (k, v) => { cache.set(k, String(v)); },
        remove: k => { cache.delete(k); },
        getAll: keys => { STATS.calls++; const o = {}; keys.forEach(k => { if (cache.has(k)) o[k] = cache.get(k); }); return o; },
        putAll: obj => { STATS.calls++; Object.keys(obj).forEach(k => cache.set(k, String(obj[k]))); }
      })
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => { lockState.tryLockCalls++; return lockState.available; },
        releaseLock: () => {}
      })
    },
    Utilities: {
      formatDate: (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace("T", "_").slice(0, 13),
      getUuid: () => crypto.randomUUID(),
      DigestAlgorithm: { SHA_256: "sha256", MD5: "md5" },
      Charset: { UTF_8: "utf8" },
      computeDigest: (alg, value) => toSigned(crypto.createHash(alg).update(toBuffer(value)).digest()),
      computeHmacSha256Signature: (value, key) => toSigned(crypto.createHmac("sha256", toBuffer(key)).update(toBuffer(value)).digest()),
      base64EncodeWebSafe: data => toBuffer(data).toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
      base64DecodeWebSafe: str => toSigned(Buffer.from(String(str).replace(/-/g, "+").replace(/_/g, "/"), "base64")),
      base64Decode: str => toSigned(Buffer.from(String(str), "base64")),
      newBlob: bytes => ({ getDataAsString: () => toBuffer(bytes).toString("utf8") }),
      sleep: () => {}
    },
    SpreadsheetApp: {
      openById: id => { STATS.calls++; STATS.opens++; if (id !== ss.id) throw new Error("no sheet " + id); return ss; },
      open: () => ss,
      create: () => ss,
      flush: () => {}
    },
    DriveApp: {
      getFilesByName: () => ({ hasNext: () => false }),
      getFoldersByName: () => ({ hasNext: () => false }),
      Access: {}, Permission: {}
    },
    Session: {
      getActiveUser: () => ({ getEmail: () => session.active }),
      getEffectiveUser: () => ({ getEmail: () => session.effective })
    },
    MailApp: {
      // options.mailError: make sending fail with that message; options.mailQuota: remaining quota
      sendEmail: msg => { if (options.mailError) throw new Error(options.mailError); mail.push(msg); },
      getRemainingDailyQuota: () => (options.mailQuota !== undefined ? options.mailQuota : 100)
    },
    ScriptApp: {
      getService: () => ({ getUrl: () => options.serviceUrl || "https://script.google.com/macros/s/PRODUCTION/exec" }),
      getProjectTriggers: () => triggers.slice(),
      newTrigger: h => { const t = { getHandlerFunction: () => h }; const b = { timeBased: () => b, everyMinutes: () => b, create: () => { triggers.push(t); return t; } }; return b; },
      deleteTrigger: t => { const i = triggers.indexOf(t); if (i >= 0) triggers.splice(i, 1); }
    },
    UrlFetchApp: {
      fetch: () => { throw new Error("network disabled in tests"); },
      fetchAll: () => { throw new Error("network disabled in tests"); }
    }
  };
  vm.createContext(ctx);
  for (const f of SERVER_FILES) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
  }
  // Tests have no AI: banks come from a fixed catalog. Tests of the real AI path restore __realGenerateBankWithAi_.
  ctx.__realGenerateBankWithAi_ = ctx.generateBankWithAi_;
  ctx.generateBankWithAi_ = (tid, stg, pid, stageInfo) => fixtureBank(tid, stg, pid, stageInfo);
  // Gemini keys live in the ApiKeys sheet: keys given the old way (GEMINI_API_KEY, TEAM_KEYS_*) are moved
  // there by the real owner migration, as in production.
  const migrateKeys = () => {
    const before = session.active;
    session.active = session.effective;
    try { ctx.migrateGeminiKeysToSheet(); } finally { session.active = before; ctx.clearTableMemo_(); }
  };
  if ([...props.keys()].some(k => k === "GEMINI_API_KEY" || k.startsWith("TEAM_KEYS_"))) migrateKeys();
  return { ctx, ss, props, cache, mail, triggers, lockState, session, migrateKeys };
}

module.exports = { createGas, SERVER_FILES, ROOT, STATS, resetStats };
