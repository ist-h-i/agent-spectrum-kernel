# Human-supervised instruction improvement

This opt-in reference path composes the existing instruction Registry, Codex
generation connector, retained external runner and normal setup installers. It
does not change the formal Evolution certification, its evidence dimensions or
its application-receipt type. A candidate does not need to win to finish a loop.

The standard evaluation path has two human judgment types. A separate opt-in
[reference-evidence path](instruction-loop-reference-evidence.md) keeps an unrun
standard evaluation unchanged and requires a fresh reference-use judgment before
the existing adoption judgment. External evidence never authorizes adoption by
itself.

The two human judgment types are:

1. Approve or reject an exact public Eval packet before any evaluation starts.
   The packet binds candidate, automatically selected cases, public input
   digests, repetitions, both conditions and runtime identity.
2. Approve or reject the reported change and exact normal-owner application
   plan. A later restoration is another occurrence of this same change judgment,
   with its own exact packet; an earlier approval cannot authorize another target.
   When no application owner has been selected, explicit `normal_target: null`
   instead presents a result-review packet without an application plan. Approving
   that result does not authorize installation.

Between these stops, `advanceSupervisedInstructionLoop` automatically invokes
generation, registration, public-catalog case selection, one trial at a time,
reporting, and normal application planning. On change approval it invokes exact
apply, Registry version activation, owned-staging cleanup and final reporting.
On either rejection it retires the unused candidate, cleans owned staging and
reports completion. It does not finish at `decision_declined`.

An explicitly unselected owner is a result-review-only run. After reporting it
stops at `awaiting_result_review`, without invoking plan or any owner operation.
Result approval or rejection finishes with `result_approved_retained` or
`result_rejected_retained`; both retain candidate materializations and evidence.
Eval rejection in this mode also retains them: without an owner boundary, the
host cannot establish the existing disposal preconditions. No fake owner path
is needed or created. Target-bound runs keep the existing apply/reject/cleanup
behavior. A nonexistent string path is still a target error, not an implicit
request to create an owner or switch to result-only mode.

The public case selector ranks changed-instruction coverage, domain diversity
and previous observed cost. People review its result. It never reads private
answers or pretends these observed cases are a holdout. The legacy single-Asset
generation worker still supports its v1 fixed Markdown inventory. The concrete
Full/native profile instead uses `instruction-loop-full-candidate.mjs`: one
provider response can revise multiple selected canonical Skills and add/remove
their Markdown references. It makes an independent local Git version, refreshes
derived bindings through the existing adapter-fixture writer, and uses the normal
kernel/Codex installers to render the entire Full layout. Mirrors, owner state,
executables, tests and grading data cannot be model-authored changes. Only selected
public Skill Markdown, an explicitly opted-in review contract described below,
and a bounded goal enter the generator input; the executable checkout and private
evaluation resources remain operator-side.

The Full provider uses the existing Codex process transport when separately
authorized. The model-free provider reads a pinned response fixture. They are
distinct execution kinds; fixture results never establish live model quality or
performance. Ordinary transport does not itself prove effective read isolation.

## Host transport and execution

`instruction-loop-command-runtime.mjs` executes fixed, pinned, host-owned argv
without a shell. Each worker receives an immutable request path and a fresh
result path. It publishes `{request_digest, status, output}` itself before exit.
This connects real execution, rather than just recording intended operations.
Workers must durably report results and inspect their original runner receipts.
Commands, source pins, destinations and owner authority are executable local
configuration, never values selected by generated text or imported CAS claims.

The existing external trial runner remains responsible for CLI, permissions,
fresh conversations, task isolation, timing, retained answers and available
usage. A trial worker wraps that runner and returns process closure plus the
original receipt references. The controller imposes no child/history/model
matching rule, timeout or usage-completeness prerequisite. It cannot start the
next root until the previous worker provides `ready_for_next_root: true`.
Known failures with confirmed closure enter the report; unknown process state
stops automatic launches. Missing usage stays null. Cached input is a subset of
input, and observed child counters do not establish complete hierarchical usage.

