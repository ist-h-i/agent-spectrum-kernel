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

// Source notes can have exactly the same wording as a generated warning in
// another record. Remember their origin without adding fields to stored data.
const verbatim = new WeakMap();
export function keepNotes(items, start = 0) {
  if (items.length > start) verbatim.set(items, new Set(items.slice(start)));
  return items;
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
  const ui = formatter(labels);
  // Evaluation and deduplication compare the original messages. Remember only
  // generated diagnostics for the HTML view, without scanning any source text.
  const captions = new Map();
  const display = value => captions.get(value) ?? value;
  const message = (key, ...values) => {
    const raw = original(key, ...values);
    const text = typeof key === 'function' ? key((k,...v) => captions.get(k) ?? ui(k,...v)) : ui(key,...values);
    captions.set(raw, text);
    return raw;
  };
  const displayNotes = (items, source) => items.map(value =>
    verbatim.get(items)?.has(value) || verbatim.get(source)?.has(value) ? value : display(value));
  return {lang, labels, ui, message, display, displayNotes};
}

export function reportLanguage({format,lang,labels}) {
  if (labels !== undefined && !lang) throw new Error('--labels requires a --lang tag');
  if (format === 'html') return language(lang, labels);
  if (lang !== undefined || labels !== undefined) throw new Error('--lang and --labels require --format html');
}

const plain = formatter({});
export function original(key, ...values) {
  return typeof key === 'function' ? key(plain) : plain(key, ...values);
}
