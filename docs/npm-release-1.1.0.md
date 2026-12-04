# Agent Spectrum Kernel 1.1.0

Released on 2026-12-04 · [npm package](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/1.1.0) · [Source at v1.1.0](https://github.com/ist-h-i/agent-spectrum-kernel/tree/v1.1.0) · [Changes since 1.0.1](https://github.com/ist-h-i/agent-spectrum-kernel/compare/4318269b93728d82f294389daa56da1c63a25f5f...v1.1.0)

## What changed

- Use `architecture-modeling` to trace responsibilities and behavior to contracts, source files and tests. Check which parts of a model still match the source after a change.
- Use `engineering-documentation-generation` to write or update technical guides around the decisions readers need to make.
- Compare design alternatives and proposed specifications on the same example before implementation. The [worked example](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.1.0/docs/architecture/README.md) follows ASK’s skill installation process. Regenerating it requires a Git checkout with the referenced history.

## Install or upgrade

Use Node.js 24.x and choose a new workspace directory.

```sh
npm install @hiroshi.inoue/agent-spectrum-kernel@1.1.0
npx --no-install ask --version
npx --no-install ask init --workspace ./my-ask-1.1.0
```

Updating the package leaves existing workspace sources and active cycles in place. Keep the previous workspace until you have checked the new one. To use the new skills, explicitly select the `daily` profile for Codex or Claude Code and review the setup plan before applying it. Previously disabled features stay disabled. To return to the previous CLI, install `@hiroshi.inoue/agent-spectrum-kernel@1.0.1` and use the previous workspace.

[Setup and migration guide](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.1.0/docs/npm-distribution.md) · [日本語の導入手順](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v1.1.0/docs/npm-distribution-ja.md)

## Verification and limits

[Implementation #551](https://github.com/ist-h-i/agent-spectrum-kernel/pull/551) passed 13 CI checks. [Release preparation #552](https://github.com/ist-h-i/agent-spectrum-kernel/pull/552) passed 12. All 80 local package tests passed using the physical temporary directory path on macOS.

The registry archive matched the reviewed package by SHA-512. A clean install verified 1,572 runtime files, CLI version, initialization and both new skills in a validated Codex daily plan. [Issue #293](https://github.com/ist-h-i/agent-spectrum-kernel/issues/293) tracks reader comprehension and automatic skill selection in live sessions.
