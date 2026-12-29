# Writing and interface tasks

Use this rule only for a current ASK installation. Check `selected_skills` in `.agent-spectrum-kernel/claude-install-state.json` and use only selected skills. Retained files do not enable a skill. Use the bundled UI and Japanese guidance by default. Consult personal skills only when requested or required by the project. Respect project conventions and the user's requested scope and output format.

- For screens, navigation, controls or state changes, read `ui-ux-design` for the affected decisions, `ask-ui-build` for implementation and `ask-ui-review` for rendered review. Design-only requests may create or revise the requested design artifacts. Do not proceed to implementation. Keep review-only work read-only.
- Before writing, translating or reviewing Japanese for readers, use `ask-japanese-writing` even for brief labels, errors, notifications or localized values in JSON-only replies. Choose by the intended output language. Skip these supplements for literal copies, code, machine-only values, simple factual answers and progress updates.

Read the applicable SKILL.md under `.claude/skills/` without waiting for a slash command. These are supplements to the current workflow. Do not narrate selection or add checklists to the requested text. Report an independent review only with a separate reviewer's assessment of this revision.
