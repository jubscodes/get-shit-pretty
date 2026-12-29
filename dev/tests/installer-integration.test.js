const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');

const {
  copyOpencodeSkills,
  copyGeminiSkills,
  copyCodexSkillsFromSource,
  copyClaudeSkills,
  copyAgents,
  copyTemplates,
  cleanStaleGspDirs,
} = require('../../bin/install.js');

const FIXTURES = path.join(__dirname, 'fixtures', 'source');
let tmpDir;

function makeTmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'gsp-integration-'));
}

function cleanup(dir) {
  if (dir && fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true });
  }
}

// ═══════════════════════════════════════════════════════════
// 1. NAMESPACE CONTRACT
//    Source dirs have gsp- prefix. All runtimes copy as-is.
// ═══════════════════════════════════════════════════════════

describe('Namespace contract — source gsp- prefix preserved', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('Claude: preserves gsp- prefix from source', () => {
    const skillsDir = path.join(tmpDir, 'skills');
    copyClaudeSkills(path.join(FIXTURES, 'skills'), skillsDir, './.claude/');

    assert.ok(
      fs.existsSync(path.join(skillsDir, 'gsp-test-skill', 'SKILL.md')),
      'skill should exist at gsp- prefixed path'
    );
    assert.ok(
      !fs.existsSync(path.join(skillsDir, 'test-skill')),
      'should NOT create unprefixed dir'
    );
  });

  it('OpenCode: preserves gsp- prefix from source', () => {
    copyOpencodeSkills(path.join(FIXTURES, 'skills'), tmpDir, '~/.config/opencode/');

    assert.ok(fs.existsSync(path.join(tmpDir, 'gsp-test-skill', 'SKILL.md')));
    assert.ok(!fs.existsSync(path.join(tmpDir, 'test-skill')));
  });

  it('Gemini: preserves gsp- prefix from source', () => {
    copyGeminiSkills(path.join(FIXTURES, 'skills'), tmpDir, '~/.gemini/');

    assert.ok(fs.existsSync(path.join(tmpDir, 'gsp-test-skill', 'SKILL.md')));
    assert.ok(!fs.existsSync(path.join(tmpDir, 'test-skill')));
  });

  it('Codex: preserves gsp- prefix from source', () => {
    copyCodexSkillsFromSource(path.join(FIXTURES, 'skills'), tmpDir, '~/.codex/');

    assert.ok(fs.existsSync(path.join(tmpDir, 'gsp-test-skill', 'SKILL.md')));
    assert.ok(!fs.existsSync(path.join(tmpDir, 'test-skill')));
  });
});

// ═══════════════════════════════════════════════════════════
// 2. CLEAN INSTALL (empty target directory)
//    Each runtime installs skills with correct conversions.
// ═══════════════════════════════════════════════════════════

describe('Clean install — Claude', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('installs with path replacement only (no body conversion)', () => {
    const skillsDir = path.join(tmpDir, 'skills');
    const count = copyClaudeSkills(
      path.join(FIXTURES, 'skills'), skillsDir, '~/Library/Application Support/claude/'
    );

    assert.equal(count, 1);

    const content = fs.readFileSync(path.join(skillsDir, 'gsp-test-skill', 'SKILL.md'), 'utf8');
    assert.ok(content.includes('~/Library/Application Support/claude/'), 'path replacement');
    assert.ok(!content.includes('~/.claude/'), 'original path removed');
    // Native format preserved
    assert.ok(content.includes('AskUserQuestion'), 'keeps AskUserQuestion');
    assert.ok(content.includes('${CLAUDE_SKILL_DIR}'), 'keeps CLAUDE_SKILL_DIR');
    assert.ok(content.includes('/gsp:build'), 'keeps /gsp: syntax');
    assert.ok(content.includes('<sub>'), 'keeps <sub> tags');
  });

  it('does not inject model: or effort: fields', () => {
    const skillsDir = path.join(tmpDir, 'skills');
    copyClaudeSkills(path.join(FIXTURES, 'skills'), skillsDir, './.claude/');
    const content = fs.readFileSync(path.join(skillsDir, 'gsp-test-skill', 'SKILL.md'), 'utf8');
    assert.ok(!content.match(/^model:/m), 'no model field');
    assert.ok(!content.match(/^effort:/m), 'no effort field');
  });

  it('copies sibling files alongside SKILL.md', () => {
    const skillsDir = path.join(tmpDir, 'skills');
    copyClaudeSkills(path.join(FIXTURES, 'skills'), skillsDir, './.claude/');
    assert.ok(
      fs.existsSync(path.join(skillsDir, 'gsp-test-skill', 'styles', 'minimal.yml')),
      'sibling subdir files copied'
    );
  });
});

describe('Clean install — OpenCode', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('converts body and paths for OpenCode', () => {
    const count = copyOpencodeSkills(path.join(FIXTURES, 'skills'), tmpDir, '~/.config/opencode/');
    assert.equal(count, 1);

    const content = fs.readFileSync(path.join(tmpDir, 'gsp-test-skill', 'SKILL.md'), 'utf8');
    assert.ok(!content.includes('SKILL_DIR}'), 'CLAUDE_SKILL_DIR → relative path, no ${SKILL_DIR}');
    assert.ok(content.includes('/gsp-build'), '/gsp: → /gsp-');
    assert.ok(!content.includes('/gsp:build'), 'no /gsp:');
    assert.ok(content.includes('~/.config/opencode/'), 'opencode path');
    assert.ok(!content.includes('~/.claude/'), 'no claude path');
  });

  it('copies sibling files', () => {
    copyOpencodeSkills(path.join(FIXTURES, 'skills'), tmpDir, '~/.config/opencode/');
    assert.ok(
      fs.existsSync(path.join(tmpDir, 'gsp-test-skill', 'styles', 'minimal.yml')),
      'sibling subdir files copied'
    );
  });
});

describe('Clean install — Gemini', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('converts body and paths for Gemini', () => {
    const count = copyGeminiSkills(path.join(FIXTURES, 'skills'), tmpDir, '~/.gemini/');
    assert.equal(count, 1);

    const content = fs.readFileSync(path.join(tmpDir, 'gsp-test-skill', 'SKILL.md'), 'utf8');
    assert.ok(!content.includes('${CLAUDE_SKILL_DIR}'), 'no CLAUDE_SKILL_DIR');
    assert.ok(content.includes('*(emphasis)*'), '<sub> → *()*');
    assert.ok(!content.includes('<sub>'), 'no <sub>');
    assert.ok(!content.includes('/gsp-build'), 'Gemini keeps colon syntax');
    assert.ok(content.includes('~/.gemini/'), 'gemini path');
    assert.ok(!content.includes('~/.claude/'), 'no claude path');
  });

  it('copies sibling files', () => {
    copyGeminiSkills(path.join(FIXTURES, 'skills'), tmpDir, '~/.gemini/');
    assert.ok(
      fs.existsSync(path.join(tmpDir, 'gsp-test-skill', 'styles', 'minimal.yml')),
      'sibling subdir files copied'
    );
  });
});

describe('Clean install — Codex', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('converts body and paths for Codex', () => {
    const count = copyCodexSkillsFromSource(path.join(FIXTURES, 'skills'), tmpDir, '~/.codex/');
    assert.equal(count, 1);

    const content = fs.readFileSync(path.join(tmpDir, 'gsp-test-skill', 'SKILL.md'), 'utf8');
    assert.ok(content.includes('$gsp-build'), '/gsp: → $gsp-');
    assert.ok(!content.includes('/gsp:build'), 'no /gsp:');
    assert.ok(content.includes('~/.codex/'), 'codex path');
    assert.ok(!content.includes('~/.claude/'), 'no claude path');
  });

  it('copies sibling files', () => {
    copyCodexSkillsFromSource(path.join(FIXTURES, 'skills'), tmpDir, '~/.codex/');
    assert.ok(
      fs.existsSync(path.join(tmpDir, 'gsp-test-skill', 'styles', 'minimal.yml')),
      'sibling subdir files copied'
    );
  });
});

// ═══════════════════════════════════════════════════════════
// 3. UPGRADE INSTALL (pre-existing codebase with old GSP)
//    Tests cleanup of stale dirs, broken symlinks, and
//    preservation of non-GSP user content.
// ═══════════════════════════════════════════════════════════

describe('Upgrade — Claude (stale dirs)', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('removes legacy skill dirs GSP shipped (retired names included)', () => {
    const skillsDir = path.join(tmpDir, 'skills');
    fs.mkdirSync(skillsDir, { recursive: true });

    const staleGsp = path.join(skillsDir, 'gsp-palette');
    fs.mkdirSync(staleGsp, { recursive: true });
    fs.writeFileSync(path.join(staleGsp, 'SKILL.md'), 'stale');

    cleanStaleGspDirs(skillsDir); // legacy (pre-manifest) migration fallback
    copyClaudeSkills(path.join(FIXTURES, 'skills'), skillsDir, './.claude/');

    assert.ok(!fs.existsSync(staleGsp), 'legacy gsp- dir removed');
  });

  it('preserves non-GSP dirs during cleanup', () => {
    const skillsDir = path.join(tmpDir, 'skills');
    fs.mkdirSync(skillsDir, { recursive: true });

    // Non-GSP dir should survive cleanup
    const otherSkill = path.join(skillsDir, 'my-other-tool');
    fs.mkdirSync(otherSkill, { recursive: true });
    fs.writeFileSync(path.join(otherSkill, 'SKILL.md'), 'keep');

    copyClaudeSkills(path.join(FIXTURES, 'skills'), skillsDir, './.claude/');

    assert.ok(fs.existsSync(otherSkill), 'non-GSP dir should survive');
    assert.ok(
      fs.existsSync(path.join(skillsDir, 'gsp-test-skill', 'SKILL.md')),
      'new gsp- prefixed dir should be installed'
    );
  });

  it('preserves non-GSP user skills', () => {
    const skillsDir = path.join(tmpDir, 'skills');
    fs.mkdirSync(skillsDir, { recursive: true });

    const userSkill = path.join(skillsDir, 'my-custom-skill');
    fs.mkdirSync(userSkill, { recursive: true });
    fs.writeFileSync(path.join(userSkill, 'SKILL.md'), 'user content');

    copyClaudeSkills(path.join(FIXTURES, 'skills'), skillsDir, './.claude/');

    assert.ok(fs.existsSync(userSkill), 'user skill survives');
    assert.equal(
      fs.readFileSync(path.join(userSkill, 'SKILL.md'), 'utf8'),
      'user content',
      'user content unchanged'
    );
  });

  it('removes broken symlinks from renamed source dirs', () => {
    const skillsDir = path.join(tmpDir, 'skills');
    fs.mkdirSync(skillsDir, { recursive: true });

    // Simulate broken symlink: old gsp-style → nonexistent target
    const brokenTarget = path.join(tmpDir, 'nonexistent-target');
    fs.symlinkSync(brokenTarget, path.join(skillsDir, 'gsp-typescale'));

    // Verify it's a broken symlink
    assert.ok(fs.lstatSync(path.join(skillsDir, 'gsp-typescale')).isSymbolicLink());
    assert.ok(!fs.existsSync(path.join(skillsDir, 'gsp-typescale')));

    cleanStaleGspDirs(skillsDir); // legacy (pre-manifest) migration fallback
    copyClaudeSkills(path.join(FIXTURES, 'skills'), skillsDir, './.claude/');

    // Broken symlink should be gone
    try {
      fs.lstatSync(path.join(skillsDir, 'gsp-typescale'));
      assert.fail('broken symlink should have been removed');
    } catch (e) {
      assert.equal(e.code, 'ENOENT');
    }
  });
});

