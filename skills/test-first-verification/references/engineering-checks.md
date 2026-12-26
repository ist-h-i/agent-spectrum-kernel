# State exploration and runtime checks

Use only the check that answers the open question. Keep an existing regression test if it already distinguishes the failure. A Formal Verification Contract records evidence obligations. Neither the contract nor a passing model establishes runtime behavior.

## Can two customers book the last seat?

This offline example uses the same fictional `reservation__last-seat--specification@2#no-overbooking` promise and `race` scenario as the architecture example. The owner allows one booking. A local count can go stale between reading and committing. A shared owner can recheck availability atomically at commit. No other skill is needed.

Run from this skill's `references` directory with Node.js 24. No dependencies, services or credentials are needed.

```sh
node last-seat/model.mjs split   # expected exit 1, shortest violation
node last-seat/model.mjs         # expected exit 0, reachable graph exhausted
```

The [model](last-seat/model.mjs) explores both customers' next operations in every reachable state. The broken design allows this sequence.

| Step | Customer A | Customer B | Corresponding [CLI](last-seat/booking.mjs) operation |
| --- | --- | --- | --- |
| A reads | Pending | New | `read` sees one seat |
| B reads | Pending | Pending | `read` sees the same seat |
| A commits | Booked | Pending | `commit` consumes it |
| B commits | Booked | Booked | Without the guard, `commit` promises the same seat again |

In the guarded design B is refused in this order. The model checks **at most one** booking, even if both are refused. The runtime cases additionally check that someone actually gets the seat. Two clients each attempt once. Neither model covers retries, persistence, liveness or the atomicity of a real database update.

For your own safety property, import [explore](state-space.mjs) in a reviewed local model. Supply a complete flat state (strings, booleans, safe integers), a boolean `invariant`, and a pure synchronous `next` returning every enabled `{ action, owner, to }` in a finite array. State equality ignores field order. Encode any relevant sequence (such as who goes first) in values, never in key order. Include pending operations. Preserve real transaction boundaries and map each action to the responsible code. Use no hidden state, time or randomness. Represent distinct initial conditions with branches from a synthetic start. The second argument sets `maxStates` and `maxTransitions`. The result counts discovered states and examined edges. Only `exhausted` covers the whole reachable graph of that model. Inspect empty or unexpectedly small graphs for omitted operations. A limit yields `inconclusive`. Missing tools, exceptions and stale mappings leave the affected obligation unverified.

For a larger concurrent protocol, a supported TLA+ checker may fit better. Consider Alloy for relational bounds, SMT for constraints, or a proof assistant for an unbounded theorem. Record tool version, assumptions, bounds and exclusions. Reproduce violations in implementation terms before labeling a product bug.

## Does the implementation actually fail?

Use the repository's launch instructions, fixtures and isolation controls. Identify the entry point, readiness signal, action and expected observable from the accepted requirement. For a UI, use the project's browser harness and verify the visible result and saved state. For an API or service, check the response and subsequent read against an isolated store. For a library, call the public export and observe returned or mutated state. Keep teardown scoped to owned processes and data. Do not use production, live credentials or real customer input.

For a trusted, offline Node CLI that accepts one JSON value on stdin and returns JSON on stdout, adapt the [acceptance cases](last-seat/acceptance.json) in the project. Use project-relative paths from the working directory, list every additional local `.mjs` source and include relevant model files as drift triggers. Derive expectations independently of the implementation. Numbers follow JavaScript floating-point semantics. Use valid UTF-8. Unsafe integers, negative zero and non-finite values are rejected. Encode large identifiers and exact decimal amounts as strings. Generate a reusable local probe outside the managed skill.

```sh
cd last-seat
out=$(mktemp -d)
node ../runtime-check.mjs prepare acceptance.json > "$out/probe.json"
node ../runtime-check.mjs run "$out/probe.json"
```

[The runner](runtime-check.mjs) checks the pinned recipe, sources, Node version and runner before launching a fresh copy per case. It uses an empty environment, temporary directory, filesystem permissions, a five-second timeout and a 1 MiB output limit. **This does not block network access or contain untrusted code.** Review the recipe, probe and sources first. Run in an offline environment if isolation is required. Use the native harness for other interfaces or dependencies.

Exit 0 means both named examples matched their expected JSON. Exit 1 identifies a command or output failure. Inspect startup failures separately from a broken promise. Exit 2 indicates unavailable, stale or incomplete verification. Preparation alone proves nothing. Retain the probe and result with the reviewed revision. In a disposable copy remove the `seats > 0` check at commit, prepare a separate probe and confirm `race` fails against the unchanged cases. Restore the guarded design and rerun.

On drift, inspect moved code, new writers, atomicity and changed promises before updating the model or probe. Replay the old counterexample and a known-bad variant. Revise an expectation only with the owner's decision. Reference the command, negative case and drift triggers from existing implementation context or a selected verification ledger when durable reuse is warranted. Never edit managed examples in place or turn a stored result into a current pass.
