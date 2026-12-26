# スキルを導入するとき、どのファイルが配られるか

プロジェクトに使うスキルを選ぶと、ASK は各スキルの入口 `SKILL.md` と `references/` 以下のファイルを集めます。**スキル直下の個人メモは配布されません。** 参照資料にシンボリックリンクや不正な UTF-8 があると、ファイルの一覧を返す前に収集を中断します。

[役割から処理、ソース、テストへ進む](views/skill-assets.md) · [導入計画の使い方](../adoption-setup.md) · [適用と復旧](../adoption-apply.md)

## 変更を判断するための読み方

1. **どこまで含めるか**　[収集処理](../../scripts/skill-assets.mjs) は名前の重複を除き、参照資料を再帰的に調べ、名前と相対パスの一覧を返します。ここではファイルをコピーしません。
2. **どこに影響するか**　[計画を立てる処理](../../scripts/ask-setup.mjs) は一覧から対象パスを求め、一時コピーで導入を試します。収集対象を広げると、導入先にある同名のファイルと衝突する可能性があります。
3. **何を守るか**　[選別と中断のテスト](../../scripts/test-skill-assets.mjs) に加え、[既存ファイルと衝突するテスト](../../scripts/test-ask-setup-apply-integration.mjs) で元のプロジェクトが変わらないことを確認します。テストの存在だけでは実行結果は分かりません。

| 入力 | 収集結果 | 次の判断 |
| --- | --- | --- |
| 入口、参照資料2件、直下の個人メモ | 入口と参照資料の3件 | 計画の変更先と所有者を確かめる |
| 同じスキルを2回選択 | 1回分 | 二重に導入しない |
| 参照資料にシンボリックリンクや不正な UTF-8 がある | 収集を中断 | 対象を見直し、部分的な一覧は使わない |
| 配布予定のパスに管理外の手書きファイルがある | 収集後、計画の作成時に競合を検出 | 手書き部分を保ち、解消方法を決める |

この例は `67aff737` の選別と導入計画に範囲を絞っています。適用後にエージェントが実際に読み込んだかは別の確認が必要です。設計を決めた個別の ADR や仕様項目 ID は、この範囲では確認できませんでした。

たとえば、[モデル](model.json)で `skill-distribution__file-selection--component` を探すと、スキル配布のファイル選別を担う部品が見つかります。`claim` の参照先から収集処理とテストに進めます。表示名を変えても責務が同じなら ID を保ちます。改名が必要な場合は全参照を一緒に更新し、[比較時の対応指定](../../skills/architecture-modeling/references/model.md#check-and-update)で内容の変更と区別します。

## ローカルで開く

Node.js 24、Git、対象コミットと既存の表示例の履歴がある ASK のチェックアウトで実行します。新しい一時ディレクトリに、配布の例、設計案の比較、仕様候補の比較を作ります。

```sh
out=$(mktemp -d)
model=skills/architecture-modeling/references/architecture-model.mjs
visual=skills/code-visualization/references
node "$model" check docs/architecture/model.json
node "$model" render docs/architecture/model.json > "$out/skill-assets.md"
node scripts/render-architecture-pilot.mjs "$out/guide.html"
node "$visual/render-guide.mjs" "$visual/examples/last-seat.json" "$out/design.html"
node skills/spec-driven-development/references/examples/javascript/scenario-review.mjs candidates --input "$visual/examples/last-seat.json" --out "$out/spec.html"
echo "$out"
```

`guide.html` で「ファイル収集」から「中断」を選ぶと、該当するコードとテストが開きます。「導入計画」の「根拠」では、計画時の書き込みに関する契約、一時コピーを作る処理、競合時のテストを確認できます。過去の表示例の参照行が変わった場合は再利用を中止します。コミットが未公開でも、HTML 内で根拠の抜粋を開けます。履歴が手元にない場合は [Markdown 版](views/skill-assets.md) を参照してください。

`design.html` と `spec.html` は、最後の1枠に2人が同時に申し込む架空の例です。画面ごとに確定すると両方が成功し得ます。1人だけに確定を約束するなら、共有する在庫を予約サービスがまとめて検査・更新する案を推奨します。実際に二重予約を防げるかは、共有ストアに対する並行実行で確認します。どちらの案も未承認・未実行です。[判断を変更したときの文書更新例](../../skills/engineering-documentation-generation/references/reservation.md) も参照してください。

## 自分のプロジェクトで使う

[npm 1.4.0 の新しいワークスペース](../npm-distribution-ja.md) またはソース版を使います。[導入計画](../adoption-setup.md) の対象に Codex または Claude Code と `daily` を明示し、差分を確認して適用します。既存アダプターの直接更新では、選択を指定しなければ以前の構成を維持します。導入計画でも目的とプロファイルの両方を省略すると、コアとアダプターそれぞれの選択を維持します。新しい構成に切り替えるときは `--profile daily` などを明示します。カスタム構成は従来どおり必要な依存を含む `--skills` で選択します。

スキルを追加しても、以前に `--skip-runtime` などで無効にした機能は停止したままです。再び有効にする場合は、変更予定と手元の設定を確認してから、対象アダプターを解除して必要な機能を選んで再導入します。

- 「この機能の利用者と責務を説明し、失敗時の経路をテストまで辿って」 — “Trace the failure path from the user action to the owning component and its tests.”
- 「この仕様書の状態遷移だけを、既存の用語に合わせて更新して」 — “Update only the state transitions in the feature guide.”
- 「同じ予約要求を2案で比較し、判断に必要な点を一つ聞いて」 — “Compare both designs with the same booking request and ask the deciding question.”

説明だけならファイル作成は不要です。継続利用する場合は既存の文書を優先し、[モデル](model.json) とその生成部分を分けます。この README は手書きです。[モデルの作成・部分更新](../../skills/architecture-modeling/references/model.md) と [文書・図表の選択](../../skills/engineering-documentation-generation/references/diagram-selection.md) を参照してください。未導入、範囲外、古い資料の場合は現行コードの確認に戻ります。

利用をやめる場合は参照設定を外し、[アダプターの復旧・解除手順](../adapter-runtime-migration.md) に従います。復旧可能な直前の変更には `--rollback`、アダプター全体の解除には `--detach` を使います。プロジェクトの設計書・仕様書は個別に管理してください。
