#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const os = require('os');
const readline = require('readline');

// ── Color tier detection ──

function getColorTier() {
  if (process.env.NO_COLOR !== undefined) return 'none';
  if (!process.stdout.isTTY) return 'none';
  if (process.env.FORCE_COLOR !== undefined) {
    const level = parseInt(process.env.FORCE_COLOR, 10);
    if (level >= 3) return 'truecolor';
    if (level >= 2) return '256';
    if (level >= 1) return '16';
    return 'none';
  }
  if (process.env.COLORTERM === 'truecolor' || process.env.COLORTERM === '24bit') return 'truecolor';
  if (process.env.TERM === 'xterm-256color' || process.stdout.hasColors?.(256)) return '256';
  return '16';
}

const TRUECOLOR = {
  accent:    '\x1b[38;2;255;107;53m',
  primary:   '\x1b[38;2;224;224;224m',
  secondary: '\x1b[38;2;160;160;160m',
  tertiary:  '\x1b[38;2;102;102;102m',
  success:   '\x1b[38;2;34;197;94m',
  warning:   '\x1b[38;2;251;191;36m',
  error:     '\x1b[38;2;239;68;68m',
  info:      '\x1b[38;2;96;165;250m',
  bold:      '\x1b[1m',
  dim:       '\x1b[2m',
  reset:     '\x1b[0m',
};

const COLOR256 = {
  accent:    '\x1b[38;5;202m',
  primary:   '\x1b[38;5;253m',
  secondary: '\x1b[38;5;247m',
  tertiary:  '\x1b[38;5;241m',
  success:   '\x1b[38;5;35m',
  warning:   '\x1b[38;5;220m',
  error:     '\x1b[38;5;196m',
  info:      '\x1b[38;5;69m',
  bold:      '\x1b[1m',
  dim:       '\x1b[2m',
  reset:     '\x1b[0m',
};

const COLOR16 = {
  accent:    '\x1b[33m',
  primary:   '\x1b[37m',
  secondary: '\x1b[37m',
  tertiary:  '\x1b[90m',
  success:   '\x1b[32m',
  warning:   '\x1b[33m',
  error:     '\x1b[31m',
  info:      '\x1b[36m',
  bold:      '\x1b[1m',
  dim:       '\x1b[2m',
  reset:     '\x1b[0m',
};

const NOCOLOR = {
  accent: '', primary: '', secondary: '', tertiary: '',
  success: '', warning: '', error: '', info: '',
  bold: '', dim: '', reset: '',
};

const tier = getColorTier();
const c = tier === 'truecolor' ? TRUECOLOR : tier === '256' ? COLOR256 : tier === '16' ? COLOR16 : NOCOLOR;

// Legacy aliases (used in interactive prompts and error messages)
const cyan = c.accent;
const yellow = c.warning;
const dim = c.dim;
const reset = c.reset;

// Get version from package.json
const pkg = require('../package.json');

// Parse args
const args = process.argv.slice(2);
const hasGlobal = args.includes('--global') || args.includes('-g');
const hasLocal = args.includes('--local') || args.includes('-l');
const hasClaude = args.includes('--claude');
const hasOpencode = args.includes('--opencode');
const hasGemini = args.includes('--gemini');
const hasCodex = args.includes('--codex');
const hasAll = args.includes('--all');
const hasUninstall = args.includes('--uninstall') || args.includes('-u');
const hasHelp = args.includes('--help') || args.includes('-h');
const hasQuiet = args.includes('--quiet') || args.includes('-q');
const forceStatusline = args.includes('--force-statusline');

// Runtime selection
let selectedRuntimes = [];
if (hasAll) {
  selectedRuntimes = ['claude', 'opencode', 'gemini', 'codex'];
} else {
  if (hasClaude) selectedRuntimes.push('claude');
  if (hasOpencode) selectedRuntimes.push('opencode');
  if (hasGemini) selectedRuntimes.push('gemini');
  if (hasCodex) selectedRuntimes.push('codex');
}

// Parse --config-dir argument
function parseConfigDirArg() {
  const idx = args.findIndex(a => a === '--config-dir' || a === '-c');
  if (idx !== -1) {
    const next = args[idx + 1];
    if (!next || next.startsWith('-')) {
      console.error(`  ${yellow}--config-dir requires a path argument${reset}`);
      process.exit(1);
    }
    return next;
  }
  const eqArg = args.find(a => a.startsWith('--config-dir=') || a.startsWith('-c='));
  if (eqArg) {
    const val = eqArg.split('=')[1];
    if (!val) {
      console.error(`  ${yellow}--config-dir requires a non-empty path${reset}`);
      process.exit(1);
    }
    return val;
  }
  return null;
}
const explicitConfigDir = parseConfigDirArg();

// Taglines
const taglines = [
  'opinionated design systems, packaged for agents.',
  'because "looks like AI made it" is becoming a genre.',
  'strategy first. pixels second. ship it pretty.',
  'teach your agent what good design looks like.',
  'design systems that agents can actually follow.',
  'your codebase called. it wants a design system.',
  'stop shipping defaults. start shipping taste.',
  'same system, different themes, different products.',
];
const tagline = taglines[Math.floor(Math.random() * taglines.length)];

// ── Sparkle field + density ramp banner ──

function sparkleLine(width, density = 'normal') {
  const chars = ['.', '.', '·', '·', '*', '+'];
  const line = Array(width).fill(' ');
  const count = density === 'dense' ? 8 + Math.floor(Math.random() * 6) : 4 + Math.floor(Math.random() * 5);
  for (let i = 0; i < count; i++) {
    const pos = Math.floor(Math.random() * width);
    line[pos] = chars[Math.floor(Math.random() * chars.length)];
  }
  return line.join('');
}

