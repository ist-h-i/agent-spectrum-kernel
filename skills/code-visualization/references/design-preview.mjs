import { compileScene } from './scene-model.mjs';

const messages = {
  en: {
    design:'Design comparison', proposed:'Proposed', scene:'Path', evidence:'Step details',
    path:'Proposed path', inferred:'Proposals · Not approved · Not run', notRun:'Playback does not measure elapsed time.',
    status:'Proposals · Not approved · Not run', noCurrent:'No current implementation supplied.',
    current:'Current implementation', premise:'Shared premise', case:'Input', owner:'Owner', state:'State change',
    boundary:'Boundary', effects:'Side effects', expected:'Expected outcome', assumption:'Assumption',
    unknown:'Still to verify', hint:'Select a step to inspect its role and assumptions.',
    details:'Compare responsibilities and uncertainties', outcome:'Outcome',
  },
  ja: {
    design:'設計案の比較', proposed:'提案', scene:'処理経路', evidence:'手順の詳細',
    path:'提案した処理', inferred:'設計案は未承認・未実行', notRun:'再生時間は処理時間を示しません。',
    status:'設計案は未承認・未実行', noCurrent:'現行実装の提示はありません。',
    current:'現行実装', premise:'共通の前提', case:'入力', owner:'状態の管理者', state:'状態の変化',
    boundary:'処理の境界', effects:'副作用', expected:'想定する結果', assumption:'仮定',
    unknown:'要確認', hint:'図の各手順を選ぶと、処理の内容と前提が分かります。',
    details:'責務の違いと未確認事項を比べる', outcome:'結果',
  },
};

function requireField(ok, field) {
  if (!ok) throw new Error('Invalid guide design-preview: '+field);
}
function record(value, fields, optional=[]) {
  requireField(value && typeof value==='object' && !Array.isArray(value)
    && Object.keys(value).every(key=>fields.includes(key)||optional.includes(key)), 'unexpected field');
  for(const key of fields) requireField(typeof value[key]==='string' && value[key].trim(),key);
}

// Only proposed text/steps reach this path. Existing code uses the Git compiler separately.
export function compileProposals(guide, language, escape) {
  record(guide,['mode','title','question','premise','input'],['language','alternatives','current']);
  const alternatives=guide.alternatives;
  requireField(Array.isArray(alternatives) && alternatives.length>=2 && alternatives.length<=4, '2–4 alternatives');
  const labels=messages[language];
  const ids=new Set(), names=new Set();
  const fields=['owner','state','boundary','effects','assumption','unknown'];
  const compiled=alternatives.map((option,index)=>{
    record(option,['id','label','expected',...fields],['steps']);
    requireField(!ids.has(option.id) && !names.has(option.label), 'distinct alternatives');
    ids.add(option.id); names.add(option.label);
    requireField(Array.isArray(option.steps) && option.steps.length>=1 && option.steps.length<=6,'1–6 steps');
    option.steps.forEach(step=>record(step,['label','detail','shape']));
    const steps=[
      {label:guide.input,detail:guide.premise,shape:'request'},
      ...option.steps,
      {label:labels.outcome,detail:option.expected,shape:'result'},
    ];
    const token=(_,i)=>'proposal-'+index+'-'+i;
    const nodes=steps.map(({label,shape},i)=>({
      id:'step-'+i,stage:i,label,shape,refs:[{side:'target',step:i}],
    }));
    const scene=compileScene({nodes,cases:[{label:guide.input,target:nodes.map(node=>node.id)}]},
      {target:steps.map(()=>({status:'proposed'}))},token);
    return {
      scene:{...scene,title:option.label,summary:option.expected,absent:'',proposed:true},
      templates:steps.map(({detail},i)=>`<template id="${token(null,i)}"><span class="badge proposed">${labels.proposed}</span>
        <p>${escape(detail)}</p><h3>${labels.assumption}</h3><p>${escape(option.assumption)}</p>
        <h3>${labels.unknown}</h3><p>${escape(option.unknown)}</p></template>`),
    };
  });
  const summary=`<section class="comparison"><p><strong>${labels.premise}</strong> ${escape(guide.premise)}</p>
    <p><strong>${labels.case}</strong> ${escape(guide.input)}</p>
    <div class="outcomes">${alternatives.map((option,index)=>`<button type="button" data-proposal="${index}" aria-pressed="${index===0}">
      <strong>${escape(option.label)}</strong><span>${labels.expected}</span>${escape(option.expected)}</button>`).join('')}</div>
    <details><summary>${labels.details}</summary><div class="comparison-grid">${alternatives.map(option=>
      `<section><h3>${escape(option.label)}</h3><dl>${fields.map(key=>`<dt>${labels[key]}</dt><dd>${escape(option[key])}</dd>`).join('')}</dl></section>`).join('')}</div></details>
    <p>${guide.current?`${labels.current} · <code>${escape(guide.current.revision)}</code> · ${escape(guide.current.flow.summary)}`:labels.noCurrent}</p>
  </section>`;
  return {labels,summary,compiled};
}
