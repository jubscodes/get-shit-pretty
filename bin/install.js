#!/usr/bin/env node
// Parts derived from get-shit-done, MIT License, Copyright (c) 2025 Lex Christopherson.
// Full notice: THIRD_PARTY_NOTICES.md in the get-shit-pretty package.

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

const pkg = require(path.join(__dirname, '..', 'package.json'));

const say = {
  ok: msg => console.log(`  ${c.success}✓${reset} ${msg}`),
  warn: msg => console.log(`  ${yellow}!${reset} ${msg}`),
};

// ── Runtimes ──

// Everything that differs between the supported tools, by the name of its --flag.
// dir: config folder inside a project. home: global one, from $HOME. env: overrides of the global one, first set wins.
const RUNTIMES = {
  claude: {
    label: 'Claude Code', dir: '.claude', home: ['.claude'],
    env: [['CLAUDE_CONFIG_DIR', d => d]],
  },
  opencode: {
    label: 'OpenCode', dir: '.opencode', home: ['.config', 'opencode'],
    env: [
      ['OPENCODE_CONFIG_DIR', d => d],
      ['OPENCODE_CONFIG', file => path.dirname(file)],
      ['XDG_CONFIG_HOME', d => path.join(d, 'opencode')],
    ],
  },
  gemini: {
    label: 'Gemini', dir: '.gemini', home: ['.gemini'],
    env: [['GEMINI_CONFIG_DIR', d => d]],
  },
  codex: {
    label: 'Codex', dir: '.codex', home: ['.codex'],
    env: [['CODEX_CONFIG_DIR', d => d]],
  },
};
const RUNTIME_NAMES = Object.keys(RUNTIMES);

// ── Command line ──

const FLAGS = {
  '--global': 'global', '-g': 'global',
  '--local': 'local', '-l': 'local',
  '--all': 'all',
  '--uninstall': 'uninstall', '-u': 'uninstall',
  '--force-statusline': 'forceStatusline',
  '--quiet': 'quiet', '-q': 'quiet',
  '--help': 'help', '-h': 'help',
};
// Every runtime would land in that one dir, each deleting the previous one's files through its manifest
const CONFIG_DIR_ONE_RUNTIME = '--config-dir takes one runtime at a time: run once per runtime (e.g. --claude --config-dir <dir>), each with its own directory';

/** Reads the arguments into { runtimes, configDir, problem, <flag>: true }. Reports a bad argument, never acts on it. */
function parseCli(argv) {
  const cli = { runtimes: [], configDir: null, problem: null };
  const named = new Set();
  const reject = msg => { cli.problem = cli.problem || msg; };
  const setConfigDir = dir => {
    if (!dir) reject('--config-dir needs a path');
    else if (cli.configDir === null) cli.configDir = dir;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const inline = /^(?:--config-dir|-c)=(.*)$/s.exec(arg);
    if (inline) setConfigDir(inline[1]);
    else if (arg === '--config-dir' || arg === '-c') {
      const hasPath = i + 1 < argv.length && !argv[i + 1].startsWith('-');
      setConfigDir(hasPath ? argv[++i] : '');
    }
    else if (Object.hasOwn(FLAGS, arg)) cli[FLAGS[arg]] = true;
    else if (arg.startsWith('--') && Object.hasOwn(RUNTIMES, arg.slice(2))) named.add(arg.slice(2));
    // A typo (--uninstal, --glboal) must stop the run, not fall through to an install
    else reject(`unknown option: ${arg}${reset}\n  Run with --help to see the options.`);
  }
  cli.runtimes = RUNTIME_NAMES.filter(r => cli.all || named.has(r));
  return cli;
}

const cli = parseCli(process.argv.slice(2));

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

const banner = [
  '',
  topBorder,
  ...(showSparkles ? [sparkle('dense'), sparkle('dense')] : []),
  emptyLine,
  boxLine(rampText),
  emptyLine,
  ...(showSparkles ? [sparkle('dense'), sparkle('dense')] : []),
  bottomBorder,
  '',
  `  ${c.bold}${c.accent}/gsp${c.reset} ${c.tertiary}◇◇${c.reset}`,
  `  ${c.dim}${tagline}${c.reset}`,
  '',
].join('\n');

const HELP = `  ${yellow}Usage:${reset} pnpm dlx get-shit-pretty [options]   ${dim}# or: bunx get-shit-pretty [options]${reset}

  ${yellow}Where:${reset}
    ${cyan}-g, --global${reset}              Every project (your config directory)
    ${cyan}-l, --local${reset}               This project only (current directory)
    ${cyan}-c, --config-dir <path>${reset}   A config directory of your choice

  ${yellow}Which tools:${reset}
    ${cyan}--claude${reset}                  Claude Code
    ${cyan}--opencode${reset}                OpenCode
    ${cyan}--gemini${reset}                  Gemini
    ${cyan}--codex${reset}                   Codex
    ${cyan}--all${reset}                     All four

  ${yellow}Other:${reset}
    ${cyan}-u, --uninstall${reset}           Remove GSP and nothing else
    ${cyan}--force-statusline${reset}        Use the GSP statusline even if you have one (uninstall restores yours)
    ${cyan}-q, --quiet${reset}               Leave out the getting-started text
    ${cyan}-h, --help${reset}                Show this text

  ${yellow}Examples:${reset}
    pnpm dlx get-shit-pretty                                ${dim}# asks what to install, and where${reset}
    pnpm dlx get-shit-pretty --claude --global              ${dim}# Claude Code, every project${reset}
    pnpm dlx get-shit-pretty --all --local                  ${dim}# all four tools, this project${reset}
    pnpm dlx get-shit-pretty --claude --global --uninstall  ${dim}# take it out again${reset}
`;

// ── Paths ──

