const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const {
  opencodeToolName,
  geminiToolName,
  codexToolName,
  subTagsToItalics,
  applyOpencodeBodyReplacements,
  applyGeminiBodyReplacements,
  applyCodexBodyReplacements,
  agentForOpencode,
  agentForGemini,
  convertClaudeSkillToOpencode,
  convertClaudeSkillToGemini,
  convertClaudeSkillToCodex,
  OPENCODE_TOOLS,
  GEMINI_TOOLS,
  CODEX_TOOLS,
  COLOR_HEX,
} = require('../../bin/install.js');

const FIXTURES = path.join(__dirname, 'fixtures');
const read = (name) => fs.readFileSync(path.join(FIXTURES, name), 'utf8');

// ── Tool name converters ──────────────────────────────

describe('opencodeToolName (OpenCode)', () => {
  it('maps known Claude tools', () => {
    assert.equal(opencodeToolName('AskUserQuestion'), 'question');
    assert.equal(opencodeToolName('SlashCommand'), 'skill');
    assert.equal(opencodeToolName('TodoWrite'), 'todowrite');
    assert.equal(opencodeToolName('WebFetch'), 'webfetch');
    assert.equal(opencodeToolName('WebSearch'), 'websearch');
    assert.equal(opencodeToolName('Agent'), 'task');
  });

  it('passes through MCP tools unchanged', () => {
    assert.equal(opencodeToolName('mcp__github__search'), 'mcp__github__search');
    assert.equal(opencodeToolName('mcp__figma__get_file'), 'mcp__figma__get_file');
  });

  it('lowercases unknown tools', () => {
    assert.equal(opencodeToolName('Read'), 'read');
    assert.equal(opencodeToolName('Write'), 'write');
    assert.equal(opencodeToolName('Bash'), 'bash');
    assert.equal(opencodeToolName('NotebookEdit'), 'notebookedit');
  });
});

describe('geminiToolName', () => {
  it('maps known Claude tools', () => {
    assert.equal(geminiToolName('Read'), 'read_file');
    assert.equal(geminiToolName('Write'), 'write_file');
    assert.equal(geminiToolName('Edit'), 'replace');
    assert.equal(geminiToolName('Bash'), 'run_shell_command');
    assert.equal(geminiToolName('Glob'), 'glob');
    assert.equal(geminiToolName('Grep'), 'grep_search');
    assert.equal(geminiToolName('WebSearch'), 'google_web_search');
    assert.equal(geminiToolName('WebFetch'), 'web_fetch');
    assert.equal(geminiToolName('AskUserQuestion'), 'ask_user');
    assert.equal(geminiToolName('TodoWrite'), 'write_todos');
  });

  it('returns null for MCP tools', () => {
    assert.equal(geminiToolName('mcp__github__search'), null);
  });

  it('lowercases unknown tools', () => {
    assert.equal(geminiToolName('Agent'), 'agent');
    assert.equal(geminiToolName('NotebookEdit'), 'notebookedit');
  });
});

describe('codexToolName', () => {
  it('maps known Claude tools', () => {
    assert.equal(codexToolName('Read'), 'read');
    assert.equal(codexToolName('Write'), 'write');
    assert.equal(codexToolName('Edit'), 'edit');
    assert.equal(codexToolName('Bash'), 'shell');
    assert.equal(codexToolName('Glob'), 'glob');
    assert.equal(codexToolName('Grep'), 'grep');
    assert.equal(codexToolName('WebSearch'), 'web_search');
    assert.equal(codexToolName('WebFetch'), 'web_fetch');
  });

  it('returns null for MCP tools', () => {
    assert.equal(codexToolName('mcp__github__search'), null);
    assert.equal(codexToolName('mcp__figma__get_file'), null);
  });

  it('lowercases unknown tools', () => {
    assert.equal(codexToolName('Agent'), 'agent');
  });
});

// ── subTagsToItalics ──────────────────────────────────────

describe('subTagsToItalics', () => {
  it('converts sub tags to italic parens', () => {
    assert.equal(subTagsToItalics('<sub>hello</sub>'), '*(hello)*');
  });

  it('handles multiple sub tags', () => {
    assert.equal(
      subTagsToItalics('a <sub>b</sub> c <sub>d</sub> e'),
      'a *(b)* c *(d)* e'
    );
  });

  it('leaves content without sub tags unchanged', () => {
    assert.equal(subTagsToItalics('no tags here'), 'no tags here');
  });
});

// ── Body replacements ─────────────────────────────────

