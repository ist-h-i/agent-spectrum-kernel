---
name: engineering-documentation-generation
description: Write or update technical documentation for a reader's task, including architecture guides, feature specifications, design documents, API references, operational guides and onboarding. 技術文書、機能仕様書、設計書、運用手順の作成・更新や図表の選択に使う。
---

# Engineering documentation generation

## Purpose

Help someone make a change, explain a result or operate a system. Start from their question and leave a route back to the evidence. An explicit request works for a library, a small tool or a project without an architecture model or ASK adoption. A local fix alone never requires a new guide.

## Workflow

For Japanese prose use `ask-japanese-writing` when selected by the active adapter. Preserve commands, identifiers, source qualifications and the document's existing format.

1. Identify the reader, the decision or action, the system and the version. Read the relevant existing guide, terms, conventions and source material. Prefer updating the section readers already use. Choose only the [document parts](references/document-types.md) needed for this question.
2. Explain the purpose and user-visible outcome first. Follow one representative input through the responsible boundaries to a result, including a consequential alternative. Link to the governing spec, decision, contract, implementation, tests and run evidence where each matters. Distinguish agreed intent, proposed design, static observations and observed execution. Identify any disagreement, who can resolve it and what to check.
3. Use the [diagram and table guide](references/diagram-selection.md) when a relationship or comparison is hard to explain in prose. During design discussion a temporary table may be the whole deliverable. See the [reservation example](references/reservation.md) for a decision, a correction and a partial update.
4. Follow the [update and verification procedure](references/update-and-check.md). Write tracked files only within an explicit request or authorized project policy. Otherwise return the draft or a local preview. Do not publish, send source to a renderer, promote knowledge or change product behavior as a side effect.

## Ownership

Use the semantic IDs and observed revisions from the model in links to the source. Keep the original title readable and verify the link after rendering.

Check the active adapter’s `selected_skills` before delegation. Use `architecture-modeling` for a reusable structural view, `code-visualization` for an interactive behavior guide or design preview, and `spec-driven-development` for specification scenarios and measured comparisons. If an optional capability is unavailable, inspect authoritative sources directly and use ordinary text or a table. Keep unsupported claims open.

Return unsettled business choices to their owner through `requirement-grill`, design choices to `grill-design` and decision records to `adr-review` when selected. A guide cannot settle those questions. Keep PR-specific rationale and rollback in `mr-readme-generation`. Extraction of reusable knowledge from existing documents belongs to `documentation-knowledge-compiler` under its own write policy.

## Output

Deliver the requested document or bounded edit in the reader's language, with its scope, source version, material unknowns and verification limits. Use the existing response or handoff for links and outstanding decisions. Avoid an extra report.
