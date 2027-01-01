# npm配布

npmパッケージは、ASKのCLI・標準スキル・自己改善の実行処理を配布します。
`npm install` はパッケージを追加します。この時点では、AIへの指示やスキルは利用先に配置されません。
この手順の対象は `@hiroshi.inoue/agent-spectrum-kernel@3.0.0`、ライセンスは[MIT](../LICENSE)です。
パッケージ版と、manifestの資産版、過去のpersonal-v1公開タグは区別します。

**1.x から更新する場合**は、モデルの ID と参照を一緒に変更し、C4 モデルを新しい形式に移行してください。[移行手順](https://github.com/ist-h-i/agent-spectrum-kernel/blob/v2.0.0/docs/npm-release-2.0.0.md#upgrade-from-1x)を確認してから、既存のプロジェクトに適用してください。

## 2.x からの更新

以前のワークスペースを残し、更新前にプロジェクトの設定をバックアップしてください。設定は自動で移行されません。ファイルを移すときは書き込みを止め、移行先に別の内容があれば先に差分を確認してください。

- **モデルグラフ**　`ask-model.json` を `.ask/models/profile.json` に移し、各プロジェクトの `root` を新しい場所からの相対パスに直します。例えば `.` は `../..` になります。設定や生成先を参照するスクリプトも更新します。新しい生成先は `.ask/cache/model-graph.json` です。アダプターの更新後、`--sync-graph` と `--check-graph` で[グラフを再生成して確認します](../skills/traceability-visualization/references/development-graph.md#更新を確認する)。
- **開発履歴**　[開発履歴の共有](../skills/traceability-visualization/references/work.md)はプロジェクトの承認を得てから有効にします。コミットする前に記録の内容を確認し、`.ask/local/` と `.ask/cache/` は Git の管理対象から外します。
- **Codex の個人計測**　ASK 3 は `.agent-spectrum-kernel/codex-metrics.json` を読みません。計測を続ける人はアダプターの更新後に[個人設定](codex-metrics-collector.md)を行います。チャットでは `npx --no-install ask chat-metrics enable --target .` を実行し、`status` とフックの信頼設定を確認します。管理ランナーだけで計測する場合は、Git が無視し、追跡していない `.ask/local/codex-metrics.json` に自分の設定を移します。

## 導入と保存先

Node.js 24.x を用意し、利用先のプロジェクトのルートで次の2行を実行します。ワークスペースはプロジェクトの外に作ります。下の例では、プロジェクトと同じ親ディレクトリに新しいフォルダを作ります。導入元と導入先が入れ子になっていると適用できません。

```sh
npm install @hiroshi.inoue/agent-spectrum-kernel@3.0.0
npx --no-install ask init --workspace ../my-ask
```

ASK本体を変更して配布物を試す場合は、開発用チェックアウトで `npm pack` を実行し、生成した `.tgz` を別プロジェクトにインストールできます。
[設計・検証・改善の実行例](engineering-experiments-ja.md)は、npm 3.0.0 で試せます。

作成されるフォルダには、実行コードと標準資産の `source/`、候補・評価・版管理のための
`state/`、版と保存先を記録した `.ask-workspace.json` が入ります。GitやGitHubアカウントは不要です。
既存の保存先は上書きしません。npmのキャッシュやnode_modulesから独立しているため、
npmの更新やキャッシュ削除によって途中の評価や採用資産は消えません。

## 要求とテストの対応を確認する

導入計画を作る前に、同梱の注文処理の例を試せます。次のコマンドは一時フォルダでサンプルのテストを4件実行します。出力先の `orders.html` には未使用のファイル名を指定してください。

```sh
node ../my-ask/source/skills/traceability-visualization/references/example/demo.mjs html > ../my-ask/orders.html
```

ブラウザーで `../my-ask/orders.html` を開き、要求 `order__confirmed-total--requirement` を確認します。画面とAPIのテストはそれぞれ成功していますが、両者の連携は未確認です。[自分のプロジェクトでの使い方](../skills/traceability-visualization/references/guide.md)も参照してください。

新規の `daily`、`organizational`、`full` にはこのスキルが含まれます。既存の選択を維持する更新では自動追加されません。追加するには、次の `setup plan` に希望の構成（例 `--profile daily`）を明示し、既存のスキルが外れないか差分を確認してください。

## プロジェクトに適用する

通常の設計・開発・調査・文書作成・レビュー・検証には **`daily`** が向いています。知識の蓄積やスキルの評価、チームの開発手順の改善も行うなら **`organizational`** を選べます。毎回使うのは、依頼に必要な機能だけです。

**初回導入**では、引き続き利用先のルートで実行します。Claude Codeを使う場合は `codex` を `claude-code` に置き換えてください。知識の蓄積や比較評価も行う場合は、`--profile organizational` を追加します。ASKの導入記録がなく、選んだツールが対応していれば、`daily` が候補になります。`setup recommend --target . --adapter codex` で候補だけを確認できます。

```sh
npx --no-install ask --workspace ../my-ask setup plan --target . \
  --adapter codex --output ../my-ask/state/setup-plan.json
npx --no-install ask --workspace ../my-ask setup check --target . \
  --plan ../my-ask/state/setup-plan.json
npx --no-install ask --workspace ../my-ask setup apply --target . \
  --plan ../my-ask/state/setup-plan.json --dry-run
```

上の3コマンドは利用先を変更しません。保存した計画で、構成、変更するファイル、保護する内容、利用できない機能を確認します。計画が古い場合、必須機能が使えない場合、手元の変更と競合する場合は、原因を解消してから利用先の外に別名で計画を作り直します。**内容を承認する場合だけ、次の2コマンドを実行してください。** 最初の `apply` が、指定した計画を書き込む承認になります。

```sh
npx --no-install ask --workspace ../my-ask setup apply --target . \
  --plan ../my-ask/state/setup-plan.json
npx --no-install ask --workspace ../my-ask doctor --target .
```

選んだツールで利用先を開き、「保存に失敗しても読み込み中の表示が消えない。直して」と依頼してみてください。[目的別の依頼例](prompt-recipes-ja.md#目的から選ぶ)もあります。`doctor` で導入状態を確認できても、AIが実際にスキルを読んだか、テストを実行したかは別に確認が必要です。

**更新や個別設定**では、同じツールの選択を維持する場合、`--profile` と `--purpose` を両方省きます。個別に選んだスキルも引き継ぎます。計画には新しいファイル名を使い、以降のコマンドでも同じ名前を指定します。構成を明示すると、選択の変更を依頼したことになります。

別のツールを追加する場合や導入状態が不明な場合は、`setup inspect --target .` で現状を調べ、必要に応じて対応する構成を明示します。[Codex](../adapters/codex/README.md)と[Claude Code](../adapters/claude-code/README.md)の個別インストーラーでは、従来の初期設定や `--skills` が使えます。個別指定には必要な依存先も含めてください。`--adapter kernel-only` はツール別の設定を含めず、共通部分を導入する計画を作ります。構成を選ぶこと、適用を承認すること、知識の保存を許可することは別々に判断します。

## 画面と日本語の表現

2.1.0から画面の実装とレビュー、日本語表現のスキルが加わりました。新しいワークスペースを初期化し、導入計画を確認して適用してから、利用先で新しいセッションを開きます。

Codex と Claude Code の新規導入では `daily`、`organizational`、`full`、`implementation`、`investigation`、`review` が対象です。個人用のスキル、校正サービス、追加のライブラリは不要です。

| 依頼の例 | 確かめること |
|---|---|
| 申請フォームを作って。承認されるまで変更は反映されません | 変更の条件を操作前に確認でき、申請後に「承認待ち」と分かる。 |
| スマホでこの画面の使いにくい点を調べて | 実際の表示と、操作して分かったことを区別する。レビュー依頼で勝手に実装を変えない。 |
| この通知を日本語にして | 単独で読んでも対象が分かり、未確認の結果を成功や失敗と決め付けない。 |
| このメールを取引先向けに短くして | 誰が誰に何を頼むか、期限、条件、確約の有無が変わらない。 |

ASKの各スキルとその付属資料で判断します。利用者やプロジェクトが指定した手順も尊重します。実行環境が別の指示を読み込む場合があるため、ASK単独の効果を比較するときは、実際に参照したスキルとモデル設定を確かめてください。

通常の依頼でも定型コマンドでも、画面の判断には `ui-ux-design`、実装には `ask-ui-build`、実画面の検証には `ask-ui-review` を使います。人が読む日本語には `ask-japanese-writing` を組み合わせます。依頼が英語でも日本語のラベルは対象です。引用の転記や機械用の値は保ちます。製品の用語、部品、文体を優先します。

**既存の導入先**では、構成を指定しない更新は現在の選択を保ちます。`setup recommend` と `setup plan` は、今のプロファイルを明示し直した場合に加わるスキルと外れるスキルを差があれば表示します。希望する場合は `--profile daily` などを付けた別の計画を確認してください。個別設定がある場合は差分を確認してから選びます。

画面や日本語を扱う上記4つのスキルや Claude Code の `ask-reader-output.md` と同じ場所に、ASK の管理外のファイルがあると、通常の導入は内容が一致していても止まります。解除時に利用先のファイルを削除しないためです。表示されたパスを確認し、利用先のファイルを残す場合は、重なるスキルを除いた構成を選ぶか、ファイルの保管場所を分けてください。

**導入と利用を分けて確認します。** `.agent-spectrum-kernel/` 内の `codex-install-state.json` または `claude-install-state.json` の `selected_skills` を確認します。対応する資料は `.agents/skills/` または `.claude/skills/` にあります。Claude Code ではプロジェクトの規則を有効にしてください。配置や診断の成功だけでは利用を確認できません。新しいセッションで上の例のように依頼し、読み込んだ資料と実際の出力や操作を確認します。

文章の表記や数値を照合する場合は[任意のローカル検査](../skills/ask-japanese-writing/references/editing-and-translation.md)も使えます。検査は原稿を変更しません。既存の textlint 設定を尊重し、警告の有無だけで文章の意味や自然さを判定しません。

## 自己改善・共有・更新

`ask --workspace PATH loop prepare --spec INPUT.json --run-id ID` で、永続フォルダの
版・資産レジストリ・比較元・設定を準備します。指定するスキル、モデル、評価・採点、適用先は
[英語版の設定項目](npm-distribution.md#improvement-sharing-and-recovery)を参照してください。
準備だけではモデル呼び出しや人間の承認を記録しません。

`ask loop` は既存の自己改善ループへ接続します。評価ケースと採否の判断は人間が行います。
モデルCLI・認証・評価ケース・採点・適用先の設定は必要で、npm導入だけではモデル実行や
変更適用を許可したことにはなりません。利用する実行版を固定するため、
`--workspace` で永続フォルダを指定してください。

`ask environment COMMAND input.json` は環境・資産管理の共通コマンドです。
`ask assets preview|export|receive|plan|apply input.json` で、既存のエクスポート・インポートを使えます。
受け取った資産は候補として登録され、採用済み資産の上書きや送信者の承認の引き継ぎは行いません。
詳しくは[継続と持ち運び](instruction-improvement-continuity.md)を参照してください。

npm更新はCLIと配布物だけを更新します。進行中の評価や利用者の資産を暗黙に更新しません。
新しい実行版に移る場合は、サイクルを完了または明示的に停止し、新しいワークスペースへ
必要な資産をエクスポート・インポートします。絶対パスを設定に保存するため、進行中の
ワークスペースを単にフォルダ名変更で移動しないでください。

Node 24.xが必要です。Full候補の生成には、`/usr/bin/tar`とPATH上の`gzip`を備えたPOSIX環境も必要です。モデルCLI、認証、評価課題に必要なPython・ブラウザ・DBなどは別途必要です。
開発用テスト、CI、過去の評価結果は配布から外しますが、自己改善・採点・復旧の実行処理は残します。
npm化によって、未検証のWindowsやClaude実環境への対応まで保証されるわけではありません。

### 実モデルで使う設定例

[設定生成スクリプト](npm-loop-spec-example.mjs)と[具体的な実行手順](npm-distribution.md#a-concrete-observed-model-specification)を用意しています。
公開可能な`task.md`と、成果物を検証して成功時0・不合格時1で終了する`criterion.mjs`を用意し、workspace、Codexの絶対パス・実際の版・利用可能モデル、管理者の権限宣言ファイル、適用先を指定します。入力ファイルのハッシュを実際に計算してJSONを生成するため、ダミーのハッシュを手で置き換える必要はありません。

生成したJSONを`ask --workspace PATH loop prepare --spec FILE --run-id ID`へ渡します。設定生成とprepareではモデルを実行しません。管理者の権限設定と、各サイクルの評価ケース承認・変更適用承認は別です。例は1課題・比較元と候補の計2試行であり、性能改善の十分な証明ではありません。実際の目的に合わせてスキル、課題、採点基準と試行数を調整してください。

## 検証結果の再利用

npmで導入したASKから `ask verification prepare|coverage` を使用できます。
ASK本体はGitなしで導入できますが、この任意の変更影響判定機能は、検証対象
プロジェクトのGit履歴、コミット済みの検証条件・依存関係・完了判定方針と、
署名付きの基準証拠を必要とします。CIの選択実行を追加する機能ではありません。

```sh
ask verification prepare --repository /absolute/project --store /absolute/evidence --target FULL_CURRENT_COMMIT
ask verification coverage --repository /absolute/project --store /absolute/evidence --target FULL_CURRENT_COMMIT
```

prepareは再利用できる検証、再実行が必要な検証、差分レビューの範囲を示します。
証拠不足・依存関係不明を成功とは扱いません。必要な検証だけを信頼済みランナーで
実行し、新しい署名付き証拠を保存した後、coverageで現在の対象に対する網羅性を
確認します。両コマンドはモデル・テストの実行やマージを勝手に行いません。

現在の承認・独立レビュー等が必要な場合は、ホスト側の接続処理がなければ
coverageは非ゼロで終了します。接続する場合は、監査済みモジュールの絶対パスを
`--provider-module`、全バイトのSHA256を `--provider-sha256 sha256:...` で明示します。
これは利用者の権限・環境変数でコードを実行する指定であり、サンドボックスでは
ありません。証拠ファイルから自動的に接続コードを読み込むことはありません。

モジュールは `providers` をexportし、方針に登録したIDごとの関数を公開します。
各関数は毎回その場で正本の状態を取得し、`{query, status, actor_id, evidence_digest}`
を返します。初回と確認時に別プロセスで呼び出し、状態・対象・権限を照合します。
詳細な契約・制約は[英語版](npm-distribution.md#reusing-verification-evidence)を参照してください。

配布物の受け入れテストで確認するのは、変更なし・影響あり・証拠不足の場合の
再利用と再検証、接続処理の失敗時の扱いです。疑似の承認情報を本番の承認とみなさず、
モデルを呼んでいない測定からトークン節約や実業務の品質向上を主張しません。

### plannerの判断からレビューを実行する

`ask verification review` は、prepareで算出する対象範囲を、そのままホスト側の
モデル接続処理へ渡します。手で対象ファイルを選び直す必要はありません。

```sh
ask verification review --repository /absolute/project --store /absolute/evidence --target FULL_CURRENT_COMMIT --allow-review true --provider-module /absolute/trusted-reviewer.mjs --provider-sha256 sha256:HEX_DIGEST
```

接続モジュールは `providers.review(request)` を公開し、`{result, usage}` を返します。
モデル呼出しを行う場合があるため、明示的な実行指定が必要です。変更範囲が不明なら
開始せず、レビュー不要なら呼び出しません。実行前後の対象とplanner結果を照合し、
必要なファイル・観点の抜けや古い対象の結果を成功にしません。内容・返却形式は
[英語版](npm-distribution.md#dispatch-the-planners-review-scope)を参照してください。

問題を検出したレビューは有効な結果として保存し、非ゼロで終了します。通信失敗と
取り違えて合格するまで繰り返してはいけません。実測トークンが取れない場合は未取得の
ままにし、完了判定・人間の承認・マージとレビュー結果を混同しません。

観点のIDだけでは判定条件の本文になりません。接続側は対応する承認済み仕様を
読み込んでください。意味を解決できないIDを推測で合格にせず、不足として止めます。
テスト問題の正解を本体のレビュー処理へ埋め込むことはしません。

## レビュー指摘を再利用可能なルールにする

`ask rules prepare --spec rule-spec.json --output rule-request.json` で、
既存の自己改善ループに渡すレビュー指針の候補を準備します。
`ask rules status --request rule-request.json --root /absolute/path/loop-root`
で、承認された変更と実際の適用内容を照合します。準備だけでは適用先を変更せず、
承認も記録しません。更新・廃止にも新しい人間の判断が必要です。
採用条件、指定する項目、検証の限界は[ルールのライフサイクル](review-rule-lifecycle.md)を参照してください。
長期的な再発防止効果は、適用できたこととは分けて扱います。

`ask rules review --request rule-request.json --observations rule-observations.json`
は、確認済みの観測情報から見直し・廃止の検討を提案します。ルールは変更せず、
観測件数だけで再発防止効果が実証されたとは扱いません。

## 作業中の指摘を自動で蓄積する

`ask findings init --project /absolute/project --repository-id project-name` で、そのプロジェクトのJSON蓄積を一度有効にします。以後、ASKの指示を読むAIが作業中の発見・ユーザーの訂正・レビュー指摘を整理して `capture` を呼びます。利用者が毎回JSONを書く必要はありません。ASKの `verification review` は検証済みのレビュー結果からコードで自動保存します。

`list` で確認し、`feedback` で既存の改善候補作成につなげます。保存だけではルールの採用・適用にはなりません。一般のCodex/Claude会話をCLIが直接監視する機能ではなく、接続していない会話は取得できません。保存先・具体例・制限は[指摘の蓄積](finding-intake.md)を参照してください。
