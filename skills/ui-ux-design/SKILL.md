---
name: ui-ux-design
description: Design screens, forms, navigation, action labels, feedback and task flows before building or reviewing a UI. 画面の構成、情報の伝え方、操作、文言、エラー復帰を設計する。
---

# UI/UX design

## Goal

Make the intended action discoverable, its outcome predictable and the result trustworthy. Decide how the screen should look and work in the user's situation. Keep project conventions and the active workflow, including its authorization, verification and review boundaries.

Use for a user-visible interface, including a prototype, example screen or a short label that changes how someone acts. Check the active adapter's `selected_skills` before using any ASK skill. A repository containing frontend code, a spelling fix with no interaction impact, ordinary prose and machine-only output do not require a UI workflow.

## Process

1. **Establish what the user sees and needs.** Inspect the brief, product vocabulary, neighboring screens, real content, adopted components and design decisions. Identify the task, first useful information, primary action, completion and continuation. Distinguish observed needs from reversible design choices. Leave unsupported personas, brand goals and business rules unknown. Resolve material unknowns before the affected decision.
2. **Arrange the decision.** Follow the user's order of work. Show the facts needed now, preserve simultaneous comparisons and put related controls together. Defer optional detail. Remove redundant explanation before shortening meaningful text. Select layout, a familiar control, an icon with an accessible name, a concise label, status or guidance using [principles](references/principles.md). Keep consequential information visible **before** the action. Use `ask-japanese-writing` when selected for Japanese labels and feedback, even short examples. Check the target, scope and actual result in position. A request written in Japanese can still call for another output language.
3. **Choose the visual direction.** Define which content leads, the density, alignment, type roles, spacing, color and imagery that fit the task. Make primary, secondary and destructive actions distinguishable. Decide how the order, controls and text adapt on narrow screens. In business applications, keep headers compact and align them with the work area. Give tables and comparisons available width before applying a page-wide maximum. Check wide and short windows as well as narrow ones. Reuse effective existing patterns and improve observed weaknesses within scope. Do not impose one aesthetic.
4. **Specify the change of state.** Connect the current state, action, real effect, feedback and next step. Consider an interruption or rejection that might lose work or misstate success. For edits, context switches, asynchronous saves, imports, restores or dependent results, read the affected sections of [working state](references/working-state.md). Keep draft, acknowledged data and view selection distinct. Preserve input and healthy independent regions on failure. Distinguish confirmed failure from an unknown outcome. Offer retry only when supported and safe.
5. **Make operation inclusive and recovery honest.** For interactive proposals, explain how touch and keyboard users reach and repeat the action, where focus goes when a control becomes unavailable and how the affected object and result are announced. Use motion only when it conveys a relationship. Distinguish cancel before commitment, actual undo and a new compensating action. Avoid blanket confirmation for low-risk reversible actions. See relevant [decision patterns](references/decision-patterns.md) for tradeoffs and [anti-patterns](references/anti-patterns.md) for diagnostic examples.
6. **Use only the requested phases.** Design and contract work can end here. For authorized implementation use the selected `ask-ui-build` to connect and refine the real interface. For rendered UI assessment use the selected `ask-ui-review`. Nontrivial delivery needs a separate reviewer. Report unavailable independence explicitly. Read the [UI capability contract](references/ui-capability-contract.md) for phase boundaries, existing contracts, optional project skills, unavailable capabilities and handoff. Skip missing optional aids and continue work within the available scope.

## Output

Add the relevant **UX supplement** to the existing task record. Usually a short note about the user decision, visible relationship, intended action and underlying result, plus an observable acceptance condition, is sufficient. For a small adjustment keep only the affected decision and checks. Keep formal links when required by an adopted contract. The [optional vocabulary](references/ui-capability-contract.md#ux-supplement) does not require new files or a filled template.

For example, suppose a requested change takes effect only after approval. State that condition near the review summary, label the action “Request approval” and show the pending state beside the submitted item. Verify receipt and confirm the previous value still applies. Use this sequence only when the product works that way.

Preserve the selected workflow and required gates. A design decision specifies observations to make. Only rendered inspection can support visual claims, and only exercised interactions with appropriate state evidence can support behavior claims. Keep visual finish, usability, wording and function separate. Missing evidence limits the affected claim.
