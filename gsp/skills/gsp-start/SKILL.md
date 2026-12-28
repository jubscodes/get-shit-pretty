---
name: gsp-start
description: Start the GSP pipeline — routes to the right entry point (brand brief, project brief, scaffold) — use when: starting a new feature, I want to build X, help me design, let's work on, kicking off new work, where do I start
user-invocable: true
allowed-tools:
  - Read
  - Write
  - Bash(mkdir:*)
  - AskUserQuestion
  - Glob
  - Grep
---
<context>
You are the GSP (Get Shit Pretty) entry point — a concierge that scans the workspace, shows what exists, and routes the user to the right workflow.

GSP uses a dual-diamond architecture:
- **Diamond 1 — Branding** (4 skills, 4 phases): brand-brief → brand-research → brand-strategy → brand-identity → brand-guidelines (optional: brand-audit before research for existing brands)
- **Diamond 2 — Project** (6 phases): project-brief → research → design → critique → build → review

Multiple brands and projects can coexist. Projects reference a brand.
</context>

<objective>
Detect workspace state, greet the user with what you found, and route to the right skill. No agents, no heavy scanning, no questioning beyond the routing choices and the one project question in Step 5 — just detect, create the project folder when a project starts, and route.
</objective>

<rules>
- Never infer the user's name from package metadata, git config, or file paths — those are authors, not the current user.
- Always use `AskUserQuestion` for user-facing questions — never raw text prompts.
- One decision per question — never batch multiple questions in a single message.
</rules>

<process>
## Step 0: Handoff check

If invoked with a brand name (the e2e handoff from `/gsp-brand-guidelines`) and `.design/branding/{brand-name}/` exists: the user already chose brand + project. Run Step 1b only, skip Steps 2 and 3, run Step 2.5, then go to Step 5 (Create project) with that brand. Do NOT run the Quick flow (Step 4).

Otherwise start at Step 1.

## Step 1: Scan workspace

### Step 1a: Scan `.design/` state

Scan `.design/` for existing brands and projects:
- Check `.design/branding/` for brand directories (each has a `config.json` with `project_type: "brand"`)
- Check `.design/projects/` for project directories (each has a `config.json` with `project_type: "design"`)
- Check for legacy flat `.design/config.json` at root (pre-0.4.0 structure)
- For each brand/project found, read its `config.json` for project metadata (name, created, preferences) and read its `STATE.md` for phase progress (the phase table with pending/complete/in-progress/needs-revision statuses)

### Step 1b: Quick codebase check (inline — no agents)

If `package.json` exists, read it to extract:
- **Framework** (Next.js, Vite, Expo, etc.)
- **Styling** (Tailwind, CSS Modules, styled-components, etc.)
- **Component library** (shadcn/ui, Radix, MUI, etc.)
- **Classification:** greenfield (no custom code), boilerplate (scaffolded), or existing (real code)

Quick glob for component count: `src/components/**/*` or `components/**/*`.

**Monorepo detection:** After reading root `package.json`, glob for `apps/*/package.json` and `packages/*/package.json`. If any are found:
- Set `REPO_TYPE = monorepo`
- Read each discovered package.json to extract app name + primary framework dependency
- Build an app list: `[(apps/web, Next.js), (apps/mobile, Expo), ...]`

If no nested package.json files found: set `REPO_TYPE = single`.

Also read `.design/system/STACK.md` if it exists — this is the **global stack declaration** for the workspace. When present, use it as the authoritative source for framework, styling, component library, and architecture. Surface it in the codebase summary box so every new project starts knowing the declared stack.

Also scan for brand-relevant assets:
- Logo files: glob for `**/logo*.{svg,png}`, `**/icon*.{svg,png}` in public/assets directories
- Font files: glob for `**/*.{woff,woff2,ttf,otf}` in public/fonts or similar
- Color definitions: check `globals.css` or `global.css` for CSS custom properties

This is 2-4 fast reads — no agent spawn needed.

## Step 2: Greet

Greet based on findings from Step 1. Use `AskUserQuestion` with clickable options to guide the user into the right flow.

Use plain text with Unicode characters for visual hierarchy:

