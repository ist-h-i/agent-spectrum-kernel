// An action is a proposal for this delta, never a property of a record.
import { original, keepNotes } from './language.mjs';
import { isDeepStrictEqual } from 'node:util';
import { checkSource, exact, keyOf, validate } from './decision-input.mjs';
import { fields, list, name, reference, requireValue, reason, revision } from './sources.mjs';

const union = (...values) => [...new Set(values.flat())];
const scope = r => r.applies_to.length ? r.applies_to : [r.namespace];

export function applicability(snapshot, index, notes, annotations, gaps, msg = original) {
  const facts = new Map();
  for (const [i,item] of (notes?.observations ?? []).entries()) {
    const key = keyOf(item.subject);
    requireValue(!facts.has(key), '条件の観測が重複しています');
    facts.set(key,undefined);
    try {
      const row = exact(snapshot.rows, item.subject);
      checkSource(snapshot, row, item.source);
      if (index.state(row) === 'active') facts.set(key,item.applies);
    } catch (error) {
      gaps.add(msg(ui => ui('条件の観測 {0} を除外　{1}',i+1,reason(error,ui))));
    }
  }
  return annotations.map(a => {
    const conditions = (a.when_all ?? []).map(r => {
      const key = keyOf(r);
      return snapshot.rows.get(key)?.revision === r.observed_revision ? facts.get(key) : undefined;
    });
    const state = conditions.includes(false) ? 'excluded' : conditions.includes(undefined) ? 'unknown' : 'applicable';
    if (state === 'unknown') gaps.add(msg('{0} の適用条件を確認してください', a.subject.artifact_id));
    return { ...a, applicability:state };
  });
}

// A recorded conflict still needs simultaneous applicability. Even a
// confirmed conflict cannot elect a winner or approve the requested delta.
export function relationEffect(step, delta, annotations, index, rows) {
  const r = step.row;
  let unresolvedConflict = false;
  for (const a of annotations) {
    if (a.standing !== 'recorded' || a.applicability === 'excluded' ||
      ![keyOf(a.subject),keyOf(a.basis)].includes(r.key)) continue;
    const left = rows.get(keyOf(a.subject)), right = rows.get(keyOf(a.basis));
    if (a.meaning === 'conflicts_with') {
      if (index.state(left) !== 'active' || index.state(right) !== 'active') continue;
      const common = left.applies_to.filter(t => right.applies_to.includes(t) && (!delta.targets || delta.targets.includes(t)));
      if (left.applies_to.length && right.applies_to.length && !common.length) continue;
      if (common.length && a.applicability === 'applicable') return 'conflict';
      unresolvedConflict = true;
    }
  }
  if (unresolvedConflict) return 'unknown';
  if (!step.path.length) return;
  const last = step.path.at(-1);
  const previous = step.path.at(-2)?.to ?? delta.subject;
  const [from,to] = last.direction === 'reverse' ? [last.to, previous] : [previous, last.to];
  const matched = annotations.filter(a => a.standing === 'recorded' && keyOf(a.subject) === keyOf(from)
    && keyOf(a.basis) === keyOf(to) && a.via === last.via);
  if (matched.some(a => a.applicability === 'unknown')) return 'unknown';
  const active = matched.filter(a => a.applicability === 'applicable');
  if (matched.length && !active.length) return 'excluded';
  if (active.some(a => a.meaning === 'alternative_to')) return 'alternative';
  if (active.some(a => a.meaning === 'justified_by')) return 'premise';
  if (active.some(a => a.meaning === 'requires')) return 'requires';
}

