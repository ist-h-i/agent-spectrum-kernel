# UI capability connection

The current ASK workflow owns the task. `ui-ux-design` establishes direction and records design decisions, `ask-ui-build` implements and refines them, and `ask-ui-review` inspects the resulting interface. For Japanese content these phases use `ask-japanese-writing` when selected, in the context of the control, its target and its state. These are supplements. Selection alone proves neither use nor independent review.

## Availability and scope

- Check the current adapter's `selected_skills` before using each ASK skill, including direct calls. Without adapter state require evidence from the active environment. Never infer availability from a directory. Read the relevant selected skill. Skip unselected optional aids. For a required or explicitly requested missing ASK skill, use `capability_missing` for its dependent work. Name the skill, the effect and a supported option such as reviewing a `daily` setup plan. Never change installed choices implicitly.
- Respect the project's design owner, terms, tokens, generators and mandatory procedures. Use the selected ASK skills and their own references directly. Do not search for personal skills or fetch a design library as a default step. When the request or project specifies an additional procedure, confirm its scope and use it only there. An installed personal skill alone is no such instruction. Do not claim invocation of an unselected skill or duplicate a procedure already performed.
- Only when an **external** procedure is required by the request or an adopted project contract does its absence block dependent work. Use `blocked` for confirmed absence, `insufficient_evidence` for unknown availability or missing observations. Record the owner, evidence and exact scope in existing Execution Envelope `evidence_status.checked`/`missing` and `stop_reason.details` where applicable. Give the next check and continue independent work. Never substitute a generic coding capability for required expertise.

## Scoped request paths

| Request | Applicable phases | Boundary |
|---|---|---|
| Design or contract only | `ui-ux-design` and any adopted contract procedure | Return scoped decisions or a versioned contract. No build or approval claim. |
| Build from a contract | Verify owner, revision, inputs and acceptance, then `ask-ui-build` and affected `ask-ui-review` checks | Resolve stale, conflicting or missing consequential decisions before the dependent build. |
| Compose a static page | Establish the reading order and visual direction, then use only requested phases | Check the opening, transitions between sections and applicable reflow or print. Do not add interactions to satisfy a workflow. |
| Create or change an interface | Establish or reuse decisions, then `ask-ui-build` and `ask-ui-review` | Use the same decisions and artifact identity throughout. |
| Local adjustment | Reuse components and tokens, record the change and inspect the affected rendering and state | No mandatory new JSON contract, persona, app-wide redesign or full checklist. |
| Review only | `ask-ui-review` using the raw artifact, task and available decisions | Report findings and evidence limits. Do not silently edit. |

Explicit requests for one phase do not authorize later phases. A missing private contract still allows a task-based critique of an available screen. Contract-only review can assess the specified behavior and criteria without claiming runtime verification.

## Contract handoff requirements

For consultation keep decisions inline unless saving was requested. When a versioned contract is adopted or requested, use the producer's format and available validator. For a new reusable system without a design owner, establish one authoritative source using project conventions. Mark proposed choices. Do not impose a particular schema or generator.

For formal handoff identify artifact ID, format version, observed revision, source evidence for users/use cases and constraints, unknowns, and acceptance criteria. For local decisions without a formal contract, retain the task/decision reference, affected scope and observed artifact instead; do not manufacture a contract just to fill identity fields. Applicable decisions cover:

- component geometry: dimensions, spacing, alignment, control/icon placement and content density;
- action priority, information hierarchy, grouping and placement;
- first information to notice, text roles and wrapping, alignment anchors, section rhythm and imagery in relation to the task;
- for a composition choice, the chosen sketch or arrangement, a material tradeoff, the relationship to preserve across states and the variation allowed at other sizes;
- tokens and their component bindings, rather than token values alone;
- interaction states, transitions, actual action effects, feedback and consequence/recovery limits;
- draft/baseline ownership and retention boundaries, commitment/validation behavior and result-to-input revision relationships when applicable;
- responsive behavior with evidenced viewport/device assumptions;
- observable static and interactive verification criteria.

Missing source facts remain unknown. Dense workspaces and spacious product introductions can both be appropriate. One screen/one purpose and reduced decoration are contextual options, never unconditional bans. An existing contract is not a quality ceiling: report observed design gaps without inventing a violated requirement, and revise adopted decisions within the authorized scope. A numerical overall score never substitutes for acceptance criteria or discharges an unresolved material defect.

When the project owns tokens or generated views, reference that owner and revision. Validate aliases, bindings and generated outputs with the adopted tools. Keep the selected revision consistent across design, implementation and review. Verify the source identity before relying on a mapping. When changing decisions, update the affected ones, follow the owner’s revision policy and regenerate only its owned outputs. Resolve aliases to primitives and check semantic roles, component bindings and scenarios. Check for cycles, unresolved references and unintended name collisions. For example, if a palette generates CSS, change the palette and check the controls that consume its roles. Avoid a second editable palette or a feedback loop through generated files.

For editable values establish whether blank or whitespace-only input is valid, what is normalized, when feedback appears and which draft survives. Link the reason to a scenario. For example, compare the untouched value, spaces and a rejected replacement on returning to the field. Resolve consequential gaps at their owner. Label a reversible choice in a mockup as a proposal. Do not invent production validation for a prototype.

Link each applicable UX obligation to its ASK principle/pattern, adopted contract item or scoped decision, implementation location when available, and verification evidence. Reuse stable local item IDs when formal trace is required; a local adjustment can use the existing task reference and affected locations. Record `not_applicable` with a reason where needed; do not fabricate coverage. At review, required unimplemented or unobserved links remain gaps. Existing lifecycle and verification artifacts retain their authority; these links supplement them rather than duplicating them.

