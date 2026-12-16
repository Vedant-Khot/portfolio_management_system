/**
 * Reads a team's public GitHub repository for the code viva:
 * file list, README, schema/SQL files and a few main source files, trimmed to a summary for the AI.
 * Optional Script Property GITHUB_TOKEN raises GitHub's limit from 60 to 5,000 requests per hour
 * (without it all Google servers share the 60).
 */

var GH_CACHE_SECONDS_ = 6 * 60 * 60;
var GH_MAX_FILE_CHARS_ = 8000;
var GH_MAX_TOTAL_CHARS_ = 40000; // more makes every AI call slower
var GH_MAX_SOURCE_FILES_ = 8;
var GH_SKIP_DIR_ = /(^|\/)(node_modules|vendor|dist|build|out|target|bin|obj|\.git|\.next|\.idea|\.vscode|__pycache__|venv|\.venv|env|coverage)\//i;
var GH_SKIP_FILE_ = /(\.min\.(js|css)$|package-lock\.json$|yarn\.lock$|pnpm-lock\.yaml$|\.(png|jpe?g|gif|svg|ico|pdf|zip|jar|class|exe|dll|so|woff2?|ttf|mp4|mp3|pyc|ipynb)$)/i;
var GH_SOURCE_EXT_ = /\.(py|js|ts|jsx|tsx|java|c|cc|cpp|h|hpp|cs|go|rs|kt|php|rb|dart|swift|scala|gs)$/i;