export function propose(entry, step, delta, msg = original) {
  const { row, path, uncertain, background, effect } = step;
  const { aspect, operation } = delta;
  const direct = path.length === 0;
  const dep = path.at(-1)?.direction === 'reverse';
  const set = (action, reason, checks = [], pending = ['edit','reconsider'].includes(action)) => {
    entry.action = action;
    entry.reason = msg(reason);
    entry.recheck = union(entry.recheck, [checks].flat().map(c => msg(c)));
    if (!pending) entry.decision = 'no_new_decision';
    else if (row.authority && !uncertain && action !== 'inspect') {
      entry.decision = 'required';
      entry.decision_by = row.authority;
    } else {
      entry.decision = 'unresolved';
      entry.gaps = union(entry.gaps, msg('変更の決定権または適用範囲を確認してください'));
    }
  };
  if (aspect === 'context' || (background && effect !== 'alternative'))
    return set('inspect','背景や関連資料だけを理由に、改訂や追加の判断は求めません。');
  if (effect === 'conflict') return set('inspect','同じ対象に両立しない決定があります。双方の決定者に確認してください。', [], true);
  if (effect === 'alternative') return set('inspect','代替案です。採用や充足は未確認です。', '同じ条件で代替案を検証');
  if (uncertain || effect === 'unknown') return set('inspect','原文の版、採択状況、適用条件を確認してください。', [], true);
  if (effect === 'excluded') return set('inspect','この補足の条件は対象外です。元の参照と検査は残します。');
  if (step.path.some(s => s.via === 'supersedes'))
    return set('inspect','置換の時期、対象と移行中の利用者を確認してください。', '発効日と旧版の利用範囲');
  if (['implementation','check'].includes(aspect))
    return set('keep','業務結果と責務を維持する案です。検査の期待値を原文と照合してください。',
      direct ? ['違反を検出する反例と、許容される隣接例を比較','実際の入出力と検査の条件を照合'] : []);
  if (['advisory','informational'].includes(row.enforcement))
    return set('inspect','推奨事項または参考情報です。別に拘束力のある取り決めがあるか確認してください。');
  if (direct && delta.targets && row.applies_to.length && !row.applies_to.some(t => delta.targets.includes(t)))
    return set('inspect','指定した変更先は現在の適用範囲外です。対象を確認してください。', [], true);
  if (direct) {
    if (operation === 'remove') return set('reconsider','削除案です。別の根拠や利用者が残るか確認してください。',
      ['残る根拠、互換性、保存義務、移行状況、利用側を確認']);
    if (aspect === 'interface') return set('edit','公開契約の変更案です。既存の利用側を特定してください。',
      ['契約の互換性、旧利用側、移行順序を確認']);
    if (aspect === 'outcome') return set('edit','業務結果の変更案です。許容条件を決定者に確認してください。','受入条件と境界値を再検証');
    return set('edit', aspect === 'boundary' ? '責務の分担を変更する案です。現行の設計判断を改訂します。' :
      '規則の変更案です。適用対象と例外を確認してください。','改訂前後の適用範囲を比較');
  }
  if (!dep && row.kind === 'contract')
    return set('keep','公開契約を維持する案です。契約で方式を指定している場合は、契約の変更手続きも確認してください。',
      '契約上の指定、互換性、利用側の動作を確認');
  if (!dep) return set('keep', effect === 'requires' ? '必要な能力を維持します。実現手段の指定は別に確認します。'
    : '参照先の条件は維持します。この経路だけでは方式の指定を判断できません。','変更後も上位の条件が成立するかを再検証');
  if (effect === 'premise' || operation === 'remove')
    return set('reconsider','採用の前提と残る根拠を見直します。自動的には廃止しません。','代替の根拠、互換性と利用者を調査');
  if (aspect === 'interface') return set('reconsider','契約の利用箇所と移行の必要性を確認します。','呼び出し元、旧版との互換性、結合テスト');
  if (aspect === 'outcome' && ['specification','requirement','domain_rule'].includes(row.kind))
    return set('reconsider','変更する結果に合わせて受入条件を見直します。','変更前後の業務結果を比較');
  if (aspect === 'boundary' && row.kind.endsWith('_constraint') && delta.targets && !scope(row).some(t => delta.targets.includes(t)))
    return set('inspect','指定した責務の変更先と別の範囲です。境界への影響を確認します。','公開範囲の維持を確認');
  if (['contract','specification'].includes(row.kind) && ['boundary','outcome'].includes(aspect))
    return set('keep','契約や受入条件の変更は前提に含めません。両立できるか再検証します。','境界をまたぐ結果と互換性を再検証');
  return set('reconsider','変更案と現在の制約が両立するかを確認します。','実際の呼び出し経路と制約を比較');
}

