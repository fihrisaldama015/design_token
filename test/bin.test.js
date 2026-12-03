const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const mini = require("./fixtures/mini.json");

describe("bin CLIs", () => {
  it("bin/build.js emits all platform files into out-dir", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dt-build-"));
    const input = path.join(tmp, "tokens.json");
    const outDir = path.join(tmp, "dist");
    fs.writeFileSync(input, JSON.stringify(mini));

    execFileSync(process.execPath, [path.join(__dirname, "../bin/build.js"), "--input", input, "--out-dir", outDir]);

    const expected = [
      "css/tokens.css",
      "json/tokens.json",
      "ios/DesignTokens.swift",
      "android/values/colors.xml",
      "android/values-night/colors.xml",
      "android/values/dimens.xml",
    ];
    for (const rel of expected) {
      const full = path.join(outDir, rel);
      assert.ok(fs.existsSync(full), `Missing ${rel}`);
      assert.ok(fs.statSync(full).size > 0, `Empty ${rel}`);
    }
  });

  it("bin/prepare.js merges incoming export, preserves *-styles, and rejects older exports", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dt-prep-"));
    const currentPath = path.join(tmp, "current.json");
    const incomingPath = path.join(tmp, "incoming.json");
    const changelogPath = path.join(tmp, "CHANGELOG.md");

    const current = JSON.parse(JSON.stringify(mini));
    current["Typography-styles"] = { h1: { $value: "preserved" } };
    fs.writeFileSync(currentPath, JSON.stringify(current));

    const newer = JSON.parse(JSON.stringify(mini));
    newer.$extensions["tokens-bruecke-meta"].createdAt = "2026-12-04T10:00:00.000Z";
    newer.Color.red["500"].$value = "#dc2626";
    fs.writeFileSync(incomingPath, JSON.stringify(newer));

    const out = execFileSync(
      process.execPath,
      [
        path.join(__dirname, "../bin/prepare.js"),
        "--incoming",
        incomingPath,
        "--current",
        currentPath,
        "--out",
        currentPath,
        "--changelog",
        changelogPath,
        "--current-tag",
        "v1.0.0",
      ],
      { encoding: "utf8" },
    );
    const summary = JSON.parse(out);
    assert.equal(summary.status, "updated");
    assert.equal(summary.version, "1.0.1");
    assert.equal(summary.bump, "patch");

    const merged = JSON.parse(fs.readFileSync(currentPath, "utf8"));
    assert.deepEqual(merged["Typography-styles"], { h1: { $value: "preserved" } });
    assert.match(fs.readFileSync(changelogPath, "utf8"), /## v1\.0\.1/);

    const older = JSON.parse(JSON.stringify(mini));
    older.$extensions["tokens-bruecke-meta"].createdAt = "2026-12-01T10:00:00.000Z";
    fs.writeFileSync(incomingPath, JSON.stringify(older));

    assert.throws(() => {
      execFileSync(process.execPath, [
        path.join(__dirname, "../bin/prepare.js"),
        "--incoming",
        incomingPath,
        "--current",
        currentPath,
        "--out",
        currentPath,
      ]);
    });
  });
});
