---
name: traceability-visualization
description: Visualize project models, open questions, decisions, Wiki, GitHub Issues, implementation and tests. Show complexity and contributions by feature, importance and time. 「論点を見せて」「判断待ちの推移」「この判断の後どうなった？」を論点ベースから図にする。 「モデルをビジュアライズして」で全体像や変更の影響範囲を図にする。設計相談では未認識の論点を調べ、選択肢と影響、採用根拠と再検討の範囲を示す。
---

# Traceability visualization

## Purpose

Help a reader identify what governs a change, which checks apply and where evidence is missing.

## Process

For every HTML visualization, pass `--lang` explicitly. Honor the requested output language first, otherwise use the requester's language. “Visualize the model” uses `--lang en`, “モデルをビジュアライズして” uses `--lang ja`. Do not infer the language from the repository, these instructions or the machine. For other languages, prepare the [translated labels](references/product-evidence.md#language) yourself. Keep source text, decision records, identifiers and paths intact.

**For a request to visualize the model or show the topic base, unresolved questions, follow-through, product or department data**, follow [product evidence](references/product-evidence.md) and finish there. Deliver a link to the standalone `work.mjs wiki --format html --lang <tag>` report, starting at the whole project even during a change. Use that same generator for the map, timeline, developer breakdown and comparison. Choose the initial mode and filters from the request, keeping other follow-up conditions. Honor explicit requests for just a table or data. Check the rendered result, sources, counts and gaps. Surface conflicting guidance without asserting a decision. Keep queries read-only, use aliases by default and leave staffing and assessment to people. An explicit design consultation uses the decision workflow below.

For initial project analysis, reanalysis, history setup or when the project has enabled `.ask/config/project.json`, use [development history](references/work.md) and [the project tool](references/work.mjs). Start from the Wiki. Read `work.mjs wiki` for `topic_base.active`, model and GitHub links and warnings. Resume by task and path before implementation. Keep topic IDs, external tickets and warnings distinct. Compare the affected promises with the final behavior, including unmarked differences, and recheck the original sources before clearing a warning. Keep reviews read-only. In ordinary writable work capture material questions at discovery, including later triggers, and pending decisions before returning to the human. Link follow-through with `topic_id`. Use the existing model sources and the same topic IDs across sessions.

When an operation needs additional context, use the [optional context query](references/context-guide.md) to locate sources. Skip it when common instructions and nearby evidence suffice. For a trusted profile use `--context` with compact bulk results for a small, closely related scope or selective retrieval for sparse or uncertain coverage. When the BEM term is unknown or an exact search misses, request `"view":"vocabulary"` with the operation and any known namespace, domain or kind. Show the relevant registered choices to the agent, choose by meaning and submit the chosen entry’s `query` to retrieve evidence. Verify required references across pages and investigate gaps directly. Retain only relevant references in the existing task context.

Use `scripts/semantic-id.mjs` from the ASK core for `semantic-id/1`. Search the current sources for the same responsibility before calling `formatId({ domain, subject, kind, qualifier })`. For instance, `order__confirmed-total--requirement` and `order__confirmed-total--specification` share a subject. Only explicit references connect them. Keep namespace, item slug and observed revision separate.

