# Agent Spectrum Kernel Usage Guide 日本語版

## 目的

Agent Spectrum Kernel は、個人開発や社内でAIコーディングツールを紹介するときのベースです。

AIに期待する動作は次です。

```text
1. repoを読む
2. 勝手に仮定しない
3. 要求・不変条件・影響する利用先から、必要十分な変更範囲を決める
4. 必要な構造整理も含めて要件を満たし、無関係な変更を避ける
5. 検証してから完了を主張する
6. 未検証事項を隠さない
7. 次のAgent/人間が引き継げる状態にする
```

行数や変更ファイル数が少ないことだけでは、単純な実装とは判断しません。既存の責務・契約・利用先を確認し、必要な検証を保った選択肢の中から、理解・変更・検証・運用にかかる継続的な負担が小さいものを選びます。変更によって不要になった経路や設定は、利用先を調べてから整理します。利用状況が不明なものを推測で削除したり、必要な整理を範囲外として残したりしません。

## 初めて使うとき

[導入手順](quickstart-ja.md)で、普段の開発には `daily`、知識の蓄積やスキルの評価には `organizational` を選びます。[目的別の依頼例](prompt-recipes-ja.md)から、得られる結果と詳しい指定方法を確認できます。以下は個別のインストーラーやスキルを使う場合の説明です。

## 個別に導入する場合

最低限は `AGENTS.md` だけでよいです。

```text
repo-root/
  AGENTS.md
```

Skill対応ツールでは `skills/` も入れます。

```text
repo-root/
  AGENTS.md
  skills/
    */SKILL.md
```

このrepoから導入先repoへcore kernel / skillsを投影する場合は、汎用installerを使います。

```bash
node scripts/install-kernel.mjs --target /path/to/adopting-repo --merge-agents
```

このrepoに更新が入った後は、更新済みcheckoutから同じinstallerを再実行します。

```bash
git pull
node scripts/install-kernel.mjs --target /path/to/adopting-repo --merge-agents
```

`scripts/install-kernel.mjs` は `AGENTS.md` の managed block、`CUSTOM_INSTRUCTIONS.md`、`skills/<name>/SKILL.md`、immutable contract/schema、core-ownedの `scripts/json-schema-validation.mjs` と `scripts/skill-effectiveness-outcome.mjs`、`.agent-spectrum-kernel/install-state.json` を更新します。2つのscriptは `immutable_runtime` であり、adapterは参照しても所有・prune・detachしません。導入先の独自 `AGENTS.md` 本文は保持します。managed file は前回stateのhashと導入先の現在hashが一致する場合だけ更新し、ローカル改変がある場合は `--force` なしでは失敗します。`--check`、`--dry-run`、`--prune`、`--rollback`、`--detach` を使えます。

Codex のrepo-scoped skill surfaceも使う場合は、Codex adapter installerを使います。

```bash
node scripts/install-kernel.mjs --target /path/to/adopting-repo --merge-agents
node scripts/install-codex-adapter.mjs --target /path/to/adopting-repo
```

このinstallerは profile 選択された `.agents/skills/<skill>/SKILL.md`、`.agents/prompts/`、`.agents/commands/`、Codex-owned runner runtime、`.agent-spectrum-kernel/codex-install-state.json` を更新します。Execution Envelope transportはadapter-ownedですが、shared Schema engineは常に、Skill effectiveness semantic CLIはそのSkill選択時に、core stateの完全性を検査して利用します。default は `implementation` profile です。通常は `--profile daily|organizational|minimal|implementation|investigation|review|adoption|observability|full` を使います。`daily` と `organizational` はそれぞれmanifestの `daily_delivery` と `organizational_intelligence` projection packを使います。`--skills <csv>` は advanced override で、選択 prompt / command、router到達可能route、指定 skill 依存の必須 skill 閉包を満たさない場合は書き込み前に失敗します。coreと同じく `--check`、`--prune`、`--force`、`--rollback`、`--detach` を使えます。Codex用のローカル投影だけを行い、hook、telemetry、外部公開、GitHub Actions は作りません。