describe('Upgrade — OpenCode (stale dirs)', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('removes stale gsp- dirs before installing new ones', () => {
    const staleDir = path.join(tmpDir, 'gsp-launch');
    fs.mkdirSync(staleDir, { recursive: true });
    fs.writeFileSync(path.join(staleDir, 'SKILL.md'), 'stale');

    cleanStaleGspDirs(tmpDir); // legacy (pre-manifest) migration fallback
    copyOpencodeSkills(path.join(FIXTURES, 'skills'), tmpDir, '~/.config/opencode/');

    assert.ok(!fs.existsSync(staleDir), 'stale dir removed');
    assert.ok(
      fs.existsSync(path.join(tmpDir, 'gsp-test-skill', 'SKILL.md')),
      'new skill installed'
    );
  });
});

describe('Upgrade — Gemini (stale dirs)', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('removes stale gsp- dirs before installing new ones', () => {
    const staleDir = path.join(tmpDir, 'gsp-launch');
    fs.mkdirSync(staleDir, { recursive: true });
    fs.writeFileSync(path.join(staleDir, 'SKILL.md'), 'stale');

    cleanStaleGspDirs(tmpDir); // legacy (pre-manifest) migration fallback
    copyGeminiSkills(path.join(FIXTURES, 'skills'), tmpDir, '~/.gemini/');

    assert.ok(!fs.existsSync(staleDir), 'stale dir removed');
  });
});

describe('Upgrade — Codex (stale dirs)', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('removes stale gsp- dirs before installing new ones', () => {
    const staleDir = path.join(tmpDir, 'gsp-launch');
    fs.mkdirSync(staleDir, { recursive: true });
    fs.writeFileSync(path.join(staleDir, 'SKILL.md'), 'stale');

    cleanStaleGspDirs(tmpDir); // legacy (pre-manifest) migration fallback
    copyCodexSkillsFromSource(path.join(FIXTURES, 'skills'), tmpDir, '~/.codex/');

    assert.ok(!fs.existsSync(staleDir), 'stale dir removed');
  });
});

// ═══════════════════════════════════════════════════════════
// 4. AGENTS
// ═══════════════════════════════════════════════════════════

describe('Agents — Claude', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('copies with path replacement only (native format)', () => {
    const dest = path.join(tmpDir, 'agents');
    const count = copyAgents(path.join(FIXTURES, 'agents'), dest, './.claude/', 'claude');
    assert.equal(count, 1);

    const content = fs.readFileSync(path.join(dest, 'gsp-test-agent.md'), 'utf8');
    assert.ok(content.includes('./.claude/'), 'path replaced');
    assert.ok(!content.includes('~/.claude/'), 'original path removed');
    assert.ok(content.includes('AskUserQuestion'), 'keeps native tools');
    assert.ok(content.includes('/gsp:build'), 'keeps /gsp: syntax');
    assert.ok(content.includes('<sub>'), 'keeps <sub> tags');
    assert.ok(content.includes('Spawn the'), 'keeps Spawn');
  });

  it('never deletes existing agents (removal is manifest-driven)', () => {
    const dest = path.join(tmpDir, 'agents');
    fs.mkdirSync(dest, { recursive: true });
    fs.writeFileSync(path.join(dest, 'gsp-mine.md'), 'keep');
    fs.writeFileSync(path.join(dest, 'my-custom-agent.md'), 'keep');

    copyAgents(path.join(FIXTURES, 'agents'), dest, './.claude/', 'claude');

    assert.ok(fs.existsSync(path.join(dest, 'gsp-mine.md')), 'user gsp- agent survives');
    assert.ok(fs.existsSync(path.join(dest, 'my-custom-agent.md')), 'user agent survives');
    assert.ok(fs.existsSync(path.join(dest, 'gsp-test-agent.md')), 'new agent installed');
  });

  it('ignores non-.md files in agents directory', () => {
    const agentSrc = path.join(tmpDir, 'src-agents');
    fs.mkdirSync(agentSrc, { recursive: true });
    fs.copyFileSync(
      path.join(FIXTURES, 'agents', 'gsp-test-agent.md'),
      path.join(agentSrc, 'gsp-test-agent.md')
    );
    fs.writeFileSync(path.join(agentSrc, 'README.txt'), 'not an agent');
    fs.writeFileSync(path.join(agentSrc, '.DS_Store'), 'junk');

    const dest = path.join(tmpDir, 'dest-agents');
    copyAgents(agentSrc, dest, './.claude/', 'claude');

    assert.ok(fs.existsSync(path.join(dest, 'gsp-test-agent.md')), '.md copied');
    assert.ok(!fs.existsSync(path.join(dest, 'README.txt')), 'non-.md skipped');
    assert.ok(!fs.existsSync(path.join(dest, '.DS_Store')), 'junk skipped');
  });
});

describe('Agents — OpenCode', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('converts tools, paths, and invocation syntax', () => {
    const dest = path.join(tmpDir, 'agents');
    copyAgents(path.join(FIXTURES, 'agents'), dest, '~/.config/opencode/', 'opencode');

    const content = fs.readFileSync(path.join(dest, 'gsp-test-agent.md'), 'utf8');
    assert.ok(content.includes('~/.config/opencode/'), 'opencode path');
    assert.ok(!content.includes('AskUserQuestion'), 'tool converted');
    assert.ok(content.includes('question'), 'opencode tool name');
    assert.ok(content.includes('/gsp-build'), '/gsp: → /gsp-');
    assert.ok(content.includes('Delegate to'), 'Spawn → Delegate');
    assert.ok(content.includes('subagent_type="general"'), 'general-purpose → general');
    assert.match(content, /^mode: subagent$/m, 'spawnable: OpenCode defaults mode-less agents to primary');
  });
});

describe('Agents — Gemini', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('converts tools, paths, sub tags, and filters MCP tools', () => {
    const dest = path.join(tmpDir, 'agents');
    copyAgents(path.join(FIXTURES, 'agents'), dest, '~/.gemini/', 'gemini');

    const content = fs.readFileSync(path.join(dest, 'gsp-test-agent.md'), 'utf8');
    assert.ok(content.includes('~/.gemini/'), 'gemini path');
    assert.ok(!content.includes('AskUserQuestion'), 'tool converted');
    assert.ok(content.includes('ask_user'), 'gemini tool name');
    assert.ok(content.includes('*(subscript)*'), '<sub> → *()*');
    assert.ok(!content.includes('<sub>'), 'no <sub> tags');
    assert.ok(content.includes('Invoke the'), 'Spawn → Invoke');
    assert.ok(!content.includes('mcp__github__search'), 'MCP tools filtered');
  });
});

describe('Agents — Codex regression guard', () => {
  it('copyAgents would install agents if called — gate in install() is load-bearing', () => {
    const dest = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), 'gsp-codex-guard-')),
      'agents'
    );

    try {
      const count = copyAgents(path.join(FIXTURES, 'agents'), dest, '~/.codex/', 'codex');
      assert.equal(count, 1, 'copyAgents blindly copies if called');

      const content = fs.readFileSync(path.join(dest, 'gsp-test-agent.md'), 'utf8');
      assert.ok(content.includes('AskUserQuestion'),
        'codex has no agent conversion — gate in install() prevents this');
    } finally {
      cleanup(path.dirname(dest));
    }
  });
});

// ═══════════════════════════════════════════════════════════
// 5. BUNDLES (prompts, templates, references)
// ═══════════════════════════════════════════════════════════

describe('Bundle copy — OpenCode', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('replaces paths and converts invocation syntax', () => {
    const dest = path.join(tmpDir, 'prompts');
    copyTemplates(path.join(FIXTURES, 'prompts'), dest, '~/.config/opencode/', 'opencode');

    const content = fs.readFileSync(path.join(dest, 'system.md'), 'utf8');
    assert.ok(content.includes('~/.config/opencode/'), 'opencode path');
    assert.ok(!content.includes('~/.claude/'), 'no claude path');
    assert.ok(content.includes('/gsp-build'), '/gsp: → /gsp-');
  });
});

describe('Bundle copy — Gemini', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('replaces paths', () => {
    const dest = path.join(tmpDir, 'prompts');
    copyTemplates(path.join(FIXTURES, 'prompts'), dest, '~/.gemini/', 'gemini');

    const content = fs.readFileSync(path.join(dest, 'system.md'), 'utf8');
    assert.ok(content.includes('~/.gemini/'), 'gemini path');
    assert.ok(!content.includes('~/.claude/'), 'no claude path');
  });
});

describe('Bundle copy — Codex', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('replaces paths and converts invocation syntax', () => {
    const dest = path.join(tmpDir, 'prompts');
    copyTemplates(path.join(FIXTURES, 'prompts'), dest, '~/.codex/', 'codex');

    const content = fs.readFileSync(path.join(dest, 'system.md'), 'utf8');
    assert.ok(content.includes('~/.codex/'), 'codex path');
    assert.ok(!content.includes('~/.claude/'), 'no claude path');
    assert.ok(content.includes('$gsp-build'), '/gsp: → $gsp-');
  });
});

describe('Bundle copy — integrity', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('copies JSON files verbatim (no corruption)', () => {
    const dest = path.join(tmpDir, 'templates');
    copyTemplates(path.join(FIXTURES, 'templates'), dest, '~/.config/opencode/', 'opencode');

    const parsed = JSON.parse(fs.readFileSync(path.join(dest, 'config.json'), 'utf8'));
    assert.equal(parsed.project_type, 'test');
    assert.equal(parsed.version, '0.0.1');
  });

  it('recreates directory tree structure', () => {
    const dest = path.join(tmpDir, 'references');
    copyTemplates(path.join(FIXTURES, 'references'), dest, '~/.config/opencode/', 'opencode');
    assert.ok(fs.existsSync(path.join(dest, 'chunk-format.md')));
  });
});

// ═══════════════════════════════════════════════════════════
// 6. INSTALL SAFETY (CLI end-to-end, temp --config-dir and HOME)
//    Settings are never clobbered, only manifest paths get deleted,
//    the user's statusLine comes back.
// ═══════════════════════════════════════════════════════════

const { spawnSync } = require('child_process');
const { readSettings, writeSettings } = require('../../bin/install.js');
const INSTALLER = path.join(__dirname, '..', '..', 'bin', 'install.js');

function installerEnv(home) {
  const env = { ...process.env, HOME: home, NO_COLOR: '1' };
  for (const k of ['CLAUDE_CONFIG_DIR', 'OPENCODE_CONFIG_DIR', 'OPENCODE_CONFIG', 'XDG_CONFIG_HOME', 'GEMINI_CONFIG_DIR', 'CODEX_CONFIG_DIR']) delete env[k];
  return env;
}

function runInstaller(configDir, ...flags) {
  const env = installerEnv(path.join(path.dirname(configDir), 'home'));
  const runtime = flags.find(f => ['--claude', '--opencode', '--gemini', '--codex'].includes(f)) ? [] : ['--claude'];
  return spawnSync(process.execPath, [INSTALLER, ...runtime, '--global', '--config-dir', configDir, '-q', ...flags], { env, encoding: 'utf8' });
}

// Local (project) install: runs in projectDir, so targets are <projectDir>/.claude etc.
function runLocal(projectDir, ...flags) {
  const env = installerEnv(path.join(path.dirname(projectDir), 'home'));
  return spawnSync(process.execPath, [INSTALLER, '--local', '-q', ...flags], { env, cwd: projectDir, encoding: 'utf8' });
}

function writeUserFiles(dir) {
  const files = { 'templates/mine.md': 'my template', 'references/mine.md': 'my ref', 'skills/gsp-mine/SKILL.md': 'my skill' };
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  }
  return files;
}

