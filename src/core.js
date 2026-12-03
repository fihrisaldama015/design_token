/**
 * Platform-neutral parser for this repo's Figma/Tokens Studio export
 * (design_token.json). Ported from imt-fe's src/utils/designTokenCore.js,
 * which already kept this part free of fs/DOM/CSS assumptions - it ran in
 * both a Node CLI and the browser there. Moved here because this repo, not
 * any one consumer, is meant to be the single place every platform (web
 * today, mobile later) pulls a built artifact from.
 *
 * Deliberately does NOT know about any consumer's own naming (Tailwind
 * classes, Swift/Kotlin identifiers, etc.) - that stays a per-consumer
 * "bridge" file, same as imt-fe's tokenMap.js today. This module only
 * resolves the export down to {figmaPath, hex, modes} - renderers in
 * ./renderers/* turn that into each platform's native syntax.
 */

const KEPT_COLLECTIONS = new Set(["Color", ".Brand", "+Theme"]);

/** Turns a token path into a slug usable as a CSS custom property / identifier base. */
function slugify(tokenPath) {
  return String(tokenPath)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Flattens the token document into the colour tokens worth emitting, in
 * document order (a generator that reshuffles output turns every sync into
 * an unreviewable diff).
 */
function collectColorTokens(doc) {
  const tokens = [];
  const seen = new Map();

  const walk = (node, segments) => {
    for (const [key, value] of Object.entries(node)) {
      if (key === "$extensions") continue;
      if (!value || typeof value !== "object") continue;

      const segs = [...segments, key];

      if ("$value" in value) {
        if (value.$type !== "color") continue;

        const tokenPath = segs.join(".");
        const slug = slugify(tokenPath);
        if (seen.has(slug)) {
          throw new Error(
            `Token name collision: "${tokenPath}" and "${seen.get(slug)}" both map to --${slug}`,
          );
        }
        seen.set(slug, tokenPath);

        const mode = value.$extensions && value.$extensions.mode;
        tokens.push({
          path: tokenPath,
          slug,
          value: value.$value,
          modes: mode && Object.keys(mode).length > 0 ? mode : null,
        });
        continue;
      }

      walk(value, segs);
    }
  };

  for (const [collection, node] of Object.entries(doc)) {
    if (!KEPT_COLLECTIONS.has(collection)) continue;
    walk(node, [collection]);
  }

  return tokens;
}

/** Reads the alias target out of a "{Some.Token.Path}" value, or null. */
function aliasTarget(value) {
  if (typeof value !== "string") return null;
  const match = /^\{(.+)\}$/.exec(value.trim());
  return match ? match[1] : null;
}

/** #rrggbb -> "r g b" channel triplet (needed by rgb(var(--x) / <alpha-value>) consumers). */
function hexToChannels(hex) {
  if (typeof hex !== "string") return null;
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const int = parseInt(match[1], 16);
  return `${(int >> 16) & 255} ${(int >> 8) & 255} ${int & 255}`;
}

/**
 * Resolves a token's value for a given mode ("Light" or "Dark") down to a
 * plain #rrggbb, following {alias} chains. This is the one step every
 * renderer needs and every renderer except CSS needs it fully resolved (CSS
 * alone is allowed to keep a live var() reference instead of a literal).
 */
function resolveHex(tokensByPath, token, mode = "Light") {
  let current = token;
  let value = current.modes ? current.modes[mode] : current.value;
  let guard = 0;
  while (true) {
    const alias = aliasTarget(value);
    if (!alias) break;
    current = tokensByPath.get(alias);
    if (!current) throw new Error(`Unresolved alias: "${alias}" (from ${token.path})`);
    value = current.modes ? current.modes[mode] : current.value;
    if (++guard > 20) throw new Error(`Alias loop resolving ${token.path}`);
  }
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
}

/**
 * Convenience: collect + resolve every color token to its Light (and, when
 * different, Dark) hex value in one pass. This is the shape every renderer
 * in ./renderers actually consumes.
 */
function resolveAll(doc) {
  const tokens = collectColorTokens(doc);
  const byPath = new Map(tokens.map((t) => [t.path, t]));

  const resolved = [];
  for (const token of tokens) {
    const light = resolveHex(byPath, token, "Light");
    if (light === null) continue; // unsupported value (e.g. non-hex), skip rather than emit garbage
    const dark = token.modes ? resolveHex(byPath, token, "Dark") : null;
    resolved.push({
      path: token.path,
      slug: token.slug,
      light,
      dark: dark && dark !== light ? dark : null,
    });
  }
  return resolved;
}

/** The export timestamp the Figma plugin stamps into the document. */
function exportedAt(doc) {
  const meta = doc && doc.$extensions && doc.$extensions["tokens-bruecke-meta"];
  return (meta && meta.createdAt) || null;
}

const SKIP_NUMERIC_COLLECTIONS = new Set([
  "Color",
  ".Brand",
  "Annotation",
  "Typography-styles",
  "Effect-styles",
  "Color-styles",
]);
const NUMERIC_TYPES = new Set(["dimension", "number", "fontWeight", "string"]);

function inferNumericCategory(collection, segs, tokenType, scopes) {
  const scopeList = Array.isArray(scopes) ? scopes : [];
  if (scopeList.includes("TEXT_CONTENT")) return null;

  if (tokenType === "string") {
    if (scopeList.includes("FONT_FAMILY")) return "typography";
    if (scopeList.includes("ALL_SCOPES")) return null;
    if (collection === "Typography") return "typography";
    if (collection === "+Theme" && segs[1] === "typography") return "typography";
    return null;
  }

  if (scopeList.includes("GAP")) return "spacing";
  if (scopeList.includes("WIDTH_HEIGHT")) {
    return collection === "Breakpoints" ? "breakpoint" : "sizing";
  }
  if (scopeList.includes("CORNER_RADIUS") || scopeList.includes("STROKE_FLOAT")) {
    return "border";
  }
  if (scopeList.includes("OPACITY")) return "opacity";
  if (
    scopeList.includes("FONT_SIZE") ||
    scopeList.includes("LINE_HEIGHT") ||
    scopeList.includes("FONT_WEIGHT") ||
    scopeList.includes("FONT_FAMILY")
  ) {
    return "typography";
  }

  if (collection === "Breakpoints") return "breakpoint";
  if (collection === "Spacing") return "spacing";
  if (collection === "Sizing") return "sizing";
  if (collection === "Border") return "border";
  if (collection === "Opacity") return "opacity";
  if (collection === "Typography") return "typography";
  if (collection === "+Theme") {
    const group = String(segs[1] || "").toLowerCase();
    if (group.includes("spacing")) return "spacing";
    if (group === "sizing") return "sizing";
    if (group === "border") return "border";
    if (group === "opacity") return "opacity";
    if (group === "typography") return "typography";
  }

  return "other";
}

/**
 * Flattens non-color numeric/typography tokens in document order.
 */
function collectNumericTokens(doc) {
  const tokens = [];
  const seen = new Map();

  const walk = (node, collection, segs) => {
    for (const [key, value] of Object.entries(node)) {
      if (key === "$extensions") continue;
      if (!value || typeof value !== "object") continue;

      const nextSegs = [...segs, key];
      if ("$value" in value) {
        if (!NUMERIC_TYPES.has(value.$type)) continue;
        const scopes = value.$extensions && value.$extensions.scopes;
        const category = inferNumericCategory(collection, nextSegs, value.$type, scopes);
        if (!category) continue;

        const tokenPath = nextSegs.join(".");
        const slug = slugify(tokenPath);
        if (seen.has(slug)) {
          throw new Error(
            `Token name collision: "${tokenPath}" and "${seen.get(slug)}" both map to --${slug}`,
          );
        }
        seen.set(slug, tokenPath);

        const mode = value.$extensions && value.$extensions.mode;
        tokens.push({
          path: tokenPath,
          slug,
          category,
          type: value.$type,
          value: value.$value,
          modes: mode && Object.keys(mode).length > 0 ? mode : null,
        });
        continue;
      }

      walk(value, collection, nextSegs);
    }
  };

  for (const [collection, node] of Object.entries(doc)) {
    if (collection === "$extensions" || SKIP_NUMERIC_COLLECTIONS.has(collection)) continue;
    if (!node || typeof node !== "object") continue;
    walk(node, collection, [collection]);
  }

  return tokens;
}

/**
 * Resolves all collected numeric/typography tokens, following {alias} chains.
 * Non-px dimensions and unresolved aliases are returned in `skipped`.
 */
function resolveAllNumeric(doc) {
  const raw = collectNumericTokens(doc);
  const byPath = new Map(raw.map((t) => [t.path, t]));
  const tokens = [];
  const skipped = [];

  for (const token of raw) {
    let current = token;
    let val = current.modes ? current.modes.Light : current.value;
    let guard = 0;
    let skipReason = null;

    while (true) {
      const alias = aliasTarget(val);
      if (!alias) break;
      current = byPath.get(alias);
      if (!current) {
        skipReason = "unresolved alias";
        break;
      }
      val = current.modes ? current.modes.Light : current.value;
      if (++guard > 20) {
        skipReason = "alias loop";
        break;
      }
    }

    if (skipReason) {
      skipped.push({ path: token.path, reason: skipReason });
      continue;
    }

    if (val && typeof val === "object" && typeof val.value === "number" && val.unit) {
      if (val.unit !== "px") {
        skipped.push({ path: token.path, reason: `unit ${val.unit}` });
        continue;
      }
      tokens.push({
        path: token.path,
        slug: token.slug,
        category: token.category,
        value: val.value,
        unit: "px",
      });
      continue;
    }

    if (typeof val === "number" && Number.isFinite(val)) {
      tokens.push({
        path: token.path,
        slug: token.slug,
        category: token.category,
        value: val,
        unit: null,
      });
      continue;
    }

    if (typeof val === "string") {
      tokens.push({
        path: token.path,
        slug: token.slug,
        category: token.category,
        value: val,
        unit: null,
      });
      continue;
    }

    skipped.push({ path: token.path, reason: "unsupported value" });
  }

  return { tokens, skipped };
}

module.exports = {
  KEPT_COLLECTIONS,
  slugify,
  collectColorTokens,
  aliasTarget,
  hexToChannels,
  resolveHex,
  resolveAll,
  exportedAt,
  collectNumericTokens,
  resolveAllNumeric,
};
