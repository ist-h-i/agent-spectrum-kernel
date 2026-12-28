// Optional local checks for plain text. Report locations and rule names only.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

const variables = /\{\{[^{}\r\n]+\}\}|\$?\{[\p{L}_][\p{L}\p{N}_.-]*\}|%(?:\d+\$)?[sdf]|\[(?:氏名|お名前|会社名|担当者名|宛名|日付|要記入)\]/gu;
const links = /https?:\/\/[^\s<>"「」『』。、！？（）]+/gu;
const numbers = /[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?[千万億兆]?(?:%|円|人|名|件|枚|回|台|個|日|月|年|時|分|秒)?/gu;
const read = path => new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(path === "-" ? 0 : path));

function termsFrom(path) {
  if (path === undefined) return [];
  const data = JSON.parse(read(path));
  if (data === null || typeof data !== "object" || Array.isArray(data)) throw new Error();
  const terms = Object.entries(data);
  if (terms.some(([from, to]) => !from.trim() || typeof to !== "string" || !to.trim())) throw new Error();
  return terms;
}

function hasVariant(line, [from, to]) {
  if (!to.includes(from)) return line.includes(from);
  // Report only occurrences outside the preferred spelling. Removing the
  // preferred spelling first can hide a longer variant or join unrelated text.
  for (let i = line.indexOf(from); i !== -1; i = line.indexOf(from, i + 1)) {
    const start = line.lastIndexOf(to, i);
    if (start === -1 || start + to.length < i + from.length) return true;
  }
  return false;
}

function inventory(text) {
  // Keep duplicates. Do not normalize identifiers or count digits in URLs.
  const destinations = [];
  const prose = text.replace(links, token => {
    let depth = 0;
    let end = 0;
    for (; end < token.length; end++) {
      if (token[end] === "(") depth++;
      if (token[end] === ")" && --depth < 0) break;
    }
    destinations.push(token.slice(0, end));
    return " " + token.slice(end);
  });
  const plain = prose.replace(variables, " ").normalize("NFKC").replaceAll("−", "-");
  return {
    variable: (text.match(variables) ?? []).sort(),
    link: destinations.sort(),
    number: (plain.match(numbers) ?? []).map(n => n.replaceAll(",", "")).sort(),
  };
}

function check(text, kind, terms, source) {
  const warnings = [];
  const lines = text.split(/\r\n?|\n/u);
  for (const [index, line] of lines.entries()) {
    const warn = rule => warnings.push({ rule, line: index + 1 });
    if ((kind === "heading" || kind === "label") && /[。、]$/u.test(line.trimEnd())) warn("trailing-punctuation");
    if (kind !== "template" && line.match(variables)) warn("placeholder");
    if (terms.some(term => hasVariant(line, term))) warn("term");
    if (/をを|(?<=[\p{Script=Han}\p{Script=Katakana}ー々A-Za-z0-9」）』])(?:がが|のの)(?=[\p{Script=Han}\p{Script=Katakana}])/u.test(line)) warn("repeated-particle");
    if (/ない(?:わけ|こと|もの)で(?:は|も)(?:ない|ありません)|ないとは(?:言え|いえ)(?:ない|ません)/u.test(line)) warn("double-negative");
    if (kind === "prose" && line.split(/[。！？!?]/u).some(s => [...s.trim()].length > 100)) warn("long-sentence");
  }
  if (source !== undefined) {
    const before = inventory(source);
    const after = inventory(text);
    for (const key of Object.keys(before)) {
      if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) warnings.push({ rule: key + "-change" });
    }
  }
  return warnings;
}

try {
  const { values, positionals } = parseArgs({
    options: { kind: { type: "string", default: "prose" }, source: { type: "string" }, terms: { type: "string" } },
    allowPositionals: true,
  });
  const { source, terms, kind } = values;
  if (positionals.length !== 1 || !["prose", "ui", "heading", "label", "template"].includes(kind) ||
      [source, terms, ...positionals].filter(x => x === "-").length > 1) throw new Error();
  const warnings = check(read(positionals[0]), kind, termsFrom(terms), source === undefined ? undefined : read(source));
  console.log(JSON.stringify({ kind, compared: source !== undefined, warnings }));
} catch {
  console.error("入力を確認してください。UTF-8の原稿と、必要に応じて原文やJSON形式の用語集を指定します。");
  console.error("node check.mjs [--kind prose|ui|heading|label|template] [--source file] [--terms file] file|-");
  process.exitCode = 2;
}
