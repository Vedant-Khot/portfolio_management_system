/**
 * Build the files the server reads on demand (they are not loaded as server code on every request):
 *   client_bundle.html   <- client_app.source.js         (browser code)
 *   seed_data.html       <- seed_data.source.json        (built-in cohort seed)
 *   rag_mentor_page.html <- rag_mentor.html              (AI Mentor page; served raw, HtmlService broke its scripts)
 * Each is stored as "<length>:<base64>". Base64 contains nothing HtmlService can interpret (raw
 * JavaScript/JSON with HTML snippets came back truncated), and the length catches a damaged copy.
 * Usage: node _gen_client_scripts.js
 */
const fs = require("fs");
const path = require("path");

const FILES = [
  ["client_app.source.js", "client_bundle.html"],
  ["seed_data.source.json", "seed_data.html"],
  ["rag_mentor.html", "rag_mentor_page.html"]
];

for (const [src, out] of FILES) {
  const text = fs.readFileSync(path.join(__dirname, src), "utf8");
  if (src.endsWith(".json")) JSON.parse(text); // fail early on broken JSON
  fs.writeFileSync(path.join(__dirname, out), text.length + ":" + Buffer.from(text, "utf8").toString("base64") + "\n");
  console.log(out + ": " + Math.round(text.length / 1024) + " KB");
}