// Supplemental interpretations are bound to one immutable case. Explanations
// may add evidence, never remove outstanding checks, grant access or hide gaps.
export function enrich(snapshot, result, review, msg = original) {
  fields(review, ['query_fingerprint','impact','retirement']);
  const append = (current, notes) => keepNotes(union(current,notes), current.length);
  const proposal = validate('impact', review.impact);
  const { impact } = result;
  requireValue(review.query_fingerprint === result.query_fingerprint &&
    ['case_id','source_fingerprint','as_of'].every(k => proposal[k] === impact[k]), '評価対象が一致しません');
  const used = new Set();
  // Evaluate against the original paths, independent of the supplied row order.
  const bindingPaths = impact.entries.filter(e => e.action !== 'inspect' && result.active.includes(keyOf(e.start)) &&
    e.path.every(s => ['constraint','upstream'].includes(s.via) && result.active.includes(keyOf(s.to))));
  for (const row of proposal.entries) {
    const matches = impact.entries.filter(e => ['subject','start','path'].every(k => isDeepStrictEqual(e[k], row[k])));
    requireValue(matches.length === 1 && !used.has(matches[0]),'評価経路が不明または重複しています');
    const entry = matches[0];
    used.add(entry);
    const subject = exact(snapshot.rows, entry.subject);
    if (row.decision === 'required')
      requireValue(row.decision_by === subject.authority && entry.decision === 'required','決定権を照合できません');
    requireValue(row.decision === entry.decision || row.decision === 'unresolved','判断の省略はできません');
    const path = new Set([entry.start,...entry.path.map(s => s.to)].map(keyOf));
    for (const a of row.assessments) {
      const basis = exact(snapshot.rows, a.against);
      requireValue(path.has(basis.key) || result.impact.entries.some(e => keyOf(e.start) === keyOf(entry.start) &&
        keyOf(e.subject) === basis.key && !e.path.some(s => ['context','related'].includes(s.via))),
      '評価の根拠に経路がありません');
      checkSource(snapshot, basis, a.source);
      if (a.binding === 'binding') {
        const supported = bindingPaths.some(e => keyOf(e.start) === keyOf(entry.start) && keyOf(e.subject) === basis.key);
        requireValue(supported && !['advisory','informational'].includes(basis.enforcement),
          '有効な拘束を確認できません');
      }
    }
    if (row.action === 'retire_candidate') {
      requireValue(result.change?.deltas.some(d => d.operation === 'remove' && keyOf(d.subject) === subject.key)
        && entry.action === 'reconsider' && !impact.gaps.length && !entry.gaps.length && !subject.links.length &&
        !proposal.gaps.length && !row.gaps.length && !result.annotations.some(a =>
          keyOf(a.subject) === subject.key || keyOf(a.basis) === subject.key) &&
        !snapshot.trace.records.some(r => r.links.some(l => l.key === subject.key)), '廃止の前提を確認できません');
      const proofs = list(review.retirement);
      const checks = ['basis','consumers','compatibility','retention','migration'];
      requireValue(proofs.length === checks.length, '廃止判断の根拠が不足しています');
      for (const proof of proofs) {
        fields(proof,['check','source']);
        fields(proof.source,['namespace','path','sha256','anchor']);
      }
      for (const key of checks) {
        const evidence = proofs.find(p => p.check === key);
        requireValue(evidence?.source?.anchor?.includes('[clear ' + key + ']'), '廃止判断の根拠を確認してください');
        checkSource(snapshot, subject, evidence.source);
      }
      entry.action = row.action;
    } else requireValue(row.action === entry.action || row.action === 'inspect', '処置の無断変更はできません');
    if (row.action === 'inspect') entry.action = 'inspect';
    entry.decision = row.decision;
    if (entry.decision !== 'required') delete entry.decision_by;
    entry.assessments = row.assessments;
    entry.gaps = append(entry.gaps, row.gaps);
    entry.recheck = append(entry.recheck, row.recheck);
    if (entry.reason !== row.reason) entry.reason = msg(ui => ui(entry.reason) + ' ' + ui('評価案') + '　' + row.reason);
  }
  impact.gaps = append(impact.gaps, proposal.gaps);
  if (proposal.coverage === 'partial' || impact.gaps.length || impact.entries.some(e => e.gaps.length))
    impact.coverage = 'partial';
  validate('impact', impact);
}

