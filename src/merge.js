const { exportedAt } = require("./core");

const PRESERVED_STYLE_KEYS = ["Typography-styles", "Effect-styles", "Color-styles"];

function parseTimestamp(doc) {
  const iso = exportedAt(doc);
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Compares incoming Figma export against previous export by
 * $extensions["tokens-bruecke-meta"].createdAt.
 * Returns "newer" | "same" | "older".
 */
function compareExports(prev, incoming) {
  const prevMs = parseTimestamp(prev);
  const incMs = parseTimestamp(incoming);
  if (prevMs === null && incMs === null) return "same";
  if (prevMs === null) return "newer";
  if (incMs === null) return "older";
  if (incMs > prevMs) return "newer";
  if (incMs < prevMs) return "older";
  return "same";
}

/**
 * Merges incoming export over previous export, preserving *-styles collections
 * from previous when absent in incoming, and taking $extensions from incoming.
 */
function mergeExport(prev, incoming) {
  const result = { ...incoming };
  for (const key of PRESERVED_STYLE_KEYS) {
    if (!(key in result) && prev && key in prev) {
      result[key] = prev[key];
    }
  }
  if (incoming && "$extensions" in incoming) {
    result.$extensions = incoming.$extensions;
  }
  return result;
}

module.exports = {
  compareExports,
  mergeExport,
};