Codex の非対話実行は、導入された runner 経由で行います。

```bash
node scripts/codex-exec-runner.mjs --target /path/to/adopting-repo --prompt skill-implement.md --mode implementation
```

runner は `codex exec` の出力を捕捉して `ask-sensors` に通し、`executed` と `insufficient_evidence` を分けます。これはbusiness correctness、product readiness、no regressionの証明ではありません。

Skill非対応ツールでは、必要な `SKILL.md` だけをプロンプトに貼ります。

Claude Code では project-local adapter を使うと、core skills を `.claude/skills/` に投影できます。

```bash
node scripts/install-kernel.mjs --target /path/to/project --merge-agents
node scripts/install-claude-adapter.mjs --target /path/to/project
```

推奨導入順:

```text
1. core kernel / skills
2. Claude project adapter または optional plugin
3. local hooks for observability
4. Pattern B `@claude review` GitHub Actions only when PR-level shared review is needed
5. local weekly/monthly adoption and debt reports
```

Claude adapter は core install state `.agent-spectrum-kernel/install-state.json` を前提にします。未導入の場合は `.claude/` を書き込む前に失敗します。

Claude adapter は `.agent-spectrum-kernel/claude-install-state.json` を記録し、core/Codexと同じ lifecycle semantics を使います。`--check`、`--dry-run`、`--prune`、`--force`、`--rollback`、`--detach` が使えます。`--detach` はClaude実行面とadapter-owned hooksを外し、local metrics、reports、ledgersは既定で残します。

Claude の runtime smoke は明示実行です。hook executable resolution、event-store writability、非機密smoke event、report input availabilityを確認します。

```bash
node scripts/adapter-runtime-smoke.mjs --target /path/to/project --adapter claude
```

対応profileは `daily`、`organizational`、`implementation`、`investigation`、`review`、`observability`、`full` です。default は `full` です。`daily` はknowledge planeを除いた通常作業向け、`organizational` は明示的な組織知運用向けです。`full` / `organizational` から `daily` へ縮小する場合は `--prune` が必須で、付けない場合は書込み前に停止します。ローカル変更済みSkillはpruneせず停止します。narrow profile は、選択command、Skill依存、router到達可能routeを含む閉包を自動投影します。`--skills <csv>` はcustom selectionとして記録され、実際のselected/installed Skillからplanesが算出されます。

Hookの正本は `.claude/settings.json` です。`.claude/hooks/hooks.json` は新規には投影しません。`--skip-runtime` はruntime scriptとadapter-owned metrics hooksを両方skip/removeします。`--skip-hooks` はhooksだけをskip/removeし、runtime scriptは入れます。

Optional plugin はproject adapterと併用できます。plugin hooksは `${CLAUDE_PLUGIN_ROOT}/bin/ai-skills-metrics-record` を通して実行され、project runtimeがない場合はno-opします。

## 使い分け

実行時の上位ルーティング正本は `skills/operating-mode-router/SKILL.md` です。通常のdelivery/quality作業では `skills/skill-router/SKILL.md` が正本です。`manifest.json.routing` は正本ではなく、machine-readable defaults / validation mirror です。このガイドの例は、その導線を説明するためのものです。

### 普段の依頼

「保存に失敗すると入力内容が消える。直して」のように、起きたことと希望を伝えます。スキル名や手順の指定は不要です。

| やりたいこと | こう言う | User-facing work mode |
|---|---|---|
| チケットを進める | このチケットを進めて | 要件確認 / 実装準備 / 実装 |
| PRをレビューする | このPRをレビューして | レビュー |
| バグを調べる | このバグを調べて | 調査 |
| 設計を詰める | この設計を詰めて | 要件確認 / 設計 |
| Agent-readyにする | Codexに渡せる形にして | 実装準備 |
| 状態を整理する | この状態を整理して | ドキュメント整理 |
| 指摘を次回に活かす | この指摘を次に活かして | 知識蓄積 |

