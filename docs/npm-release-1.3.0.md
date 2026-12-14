# Agent Spectrum Kernel 1.3.0

2026-12-14 · [npm](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/1.3.0) · [Changes since 1.2.0](https://github.com/ist-h-i/agent-spectrum-kernel/compare/v1.2.0...v1.3.0)

## What changed

- Follow a requirement or architecture decision to tests across projects with [traceability-visualization](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.3.0/skills/traceability-visualization/references/guide.md). In the bundled example, the client and API checks for R-12 pass individually, but the report shows the missing integration evidence.
- [Supervised Component trials](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.3.0/docs/supervised-instruction-loop.md#claude-code-practical-trial-configuration) can use a pinned Claude Code CLI with restricted tools and a separate grader. This requires local credentials and approved cases. The package checks do not establish live tool enforcement or Skill invocation.
- The [35-task catalog](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.3.0/docs/evaluation-task-catalog.md) has revised difficulty estimates. Recorded scores are unchanged.

## Install or upgrade

Use Node.js 24.x from your project root. Choose a new workspace outside the project and keep the previous workspace for rollback. Replace `../my-ask` throughout if it already exists.

```sh
npm install @hiroshi.inoue/agent-spectrum-kernel@1.3.0
npx --no-install ask --version
npx --no-install ask init --workspace ../my-ask
node ../my-ask/source/skills/traceability-visualization/references/example/demo.mjs html > ../my-ask/orders.html
```

Open `../my-ask/orders.html` to inspect the results of four bundled example tests. The demo leaves your application untouched.

New `daily`, `organizational` and `full` installations include the new skill. Omit both profile and purpose to preserve an existing selection. To add the skill on upgrade, explicitly select the desired profile when planning setup and check for removals before approving the plan.

To roll back the CLI, reinstall `@hiroshi.inoue/agent-spectrum-kernel@1.2.0` and use your previous workspace. Reverting an applied project setup requires a separate rollback.

[Setup guide](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.3.0/docs/npm-distribution.md) · [日本語の導入手順](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.3.0/docs/npm-distribution-ja.md)
