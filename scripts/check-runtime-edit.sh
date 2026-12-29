#!/usr/bin/env bash
# PreToolUse blocker for Edit|Write tools.
# Rejects edits to symlinked runtime dirs — source of truth is gsp/.

set -euo pipefail

INPUT=$(cat)
# -e makes jq fail on empty input too. If the event can't be read (or jq is missing), block:
# only exit 2 stops the edit, any other error code lets it through.
if ! FILE_PATH=$(printf '%s' "$INPUT" | jq -er '.tool_input.file_path // .tool_input.filePath // ""'); then
  echo "✗ BLOCKED: check-runtime-edit.sh could not read the hook event with jq, so the path was not checked." >&2
  exit 2
fi

if [ -z "$FILE_PATH" ]; then
  exit 0
fi

# Match runtime dirs anywhere in the path. Source under gsp/ is allowed.
case "$FILE_PATH" in
  *.claude/skills/*|*.claude/agents/*|*.claude/prompts/*|*.claude/templates/*|\
  *.opencode/skills/*|*.opencode/agents/*|*.opencode/prompts/*|*.opencode/templates/*|\
  *.gemini/skills/*|*.gemini/agents/*|*.gemini/prompts/*|*.gemini/templates/*|\
  *.agents/skills/*|*.codex/prompts/*|*.codex/templates/*)
    echo "✗ BLOCKED: runtime dirs (.claude/, .opencode/, .gemini/, .agents/, .codex/) are symlinks/installer-managed." >&2
    echo "  Edit the source under gsp/ instead. Path was: $FILE_PATH" >&2
    exit 2
    ;;
esac

exit 0
