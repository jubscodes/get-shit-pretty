const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const SCRIPT = path.join(__dirname, '..', '..', 'gsp', 'skills', 'gsp-brand-guidelines', 'bin', 'theme-css.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gsp-theme-css-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const COLORS = {
  background: '#FFF8', // 4-digit (alpha)
  foreground: '#12345', // 5-digit (invalid)
  card: '#fff', // 3-digit
  primary: '#11223344', // 8-digit (alpha)
  secondary: '#112233', // 6-digit
  accent: 'rgba(0,0,0,0.5)', // non-hex
};

function run(...flags) {
  const preset = path.join(tmp, 'p.yml');
  const yml = ['name: t', 'tokens:', '  color:']
    .concat(Object.entries(COLORS).map(([k, v]) => `    ${k}: "${v}"`))
    .join('\n') + '\n';
  fs.writeFileSync(preset, yml);
  return execFileSync('node', [SCRIPT, preset, ...flags], { encoding: 'utf8' });
}

describe('theme-css hex conversion', () => {
  it('CSS output: converts 3/6-digit hex, passes the rest through, never NaN', () => {
    const css = run();
    assert.ok(!css.includes('NaN'), css);
    assert.match(css, /--card: oklch\(100\.00% /);
    assert.match(css, /--secondary: oklch\(24\.62% 0\.0399 249\.74\);/);
    assert.ok(css.includes('--background: #FFF8;'));
    assert.ok(css.includes('--foreground: #12345;'));
    assert.ok(css.includes('--primary: #11223344;'));
    assert.ok(css.includes('--accent: rgba(0,0,0,0.5);'));
  });

  it('--registry output: same rules, never NaN', () => {
    const out = run('--registry');
    assert.ok(!out.includes('NaN'), out);
    const light = JSON.parse(out).cssVars.light;
    assert.ok(light.card.startsWith('oklch('));
    assert.ok(light.secondary.startsWith('oklch('));
    assert.equal(light.background, '#FFF8');
    assert.equal(light.foreground, '#12345');
    assert.equal(light.primary, '#11223344');
    assert.equal(light.accent, 'rgba(0,0,0,0.5)');
  });
});