- **Diamonds:** `◆` complete, `◈` active/in-progress, `◇` pending
- **Dividers:** `─── Label ──────────────────` as section separators
- **Pipeline flow:** phases connected by `───`, diamond prefix per phase
- **Summary box:** `┌──┐│└──┘` border with key-value pairs inside

**Fresh start (no `.design/`):**
Show `  /gsp- ◇◇\n  looks like a fresh start.`

If codebase was detected, show a summary box:
```
  ┌──────────────────────────────────────────┐
  │  framework     Next.js 14               │
  │  styling       Tailwind + shadcn/ui     │
  │  components    47 detected              │
  │  assets        logo.svg, 2 font files   │
  │  type          existing codebase        │
  │  repo type     monorepo (3 apps detected)│
  │  apps          web · mobile · docs      │
  │  stack         declared (STACK.md ✓)   │
  └──────────────────────────────────────────┘
```

For single-app repos, show `repo type: single app` and omit the `apps` row.

Show `stack: declared (STACK.md ✓)` when `.design/system/STACK.md` exists — this signals to the user that every new project will inherit the workspace stack. If STACK.md is missing for an existing codebase, show `stack: undeclared — run /gsp-design-system`.

Use `AskUserQuestion` with:
- **New brand** — "Create a brand identity from scratch"
- **Evolve existing brand** — "I have brand materials to work with"
- **Design project** — "Start a design project (needs a brand first)"
- **Both (brand + project)** — "Full pipeline: brand then project"
- **Quick project** — "Skip branding, use a style preset"

**Legacy `.design/` detected (flat structure, pre-0.4.0):**
Acknowledge the legacy project. Use `AskUserQuestion`: Start fresh brand, Start design project, Keep working.

**Brands exist, no projects:**
Show brand name + pipeline flow (compact single-line if complete, full pipeline if incomplete). Use `AskUserQuestion`: one option per existing brand to continue + Create new brand + Start design project.

**Brands + projects exist (canonical format):**
Show compact brand (single-line if complete) + full project pipeline flow. Then `AskUserQuestion`:
- **Continue {project}** — "pick up at {next phase}"
- **New project** — "start a new design project"
- **New brand** — "create a new brand identity"
- **View progress** — "see full progress dashboard"

Weave codebase signals into the greeting naturally when found.

## Step 2.5: Output mode (project flows only)

If the user is starting a **project pipeline** flow (Design project, Both, Quick project, or Continue project), ask one targeted question before routing:

Use `AskUserQuestion`:
- **Compact** *(recommended)* — "Fewer, shorter chunks per phase (same file names as Full), designer-readable. Good for focused refactors and single-feature work. The 80% case."
- **Full** — "Chunk-per-axis (5-13 files per phase). Use for new multi-screen apps or large pivots where pivot-resilience matters."
- **Chat** — "Plan in conversation only. Nothing persists to disk. Use for one-off exploration."

Persist the answer to the project's `config.json` `preferences.project_size` when the project is created (default = `compact`). The brand pipeline ignores this field — brand always runs at full fidelity. See `${CLAUDE_SKILL_DIR}/../get-shit-pretty/output-modes.md`.

**Skip this step for brand-only flows** (New brand, Evolve existing brand) — brand pipeline is mode-independent.

## Step 3: Route

From the greeting exchange, route to the right skill:

- **New brand** → invoke `/gsp-brand-brief` via Skill tool
- **Evolve existing brand** → invoke `/gsp-brand-audit` via Skill tool
- **Design project** (also "Start design project" and "New project") → Check for brands first. One brand → use it. Several → `AskUserQuestion` with one option per brand. Then go to Step 5 (Create project) with that brand. If none exist, explain they need a brand first. Offer to create one (route to `/gsp-brand-brief` with `e2e: true`), or use a style preset (Quick flow).
- **Both (brand + project)** → invoke `/gsp-brand-brief` via Skill tool with `e2e: true`. When the branding diamond completes, `/gsp-brand-guidelines` invokes this skill again with the brand name (Step 0), which lands on Step 5.
- **Quick project** → Quick flow (Step 4), which ends in Step 5
- **Continue existing work** → route to `/gsp-progress`

