const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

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

describe('theme-css dark mode', () => {
  const STYLES = path.join(__dirname, '..', '..', 'gsp', 'skills', 'gsp-style', 'styles');
  const presets = fs.readdirSync(STYLES).filter(f => f.endsWith('.yml') && f !== 'INDEX.yml');
  const exec = (...a) => execFileSync('node', [SCRIPT, ...a], { encoding: 'utf8' });
  // radius and fonts are mode-independent: :root / cssVars.light and cssVars.theme only
  const vars = (css, sel) => [...css.split(sel + ' {')[1].split('}')[0].matchAll(/--([a-z0-9-]+):/g)]
    .map(m => m[1]).filter(k => k !== 'radius' && !k.startsWith('font-'));

  it('every preset: dark has every colour key light has, in both outputs', () => {
    assert.ok(presets.length > 30, `only ${presets.length} presets found`);
    for (const f of presets) {
      const { light, dark } = JSON.parse(exec(path.join(STYLES, f), '--registry')).cssVars;
      const missing = Object.keys(light).filter(k => k !== 'radius' && !(k in dark));
      assert.deepEqual(missing, [], `${f} registry dark`);
      const css = exec(path.join(STYLES, f));
      assert.deepEqual(vars(css, ':root').filter(k => !vars(css, '.dark').includes(k)), [], `${f} css .dark`);
    }
  });

  it('dark_mode overrides win, the rest falls back to light', () => {
    const preset = path.join(tmp, 'd.yml');
    fs.writeFileSync(preset, [
      'name: d', 'tokens:', '  color:', '    background: "#ffffff"', '    primary: "#112233"',
      'dark_mode:', '  color:', '    background: "#000000"', '',
    ].join('\n'));
    const { light, dark } = JSON.parse(exec(preset, '--registry')).cssVars;
    assert.notEqual(dark.background, light.background);
    assert.equal(dark.primary, light.primary);
    assert.match(exec(preset).split('.dark {')[1], /--primary: oklch\(24\.62% /);
  });
});

describe('theme-css brand-specific colours', () => {
  const preset = path.join(tmp, 'c.yml');
  const write = (...extra) => fs.writeFileSync(preset, [
    'name: c', 'tokens:', '  color:', '    background: "#ffffff"', '    window: "#FF7A00"', '    window-foreground: "#112233"', ...extra,
    'dark_mode:', '  color:', '    window: "#112233"', '',
  ].join('\n'));
  const exec = (...a) => spawnSync('node', [SCRIPT, preset, ...a], { encoding: 'utf8' });

  it('are kept in both outputs, with dark overrides', () => {
    write();
    const r = exec('--registry');
    const { light, dark } = JSON.parse(r.stdout).cssVars;
    assert.match(light.window, /^oklch\(/);
    assert.equal(light['window-foreground'], dark.window);
    assert.equal(dark['window-foreground'], light['window-foreground']);
    assert.equal(r.stderr, '');
    const [root, darkCss] = exec().stdout.split('.dark {');
    assert.ok(root.includes(`--window: ${light.window};`));
    assert.ok(darkCss.includes(`--window: ${dark.window};`));
  });

  it('that cannot be a CSS variable are skipped with a warning, once', () => {
    write('    bad: "red; } body { color: red"', '    nested:', '      a: "#fff"');
    const r = exec('--registry');
    assert.equal(r.status, 0);
    const { light } = JSON.parse(r.stdout).cssVars;
    assert.ok(!('bad' in light) && !('nested' in light) && 'window' in light);
    assert.equal(r.stderr.match(/"bad"/g).length, 1);
    assert.equal(r.stderr.match(/"nested"/g).length, 1);
  });
});

describe('theme-css --output', () => {
  it('fails with a clear message when the path is missing', () => {
    const preset = path.join(tmp, 'p.yml');
    for (const flags of [['--output'], ['--output', '--registry']]) {
      let err;
      try { execFileSync('node', [SCRIPT, preset, ...flags], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { err = e; }
      assert.equal(err && err.status, 1);
      assert.match(err.stderr, /^Error: --output needs a file path\n$/);
    }
  });
});
