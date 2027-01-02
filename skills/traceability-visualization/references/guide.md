# 記録から構造テストと実行結果をたどる

## まず開く

HTMLには[出力言語](product-evidence.md#language)を指定する。以下は日本語の依頼の例。

Node.js 24 を使う。下の `r` は ASK ソース版での例。導入先では実際の選択と配置を確認し、Codex なら `.agents/skills/traceability-visualization/references`、Claude Code なら `.claude/skills/traceability-visualization/references` に読み替える。新規の daily・organizational・full に含まれる。既存の選択には自動追加しない。

```sh
r=skills/traceability-visualization/references
out=$(mktemp -d)
node "$r/traceability.mjs" --adrs docs/adr --format html --lang ja > "$out/adr.html"
node "$r/example/demo.mjs" html --lang ja > "$out/orders.html"
echo "$out"
```

- 1行目のレポートはカレントディレクトリの `docs/adr` を読む。テストと照合していないADRには合否を付けない。
- [注文の例](example/projects.json) は架空の3プロジェクトを扱う。[デモ](example/demo.mjs)だけが、同梱した例を一時ディレクトリへコピーして4つのテストを実行し、結果を結合する。実行記録はレポートに含め、一時コピーは終了時に削除する。手元のアプリは実行しない。
- 「マトリックス」で `order__confirmed-total--requirement` を探す。画面と API は個別に合格しても、連携の証拠はない。API 側の構造制約はテストが成功していても参照先が旧版。記録名から正本の位置・担当・実行記録を開き、「関係図」で金額の算出場所を決めた ADR の参照元をたどる。「時系列」は入力にある出来事を表示する。「要確認」と絞り込み対象外の収集エラーを両方読む。

[設計の理由と変更案の比較](decision-guide.md)では、仕様が求める結果とチームが選んだ方法を区別する。

## 対象を指定する

レポートは標準出力に返す。[開発中のグラフ更新](development-graph.md)では `--sync-graph` だけが派生ファイルを書き込む。出力は入力範囲の外に置く。信頼できるプロファイルの各ルートを事前に確認し、秘密、個人情報、依頼原文、機密入りコマンドを含めない。外部送信や対象コードの読み込み実行は行わない。

```json
{
  "title": "注文の整合性",
  "projects": [
    {"namespace":"orders","root":"../contracts","adrs":["docs/adr"],"records":["orders.json"]},
    {"namespace":"web","root":"../web","tests":["tests/boundary.test.ts"],"inputs":["src"]},
    {"namespace":"api","root":"../api","tests":["test/test_rules.py"],"inputs":["orders.py"]}
  ]
}
```

`root` はプロファイルからの相対パスまたは絶対パス。名前空間はプロファイル内で一意にし、コロンを使わない。同じリポジトリ内の別の領域も指定できる。取得できないリポジトリも期待する範囲に残す。以降の各フィールドはルート相対のファイルまたはディレクトリの配列。再帰的に読むため対象を限定する。同じ配列内に同じパスを複数回書いた場合は一度だけ読む。ディレクトリと個別ファイルの指定が重なる場合や、複数のフィールドで同じファイルを指定した場合は重複として報告する。シンボリックリンク、親への移動、読めないファイルも問題として報告する。

| フィールド | 入力 |
|---|---|
| `adrs` | Markdown。見出しは `# order__price-calculation--adr-placement: 表題`。先頭の Status、Date、Revision、Owner、Priority、Applies to（カンマ区切り）等を読む。[例](example/shared/price.md) |
| `records` | 1件の JSON または配列。既存の正本に必要な項目だけを足す。別形式なら正本から変換して使い、派生ファイルを手で同期しない。[8種のうち共通記録の例](example/shared/records.json) |
| `tests` | 後述の明示的なテスト注釈を持つファイル |
| `inputs` | 証拠が依存する実装、設定、fixture 等。検査元にこの指定がなければ成功結果を合格にしない |
| `evidence` | テストランナーの結果を下記の形に投影した JSON。実行前は省く |
| `indexes` | 他で生成した仕様索引。下記の静的出力の形式を使用。正本との重複を避け、案内に限る。鮮度と元のテストを別途確認する |
| `models` | 任意の `ask.architecture-model@2.0.0`。同じ名前空間の claim の `spec_ref` が一致すれば、関連する要素IDと所在を補足する。構造そのものの鮮度は既存のモデル検査で確認する |

## 正本と参照

横断レポートと仕様索引の `format_version` は `2.0`。資料には `semantic-id/1` の `<domain>__<subject>--<kind>[-<qualifier>]` を使う。例として注文の仕様は `order__confirmed-total--specification`、その中の確認項目は `confirm`。各語は英小文字から始め、数字は `oauth2` のように意味がある場合だけ使う。語をつなぐのは単一のハイフン。ID全体は96文字以内に収める。`architecture_constraint` のような種別は ID 内では `architecture-constraint` と書く。

作成前に同じ責務の正本を探し、存在すればその ID を再利用する。責務が違えば違いを表す語を選ぶ。並行作業の統合時は最新の base と今回の変更を合わせて検査する。同じ ID の内容や参照を照合し、一致すれば正本を一つにまとめる。内容が異なる場合や、別 ID で同じ責務が疑われる場合は担当者に確認する。ID の類似から依存や規則の適用を推定しない。

次のような候補を `proposals.json` に入れ、`node "$r/traceability.mjs" projects.json --additions proposals.json` で最新の正本と照合する。

```json
[{
  "namespace": "orders",
  "record": {
    "kind": "requirement", "artifact_id": "order__tax-breakdown--requirement",
    "title": "注文ごとに税額の内訳を確認できる", "revision": 1, "status": "proposed"
  }
}]
```

`additions[].action` は追加候補 `add`、既存の定義を再利用する `reuse`、定義が衝突する `conflict`、別 ID の同名候補を確認する `review`。正本への書き込みはない。衝突や参照版の不一致などがあれば終了値は 1 で、理由は `issues` に残る。

識別には名前空間・種別・資料ID・任意の項目IDを組み合わせる。版は照合時に別に比較する。同一性を変える場合は新しいIDを使う。同じ意味の修正、適用や合意の変更では版を上げる。同じ資料内の全項目は同じ現行版でそろえる。別の決定で置き換えた場合は旧IDを履歴に残す。正本が重複する項目と版が混在する資料は照合から外し、収集エラーに表示する。

- 必須は `artifact_id` と `kind`。種別は `user_order`（依頼）、`requirement`（要求）、`specification`、`adr`、`domain_rule`、`architecture_constraint`、`implementation_constraint`、`contract`。追跡する項目に `item_id`、版に正の整数の `revision` を使う。
- `title`、`note`、`owner`、`authority`、`system`、`component`、`layer` は短い文字列。`applies_to` は検査が必要な対象名の配列。連携を確かめる必要があれば `integration` も列に含める。ADR・依頼は通常は適用のみ。検査のない要求・制約等も残る。
- `status` の `accepted` と `active` を有効と扱う。提案・未合意・不明は確認対象。`superseded`、`deprecated`、`retired`、`rejected` は無効。日付は YYYY-MM-DD。`date` は出典にある日付、`created_at` は作成日、`decided_at` は決定日、`updated_at` は更新日、`review_due` は見直し期限。適用は `effective_from` 当日から `effective_until` の前日まで。決定の条件や範囲は原文に戻って確認する。
- 対応順の `priority` は P0〜P3、違反時の `criticality` は critical/high/medium/low、検査の `enforcement` は required/advisory/informational。`lifetime` は business/compatibility/architecture/implementation。優先度や新しさだけで他の合意を無効にしない。
- `upstream_refs`、`constraint_refs`、`supersedes`、`context_refs`、`related_spec_refs` は参照の配列。各参照の `artifact_id`、任意の `item_id`、`observed_revision` を維持し、この表示用入力で `kind` と必要なら別の `namespace` を指定する。種別を省いた参照は一意な場合だけ解決する。上流と制約の版が不明なら合格に使わない。Markdown にも `- Upstream refs: [{"kind":"requirement","artifact_id":"order__confirmed-total--requirement","observed_revision":2}]` のように書ける。自由文から関係を推定しない。

Markdown のヘッダーは値までを1行に収める。同じ項目は一度だけ指定する。`Upstream`、`Extends`、`Upstream refs` は併記しない。既存の版なしADRの短縮参照は案内に使い、不足を「要確認」に残す。版を持つ正本では上流・制約の参照版が抜けると索引の生成と照合に失敗する。

### テスト側

[画面側](example/web/boundary.test.mjs) と [API側](example/api/boundary.test.mjs) のように検査に直接関係する制約・項目だけを参照する。優先度、根拠の説明、適用日は複製しない。

```ts
// @trace {"kind":"architecture_constraint","artifact_id":"order__price-calculation--architecture-constraint","item_id":"imports","observed_revision":2,"check_kind":"structure"}
test("依存方向を守る", () => { /* プロジェクトの検査 */ });
```

`namespace` は参照先、`target` は検査する列。どちらも既定はテストがあるプロジェクト。検査の分類 `check_kind` は既定が unit。明示した `selector` は定義名と一致させる。JS/TS は直後のリテラル名を持つ `test` または `it`、Python は `# @trace` 直後の `def test_...` が対象。複数行の注釈では最初の行を `@trace {`、最後の行を `}` とする。ASK の `@spec` と `@acceptance` の例（JS の `acceptanceTest`、Python のメソッド）にも対応。動的な名前、入れ子の識別、他の言語・記法、無注釈の個々のケースは網羅しない。実行の選択にはランナーの正式な一覧を確認する。

テストが仕様の正本なら、`@spec` に仕様全体の参照、`@acceptance` にその項目だけの参照を置ける。両方の参照を合わせて照合する。同一項目に複数のケースがある場合、記録の版・状態・適用先・依存関係を統一する。静的な重複検出ではコメントや文字列に含まれるテスト定義の例も候補になり得る。

### 実行証拠

ファイル内のテスト名は一意にする。JS/TS の名前にエスケープがあると、実行時の名前の重複を静的に判断できないため、そのプロジェクトの合格を保留する。名前が重複した検査、条件付きの採択や外部索引だけを根拠にする検査は合格にしない。上流・制約の参照もたどり、作成・決定・更新・適用開始のうち最も遅い日以降の実行を照合する。

実行前に対象を固定し、レポートの `source_fingerprint` を取得する。ランナーから得た結果だけを変換する。検査元のプロジェクトの `evidence` に次の形式を指定する。値は形式を示す例。

```json
{
  "namespace":"web", "source_fingerprint":"<実行前の識別値>",
  "run_id":"run-123", "environment":"Node 24", "command":"npm test",
  "executed_at":"2026-12-10T01:00:00Z",
  "results":[{"path":"tests/boundary.test.ts","selector":"依存方向を守る","status":"passed"}]
}
```

実行時刻は UTC。結果は passed/failed/skipped/not_run。名前空間・パス・selector ごとに1件に絞る。プロファイル全体の入力内容、記録の版、検査定義が一致する範囲だけに用いる。他のプロジェクトの入力変更でも旧版になる。取り込み後に現在のハッシュを過去の結果へ書き足さない。入力外の変更や実行元の真正性、到達した assert はこのツールでは確認できない。完了・マージの証明には既存の検証手順を使う。

## PRとCIでの利用

```sh
node "$r/traceability.mjs" "$r/example/projects.json" --changed orders:price.md --format markdown
node "$r/traceability.mjs" projects.json --format json > "$out/current.json"
node "$r/traceability.mjs" projects.json --spec-index web > "$out/web.json"
node "$r/traceability.mjs" projects.json --spec-index web --check "$out/web.json"
```

- `--changed 名前空間:相対パス` は繰り返し指定できる。直接変更と参照元を追う。実装入力の変更はそのプロジェクト全体に広げる。削除を含む場合は base と head の各チェックアウトで実行し、両方の影響を見る。未解決・未収集の範囲を検証対象から外さない。
- `--spec-index` は同一プロジェクト内の仕様項目を静的な形で出力する。検査結果を含めない。上記の web は仕様項目と検査を含む自分のプロジェクトの例。プロファイル全体の入力と参照を検査するため、単独の索引はその範囲に絞ったプロファイルで生成する。名前空間を超える検査は横断レポートで扱う。`--check` は保存済み JSON と再生成結果を照合し、相違・収集エラー・参照切れで終了値 1。横断レポートを比較するときは同じ `--as-of YYYY-MM-DD`（既定は当日の UTC）とオプションを使う。
- 通常は未確認事項を含めて出力し、検査の不足だけでは失敗させない。採用先が明示した場合だけ `--fail-on-required` で収集・参照エラー、必須記録の要確認事項、必須の有効な列の未合格を終了値 1 にする。構成やコマンドの誤りは 2。既存の必須チェックは維持する。
