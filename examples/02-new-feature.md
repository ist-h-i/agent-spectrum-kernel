# Example: New feature

## Request

```text
Add CSV export for the task list.
```

## Workflow

Use:

```text
spec-driven-development → work-package-compiler when packaging is needed → test-first-verification for a reusable Verification Contract → controlled-implementation → test-first-verification for evidence
```

## Expected first response

```text
Spec tasks__csv-export--specification:
- Upstream refs: tasks__csv-export--requirement when present
- Observable behavior delta:
- Acceptance criteria:

Work Package tasks__csv-export--work-package:
- Upstream refs: tasks__csv-export--specification
- Allowed scope:
- Forbidden scope:
- Ordered implementation tasks:
- Dependencies:
- Stop conditions:
- Expected evidence:

Verification Contract tasks__csv-export--verification:
- Upstream refs: tasks__csv-export--specification, tasks__csv-export--work-package
- Behavior proof obligations:
- Focused checks:
- Required evidence:
- Insufficient-evidence conditions:
- Completion evidence:

Implementation Contract tasks__csv-export--implementation-record:
- Upstream refs: tasks__csv-export--work-package, tasks__csv-export--verification
- Change class:
- Implementation-only decisions:
- Actual change boundary:
- Verification attempted:
- Evidence references:
- Remaining limitations:
- Handoff state:
```

Do not copy unchanged business context, acceptance criteria, scope, or proof obligations into downstream artifacts. Reference their IDs; use an explicit delta when a value changes.
