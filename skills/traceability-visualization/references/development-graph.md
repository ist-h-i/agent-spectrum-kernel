# 開発中のモデルグラフ / Project model graph

## 一度だけ対象を決める

例えば「注文の仕様は `rules`、実装は `src`、テストは `tests` にある。これらを開発中のモデル更新の対象にして」と頼む。ASK は選択済みの `traceability-visualization` と既存の[入力形式](guide.md)を使う。プロジェクトに `.ask/models/profile.json` を置く。設定ファイルから見た `../..` がリポジトリのルートになる。登録するのは信頼できる対象だけにする。

```json
{"projects":[{"namespace":"web","root":"../..","records":["rules"],"inputs":["src"],"tests":["tests"]}]}
```

各ディレクトリは再帰的に読む。既存の ADR は `adrs`、C4 は `models`、検査結果は `evidence` で指定できる。単一の作業領域に複数のプロジェクトがあれば、別々の名前空間と相対ルートで追加する。外部プロジェクトの照会には別の読み取り用プロファイルを使う。

## 注文画面を変更する例

1. 「注文の確定総額を画面に表示して」と依頼する。AI は[登録語を検索](context-guide.md)し、関係する要求、仕様、設計判断と担当範囲を確認する。
2. AI は今回の変更に含まれる根拠と対応関係を実装と一緒に保守する。例えば、合意済みの「画面は金額を再計算しない」という制約が次のように `rules/display.json` にあるとする。

```json
{"kind":"architecture_constraint","artifact_id":"order__summary--architecture-constraint","revision":1,"status":"active","enforcement":"required","applies_to":["web"],"title":"画面は金額を再計算しない"}
```

3. `src/display.js` に対応を記す。既存の `bindings` も使える。注釈はコードやブロックコメントより前のファイル冒頭に1行の JSON で置く。JavaScript・TypeScript 系は `//`、Python は `#` を使う。別のプロジェクトの制約にはその `namespace` を指定する。

```js
// @ask-implements {"kind":"architecture_constraint","artifact_id":"order__summary--architecture-constraint","observed_revision":1,"symbol":"display"}
export function display(order) { return order.total; }
```

4. `tests/cart.test.js` の既存テストに版付き参照を付ける。テスト自身が仕様の正本なら[テスト注釈](guide.md)の `@spec` と `@acceptance` を使う。

```js
// @trace {"kind":"architecture_constraint","artifact_id":"order__summary--architecture-constraint","observed_revision":1}
test("応答の総額を表示する", () => assert.equal(display({total:42}),42));
```

5. 通常の実装完了時に、Codex の管理ランナーが実行成功・書込可能・完了を確認して更新する。直接利用や Claude Code では実装手順に従って AI が更新する。ファイル名を変更すれば次回のパスも変わる。制約を第2版に改訂して注釈が第1版のままなら、対応やテストの再確認が必要になる。AI は実装と検査内容を確かめてから版を改める。

判明していない要求や ADR は採択扱いにしない。既存の正本を優先し、設計上の新しい判断には根拠を残す。未確定の提案を記録する場合は `proposed` とし、正本を更新する権限がなければ不足を報告する。C4 の範囲が古い場合は設計とコードを再確認する。

## 更新を確認する

初回構築や手動での再確認には、ルートから次を使える。Claude Code の場合は `.agents` を `.claude` に読み替える。

```sh
tool=.agents/skills/traceability-visualization/references/traceability.mjs
node "$tool" --sync-graph
node "$tool" --check-graph
node "$tool" .ask/models/profile.json --context query.json
```

`query.json` の例は `{"operation":"implementation","view":"vocabulary","domain":"order"}`。続けて選んだ行の `query` を使う。

生成先は `.ask/cache/model-graph.json`。ノードと辺、出典、版、入力と検査結果ファイルの指紋、不足を保存する。`--check-graph` は保存内容が現在の投影と一致するかを調べる。検査の合否は実行記録で確認する。`partial` なら `gaps` を読み、対応のない実装や参照切れを調べる。生成物の編集や同時更新を検知した場合は変更せず、差分を確認してから再構築する。検索は常に最新の正本を読む。

## English

Choose the trusted local inputs once by placing the profile above in `.ask/models/profile.json` with roots relative to its directory (../.. for this workspace). Use directory paths for automatic discovery of added, renamed or deleted files. Use separate namespaces for subprojects. Profiles that reach outside the workspace remain available for interactive queries only.

With `traceability-visualization` selected, the implementing agent maintains approved source records and versioned links as it works. The example binds a display function to a rule with a single-line `@ask-implements` header before any code or block comment and a test with `@trace`. Existing profile bindings and test-owned specifications also work. Use established IDs. Preserve unsettled proposals and investigate stale C4 scopes before updating their evidence. Do not infer approval from code.

After a completed, successful, ordinary writable implementation, the managed Codex runner refreshes the graph. For direct Codex and Claude Code, the implementation instructions direct the agent to run the refresh. The commands above also allow a first build, a read-only freshness check and a vocabulary lookup. For Claude Code use `.claude` in the tool path. The generated graph stores references and digests. Queries reopen the sources. Investigate `partial` coverage, unmapped files and outdated checks. Inspect local edits or conflicting writes before retrying an unavailable refresh.
