# Agent Spectrum Kernel

Agent Spectrum Kernel（ASK）は、依頼の目的とプロジェクトの状況に応じて、AIが調査・実装・検証の手順を選ぶための仕組みです。導入後は、普段どおり **「保存に失敗しても読み込み中の表示が消えない。直して」** と依頼できます。原因や修正内容に加えて、再現と回帰テストの結果、未確認の点が分かります。ボタンの文言を変えるだけなら、確認も変更箇所に絞ります。

[目的別の依頼例と得られる結果](docs/prompt-recipes-ja.md#目的から選ぶ) ・ [English](README.md)

**1.x から更新する場合**は、モデルの ID と参照を一緒に変更し、C4 モデルを新しい形式に移行してください。[移行手順](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/npm-release-2.0.0.md#upgrade-from-1x)を確認してから、既存のプロジェクトに適用してください。

## はじめ方

- **日常の開発**（設計、実装、調査、文書作成、レビュー、検証）には `daily`
- **知識の蓄積やチームでの改善**（指摘の再利用、スキルの比較評価など）には `organizational`
- **用途を限定する場合**は、[Codex](adapters/codex/README.md) または [Claude Code](adapters/claude-code/README.md) の用途別構成や個別指定

Node.js 24.x を用意し、利用先のプロジェクトのルートで次の2行を実行します。ワークスペースには **プロジェクトの外にある新しい保存先** を指定してください。

```sh
npm install @hiroshi.inoue/agent-spectrum-kernel@2.0.0
npx --no-install ask init --workspace ../my-ask
```

ここまでで、CLIとワークスペースの準備ができます。[導入計画を確認して適用](docs/npm-distribution-ja.md#プロジェクトに適用する)してから、対象のプロジェクトでAIとの会話を始めます。[初回の導入](docs/quickstart-ja.md)でCodexかClaude Codeを選ぶと `daily` が候補になります。更新時は構成と目的の指定を省くと、既存の選択を維持できます。

## 画面や日本語の文面を作る

「スマホからも使える申請画面を作って」「このメールを取引先向けに整えて」と依頼できます。画面では操作と結果を区別し、文面では相手の立場や期限、確定したことと予定の違いを保ちます。スキル名の指定は不要です。[このソースから導入する場合の構成と確認方法](docs/npm-distribution-ja.md#画面と日本語の表現)を参照してください。公開済みの 2.0.0 には今回の追加分が含まれていません。

## 必要なときに、調べ方や範囲を指定する

「このADRを変更すると、画面とAPIのどの制約・テストに影響するか一覧にして」と依頼できます。「この設計は仕様で必須なのか、チームの判断で変更できるのか」と尋ねると、[設計の根拠と変更案ごとの影響](skills/traceability-visualization/references/decision-guide.md)を確認できます。[横断レポートの使い方](skills/traceability-visualization/references/guide.md)では、同じIDを持つ2つの制約と、単体テストだけでは確認できない連携を例にしています。新規に `daily` を導入すると、この機能を提供する `traceability-visualization` が含まれます。

モデルを使うプロジェクトでは、[開発中のグラフ更新](skills/traceability-visualization/references/development-graph.md)の対象を一度指定できます。変更後は[登録された業務領域と責務](skills/traceability-visualization/references/context-guide.md)から実装と検査を探せます。

最後の1席を2人が同時に予約できてしまう場合は、「設計を2案比較して。状態遷移のモデルと実際の処理の両方で二重予約が起きるか調べて。実装は変えないで」と依頼できます。[設計をコードとテストまでたどる例](docs/architecture/README.md)や、[設計比較・二重予約の再現・反復計測の例](docs/engineering-experiments-ja.md)を参照してください。

レビューで同じ不具合を見落とす場合は、[同じ課題](docs/evaluation-task-catalog.md)で従来の手順と改善案を比べ、何を発見できたかを確認できます。[自己改善の手順](docs/supervised-instruction-loop.md)では、試す課題と変更の適用を人がそれぞれ承認します。[個人向けの操作ガイド](docs/personal-loop-quickstart-ja.md)と[保存済みの実行例](docs/demos/personal-loop-saved-demo-ja.md)もあります。

## 効果を判断するための資料

手順を増やせば品質が上がるとは限りません。[過去の4課題の比較](benchmarks/results/checkpoint-b2-report.md)では、全機能を使う条件で基本構成を上回る品質改善がなく、トークンはすべて2倍を超えました。[別の比較](benchmarks/results/checkpoint-c-report.md)でも、4件中3件で手順を減らす判断になりました。いずれも当時の固定条件での結果です。今のプロジェクトでの効果は、[利用先での比較](docs/user-repository-comparison-mac-codex-ja.md)や[探索的評価](docs/pragmatic-evaluation.md)で別途確かめます。

[Macでの導入と復旧](docs/quickstart-mac-codex-ja.md) ・ [スキル一覧](docs/skill-matrix.md) ・ [工程の選び方](docs/routing-model.md) ・ [プロジェクト固有の設定](docs/quickstart-ja.md#project-overlay-rules) ・ [文書索引](docs/README.md) ・ [変更履歴](CHANGELOG.md)
