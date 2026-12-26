# 設計の根拠をたどり、変更案の影響を比べる

「画面でも金額を計算してよいか」という相談では、まず表示額と注文確定額の一致を求める要求を確認する。注文例で計算場所を指定したのは、[設計判断 `order__price-calculation--adr-placement`](example/shared/price.md) である。担当の注文チームが単独でこの判断を変えられるかは、記録からは分からない。

## 注文の例を試す

Node.js 24 と[横断レポート](guide.md)の入力を使う。コマンドはローカルの資料を読み、結果を標準出力に返す。アプリの実行、正本の変更、承認は行わない。

```sh
r=skills/traceability-visualization/references
d="$r/example/decisions"
out=$(mktemp -d)
node "$r/decision-impact.mjs" "$r/example/projects.json" --explain "$d/ref.json" \
  --as-of 2026-12-16 --changed orders:price.md --format markdown
node "$r/decision-impact.mjs" "$r/example/projects.json" --annotations "$d/annotations.json" \
  --change "$d/change-design.json" --change "$d/change-api.json" \
  --change "$d/change-business.json" --change "$d/change-helper.json" --format html > "$out/orders.html"
echo "$out/orders.html"
```

導入先で `traceability-visualization` を選択している場合は、上の `r` を読み替える。

- Codex では `.agents/skills/traceability-visualization/references` を使う。
- Claude Code では `.claude/skills/traceability-visualization/references` を使う。

未選択の場合や、入力が議事録だけの場合は、必要な原文を直接照合する。単純な文言の修正には追跡用の入力や追加の質問は不要である。

最初のコマンドは、ファイル変更の候補5件と、そこから参照できる上位要求を分けて示す。設計判断を参照する API 契約 `order__price-calculation--contract` は、金額の一致を求める `order__confirmed-total--requirement` を参照する。設計判断から要求への直接の参照はない。

次のコマンドで作成した HTML を開き、画面上部で変更案を切り替える。記録を選ぶと、改訂の理由や再検証する項目を経路別に読める。「検査・実行記録を開く」で元の検査を確認する。「関係図で見る」からは「変更案に戻る」で選択位置に戻れる。

| 変更案 | 見直す項目 | 引き続き守ることと確認先 |
|---|---|---|
| 画面でも計算する | 計算場所を決めた ADR と[画面側の制約](example/web/rule.json) | 金額の一致と API 契約を維持する。設計の改訂権限を確認する |
| API の応答から確定額を外す | API 契約と値を読む処理 | 金額の一致を保てるか、旧画面をどの順に移行するかを確認する |
| 確認画面で概算を許す | 金額の一致を求める要求と[仕様の受入項目 `confirm`](example/shared/records.json) | 要求は商品責任者に確認する。仕様の改訂権限は別に調べる |
| 確定額を読む関数を分ける | 静的な読み込みを禁じるテストの根拠 | 計算場所と金額は維持する。検査が許容する実装と違反例を比べる |

たとえば `{ "total": 105, "price": 112, "discount": 5 }` を渡すと、画面内で再計算する実装は107円を表示し得る。静的な読み込みの有無だけでは、この違反を検出できない。逆に、確定額を読む関数を別ファイルに置くと、105円を表示しても検査に失敗する。想定入力が実際の経路で届くか、別の禁止規定があるかを調べ、既存の検査は維持する。

## 自分の記録を使う

変更案、注釈、影響分析の契約は順に `ask.decision-change@0.2.0`、`ask.decision-annotations@0.2.0`、`ask.decision-impact@0.2.0` を使う。

1. 信頼できるプロファイルで収集範囲を限定する。各プロジェクト内の資料はルートからの相対パスで指定する。シンボリックリンクは使えない。出力先は入力範囲の外に置く。原文の抜粋やコマンドの記録が含まれるため、共有範囲を確認する。
2. [照会例](example/decisions/ref.json)に合わせて、名前空間、種別、資料 ID、必要なら項目 ID、観測した版を指定する。`--explain` と `--change` は併用できない。照会の基準日は `--as-of` で指定する。省略時は UTC の当日を使う。
3. [変更案](schemas/decision-change.schema.json)は検討中だけ用意する。既存の JSON レポートから `source_fingerprint` を取得し、同じ基準日と入力で比較する。複数の案には別々の `case_id` を割り当てる。入力が変わったら、変更の意味を確認してから作り直す。
4. `deltas` には変更する観点を明記する。業務結果は `outcome`、規則は `rule`、責務は `boundary`、公開契約は `interface` とする。既存の取り決めを維持する実装修正は `implementation`、検査は `check`、背景は `context` を使う。自由文の説明から自動で分類する機能はない。
5. `operation` は `add`、`modify`、`remove` から選ぶ。追加は新しい版の資料に登録した項目を指定する。`targets` で変更先を限定しても、範囲外の候補や検査は結果に残る。実際の利用者や呼び出し箇所を別途確認する。

### 変更前の記録と比較する