function assertUserFiles(dir, files, when) {
  for (const [rel, content] of Object.entries(files)) {
    assert.equal(fs.readFileSync(path.join(dir, rel), 'utf8'), content, `${rel} survives ${when}`);
  }
}

describe('Install safety — settings.json', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('corrupt settings.json aborts install and uninstall, file byte-identical', () => {
    const target = path.join(tmpDir, 'claude');
    fs.mkdirSync(target);
    const corrupt = '{ "permissions": { "allow": ["Bash"] }, }';
    fs.writeFileSync(path.join(target, 'settings.json'), corrupt);

    for (const flags of [[], ['--uninstall']]) {
      const r = runInstaller(target, ...flags);
      assert.equal(r.status, 1, `exits non-zero (${flags.join(' ') || 'install'})`);
      assert.match(r.stderr, /Could not parse .*settings\.json: fix or move it, then re-run/);
      assert.equal(fs.readFileSync(path.join(target, 'settings.json'), 'utf8'), corrupt);
      assert.deepEqual(fs.readdirSync(target), ['settings.json'], 'nothing else written');
    }
  });

  it('dangling settings.json symlink aborts install and uninstall, stays a symlink', () => {
    const target = path.join(tmpDir, 'claude');
    fs.mkdirSync(target);
    const link = path.join(target, 'settings.json');
    fs.symlinkSync(path.join(tmpDir, 'dotfiles', 'settings.json'), link);

    for (const flags of [[], ['--uninstall']]) {
      const r = runInstaller(target, ...flags);
      assert.equal(r.status, 1, `exits non-zero (${flags.join(' ') || 'install'})`);
      assert.match(r.stderr, /Could not resolve .*settings\.json: fix or move it, then re-run/);
      assert.ok(fs.lstatSync(link).isSymbolicLink(), 'still a symlink');
      assert.deepEqual(fs.readdirSync(target), ['settings.json'], 'nothing else written');
    }
    assert.throws(() => writeSettings(link, { a: 1 }), /Could not resolve/);
    assert.ok(fs.lstatSync(link).isSymbolicLink(), 'writeSettings does not replace the symlink');
  });

  it('writeSettings backs up the original once and leaves no temp file', () => {
    const p = path.join(tmpDir, 'settings.json');
    fs.writeFileSync(p, '{"a":1}');
    writeSettings(p, { a: 2 });
    writeSettings(p, { a: 3 });
    assert.equal(fs.readFileSync(`${p}.gsp-bak`, 'utf8'), '{"a":1}', 'backup holds the original');
    assert.deepEqual(readSettings(p), { a: 3 });
    assert.deepEqual(fs.readdirSync(tmpDir).sort(), ['settings.json', 'settings.json.gsp-bak']);
  });
});

describe('Install safety — manifest', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('user templates, references and gsp-* skills survive install, reinstall, uninstall', () => {
    const target = path.join(tmpDir, 'claude');
    const files = writeUserFiles(target);

    assert.equal(runInstaller(target).status, 0);
    assertUserFiles(target, files, 'install');
    const manifest = JSON.parse(fs.readFileSync(path.join(target, 'gsp-manifest.json'), 'utf8'));
    assert.ok(manifest.files.includes('skills/gsp-polish/SKILL.md'), 'manifest records skill files');
    assert.ok(!manifest.files.some(f => f.includes('mine')), 'manifest never lists user files');

    assert.equal(runInstaller(target).status, 0);
    assertUserFiles(target, files, 'reinstall');

    assert.equal(runInstaller(target, '--uninstall').status, 0);
    assertUserFiles(target, files, 'uninstall');
    assert.ok(!fs.existsSync(path.join(target, 'skills', 'gsp-polish')), 'GSP skills removed');
    assert.ok(!fs.existsSync(path.join(target, 'gsp-manifest.json')), 'manifest removed');
    assert.ok(!fs.existsSync(path.join(target, 'VERSION')), 'VERSION removed');
  });

  it('every runtime round-trips without touching user files', () => {
    const codexSkills = path.join(tmpDir, 'home', '.agents', 'skills');
    fs.mkdirSync(path.join(codexSkills, 'my-skill'), { recursive: true });
    fs.writeFileSync(path.join(codexSkills, 'my-skill', 'SKILL.md'), 'my codex skill');
    for (const runtime of ['--opencode', '--gemini', '--codex']) {
      const target = path.join(tmpDir, runtime.slice(2));
      const files = writeUserFiles(target);
      assert.equal(runInstaller(target, runtime).status, 0, `${runtime} install`);
      assert.equal(runInstaller(target, runtime).status, 0, `${runtime} reinstall`);
      assert.equal(runInstaller(target, runtime, '--uninstall').status, 0, `${runtime} uninstall`);
      assertUserFiles(target, files, `${runtime} round trip`);
      assert.ok(!fs.existsSync(path.join(target, 'VERSION')), `${runtime} VERSION removed`);
    }
    assert.deepEqual(fs.readdirSync(codexSkills), ['my-skill'], 'GSP codex skills removed, user skill kept');
    assert.equal(fs.readFileSync(path.join(codexSkills, 'my-skill', 'SKILL.md'), 'utf8'), 'my codex skill');
  });

  it('legacy install (VERSION, no manifest) upgrades cleanly', () => {
    // Pre-manifest layout: prompts/, references/, templates/ symlinked into a GSP checkout, VERSION, no manifest
    const target = path.join(tmpDir, 'claude');
    const repoTemplates = path.join(tmpDir, 'old-repo', 'gsp', 'templates');
    const old = {
      'VERSION': '0.9.0',
      'skills/gsp-polish/SKILL.md': 'old', 'skills/gsp-palette/SKILL.md': 'stale',
      'agents/gsp-polisher.md': 'old', 'hooks/gsp-statusline.js': 'old',
    };
    const user = {
      'prompts/mine.md': 'my prompt', 'references/mine.md': 'my ref',
      'skills/my-skill/SKILL.md': 'my skill', 'agents/my-agent.md': 'my agent',
    };
    for (const [rel, content] of Object.entries({ ...old, ...user })) {
      fs.mkdirSync(path.dirname(path.join(target, rel)), { recursive: true });
      fs.writeFileSync(path.join(target, rel), content);
    }
    fs.mkdirSync(repoTemplates, { recursive: true });
    fs.writeFileSync(path.join(repoTemplates, 'changelog.md'), 'repo copy');
    fs.symlinkSync(repoTemplates, path.join(target, 'templates'));

    const r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(path.join(target, 'gsp-manifest.json')), 'manifest written on upgrade');
    assert.ok(!fs.existsSync(path.join(target, 'skills', 'gsp-palette')), 'retired gsp- skill cleaned');
    assert.notEqual(fs.readFileSync(path.join(target, 'skills', 'gsp-polish', 'SKILL.md'), 'utf8'), 'old', 'skills reinstalled');
    assert.notEqual(fs.readFileSync(path.join(target, 'agents', 'gsp-polisher.md'), 'utf8'), 'old', 'agents reinstalled');
    assert.ok(fs.lstatSync(path.join(target, 'templates')).isDirectory(), 'templates symlink replaced by a real dir');
    assert.equal(fs.readFileSync(path.join(repoTemplates, 'changelog.md'), 'utf8'), 'repo copy', 'symlink target untouched');
    assert.notEqual(fs.readFileSync(path.join(target, 'VERSION'), 'utf8'), '0.9.0', 'VERSION updated');
    assertUserFiles(target, user, 'legacy upgrade');
  });

  it('a user file at a GSP path survives install, reinstall and uninstall', () => {
    const target = path.join(tmpDir, 'claude');
    const user = { 'hooks/lint-check.sh': 'my lint hook', 'templates/changelog.md': 'my changelog' };
    for (const [rel, content] of Object.entries(user)) {
      fs.mkdirSync(path.dirname(path.join(target, rel)), { recursive: true });
      fs.writeFileSync(path.join(target, rel), content);
    }
    const r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Kept your .*templates\/changelog\.md/);
    const manifest = JSON.parse(fs.readFileSync(path.join(target, 'gsp-manifest.json'), 'utf8'));
    for (const rel of Object.keys(user)) assert.ok(!manifest.files.includes(rel), `${rel} not in manifest`);
    assertUserFiles(target, user, 'install');
    assert.equal(runInstaller(target).status, 0);
    assertUserFiles(target, user, 'reinstall');
    assert.equal(runInstaller(target, '--uninstall').status, 0);
    assertUserFiles(target, user, 'uninstall');
  });

  it('refuses manifest entries through a symlink out of the target, or naming settings.json', () => {
    const target = path.join(tmpDir, 'claude');
    assert.equal(runInstaller(target).status, 0);
    const outside = path.join(tmpDir, 'outside');
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, 'victim.md'), 'keep me');
    fs.symlinkSync(outside, path.join(target, 'skills', 'escape'));
    const manifestPath = path.join(target, 'gsp-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.files.push('skills/escape/victim.md', 'settings.json', '../outside/victim.md');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));

    const r = runInstaller(target, '--uninstall');
    assert.equal(r.status, 1, 'skipped entries: not a clean uninstall');
    assert.match(r.stdout, /Skipped manifest entry/);
    assert.match(r.stdout, /only partly uninstalled/);
    assert.doesNotMatch(r.stdout, /GSP has been uninstalled/);
    assert.ok(fs.existsSync(manifestPath), 'manifest kept when entries were skipped');
    assert.equal(fs.readFileSync(path.join(outside, 'victim.md'), 'utf8'), 'keep me', 'file behind symlink survives');
    assert.ok(fs.existsSync(path.join(target, 'settings.json')), 'settings.json survives');
  });

  it('corrupt manifest aborts before anything is written', () => {
    for (const bad of ['{ "files": [', '{"files": "skills"}', '{"files": [1]}']) {
      const target = path.join(tmpDir, 'claude');
      cleanup(target);
      fs.mkdirSync(target);
      fs.writeFileSync(path.join(target, 'gsp-manifest.json'), bad);
      for (const flags of [[], ['--uninstall']]) {
        const r = runInstaller(target, ...flags);
        assert.equal(r.status, 1, `${bad} (${flags.join(' ') || 'install'}) exits non-zero`);
        assert.match(r.stderr, /Could not parse .*gsp-manifest\.json/);
        assert.deepEqual(fs.readdirSync(target), ['gsp-manifest.json'], 'nothing else written');
        assert.equal(fs.readFileSync(path.join(target, 'gsp-manifest.json'), 'utf8'), bad);
      }
    }
  });

  it('corrupt manifest in a second runtime aborts before the first is installed', () => {
    const project = path.join(tmpDir, 'project');
    fs.mkdirSync(path.join(project, '.gemini'), { recursive: true });
    fs.writeFileSync(path.join(project, '.gemini', 'gsp-manifest.json'), '{"files": null}');
    const r = runLocal(project, '--claude', '--gemini');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Could not parse .*gsp-manifest\.json/);
    assert.ok(!fs.existsSync(path.join(project, '.claude')), 'claude runtime untouched');
    assert.deepEqual(fs.readdirSync(path.join(project, '.gemini')), ['gsp-manifest.json']);
  });
});