/** "https://github.com/Owner/Repo(.git)(/tree/...)" -> { owner, repo }, else null. */
function parseGithubRepo_(url) {
  var m = String(url || "").trim().match(/github\.com[\/:]([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?(?:[\/?#].*)?$/i);
  return m ? { owner: m[1], repo: m[2] } : null;
}

/** The team's repository link: portfolio github_url, else the Stage 3 "repo" field (saved or imported). */
function teamRepoUrl_(teamId) {
  var port = null;
  try { port = getTeamPortfolio_(teamId); } catch (e) {}
  var url = port && port.github_url;
  if (!url && port && port.stages) {
    var s3 = port.stages[3] || port.stages["3"] || {};
    url = s3.fields && s3.fields.repo;
  }
  if (!url) {
    try {
      var latest = getLatestSubmissionRowsForTeam_(resolveTeamId_(teamId));
      if (latest && latest["3"] && latest["3"].row) url = (JSON.parse(latest["3"].row[4] || "{}") || {}).repo;
    } catch (e2) {}
  }
  return String(url || "").trim();
}

function githubRequest_(path, raw) {
  var headers = { Accept: raw ? "application/vnd.github.raw" : "application/vnd.github+json" };
  var token = PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN");
  if (token) headers.Authorization = "Bearer " + token;
  return { url: "https://api.github.com" + path, method: "get", headers: headers, muteHttpExceptions: true };
}

function githubError_(code) {
  if (code === 404) return "repository not found or private";
  if (code === 403 || code === 429) return "GitHub request limit reached (add GITHUB_TOKEN)";
  if (code === 401) return "GITHUB_TOKEN is invalid";
  return "GitHub error " + code;
}

/** README first, then schema/SQL/model files, then entry points, then the largest other source files. */
function pickRepoFiles_(tree) {
  var files = tree.filter(function (t) {
    return t.type === "blob" && !GH_SKIP_DIR_.test(t.path) && !GH_SKIP_FILE_.test(t.path);
  });
  var base = function (p) { return p.split("/").pop().toLowerCase(); };
  var readme = files.filter(function (t) { return /^readme(\.|$)/.test(base(t.path)); })
    .sort(function (a, b) { return a.path.split("/").length - b.path.split("/").length; }).slice(0, 1);
  var schema = files.filter(function (t) {
    return /\.sql$|\.prisma$/i.test(t.path) || /^(schema|models?|entities|database|db)\.[a-z]+$/.test(base(t.path));
  }).slice(0, 3);
  var taken = {};
  readme.concat(schema).forEach(function (t) { taken[t.path] = true; });
  var sources = files.filter(function (t) { return GH_SOURCE_EXT_.test(t.path) && !taken[t.path]; });
  // Files that hold the team's own logic (where algorithms live) first, then entry points, then the largest
  var logic = /(service|util|helper|algo|sort|search|queue|stack|sched|manager|engine|core|logic|process|handler|controller|repository|dao|store|cache|index|graph|match|alloc|book|order)/i;
  var rank = function (t) { return logic.test(t.path) ? 0 : /^(main|app|index|server|manage|program)\.[a-z]+$/.test(base(t.path)) ? 1 : 2; };
  sources.sort(function (a, b) { return rank(a) - rank(b) || (b.size || 0) - (a.size || 0); });
  return { readme: readme, schema: schema, sources: sources.slice(0, GH_MAX_SOURCE_FILES_) };
}

/**
 * Reads the team's repository (kept 6 hours per team).
 * Returns { ok, url, owner, repo, branch, fileCount, files:[paths read], summary } or { ok:false, url, error }.
 */
function readTeamRepo_(teamId, forceFresh) {
  var url = teamRepoUrl_(teamId);
  if (!url) return { ok: false, url: "", error: "no repository link saved" };
  var gh = parseGithubRepo_(url);
  if (!gh) return { ok: false, url: url, error: "not a GitHub repository link" };

  var cacheKey = "gh_repo_" + stableHash_(gh.owner.toLowerCase() + "/" + gh.repo.toLowerCase());
  var cache = CacheService.getScriptCache();
  if (!forceFresh) {
    var hit = cache.get(cacheKey);
    if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  }

  var base = "/repos/" + gh.owner + "/" + gh.repo;
  var infoReq = githubRequest_(base);
  var info = UrlFetchApp.fetch(infoReq.url, infoReq);
  if (info.getResponseCode() !== 200) return { ok: false, url: url, error: githubError_(info.getResponseCode()) };
  var branch = JSON.parse(info.getContentText()).default_branch || "main";

  var treeReq = githubRequest_(base + "/git/trees/" + encodeURIComponent(branch) + "?recursive=1");
  var treeRes = UrlFetchApp.fetch(treeReq.url, treeReq);
  if (treeRes.getResponseCode() !== 200) return { ok: false, url: url, error: githubError_(treeRes.getResponseCode()) };
  var tree = JSON.parse(treeRes.getContentText()).tree || [];
  if (!tree.length) return { ok: false, url: url, error: "repository is empty" };

  var pick = pickRepoFiles_(tree);
  var chosen = pick.readme.concat(pick.schema, pick.sources);
  var bodies = chosen.length ? UrlFetchApp.fetchAll(chosen.map(function (t) {
    return githubRequest_(base + "/contents/" + t.path.split("/").map(encodeURIComponent).join("/") + "?ref=" + encodeURIComponent(branch), true);
  })) : [];

  var listed = tree.filter(function (t) { return t.type === "blob" && !GH_SKIP_DIR_.test(t.path); })
    .map(function (t) { return t.path; });
  var parts = ["=== REPOSITORY " + gh.owner + "/" + gh.repo + " (branch " + branch + ", " + listed.length + " files) ===",
    "File tree:\n" + listed.slice(0, 200).join("\n") + (listed.length > 200 ? "\n... (" + (listed.length - 200) + " more)" : "")];
  var read = [];
  var total = parts.join("\n\n").length;
  for (var i = 0; i < chosen.length; i++) {
    if (bodies[i].getResponseCode() !== 200) continue;
    var text = bodies[i].getContentText();
    if (text.length > GH_MAX_FILE_CHARS_) text = text.slice(0, GH_MAX_FILE_CHARS_) + "\n... (file cut here)";
    var block = "=== FILE " + chosen[i].path + " ===\n" + text;
    if (total + block.length > GH_MAX_TOTAL_CHARS_) continue; // a smaller file may still fit
    parts.push(block);
    read.push(chosen[i].path);
    total += block.length;
  }

  var result = { ok: true, url: url, owner: gh.owner, repo: gh.repo, branch: branch, fileCount: listed.length,
    files: read, summary: parts.join("\n\n") };
  try { cache.put(cacheKey, JSON.stringify(result), GH_CACHE_SECONDS_); } catch (ce) {} // over 100 KB: just not kept
  return result;
}

/** Editor: lists every team's repository link and whether it can be read. */
function checkTeamRepos() {
  assertOwnerContext_();
  var seen = {}, lines = [], ok = 0, bad = 0;
  getCohortProjects_().forEach(function (p) {
    var tid = String((p.team && p.team.team_id) || p.teamId || p.owner_id || p.id || "").trim();
    if (!tid || seen[tid]) return;
    seen[tid] = true;
    var r;
    try { r = readTeamRepo_(tid, true); } catch (e) { r = { ok: false, url: "", error: String(e.message || e) }; }
    if (r.ok) { ok++; lines.push("OK   " + tid + "  " + r.owner + "/" + r.repo + "  " + r.fileCount + " files, read: " + r.files.join(", ")); }
    else { bad++; lines.push("FAIL " + tid + "  " + (r.url || "-") + "  " + r.error); }
  });
  var out = "Repositories readable: " + ok + ", not readable: " + bad +
    (PropertiesService.getScriptProperties().getProperty("GITHUB_TOKEN") ? "" : " (no GITHUB_TOKEN set)") + "\n" + lines.join("\n");
  Logger.log(out);
  return out;
}
