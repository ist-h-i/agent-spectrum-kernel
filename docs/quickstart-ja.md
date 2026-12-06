# ASKを導入して最初の依頼をする

導入後は、対象のプロジェクトで普段どおりに依頼します。

> 保存に失敗しても読み込み中の表示が消えない。直して。

原因が分かっていなければ、再現条件を調べて修正し、同じ失敗が起きても表示が戻るか確かめます。「ボタンの文言だけを『保存』に変えて」なら、変更箇所とその表示に確認を絞ります。特別な前置きやスキル名は要りません。

## 使い始める

### 1. 利用目的を決める

| やりたいこと | 構成 |
| --- | --- |
| 日常の設計、開発、調査、文書作成、レビュー、検証 | `daily` |
| 開発知識の蓄積、スキルの評価、自己改善、チームでの活用 | `organizational` |
| レビューなどに用途を限定する、個別に機能を選ぶ | [Codex](../adapters/codex/README.md)または[Claude Code](../adapters/claude-code/README.md)の用途別構成や個別指定 |

選んだ構成のうち、毎回の依頼で必要な機能だけを使います。知識を保存するか、有料で評価するかは、別に判断します。

### 2. 導入先と変更内容を確認する

**npm 1.2.0を使う場合**は、[npmから導入する手順](npm-distribution-ja.md#導入と保存先)に従います。初回は利用するツールを選ぶと、通常の開発向けの構成として `daily` が表示されます。

**開発版を使う場合**は、Node.js 24.x を用意し、ASKのチェックアウトで次を実行します。利用先と、計画を保存する新しいファイルのパスを自分の環境に合わせてください。ASKのチェックアウト、利用先、計画の保存先はそれぞれ別の場所にします。Claude Codeの場合は `codex` を `claude-code` に置き換えます。

```sh
node scripts/ask-setup.mjs recommend --target /path/to/project --adapter codex
node scripts/ask-setup.mjs plan --target /path/to/project --adapter codex \
  --output /outside/project/plan.json
node scripts/ask-setup.mjs check --target /path/to/project --plan /outside/project/plan.json
node scripts/ask-setup.mjs apply --target /path/to/project --plan /outside/project/plan.json --dry-run
```

ASKの導入記録がない場合は、対応するツールで `daily` が候補になります。別の構成を選ぶ場合は、`recommend` と `plan` に同じ指定（例 `--profile organizational`）を加えます。同じツールを更新するときは、`--profile` と `--purpose` を省くと、個別に選んだスキルも含めて現在の選択を維持できます。別のツールを追加するときは[導入前チェック](adoption-setup.md)で既存の状態を確認してください。

上のコマンドは利用先を書き換えません。計画の構成、変更するファイル、保護する内容、機能の制約を確認します。競合や未対応の機能があれば、原因を解消し、新しいファイル名で計画を作り直します。

### 3. 承認した計画を適用する

**計画どおりに変更してよい場合だけ**、次を実行します。

```sh
node scripts/ask-setup.mjs apply --target /path/to/project --plan /outside/project/plan.json
node scripts/ask-setup.mjs doctor --target /path/to/project
```

`doctor` は導入状態を診断します。実際の作業でどの機能を使ったかは、実行記録や変更差分で確かめてください。適用が途中で止まったら、[復旧手順](adoption-apply.md#復旧と-detach)を確認します。

### 4. 最初の依頼をする

選んだツールで利用先を開き、冒頭のように困っていることや希望を伝えます。「まず原因だけ調べて」「設計案を比較して。まだ実装しないで」など、進めてよい範囲も指定できます。詳しく知りたいときは、「選んだ手順と理由、実際に試したことも教えて」と続けます。

使えない機能があっても、独立して進められる作業は続けます。たとえば `daily` では、今回の修正と検証を終えたうえで、次のレビューに向けた知識の登録だけを保留できます。追加するなら構成を明示して改めて計画を作り、内容を確認して適用します。

[目的別の依頼例と応用](prompt-recipes-ja.md#目的から選ぶ) ・ [導入や更新を元に戻す](adoption-apply.md#復旧と-detach) ・ [Macでの導入・復旧テスト](quickstart-mac-codex-ja.md)

## 詳細設定とほかのツール

以下は個別インストーラーや実行方法を選ぶ人向けです。上の手順で導入済みなら、追加の操作は要りません。

### 個別インストーラーを使う

共通部分を入れた後、必要なツールのインストーラーを選びます。これらは直接書き込むコマンドです。変更予定を調べるときは各コマンドに `--dry-run` を付け、書き込みを承認した場合だけ外します。先に共通部分を適用してから、ツール別の変更を確認してください。

```sh
node scripts/install-kernel.mjs --target /path/to/project --merge-agents --dry-run
```

| 利用先 | 初回の既定 | 変更予定の確認 |
| --- | --- | --- |
| [Codex](../adapters/codex/README.md) | `implementation` | `node scripts/install-codex-adapter.mjs --target /path/to/project --dry-run` |
| [Claude Code](../adapters/claude-code/README.md) | `full` | `node scripts/install-claude-adapter.mjs --target /path/to/project --dry-run` |

直接使う場合には、`--profile daily` などで構成を選べます。個別に `--skills` でスキルを選ぶ場合は、指定したスキルやコマンドが必要とする依存先も含めます。対応する構成とコマンドは表のリンク先にあります。

以前のファイルが残っていても、利用できるのは導入記録の `selected_skills` にある機能だけです。対象を絞る変更で管理対象の削除が必要な場合は、変更範囲と手元の編集を確認してください。競合したときは上書きせず、[復旧と取り外しの手順](adoption-apply.md#復旧と-detach)を確認します。

Claude Codeでは、既定でローカルのフックが要約イベントを記録します。依頼の原文や秘密情報は既定で保存しません。フックを使わない場合は、個別インストーラーの `--skip-hooks` を確認してください。外部公開は既定で行いません。[GitHub Actionsを使うレビュー](claude-github-review-setup.md)は任意です。

### 手順を直接指定する

- Codexでは、導入済みの `.agents/prompts/` にあるテンプレートや[ランナー](../adapters/codex/README.md#prompt-templates)を使用可能
- Claude Codeでは、導入した構成に応じて `/skill-review` などの[プロジェクト用コマンド](../adapters/claude-code/README.md)を使用可能
- ファイルやスキルを参照できないツールでは、`CUSTOM_INSTRUCTIONS.md` と、利用できる範囲で必要な手順だけを手動で共有

通常の報告では作業結果と根拠に注目してください。直接実行などで必要な[構造化された実行記録](execution-envelope-contract.md)は、説明を短くしても省略しません。

### Project overlay rules

プロジェクト固有の規約、業務上の制約、テストの実行方法は[プロジェクト別の設定](project-overlay-template.md)に分けられます。選んだ手順に、必要な場合だけ[技術別の補足](stack-implementation-overlay-contract.md)を組み合わせます。たとえば、Angularの変更なら、対象のコンポーネントに応じて実装と検証の観点を補えます。

## 次に読むもの

[目的別の依頼例](prompt-recipes-ja.md) ・ [スキル一覧](skill-matrix.md) ・ [工程の選び方](routing-model.md) ・ [用語集](glossary-ja.md)