The standard Codex task adapter preserves all reported errors. A recognized
WebSocket idle-timeout `Reconnecting... n/5` notice is recorded separately as
recovered only when a later `turn.completed` follows it and the local invocation
closes cleanly with exit code zero. Fatal, authentication/approval, unrecognized
or subsequent errors, timeouts and uncertain closure do not use this exception.
This establishes transport completion, never task quality or runtime acceptance.
The behavior applies to newly prepared adapters; existing pinned runs and their
receipts are not rewritten or automatically replayed.

The concrete native adapter retains the original control's conservative closure
flag. A failed root for which that control does not issue readiness remains stopped;
the adapter does not rewrite its completion record or silently relaunch it.

### Claude Code practical trial configuration

In a `component_practical_instruction_loop_profile_v1` with `adapter` set to
`claude_code`, replace the caller command in both practical conditions with the
same `claude` options. Use an absolute path to the trusted CLI binary and pin its
SHA-256 digest. Use the installed undecorated version in `context.cli_version`
and the same `model` and `reasoning` in the condition context. The baseline and
candidate environments must declare the same CLI version and model. The example uses
the repository's minimum supported restricted CLI version. Replace the example
model, path and digest with the operator's own values. Use a versioned model ID
such as `claude-sonnet-4-6`.

```json
{
  "context": {
    "cli_version": "2.1.318",
    "model": "YOUR_APPROVED_MODEL",
    "reasoning": "low",
    "platform": "darwin-arm64",
    "global_context_ref": null
  },
  "claude": {
    "executable": "/absolute/path/to/claude",
    "executable_digest": "sha256:REPLACE_WITH_BINARY_SHA256",
    "model": "YOUR_APPROVED_MODEL",
    "reasoning": "low",
    "task_file": "task.md",
    "timeout_ms": 120000
  }
}
```

