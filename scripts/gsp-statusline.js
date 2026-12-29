#!/usr/bin/env node
// GSP statusline for Claude Code: model │ task or design phase │ prettiness, then context use and an update hint.
// Claude Code runs it on every render with the session as JSON on stdin. It prints one line, or nothing on bad input.
// Parts derived from get-shit-done, MIT License, Copyright (c) 2025 Lex Christopherson.
// Full notice: THIRD_PARTY_NOTICES.md in the get-shit-pretty package.

const fs = require('fs');
const path = require('path');
const os = require('os');

const CLAUDE_DIR = path.join(os.homedir(), '.claude');

const paint = (code, text) => `\x1b[${code}m${text}\x1b[0m`;
const meter = (share, cells) => {
  const full = Math.floor(share * cells);
  return '\u2588'.repeat(full) + '\u2591'.repeat(cells - full);
};

/** Context use, where 100% is the point Claude Code compacts at (about 80% of the window). */
function contextMeter(remaining) {
  if (remaining == null) return '';
  const spent = Math.round((100 - Math.round(remaining)) / 0.8);
  const percent = Math.min(100, Math.max(0, spent));
  const color = [[60, '32'], [80, '33'], [95, '38;5;208']].find(([limit]) => percent < limit);
  return ' ' + paint(color ? color[1] : '31', `${meter(percent / 100, 10)} ${percent}%`);
}

/** What the session's most recent todo list marks as in progress. */
function currentTask(session) {
  if (!session) return '';
  try {
    const dir = path.join(CLAUDE_DIR, 'todos');
    let latest = null;
    for (const name of fs.readdirSync(dir)) {
      if (!name.startsWith(session) || !/-agent-.*\.json$/.test(name)) continue;
      const file = path.join(dir, name);
      const changed = fs.statSync(file).mtimeMs;
      if (!latest || changed > latest.changed) latest = { file, changed };
    }
    if (!latest) return '';
    const active = JSON.parse(fs.readFileSync(latest.file, 'utf8')).find(todo => todo.status === 'in_progress');
    return (active && active.activeForm) || '';
  } catch { return ''; }
}