describe('Install safety — statusLine and hook paths', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('restores a pre-existing custom statusLine on uninstall, even after reinstall', () => {
    const target = path.join(tmpDir, 'claude');
    fs.mkdirSync(target);
    const mine = { type: 'command', command: 'my-statusline.sh' };
    fs.writeFileSync(path.join(target, 'settings.json'), JSON.stringify({ statusLine: mine, permissions: { allow: ['Bash'] } }));

    assert.equal(runInstaller(target, '--force-statusline').status, 0);
    assert.match(readSettings(path.join(target, 'settings.json')).statusLine.command, /hooks\/gsp-statusline\.js/);
    assert.equal(runInstaller(target, '--force-statusline').status, 0);

    assert.equal(runInstaller(target, '--uninstall').status, 0);
    const settings = readSettings(path.join(target, 'settings.json'));
    assert.deepEqual(settings.statusLine, mine, 'custom statusLine restored');
    assert.deepEqual(settings.permissions, { allow: ['Bash'] }, 'permissions untouched');
  });

  it('removes the statusLine key on uninstall when there was none', () => {
    const target = path.join(tmpDir, 'claude');
    assert.equal(runInstaller(target).status, 0);
    assert.equal(runInstaller(target, '--uninstall').status, 0);
    assert.ok(!('statusLine' in readSettings(path.join(target, 'settings.json'))));
  });

  it('restores the statusLine before removing the manifest: a failed write keeps the manifest', () => {
    const target = path.join(tmpDir, 'claude');
    fs.mkdirSync(target);
    const mine = { type: 'command', command: 'my-statusline.sh' };
    fs.writeFileSync(path.join(target, 'settings.json'), JSON.stringify({ statusLine: mine }));
    assert.equal(runInstaller(target, '--force-statusline').status, 0);

    // settings.json lives in a read-only dotfiles dir, so the restore write fails
    const ro = path.join(tmpDir, 'dotfiles');
    fs.mkdirSync(ro);
    fs.renameSync(path.join(target, 'settings.json'), path.join(ro, 'settings.json'));
    fs.symlinkSync(path.join(ro, 'settings.json'), path.join(target, 'settings.json'));
    fs.chmodSync(ro, 0o555);
    try {
      const r = runInstaller(target, '--uninstall');
      assert.equal(r.status, 1, 'failed restore exits non-zero');
      assert.doesNotMatch(r.stderr, /\n\s+at /, 'no stack trace');
      assert.ok(fs.existsSync(path.join(target, 'gsp-manifest.json')), 'manifest kept for a re-run');
    } finally { fs.chmodSync(ro, 0o755); }

    const r = runInstaller(target, '--uninstall');
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(readSettings(path.join(target, 'settings.json')).statusLine, mine, 'restored on re-run');
    assert.ok(!fs.existsSync(path.join(target, 'gsp-manifest.json')), 'manifest removed last');
  });

  // 0.11.0 dropped the lint hook from the agents; the invariant left is that no repo-only or absolute path ships
  it('local copy install bakes no repo-only or absolute hook path into agents', () => {
    const project = path.join(tmpDir, 'project');
    fs.mkdirSync(project);
    const r = runLocal(project, '--claude');
    assert.equal(r.status, 0, r.stderr);
    const content = fs.readFileSync(path.join(project, '.claude', 'agents', 'gsp-polisher.md'), 'utf8');
    assert.ok(!content.includes('/scripts/lint-check.sh'), 'no hook path that only exists in the GSP repo');
    assert.ok(!content.includes(project), 'no absolute project path baked in');
    assert.ok(!fs.existsSync(path.join(project, '.claude', 'hooks', 'gsp-lint-check.sh')), 'no hook script installed');
  });

  it('polisher and project-builder agents carry no repo-only hook path', () => {
    const target = path.join(tmpDir, 'claude');
    assert.equal(runInstaller(target).status, 0);
    const manifest = JSON.parse(fs.readFileSync(path.join(target, 'gsp-manifest.json'), 'utf8'));
    for (const agent of ['gsp-polisher.md', 'gsp-project-builder.md']) {
      const content = fs.readFileSync(path.join(target, 'agents', agent), 'utf8');
      assert.ok(!content.includes('${CLAUDE_PROJECT_ROOT}'), `${agent} has no repo placeholder`);
      assert.ok(!content.includes('/scripts/lint-check.sh'), `${agent} has no repo-only hook path`);
    }
    assert.ok(!manifest.files.includes('hooks/gsp-lint-check.sh'), 'no hook script in manifest');
  });

  it('Gemini install writes no statusLine (it is Claude-only)', () => {
    const target = path.join(tmpDir, 'gemini');
    assert.equal(runInstaller(target, '--gemini', '--force-statusline').status, 0);
    assert.ok(!('statusLine' in readSettings(path.join(target, 'settings.json'))), 'no statusLine');
    assert.ok(!fs.existsSync(path.join(target, 'hooks', 'gsp-statusline.js')));
  });

  it('refuses an install path with a quote, $, backtick or newline before writing anything', () => {
    for (const ch of ["'", '"', '$', '`', '\n']) {
      const target = path.join(tmpDir, `bad${ch}dir`);
      const r = runInstaller(target, '--claude');
      assert.equal(r.status, 1, JSON.stringify(ch));
      assert.match(r.stderr, /can't put in shell commands safely/);
      assert.ok(!fs.existsSync(target), `${JSON.stringify(ch)}: nothing written`);
    }
  });
});

// ═══════════════════════════════════════════════════════════
// 7. 0.11.0 SAFETY RELEASE (CLI end-to-end against a seeded pre-manifest install)
//    Legacy cleanup goes by shipped name, never by gsp- prefix; legacy leftovers
//    are only removed on proof of an old install; symlinked dirs uninstall for real.
// ═══════════════════════════════════════════════════════════

function seed(dir, files) {
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  }
  return files;
}

// What <=0.10.1 left behind: VERSION, no manifest, shipped skills (one since retired) and an agent
const LEGACY = {
  'VERSION': '0.10.0',
  'skills/gsp-polish/SKILL.md': 'old', 'skills/gsp-palette/SKILL.md': 'old retired',
  'skills/get-shit-pretty/SKILL.md': 'old', 'agents/gsp-polisher.md': 'old',
};
const MINE = { 'skills/gsp-my-own-skill/SKILL.md': 'my own skill', 'skills/gsp-my-own-skill/notes/a.md': 'my notes' };

describe('0.11.0 — legacy install keeps user-made gsp-* skills', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('user skill and corrupt settings.json survive install, upgrade and uninstall', () => {
    const target = path.join(tmpDir, 'claude');
    seed(target, LEGACY);
    seed(target, MINE);
    const corrupt = '{ "permissions": { "allow": ["Bash"] }, }';
    fs.writeFileSync(path.join(target, 'settings.json'), corrupt);

    // Corrupt settings: every mode aborts with nothing touched
    for (const flags of [[], [], ['--uninstall']]) {
      const r = runInstaller(target, ...flags);
      assert.equal(r.status, 1, `aborts (${flags.join(' ') || 'install'})`);
      assert.equal(fs.readFileSync(path.join(target, 'settings.json'), 'utf8'), corrupt, 'corrupt settings byte-identical');
      assertUserFiles(target, { ...LEGACY, ...MINE }, 'an aborted run');
      assert.ok(!fs.existsSync(path.join(target, 'settings.json.gsp-bak')), 'no backup of a file never written');
    }

    // Settings fixed by the user: the real run
    const settings = { permissions: { allow: ['Bash'] } };
    fs.writeFileSync(path.join(target, 'settings.json'), JSON.stringify(settings));
    let r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Kept your .*gsp-my-own-skill/);
    assertUserFiles(target, MINE, 'install');
    assert.ok(!fs.existsSync(path.join(target, 'skills', 'gsp-palette')), 'retired shipped skill removed');
    assert.notEqual(fs.readFileSync(path.join(target, 'skills', 'gsp-polish', 'SKILL.md'), 'utf8'), 'old', 'shipped skill replaced');

    r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assertUserFiles(target, MINE, 'upgrade');

    r = runInstaller(target, '--uninstall');
    assert.equal(r.status, 0, r.stderr);
    assertUserFiles(target, MINE, 'uninstall');
    assert.deepEqual(fs.readdirSync(path.join(target, 'skills')), ['gsp-my-own-skill'], 'shipped skills removed, user skill kept');
    assert.deepEqual(readSettings(path.join(target, 'settings.json')).permissions, settings.permissions);
  });

  it('uninstalling a legacy install directly keeps the user skill and removes shipped ones', () => {
    const target = path.join(tmpDir, 'claude');
    seed(target, LEGACY);
    seed(target, MINE);
    const r = runInstaller(target, '--uninstall');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Kept your .*gsp-my-own-skill/);
    assertUserFiles(target, MINE, 'legacy uninstall');
    assert.deepEqual(fs.readdirSync(path.join(target, 'skills')), ['gsp-my-own-skill']);
    assert.ok(!fs.existsSync(path.join(target, 'VERSION')));
  });

  it('Codex: user skill in ~/.agents/skills survives a legacy upgrade and uninstall', () => {
    const target = path.join(tmpDir, 'codex');
    const agentsSkills = path.join(tmpDir, 'home', '.agents');
    seed(target, { 'VERSION': '0.10.0' });
    seed(agentsSkills, { 'skills/gsp-polish/SKILL.md': 'old', ...MINE });
    assert.equal(runInstaller(target, '--codex').status, 0);
    assertUserFiles(agentsSkills, MINE, 'codex upgrade');
    assert.equal(runInstaller(target, '--codex', '--uninstall').status, 0);
    assertUserFiles(agentsSkills, MINE, 'codex uninstall');
    assert.deepEqual(fs.readdirSync(path.join(agentsSkills, 'skills')), ['gsp-my-own-skill']);
  });

  it('symlinked skills/ (dotfiles): user skill survives and uninstall really removes GSP', () => {
    const target = path.join(tmpDir, 'claude');
    const dotfiles = path.join(tmpDir, 'dotfiles');
    seed(target, { 'VERSION': '0.10.0', 'agents/gsp-polisher.md': 'old' });
    seed(dotfiles, { 'skills/gsp-polish/SKILL.md': 'old', 'skills/gsp-palette/SKILL.md': 'old retired', ...MINE });
    fs.symlinkSync(path.join(dotfiles, 'skills'), path.join(target, 'skills'));

    for (const when of ['install', 'upgrade']) {
      const r = runInstaller(target);
      assert.equal(r.status, 0, r.stderr);
      assert.doesNotMatch(r.stdout, /Skipped manifest entry/, when);
      assertUserFiles(dotfiles, MINE, when);
      assert.notEqual(fs.readFileSync(path.join(dotfiles, 'skills', 'gsp-polish', 'SKILL.md'), 'utf8'), 'old', `${when} wrote through the symlink`);
    }
    // An upgrade must replace GSP's own files behind the symlink, not keep them as "yours"
    fs.writeFileSync(path.join(dotfiles, 'skills', 'gsp-polish', 'SKILL.md'), 'stale copy');
    let r = runInstaller(target);
    assert.doesNotMatch(r.stdout, /Kept your .*gsp-polish/);
    assert.notEqual(fs.readFileSync(path.join(dotfiles, 'skills', 'gsp-polish', 'SKILL.md'), 'utf8'), 'stale copy');

    r = runInstaller(target, '--uninstall');
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /Skipped manifest entry/);
    assert.match(r.stdout, /GSP has been uninstalled/);
    assert.ok(fs.lstatSync(path.join(target, 'skills')).isSymbolicLink(), 'the user symlink stays');
    assert.deepEqual(fs.readdirSync(path.join(dotfiles, 'skills')), ['gsp-my-own-skill'], 'GSP skills gone from the symlink target');
    assertUserFiles(dotfiles, MINE, 'uninstall');
    assert.ok(!fs.existsSync(path.join(target, 'gsp-manifest.json')), 'manifest removed');
    assert.ok(!fs.existsSync(path.join(target, 'VERSION')), 'VERSION removed');
  });

  it("a user's symlinked templates/ is kept on a legacy upgrade (only links into a gsp/ tree are GSP's)", () => {
    const target = path.join(tmpDir, 'claude');
    const mine = path.join(tmpDir, 'dotfiles', 'templates');
    seed(target, LEGACY);
    seed(mine, { 'mine.md': 'my template' });
    fs.symlinkSync(mine, path.join(target, 'templates'));
    const r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Kept your .*templates/);
    assert.equal(runInstaller(target, '--uninstall').status, 0);
    assert.ok(fs.lstatSync(path.join(target, 'templates')).isSymbolicLink(), 'symlink kept');
    assert.deepEqual(fs.readdirSync(mine), ['mine.md'], 'user template kept, GSP templates removed again');
  });
});

