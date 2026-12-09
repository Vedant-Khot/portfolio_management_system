const test = require("node:test");
const assert = require("node:assert/strict");
const { createGas } = require("./gas_harness");

test("one test per stage: only the systems allocation counts, max 10", () => {
  const { ctx } = createGas();
  assert.equal(ctx.MT.STAGE_MAX_MARKS, 10);
  assert.equal(ctx.isActiveTestAlloc_({ persona: "systems" }), true);
  assert.equal(ctx.isActiveTestAlloc_({ persona: "core_cs" }), false);
  assert.equal(ctx.isActiveTestAlloc_({ persona: "theme" }), false);
});
