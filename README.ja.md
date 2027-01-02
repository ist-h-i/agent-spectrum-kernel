# Agent Spectrum Kernel

Agent Spectrum Kernel（ASK）は、Codex や Claude Code で使うスキルを自由に組み合わせ、プロジェクトに合う構成を試せる開発基盤です。独自のスキルを追加するときは、普段の環境を変える前に、追加前後の構成で同じ課題を試し、改善した点と以前より苦手になった点を確認できます。

[はじめ方](#はじめ方) ・ [目的別の依頼例](docs/prompt-recipes-ja.md#目的から選ぶ) ・ [English](README.md)

## ASKで自分のスキルを試す

たとえば、申請画面のレビューで「送信しただけで承認済みと表示される」という不具合を見落としたとします。承認前後の表示を点検するスキルを自作したら、次のように試せます。

1. **比較する構成を用意する**　現在の指示とスキルの組み合わせを保存し、そこに新しいスキルを加えた版を作ります。
2. **同じ課題で試す**　承認待ちの表示に加え、以前から確認していた「二重に送信される」「入力内容が消える」という例も用意します。モデルと採点条件をそろえ、どの問題を見つけ、何を見落としたかを構成ごとに比べます。
3. **結果を見て選ぶ**　承認状態の誤りに気づいても二重送信を見落とすようなら、今の構成を使いながらスキルを修正できます。

[スキルの追加と構成の復元](docs/cross-runtime-environment-loop.md#operator-interface) ・ [評価課題の選び方](docs/evaluation-task-catalog.md) ・ [改善案の比較と採用](docs/supervised-instruction-loop.md)

## 標準スキルの活用例

標準スキルは必要なものを選んで使えます。たとえば長く開発を続けるプロジェクトでは、仕様や設計判断を実装やテストと結びつけておきます。担当者が替わっても、新しい会話を始めても、なぜその設計を選んだのか、変更がどこに影響するのかをたどれます。普段の依頼でスキル名を指定する必要はありません。

| 依頼の例 | 標準スキルでできること |
| --- | --- |
| 注文金額はどこで決まる？ | [プロジェクトのモデル](skills/traceability-visualization/references/development-graph.md)に仕様、設計判断、実装、テストの対応を記録し、[業務用語から関係する処理](skills/traceability-visualization/references/context-guide.md)を探します。 |
| 金額の計算方法を変えたらどこに影響する？ | [画面とAPIをまたぐ依存関係](skills/traceability-visualization/references/guide.md)をたどり、[仕様上の制約と変更できる設計判断](skills/traceability-visualization/references/decision-guide.md)を区別します。 |
| 前回の論点は、その後どうなった？ | [開発履歴を一度設定](skills/traceability-visualization/references/work.md)すると、AIが開発中に見つけた重要な問いを**論点ベース**に残し、判断が必要なときに人に確認します。「論点を見せて」「判断待ちの推移は？」と頼むと、判断理由から仕様への反映、実装、検証、再検討までたどれます。GitHub Issue は関連する作業や議論へのリンクとして区別します。 |
| ここを変えるとき、何を確認する？ | 「モデルをビジュアライズして」で[全体図](skills/traceability-visualization/references/product-evidence.md)が開きます。資料の食い違いに気づき、領域から仕様、Wiki、論点、GitHub Issue、実装、テストへ進めます。同じ対象を選んだまま、時系列、開発者、比較・分析に切り替えられます。 |
| 機能ごとに、いつ誰が実装やレビューに関わった？ | [モデル・論点・PRの記録](skills/traceability-visualization/references/product-evidence.md)を機能や重要度、期間で並べ、各件の根拠と記録の抜けを示します。 |
| 似たユニットテストが増えてきた。どれを残す？ | [仕様項目と版](skills/spec-driven-development/references/spec-writing-conventions.md)を手がかりに、各テストが守る条件を整理します。同じ条件を確かめるテストは[不具合の再現条件を残して統合](skills/spec-driven-development/references/executable-spec-workflow.md#小さく維持する)します。 |
| 最後の1席を同時に予約できてしまう。原因を調べて | [状態遷移のモデルと実際の処理](docs/engineering-experiments-ja.md)で二重予約が起きる順序を調べ、修正後も同じ条件で検証できるようにします。 |

**日々の作業から改善点を探す**　[通常のCodexチャットの計測](docs/codex-metrics-collector.md)を有効にすると、テストやビルドを何回試したかを振り返れます。専用ランナーでは、必要とされた確認項目や、検証の根拠が足りないと報告された作業を振り返れます。たとえば画面とAPIの連携を確認できなかった場合は、結合テストを追加して仕様に結びつけ、その事例を次のスキル評価にも使えます。

[Codexの計測設定](docs/codex-metrics-collector.md) ・ [レポート例](docs/ai/reports/examples/) ・ [設計からコードとテストをたどる例](docs/architecture/README.md)

## はじめ方

- **日常の開発**（設計、実装、調査、文書作成、レビュー、検証）には `daily`
- **知識の蓄積やチームでの改善**（指摘の再利用、スキルの比較評価など）には `organizational`
- **用途を限定する場合**は、[Codex](adapters/codex/README.md) または [Claude Code](adapters/claude-code/README.md) の用途別構成や個別指定

**2.x から更新する場合**は、モデルグラフと Codex の個人計測の設定場所が変わります。利用中の機能の[設定を移行してください](docs/npm-distribution-ja.md#2x-からの更新)。

Node.js 24.x を用意し、利用先のプロジェクトのルートで次の2行を実行します。ワークスペースには **プロジェクトの外にある新しい保存先** を指定してください。

```sh
npm install @hiroshi.inoue/agent-spectrum-kernel@3.0.0
npx --no-install ask init --workspace ../my-ask
```

ここまでで、CLIとワークスペースの準備ができます。[導入計画を確認して適用](docs/npm-distribution-ja.md#プロジェクトに適用する)してから、対象のプロジェクトでAIとの会話を始めます。[初回の導入](docs/quickstart-ja.md)でCodexかClaude Codeを選ぶと `daily` が候補になります。更新時は構成と目的の指定を省くと、既存の選択を維持できます。

**1.x から更新する場合**は、モデルの ID と参照を一緒に変更し、C4 モデルを新しい形式に移行してください。[移行手順](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/npm-release-2.0.0.md#upgrade-from-1x)を確認してから、既存のプロジェクトに適用してください。

2.0.0から更新して画面の実装・レビューや日本語の推敲に対応するには、[追加するスキルと導入手順](docs/npm-distribution-ja.md#画面と日本語の表現)を確認してください。

[個人用プロンプトの改善](docs/personal-loop-quickstart-ja.md) ・ [保存済みの実行例](docs/demos/personal-loop-saved-demo-ja.md) ・ [自分のプロジェクトで比較する](docs/user-repository-comparison-mac-codex-ja.md)

[Macでの導入と復旧](docs/quickstart-mac-codex-ja.md) ・ [スキル一覧](docs/skill-matrix.md) ・ [工程の選び方](docs/routing-model.md) ・ [プロジェクト固有の設定](docs/quickstart-ja.md#project-overlay-rules) ・ [文書索引](docs/README.md) ・ [変更履歴](CHANGELOG.md)
