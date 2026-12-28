# Pull request checks

[Validate repository](../.github/workflows/validate.yml) runs the repository
contracts on every PR. The [planner](../.github/workflows/ci/plan.mjs) adds
the union of suites for the changed inputs. It compares the checked-out merge
with its first parent after checking both PR commit IDs. Moves cover both paths.
Manual dispatch, CI changes, unknown paths and uncertain Git evidence run all suites. There is no scheduled duplicate. A newer push to the same PR
supersedes the previous validation run.

The [suite scripts](../.github/workflows/ci/) are the command list. A test file
listed directly by a suite or by `npm run test:package` selects its owners.
A test run by a separate workflow stays there. An unlisted helper takes the
full path. The planner also includes suites
that name a changed script in their commands, tests or test helpers, including
literal imports and subprocess calls. Direct references to documents and test
data in suite entry points also select their owners. Domain rules cover known
indirect dependencies and dynamically computed paths. Check the consumers of new
shared inputs before narrowing the default. Run `node --test scripts/test-ci-execution-plan.mjs`
to check routing and `node .github/workflows/ci/plan.mjs` to see the manual matrix.

| Suite | Failure it should detect |
| --- | --- |
| contracts | Inconsistent distribution assets or reports, invalid routing, evidence, approvals or storage |
| repository | Broken validator diagnostics or installed adapter behavior |
| installation, package | Incorrect setup, recovery, packaged CLI or installed workflow |
| verification | Unsafe reuse of evidence, broken handoff or context rollover |
| instructions, environment | Incorrect evaluation, adoption, resumption or restoration |
| personal, personal-cli | Broken generation, review, saved comparisons or lifecycle recovery |
| catalog | Wrong role or task results after a lost response, repeated dispatch, or unapproved next-cycle work |
| platform | OS-dependent process lifetime, filesystem, comparison or capture errors |
| core | Incompatible Full/Core projections and synthetic subprocess replay in the historical checkout |
| benchmark | Invalid task admission, selection, planning or comparison policy |
| execution | Double starts, lost events, invalid terminal inventories or normalized records |
| fixtures | Regressions in public tasks checked with their pinned dependencies |
| primary, scoring | Incorrect selection, grading, parsing, resource generation or saved-evidence handling |
| evolution | Incorrect score aggregation, provenance, decisions or restoration |
| successor | Incorrect snapshot, input or successor comparison handling |

The fixed `validate` check requires the plan and the selected matrix to succeed.
Each job uses Node 24.19.0. Linux runs the shared checks. The platform and
core suites add macOS for their own inputs and changes to process handling,
checkout or installation. A change confined to a task can select its own
fixture checks and scoring resource writer. Shared and unknown inputs use the
full inventory. Catalog registration still covers every task.

The CLI uses two public tasks, with opposite verification outcomes for the
baseline and challenger, then reopens the saved comparison without dispatch.
It derives scope and verification classifications from synthetic observations.
One task covers approval, hold, recovery and a new request. Numeric grades and
admission are synthetic. No private evaluator runs in these tests.

The verification measurement artifact comes from the tested CLI invocation.
Public challenge, measured-successor preparation and calibration input workflows
keep separate path triggers and runtime requirements. Within the measured
successor workflow, changes to the runner, evaluator, admission, score,
result set or the listed inputs run both native integrations, including the
ordered 28-case collection. Editing only
the packaging, documentation or an independent unit test runs the preparation
checks without repeating that collection. No check runs a real model.

When changing a test, identify the incorrect observable result it catches.
Assert the required outcome directly. Keep a separate rejection case when it
protects a distinct boundary, such as writing without approval or dispatching
twice. Do not copy the suite command list into a test or pin case counts.