通常は結果、検証の根拠、未確認事項と必要な判断を確認します。詳しく知りたいときは「どの方法を選び、何を実行したか教えて」と頼めます。選択の記録だけでは、実行したかどうかは分かりません。[実行記録](execution-envelope-contract.md)は、管理ランナーでの通常実行時に別のファイルに保存します。直接実行や承認待ち、引き継ぎでは回答に一度だけ含めます。

### 確認を追加する条件

依頼の目的に合わせて作業を選びます。まず資料やコードで不明点を調べます。作業範囲や権限、合格条件を左右する疑問が残ったときだけ、判断を求めます。担当が変わっても、元の依頼の制約と確認済みの根拠を引き継ぎます。

| 依頼や状況 | 作業の範囲 |
|---|---|
| 原因だけを調べる／修正も頼む | 原因の報告で終えるか、再現条件を引き継いで修正と再発防止の確認まで進めます。 |
| 承認者が未決／決定済み | 未決なら承認者に依存する実装だけを保留し、決定済みならそのまま作業指示に含めます。 |
| 保存失敗からの復旧／誤字の修正 | 復旧では入力の保持や再試行を確認します。操作に影響しない誤字なら該当箇所の確認で終えます。 |
| 今回の再発防止／他案件向けの検証規則の保存 | 今回の回帰テストと、再利用する規則の登録を分けます。登録できなくても検証結果は返します。 |
| 公開APIの変更を事前に把握／レビュー中に発見 | どちらも設計への影響を確認します。範囲を限定したレビューでは、PR全体の承認を出しません。 |

Codexの管理ランナーを使う場合は、依頼と制約をUTF-8のファイルに書き、`--task-file task.txt` で渡します。調査コマンドは読み取り専用です。従来の `--sandbox workspace-write` は外してください。修正も許可されている場合は、再現条件を実装コマンドに引き継ぎます。

レビューでは、確認した差分に該当する条件がなかった場合に限り `--gates-observed` を指定します。条件が分かっている場合は `--observed-signal` で指定します。最終判断を求める場合だけ `--final-decision` を追加します。詳しい手順は[コマンド例](../adapters/codex/commands/codex-exec.md)を参照してください。

### Operating mode routing

使うSkill:

```text
operating-mode-router
```

使う場面:

- delivery/quality、adoption/bootstrap、observability/metrics、operation/automation の分類が曖昧
- project rollout、Skill効果評価、adoption metrics、週次/月次運用が混じる

例:

```text
operating-mode-router を使って、この依頼のmodeを選んでください。通常の実装・レビューなら skill-router に渡してください。
```

### 軽微な修正

Kernelだけで十分です。

例:

```text
このラベル文言を “Save” から “保存” に変更してください。関連しないファイルは触らないでください。
```

### Requirement-to-Rule Loop

使うSkill:

```text
next-best-change-finder
requirement-grill
work-package-compiler
review-domain-impact
review-to-rule-compiler
domain-rule-ledger
```

使う場面:

- 次にやるべき変更候補をrepo evidenceから探したい
- 業務意図、成功条件、責任境界、確認負担、訂正負担が曖昧
- 確定済み要件を別Agentに渡せる作業単位へ変換したい
- PRやdiffが既存要件・業務ルールに反していないか確認したい
- レビューや人間の訂正から再利用可能な業務ルール候補を抽出したい

基本route:

```text
next-best-change-finder
  -> requirement-grill
  -> human decision
  -> work-package-compiler
  -> review-domain-impact
  -> review-to-rule-compiler
  -> domain-rule-ledger
```

注意:

