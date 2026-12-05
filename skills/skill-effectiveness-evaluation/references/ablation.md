# Does this instruction earn its place?

Use a practical Eval when evidence could change a decision about removing or
simplifying an instruction. A mechanical deduplication with equivalent checks
may need only the checks. Keep safety, permission and human decisions intact.
Evaluate human comprehension separately from executable correctness.

## Before any result

Choose a task where the instruction could help and a negative control where it
could impose needless work. Freeze the same input, model, tool access, budget,
criteria, exclusion rule and adoption tradeoff. Use the existing case approval.
Start small. When random variation matters, repeat both arms on the same cases.
The practical runner reverses execution order on alternate repetitions.

For example, compare duplicate-save handling with and without a local Skill.
In a Component practical profile set `candidate.composition.excludedStableIds`
to the one registered Skill ID, or use a bounded `revise` for simplification.
Put this object at `practical.ablation` (Full or Component) or `plan.ablation`
(standalone). Omit `judge` if executable checks answer the question.

```json
{
  "asset": ".agents/skills/save",
  "change": "remove",
  "trace_artifact": "task-codex.stdout.jsonl",
  "decision_rule": "Retain if removal loses drafts or duplicates writes. Hold if coverage is incomplete. Otherwise review clarity and operating cost.",
  "judge": {
    "artifact": "task-codex-last-message.txt",
    "criterion": "Which answer makes the safe recovery action clearer?"
  }
}
```

Use single-stage tasks. Supervised selection rejects staged `challenge` cases
because their separate logs cannot establish one task observation.
Use `baseline` then `candidate`. For a custom provider set `trace_artifact`
to its independent execution log before approval. The default is the Codex
JSONL log shown above. An unplanned file or a renamed copy of another
artifact cannot establish access, even without a judge.

The supervised path checks identical task settings and confines edits to
the named file or directory. Use Component for
whole-Skill removal. Full keeps the selected Skills and supports `simplify` on
`skills/<name>` or its `.agents/` mirror, including a single Markdown file.
Both copies must agree. Regenerated installer state and prompt hash changes
remain subject to Full context checks. Review the actual diff.
Separate multiple edits or evaluate their combination as a distinct experiment.
Standalone providers must independently verify the projected files and command.
A declared context or a byte change alone cannot establish actual use.

Expose only ordinary task files and the assigned environment to each solver.
Keep answers, grader pins, criteria, condition names, approvals, traces, peer
workspaces and repository history outside its access. Use an isolated provider
when access matters. Copying a public inventory is not an isolation boundary.
Inspect public prompts, paths and indirect hints before dispatch. The supervised
check rejects public copies of the target or pinned grading inputs even under
other names, including reporting requirements, evidence maps and contracts.
It also checks both instruction inventories against grading inputs and rejects
removed instructions retained elsewhere under another name.
It cannot recognize every hint or police a caller-owned provider.

## After the existing practical run

Use the inner practical root for a standalone run. For a pending supervised
result or change, substitute the cycle root for `RUN` below. This reads the
current approval packet, including any revised selection after regrading.
In a source checkout replace `ask evaluate` with
`node scripts/practical-evaluation-cli.mjs`. These commands only read evidence.

```sh
ask evaluate ablation --root RUN
ask evaluate ablation --root RUN --record HOST.json --judge first
ask evaluate ablation --root RUN --record HOST.json --judge reverse
ask evaluate ablation --root RUN --record HOST.json
```

The first command lists every attempt and result digest. Review only authorized
task traces from that attempt's `output.task.provider_observation.artifacts`.
Keep the review file private. Each item uses the real IDs and exact approved
UTF-8 answer bytes, including trailing newlines. Omit `text` without a judge.

```json
{
  "items": [{
    "attempt_id": "<attempt_id>",
    "result_digest": "<result_digest>",
    "trace": {
      "artifact": {"path":"task-codex.stdout.jsonl","digest":"<recorded digest>"},
      "access": "loaded",
      "leakage": "none_observed"
    },
    "text": "Recover the saved draft.\n"
  }],
  "votes": []
}
```

Record `loaded` for an observed read, `used` for observed application supported
by behavior, `not_loaded` only with adequate coverage, otherwise `unknown`.
A final answer's self-report is insufficient. For leakage use `observed`,
`none_observed` or `unknown`. Missing traces stay unknown. The tool checks
artifact bindings, not the truth of annotations or completeness of telemetry.
It never searches private sessions or starts a model.

For subjective comparisons, inspect both packet sets privately for identifying
or sensitive content. Withhold unsafe pairs. Give each independent pass only
its anonymous packets. Record each returned vote as
`{"id":"<packet id>","choice":"A"}` (or `"B"`, `"tie"`, null). A reversal is
order-sensitive, a missing vote remains unknown. Compare answer byte lengths
and inspect whether longer answers win without clearer decisions. Do not
combine these preferences with automated grades.

In a supervised run, read `pending_gate.packet.ablation_review` at the result
or change decision. The original grades remain visible. Without a trace review,
even two passes give zero matched pairs. Attach the private record to the
pending cycle separately from the decision.

```sh
ask loop advance --root CYCLE --config CONFIG.json --ablation-record HOST.json
```

For a bounded operation add the same flag to the existing `ask loop operate`
command instead. The host rechecks the record against the retained report and
stores the comparison and a digest of the reviewed observations and votes
without answer text. Use the returned packet digest for
the human decision. Changed evidence invalidates the previous digest. Recheck
annotations after any grade revision. Record what supports the decision or why
evidence is missing in `--reason`. Use `deferred` when the rule calls for a hold.

Read all assignments, exclusions, unsuccessful attempts and costs first.
Then compare matched pairs with observed adherence. An all-pass or all-fail
binary result across at least two complete repetitions flags possible ceiling
or floor effects. Change the cases in a fresh plan if they cannot discriminate.
Use the pragmatic report's native-unit distributions and outcome counts for
spread. Treat unstable differences as inconclusive. Preserve the review with
the comparison, distinguish synthetic evidence from observed runs, and carry
the decision to the existing human review, version, application and restore
flow. No diagnostic authorizes a change.