const untilde = p => p.replace(/^~(?=\/)/, () => os.homedir());
const tilde = p => p.replace(os.homedir(), '~');

function getGlobalDir(runtime, configDir = null) {
  if (configDir) return untilde(configDir);
  const { env, home } = RUNTIMES[runtime];
  const override = env.find(([name]) => process.env[name]);
  return override ? override[1](untilde(process.env[override[0]])) : path.join(os.homedir(), ...home);
}

function getCodexSkillsDir(isGlobal) {
  return isGlobal
    ? path.join(os.homedir(), '.agents', 'skills')
    : path.join(process.cwd(), '.agents', 'skills');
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
  return path.resolve(isGlobal ? getGlobalDir(runtime, cli.configDir) : path.join(process.cwd(), RUNTIMES[runtime].dir));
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

// Claude Code keeps GSP's statusLine in settings.json; Gemini's is read on uninstall only, to drop one older versions wrote
function readRuntimeSettings(targetDir, runtime, uninstalling = false) {
  return runtime === 'claude' || (uninstalling && runtime === 'gemini') ? readSettings(path.join(targetDir, 'settings.json')) : {};
}

function fatal(e) {
  console.error(`\n  ${c.error}${e.message}${reset}\n`);
  process.exit(1);
}

// ── Install manifest ──

// Install manifest: <target>/gsp-manifest.json lists every path an install created,
// so re-install and uninstall delete those and nothing else.

const MANIFEST_FILE = 'gsp-manifest.json';
const STATUSLINE_FILE = 'gsp-statusline.js';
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
function writeOut(file, data) { if (!claim(file)) return false; fs.writeFileSync(file, data); return true; }
function copyOut(src, dest) { if (!claim(dest)) return false; fs.copyFileSync(src, dest); return true; }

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
// statusline-dispatcher.js: installed up to 0.11.0, still removed on upgrade and uninstall.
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
      // gsp-* only: agents/CLAUDE.md may be the user's own (removeShippedAgentsDoc takes GSP's, by its title)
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

// 0.10.1 shipped all of gsp/, so its installs hold GSP's agent authoring doc as agents/CLAUDE.md, in no manifest.
// Only that file goes (by its title); a user's own CLAUDE.md stays.
function removeShippedAgentsDoc(targetDir) {
  const doc = path.join(targetDir, 'agents', 'CLAUDE.md');
  try {
    if (fs.lstatSync(doc).isFile() && fs.readFileSync(doc, 'utf8').split(/\r?\n/)[0] === '# Authoring GSP agents') { fs.unlinkSync(doc); return 1; }
  } catch {}
  return 0;
}

/** Remove what a previous install created. Returns its manifest (null for legacy/fresh), the count removed, and manifest entries skipped. */
function removePreviousInstall(targetDir, runtime, isGlobal) {
  const manifest = readManifest(targetDir);
  if (manifest) {
    // the doc is in no manifest: 0.11.0's legacy cleanup left it behind on upgrades from 0.10.1
    const doc = removeShippedAgentsDoc(targetDir);
    const { count, skipped } = removeManifestEntries(targetDir, manifest.files || [], manifestRoots(targetDir, runtime, isGlobal), isGlobal);
    return { manifest, removed: count + doc, skipped };
  }
  // Legacy cleanup runs only on proof of an old install: VERSION here (0.5 to 0.10), or inside the <=0.4 bundle dir
  if (fs.existsSync(path.join(targetDir, 'VERSION')) || isLegacyBundle(path.join(targetDir, 'get-shit-pretty'))) {
    return { manifest: null, removed: removeLegacyInstall(targetDir, runtime, isGlobal) + removeShippedAgentsDoc(targetDir), skipped: 0 };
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

// ── Tool names ──

// Claude Code's name on the left. A tool that is not listed keeps its name in lowercase.
const OPENCODE_TOOLS = {
  Agent: 'task', AskUserQuestion: 'question', SlashCommand: 'skill',
  TodoWrite: 'todowrite', WebFetch: 'webfetch', WebSearch: 'websearch',
};
const GEMINI_TOOLS = {
  Bash: 'run_shell_command', Read: 'read_file', Write: 'write_file', Edit: 'replace', Glob: 'glob', Grep: 'grep_search',
  WebFetch: 'web_fetch', WebSearch: 'google_web_search', AskUserQuestion: 'ask_user', TodoWrite: 'write_todos',
};
const CODEX_TOOLS = {
  Bash: 'shell', Read: 'read', Write: 'write', Edit: 'edit', Glob: 'glob', Grep: 'grep',
  WebFetch: 'web_fetch', WebSearch: 'web_search',
};

// OpenCode allows every tool an agent does not deny, so a Claude allow list has to switch the rest of these off
const OPENCODE_GATED_TOOLS = ['read', 'write', 'edit', 'bash', 'glob', 'grep', 'webfetch', 'websearch', 'task'];

const isMcpTool = name => name.startsWith('mcp__');
const lookUp = (table, name) => table[name] || name.toLowerCase();

// OpenCode takes MCP tools under their own name. Gemini and Codex agents can't list them: null.
const opencodeToolName = name => isMcpTool(name) ? name : lookUp(OPENCODE_TOOLS, name);
const geminiToolName = name => isMcpTool(name) ? null : lookUp(GEMINI_TOOLS, name);
const codexToolName = name => isMcpTool(name) ? null : lookUp(CODEX_TOOLS, name);

// ── Body text ──

/** Applies [pattern, replacement] pairs in order. */
const swap = (text, pairs) => pairs.reduce((t, [from, to]) => t.replace(from, to), text);

/** Terminals print <sub> literally, so show it as *(text)*. */
const subTagsToItalics = text => swap(text, [[/<sub>(.*?)<\/sub>/g, '*($1)*']]);

// The three below turn Claude Code's tool names, paths and agent-spawning phrases into the runtime's own.

function applyOpencodeBodyReplacements(content) {
  return swap(content, [
    [/\bAskUserQuestion\b/g, 'question'],
    [/\bSlashCommand\b/g, 'skill'],
    [/\bSkill\b(?=\s+tool\b)/g, 'skill'],
    [/\bTodoWrite\b/g, 'todowrite'],
    [/\/gsp:/g, '/gsp-'], // legacy: source may still have /gsp: in older versions
    [/~\/\.claude\b/g, '~/.config/opencode'],
    [/subagent_type="general-purpose"/g, 'subagent_type="general"'],
    [/Spawn the (`gsp-[a-z-]+`) agent/g, 'Delegate to the $1 subagent'],
    [/spawn the (`gsp-[a-z-]+`) agent/g, 'delegate to the $1 subagent'],
    [/Re-spawn the agent/g, 'Re-delegate to the subagent'],
    [/re-spawn the agent/g, 're-delegate to the subagent'],
  ]);
}

function applyGeminiBodyReplacements(content) {
  return swap(content, [
    [/\bAskUserQuestion\b/g, 'ask_user'],
    [/\bSlashCommand\b/g, 'activate_skill'],
    [/\bSkill\b(?=\s+tool\b)/g, 'activate_skill'],
    [/\bTodoWrite\b/g, 'write_todos'],
    [/~\/\.claude\b/g, '~/.gemini'],
    [/Spawn the (`gsp-[a-z-]+`) agent/g, 'Invoke the $1 subagent'],
    [/spawn the (`gsp-[a-z-]+`) agent/g, 'invoke the $1 subagent'],
    [/Re-spawn the agent/g, 'Re-invoke the subagent'],
    [/re-spawn the agent/g, 're-invoke the subagent'],
  ]);
}

function applyCodexBodyReplacements(content) {
  return swap(content, [
    // Slash commands only: a /gsp- after a path segment (methodology/gsp-x.md, ../gsp-style) is a path, not a command
    [/(?<![\w.}~-])\/gsp:/g, '$gsp-'], // legacy: source may still have /gsp: in older versions
    [/(?<![\w.}~-])\/gsp-/g, '$gsp-'],
    [/~\/\.claude\b/g, '~/.codex'],
    [/\bAskUserQuestion\b/g, 'ask the user'],
    [/\bSlashCommand\b/g, 'skill'],
    [/\bSkill\b(?=\s+tool\b)/g, 'skill'],
    [/\bTodoWrite\b/g, 'todowrite'],
    // Codex multi-agent uses direct prompting to spawn agents
    [/Spawn the (`gsp-[a-z-]+`) agent/g, 'Spawn a worker agent for $1'],
    [/spawn the (`gsp-[a-z-]+`) agent/g, 'spawn a worker agent for $1'],
    [/Re-spawn the agent/g, 'Spawn another worker agent'],
    [/re-spawn the agent/g, 'spawn another worker agent'],
  ]);
}

const BODY_REPLACEMENTS = {
  claude: text => text,
  opencode: applyOpencodeBodyReplacements,
  gemini: applyGeminiBodyReplacements,
  codex: applyCodexBodyReplacements,
};

// ── Frontmatter ──

/**
 * Splits a file into { fields: [{ key, value, lines }], body }, or null without a closed frontmatter block.
 * A field owns the indented, list and blank lines below it, so dropping the field drops its whole block.
 */
function parseFrontmatter(text) {
  const block = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!block) return null;
  const fields = [];
  for (const line of block[1].split(/\r?\n/)) {
    const top = /^([A-Za-z][\w-]*):(.*)$/.exec(line);
    if (top) fields.push({ key: top[1], value: top[2].trim(), lines: [line] });
    else if (fields.length > 0) fields[fields.length - 1].lines.push(line);
  }
  return { fields, body: text.slice(block[0].length) };
}