For [decision support](references/decision-guide.md#investigate), start with a real input or changed assumption. Trace what the user or operator would experience through the current promise, consumer, checks and available operating evidence. Look for a consequential difference the request missed. Compare with existing issues, decisions and counterevidence. Reuse a match. A known violation needs repair, a missing fact needs investigation. Propose only the remaining choice, without filing it automatically.

Compare viable options including keeping the current behavior or waiting. Show who bears the loss, how hard recovery is, what can continue and the cost of delay. Name the fact that would change the recommendation and its principal disadvantage. Ask the authorized owner only when a choice matters now. Stop when further research cannot change the next action. Acceptance of risk, deferral and declining work remain human choices.

When a trusted [topic source](references/context-guide.md#topics) is available, pass `--topics` with a focused operation at task start, after a prerequisite changes or during review. Use `checkpoint` to recover missed follow-ups. Preserve the same topic ID when resuming. Recheck scope, revision and prerequisites against current sources. A deadline, suggestion or query result cannot authorize a decision.

Track the decision and its follow-up work separately. For a decision, report its status and decision owner first. Keep adoption on hold if there is only assent or a prerequisite is missing. Record what would lift the hold and who can investigate it now. For a fact check, name the investigator and the observation needed. Revisit only dependent work when new evidence arrives. A pending source edit leaves a valid choice settled. Keep action and owner fields consistent with the topic being answered.

For independent additions run `node traceability.mjs profile.json --additions proposals.json` against the latest base with an array of `{namespace, record}` entries. Review matching titles and conflicting definitions with the owner. Reuse an identical definition once and validate the combined tree after resolving Git conflicts. For a diff only, `decision-impact.mjs --before base.json --renames pairs.json` accepts one-to-one pairs with exact `from` and `to` refs and a `reason`. Update all current references at their sources.

1. Identify the question, projects and revisions. Check the existing project profile and the authoritative records. For an ADR inventory alone use the bounded ADR command in the [guide](references/guide.md). For dependencies or coverage, name the expected components, test inputs and missing repositories explicitly. Use a temporary profile when no permanent setup was requested.
2. Inspect paths and evidence before using the local [report tool](references/traceability.mjs). Run it with Node 24 on trusted local inputs. Never run application code to discover tests, upload data, include raw requests or credentials, or overwrite source documents. Use a new output path outside the input scopes.
3. For a change, inspect both revisions and follow changed records through their dependents to specific checks. Verify the sources, actual assertions, environment and current execution evidence before drawing a conclusion. Preserve unknowns, including unsupported formats and incomplete project coverage. A linked test or a passing cell cannot establish agreement, sufficient coverage, or release readiness.

## Development graph

With a project-approved root `.ask/models/profile.json` and this skill selected, follow the [development graph guide](references/development-graph.md). During implementation, maintain in-scope records, test annotations and code bindings from the task’s actual decisions. Reuse existing IDs. Record unsettled intent as proposed only where authorized. Inspect changed C4 scopes and keep missing links visible. Never promote decisions or write reusable knowledge implicitly.

After successful verification of an ordinary writable implementation, run this skill’s `node <references>/traceability.mjs --sync-graph` at the project root unless the runner owns refresh. Check the summary and report material gaps. Skip writes on review, read-only, stopped, failed and scoped risk runs. Keep the same profile throughout. Use the profile for fresh vocabulary and context queries.

## Design reasons and changes

For “why this way?”, “can we change it?” or conflicting checks, use the [decision guide](references/decision-guide.md) and [decision tool](references/decision-impact.mjs) if the relevant records exist. Start with the smallest versioned item. Derive a temporary change from the request and source fingerprint. Compare explicit alternatives only. Separate a change in outcome from a reassignment of responsibility or a refactor. If unclear, inspect first. Never infer intent from keywords, a test result, or the current implementation.

- State the required property, whether a source specifies the means, the adopted decision, a counterexample or viable alternative, and what would reopen it. Cite the applicable item and revision. Show assumptions and unconfirmed links separately. A team owner alone cannot authorize an exception.
- Preserve competing bases, dependencies from both sides of a diff, missing consumers and checks. Verify actual callers, tests and runs outside the declared scope directly. Ask only about material unanswered decisions. Continue independent work and avoid repeated questions while evidence is unchanged.
- For a settled decision, hand off edits, invariants, checks and pending authority to existing scope and verification fields. For changed or missing links show the exact suggested source diff, rationale, contrary evidence and affected checks. Update canonical records only within authorization after the decision. Recompute from the new sources. Never turn generated output into a decision or evidence.
- If the inputs are informal, give a sourced explanation and mark possible links as proposals. Do not require a profile, a new ledger or bulk backfill. A routine edit with no disputed dependency needs no extra step.

## Output

Give the reader the report location, scope, important discrepancies, responsible owners and next checks. Return conflicts to the relevant decision owner. Keep existing requirements, ADRs, Spec refs and evidence authoritative. Never select a winner by priority or date. The report cannot approve changes, reduce required checks or replace a review.
