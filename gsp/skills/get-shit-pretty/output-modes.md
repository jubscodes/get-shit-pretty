# Output modes policy

Single source of truth for **project-pipeline** output adaptation. Pipeline skills and agent methodologies cite this file instead of duplicating rules.

**Scope:** This policy applies to the **project pipeline only** — `gsp-project-brief`, `gsp-project-research`, `gsp-project-design`, `gsp-project-critique`, `gsp-project-build`, `gsp-project-review`. The **brand pipeline always runs at full fidelity** (brand outputs are reused across many projects; the brand is the foundation, not the variable).

**Read by:** project-pipeline skills, project-pipeline agent methodologies, `scripts/check-artifact-size.sh` (SubagentStop hook, GSP repo only).

---

## Three modes

| Mode | Persistence | When to use |
|---|---|---|
| `chat` | Phase result returned in conversation. Only `STATE.md` updated; no planning chunks land on disk (build still writes code and `build/BUILD-LOG.md`). | One-off questions, exploration, brainstorming a feature shape. User has not committed to building. |
| `compact` *(default)* | The same chunk file names as `full`, but only the ones a later phase reads, each shorter, with the other chunks folded in as H2 sections. | Focused refactors, single-component features, small new screens. The 80% case. |
| `full` | Today's chunk-per-axis structure (5–13 files per phase). | New multi-screen app, brand-defining work, large pivots, anything where pivot-resilience matters. |

**Default for new projects:** `compact`. Declared at `/gsp-start` and stored in `config.json` `preferences.project_size`.

---

## Per-phase output by mode

The chunk *vocabulary* is preserved across all modes — only the **file partitioning** changes. A designer reading any mode sees the same H2 headers (Personas, IA, Component Spec, Microcopy, Accessibility, Visual Design, UX Flows, Responsive, Micro-interactions).

**File names are a contract.** Later phases open prior-phase output by fixed name (the "Read by" lists below). No mode may rename a file or invent a new one: a mode only decides which of the standard chunks are written and how long they are. Every mode that writes files also writes `{phase}/INDEX.md`, listing only the files that exist — readers find the phase through it.

### Brief

| Mode | Files | Sections |
|---|---|---|
| `chat` | none (brief lives in conversation) | scope, target adaptations, install manifest, gap analysis, file references |
| `compact` | `scope.md`, `target-adaptations.md`, `install-manifest.md` (shadcn/rn-reusables only) + `INDEX.md` (≤300 lines total) | `scope.md` also carries gap analysis and file references as H2 sections (existing targets only) |
| `full` | 5 files: `scope.md`, `target-adaptations.md`, `install-manifest.md`, `gap-analysis.md`, `file-references.md` + `INDEX.md` | one file per concern |

**Read by:** research, design, critique, review → `brief/INDEX.md`, `scope.md`, `target-adaptations.md`. Build → `brief/target-adaptations.md`. `/gsp-scaffold` → `brief/install-manifest.md`.

### Research

| Mode | Files | Sections |
|---|---|---|
| `chat` | none | recommendations only, returned to chat |
| `compact` | `ux-patterns.md`, `reference-specs.md`, `recommendations.md` + `INDEX.md` (≤400 lines total) | `ux-patterns.md` also carries competitor UX, accessibility patterns and content strategy; `reference-specs.md` also carries technical research |
| `full` | 7 files: `ux-patterns.md`, `competitor-ux.md`, `technical-research.md`, `accessibility-patterns.md`, `content-strategy.md`, `reference-specs.md`, `recommendations.md` + `INDEX.md` | one per concern |

**Read by:** design → `research/INDEX.md`, `ux-patterns.md`, `recommendations.md`, `reference-specs.md`. Critique → `recommendations.md`. Build, review → `reference-specs.md`.

### Design

