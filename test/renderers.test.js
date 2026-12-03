const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const mini = require("./fixtures/mini.json");
const core = require("../src/core");
const { renderCss } = require("../src/renderers/css");
const { renderJson } = require("../src/renderers/json");
const { renderSwift } = require("../src/renderers/swift");
const {
  renderAndroidXml,
  renderAndroidNightXml,
  renderAndroidDimensXml,
} = require("../src/renderers/android");

describe("renderers", () => {
  const colors = core.resolveAll(mini);
  const { tokens: numeric } = core.resolveAllNumeric(mini);

  it("renderCss emits AUTO-GENERATED header, colors, dark overrides, and numeric vars", () => {
    const css = renderCss(colors, numeric);
    assert.match(css, /^\/\* AUTO-GENERATED/);
    assert.match(css, /--color-red-500: #ef4444;/);
    assert.match(css, /:root\[data-theme="dark"\] \{[\s\S]*--theme-text-primary: #f3f4f6;/);
    assert.match(css, /--spacing-space-4: 16px;/);
    assert.match(css, /--breakpoints-md: 768px;/);
    assert.match(css, /--opacity-opacity-50: 0\.5;/);
    assert.match(css, /--typography-font-family-sans: Inter;/);
  });

  it("renderJson emits AUTO-GENERATED comment, light, dark, and numeric categories", () => {
    const parsed = JSON.parse(renderJson(colors, numeric));
    assert.match(parsed.$comment, /^AUTO-GENERATED/);
    assert.equal(parsed.light.colorRed500, "#ef4444");
    assert.equal(parsed.dark.themeTextPrimary, "#f3f4f6");
    assert.equal(parsed.numeric.spacing.spacingSpace4, "16px");
    assert.equal(parsed.numeric.breakpoint.breakpointsMd, "768px");
    assert.equal(parsed.numeric.opacity.opacityOpacity50, 0.5);
    assert.equal(parsed.numeric.typography.typographyFontFamilySans, "Inter");
  });

  it("renderSwift emits AUTO-GENERATED header, note about typography/breakpoints, colors, and numeric CGFloat enums without typography/breakpoints", () => {
    const swift = renderSwift(colors, numeric);
    assert.match(swift, /^\/\/ AUTO-GENERATED/);
    assert.match(swift, /typography and breakpoints are in css and json only/i);
    assert.match(swift, /enum DesignTokenColor/);
    assert.match(swift, /enum DesignTokenSpacing/);
    assert.match(swift, /: CGFloat = 16/);
    assert.doesNotMatch(swift, /breakpointsMd/);
    assert.doesNotMatch(swift, /typographyFontSizeMd/);
  });

  it("renderAndroid* emits AUTO-GENERATED headers, colors, night colors, and dimens without typography/breakpoints", () => {
    const xml = renderAndroidXml(colors);
    const night = renderAndroidNightXml(colors);
    const dimens = renderAndroidDimensXml(numeric);

    assert.match(xml, /<!-- AUTO-GENERATED/);
    assert.match(xml, /<color name="color_red_500">#ef4444<\/color>/);

    assert.match(night, /<!-- AUTO-GENERATED/);
    assert.match(night, /<color name="theme_text_primary">#f3f4f6<\/color>/);
    assert.doesNotMatch(night, /color_red_500/);

    assert.match(dimens, /<!-- AUTO-GENERATED/);
    assert.match(dimens, /typography and breakpoints are in css and json only/i);
    assert.match(dimens, /<dimen name="spacing_space_4">16dp<\/dimen>/);
    assert.doesNotMatch(dimens, /breakpoints_md/);
    assert.doesNotMatch(dimens, /typography_font_size_md/);
  });
});
