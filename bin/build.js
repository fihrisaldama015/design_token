#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const { resolveAll, resolveAllNumeric } = require("../src/core");
const { renderCss } = require("../src/renderers/css");
const { renderJson } = require("../src/renderers/json");
const { renderSwift } = require("../src/renderers/swift");
const {
  renderAndroidXml,
  renderAndroidNightXml,
  renderAndroidDimensXml,
} = require("../src/renderers/android");

function parseArgs(argv) {
  const args = { input: "design_token.json", outDir: "dist" };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--input" && argv[i + 1]) {
      args.input = argv[++i];
    } else if (argv[i] === "--out-dir" && argv[i + 1]) {
      args.outDir = argv[++i];
    }
  }
  return args;
}

function writeOut(baseDir, relPath, content) {
  const fullPath = path.join(baseDir, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf8");
}

function main() {
  const { input, outDir } = parseArgs(process.argv.slice(2));
  const doc = JSON.parse(fs.readFileSync(input, "utf8"));
  const colors = resolveAll(doc);
  const { tokens: numeric, skipped } = resolveAllNumeric(doc);

  writeOut(outDir, "css/tokens.css", renderCss(colors, numeric));
  writeOut(outDir, "json/tokens.json", renderJson(colors, numeric));
  writeOut(outDir, "ios/DesignTokens.swift", renderSwift(colors, numeric));
  writeOut(outDir, "android/values/colors.xml", renderAndroidXml(colors));
  writeOut(outDir, "android/values-night/colors.xml", renderAndroidNightXml(colors));
  writeOut(outDir, "android/values/dimens.xml", renderAndroidDimensXml(numeric));

  console.log(
    JSON.stringify({
      colors: colors.length,
      numeric: numeric.length,
      skipped: skipped.length,
    }),
  );
}

main();