function center(text, width) {
  const stripped = text.replace(/\x1b\[[0-9;]*m/g, '');
  const pad = Math.max(0, Math.floor((width - stripped.length) / 2));
  return ' '.repeat(pad) + text;
}

const columns = process.stdout.columns || 80;
const rampText = `${c.accent}░▒▓█${c.reset} ${c.bold} GET SHIT PRETTY ${c.reset} ${c.dim}v${pkg.version}${c.reset} ${c.accent}█▓▒░${c.reset}`;
const boxWidth = 48;
const innerWidth = boxWidth - 2; // inside the border chars
const showSparkles = columns >= 44;

function centerInBox(text, width) {
  const stripped = text.replace(/\x1b\[[0-9;]*m/g, '');
  const pad = Math.max(0, Math.floor((width - stripped.length) / 2));
  const rightPad = Math.max(0, width - stripped.length - pad);
  return ' '.repeat(pad) + text + ' '.repeat(rightPad);
}

const indent = '  ';
const topBorder =    `${indent}${c.dim}╭${'─'.repeat(innerWidth)}╮${c.reset}`;
const bottomBorder = `${indent}${c.dim}╰${'─'.repeat(innerWidth)}╯${c.reset}`;
const emptyLine =    `${indent}${c.dim}│${c.reset}${' '.repeat(innerWidth)}${c.dim}│${c.reset}`;
const boxLine = (content) => `${indent}${c.dim}│${c.reset}${centerInBox(content, innerWidth)}${c.dim}│${c.reset}`;
const sparkle = (d) => boxLine(`${c.dim}${sparkleLine(innerWidth - 4, d)}${c.reset}`);

const banner = '\n' +
  topBorder + '\n' +
  (showSparkles ? sparkle('dense') + '\n' : '') +
  (showSparkles ? sparkle('dense') + '\n' : '') +
  emptyLine + '\n' +
  boxLine(rampText) + '\n' +
  emptyLine + '\n' +
  (showSparkles ? sparkle('dense') + '\n' : '') +
  (showSparkles ? sparkle('dense') + '\n' : '') +
  bottomBorder + '\n' +
  '\n' +
  `  ${c.bold}${c.accent}/gsp${c.reset} ${c.tertiary}◇◇${c.reset}\n` +
  `  ${c.dim}${tagline}${c.reset}\n`;

console.log(banner);

// Help
if (hasHelp) {
  console.log(`  ${yellow}Usage:${reset} pnpm dlx get-shit-pretty [options]   ${dim}# or: bunx get-shit-pretty [options]${reset}\n
  ${yellow}Options:${reset}
    ${cyan}-g, --global${reset}              Install globally (to config directory)
    ${cyan}-l, --local${reset}               Install locally (to current directory)
    ${cyan}--claude${reset}                  Install for Claude Code only
    ${cyan}--opencode${reset}                Install for OpenCode only
    ${cyan}--gemini${reset}                  Install for Gemini only
    ${cyan}--codex${reset}                   Install for Codex CLI only
    ${cyan}--all${reset}                     Install for all runtimes
    ${cyan}-u, --uninstall${reset}           Uninstall GSP (remove GSP files only)
    ${cyan}-c, --config-dir <path>${reset}   Specify custom config directory
    ${cyan}--force-statusline${reset}        Replace existing statusline config
    ${cyan}-q, --quiet${reset}               Skip onboarding message
    ${cyan}-h, --help${reset}                Show this help message

  ${yellow}Examples:${reset}
    ${dim}# Interactive install (prompts for runtime and location)${reset}
    pnpm dlx get-shit-pretty

    ${dim}# Install for Claude Code globally${reset}
    pnpm dlx get-shit-pretty --claude --global

    ${dim}# Install for all runtimes globally${reset}
    pnpm dlx get-shit-pretty --all --global

    ${dim}# Install to current project only${reset}
    pnpm dlx get-shit-pretty --claude --local

    ${dim}# Uninstall GSP from Claude Code globally${reset}
    pnpm dlx get-shit-pretty --claude --global --uninstall
`);
  process.exit(0);
}

// ──────────────────────────────────────────────────────
// Utility functions
// ──────────────────────────────────────────────────────

function expandTilde(filePath) {
  if (filePath && filePath.startsWith('~/')) {
    return path.join(os.homedir(), filePath.slice(2));
  }
  return filePath;
}

function getDirName(runtime) {
  if (runtime === 'opencode') return '.opencode';
  if (runtime === 'gemini') return '.gemini';
  if (runtime === 'codex') return '.codex';
  return '.claude';
}

function getGlobalDir(runtime, explicitDir = null) {
  if (explicitDir) return expandTilde(explicitDir);

  if (runtime === 'opencode') {
    if (process.env.OPENCODE_CONFIG_DIR) return expandTilde(process.env.OPENCODE_CONFIG_DIR);
    if (process.env.OPENCODE_CONFIG) return path.dirname(expandTilde(process.env.OPENCODE_CONFIG));
    if (process.env.XDG_CONFIG_HOME) return path.join(expandTilde(process.env.XDG_CONFIG_HOME), 'opencode');
    return path.join(os.homedir(), '.config', 'opencode');
  }

  if (runtime === 'gemini') {
    if (process.env.GEMINI_CONFIG_DIR) return expandTilde(process.env.GEMINI_CONFIG_DIR);
    return path.join(os.homedir(), '.gemini');
  }

  if (runtime === 'codex') {
    if (process.env.CODEX_CONFIG_DIR) return expandTilde(process.env.CODEX_CONFIG_DIR);
    return path.join(os.homedir(), '.codex');
  }

  // Claude
  if (process.env.CLAUDE_CONFIG_DIR) return expandTilde(process.env.CLAUDE_CONFIG_DIR);
  return path.join(os.homedir(), '.claude');
}

function getCodexSkillsDir(isGlobal) {
  return isGlobal
    ? path.join(os.homedir(), '.agents', 'skills')
    : path.join(process.cwd(), '.agents', 'skills');
}

function getConfigDirFromHome(runtime, isGlobal) {
  if (!isGlobal) return `'${getDirName(runtime)}'`;
  if (runtime === 'opencode') return "'.config', 'opencode'";
  if (runtime === 'gemini') return "'.gemini'";
  if (runtime === 'codex') return "'.codex'";
  return "'.claude'";
}

function getRuntimeLabel(runtime) {
  if (runtime === 'opencode') return 'OpenCode';
  if (runtime === 'gemini') return 'Gemini';
  if (runtime === 'codex') return 'Codex';
  return 'Claude Code';
}

// Real path of settings.json (through a dotfiles symlink), or null when absent. A dangling symlink throws.
function settingsRealPath(settingsPath) {
  try { fs.lstatSync(settingsPath); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  try { return fs.realpathSync(settingsPath); } catch (e) {
    throw new Error(`Could not resolve ${settingsPath}: fix or move it, then re-run (${e.message})`);
  }
}

// Throws instead of returning {}: a later write would otherwise wipe the user's permissions and hooks.
function readSettings(settingsPath) {
  const real = settingsRealPath(settingsPath);
  if (!real) return {};
  const raw = fs.readFileSync(real, 'utf8');
  if (!raw.trim()) return {};
  let parsed;
  try { parsed = JSON.parse(raw); } catch (e) {
    throw new Error(`Could not parse ${settingsPath}: fix or move it, then re-run (${e.message})`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Could not parse ${settingsPath}: expected a JSON object. Fix or move it, then re-run`);
  }
  return parsed;
}

const backedUpSettings = new Set();

// Backs up the original once, ever, then writes atomically (temp file + rename).
function writeSettings(settingsPath, settings) {
  const resolved = settingsRealPath(settingsPath);
  const exists = resolved !== null;
  const real = resolved || settingsPath; // write through a dotfiles symlink, don't replace it
  if (exists && !backedUpSettings.has(real)) {
    // EXCL: a later run must not replace the pre-GSP backup, nor write through a symlink planted at the .gsp-bak path
    try { fs.copyFileSync(real, `${settingsPath}.gsp-bak`, fs.constants.COPYFILE_EXCL); } catch (e) { if (e.code !== 'EEXIST') throw e; }
    backedUpSettings.add(real);
  }
  const tmp = `${real}.gsp-tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(settings, null, 2) + '\n', { mode: exists ? fs.statSync(real).mode : 0o644 });
  fs.renameSync(tmp, real);
}

function getTargetDir(runtime, isGlobal) {
  return path.resolve(isGlobal ? getGlobalDir(runtime, explicitConfigDir) : path.join(process.cwd(), getDirName(runtime)));
}

// --local run from $HOME: the "project" dir is the global config dir, so project-relative paths would land in global settings
function isGlobalTarget(runtime) {
  const real = d => { // resolved through the nearest ancestor that exists
    try { return fs.realpathSync(d); } catch {}
    const up = path.dirname(d);
    return up === d ? d : path.join(real(up), path.basename(d));
  };
  return real(getTargetDir(runtime, false)) === real(getTargetDir(runtime, true))
    || (runtime === 'codex' && real(getCodexSkillsDir(false)) === real(getCodexSkillsDir(true)));
}

// Claude Code keeps GSP's statusLine in settings.json; Gemini is read so uninstall drops one older versions wrote
function readRuntimeSettings(targetDir, runtime) {
  return runtime === 'claude' || runtime === 'gemini' ? readSettings(path.join(targetDir, 'settings.json')) : {};
}

function fatal(e) {
  console.error(`\n  ${c.error}${e.message}${reset}\n`);
  process.exit(1);
}

// ──────────────────────────────────────────────────────
// Install manifest: <target>/gsp-manifest.json lists every path an install created,
// so re-install and uninstall delete those and nothing else.
// ──────────────────────────────────────────────────────

const MANIFEST_FILE = 'gsp-manifest.json';
let created = null; // absolute paths created by the running install; null when not recording (e.g. tests)

function mkdirp(dir) {
  const first = fs.mkdirSync(dir, { recursive: true });
  if (first && created) {
    for (let d = path.resolve(dir); ; d = path.dirname(d)) { created.add(d); if (d === path.resolve(first)) break; }
  }
}
let previousFiles = new Set(); // absolute paths the previous manifest listed: GSP's own, safe to overwrite
let saveManifest = null; // writes the running install's manifest; module-level so a failed copy can still record what landed

// A file already there that GSP didn't install is the user's: keep it, warn, and leave it out of the manifest.
function claim(file) {
  const p = path.resolve(file);
  let exists = true;
  try { fs.lstatSync(p); } catch { exists = false; }
  if (exists && created && !created.has(p) && !previousFiles.has(p)) {
    console.log(`  ${c.warning}!${c.reset} Kept your ${p.replace(os.homedir(), '~')} (GSP did not install it, so it was not overwritten)`);
    return false;
  }
  if (created) created.add(p);
  return true;
}
function writeOut(file, data) { if (claim(file)) fs.writeFileSync(file, data); }
function copyOut(src, dest) { if (!claim(dest)) return false; fs.copyFileSync(src, dest); return true; }

// Agent hooks call scripts as "${CLAUDE_PROJECT_DIR}"/scripts/<name>, which only exists in the GSP repo.
// Copy installs ship them as <target>/hooks/gsp-<name> (prefixed so a user's own hooks/lint-check.sh is never touched).
const HOOK_SCRIPTS = ['lint-check.sh'];
let hookScriptPath = null; // name => quoted shell path of the installed script, during a copy install

function rewriteHookPaths(content) {
  if (!hookScriptPath) return content;
  for (const s of HOOK_SCRIPTS) content = content.split(`"\${CLAUDE_PROJECT_DIR}"/scripts/${s}`).join(hookScriptPath(`gsp-${s}`));
  return content;
}

function readManifest(targetDir) {
  const p = path.join(targetDir, MANIFEST_FILE);
  if (!fs.existsSync(p)) return null;
  let m;
  try { m = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) {
    throw new Error(`Could not parse ${p}: fix or move it, then re-run (${e.message})`);
  }
  if (!m || typeof m !== 'object' || !Array.isArray(m.files) || !m.files.every(f => typeof f === 'string')) {
    throw new Error(`Could not parse ${p}: expected "files" to be a list of paths. Fix or move it, then re-run`);
  }
  return m;
}

function writeManifest(targetDir, manifest) {
  fs.writeFileSync(path.join(targetDir, MANIFEST_FILE), JSON.stringify(manifest, null, 2) + '\n');
}

// Roots a manifest entry may resolve into: the runtime dir, plus Codex's split skills dir.
function manifestRoots(targetDir, runtime, isGlobal) {
  return runtime === 'codex' ? [targetDir, path.resolve(getCodexSkillsDir(isGlobal))] : [targetDir];
}

// The only paths (relative to the runtime dir) GSP ever writes. settings.json and the manifest never match.
const OWNED_PATH = /^(?:(?:skills|agents|templates)(?:\/.*)?|VERSION|hooks|hooks\/(?:gsp-[^/]+|statusline-dispatcher\.js))$/;

/** The root an absolute path belongs to if GSP may own it, else null. roots = [targetDir, codexSkillsDir?]. */
function ownedRoot(roots, p) {
  const [base, codexSkills] = roots;
  if (codexSkills && p.startsWith(codexSkills + path.sep)) return codexSkills;
  return OWNED_PATH.test(path.relative(base, p).split(path.sep).join('/')) ? base : null;
}

/**
 * Whether a manifest entry is GSP's to delete or overwrite: an owned path whose parent chain, symlinks resolved,
 * stays inside its root, or inside a symlinked top-level skills/, agents/, templates/ or hooks/ (dotfiles setups).
 * Local installs also need that root or top dir to resolve inside the project: a cloned repo could commit a link
 * out of it plus a manifest. Returns null when the parent is gone (nothing there).
 */
function manifestEntryOwned(roots, p, isGlobal) {
  const root = ownedRoot(roots, p);
  if (!root) return false;
  let dir;
  try { dir = fs.realpathSync(path.dirname(p)); } catch { return null; }
  const inside = (d, r) => d === r || d.startsWith(r + path.sep);
  const project = isGlobal ? null : fs.realpathSync(process.cwd());
  const top = path.join(root, path.relative(root, p).split(path.sep)[0]);
  return [root, ...(root === roots[0] && top !== p ? [top] : [])].some(r => {
    try { r = fs.realpathSync(r); } catch { return false; }
    return inside(dir, r) && (!project || inside(r, project));
  });
}

/** Delete manifest entries. Dirs go only when empty, so user files placed inside them survive. */
function removeManifestEntries(targetDir, files, roots, isGlobal) {
  const abs = files.map(f => path.resolve(targetDir, f))
    .sort((a, b) => b.length - a.length); // children before parents
  let count = 0, skipped = 0;
  for (const p of abs) {
    const owned = manifestEntryOwned(roots, p, isGlobal);
    if (owned === null) continue; // parent gone: nothing to delete
    if (!owned) {
      console.log(`  ${c.warning}!${c.reset} Skipped manifest entry ${p.replace(os.homedir(), '~')}: not a path GSP installs`);
      skipped++;
      continue;
    }
    try {
      const st = fs.lstatSync(p);
      // A dir GSP created that is now a link to a dir is the user's (moved into dotfiles), unless it is a dev symlink into this checkout
      const rel = path.relative(targetDir, p);
      let linkedDir = false;
      try { linkedDir = st.isSymbolicLink() && fs.statSync(p).isDirectory(); } catch {} // dangling: not a dir
      if (linkedDir && !['gsp', 'dev'].some(d => linkTarget(p) === path.join(path.dirname(targetDir), d, rel))) {
        console.log(`  ${c.warning}!${c.reset} Kept your ${p.replace(os.homedir(), '~')} (a symlink GSP did not create)`);
        continue;
      }
      if (st.isDirectory()) fs.rmdirSync(p); else fs.unlinkSync(p);
      count++;
    } catch {}
  }
  return { count, skipped };
}

/** Delete files under destDir that also exist at the same relative path in srcDir. Never follows symlinks. */
function removeMatchingSource(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return 0;
  let count = 0;
  for (const e of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const d = path.join(destDir, e.name);
    let st;
    try { st = fs.lstatSync(d); } catch { continue; }
    try {
      if (e.isDirectory() && st.isDirectory()) {
        count += removeMatchingSource(path.join(srcDir, e.name), d);
        fs.rmdirSync(d);
      } else if (!e.isDirectory() && !st.isDirectory()) {
        fs.unlinkSync(d);
        count++;
      }
    } catch {}
  }
  return count;
}

// Skill dir names earlier releases shipped that gsp/skills no longer has. Add a name here when a skill is removed or renamed.
// From git history: gsp/skills/* (0.5+), and commands/gsp/<name>.md, which <=0.4 installed as skills/gsp-<name> and commands/gsp-<name>.
const RETIRED_SKILLS = [
  'gsp-3d', 'gsp-accessibility-audit', 'gsp-brand-patterns', 'gsp-images', 'gsp-launch', 'gsp-palette', 'gsp-textures',
  'gsp-typescale', 'gsp-video',
  'gsp-brand', 'gsp-brand-discover', 'gsp-brand-system', 'gsp-brand-verbal', 'gsp-brief', 'gsp-build', 'gsp-critique',
  'gsp-design', 'gsp-discover', 'gsp-identity', 'gsp-new', 'gsp-new-project', 'gsp-plan', 'gsp-research', 'gsp-review',
  'gsp-spec', 'gsp-strategy', 'gsp-system', 'gsp-verbal',
];

/** Every skill dir name GSP has shipped: this package's gsp/skills plus the retired ones. */
function shippedSkillNames() {
  const names = new Set(RETIRED_SKILLS);
  try {
    for (const e of fs.readdirSync(path.join(__dirname, '..', 'gsp', 'skills'), { withFileTypes: true })) {
      if (e.isDirectory()) names.add(e.name);
    }
  } catch {}
  return names;
}

// The <=0.4 bundle dir held VERSION and never a package.json (a clone of the GSP repo in the config dir has both)
function isLegacyBundle(dir) {
  return fs.existsSync(path.join(dir, 'VERSION')) && !fs.existsSync(path.join(dir, 'package.json'));
}

// Where a symlink points, from its text (a dangling dev symlink into a moved GSP checkout still answers); '' if not a symlink
function linkTarget(link) {
  try { return path.resolve(path.dirname(link), fs.readlinkSync(link)); } catch { return ''; }
}

/**
 * Pre-manifest installs (VERSION, no manifest): delete only paths that also exist in this
 * package's source tree, plus skills and commands under a name GSP has shipped.
 */
function removeLegacyInstall(targetDir, runtime, isGlobal) {
  const gspRoot = path.join(__dirname, '..', 'gsp');
  const shipped = shippedSkillNames();
  const kept = p => console.log(`  ${c.warning}!${c.reset} Kept your ${p.replace(os.homedir(), '~')} (GSP did not install it)`);
  let count = 0;
  const skillDirs = [path.join(targetDir, 'skills')]; // for Codex this is the pre-.agents path
  if (runtime === 'codex') skillDirs.push(getCodexSkillsDir(isGlobal));
  for (const dir of skillDirs) {
    if (fs.existsSync(dir)) count += cleanStaleGspDirs(dir);
  }
  for (const agentsSrc of [path.join(gspRoot, 'agents'), path.join(gspRoot, 'agents', 'custom')]) {
    if (!fs.existsSync(agentsSrc)) continue;
    for (const file of fs.readdirSync(agentsSrc)) {
      // gsp-* only: a pre-manifest agents/CLAUDE.md can't be told apart from the user's own
      if (!file.endsWith('.md') || (agentsSrc === path.join(gspRoot, 'agents') && !file.startsWith('gsp-'))) continue;
      try { fs.unlinkSync(path.join(targetDir, 'agents', file)); count++; } catch {}
    }
  }
  for (const sub of ['templates', 'references', 'prompts']) {
    const dest = path.join(targetDir, sub);
    let st;
    try { st = fs.lstatSync(dest); } catch { continue; }
    if (st.isSymbolicLink()) {
      // only a dev symlink into a GSP checkout's gsp/ tree is GSP's; any other is the user's (dotfiles)
      if (linkTarget(dest).endsWith(path.join(path.sep, 'gsp', sub))) { fs.unlinkSync(dest); count++; } else kept(dest);
      continue;
    }
    count += removeMatchingSource(path.join(gspRoot, sub), dest);
    try { fs.rmdirSync(dest); } catch {}
  }
  // Pre-skills command files: commands/gsp/<name>.md|toml, and commands/gsp-<name>.md (OpenCode: command/)
  const cmdGsp = path.join(targetDir, 'commands', 'gsp');
  if (linkTarget(cmdGsp) === path.join(path.dirname(targetDir), 'commands', 'gsp')) { fs.unlinkSync(cmdGsp); count++; } // old dev symlink to the repo's commands/gsp
  for (const [dir, prefix] of [[cmdGsp, 'gsp-'], [path.join(targetDir, 'commands'), ''], [path.join(targetDir, 'command'), '']]) {
    let files;
    try { files = fs.readdirSync(dir); } catch { continue; }
    for (const f of files) {
      if (!/\.(md|toml)$/.test(f)) continue;
      if (!shipped.has(prefix + f.replace(/\.[^.]+$/, ''))) { if ((prefix + f).startsWith('gsp-')) kept(path.join(dir, f)); continue; }
      try { fs.unlinkSync(path.join(dir, f)); count++; } catch {}
    }
  }
  try { fs.rmdirSync(cmdGsp); } catch {} // only when empty
  const bundle = path.join(targetDir, 'get-shit-pretty');
  if (isLegacyBundle(bundle)) { fs.rmSync(bundle, { recursive: true }); count++; }
  for (const f of ['VERSION', 'hooks/gsp-statusline.js', 'hooks/statusline-dispatcher.js']) {
    try { fs.unlinkSync(path.join(targetDir, f)); count++; } catch {}
  }
  return count;
}

/** Remove what a previous install created. Returns its manifest (null for legacy/fresh), the count removed, and manifest entries skipped. */
function removePreviousInstall(targetDir, runtime, isGlobal) {
  const manifest = readManifest(targetDir);
  if (manifest) {
    const { count, skipped } = removeManifestEntries(targetDir, manifest.files || [], manifestRoots(targetDir, runtime, isGlobal), isGlobal);
    return { manifest, removed: count, skipped };
  }
  // Legacy cleanup runs only on proof of an old install: VERSION here (0.5 to 0.10), or inside the <=0.4 bundle dir
  if (fs.existsSync(path.join(targetDir, 'VERSION')) || isLegacyBundle(path.join(targetDir, 'get-shit-pretty'))) {
    return { manifest: null, removed: removeLegacyInstall(targetDir, runtime, isGlobal), skipped: 0 };
  }
  return { manifest: null, removed: 0, skipped: 0 };
}

// Only the command GSP writes: node <targetDir>/hooks/<script>, or the local form node .claude/hooks/<script>.
// A user's own command that merely mentions the script name is theirs.
function isGspStatusline(statusLine, targetDir) {
  const cmd = statusLine && statusLine.command;
  const m = /^node "?(.+)\/hooks\/(?:statusline-dispatcher|gsp-statusline)\.js"?$/.exec(typeof cmd === 'string' ? cmd : '');
  return !!m && path.resolve(path.dirname(targetDir), m[1]) === path.resolve(targetDir);
}

// ──────────────────────────────────────────────────────
// Tool name mappings
// ──────────────────────────────────────────────────────

const claudeToOpencodeTools = {
  AskUserQuestion: 'question',
  SlashCommand: 'skill',
  TodoWrite: 'todowrite',
  WebFetch: 'webfetch',
  WebSearch: 'websearch',
};

const claudeToGeminiTools = {
  Read: 'read_file',
  Write: 'write_file',
  Edit: 'replace',
  Bash: 'run_shell_command',
  Glob: 'glob',
  Grep: 'grep_search',
  WebSearch: 'google_web_search',
  WebFetch: 'web_fetch',
  TodoWrite: 'write_todos',
  AskUserQuestion: 'ask_user',
};

const claudeToCodexTools = {
  Read: 'read',
  Write: 'write',
  Edit: 'edit',
  Bash: 'shell',
  Glob: 'glob',
  Grep: 'grep',
  WebSearch: 'web_search',
  WebFetch: 'web_fetch',
};

const colorNameToHex = {
  cyan: '#00FFFF', red: '#FF0000', green: '#00FF00', blue: '#0000FF',
  yellow: '#FFFF00', magenta: '#FF00FF', orange: '#FFA500', purple: '#800080',
  pink: '#FFC0CB', white: '#FFFFFF', black: '#000000', gray: '#808080', grey: '#808080',
};

// ──────────────────────────────────────────────────────
// Conversion functions
// ──────────────────────────────────────────────────────

function convertToolName(claudeTool) {
  if (claudeToOpencodeTools[claudeTool]) return claudeToOpencodeTools[claudeTool];
  if (claudeTool.startsWith('mcp__')) return claudeTool;
  return claudeTool.toLowerCase();
}

function convertGeminiToolName(claudeTool) {
  if (claudeTool.startsWith('mcp__')) return null;
  if (claudeToGeminiTools[claudeTool]) return claudeToGeminiTools[claudeTool];
  return claudeTool.toLowerCase();
}

function convertCodexToolName(claudeTool) {
  if (claudeTool.startsWith('mcp__')) return null;
  if (claudeToCodexTools[claudeTool]) return claudeToCodexTools[claudeTool];
  return claudeTool.toLowerCase();
}

function stripSubTags(content) {
  return content.replace(/<sub>(.*?)<\/sub>/g, '*($1)*');
}

/**
 * Convert Claude frontmatter to OpenCode format
 */
/**
 * Shared body-level replacements for all OpenCode conversions.
 * Converts Claude tool names, command syntax, and agent spawning patterns
 * to their OpenCode equivalents.
 */
function applyOpencodeBodyReplacements(content) {
  let converted = content;
  converted = converted.replace(/\bAskUserQuestion\b/g, 'question');
  converted = converted.replace(/\bSlashCommand\b/g, 'skill');
  converted = converted.replace(/\bSkill\b(?=\s+tool\b)/g, 'skill');
  converted = converted.replace(/\bTodoWrite\b/g, 'todowrite');
  converted = converted.replace(/\/gsp:/g, '/gsp-');  // legacy: source may still have /gsp: in older versions
  converted = converted.replace(/~\/\.claude\b/g, '~/.config/opencode');
  converted = converted.replace(/subagent_type="general-purpose"/g, 'subagent_type="general"');
  // Convert Claude agent spawning to OpenCode subagent delegation
  converted = converted.replace(/Spawn the (`gsp-[a-z-]+`) agent/g, 'Delegate to the $1 subagent');
  converted = converted.replace(/spawn the (`gsp-[a-z-]+`) agent/g, 'delegate to the $1 subagent');
  // Convert "Re-spawn the agent" patterns
  converted = converted.replace(/Re-spawn the agent/g, 'Re-delegate to the subagent');
  converted = converted.replace(/re-spawn the agent/g, 're-delegate to the subagent');
  return converted;
}

/**
 * Convert Claude agent frontmatter to OpenCode agent format.
 *
 * OpenCode agents use YAML frontmatter with these fields:
 *   description (required), mode, model, temperature, top_p, steps,
 *   tools (boolean map: { write: false }), permission, color, hidden, disable
 *
 * Claude fields that map:
 *   description → description
 *   tools (csv)  → tools (boolean map, all true)
 *   disallowedTools → tools (boolean map, set false)
 *   maxTurns → steps
 *   permissionMode → permission section
 *   color → color (hex)
 *   name → dropped (filename is the identifier)
 *
 * Dropped (Claude-only, no OpenCode equivalent):
 *   memory, background, hooks, isolation, skills, mcpServers
 */
function convertClaudeToOpencodeAgent(content) {
  let converted = applyOpencodeBodyReplacements(content);


  if (!converted.startsWith('---')) return converted;
  const endIndex = converted.indexOf('---', 3);
  if (endIndex === -1) return converted;

  const frontmatter = converted.substring(3, endIndex).trim();
  const body = converted.substring(endIndex + 3);
  const lines = frontmatter.split('\n');
  const newLines = [];
  let inAllowedTools = false;
  let inDisallowedTools = false;
  let inSkipBlock = false;
  const enabledTools = [];
  const disabledTools = [];

  for (const line of lines) {
    const trimmed = line.trim();

    // Skip continuation lines of multi-line blocks being stripped
    if (inSkipBlock) {
      if (trimmed && !line.startsWith(' ') && !line.startsWith('\t')) {
        inSkipBlock = false; // back to top-level, fall through
      } else {
        continue;
      }
    }

    // Parse allowed-tools / tools list
    if (trimmed.startsWith('allowed-tools:') || (trimmed.startsWith('tools:') && !trimmed.includes('false'))) {
      const val = trimmed.split(':').slice(1).join(':').trim();
      if (val) {
        enabledTools.push(...val.split(',').map(t => t.trim()).filter(Boolean));
      } else {
        inAllowedTools = true;
        inDisallowedTools = false;
      }
      continue;
    }

    // Parse disallowedTools
    if (trimmed.startsWith('disallowedTools:')) {
      const val = trimmed.split(':').slice(1).join(':').trim();
      if (val) {
        disabledTools.push(...val.split(',').map(t => t.trim()).filter(Boolean));
      } else {
        inDisallowedTools = true;
        inAllowedTools = false;
      }
      continue;
    }

    // Collect list items
    if (inAllowedTools) {
      if (trimmed.startsWith('- ')) { enabledTools.push(trimmed.substring(2).trim()); continue; }
      else if (trimmed && !trimmed.startsWith('-')) { inAllowedTools = false; }
    }
    if (inDisallowedTools) {
      if (trimmed.startsWith('- ')) { disabledTools.push(trimmed.substring(2).trim()); continue; }
      else if (trimmed && !trimmed.startsWith('-')) { inDisallowedTools = false; }
    }

    // Drop Claude-only fields
    if (trimmed.startsWith('name:')) continue;
    if (trimmed.startsWith('permissionMode:')) continue;
    // Drop Claude-only fields (single-line)
    if (trimmed.startsWith('memory:')) continue;
    if (trimmed.startsWith('background:')) continue;
    if (trimmed.startsWith('isolation:')) continue;
    // Drop Claude-only fields (potentially multi-line blocks)
    if (trimmed.startsWith('hooks:') || trimmed.startsWith('skills:') || trimmed.startsWith('mcpServers:')) {
      const val = trimmed.split(':').slice(1).join(':').trim();
      if (!val) { inSkipBlock = true; }
      continue;
    }

    // maxTurns → steps
    if (trimmed.startsWith('maxTurns:')) {
      const val = trimmed.split(':').slice(1).join(':').trim();
      newLines.push(`steps: ${val}`);
      continue;
    }

    // color → hex
    if (trimmed.startsWith('color:')) {
      const colorValue = trimmed.substring(6).trim().toLowerCase();
      const hex = colorNameToHex[colorValue];
      if (hex) newLines.push(`color: "${hex}"`);
      else if (colorValue.startsWith('#') && /^#[0-9a-f]{3}$|^#[0-9a-f]{6}$/i.test(colorValue)) {
        newLines.push(line);
      }
      continue;
    }

    if (!inAllowedTools && !inDisallowedTools) newLines.push(line);
  }

  // OpenCode treats agents without a mode as primary, which skills can't spawn
  newLines.push('mode: subagent');

  // Build tools map (OpenCode uses boolean map, not list)
  if (enabledTools.length > 0 || disabledTools.length > 0) {
    newLines.push('tools:');
    for (const tool of enabledTools) {
      newLines.push(`  ${convertToolName(tool)}: true`);
    }
    for (const tool of disabledTools) {
      newLines.push(`  ${convertToolName(tool)}: false`);
    }
  }

  return `---\n${newLines.join('\n').trim()}\n---${body}`;
}

/**
 * Convert Claude command frontmatter to OpenCode command format.
 *
 * OpenCode commands use YAML frontmatter with:
 *   description, agent, model, subtask
 *
 * Claude fields that map:
 *   description → description
 *   allowed-tools → dropped (not supported in commands)
 *   disable-model-invocation → dropped
 *   name → dropped (filename is identifier)
 */
/**
 * Convert Claude SKILL.md to OpenCode skill format.
 *
 * OpenCode skills use YAML frontmatter with:
 *   name (required, must match dir name), description (required),
 *   license, compatibility, metadata
 *
 * Claude fields that map:
 *   name → name
 *   description → description
 *   allowed-tools → dropped (tools controlled via agent/permission config)
 *   disable-model-invocation → dropped
 *   user-invocable → dropped
 *
 * Body: path refs and tool names are converted.
 */
function convertClaudeSkillToOpencode(content, skillName, skillDir) {
  let converted = applyOpencodeBodyReplacements(content);
  // OpenCode doesn't document a SKILL_DIR variable — use the installed skill dir
  converted = converted.replace(/\$\{CLAUDE_SKILL_DIR\}/g, () => skillDir);

  if (!converted.startsWith('---')) {
    return `---\nname: ${skillName}\ndescription: GSP skill\n---\n${converted}`;
  }
  const endIndex = converted.indexOf('---', 3);
  if (endIndex === -1) {
    return `---\nname: ${skillName}\ndescription: GSP skill\n---\n${converted}`;
  }

  const frontmatter = converted.substring(3, endIndex).trim();
  const body = converted.substring(endIndex + 3);
  const newLines = [];
  let hasName = false;
  let hasDescription = false;
  let inList = false;

  for (const line of frontmatter.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('name:')) {
      // Override with directory-matching name
      newLines.push(`name: ${skillName}`);
      hasName = true;
      inList = false;
      continue;
    }
    if (trimmed.startsWith('description:')) { newLines.push(line); hasDescription = true; inList = false; continue; }
    // Drop Claude-only fields
    if (trimmed.startsWith('allowed-tools:')) { inList = true; continue; }
    if (trimmed.startsWith('disable-model-invocation:')) { inList = false; continue; }
    if (trimmed.startsWith('user-invocable:')) { inList = false; continue; }
    if (trimmed.startsWith('argument-hint:')) { inList = false; continue; }
    if (trimmed.startsWith('color:')) { inList = false; continue; }
    if (trimmed.startsWith('context:')) { inList = false; continue; }
    if (trimmed.startsWith('agent:')) { inList = false; continue; }
    if (trimmed.startsWith('model:')) { inList = false; continue; }
    if (trimmed.startsWith('effort:')) { inList = false; continue; }
    // Skip list items under dropped fields
    if (inList) {
      if (trimmed.startsWith('- ')) continue;
      else if (trimmed && !trimmed.startsWith('-')) inList = false;
    }
    if (!inList) newLines.push(line);
  }

  if (!hasName) newLines.unshift(`name: ${skillName}`);
  if (!hasDescription) newLines.splice(1, 0, 'description: GSP skill');

  return `---\n${newLines.join('\n').trim()}\n---${body}`;
}

/**
 * Shared body-level replacements for all Gemini conversions.
 * Gemini uses TOML for commands but YAML for agents/skills.
 * Command syntax stays as /gsp: (Gemini uses colon namespacing from subdirectories).
 */
function applyGeminiBodyReplacements(content) {
  let converted = content;
  converted = converted.replace(/\bAskUserQuestion\b/g, 'ask_user');
  converted = converted.replace(/\bSlashCommand\b/g, 'activate_skill');
  converted = converted.replace(/\bSkill\b(?=\s+tool\b)/g, 'activate_skill');
  converted = converted.replace(/\bTodoWrite\b/g, 'write_todos');
  converted = converted.replace(/~\/\.claude\b/g, '~/.gemini');
  // Convert agent spawning — Gemini delegates via subagent tool calls
  converted = converted.replace(/Spawn the (`gsp-[a-z-]+`) agent/g, 'Invoke the $1 subagent');
  converted = converted.replace(/spawn the (`gsp-[a-z-]+`) agent/g, 'invoke the $1 subagent');
  converted = converted.replace(/Re-spawn the agent/g, 'Re-invoke the subagent');
  converted = converted.replace(/re-spawn the agent/g, 're-invoke the subagent');
  return converted;
}

/**
 * Convert Claude agent to Gemini agent format.
 *
 * Gemini agents use YAML frontmatter with:
 *   name (required), description (required), kind, tools (array),
 *   model, temperature, max_turns, timeout_mins
 *
 * Claude fields that map:
 *   name → name
 *   description → description
 *   tools (csv) → tools (array of Gemini tool names)
 *   maxTurns → max_turns
 *   color → dropped (not supported)
 *   permissionMode → dropped (subagents run in YOLO mode)
 *   disallowedTools → dropped (Gemini uses allowlist only)
 *
 * Dropped (Claude-only, no Gemini equivalent):
 *   memory, background, hooks, isolation, skills, mcpServers
 */
function convertClaudeToGeminiAgent(content) {
  let converted = applyGeminiBodyReplacements(content);

  if (!converted.startsWith('---')) return converted;
  const endIndex = converted.indexOf('---', 3);
  if (endIndex === -1) return converted;

  const frontmatter = converted.substring(3, endIndex).trim();
  const body = converted.substring(endIndex + 3);
  const lines = frontmatter.split('\n');
  const newLines = [];
  let inAllowedTools = false;
  let inDisallowedTools = false;
  let inSkipBlock = false;
  const tools = [];

  for (const line of lines) {
    const trimmed = line.trim();

    // Skip continuation lines of multi-line blocks being stripped
    if (inSkipBlock) {
      if (trimmed && !line.startsWith(' ') && !line.startsWith('\t')) {
        inSkipBlock = false; // back to top-level, fall through
      } else {
        continue;
      }
    }

    if (trimmed.startsWith('allowed-tools:') || (trimmed.startsWith('tools:') && !trimmed.includes('false'))) {
      const val = trimmed.split(':').slice(1).join(':').trim();
      if (val) {
        for (const t of val.split(',').map(s => s.trim()).filter(Boolean)) {
          const mapped = convertGeminiToolName(t);
          if (mapped) tools.push(mapped);
        }
      } else { inAllowedTools = true; }
      continue;
    }
    // Skip disallowedTools (Gemini uses allowlist only)
    if (trimmed.startsWith('disallowedTools:')) { inDisallowedTools = true; inAllowedTools = false; continue; }
    if (inDisallowedTools) {
      if (trimmed.startsWith('- ')) continue;
      else if (trimmed && !trimmed.startsWith('-')) inDisallowedTools = false;
    }
    if (trimmed.startsWith('color:')) continue;
    if (trimmed.startsWith('permissionMode:')) continue;
    // Drop Claude-only fields (single-line)
    if (trimmed.startsWith('memory:')) continue;
    if (trimmed.startsWith('background:')) continue;
    if (trimmed.startsWith('isolation:')) continue;
    // Drop Claude-only fields (potentially multi-line blocks)
    if (trimmed.startsWith('hooks:') || trimmed.startsWith('skills:') || trimmed.startsWith('mcpServers:')) {
      const val = trimmed.split(':').slice(1).join(':').trim();
      if (!val) { inSkipBlock = true; }
      continue;
    }
    // maxTurns → max_turns
    if (trimmed.startsWith('maxTurns:')) {
      const val = trimmed.split(':').slice(1).join(':').trim();
      newLines.push(`max_turns: ${val}`);
      continue;
    }
    if (inAllowedTools) {
      if (trimmed.startsWith('- ')) {
        const mapped = convertGeminiToolName(trimmed.substring(2).trim());
        if (mapped) tools.push(mapped);
        continue;
      } else if (trimmed && !trimmed.startsWith('-')) { inAllowedTools = false; }
    }
    if (!inAllowedTools && !inDisallowedTools) newLines.push(line);
  }

  if (tools.length > 0) {
    newLines.push('tools:');
    for (const tool of tools) newLines.push(`  - ${tool}`);
  }

  const escapedBody = body.replace(/\$\{(\w+)\}/g, '$$$1');
  return `---\n${newLines.join('\n').trim()}\n---${stripSubTags(escapedBody)}`;
}

/**
 * Convert Claude SKILL.md to Gemini skill format.
 *
 * Gemini skills use YAML frontmatter with:
 *   name (required, must match dir), description (required)
 *
 * Nearly identical to Claude format — just strip Claude-only fields
 * and apply body replacements.
 */
function convertClaudeSkillToGemini(content, skillName, skillDir) {
  let converted = applyGeminiBodyReplacements(content);
  // Gemini doesn't document a SKILL_DIR variable — use the installed skill dir
  converted = converted.replace(/\$\{CLAUDE_SKILL_DIR\}/g, () => skillDir);

  if (!converted.startsWith('---')) {
    return `---\nname: ${skillName}\ndescription: GSP skill\n---\n${converted}`;
  }
  const endIndex = converted.indexOf('---', 3);
  if (endIndex === -1) {
    return `---\nname: ${skillName}\ndescription: GSP skill\n---\n${converted}`;
  }

  const frontmatter = converted.substring(3, endIndex).trim();
  const body = converted.substring(endIndex + 3);
  const newLines = [];
  let hasName = false;
  let hasDescription = false;
  let inList = false;

  for (const line of frontmatter.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('name:')) {
      newLines.push(`name: ${skillName}`);
      hasName = true; inList = false; continue;
    }
    if (trimmed.startsWith('description:')) { newLines.push(line); hasDescription = true; inList = false; continue; }
    // Drop Claude-only fields
    if (trimmed.startsWith('allowed-tools:')) { inList = true; continue; }
    if (trimmed.startsWith('disable-model-invocation:')) { inList = false; continue; }
    if (trimmed.startsWith('user-invocable:')) { inList = false; continue; }
    if (trimmed.startsWith('argument-hint:')) { inList = false; continue; }
    if (trimmed.startsWith('color:')) { inList = false; continue; }
    if (trimmed.startsWith('context:')) { inList = false; continue; }
    if (trimmed.startsWith('agent:')) { inList = false; continue; }
    if (trimmed.startsWith('model:')) { inList = false; continue; }
    if (trimmed.startsWith('effort:')) { inList = false; continue; }
    if (inList) {
      if (trimmed.startsWith('- ')) continue;
      else if (trimmed && !trimmed.startsWith('-')) inList = false;
    }
    if (!inList) newLines.push(line);
  }

  if (!hasName) newLines.unshift(`name: ${skillName}`);
  if (!hasDescription) newLines.splice(1, 0, 'description: GSP skill');

  return `---\n${newLines.join('\n').trim()}\n---${stripSubTags(body)}`;
}

/**
 * Shared body-level replacements for all Codex conversions.
 * Codex uses $skill-name for invocation and AGENTS.md for context.
 */
function applyCodexBodyReplacements(content) {
  let converted = content;
  // Slash commands only: a /gsp- after a path segment (methodology/gsp-x.md, ../gsp-style) is a path, not a command
  converted = converted.replace(/(?<![\w.}~-])\/gsp:/g, '$gsp-');  // legacy: source may still have /gsp: in older versions
  converted = converted.replace(/(?<![\w.}~-])\/gsp-/g, '$gsp-');
  converted = converted.replace(/~\/\.claude\b/g, '~/.codex');
  converted = converted.replace(/\bAskUserQuestion\b/g, 'ask the user');
  converted = converted.replace(/\bSlashCommand\b/g, 'skill');
  converted = converted.replace(/\bSkill\b(?=\s+tool\b)/g, 'skill');
  converted = converted.replace(/\bTodoWrite\b/g, 'todowrite');
  // Codex multi-agent uses direct prompting to spawn agents
  converted = converted.replace(/Spawn the (`gsp-[a-z-]+`) agent/g, 'Spawn a worker agent for $1');
  converted = converted.replace(/spawn the (`gsp-[a-z-]+`) agent/g, 'spawn a worker agent for $1');
  converted = converted.replace(/Re-spawn the agent/g, 'Spawn another worker agent');
  converted = converted.replace(/re-spawn the agent/g, 'spawn another worker agent');
  return converted;
}

