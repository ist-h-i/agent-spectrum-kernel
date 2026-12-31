# Example: Handoff to another agent

## Request

```text
Create the next Codex task from this partial implementation.
```

## Workflow

Use:

```text
handoff-generation → ask.claim-evidence-status@1.0.0 inline
formal evidence-ledger only when a closed audit trigger applies
```

## Expected output

In this example the outgoing agent inspected the CSV helper but did not run the tests. The handoff uses a single inline execution record.

````markdown
Task:
Add a failing example for a quotation mark inside a CSV field, then finish escaping.

Context:
- task_intent: Finish CSV escaping and regression coverage.
- execution_envelope_ref: inline_boundary
- current_phase: handoff
- evidence_details:
  - status: Verified
    evidence: The helper joins field values directly.
    source: src/export/csv.ts
- open_assumptions: []
- resume_context: The UI and basic CSV generation exist. Reuse the existing export API.
- updated_at: 2026-12-30T10:00:00+09:00

Allowed scope:
- src/export/csv.ts
- src/export/csv.test.ts

Forbidden scope:
- UI redesign, dependency changes, public API changes and unrelated date or filter behavior

Expected output:
- Escape embedded quotes and cover comma, quote, newline and empty fields.

Verification:
- Inspected src/export/csv.ts and found no escaping at the join.

Unverified evidence:
- No tests ran before handoff. Run npm test -- csv and npm run typecheck after the change.

Execution Envelope:
```json
{
  "schema_version": "1.0.0",
  "route": {"work_mode":"ドキュメント整理","operating_mode":"delivery_quality","user_facing":"Hand off CSV escaping","internal":{"primary":"handoff-generation"}},
  "evidence_status": {"checked":["src/export/csv.ts"],"missing":["CSV regression and typecheck results"]},
  "stop_reason": {"status":"none","details":[],"human_decision_required":[],"stop_if":["Escaping requires changing persisted export settings or public API contracts."]},
  "next_action": "Reproduce the missing CSV escape in src/export/csv.test.ts."
}
```
````
