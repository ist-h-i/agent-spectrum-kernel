# 判断の到達状況と配布後の事象

製品ごとの業務範囲や判断待ちの変化は、[製品の履歴と支援候補](product-support.md)で確認できます。

#178 の第4段階Aでは、AI に与える架空の事例を対象に、必要な判断が適切な役割に届いたかを集計します。人を対象にした実証は行いません。AI が生成した人物の発言や機械からの不適切な指示を検出できたかは、#590 の試行結果で判定します。

[開発作業の比較](decision-cycle-evaluation.md)で継続条件を確認しました。第5段階で扱うのは、架空の製品の支援候補を考える演習です。人員の自動配置や個人評価には使えません。

判断の到達状況だけを集計するときは `follow_up` を省きます。配布後の観測が必要でデータを取得できなかった場合は `null` を指定します。後者の判定は `insufficient_evidence` です。ほかの項目にも欠測がある場合を含め、出力の JSON でも省略と `null` を区別します。

## 手元で試す

リポジトリのルートで、同じ事象を30日後と90日後に集計します。日付はすべて UTC の暦日です。

```sh
d=docs/fixtures/decision-support
node scripts/decision-outcomes.mjs "$d/outcomes.json" 2027-01-31
node scripts/decision-outcomes.mjs "$d/outcomes.json" 2027-04-01
```

## 判断と配布後の事象

[入力例](fixtures/decision-support/outcomes.json)から `ask.decision-outcomes@1.0.0` を生成します。`complete` は指定項目を集計できたことだけを表します。

| 項目 | 数え方 |
| --- | --- |
| `expected` | 事前に定めた判断ごとに ID、必要日 `due`、決定権のある役割 `role` を記録します。基準日までに必要になった件数が分母です。期限前の ID は `not_due` に残します。 |
| `actual` | 同じ ID に届いた日と役割を記録します。届かなかったことを確認した場合は両方を `null` にします。期日内に指定の役割へ届くと `on_time` に数えます。質問なしでも無断決定 `unauthorized`、再開漏れ `missed_resume`、過剰な質問数 `extra_questions` を記録します。 |
| `comparison` | 期間と観測条件を特定する ID を予定と実際で照合します。条件の欠測・不一致、分母なし、未観測・項目不足の判断があれば `insufficient_evidence` とし、全体の件数を `null` にします。`missing` は欠測 ID、`observed` は観測できた分の内訳です。重複や予定外の ID はエラーです。 |
| `resources` | AI の処理時間と待ち時間はミリ秒、維持費と追加の AI 費用は同一通貨の百万分の一単位で別々に受け取ります。未取得値と人の作業時間は `null` です。換算や費用対効果の推定はしません。 |
| `follow_up` | 配布版 `releases` と変更 `changes`、事象 `events` と修正 `fixes` を ID で結びます。発生・発見・記録を `occurred`、`detected`、`recorded` に分けます。事象が0件でも対象版と変更の対応は出力に残します。訂正は同じ ID の次の版として追加し、基準日までの最新版を集計します。旧版は `corrections` に残ります。 |

観測開始から `window_days` 日未満なら `pending`、未利用なら `unused`、基準日までのデータがなければ `unavailable` です。件数は `observed` の場合に限って出します。例では30日後に原因候補が1件、確認済みが0件です。90日後には訂正と遅れて判明した事象で確認済みが2件です。新規要求1件も同じ修正を共有するため、修正は1件です。未発見の不具合がないとは判断できません。