// Observations are a separate reviewer input, never inferred from the proposed
// wording. Equality is structural so zero, false, missing data and text differ.
const findings = {
  unchanged:'観測した範囲で維持', corrected:'現行条件を満たすよう修正', repair:'現行条件と矛盾。該当する変更を止め、実装を修正',
  reconsider:'条件の改訂を決定者に確認', scope_extension:'新しい適用先だけを再検討',
  premise:'変化した前提を再検討', candidate:'未登録の判断候補', stale:'対象の版・出典・適用状態を再確認',
  unknown:'確認不足',
};
const checks = {
  outcome:'結果', default:'既定値', exception:'例外', discard:'データ破棄', authorization:'権限',
  responsibility:'責務', compatibility:'互換性',
};
const incidental = aspect => ['implementation','check','context'].includes(aspect);
function inspect(entry, message) {
  entry.action = 'inspect';
  entry.reason = message;
  entry.gaps = union(entry.gaps,message);
  if (entry.decision !== 'required') entry.decision = 'unresolved';
}

function classify(snapshot,index,check) {
  fields(check,['subject','source','candidate','evidence_ref','consumer','aspect','input','before','after','expected',
    'request_ref','premise_ref','topic']);
  for (const k of ['evidence_ref','consumer']) name(check[k]);
  for (const k of ['request_ref','premise_ref']) if (check[k] !== undefined) name(check[k]);
  if (check.topic !== undefined) {
    fields(check.topic,['topic_id','revision','evidence_ref','origin']);
    revision(check.topic.revision);
    for (const key of ['topic_id','evidence_ref','origin']) name(check.topic[key]);
  }
  requireValue(Object.hasOwn(checks,check.aspect),'観測の観点を指定してください');
  for (const k of ['input','before','after','expected']) requireValue(Object.hasOwn(check,k),'観測に不足があります　' + k);
  if (check.candidate !== undefined) {
    requireValue(!check.subject && !check.source && name(check.candidate),'候補と登録済みの対象は区別してください');
    return { finding:'candidate' };
  }
  reference(check.subject);
  fields(check.source,['namespace','path','sha256','anchor']);
  let row;
  try {
    row = exact(snapshot.rows,check.subject);
    checkSource(snapshot,row,check.source);
    if (index.state(row) !== 'active') return { finding:'stale' };
  } catch { return { finding:'stale' }; }
  if (!scope(row).includes(check.consumer)) return { finding:check.premise_ref ? 'scope_extension' : 'unknown' };
  if (['advisory','informational'].includes(row.enforcement)) return { finding:'unknown' };

  // A proposed change to a binding condition cannot waive a current violation.
  const changed = !isDeepStrictEqual(check.before,check.after);
  const review = check.request_ref ? 'reconsider' : check.premise_ref ? 'premise' : undefined;
  if (!isDeepStrictEqual(check.expected,check.after)) return { finding:'repair', review };
  return { finding:review ?? (changed ? 'corrected' : 'unchanged') };
}

