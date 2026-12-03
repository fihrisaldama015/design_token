const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const workflowsDir = path.join(__dirname, "../.github/workflows");

describe("workflows", () => {
  it("build-and-tag.yml has expected triggers, bot guard, skill check, and parameterized Bitbucket trigger", () => {
    const file = path.join(workflowsDir, "build-and-tag.yml");
    assert.ok(fs.existsSync(file), "build-and-tag.yml must exist");
    const text = fs.readFileSync(file, "utf8");

    assert.match(text, /paths:\s*\n\s*-\s*design_token\.json/);
    assert.match(text, /tokens\(skill\):/);
    assert.match(text, /design-token-bot/);
    assert.match(text, /TOKEN_REF/);
    // The consumer reads the raw URL, so the trigger waits until that URL serves the new file.
    const waitAt = text.indexOf("Wait until the raw file shows the new commit");
    const triggerAt = text.indexOf("Trigger consumer pipeline");
    assert.ok(waitAt > 0 && waitAt < triggerAt, "the wait step must come before the trigger step");
    assert.match(text, /raw\.githubusercontent\.com\/\$\{GITHUB_REPOSITORY\}\/\$\{GITHUB_REF_NAME\}\/design_token\.json/);
    // Only the secret is required: the Bitbucket target has SWT defaults, and the trigger step
    // must not depend on repository variables.
    assert.match(text, /BITBUCKET_REPO: \$\{\{ vars\.BITBUCKET_REPO \|\| 'swt-fe' \}\}/);
    assert.doesNotMatch(text, /vars\.BITBUCKET_[A-Z]+ != ''/);
    assert.match(text, /^env:\n(?:  .*\n)*?  BITBUCKET_ACCESS_TOKEN: \$\{\{ secrets\.BITBUCKET_ACCESS_TOKEN \}\}/m);

    // The SWT defaults live only in `vars.X || 'default'`; anywhere else a project name is a bug.
    const scrubbed = text
      .replace(/\$\{\{\s*vars\.[A-Z0-9_]+\s*\|\|\s*'[^']*'\s*\}\}/g, "")
      .replace(/\$\{\{\s*(vars|secrets)\.[A-Z0-9_]+\s*\}\}/g, "");
    assert.doesNotMatch(scrubbed, /bluesilo/i);
    assert.doesNotMatch(scrubbed, /swt-fe/i);
    assert.doesNotMatch(scrubbed, /sync-design-tokens/i);
  });

  it("trigger-bitbucket-pipeline.yml is removed", () => {
    assert.equal(fs.existsSync(path.join(workflowsDir, "trigger-bitbucket-pipeline.yml")), false);
  });

  it("trigger-cross-repo.yml is manual-only (workflow_dispatch, no push)", () => {
    const text = fs.readFileSync(path.join(workflowsDir, "trigger-cross-repo.yml"), "utf8");
    assert.match(text, /workflow_dispatch:/);
    assert.doesNotMatch(text, /^\s*push:/m);
  });

  it("notify-lark.yml is manual-only (workflow_dispatch, no push)", () => {
    const text = fs.readFileSync(path.join(workflowsDir, "notify-lark.yml"), "utf8");
    assert.match(text, /workflow_dispatch:/);
    assert.doesNotMatch(text, /^\s*push:/m);
  });
});
