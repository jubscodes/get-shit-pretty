---
name: gsp-test-skill
description: Test skill for installer unit tests
  - file: config.json
---

# Test Skill

Read shared prompts from `/opt/gsp/skills/gsp-test-skill/../../prompts/system.md`.
Load templates from `/opt/gsp/skills/gsp-test-skill/../../templates/config.json`.

Use the question tool to ask for project name.
Use the skill tool to chain skills.

Delegate to the `gsp-project-builder` subagent with the brief.
delegate to the `gsp-project-reviewer` subagent for QA.

Text with <sub>emphasis</sub> here.

Run /gsp-build after setup.
Configure at ~/.config/opencode/config.json.
