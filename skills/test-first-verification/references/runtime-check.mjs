// For explicitly reviewed offline Node CLIs only. A source pin detects drift.
// It grants no authority to run code, and Node permissions do not isolate networking.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const text = value => typeof value === 'string' && value.trim().length > 0;

function parseData(bytes) {
  const json = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  return JSON.parse(json, (_, value) => {
    if (Object.is(value, -0)) throw new Error('JSON transport cannot preserve negative zero');
    if (typeof value === 'number' && (!Number.isFinite(value) ||
        (Number.isInteger(value) && !Number.isSafeInteger(value)))) {
      throw new Error('Use strings for large or exact numeric values');
    }
    return value;
  });
}

function local(path, extension) {
  if (!text(path) || !path.endsWith(extension)) throw new Error('Invalid source type');
  let file = '.';
  for (const part of path.split('/')) {
    if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(part)) throw new Error('Use plain project-relative paths');
    file = join(file, part);
    if (lstatSync(file).isSymbolicLink()) throw new Error('Symlink source');
  }
  if (!lstatSync(file).isFile()) throw new Error('Regular files required');
  return readFileSync(file);
}

function prepare(recipe) {
  const bytes = local(recipe, '.json');
  const { spec, entry, sources, cases, ...other } = parseData(bytes);
  if (Object.keys(other).length || !text(spec) || !Array.isArray(sources) || !Array.isArray(cases) || !cases.length ||
      cases.some(c => Object.keys(c).length !== 3 || !text(c.name) || !Object.hasOwn(c, 'input') || !Object.hasOwn(c, 'expected')) ||
      new Set(cases.map(c => c.name)).size !== cases.length) throw new Error('Invalid acceptance cases');
  const files = new Map([entry, ...sources].map(path => [path, local(path, '.mjs')]));
  const asset = {
    recipe, spec, entry, node: process.version, runner: hash(readFileSync(import.meta.filename)),
    acceptance: hash(bytes), sources: Object.fromEntries(Array.from(files, ([path, data]) => [path, hash(data)])),
  };
  return { asset, files, cases };
}

function drive({ asset, files, cases }) {
  const passed = [];
  for (const { name, input, expected } of cases) {
    const cwd = mkdtempSync(join(realpathSync(tmpdir()), 'ask-offline-'));
    try {
      for (const [path, data] of files) {
        const target = join(cwd, path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, data, { flag: 'wx' });
      }
      const result = spawnSync(process.execPath, [
        '--permission', '--allow-fs-read=' + cwd, join(cwd, asset.entry),
      ], {
        cwd, env: {}, input: JSON.stringify(input) + '\n',
        timeout: 5000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024,
      });
      if (result.error || result.signal) throw new Error('Incomplete execution: ' + name);
      let matches = false;
      if (result.status === 0) {
        try { matches = isDeepStrictEqual(parseData(result.stdout), expected); }
        catch { /* invalid JSON is an observable protocol failure */ }
      }
      if (!matches) {
        console.error(JSON.stringify({ spec: asset.spec, passed, failed: name, exit: result.status }));
        process.exitCode = 1;
        return;
      }
      passed.push(name);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
  console.log(JSON.stringify({ spec: asset.spec, passed }));
}

try {
  const [, , command, path, ...extra] = process.argv;
  if (!['prepare', 'run'].includes(command) || !path || extra.length) {
    throw new Error('Use prepare RECIPE.json or run PROBE.json');
  }
  if (command === 'prepare') {
    console.log(JSON.stringify(prepare(path).asset, null, 2));
  } else {
    const probe = parseData(readFileSync(path));
    const current = prepare(probe.recipe);
    if (!isDeepStrictEqual(probe, current.asset)) throw new Error('Probe stale: review sources and acceptance before preparing again');
    drive(current);
  }
} catch (error) {
  console.error('Unverified: ' + (error instanceof SyntaxError ? 'Invalid JSON' : error.message));
  process.exitCode = 2;
}
