# From a correction to a smaller failure surface

Use for a recurring class, one costly failure, or an explicit simplification audit.
A local fix needs no knowledge write. Keep any blocker in the current review.

## What admitted the failure?

Group by the violated promise and the boundary that admitted it. Link independent
occurrences and a valid near miss. Replayed reports of one event count once.
Check the owner and counterevidence before proposing a constraint. An observation
about what someone said does not establish the diagnosis or a business policy.

Start at the first feasible intervention. Prefer a narrower one if changing
ownership or compatibility costs more than the risk justifies.

| Cause | Candidate work | Discriminating check |
|---|---|---|
| Two writers or conflicting sources | Move the decision to one owner, retire the bypass | Reproduce the old interleaving through both entry points |
| An invalid state crosses an API | Narrow the input type, parse once at the boundary | Reject the old value, preserve the valid neighbor |
| A detectable forbidden dependency remains | Add a targeted static check naming the replacement | Run it against a known violation and a legal dependency |
| Only a sequence reveals failure | Protect the observable outcome with a regression test | Same input and oracle against old and fixed versions |
| Meaning, authority or a tradeoff remains open | Refer the disputed example to its owner | Record the decision and limits before enforcement |

Use the current finding's required post-fix condition or the existing improvement
action. Name the owning file/API, proposed change, reproduction, expected failure
and valid control. A missing tool or unrelated build error proves nothing.
After authorized implementation, prove the check runs on the affected path,
including default configuration. A disabled check cannot replace guidance.
Distinguish a reconstructed negative fixture from actual historical code.

Example in ASK: JSON `["instruction_gap"]` once selected the same route as
`"instruction_gap"` through property-key coercion. Check the single label when
both creating and reading feedback. Replay a record with a recomputed digest.
A reminder to the author or a checksum alone cannot constrain both callers.

## Is any instruction still needed?

Review one claim at a time, including steps that consume it. If the ASK CLI is
available, list only selected files that exist in the project. This example
uses a Codex installation. For Claude Code use `.claude/skills/` and for the
ASK source checkout use `skills/`. The read-only command needs no intake.

```sh
printf '%s\n' '[".agents/skills/review-code-health/SKILL.md"]' |
  ask findings audit --project . --selection -
```

Exact repeated paragraphs are leads. Inspect meaning, exceptions and audiences
at each location. Read unique claims too. Files that are selected separately
may each need the same constraint. Choose the corresponding feedback kind only
when preparing a proposal with the existing findings workflow.

| Claim or step | Disposition |
|---|---|
| Derivable from code or duplicated by a maintained owner | Reference the owner or propose `instruction_consolidation` |
| Mechanically enforceable | `refactor` for ownership/API work, `replace_with_check` for a checker. Retire only covered prose after replay |
| The current model may already do this | Compare `instruction_removal` on representative cases, including known failures |
| Local convention or exception | Preserve its project scope as `project_fact` |
| Human choice or unconfirmed policy | `human_decision` with an owner and alternatives |
| Permissions, safety or required verification | `protected_constraint`. Keep the obligation and its operational entry point |

Preserve human explanations, specs, C4, ADRs and onboarding material even where
the implementation is self-explanatory. A verified duplication is evidence for
trying a change, not evidence of equivalent outcomes. Test actual exposure and
regressions before adoption. Revisit when the model, check or consuming path
changes. If there is no selection, CLI or approval, leave the concrete action
in the current review. Do not create a ledger or launch a comparison by default.