/** Phase and prettiness from the newest .design/{projects,branding}/<name>/STATE.md, or the legacy .design/STATE.md. */
function designState(dir) {
  let phase = '';
  let prettiness = '';
  const designDir = path.join(dir, '.design');
  let statePath = path.join(designDir, 'STATE.md');
  let newest = 0;
  for (const kind of ['projects', 'branding']) {
    try {
      for (const name of fs.readdirSync(path.join(designDir, kind))) {
        try {
          const p = path.join(designDir, kind, name, 'STATE.md');
          const mtime = fs.statSync(p).mtimeMs;
          if (mtime > newest) { newest = mtime; statePath = p; }
        } catch (e) {}
      }
    } catch (e) {}
  }
  if (fs.existsSync(statePath)) {
    try {
      const state = fs.readFileSync(statePath, 'utf8');

      // Parse prettiness level
      const prettyMatch = state.match(/\*\*Prettiness Level:\*\*\s*(\d+)%/);
      const prettyPct = prettyMatch ? parseInt(prettyMatch[1]) : 0;

      // Rows of the phase table: | # | Phase | Status | (later tables in the file are not phases)
      const section = (state.split(/^## Phase Progress/m)[1] ?? state).split(/^## /m)[0];
      const rows = [...section.matchAll(/\|\s*(\d+)\s*\|\s*([^|\n]+?)\s*\|\s*([\w-]+)\s*\|/g)];

      // Skills only update the table, so the header number is used only when set (legacy files).
      // Otherwise: the phase being worked on, else the last completed one.
      const phaseMatch = state.match(/\*\*Current Phase:\*\*\s*(\d+)/);
      const phaseNum = phaseMatch ? parseInt(phaseMatch[1]) : 0;
      const row = phaseNum > 0
        ? rows.find(r => parseInt(r[1]) === phaseNum)
        : rows.find(r => /^(in-progress|needs-revision)$/i.test(r[3])) ||
          rows.filter(r => /^complete$/i.test(r[3])).pop();

      if (row) {
        phase = `Phase ${row[1]}: ${row[2]}`;
        const phaseStatus = row[3].toLowerCase();
        if (phaseStatus !== 'pending') {
          phase += ` (${phaseStatus})`;
        }
      } else if (phaseNum > 0) {
        phase = `Phase ${phaseNum}`;
      }

      // Build prettiness meter
      if (prettyPct > 0 || phase) {
        prettiness = `${meter(prettyPct / 100, 8)} ${prettyPct}% pretty`;
      }
    } catch (e) {}
  }
  return { phase, prettiness };
}

/** A hint when npm has a newer GSP. Asks npm at most once a day, in the background. */
function updateHint() {
  let updateTag = '';
  try {
    const runtimeDir = CLAUDE_DIR;
    const legacyDir = path.join(runtimeDir, 'get-shit-pretty');
    const gspDir = fs.existsSync(path.join(runtimeDir, 'VERSION')) ? runtimeDir
      : fs.existsSync(path.join(legacyDir, 'VERSION')) ? legacyDir : null;
    if (!gspDir) throw new Error('no VERSION');
    const versionFile = path.join(gspDir, 'VERSION');
    const cacheFile = path.join(gspDir, '.update-cache.json');

    if (fs.existsSync(versionFile)) {
      const installed = fs.readFileSync(versionFile, 'utf8').trim();
      let latest = null;
      let shouldCheck = true;

      // Read cache (check once per 24h)
      if (fs.existsSync(cacheFile)) {
        try {
          const cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
          const age = Date.now() - (cache.ts || 0);
          latest = cache.latest || null;
          if (age < 86400000) {
            shouldCheck = false;
          }
        } catch (e) {}
      }

      // Background check if cache is stale
      if (shouldCheck && !process.env.NO_UPDATE_NOTIFIER) {
        try {
          // Stamp the cache first: a failed check (offline) must not respawn npm on every render
          fs.writeFileSync(cacheFile, JSON.stringify({ latest, ts: Date.now() }));
          const { execFile } = require('child_process');
          execFile('npm', ['view', 'get-shit-pretty', 'version', '--json'], { timeout: 5000 }, (err, stdout) => {
            if (!err && stdout) {
              try {
                const ver = JSON.parse(stdout.trim());
                fs.writeFileSync(cacheFile, JSON.stringify({ latest: ver, ts: Date.now() }));
              } catch (e) {}
            }
          });
        } catch (e) {}
      }

      // Compare versions if we have cached latest
      if (latest && latest !== installed) {
        const iParts = installed.split('.').map(Number);
        const lParts = latest.split('.').map(Number);
        const isNewer = lParts[0] > iParts[0] ||
          (lParts[0] === iParts[0] && lParts[1] > iParts[1]) ||
          (lParts[0] === iParts[0] && lParts[1] === iParts[1] && lParts[2] > iParts[2]);
        if (isNewer) {
          updateTag = ` \x1b[33m\u2191 /gsp:update\x1b[0m`;
        }
      }
    }
  } catch (e) {}
  return updateTag;
}

function render(data) {
  const dir = data.workspace?.current_dir || process.cwd();
  const task = currentTask(data.session_id);
  const { phase, prettiness } = designState(dir);
  const line = [
    paint(2, data.model?.display_name || 'Claude'),
    task ? paint(1, task) : phase && paint(36, phase), // the task in hand says more than the phase
    prettiness && paint(35, prettiness),
    !task && !phase && paint(2, path.basename(dir)),
  ].filter(Boolean).join(' \u2502 ');
  return line + contextMeter(data.context_window?.remaining_percentage) + updateHint();
}

(async () => {
  let raw = '';
  for await (const chunk of process.stdin.setEncoding('utf8')) raw += chunk;
  process.stdout.write(render(JSON.parse(raw)));
})().catch(() => {}); // a broken statusline must not put errors in the user's terminal