```sh
node "$r/decision-impact.mjs" after/projects.json --change plan.json \
  --before before/projects.json --before-annotations before/notes.json \
  --annotations after/notes.json --format markdown
```

変更前と変更後のプロファイルは、それぞれの版を収集する。注釈を使わない場合は、両方の注釈オプションを省略する。`comparison.removed` と `added` は参照版を含めた差を示す。`previous` には以前の経路、検査、収集時の不足が残る。

起点が変更後に見つからない場合、照会か削除案に限り、変更前の版を指定できる。結果は「要確認」となる。重複や収集漏れでも起点は見えなくなるため、削除済みとは断定しない。

同じ責務の ID を改名した場合は、現行の定義と参照を新 ID にそろえる。比較時だけ `--before` と併せて `--renames pairs.json` を指定し、正本で確認した対応を一対一で記す。項目があれば `from` と `to` の両方に `item_id` を含め、項目ごとに指定する。

```json
[{
  "from": {"namespace":"orders","kind":"adr","artifact_id":"order__price-calculation--adr-placement","observed_revision":1},
  "to": {"namespace":"orders","kind":"adr","artifact_id":"order__price-calculation--adr-ownership","observed_revision":1},
  "reason": "両方とも注文APIに計算を集約する同じ決定を指し、担当する責務に合わせて名称を変更した"
}]
```

`comparison.renamed` に改名、各組の `changed_fields` に名称以外の差が出る。責務の分割や統合には別の ID を使い、置換関係は正本に明記する。

### 関係を補足して保守する

[注釈](schemas/decision-annotations.schema.json)は任意である。`subject` から根拠 `basis` へ向けて、両端の版、元の参照種別 `via`、意味 `meaning` を指定する。出典は参照元の名前空間、相対パス、ファイル全体の SHA-256、一意な目印で照合する。

- 設計メモに採用理由があっても正式な参照がなければ、[注文例](example/decisions/annotations.json)のように `unlinked` と `proposed` を使う。候補から正式な経路は作らない。
- 既存の決定を明記する場合は、正本に版付きの参照と根拠を残す。たとえば仕様の `constraint_refs` に設計判断を指定し、`note` に「画面での再計算を避ける `[governed_by orders/adr/order__price-calculation--adr-placement@1]`」と記す。根拠に項目 ID があれば、資料 ID の後ろに `/項目ID` を付ける。
- ADR の本文にも同じ記法を使える。既存の参照、版、目印と照合して初めて `recorded` として扱う。新しい方針は決定権者の判断を経て正本を改訂する。採用しなかった理由と見直し条件は既存の判断記録に残す。
- `when_all` の各条件には、適用の観測 `observations` を付けられる。各観測に `subject`、真偽値 `applies`、出典 `source` を指定する。1件でも明示的に偽なら対象外となる。全件が真なら該当し、それ以外は未確認となる。観測の内容自体は利用者が確認する。
- `--before-annotations` を使うと、`comparison.annotations` で変更のあった注釈を確認できる。原文のハッシュや版が合わない場合は、該当する注釈を除外して不足を示す。以前の根拠が消えても、残る契約や参照を確認する。

たとえば見積再発行に必要なのは、価格改定後も確定時の金額を再現できることである。この例では確定額の保存を選んだ。価格表と計算規則を版ごとに保存する方法も考えられる。計算過程の再現が必要になった場合は、元の設計判断に戻る。代替案を登録しただけでは要件を満たしたとは判断できない。

## 評価案を照合する

`--format json` が既定である。単一案は `impact`、複数案は `cases[].impact` に[経路別の評価案](schemas/decision-impact.schema.json)を返す。従来の追跡結果は `trace` に残る。`keep` は維持する前提を示し、検証の成功を意味しない。`decision_by` には正本の `authority` だけを使い、担当者 `owner` で補わない。

原文を読んで解釈を補う場合は、対象の案から `query_fingerprint` と `impact` だけを複製する。該当行の `assessments` に問い、根拠、解釈、原文の場所を記し、同じコマンドに `--evaluation review.json` を加える。比較中は案ごとに1件ずつ指定できる。

- `necessity` は方式の必要性、`binding` は根拠の拘束力を表す。たとえば金額の一致は必須でも、要求に計算場所の指定がなければ `not_specified` と `binding` が両立する。評価が空なら必要性は未判定である。
- 入力と検査器の識別値、経路、出典、決定権を再照合する。解釈の正しさは原文で確認する。既存の不足や再検証項目は省略できない。保存した評価案を別の変更に流用しない。
- 廃止候補は、削除案でほかの参照や収集上の不足がない場合に限る。`retirement` 配列の各項目に `check` と出典 `source` が必要である。`basis`、`consumers`、`compatibility`、`retention`、`migration` の5点について、正本の `[clear basis]` などの目印と照合する。削除は行わない。

終了値 0 でも `coverage`、`gaps`、各行の不足を確認する。`scoped` は指定範囲での確認に限られる。入力形式や起点が不正な場合は終了値 2 を返す。注釈が壊れた場合は、補足を外して再実行するか、従来の `traceability.mjs` を使う。
