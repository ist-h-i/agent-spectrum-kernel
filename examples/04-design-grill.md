# Example: Design grill

## Request

```text
Grill me on this plan: split notification delivery into a separate worker.
```

## Workflow

Use:

```text
grill-design → grill-with-docs → adr-review
```

## Expected behavior

The agent should ask one material question at a time. For each question, it should:

- explain why the decision matters,
- recommend an answer,
- state the tradeoff,
- inspect docs/code instead of asking if the repository can answer it.

## Example first question

```text
Question 1:
Should the worker own retry state, or should retry state remain in the existing notification table?

Why it matters:
- This determines persistence ownership, failure recovery, and rollback complexity.

Recommended answer:
- Keep retry state in the existing notification table for the first slice unless the repo already has a job-state abstraction.

Tradeoff:
- Lower migration risk now, but less isolation than a dedicated worker-owned state model.
```

## Save an unfinished draft

Request: 「入力中の申請を翌日再開したい」. End this consultation when it is clear which values return. The accepted rule already allows blank drafts and requires complete dates at submission.

1. Compare restoring `2027/04/` with an empty field. Ask the authorized business owner about that one difference. Group the other 99 fields under the same rule and exclude prohibited fields. If partial input is already covered, ask nothing.
2. Ask a person familiar with the current system for a reproducible example only if the sources cannot establish current behavior. Leave the component's ability to expose partial text to the technical lead at UI design. Do not ask about colors, copy or table names.
3. A remembered rule, an AI summary and unscoped assent do not adopt the proposal. Check authority and scope. When the delegated owner chooses partial restoration, confirm that reopening returns `2027/04/` and submission still requires a complete date. End the discussion.
4. In the existing ticket, carry the exact decision source and `draft-input` investigation. At UI design, try the candidate control. Defer the choice of control until you can read and redisplay partial input. Check progress at the next design review. Work on the storage format can continue. If the owner cannot be identified, record that gap and route the lookup. No new register is needed.

See the [question handbook](../skills/requirement-grill/references/question-handbook.md) for counterexamples and recovery.
