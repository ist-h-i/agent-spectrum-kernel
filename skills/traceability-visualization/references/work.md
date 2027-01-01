# 普段の開発でモデルと論点を育てる

開発者が「注文画面に税込みの総額を表示して」と頼んだら、AIが関係する仕様を確認し、実装と一緒に記録を更新する。人に記帳を頼まない。総額の表示は決まっていて税の内訳だけが未決なら、総額の作業は進める。

## 初回の設定

「このプロジェクトで開発履歴を残して」と依頼されたら、AIが既存のモデルと記録先を確認する。承認済みのプロジェクトで、ルートから次を実行する。以下は Codex での例。Claude Code は `.agents` を `.claude` に置き換える。各例の変数は同じシェルで使う。

```sh
refs=.agents/skills/traceability-visualization/references
node "$refs/work.mjs" init web
```

- `web` はプロジェクト固有の固定ID。既存の [.ask/models/profile.json](development-graph.md) はそのまま使う。なければ `.ask/models/records.json` を正本とする最小の設定ができる。既存資料があれば重複登録を避け、信頼できる要求・仕様・ADR、実装、テストの範囲だけを初回に設定する。無関係なフォルダーを再帰検索しない。イベントとグラフのディレクトリはモデルの入力から外す。
- `.ask/config/project.json` を有効化の根拠とする。`.ask/models/profile.json` の `root` は設定ファイルのある場所から見た相対パス。リポジトリ直下は `../..`、サブプロジェクトなら `../../web` とする。ASK本体では配布元の `skills/traceability-visualization/references` を直接使う。
- 同じ変更のモデル、開発履歴と構造の観測値をコードと一緒にレビューする。承認された共有範囲で `.ask/config/`、`models/`、`issues/`（論点）、`decisions/`（人の判断と反映）、`history/`（活動）、`metrics/`（時点ごとの構造）、`.ask/.gitignore` をGitに含める。論点の版はフォルダをまたいで同じIDで追う。ブランチ統合時に同じ論点・版の内容が異なる場合は正本を照合し、一方の記録を黙って捨てない。
- 記録はリポジトリの閲覧者全員が読める。未承認の個人情報、会話全文、秘密、ログ本文は入れない。リポジトリへの送信は別の認可を要する。`.ask/local/` の個人設定、Gitの内部にある個人の計測値、`.ask/cache/` の再生成用グラフや外部Issueのコピーは共有しない。個人計測の有効化は各利用者が選ぶ。
- 既存の論点の正本がチケットなら、そこを維持し、活動の `tickets` で参照する。同じ論点を二重管理しない。新しい内部論点に公開チケットは不要。設定がない、スキルが未選択、書き込み不可、または限定されたリスク操作なら保存を行わない。照会や独立レビューでは読み取りに限る。

## 初期分析と再分析

`init` でできるのは記録先まで。初期構築を任されたAIは、既存の導入資料とモデルを起点に次を行う。既存のWikiがあればそこを更新し、`.ask/README.md` から案内する。なければそのファイルをWikiとしてGitで共有する。人が書いた説明や過去の記録は保持する。

1. **何に使うかをつかむ。** 利用者、権限、主な操作を、画面、公開API、コマンド、定期処理など実際の入口から洗い出す。代表的な入力がどの境界を通り、何が保存され、失敗時に誰がどう復旧するかを調べる。設定、運用、テスト、ADRとも照合する。初回は主要な機能群を一巡し、再分析では新設・変更・廃止と前回の空白を確認する。件数を目標にしない。
2. **判断に使う関係を残す。** 要求、業務規則、仕様、契約、制約、設計判断を原典に結ぶ。既存のIDと版を再利用し、[モデルの設定](development-graph.md)で依存先と適用範囲、実装の場所、実際にその性質を確かめる検査を関連付ける。元資料を読めない形式なら原典の場所と元のIDを索引に残す。同じ説明の写しや全ファイル分の要求を作らない。
3. **Issueを突き合わせる。** 許可されたトラッカーで取得範囲と時点を確認し、ページ末尾までの未完了分と関係する過去の判断を調べる。関連は本文、変更、検査で確かめる。クローズ理由と解決の証拠を区別する。活動の `tickets` にIssueとPRを区別できるURL、`models` にその時点の版、`evidence_refs` にWikiと調べた原典を残す。対象が異なる調査は分ける。トラッカーにない重要な未解決事項は下記の手順で扱う。取得できなかった範囲は不明のまま示す。
4. **Wikiを入口にする。** 操作ごとに原典、モデルID、実装、検査、Issueや内部論点へのリンクを示す。[領域や確認ポイントの書き方](product-evidence.md)を使い、調査した版、資料間の差、未分析の範囲と再確認する条件を添える。取り下げた案や現行と異なる旧Issueに活動の対応を新設しない。実装・レビュー用の資料からも案内する。全件の状態表は複製しない。
5. **別の作業者の目でたどる。** 次の照会と実ファイルで、ある操作から仕様、関連Issue、検査へ、さらにIssueから該当する版へ戻れるか確かめる。不明な参照や実行証拠のない検査は区別する。再分析で新しい事実がなければ同じ記録を増やさない。