/**
 * Convert Claude SKILL.md to Codex skill format.
 *
 * Codex expects: .agents/skills/<name>/SKILL.md
 * YAML frontmatter with name (required) and description (required).
 * Strips Claude-only fields, applies body replacements.
 */
function convertClaudeSkillToCodex(content, skillName, skillDir) {
  let converted = applyCodexBodyReplacements(content);
  // Codex doesn't have a SKILL_DIR variable — use the installed skill dir
  converted = converted.replace(/\$\{CLAUDE_SKILL_DIR\}/g, () => skillDir);

  if (!converted.startsWith('---')) {
    return `---\nname: ${skillName}\ndescription: GSP skill\n---\n${converted}`;
  }
  const endIndex = converted.indexOf('---', 3);
  if (endIndex === -1) {
    return `---\nname: ${skillName}\ndescription: GSP skill\n---\n${converted}`;
  }

  const frontmatter = converted.substring(3, endIndex).trim();
  const body = converted.substring(endIndex + 3);
  const newLines = [];
  let hasName = false;
  let hasDescription = false;
  let inList = false;

  for (const line of frontmatter.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('name:')) {
      newLines.push(`name: ${skillName}`);
      hasName = true; inList = false; continue;
    }
    if (trimmed.startsWith('description:')) { newLines.push(line); hasDescription = true; inList = false; continue; }
    // Drop Claude-only fields
    if (trimmed.startsWith('allowed-tools:')) { inList = true; continue; }
    if (trimmed.startsWith('disable-model-invocation:')) { inList = false; continue; }
    if (trimmed.startsWith('user-invocable:')) { inList = false; continue; }
    if (trimmed.startsWith('argument-hint:')) { inList = false; continue; }
    if (trimmed.startsWith('color:')) { inList = false; continue; }
    if (trimmed.startsWith('context:')) { inList = false; continue; }
    if (trimmed.startsWith('agent:')) { inList = false; continue; }
    if (trimmed.startsWith('model:')) { inList = false; continue; }
    if (trimmed.startsWith('effort:')) { inList = false; continue; }
    if (inList) {
      if (trimmed.startsWith('- ')) continue;
      else if (trimmed && !trimmed.startsWith('-')) inList = false;
    }
    if (!inList) newLines.push(line);
  }

  if (!hasName) newLines.unshift(`name: ${skillName}`);
  if (!hasDescription) newLines.splice(1, 0, 'description: GSP skill');

  return `---\n${newLines.join('\n').trim()}\n---${body}`;
}

