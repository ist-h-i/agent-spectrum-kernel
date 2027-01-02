// Run only the shipped teaching example, independently of the read-only collector.
import { parseArgs } from 'node:util';
import { reportLanguage } from '../language.mjs';
import { run } from 'node:test';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from '../matrix.mjs';
import { html, markdown } from '../report.mjs';

const dir = mkdtempSync(join(tmpdir(), 'ask-orders-'));
try {
  const {positionals,values} = parseArgs({allowPositionals:true,options:{lang:{type:'string'},labels:{type:'string'}}});
  const [format = 'html'] = positionals;
  if (positionals.length > 1 || !['html','markdown','json'].includes(format))
    throw new Error('node demo.mjs [html|markdown|json] [--lang tag] [--labels file]');
  const locale = reportLanguage({...values,format});
  const profile = JSON.parse(readFileSync(new URL('projects.json', import.meta.url)));
  for (const name of ['shared','web','api'])
    cpSync(join(import.meta.dirname, name), join(dir, name), { recursive:true });
  const asOf = new Date().toISOString().slice(0,10);
  const { source_fingerprint } = build(profile, dir, { asOf });
  for (const project of profile.projects.filter((p) => p.tests)) {
    const { namespace } = project;
    const path = 'boundary.test.mjs';
    const results = [];
    const executed_at = new Date().toISOString();
    for await (const { type, data } of run({ files:[join(dir, namespace, path)] })) {
      if (!['test:pass','test:fail'].includes(type)) continue;
      const status = data.skip || data.todo ? 'skipped' : type === 'test:pass' ? 'passed' : 'failed';
      results.push({ path, selector:data.name, status });
      if (status !== 'passed') process.exitCode = 1;
    }
    if (results.length !== 2) throw new Error('Expected both example tests in ' + namespace);
    const runInfo = { namespace, source_fingerprint, run_id: namespace + '-' + executed_at,
      environment:'Node ' + process.version, command:'node demo.mjs', executed_at, results };
    writeFileSync(join(dir, namespace, 'result.json'), JSON.stringify(runInfo), { flag:'wx' });
    project.evidence = ['result.json'];
  }
  const report = build(profile, dir, { asOf, msg:locale?.message });
  if (report.source_fingerprint !== source_fingerprint) throw new Error('Example sources changed');
  console.log(format === 'html' ? html(report,undefined,undefined,locale) : format === 'markdown' ? markdown(report) : JSON.stringify(report,null,2));
} finally {
  rmSync(dir, { recursive:true, force:true });
}
