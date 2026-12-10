const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

function setup(props) {
  const gas = createGas({ scriptProperties: props || {} });
  gas.sent = [];
  gas.ctx.UrlFetchApp = {
    fetchAll(reqs) {
      return reqs.map((r) => {
        gas.sent.push(r.url);
        const groq = /groq\.com/.test(r.url);
        const body = groq ? JSON.stringify({ choices: [{ message: { content: '{"answer":"from groq"}' } }] }) : '{"error":{"message":"overloaded"}}';
        return { getResponseCode: () => groq ? 200 : 503, getContentText: () => body };
      });
    }
  };
  return gas;
}
const payload = { contents: [{ role: "user", parts: [{ text: "hi" }] }], generationConfig: { responseMimeType: "application/json", responseSchema: { type: "OBJECT" } } };
const KEY = "k".repeat(39);

test("Groq answers only after every Gemini model failed, in Gemini's response shape", () => {
  const gas = setup({ GROQ_API_KEY: "gsk_test" });
  const r = gas.ctx.callGeminiParallel_([payload], KEY, {})[0];
  assert.equal(r.ok, true);
  assert.match(r.model, /^groq:/);
  assert.deepEqual({ ...gas.ctx.parseGeminiJson_(r.text) }, { answer: "from groq" });
  const gemini = gas.sent.filter((u) => /googleapis/.test(u)).length;
  assert.ok(gemini >= 3, "all Gemini models tried first");
  assert.match(gas.sent[gas.sent.length - 1], /groq\.com/);
});

test("no Groq key, or noGroq (another Gemini key comes next): the Gemini error stays", () => {
  let gas = setup({});
  assert.equal(gas.ctx.callGeminiParallel_([payload], KEY, {})[0].ok, false);
  gas = setup({ GROQ_API_KEY: "gsk_test" });
  assert.equal(gas.ctx.callGeminiParallel_([payload], KEY, { noGroq: true })[0].ok, false);
  assert.equal(gas.sent.some((u) => /groq/.test(u)), false);
});

test("requests with images are not sent to Groq", () => {
  const gas = setup({ GROQ_API_KEY: "gsk_test" });
  const img = { contents: [{ role: "user", parts: [{ text: "x" }, { inline_data: { mime_type: "image/png", data: "AA" } }] }] };
  assert.equal(gas.ctx.callGeminiParallel_([img], KEY, {})[0].ok, false);
  assert.equal(gas.sent.some((u) => /groq/.test(u)), false);
});
