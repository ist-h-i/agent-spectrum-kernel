# Agent Spectrum Kernel 2.0.0

2026-12-27 · [npm](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/2.0.0) · [Changes since 1.4.0](https://github.com/ist-h-i/agent-spectrum-kernel/compare/v1.4.0...v2.0.0)

## What changed

- [Search by business area and responsibility](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/skills/traceability-visualization/references/context-guide.md). For example, find the decision about where to calculate an order total, then follow its links to the client and API checks.
- [Refresh a project model graph](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/skills/traceability-visualization/references/development-graph.md) from the sources you select in `ask-model.json`. The graph command checks the installed tools and project scope before writing the derived file.

## Upgrade from 1.x

**Breaking changes** affect projects that supply model data or consume generated reports. Keep your previous workspace and a copy of your project inputs. Installing the CLI does not convert existing data.

1. Update ASK-managed IDs and their references together, including ADR headings, test annotations and implementation bindings. For `artifact_id`, use `<domain>__<subject>--<kind>[-<qualifier>]`. For example, the sample requirement `R-12` becomes `order__confirmed-total--requirement`. For `item_id` and its references, use a local slug. The sample specification item `CONFIRM` becomes `confirm`. Preserve the recorded revisions when mapping references. See the [ID rules](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/lifecycle-artifact-contract.md#naming-a-model).
2. Update [C4 models](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/skills/architecture-modeling/references/model.md) to `ask.architecture-model@2.0.0`, including table IDs and links. Update [decision annotations and proposed changes](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/skills/traceability-visualization/references/decision-guide.md) to the 0.2.0 schemas. Readers of decision impact reports must also support `ask.decision-impact@0.2.0`.
3. Regenerate trace reports and specification indexes with `format_version` 2.0. Check downstream readers, unresolved links and missing tests before switching workspaces.

## Install and try the order example

Use Node.js 24.x from your project root. Choose an unused workspace path outside the project.

```sh
npm install @hiroshi.inoue/agent-spectrum-kernel@2.0.0
npx --no-install ask --version
npx --no-install ask init --workspace ../my-ask
r=../my-ask/source/skills/traceability-visualization/references
echo '{"operation":"implementation","view":"vocabulary","domain":"order"}' > ../my-ask/query.json
node "$r/traceability.mjs" "$r/example/projects.json" --context ../my-ask/query.json --as-of 2026-12-16
```

Look for `price-calculation` in the `orders` project. When planning an update, omit both profile and purpose to preserve existing skill selections. Review the plan before applying it.

To roll back, reinstall `@hiroshi.inoue/agent-spectrum-kernel@1.4.0` and use the previous workspace and matching inputs. Restore any applied project setup separately.

[Setup guide](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/npm-distribution.md) · [日本語の導入手順](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/npm-distribution-ja.md)
