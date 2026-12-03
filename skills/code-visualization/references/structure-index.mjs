// Project a bounded reading index. Element links select already-validated source objects.
export function structureIndex(structure, revision, scenes, language, escape, renderEvidence) {
  if (structure === undefined) return '';
  const requireIndex = ok => { if (!ok) throw new Error('Invalid guide structure or unresolved link'); };
  const text = value => typeof value==='string' && value.trim();
  requireIndex(structure && structure.revision===revision && Array.isArray(structure.elements));
  const levels=language==='ja' ? {C1:'全体像',C2:'実行単位',C3:'内部の役割'}
    : {C1:'Context',C2:'Runtime boundary',C3:'Component'};
  const elements=structure.elements;
  const ids=new Map();
  for (const [i,element] of elements.entries()) {
    requireIndex(element && text(element.id) && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$/.test(element.id) && !ids.has(element.id) && text(element.label)
      && text(element.responsibility) && Object.hasOwn(levels,element.level)
      && Array.isArray(element.links) && ['spec','gap','parent'].every(k=>element[k]===undefined || text(element[k])));
    ids.set(element.id,i);
  }
  requireIndex(elements.some(e=>e.links.length));
  const rows=elements.map(element=>{
    const parent=elements[ids.get(element.parent)];
    requireIndex(element.parent===undefined || (parent && parent.level<element.level));
    const links=element.links.map(link=>{
      requireIndex(link && Number.isSafeInteger(link.flow));
      const scene=scenes[link.flow];
      const node=scene?.nodes.find(n=>n.id===link.node);
      requireIndex(node && node.refs.some(ref=>ref.side==='target') && scene.cases.some(c=>c.target.includes(node.id)));
      return `<button type="button" data-flow="${link.flow}" data-node="${node.id}" aria-label="${escape(scene.title+' · '+node.label)}">${escape(node.label)} →</button>`;
    });
    const sources=element.evidence??[];
    requireIndex(Array.isArray(sources) && sources.every(s=>s && s.run===undefined && (s.at??'target')==='target'));
    return `<div id="structure-${element.id}" tabindex="-1"><small>${levels[element.level]}
      ${parent?` · <a href="#structure-${parent.id}">${escape(parent.label)}</a>`:''}</small>
      <h3>${escape(element.label)}</h3><p>${escape(element.responsibility)}</p>
      ${element.spec?`<p>${language==='ja'?'仕様':'Spec'} · ${escape(element.spec)}</p>`:''}
      ${element.gap?`<p class="unknowns">${language==='ja'?'差分・未確認':'Gap'} · ${escape(element.gap)}</p>`:''}
      ${sources.length?`<details><summary>${language==='ja'?'根拠':'Evidence'}</summary><ul>${sources.map(renderEvidence).join('')}</ul></details>`:''}
      ${links.join(' ')}
    </div>`;
  });
  return `<details id="structure" open><summary>${language==='ja'?'役割から処理と根拠を辿る':'Trace responsibilities to source'}</summary>
    <div class="structure-grid">${rows.join('')}</div></details>`;
}
