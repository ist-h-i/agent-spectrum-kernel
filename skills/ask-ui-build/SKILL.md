---
name: ask-ui-build
description: Implement or refine a user-facing screen, form, navigation or interaction and check the rendered result. 画面や操作の実装、表示の調整、入力・状態遷移・復帰の動作確認に使う。
---

# Build and refine the interface

## Goal

Deliver the requested working path with a coherent visual hierarchy, truthful state and usable recovery. Use this supplement for authorized implementation. Keep design-only requests and review-only requests within their own scope.

## Process

1. **Use the adopted decisions.** Check the active adapter's `selected_skills` before using ASK skills. Read the project rules, component APIs, supported environments, relevant design decisions and acceptance criteria. When `ui-ux-design` is selected, use it to resolve missing decisions for the affected scope and follow its `references/ui-capability-contract.md` for contract identity and handoff. Keep the established design system, token owner and generator. Change the source and regenerate owned output as needed. For a small fix, reuse existing decisions and inspect the affected area.
2. **Build one complete path first.** Start with representative content and the user's main decision. Make the action lead to the specified effect through actual validation, data and navigation. Present choices and results in user terms. Keep scope, costs and recovery limits visible when they change a choice. A success message alone cannot complete an action. A prototype must stay within its stated capabilities.
3. **Use the right means of communication.** Fix grouping, order and visibility before writing extra instructions. Keep a familiar action short and expose a meaningful accessible name. Separate action, condition, status and diagnostics. Read each state together with adjacent controls. State a failure once. A visible retry action can already explain the next step. Keep details that change a decision, such as an uncertain outcome. Remove redundant subtitles, status text and explanations. For Japanese, read the selected `ask-japanese-writing` screen guidance, including for labels, errors and examples.
4. **Protect real work.** For a stateful flow, consult `references/working-state.md` in `ui-ux-design` when selected. Protect drafts across interruption and rejection. Tie pending work and acknowledgements to the submitted scope. Preserve healthy regions on local failure. Distinguish acceptance, processing, partial success, confirmed failure and unknown outcome. Do not present retry, restoration, undo or persistence beyond what the product actually supports.
5. **Render, exercise and refine.** Use the relevant [rendered checks](references/rendered-checks.md). Inspect the whole screen and individual controls at narrow and wide sizes. Let headers, badges and choices grow or stack for enlarged text. Balance short lines and keep meaningful units together where space permits. Check the ends of lines, including negation, at actual size. Exercise the changed path and an interruption or error. Correct observed defects within scope, then recheck affected cases. Without rendering, inspect constraints and state the visual gap.
6. **Hand off a checkable result.** For nontrivial delivery, seek a separate reviewer when authorized and available. Supply the raw task, exact artifact/revision, route, adopted decisions and raw evidence without your explanation or verdict. Use selected `ask-ui-review` for the checks. Resolve supported findings and recheck the change. Reading a review skill, running tests and inspecting your own work are self-checks. Claim independent review only with a returned assessment from a distinct reviewer on that revision. Otherwise say it was unavailable.

## Output

Return the actual changes, decision or contract reference, decisive visual and interaction evidence, and remaining limits through the existing workflow. Separate visual finish, usability, wording and functionality. Name unavailable observations instead of claiming completion from source checks. Skip unselected optional aids. If a required ASK skill is missing, report `capability_missing` for that work with a setup option such as `daily`. Continue independent checks. Leave installation choices unchanged. The bundled procedures work without personal UI skills.
