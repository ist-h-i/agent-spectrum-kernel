# 普段の開発でモデルと論点を育てる

開発者が「注文画面に税込みの総額を表示して」と頼んだら、AIが関係する仕様を確認し、実装と一緒に記録を更新する。人に記帳を頼まない。総額の表示は決まっていて税の内訳だけが未決なら、総額の作業は進める。

## 初回の設定

「このプロジェクトで開発履歴を残して」と依頼されたら、AIが既存のモデルと記録先を確認する。承認済みのプロジェクトで、ルートから次を実行する。以下は Codex での例。Claude Code は `.agents` を `.claude` に置き換える。各例の変数は同じシェルで使う。

```sh
refs=.agents/skills/traceability-visualization/references
node "$refs/work.mjs" init web
```

- `web` はプロジェクト固有の固定ID。既存の [ask-model.json](development-graph.md) はそのまま使う。なければ `ask-work/records.json` を正本とする最小の設定ができる。既存資料があれば重複登録を避け、信頼できる要求・仕様・ADR、実装、テストの範囲だけを初回に設定する。無関係なフォルダーを再帰検索しない。イベントとグラフのディレクトリはモデルの入力から外す。
- 保存範囲はプロジェクト内の `ask-work/`。設定は `config.json`、活動と内部論点は `events/`、構造の観測は `graphs/`。同じ作業領域で次の担当者が読める。別の端末で使う場合は対象者だけが読める共有先を選ぶ。初期設定では活動と構造の履歴をGitの対象から外す。チームで共有する場合は保存先と閲覧者の承認を得て、対象の履歴だけを共有する。未承認の個人情報、会話全文、秘密、ログ本文を含めない。設定は公開・送信や他のスキルの有効化を許可しない。
- 既存の論点の正本がチケットなら、そこを維持し、活動の `tickets` で参照する。同じ論点を二重管理しない。新しい内部論点に公開チケットは不要。設定がない、スキルが未選択、書き込み不可、または限定されたリスク操作なら保存を行わない。照会や独立レビューでは読み取りに限る。

## いつ、何をするか

1. **着手時**　関連する機能の正本、差分、既存Issueを調べ、下の `resume` で今回の作業に対応する論点を読む。共通の前提は一度だけ扱う。出典のない推測は提案のままにする。
2. **実装中**　新しい要求、ドメインの制約、設計根拠や対応関係が生じたら、AIが[該当する正本とコード・検査の参照](development-graph.md)を一緒に更新する。既存IDを使い、意味や適用範囲の変更で版を上げる。例えば新規の未採択の要求は `{"kind":"requirement","artifact_id":"order__tax--requirement","revision":1,"status":"proposed","title":"確認画面で税額の内訳を表示する"}` として登録できる。コードから仕様の採択を推定しない。現行のモデルと無関係な編集には作成不要。
3. **論点を発見した時**　実装やレビューで見つかった矛盾、過剰な設計、不明な要求を既存IDと照合する。影響する利用者、運用状況、取り消しやすさを踏まえ、残す価値があるものだけを内部に記録する。調査で分かることは先に調べる。事実調査は `kind: investigation` とし、調査者 `investigator` と検査根拠を添え、完了時は `decided` と `reflection: not_needed` にする。人の決定欄は使わず、明らかになった選択は別の論点として扱う。今の選択で結果が変わるときだけ、選択肢、推奨と不利益、誰が決めるかを添えて尋ねる。回答待ちは中断や引き継ぎの前に保存する。
4. **回答後**　権限・対象・根拠を確かめる。賛意や沈黙を決定にしない。判断、正本への反映、実装、検証を区別し、影響する範囲だけを再開する。前提が変われば根拠を添えて再検討を促す。
5. **終了前**　意味のある作業単位で実績と参照を残す。検証済みの通常実装ではグラフを一度同期する。管理ランナーが担当する場合は任せ、直接利用なら `node "$refs/traceability.mjs" --sync-graph` を実行する。構造と入力に変化があれば観測が残る。中断中や失敗時は同期しない。保存に失敗した場合は未記録の範囲を伝える。保存結果は合意やテスト成功の証明にはならない。

## 別セッションで再開する

```sh
node "$refs/work.mjs" resume '{"operation":"design","layer":"ui"}'
node "$refs/work.mjs" resume '{"operation":"completion","completed":"order-tax"}'
node "$refs/work.mjs" resume '{"operation":"checkpoint"}'
```

