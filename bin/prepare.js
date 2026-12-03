#!/usr/bin/env node
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { exportedAt } = require("../src/core");
const { compareExports, mergeExport } = require("../src/merge");
const { classifyChange, nextVersion, changelogEntry } = require("../src/version");

function parseArgs(argv) {
  const args = {
    incoming: null,
    current: "design_token.json",
    out: "design_token.json",
    changelog: "CHANGELOG.md",
    currentTag: undefined,
    skill: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--incoming" && argv[i + 1]) args.incoming = argv[++i];
    else if (argv[i] === "--current" && argv[i + 1]) args.current = argv[++i];
    else if (argv[i] === "--out" && argv[i + 1]) args.out = argv[++i];
    else if (argv[i] === "--changelog" && argv[i + 1]) args.changelog = argv[++i];
    else if (argv[i] === "--current-tag" && argv[i + 1]) args.currentTag = argv[++i];
    else if (argv[i] === "--skill" && argv[i + 1]) args.skill = argv[++i] === "true";
  }
  return args;
}

function detectGitTag() {
  try {
    const out = execFileSync("git", ["describe", "--tags", "--abbrev=0"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return out || null;
  } catch {
    return null;
  }
}

function prependChangelog(changelogPath, entry) {
  const existing = fs.existsSync(changelogPath) ? fs.readFileSync(changelogPath, "utf8") : "";
  const header = "# Changelog\n\n";
  const body = existing.startsWith("# Changelog")
    ? existing.slice(header.length).replace(/^\n+/, "")
    : existing;
  const next = `${header}${entry}\n${body}`.replace(/\n{3,}/g, "\n\n");
  fs.writeFileSync(changelogPath, next, "utf8");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.incoming) {
    console.error("Usage: prepare.js --incoming <path> [--current <path>] [--out <path>]");
    process.exit(1);
  }

  const incoming = JSON.parse(fs.readFileSync(args.incoming, "utf8"));
  const current = fs.existsSync(args.current)
    ? JSON.parse(fs.readFileSync(args.current, "utf8"))
    : null;

  if (current && !args.skill) {
    const cmp = compareExports(current, incoming);
    if (cmp === "older") {
      console.error("Incoming export is older than current design_token.json");
      process.exit(2);
    }
    if (cmp === "same") {
      console.log(JSON.stringify({ status: "same", version: null, bump: null }));
      return;
    }
  }

  const merged = current && !args.skill ? mergeExport(current, incoming) : incoming;
  const diff = current
    ? classifyChange(current, merged)
    : { bump: "major", added: [], changed: [], removed: [] };

  const currentTag = args.currentTag === undefined ? detectGitTag() : args.currentTag;
  const version = nextVersion(currentTag, diff.bump);

  fs.writeFileSync(args.out, JSON.stringify(merged, null, 2) + "\n", "utf8");

  if (version) {
    const dateIso = exportedAt(merged) || new Date().toISOString();
    prependChangelog(args.changelog, changelogEntry(version, diff, dateIso));
  }

  const status = args.skill ? "skill" : version ? "updated" : "unchanged";
  console.log(
    JSON.stringify({
      status,
      version,
      bump: diff.bump,
      added: diff.added.length,
      changed: diff.changed.length,
      removed: diff.removed.length,
    }),
  );
}

main();