Include the shared task file in every frozen public case inventory. The Claude
port rejects condition-specific task prompts. Use single-stage
cases whose work can be done with file tools. A separate pinned grader can run
the case checks after the trial. Keep grader files and expected answers outside
the public case and projected instructions. Candidate authoring can use the Component
external-host handoff or existing assets. Run `readiness --profile PROFILE` to
inspect the route, then use the normal case-approval flow. At execution time the
host must supply `ANTHROPIC_API_KEY` locally. Bare mode skips subscription login
and OAuth credentials. [Claude Code bare mode](https://code.claude.com/docs/en/headless#start-faster-with-bare-mode)
Keep credential values outside the profile and case files. The adapter checks
the executable digest and version before sending the task. ASK removes these
Claude credential variables from separate authoring, grading, recovery and
inspection processes in this route.

The Claude provider receives the approved public task and projected instruction
workspace. ASK requests restricted print mode and a fresh private configuration
directory, with file tools and the Skill tool allowlisted, and session persistence,
shell, agents, browser, and MCP disabled. The boundary relies on Claude Code's
[CLI options](https://code.claude.com/docs/en/cli-reference) and
[file-tool permissions](https://code.claude.com/docs/en/permissions#block-file-tool-reads-and-writes-outside-the-working-directories).
With `--add-dir`, bare mode can load Skills from the trial directory, but omits
the available-Skill reminder and skips automatic loading of custom commands,
agents and `CLAUDE.md`. Do not use this route to measure those surfaces or infer
Skill invocation from the projected files. Live tool enforcement and Skill use
require separate host evidence. [Bare mode](https://code.claude.com/docs/en/headless#start-faster-with-bare-mode)

The retained provider receipt contains the structured summary and available
usage and model IDs. A completed CLI call reporting only models other than the
configured ID is retained as a closed task failure and skips grading. Missing
model IDs remain unknown. For Claude input totals, ASK adds uncached input, cache writes
and cache reads when all three are present. Missing components remain unknown.
The receipt describes transport completion and the grader supplies quality
evidence. Reopen the saved run with `status --root RUN` without dispatching a
provider. Initial coverage is the Component task port. Authenticated acceptance
and automatic Full profile dispatch are tracked in [Issue #315](https://github.com/ist-h-i/agent-spectrum-kernel/issues/315).

Verification contract `claude-component-practical-trial-verification@1`
covers the supervised case and change approvals, dispatch and independent grading
in a software fixture, missing usage, pre-dispatch refusal, uncertain closure and
offline status. Real-host tool behavior and operational acceptance require an
authenticated run using approved public inputs.

The CLI takes a host-owned config containing `policy` and `runtime`:

```sh
node scripts/supervised-instruction-loop-cli.mjs advance --root RUN --config CONFIG
node scripts/supervised-instruction-loop-cli.mjs status --root RUN
# The host supplies a real human decision for the displayed packet digest:
node scripts/supervised-instruction-loop-cli.mjs advance --root RUN --config CONFIG \
  --decision approved --packet SHA256 --reason 'Owner approved the displayed packet'
```

`--decision rejected` performs the corresponding rejection branch. Model workers
also require `--allow-model-calls`, reflecting pre-existing execution permission;
this flag does not bypass the Eval stop. It must not be supplied for work whose
model-call budget is exhausted. `--request-restore` constructs a new change
packet after a successful application. It never means approval to restore.

At a result or change gate, `--decision deferred` records a human deferral and
leaves the same packet pending. It does not consume approval, retire or clean a
candidate, or dispatch workers; a later decision must match that packet. Eval
approval cannot be deferred through this flag. A saved result approval cannot
be transplanted to a selected owner: policy drift is refused. To later select an
actual owner, initialize a separately recorded historical-import review with the
verified completed trials, generate the exact owner plan and obtain its change
approval. Never rewrite the original journal or replay its consumed failed job.

The runtime has ten stage bindings: `generate`, `register`, `select`, `trial`,
`report`, `plan`, `apply`, `version`, `cleanup`, `restore`. All are required;
there are no silent no-op defaults. Shipped workers connect existing Codex
generation, Registry publication/lifecycle, public selection, and normal-owner
plan/apply/restore/cleanup. `instruction-loop-native-configuration.mjs` supplies
all ten concrete bindings from one pinned profile, using
`instruction-loop-native-worker.mjs`; trial/report ports are now connected.
Native preparation rebases existing own/peer paths and retains the original
runner, control, monitor and prompt. The legacy control's host-root depth is
checked before allocation so monitor rebasing cannot select another workspace.
Use a sibling of the template preparation directory for `native.root`.
Before allocating evaluation work, Full context comparison also checks that
supporting files, file modes and selected capabilities agree. Only the selected
canonical/mirrored Skill edits, the explicitly paired review contract, regenerated
owner metadata and prompt hash bindings may differ. Missing support files cannot silently become an efficiency
gain. The comparison summary is part of the first approval packet.

The reference report worker verifies retained records and fixed judgments,
reports pairs, time, root/observed-child counters and actual child model/effort
metadata, and preserves missing components and hierarchy uncertainty. Unknown
quality stays Unknown; a reference report is not formal admission. Worker
interruptions are separate from the actual root outcome. There is no replacement
trial runner or grading standard. Pin the worker and the actual relevant source
closure, not unrelated plugin caches. The host must establish execution and
owner authority; a JSON file saying it is trusted grants none by itself.

## Normal owner and versions

`instruction-loop-normal-owner-worker.mjs` uses the reviewed source checkout's
existing `ask-setup` exact plan/apply contract. It does not pass a reference
recommendation as an `evolution_application_receipt`. Source and target identity,
source replay, conflict checks and installer verification remain in force.
Planning has no target mutation. Apply requires the actual second decision.
The source/target/staging paths are fixed by the host and must be disjoint.
Before loading any candidate executable, planning checks the registered source
root, generated Git revision, clean state and owned manifest. The resulting
candidate binding is carried in the exact plan and checked again before apply
and restore. A report from one measured candidate cannot silently authorize a
plan for a changed checkout. Historical unbound preview plans must be replanned;
they are not retroactively treated as bound approvals.

Version activation, historical restoration and retirement use existing Registry
lifecycle APIs and external owner/rollback authority. Physical normal installation
and Registry lifecycle are separate recorded operations. They are not an atomic
transaction: a partial failure preserves both records and stops for inspection;
it cannot claim that both succeeded or blindly undo an unknown partial apply.
Restoration refuses changed installer source or a changed target and uses the
standard reverse installer rollback, then checks baseline managed identities.

Cleanup compares a privately owned manifest and deletes only the listed,
unchanged staging files. It refuses symlinks, undeclared changes, source/owner
overlap and active-candidate retirement. It preserves the manifest, immutable
CAS history, Git history, reports and original trial evidence. Logical retirement
plus deletion of owned materializations is not global CAS garbage collection or
permission to delete shared source branches.

For a new Full version, the native worker archives the independently owned Git
checkout locally. Rejection first requires Registry retirement and confirmation
that the scoped owner is not running the candidate, then checks the owned source,
archive and Full-snapshot hashes before disposing of those private materializations.
The archive and CAS evidence remain. Original/shared source repositories are never
cleanup targets. These private versions belong to one host profile and scoped
owner; do not reuse them as shared source checkouts. Already absent staging files
are recorded separately from files deleted by the current cleanup.

## Resume and evidence scope

An append-only, digest-chained journal reserves each operation before dispatch.
On resume a consumed operation is inspected, never dispatched again. A worker's
durable exact-request terminal result continues the pipeline. Missing/partial
results remain uncertain. A dead coordinator lock can be recovered, but does not
prove its child stopped; a live/reused lock PID or uncertain lock is a stop.
This is at-most-once dispatch with honest uncertainty, not exactly-once side
effects or power-loss transaction guarantees.

The native runtime's read-only `inspect_argv` can recover a consumed trial from
the original control's completion, process closure, retained archive and CLI
events. It never calls launch or a model. Inspector failures retain diagnostics.
A worker interruption remains in the report even when the native root completed
normally. CLI counters can remain usable when the runner's secondary counter copy
is missing; absent components stay null, while contradictory or malformed records
are still rejected.

## Paired review contract opt-in

A new Full profile may set `generator.reviewFindingContract: {skill: "review-router"}`.
The named owner must be a selected Skill. This closed setting permits exactly
`docs/review-finding-contract.md`, not other documents, schemas, executable files,
or arbitrary supporting assets. Existing profiles and saved packets are not
rewritten; leaving it unset retains Skill-only authoring.

The existing tracked contract enters generation input with its exact bytes and
digest. It can be rewritten, never deleted. A contract change requires an actual
Markdown change in that same owner Skill. A contract-only response, including an
identical Skill write, is refused before candidate, installation, staging, or
Registry allocation. An unchanged response remains a real no-op.

On a changed owner revision, the contract becomes part of that Skill Asset's
content inventory and digest. The Full projection maps it once to its canonical
`docs/` path rather than treating it as unowned support. Inherited owner revisions
retain this binding across cycles; dropping the opt-in cannot silently strip it.
All other supporting context remains fixed. Trusted derivation writers cannot
alter this authored contract, even without source-validation opt-in.

Source publication plans list the contract as a canonical change with exact
before/after digests and the same base/tree pins as the Skill. Both human decisions,
owned evidence, normal publication checks, and separate model-call authorization
remain unchanged. This capability does not itself revise review policy, Finding
schema, scoring, or judgments, and does not establish practical effectiveness.

## Full/native profile

`createNativeInstructionLoopConfiguration(profilePath)` returns the controller's
`{policy, runtime}` and pins the actual workers/profile. Relevant profile inputs are:

- `generator`: clean baseline Git source/revision, selected Skill names, goal,
  fresh candidate/Full/staging roots, existing Registry parents and trusted owner
  contexts, runtime metadata, and frozen public support files. `provider.kind` is
  `codex` or the explicitly model-free pinned `fixture` response.
  For repository-contract checks before registration, opt into
  `generator.sourceValidation: {kind: "ask_repository_v1"}` with a complete
  local baseline history. The [source validation contract](instruction-loop-source-validation.md)
  retains failed diagnostics and derives the validation report without weakening
  entrypoint rules. This is source validation, not efficacy or case approval.
- `native`: original prepared config/digest, wrapper digest, original
  control/monitor/prompt hashes, Python executable, sibling preparation root and
  a fresh work population. The existing protected operator root, permission
  boundaries and cross-series mutex remain in force. There is no population-parent
  deny. Fixture mode requires the shipped non-model executable.
- `policy` and `selection`: public catalog/digests and metadata, condition/repetition
  reservation, selection count and coverage/cost inputs. The selector chooses case
  IDs; the human reviews the resulting rows, model/effort and runner identity.
  The first packet also states the fixed quality criteria and whether judgments
  exist. No new model judge is silently started when reference judgments are absent.
- `report`: fixed criteria, available hash-bound reference judgments and optional
  observed-child recovery. These stay operator-side and never enter the generation
  payload or public task workspaces. Missing judgments are explicitly unknown.
- `normal.target` and `assetAuthority`: the scoped owner and existing owner lifecycle
  capability. The exact target/plan still requires the second human judgment;
  a producer or a JSON record is not an independent authority.
  For result-review-only runs set both `normal.target` and
  `policy.normal_target` to explicit `null`; the native worker rejects direct
  plan/apply/restore/cleanup requests without a target. Omitted targets are not
  accepted as an implicit mode change.

Model-call flags grant only an already authorized execution budget. The concrete
worker also checks the host runtime's child-only execution capability before real
generation/trial calls. Neither a profile label nor the read-only inspector grants
that capability. Do not enable real calls merely to test this connection.

Previously approved completed trials may be imported only at initialization,
with host-verified prior approval and exact row bindings. Their journal says
`historical_import` and `executed_by_this_controller: false`. Import is not proof
that the controller generated those candidates or executed those trials. The
16 efficiency trials are historical inputs; no additional real model run is
needed to test these lifecycle connections.

Model-free tests exercise both approval/rejection branches, both stops, selection,
actual worker dispatch, result loss/recovery, unknown-root blocking, partial usage,
Registry lifecycle, rejected executable/private-path edits and report binding.
The native integration proof materializes a new multi-Skill Full Git version,
invokes the original runner/control/monitor with a shipped dummy CLI, recovers two
interrupted workers without duplicate roots, automatically reports unknown dummy
quality, and exercises normal apply/restore and rejection disposal on an isolated
owner. It also reaggregates the historical sixteen through the real report-worker
entry point, retaining the original reference results and observed-child limits.
These are synthetic execution/judgment proofs, not new model performance results,
live application approval or formal quality certification. The real Codex provider
is connected but requires separate live-call authorization and context review.
Authoring-generation usage is separate from implementation-trial usage. The
ordinary generation transport currently records duration, requested model and
scope limits, with token/hierarchy totals explicitly unknown; it is not counted
as zero or folded into the implementation savings.

The optional [continuity commands](instruction-improvement-continuity.md) connect
reviewed work summaries to actual native generation/selection, prepare a fresh
next native configuration from the completed journal, and carry public reasons
and results without inheriting approval. Adapter-neutral authoring supports
individual Skill/Prompt revisions, declared root additions and environment-only
exclusion through the existing compiler. Offline packages and local composition
locks enter the receiver's candidate/Portfolio workflow and never grant admission.

### Current recovery authority and retry reservations

For newly reserved practical recovery assessments, `current_context` records the
current stage, exact plan/packet/approved case decision digests, Task retry budget,
current-row retry budget, and assessment packet slots. The Task budget subtracts
both dispatched retries and queued peer retries. A whole-case retry replaces its
own queued targets before calculating reservations; it cannot spend another
pending retry's slot. The runner checks the budget again before dispatch.

The persisted human case decision and packet constrain evaluation recovery.
Earlier preparation text remains historical improvement context and does not
cancel a later case approval. Neither the snapshot nor an AI judgment grants owner
application permission, declares an unresolved process closed, widens the approved
cases, or changes the plan's budgets. Assessment packet slots are not measured
physical model calls; provider usage can remain Unknown. Existing consumed jobs
retain their immutable inputs, and older jobs without the snapshot remain valid.

When no retry slot remains, AI can still choose permitted use, reference, exclusion,
or stop with a recorded reason and comparison limits. Original attempts and their
costs remain in the report. A grading-only incident should reuse the retained
answer and available measurements rather than automatically repeat the Task.
## Discard an evaluation result without deleting its candidate

At a result-only gate (`normal_target:null`), an explicit human
`--decision discarded` completes as `result_discarded_retained`. No model, Task,
apply, restore, retire or cleanup is dispatched. Candidate materializations,
Registry records, original reports, revisions and costs remain audit evidence.
Ordinary `rejected` retains its existing meaning and can still inform a later
improvement; it is not silently upgraded to discard.

A discarded cycle has a typed `result_disposition` binding the source journal,
original/effective report, human result decision and optional report revision.
`readCompletedInstructionLoopContinuation` returns no report for use. The
separate `instruction_loop_discarded_continuation_v1` projection carries only
opaque lineage and the discard reason, with explicit fresh public feedback;
it includes no case/score/resource/failure summary. Report-revision and result-
summary overrides cannot restore the result. Full/native and component builders
require fresh feedback, do not update observed costs from the discarded report,
and retain the unapplied baseline. A bounded operation stops after discard even
when more cycles were budgeted; it does not automatically author another cycle.

For a historical completed `result_rejected_retained` cycle, a host acting on an
explicit human discard request may call
`discardCompletedInstructionLoopResult({root,operationRoot,expectedJournalDigest,
expectedReportDigest,expectedDecisionDigest,expectedRevisionDigest,reason})`.
The current journal, effective report, recorded rejected result decision and
revision digest must match. The parent operation is required for this historical API, so both
coordinators are locked and reread; it must be completed at this cycle with no
reserved next preparation. Historical standalone cycles are not an admitted
target; newly prepared standalone cycles can use the result-gate decision. The API appends the marker without overwriting the
old decision, final outcome or reports. Identical requests are idempotent;
changed requests, applied/approved results, live gates, locks and foreign
parents reject. An old frozen implementation is not rewritten or migrated;
use a controller that understands the disposition for future preparation.

Verification contract `discarded-result-use@1` (formal: lifecycle/persistence,
human authority and regression) covers explicit discard with no dispatch,
legacy append/idempotency/drift/locks, normal rejection compatibility, strict
projection and revival refusal, native/component no-result input, fresh feedback,
source pins and multi-cycle stopping in
`scripts/test-instruction-loop-result-discard.mjs`. Existing supervised, operation,
continuation, feedback and practical recovery suites remain regression checks.
This is a result-use decision, not evidence that a candidate is good or bad.
See [evaluation__discarded-results--adr](adr/0025-discarded-evaluation-result-use.md).

### A local authoring initialization failure before case approval

For the Full practical inline authoring port, a recognized pre-session Codex
initialization EPERM can prepare one new read-only authoring job:

```sh
node scripts/supervised-instruction-loop-cli.mjs recover-authoring-initialization \
  --root OPERATION --output-root FRESH --id FRESH_ID --reason PUBLIC_REASON
```

This command prepares configuration only. Advance the returned fresh operation
with the ordinary model-call grant and stop at its fresh case approval gate.
The original consumed generate job, failed session and journals remain unchanged.
The new job preserves the exact authoring input, baseline, provider and grading
settings. Its run/session/materializations are fresh. Failure diagnostics are
provenance, not candidate-generation inputs or evaluation evidence.

Admission requires no case judgment, trial or owner effect; exact pinned original
configuration and request-bound receipt; a closed local child with exit1, empty
stdout, no saved answer, no timeout/interruption/truncation, and only the known
app-server initialization EPERM diagnostic. An owned same-user cwd inspection
must find no remaining local writer. Its scope excludes remote computation and
open descriptors from another cwd. Remote closure stays **Unknown**.

A canonical slot in the original cycle reserves at most one additional authoring
job, including across different output roots. The same preparation is idempotent;
changed intent, unsupported retry chains, drift, unknown executions and other diagnostics
are refused. A partial reservation remains consumed/preserved for inspection.
This is not a general retry policy or permission to replay Task/Eval/owner work.
If a saved authoring answer exists, use `recover-authoring` to retain it instead.

### Interrupted authoring with no provider receipt

A lost coordinator may leave `generate` reserved, an old `.advance-lock`, and no
`provider-execution.json`. Do not fabricate a failure receipt, mark the original
work complete, or replay the old reservation. For this distinct case:

```sh
node scripts/supervised-instruction-loop-cli.mjs recover-authoring-interrupted \
  --root OPERATION --output-root FRESH --id FRESH_ID --reason PUBLIC_REASON
```

This prepares at most one fresh read-only authoring job from the exact pinned
input. It does not start model work. Both recovery commands support a null owner
or the validated `ask_source_repository_v1` owner, preserving its destination.
Case selection and application still require fresh human decisions. They share
one retry slot. An initialization retry cannot itself request another retry.
The only bounded exception is an interruption retry whose separate local child
then produces the exact positive initialization-failure receipt described above.
`recover-authoring-initialization` may prepare one further isolated job from that
failed operation. It verifies the original interruption claim, prepared inputs,
unchanged original journals and absent original writers/late evidence, preserves
that origin in `prior_origin`, and reserves a distinct canonical slot in the
original interrupted cycle. Repeated preparation is idempotent; alternate output
roots or operation wrappers cannot fork that slot. Neither failure evidence nor
human approval is rewritten or inferred. This exception cannot be chained again.

Admission is limited to pre-case `generate`, with no answer, no provider receipt,
no case approval, trial, or owner effect. The parent and cycle must be `advancing`
or `operation_uncertain`; their locks are acquired using the existing dead-PID
check. A live or reused lock PID, unknown lock owner, or remaining local writer
blocks preparation. The same-user cwd observation is bounded to 15 seconds and
fails closed on timeout or incomplete visibility. It does not prove absence of
all open descriptors or remote work. The original journal and session stay
retained; prior local termination, remote closure and usage remain **Unknown**.
Late answers or receipts detected during inspection stop preparation rather
than being discarded. A retained receipt uses its evidence-specific recovery.

Formal Verification Contract `authoring-interruption-recovery@1` is selected under
`ask.verification-proof-policy@1.0.0` for lifecycle/persistence, regression and
human-authority boundaries. Its obligations are: `REC-OWNER` preserve source
owner and approval gates; `REC-MISSING` prepare a single isolated job without
inventing prior evidence; `REC-REFUSE` reject live/unknown writers, late evidence,
prior approvals, forks and input drift. The executable evidence is
`scripts/test-instruction-loop-retained-authoring.mjs`; the original
initialization and retained-answer cases remain regression coverage. Related
failed-preparation, operation, supervised-loop, source-application and practical
initialization-recovery tests cover shared consumers. These tests do not measure
real model quality, remote costs, or a successful live recovery.


If the pinned provider restricts generation to its original input-only directory
namespace, either retry command accepts `--session-root FRESH_SIBLING_SESSION`.
This optional session must have the same parent as the original provider session,
be fresh, and overlap neither retained evidence, source/owner paths nor the fresh
configuration. It is included in the once-only retry intent; changing it cannot
create another retry. Preparation does not create the session or change the
provider executable, permissions, prompt, or input digest. Without this option,
the session remains `FRESH/generation-session`. Use a name accepted by the pinned
provider; the option does not relax that provider's own checks.

Formal Verification Contract `interrupted-initialization-recovery@1` extends the
above regression obligations: admit only the interruption -> known initialization
failure sequence; retain both origins and immutable old claims; reject missing or
drifted lineage, late evidence, active writers, changed inputs/owner, further
chains and canonical-slot forks. Evidence is the model-free retained-authoring
suite and repository validation. Live provider execution and model quality are
not established by these checks.
