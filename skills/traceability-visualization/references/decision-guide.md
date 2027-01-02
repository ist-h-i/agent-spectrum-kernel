# 設計の根拠をたどり、変更案の影響を比べる

「画面でも金額を計算してよいか」という相談では、まず表示額と注文確定額の一致を求める要求を確認する。注文例で計算場所を指定したのは、[設計判断 `order__price-calculation--adr-placement`](example/shared/price.md) である。担当の注文チームが単独でこの判断を変えられるかは、記録からは分からない。

## 注文の例を試す

Node.js 24 と[横断レポート](guide.md)の入力を使う。コマンドはローカルの資料を読み、結果を標準出力に返す。アプリの実行、正本の変更、承認は行わない。HTMLの[表示言語](product-evidence.md#language)は依頼に合わせる。以下は日本語の例。

```sh
r=skills/traceability-visualization/references
d="$r/example/decisions"
out=$(mktemp -d)
node "$r/decision-impact.mjs" "$r/example/projects.json" --explain "$d/ref.json" \
  --as-of 2026-12-16 --changed orders:price.md --format markdown
node "$r/decision-impact.mjs" "$r/example/projects.json" --annotations "$d/annotations.json" \
  --change "$d/change-design.json" --change "$d/change-api.json" \
  --change "$d/change-business.json" --change "$d/change-helper.json" --format html --lang ja > "$out/orders.html"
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

<a id="investigate"></a>

## まだ言葉になっていない問題を調べる

「注文の確認画面を整える」という依頼で、表示項目の追加が必要か調べる例。候補を増やす前に、利用者の一つの操作を、正本、実装、観測の順にたどる。

1. [要求と仕様](example/shared/records.json)の第2版は総額の一致を求める。税額の内訳は末尾にある提案で、[既存の論点](example/topics/order-tax.json)は回答待ち。別の論点を作らず、`order-tax` に戻る。
2. [API](example/api/order.mjs)の `confirm(110, 0)` が返すのは `{total:110}` だけ。[画面](example/web/order.mjs)も110を表示する。「うち消費税10円」は比較例で、応答から事実としては取り出せない。[ADR第1版](example/shared/price.md)では金額をAPIが確定する。画面だけで内訳を算出する案にはこの制約がある。
3. 今の総額表示を維持すれば、画面の整理は進められる。問い合わせ時には内訳を別途調べる手間が残る。内訳が必要な場合は、APIが確定した値を返す案を勧める。利用側との調整が要るので、その表示は後になる。利用頻度は未確認。問い合わせ記録があれば先に調べる。実装範囲を変える段階でだけ、商品責任者に「今回の公開に内訳も必要ですか」と確認する。
4. 現行版で取得元と表示方法が合意され動作も一致したなら、この問いは繰り返さない。採択済みで実装だけが不足する場合は修正に回す。未調査の利用先は未確認とする。調査を増やしても次の行動が変わらなければ、そこで止める。

同じ入力の復元でも、条件によって推奨は変わる。次は条件を変えた架空の例である。実際には利用者や運用者の状況を根拠から確かめ、判断を変える条件だけを示す。

| 分かったこと | 今の推奨と主な不利益 | 判断の時期と範囲 |
| --- | --- | --- |
| 個人端末で日付を何度も入れ直す記録があり、途中入力の保存は許可されている | 途中まで復元する。再入力が減る一方、未完成の値も残る | 復元仕様を決める前に業務責任者または委任先へ。共通の判断で保存形式と入力部品の検討が進む |
| 共用端末の規則が端末内への保存を禁じている | 端末に残す案を外す。再入力するか、許可された本人限定の保管先がある場合に限りそこから戻す。後者には本人確認が要る | 共用端末の対応範囲だけを公開前に再検討する。個人端末での採択と提出条件は維持する |
| 利用頻度も再入力の負担も不明 | 既存の利用記録や問い合わせを確認し、材料がなければ現状維持を提案する。困っている人を見落とす可能性が残る | 実装を急がずに済む場合は、運用開始や問い合わせの発生を再開の候補とする。延期やリスクの受容は人に委ねる |

判断を残す必要があるときは、同じ論点に根拠、影響先、推奨と不利益、反証を添える。既存チケットでもよい。未回答は `waiting`、次の判断機会が決まった延期は `deferred`。権限のある人が「この版は再入力を許容し、変更しない」と選んだら、対象と理由、根拠を付けて `decided` とし、正本の変更がなければ `reflection: "not_needed"` を残す。同じ前提で再質問しない。後から保存禁止が判明したら、影響する範囲と再検討の理由を示す。元の決定は書き換えない。

## 決まった内容を正本に戻す

[依頼](example/decisions/draft/projects.json)の題名は「翌日再開」だが、[論点](example/topics/draft-restore.json)と[委任・採択の記録](example/decisions/draft/decisions.json)で選んだのは、開き直した時に `2027/04/` をそのまま戻すこと。[下書きの仕様](example/decisions/draft/records.json)の変更案には保存期限を補わない。仕様案を誰が書いても、復元する内容を決めたのは委任を受けた業務担当である。提出時の必須条件、別製品、画面設計はそのまま残る。

採択の可否を答えるときは、対象の版と範囲、判断の状態、決定権者を先に示す。権限を確認できない人の賛同しかなければ、採択は保留する。保留を解く条件と、今できる調査やその担当を分けて記す。調査を終えても、決定権者の選択が必要な場合はその記録を確かめる。

```sh
r=skills/traceability-visualization/references
d="$r/example/decisions/draft"
node "$r/decision-proposal.mjs" "$d/projects.json" --topics "$r/example/topics/draft-restore.json" \
  --decisions "$d/decisions.json" --as-of 2026-12-16
```

- 決定記録 `ask.decision-records@1.0.0` は決定権者が管理する信頼できる入力を使う。ツールは本人確認や発言の意味の判定をしない。AIの提案と派生資料には同じ `origin` を残す。選択の原典 `evidence_ref` を、提案や賛同だけで置き換えない。
- `statement` には採択された記述を入れる。変更後の文面 `to` はここからそのまま取り出す。別の文面は入力できない。例えば「翌朝も」と選択した原典があればその語を残す。文面まで合意していなければ、人が確認できる案にとどめ、書き込まない。現行の記述を維持する選択なら `statement` は `from` と同じで、理由は論点に残す。
- 同じ根拠のまま反映状況だけが進んだ場合は、選択時点の版と委任を照合する。再検討を挟んだり、採択の根拠が変わったりした場合は旧決定を適用しない。先行する判断も原典まで確認する。調査の完了は、調査を依頼された事実についてだけ後続の作業を進める根拠になる。
- 論点の ID・版・範囲・決定者・根拠と、正本の決定権を照合する。委任があれば、委任者、決定者、対象版、範囲、選択時の有効期間を確認する。開始日を含み、終了日は含まない。採択した発言、例外、再検討条件も残す。調査の終了やチケットの完了だけで選択は成立しない。
- 業務判断 `business` は要求、観測できる動作 `behavior` は仕様、設計判断 `architecture` は ADR に戻す。ここで提案できるのは、適用先を一つに絞った既存項目の `title` または `note` の変更である。複数の適用先にまたがる記述や複雑な改訂は正本側で範囲を確認する。
- `decision` が `decided` なら同じ質問はしない。`reflection` が `proposed` なら `from`、`to`、`reason`、`example` と対象版を確認する。現行の記述で足りる場合は `not_required`、次の版が採択内容と一致すれば `reflected` と表示する。変更した人は推定しない。旧版、相反する選択、適用前の判断は該当部分を保留する。
- `withdrawals` は `replaces` に明記された同じ範囲の未決の分岐から、他の未決事項が依存するものを除いた取り下げ案である。正本側で理由と旧版を履歴に残す。論点を削除しない。
- `implementation` の `linked` は該当版の実装参照があることだけを示す。`implementation_refs` から実装を調べる。`verification` は反映対象の版と時期を照合した検査の状態で、検査と実行記録は `checks` に残る。決定や反映だけではどちらも `unknown` のままである。

CLI は読み取り専用である。正本を管理するプロジェクトに書き込み権限と一括更新の仕組みがある場合だけ、`decision-proposal.mjs` の `proposeDecisions({profile, topics, decisions, asOf})` と `applyDecision(config, entry.fingerprint, authorizedCompareAndSwap)` を使える。後者は直前に入力を再照合し、一致する変更案だけをプロジェクトの同期関数に渡す。この関数で書き込み権限、原文の SHA-256、対象版、変更前の値を照合し、原子的に対象を更新して版を一つ進める。競合時は書き込まない。関数を生成した変更案や入力ファイルから取得しない。反映を確認できない場合は再実行の前に正本を読み直す。

## 申告と独立に動作の違いを調べる

```sh
r=skills/traceability-visualization/references
d="$r/example/decisions"
node "$r/decision-impact.mjs" "$r/example/projects.json" --change "$d/change-business.json" \
  --observations "$d/observations.json" --format markdown
```

[観測例](example/decisions/observations.json)では、注文確定額が107円のときに表示額が107円から105円に変わる。変更案の `aspect` だけを `implementation` に変えてもこの差は残る。実装の誤りなら今回のレビューで修正を求める。概算を許す意図があれば、その依頼の原典 `request_ref` を付け、金額一致条件を変更するか商品責任者に確認する。0円だけが横棒になる場合も、従来のテスト結果と分けて記録する。

計算式を変える場合は、同じ入力で変更前後の計算結果を比べる。さらに、各版で同じ注文の表示額と確定額を照合する。実測が足りなければ、どちらの比較に何が足りないかを示し、調査担当に引き継ぐ。現行の一致条件に反する例があれば、その変更を止めて修正を求める。条件の改訂が保留中でも、確認した違反は残す。

1. レビュー側で変更前後の同じ入力と利用側を調べ、現在の契約から期待値を取り出す。`ask.decision-observations@1.0.0` を案ごとに一つ渡す。`case_id`、`source_fingerprint`、`as_of` は変更案とそろえる。入力例は架空の観測である。コマンドはアプリを起動せず、観測の真偽や期待値の意味は原典で確認する。
2. `checks` には対象版 `subject`、正本の位置とハッシュ `source`、利用先 `consumer`、観測記録 `evidence_ref`、`input`、`before`、`after`、`expected` を残す。未登録の判断は `subject` と `source` の代わりに `candidate` を記す。元の決定をたどる場合は、変更案の `topic_id`、`revision`、`evidence_ref`、`origin` を `topic` に引き継ぐ。この参照から承認を推定しない。
3. 観点 `aspect` は結果、既定値、例外、データ破棄、権限、責務、互換性に応じて `outcome`、`default`、`exception`、`discard`、`authorization`、`responsibility`、`compatibility` を使う。前提の変更には `premise_ref` を付ける。共用端末で新たな保存禁止条件があるなら、その適用先だけ再検討する。
4. 未確認の利用先は `unverified` に明記する。出力 `effects` は変更なしの例も残す。古い出典や経路の不足は `gaps` で確認する。検出できた件数から、未観測の利用先も含めた見逃し率は求められない。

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
