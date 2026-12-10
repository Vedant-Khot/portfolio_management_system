/**
 * Loads the real client app (client_app.source.js) in Node with a minimal fake page,
 * so dashboards and pages can be rendered and inspected in tests.
 *
 * opts.storage : initial localStorage contents (e.g. to simulate a stale cache)
 * opts.respond : function(request) -> data, to answer google.script.run calls
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function loadClientApp(opts = {}) {
  const code = fs.readFileSync(path.join(__dirname, "..", "client_app.source.js"), "utf8");
  const els = {};
  const mk = id => ({
    id, style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    appendChild() {}, removeChild() {}, addEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    querySelector() { return null; }, querySelectorAll() { return []; }, innerHTML: "", textContent: "", value: "",
    dataset: {}, focus() {}, scrollIntoView() {}, getBoundingClientRect() { return {}; }
  });
  const store = Object.assign({}, opts.storage || {});
  const storage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    key: i => Object.keys(store)[i] || null,
    get length() { return Object.keys(store).length; }
  };
  const calls = [];
  let handlers = {};
  const runner = {
    withSuccessHandler(fn) { handlers.ok = fn; return runner; },
    withFailureHandler(fn) { handlers.fail = fn; return runner; },
    apiDispatcher(req) {
      calls.push(req);
      const h = handlers;
      handlers = {};
      if (!opts.respond) return;
      const data = opts.respond(req);
      if (data !== undefined) Promise.resolve().then(() => h.ok && h.ok({ success: true, data: data }));
    },
    loadPageHtml() {}
  };
  const win = {
    console, setTimeout: (fn) => { if (opts.runTimers && typeof fn === "function") Promise.resolve().then(fn); return 0; },
    clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {}, innerWidth: 1400, scrollTo() {}, requestAnimationFrame: () => 0,
    location: { search: "", href: "", hash: "", pathname: "" }, history: { replaceState() {}, pushState() {} },
    navigator: { userAgent: "node" }, matchMedia: () => ({ matches: false, addEventListener() {} }),
    localStorage: storage, sessionStorage: storage, SafeStorage: storage, confirm: () => true, alert() {},
    google: { script: { run: runner } }
  };
  win.document = {
    getElementById: id => els[id] || (els[id] = mk(id)), createElement: () => mk(), querySelector: () => null,
    querySelectorAll: () => [], addEventListener() {}, body: mk("body"), documentElement: mk("html"), head: mk("head"), title: ""
  };
  win.window = win;
  win.PG_PROCTORING_ON = true; // proctoring is paused in the app; its tests still run it
  win.self = win;
  vm.createContext(win);
  vm.runInContext(code, win, { filename: "client_app.source.js" });
  const html = () => String((els["main-view"] || {}).innerHTML || "");
  const text = () => html().replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  const nav = () => String((els["sidebar-nav"] || {}).innerHTML || "");
  return { win, els, calls, text, html, nav, store };
}

module.exports = { loadClientApp };