// ──────────────────────────────────────────────────────
// File copy helpers
// ──────────────────────────────────────────────────────

// What ${CLAUDE_SKILL_DIR} becomes on runtimes without it: never '.', which a model could resolve
// against a cloned project and run its scripts. Global: absolute; local: project-relative.
function installedSkillDir(skillDest, isGlobal) {
  return (isGlobal ? path.resolve(skillDest) : path.relative(process.cwd(), skillDest)).replace(/\\/g, '/');
}

/**
 * Copy skills to OpenCode skill structure.
 * skills/<name>/SKILL.md → skills/<name>/SKILL.md
 *
 * OpenCode expects: .opencode/skills/<name>/SKILL.md or ~/.config/opencode/skills/<name>/SKILL.md
 * YAML frontmatter with name (required, must match dir), description (required).
 * Also copies any sibling files in the skill directory (scripts, references, assets).
 */
function copyOpencodeSkills(srcDir, destDir, pathPrefix, isGlobal = true) {
  if (!fs.existsSync(srcDir)) return 0;
  mkdirp(destDir);

  let count = 0;
  const skillDirs = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const dir of skillDirs) {
    if (!dir.isDirectory()) continue;

    const skillMd = path.join(srcDir, dir.name, 'SKILL.md');
    if (!fs.existsSync(skillMd)) continue;

    const skillDest = path.join(destDir, dir.name);
    mkdirp(skillDest);

    let content = fs.readFileSync(skillMd, 'utf8');
    content = content.replace(/~\/\.claude\//g, pathPrefix);
    content = rewriteHookPaths(content);
    content = content.replace(/\.\/\.claude\//g, './.opencode/');
    const skillDir = installedSkillDir(skillDest, isGlobal);
    content = convertClaudeSkillToOpencode(content, dir.name, skillDir);
    writeOut(path.join(skillDest, 'SKILL.md'), content);
    copySiblingFiles(path.join(srcDir, dir.name), skillDest, skillDir);
    count++;
  }

  return count;
}

/**
 * Copy skills/ source to Codex skill structure.
 * skills/gsp-<name>/SKILL.md → .agents/skills/gsp-<name>/SKILL.md
 *
 * Codex expects: .agents/skills/<name>/SKILL.md with YAML frontmatter (name + description).
 */
function copyCodexSkillsFromSource(srcDir, destDir, pathPrefix, isGlobal = true) {
  if (!fs.existsSync(srcDir)) return 0;
  mkdirp(destDir);

  let count = 0;
  const skillDirs = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const dir of skillDirs) {
    if (!dir.isDirectory()) continue;
    const skillMd = path.join(srcDir, dir.name, 'SKILL.md');
    if (!fs.existsSync(skillMd)) continue;

    const skillDest = path.join(destDir, dir.name);
    mkdirp(skillDest);

    let content = fs.readFileSync(skillMd, 'utf8');
    content = content.replace(/~\/\.claude\//g, pathPrefix);
    content = rewriteHookPaths(content);
    const skillDir = installedSkillDir(skillDest, isGlobal);
    content = convertClaudeSkillToCodex(content, dir.name, skillDir);
    writeOut(path.join(skillDest, 'SKILL.md'), content);
    copySiblingFiles(path.join(srcDir, dir.name), skillDest, skillDir);
    count++;
  }
  return count;
}

/**
 * Copy skills/ source to Gemini skill structure.
 * skills/gsp-<name>/SKILL.md → .gemini/skills/gsp-<name>/SKILL.md
 *
 * Gemini expects: .gemini/skills/<name>/SKILL.md with YAML frontmatter (name + description).
 */
function copyGeminiSkills(srcDir, destDir, pathPrefix, isGlobal = true) {
  if (!fs.existsSync(srcDir)) return 0;
  mkdirp(destDir);

  let count = 0;
  const skillDirs = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const dir of skillDirs) {
    if (!dir.isDirectory()) continue;
    const skillMd = path.join(srcDir, dir.name, 'SKILL.md');
    if (!fs.existsSync(skillMd)) continue;

    const skillDest = path.join(destDir, dir.name);
    mkdirp(skillDest);

    let content = fs.readFileSync(skillMd, 'utf8');
    content = content.replace(/~\/\.claude\//g, pathPrefix);
    content = rewriteHookPaths(content);
    content = content.replace(/\.\/\.claude\//g, './.gemini/');
    const skillDir = installedSkillDir(skillDest, isGlobal);
    content = convertClaudeSkillToGemini(content, dir.name, skillDir);
    writeOut(path.join(skillDest, 'SKILL.md'), content);
    copySiblingFiles(path.join(srcDir, dir.name), skillDest, skillDir);
    count++;
  }
  return count;
}

/**
 * Copy agents from source to dest with runtime conversion.
 * Returns count of gsp- agents installed.
 * runtime: 'claude' | 'opencode' | 'gemini'  (Codex skips agents entirely)
 */
// gspOnly: the main agents dir also holds non-agent docs (CLAUDE.md), so only gsp-*.md ship from it
function copyAgents(srcDir, destDir, pathPrefix, runtime, gspOnly = false) {
  mkdirp(destDir);

  const agentEntries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of agentEntries) {
    if (entry.isFile() && entry.name.endsWith('.md') && (!gspOnly || entry.name.startsWith('gsp-'))) {
      let content = fs.readFileSync(path.join(srcDir, entry.name), 'utf8');
      content = content.replace(/~\/\.claude\//g, pathPrefix);
      content = rewriteHookPaths(content);

      if (runtime === 'opencode') {
        content = convertClaudeToOpencodeAgent(content);
      } else if (runtime === 'gemini') {
        content = convertClaudeToGeminiAgent(content);
      }
      writeOut(path.join(destDir, entry.name), content);
    }
  }

  return fs.readdirSync(destDir).filter(f => f.startsWith('gsp-')).length;
}

/**
 * Remove skill dirs/symlinks GSP has shipped (by exact name, never by gsp- prefix) from a target directory.
 * In a skill this package still ships, only files that match its source go, so files the user added inside it stay.
 * Handles broken symlinks via lstat fallback.
 */
function cleanStaleGspDirs(dir) {
  const shipped = shippedSkillNames();
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = entry.name;
    const entryPath = path.join(dir, name);
    if (!shipped.has(name)) {
      if (name.startsWith('gsp-')) console.log(`  ${c.warning}!${c.reset} Kept your ${entryPath.replace(os.homedir(), '~')} (not a skill GSP shipped)`);
      continue;
    }
    try {
      // withFileTypes doesn't resolve broken symlinks — use lstat for those
      if (entry.isSymbolicLink()) { fs.unlinkSync(entryPath); count++; }
      else if (entry.isDirectory()) {
        const src = path.join(__dirname, '..', 'gsp', 'skills', name);
        if (!fs.existsSync(src)) { fs.rmSync(entryPath, { recursive: true }); count++; continue; } // retired: no source to compare
        count += removeMatchingSource(src, entryPath);
        try { fs.rmdirSync(entryPath); } catch { console.log(`  ${c.warning}!${c.reset} Kept your ${entryPath.replace(os.homedir(), '~')} (it holds files this GSP version does not ship)`); }
      }
      else {
        // broken symlink: withFileTypes returns isFile=false, isDir=false, isSymlink=false
        const s = fs.lstatSync(entryPath);
        if (s.isSymbolicLink()) { fs.unlinkSync(entryPath); count++; }
      }
    } catch {}
  }
  return count;
}

/**
 * Recursively copy sibling files in a skill directory (everything except SKILL.md).
 */
// skillDir: non-Claude runtimes have no ${CLAUDE_SKILL_DIR}, so .md bodies get the same rewrite as SKILL.md
function copySiblingFiles(srcDir, destDir, skillDir = null) {
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name === 'SKILL.md') continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      mkdirp(destPath);
      copySiblingFiles(srcPath, destPath, skillDir);
    } else if ((hookScriptPath || skillDir) && entry.name.endsWith('.md')) {
      let content = rewriteHookPaths(fs.readFileSync(srcPath, 'utf8'));
      if (skillDir) content = content.replace(/\$\{CLAUDE_SKILL_DIR\}/g, () => skillDir);
      writeOut(destPath, content);
    } else {
      copyOut(srcPath, destPath);
    }
  }
}