const renderFrontmatter = (lines, body) => `---\n${lines.join('\n').trim()}\n---${body}`;

/** A tool field's entries, written either as "A, B" or as a YAML list. */
function toolEntries({ value, lines }) {
  const raw = value ? value.split(',') : lines.slice(1).map(l => (/^\s*- (.*)$/.exec(l) || [])[1] || '');
  return raw.map(t => t.trim()).filter(Boolean);
}

/**
 * Builds a runtime's agent frontmatter from Claude's: rules[key] returns the lines that replace a field
 * (none drops it), and a field without a rule is copied.
 */
const applyRules = (fields, rules) => fields.flatMap(f => Object.hasOwn(rules, f.key) ? rules[f.key](f) : f.lines);
const drop = () => [];

// Claude Code agent fields that neither OpenCode nor Gemini understands
const CLAUDE_ONLY_AGENT_FIELDS = Object.fromEntries(
  ['permissionMode', 'memory', 'background', 'isolation', 'hooks', 'skills', 'mcpServers'].map(key => [key, drop]));

// ── Agent conversion ──

// OpenCode wants colors as hex
const COLOR_HEX = {
  black: '#000000', white: '#FFFFFF', gray: '#808080', grey: '#808080',
  red: '#FF0000', green: '#00FF00', blue: '#0000FF', yellow: '#FFFF00',
  cyan: '#00FFFF', magenta: '#FF00FF', orange: '#FFA500', purple: '#800080', pink: '#FFC0CB',
};

