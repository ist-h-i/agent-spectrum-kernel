# 設計の理由をたどる

「金額計算を画面に移してよいか」を例に、今の設計を制約する条件と、この設計を使う側の両方を確認する。Node.js 24 と[横断レポートのプロファイル](guide.md)を使う。アプリのコードは実行しない。

```sh
r=skills/traceability-visualization/references
d="$r/example/decisions"
node "$r/decision-impact.mjs" "$r/example/projects.json" --explain "$d/ref.json" \
  --as-of 2026-12-16 --changed orders:price.md --format markdown
node "$r/decision-impact.mjs" "$r/example/projects.json" --change "$d/change-design.json" \
  --annotations "$d/annotations.json"
```

導入先では選択済みの環境に応じて `r` を読み替える。

- Codex では `.agents/skills/traceability-visualization/references` を使う。
- Claude Code では `.claude/skills/traceability-visualization/references` を使う。

信頼できるプロファイルと出力先を用意し、開示できない情報を除く。ルートは従来と同じく明示したディレクトリに限る。シンボリックリンクを含むルートは読み取らない。

## 結果の読み方

- `trace` は既存のレポートである。`--changed` で指定したファイルの影響候補5件は `trace.impact` に残る。
- `impact.entries` に、起点から参照元を経由して参照先をたどる経路がある。ADR-07 を参照する API-04 は、金額の一致を定めた R-12 も参照する。この間接経路から、R-12 が計算場所も指定したとは判断できない。
- 注文チームは設計の担当である。設計の変更権限は未確認である。同名の制約 C-01 でも API と画面の検査を分け、参照版のずれや連携テストの不足を確認する。
- `annotations` には照合できた注釈を返す。`proposed` は候補である。未登録の関係を示す `unlinked` は、正式な経路に加えない。参照先が存在しても、条件が現場で成り立つかは別途確認する。
- `query_fingerprint` は比較した入力、基準日、検査処理を識別する。出力は評価用である。承認やテスト証拠には使えない。終了値 0 でも `impact.gaps`、各行の不足、未取得のプロジェクトを確認する。入力形式や起点が不正な場合は終了値 2 を返す。

## 手元の記録を使う

[照会例](example/decisions/ref.json)と同じ形で名前空間、種別、ID、必要な項目 ID、版を指定する。起点が一意に定まらない場合は元のレポートで重複や版を確認する。基準日の既定値は UTC の当日である。

[変更案](schemas/decision-change.schema.json)は会話から一時的に作れる。対象の `source_fingerprint` は既存の JSON レポートから取得する。入力が変わったら差分を確認し、変更案を作り直す。変更内容は決定の記録と分ける。

[関係の補足](schemas/decision-annotations.schema.json)は任意である。記録から根拠へ向けて参照を記す。原文の場所、ファイル全体の SHA-256、一意な目印、両端の版を照合する。正式な意味を機械で照合する場合は、元の参照に加え、対象の正本に `[governed_by orders/adr/ADR-07@1]` のような目印を含める。項目 ID があれば資料 ID の後ろに `/項目ID` を置く。目印がなければ候補として扱う。目印は権限を付与しない。

[影響の評価案](schemas/decision-impact.schema.json)の処置と再検証は独立している。判断材料が不足する場合は要確認とする。元の資料、検証結果、既存の必須検査を更新したり緩めたりする処理はない。
