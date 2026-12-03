# 選んだスキルのどのファイルが導入計画に入るか

開発者が選んだスキルについて、ASKは配布するファイルと変更先を確かめます。対象を読み取れなければ、途中までの一覧を使って導入を進めることはありません。

対象 · ask-install / skill-selection/1
- 配布ファイルの選別とそのテスト — current · commit `4e1202a78c14809a3989dc23fb05709f4509e35d`
- 導入計画の作成と、既存ファイルがある場合の扱い — current · commit `4e1202a78c14809a3989dc23fb05709f4509e35d`

## 誰が何を担うか

### 利用者とシステム

- **導入担当者** — 対象プロジェクトと構成を選びます。 [actual · Verified](#claim-plan)
- **ASK** — 導入予定の変更を人が確かめられるようにします。 [actual · Verified](#claim-plan)

### アプリケーションとデータストア

- **セットアップCLI** (ASK) — プロジェクトを読み、変更先を計画します。 [actual · Verified](#claim-plan)
  - Node.js

### 内部の役割

- **導入計画** (セットアップCLI) — 必要なパスを集め、作業用コピーで適用結果を調べます。 [actual · Supported](#claim-stage)
- **ファイル収集** (セットアップCLI) — 対象を選別し、読み取れるファイルだけで一覧を作ります。 [actual · Verified](#claim-list)


## 関係と処理の向き

矢印は左から右への利用、呼び出し、依存、データの移動を示します。

- 導入担当者 → セットアップCLI — 構成と対象を指定する (uses) [actual · Verified](#claim-plan)
- セットアップCLI → 導入計画 — 導入計画の作成を依頼する (call) [actual · Verified](#claim-plan)
- 導入計画 → ファイル収集 — 選んだスキルを渡す (call) [actual · Verified](#claim-plan)
- ファイル収集 → 導入計画 — ファイル名と相対パスの一覧を返す (data) [actual · Verified](#claim-list)

## 手元のメモも配布されるか

入口、参照資料2件、スキル直下の個人メモ1件

導入担当者 → セットアップCLI → 導入計画 → ファイル収集 → 導入計画

入口と参照資料の計3件を計画に使います。個人メモは対象外です。 [actual · Verified](#claim-list)

- 仕様・要求 — 計画を立てるときは導入先に書き込みません。 [intended · Verified](#claim-safe)
- コードから読める動作 — 計画では一時コピーで導入処理を試します。 [actual · Supported](#claim-stage)

**実行による確認が不足**

導入処理の保守担当者 → 元のプロジェクトが変わらないことを、競合するファイルを置いた隔離環境で確認します。


## 参照資料を読み取れない場合

参照資料にシンボリックリンクまたは不正なUTF-8が含まれる

導入担当者 → セットアップCLI → 導入計画 → ファイル収集

収集時点で中断し、部分的な一覧を渡しません。 [actual · Verified](#claim-reject)


## 分かっていないこと

- この例では個別のADRと合意済みの仕様項目IDを特定していません。
- テストの定義を示しています。実際の適用、外部エージェントによる読込み、実行結果はこの図から判断できません。

## どこで確かめるか

<a id="claim-plan"></a>

**対象と選択内容を調べ、計画に含めるパスを求めます。** · 導入計画の作成処理 · コードから読める動作 / Verified

導入担当者 · ASK · セットアップCLI · 構成と対象を指定する · 導入計画の作成を依頼する · 選んだスキルを渡す

- [code · scripts/ask-setup.mjs#L431-L455](https://github.com/ist-h-i/agent-spectrum-kernel/blob/4e1202a78c14809a3989dc23fb05709f4509e35d/scripts/ask-setup.mjs#L431-L455)

<a id="claim-safe"></a>

**計画を立てるときは導入先に書き込みません。** · 導入手順の公開契約 · 仕様・要求 / Verified

手元のメモも配布されるか

- [contract · docs/adoption-setup.md#L9-L18](https://github.com/ist-h-i/agent-spectrum-kernel/blob/4e1202a78c14809a3989dc23fb05709f4509e35d/docs/adoption-setup.md#L9-L18)

<a id="claim-stage"></a>

**計画では一時コピーで導入処理を試します。** · 作業用コピーを準備する処理 · コードから読める動作 / Supported

導入計画 · 手元のメモも配布されるか

- [code · scripts/ask-setup.mjs#L457-L479](https://github.com/ist-h-i/agent-spectrum-kernel/blob/4e1202a78c14809a3989dc23fb05709f4509e35d/scripts/ask-setup.mjs#L457-L479)
- [test · scripts/test-ask-setup-apply-integration.mjs#L159-L166](https://github.com/ist-h-i/agent-spectrum-kernel/blob/4e1202a78c14809a3989dc23fb05709f4509e35d/scripts/test-ask-setup-apply-integration.mjs#L159-L166)

<a id="claim-list"></a>

**重複するスキル名をまとめ、入口と参照資料の相対パスを返します。** · ファイル一覧の作成処理 · コードから読める動作 / Verified

ファイル収集 · ファイル名と相対パスの一覧を返す · 手元のメモも配布されるか

- [code · scripts/skill-assets.mjs#L8-L47](https://github.com/ist-h-i/agent-spectrum-kernel/blob/4e1202a78c14809a3989dc23fb05709f4509e35d/scripts/skill-assets.mjs#L8-L47)
- [test · scripts/test-skill-assets.mjs#L21-L31](https://github.com/ist-h-i/agent-spectrum-kernel/blob/4e1202a78c14809a3989dc23fb05709f4509e35d/scripts/test-skill-assets.mjs#L21-L31)

<a id="claim-reject"></a>

**シンボリックリンクや不正なUTF-8を検出すると、一覧を返す前に例外が発生します。** · 収集時の入力検査 · コードから読める動作 / Verified

参照資料を読み取れない場合

- [code · scripts/skill-assets.mjs#L20-L36](https://github.com/ist-h-i/agent-spectrum-kernel/blob/4e1202a78c14809a3989dc23fb05709f4509e35d/scripts/skill-assets.mjs#L20-L36)
- [test · scripts/test-skill-assets.mjs#L62-L78](https://github.com/ist-h-i/agent-spectrum-kernel/blob/4e1202a78c14809a3989dc23fb05709f4509e35d/scripts/test-skill-assets.mjs#L62-L78)