describe('applyOpencodeBodyReplacements', () => {
  it('replaces AskUserQuestion', () => {
    assert.equal(applyOpencodeBodyReplacements('Use AskUserQuestion tool'), 'Use question tool');
  });

  it('replaces SlashCommand', () => {
    assert.equal(applyOpencodeBodyReplacements('the SlashCommand tool'), 'the skill tool');
  });

  it('replaces Skill tool with lookahead', () => {
    assert.equal(applyOpencodeBodyReplacements('Use the Skill tool'), 'Use the skill tool');
    // Should NOT replace Skill in other contexts
    assert.equal(applyOpencodeBodyReplacements('SKILL.md file'), 'SKILL.md file');
  });

  it('replaces TodoWrite', () => {
    assert.equal(applyOpencodeBodyReplacements('use TodoWrite'), 'use todowrite');
  });

  it('converts /gsp: to /gsp-', () => {
    assert.equal(applyOpencodeBodyReplacements('/gsp:build'), '/gsp-build');
  });

  it('converts ~/.claude to ~/.config/opencode', () => {
    assert.equal(applyOpencodeBodyReplacements('~/.claude/settings'), '~/.config/opencode/settings');
  });

  it('converts subagent_type general-purpose to general', () => {
    assert.equal(
      applyOpencodeBodyReplacements('subagent_type="general-purpose"'),
      'subagent_type="general"'
    );
  });

  it('converts Spawn agent pattern', () => {
    assert.equal(
      applyOpencodeBodyReplacements('Spawn the `gsp-project-builder` agent'),
      'Delegate to the `gsp-project-builder` subagent'
    );
  });

  it('converts spawn (lowercase) agent pattern', () => {
    assert.equal(
      applyOpencodeBodyReplacements('spawn the `gsp-project-reviewer` agent'),
      'delegate to the `gsp-project-reviewer` subagent'
    );
  });

  it('converts Re-spawn pattern', () => {
    assert.equal(applyOpencodeBodyReplacements('Re-spawn the agent'), 'Re-delegate to the subagent');
    assert.equal(applyOpencodeBodyReplacements('re-spawn the agent'), 're-delegate to the subagent');
  });
});

describe('applyGeminiBodyReplacements', () => {
  it('replaces AskUserQuestion', () => {
    assert.equal(applyGeminiBodyReplacements('Use AskUserQuestion tool'), 'Use ask_user tool');
  });

  it('replaces SlashCommand', () => {
    assert.equal(applyGeminiBodyReplacements('the SlashCommand tool'), 'the activate_skill tool');
  });

  it('replaces Skill tool with lookahead', () => {
    assert.equal(applyGeminiBodyReplacements('Use the Skill tool'), 'Use the activate_skill tool');
    assert.equal(applyGeminiBodyReplacements('SKILL.md file'), 'SKILL.md file');
  });

  it('replaces TodoWrite', () => {
    assert.equal(applyGeminiBodyReplacements('use TodoWrite'), 'use write_todos');
  });

  it('converts ~/.claude to ~/.gemini', () => {
    assert.equal(applyGeminiBodyReplacements('~/.claude/settings'), '~/.gemini/settings');
  });

  it('does NOT convert /gsp: (Gemini keeps colon syntax)', () => {
    assert.equal(applyGeminiBodyReplacements('/gsp:build'), '/gsp:build');
  });

  it('converts Spawn agent pattern', () => {
    assert.equal(
      applyGeminiBodyReplacements('Spawn the `gsp-project-builder` agent'),
      'Invoke the `gsp-project-builder` subagent'
    );
  });

  it('converts Re-spawn pattern', () => {
    assert.equal(applyGeminiBodyReplacements('Re-spawn the agent'), 'Re-invoke the subagent');
    assert.equal(applyGeminiBodyReplacements('re-spawn the agent'), 're-invoke the subagent');
  });
});