/**
 * Copy Claude Code skills (global install — no body conversion, only path replacement).
 */
function copyClaudeSkills(srcDir, destDir, pathPrefix) {
  mkdirp(destDir);

  let skillCount = 0;
  for (const dir of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const skillMd = path.join(srcDir, dir.name, 'SKILL.md');
    if (!fs.existsSync(skillMd)) continue;
    const destSkillDir = path.join(destDir, dir.name);
    mkdirp(destSkillDir);
    let content = fs.readFileSync(skillMd, 'utf8');
    content = content.replace(/~\/\.claude\//g, pathPrefix);
    content = rewriteHookPaths(content);
    writeOut(path.join(destSkillDir, 'SKILL.md'), content);
    copySiblingFiles(path.join(srcDir, dir.name), destSkillDir);
    skillCount++;
  }
  return skillCount;
}

/**
 * Recursively copy directory with path replacement and runtime conversion
 */
function copyWithPathReplacement(srcDir, destDir, pathPrefix, runtime) {
  const dirName = getDirName(runtime);

  mkdirp(destDir);

  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      copyWithPathReplacement(srcPath, destPath, pathPrefix, runtime);
    } else if (entry.name.endsWith('.md')) {
      let content = fs.readFileSync(srcPath, 'utf8');
      content = content.replace(/~\/\.claude\//g, pathPrefix);
      content = rewriteHookPaths(content);
      content = content.replace(/\.\/\.claude\//g, `./${dirName}/`);

      if (runtime === 'opencode') {
        content = applyOpencodeBodyReplacements(content);
      } else if (runtime === 'gemini') {
        content = applyGeminiBodyReplacements(content);
      } else if (runtime === 'codex') {
        content = applyCodexBodyReplacements(content);
      }
      writeOut(destPath, content);
    } else {
      copyOut(srcPath, destPath);
    }
  }
}

/**
 * Check if we're running a local install inside the GSP source repo.
 * When true, we symlink instead of copying so edits to agents/ and skills/
 * are immediately reflected in .claude/ — no sync needed.
 */
function isGspSourceRepo(dir) {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    return p.name === 'get-shit-pretty';
  } catch { return false; }
}