| Mode | Files | Sections |
|---|---|---|
| `chat` | none | high-level shape returned to chat |
| `compact` | `screen-{NN}-{name}.md` per screen (≤120 lines each) + `shared/information-architecture.md` + `INDEX.md` | screen chunks as in `full`, shorter; the one shared file carries personas, IA, navigation, micro-interactions, responsive and component plan as H2 sections |
| `full` | `screen-{NN}-{name}.md` × N + `shared/` folder (6 files) + `INDEX.md` | today's structure |

**Read by:** build → every `design/screen-{NN}-{name}.md` (it stops when there is none). Critique, review, `/gsp-accessibility --design` → `design/INDEX.md`, then the chunks it lists.

### Critique

| Mode | Files | Sections |
|---|---|---|
| `chat` | none on an approved verdict; on a revision verdict, `prioritized-fixes.md` (plus `accessibility-fixes.md` when there are accessibility fixes) | top-3 blockers + scores + verdict to chat |
| `compact` | `critique.md`, `prioritized-fixes.md`, `accessibility-audit.md`, `accessibility-fixes.md` + `INDEX.md` (≤400 lines total) | `critique.md` (scores stay) also carries strengths and alternative directions |
| `full` | 6 files: `critique.md`, `prioritized-fixes.md`, `alternative-directions.md`, `strengths.md`, `accessibility-audit.md`, `accessibility-fixes.md` + `INDEX.md` | today's structure |

**Read by:** the critique skill → `critique.md` (scores), `prioritized-fixes.md`, `accessibility-audit.md` (present = auditor already ran). Design revision → `prioritized-fixes.md`, `accessibility-fixes.md`. Build → `prioritized-fixes.md`. Review → `critique/INDEX.md`, both fixes files.

### Build

Build phase persists code, not planning. The log file names are the same in every mode — each build agent writes `build/logs/{phase}-{name}.md` (and its `build/status/*.json`), the build skill merges them into `build/BUILD-LOG.md` and writes `build/INDEX.md`. Mode affects only the **verbosity** of each log entry:

| Mode | Build logs |
|---|---|
| `chat` | files created/modified only, one line each |
| `compact` | files created/modified + component map, as tables; no narrative |
| `full` | full per-execution log (today's behavior) |

**Read by:** review, `/gsp-accessibility --code` → `build/BUILD-LOG.md`. The build skill → `build/logs/*.md`, `build/status/*.json`, `build/SCAFFOLD-LOG.md`.

### Review

| Mode | Files | Sections |
|---|---|---|
| `chat` | none on Pass; on Conditional Pass or Fail, `issues.md` | verdict + top issues to chat |
| `compact` | `acceptance-report.md`, `issues.md` (omit when there are no issues) + `INDEX.md` (≤250 lines total) | same sections as `full`, shorter |
| `full` | `acceptance-report.md`, `issues.md` + `INDEX.md` | today |

**Read by:** the review skill → `acceptance-report.md` (verdict). Build revision → `review/issues.md`.

### What `chat` mode means downstream

A phase run in `chat` mode leaves nothing for the next phase to load, so:

- The skill that spawned the agent takes the verdict and scores from the agent's reply, not from a file.
- Brief and research are optional inputs: later phases run without them.
- Design is not: critique, build and review need `design/INDEX.md` and the screen chunks. To continue the pipeline past a chat-mode design, set `project_size` to `compact` and re-run design.
- A revision verdict still writes the fix files named above, because the revision run reads them by name.

---

## Skip-if-not-present doctrine

**Applies in all modes.** Empty sections pollute the artifact. If a section has no real content for this project, omit it — do not pad to look thorough.

Examples of legitimate skips:

| Section | Skip when |
|---|---|
| `competitor-ux` | scope is a refactor of existing code — no competitors to study |
| `personas` | scope is a developer-tool feature where personas are flat ("the developer using this") |
| `responsive` | feature is desktop-only or platform-fixed |
| `microcopy` | feature has no user-facing strings |
| `accessibility-audit` | scope is non-UI (e.g., build configuration, infra) |
| `alternative-directions` | scope is constrained by an external decision the user already locked |
| `reference-specs` | scope is internal — no external references add signal |

**Hard rule:** if a chunk would have fewer than ~20 lines of unique, project-specific content, omit it entirely. Do not write `_Nothing meaningful for this project._` — just leave it out and let `INDEX.md` (full mode) or section absence (compact mode) tell the reader.

Cite this rule by name: **"skip-if-not-present per output-modes.md."**

---

## Mode is the user's choice, declared once

- **Declared at:** `/gsp-start` (or directly editable in `config.json`)
- **Field:** `preferences.project_size` ∈ `"chat" | "compact" | "full"`
- **Default:** `compact`
- **No auto-detection.** Briefs precede screen enumeration; heuristic detection at brief-time is structurally unreliable (per #211 verification). User-declared is the only honest answer.

### Upgrading mid-pipeline

If the user pivots from a focused refactor into a larger scope mid-pipeline, they can:

1. Edit `config.json` to upgrade `project_size`
2. Re-run the phase that needs expansion — the agent will re-emit at the new mode
3. Existing compact-mode chunks keep their names, so they are the synthesis input: the agent splits their extra H2 sections out into the `full` files

A future `/gsp-resize` skill may automate step 2; not required for v1.

---

## Interaction with existing scope axes

The project config carries several orthogonal scope axes already. `project_size` is a fourth, and its interaction is defined here:

| Axis | Values | Interaction with `project_size` |
|---|---|---|
| `design_scope` | `tokens`, `partial`, `full` | Orthogonal. `tokens` skips brief/research/design regardless of size. `partial` and `full` honor size mode. |
| `implementation_target` | `code`, `figma` | Orthogonal. Figma builds inherit the mode for the design phase output. |
| `codebase_type` | `greenfield`, `existing` | Soft signal only. A greenfield project at `compact` mode still gets the compact structure — but the user should consider `full` for greenfield since pivot-resilience matters more there. |
| `repo_type` | `single`, `monorepo` | Orthogonal. |

**Conflict resolution:** if a higher-level gate (e.g., `design_scope: tokens`) bypasses a phase, `project_size` has no effect on that phase. Explicit gates always win.

---

## Enforcement

Prompt-level guidance alone is unreliable — agents have historically padded chunks despite "skip if irrelevant" guidance (per #211 issue body).

Therefore each project-pipeline agent runs a **self-check** before finishing:

1. Reads `project_size` from `.design/projects/{slug}/config.json` (or fallback to `preferences.project_size` in the parent config)
2. Lists the files emitted in the relevant phase directory
3. Compares them against the mode's row in the per-phase table above: same names, no extra files, within the line budget
4. If over budget: folds the extra chunks into the files the mode names (never into a new file name) before completing

In the GSP repo (from a clone), the `SubagentStop` hook in `gsp/hooks/hooks.json` (`scripts/check-artifact-size.sh`) also checks file counts, but still with the caps from before this table changed ([#261](https://github.com/jubscodes/get-shit-pretty/issues/261)): where it disagrees with the table, the table wins. The installer does not install it, so for users the self-check is the only enforcement.

---

## What this policy does **not** cover

- **Brand pipeline** — always full fidelity. See `gsp/skills/gsp-brand-guidelines/` for the brand artifact contract.
- **Expertise skill outputs** (`gsp-style`, `gsp-color`, `gsp-typography`, etc.) — these are knowledge-owner skills, not pipeline phases. Their outputs are not mode-adaptive.
- **The `.design/CLAUDE.md` registry** — unchanged.
- **Token volume of agent **inputs**** — this policy targets durable artifacts on disk, not agent prompt size. See `dev/scripts/token-budget.sh` for input-side budgeting.

---

## Issue link

This policy was authored for issue [#211](https://github.com/jubscodes/get-shit-pretty/issues/211) — *"perf: planning theater — chunk-per-axis design produces 7-8× planning-to-code ratio on focused projects."*
