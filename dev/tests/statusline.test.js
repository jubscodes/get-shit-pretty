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
  hooks = path.join(tmp, 'hooks');
  fs.mkdirSync(hooks);
  fs.copyFileSync(path.join(SCRIPTS, 'gsp-statusline.js'), path.join(hooks, 'gsp-statusline.js'));
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function mkdir(...parts) {
  const dir = path.join(tmp, ...parts);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const plain = text => text.replace(/\x1b\[[\d;]*m/g, '');

function render(script, cwd, env = {}, data = {}) {
  const res = spawnSync(process.execPath, [path.join(hooks, script)], {
    input: JSON.stringify({ model: { display_name: 'Test' }, workspace: { current_dir: cwd }, ...data }),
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
  it('shows the phase of a .design/projects/<name> project', () => {
    const cwd = mkdir('proj');
    writeState(path.join(cwd, '.design', 'projects', 'site'), 'projects', s => s
      .replace('| 1 | Brief | pending |', '| 1 | Brief | complete |')
      .replace('| 2 | Research | pending |', '| 2 | Research | skipped |')
      .replace('| 3 | Design | pending |', '| 3 | Design | in-progress |')
      .replace('**Prettiness Level:** 0%', '**Prettiness Level:** 50%'));

    const out = render('gsp-statusline.js', cwd);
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

  it('shows the folder name for a brand with no STATE.md yet', () => {
    const cwd = mkdir('brand-only');
    fs.mkdirSync(path.join(cwd, '.design', 'branding'), { recursive: true });
    assert.match(render('gsp-statusline.js', cwd), /Test.*brand-only/);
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

    const out = render('gsp-statusline.js', cwd);
    assert.match(out, /Phase 2: Brand \(complete\)/);
    assert.match(out, /25% pretty/);
  });

  it('shows model and folder outside GSP projects, and runs no other statusline it finds', () => {
    const other = path.join(hooks, 'gsd-statusline.js');
    fs.writeFileSync(other, 'process.stdout.write("OTHER");');
    const out = render('gsp-statusline.js', mkdir('plain'));
    fs.unlinkSync(other);
    assert.equal(plain(out), 'Test \u2502 plain');
  });
});

describe('statusline: context meter and task', () => {
  it('fills up at 80% real use, and warns by color', () => {
    const cwd = mkdir('ctx');
    const at = remaining => render('gsp-statusline.js', cwd, {}, { context_window: { remaining_percentage: remaining } });
    for (const [remaining, percent, cells, color] of [[100, 0, 0, '32'], [60, 50, 5, '32'], [40, 75, 7, '33'], [28, 90, 9, '38;5;208'], [10, 100, 10, '31']]) {
      const out = at(remaining);
      assert.ok(plain(out).endsWith(` ${'\u2588'.repeat(cells)}${'\u2591'.repeat(10 - cells)} ${percent}%`), plain(out));
      assert.ok(out.includes(`\x1b[${color}m\u2588`) || cells === 0, JSON.stringify(out));
    }
  });

  it("shows the in-progress todo of this session's newest list instead of the phase", () => {
    const home = mkdir('todo-home');
    const todos = mkdir('todo-home', '.claude', 'todos');
    const list = (name, text, time) => {
      fs.writeFileSync(path.join(todos, name), JSON.stringify([{ status: 'in_progress', activeForm: text }]));
      fs.utimesSync(path.join(todos, name), new Date(time), new Date(time));
    };
    list('s1-agent-a.json', 'Old', 1000);
    list('s1-agent-b.json', 'Drawing', 2000);
    list('s2-agent-c.json', 'Other session', 3000);
    assert.equal(plain(render('gsp-statusline.js', mkdir('todo'), { HOME: home }, { session_id: 's1' })), 'Test \u2502 Drawing');
  });

  it('prints nothing on input that is not JSON', () => {
    const res = spawnSync(process.execPath, [path.join(hooks, 'gsp-statusline.js')], { input: 'nope', encoding: 'utf8' });
    assert.deepEqual([res.status, res.stdout, res.stderr], [0, '', '']);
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