/**
 * Create a symlink, removing any existing file/symlink at the destination.
 */
function forceSymlink(target, linkPath) {
  try { fs.unlinkSync(linkPath); } catch {}
  fs.symlinkSync(target, linkPath);
  if (created) created.add(path.resolve(linkPath));
}

/**
 * Install using symlinks for Claude Code local installs in the GSP source repo.
 * Returns true if symlink install was performed, false if caller should fall back to copy.
 */
function installLocalSymlinks(targetDir, src) {
  const cwd = process.cwd();
  if (!isGspSourceRepo(cwd)) return false;

  const gspRoot = path.join(src, 'gsp');
  if (!fs.existsSync(gspRoot)) {
    console.error(`\n  ${c.error}GSP content not found at ${gspRoot}${reset}`);
    console.error(`  ${c.secondary}Run from the repo root or reinstall the package.${reset}\n`);
    return false;
  }

  const failures = [];

  // ── Agent symlinks (per-file, since agents/ dir is shared with other tools) ──
  const agentsDest = path.join(targetDir, 'agents');
  mkdirp(agentsDest);

  const agentsSrc = path.join(gspRoot, 'agents');
  let agentCount = 0;
  for (const file of fs.readdirSync(agentsSrc)) {
    if (file.startsWith('gsp-') && file.endsWith('.md')) {
      forceSymlink(path.join('..', '..', 'gsp', 'agents', file), path.join(agentsDest, file));
      agentCount++;
    }
  }

  // ── Custom agents (agents/custom/) ──
  const customAgentsSrc = path.join(gspRoot, 'agents', 'custom');
  let customAgentCount = 0;
  if (fs.existsSync(customAgentsSrc)) {
    for (const file of fs.readdirSync(customAgentsSrc)) {
      if (file.endsWith('.md') && file !== '.gitkeep') {
        forceSymlink(path.join('..', '..', 'gsp', 'agents', 'custom', file), path.join(agentsDest, file));
        customAgentCount++;
      }
    }
  }

  if (agentCount > 0) {
    const msg = customAgentCount > 0
      ? `Symlinked ${agentCount} agents + ${customAgentCount} custom`
      : `Symlinked ${agentCount} agents`;
    console.log(`  ${c.success}✓${c.reset} ${msg}`);
  } else { failures.push('agents'); }

  // ── Skill symlinks (per-dir, since skills/ dir is shared with other tools) ──
  const skillsDest = path.join(targetDir, 'skills');
  mkdirp(skillsDest);

  const skillsSrc = path.join(gspRoot, 'skills');
  let skillCount = 0;
  for (const dir of fs.readdirSync(skillsSrc, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    forceSymlink(path.join('..', '..', 'gsp', 'skills', dir.name), path.join(skillsDest, dir.name));
    skillCount++;
  }
  // ── Dev skill symlinks (local only — not shipped in npm package) ──
  const devSkillsSrc = path.join(cwd, 'dev', 'skills');
  let devSkillCount = 0;
  try {
    if (fs.existsSync(devSkillsSrc)) {
      for (const dir of fs.readdirSync(devSkillsSrc, { withFileTypes: true })) {
        if (!dir.isDirectory()) continue;
        forceSymlink(path.join('..', '..', 'dev', 'skills', dir.name), path.join(skillsDest, dir.name));
        devSkillCount++;
      }
    }
  } catch {
    console.log(`  ${c.secondary}! Could not read dev/skills/ — skipping dev skills${c.reset}`);
  }

  if (skillCount > 0) {
    const msg = devSkillCount > 0
      ? `Symlinked ${skillCount} skills + ${devSkillCount} dev`
      : `Symlinked ${skillCount} skills`;
    console.log(`  ${c.success}✓${c.reset} ${msg}`);
  } else { failures.push('skills'); }

  // ── Bundle symlinks (templates → runtime root) ──
  if (fs.existsSync(path.join(gspRoot, 'templates'))) {
    forceSymlink(path.join('..', 'gsp', 'templates'), path.join(targetDir, 'templates'));
    console.log(`  ${c.success}✓${c.reset} Symlinked templates/`);
  }

  // Write VERSION from package.json (local dev uses repo root VERSION via symlinks)
  writeOut(path.join(targetDir, 'VERSION'), pkg.version);
  console.log(`  ${c.success}✓${c.reset} Wrote VERSION (${pkg.version})`);

  // ── Statusline ──
  const hooksDest = path.join(targetDir, 'hooks');
  mkdirp(hooksDest);
  const statuslineSrc = path.join(src, 'scripts', 'gsp-statusline.js');
  if (fs.existsSync(statuslineSrc)) {
    let content = fs.readFileSync(statuslineSrc, 'utf8');
    content = content.replace(/'\.claude'/g, getConfigDirFromHome('claude', false));
    writeOut(path.join(hooksDest, 'gsp-statusline.js'), content);
    console.log(`  ${c.success}✓${c.reset} Installed GSP statusline`);
  }
  const dispatcherSrc = path.join(src, 'scripts', 'statusline-dispatcher.js');
  if (fs.existsSync(dispatcherSrc)) {
    copyOut(dispatcherSrc, path.join(hooksDest, 'statusline-dispatcher.js'));
    console.log(`  ${c.success}✓${c.reset} Installed statusline dispatcher`);
  }

  if (failures.length > 0) {
    console.error(`\n  ${yellow}Installation incomplete!${reset} Failed: ${failures.join(', ')}`);
    process.exit(1);
  }

  // Warn if GSP skills also exist globally (may cause duplicates)
  const globalSkillsDir = path.join(getGlobalDir('claude', null), 'skills');
  if (fs.existsSync(globalSkillsDir)) {
    const dupes = fs.readdirSync(globalSkillsDir).filter(e => e.startsWith('gsp-'));
    if (dupes.length > 0) {
      console.log(`  ${yellow}!${reset} Found ${dupes.length} GSP skills in ${globalSkillsDir.replace(os.homedir(), '~')} — may cause duplicates`);
      console.log(`    ${c.dim}To remove: node bin/install.js --claude --global --uninstall${c.reset}`);
    }
  }

  return true;
}

function verifyInstalled(dirPath, description) {
  if (!fs.existsSync(dirPath)) {
    console.error(`  ${yellow}!${reset} Failed to install ${description}: directory not created`);
    return false;
  }
  try {
    if (fs.readdirSync(dirPath).length === 0) {
      console.error(`  ${yellow}!${reset} Failed to install ${description}: directory is empty`);
      return false;
    }
  } catch (e) {
    console.error(`  ${yellow}!${reset} Failed to install ${description}: ${e.message}`);
    return false;
  }
  return true;
}

// ──────────────────────────────────────────────────────
// Install
// ──────────────────────────────────────────────────────

function install(isGlobal, runtime = 'claude') {
  const isOpencode = runtime === 'opencode';
  const isGemini = runtime === 'gemini';
  const isCodex = runtime === 'codex';
  const dirName = getDirName(runtime);
  const src = path.join(__dirname, '..');
  const gspRoot = path.join(src, 'gsp');
  if (!fs.existsSync(gspRoot)) {
    console.error(`\n  ${c.error}GSP content not found at ${gspRoot}${reset}`);
    console.error(`  ${c.secondary}Reinstall the package or run from the get-shit-pretty repo root.${reset}\n`);
    process.exit(1);
  }

  if (!isGlobal && isGlobalTarget(runtime)) {
    isGlobal = true;
    console.log(`  ${c.warning}!${c.reset} ./${dirName} here is the global ${getRuntimeLabel(runtime)} config dir: installing globally`);
  }
  const targetDir = getTargetDir(runtime, isGlobal);

  const locationLabel = isGlobal
    ? targetDir.replace(os.homedir(), '~')
    : targetDir.replace(process.cwd(), '.');

  const pathPrefix = isGlobal
    ? `${targetDir.replace(/\\/g, '/')}/`
    : `./${dirName}/`;

  const runtimeLabel = getRuntimeLabel(runtime);
  console.log(`\n  ${c.secondary}installing for${c.reset} ${c.primary}${runtimeLabel}${c.reset} ${c.secondary}to${c.reset} ${c.primary}${locationLabel}${c.reset}\n`);

  const settingsPath = path.join(targetDir, 'settings.json');
  const settings = readRuntimeSettings(targetDir, runtime);

  // Remove only what the previous install created (manifest), or source-matching paths for pre-manifest installs
  const previous = removePreviousInstall(targetDir, runtime, isGlobal);
  const manifest = { version: pkg.version, files: [] };
  if (previous.manifest && previous.manifest.previousStatusLine !== undefined) {
    manifest.previousStatusLine = previous.manifest.previousStatusLine;
  }
  const roots = manifestRoots(targetDir, runtime, isGlobal);
  // Same check as removal: an entry GSP would not delete, it must not overwrite either
  previousFiles = new Set(((previous.manifest && previous.manifest.files) || []).map(f => path.resolve(targetDir, f))
    .filter(p => manifestEntryOwned(roots, p, isGlobal)));
  created = new Set();
  saveManifest = () => {
    // Record only paths uninstall may delete (drops parent dirs like the target itself)
    manifest.files = [...created].filter(p => ownedRoot(roots, p)).map(p => path.relative(targetDir, p).replace(/\\/g, '/')).sort();
    created = null;
    hookScriptPath = null;
    writeManifest(targetDir, manifest);
  };

  // Local Claude install in GSP source repo → use symlinks (agents/skills keep repo hook paths)
  if (!isGlobal && runtime === 'claude' && installLocalSymlinks(targetDir, src)) {
    console.log(`  ${c.dim}(symlinked — edits to gsp/agents/ and gsp/skills/ are reflected immediately)${c.reset}`);
    saveManifest();
    const statuslineCommand = `node ${dirName}/hooks/statusline-dispatcher.js`;
    return { settingsPath, settings, statuslineCommand, runtime, manifest };
  }

  // Local Claude: ${CLAUDE_PROJECT_DIR} (set by Claude Code for hooks) keeps a committed .claude/ working for teammates
  const hooksDir = path.join(targetDir, 'hooks').replace(/\\/g, '/');
  hookScriptPath = !isGlobal && runtime === 'claude'
    ? name => `"\${CLAUDE_PROJECT_DIR}"/.claude/hooks/${name}`
    : name => `"${hooksDir}/${name}"`;

  const failures = [];

  // ── Skills (all runtimes) ──
  if (isOpencode) {
    const skillsDir = path.join(targetDir, 'skills');
    const skillCount = copyOpencodeSkills(path.join(gspRoot, 'skills'), skillsDir, pathPrefix, isGlobal);
    if (skillCount > 0) {
      console.log(`  ${c.success}✓${c.reset} Installed ${skillCount} skills to skills/`);
    } else { failures.push('skills'); }

  } else if (isCodex) {
    // Codex discovers skills at .agents/skills/, NOT .codex/skills/
    const skillsDir = getCodexSkillsDir(isGlobal);
    const skillCount = copyCodexSkillsFromSource(path.join(gspRoot, 'skills'), skillsDir, pathPrefix, isGlobal);
    if (skillCount > 0) {
      console.log(`  ${c.success}✓${c.reset} Installed ${skillCount} skills to .agents/skills/`);
    } else { failures.push('skills'); }
  } else if (isGemini) {
    const skillsDir = path.join(targetDir, 'skills');
    const skillCount = copyGeminiSkills(path.join(gspRoot, 'skills'), skillsDir, pathPrefix, isGlobal);
    if (skillCount > 0) {
      console.log(`  ${c.success}✓${c.reset} Installed ${skillCount} skills to skills/`);
    } else { failures.push('skills'); }

  } else {
    // Claude Code — install skills (copies for global, symlinks handled above for local)
    const skillsDir = path.join(targetDir, 'skills');
    const skillsSrc = path.join(gspRoot, 'skills');
    if (fs.existsSync(skillsSrc)) {
      const skillCount = copyClaudeSkills(skillsSrc, skillsDir, pathPrefix);
      if (skillCount > 0) {
        console.log(`  ${c.success}✓${c.reset} Installed ${skillCount} skills`);
      } else { failures.push('skills'); }
    }

  }

  // ── Agents ──
  // Codex agents are TOML config sections, not .md files — skip file installation
  if (!isCodex) {
    const agentsSrc = path.join(gspRoot, 'agents');
    if (fs.existsSync(agentsSrc)) {
      const agentsDest = path.join(targetDir, 'agents');
      copyAgents(agentsSrc, agentsDest, pathPrefix, runtime, true);

      // ── Custom agents (agents/custom/) ──
      const customAgentsSrc = path.join(agentsSrc, 'custom');
      let customAgentCount = 0;
      if (fs.existsSync(customAgentsSrc)) {
        customAgentCount = copyAgents(customAgentsSrc, agentsDest, pathPrefix, runtime);
      }

      if (verifyInstalled(agentsDest, 'agents')) {
        const count = fs.readdirSync(agentsDest).filter(f => f.startsWith('gsp-')).length;
        const msg = customAgentCount > 0
          ? `Installed ${count} agents + ${customAgentCount} custom`
          : `Installed ${count} agents`;
        console.log(`  ${c.success}✓${c.reset} ${msg}`);
      } else { failures.push('agents'); }
    }
  }

  // ── Bundle: templates → runtime root ──
  const templatesSrc = path.join(gspRoot, 'templates');
  if (fs.existsSync(templatesSrc)) {
    copyWithPathReplacement(templatesSrc, path.join(targetDir, 'templates'), pathPrefix, runtime);
    if (verifyInstalled(path.join(targetDir, 'templates'), 'templates')) {
      console.log(`  ${c.success}✓${c.reset} Installed templates/`);
    } else { failures.push('templates'); }
  }

  // Write VERSION file
  writeOut(path.join(targetDir, 'VERSION'), pkg.version);
  console.log(`  ${c.success}✓${c.reset} Wrote VERSION (${pkg.version})`);

  // ── Hook scripts (all runtimes: agents/skills reference them via hookScriptPath) ──
  const hooksDest = path.join(targetDir, 'hooks');
  mkdirp(hooksDest);
  for (const script of HOOK_SCRIPTS) {
    const dest = path.join(hooksDest, `gsp-${script}`);
    if (copyOut(path.join(src, 'scripts', script), dest)) fs.chmodSync(dest, 0o755);
  }
  console.log(`  ${c.success}✓${c.reset} Installed ${HOOK_SCRIPTS.length} hook scripts`);

  // ── Statusline (Claude Code only) ──
  if (runtime === 'claude') {

    // Copy GSP statusline
    const statuslineSrc = path.join(src, 'scripts', 'gsp-statusline.js');
    if (fs.existsSync(statuslineSrc)) {
      let content = fs.readFileSync(statuslineSrc, 'utf8');
      content = content.replace(/'\.claude'/g, getConfigDirFromHome(runtime, isGlobal));
      writeOut(path.join(hooksDest, 'gsp-statusline.js'), content);
      console.log(`  ${c.success}✓${c.reset} Installed GSP statusline`);
    }

    // Copy dispatcher (routes to GSP or GSD based on project type)
    const dispatcherSrc = path.join(src, 'scripts', 'statusline-dispatcher.js');
    if (fs.existsSync(dispatcherSrc)) {
      copyOut(dispatcherSrc, path.join(hooksDest, 'statusline-dispatcher.js'));
      console.log(`  ${c.success}✓${c.reset} Installed statusline dispatcher`);
    }
  }

  saveManifest(); // before any failure exit, so the next run can still clean up what landed

  if (failures.length > 0) {
    console.error(`\n  ${yellow}Installation incomplete!${reset} Failed: ${failures.join(', ')}`);
    process.exit(1);
  }

  // Warn if GSP skills exist in the other location (may cause duplicates)
  if (runtime === 'claude' && !isGlobalTarget('claude')) { // same dir: the "other" install is the one just made
    const otherDir = isGlobal
      ? path.join(process.cwd(), '.claude', 'skills')
      : path.join(getGlobalDir('claude', null), 'skills');
    if (fs.existsSync(otherDir)) {
      const dupes = fs.readdirSync(otherDir).filter(e => e.startsWith('gsp-'));
      if (dupes.length > 0) {
        const label = otherDir.replace(os.homedir(), '~');
        console.log(`  ${yellow}!${reset} Found ${dupes.length} GSP skills in ${label} — may cause duplicates`);
        console.log(`    ${c.dim}To remove: node bin/install.js --claude ${isGlobal ? '--local' : '--global'} --uninstall${c.reset}`);
      }
    }
  }

  const statuslineCommand = isGlobal
    ? `node "${targetDir.replace(/\\/g, '/')}/hooks/statusline-dispatcher.js"`
    : `node ${dirName}/hooks/statusline-dispatcher.js`;

  return { settingsPath, settings, statuslineCommand, runtime, manifest };
}

// ──────────────────────────────────────────────────────
// Uninstall
// ──────────────────────────────────────────────────────

function uninstall(isGlobal, runtime = 'claude') {
  if (!isGlobal && isGlobalTarget(runtime)) isGlobal = true;
  const targetDir = getTargetDir(runtime, isGlobal);

  const locationLabel = isGlobal
    ? targetDir.replace(os.homedir(), '~')
    : targetDir.replace(process.cwd(), '.');

  const runtimeLabel = getRuntimeLabel(runtime);
  console.log(`  Uninstalling GSP from ${cyan}${runtimeLabel}${reset} at ${cyan}${locationLabel}${reset}\n`);

  if (!fs.existsSync(targetDir)) {
    console.log(`  ${yellow}!${reset} Directory does not exist: ${locationLabel}`);
    console.log(`  Nothing to uninstall.\n`);
    return;
  }

  // Read both before deleting anything: a parse error must abort with nothing touched
  const settingsPath = path.join(targetDir, 'settings.json');
  const settings = readRuntimeSettings(targetDir, runtime);
  const { manifest, removed, skipped } = removePreviousInstall(targetDir, runtime, isGlobal);
  let removedCount = removed;
  if (removed > 0) console.log(`  ${c.success}✓${c.reset} Removed ${removed} GSP files and dirs`);

  // Restore the statusLine GSP replaced, or drop GSP's if there was none
  if (isGspStatusline(settings.statusLine, targetDir)) {
    const previousStatusLine = manifest && manifest.previousStatusLine;
    if (previousStatusLine) settings.statusLine = previousStatusLine;
    else delete settings.statusLine;
    writeSettings(settingsPath, settings);
    removedCount++;
    console.log(`  ${c.success}✓${c.reset} ${previousStatusLine ? 'Restored your previous statusline' : 'Removed GSP statusline from settings'}`);
  }

  // Skipped entries may still be GSP files: keep the manifest (the only record of them) and don't claim a clean uninstall
  if (skipped > 0) {
    console.log(`\n  ${c.warning}!${c.reset} GSP is only partly uninstalled from ${runtimeLabel}: ${skipped} manifest entries were skipped (listed above).\n    ${MANIFEST_FILE} was kept. Remove those paths yourself if they are GSP's, then delete it.\n`);
    process.exitCode = 1;
    return;
  }

  // Last: if restoring settings failed above, the manifest stays so a re-run can finish the job
  try { fs.unlinkSync(path.join(targetDir, MANIFEST_FILE)); } catch {}

  if (removedCount === 0) {
    console.log(`  ${yellow}!${reset} No GSP files found to remove.`);
  }

  console.log(`\n  ${c.success}done.${c.reset} ${c.secondary}GSP has been uninstalled from ${runtimeLabel}.${c.reset}\n  ${c.secondary}Your other files and settings have been preserved.${c.reset}\n`);
}

// ──────────────────────────────────────────────────────
// Statusline handling
// ──────────────────────────────────────────────────────

function handleStatusline(settings, targetDir, isInteractive, callback) {
  // GSP's own statusLine from an earlier install is refreshed, not treated as the user's
  const hasExisting = settings.statusLine != null && !isGspStatusline(settings.statusLine, targetDir);

  if (!hasExisting) { callback(true); return; }
  if (forceStatusline) { callback(true); return; }

  if (!isInteractive) {
    console.log(`  ${yellow}!${reset} Skipping statusline (already configured)`);
    console.log(`    Use ${cyan}--force-statusline${reset} to replace it (uninstall restores it)\n`);
    callback(false);
    return;
  }

  const existingCmd = settings.statusLine.command || settings.statusLine.url || '(custom)';
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  console.log(`\n  ${yellow}!${reset} Existing statusline detected\n
  Your current statusline:
    ${dim}command: ${existingCmd}${reset}

  GSP's dispatcher would replace it. The dispatcher shows the GSP
  statusline in GSP projects and the GSD statusline elsewhere
  (if GSD is installed); it does not run your current command.
  Uninstalling GSP puts your current statusline back.

  GSP statusline shows:
    * Model name
    * Current design phase + prettiness meter
    * Context window usage (color-coded)

  ${cyan}1${reset}) Keep existing (no GSP statusline)
  ${cyan}2${reset}) Replace with the GSP dispatcher\n`);

  rl.question(`  Choice ${dim}[1]${reset}: `, (answer) => {
    rl.close();
    callback((answer.trim() || '1') === '2');
  });
}

let onboardingShown = false;

function finishInstall(settingsPath, settings, statuslineCommand, shouldInstallStatusline, runtime = 'claude', isGlobal = true, manifest = null) {
  const isOpencode = runtime === 'opencode';
  const isCodex = runtime === 'codex';

  // Only Claude Code gets the statusline dispatcher, so only Claude Code gets a statusLine
  if (shouldInstallStatusline && runtime === 'claude') {
    // Remember the user's own statusLine so uninstall can restore it (a re-install keeps the first one saved)
    if (manifest && settings.statusLine != null && !isGspStatusline(settings.statusLine, path.dirname(settingsPath))) {
      manifest.previousStatusLine = settings.statusLine;
      writeManifest(path.dirname(settingsPath), manifest);
    }
    settings.statusLine = {
      type: 'command',
      command: statuslineCommand
    };
    console.log(`  ${c.success}✓${c.reset} Configured statusline`);
  }

  // Write settings for Claude/Gemini (they use settings.json)
  if (!isOpencode && !isCodex) {
    writeSettings(settingsPath, settings);
  }

  const runtimeLabel = getRuntimeLabel(runtime);
  const helpCmd = isCodex ? '$gsp-help' : '/gsp-help';
  const newCmd = isCodex ? '$gsp-start' : '/gsp-start';

  // Show onboarding once (not per-runtime)
  if (!onboardingShown && !hasQuiet) {
    onboardingShown = true;
    console.log(`
  ${c.secondary}Design engineering for AI coding tools.${c.reset}
  ${c.secondary}Brand strategy, visual identity, design systems, UI — built by agents.${c.reset}

  ${c.bold}Get started:${c.reset}
    ${c.accent}${newCmd}${c.reset}     ${c.secondary}start here — brand, project, or both${c.reset}
    ${c.accent}${helpCmd}${c.reset}      ${c.secondary}all skills${c.reset}
`);
  }
}

// ──────────────────────────────────────────────────────
// Interactive prompts
// ──────────────────────────────────────────────────────

function promptRuntime(callback) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let answered = false;

  rl.on('close', () => {
    if (!answered) { answered = true; console.log(`\n  ${yellow}Installation cancelled${reset}\n`); process.exit(0); }
  });

  console.log(`  ${yellow}Which runtime(s) would you like to install for?${reset}\n
  ${cyan}1${reset}) Claude Code ${dim}(~/.claude)${reset}
  ${cyan}2${reset}) OpenCode    ${dim}(~/.config/opencode)${reset}
  ${cyan}3${reset}) Gemini      ${dim}(~/.gemini)${reset}
  ${cyan}4${reset}) Codex       ${dim}(~/.codex)${reset}
  ${cyan}5${reset}) All\n`);

  rl.question(`  Choice ${dim}[1]${reset}: `, (answer) => {
    answered = true;
    rl.close();
    const choice = answer.trim() || '1';
    if (choice === '5') callback(['claude', 'opencode', 'gemini', 'codex']);
    else if (choice === '4') callback(['codex']);
    else if (choice === '3') callback(['gemini']);
    else if (choice === '2') callback(['opencode']);
    else callback(['claude']);
  });
}

