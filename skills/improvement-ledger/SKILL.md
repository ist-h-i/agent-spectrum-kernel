---
name: improvement-ledger
description: Persist review findings, technical debt, refactor candidates, and rule feedback into an actionable improvement ledger.
---

# Improvement Ledger

## Goal

Turn evidence-backed review findings into durable improvement ledger entries so non-blocking debt, refactor candidates, rule gaps, validation checks, and accepted risks are not lost after a PR review.

This skill starts after detection. It classifies, prioritizes, records, and refreshes improvement items. It does not discover code-health findings and does not implement fixes or refactors. The lifecycle contract is `docs/debt-lifecycle-contract.md`. Machine-readable entries follow `schemas/improvement-ledger-entry.schema.json`.

Use installed templates, schemas and tools where available. Resolve missing ones in the same version of the ASK runtime. Keep project records in the project. If a required asset is unavailable, identify the affected check or automation and continue independent triage.

## Use when

- `review-code-health` produces non-blocking debt, refactor candidates, code smells, vulnerabilities, repeated findings, or rule/check feedback.
- A review produces improvement items that should become separate PRs, backlog entries, validation checks, project overlay updates, review checklist items, or accepted risks.
- The user asks to update, triage, refresh, or close entries in `docs/ai/improvement-ledger.md`.
- A non-blocking finding needs a separate PR, backlog, rule feedback, validation check, or accepted risk decision.
- Repeated or high-leverage findings should be converted into prevention rule or executable check proposals.
- Stale ledger entries need owner, evidence, urgency, status, or close-condition review.

## Do not use when

- The finding is a current PR blocker that must be fixed before merge. Keep it in the review gate's required fixes.
- The task is to detect debt, smells, or refactor candidates. Use `review-code-health`.
- The task is to implement an approved refactor. Use `refactor-implementation`.
- The task is to change final review output semantics. Use the dedicated final review output integration workflow when applicable.
- The task is to directly edit durable rules, project overlays, Skills, validation scripts, lint, tests, CI, implementation context, or review context without an evidence-backed ledger decision and review.
- The item is a vague opinion without source, evidence, impact, and decision.
- The user only wants a one-off review summary with no durable follow-up.

## Process

1. Read the ledger format.
   - Prefer `docs/ai/improvement-ledger.md` when it exists.
   - Treat `ledger_status: template` as a reusable empty format, not project-specific evidence.
   - Preserve the template's fields, status lifecycle, evidence key, and table structure.

2. Gather source findings.
   - Accept findings from PR reviews, `review-code-health`, issues, CI, production incidents, manual audits, or existing ledger rows.
   - Require source, finding, category, evidence, impact, severity, urgency, decision, recommended action, prevention target, owner/status, and refresh rule.
   - Reject or return `insufficient evidence` for vague debt notes.

3. Separate blockers from ledger candidates.
   - `fix_now` findings that block the current PR stay in the current PR review output.
   - Non-blocking findings can become separate PRs, backlog, rule feedback, validation checks, accepted risks, or wont-fix entries.
   - Do not force every PR review to create ledger entries.

4. Assign or preserve IDs.
   - Use the existing `IMP-0001` style convention.
   - Preserve IDs for existing entries.
   - For new entries, choose the next unused ID in ascending order.
   - Use one ID per distinct finding.

5. Classify each entry.
   - Category: `vulnerability`, `technical_debt`, `refactor_candidate`, `code_smell`, `maintainability`, `testability`, `performance`, `dependency`, `duplication`, `boundary`, `repeated_finding`, or `rule_gap`.
   - Decision: `fix_now`, `separate_pr`, `backlog`, `convert_to_rule`, `convert_to_check`, `accept`, `wont_fix`, or `needs_more_evidence`.
   - Prevention target: `AGENTS.md`, `CUSTOM_INSTRUCTIONS.md`, project overlay, `SKILL.md`, review checklist, validation script, lint/test/check, implementation context, review context, refactor task, or no prevention needed.
   - Status: `detected`, `recorded`, `open`, `triaged`, `accepted`, `planned`, `in_progress`, `resolved`, `converted_to_rule`, `converted_to_check`, `wont_fix`, or `stale`.

6. Evaluate prevention-rule feedback when applicable.
   - Repeat pattern: `one-off`, `repeated`, `likely_repeated`, or `high_impact_single_case`.
   - Scope: `generic`, `project_specific`, `stack_specific`, `review_only`, or `validation_only`.
   - Prevention decision: `convert`, `defer`, `reject`, or `needs_more_evidence`.
   - Apply `ask.claim-evidence-status@1.0.0` inline. Require evidence before proposing durable rules or checks; `Hypothesis` or `Unknown` cannot be converted without more investigation. Use formal `evidence-ledger` only for a closed audit trigger.
   - Use a refactor task for ownership or API changes, a check for mechanically detectable mistakes, and scoped guidance for remaining judgment. A recommendation may remove or consolidate an instruction or step. Name the surviving owner, protected obligations and evidence needed to retire it.
   - Use `AGENTS.md` only for always-on rules that should apply even to one-line typo fixes. Use `CUSTOM_INSTRUCTIONS.md` only when the condensed fallback instructions must mirror an always-on rule.
   - Do not edit the selected prevention target from this skill unless the user explicitly asks for that follow-up change.

7. Place entries in the right table.
   - Open, triaged, accepted, planned, and in-progress work belongs in Open Improvement Items.
   - `converted_to_rule` belongs in Converted-to-Rule Items.
   - `converted_to_check` belongs in Converted-to-Check Items.
   - `resolved` belongs in Resolved Items.
   - `accept` / `wont_fix` decisions belong in Accepted / Wont-Fix Items.