/** Claude agent → OpenCode agent: tools become an on/off map, maxTurns becomes steps, the file name replaces name. */
function agentForOpencode(content) {
  const text = applyOpencodeBodyReplacements(content);
  const agent = parseFrontmatter(text);
  if (!agent) return text;

  const allowed = [], denied = [];
  const collect = list => field => { list.push(...toolEntries(field)); return []; };
  const lines = applyRules(agent.fields, {
    ...CLAUDE_ONLY_AGENT_FIELDS,
    name: drop,
    tools: collect(allowed),
    'allowed-tools': collect(allowed),
    disallowedTools: collect(denied),
    maxTurns: ({ value }) => [`steps: ${value}`],
    color: ({ value, lines: own }) => {
      const hex = COLOR_HEX[value.toLowerCase()];
      if (hex) return [`color: "${hex}"`];
      return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? own : [];
    },
  });
  lines.push('mode: subagent'); // without a mode OpenCode treats the agent as primary, which skills can't spawn

  if (allowed.length + denied.length > 0) {
    const map = new Map(allowed.filter(t => !denied.includes(t)).map(t => [opencodeToolName(t), true]));
    for (const tool of [...denied.map(opencodeToolName), ...(allowed.length > 0 ? OPENCODE_GATED_TOOLS : [])]) {
      if (!map.has(tool)) map.set(tool, false);
    }
    // OpenCode reads write and edit as one `edit` permission and the later entry wins: either one allowed allows both
    if (map.get('write') || map.get('edit')) map.set('write', true).set('edit', true);
    lines.push('tools:', ...[...map].map(([tool, on]) => `  ${tool}: ${on}`));
  }
  return renderFrontmatter(lines, agent.body);
}

/** Claude agent → Gemini agent: tools become a list of Gemini names (it has no deny list), maxTurns becomes max_turns. */
function agentForGemini(content) {
  const text = applyGeminiBodyReplacements(content);
  const agent = parseFrontmatter(text);
  if (!agent) return text;

  const allowed = [];
  const collect = field => { allowed.push(...toolEntries(field).map(geminiToolName).filter(Boolean)); return []; };
  const lines = applyRules(agent.fields, {
    ...CLAUDE_ONLY_AGENT_FIELDS,
    color: drop,
    disallowedTools: drop,
    tools: collect,
    'allowed-tools': collect,
    maxTurns: ({ value }) => [`max_turns: ${value}`],
  });
  if (allowed.length > 0) lines.push('tools:', ...allowed.map(t => `  - ${t}`));

  // Gemini fills in ${NAME} itself, so a shell variable in the text has to lose its braces
  const body = agent.body.replace(/\$\{(\w+)\}/g, (_, name) => `$${name}`);
  return renderFrontmatter(lines, subTagsToItalics(body));
}

const AGENT_CONVERTERS = { opencode: agentForOpencode, gemini: agentForGemini };

// ── Skill conversion ──

// SKILL.md fields only Claude Code reads
const CLAUDE_ONLY_SKILL_FIELDS = Object.fromEntries(
  ['allowed-tools', 'disable-model-invocation', 'user-invocable', 'argument-hint', 'color', 'context', 'agent', 'model', 'effort']
    .map(key => [key, drop]));

// One converter for the three runtimes: applyBody is the runtime's body replacements, finishBody a last pass over the body
function convertClaudeSkill(content, skillName, skillDir, applyBody, finishBody = b => b) {
  // None of these runtimes documents a SKILL_DIR variable — use the installed skill dir
  const text = applyBody(content).replace(/\$\{CLAUDE_SKILL_DIR\}/g, () => skillDir);
  const skill = parseFrontmatter(text);
  if (!skill) return `---\nname: ${skillName}\ndescription: GSP skill\n---\n${text}`;

  // name must match the directory
  const lines = applyRules(skill.fields, { ...CLAUDE_ONLY_SKILL_FIELDS, name: () => [`name: ${skillName}`] });
  const has = key => skill.fields.some(f => f.key === key);
  if (!has('name')) lines.unshift(`name: ${skillName}`);
  if (!has('description')) lines.splice(1, 0, 'description: GSP skill');
  return renderFrontmatter(lines, finishBody(skill.body));
}

function convertClaudeSkillToOpencode(content, skillName, skillDir) {
  return convertClaudeSkill(content, skillName, skillDir, applyOpencodeBodyReplacements);
}

function convertClaudeSkillToGemini(content, skillName, skillDir) {
  return convertClaudeSkill(content, skillName, skillDir, applyGeminiBodyReplacements, subTagsToItalics);
}

function convertClaudeSkillToCodex(content, skillName, skillDir) {
  return convertClaudeSkill(content, skillName, skillDir, applyCodexBodyReplacements);
}