- `next-best-change-finder` は候補生成であり、実装承認ではありません。
- `requirement-grill` は判断支援であり、未解決の業務判断を実装タスクに変換しません。
- `work-package-compiler` は確定済みRequirement Contractの変換だけを行います。
- `review-domain-impact` は検証Skillであり、新しい業務判断を作りません。
- `review-to-rule-compiler` は候補抽出であり、AI推測をconfirmed ruleに昇格しません。
- `domain-rule-ledger` は証拠状態、stale trigger、contradictionを残す台帳です。

### Full-layer Engineering Intelligence

使うSkill:

```text
engineering-pattern-ledger
verification-pattern-ledger
review-finding-compiler
documentation-knowledge-compiler
architecture-decision-memory
engineering-capability-evaluation
```

使う場面:

- 繰り返し使える実装patternを証拠付きで残したい
- 変更種別ごとの検証patternや回帰防止観点を残したい
- review findingを次回以降の予防知識、check、台帳候補へ変換したい
- docs/ADR/PR/handoffからdurable knowledgeを抽出し、正しい保存先へ送る
- ADR未満のarchitecture decision memoryを残し、必要ならADRへ昇格判断する
- capability growthを自己申告ではなく証拠付きで評価する

基本ルール:

- すべての台帳を毎回読む必要はありません。
- `template`、`stale`、`archived`、`missing`、`Hypothesis` は enforcement の根拠にしません。
- 台帳はmemory sourceであり、現在タスクの検証・review gate・human decisionを置き換えません。
- Project overlayとADRがそれぞれの責務では正本です。台帳は参照や更新提案に留めます。

### 新機能

使うSkill:

```text
spec-driven-development
work-package-compiler when packaging is needed
test-first-verification for Verification Contract
controlled-implementation
test-first-verification for evidence
```

例:

```text
spec-driven-development を使って、Requirement参照、observable behavior delta、受け入れ条件を出してください。必要ならWork Packageを作り、VerificationとImplementationでは上流内容をコピーせずartifact IDを参照してください。実装はその後。
```

### Angular stack overlay

Angular固有のcomponent、route、provider、template、forms、Signals/RxJS、DOM/security、SSR/hydration、Angular test、CLI、migrationに触る実装では、generic workflowを選んだ後にstack overlayとして使います。

使うSkill:

```text
skill-routerでgeneric workflow選択
angular-implementation-architecture as stack overlay
controlled-implementation
test-first-verification
```

例:

```text
Angularのrouted formを実装してください。generic workflowは維持し、Angular固有の制約と検証補助だけ angular-implementation-architecture から出してください。
```

### テスト戦略で設計や順序を決める

「今の案と別案で利用者が異なる結果を見る場面を示し、どの機能が責任を持つか、先に何を確かめるか、どこまで公開できるかを決めたい」と依頼します。[判断の進め方](../skills/spec-driven-development/references/decision-led-test-strategy.md)では、既存の要求・設計判断・作業計画をつなぎます。[確定見積の再発行](../skills/spec-driven-development/references/quote-reissue-decision.md)は、過去の金額を再現するために当初の設計と着手順を変える例です。テスト数を増やす手順でも、全プロジェクトに新しい文書・設定を導入する指示でもありません。

### 設計壁打ち

使うSkill:

```text
grill-design
```

例:

```text
grill-design を使って、この設計案を実装前に詰めてください。repoから答えられるものは質問せずに確認してください。一度に一問だけ聞いてください。
```

### docs/ADR/用語が絡む設計

使うSkill:

```text
grill-with-docs
adr-review
```

例:

```text
grill-with-docs を使って、既存docs/ADR/用語体系とこの設計案の衝突を確認してください。
```

### アプリケーション境界判断

使うSkill:

```text
application-boundary-architecture
adr-review if hard-to-reverse or record-worthy
grill-with-docs if docs/domain/ADR terms matter
```

例:

```text
application-boundary-architecture を使って、この変更で facade / usecase / repository / mapper / port のどこまで必要かを、既存repo構成に合わせて判断してください。境界違反、最小変更、検証方法も出してください。
```

### バグ・原因不明

使うSkill:

```text
doubt-driven-development
test-first-verification for reproduction and Verification Contract
controlled-implementation
test-first-verification for regression proof
```

例:

```text
doubt-driven-development を使って、最初の仮説に飛びつかず、反証チェックを先に並べてください。修正前に再現条件を確認してください。
```

### PRレビュー

使うSkill:

```text
review-router
review-ai-quality（必須baseline）
review-automated-gate
review-architecture-impact if needed
review-output-quality if needed
review-adversarial-risk if needed
review-domain-impact if needed
adr-review if needed
risk-gate if needed
evidence-ledger only for a closed formal-audit trigger
review-final-merge-gate if a final merge decision is requested
```

例:

```text
review-router を使ってこのdiffをレビューしてください。必ず1件のreview-ai-quality baselineを出し、観測した正確なsignal IDから必要な追加gateだけを選んでください。merge判断も必要なので、最後にreview-final-merge-gateでapprove/request changes/blockを判断してください。
```

`review-router` は、すべての評価レビューに1件の `review-ai-quality` baselineを置きます。その後、観測した正確なsignal IDから追加gateだけを選びます。通常出力では、選ばれなかったgateや空のcategoryを列挙しません。diff・context・output・verificationが不足している場合は、該当判断を `insufficient evidence` とします。完全な適用診断はdebug用に限定します。

`review-architecture-impact` は、dependency direction、module boundary、public API、persistence / infrastructure、ownership / lifecycle、cross-module coupling などの構造影響をレビューします。詳細な境界メカニクスは `application-boundary-architecture`、記録が必要な判断は `adr-review` に分けます。

`review-output-quality` は、UI、docs、通知、CLI、API response、generated text、AI/system-consumed output の消費者適合・構造・完全性・契約適合をレビューします。persona、medium、output contract が不足している判断は `insufficient evidence` にします。

`review-adversarial-risk` は、通常レビュー後に残る高impactの失敗経路、misuse、blast radiusを最大3件程度に絞って確認します。known issueやaccepted riskを再報告しないため、利用可能なら `docs/ai/review-context.md` を先に読みます。

`review-final-merge-gate` は、merge判断が明示的に要求された場合だけ最後に実行し、`Decision` を追加します。baselineと追加gateのfindingは共通fieldを持つ1つのimpact順一覧に統合します。lint/testのようなMechanical passだけでは、Domain、Architecture、Output quality、Adversarial risk、Risk、Evidenceの未解決問題を上書きできません。

### 繰り返しレビュー文脈

使うSkill:

```text
review-context-generation
```

`review-context-generation` は、`docs/ai/review-context.md` を作成・更新し、project identity、persona、output contract、critical workflow、accepted risk、known issue、noise-control rule を evidence status 付きで残します。task progressはここに保存せず、長期タスク状態は `planning-with-files` を使います。

### 繰り返し実装文脈

使うSkill:

```text
implementation-context-generation
```

`implementation-context-generation` は、`docs/ai/implementation-context.md` を作成・更新し、stack inventory、workspace shape、build/typecheck/lint/test/focused-test commands、implementation/test patterns、architecture boundaries、generated/manual-edit boundaries、stack overlay hooks、stop conditions、update triggers を evidence status 付きで残します。task progressはここに保存せず、Angular/React/Python/Javaなどの固有規約はProject Overlayや専門Skillへ分離します。

### Project adoption / first-time rollout

使うSkill:

```text
operating-mode-router
project-adoption-pack-generation
repository-orientation when needed
implementation-context-generation / review-context-generation as follow-up
```

`project-adoption-pack-generation` は、新しいrepoやteamにこのSkillセットを導入するため、project overlay draft、implementation context draft、review context draft、improvement-ledger initialization guidance、最初のworkflow recipe、missing human decisionsを作ります。

通常の一回限りの実装やレビューでは使いません。ファイル変更は明示依頼があるまで行わず、branch、release、security、ownership policyは根拠なしに推測しません。