describe('applyCodexBodyReplacements', () => {
  it('converts /gsp: to $gsp-', () => {
    assert.equal(applyCodexBodyReplacements('/gsp:build'), '$gsp-build');
  });

  it('converts ~/.claude to ~/.codex', () => {
    assert.equal(applyCodexBodyReplacements('~/.claude/settings'), '~/.codex/settings');
  });

  it('replaces AskUserQuestion', () => {
    assert.equal(applyCodexBodyReplacements('Use AskUserQuestion tool'), 'Use ask the user tool');
  });

  it('replaces SlashCommand', () => {
    assert.equal(applyCodexBodyReplacements('the SlashCommand tool'), 'the skill tool');
  });

  it('replaces Skill tool with lookahead', () => {
    assert.equal(applyCodexBodyReplacements('Use the Skill tool'), 'Use the skill tool');
    assert.equal(applyCodexBodyReplacements('SKILL.md file'), 'SKILL.md file');
  });

  it('replaces TodoWrite', () => {
    assert.equal(applyCodexBodyReplacements('use TodoWrite'), 'use todowrite');
  });

  it('converts Spawn agent pattern', () => {
    assert.equal(
      applyCodexBodyReplacements('Spawn the `gsp-project-builder` agent'),
      'Spawn a worker agent for `gsp-project-builder`'
    );
  });

  it('converts Re-spawn pattern', () => {
    assert.equal(applyCodexBodyReplacements('Re-spawn the agent'), 'Spawn another worker agent');
    assert.equal(applyCodexBodyReplacements('re-spawn the agent'), 'spawn another worker agent');
  });
});

// ── Agent converters (snapshot) ───────────────────────

describe('agentForOpencode', () => {
  const input = read('sample-agent.claude.md');

  it('matches expected snapshot', () => {
    const expected = read('sample-agent.opencode.expected.md');
    assert.equal(agentForOpencode(input), expected);
  });

  it('passes through content without frontmatter', () => {
    const bare = 'Just a body with no frontmatter.';
    const result = agentForOpencode(bare);
    assert.ok(!result.startsWith('---'));
    assert.ok(result.includes('Just a body'));
  });

  it('handles incomplete frontmatter (no closing ---)', () => {
    const broken = '---\nname: broken\nbody text';
    const result = agentForOpencode(broken);
    // Should pass through since no closing ---
    assert.ok(result.includes('body text'));
  });

  // OpenCode: write and edit are one `edit` permission (later entry wins), and unlisted tools are allowed
  const toolsOf = (frontmatter) => {
    const out = agentForOpencode(`---\ndescription: x\n${frontmatter}\n---\nbody`);
    return Object.fromEntries([...out.matchAll(/^  (\w+): (true|false)$/gm)].map(m => [m[1], m[2] === 'true']));
  };

  it('Write allowed with Edit disallowed keeps the agent able to write', () => {
    const tools = toolsOf('tools: Read, Write, Grep, Glob\ndisallowedTools: Edit, Bash');
    assert.equal(tools.write, true);
    assert.equal(tools.edit, true, 'edit: false after write: true would deny both in OpenCode');
    assert.equal(tools.bash, false);
  });

  it('an allow list switches off every gated built-in it does not name', () => {
    assert.deepEqual(toolsOf('tools: Read'), {
      read: true, write: false, edit: false, bash: false, glob: false, grep: false, webfetch: false, websearch: false, task: false,
    });
    assert.deepEqual(toolsOf('tools:\n  - Read\n  - Edit').edit, true);
    assert.equal(toolsOf('tools:\n  - Read\n  - Edit').write, true, 'one permission');
  });

  it('a tool both allowed and disallowed is off; no allow list denies only what is disallowed', () => {
    assert.equal(toolsOf('tools: Read, Bash\ndisallowedTools: Bash').bash, false);
    assert.deepEqual(toolsOf('disallowedTools: Bash'), { bash: false });
  });
});

describe('agentForGemini', () => {
  const input = read('sample-agent.claude.md');

  it('matches expected snapshot', () => {
    const expected = read('sample-agent.gemini.expected.md');
    assert.equal(agentForGemini(input), expected);
  });

  it('passes through content without frontmatter', () => {
    const bare = 'Just body content.';
    const result = agentForGemini(bare);
    assert.ok(!result.startsWith('---'));
  });

  it('filters out MCP tools from tool list', () => {
    const result = agentForGemini(input);
    assert.ok(!result.includes('mcp__'));
  });

  it('strips sub tags in body', () => {
    const result = agentForGemini(input);
    assert.ok(result.includes('*(subscript)*'));
    assert.ok(!result.includes('<sub>'));
  });
});

// ── Skill converters (snapshot) ───────────────────────

const SD = '/opt/gsp/skills/gsp-test-skill';

