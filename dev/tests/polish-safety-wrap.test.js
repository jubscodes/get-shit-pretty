'use strict';
// polish-safety-wrap.sh `check`: must fail on a real type error and must not
// fail for reasons that are not type errors. Uses a fake tsc (no TypeScript install).

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const WRAP = path.resolve(__dirname, '../../gsp/skills/gsp-polish/bin/polish-safety-wrap.sh');

// Fake tsc: like the real one, checks only the project it is pointed at
// (-p <file|dir>, default ./tsconfig.json). A config containing "fakeError" has a type error;
// one containing "fake6305" imports from a referenced project that is not built.
const FAKE_TSC = `#!/bin/sh
P=tsconfig.json
while [ $# -gt 0 ]; do
  if [ "$1" = "-p" ]; then P=$2; shift; fi
  shift
done
[ -d "$P" ] && P="$P/tsconfig.json"
echo "$P" >> "$FAKE_TSC_LOG"
if grep -q fake6305 "$P"; then
  echo "b.ts(1,17): error TS6305: Output file 'lib/dist/a.d.ts' has not been built from source file 'lib/a.ts'."
  grep -q fakeError "$P" || exit 2
fi
if grep -q fakeError "$P"; then
  echo "src/a.ts(1,1): error TS2322: fake type error"
  exit 2
fi
exit 0
`;

function project(files, tscDir) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'polish-wrap-'));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof content === 'string' ? content : JSON.stringify(content));
  }
  const bin = path.join(dir, tscDir, 'node_modules/.bin');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'tsc'), FAKE_TSC, { mode: 0o755 });
  return dir;
}

