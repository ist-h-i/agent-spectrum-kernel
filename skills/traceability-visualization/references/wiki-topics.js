// One question can have many revisions and many activities. Establish the
// latest revision at a boundary before matching the scope of that revision.
const balanceMetric=k=>k==='topics'||k==='waiting';
const openTopic=t=>!['decided','withdrawn'].includes(t.state);
const waitingForDecision=t=>t.state==='waiting'&&t.kind!=='investigation';
const restrictedTopics=()=>!!(timeline.person||state.person||state.role);
function topicState(latest,scope,k){
  if(!latest.size||restrictedTopics())return null;
  return [...latest.values()].filter(e=>scope.topicHits(e)&&match(choice('feature'),e.feature)&&match(choice('importance'),e.importance)
    &&(k==='waiting'?waitingForDecision(e.topic):k==='topics'?openTopic(e.topic):true));
}
function topicSeries(points,scope,k){
  const latest=new Map(timeline.opening.map(e=>[e.topic_id,e]));
  for(const e of events)if(e.topic)points[atBin(e)]?.rows.push(e);
  for(const p of points){
    for(const e of p.rows)latest.set(e.topic_id,e);
    p.rows=topicState(latest,scope,k);
    if(observed.has(p.i)&&p.rows)p.value=p.rows.length;
  }
}
function topicRevisions(end){
  const latest=new Map(timeline.opening.map(e=>[e.topic_id,e]));
  for(const e of events)if(e.topic&&atBin(e)<=end)latest.set(e.topic_id,e);
  return latest;
}
const latestTopics=(scope,end=state.hi)=>topicState(topicRevisions(end),scope);
function unavailableTopics(parent){
  if(!restrictedTopics())return add(parent,'p',ui('この時点までに論点の記録はありません。'),'blank');
  add(parent,'p',ui('人や役割で限定すると、別の人の回答が抜けるため論点の残数を表示できません。'));
  if(!timeline.person)button(parent,ui('開発者と役割の条件を解除'),()=>change({person:0,role:0}),'link','return');
}
const typeName=t=>({choice:ui('選択'),conflict:ui('矛盾'),investigation:ui('事実調査')})[t.kind];
const tone=t=>t.state==='waiting'||t.reflection==='pending'?'due':openTopic(t)?'activeTopic':'settled';
function topicCard(parent,e,point){
  const t=e.topic;
  const card=button(parent,null,()=>{
    const outside=point!=null&&(point<state.lo||point>state.hi);
    const step=point==null?undefined:events.indexOf(e);
    pick(e.topicNode,{...(outside?{lo:point,hi:point}:{}),step:step<0?events.length:step});
  },'entry topicCard');
  card.dataset.node=e.topicNode;
  const cap=add(card,'small',null,'cap');
  add(cap,'b',t.stage,'chip '+tone(t));
  cap.append(typeName(t)+'　·　'+(e.feature||t.scope||t.topic_id));
  add(card,'strong',t.question||t.topic_id);
  if(point==null){
    const rows=events.filter(r=>r.topicNode===e.topicNode&&inRange(r));
    if(rows.length>1){
      const chain=add(card,'span',null,'miniChain');
      if(rows.length>5)add(chain,'small','+'+(rows.length-5));
      for(const row of rows.slice(-5)){
        if(chain.childElementCount)icon(chain,'next');
        add(chain,'small',workLabel(row),'chip '+(row.topic?tone(row.topic):'activity'));
      }
    }
    if(openTopic(t)&&t.checkpoint)add(card,'small',ui('次の確認　{0}',t.checkpoint));
    else if(t.reason)add(card,'small',t.reason,'preview');
  }
  const carried=timeline.opening.includes(e)||!inRange(e)||point!=null&&atBin(e)!==point;
  const date=e.at.slice(0,10);
  const sub=add(card,'small',(carried?ui('持越し　{0}',date):date)+'　·　'+ui('第{0}版',t.revision));
  icon(sub,'next');
  return card;
}
function topicPoint(p,k){
  const body=dialog(ui('{0}　·　{1} {2}件',periodName(p.b),metrics[k],p.rows.length));
  add(body,'small',ui('この区間の最後の記録に基づく状態です。論点を開くと、その後の経緯も確認できます。'));
  for(const e of p.rows)topicCard(body,e,p.i);
}
function topicTrend(parent,k){
  button(parent,ui('{0}の推移',metrics[k]),()=>change({mode:'trend',metric:k}),'link','trend');
}
function topicBoard(scope,items){
  heading(ui('論点ベース'),scope.label,ui('論点ベース'),ui('選択範囲の内訳'));
  button(tools,ui('関係図に戻る'),()=>change({emphasis:''}),'choice','model');
  if(!items){unavailableTopics(map);return;}
  const pending=items.filter(e=>openTopic(e.topic));
  const waiting=pending.filter(e=>waitingForDecision(e.topic));
  const apply=items.filter(e=>e.topic.reflection==='pending');
  const done=items.filter(e=>!openTopic(e.topic)&&e.topic.reflection!=='pending');
  const groups=[[ui('すべて'),items],[ui('未決'),pending],[ui('判断待ち'),waiting],[ui('反映待ち'),apply],[ui('判断・調査済み'),done]];
  const key=groups[state.page]?state.page:0;
  const container=add(map,'div',null,'topicBoard');
  const tabs=add(container,'div',null,'tabs');
  groups.forEach(([label,rows],i)=>toggle(tabs,label+' '+rows.length,i===key,()=>update({page:i})));
  const priority=t=>waitingForDecision(t)?0:t.reflection==='pending'?1:openTopic(t)?2:3;
  const sorted=groups[key][1].toSorted((a,b)=>priority(a.topic)-priority(b.topic)||b.at.localeCompare(a.at));
  if(!sorted.length)add(container,'p',ui('この条件に該当する論点はありません。'),'blank');
  for(const e of sorted)topicCard(container,e);
  add(side,'small',ui('{0}　UTC　·　終了時点までの記録',rangeName()));
  const counts=add(side,'div',null,'topicCounts');
  for(const i of [1,3,4]){
    const [name,rows]=groups[i];
    const b=button(counts,null,()=>update({page:i}),'countRow');
    add(b,'span',name);
    const bar=add(b,'span');
    add(bar,'i',null,'chip '+['','activeTopic','','due','settled'][i]).style.width=100*rows.length/Math.max(items.length,1)+'%';
    add(b,'strong',rows.length);
  }
  add(side,'p',ui('未決のうち、人に回答を求めたままの論点が判断待ちです。調査を終えても方針は決まりません。'));
  for(const k of ['waiting','topics'])topicTrend(side,k);
  add($('ribbon'),'small',ui('期間より前の最終記録は持越し。GitHub Issue と PR は別の参照先です。'));
}
function topicInfo(parent,e,latest){
  const t=e.topic;
  add(parent,'small',dateTime(e.at)+' UTC　·　'+(e.importance?ui('重要度 {0}',e.importance):ui('重要度未記録')));
  if(t){
    const cap=add(parent,'div',null,'cap');
    add(cap,'b',t.stage,'chip '+tone(t));
    cap.append([typeName(t),ui('第{0}版',t.revision)].join(' · '));
    if(t.question&&t.question!==latest?.question)add(parent,'h3',ui('この版の問い　{0}',t.question));
    if(t.actor)add(parent,'small',(t.kind==='investigation'?ui('調査者'):t.outcome?ui('判断者'):ui('判断を依頼する相手'))+'　'+t.actor);
    if(!t.reason)add(parent,'p',ui('期間前からの持越しです。詳しい経緯は元の記録で確認できます。'));
    else add(parent,'p',t.reason);
    const stage={understand:ui('把握'),design:ui('設計'),specification:ui('仕様'),implementation:ui('実装'),verification:ui('検証'),checkpoint:ui('点検'),review:ui('レビュー')};
    const when=t.resume && [stage[t.resume.operation],t.resume.layer,t.resume.path].filter(Boolean).join(' · ');
    for(const [label,detail] of [[ui('対象範囲'),t.scope],
      [ui('再確認の条件'),openTopic(t)&&[t.checkpoint,t.review_on,when].filter(Boolean).join('　')],
      [ui('影響'),t.affected],[ui('判断が必要な作業'),openTopic(t)&&t.blocks],[ui('進められる作業'),openTopic(t)&&t.can_continue],
      [ui('選択肢'),t.comparison],[ui('提案'),t.recommendation],[ui('不利益'),t.tradeoff],[ui('反証'),t.counterevidence]]){
      if(!detail?.length)continue;
      const block=add(parent,'div',null,'topicNote');
      add(block,'small',label);
      add(block,'p',Array.isArray(detail)?detail.join(ui('、')):detail);
    }
    for(const id of all)if(nodes[id].topic_id&&[...t.related??[],...t.depends_on??[]].includes(nodes[id].topic_id))
      buttonTo(parent,id,t.depends_on?.includes(nodes[id].topic_id)?ui('前提の論点'):ui('関連する論点'));
  }else{
    add(parent,'h3',[workLabel(e),e.feature].filter(Boolean).join('　·　'));
    add(parent,'p',credited(e));
    if(!e.summary)add(parent,'p',ui('詳しい内容は作業記録で確認できます。'));
  }
  if(e.summary)add(parent,'p',e.summary);
  source(parent,e,ui('この記録を開く'));
  for(const id of e.targets.filter(i=>nodes[i].alias))buttonTo(parent,id);
  for(const id of byKind(relatedTo([e.topicNode]),'wiki'))buttonTo(parent,id,ui('現在の Wiki'));
  if(t?.basis?.length){
    add(parent,'strong',ui('判断時の対象'));
    for(const ref of t.basis)refDetails(parent,ref,false);
  }
  if(e.models.length)add(parent,'strong',t?.reflection==='recorded'?ui('反映先'):ui('関連モデル'));
  for(const ref of e.models)refDetails(parent,ref);
}

