---
name: ui-ux-design
description: Choose a visual direction and design screens, static pages, forms, navigation, feedback and task flows. 見本のない画面や静的ページの構図、情報の伝え方、操作、文言、エラー復帰を設計する。
---

# UI/UX design

## Goal

Make the intended action discoverable, its outcome predictable and the result trustworthy. Decide how the screen should look and work in the user's situation. Keep project conventions and the active workflow, including its authorization, verification and review boundaries.

Use for an interface, sample or reading page, including a prototype or a short label that changes how someone acts. Check the active adapter's `selected_skills` before using any ASK skill. A repository containing frontend code, a spelling fix with no interaction impact, ordinary prose and machine-only output do not require a UI workflow.

## Process

1. **Establish what the user sees and needs.** Start with the brief, product vocabulary, real content and binding constraints. State what someone must see together to decide, act or keep reading. Identify completion and continuation. Look up the relevant component bindings and exact settings at their owner when needed. Distinguish observed needs from reversible design choices. Leave unsupported personas, brand goals and business rules unknown. Resolve material unknowns before the affected decision.
2. **Arrange the decision.** Follow the user's order of work. Show the facts needed now, preserve simultaneous comparisons and put related controls together. Defer optional detail. Remove redundant explanation before shortening meaningful text. Select layout, a familiar control, an icon with an accessible name, a concise label, status or guidance using [principles](references/principles.md). Keep consequential information visible **before** the action. Use `ask-japanese-writing` when selected for Japanese labels and feedback, even short examples. Check the target, scope and actual result in position. A request written in Japanese can still call for another output language.
3. **Choose the visual direction.** Preserve an approved target and reuse local decisions for a small fix. For a new page or substantial redesign, follow [visual direction](references/visual-direction.md). When the composition is open, sketch two materially different arrangements with the same content, compare them at relevant sizes and select one yourself unless the brief reserves the choice. Carry its main relationship into implementation. Define what leads, what recedes and how type, imagery, alignment, density and color support that reading. Keep primary, secondary and destructive actions distinct. In business applications, use compact headers and give comparisons available width. Check wide and short windows as well as narrow ones.
4. **Specify the change of state where applicable.** Connect the current state, action, real effect, feedback and next step. Consider an interruption or rejection that might lose work or misstate success. For edits, context switches, asynchronous saves, imports, restores or dependent results, read the affected sections of [working state](references/working-state.md). Keep draft, acknowledged data and view selection distinct. Preserve input and healthy independent regions on failure. Distinguish confirmed failure from an unknown outcome. Offer retry only when supported and safe.
5. **Make operation inclusive and recovery honest.** For interactive proposals, explain how touch and keyboard users reach and repeat the action, where focus goes when a control becomes unavailable and how the affected object and result are announced. Use motion only when it conveys a relationship. Distinguish cancel before commitment, actual undo and a new compensating action. Avoid blanket confirmation for low-risk reversible actions. See relevant [decision patterns](references/decision-patterns.md) for tradeoffs and [anti-patterns](references/anti-patterns.md) for diagnostic examples.
6. **Use only the requested phases.** Design and contract work can end here. For authorized implementation use the selected `ask-ui-build` to connect and refine the real interface. For rendered UI assessment use the selected `ask-ui-review`. Nontrivial delivery needs a separate reviewer. Report unavailable independence explicitly. Read the [UI capability contract](references/ui-capability-contract.md) for phase boundaries, existing contracts, optional project skills, unavailable capabilities and handoff. Skip missing optional aids and continue work within the available scope.

## Output

Add the relevant **UX supplement** to the existing task record. Usually a short note about the user decision, visible relationship, intended action and underlying result, plus an observable acceptance condition, is sufficient. For a small adjustment keep only the affected decision and checks. Keep formal links when required by an adopted contract. The [optional vocabulary](references/ui-capability-contract.md#ux-supplement) does not require new files or a filled template.

For example, suppose a requested change takes effect only after approval. State that condition near the review summary, label the action “Request approval” and show the pending state beside the submitted item. Verify receipt and confirm the previous value still applies. Use this sequence only when the product works that way.

Preserve the selected workflow and required gates. A design decision specifies observations to make. Only rendered inspection can support visual claims, and only exercised interactions with appropriate state evidence can support behavior claims. Keep visual finish, usability, wording and function separate. Missing evidence limits the affected claim.
