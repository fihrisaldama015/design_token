const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { compareExports, mergeExport } = require("../src/merge");

describe("merge", () => {
  it("compareExports compares tokens-bruecke-meta.createdAt timestamps", () => {
    const t1 = { $extensions: { "tokens-bruecke-meta": { createdAt: "2026-12-01T10:00:00.000Z" } } };
    const t2 = { $extensions: { "tokens-bruecke-meta": { createdAt: "2026-12-03T10:00:00.000Z" } } };

    assert.equal(compareExports(t1, t2), "newer");
    assert.equal(compareExports(t2, t2), "same");
    assert.equal(compareExports(t2, t1), "older");
    assert.equal(compareExports({}, t1), "newer");
    assert.equal(compareExports(t1, {}), "older");
    assert.equal(compareExports({}, {}), "same");
  });

  it("mergeExport preserves *-styles from previous when absent in incoming and uses incoming $extensions", () => {
    const prev = {
      Color: { red: { 500: { $type: "color", $value: "#ef4444" } } },
      "Typography-styles": { h1: { $value: "kept" } },
      "Effect-styles": { shadow: { $value: "kept" } },
      "Color-styles": { brand: { $value: "kept" } },
      $extensions: { "tokens-bruecke-meta": { createdAt: "2026-12-01T10:00:00.000Z" } },
    };
    const incoming = {
      Color: { red: { 500: { $type: "color", $value: "#dc2626" } } },
      "Color-styles": { brand: { $value: "replaced" } },
      $extensions: { "tokens-bruecke-meta": { createdAt: "2026-12-03T10:00:00.000Z" } },
    };

    const merged = mergeExport(prev, incoming);
    assert.equal(merged.Color.red["500"].$value, "#dc2626");
    assert.deepEqual(merged["Typography-styles"], { h1: { $value: "kept" } });
    assert.deepEqual(merged["Effect-styles"], { shadow: { $value: "kept" } });
    assert.deepEqual(merged["Color-styles"], { brand: { $value: "replaced" } });
    assert.equal(
      merged.$extensions["tokens-bruecke-meta"].createdAt,
      "2026-12-03T10:00:00.000Z",
    );
  });
});