function wrap(dir, ...args) {
  const log = path.join(dir, 'tsc.log');
  const r = spawnSync('bash', [WRAP, ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH}`,
      FAKE_TSC_LOG: log,
    },
  });
  return { ...r, out: r.stdout + r.stderr, log: fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '' };
}

function check(dir, file) {
  assert.strictEqual(wrap(dir, 'begin', file).status, 0);
  return wrap(dir, 'check');
}

const SOLUTION = { files: [], references: [{ path: './tsconfig.app.json' }, { path: './tsconfig.node.json' }] };

test('plain root tsconfig: passes when clean, then commit drops the backup', (t) => {
  const dir = project({ 'tsconfig.json': {}, 'a.ts': 'x' }, '.');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = check(dir, 'a.ts');
  assert.strictEqual(r.status, 0, r.out);
  assert.match(r.out, /tsc check passed/);
  assert.strictEqual(wrap(dir, 'commit').status, 0);
  assert.ok(!fs.existsSync(path.join(dir, 'a.ts.polish-backup')));
  assert.ok(!fs.existsSync(path.join(dir, '.polish-stash-ref')));
});

test('plain root tsconfig: fails on a type error, then rollback restores the file', (t) => {
  const dir = project({ 'tsconfig.json': { fakeError: true }, 'a.ts': 'original' }, '.');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.strictEqual(wrap(dir, 'begin', 'a.ts').status, 0);
  fs.writeFileSync(path.join(dir, 'a.ts'), 'edited');
  const r = wrap(dir, 'check');
  assert.notStrictEqual(r.status, 0, r.out);
  assert.match(r.out, /TS2322/);
  assert.strictEqual(wrap(dir, 'rollback').status, 0);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'a.ts'), 'utf8'), 'original');
});

test('solution-style tsconfig: a type error in a referenced project fails the check', (t) => {
  const dir = project(
    { 'tsconfig.json': SOLUTION, 'tsconfig.app.json': { fakeError: true }, 'tsconfig.node.json': {}, 'a.ts': 'x' },
    '.'
  );
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = check(dir, 'a.ts');
  assert.notStrictEqual(r.status, 0, r.out);
  assert.doesNotMatch(r.out, /tsc check passed/);
});

test('solution-style tsconfig: passes when every referenced project is clean', (t) => {
  const dir = project(
    { 'tsconfig.json': SOLUTION, 'tsconfig.app.json': {}, 'tsconfig.node.json': {}, 'a.ts': 'x' },
    '.'
  );
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = check(dir, 'a.ts');
  assert.strictEqual(r.status, 0, r.out);
  assert.match(r.log, /tsconfig\.app\.json/);
  assert.match(r.log, /tsconfig\.node\.json/);
});

test('references that cannot be read fail the check (cannot verify)', (t) => {
  const dir = project({ 'tsconfig.json': '{ "files": [], "references": [ { "path": ', 'a.ts': 'x' }, '.');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.strictEqual(check(dir, 'a.ts').status, 1);
});

test('tsconfig and tsc in a subfolder: tsc runs', (t) => {
  const dir = project({ 'web/tsconfig.json': {}, 'web/a.ts': 'x' }, 'web');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = check(dir, 'web/a.ts');
  assert.strictEqual(r.status, 0, r.out);
  assert.match(r.log, /tsconfig\.json/);
});

test('tsconfig in a subfolder, tsc in root node_modules: tsc runs', (t) => {
  const dir = project({ 'web/tsconfig.json': {}, 'web/a.ts': 'x' }, '.');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = check(dir, 'web/a.ts');
  assert.strictEqual(r.status, 0, r.out);
  assert.match(r.log, /tsconfig\.json/);
});

test('JSONC solution tsconfig (comment, trailing comma): passes when clean, fails on a type error', (t) => {
  const jsonc = '{\n // https://nuxt.com/docs "references"\n "files": [], /* x */\n "references": [{"path":"./tsconfig.app.json"},],\n}';
  const clean = project({ 'tsconfig.json': jsonc, 'tsconfig.app.json': {}, 'a.ts': 'x' }, '.');
  const broken = project({ 'tsconfig.json': jsonc, 'tsconfig.app.json': { fakeError: true }, 'a.ts': 'x' }, '.');
  t.after(() => [clean, broken].forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  const r = check(clean, 'a.ts');
  assert.strictEqual(r.status, 0, r.out);
  assert.match(r.log, /tsconfig\.app\.json/);
  assert.strictEqual(check(broken, 'a.ts').status, 1);
});

test('root solution tsconfig is used even with a tsconfig in a subfolder', (t) => {
  const dir = project(
    {
      'tsconfig.json': { files: [], references: [{ path: './tsconfig.app.json' }] },
      'tsconfig.app.json': { fakeError: true },
      'web/tsconfig.json': {},
      'a.ts': 'x',
    },
    '.'
  );
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.strictEqual(check(dir, 'a.ts').status, 1);
});

test('references are followed recursively (a referenced solution is not a dead end)', (t) => {
  const dir = project(
    {
      'tsconfig.json': { files: [], references: [{ path: './e2e' }] },
      'e2e/tsconfig.json': { files: [], references: [{ path: './tsconfig.app.json' }, { path: '..' }] },
      'e2e/tsconfig.app.json': { fakeError: true },
      'a.ts': 'x',
    },
    '.'
  );
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = check(dir, 'a.ts');
  assert.strictEqual(r.status, 1, r.out);
  assert.match(r.log, /e2e\/tsconfig\.app\.json/);
});

test('TS6305 alone (referenced project not built) is not a type error; with a real error it fails', (t) => {
  const solution = { files: [], references: [{ path: './app' }] };
  const clean = project({ 'tsconfig.json': solution, 'app/tsconfig.json': { fake6305: true }, 'a.ts': 'x' }, '.');
  const broken = project(
    { 'tsconfig.json': solution, 'app/tsconfig.json': { fake6305: true, fakeError: true }, 'a.ts': 'x' },
    '.'
  );
  t.after(() => [clean, broken].forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
  const r = check(clean, 'a.ts');
  assert.strictEqual(r.status, 0, r.out);
  assert.match(r.out, /tsc check passed/);
  assert.strictEqual(check(broken, 'a.ts').status, 1);
});
