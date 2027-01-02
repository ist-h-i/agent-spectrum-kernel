import { readFileSync } from 'node:fs';

// Only presentation strings are keys. Substitute values once, after translation.
// The same formatter runs in the CLI and the self-contained browser report.
export function formatter(labels) {
  return (key, ...values) => {
    const text = Object.hasOwn(labels, key) ? labels[key] : key;
    return values.length ? text.replace(/\{(\d+)\}/gu, (_, i) => values[i]) : text;
  };
}

export function escapeHtml(value) {
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;');
}

// The agent knows the request language. Old direct CLI invocations have no request.
export function language(tag = 'ja', file) {
  const lang = Intl.getCanonicalLocales(tag)[0];
  const base = lang.split('-')[0];
  let labels = {};
  if (file !== undefined || base !== 'ja') {
    const en = JSON.parse(readFileSync(new URL('ui-en.json', import.meta.url), 'utf8'));
    if (file === undefined) {
      if (base !== 'en') throw new Error('Supply --labels with a translation of ui-en.json for ' + lang);
      labels = en;
    } else {
      labels = JSON.parse(readFileSync(file, 'utf8'));
      const slots = text => (text.match(/\{\d+\}/gu) ?? []).sort().join();
      for (const [key, text] of Object.entries(en)) {
        const value = labels?.[key];
        if (typeof value !== 'string' || (text && !value.trim()) || slots(value) !== slots(key))
          throw new Error('Missing or invalid translation for ' + key);
      }
      if (Object.keys(labels).length !== Object.keys(en).length) throw new Error('Unexpected translation keys');
    }
  }
  return {lang, labels, ui:formatter(labels)};
}

export function reportLanguage({format,lang,labels}) {
  if (labels !== undefined && !lang) throw new Error('--labels requires a --lang tag');
  if (format === 'html') return language(lang, labels);
  if (lang !== undefined || labels !== undefined) throw new Error('--lang and --labels require --format html');
}

// Matrix diagnostics consist of a generated label and an optional reference,
// or a target followed by a check result. Imported index notes stay verbatim.
export function checkGap(text, ui) {
  const split = text.lastIndexOf(' · ');
  if (split >= 0) return text.slice(0,split + 3) + ui(text.slice(split + 3));
  const space = text.indexOf(' ');
  return space < 0 ? ui(text) : ui(text.slice(0,space)) + text.slice(space);
}
