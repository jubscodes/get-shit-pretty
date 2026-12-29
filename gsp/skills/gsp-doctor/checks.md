# Doctor check catalog

Detailed check definitions loaded on demand by `gsp-doctor/SKILL.md` Step 3. Each check below describes what it catches, how it runs, and the verdict thresholds. Run only the check sets applicable to the detected structure (B for brands, P for projects, I and S for installation health).

## Per-Brand Checks (4-phase)

**Check B1: Brand Structure**
Required: config.json, STATE.md, BRIEF.md
Required dirs: discover/, strategy/, identity/, patterns/
Quick-flow brands (`brand_mode: "quick"` in config.json, created by `/gsp-start` as `_style-{preset}`) only need config.json, STATE.md and patterns/.
Missing → FAIL

**Check B2: Brand Phase Ordering**
No phase complete if earlier phase is pending (discover < strategy < identity < patterns).
Exception: strategy can proceed without discover.

**Check B3: Brand Completeness**
If all 4 phases complete, check:
- `identity/INDEX.md` exists (chunk format)
- `identity/palettes.json` exists (WARN if missing)
- `patterns/INDEX.md` exists (chunk format)
- `patterns/*.yml` preset exists (WARN if missing)
- If monolith exists without INDEX.md → WARN: "Legacy monolith format"

**Check B4: Legacy Monolith Detection**
For each brand phase directory (discover, strategy, identity, patterns):
- If monolith exists but no INDEX.md → WARN: "Monolith files are no longer supported in GSP v0.6.0+. Re-run `/gsp-brand-{phase}` to generate chunk output."

## Per-Project Checks (6-phase)

**Check P1: Project Structure**

**What it catches:** Missing core files, incomplete setup.

Required: config.json, STATE.md, BRIEF.md, brand.ref
Required dirs: the directory of every phase that STATE.md marks `in-progress`, `complete` or `needs-revision` (brief/, research/, design/, critique/, build/, review/). A phase that is `pending` or `skipped` has no directory yet — that is not an issue. When config.json `preferences.project_size` is `chat`, only build/ is required: the other phases write no files in that mode.

Check each exists:
- All present → PASS
- Whole project missing → FAIL: suggest `/gsp-start`
- Project exists but a core file is missing → FAIL: name the file to restore (`/gsp-start` only creates new projects; `brand.ref` is one line with the brand directory name)

**Monorepo app_path check:**
- If `repo_type` is `monorepo` (in config.json) and `app_path` is empty → WARN: "Project has no `app_path` set. Run `/gsp-project-brief` to assign a target app."

**Design system check:**
- If `.design/system/` directory exists, verify at least `STACK.md` is present → PASS
- If `.design/system/` is missing and codebase is not greenfield → WARN: "Design system scan missing. Run `/gsp-design-system` to scan."
- If old project-scoped `codebase/INVENTORY.md` exists → WARN: "Legacy INVENTORY.md found. Run `/gsp-design-system` to migrate to workspace-level design system docs."

Legacy detection: if system/, screens/, specs/, plan/ dirs exist → WARN: "Legacy structure detected — project uses old phase layout"

**Check P2: Brand Reference**
Read brand.ref → check brand exists in `.design/branding/{name}/`
Check the brand's Patterns phase is `complete` in its STATE.md (phase 4 — quick-flow and older brands label it "System")
WARN if brand referenced but that phase is not complete

**Check P3: Phase Ordering**

**What it catches:** Phases completed out of order, skipped prerequisites.

Read STATE.md phase table. Check ordering rules:
brief < research < design < critique < build < review

1. No phase should be `complete` if an earlier required phase is still `pending` (not `skipped` or `complete`)
2. Valid skip scenarios (not violations):
   - design skipped when `design_scope` is `tokens`
   - research can proceed without brief
3. build complete but critique pending → WARN: "Build completed without critique. Run `/gsp-project-critique` to audit."
4. Any other out-of-order completion → FAIL with specifics

All phases in order (or validly skipped) → PASS

**Check P4: Stale Outputs**

**What it catches:** Output content that doesn't match current config expectations.

Only check phases that are `complete`. All paths relative to the project instance directory.

**When `system_strategy` is `extend`:**
- Check if brand's `patterns/` output contains "Component Audit" or "KEEP" or "RESTYLE" or "REFACTOR" or "REPLACE"
- If none found → WARN: "Strategy is `extend` but system output lacks component audit table. Re-run `/gsp-brand-guidelines`."

**When `implementation_target` is `shadcn`:**
- If brief phase is complete, check brief/ output for "shadcn" or an `install-manifest.md` with a `## Components` section
- If not found → WARN: "Target is `shadcn` but brief doesn't reference shadcn components."

**When `implementation_target` is `rn-reusables`:**
- If brief phase is complete, check brief/ output for "reusables" or "NativeWind"
- If not found → WARN: "Target is `rn-reusables` but brief doesn't reference RN Reusables."

**When `design_scope` is `tokens`:**
- design phase should be `skipped`, not `complete`
- If `complete` → WARN: "Scope is `tokens` but design phase ran as full. Outputs may be unnecessary."

