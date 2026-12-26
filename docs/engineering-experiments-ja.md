# 迷っている判断に合わせて検証を選ぶ

「価格をキャッシュしてほしい」と言われたとき、どこに時間がかかっているかで打ち手は変わります。照会の重複が原因なら、まとめて問い合わせるだけで済むかもしれません。表示処理が遅いなら、価格を保存しても解決しません。どちらを試すかは記録から判断できます。古い価格で見積もってよいかは、業務責任者が決めます。

このガイドでは、こうした判断を助ける五つの例を紹介します。必要な例だけを選んでください。仕様が明確な小さな変更に、試作や新たな評価は要りません。

## どこから始めるか

| 相談内容 | ASK がすでに扱っていたこと | 今回試せること |
| --- | --- | --- |
| 同じ指摘が繰り返される | 指摘の記録と改善先の選択 | 原因を取り除く変更を選び、過去の違反と正しい例を両方試す |
| 手順を減らしたい | 指示の版管理と採用判断 | 重複箇所を探し、統合・削除・自動検査への置き換えを別々に提案する |
| 依頼の背景が曖昧 | 要求、責任、未決事項の整理 | 別の問題設定と、それぞれを見分ける観測を示す |
| 設計案を選べない | C4モデルと仕様候補の可視化 | 同じ入力で試作を動かし、組み合わせた案も比較する |
| 並行処理で約束を守れるか | 検証に必要な証拠の定義 | 有限モデルで違反に至る最短の操作列を探す |
| 実際の操作を再確認したい | プロジェクトの起動方法や検証手順の記録 | ローカルCLIの例を再実行し、コードや期待値の変更を検出する |
| スキルを外してもよいか | 評価課題の選択、反復、失敗の記録、復旧 | 比較条件を先に固定し、読み込みの証拠と匿名の採点を照合する |
| 変更の効果が安定しない | 再現、仮説の反証、回帰テスト | 単独案と併用案を繰り返し測り、ばらつきで判断できない場合は保留する |

例は開発版のチェックアウトのルートで Node.js 24 を使って実行します。npm 1.4.0 のパッケージから初期化した場合は、ワークスペースの `source/` で同じパスを使えます。開発用テストはチェックアウトにだけあります。

Codex の導入先では `.agents/skills/`、Claude Code では `.claude/skills/` に選択したスキルが入ります。普段の開発例は `daily` で試せます。知識の登録や効果の評価を依頼する場合は `organizational` などで対象が選択済みか確認します。以前のファイルが残っていても、現在の `selected_skills` に含まれなければ使いません。導入先を更新するときは[適用と復旧の手順](adoption-apply.md)で計画と差分を確認してください。

## A　要望から設計を選ぶ

「価格のキャッシュが必要か、代案を試して判断したい」と依頼します。`requirement-grill` で照会と描画を切り分け、照会に絞れたら `grill-design` で[見積の試作](../skills/grill-design/references/prototype.md)を比べます。

```sh
node skills/grill-design/references/prototype.mjs
```

架空の見積6行に対して、逐次照会は6回、重複の除去と一括照会はそれぞれ3回、併用すると2回です。どの案も元の順序を保ち、0円と未登録を区別します。見積内で価格が変わらず、照会回数を優先するなら併用案が有力です。実サービスの待ち時間は測っていません。

責任者が見積ごとの再照会を選んだ場合は、価格改定の前後で結果が変わる例を仕様とテストに渡します。C4では見積サービスと台帳の間で誰が件数を制限するかを示せます。試作を採用する判断と本番コードを変更する許可は別に扱います。

## B　指摘の原因を取り除き、重複を減らす

ASK の旧版では、分類名として文字列を期待する箇所に配列 `["instruction_gap"]` を渡しても、JavaScript がキーを文字列に変換して受理していました。そこで入力と再読込で同じ判定を使い、分類名の型を検査します。誤った形を受け付けず、正しい入力では従来の提案を作れることをテストします。

```sh
node --test scripts/test-instruction-loop-feedback.mjs
printf '%s\n' '["skills/requirement-grill/SKILL.md"]' |
  node scripts/finding-intake.mjs audit --project . --selection -
```

下のコマンドは、指定したファイルで同じ段落が現れる位置だけを返します。変更前の `997c226d` では要求のテンプレートが60行目と95行目にあり、任意項目も重複していました。手順から出力欄を参照するように改め、決定者と未決事項の欄を残しました。仕様書やADRを読者が必要とする場合や、安全上の制約を示している場合は、重複だけを理由に削除しません。

