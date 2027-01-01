// Keep only structural observations. The approved profile and model sources
// remain authoritative; a history entry never supplies implementation input.
import { linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { regularPath } from './decision-input.mjs';
import { fields, hash, name, requireValue } from './sources.mjs';

const exists = path => lstatSync(path,{throwIfNoEntry:false});

export function workConfigSnapshot(root) {
  const work = join(root,'.ask','config');
  if (!exists(work)) return;
  const file = join(regularPath(work,true),'project.json');
  if (!exists(file)) return;
  const bytes = readFileSync(regularPath(file));
  const config = JSON.parse(bytes.toString('utf8'));
  fields(config,['version','project']);
  requireValue(config.version === 1 && /^[a-z0-9][a-z0-9._-]*$/.test(name(config.project)),'Invalid .ask/config/project.json');
  return {config,digest:hash(bytes)};
}

export function readWorkConfig(root) {
  return workConfigSnapshot(root)?.config;
}

const filename = row => Date.parse(row.recorded_at)+'-'+row.source_digest+'.json';
const digest = body => hash(JSON.stringify(body));
function snapshots(dir) {
  if (!exists(dir)) return [];
  return readdirSync(regularPath(dir,true)).filter(file=>file.endsWith('.json')).sort();
}

function readSnapshot(dir,file,project) {
  const row = JSON.parse(readFileSync(regularPath(join(dir,file)),'utf8'));
  const {recorded_at,source_digest,...body} = row;
  requireValue(body.version === 1 && body.project === project && new Date(recorded_at).toISOString() === recorded_at
    && filename(row) === file && source_digest === digest(body) && Array.isArray(body.models)
    && Array.isArray(body.dependencies) && Array.isArray(body.gaps),'Conflicting graph history: '+file);
  return row;
}

export function readGraphHistory(root,project) {
  const dir = join(root,'.ask','metrics');
  return snapshots(dir).map(file => readSnapshot(dir,file,project));
}

// Caller holds the graph publish lock. Compare only to the last observation,
// so a return to a previous design (A → B → A) remains visible.
export function appendGraphHistory(root,project,graph) {
  const dir = join(regularPath(join(root,'.ask'),true),'metrics');
  if (!exists(dir)) mkdirSync(dir);
  const last = snapshots(dir).at(-1);
  const previous = last && readSnapshot(dir,last,project);
  const models = graph.nodes.map(node=>node.ref).filter(ref=>ref.artifact_id);
  const dependencies = graph.edges.filter(edge=>edge.from.artifact_id && edge.to.artifact_id);
  const inputs = digest([graph.profile_sha256,graph.source_fingerprint,graph.architecture_fingerprint]);
  const body = {version:1,project,inputs,models,dependencies,gaps:graph.gaps};
  const source_digest = digest(body);
  if (previous?.source_digest === source_digest) return;
  const now = Date.now();
  requireValue(!previous || now > Date.parse(previous.recorded_at),'Graph observation time did not advance');
  const row = {...body,source_digest,recorded_at:new Date(now).toISOString()};
  const dest = join(regularPath(dir,true),filename(row));
  const temp = dest+'.tmp';
  writeFileSync(temp,JSON.stringify(row)+'\n',{flag:'wx',mode:0o600});
  try { linkSync(temp,dest); } finally { unlinkSync(temp); }
}
