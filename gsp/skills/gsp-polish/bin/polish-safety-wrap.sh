#!/usr/bin/env bash
# polish-safety-wrap.sh — atomic safety net for /gsp-polish safe-auto fixes.
#
# Usage:
#   polish-safety-wrap.sh begin <file-path>   # backup the file before edits
#   polish-safety-wrap.sh check               # run tsc --noEmit on the project
#   polish-safety-wrap.sh commit              # accept the edits (drop backup)
#   polish-safety-wrap.sh rollback            # restore the backup
#
# Each call manages a single per-file backup at <file>.polish-backup, tracked
# via .polish-stash-ref. Run begin → apply Edits → check → (commit | rollback).
#
# Why file-copy instead of git-stash: simpler, works in any git state
# (worktrees, sparse checkouts, mid-rebase), no interaction with user stashes,
# atomic on a per-file basis.
#
# Zero dependencies beyond cp + Node.js (tsc).

set -euo pipefail

CMD="${1:-}"
STASH_REF_FILE=".polish-stash-ref"

case "$CMD" in
  begin)
    FILE="${2:-}"
    if [ -z "$FILE" ]; then
      echo "error: begin requires a file path" >&2
      exit 2
    fi
    if [ ! -f "$FILE" ]; then
      echo "error: file not found: $FILE" >&2
      exit 2
    fi
    if [ -f "$STASH_REF_FILE" ]; then
      echo "error: a polish-stash is already in progress (see $STASH_REF_FILE). Run commit or rollback first." >&2
      exit 2
    fi
    BACKUP="${FILE}.polish-backup"
    if [ -e "$BACKUP" ]; then
      echo "error: backup file already exists at $BACKUP — refusing to overwrite" >&2
      exit 2
    fi
    cp -p "$FILE" "$BACKUP"
    echo "$FILE" > "$STASH_REF_FILE"
    echo "backed up: $FILE → $BACKUP"
    ;;

  check)
    if [ ! -f "$STASH_REF_FILE" ]; then
      echo "error: no active polish backup. Run begin first." >&2
      exit 2
    fi
    # Locate tsconfig.json — if absent, skip TS check (project may be plain JS).
    # The root one wins: find can list a subfolder's first.
    if [ -f tsconfig.json ]; then
      TSCONFIG=./tsconfig.json
    else
      TSCONFIG=$(find . -maxdepth 3 -name "tsconfig.json" -not -path "*/node_modules/*" 2>/dev/null | head -n 1)
    fi
    TS_PROJECT_DIR=$(dirname "$TSCONFIG")
    # Absolute paths: tsc runs after a cd into the tsconfig's folder
    if [ -x "node_modules/.bin/tsc" ]; then
      TSC="$PWD/node_modules/.bin/tsc"
    elif [ -x "${TS_PROJECT_DIR}/node_modules/.bin/tsc" ]; then
      TSC="$PWD/${TS_PROJECT_DIR}/node_modules/.bin/tsc"
    elif command -v tsc >/dev/null 2>&1; then
      TSC="tsc"
    else
      echo "tsc not found — skipping TS check"
      exit 0
    fi
    # A solution-style tsconfig ("files": [] + "references") checks nothing by
    # itself, so every referenced project is checked too, recursively. Unreadable
    # references mean the edit cannot be verified: fail, so the caller rolls back.
    if ! PROJECTS=$(node -e '
      const fs = require("fs"), path = require("path");
      // tsconfig is JSONC: drop comments, then trailing commas, leaving strings alone
      const STR = "(\"(?:\\\\.|[^\"\\\\])*\")";
      const strip = (t) => t
        .replace(new RegExp(STR + "|//.*|/\\*[^]*?\\*/", "g"), (m, s) => s || "")
        .replace(new RegExp(STR + "|,(\\s*[}\\]])", "g"), (m, s, end) => s || end);
      const seen = new Set();
      (function visit(file) {
        if (seen.has(file)) return;
        seen.add(file);
        console.log(file);
        let text;
        try { text = fs.readFileSync(file, "utf8"); } catch (e) { return; } // tsc reports a missing project
        let config = {};
        try { config = JSON.parse(strip(text)) || {}; } catch (e) { if (text.includes("\"references\"")) process.exit(1); }
        for (const ref of config.references || []) {
          if (!ref || typeof ref.path !== "string") process.exit(1);
          let p = path.resolve(path.dirname(file), ref.path);
          if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, "tsconfig.json");
          visit(p);
        }
      })(path.resolve(process.argv[1]));
    ' "$TSCONFIG"); then
      echo "tsc check failed: cannot read \"references\" in $TSCONFIG"
      exit 1
    fi
    EXIT_CODE=0
    while IFS= read -r TS_PROJECT; do
      [ -n "$TS_PROJECT" ] || continue
      if ! OUT=$(cd "$TS_PROJECT_DIR" && "$TSC" --noEmit --pretty false -p "$TS_PROJECT" 2>&1); then
        # TS6305 (a referenced composite project is not built yet) is not a type
        # error: fail on any other error code, or on a failure with no error line.
        if printf '%s\n' "$OUT" | grep 'error TS' | grep -qv 'error TS6305' || ! printf '%s\n' "$OUT" | grep -q 'error TS'; then
          printf '%s\n' "$OUT" | tail -n 20
          EXIT_CODE=1
        fi
      fi
    done <<EOF
$PROJECTS
EOF
    if [ "$EXIT_CODE" -ne 0 ]; then
      echo "tsc check failed"
      exit 1
    fi
    echo "tsc check passed"
    ;;

  commit)
    if [ ! -f "$STASH_REF_FILE" ]; then
      echo "error: no active polish backup. Run begin first." >&2
      exit 2
    fi
    FILE=$(head -n 1 "$STASH_REF_FILE")
    BACKUP="${FILE}.polish-backup"
    rm -f "$BACKUP"
    rm -f "$STASH_REF_FILE"
    echo "polish committed; backup dropped"
    ;;

  rollback)
    if [ ! -f "$STASH_REF_FILE" ]; then
      echo "error: no active polish backup. Run begin first." >&2
      exit 2
    fi
    FILE=$(head -n 1 "$STASH_REF_FILE")
    BACKUP="${FILE}.polish-backup"
    if [ -f "$BACKUP" ]; then
      mv -f "$BACKUP" "$FILE"
    else
      echo "warning: backup file missing — file not restored" >&2
    fi
    rm -f "$STASH_REF_FILE"
    echo "polish rolled back: $FILE restored"
    ;;

  *)
    echo "usage: polish-safety-wrap.sh {begin <file>|check|commit|rollback}" >&2
    exit 2
    ;;
esac