仕様項目を追加する場合は、安定した `item_id` と `revision` を定め、モデル間の参照、実装、検査、活動にも同じ項目と対象版を使う。初期分析や再分析で単一プロジェクトの仕様を整えたら、[仕様索引の生成と照合](guide.md)（`--spec-index`、`--check`）で、項目の欠落や参照切れを確認する。プロジェクトをまたぐ検査には横断レポートを使う。索引を作る目的で不明な版を補わない。

### Wikiと記録を照合する

「モデルをビジュアライズして」なら [モデルの関係を図にする](product-evidence.md) に従い、`wiki --format html` で全体図から始める。Wikiの行にはモデルの完全なIDをバッククォートで囲んで書き、実装・テスト・記録の相対リンクやGitHubのIssue・PRへのリンクを置く。同じIDの複数項目は `artifact_id / item_id` で区別する。

`node "$refs/work.mjs" wiki` は現在のプロジェクトのモデルと保存した記録から、その場でJSONを返す。ファイルやトラッカーには書き込まない。手書きの説明は `wiki` のパスから読む。未作成なら `null`。照会に不要な本文や個人の記録は転記しない。

- `models` で原典、他のモデルへの参照と版、実装場所、検査と根拠を確認する。`work_ids` から `work` の活動や最新の内部論点に進む。チケットはその作業に関連した記録で、各仕様の採択を意味しない。Issueの現状は元のトラッカー、構造図の詳細は[コンテキスト照会](context-guide.md)で調べる。
- 逆に `work` の `tickets` から調べる場合、プロジェクト、種類、ID、項目、版まで一致するのは `same_revision` のみ。`different_revision` は当時と版が違い、`unknown` は現在の対応を確認できない。判断当時の `topic.refs` と反映先の `models` を区別する。過去の経緯は `view` と `topics` でたどる。

## 以前の配置から移行する

AIが書き込みを止めた状態で旧一式を作業領域外に保全し、移行先に異なる内容があれば上書きしない。これまで非公開だった活動と論点の共有範囲を確認し、承認されたものだけをGitに含める。

1. 旧 `ask-model.json` を `.ask/models/profile.json` に移し、各プロジェクトの相対ルートを2階層分調整する。`ask-work/records.json` は `.ask/models/records.json` に移し、設定と参照を直す。
2. `ask-work/config.json` は `.ask/config/project.json`、`graphs/` は `.ask/metrics/` へ移す。`events/` は人の回答を含む版を `.ask/decisions/`、その他の論点を `.ask/issues/`、活動を `.ask/history/` に移す。ID・版・時刻を保つ。
3. `.ask/.gitignore` に `/local/`、`/cache/`、`*.tmp` を1行ずつ置く。外部Issueのコピーは `.ask/cache/` に移し、共有記録はチケットを直接参照する。旧 `.agent-spectrum-kernel/codex-metrics.json` の個人設定は本人の作業領域だけで `.ask/local/codex-metrics.json` に移す。
4. `work.mjs view`、`work.mjs topics` と `traceability.mjs --sync-graph`、`--check-graph` で旧版との対応と件数を確認する。移行を確認した旧配置と再生成済みの旧 `.agent-spectrum-kernel/model-graph.json` を片付け、他の導入管理ファイルは保つ。