export function inspectEffects(snapshot,index,change,doc,entries,gaps,msg = original) {
  if (doc !== undefined) {
    fields(doc,['contract','case_id','as_of','source_fingerprint','checks','unverified']);
    requireValue(doc.contract === 'ask.decision-observations@1.0.0' && ['case_id','as_of','source_fingerprint']
      .every(k => doc[k] === change[k]),'観測対象の変更案・基準日・入力が一致しません');
    requireValue(Array.isArray(doc.checks) && Array.isArray(doc.unverified),'観測した対象と未確認の利用先を指定してください');
    for (const target of doc.unverified) gaps.add(msg(ui => ui('未確認の利用先') + '　' + name(target)));
  }
  const effects = [];
  const observed = new Map(), uncertain = new Map();
  for (const check of doc?.checks ?? []) {
    const { finding, review } = classify(snapshot,index,check);
    const key = check.subject && keyOf(check.subject);
    const matches = entries.filter(e => key && keyOf(e.subject) === key);
    const starts = new Set(matches.map(e => keyOf(e.start)));
    const changed = !isDeepStrictEqual(check.before,check.after);
    const contradicts_claim = changed && !['corrected','stale','unknown'].includes(finding)
      && change.deltas.some(d => starts.has(keyOf(d.subject)) && incidental(d.aspect));
    const summary = msg(ui => [check.consumer,ui(checks[check.aspect]),check.candidate ?? check.subject.artifact_id,
      ui('入力') + ' ' + JSON.stringify(check.input), ui('変更前') + ' ' + JSON.stringify(check.before),
      ui('変更後') + ' ' + JSON.stringify(check.after), ui('期待') + ' ' + JSON.stringify(check.expected),
      ui(findings[finding]),review && ui(findings[review]),contradicts_claim && ui('申告と相違'),check.evidence_ref,check.premise_ref,check.request_ref].filter(Boolean).join(' · '));
    effects.push({...check,finding,contradicts_claim,summary});
    if (!matches.length) {
      gaps.add(msg(ui => ui('変更案への経路を確認してください') + '　' + ui(summary)));
      continue;
    }
    if (!observed.has(key)) observed.set(key,new Set());
    observed.get(key).add(check.consumer);
    for (const e of matches) {
      if (['unknown','stale'].includes(finding)) {
        uncertain.set(e,union(uncertain.get(e) ?? [],summary));
        continue;
      }
      if (finding === 'unchanged') continue;
      e.recheck = union(e.recheck,summary);
      if (finding === 'corrected') continue;
      if (finding === 'scope_extension') {
        gaps.add(msg(ui => ui('新しい適用先の決定権と条件を確認してください') + '　' + ui(summary)));
        continue;
      }
      if (finding === 'repair' && !review) {
        if (e.decision === 'no_new_decision') {
          e.reason = summary;
          e.action = 'inspect';
        }
        continue;
      }
      if (e.decision === 'unresolved') continue;
      e.action = 'reconsider';
      e.reason = summary;
      const { authority } = snapshot.rows.get(key);
      if (authority) {
        e.decision = 'required';
        e.decision_by = authority;
      } else inspect(e,msg(ui => ui(summary) + '　' + ui('新しい判断の決定権を確認してください')));
    }
  }
  // A gap on another consumer cannot remove a supported decision or its owner.
  for (const [entry,messages] of uncertain) {
    for (const message of messages.sort()) {
      if (entry.decision === 'required') entry.gaps = union(entry.gaps,message);
      else inspect(entry,message);
    }
  }
  for (const [key,consumers] of observed) {
    for (const target of snapshot.rows.get(key)?.applies_to ?? []) {
      if (!consumers.has(target)) gaps.add(msg(ui => ui('未確認の利用先') + '　' + target));
    }
  }
  for (const delta of change.deltas.filter(d => incidental(d.aspect))) {
    const key = keyOf(delta.subject);
    if (observed.has(key)) continue;
    const message = msg(ui => delta.subject.artifact_id + '　' + ui('変更前後の動作は未確認です'));
    gaps.add(message);
    for (const e of entries) if (!e.path.length && keyOf(e.subject) === key &&
      ['requirement','domain_rule','specification','contract'].includes(e.subject.kind)) inspect(e,message);
  }
  return effects;
}
