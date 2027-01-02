# ASK 開発 Wiki

ASK は、開発を依頼する人の意図を、エージェントが実装・検証し、別の人が根拠を追えるようにするための開発手順とツールです。[利用ガイド](../README.ja.md)から操作を選び、変更するときは下の表から該当する原典に進めます。作業時の注意は[実装](config/implementation-context.md)と[レビュー](config/review-context.md)にあります。

## 例として、実装中に未決の仕様が見つかったら

1. [要求の相談](../docs/decision-support.md)で、今回の結果を変える選択を絞ります。AIがコードや資料で確認できる事実は先に調べます。既存の論点と GitHub Issue を照合し、判断者と影響範囲を確かめます。
2. [開発履歴](../skills/traceability-visualization/references/work.md)で、進められる部分と回答が必要な部分を分けます。重要な問いを見つけた時点で論点ベースに残し、次の作業では `resume` で回収します。今の結果を変える選択だけを人に確認します。推奨への賛意だけで仕様を確定しません。
3. 合意した内容を反映したら、判断時の版を残したまま[モデルの参照と実装の場所](models/profile.json)を更新します。[照会処理](../skills/traceability-visualization/references/work.mjs)は、モデルの版が一致した活動だけを現在のモデルから逆引きします。試験では[別セッションでの再開、反映前後の版、別プロジェクトの同名項目](../scripts/test-work.mjs)を扱います。
4. 今回の例は [#607](https://github.com/ist-h-i/agent-spectrum-kernel/issues/607) → [記録](history/integrated-knowledge.json) → [仕様の原典と索引](models/records.json) の `development__wiki--specification`、項目 `wiki`、版1です。照会で `work_ids` をたどると元の調査や変更に戻れます。

## 論点と判断の経緯をたどる

2027年1月2日にプロジェクト所有者が「論点ベース」を採択しました（`owner:2027-01-02/topic-base`）。開発中の問いを同じIDで追い、GitHub Issue は関連作業の参照先として区別します。[判断時点](decisions/topic-topic-base-1.json) → [正本への反映](decisions/topic-topic-base-2.json) → [実装](history/implement-topic-base.json) → [検証](history/verify-topic-base.json)。[GitHub Issue #620](https://github.com/ist-h-i/agent-spectrum-kernel/issues/620) は実装範囲と受け入れ条件を示します。

「論点を見せて」で未決・人の判断待ち・反映待ちを確認できます。「この判断の後どうなった？」で[同じ論点の経緯](../skills/traceability-visualization/references/wiki-topics.js)から各記録へ進めます。調査を終えた事実と人が選んだ方針は区別します。

## 何を変更するか

表のIDは[モデル](models/records.json)の仕様を指します。対象、項目、版は下記コマンドで確かめてください。

| したいこと | モデルと参照先 | 注意する境界と検査 |
|---|---|---|
| モデルの影響範囲を調べる | `development__impact-map--specification` の第1版は [#609](https://github.com/ist-h-i/agent-spectrum-kernel/issues/609) と[当時の記録](history/project-impact-map.json)。第2版は [#612](https://github.com/ist-h-i/agent-spectrum-kernel/issues/612) と [#613](https://github.com/ist-h-i/agent-spectrum-kernel/issues/613)。第3版は [#615](https://github.com/ist-h-i/agent-spectrum-kernel/issues/615) と[原典の照合](../skills/traceability-visualization/references/wiki-guide.mjs)。第4版は [#618](https://github.com/ist-h-i/agent-spectrum-kernel/issues/618) と[記録の集計と可視化](../skills/traceability-visualization/references/wiki-history.js)。第5版は [#620](https://github.com/ist-h-i/agent-spectrum-kernel/issues/620) と[論点の経緯](../skills/traceability-visualization/references/wiki-topics.js)。第6版は [#624](https://github.com/ist-h-i/agent-spectrum-kernel/issues/624) と[表示言語の選択](../skills/traceability-visualization/references/language.mjs) | [全体図から領域内・仕様・根拠へ進む](../skills/traceability-visualization/references/product-evidence.md)。[関係の抽出](../skills/traceability-visualization/references/wiki-map.mjs)、[図の操作](../skills/traceability-visualization/references/wiki-map.js)、[照会の試験](../scripts/test-work.mjs) |
| 導入先と変更範囲を選ぶ | `adoption__plan--specification`、`distribution__assets--specification`。[計画](../docs/adoption-setup.md) → [ファイル選別](../scripts/skill-assets.mjs) → [適用](../scripts/ask-setup-apply.mjs) | 計画時に変更先を確認し、対象が変わった場合は適用を中止。[競合時の保存](../scripts/test-ask-setup-apply-integration.mjs) |
| プロジェクトに合う使い方を定める | `adoption__survey--specification`、`routing__operation--specification`。[導入](../skills/project-adoption-pack-generation/SKILL.md) → [実装・レビューで使う文脈](config/implementation-context.md) → [手順の選択](../skills/operating-mode-router/SKILL.md) | [選択できる機能](../manifest.json)と実際の導入状態を区別。[経路の検査](../scripts/test-conditional-routing.mjs) |
| 更新後に導入状態を確認する | `distribution__runtime--specification`、`distribution__package--specification`。[CLI](../bin/ask.mjs) → [配布一覧](../scripts/build-npm-package.mjs) → [診断](../scripts/ask-doctor.mjs) | [npmの収録範囲と復旧](../docs/npm-distribution.md)。.ask は配布対象外。[実際のアーカイブの検査](../scripts/test-npm-package.mjs) |
| 質問、担当、作業範囲を決める | `requirements__consultation--specification`、`planning__boundary--specification`。[問いの絞り込み](../skills/requirement-grill/SKILL.md) → [作業分割](../skills/work-package-compiler/SKILL.md) | [計画の採用権限](../docs/adr/0002-epic-admission-work-package-plan-authority.md)。[計画検査](../scripts/test-epic-admission-work-package-plan.mjs) |
| 変更と検証を進める | `implementation__change--specification`、`implementation__interface--specification`、`verification__selection--specification`。[実装](../skills/controlled-implementation/SKILL.md) → [検証の選択](../docs/verification-proof-policy-contract.md) | 画面は[操作と状態](../skills/ask-ui-review/SKILL.md)を確認。検査結果を使い回すときは[証拠と発行者](../docs/verification-evidence-contract.md)を照合。[検証条件](../scripts/test-verification-proof-policy.mjs) |
| レビューと公開範囲を分ける | `review__assessment--specification`、`release__readiness--specification`。[基礎レビュー](../skills/review-ai-quality/SKILL.md) → [追加観点](../skills/review-router/SKILL.md) → [リリース確認](../skills/release-readiness-gate/SKILL.md) | 変更の不足・過剰、未合意の判断も確認。[CI](../.github/workflows/validate.yml)と[経路検査](../scripts/test-review-route.mjs)。外部公開には別途承認が必要 |
| 仕様の依存や変更理由を探す | `development__context--specification`、`architecture__scope--specification`、`development__decision--specification`。[語彙・依存検索](../skills/traceability-visualization/references/context-guide.md) → [変更の影響](../skills/traceability-visualization/references/decision-guide.md) | [版と依存の検査](../scripts/test-context-query.mjs)。[構造図](../docs/architecture/README.md)はスキル配布の例。全体構造は扱っていません |
| 未決事項と変更の経緯を調べる | `development__topics--specification`、`development__wiki--specification`、`development__graph--specification`、`development__history--specification`。[論点](../skills/traceability-visualization/references/topics.mjs) → [構造](../skills/traceability-visualization/references/development-graph.md) → [時系列](../skills/traceability-visualization/references/product-evidence.md) | [履歴の検査](../scripts/test-work-view.mjs)。過去の版を保持し、未観測の期間はゼロにしません |
| 計測結果や指摘を活用する | `codex__metrics--specification`、`improvement__capture--specification`。[本人の計測](../docs/codex-metrics-collector.md)と[発見の収集](../docs/finding-intake.md) | 同意範囲は別々です。[訂正と採否の検査](../scripts/test-finding-intake.mjs)。活動件数だけで個人の能力を評価しません |
| 意思決定支援の効果を調べる | `evaluation__comparison--specification`、`evaluation__outcome--specification`。[比較条件](../skills/skill-effectiveness-evaluation/SKILL.md) → [成果の観測](../docs/decision-outcomes.md) | [観測窓の検査](../scripts/test-decision-outcomes.mjs)。合成例の結果から実際のチームの改善は確定できません |

## モデルマップの領域

「モデルをビジュアライズして」で全体図を開きます。出力言語を指定しなければ依頼者の言語を使い、仕様や判断の原文を保持します。「#609 から版の違いを見せて」「同じ範囲を開発者別に」など、対象と表示を指定できます。期間と開発者の絞り込みは活動記録に反映し、構造は観測した時点を示します。領域は図を読むためのまとまりです。矢印はモデルに記録した参照を示します。

| 領域 | モデルIDの接頭辞 |
|---|---|
| 導入と配布 | `adoption__`、`assets__`、`distribution__`、`release__` |
| 依頼と方針決定 | `requirements__`、`planning__`、`authority__`、`routing__` |
| 実装と実行環境 | `architecture__`、`implementation__`、`execution__`、`runtime__`、`authoring__` |
| モデルと開発履歴 | `development__`、`codex__` |
| 検証とレビュー | `verification__`、`review__`、`evidence__` |
| スキルの評価と改善 | `evaluation__`、`evolution__`、`portfolio__`、`prompts__`、`improvement__` |

### 記録から現行モデルに進める条件

同じ項目を参照した場合の例です。第1版と第2版の記録は履歴として残し、現行版との比較に使えます。以下はコードとテストの定義で、実行結果は別に確認します。

| モデル | 条件 | 処理の流れ | テスト |
|---|---|---|---|
| `development__impact-map--specification / impact-map@6` | 同じ版 | [参照した版を照合](../skills/traceability-visualization/references/work.mjs#L240) `row.revision === ref.observed_revision` → [現在の記録に含める](../skills/traceability-visualization/references/work.mjs#L243) `backlinks.get(row.key).add(id)` → [同じ記録の GitHub Issue を表示](../skills/traceability-visualization/references/wiki-map.mjs#L170) `shared:true` | [GitHub Issue とモデルの対応あり](../scripts/test-work.mjs#L128) |
| `development__impact-map--specification / impact-map@6` | 版違い | [参照した版を照合](../skills/traceability-visualization/references/work.mjs#L240) `row.revision === ref.observed_revision` → [旧版の記録を区別](../skills/traceability-visualization/references/wiki-map.mjs#L155) `match !== 'same_revision'` → [現行版への接続を止める](../skills/traceability-visualization/references/wiki-map.mjs#L163) `continue` | [Wikiからの参照だけ残る](../scripts/test-work.mjs#L162) |

### 配布前に照合する版

> **照合** 数値
> **パッケージとマニフェストの版** `distribution__package--specification / package`
> [npmパッケージ](../package.json#L3) `"version": "{}"`
> [マニフェスト](../manifest.json#L4) `"version": "{}"`
> **確認事項** 両方が今回の配布対象と一致するか確認する。

## いま分かっている範囲

再分析の基準は [a4cef928](https://github.com/ist-h-i/agent-spectrum-kernel/tree/a4cef928bc5a61a354bd8c40ba009f48c47928a6) と [#607](https://github.com/ist-h-i/agent-spectrum-kernel/issues/607) の変更です。全54スキルを機能群に対応付け、コマンド、設定、関連実装、既存検査を調べました。全シナリオの再実行や全ベンチマークの個別調査は含みません。

- [ADR](../docs/adr/) 27件は原文を直接読み込みます。採択の記載がある4件のうち [0025](../docs/adr/0025-discarded-evaluation-result-use.md) は結果だけを扱う監督下の手順に限定されます。提案23件と、版の記載がないADRの版は推定しません。
- [構造モデル](../docs/architecture/model.json)は `67aff737` の配布例です。選別と導入計画の両方でソースが変わり、仕様項目の版への参照もありません。[元の表示例](../docs/architecture/views/skill-assets.md)は当時の記録として読み、現行の仕様索引とは分けています。実装やテストの参照があっても、採択や試験合格は別の根拠が必要です。
- [GitHub Issue](https://github.com/ist-h-i/agent-spectrum-kernel/issues) は2027年1月1日16時（日本時間）にPRを除く246件の状態を照合し、未完了14件と関連する既往の議論を確認しました。最新の状態はGitHubで確認してください。記録の `tickets` はその作業に関係した参照です。

### 調査時に未完了だった GitHub Issue

- 導入・実行環境は [#174](https://github.com/ist-h-i/agent-spectrum-kernel/issues/174) [#175](https://github.com/ist-h-i/agent-spectrum-kernel/issues/175) [#315](https://github.com/ist-h-i/agent-spectrum-kernel/issues/315)、定期運用は [#177](https://github.com/ist-h-i/agent-spectrum-kernel/issues/177)、作業分割と長い作業の引き継ぎは [#275](https://github.com/ist-h-i/agent-spectrum-kernel/issues/275)。
- モデルの範囲と人による受け入れは [#292](https://github.com/ist-h-i/agent-spectrum-kernel/issues/292) [#293](https://github.com/ist-h-i/agent-spectrum-kernel/issues/293)。今回のWiki整備でこの判断を代行していません。
- 業務成果の観測と実験条件は [#178](https://github.com/ist-h-i/agent-spectrum-kernel/issues/178) [#285](https://github.com/ist-h-i/agent-spectrum-kernel/issues/285) [#286](https://github.com/ist-h-i/agent-spectrum-kernel/issues/286)、スキル獲得の研究と特別課題は [#305](https://github.com/ist-h-i/agent-spectrum-kernel/issues/305) [#549](https://github.com/ist-h-i/agent-spectrum-kernel/issues/549)。
- 全体の優先順は [#170](https://github.com/ist-h-i/agent-spectrum-kernel/issues/170)、初期分析と通常開発の連携は [#607](https://github.com/ist-h-i/agent-spectrum-kernel/issues/607)。

## 作業を始めるときと終えるとき

リポジトリ直下で実行します。ASK本体では配布元のスキルを使います。

```sh
refs=skills/traceability-visualization/references
node "$refs/work.mjs" wiki
node "$refs/work.mjs" resume '{"operation":"implementation","namespace":"agent-spectrum-kernel","path":"skills/traceability-visualization/references/work.mjs"}'
node "$refs/work.mjs" view --period day
```

照会は読み取り専用です。変更の前後で `warnings` と両方の原典を確かめます。新たな差は変更された振る舞いから調べます。通常の変更では、操作、判断根拠、参照先が変わった箇所だけを直します。[記録手順](../skills/traceability-visualization/references/work.md)で活動や未決事項を保存し、検証後にグラフを同期します。論点の履歴と GitHub Issueは、それぞれの正本で更新してください。