function promptLocation(runtimes) {
  if (!process.stdin.isTTY) {
    console.log(`  ${yellow}Non-interactive terminal detected, defaulting to local (project) install${reset}\n`);
    installAllRuntimes(runtimes, false, false);
    return;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let answered = false;

  rl.on('close', () => {
    if (!answered) { answered = true; console.log(`\n  ${yellow}Installation cancelled${reset}\n`); process.exit(0); }
  });

  const pathExamples = runtimes.map(r => getGlobalDir(r, explicitConfigDir).replace(os.homedir(), '~')).join(', ');
  const localExamples = runtimes.map(r => `./${getDirName(r)}`).join(', ');

  console.log(`  ${yellow}Where would you like to install?${reset}\n
  ${cyan}1${reset}) Global ${dim}(${pathExamples})${reset} - available in all projects
  ${cyan}2${reset}) Local  ${dim}(${localExamples})${reset} - this project only\n`);

  rl.question(`  Choice ${dim}[1]${reset}: `, (answer) => {
    answered = true;
    rl.close();
    const isGlobal = (answer.trim() || '1') !== '2';
    installAllRuntimes(runtimes, isGlobal, true);
  });
}

// Fail before touching any runtime if a settings file or manifest can't be read
function preflight(runtimes, isGlobal) {
  try {
    for (const runtime of runtimes) {
      const targetDir = getTargetDir(runtime, isGlobal);
      // Hook commands and rewritten skill paths embed these dirs in shell strings
      for (const dir of runtime === 'codex' ? [targetDir, getCodexSkillsDir(isGlobal)] : [targetDir]) {
        if (/['"$`\n\r]/.test(dir)) throw new Error(`Install path contains a quote, $, backtick or newline, which GSP can't put in shell commands safely: ${JSON.stringify(dir)}`);
      }
      readRuntimeSettings(targetDir, runtime);
      readManifest(targetDir);
    }
  } catch (e) { fatal(e); }
}

// Runtimes that also load another runtime's skill dir: [loader, other, what happens]
const RUNTIME_OVERLAPS = [
  ['gemini', 'codex', 'Gemini also loads .agents/skills (where the Codex install puts its converted GSP skills), ahead of .gemini/skills'],
  ['opencode', 'claude', 'OpenCode also scans .claude/skills, so it sees the Claude Code GSP skills too'],
  ['opencode', 'codex', 'OpenCode also scans .agents/skills, so it loads the Codex-converted GSP skills too'],
];

// Warn once when GSP skills for two runtimes would both load in one of them (this run, or an existing install)
function warnRuntimeOverlap(runtimes, isGlobal) {
  const present = r => runtimes.includes(r) || ['gsp-manifest.json', 'VERSION'].some(f =>
    fs.existsSync(path.join(isGlobal ? getGlobalDir(r) : path.join(process.cwd(), getDirName(r)), f)));
  const hits = RUNTIME_OVERLAPS.filter(([a, b]) => (runtimes.includes(a) || runtimes.includes(b)) && present(a) && present(b));
  if (hits.length === 0) return;
  console.log(`\n  ${c.warning}!${c.reset} GSP is installed for runtimes that read each other's skills, so some skills will load twice or in another runtime's format:`);
  for (const [, , msg] of hits) console.log(`    ${c.dim}- ${msg}${c.reset}`);
}

function installAllRuntimes(runtimes, isGlobal, isInteractive) {
  preflight(runtimes, isGlobal);
  warnRuntimeOverlap(runtimes, isGlobal);

  const results = [];
  for (const runtime of runtimes) {
    try { results.push(install(isGlobal, runtime)); } catch (e) {
      // a copy threw (ENOSPC, EACCES): without a manifest the next run would take the half-written files for the user's
      if (created) try { saveManifest(); } catch {}
      throw e;
    }
  }

  // Statusline is Claude Code only (the dispatcher is installed for Claude alone)
  const claudeResult = results.find(r => r.runtime === 'claude');

  if (claudeResult) {
    handleStatusline(claudeResult.settings, path.dirname(claudeResult.settingsPath), isInteractive, (shouldInstallStatusline) => {
      for (const result of results) {
        finishInstall(result.settingsPath, result.settings, result.statuslineCommand, shouldInstallStatusline, result.runtime, isGlobal, result.manifest);
      }
    });
  } else {
    for (const result of results) {
      finishInstall(result.settingsPath, result.settings, result.statuslineCommand, false, result.runtime, isGlobal, result.manifest);
    }
  }
}

// ──────────────────────────────────────────────────────
// Main
// ──────────────────────────────────────────────────────

if (require.main === module) {
  // Any failure mid install/uninstall (incl. readline callbacks) ends with a clean message and exit 1
  process.on('uncaughtException', fatal);
  if (hasGlobal && hasLocal) {
    console.error(`  ${yellow}Cannot specify both --global and --local${reset}`);
    process.exit(1);
  } else if (explicitConfigDir && hasLocal) {
    console.error(`  ${yellow}Cannot use --config-dir with --local${reset}`);
    process.exit(1);
  } else if (hasUninstall) {
    if (!hasGlobal && !hasLocal) {
      console.error(`  ${yellow}--uninstall requires --global or --local${reset}`);
      process.exit(1);
    }
    const runtimes = selectedRuntimes.length > 0 ? selectedRuntimes : ['claude'];
    preflight(runtimes, hasGlobal);
    for (const runtime of runtimes) {
      uninstall(hasGlobal, runtime);
    }
  } else if (selectedRuntimes.length > 0) {
    if (!hasGlobal && !hasLocal) {
      promptLocation(selectedRuntimes);
    } else {
      installAllRuntimes(selectedRuntimes, hasGlobal, false);
    }
  } else if (hasGlobal || hasLocal) {
    installAllRuntimes(['claude'], hasGlobal, false);
  } else {
    if (!process.stdin.isTTY) {
      console.log(`  ${yellow}Non-interactive terminal detected, defaulting to Claude Code local (project) install${reset}\n`);
      installAllRuntimes(['claude'], false, false);
    } else {
      promptRuntime((runtimes) => {
        promptLocation(runtimes);
      });
    }
  }
}

// ── Exports for testing ──

module.exports = {
  // Tool name converters
  convertToolName,
  convertGeminiToolName,
  convertCodexToolName,
  // Tag stripping
  stripSubTags,
  // Body replacements
  applyOpencodeBodyReplacements,
  applyGeminiBodyReplacements,
  applyCodexBodyReplacements,
  // Agent converters
  convertClaudeToOpencodeAgent,
  convertClaudeToGeminiAgent,
  // Skill converters
  convertClaudeSkillToOpencode,
  convertClaudeSkillToGemini,
  convertClaudeSkillToCodex,
  // Copy functions (integration testing)
  copyOpencodeSkills,
  copyGeminiSkills,
  copyCodexSkillsFromSource,
  copyClaudeSkills,
  copyAgents,
  copyWithPathReplacement,
  // Install safety (manifest, settings)
  cleanStaleGspDirs,
  readSettings,
  writeSettings,
  // Mapping objects
  claudeToOpencodeTools,
  claudeToGeminiTools,
  claudeToCodexTools,
  colorNameToHex,
};
