#!/usr/bin/env bash
# Fail if package.json has any production dependencies.
# GSP npm package must ship zero prod deps (installer uses Node builtins only).

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

# optionalDependencies and peerDependencies are installed for every user too
found=$(node -e "
  const pkg = require('./package.json');
  for (const k of ['dependencies', 'optionalDependencies', 'peerDependencies'])
    for (const d of Object.keys(pkg[k] || {})) console.log(k + ': ' + d);
")

if [ -n "$found" ]; then
  echo "✗ package.json has production dependencies. GSP must ship zero. Move to devDependencies:" >&2
  echo "$found" >&2
  exit 1
fi

echo "✓ Zero production dependencies"