No stale outputs detected → PASS

**Check P5: Config Drift**

**What it catches:** Config says one thing, outputs reflect another.

**Check `system_strategy` alignment:**
- Config says `extend` but brand system output contains "## Components" with 30+ component specs (no audit table) → WARN: "Config says `extend` but system looks like a full `generate`. Config may be out of sync."
- Config says `generate` but brand system output contains "Component Audit" → WARN: "Config says `generate` but system contains extend-style audit."

**Check `codebase_type` alignment:**
- Config says `existing` or `boilerplate` but no `.design/system/STACK.md` → WARN (already caught by P1, don't double-count)
- Config says `greenfield` but `.design/system/STACK.md` exists → INFO: "Config says `greenfield` but design system docs exist. Not an issue, but config may be stale."

**Check `design_scope` alignment:**
- Config says `tokens` but design/ has full screen designs → WARN: "Scope is `tokens` but design/ has full screen designs."
- Config says `partial` — check BRIEF.md for "Target screens" section. If missing → WARN: "Scope is `partial` but BRIEF.md doesn't specify target screens."

No drift detected → PASS

**Check P6: Missing Chunks**

**What it catches:** Chunk directories missing, INDEX.md references broken.

Skip this per-phase check when config.json `preferences.project_size` is `chat`, except for build: chat mode writes no planning chunks and no `{phase}/INDEX.md`, and re-running the phase would not create one.

For each completed project phase (brief, research, design, critique, build, review):
- Check for `{phase}/INDEX.md` — if missing → WARN: "Phase {phase} is complete but has no INDEX.md. Re-run `/gsp-{command}` to generate chunks."

**If exports/INDEX.md exists, check for broken references:**
- Read INDEX.md, extract all file paths from markdown links
- Check each referenced file exists

Broken INDEX.md references → WARN: list broken paths
INDEX.md has unpopulated BEGIN/END sections for completed phases → WARN: "INDEX.md has empty sections for completed phases."

No chunks expected yet (no phases complete) → PASS
All chunks present and references valid → PASS

Legacy path detection: if `screens/` exists instead of `design/` → WARN

**Check P7: Broken References**

**What it catches:** Cross-file references that point to non-existent content.

**design/ → brand system:**
If both exist, extract component names referenced in design chunks (look for patterns like "Uses: {ComponentName}" or component references). Check each exists in the brand's system output.

Components referenced in designs but not in system → WARN: "Design references components not defined in brand system: {list}. Re-run `/gsp-brand-guidelines` to add them, or update designs."

**critique/ → design/:**
If both exist, extract screen references from critique chunks. Check each referenced screen exists in design/.

Screens referenced in critique but not in designs → WARN: "Critique references screens not in design/: {list}."

No broken references → PASS

**Check P8: Review Status**

**What it catches:** Stuck review loops, unaddressed critical issues.

Read STATE.md review loop table:
- Count review iterations
- If > 3 iterations → WARN: "Review has looped {N} times. Consider addressing root causes or accepting current state."

If critique phase status is `needs-revision`:
- Check if any later phase (build, review) is `complete` → FAIL: "Build/Review completed while critique still needs revision."
- If design is `complete` → INFO: "Design was revised. Re-run `/gsp-project-critique`."

If critique/ contains chunks with "Critical" severity items:
- If critique phase status is `complete` (not `needs-revision`) → INFO: "Critique has critical items but phase is marked complete. Verify issues were addressed."

If the Review phase is `complete`, read the verdict in `review/acceptance-report.md`:
- Conditional Pass → WARN: "Review passed with open issues. Fix them from `review/issues.md`, then re-run `/gsp-project-review`."
- Fail → FAIL: "Review is marked complete but its verdict is Fail."

No review issues → PASS

**Check P9: Upgrade Detection**

**What it catches:** Project created with older GSP version, missing features now available.

**Config version check:**
- If `version` field exists in config.json, note it
- If version is older than current (0.5.0) → WARN: "Config version is {version}, current GSP is 0.5.0. Some features may not be active."
- If no `version` field → INFO: "Config has no version stamp. Project may predate versioned configs."

**Chunk format check:**
- If any phase is complete but has no INDEX.md and no chunk files, and `preferences.project_size` is not `chat` (chat mode writes none) → WARN: "Project may predate chunked exports. Consider re-running phases to get chunked output."

**palettes.json check:**
- If brand's identity phase is complete, check for `identity/palettes.json`
- If missing → INFO: "No tints.dev palettes found. Re-run `/gsp-brand-identity` to generate OKLCH color palettes."

No upgrade concerns → PASS

## Installation Health Checks

These run against the installed tree, using `SKILLS_DIR` and `BUNDLE_DIR` from SKILL.md Step 3.

**Check I1: Skills have `user-invocable: true`**
Claude Code only — the installer removes the field for OpenCode, Gemini and Codex, so on those runtimes report PASS (n/a) without reading anything.
Glob `{SKILLS_DIR}/gsp-*/SKILL.md`. For each skill except `gsp-phase-transition` (internal, `user-invocable: false` on purpose), check frontmatter for `user-invocable: true`.
- All present → PASS
- Missing → WARN: "Skills missing `user-invocable: true`: {list}. They won't appear in the slash-command menu. Re-run the installer or add the field manually."

**Check I2: Skill directories are complete (not just SKILL.md)**
For each `{SKILLS_DIR}/gsp-*/SKILL.md`, collect the file paths it references under the installed tree: in Claude Code they start with the `CLAUDE_SKILL_DIR` variable (e.g. `styles/INDEX.yml` after it); on other runtimes the installer has already written them out as real paths into `{SKILLS_DIR}` (project-relative for a local install). Skip any path that contains a `{placeholder}` or a glob. Verify the rest exist.
- All referenced files present → PASS
- Missing → FAIL: "Skill {name} references {path} but it's missing. Re-run the installer: `pnpm dlx get-shit-pretty` (or `bunx get-shit-pretty`)"

**Check I3: Bundle directory accessible**
Check that `{BUNDLE_DIR}/templates/` exists.
- Present → PASS
- Missing → FAIL: "Bundle directory {dir} missing. Re-run the installer: `pnpm dlx get-shit-pretty` (or `bunx get-shit-pretty`)"

**Check I4: VERSION file present**
Check `{BUNDLE_DIR}/VERSION` exists and contains a valid semver string.
- Present and valid → PASS (show version)
- Missing → WARN: "VERSION file missing. Re-run the installer."

**Check I5: No duplicate skills (global + local install)**
Claude Code only, and only when doctor is running from a project-local install (`SKILLS_DIR` is this project's `.claude/skills`). In every other case — another runtime, or a global install — report PASS (n/a) and do not list anything: a global install is supposed to have `gsp-*` skills in its global directory.
The global directory is `$CLAUDE_CONFIG_DIR` if set, otherwise `~/.claude`. If it is the same directory as this project's `.claude` → PASS (n/a).
- Run: `ls ~/.claude/skills/` (or the `$CLAUDE_CONFIG_DIR` path) and look for `gsp-*` entries
- Directory missing or no `gsp-*` entries → PASS
- Entries found → FAIL: "Found {N} GSP skills in {global dir}/skills/ as well as in this project — every skill shows up twice. Fix: uninstall the global copy with `pnpm dlx get-shit-pretty --claude --global --uninstall` (or `bunx get-shit-pretty --claude --global --uninstall`)"

## Stack Compliance Checks (shadcn targets)

Only run these checks when `.design/system/STACK.md` exists and at least one project has `implementation_target: shadcn`.

> **Monorepo note:** For monorepos, each project's S-checks run in its declared `app_path`. Read `config.json` → `preferences.app_path` before running commands. If `app_path` is empty, run in repo root.

**Check S1: Alias drift**

Read `config.json` → `preferences.app_path`. Set `APP_PATH` (default `.` if empty).

**Validate `app_path` before any shell use:** it must be a relative path matching `^[A-Za-z0-9._/-]+$` with no `..` segment, and not start with `-`. Otherwise stop and tell the user `app_path` is invalid. Single-quote it in every command. (In doctor: report the check as FAIL with that message and skip the S-checks.)

Run `npx shadcn@4.24.1 info --json --cwd '{APP_PATH}'` and extract `aliases.components`. Compare to `## Key Paths → Components` in STACK.md.

If mismatch → FAIL: "shadcn alias drift — STACK.md declares `{declared}` but live config has `{live}`. Imports will break. Fix by updating `components.json` or `STACK.md`."

**Check S2: Tailwind version drift**

Read `{APP_PATH}/node_modules/tailwindcss/package.json` → `version` (dependencies hoisted in a monorepo: the nearest `node_modules/tailwindcss/package.json` going up from `APP_PATH`). No shell needed. Compare major version to `## Tech Stack → Styling` in STACK.md.

If major version differs → FAIL: "Tailwind version drift — STACK.md declares `{declared}` but `{live}` is installed. Run `/gsp-scaffold` to realign or update STACK.md."

**Check S3: Icon library drift**

Read `components.json` → `iconLibrary`. Compare to icon library recorded in STACK.md (if present).

If mismatch → WARN: "Icon library drift — STACK.md declares `{declared}` but `components.json` says `{live}`. Agents may import from the wrong package."

**Check S4: Token presence in globals.css**

Find the global CSS file (from the S1 `npx shadcn@4.24.1 info --json` output → `tailwindCssFile`, or glob for `globals.css` inside `APP_PATH`). Check it contains `--background`, `--foreground`, `--primary` CSS custom properties.

If missing → WARN: "CSS custom properties not found in `{file}`. Token integration may be incomplete. Run `/gsp-project-build` foundations phase to regenerate."

**Check S5: Tailwind v4 source scoping (if Tailwind v4)**

If Tailwind v4 detected, check `globals.css` for `@import "tailwindcss"`. If present without `source(...)` modifier, and the repo contains non-source directories with Tailwind class names (like `.design/`) → WARN: "Tailwind v4 source not scoped. Add `source(\"../\")` to avoid scanning `.design/` spec files."

All S checks pass → single PASS line: "S1-S5. Stack compliance .......... PASS"
