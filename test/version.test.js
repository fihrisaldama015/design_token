const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const mini = require("./fixtures/mini.json");
const {
  flattenTokens,
  classifyChange,
  nextVersion,
  changelogEntry,
} = require("../src/version");

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

describe("version", () => {
  it("flattenTokens includes both color and numeric tokens", () => {
    const flat = flattenTokens(mini);
    assert.equal(flat.get("Color.red.500"), "#ef4444");
    assert.equal(flat.get("+Theme.text.primary"), "#111827|#f3f4f6");
    assert.equal(flat.get("Spacing.space-4"), "16px");
    assert.equal(flat.get("Opacity.opacity-50"), "0.5");
  });

  it("classifyChange detects none, patch, minor, and major bumps", () => {
    assert.equal(classifyChange(mini, mini).bump, null);

    const patched = clone(mini);
    patched.Color.red["500"].$value = "#dc2626";
    const patchRes = classifyChange(mini, patched);
    assert.equal(patchRes.bump, "patch");
    assert.deepEqual(patchRes.changed, ["Color.red.500"]);

    const minored = clone(mini);
    minored.Spacing["space-5"] = {
      $type: "dimension",
      $value: { value: 20, unit: "px" },
      $extensions: { scopes: ["GAP"] },
    };
    const minorRes = classifyChange(mini, minored);
    assert.equal(minorRes.bump, "minor");
    assert.deepEqual(minorRes.added, ["Spacing.space-5"]);

    const majored = clone(mini);
    delete majored.Spacing["space-4"];
    // +Theme.spacing.card aliases Spacing.space-4 so it becomes unresolved (removed) too
    const majorRes = classifyChange(mini, majored);
    assert.equal(majorRes.bump, "major");
    assert.ok(majorRes.removed.includes("Spacing.space-4"));
  });

  it("nextVersion computes semver bumps and 1.0.0 baseline when currentTag is null", () => {
    assert.equal(nextVersion(null, "major"), "1.0.0");
    assert.equal(nextVersion(null, null), "1.0.0");
    assert.equal(nextVersion("v1.0.0", "patch"), "1.0.1");
    assert.equal(nextVersion("v1.2.3", "minor"), "1.3.0");
    assert.equal(nextVersion("v1.2.3", "major"), "2.0.0");
    assert.equal(nextVersion("v1.2.3", null), null);
  });

  it("changelogEntry formats markdown section", () => {
    const entry = changelogEntry(
      "1.1.0",
      { added: ["Spacing.space-5"], changed: ["Color.red.500"], removed: [] },
      "2026-12-03T10:00:00.000Z",
    );
    assert.match(entry, /^## v1\.1\.0 \(2026-12-03\)/);
    assert.match(entry, /Added \(1\): Spacing\.space-5/);
    assert.match(entry, /Changed \(1\): Color\.red\.500/);
  });
});