describe('0.11.0 — legacy leftovers need proof of an old install', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  const OTHERS = {
    'get-shit-pretty/README.md': 'my clone', 'get-shit-pretty/package.json': '{"name":"get-shit-pretty"}',
    'commands/gsp/mine.md': 'my command', 'commands/gsp-mine.md': 'my command', 'command/gsp-help.md': 'my command',
  };

  it('get-shit-pretty/ without VERSION and gsp-named commands survive where GSP was never installed', () => {
    for (const runtime of ['--claude', '--opencode', '--gemini']) {
      const target = path.join(tmpDir, runtime.slice(2));
      seed(target, OTHERS);
      for (const flags of [[], [], ['--uninstall']]) {
        const r = runInstaller(target, runtime, ...flags);
        assert.equal(r.status, 0, r.stderr);
        assertUserFiles(target, OTHERS, `${runtime} ${flags.join(' ') || 'install'}`);
      }
    }
  });

  it('on a legacy install: a repo clone (VERSION + package.json) survives, user commands survive, shipped commands go', () => {
    const target = path.join(tmpDir, 'claude');
    const clone = { ...OTHERS, 'get-shit-pretty/VERSION': '0.10.0' };
    delete clone['command/gsp-help.md'];
    seed(target, { ...LEGACY, ...clone, 'commands/gsp/help.md': 'old', 'commands/gsp-brand.md': 'old' });
    const r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assertUserFiles(target, clone, 'legacy upgrade');
    assert.ok(!fs.existsSync(path.join(target, 'commands', 'gsp', 'help.md')), 'shipped command removed');
    assert.ok(!fs.existsSync(path.join(target, 'commands', 'gsp-brand.md')), 'shipped flat command removed');
  });

  it('the <=0.4 bundle (get-shit-pretty/VERSION, no package.json) is removed', () => {
    const target = path.join(tmpDir, 'claude');
    seed(target, { 'get-shit-pretty/VERSION': '0.4.0', 'get-shit-pretty/templates/x.md': 'old', 'commands/gsp/help.md': 'old' });
    assert.equal(runInstaller(target).status, 0);
    assert.ok(!fs.existsSync(path.join(target, 'get-shit-pretty')), 'bundle removed');
    assert.ok(!fs.existsSync(path.join(target, 'commands', 'gsp')), 'commands/gsp emptied and removed');
  });
});

describe('0.11.0 — settings backup, statusLine ownership, --local in $HOME', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('settings.json.gsp-bak keeps the pre-GSP original across runs', () => {
    const target = path.join(tmpDir, 'claude');
    const original = '{"permissions":{"allow":["Bash"]}}';
    seed(target, { 'settings.json': original });
    assert.equal(runInstaller(target).status, 0);
    assert.equal(fs.readFileSync(path.join(target, 'settings.json.gsp-bak'), 'utf8'), original);
    assert.notEqual(fs.readFileSync(path.join(target, 'settings.json'), 'utf8'), original, 'settings now carry the statusLine');
    assert.equal(runInstaller(target).status, 0);
    assert.equal(runInstaller(target, '--uninstall').status, 0);
    assert.equal(fs.readFileSync(path.join(target, 'settings.json.gsp-bak'), 'utf8'), original, 'backup not overwritten by later runs');
  });

  it('a symlink at the .gsp-bak path is not written through', () => {
    const target = path.join(tmpDir, 'claude');
    seed(target, { 'settings.json': '{"a":1}' });
    for (const victim of ['victim.txt', 'missing.txt']) { // live and dangling
      const bak = path.join(target, 'settings.json.gsp-bak');
      fs.rmSync(bak, { force: true });
      fs.writeFileSync(path.join(tmpDir, 'victim.txt'), 'keep me');
      fs.symlinkSync(path.join(tmpDir, victim), bak);
      assert.equal(runInstaller(target).status, 0);
      assert.ok(fs.lstatSync(bak).isSymbolicLink(), 'still the symlink');
      assert.equal(fs.readFileSync(path.join(tmpDir, 'victim.txt'), 'utf8'), 'keep me');
      assert.ok(!fs.existsSync(path.join(tmpDir, 'missing.txt')), 'nothing created through a dangling link');
    }
  });

  it("a user's statusLine that only mentions statusline-dispatcher is theirs: kept on install and uninstall", () => {
    const target = path.join(tmpDir, 'claude');
    const mine = { type: 'command', command: 'node /opt/mine/hooks/statusline-dispatcher.js --mine' };
    const theirs = { type: 'command', command: 'node "/opt/other/.claude/hooks/statusline-dispatcher.js"' };
    for (const statusLine of [mine, theirs]) {
      seed(target, { 'settings.json': JSON.stringify({ statusLine }) });
      const r = runInstaller(target);
      assert.match(r.stdout, /Skipping statusline \(already configured\)/);
      assert.equal(runInstaller(target, '--uninstall').status, 0);
      assert.deepEqual(readSettings(path.join(target, 'settings.json')).statusLine, statusLine, 'left alone');
    }
  });

  it('--local run from $HOME installs globally: no cwd-relative statusline or hook paths in ~/.claude', () => {
    const home = path.join(tmpDir, 'home'); // runLocal sets HOME to <tmp>/home, and runs there
    fs.mkdirSync(home);
    const r = runLocal(home, '--claude');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /installing globally/);
    const cmd = readSettings(path.join(home, '.claude', 'settings.json')).statusLine.command;
    assert.equal(cmd, `node "${path.join(home, '.claude').replace(/\\/g, '/')}/hooks/gsp-statusline.js"`);
    const agent = fs.readFileSync(path.join(home, '.claude', 'agents', 'gsp-polisher.md'), 'utf8');
    assert.ok(!agent.includes('CLAUDE_PROJECT_DIR'), 'hook path is not project-relative');

    // A cwd-relative command an older version wrote there is recognised as GSP's and replaced
    const settingsPath = path.join(home, '.claude', 'settings.json');
    fs.writeFileSync(settingsPath, JSON.stringify({ statusLine: { type: 'command', command: 'node .claude/hooks/statusline-dispatcher.js' } }));
    assert.equal(runLocal(home, '--claude').status, 0);
    assert.equal(readSettings(settingsPath).statusLine.command, cmd);
    assert.equal(runLocal(home, '--claude', '--uninstall').status, 0);
    assert.ok(!('statusLine' in readSettings(settingsPath)), 'removed on uninstall');
  });

  it('a manifest entry behind a symlinked skill dir is neither deleted nor overwritten', () => {
    // A crafted manifest (e.g. committed in a hostile repo): lists a file, but its dir is a symlink out of the target
    const target = path.join(tmpDir, 'claude');
    const outside = path.join(tmpDir, 'outside');
    seed(outside, { 'SKILL.md': 'keep me' });
    seed(target, { 'gsp-manifest.json': JSON.stringify({ version: '0.11.0', files: ['skills/gsp-polish/SKILL.md'] }), 'skills/x': '' });
    fs.symlinkSync(outside, path.join(target, 'skills', 'gsp-polish'));
    const r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Kept your .*gsp-polish\/SKILL\.md/);
    assert.equal(fs.readFileSync(path.join(outside, 'SKILL.md'), 'utf8'), 'keep me');
  });
});

describe('0.11.0 — review fixes: symlinks, partial installs, user files inside shipped skills', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('skills/ replaced by a symlink after install: the link and a user skill survive upgrade and uninstall', () => {
    const target = path.join(tmpDir, 'claude');
    const moved = path.join(tmpDir, 'dotfiles', 'skills');
    const link = path.join(target, 'skills');
    assert.equal(runInstaller(target).status, 0);
    fs.mkdirSync(path.dirname(moved));
    fs.renameSync(link, moved);
    fs.symlinkSync(moved, link);
    const mine = seed(moved, { 'my-skill/SKILL.md': 'my skill' });

    let r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.lstatSync(link).isSymbolicLink(), 'link survives upgrade');
    assert.match(r.stdout, /Kept your .*claude\/skills /);
    assert.ok(fs.existsSync(path.join(moved, 'gsp-polish', 'SKILL.md')), 'upgrade wrote through the link');

    r = runInstaller(target, '--uninstall');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.lstatSync(link).isSymbolicLink(), 'link survives uninstall');
    assert.deepEqual(fs.readdirSync(moved), ['my-skill'], 'GSP skills gone, user skill kept');
    assertUserFiles(moved, mine, 'uninstall');
  });

  it('Codex --local: .agents/skills linked out of the project plus a committed manifest cannot touch files there', () => {
    const project = path.join(tmpDir, 'project');
    const outside = path.join(tmpDir, 'outside');
    const victims = seed(outside, { 'Documents/notes.txt': 'keep me', 'gsp-polish/SKILL.md': 'keep me too' });
    seed(project, { '.codex/gsp-manifest.json': JSON.stringify({
      version: '0.11.0', files: Object.keys(victims).map(f => `../.agents/skills/${f}`),
    }) });
    fs.mkdirSync(path.join(project, '.agents'));
    fs.symlinkSync(outside, path.join(project, '.agents', 'skills'));

    const r = runLocal(project, '--codex');
    assertUserFiles(outside, victims, 'install');
    assert.match(r.stdout, /Skipped manifest entry/);
    runLocal(project, '--codex', '--uninstall');
    assertUserFiles(outside, victims, 'uninstall');
  });

  it('--local through an in-project symlinked .claude/skills really updates and uninstalls', () => {
    const project = path.join(tmpDir, 'project');
    const shared = path.join(project, 'shared-skills');
    fs.mkdirSync(path.join(project, '.claude'), { recursive: true });
    fs.mkdirSync(shared);
    fs.symlinkSync(path.join('..', 'shared-skills'), path.join(project, '.claude', 'skills'));
    assert.equal(runLocal(project, '--claude').status, 0);

    const skill = path.join(shared, 'gsp-polish', 'SKILL.md');
    fs.writeFileSync(skill, 'stale copy');
    let r = runLocal(project, '--claude');
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /Skipped manifest entry|Kept your/);
    assert.notEqual(fs.readFileSync(skill, 'utf8'), 'stale copy', 'second install replaced the file');

    r = runLocal(project, '--claude', '--uninstall');
    assert.equal(r.status, 0, r.stdout);
    assert.deepEqual(fs.readdirSync(shared), [], 'GSP skills removed');
    assert.ok(fs.lstatSync(path.join(project, '.claude', 'skills')).isSymbolicLink(), 'the user symlink stays');
  });

  it('legacy install: a user file inside a shipped skill dir survives install and uninstall', () => {
    const target = path.join(tmpDir, 'claude');
    seed(target, { ...LEGACY, 'skills/gsp-style/SKILL.md': 'old' });
    const mine = seed(target, { 'skills/gsp-style/styles/mine.yml': 'my style' });

    let r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assertUserFiles(target, mine, 'install');
    assert.match(r.stdout, /Kept your .*gsp-style/);
    assert.notEqual(fs.readFileSync(path.join(target, 'skills', 'gsp-style', 'SKILL.md'), 'utf8'), 'old', 'GSP files rewritten in the kept dir');
    const manifest = JSON.parse(fs.readFileSync(path.join(target, 'gsp-manifest.json'), 'utf8'));
    assert.ok(manifest.files.includes('skills/gsp-style/SKILL.md'), 'and recorded');
    assert.ok(!manifest.files.some(f => f.includes('mine')), 'user file not recorded');

    r = runInstaller(target, '--uninstall');
    assert.equal(r.status, 0, r.stderr);
    assertUserFiles(target, mine, 'uninstall');
    assert.deepEqual(walkFiles(path.join(target, 'skills')), [path.join(target, 'skills', 'gsp-style', 'styles', 'mine.yml')], 'only the user file is left');
  });

  it('a copy that fails mid-install still leaves a manifest, so a rerun updates and uninstall removes what landed', () => {
    const target = path.join(tmpDir, 'claude');
    seed(target, LEGACY);
    const mine = seed(target, { 'templates/mine.md': 'my template' });
    fs.chmodSync(path.join(target, 'templates'), 0o555); // the templates copy throws EACCES after skills and agents landed
    try {
      const r = runInstaller(target);
      assert.equal(r.status, 1, 'failed copy exits non-zero');
      assert.ok(fs.existsSync(path.join(target, 'gsp-manifest.json')), 'manifest saved for what was created');
    } finally { fs.chmodSync(path.join(target, 'templates'), 0o755); }

    const skill = path.join(target, 'skills', 'gsp-polish', 'SKILL.md');
    fs.writeFileSync(skill, 'half-written');
    let r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /Kept your/);
    assert.notEqual(fs.readFileSync(skill, 'utf8'), 'half-written', 'rerun replaced the half-written file');

    r = runInstaller(target, '--uninstall');
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(fs.readdirSync(path.join(target, 'skills')), [], 'skills uninstalled');
    assertUserFiles(target, mine, 'uninstall');
  });

  it('--local from $HOME: no duplicate-skills warning pointing at the install just made', () => {
    const home = path.join(tmpDir, 'home');
    fs.mkdirSync(home);
    const r = runLocal(home, '--claude');
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /may cause duplicates|--uninstall/);
  });

  it('Codex --local from $HOME with CODEX_CONFIG_DIR set installs globally (same ~/.agents/skills)', () => {
    const home = path.join(tmpDir, 'home');
    const config = path.join(tmpDir, 'codex-config');
    fs.mkdirSync(home);
    const env = { ...installerEnv(home), CODEX_CONFIG_DIR: config };
    const r = spawnSync(process.execPath, [INSTALLER, '--codex', '--local', '-q'], { env, cwd: home, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /installing globally/);
    assert.ok(fs.existsSync(path.join(config, 'gsp-manifest.json')), 'installed to the global Codex config dir');
    assert.ok(!fs.existsSync(path.join(home, '.codex')), 'no local .codex in $HOME');
  });
});

