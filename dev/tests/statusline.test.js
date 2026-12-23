const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPTS = path.join(__dirname, '..', '..', 'scripts');
const TEMPLATES = path.join(__dirname, '..', '..', 'gsp', 'templates');

let tmp;
let hooks;
before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gsp-statusline-'));
  // Installed layout: dispatcher + both statuslines side by side, GSD one faked
  hooks = path.join(tmp, 'hooks');
  fs.mkdirSync(hooks);
  for (const f of ['statusline-dispatcher.js', 'gsp-statusline.js']) {
    fs.copyFileSync(path.join(SCRIPTS, f), path.join(hooks, f));
  }
  fs.writeFileSync(path.join(hooks, 'gsd-statusline.js'), 'process.stdout.write("GSD");');
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function mkdir(...parts) {
  const dir = path.join(tmp, ...parts);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function render(script, cwd, env = {}) {
  const res = spawnSync(process.execPath, [path.join(hooks, script)], {
    input: JSON.stringify({ model: { display_name: 'Test' }, workspace: { current_dir: cwd } }),
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: mkdir('empty-home'), NO_UPDATE_NOTIFIER: '1', ...env },
  });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stderr, '');
  return res.stdout;
}

// A STATE.md as the skills leave it: the template with table rows edited
// (skills never touch the "Current Phase" header line).
function writeState(dir, kind, edit) {
  fs.mkdirSync(dir, { recursive: true });
  const state = edit(fs.readFileSync(path.join(TEMPLATES, kind, 'state.md'), 'utf8'));
  fs.writeFileSync(path.join(dir, 'STATE.md'), state);
}

describe('statusline: GSP project detection', () => {
  it('shows the phase of a .design/projects/<name> project, through the dispatcher', () => {
    const cwd = mkdir('proj');
    writeState(path.join(cwd, '.design', 'projects', 'site'), 'projects', s => s
      .replace('| 1 | Brief | pending |', '| 1 | Brief | complete |')
      .replace('| 2 | Research | pending |', '| 2 | Research | skipped |')
      .replace('| 3 | Design | pending |', '| 3 | Design | in-progress |')
      .replace('**Prettiness Level:** 0%', '**Prettiness Level:** 50%'));

    const out = render('statusline-dispatcher.js', cwd);
    assert.doesNotMatch(out, /GSD/);
    assert.match(out, /Phase 3: Design \(in-progress\)/);
    assert.match(out, /50% pretty/);
  });

  it('reads the most recently modified STATE.md across projects and branding', () => {
    const cwd = mkdir('multi');
    const project = path.join(cwd, '.design', 'projects', 'site');
    const brand = path.join(cwd, '.design', 'branding', 'acme');
    writeState(project, 'projects', s => s.replace('| 1 | Brief | pending |', '| 1 | Brief | complete |'));
    writeState(brand, 'branding', s => s.replace('| 2 | Strategy | pending |', '| 2 | Strategy | complete |'));
    fs.utimesSync(path.join(project, 'STATE.md'), new Date(1000), new Date(1000));

    assert.match(render('gsp-statusline.js', cwd), /Phase 2: Strategy \(complete\)/);
  });

  it('routes a branding-only dir with no STATE.md yet to GSP', () => {
    const cwd = mkdir('brand-only');
    fs.mkdirSync(path.join(cwd, '.design', 'branding'), { recursive: true });
    assert.doesNotMatch(render('statusline-dispatcher.js', cwd), /GSD/);
  });

  it('still reads the legacy root .design/STATE.md', () => {
    const cwd = mkdir('legacy');
    fs.mkdirSync(path.join(cwd, '.design'));
    fs.writeFileSync(path.join(cwd, '.design', 'STATE.md'), [
      '**Current Phase:** 2',
      '**Prettiness Level:** 25%',
      '| # | Phase | Status |',
      '|---|-------|--------|',
      '| 1 | Research | complete |',
      '| 2 | Brand | complete |',
    ].join('\n'));

    const out = render('statusline-dispatcher.js', cwd);
    assert.doesNotMatch(out, /GSD/);
    assert.match(out, /Phase 2: Brand \(complete\)/);
    assert.match(out, /25% pretty/);
  });

  it('leaves non-GSP dirs to the GSD statusline', () => {
    assert.equal(render('statusline-dispatcher.js', mkdir('plain')), 'GSD');
  });
});

describe('statusline: update check', () => {
  it('caches a failed check so the next render does not call npm', () => {
    const home = mkdir('home');
    const runtime = mkdir('home', '.claude');
    fs.writeFileSync(path.join(runtime, 'VERSION'), '0.0.1\n');
    const cacheFile = path.join(runtime, '.update-cache.json');
    fs.writeFileSync(cacheFile, JSON.stringify({ latest: '9.9.9', ts: 0 }));

    // Fake npm first on PATH: logs the call, is slow, then fails (offline)
    const bin = mkdir('bin');
    const log = path.join(tmp, 'npm-calls.log');
    fs.writeFileSync(path.join(bin, 'npm'), `#!/bin/sh\necho called >> "${log}"\nsleep 1\nexit 1\n`, { mode: 0o755 });
    const env = { HOME: home, PATH: bin + path.delimiter + process.env.PATH, NO_UPDATE_NOTIFIER: '' };
    const cwd = mkdir('plain2');

    const first = render('gsp-statusline.js', cwd, env);
    assert.equal(fs.readFileSync(log, 'utf8'), 'called\n');
    const cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    assert.ok(Date.now() - cache.ts < 60000, 'timestamp written despite the failure');
    assert.equal(cache.latest, '9.9.9', 'previously cached latest kept');
    assert.match(first, /\/gsp:update/);

    render('gsp-statusline.js', cwd, env);
    assert.equal(fs.readFileSync(log, 'utf8'), 'called\n', 'second render must not call npm');
  });
});
