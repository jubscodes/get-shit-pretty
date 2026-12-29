const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SKILLS = path.join(__dirname, '..', '..', 'gsp', 'skills');
const STYLES = path.join(SKILLS, 'gsp-style', 'styles');
const THEME_CSS = path.join(SKILLS, 'gsp-brand-guidelines', 'bin', 'theme-css.js');
const presets = fs.readdirSync(STYLES).filter(f => f.endsWith('.yml') && f !== 'INDEX.yml');
const themeOf = f => JSON.parse(execFileSync('node', [THEME_CSS, path.join(STYLES, f), '--registry'], { encoding: 'utf8' })).cssVars;

const PAIRS = [
  ...['card', 'popover', 'primary', 'secondary', 'accent', 'muted', 'sidebar', 'sidebar-primary', 'sidebar-accent']
    .map(k => [k, `${k}-foreground`]),
  ['background', 'foreground'],
  ['background', 'muted-foreground'],
  ['card', 'muted-foreground'],
  ['popover', 'muted-foreground'],
];

// CSS colour → { rgb: gamma-encoded sRGB 0..1, a }
function parse(css) {
  let m = css.match(/^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/);
  if (m) {
    const [L, C, H] = [m[1] / 100, +m[2], m[3] * Math.PI / 180];
    const [a, b] = [C * Math.cos(H), C * Math.sin(H)];
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const n = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [
      4.0767416621 * l - 3.3077115913 * n + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * n - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * n + 1.707614701 * s,
    ].map(c => Math.min(1, Math.max(0, c)))
      .map(c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
    return { rgb, a: m[4] === undefined ? 1 : +m[4] };
  }
  m = css.match(/^rgba?\(([^)]+)\)$/);
  assert.ok(m, `cannot parse colour ${css}`);
  const p = m[1].split(',').map(Number);
  return { rgb: p.slice(0, 3).map(c => c / 255), a: p[3] === undefined ? 1 : p[3] };
}

const over = (css, under) => {
  const { rgb, a } = parse(css);
  return rgb.map((c, i) => c * a + under[i] * (1 - a));
};
const luminance = rgb => {
  const [r, g, b] = rgb.map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (x, y) => {
  const [hi, lo] = [luminance(x), luminance(y)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
};

describe('style presets', () => {
  it('contrast maths matches known WCAG values', () => {
    assert.equal(ratio([0, 0, 0], [1, 1, 1]), 21);
    assert.equal(ratio(over('rgba(118, 118, 118)', [1, 1, 1]), [1, 1, 1]).toFixed(2), '4.54');
  });

  it('every text pair is at least 4.5:1 in light and dark (WCAG 2.2 AA)', () => {
    assert.ok(presets.length > 30, `only ${presets.length} presets found`);
    const failures = [];
    for (const f of presets) {
      const cssVars = themeOf(f);
      for (const mode of ['light', 'dark']) {
        const v = cssVars[mode];
        const page = over(v.background, [1, 1, 1]);
        for (const [bg, fg] of PAIRS) {
          assert.ok(v[bg] && v[fg], `${f} ${mode}: ${bg} / ${fg} not defined`);
          const surface = over(v[bg], page);
          const r = ratio(surface, over(v[fg], surface));
          if (r < 4.5) failures.push(`${f} ${mode} ${fg} on ${bg}: ${r.toFixed(2)}`);
        }
      }
    }
    assert.deepEqual(failures, []);
  });

  it('a dark page has a dark sidebar and dark sidebar highlight', () => {
    const failures = [];
    for (const f of presets) {
      const { dark } = themeOf(f);
      const page = over(dark.background, [1, 1, 1]);
      if (luminance(page) > 0.18) continue;
      const sidebar = over(dark.sidebar, page);
      if (luminance(sidebar) > 0.18) failures.push(`${f}: sidebar`);
      // A highlight in the brand's own accent colour is a choice, not a leftover from light mode
      if (dark['sidebar-accent'] !== dark.accent && luminance(over(dark['sidebar-accent'], sidebar)) > 0.18) failures.push(`${f}: sidebar-accent`);
    }
    assert.deepEqual(failures, []);
  });

  it('main buttons stay at 4.5:1 with the shadcn 90% hover fill', () => {
    const failures = [];
    for (const f of presets) {
      const cssVars = themeOf(f);
      for (const mode of ['light', 'dark']) {
        const v = cssVars[mode];
        const page = over(v.background, [1, 1, 1]);
        const fill = over(v.primary, page).map((c, i) => c * 0.9 + page[i] * 0.1);
        const r = ratio(fill, over(v['primary-foreground'], fill));
        if (r < 4.5) failures.push(`${f} ${mode}: ${r.toFixed(2)}`);
      }
    }
    assert.deepEqual(failures, []);
  });

  it('flat-design buttons stay at 4.5:1 with shadcn hover opacity (90% and 80%)', () => {
    const cssVars = themeOf('flat-design.yml');
    for (const mode of ['light', 'dark']) {
      const v = cssVars[mode];
      const page = over(v.background, [1, 1, 1]);
      for (const key of ['primary', 'secondary', 'accent']) {
        for (const alpha of [0.9, 0.8]) {
          const fill = over(v[key], page).map((c, i) => c * alpha + page[i] * (1 - alpha));
          const r = ratio(fill, over(v[`${key}-foreground`], fill));
          assert.ok(r >= 4.5, `${mode} ${key} at ${alpha}: ${r.toFixed(2)}`);
        }
      }
    }
  });

  it('every {section.token} reference is defined under tokens in the same file', () => {
    const undefinedRefs = [];
    for (const f of presets) {
      const text = fs.readFileSync(path.join(STYLES, f), 'utf8');
      const defined = new Set();
      let top = '';
      let section = '';
      for (const line of text.split('\n')) {
        const m = line.match(/^( *)([\w-]+):/);
        if (!m) continue;
        if (m[1].length === 0) top = m[2];
        else if (top === 'tokens' && m[1].length === 2) section = m[2];
        else if (top === 'tokens' && m[1].length === 4) defined.add(`${section}.${m[2]}`);
      }
      for (const [, ref] of text.matchAll(/\{([\w-]+\.[\w-]+)\}/g)) {
        if (!defined.has(ref)) undefinedRefs.push(`${f}: {${ref}}`);
      }
    }
    assert.deepEqual(undefinedRefs, []);
  });
});
