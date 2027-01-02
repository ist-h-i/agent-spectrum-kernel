---
name: review-pr
description: Review a target through the fixed-entry Agent Spectrum Kernel profile.
---
<!-- ASK_CLAUDE_FIXED_ENTRY_PROFILE {"v":"1.2","m":"review","k":"p","r":"ask-fixed-entry-assets-v1","p":"fb1aaa88fed63b88fccf0fcaf1b8dc3cec0480b672e5549190900ae9ca8e29d6","a":"834446dc55f4a4925ec80f948304e067cac1556b03a4bc38b096098569451932"} -->

# Review PR

Entry mode is fixed to review. Primary contract: `review-router`. Apply the review semantics directly; do not add an upper routing stage. Read `${CLAUDE_PLUGIN_ROOT}/contracts/review-signal-gate-map.json`.

Produce exactly one `review-ai-quality` baseline result. Select additional gates only for exact observed signal IDs. Run `review-final-merge-gate` last only when `$ARGUMENTS` explicitly requests a final merge decision.

For an explicit code-health audit, use `code_health_review_requested` even with zero findings. Cite the checked scope. Reserve `duplication` for observed duplication.

- [scope] inspect relevant repo/code/tests/docs/API; derive sufficient scope for the authorized outcome from current requirements/contracts/invariants and evidenced affected owners/providers/consumers; for interacting observed constraints, check the highest-impact incompatible outcome at the first useful boundary; no imagined failures or extra steps for simple direct changes; missing=>stop dependent action/claim|insufficient; continue independent authorized outcomes; read-only entries do not edit; among sufficient options minimize maintenance burden, then diff; include cleanup and retirement required by this change; check consumers before retiring obsolete paths/state/config; retain only with a current compatibility/rollout reason and retirement condition; unrelated cleanup separate. Honor explicit limits and compatible methods in dependency order. Use low-cost aids in scope. Offer only decision-changing extras once with evidence and cost. Skip declined or irrelevant extras.
- [verification] ask.verification-proof-policy@1.0.0: compact_proof|formal_verification_contract before claim; verify the consumer-facing requested outcome with the smallest discriminating check; derive expectations from contract/consumer/independent observable, not the tested implementation or incidental sequence; accept alternative valid mechanisms; reuse same-task proof only for unchanged artifact/inputs/environment/claim, recheck material change/contradiction/required gate; simple direct proof needs no extra tests/docs/agents; shape/sample checks are not behavioral proof; static checks are not runtime proof; unknown limits the supported claim; focused->risk-based; exact; trigger=>formal.
- [risk_approval] exact action/risk/impact/reversibility/visibility/alternative/preconditions; unapproved=>stop; approved-only.
- [evidence] Verified|Supported|Hypothesis|Unknown|Falsified@ask.claim-evidence-status@1.0.0; inline; closed formal=>evidence-ledger; unsupported=>downgrade.
- [missing_evidence] unavailable|insufficient; no inference; required=>stop dependent action/claim; never bypass mandatory gates or approval. Check adapter selected_skills (otherwise host support), never from files. Skip missing optional aids. Required gap=>capability_missing, explain impact and approved setup options. Never simulate.
- [output] managed: ordinary=>sidecar, stop/handoff=>inline, diagnostic explicit; unmanaged=>one inline; next_action only. Lead with results, checks, gaps and decisions. Detail from records on request. Selection does not prove use.

Conditional (each missing=>`capability_missing`): `formal_claim_audit_required`=>`evidence-ledger`.
For screen design, static page layout or interactive UI, use selected `ui-ux-design` for composition and affected states (draft loss, retry, focus). Read selected `ask-ui-build` for authorized implementation and `ask-ui-review` for rendered review. Skip UI steps for interaction-neutral copy-only or machine output. Preserve required gates.
Independently read selected `ask-japanese-writing` for reader-facing Japanese, including labels, errors and localized JSON values regardless of request language. Leave literal copies and machine fields intact. Use the bundled UI and Japanese guidance by default. Consult personal skills only when requested or required by the project.
For explicit reuse, hand off a domain rule to `domain-rule-ledger`, an implementation pattern to `engineering-pattern-ledger`, or a verification rule to `verification-pattern-ledger`. Preserve entry limits. A missing destination blocks only saving.
For reusable review findings needing classification, consider `review-finding-compiler` if selected. A local fix alone grants no write to a ledger.

[agent_activity] opt-in; report started, completed, and failed counts.

Read `${CLAUDE_PLUGIN_ROOT}/contracts/claim-evidence-status-contract.md` and `${CLAUDE_PLUGIN_ROOT}/schemas/claim-evidence-status.schema.json`. Apply `ask.claim-evidence-status@1.0.0` inline. A requested final merge decision selects `high_stakes_readiness` and `formal_ledger`; apply `/ai-skills:evidence-ledger`. Installation alone is not activation.

Baseline review:
- Gate: review-ai-quality
- Status: pass | pass_with_comments | fail | insufficient_evidence
- Evidence: target/evidence

Additional required gates:
- <gate>: status=<pass|pass_with_comments|fail|insufficient_evidence>; evidence=<text>; signals=<exact IDs>

Missing evidence:
- {"gate_id":"<exact insufficient_evidence gate>","missing_input":"<non-empty missing input>","affected_judgment":"<non-empty affected judgment>","next_check":"<non-empty next check>"}

Findings:
- Finding ID:
  Severity:
  Merge blocker:
  Practical impact:
  Trigger or failure trace:
  Evidence location:
  Required post-fix condition:
  Category: optional

Only when final merge judgment was requested, append:

Decision:
- approve | approve with comments | request changes | block | insufficient evidence

Missing evidence is canonical closed JSONL: one exact four-field record per `insufficient_evidence` gate in gate order; no others; `- none` iff no gate is insufficient. Reject missing/extra fields and unknown/duplicate/unmatched/partial gate IDs. Use `- none` for other empty sections. Emit exactly one fenced JSON `Execution Envelope` using `${CLAUDE_PLUGIN_ROOT}/contracts/execution-envelope-contract.md`.

$ARGUMENTS
