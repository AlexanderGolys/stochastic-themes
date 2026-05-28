# Stochastic Themes

Project documentation lives in Flux's Obsidian vault. Keep repo guidance here short; move durable plans, architecture notes, feature docs, and decisions to Obsidian.

```yaml
project: Stochastic Themes
repo: /home/flux/stochastic-themes
vault: /home/flux/obsidian/flux
docs_root: Projects/stochastic-themes
index: Projects/stochastic-themes/Index.md
roadmap: Projects/stochastic-themes/Roadmap.md
architecture: Projects/stochastic-themes/Architecture.md
features: Projects/stochastic-themes/Features
plans: Projects/stochastic-themes/Plans
decisions: Projects/stochastic-themes/Decisions
changelog: Projects/stochastic-themes/Changelog.md
canvases: Projects/stochastic-themes/Canvases
open_questions: Projects/stochastic-themes/Open Questions.md
```

## Before Work

- Inspect the current diff before editing.
- Preserve user changes and avoid unrelated cleanup.
- Prefer small, testable changes to broad rewrites.

## Documentation

- Use `$plan-obs` for nontrivial implementation plans.
- Use `$feature-obs` when behavior, commands, settings, or workflows change.
- Use `$decision-obs` for durable design choices.
- Use `$update-obs` after implementation changes that affect project docs.

## Build And Test

- Install dependencies with `npm install`.
- Build with `npm run build`.
- Run tests with `npm test`.

