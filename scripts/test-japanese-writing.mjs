import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../skills/ask-japanese-writing/references/check.mjs", import.meta.url));
const run = (args, input = "") => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", input });
function check(args, input) {
  const result = run(args, input);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout).warnings;
}
function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), "ask-ja-check-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("Japanese copy checks are advisory, preserve the file and never print the draft", t => {
  const dir = folder(t);
  const draft = join(dir, "draft.txt");
  const terms = join(dir, "terms.json");
  const input = "[会社名] 御中\n秘密のユーザーIDをを確認しないわけではありません。\n" + "長文".repeat(51) + "。";
  writeFileSync(draft, input);
  writeFileSync(terms, JSON.stringify({ "ユーザーID": "利用者ID" }));
  const warnings = check(["--terms", terms, draft]);
  assert.deepEqual(warnings.map(x => x.rule).sort(), ["double-negative", "long-sentence", "placeholder", "repeated-particle", "term"]);
  assert.equal(warnings.find(w => w.rule === "term").line, 2);
  assert.doesNotMatch(JSON.stringify(warnings), /秘密|会社名|ユーザーID|利用者ID/u);
  assert.equal(readFileSync(draft, "utf8"), input);
});

test("labels, short replies and legitimate templates need no punctuation or rewrites", () => {
  for (const label of ["通知設定\n承認待ち\n送信", "ここににんじんを置きます。", "母ははじめに話した。", "項目".repeat(51)]) {
    assert.deepEqual(check(["--kind", "ui", "-"], label), []);
  }
  const template = "{{name}}様、[会社名]のご担当者にお知らせください。";
  assert.deepEqual(check(["--kind", "template", "-"], template), []);
  assert.ok(check(["-"], template).some(w => w.rule === "placeholder"));
  assert.deepEqual(check(["-"], "申請書の内容を確認しました。\n".repeat(25)), []);
});

test("flag trailing Japanese punctuation only for explicit headings and labels", () => {
  const headings = "画面の主役を決める。　\r\n風が最も強いのは、何時か。\n毎時の風速\nいつ変更しますか？\n作品「春。」";
  assert.deepEqual(check(["--kind", "heading", "-"], headings), [
    { rule: "trailing-punctuation", line: 1 },
    { rule: "trailing-punctuation", line: 2 },
  ]);
  assert.deepEqual(check(["--kind", "label", "-"], "送信\n変更を保存。\n次へ、\n料金、送料の内訳\n1.5 m/s"), [
    { rule: "trailing-punctuation", line: 2 },
    { rule: "trailing-punctuation", line: 3 },
  ]);
  for (const kind of ["ui", "prose", "template"]) {
    assert.deepEqual(check(["--kind", kind, "-"], "登録できませんでした。\nエラーが続く場合は、\n管理者に連絡してください。"), []);
  }
});

test("repeated particles leave natural noun and conjunction uses of ものの intact", () => {
  const draft = [
    "ものの見方は人によって違います。", "返信したものの結果は不明です。", "申請書のの内容を確認してください。",
    "申請がが必要です。", "この品は贈りものの候補です。", "品名をを入力します。"
  ].join("\n");
  assert.deepEqual(check(["-"], draft), [3, 4, 6].map(line => ({ rule: "repeated-particle", line })));
});

test("retain the scale and the unit together when comparing Japanese quantities", t => {
  const source = join(folder(t), "original.txt");
  const args = ["--source", source, "-"];
  writeFileSync(source, "１万円と1.5億件、3千台です。");
  assert.deepEqual(check(args, "1.5億件、３千台、１万円"), []);
  for (const change of ["1万人と1.5億件、3千台", "1万円と1.5億円、3千台", "1万円と1.5万件、3千台", "1万円と1.5億件、3千人"]) {
    assert.deepEqual(check(args, change), [{ rule: "number-change" }]);
  }
});

test("glossary handles shortening, lengthening and separate occurrences without joining fragments", t => {
  const terms = join(folder(t), "words.json");
  writeFileSync(terms, JSON.stringify({ "サーバー": "サーバ", "ユーザ": "ユーザー", "介護": "支援" }));
  const warnings = check(["--terms", terms, "-"],
    "サーバーです\nサーバです\nユーザ名\nユーザー名\nユーザー別のユーザ\n介支援護");
  assert.deepEqual(warnings, [1, 3, 5].map(line => ({ rule: "term", line })));
});

test("comparison preserves minus signs and URL characters after parentheses", t => {
  const source = join(folder(t), "source.txt");
  writeFileSync(source, "差額は−1,200円。詳細 (https://example.org/a(b)c)");
  const args = ["--source", source, "-"];
  assert.deepEqual(check(args, "差額は-1200円。詳細「https://example.org/a(b)c」"), []);
  assert.deepEqual(check(args, "差額は1200円。詳細「https://example.org/a(b)d」").map(w => w.rule).sort(),
    ["link-change", "number-change"]);
});

test("compare exact variable counts, quantities and destinations independently of order", t => {
  const source = join(folder(t), "original.txt");
  writeFileSync(source, "{{user}}と{{user}}、1,200円と２件。https://example.org/a");
  const args = ["--source", source, "--kind", "template", "-"];
  assert.deepEqual(check(args, "2件と1200円。{{user}}と{{user}}。https://example.org/a"), []);
  const changed = check(args, "{{user}} と {{name}}。1200円と2人。https://example.org/b");
  assert.deepEqual(changed.map(w => w.rule).sort(), ["link-change", "number-change", "variable-change"]);
  assert.doesNotMatch(JSON.stringify(changed), /user|example|1200/u);
  writeFileSync(source, "%sが2件、2件、-1.5％");
  assert.deepEqual(check(args, "%sが2件、1.5%").map(w => w.rule), ["number-change"]);
});

test("invalid options, UTF-8 or glossary fail without echoing private input", t => {
  const path = join(folder(t), "terms.json");
  for (const text of ["{private", '["private"]', '{"private":1}', '{"private":""}', '{"":"private"}']) {
    writeFileSync(path, text);
    const result = run(["--terms", path, "-"]);
    assert.equal(result.status, 2);
    assert.doesNotMatch(result.stdout + result.stderr, /private/u);
  }
  for (const args of [[], ["--kind", "no", "-"], ["--fix", "-"], ["--source", "-", "-"], [path + ".missing"]]) {
    assert.equal(run(args).status, 2);
  }
  assert.equal(run(["-"], Buffer.from([0xff])).status, 2);
});
