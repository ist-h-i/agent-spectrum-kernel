---
context_status: initialized
last_updated: 2027-01-02
evidence_owner: Codex
source_scope: "AGENTS.md, a4cef928bc5a + #607, .ask/README.md, .ask/models/profile.json, .ask/models/records.json"
---

# agent-spectrum-kernel の実装

Verified — Node.js 24 の CLI とスキル、Codex・Claude Code 向けの配布物を管理する。正本は AGENTS.md、skills/、scripts/ と manifest.json。

## 変更の入口

[開発Wiki](../README.md)で利用者の操作と責務を探す。次はよく使う検査の抜粋。挙動や根拠が変わるときは、その範囲のWiki、モデルの版と実装・検査・論点・GitHub Issue への参照を更新する。

|機能|根拠|実装|確認するテスト|
|---|---|---|---|
|初期分析・再分析|skills/project-adoption-pack-generation/SKILL.md|skills/traceability-visualization/references/work.mjs|scripts/test-work.mjs|
|プロジェクトへの導入|docs/npm-distribution.md|scripts/ask-setup-apply.mjs|scripts/test-ask-setup-apply-integration.mjs|
|対話の計測|docs/codex-metrics-collector.md|scripts/codex-metrics-collector.mjs|scripts/test-codex-chat-metrics.mjs|
|論点の記録・再開と判断の引き継ぎ|skills/traceability-visualization/references/work.md|skills/traceability-visualization/references/work.mjs|scripts/test-work.mjs|
|モデルの更新|skills/traceability-visualization/references/development-graph.md|skills/traceability-visualization/references/development-graph.mjs|scripts/test-development-graph.mjs|
|開発履歴の可視化|skills/traceability-visualization/references/product-evidence.md|skills/traceability-visualization/references/work-view.mjs|scripts/test-work-view.mjs|
|モデルの全体図と確認ポイント|skills/traceability-visualization/references/product-evidence.md|skills/traceability-visualization/references/wiki-map.mjs、wiki-guide.mjs、wiki-map.js、wiki-topics.js、wiki-history.js|scripts/test-work.mjs、実際のHTMLで確認|

## 検証

Verified — node scripts/validate-repo.mjs、node --test scripts/test-work.mjs scripts/test-development-graph.mjs。CI は .github/workflows/validate.yml。

Unknown — 今回の変更に対する合否は、対象の版で実行した記録から確認する。コマンド、担当範囲、生成手順が変わったらこの文書を更新する。

## ASK本体での記録

配布用テンプレートは docs/ai/ に残す。開発履歴の設定と照会には skills/traceability-visualization/references/work.md を読み、コマンドの参照先を skills/traceability-visualization/references にする。
