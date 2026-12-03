# A reading path for one decision

Ask who needs to decide what. Begin with the outcome the person experiences, then identify the boundary that can change it. A context view answers who interacts with the system. A container view answers which application or store runs the work. Show a component only when the reader needs its responsibility, state, public contract or dependency. End at an exact source location. The [C4 diagram checklist](https://c4model.com/diagrams/checklist) covers titles, scope, abstraction and labeled directions.

For a change, fix both revisions and hold the input constant. Show the normal path and a consequential alternative. Explain what stays unchanged. Separate static dependencies, calls, data flow and actual deployment. A missing edge in a partial view is no basis for rejecting a dependency. Inspect both consumers and providers before recommending a change.

For the last seat, two tabs can each see one remaining place. Local checks may both accept. A proposed service can serialize requests only if the shared store supports atomic reservation. The diagram cannot establish that guarantee. The booking owner decides the promise. The service owner must demonstrate the result and absence of duplicate side effects with two clients. The included example records those limits.

| Finding | Where the decision belongs |
| --- | --- |
| missing-implementation | Confirm the intended item and inspect the absent path, then send the missing behavior and check to the implementation owner. |
| unexpected-behavior | Show the same input, expected and actual outcome and practical effect. Confirm whether code or the agreed requirement needs revision. |
| outdated-model-or-doc | Check whether only a derived description has drifted. Correct its source and regenerate the affected part. |
| missing-verification | Identify the unobserved assertion, revision or boundary and the test or observation needed. |
| unresolved-authority | Ask the requirement or design owner for the governing decision. Proposed material cannot decide it. |
| unknown | Name the missing source or coverage. Continue work independent of that claim. |

Use a sequence, state table, decision table or a few sentences when static structure alone cannot explain the behavior. Use the selected documentation capability for a lasting guide. Use a lightweight in-conversation comparison if optional rendering is unavailable. Reuse existing review findings and proof records. Treat timestamps, playback and diagram validation as presentation information.