Claude Code が対象runtimeの場合は、project adoption packで次を推奨します。

- `scripts/install-claude-adapter.mjs` によるproject-local `.claude/skills` 投影。
- `docs/ai/observability-config.yml` と local hooks による project-local event capture。
- `adapters/claude-code/plugin/` は team distribution が必要な場合だけ使う optional package。
- `adapters/claude-code/github-actions/` は `@claude review` が必要なPR共有時だけ使う Pattern B adapter。

### Skill effectiveness / adoption metrics

使うSkill:

```text
operating-mode-router
skill-effectiveness-evaluation for one completed task
skill-adoption-metrics for multiple tasks or period measurement
```

`skill-effectiveness-evaluation` は、1つの完了済みタスクでSkill選択が役に立ったか、過剰だったか、足りなかったかを根拠付きで評価します。finding、requirement、claim、route decision、token、duration、artifact、実測したreworkなどをclosed catalogの元の単位で記録し、measurementとeffectを分離して7つのdimensionを独立分類します。comparison metricのimpactはreference、native-unit delta、materiality rule、effect evidenceから導出し、観測済みresourceでも比較根拠がなければeffectはUnknownです。Unknown/unavailableは0へ変換せず、独自metric、総合点、平均は作りません。結果は次の類似task workflowへの狭い提案であり、benchmark score、capability level、ROI、Asset/Portfolio更新authorityではありません。

`skill-adoption-metrics` は、複数タスクや期間を対象に、instruction quality、skill usage maturity、task outcomes、quality improvement、maturity movementを見ます。raw promptは既定で保存せず、HR/personnel evaluationには使いません。

### Metrics event / adoption reports

使う文書:

```text
docs/metrics-event-contract.md
docs/observability-runtime-contract.md
docs/debt-lifecycle-contract.md
docs/ai/skill-adoption-metrics.md
docs/ai/adoption-report-template.md
docs/ai/observability-config.yml
```

通常Skillは作業を行い、adoption metrics が明示的に有効な場合だけ `Metrics event candidate` を出せます。bare router invocation、partial conversation、trivial edit、hidden telemetryでは出しません。

Claude hook-first runtimeでは、Canonical Execution Envelope が検証できるtask boundaryだけをruntime-owned `ask-runtime/metrics/events.jsonl` に要約します。Git repositoryではGit metadata配下に解決されるため、read-only workflowはengineering working treeを変更しません。resultがない・malformed・schema-invalidの場合は `skip` とします。

週次/月次reportは別Skillではなくoperation layerのreporting modeです。集計は `skill-adoption-metrics`、出力形は `docs/ai/adoption-report-template.md` を使います。local report は `docs/ai/reports/` に保存します。スケジューラ、外部通知、外部公開は `risk-gate` の対象です。

### MR/PR README / 仕様理解固定

使うSkill:

```text
mr-readme-generation
adr-review if needed
review-router if merge decision is requested
```

例:

```text
mr-readme-generation を使って、このPRの説明を docs/pr 配下のPR専用READMEとして作成してください。PR概要、影響範囲、リスク、切り戻し方針、ドメイン領域、アーキテクチャー判断ログ、設計思想、検証結果、後続AI向け再利用メモを含めてください。
```

### 危険操作

使うSkill:

```text
risk-gate
```

`risk-gate` は単独工程ではなく上位ゲートです。破壊的操作、外部影響、本番、auth、secret、dependency、migration、billing、email、infraを含む場合は、選択済みワークフローが action に進む前に必ず通します。

例:

```text
risk-gate を使って、このmigrationを実行してよいか判断してください。実行はまだしないでください。リスク、承認要否、rollback、検証方法を出してください。
```

### 次のCodex/Agentへ渡す

使うSkill:

```text
handoff-generation
```

例:

```text
handoff-generation を使って、次のCodexに渡せるタスク指示を作ってください。Allowed scope / Forbidden scope / Verification / Stop condition を必ず含めてください。
```
