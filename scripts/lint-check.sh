#!/bin/bash
# PostToolUse hook for this repo's development (claude-settings.template.json): lint files after Edit/Write
# Runs the project's eslint on the modified file. Silent exit 0 when eslint is not installed
# or the file is not lintable. On eslint failure: output on stderr and exit 2, which shows it
# to the agent (PostToolUse cannot block, the edit already happened).

INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // .tool_input.filePath // empty')

if [ -z "$FILE_PATH" ]; then
  exit 0
fi

# Only lint frontend files
case "$FILE_PATH" in
  *.ts|*.tsx|*.js|*.jsx|*.css|*.scss)
    ;;
  *)
    exit 0
    ;;
esac

if [ ! -x "node_modules/.bin/eslint" ]; then
  exit 0
fi

# eslint prints problems on stdout; the agent only sees a hook's stderr.
if ! node_modules/.bin/eslint --fix --quiet "$FILE_PATH" >&2; then
  echo "lint-check: eslint reported issues on $FILE_PATH" >&2
  exit 2
fi

exit 0