// Follow only explicit IDs. A shared ticket, a passing check or a later date
// alone cannot establish that a question was answered or implemented.
function topicHistory(id){
  const n=nodes[id];
  const rows=events.filter(e=>e.topicNode===id);
  const prior=rows.findLast(e=>e.topic&&atBin(e)<state.lo)||timeline.opening.find(e=>e.topicNode===id);
  const visible=rows.filter(inRange);
  if(prior)visible.unshift(prior);
  const active=(state.step===events.length?prior:visible.find(e=>e===events[state.step]))||visible.at(-1);
  const latest=visible.findLast(e=>e.topic);
  heading(ui('論点の経緯'),n.topic_id,ui('判断とその後の作業'),ui('記録の詳細'));
  button(tools,ui('論点ベース'),()=>go({view:'all',emphasis:'topics'}),'choice','topic');
  if(!active){
    add(map,'p',ui('この期間までに、この論点の記録はありません。'),'blank');
    button(side,ui('全期間で見る'),()=>change(defaultRange()),'link','return');
    return;
  }
  const board=add(map,'div',null,'topicHistory');
  const t=latest?.topic;
  const intro=add(board,'div',null,'topicIntro');
  const meta=add(intro,'div',null,'cap');
  if(t)add(meta,'b',ui('期間末　{0}',t.stage),'chip '+tone(t));
  add(meta,'small',rangeName()+'　UTC');
  add(intro,'h3',t?.question||n.topic_id);
  if(t?.checkpoint&&openTopic(t))add(intro,'p',ui('次の確認　{0}',t.checkpoint));
  const select=e=>{
    update({step:e===prior?events.length:events.indexOf(e)});
    side.scrollTop=0;
    redraw();
  };
  pager($('pager'),visible.indexOf(active),visible.length,i=>select(visible[i]));
  const rail=add(board,'div',null,'topicRail');
  for(const e of visible){
    const info=e.topic, selected=e===active;
    const b=button(rail,null,()=>{
      select(e);
      if(matchMedia('(max-width: 960px)').matches)focusNotice();
    },'moment');
    b.setAttribute('aria-pressed',String(selected));
    const date=add(b,'span');
    add(date,'small',e===prior?ui('持越し'):e.at.slice(0,10));
    add(date,'small',e===prior?e.at.slice(0,10):e.at.slice(11,16));
    const marker=add(b,'span',null,'marker '+(info?tone(info):'activity'));
    icon(marker,info?info.reflection==='recorded'?'wiki':info.outcome?'people':'topic':e.kind==='verification'?'test':e.kind==='implementation'?'impl':'work');
    const detail=add(b,'span');
    add(detail,'strong',info?info.stage+'　·　'+ui('第{0}版',info.revision):workLabel(e));
    const line=info?.reflection==='recorded'&&e.models.length?e.models.map(r=>r.artifact_id+' '+version(r)).join(ui('、')):
      e.summary||info?.reason||e.feature;
    if(line)add(detail,'small',line);
    icon(b,'next');
  }
  topicInfo(side,active,t);
  const focus=rail.querySelector('[aria-pressed=true]');
  redraw=()=>{
    const rect=focus.getBoundingClientRect();
    const top=intro.getBoundingClientRect().bottom+5, bottom=map.getBoundingClientRect().bottom-8;
    if(map.scrollHeight>map.clientHeight&&top<bottom)
      map.scrollTop+=rect.top<top?rect.top-top:Math.max(0,rect.bottom-bottom);
  };
  if(n.gaps.length)for(const gap of n.gaps)add(side,'small',gap,'caution');
  add($('ribbon'),'small',ui('この論点の全関係者・機能を通じた経緯です。線は記録順を示します。'));
}