// ── File copy helpers ──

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
// convert: the runtime's skill converter. applyBody: its body replacements, for the sibling .md files.
// localDir: what ./.claude/ becomes (Codex leaves it).
// bundleDir: what ${CLAUDE_SKILL_DIR}/../../ becomes when skills live outside the runtime dir (Codex: .agents/skills vs .codex).
function copyConvertedSkills(srcDir, destDir, pathPrefix, isGlobal, convert, applyBody, localDir, bundleDir) {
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

    const skillDir = installedSkillDir(skillDest, isGlobal);
    const paths = (content) => {
      content = content.replaceAll('~/.claude/', () => pathPrefix);
      if (localDir) content = content.replace(/\.\/\.claude\//g, localDir);
      if (bundleDir) content = content.replace(/\$\{CLAUDE_SKILL_DIR\}\/\.\.\/\.\.\//g, () => bundleDir);
      return content;
    };
    writeOut(path.join(skillDest, 'SKILL.md'), convert(paths(fs.readFileSync(skillMd, 'utf8')), dir.name, skillDir));
    // Sibling .md files are read by the same model: same rewrites as the SKILL.md body
    copySiblingFiles(path.join(srcDir, dir.name), skillDest,
      content => applyBody(paths(content)).replace(/\$\{CLAUDE_SKILL_DIR\}/g, () => skillDir));
    count++;
  }

  return count;
}

function copyOpencodeSkills(srcDir, destDir, pathPrefix, isGlobal = true) {
  return copyConvertedSkills(srcDir, destDir, pathPrefix, isGlobal, convertClaudeSkillToOpencode, applyOpencodeBodyReplacements, './.opencode/');
}

/**
 * Copy skills/ source to Codex skill structure.
 * skills/gsp-<name>/SKILL.md → .agents/skills/gsp-<name>/SKILL.md
 *
 * Codex expects: .agents/skills/<name>/SKILL.md with YAML frontmatter (name + description).
 */
function copyCodexSkillsFromSource(srcDir, destDir, pathPrefix, isGlobal = true) {
  // pathPrefix is the Codex config dir (templates/, VERSION); without the leading ./ like the skill dir in a local install
  return copyConvertedSkills(srcDir, destDir, pathPrefix, isGlobal, convertClaudeSkillToCodex, applyCodexBodyReplacements, null, pathPrefix.replace(/^\.\//, ''));
}

/**
 * Copy skills/ source to Gemini skill structure.
 * skills/gsp-<name>/SKILL.md → .gemini/skills/gsp-<name>/SKILL.md
 *
 * Gemini expects: .gemini/skills/<name>/SKILL.md with YAML frontmatter (name + description).
 */
function copyGeminiSkills(srcDir, destDir, pathPrefix, isGlobal = true) {
  return copyConvertedSkills(srcDir, destDir, pathPrefix, isGlobal, convertClaudeSkillToGemini, c => subTagsToItalics(applyGeminiBodyReplacements(c)), './.gemini/');
}

/**
 * Copy agents from source to dest, converted for the runtime. Returns the number copied.
 */
// gspOnly: the main agents dir also holds non-agent docs (CLAUDE.md), so only gsp-*.md ship from it
function copyAgents(srcDir, destDir, pathPrefix, runtime, gspOnly = false) {
  mkdirp(destDir);
  const convert = AGENT_CONVERTERS[runtime] || (text => text);
  const isAgent = e => e.isFile() && e.name.endsWith('.md') && (!gspOnly || e.name.startsWith('gsp-'));

  let count = 0;
  for (const { name } of fs.readdirSync(srcDir, { withFileTypes: true }).filter(isAgent)) {
    const text = fs.readFileSync(path.join(srcDir, name), 'utf8').replaceAll('~/.claude/', () => pathPrefix);
    if (writeOut(path.join(destDir, name), convert(text))) count++;
  }
  return count;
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
// rewrite: non-Claude runtimes convert .md bodies the way they convert SKILL.md (Claude copies them as they are)
function copySiblingFiles(srcDir, destDir, rewrite = null) {
  copyTree(srcDir, destDir, rewrite, name => name !== 'SKILL.md');
}

/** Copies a directory. rewrite, when given, is applied to the text of every .md file. */
function copyTree(srcDir, destDir, rewrite = null, include = () => true) {
  mkdirp(destDir);
  for (const item of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (!include(item.name)) continue;
    const [from, to] = [srcDir, destDir].map(d => path.join(d, item.name));
    if (item.isDirectory()) copyTree(from, to, rewrite, include);
    else if (rewrite && item.name.endsWith('.md')) writeOut(to, rewrite(fs.readFileSync(from, 'utf8')));
    else copyOut(from, to);
  }
}

/**
 * Copy Claude Code skills (global install — no body conversion, only path replacement).
 */
function copyClaudeSkills(srcDir, destDir, pathPrefix) {
  mkdirp(destDir);
  const names = fs.readdirSync(srcDir).filter(name => fs.existsSync(path.join(srcDir, name, 'SKILL.md')));
  for (const name of names) {
    const [from, to] = [path.join(srcDir, name), path.join(destDir, name)];
    mkdirp(to);
    writeOut(path.join(to, 'SKILL.md'), fs.readFileSync(path.join(from, 'SKILL.md'), 'utf8').replaceAll('~/.claude/', () => pathPrefix));
    copySiblingFiles(from, to);
  }
  return names.length;
}

/** Copy templates/, with Claude Code's paths and wording turned into the runtime's. */
function copyTemplates(srcDir, destDir, pathPrefix, runtime) {
  copyTree(srcDir, destDir, text => BODY_REPLACEMENTS[runtime](
    text.replaceAll('~/.claude/', () => pathPrefix).replaceAll('./.claude/', `./${RUNTIMES[runtime].dir}/`)));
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
 * Claude Code local install inside the GSP source repo: link agents/, skills/ and templates/ instead of copying them.
 * Returns the parts that failed, or null when this is not the source repo and the caller should copy.
 */
function installLocalSymlinks(targetDir, gspRoot) {
  const cwd = process.cwd();
  if (!isGspSourceRepo(cwd)) return null;
  const failed = [];

  // Per file and per skill, never the whole folder: agents/ and skills/ are shared with other tools
  const linkAll = (srcDir, destName, wanted) => {
    const dest = path.join(targetDir, destName);
    mkdirp(dest);
    const names = fs.existsSync(srcDir) ? fs.readdirSync(srcDir, { withFileTypes: true }).filter(wanted).map(e => e.name) : [];
    // Relative to the project, so the links survive moving the checkout
    for (const name of names) forceSymlink(path.join('..', '..', path.relative(cwd, path.join(srcDir, name))), path.join(dest, name));
    return names.length;
  };
  const report = (what, count, extra, extraLabel) => {
    if (count === 0) failed.push(what);
    else say.ok(`Symlinked ${count} ${what}${extra > 0 ? ` + ${extra} ${extraLabel}` : ''}`);
  };

  const agentsSrc = path.join(gspRoot, 'agents');
  report('agents',
    linkAll(agentsSrc, 'agents', e => e.name.startsWith('gsp-') && e.name.endsWith('.md')),
    linkAll(path.join(agentsSrc, 'custom'), 'agents', e => e.name.endsWith('.md')), 'custom');
  report('skills',
    linkAll(path.join(gspRoot, 'skills'), 'skills', e => e.isDirectory()),
    linkAll(path.join(cwd, 'dev', 'skills'), 'skills', e => e.isDirectory()), 'dev'); // dev/ is not in the npm package

  if (fs.existsSync(path.join(gspRoot, 'templates'))) {
    forceSymlink(path.join('..', 'gsp', 'templates'), path.join(targetDir, 'templates'));
    say.ok('Symlinked templates/');
  }
  return failed;
}

/** Copy agents, skills and templates into the runtime's folders. Returns the parts that failed. */
function installCopies(runtime, targetDir, gspRoot, pathPrefix, isGlobal) {
  const failed = [];
  const hasFiles = dir => fs.existsSync(dir) && fs.readdirSync(dir).length > 0;

  const copySkills = {
    claude: copyClaudeSkills, opencode: copyOpencodeSkills, gemini: copyGeminiSkills, codex: copyCodexSkillsFromSource,
  }[runtime];
  // Codex discovers skills at .agents/skills/, NOT .codex/skills/
  const skillsDest = runtime === 'codex' ? getCodexSkillsDir(isGlobal) : path.join(targetDir, 'skills');
  const skills = copySkills(path.join(gspRoot, 'skills'), skillsDest, pathPrefix, isGlobal);
  if (skills > 0) say.ok(`Installed ${skills} skills to ${runtime === 'codex' ? '.agents/skills/' : 'skills/'}`);
  else failed.push('skills');

  // Codex agents are TOML config sections, not .md files, so it gets none
  const agentsSrc = path.join(gspRoot, 'agents');
  if (runtime !== 'codex' && fs.existsSync(agentsSrc)) {
    const agentsDest = path.join(targetDir, 'agents');
    const own = copyAgents(agentsSrc, agentsDest, pathPrefix, runtime, true);
    const customSrc = path.join(agentsSrc, 'custom');
    const custom = fs.existsSync(customSrc) ? copyAgents(customSrc, agentsDest, pathPrefix, runtime) : 0;
    if (hasFiles(agentsDest)) say.ok(`Installed ${own} agents${custom > 0 ? ` + ${custom} custom` : ''}`);
    else failed.push('agents');
  }

  const templatesSrc = path.join(gspRoot, 'templates');
  if (fs.existsSync(templatesSrc)) {
    const templatesDest = path.join(targetDir, 'templates');
    copyTemplates(templatesSrc, templatesDest, pathPrefix, runtime);
    if (hasFiles(templatesDest)) say.ok('Installed templates/');
    else failed.push('templates');
  }
  return failed;
}

// ── Install ──

const displayDir = (targetDir, isGlobal) => isGlobal ? tilde(targetDir) : targetDir.replace(process.cwd(), '.');

function install(isGlobal, runtime) {
  const { label, dir } = RUNTIMES[runtime];
  const root = path.join(__dirname, '..');
  const gspRoot = path.join(root, 'gsp');
  if (!fs.existsSync(gspRoot)) {
    throw new Error(`GSP content not found at ${gspRoot}. Reinstall the package or run from the get-shit-pretty repo root.`);
  }

  if (!isGlobal && isGlobalTarget(runtime)) {
    isGlobal = true;
    say.warn(`./${dir} here is the global ${label} config dir: installing globally`);
  }
  const targetDir = getTargetDir(runtime, isGlobal);
  const slashed = targetDir.replace(/\\/g, '/');
  console.log(`\n  ${c.secondary}installing for${reset} ${c.primary}${label}${reset} ${c.secondary}to${reset} ${c.primary}${displayDir(targetDir, isGlobal)}${reset}\n`);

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
    writeManifest(targetDir, manifest);
  };

  const linked = !isGlobal && runtime === 'claude' ? installLocalSymlinks(targetDir, gspRoot) : null;
  const failed = linked || installCopies(runtime, targetDir, gspRoot, isGlobal ? `${slashed}/` : `./${dir}/`, isGlobal);

  writeOut(path.join(targetDir, 'VERSION'), pkg.version);
  say.ok(`Wrote VERSION (${pkg.version})`);

  if (runtime === 'claude') { // the only runtime with a statusline GSP can fill
    mkdirp(path.join(targetDir, 'hooks'));
    copyOut(path.join(root, 'scripts', STATUSLINE_FILE), path.join(targetDir, 'hooks', STATUSLINE_FILE));
    say.ok('Installed GSP statusline');
  }

  saveManifest(); // before any failure exit, so the next run can still clean up what landed
  if (failed.length > 0) throw new Error(`GSP was only partly installed for ${label}. Missing: ${failed.join(', ')}`);

  if (linked) console.log(`  ${dim}(symlinked — edits to gsp/agents/ and gsp/skills/ are reflected immediately)${reset}`);
  if (runtime === 'claude') warnDuplicateInstall(isGlobal);

  const script = `hooks/${STATUSLINE_FILE}`;
  return { runtime, targetDir, settings, manifest, statuslineCommand: isGlobal ? `node "${slashed}/${script}"` : `node ${dir}/${script}` };
}

/** Claude Code loads global and project skills together, so a GSP in the other place shows up twice. */
function warnDuplicateInstall(isGlobal) {
  if (isGlobalTarget('claude')) return; // same dir: the "other" install is the one just made
  const otherDir = path.join(isGlobal ? path.join(process.cwd(), '.claude') : getGlobalDir('claude'), 'skills');
  const count = fs.existsSync(otherDir) ? fs.readdirSync(otherDir).filter(name => name.startsWith('gsp-')).length : 0;
  if (count === 0) return;
  say.warn(`Found ${count} GSP skills in ${tilde(otherDir)} — may cause duplicates`);
  console.log(`    ${dim}To remove: node bin/install.js --claude ${isGlobal ? '--local' : '--global'} --uninstall${reset}`);
}

// ── Uninstall ──

function uninstall(isGlobal, runtime) {
  isGlobal = isGlobal || isGlobalTarget(runtime);
  const { label } = RUNTIMES[runtime];
  const targetDir = getTargetDir(runtime, isGlobal);
  const where = displayDir(targetDir, isGlobal);
  console.log(`  ${c.secondary}removing GSP from${reset} ${c.primary}${label}${reset} ${c.secondary}at${reset} ${c.primary}${where}${reset}\n`);

  if (!fs.existsSync(targetDir)) {
    say.warn(`${where} does not exist, so there is nothing to remove.\n`);
    return;
  }

  // Read both before deleting anything: a parse error must abort with nothing touched
  const settings = readRuntimeSettings(targetDir, runtime, true);
  const { manifest, removed, skipped } = removePreviousInstall(targetDir, runtime, isGlobal);
  if (removed > 0) say.ok(`Removed ${removed} GSP files and dirs`);

  // Restore the statusLine GSP replaced, or drop GSP's if there was none
  const hadStatusline = isGspStatusline(settings.statusLine, targetDir);
  if (hadStatusline) {
    const mine = manifest && manifest.previousStatusLine;
    if (mine) settings.statusLine = mine;
    else delete settings.statusLine;
    writeSettings(path.join(targetDir, 'settings.json'), settings);
    say.ok(mine ? 'Restored your previous statusline' : 'Removed GSP statusline from settings');
  }

  // Skipped entries may still be GSP files: keep the manifest (the only record of them) and don't claim a clean uninstall
  if (skipped > 0) {
    console.log(`\n  ${c.warning}!${c.reset} GSP is only partly uninstalled from ${label}: ${skipped} manifest entries were skipped (listed above).\n    ${MANIFEST_FILE} was kept. Remove those paths yourself if they are GSP's, then delete it.\n`);
    process.exitCode = 1;
    return;
  }

  // Last: if restoring settings failed above, the manifest stays so a re-run can finish the job
  try { fs.unlinkSync(path.join(targetDir, MANIFEST_FILE)); } catch {}

  if (removed === 0 && !hadStatusline) say.warn('Found no GSP files there.');
  console.log(`\n  ${c.success}done.${c.reset} ${c.secondary}GSP has been uninstalled from ${label}.${c.reset}\n  ${c.secondary}Your other files and settings have been preserved.${c.reset}\n`);
}

// ── Prompts ──

/**
 * Asks one numbered question and resolves to the index of the answer. Enter, or anything not on the list, takes the first.
 * Closing the input (Ctrl-C, Ctrl-D) resolves to onClose, or cancels the install when there is none.
 */
function choose(title, options, onClose = null) {
  console.log(`  ${title}\n`);
  options.forEach((option, i) => console.log(`  ${cyan}${i + 1}${reset}) ${option}`));
  console.log('');
  return new Promise(resolve => {
    const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
    let picked = null;
    prompt.once('close', () => {
      if (picked === null && onClose === null) {
        console.log(`\n  ${yellow}Cancelled, nothing was installed.${reset}\n`);
        process.exit(0);
      }
      resolve(picked === null ? onClose : picked);
    });
    prompt.question(`  Choice ${dim}[1]${reset}: `, reply => {
      const n = Number(reply.trim());
      picked = Number.isInteger(n) && n >= 1 && n <= options.length ? n - 1 : 0;
      prompt.close();
    });
  });
}

async function chooseRuntimes() {
  const width = Math.max(...RUNTIME_NAMES.map(r => RUNTIMES[r].label.length));
  const options = RUNTIME_NAMES.map(r => `${RUNTIMES[r].label.padEnd(width)} ${dim}(${tilde(getGlobalDir(r))})${reset}`);
  const pick = await choose(`${yellow}Which tool do you want GSP in?${reset}`, [...options, 'All of them']);
  return pick < RUNTIME_NAMES.length ? [RUNTIME_NAMES[pick]] : RUNTIME_NAMES;
}

/** Resolves to true for a global install. */
async function chooseGlobal(runtimes) {
  const list = dirs => `${dim}(${dirs.join(', ')})${reset}`;
  const pick = await choose(`${yellow}Install it where?${reset}`, [
    `Global ${list(runtimes.map(r => tilde(getGlobalDir(r, cli.configDir))))} for every project`,
    `Local  ${list(runtimes.map(r => `./${RUNTIMES[r].dir}`))} for this project only`,
  ]);
  return pick === 0;
}

// ── Statusline ──

/** Whether to put GSP's statusline in settings.json. Someone else's is replaced only if the user says so. */
async function wantsStatusline(settings, targetDir, isInteractive) {
  // GSP's own statusLine from an earlier install is refreshed, not treated as the user's
  if (settings.statusLine == null || isGspStatusline(settings.statusLine, targetDir) || cli.forceStatusline) return true;

  if (!isInteractive) {
    say.warn('Skipping statusline (already configured)');
    console.log(`    Use ${cyan}--force-statusline${reset} to replace it (uninstall restores it)\n`);
    return false;
  }

  console.log('');
  say.warn('Existing statusline detected\n');
  console.log(`  ${dim}${settings.statusLine.command || settings.statusLine.url || '(custom)'}${reset}

  GSP's shows the model, the design phase with its prettiness meter, and how full the context window is.
  It would replace yours in every project this install covers. Uninstalling GSP puts yours back.
`);
  return await choose(`${yellow}Which one do you want?${reset}`, ['Keep mine', "Use GSP's"], 0) === 1;
}

function configureStatusline({ targetDir, settings, manifest, statuslineCommand }) {
  // Remember the user's own statusLine so uninstall can restore it (a re-install keeps the first one saved)
  if (settings.statusLine != null && !isGspStatusline(settings.statusLine, targetDir)) {
    manifest.previousStatusLine = settings.statusLine;
    writeManifest(targetDir, manifest);
  }
  const before = JSON.stringify(settings.statusLine);
  settings.statusLine = { type: 'command', command: statuslineCommand };
  // Written only when the statusLine changed: an untouched settings.json is never rewritten or backed up
  if (JSON.stringify(settings.statusLine) !== before) writeSettings(path.join(targetDir, 'settings.json'), settings);
  say.ok('Configured statusline');
}

function showOnboarding(runtime) {
  const sigil = runtime === 'codex' ? '$' : '/';
  console.log(`
  ${c.secondary}Design engineering for AI coding tools.${c.reset}
  ${c.secondary}Brand strategy, visual identity, design systems, UI — built by agents.${c.reset}

  ${c.bold}Get started:${c.reset}
    ${c.accent}${sigil}gsp-start${c.reset}     ${c.secondary}start here — brand, project, or both${c.reset}
    ${c.accent}${sigil}gsp-help${c.reset}      ${c.secondary}all skills${c.reset}
`);
}

// Fail before touching any runtime if a settings file or manifest can't be read
function preflight(runtimes, isGlobal, uninstalling = false) {
  try {
    if (isGlobal && cli.configDir && runtimes.length > 1) throw new Error(CONFIG_DIR_ONE_RUNTIME);
    for (const runtime of runtimes) {
      const targetDir = getTargetDir(runtime, isGlobal);
      // Hook commands and rewritten skill paths embed these dirs in shell strings
      for (const dir of runtime === 'codex' ? [targetDir, getCodexSkillsDir(isGlobal)] : [targetDir]) {
        if (/['"$`\n\r]/.test(dir)) throw new Error(`Install path contains a quote, $, backtick or newline, which GSP can't put in shell commands safely: ${JSON.stringify(dir)}`);
      }
      readRuntimeSettings(targetDir, runtime, uninstalling);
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
    fs.existsSync(path.join(isGlobal ? getGlobalDir(r) : path.join(process.cwd(), RUNTIMES[r].dir), f)));
  const hits = RUNTIME_OVERLAPS.filter(([a, b]) => (runtimes.includes(a) || runtimes.includes(b)) && present(a) && present(b));
  if (hits.length === 0) return;
  console.log(`\n  ${c.warning}!${c.reset} GSP is installed for runtimes that read each other's skills, so some skills will load twice or in another runtime's format:`);
  for (const [, , msg] of hits) console.log(`    ${c.dim}- ${msg}${c.reset}`);
}

async function installAll(runtimes, isGlobal, isInteractive) {
  preflight(runtimes, isGlobal);
  warnRuntimeOverlap(runtimes, isGlobal);

  const installed = runtimes.map(runtime => {
    try { return install(isGlobal, runtime); } catch (e) {
      // a copy threw (ENOSPC, EACCES): without a manifest the next run would take the half-written files for the user's
      if (created) try { saveManifest(); } catch {}
      throw e;
    }
  });

  const claude = installed.find(i => i.runtime === 'claude');
  if (claude && await wantsStatusline(claude.settings, claude.targetDir, isInteractive)) configureStatusline(claude);
  if (!cli.quiet) showOnboarding(runtimes[0]);
}

// ── Main ──

/** What is wrong with the options as a whole, or null. */
function cliProblem() {
  if (cli.problem) return cli.problem;
  if (cli.help) return null;
  if (cli.global && cli.local) return 'Pick one of --global and --local';
  if (cli.configDir && cli.local) return '--config-dir is a global install, so it does not go with --local';
  if (cli.configDir && cli.runtimes.length > 1) return CONFIG_DIR_ONE_RUNTIME;
  if (cli.uninstall && !cli.global && !cli.local) return '--uninstall needs --global or --local, to know which install to remove';
  return null;
}

async function main() {
  console.log(banner);
  const problem = cliProblem();
  if (problem) {
    console.error(`  ${yellow}${problem}${reset}\n`);
    process.exitCode = 1;
    return;
  }
  if (cli.help) { console.log(HELP); return; }

  const scoped = Boolean(cli.global || cli.local);
  let runtimes = cli.runtimes.length > 0 ? cli.runtimes : ['claude'];
  let isGlobal = Boolean(cli.global);

  if (cli.uninstall) {
    preflight(runtimes, isGlobal, true);
    for (const runtime of runtimes) uninstall(isGlobal, runtime);
    return;
  }

  const ask = !scoped && Boolean(process.stdin.isTTY);
  if (ask) {
    if (cli.runtimes.length === 0) runtimes = await chooseRuntimes();
    isGlobal = await chooseGlobal(runtimes);
  } else if (!scoped) {
    const labels = runtimes.map(r => RUNTIMES[r].label).join(', ');
    console.log(`  ${yellow}Non-interactive terminal detected: installing for ${labels} in this project${reset}\n`);
  }
  await installAll(runtimes, isGlobal, ask);
}

// Any failure mid install/uninstall ends with a clean message and exit 1
if (require.main === module) main().catch(fatal);

// ── Exports for testing ──

module.exports = {
  opencodeToolName, geminiToolName, codexToolName, OPENCODE_TOOLS, GEMINI_TOOLS, CODEX_TOOLS, COLOR_HEX,
  subTagsToItalics, applyOpencodeBodyReplacements, applyGeminiBodyReplacements, applyCodexBodyReplacements,
  agentForOpencode, agentForGemini,
  convertClaudeSkill, convertClaudeSkillToOpencode, convertClaudeSkillToGemini, convertClaudeSkillToCodex,
  copyOpencodeSkills, copyGeminiSkills, copyCodexSkillsFromSource, copyClaudeSkills, copyAgents, copyTemplates,
  cleanStaleGspDirs, readSettings, writeSettings,
};