8. Define refresh and close rules.
   - Every active entry needs a refresh date or review trigger.
   - Every entry needs an observable close condition.
   - Move entries to `stale` when evidence, owner, urgency, prevention target, or status no longer matches current reality.
   - Conversion entries need a close condition that names the accepted rule, overlay, Skill, checklist, context, validation script, lint, test, or CI change.

9. Use local automation when appropriate.
   - When available, `scripts/ai-ledger-refresh.mjs` can dry-run ledger status counts, stale candidates, and debt movement metrics. Use `--ledger` with the project ledger path when running from a separate runtime.
   - With explicit `--write`, it can append non-blocking candidates or mark overdue rows stale.
   - Supply `--candidates` as a JSON array. Each candidate needs non-empty `finding`, `evidence`, `impact`, `recommended_action` and `close_condition` text. Use `--write` only for an active project ledger. For an entry with structured evidence, preserve its status, reference and summary in the text. Omit current PR blockers or convert them to `{"current_pr_blocker": true}` for skip counts. Keep the original blockers in the review.
   - For a reviewed non-blocker, map `merge_blocker: false` to `current_pr_blocker: false`. Include the finding ID in `source`, summarize the failure in non-empty `finding`, cite the checked location and status in `evidence` text, and map the impact and required fix to `impact` and `close_condition`. Choose a ledger severity and complete the triage fields above.
   - For Markdown rows, map detection and recording events (`detected`, `recorded`) to `open` for untriaged work or `triaged` once assessed. Include `repeat_pattern`, `proposed_rule_or_check`, `scope` and the actual `prevention_target` for conversions.
   - Existing non-blocking candidates may omit `current_pr_blocker`. If present it must be boolean. Preview and write modes reject the whole batch if any candidate contains `merge_blocker`, even alongside a ledger flag.

10. Route follow-up without mixing responsibilities.
   - Rule/check implementation details can be handled later by the selected prevention target follow-up.
   - Refactor implementation belongs to refactor implementation workflow.
   - Final review output integration belongs to the final merge gate workflow.

## Output

```text
Improvement ledger update:
- Ledger target:
- Ledger status:
- Source reviewed:
- Entries added:
- Entries updated:
- Entries moved:
- Current PR blockers kept out of ledger:
- Follow-up routes:

Finding ID:
- IMP-0001

Source:
- PR / issue / review / CI / production incident / manual audit

Finding:
- What was observed

Category:
- vulnerability | technical_debt | refactor_candidate | code_smell | maintainability | testability | performance | dependency | duplication | boundary | repeated_finding | rule_gap

Evidence:
- File / line / review comment / CI output / observed pattern

Impact:
- Why it matters

Severity:
- critical | high | medium | low

Urgency:
- now | soon | backlog | observe

Decision:
- fix_now | separate_pr | backlog | convert_to_rule | convert_to_check | accept | wont_fix | needs_more_evidence

Recommended action:
- Concrete next action

Prevention target:
- AGENTS.md | CUSTOM_INSTRUCTIONS.md | project overlay | SKILL.md | review checklist | validation script | lint/test/check | implementation context | review context | refactor task | no prevention needed

Prevention-rule feedback when applicable:
- Repeat pattern, scope, proposed intervention, why this target, decision (step 6).
- Reference the finding, evidence and prevention target above. Record only differences.

Owner / status:
- owner if known
- detected | recorded | open | triaged | accepted | planned | in_progress | resolved | converted_to_rule | converted_to_check | wont_fix | stale

Refresh rule:
- When to revisit or close

Not recorded:
- Findings rejected for insufficient evidence or current-PR blocker status
```

## Optional Metrics Event Candidate

Only when adoption metrics are explicitly enabled or requested, and the ledger is updated or a durable ledger decision is produced, include a `Metrics event candidate` following `docs/metrics-event-contract.md`.

Record counts and IDs for debt items created, resolved, marked stale, converted to rule, or converted to check. Do not duplicate full ledger rows or raw review comments inside the metrics event.

## Exit criteria

- Entries match the fields and lifecycle in `docs/ai/improvement-ledger.md`.
- Current PR blockers are not hidden in the ledger.
- Non-blocking findings have a durable status, owner, refresh rule, and close condition.
- Rule/check/refactor follow-up is routed without implementing it inside this skill.
- Repeated or high-leverage findings can produce evidence-backed prevention rule or check proposals.
- Converted entries use `converted_to_rule` or `converted_to_check` consistently with their prevention target.
- Project-specific or low-frequency observations are not dumped into `AGENTS.md`.
- Vague findings without evidence are rejected or marked insufficient evidence.

## Failure modes

| Failure | Correction |
|---|---|
| Duplicating `review-code-health` | Start from existing findings; do not rediscover debt. |
| Hiding blockers in backlog | Keep merge blockers in current PR required fixes. |
| Creating vague debt notes | Require source, evidence, impact, decision, status, and close condition. |
| Forcing ledger entries for every review | Use only when non-blocking follow-up needs durable tracking. |
| Dumping every prevention idea into `AGENTS.md` | Route by scope, frequency, detectability, and audience; prefer project overlays, Skills, context, or executable checks when narrower. |
| Converting hypotheses into durable rules | Mark `needs_more_evidence` until the repeated or high-impact pattern is supported. |
| Mixing prevention or refactor work into ledger triage | Route conversion or implementation to the relevant later workflow. |
