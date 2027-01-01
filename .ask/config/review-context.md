---
context_status: initialized
last_updated: 2027-01-02
evidence_owner: Codex
source_scope: "AGENTS.md, a4cef928bc5a + #607, .ask/README.md, .ask/models/profile.json, .ask/models/records.json"
---

# agent-spectrum-kernel のレビュー

Verified — 導入先の独自設定、判断者と反映対象の版、過去の評価入力を保護する。配布物を直接編集せず、生成元を更新して差分を確認する。

[開発Wiki](../README.md)、[実装と検査の対応](implementation-context.md)とルートの AGENTS.md を確認し、影響を受ける操作と失敗時の挙動を差分から追う。対象の版、再現条件、影響と検査結果を示す。前提が変わればこの観点も見直す。

## 課題と証拠

GitHub の既存Issueを優先する。work.mjs wiki で変更前後の版と活動からIssueを照合する。操作や参照先が変わったのに説明だけが古いまま残っていないかを確認する。最新状態や再開履歴は GitHub で確認する。内部の論点は関連する操作で再開し、人間の回答と反映を区別する。

Unknown — テストの存在だけでは実行結果、実利用者への効果、リスク受容を確認できない。

モデル図を変えたら、全体から要確認の出典まで実際に開く。旧Issueや撤回された案を現行の依存としてたどれないこと、条件を変えても記録した検査結果が変わらないことを確かめる。

## ASK本体での記録

配布用テンプレートは docs/ai/ に残す。開発履歴の設定と照会には skills/traceability-visualization/references/work.md を読み、コマンドの参照先を skills/traceability-visualization/references にする。
