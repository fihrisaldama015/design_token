const { resolveAll, resolveAllNumeric } = require("./core");

/**
 * Flattens all resolved color and numeric tokens into a Map<path, serializedValue>.
 */
function flattenTokens(doc) {
  const flat = new Map();
  for (const c of resolveAll(doc)) {
    flat.set(c.path, c.dark ? `${c.light}|${c.dark}` : c.light);
  }
  const { tokens } = resolveAllNumeric(doc);
  for (const t of tokens) {
    flat.set(t.path, t.unit ? `${t.value}${t.unit}` : `${t.value}`);
  }
  return flat;
}

/**
 * Compares two token documents and classifies the semver bump:
 * - removed token -> "major"
 * - added only -> "minor"
 * - changed only -> "patch"
 * - none -> null
 */
function classifyChange(prevDoc, nextDoc) {
  const prev = flattenTokens(prevDoc);
  const next = flattenTokens(nextDoc);

  const added = [];
  const removed = [];
  const changed = [];

  for (const [k, v] of next) {
    if (!prev.has(k)) {
      added.push(k);
    } else if (prev.get(k) !== v) {
      changed.push(k);
    }
  }
  for (const k of prev.keys()) {
    if (!next.has(k)) {
      removed.push(k);
    }
  }

  let bump = null;
  if (removed.length > 0) bump = "major";
  else if (added.length > 0) bump = "minor";
  else if (changed.length > 0) bump = "patch";

  return { bump, added, removed, changed };
}

/**
 * Computes the next semver string (without leading "v") from currentTag and bump.
 * Returns "1.0.0" when currentTag is null/empty.
 */
function nextVersion(currentTag, bump) {
  if (!currentTag) return "1.0.0";
  if (!bump) return null;
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(currentTag).trim());
  if (!match) {
    throw new Error(`Invalid semver tag: "${currentTag}"`);
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);

  if (bump === "major") return `${major + 1}.0.0`;
  if (bump === "minor") return `${major}.${minor + 1}.0`;
  if (bump === "patch") return `${major}.${minor}.${patch + 1}`;
  throw new Error(`Unknown bump: "${bump}"`);
}

function formatList(label, items) {
  if (!items || items.length === 0) return null;
  const preview = items.slice(0, 10).join(", ");
  const extra = items.length > 10 ? ` (+${items.length - 10} more)` : "";
  return `- ${label} (${items.length}): ${preview}${extra}`;
}

function changelogEntry(version, diff, dateIso = new Date().toISOString()) {
  const date = String(dateIso).slice(0, 10);
  const cleanVer = String(version).replace(/^v/, "");
  const lines = [`## v${cleanVer} (${date})`];
  const addedLine = formatList("Added", diff && diff.added);
  const changedLine = formatList("Changed", diff && diff.changed);
  const removedLine = formatList("Removed", diff && diff.removed);
  if (addedLine) lines.push(addedLine);
  if (changedLine) lines.push(changedLine);
  if (removedLine) lines.push(removedLine);
  if (lines.length === 1) {
    lines.push("- Initial baseline release.");
  }
  return lines.join("\n") + "\n";
}

module.exports = {
  flattenTokens,
  classifyChange,
  nextVersion,
  changelogEntry,
};