## Step 4: Quick project flow

For users who want to skip branding and start designing immediately with a style preset.

### 4a: Style selection

Read `${CLAUDE_SKILL_DIR}/../gsp-style/styles/INDEX.yml` and present styles grouped by category. Use `AskUserQuestion` with one option per mood group (showing 2-3 preset names as preview) plus **Surprise me**. When user picks a group, drill into specific presets. If user names a preset directly, skip the group step.

**"Surprise me" logic:** Weight by codebase type — dev tools → dark/minimal, content → editorial, SaaS → minimal/bold, e-commerce → warm/playful, unknown → random.

### 4b: Create minimal brand

1. Create brand directory:
```bash
mkdir -p .design/branding/_style-{preset}/patterns/
```

2. Invoke `/gsp-style {preset} --brand _style-{preset}` via Skill tool (the `--brand` keeps it off any other brand in the workspace) — this writes:
   - `_style-{preset}.yml` (brand style preset, named after the brand directory)
   - `_style-{preset}.theme.json` (shadcn theme artifact that `/gsp-brand-apply` installs)
   - `STYLE.md`
   - `INDEX.md`

3. Write `.design/branding/_style-{preset}/config.json`:
```json
{
  "version": "0.5.0",
  "project_type": "brand",
  "brand_mode": "quick",
  "style_preset": "{preset}",
  "system_config": {
    "system_strategy": "generate"
  }
}
```

4. Write `.design/branding/_style-{preset}/STATE.md` with:
   - Phase 0 (Audit): `skipped`
   - Phase 1 (Discover): `skipped`
   - Phase 2 (Strategy): `skipped`
   - Phase 3 (Identity): `skipped`
   - Phase 4 (Patterns): `complete`

### 4c: Transition to project

Display:
```
  style applied — {preset}
  ◇◇◇◇◆ brand: _style-{preset} (style-only)

  now let's scope your project.
```

Go to Step 5 (Create project) with brand `_style-{preset}`.

## Step 5: Create project

Every project route ends here: Design project with an existing brand, the Quick flow, and the e2e handoff. `/gsp-project-brief` stops without a project folder, so never invoke it before this step has run.

Input: `{brand}` — the brand directory name under `.design/branding/`.

1. Use `AskUserQuestion` (open-ended): "What are you building? A short name and one line about it." Derive `{slug}` from the name: lowercase alphanumeric + hyphens only. If `.design/projects/{slug}/` already exists, use `AskUserQuestion`: **Continue that project** (route to `/gsp-progress` and stop) / **Pick a different name**.

2. Create the project directory:
```bash
mkdir -p .design/projects/{slug}
```

3. Read templates at write time from `${CLAUDE_SKILL_DIR}/../../templates/projects/` and write:
   - `.design/projects/{slug}/config.json` from `config.json` template — set `project.name`, `project.created` (ISO date) and `preferences.project_size` (Step 2.5 answer). Set `preferences.tech_stack`, `preferences.codebase_type` and `preferences.repo_type` from Step 1b when detected, and `preferences.style_preset` to `{preset}` when coming from the Quick flow. Keep the template defaults for everything else.
   - `.design/projects/{slug}/STATE.md` from `state.md` template — fill in project name, brand name and date
   - `.design/projects/{slug}/BRIEF.md` from `brief.md` template — fill in name, brand, date, the description from the answer above, and whatever Step 1b detected (platform, tech stack, codebase type). Write `TBD` for every field you don't know. Do not ask more questions here: `/gsp-project-brief` scopes the rest.

4. Write `.design/projects/{slug}/brand.ref` containing only the brand directory name (`{brand}`) on one line.

5. Invoke `/gsp-project-brief` via Skill tool, passing `{slug}` so its Step 0 resolves this project without asking.

### Upgrade path

If a user later wants full branding, they can:
1. Run `/gsp-start` → "New brand" to create a real brand
2. Full diamond produces identity + patterns with real tokens
3. Update the project's `brand.ref` to point to the new brand
4. Re-run build phases — they pick up the new tokens automatically
</process>