[再発防止の選び方](../skills/review-code-health/references/prevention.md)と[記録から改善案を作る手順](finding-intake.md#feedback-destinations)を参照してください。現在の不具合はその場で扱い、知識として残す必要があるものだけを既存の台帳に渡します。業務ルールの確定には権限を持つ人の判断が必要です。

## C　最後の1席を二重に予約できるか

[構造モデルの例](../skills/architecture-modeling/references/last-seat.json)と同じ仕様項目 `reservation__last-seat--specification@2#no-overbooking` について、2人が1回ずつ申し込む場合を調べます。[モデルとCLIの対応表](../skills/test-first-verification/references/engineering-checks.md)から、反例の各操作を実装までたどれます。

```sh
refs=skills/test-first-verification/references
node "$refs/last-seat/model.mjs" split  # 反例を見つけるため終了値は1
node "$refs/last-seat/model.mjs"        # 確定時に空席を再確認する案
(
  cd "$refs/last-seat" || exit 2
  out=$(mktemp -d) || exit 2
  node ../runtime-check.mjs prepare acceptance.json > "$out/probe.json" &&
    node ../runtime-check.mjs run "$out/probe.json"
)
```

Aが空席を確認 → Bも確認 → Aが予約を確定 → Bも確定。確認と確定を分けた案では、4手で同じ席を2人に約束してしまいます。確定時に共有の空席数を確認して更新する案は、モデル内の10状態・12遷移で違反がありません。実装では競合時と順番に申し込む場合の両方で、1人が予約でき、残席が0になることを別に確かめます。

ASK の Formal Verification Contract は何を確認するかを定めます。数学的な検査で保証できるのは、モデル化した条件の範囲です。探索の打ち切り、ツールの不足、対象の変更は未確認のまま残します。データベースの原子性、再試行、障害復旧はこの例の対象外です。

生成する検証資産は、信頼できるオフライン用 Node CLI が対象です。実行時に親の環境変数を渡しませんが、通信は遮断しません。Web UI、API、サービスやライブラリは、まずプロジェクトの既存テストを使います。検証資産を作り直す前に、期待値の根拠と実装の対応を確認します。

## D　スキルを外して比較し、元に戻す

[比較の設定例](../skills/skill-effectiveness-evaluation/references/ablation.md)に従い、評価の承認前に対象と変更内容、判定基準を決めます。スキル全体を外す場合は Component、選択済みのスキルを簡素化する場合は Full または Component を使います。段階式の課題は、各段階のログをまとめて照合できないため、比較の対象から外してください。

単独の評価では、完了した評価のディレクトリを指定して `ask evaluate ablation --root RUN` を実行します。改善サイクルで結果の確認や変更の承認を待っている場合は、`ask evaluate ablation --root CYCLE` を使います。`CYCLE` は改善サイクルのディレクトリです。再採点で比較対象が変わった場合も、こちらから現在の採点用データを作ります。採点者には対応表を渡さず、表示順を入れ替えた回答を別々に提示します。

`ask loop advance --root CYCLE --config CONFIG.json --ablation-record HOST.json` で照合記録を反映します。両条件でテストが通っても、読み込みの裏付けがなければ比較できた組は0件です。`pending_gate.packet.ablation_review` で判定基準と照合結果を読み、採否を決めます。根拠が足りない場合は、理由を記して判断を保留できます。

```sh
node --experimental-test-module-mocks --test --test-name-pattern='ablation|a final message|blind pairs' \
  scripts/test-instruction-loop-component-runtime.mjs \
  scripts/test-instruction-loop-practical-runtime.mjs \
  scripts/test-practical-evaluation-runner.mjs
```

この合成試験は一時プロジェクトを使います。読み込みの記録がない試行や条件に従わなかった試行を区別し、模擬承認を経て適用と復旧を試します。実モデルの優劣や読み手の理解は測りません。人の評価が必要なら、操作の選びやすさや判断の理由を説明できるかを、コードの正しさと分けて確かめます。

## E　単独の改善と併用の効果を測る

```sh
node skills/doubt-driven-development/references/measure.mjs
```

[計測例](../skills/doubt-driven-development/references/measurement.md)では、6行の見積で商品コードを比較した回数を各案5回ずつ測ります。中央値は基準が18回、見つけ次第探索を終える案が10回、同じ商品の結果を再利用する案が9回、併用案が6回です。処理を省いて0回にした案は価格を返せず、回帰として棄却します。差が試行のばらつきに埋もれる場合は結論を保留します。ほかの負荷でも確かめてから採否を決めます。

## 参考にした範囲

調査時の ASK は [997c226d](https://github.com/ist-h-i/agent-spectrum-kernel/commit/997c226d02d132cfc29b8d01c4c34db8fed53e4a)、[pstack](https://github.com/cursor/plugins/tree/a19705b938adff9da71d626b13e8c7901370f8ef/pstack) は a19705b9 です。pstack の correct、no-prose、reframe、sharpen、arena、検証スキルの生成・保守、statechart、計測と評価の手引きを参考にしました。[MITライセンス](https://github.com/cursor/plugins/blob/a19705b938adff9da71d626b13e8c7901370f8ef/pstack/LICENSE)を確認し、例と実装は ASK 向けに新たに作成しました。特定のエージェントや並列実行を前提にしていません。