## いつ、何をするか

1. **着手時**　Wikiから関係する機能の正本、差分、既存Issueを調べ、下の `resume` で今回の作業に対応する論点を読む。必要なら `wiki` で版と参照を確かめる。共通の前提は一度だけ扱う。出典のない推測は提案のままにする。
2. **実装中**　新しい要求、ドメインの制約、設計根拠や対応関係が生じたら、AIが[該当する正本とコード・検査の参照](development-graph.md)を一緒に更新する。既存IDを使い、意味や適用範囲の変更で版を上げる。例えば新規の未採択の要求は `{"kind":"requirement","artifact_id":"order__tax--requirement","revision":1,"status":"proposed","title":"確認画面で税額の内訳を表示する"}` として登録できる。コードから仕様の採択を推定しない。現行のモデルと無関係な編集には作成不要。
3. **論点を発見した時**　実装やレビューで見つかった矛盾、過剰な設計、不明な要求を既存IDと照合する。影響する利用者、運用状況、取り消しやすさを踏まえ、残す価値があるものだけを内部に記録する。調査で分かることは先に調べる。事実調査は `kind: investigation` とし、調査者 `investigator` と検査根拠を添え、完了時は `decided` と `reflection: not_needed` にする。人の決定欄は使わず、明らかになった選択は別の論点として扱う。今の選択で結果が変わるときだけ、選択肢、推奨と不利益、誰が決めるかを添えて尋ねる。回答待ちは中断や引き継ぎの前に保存する。
4. **回答後**　権限・対象・根拠を確かめる。賛意や沈黙を決定にしない。判断、正本への反映、実装、検証を区別し、影響する範囲だけを再開する。前提が変われば根拠を添えて再検討を促す。
5. **終了前**　意味のある作業単位で実績と参照を残す。検証済みの通常実装ではグラフを一度同期する。管理ランナーが担当する場合は任せ、直接利用なら `node "$refs/traceability.mjs" --sync-graph` を実行する。構造と入力に変化があれば観測が残る。中断中や失敗時は同期しない。保存に失敗した場合は未記録の範囲を伝える。保存結果は合意やテスト成功の証明にはならない。

通常開発で仕様や接続先を変更したら、現在の入口が案内する資料も照合する。該当する確認ポイントと条件表の版・参照行を見直す。文書を直す判断が未確定なら差を残す。解消を原典で確認できたら現在の警告を外し、経緯は元のIssueや履歴に残す。

## 別セッションで再開する

```sh
node "$refs/work.mjs" resume '{"operation":"design","layer":"ui"}'
node "$refs/work.mjs" resume '{"operation":"completion","completed":"order-tax"}'
node "$refs/work.mjs" resume '{"operation":"checkpoint"}'
```

[既存の絞り込みとページ送り](context-guide.md#topics)を使う。実装なら `implementation` と必要な `namespace`・`path`、仕様変更なら `specification` と版付きの `ref` などを使う。回答後は2行目のように前提の解消を確認する。期限・参照先の変更は3行目で点検する。決定済みでも反映待ちは作業に戻す。以前の質問を条件が変わらないまま繰り返さない。

機能の変更、移動、改名や廃止で説明や参照が古くなる場合、同じ差分でWiki、現行モデル、Issueへの導線を修正し、`wiki` と実物でたどり直す。過去の活動や判断を新版で書き換えない。既存プロジェクトにWikiがなければ、承認された記録範囲で今回の機能から始め、未調査の部分を明記する。小さな修正のたびに全体を再調査しない。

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

完了前に、変更差分と `work.mjs view --period day` の明細を見比べる。後で判断や集計に使う変更に絞り、実装を検査やマージのたびに数え直さない。PR作成前は既知のIssueや変更箇所を残し、作成後の検証ではPRと対象コミットを参照する。記録のためだけに質問しない。

既存テストと仕様の対応が明確なら、[モデルの設定](development-graph.md)の `tests` とテスト直前の `@trace` で結ぶ。検査した範囲だけを示し、合否はその版の実行記録を根拠にする。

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
