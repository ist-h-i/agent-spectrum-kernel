# Agent Spectrum Kernel 2.1.0

2026-12-29 · [npm](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/2.1.0) · [Changes since 2.0.0](https://github.com/ist-h-i/agent-spectrum-kernel/compare/v2.0.0...v2.1.0)

## What changed

- New Codex and Claude Code projects using `daily` get three additional skills. Alongside `ui-ux-design`, `ask-ui-build` guides implementation, `ask-ui-review` checks rendered interfaces and `ask-japanese-writing` helps with copy, translation and editing. Ask for the task in your own words.
- Business screen guidance covers oversized headers and page width limits that hide data while leaving large margins. Keep the consequences of an action visible and defer optional explanations.
- The optional Japanese checker flags trailing 「。」 and 「、」 in `heading` and `label` modes. Review the context before editing. The tool leaves the input unchanged.

## Install and try

Use Node.js 24.x from the project root. Choose an unused workspace outside the project.

```sh
npm install @hiroshi.inoue/agent-spectrum-kernel@2.1.0
npx --no-install ask --version
npx --no-install ask init --workspace ../my-ask
printf '毎時の風速。\n毎時の風速\n' | node ../my-ask/source/skills/ask-japanese-writing/references/check.mjs --kind heading -
```

Only the first heading should produce a warning. [Plan, check and apply setup](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.1.0/docs/npm-distribution.md#plan-and-apply-installation) before starting a new session. Try “Build a mobile approval form. Changes take effect after approval.” Check that the condition is visible before submission and the result shows pending approval.

## Update an existing project

Keep your previous workspace. Installing the npm package alone leaves project instructions unchanged. Omitting both `--profile` and `--purpose` on update preserves the existing selection. To add the new skills, compare a separate plan with an explicit profile such as `--profile daily`. Review additions and removals before applying it, especially if you customized your selection. Keep unmanaged files separate if their paths conflict with these skills or the Claude Code reader rule.

For projects on 1.x, first follow the [2.0 migration guide](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/npm-release-2.0.0.md#upgrade-from-1x). To roll back to 2.0.0, reinstall `@hiroshi.inoue/agent-spectrum-kernel@2.0.0` and use your previous workspace. Restore any applied project setup separately.

[Setup guide](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.1.0/docs/npm-distribution.md) · [日本語の導入手順](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.1.0/docs/npm-distribution-ja.md)