// ═══════════════════════════════════════════════════════════
// RUNTIME DRIFT
//    No unresolvable variables ship, polish's wrapper ships in the skill,
//    and overlapping runtimes are warned about.
// ═══════════════════════════════════════════════════════════

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walkFiles(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}

describe('Runtime drift — installed content', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('no installed file keeps a variable its runtime cannot resolve', () => {
    const roots = { claude: [], opencode: [], gemini: [], codex: [path.join(tmpDir, 'home', '.agents', 'skills')] };
    for (const runtime of Object.keys(roots)) {
      const target = path.join(tmpDir, runtime);
      roots[runtime].push(target);
      const r = runInstaller(target, `--${runtime}`);
      assert.equal(r.status, 0, `${runtime}: ${r.stderr}`);
    }
    for (const [runtime, dirs] of Object.entries(roots)) {
      // $-prefixed only: skills also name the placeholder in prose ("a dollar sign followed by `{CLAUDE_SKILL_DIR}`")
      const banned = runtime === 'claude' ? /CLAUDE_PROJECT_ROOT/ : /CLAUDE_PROJECT_ROOT|\$\{?CLAUDE_SKILL_DIR|\$\{SKILL_DIR\}/;
      const files = dirs.flatMap(walkFiles).filter(f => /\.(md|json|ya?ml|toml)$/.test(f));
      assert.ok(files.length > 10, `${runtime}: scanned installed files`);
      const bad = files.filter(f => banned.test(fs.readFileSync(f, 'utf8')));
      assert.deepEqual(bad, [], `${runtime}: raw variables left`);
    }
  });

  it('polish ships its safety wrap in the skill for every runtime, not in hooks/', () => {
    const skillDirs = {
      claude: path.join(tmpDir, 'claude', 'skills'),
      opencode: path.join(tmpDir, 'opencode', 'skills'),
      gemini: path.join(tmpDir, 'gemini', 'skills'),
      codex: path.join(tmpDir, 'home', '.agents', 'skills'),
    };
    for (const [runtime, skills] of Object.entries(skillDirs)) {
      assert.equal(runInstaller(path.join(tmpDir, runtime), `--${runtime}`).status, 0, runtime);
      assert.ok(fs.existsSync(path.join(skills, 'gsp-polish', 'bin', 'polish-safety-wrap.sh')), `${runtime}: bin/ shipped`);
      assert.ok(!fs.existsSync(path.join(tmpDir, runtime, 'hooks', 'gsp-polish-safety-wrap.sh')), `${runtime}: not in hooks/`);
    }
    const skill = fs.readFileSync(path.join(skillDirs.claude, 'gsp-polish', 'SKILL.md'), 'utf8');
    assert.ok(skill.includes('${CLAUDE_SKILL_DIR}/bin/polish-safety-wrap.sh'), 'Claude skill resolves the wrapper');
    assert.ok(skill.includes('methodology/gsp-polisher.md'), 'Claude skill passes the methodology');
  });

  it('non-Claude runtimes get the installed skill dir for ${CLAUDE_SKILL_DIR}, never "."', () => {
    const globalSkills = {
      opencode: path.join(tmpDir, 'opencode', 'skills'),
      gemini: path.join(tmpDir, 'gemini', 'skills'),
      codex: path.join(tmpDir, 'home', '.agents', 'skills'),
    };
    for (const [runtime, skills] of Object.entries(globalSkills)) {
      assert.equal(runInstaller(path.join(tmpDir, runtime), `--${runtime}`).status, 0, runtime);
      const skill = fs.readFileSync(path.join(skills, 'gsp-polish', 'SKILL.md'), 'utf8');
      assert.ok(skill.includes(`${path.resolve(skills)}/gsp-polish/bin/polish-safety-wrap.sh`), `${runtime}: absolute in global install`);
      assert.ok(!skill.includes('`./bin/'), `${runtime}: no bare ./`);
    }
    const project = path.join(tmpDir, 'project');
    fs.mkdirSync(project);
    const localSkills = { opencode: '.opencode/skills', gemini: '.gemini/skills', codex: '.agents/skills' };
    for (const [runtime, rel] of Object.entries(localSkills)) {
      assert.equal(runLocal(project, `--${runtime}`).status, 0, runtime);
      const skill = fs.readFileSync(path.join(project, rel, 'gsp-polish', 'SKILL.md'), 'utf8');
      assert.ok(skill.includes(`\`${rel}/gsp-polish/bin/polish-safety-wrap.sh\``), `${runtime}: project-relative in local install`);
      const method = fs.readFileSync(path.join(project, rel, 'gsp-polish', 'methodology', 'gsp-polisher.md'), 'utf8');
      assert.ok(!method.includes('CLAUDE_SKILL_DIR'), `${runtime}: siblings rewritten too`);
    }
  });

  it('Gemini agents map Grep to grep_search', () => {
    const target = path.join(tmpDir, 'gemini');
    assert.equal(runInstaller(target, '--gemini').status, 0);
    const content = fs.readFileSync(path.join(target, 'agents', 'gsp-polisher.md'), 'utf8');
    assert.ok(content.includes('grep_search'), 'grep_search');
    assert.ok(!content.includes('search_file_content'), 'old tool name gone');
  });

  it('OpenCode agents install as subagents', () => {
    const target = path.join(tmpDir, 'opencode');
    assert.equal(runInstaller(target, '--opencode').status, 0);
    for (const f of fs.readdirSync(path.join(target, 'agents')).filter(f => f.startsWith('gsp-'))) {
      assert.match(fs.readFileSync(path.join(target, 'agents', f), 'utf8'), /^mode: subagent$/m, f);
    }
  });
});

describe('Agents — only gsp-* agents ship', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('no runtime installs agents/CLAUDE.md, and a user CLAUDE.md there survives reinstall and uninstall', () => {
    for (const runtime of ['claude', 'opencode', 'gemini']) {
      const target = path.join(tmpDir, runtime);
      assert.equal(runInstaller(target, `--${runtime}`).status, 0, runtime);
      assert.ok(!fs.existsSync(path.join(target, 'agents', 'CLAUDE.md')), `${runtime}: no CLAUDE.md in agents/`);
      const manifest = JSON.parse(fs.readFileSync(path.join(target, 'gsp-manifest.json'), 'utf8'));
      assert.ok(!manifest.files.includes('agents/CLAUDE.md'), `${runtime}: not in manifest`);
      fs.writeFileSync(path.join(target, 'agents', 'CLAUDE.md'), 'mine');
      assert.equal(runInstaller(target, `--${runtime}`).status, 0, `${runtime} reinstall`);
      assert.equal(runInstaller(target, `--${runtime}`, '--uninstall').status, 0, `${runtime} uninstall`);
      assert.equal(fs.readFileSync(path.join(target, 'agents', 'CLAUDE.md'), 'utf8'), 'mine', `${runtime}: user file kept`);
    }
  });

  it('legacy (pre-manifest) cleanup keeps a user agents/CLAUDE.md', () => {
    const target = path.join(tmpDir, 'claude');
    fs.mkdirSync(path.join(target, 'agents'), { recursive: true });
    fs.writeFileSync(path.join(target, 'VERSION'), '0.10.1');
    fs.writeFileSync(path.join(target, 'agents', 'CLAUDE.md'), 'mine');
    fs.writeFileSync(path.join(target, 'agents', 'gsp-polisher.md'), 'old gsp agent');
    assert.equal(runInstaller(target).status, 0);
    assert.equal(fs.readFileSync(path.join(target, 'agents', 'CLAUDE.md'), 'utf8'), 'mine');
    assert.notEqual(fs.readFileSync(path.join(target, 'agents', 'gsp-polisher.md'), 'utf8'), 'old gsp agent', 'GSP agent replaced');
  });
});

describe('Runtime overlap warning', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('warns once when Gemini and Codex install in the same run', () => {
    // no --config-dir: it takes one runtime, so both go to their default dirs under the temp HOME
    const r = spawnSync(process.execPath, [INSTALLER, '--gemini', '--codex', '--global', '-q'],
      { env: installerEnv(path.join(tmpDir, 'home')), encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.split('read each other').length - 1, 1, 'one warning');
    assert.match(r.stdout, /Gemini also loads \.agents\/skills/);
  });

  it('warns when OpenCode joins an existing local Claude install, and not for Claude alone', () => {
    const project = path.join(tmpDir, 'project');
    fs.mkdirSync(project);
    const first = runLocal(project, '--claude');
    assert.equal(first.status, 0, first.stderr);
    assert.doesNotMatch(first.stdout, /read each other/);
    const r = runLocal(project, '--opencode');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /OpenCode also scans \.claude\/skills/);
  });
});

