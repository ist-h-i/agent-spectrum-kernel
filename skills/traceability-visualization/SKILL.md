---
name: traceability-visualization
description: Inspect requirements, user requests, ADRs, constraints and their tests across projects. Generate a local traceability matrix, dependency views, history and gap reports. 設計判断と構造テストを横断し、優先度・適用日・変更の影響・未検証箇所を一覧にする。
---

# Traceability visualization

## Purpose

Help a reader identify what governs a change, which checks apply and where evidence is missing.

## Process

1. Identify the question, projects and revisions. Check the existing project profile and the authoritative records. For an ADR inventory alone use the bounded ADR command in the [guide](references/guide.md). For dependencies or coverage, name the expected components, test inputs and missing repositories explicitly. Use a temporary profile when no permanent setup was requested.
2. Inspect paths and evidence before using the local [report tool](references/traceability.mjs). Run it with Node 24 on trusted local inputs. Never run application code to discover tests, upload data, include raw requests or credentials, or overwrite source documents. Use a new output path outside the input scopes.
3. For a change, inspect both revisions and follow changed records through their dependents to specific checks. Verify the sources, actual assertions, environment and current execution evidence before drawing a conclusion. Preserve unknowns, including unsupported formats and incomplete project coverage. A linked test or a passing cell cannot establish agreement, sufficient coverage, or release readiness.

## Output

Give the reader the report location, scope, important discrepancies, responsible owners and next checks. Return conflicts to the relevant decision owner. Keep existing requirements, ADRs, Spec refs and evidence authoritative. Never select a winner by priority or date. The report cannot approve changes, reduce required checks or replace a review.