describe('convertClaudeSkillToOpencode', () => {
  const input = read('sample-skill.claude.md');

  it('matches expected snapshot', () => {
    const expected = read('sample-skill.opencode.expected.md');
    assert.equal(convertClaudeSkillToOpencode(input, 'gsp-test-skill', SD), expected);
  });

  it('adds frontmatter to bare body', () => {
    const bare = 'Just instructions, no frontmatter.';
    const result = convertClaudeSkillToOpencode(bare, 'my-skill', SD);
    assert.ok(result.startsWith('---'));
    assert.ok(result.includes('name: my-skill'));
    assert.ok(result.includes('description: GSP skill'));
  });

  it('replaces CLAUDE_SKILL_DIR with the installed skill dir', () => {
    const result = convertClaudeSkillToOpencode(input, 'gsp-test-skill', SD);
    assert.ok(!result.includes('CLAUDE_SKILL_DIR'));
    assert.ok(result.includes(`${SD}/../../`));
    assert.ok(!result.includes('${SKILL_DIR}'), 'not a real OpenCode variable');
  });
});

describe('convertClaudeSkillToGemini', () => {
  const input = read('sample-skill.claude.md');

  it('matches expected snapshot', () => {
    const expected = read('sample-skill.gemini.expected.md');
    assert.equal(convertClaudeSkillToGemini(input, 'gsp-test-skill', SD), expected);
  });

  it('adds frontmatter to bare body', () => {
    const bare = 'Bare body.';
    const result = convertClaudeSkillToGemini(bare, 'test', SD);
    assert.ok(result.startsWith('---'));
    assert.ok(result.includes('name: test'));
  });

  it('replaces CLAUDE_SKILL_DIR with the installed skill dir', () => {
    const result = convertClaudeSkillToGemini(input, 'gsp-test-skill', SD);
    assert.ok(!result.includes('CLAUDE_SKILL_DIR'));
    assert.ok(result.includes(`${SD}/../../`));
    assert.ok(!result.includes('`./'), 'never a bare ./ a model could resolve against the project');
  });

  it('strips sub tags in body', () => {
    const result = convertClaudeSkillToGemini(input, 'gsp-test-skill', SD);
    assert.ok(result.includes('*(emphasis)*'));
    assert.ok(!result.includes('<sub>'));
  });
});

describe('convertClaudeSkillToCodex', () => {
  const input = read('sample-skill.claude.md');

  it('matches expected snapshot', () => {
    const expected = read('sample-skill.codex.expected.md');
    assert.equal(convertClaudeSkillToCodex(input, 'gsp-test-skill', SD), expected);
  });

  it('adds frontmatter to bare body', () => {
    const bare = 'Bare body.';
    const result = convertClaudeSkillToCodex(bare, 'test', SD);
    assert.ok(result.startsWith('---'));
    assert.ok(result.includes('name: test'));
  });

  it('replaces CLAUDE_SKILL_DIR with the installed skill dir', () => {
    const result = convertClaudeSkillToCodex(input, 'gsp-test-skill', SD);
    assert.ok(!result.includes('CLAUDE_SKILL_DIR'));
    assert.ok(result.includes(`${SD}/../../`));
  });

  it('converts /gsp: to $gsp-', () => {
    const result = convertClaudeSkillToCodex(input, 'gsp-test-skill', SD);
    assert.ok(result.includes('$gsp-build'));
    assert.ok(!result.includes('/gsp:'));
  });
});

// ── Mapping completeness ──────────────────────────────

describe('Mapping objects', () => {
  it('OpenCode mapping has expected key count', () => {
    assert.ok(Object.keys(OPENCODE_TOOLS).length >= 4,
      `Expected ≥4 OpenCode mappings, got ${Object.keys(OPENCODE_TOOLS).length}`);
  });

  it('Gemini mapping has expected key count', () => {
    assert.ok(Object.keys(GEMINI_TOOLS).length >= 8,
      `Expected ≥8 Gemini mappings, got ${Object.keys(GEMINI_TOOLS).length}`);
  });

  it('Codex mapping has expected key count', () => {
    assert.ok(Object.keys(CODEX_TOOLS).length >= 6,
      `Expected ≥6 Codex mappings, got ${Object.keys(CODEX_TOOLS).length}`);
  });

  it('COLOR_HEX has common colors', () => {
    assert.ok(COLOR_HEX.red);
    assert.ok(COLOR_HEX.blue);
    assert.ok(COLOR_HEX.orange);
    assert.ok(COLOR_HEX.cyan);
  });

  it('all mapping values are strings', () => {
    for (const [k, v] of Object.entries(OPENCODE_TOOLS)) {
      assert.equal(typeof v, 'string', `OpenCode: ${k} → ${v}`);
    }
    for (const [k, v] of Object.entries(GEMINI_TOOLS)) {
      assert.equal(typeof v, 'string', `Gemini: ${k} → ${v}`);
    }
    for (const [k, v] of Object.entries(CODEX_TOOLS)) {
      assert.equal(typeof v, 'string', `Codex: ${k} → ${v}`);
    }
  });
});