describe('--config-dir takes one runtime', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('refuses two runtimes or --all, on install and uninstall, and writes nothing', () => {
    const target = path.join(tmpDir, 'shared');
    for (const flags of [['--claude', '--gemini'], ['--all'], ['--all', '--uninstall'], ['--opencode', '--codex', '--uninstall']]) {
      const r = spawnSync(process.execPath, [INSTALLER, ...flags, '--global', '--config-dir', target, '-q'],
        { env: installerEnv(path.join(tmpDir, 'home')), encoding: 'utf8' });
      assert.equal(r.status, 1, flags.join(' '));
      assert.match(r.stderr, /--config-dir takes one runtime at a time/, flags.join(' '));
      assert.ok(!fs.existsSync(target), `nothing written (${flags.join(' ')})`);
    }
    assert.ok(!fs.existsSync(path.join(tmpDir, 'home')), 'home untouched');
  });

  it('an existing single-runtime install in that dir survives the refused run', () => {
    const target = path.join(tmpDir, 'claude');
    assert.equal(runInstaller(target).status, 0);
    const skills = fs.readdirSync(path.join(target, 'skills'));
    assert.ok(skills.length > 0);
    assert.equal(runInstaller(target, '--claude', '--opencode').status, 1);
    assert.deepEqual(fs.readdirSync(path.join(target, 'skills')), skills);
  });
});

describe('settings.json is written only when the statusLine changes', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('fresh Gemini install creates no settings.json', () => {
    const target = path.join(tmpDir, 'gemini');
    assert.equal(runInstaller(target, '--gemini').status, 0);
    assert.ok(fs.existsSync(path.join(target, 'VERSION')), 'installed');
    assert.ok(!fs.existsSync(path.join(target, 'settings.json')));
  });

  it('Claude install that skips the statusline leaves settings.json byte-identical, no .gsp-bak', () => {
    const target = path.join(tmpDir, 'claude');
    fs.mkdirSync(target);
    const original = '{"statusLine":{"type":"command","command":"mine"},   "x":1}';
    fs.writeFileSync(path.join(target, 'settings.json'), original);
    const r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Skipping statusline/);
    assert.equal(fs.readFileSync(path.join(target, 'settings.json'), 'utf8'), original);
    assert.ok(!fs.existsSync(path.join(target, 'settings.json.gsp-bak')));
  });

  it('Claude reinstall with the GSP statusLine already set does not rewrite settings.json', () => {
    const target = path.join(tmpDir, 'claude');
    assert.equal(runInstaller(target).status, 0);
    const p = path.join(target, 'settings.json');
    const reformatted = JSON.stringify(JSON.parse(fs.readFileSync(p, 'utf8'))); // user's own formatting
    fs.writeFileSync(p, reformatted);
    assert.equal(runInstaller(target).status, 0);
    assert.equal(fs.readFileSync(p, 'utf8'), reformatted);
    assert.ok(!fs.existsSync(`${p}.gsp-bak`));
  });

  it('Gemini install succeeds with an unparseable settings.json and leaves it untouched; uninstall still refuses it', () => {
    const target = path.join(tmpDir, 'gemini');
    fs.mkdirSync(target);
    const unparseable = '{ // comment\n  "a": 1, }';
    fs.writeFileSync(path.join(target, 'settings.json'), unparseable);
    const r = runInstaller(target, '--gemini');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.readdirSync(path.join(target, 'skills')).length > 0, 'skills installed');
    assert.equal(fs.readFileSync(path.join(target, 'settings.json'), 'utf8'), unparseable);
    assert.ok(!fs.existsSync(path.join(target, 'settings.json.gsp-bak')));
    const u = runInstaller(target, '--gemini', '--uninstall');
    assert.equal(u.status, 1, 'uninstall keeps its strict read');
    assert.match(u.stderr, /Could not parse .*settings\.json/);
    assert.equal(fs.readFileSync(path.join(target, 'settings.json'), 'utf8'), unparseable);
  });
});

describe('Agent count in the install summary', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('copyAgents returns the number it copied, not the gsp-* files already in the destination', () => {
    const dest = path.join(tmpDir, 'agents');
    fs.mkdirSync(dest);
    fs.writeFileSync(path.join(dest, 'gsp-mine.md'), 'keep');
    assert.equal(copyAgents(path.join(FIXTURES, 'agents'), dest, './.claude/', 'claude'), 1);
    const empty = path.join(tmpDir, 'custom');
    fs.mkdirSync(empty);
    assert.equal(copyAgents(empty, dest, './.claude/', 'claude'), 0, 'empty custom dir');
  });

  it('summary counts the shipped agents and no phantom custom ones', () => {
    const shipped = fs.readdirSync(path.join(__dirname, '..', '..', 'gsp', 'agents')).filter(f => /^gsp-.*\.md$/.test(f)).length;
    const custom = fs.readdirSync(path.join(__dirname, '..', '..', 'gsp', 'agents', 'custom')).filter(f => f.endsWith('.md')).length;
    const r = runInstaller(path.join(tmpDir, 'claude'));
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.includes(`Installed ${shipped} agents${custom ? ` + ${custom} custom` : ''}\n`), r.stdout);
  });
});

// ═══════════════════════════════════════════════════════════
// AUDIT BATCH 2 (#253, #254, #255)
// ═══════════════════════════════════════════════════════════

// Runs the installer with exactly these args in a fresh project dir under tmpDir, HOME = <tmpDir>/home
function runRaw(...args) {
  const project = path.join(tmpDir, 'project');
  fs.mkdirSync(project, { recursive: true });
  return spawnSync(process.execPath, [INSTALLER, ...args], { env: installerEnv(path.join(tmpDir, 'home')), cwd: project, encoding: 'utf8' });
}

describe('#253 — unknown flags stop the run', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  const wroteNothing = (what) => {
    assert.ok(!fs.existsSync(path.join(tmpDir, 'home')), `${what}: home untouched`);
    assert.deepEqual(fs.readdirSync(path.join(tmpDir, 'project')), [], `${what}: project untouched`);
  };

  it('an unknown or mistyped flag exits 1 and writes nothing', () => {
    for (const args of [
      ['--claude', '--global', '--uninstal'], ['--codex', '--glboal'], ['--opencode', '--global', '--dry-run'],
      ['--claude', '--local', 'extra'], ['--help', '--bogus'], ['--claude', '--global', '--config-dirs=x'],
    ]) {
      const r = runRaw(...args, '-q');
      assert.equal(r.status, 1, args.join(' '));
      assert.match(r.stderr, new RegExp(`unknown option: ${args.find(a => /uninstal$|glboal|dry-run|extra|bogus|dirs/.test(a))}`), args.join(' '));
      wroteNothing(args.join(' '));
    }
  });

  it('a mistyped --uninstall does not install over an existing install, nor remove it', () => {
    assert.equal(runRaw('--claude', '--global', '-q').status, 0);
    const skills = path.join(tmpDir, 'home', '.claude', 'skills');
    const before = fs.statSync(path.join(skills, 'gsp-polish', 'SKILL.md')).mtimeMs;
    assert.equal(runRaw('--claude', '--global', '--uninstal').status, 1);
    assert.equal(fs.statSync(path.join(skills, 'gsp-polish', 'SKILL.md')).mtimeMs, before, 'not reinstalled');
    assert.equal(runRaw('--claude', '--global', '--uninstall').status, 0);
    assert.ok(!fs.existsSync(path.join(skills, 'gsp-polish')), 'the real flag uninstalls');
  });

  it('every documented flag is accepted, in both spellings', () => {
    for (const args of [['--help'], ['-h']]) {
      const r = runRaw(...args);
      assert.equal(r.status, 0, args.join(' '));
      assert.match(r.stdout, /Usage:/);
      // every flag the help text lists must be one the parser knows
      for (const flag of new Set(r.stdout.match(/(?<![\w-])--?[a-z][a-z-]*/g))) {
        const probe = runRaw(flag, ...(/^(-c|--config-dir)$/.test(flag) ? [path.join(tmpDir, 'cfg')] : []), '--help');
        assert.equal(probe.status, 0, `${flag} is in --help but rejected: ${probe.stderr}`);
      }
      wroteNothing(args.join(' '));
    }
    const cfg = path.join(tmpDir, 'cfg');
    for (const args of [
      ['--claude', '-g', '-c', cfg, '-q'], ['--claude', '--global', '--config-dir', cfg, '--quiet', '--force-statusline'],
      ['--claude', '-g', `-c=${cfg}`, '-u'], ['--gemini', '-l', '-q'], ['--gemini', '--local', '--uninstall'],
      ['--opencode', '--codex', '-g', '-q'], ['--all', '--global', '-u'],
    ]) {
      const r = runRaw(...args);
      assert.equal(r.status, 0, `${args.join(' ')}: ${r.stderr}`);
    }
  });

  it('--config-dir=<path> keeps a path that contains =', () => {
    const cfg = path.join(tmpDir, 'a=b', 'claude');
    const r = runRaw('--claude', '--global', `--config-dir=${cfg}`, '-q');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(path.join(cfg, 'VERSION')), 'installed to the full path');
    assert.deepEqual(fs.readdirSync(tmpDir).sort(), ['a=b', 'project'], 'nothing at the path cut at the second =');
  });
});

