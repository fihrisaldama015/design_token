const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const mini = require("./fixtures/mini.json");
const core = require("../src/core");

describe("core numeric tokens", () => {
  it("collectNumericTokens collects dimension, number, fontWeight, and typography string tokens", () => {
    const tokens = core.collectNumericTokens(mini);
    const byPath = new Map(tokens.map((t) => [t.path, t]));

    assert.equal(byPath.get("Spacing.space-4").category, "spacing");
    assert.equal(byPath.get("+Theme.spacing.card").category, "spacing");
    assert.equal(byPath.get("Sizing.size-10").category, "sizing");
    assert.equal(byPath.get("Breakpoints.md").category, "breakpoint");
    assert.equal(byPath.get("Border.radius-md").category, "border");
    assert.equal(byPath.get("Border.width-1").category, "border");
    assert.equal(byPath.get("Opacity.opacity-50").category, "opacity");
    assert.equal(byPath.get("Typography.font-size-md").category, "typography");
    assert.equal(byPath.get("Typography.font-weight-bold").category, "typography");
    assert.equal(byPath.get("Typography.font-family-sans").category, "typography");

    assert.equal(byPath.has("Content.label"), false);
    assert.equal(byPath.has("Content.misc"), false);
  });

  it("resolveAllNumeric resolves px dimensions, numbers, fontWeights, typography strings, and skips non-px and unresolved aliases", () => {
    const { tokens, skipped } = core.resolveAllNumeric(mini);
    const byPath = new Map(tokens.map((t) => [t.path, t]));

    assert.equal(byPath.get("Spacing.space-4").value, 16);
    assert.equal(byPath.get("Spacing.space-4").unit, "px");
    assert.equal(byPath.get("+Theme.spacing.card").value, 16);
    assert.equal(byPath.get("+Theme.spacing.card").unit, "px");
    assert.equal(byPath.get("Sizing.size-10").value, 40);
    assert.equal(byPath.get("Breakpoints.md").value, 768);
    assert.equal(byPath.get("Border.radius-md").value, 8);
    assert.equal(byPath.get("Border.width-1").value, 1);
    assert.equal(byPath.get("Opacity.opacity-50").value, 0.5);
    assert.equal(byPath.get("Typography.font-size-md").value, 16);
    assert.equal(byPath.get("Typography.font-weight-bold").value, 700);
    assert.equal(byPath.get("Typography.font-family-sans").value, "Inter");

    const skippedByPath = new Map(skipped.map((s) => [s.path, s.reason]));
    assert.equal(skippedByPath.get("Spacing.space-rem"), "unit rem");
    assert.equal(skippedByPath.get("Broken.dangling"), "unresolved alias");
  });
});
