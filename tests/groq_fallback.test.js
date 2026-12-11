const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

const payload = { contents: [{ role: "user", parts: [{ text: "grade" }] }],
  generationConfig: { responseMimeType: "application/json", responseSchema: { type: "OBJECT", properties: { grades: { type: "ARRAY", items: { type: "OBJECT", properties: { score: { type: "NUMBER" } } } } } } } };

test("Groq fallback: gpt-oss-120b by default, Gemini schema sent as JSON Schema, low reasoning", () => {
  const { ctx } = createGas({});
  const body = ctx.geminiToGroqBody_(payload, ctx.GROQ_DEFAULT_MODEL_);
  assert.equal(body.model, "openai/gpt-oss-120b");
  assert.equal(body.reasoning_effort, "low");
  assert.equal(body.response_format.type, "json_schema");
  assert.equal(body.response_format.json_schema.schema.properties.grades.items.properties.score.type, "number");
  assert.equal(ctx.geminiToGroqBody_(payload, "llama-3.1-8b-instant").response_format.type, "json_object", "models without schema support");
});

test("Groq fallback: a 400 on the schema is retried once in plain JSON mode", () => {
  const { ctx } = createGas({ scriptProperties: { GROQ_API_KEY: "gsk_" + "a".repeat(30) } });
  ctx.groqKeyRows_ = () => [];
  const resp = (code, text) => ({ getResponseCode: () => code, getContentText: () => text });
  const sent = [];
  ctx.UrlFetchApp.fetchAll = (reqs) => reqs.map((r) => { sent.push(JSON.parse(r.payload)); return resp(400, "schema"); });
  ctx.UrlFetchApp.fetch = (url, opt) => { sent.push(JSON.parse(opt.payload)); return resp(200, JSON.stringify({ choices: [{ message: { content: "{\"grades\":[]}" } }] })); };
  const results = [null];
  ctx.groqFallback_([payload], [0], results, [[]], "");
  assert.equal(sent[0].response_format.type, "json_schema");
  assert.equal(sent[1].response_format.type, "json_object");
  assert.equal(results[0].ok, true);
  assert.equal(results[0].model, "groq:openai/gpt-oss-120b");
});
