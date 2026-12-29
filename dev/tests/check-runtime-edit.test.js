const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'check-runtime-edit.sh');

const run = (input) => spawnSync('bash', [SCRIPT], { input, encoding: 'utf8' });
const event = (tool_input) => JSON.stringify({ tool_input });

describe('check-runtime-edit.sh', () => {
  for (const [name, input] of [
    ['broken JSON', '{"tool_input": {"file_path": "gsp/x.md"'],
    ['text that is not JSON', 'not json'],
    ['an empty event', ''],
    ['JSON of the wrong shape', '[]'],
  ]) {
    it(`blocks on ${name}`, () => {
      const r = run(input);
      assert.equal(r.status, 2);
      assert.match(r.stderr, /could not read the hook event/);
    });
  }

  it('blocks a runtime dir', () => {
    const r = run(event({ file_path: '/repo/.claude/skills/gsp-style/SKILL.md' }));
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Edit the source under gsp\//);
  });

  it('allows source files and events without a path', () => {
    assert.equal(run(event({ file_path: '/repo/gsp/skills/gsp-style/SKILL.md' })).status, 0);
    assert.equal(run(event({})).status, 0);
  });

  for (const file of ['claude-settings.template.json', 'gsp/hooks/hooks.json']) {
    it(`is set to block on failure in ${file}`, () => {
      const hooks = require(path.join(ROOT, file)).hooks.PreToolUse.flatMap((e) => e.hooks);
      const hook = hooks.find((h) => h.command.includes('check-runtime-edit.sh'));
      assert.equal(hook.onFailure, 'block');
    });
  }
});
