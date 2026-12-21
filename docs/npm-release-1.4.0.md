# Agent Spectrum Kernel 1.4.0

2026-12-14 · [npm](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/1.4.0) · [Changes since 1.3.0](https://github.com/ist-h-i/agent-spectrum-kernel/compare/v1.3.0...v1.4.0)

## What changed

- [Compare design changes](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.4.0/skills/traceability-visualization/references/decision-guide.md). In the orders example, the requirement says the displayed and confirmed prices must match. ADR-07 records where to calculate the price. Compare changes to the design, API, business rule and helper to see which checks each needs.
- Follow references at the recorded revision and identify gaps in the evidence for a decision.
- ASK distinguishes read-only investigations from conditional implementation requests. Reviews carry forward supported blockers and flag incomplete evidence.
- Refreshing managed AGENTS.md sections preserves surrounding project text.

## Install or upgrade

Use Node.js 24.x from your project root. Choose a new workspace outside the project and keep the previous workspace for rollback. Replace `../my-ask` throughout if it already exists.

```sh
npm install @hiroshi.inoue/agent-spectrum-kernel@1.4.0
npx --no-install ask --version
npx --no-install ask init --workspace ../my-ask
r=../my-ask/source/skills/traceability-visualization/references
d="$r/example/decisions"
node "$r/decision-impact.mjs" "$r/example/projects.json" --annotations "$d/annotations.json" \
  --change "$d/change-design.json" --change "$d/change-api.json" \
  --change "$d/change-business.json" --change "$d/change-helper.json" --format html > ../my-ask/orders.html
```

Open `../my-ask/orders.html` to inspect the four proposals. The report reads example records and does not execute your application or approve changes.

New `daily`, `organizational` and `full` installations include `traceability-visualization`. Omit both profile and purpose to preserve an existing selection. To add the skill on upgrade, explicitly select the desired profile when planning setup and check for removals before approving the plan.

To roll back the CLI, reinstall `@hiroshi.inoue/agent-spectrum-kernel@1.3.0` and use your previous workspace. Reverting an applied project setup requires a separate rollback.

[Setup guide](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.4.0/docs/npm-distribution.md) · [日本語の導入手順](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.4.0/docs/npm-distribution-ja.md)
