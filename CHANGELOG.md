# Changelog

## Unreleased changes

- Ask to visualize the model or use `work.mjs wiki --format html` to explore recorded Wiki, Issue, implementation and test links. Start at a feature, model ID, Issue or file with `--focus`.

## npm 3.0.0 — 2027-01-01

- **Breaking change** — [Migrate the project model and personal Codex metrics settings](docs/npm-distribution.md#upgrade-from-2x). Graph commands now use `.ask/models/profile.json`. The collector ignores the previous opt-in file.
- Start from a project Wiki and follow model revisions to implementations, checks and recorded issues with `work.mjs wiki`. Keep the guide and sources current during development.
- Keep approved project history in Git under `.ask/`. Resume open questions and distinguish a human decision from its implementation and verification.
- Trace work by feature, contributor and period. Check the sources and gaps behind each count before comparing products or considering support options.
- Review plans for unnecessary work and commitments that need approval. Carry unresolved findings and missing evidence into the next review.

## npm 2.2.0 — 2026-12-30

- Compare layout options and inspect rendered screens in the working product. Recheck affected states after repairs, including enlarged text where relevant.
- Use bundled UI and Japanese writing guidance without personal skills. Explicit project and user instructions still apply.
- Optionally collect local Codex chat activity through hooks. Activity counts do not establish task success or skill usage.

## [npm 2.1.0](docs/npm-release-2.1.0.md) — 2026-12-29

- New Codex and Claude Code installations using `daily` include UI implementation, rendered review and Japanese writing alongside UI design.
- Keep business screens usable on short and wide displays. Check which conditions must remain visible and when to shorten or defer explanations.
- Check Japanese headings and labels for trailing punctuation without changing the draft.
- Preview changes to skill selection before updating an existing project. Protect local files and Claude Code hooks.

[GitHub Release](https://github.com/ist-h-i/agent-spectrum-kernel/releases/tag/v2.1.0) · [npm](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/2.1.0)

## [npm 2.0.0](docs/npm-release-2.0.0.md) — 2026-12-27

- **Breaking change** — Update model IDs and references together. C4 models, trace reports, specification indexes and decision files use new formats.
- Search registered business terms to find the relevant requirements, decisions, code and tests.
- Define the project scope once and refresh the model graph as implementation and tests change.

[GitHub Release](https://github.com/ist-h-i/agent-spectrum-kernel/releases/tag/v2.0.0) · [npm](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/2.0.0)

## [npm 1.4.0](docs/npm-release-1.4.0.md) — 2026-12-21

- Trace the reasons behind a design decision and compare which checks each proposed change requires.
- Keep read-only investigations within scope and retain unresolved review findings across skills.
- Preserve project-owned text around managed sections when refreshing AGENTS.md.

[GitHub Release](https://github.com/ist-h-i/agent-spectrum-kernel/releases/tag/v1.4.0) · [npm](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/1.4.0)

## [npm 1.3.0](docs/npm-release-1.3.0.md) — 2026-12-14

- Trace requirements and architecture decisions across projects. Inspect stale references and missing integration checks in a local report.
- Run supervised Component trials with a restricted Claude Code configuration and a separate grader.
- Revised the estimated difficulty of tasks in the evaluation catalog. Recorded scores are unchanged.

[GitHub Release](https://github.com/ist-h-i/agent-spectrum-kernel/releases/tag/v1.3.0) · [npm](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/1.3.0)

## [npm 1.2.0](docs/npm-release-1.2.0.md) — 2026-12-06

- Preview a daily setup by selecting Codex or Claude Code. Keep existing selections on update.
- Start with an ordinary request or specify methods and limits. See which work can continue when a capability is missing.
- Compare prototypes, explore concurrent states, check running behavior and measure performance changes separately and together.

[GitHub Release](https://github.com/ist-h-i/agent-spectrum-kernel/releases/tag/v1.2.0) · [npm](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/1.2.0)

## [npm 1.1.0](docs/npm-release-1.1.0.md) — 2026-12-04

- Added `architecture-modeling` and `engineering-documentation-generation` to connect technical guides and architecture views to source files, contracts and tests.
- Added comparisons for proposed designs and specifications alongside existing code and PR views.
- Preserved existing skill selections and disabled features on upgrade. Explicitly select the `daily` profile to include the new skills.

[GitHub Release](https://github.com/ist-h-i/agent-spectrum-kernel/releases/tag/v1.1.0) · [npm](https://www.npmjs.com/package/@hiroshi.inoue/agent-spectrum-kernel/v/1.1.0)

## personal-v1.0.0 — Codex personal milestone

This milestone keeps the package manifest version at `3.0.0`; it is not a downgrade to package v1 or a claim that the broader Issue #202 fixed release gate passed.

- Documented the human-supervised Skill improvement cycle, measured candidate adoption, version activation, owned cleanup, and explicit recovery after interrupted lifecycle work.
- Reconciled the public README, saved demo and personal release scope with the accepted 31-task practical evaluation (24 normal + seven challenges).
- Preserved observed token/cost and runtime coverage limits, separate evaluation/adoption decisions, and the unverified Claude application boundary.
- Distribution uses the tagged repository source. No npm release, model rerun, or global configuration change is part of this milestone.

## Unreleased

Changes:

- Added the governed Evolution loop with exact parent/candidate and pre-result Portfolio selection binding, exact candidate-reserved experiment authority/factor/scope closure, six independent source-typed evidence dimensions, fail-closed causal and incomplete-evidence semantics, deterministic recommendation and action-proposal policies, exact separately trusted experiment/evaluation/human/lifecycle authority, shared-CAS application receipts, bounded human-approved canary mutation, exact rollback preservation, and explicit typed stops for missing Prompt v2 materialization or generic #197 projection.
- Added the evidence-conditioned Portfolio Manager with immutable shared-CAS manifests and full lifecycle locks, exact Registry/Asset/evidence/current-state closure, closed pre-result selection, deterministic typed failure outcomes, explicit assurance/exposure/budget controls, separate high-impact activation and rollback authority, exact history-preserving rollback, and Kernel-only/Adaptive ASK checked samples that leave frozen benchmark results unchanged.
- Added the shared-CAS AI Engineering Asset contract and immutable local registry for exact Skill, unrendered Prompt-template, and public evaluator-reference Assets, with candidate-only registration, closed lineage/dependencies, caller-supplied lifecycle authority, deterministic history and reference export, and a three-Asset candidate sample that remains separate from Portfolio activation and runtime use.
- Added evidence-backed epic admission and an externally current, deterministic Work Package Plan contract with typed DAG/scope/acceptance ownership, stack/integration/publication/review topology, exact plan-content and gate authority, canonical-and-byte-pinned r1/r2 lineage, executable Schema 1.2 revision 1 to revision 2 transitions with full-current-Schema or exact-pinned-legacy predecessor admission, non-whitespace exact-basis override evidence and full-gate definitions, context-owned approval evidence, revision-preserving lifecycle Work Package projection, 111 executed positive/negative fixtures, evaluator and dependency-artifact preflight, and fail-closed stale/tamper/transplant validation.
- Added local-first exact verification-evidence reuse with canonical no-replace CAS storage, Ed25519 producer attestation, trusted producer-pair requirements, ordered public/opaque argument identities without raw argv, evidence-resolved coverage plans, bounded transfer, and fail-closed tamper/privacy checks.
- Added a deterministic dual-runtime bundle for Claude/Codex projections, a shared normalized adapter runtime-event schema with runtime mappers and two-axis capability downgrade states, nine independently parsed same-fixture projection-conformance scenarios with fail-closed mutations, bounded coexistence/update/rollback/detach migration tests, migration guidance, and an evidence-bounded Checkpoint C handoff.
- Added Codex compact explicit-entry profile rendering from canonical Skill/contract revisions, self-contained critical fallback controls, upper-router elimination for fixed modes, requested/projected/load/applied evidence diagnostics, safe managed-prompt migration, and deterministic byte/route-depth fixtures.
- Added an optional lifecycle traceability contract with stable item/revision refs, collision-free item-level reachability and claim identity, all-required subject mapping, claim-type-restricted finding fields and stage-scoped blocker/risk closure, structured gap refs, claim-type subject validation, implementation-to-review and review-to-release examples, and non-empty exact-oracle validation for complete, partial, exempt, stale, malformed, disconnected, cross-contaminated, contradictory, omitted-finding, stage-boundary, and exact release-gap chains.
- Added execution, knowledge, and control plane metadata for every canonical Skill, explicit cross-plane transition guards, manifest-governed daily/organizational projection packs, Claude/Codex profile support, and validation for invalid assignments, packs, and route references.
- Made pack-profile shrink fail closed without `--prune`, derived selected/installed planes and pack identity from actual Skill sets, recorded custom overrides honestly, and added adapter capability stops for routes absent from `selected_skills`.
- Added the canonical lifecycle artifact contract for Requirement, Spec, Work Package, Verification, and Implementation responsibilities, including reference-plus-delta inheritance, compact/partial paths, contradiction stops, aligned skills/adapters, and eight validated workflow-chain scenarios.
- Added Checkpoint B2 with four hash-pinned medium-hard/hard benchmark fixtures, nested-workspace isolation, requirement-to-hidden-test scoring, frozen quality-gain thresholds, config-selectable execution, and a measured Kernel-versus-Full-ASK value report.
- Added a preregistered comparative benchmark for Plain Agent, Kernel-only, and Full ASK, including review and implementation fixtures, a bounded Codex runner, normalized results, evaluator rules, fixed thresholds, and a separate post-#179 checkpoint.
- Renamed project-facing branding to Agent Spectrum Kernel across repository metadata, README files, docs, and adapter descriptions.
- Added the Requirement-to-Rule Loop skills: `next-best-change-finder`, `requirement-grill`, `work-package-compiler`, `review-to-rule-compiler`, and `domain-rule-ledger`.
- Added `docs/ai/domain-rule-ledger.md` and `schemas/domain-rule-ledger-entry.schema.json` for evidence-status-labeled domain rules.
- Enhanced `review-domain-impact` to consume Requirement Contracts, Work Packages, domain rule ledgers, review context, and repository orientation evidence.
- Updated routing docs, adapters, validation, fixtures, and validation report for the new loop.

## v3.0.0

Purpose: reflect the layered routing, adoption, observability, reporting, and release-readiness architecture now represented in the package.

Changes:

- Bumped `manifest.json` from `2.3.0` to `3.0.0`.
- Added `operating-mode-router` and `docs/routing-model.md` so the system first separates delivery/quality, adoption/bootstrap, observability/metrics, and operation/automation.
- Added `project-adoption-pack-generation` for first-time repository or team rollout.
- Added `skill-effectiveness-evaluation` for one-task workflow retrospective evaluation.
- Added `skill-adoption-metrics`, `docs/metrics-event-contract.md`, `docs/ai/skill-adoption-metrics.md`, and adoption report templates for opt-in adoption measurement.
- Added skill group metadata to `manifest.json` and validation coverage for unclassified, unknown, duplicate, invalid, and unsupported multi-group skill entries.
- Added `release-readiness-gate` for release package readiness checks across scope, validation, migration/data, rollback, rollout controls, monitoring, post-release verification, customer impact, communication, approvals, and residual risks.
- Added `angular-implementation-architecture` as the first concrete stack implementation overlay for Angular-specific implementation constraints and verification supplements.
- Added `review-architecture-impact` as the dedicated structural and boundary review gate.
- Routed review architecture impact through the new gate while keeping detailed boundary mechanics in `application-boundary-architecture` and durable architecture records in `adr-review`.
- Removed the legacy code review compatibility adapter and standardized review entry points on `review-router`.
- Added layer-aware final merge decisions to `review-final-merge-gate`, including layer summaries and upper-layer precedence over mechanical passes.
- Added `review-context-generation` and `docs/ai/review-context.md` for durable review context with evidence-status-labeled claims.
- Added `implementation-context-generation` and `docs/ai/implementation-context.md` for durable implementation context with evidence-status-labeled stack, command, pattern, boundary, overlay, stop-condition, and update-trigger claims.
- Added `review-output-quality` for human, system, AI, and generated output review.
- Added `review-adversarial-risk` for noise-controlled severe failure-path review.
- Routed output-quality and adversarial-risk signals out of `review-ai-quality` and into dedicated review gates.
- Added onboarding docs for quick start, prompt recipes, glossary, usage, workflow examples, and skill matrix guidance around the expanded routing model.
- Clarified that implementation uses a Verification Contract, an Implementation Contract, optional project/stack overlays, and evidence handling.

## v2.3.0

Purpose: add a framework-agnostic application boundary workflow for architecture decisions that are too concrete for ADR-only routing.

Changes:

- Added `application-boundary-architecture`.
- Routed unresolved boundary, dependency direction, state ownership, external I/O, DTO/error trust boundary, async lifetime, feature public API, usecase/repository/port/adapter/mapper, ID boundary, and architecture guard decisions to the new skill before returning to the normal implementation route.
- Updated manifest, README files, usage docs, workflow examples, skill matrix, custom instructions, and validation report.

## v2.2.0

Purpose: add a non-evaluative MR documentation workflow that turns merge requests into reusable specification context.

Changes:

- Added `mr-readme-generation` for creating MR-specific README documents.
- Routed MR README / specification understanding tasks separately from PR review and merge decisions.
- Added usage guidance and an example for MR README generation.
- Updated manifest and validation report for the new skill.

## v2.1.0

Purpose: split PR/code review responsibility so automated checks, AI quality review, domain impact, and final merge decisions are explicit.

Changes:

- Added `review-router` for selecting required review gates.
- Added `review-automated-gate` for formatter/linter/typecheck/build/test/CI evidence.
- Added `review-ai-quality` for AI-assessable implementation review without final approval.
- Added `review-domain-impact` for business rules, state semantics, workflow, responsibility, and operational meaning.
- Added `review-final-merge-gate` as the only gate that emits final merge decisions.
- Updated README, usage docs, workflow examples, and routing tables to use the new review model.

## v2.0.0

Purpose: raise the set from a usable v1 baseline to a personal/internal-use target of 95+ across kernel design, skill separation, safety, verification, review, evidence, and handoff quality.

Changes:

- Added kernel `Safety and External Effects` section.
- Added kernel minimal skill routing table.
- Added `risk-gate` skill.
- Added `controlled-implementation` skill.
- Kept v1 skill names where possible to reduce migration friction.
- Strengthened all skills with exit criteria, output contracts, and failure modes.
- Added Japanese usage guide.
- Added workflow examples.
- Added quality rubric.
- Added project overlay template.