describe('#254 — installed skills only point at files that exist', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  // Every `<skill dir>/../../templates/...` and `.../VERSION` reference in installed .md files, resolved against base
  // plus every reference into the installed skills dir itself (sibling skills, methodology, bin/), written as `prefix`
  function danglingRefs(skillsDir, base, prefix) {
    const inSkills = new RegExp(prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "/[^\\s`\"'()@,;]*\\w", 'g');
    const refs = walkFiles(skillsDir).filter(f => f.endsWith('.md')).flatMap(f => {
      const text = fs.readFileSync(f, 'utf8');
      return [...(text.match(/[^\s`"'()@]*(?:\/templates\/[\w./-]*\w|\/VERSION\b)/g) || []), ...(text.match(inSkills) || [])].map(ref => [f, ref]);
    });
    // {runtime-dir}/… and get-shit-pretty/VERSION are prose placeholders in gsp-doctor and gsp-update, not paths; globs are not files
    const real = refs.filter(([, ref]) => !/[{*]/.test(ref) && !ref.endsWith('get-shit-pretty/VERSION'));
    assert.ok(real.some(([, ref]) => ref.endsWith('/VERSION')) && real.length >= 20, `${skillsDir}: found the references (${real.length})`);
    assert.ok(real.some(([, ref]) => ref.includes('/../gsp-')), `${skillsDir}: found sibling-skill references`);
    return real.filter(([, ref]) => !fs.existsSync(path.resolve(base, ref))).map(([f, ref]) => `${path.relative(skillsDir, f)}: ${ref}`);
  }

  it('global and local installs of OpenCode, Gemini and Codex resolve every templates/, VERSION and skills-dir reference', () => {
    const home = path.join(tmpDir, 'home');
    const project = path.join(tmpDir, 'project');
    const globalSkills = { opencode: '.config/opencode/skills', gemini: '.gemini/skills', codex: '.agents/skills' };
    const localSkills = { opencode: '.opencode/skills', gemini: '.gemini/skills', codex: '.agents/skills' };
    for (const runtime of Object.keys(globalSkills)) {
      let r = runRaw(`--${runtime}`, '--global', '-q');
      assert.equal(r.status, 0, `${runtime} global: ${r.stderr}`);
      assert.deepEqual(danglingRefs(path.join(home, globalSkills[runtime]), '/', path.join(home, globalSkills[runtime])), [], `${runtime} global`);
      r = runRaw(`--${runtime}`, '--local', '-q');
      assert.equal(r.status, 0, `${runtime} local: ${r.stderr}`);
      assert.deepEqual(danglingRefs(path.join(project, localSkills[runtime]), project, localSkills[runtime]), [], `${runtime} local`);
    }
    const help = fs.readFileSync(path.join(home, '.agents', 'skills', 'gsp-help', 'SKILL.md'), 'utf8');
    assert.ok(help.includes(`${path.join(home, '.codex')}/VERSION`), 'Codex global: VERSION read from ~/.codex');
    assert.match(fs.readFileSync(path.join(project, '.agents', 'skills', 'gsp-help', 'SKILL.md'), 'utf8'), /cat "?\.codex\/VERSION/, 'Codex local: project-relative');
  });
});

describe('#255 — conversion gaps', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('OpenCode: every agent that may Write in Claude keeps the edit permission, and read-only tools stay off', () => {
    const target = path.join(tmpDir, 'opencode');
    assert.equal(runInstaller(target, '--opencode').status, 0);
    const src = path.join(__dirname, '..', '..', 'gsp', 'agents');
    let writers = 0;
    for (const f of fs.readdirSync(src).filter(f => /^gsp-.*\.md$/.test(f))) {
      const claude = fs.readFileSync(path.join(src, f), 'utf8').split('---')[1];
      const tools = fs.readFileSync(path.join(target, 'agents', f), 'utf8').split('---')[1];
      // OpenCode folds write into edit and the later entry wins: the last write/edit line decides
      const last = [...tools.matchAll(/^  (?:write|edit): (true|false)$/gm)].pop();
      if (/^tools:.*\bWrite\b/m.test(claude)) { writers++; assert.equal(last && last[1], 'true', `${f} can write`); }
      if (/^disallowedTools:.*\bBash\b/m.test(claude)) assert.match(tools, /^  bash: false$/m, `${f}: no shell`);
      if (/^tools: \S/m.test(claude) && !/^tools:.*\bWebFetch\b/m.test(claude)) assert.match(tools, /^  webfetch: false$/m, `${f}: unlisted tool off`);
    }
    assert.ok(writers >= 7, `checked the writing agents (${writers})`);
  });

  it('sibling .md files get the runtime conversion, not only SKILL.md', () => {
    const skills = { opencode: path.join(tmpDir, 'opencode', 'skills'), gemini: path.join(tmpDir, 'gemini', 'skills'), codex: path.join(tmpDir, 'home', '.agents', 'skills') };
    for (const [runtime, dir] of Object.entries(skills)) {
      assert.equal(runInstaller(path.join(tmpDir, runtime), `--${runtime}`).status, 0, runtime);
      const md = walkFiles(dir).filter(f => f.endsWith('.md'));
      const has = re => md.filter(f => re.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(dir, f));
      assert.deepEqual(has(/AskUserQuestion|~\/\.claude\b/), [], `${runtime}: Claude tool name or config dir left`);
      if (runtime === 'codex') assert.deepEqual(has(/(?<![\w.}~$-])\/gsp-[a-z]/), [], 'codex: /gsp- commands left');
    }
  });

  it("0.10.1's agents/CLAUDE.md is removed on upgrade and uninstall; a user's own is kept", () => {
    const shipped = '# Authoring GSP agents\n\nRules for agent files.\n';
    for (const runtime of ['claude', 'opencode', 'gemini']) {
      // straight from 0.10.1 (no manifest)
      let target = path.join(tmpDir, `${runtime}-legacy`);
      seed(target, { 'VERSION': '0.10.1', 'agents/CLAUDE.md': shipped, 'agents/gsp-polisher.md': 'old' });
      assert.equal(runInstaller(target, `--${runtime}`).status, 0, runtime);
      assert.ok(!fs.existsSync(path.join(target, 'agents', 'CLAUDE.md')), `${runtime}: removed on upgrade`);

      // already upgraded by 0.11.0, which left the doc behind and out of the manifest
      target = path.join(tmpDir, `${runtime}-upgraded`);
      assert.equal(runInstaller(target, `--${runtime}`).status, 0, runtime);
      fs.writeFileSync(path.join(target, 'agents', 'CLAUDE.md'), shipped);
      assert.equal(runInstaller(target, `--${runtime}`, '--uninstall').status, 0, runtime);
      assert.ok(!fs.existsSync(path.join(target, 'agents')), `${runtime}: agents/ gone after uninstall`);
    }
    const target = path.join(tmpDir, 'mine');
    seed(target, { 'VERSION': '0.10.1', 'agents/CLAUDE.md': '# My agents\n\n# Authoring GSP agents\n' });
    assert.equal(runInstaller(target).status, 0);
    assert.equal(runInstaller(target, '--uninstall').status, 0);
    assert.ok(fs.existsSync(path.join(target, 'agents', 'CLAUDE.md')), "user's CLAUDE.md kept");
  });
});

// #262: the runtime and location prompts need a TTY. On piped stdin they must not block or read answers.
describe('#262 — no flags on piped stdin falls back to the documented defaults', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  const runPiped = (...args) => {
    const project = path.join(tmpDir, 'project');
    fs.mkdirSync(project, { recursive: true });
    // "5\n1\n" would mean "all runtimes, global" if the prompts read stdin
    return spawnSync(process.execPath, [INSTALLER, ...args], { env: installerEnv(path.join(tmpDir, 'home')), cwd: project, input: '5\n1\n', encoding: 'utf8', timeout: 60000 });
  };

  it('no runtime flag: Claude Code, local, nothing in HOME', () => {
    const r = runPiped();
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Non-interactive terminal detected/);
    const project = path.join(tmpDir, 'project');
    assert.ok(fs.existsSync(path.join(project, '.claude', 'skills', 'gsp-start', 'SKILL.md')));
    for (const d of ['.opencode', '.gemini', '.codex', '.agents']) assert.ok(!fs.existsSync(path.join(project, d)), `${d} not installed`);
    assert.ok(!fs.existsSync(path.join(tmpDir, 'home', '.claude')), 'HOME untouched');
  });

  it('runtime flag without a location: that runtime, local', () => {
    const r = runPiped('--opencode');
    assert.equal(r.status, 0, r.stderr);
    const project = path.join(tmpDir, 'project');
    assert.ok(fs.existsSync(path.join(project, '.opencode')));
    assert.ok(!fs.existsSync(path.join(project, '.claude')));
    assert.ok(!fs.existsSync(path.join(tmpDir, 'home', '.config')), 'HOME untouched');
  });
});

// #262: the prompts themselves. A preload marks piped stdin as a TTY so they run; each answer is sent when its prompt shows.
// shortcut: no real pty, so terminal behaviour (Ctrl-C, raw mode) is not covered; needs a pty helper in dev/.
describe('#262 — interactive prompts install what was answered', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  function runTty(args, answers) {
    const project = path.join(tmpDir, 'project');
    fs.mkdirSync(project, { recursive: true });
    const preload = path.join(tmpDir, 'tty.js');
    fs.writeFileSync(preload, 'process.stdin.isTTY = true;\n');
    const child = require('child_process').spawn(process.execPath, ['-r', preload, INSTALLER, ...args], { env: installerEnv(path.join(tmpDir, 'home')), cwd: project });
    let stdout = '', stderr = '', asked = 0;
    child.stdout.on('data', (d) => {
      stdout += d;
      while ((stdout.match(/Choice /g) || []).length > asked) {
        if (asked >= answers.length) { child.kill(); return; }
        child.stdin.write(answers[asked++] + '\n');
        if (asked === answers.length) child.stdin.end(); // an open pipe, unlike a paused TTY, keeps the installer alive
      }
    });
    child.stderr.on('data', (d) => { stderr += d; });
    const timer = setTimeout(() => child.kill(), 60000);
    return new Promise((resolve) => child.on('close', (status) => { clearTimeout(timer); resolve({ status, stdout, stderr, asked }); }));
  }

  it('runtime 2 (OpenCode) + location 2 (Local) installs OpenCode in the project only', async () => {
    const r = await runTty([], ['2', '2']);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal(r.asked, 2, 'both prompts were shown');
    const project = path.join(tmpDir, 'project');
    assert.ok(fs.existsSync(path.join(project, '.opencode', 'skills', 'gsp-start', 'SKILL.md')));
    assert.ok(!fs.existsSync(path.join(project, '.claude')), 'Claude Code not installed');
    assert.ok(!fs.existsSync(path.join(tmpDir, 'home', '.config')), 'HOME untouched');
  });

  it('empty answers take the defaults: Claude Code, global', async () => {
    const r = await runTty([], ['', '']);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.ok(fs.existsSync(path.join(tmpDir, 'home', '.claude', 'skills', 'gsp-start', 'SKILL.md')));
    assert.ok(!fs.existsSync(path.join(tmpDir, 'project', '.claude')), 'nothing in the project');
  });

  for (const [answer, replaced] of [['1', false], ['', false], ['2', true]]) {
    it(`statusline prompt, answer "${answer}": ${replaced ? 'replaces' : 'keeps'} the existing statusline`, async () => {
      const mine = { type: 'command', command: 'my-statusline' };
      seed(path.join(tmpDir, 'home', '.claude'), { 'settings.json': JSON.stringify({ statusLine: mine }) });
      const r = await runTty(['--claude'], ['1', answer]);
      assert.equal(r.status, 0, r.stderr + r.stdout);
      assert.match(r.stdout, /Existing statusline detected/);
      const { statusLine } = JSON.parse(fs.readFileSync(path.join(tmpDir, 'home', '.claude', 'settings.json'), 'utf8'));
      if (replaced) assert.match(statusLine.command, /gsp-statusline\.js/);
      else assert.deepEqual(statusLine, mine);
    });
  }
});

// Up to 0.11.0 settings.json ran hooks/statusline-dispatcher.js, which handed non-GSP folders to another tool's statusline
describe('Upgrade from the statusline dispatcher', () => {
  beforeEach(() => { tmpDir = makeTmp(); });
  afterEach(() => { cleanup(tmpDir); });

  it('points settings.json at gsp-statusline.js, deletes the dispatcher, leaves other hooks and still restores the user\'s line', () => {
    const target = path.join(tmpDir, '.claude');
    const mine = { type: 'command', command: 'my-statusline.sh' };
    const old = `node "${target.replace(/\\/g, '/')}/hooks/statusline-dispatcher.js"`;
    seed(target, {
      'hooks/statusline-dispatcher.js': 'old', 'hooks/gsp-statusline.js': 'old', 'hooks/other-tool.js': 'theirs', VERSION: '0.11.0',
      'settings.json': JSON.stringify({ statusLine: { type: 'command', command: old } }),
      'gsp-manifest.json': JSON.stringify({
        version: '0.11.0', files: ['VERSION', 'hooks', 'hooks/gsp-statusline.js', 'hooks/statusline-dispatcher.js'], previousStatusLine: mine,
      }),
    });
    const settings = () => readSettings(path.join(target, 'settings.json'));

    const r = runInstaller(target);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(settings().statusLine.command, old.replace('statusline-dispatcher', 'gsp-statusline'));
    assert.ok(!fs.existsSync(path.join(target, 'hooks', 'statusline-dispatcher.js')));
    assert.notEqual(fs.readFileSync(path.join(target, 'hooks', 'gsp-statusline.js'), 'utf8'), 'old');

    assert.equal(runInstaller(target, '--uninstall').status, 0);
    assert.deepEqual(settings().statusLine, mine);
    assert.deepEqual(fs.readdirSync(path.join(target, 'hooks')), ['other-tool.js']);
  });
});
