# Agent Spectrum Kernel

**自分の仕事に合うスキルを作り、効果を確かめながら育てられます。** Agent Spectrum Kernel（ASK）は、Codex と Claude Code で使える、評価機能（Eval）を備えたスキル基盤です。標準スキルを選ぶところから始めても、自作のスキルを登録してもかまいません。AIが見逃した不具合を次の評価に使い、どの版を採用し、チームに共有するかを決められます。

[はじめ方](#はじめ方) ・ [スキル一覧](skills/) ・ [目的別の依頼例](docs/prompt-recipes-ja.md#目的から選ぶ) ・ [English](README.md)

## 必要なスキルを選ぶ

スキルは、AIに繰り返し使ってほしい作業の進め方をまとめたものです。ASKには54の標準スキルがあります。導入後は普段の言葉で依頼すると、AIがその作業に必要なスキルを選びます。

| 依頼の例 | スキルでできること |
| --- | --- |
| 着手前に何を決める必要がある？ | [要件を整理](skills/requirement-grill/SKILL.md)し、誰の判断が必要かを確かめ、実装できる単位に分けます。 |
| 注文を再送しても二重に受け付けないようにして | 注文の流れをたどり、二重送信を再現して、[修正の効果を検証](skills/test-first-verification/SKILL.md)します。 |
| このPRに見落としや過剰な設計がないかレビューして | [設計、コード、テストをレビュー](skills/review-router/SKILL.md)し、考慮漏れ、不要な抽象化、検証の不足を指摘します。 |
| 保存に失敗しても下書きから再開できる？ | [実際の画面を操作](skills/ask-ui-review/SKILL.md)して、キーボードで操作できるか、入力内容が残るかを確かめます。 |
| レビューで繰り返し見逃していることは？ | 指摘をまとめてスキルの修正案を作り、[修正前後の効果を比較](skills/skill-effectiveness-evaluation/SKILL.md)します。 |

[スキルの選び方](docs/skill-matrix.md) ・ [自作スキルの登録](docs/cross-runtime-environment-loop.md#operator-interface)

## 見逃しをきっかけに、スキルを改善する

AIの仕事に不満があれば、何が起きたかを伝えて自己改善のループを回すように頼めます。たとえば、レビューで表示の誤りを見逃したときの依頼です。

> 申請を送っただけで「承認済み」と表示されたのに、レビューで見逃した。誰がいつ承認するかまで確認するようにレビュースキルを直して。今回の例に加えて、二重送信と下書き消失も使って新旧のスキルを比較して。採用する前に、改善した点と悪化した点を見せて。

1. **修正案を作る**　今の版を比較用に残し、既存スキルを修正するか、業務に合うスキルを新たに作ります。
2. **同じ条件で評価する**　人が課題と実行条件を確認し、承認します。AIは同じモデル、入力、採点基準で新旧のスキル構成を試し、それぞれが何を見つけ、何を見逃したかを示します。
3. **使う版を決める**　承認状態の誤りに気づいても、二重送信を見逃すようなら、現行版を使いながら次の修正を試せます。採用するときは、評価結果と適用先の変更内容を確認して承認します。

評価には実行環境の設定とモデル利用の許可が必要です。自作スキルは個別のスキルを組み合わせる手順で評価します。npmのFull構成で行う改善は、Codex用の同梱スキルから始めます。

### 効果があったスキルを版ごとに管理し、共有する

ASKはスキルごとに版を管理し、どの版を組み合わせたかも記録します。以前の構成に戻すことも、選んだ版を別のチームに渡すこともできます。

> 改善したレビュースキルを、動作に必要なファイルと一緒にエクスポートしたい。JSONに書き出す前に、何が含まれるか見せて。

受け取ったチームは、インポート時に中身を確認し、必要なスキルを候補として登録します。実際に使う版は、そのチームが決めます。

[評価課題の選び方](docs/evaluation-task-catalog.md) ・ [改善案の比較と採用](docs/supervised-instruction-loop.md) ・ [スキルの作成・版管理・共有](docs/instruction-improvement-continuity.md#operator-procedure)

## 普段の開発から、プロジェクトの品質を分析する

[プロジェクトの記録を一度有効にする](skills/traceability-visualization/references/work.md)と、普段どおりに開発を依頼する中で、AIがWikiを更新し、仕様と実装・テストの対応を**モデルベース**に自動で蓄積します。未解決の問いは**論点ベース**に残し、人の判断が必要になった時点で確認します。判断の理由やその後の対応も追えます。GitHub Issue は関連する作業や議論へのリンクとして扱います。

**「モデルをビジュアライズして」「重要度の高い変更のうち、テスト結果を確認できないものは？」** と頼むと、図から原典をたどったり、期間、機能、開発者ごとに変化を調べたりできます。表示には依頼の言語を使います。別の言語も指定でき、記録の原文はそのまま残ります。

架空の通販サイトの例です。在庫を取り置く時間は仕様書では10分、実装では15分です。どちらを採用するか人が判断できるよう、図の右側に両方の根拠を並べています。

![通販サイトHarborの6領域の関係、在庫の取り置き時間の食い違い、日別の開発記録を示す日本語の全体図](https://raw.githubusercontent.com/ist-h-i/agent-spectrum-kernel/main/docs/images/model-map-ja.png)

[4つの表示と使い方](skills/traceability-visualization/references/product-evidence.md) ・ [レポート例](docs/ai/reports/examples/) ・ [任意のCodex個人計測](docs/codex-metrics-collector.md)

## はじめ方

このREADMEでは `main` の機能を紹介しています。Node.js 24.x を用意し、ASKを取得したディレクトリで次のコマンドを実行します。`/path/to/project` は導入先のパスに、Claude Code を使う場合は `--adapter codex` を `--adapter claude-code` に置き換えてください。

```sh
node scripts/ask-setup.mjs recommend --target /path/to/project --adapter codex
```

普段の開発には `daily`、スキルの評価やチームでの改善には `organizational` を選び、[導入計画を確認して適用](docs/quickstart-ja.md#2-導入先と変更内容を確認する)します。既存の構成を保って更新する場合は、プロファイルと用途の指定を省きます。

公開済みの版を使う場合は、利用する版の[npm導入・移行手順](docs/npm-distribution-ja.md)を参照してください。`main` には、まだ公開パッケージに含まれない機能があります。

[Codex](adapters/codex/README.md) ・ [Claude Code](adapters/claude-code/README.md) ・ [1.xからの更新](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/npm-release-2.0.0.md#upgrade-from-1x) ・ [2.xからの更新](docs/npm-distribution-ja.md#2x-からの更新) ・ [文書索引](docs/README.md) ・ [変更履歴](CHANGELOG.md)