[既存の絞り込みとページ送り](context-guide.md#topics)を使う。実装なら `implementation` と必要な `namespace`・`path`、仕様変更なら `specification` と版付きの `ref` などを使う。回答後は2行目のように前提の解消を確認する。期限・参照先の変更は3行目で点検する。決定済みでも反映待ちは作業に戻す。以前の質問を条件が変わらないまま繰り返さない。

## AIが記録する例

`record` は標準入力からJSONを1件読む。以下は税の内訳だけが判断待ちの例。簡単な論点では不要な項目を省く。

```sh
node "$refs/work.mjs" record <<'JSON'
{
  "feature":"注文確認","importance":"高","evidence_refs":["request:27"],
  "topic":{
    "topic_id":"order-tax","revision":1,"kind":"choice","state":"waiting",
    "origin":"request:27","scope":"注文確認","question":"税額の内訳も表示するか",
    "reason":"法人利用者は内訳が必要。全顧客に表示するかは未決",
    "decider":"商品責任者","resume":{"operation":"design","layer":"ui"},
    "blocks":["税額の表示"],"can_continue":["総額の表示"],
    "recommendation":"確定した税額が取得できる場合だけ表示する",
    "tradeoff":"取得できない注文では内訳を確認できない"
  }
}
JSON
```

次は実装1件の例。IDは操作の再試行でも維持する。人と役割はその機能への関与を確認できた場合だけ記す。AIの作業を依頼者に帰属させない。機能の重要度は当時の根拠を使い、Issueの優先度と区別する。不明な項目は省く。

```sh
node "$refs/work.mjs" record <<'JSON'
{
  "id":"checkout-27-display","kind":"implementation","feature":"注文確認",
  "people":[{"name":"担当A","role":"実装"}],"tickets":["github:org/shop#27"],
  "models":[{"namespace":"web","kind":"requirement","artifact_id":"order__summary--requirement","observed_revision":2}],
  "evidence_refs":["change:checkout-27","src/display.js"]
}
JSON
```

- 活動の種別は `implementation / design / review / verification / investigation / change`。関連する内部論点は `topic_id`、外部IssueやPRは提供元・リポジトリ・種別が分かる参照を記す。根拠には版が分かる識別子や検証結果の場所を使う。発生時刻 `at` は省略時に記録時刻。過去の観測を入力する場合は `2026-12-16T09:00:00.000Z` のようにUTCで渡す。
- 論点は [topic](schemas/topic.schema.json) の現行内容を毎回渡す。更新時は同じ `topic_id` の `revision` を1増やす。`history` は自動で復元する。照会結果の計算列は渡さない。論点を[決定の反映](decision-guide.md)に使うときは、`work.mjs topics` の出力を許可された入力範囲外の一時ファイルに保存し、`--topics` に渡す。既存の判断根拠を変更する前に `reopened` を挟む。
- 正式な採択は `topic.state` を `decided`、`reflection` を `pending` にし、論点の外側に `"human":{"by":"商品責任者","outcome":"adopt","ref":"decision:tax-1"}` を加える。見送りは `decline`、リスク受容は `accept-risk` で、いずれも `reflection: not_needed` とする。別の変更を採用する場合は独立した選択として残す。保留は `deferred` と `defer`、取り下げは `withdrawn` と `withdraw`。反映後は決定時の `topic.refs` と内容を保ち、版・日付・`reflection` だけを更新する。`recorded` に進め、外側の `models` に同じ対象の反映後の版、`evidence_refs` に反映先の根拠を追記する。決定時に正本がなかった場合は `topic.refs` を空のまま保ち、作成した初版を `models` に指定する。再開時は `human.outcome` と決定時の `decision_refs` を確かめる。見送った提案を実装しない。反映不要なら `not_needed` を使う。ツールは本人確認を行わない。
- IDや版の競合を上書きしない。正本を照合してから統合する。履歴はローカルの記録で、マージ済み・本番適用済みとは限らない。

## 後から見る

[自然言語での照会](product-evidence.md)では、`node "$refs/work.mjs" view` のJSONを使う。例は `view --period day --from 2026-12-01 --to 2026-12-31 --format html`。標準出力を入力範囲外の新規ファイルに保存する。`--feature`、`--importance`、`--person` は完全一致。個別の絞り込みでは製品全体の構造と判断待ちを除く。集計はUTCの日別・月別。別の単位や時差の依頼では、元の時刻から集計し直す。
