# Example: Bug fix

## Request

```text
The date filter returns one extra day in Tokyo time.
```

## Workflow

Use:

```text
doubt-driven-development → test-first-verification for reproduction and Verification Contract → controlled-implementation → test-first-verification for regression proof
```

## Expected investigation shape

The request alone supports a hypothesis. This example shows a direct investigation before reproduction.

````markdown
Findings:
- The user reports an extra day for Tokyo. The input range and the stored timestamps are unknown.

Cause:
- Hypothesis: the filter includes the first instant after the requested end date.
- Check the local midnight boundaries and the UTC instants sent to the query. Compare them with the date utility and a known-good range.

Changed:
- None. The investigation is read-only.

Evidence:
- User-provided report only. No reproduction or test result yet.

Execution Envelope:
```json
{
  "schema_version": "1.0.0",
  "route": {"work_mode":"調査","operating_mode":"delivery_quality","user_facing":"Investigate the date filter","internal":{"primary":"doubt-driven-development"}},
  "evidence_status": {"checked":["User report"],"missing":["A date range that reproduces the symptom"]},
  "stop_reason": {"status":"none","details":[],"human_decision_required":[],"stop_if":["The query cannot be inspected without additional access."]},
  "next_action": "Compare returned rows just before and at the end boundary in Tokyo."
}
```
````

After reproduction, carry the evidence into an authorized repair and run the regression check.