| ASK concern | Contract / implementation obligation | Verification evidence |
|---|---|---|
| goal and task sequence | sourced task, action priority, completion and next action | rendered hierarchy and exercised task path |
| information | required meaning, grouping, density and labels | actual screen at supported viewports |
| visual finish | intended first reading, composition, type, spacing and component relationships | compare the target with the rendered result at matching content and sizes, then inspect the details |
| graphics and playback, when present | data, scale, selection and what a given instant means | check independent expected values against marks, labels, controls and accessible equivalents after reflow or seeking |
| interaction and feedback | geometry, signifiers, states, transitions and actual action effects | screen plus exercised controls and resulting visible/underlying state |
| draft continuity and status | distinct working draft, acknowledged baseline and view state | context change/return and rejected save retain work; completion does not mark newer edits saved |
| state replacement and derived truth | validation before commitment, supported apply semantics and source revision linkage | real controls apply valid state, reject invalid state without mutation, and expose stale results when relevant inputs change |
| inclusion | equivalent paths and meaning beyond single cues | keyboard/focus and applicable access checks |
| reversibility | cancellation, actual undo, compensation and limits | underlying state before/after the action |
| partial failure and blocking | dependency boundary, retained input and scoped retry | exercise independent/foundational failure and retry |
| continuation | preserved location/work and next step | exercise completion and navigation |

## Review evidence and known regression probes

During implementation, inspect a representative rendered whole screen before polishing controls, then refine the relevant components and states before review. For nontrivial delivery, use an actual separate reviewer with the raw task/artifacts and adopted decisions, without the implementation conversation, expected verdict or a list of defects to find. If independence is unavailable, report self-review and its limits. Review-only requests do not authorize repairs.

For implemented UI, the reviewer using `ask-ui-review` must inspect actual rendered screens and exercise applicable interactions independently of the implementation's own claims. Record target/revision (or public URL and observation time), viewport, inspected state, action, observed result, evidence reference and reviewer independence. Observe whole-screen scan order and density, representative component details, then task/state transitions. Inspect the actual image. A filename or DOM extraction cannot establish its appearance. Check relevant narrow layouts, long or localized content and text enlargement without requiring a new fixture, report directory or exhaustive matrix. On public sites, stay within authorized non-destructive operations.

Keep visual finish, task usability, wording and functionality on separate evidence. Screenshots support static claims only. Missing runtime access limits interaction judgments. Source inspection, mock fixtures and passing automated checks do not replace actual-screen review. Keep UI observations as evidence for the existing gates, including `review-output-quality` when applicable. ASK retains its own gate statuses and final merge authority.

For stateful work, use `working-state.md` to select a representative running task path and the relevant loss-of-work, commitment or freshness boundary. Observe the actual control's effect as well as its feedback; a displayed confirmation or success message is not the effect. Select from the authorized task and adopted decisions, without prescribing an expected review verdict. Keep the decisive observations in the existing evidence record; do not require every example or a second report.

Use the relevant parts of these visual and interaction probes when the controls are in the affected scope; omit absent concerns:

- Select control: inspect the arrow's trailing space, arrow/text separation, clipping and alignment at supported widths, with long labels and applicable focus/disabled states; exercise keyboard selection. State the intended trailing inset and text reserve in applicable design decisions. Text clearance or CSS padding does not measure a native arrow's edge clearance. If exact geometry is unavailable, keep dimensions unverified while reporting visible crowding and its relation to neighboring controls; do not replace native semantics solely to make measurement easier.
- Editable table: inspect relative prominence of primary edit/save versus secondary/cancel actions, row/column/control alignment and dense/narrow layouts; exercise edit, save, cancel and error states and verify retained data/input. Bind the judgment to evidenced action priority and geometry rather than taste.

For each finding, connect the observed location/state and relationship to its reading or interaction impact and repair direction. Distinguish a contract violation, visible design weakness and optional aesthetic alternative. Neither a working click nor a missing pixel measurement dismisses an observed finish defect. Do not impose a finding quota or mechanically reject large headings, dense lists or cards. Read Japanese labels and feedback with their actual target, value, position and changed state; unclear structure is not repaired by adding explanation alone.

This connection specifies verification obligations. It does not prove measured ASK effectiveness or certify the quality of an unobserved product.

## UX supplement

If the selected workflow needs structured detail, use only relevant entries in the existing record. Omit irrelevant fields or explain why they do not apply. Keep unknowns explicit.

```yaml
UX supplement:
  user_context:
    user_goal:
    usage_context:
    known_constraints:
    capability_or_environment_considerations:
  task_model:
    page_or_flow_goal:
    primary_action:
    completion_state:
    next_action:
  information_model:
    required_information:
    secondary_information:
    omit:
    language_required_for_clarity:
  interaction_model:
    affordances_and_signifiers:
    state_semantics:
    action_feedback:
    transition_behavior:
    consistency_expectations:
    direct_manipulation:
    equivalent_interaction_paths:
  inclusion_constraints:
    single_cue_dependencies_to_avoid:
    error_prevention:
    recovery_paths:
    input_and_effort_constraints:
  resilience_and_consequences:
    action_reversibility_and_limits:
    pre_commit_consequences:
    failure_boundaries_and_dependencies:
    safe_remaining_content_and_actions:
    partial_failure_and_freshness_feedback:
    scoped_retry_and_recovery_refs:
    blocking_conditions:
  applicable_patterns:
  anti_patterns:
  implementation_constraints:
  verification_scenarios:
  stop_conditions:
```

Each verification scenario names the inspected state and observable relationship. For interactions, add action/input, expected visible and underlying state, and applicable recovery/continuation result. Keep design decisions in the existing information model and implementation constraints rather than creating another schema.
