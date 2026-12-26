# order__price-calculation--adr-placement: 金額の算出は注文APIに集約する

- Status: Accepted
- Revision: 1
- Date: 2026-09-04
- Decided at: 2026-09-04
- Effective from: 2026-09-10
- Priority: P0
- Owner: 注文チーム
- Applies to: web, api

## Decision

画面側での再計算による金額のずれを防ぐ。金額は注文APIが確定し、画面は返された金額を表示する。
