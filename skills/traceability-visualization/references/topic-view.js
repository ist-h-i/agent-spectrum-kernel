
// Keep the topic selection and filters in place while the same trace
// dialog opens a record, its consumers and their test evidence.
(() => {
  const topics = JSON.parse(get('data').textContent).topics;
  const panel = get('topics');
  add(panel,'h2',ui('判断と調査'));
  add(panel,'p',topics.scope);
  add(panel,'small',topics.caveat);
  const scope = add(panel,'details');
  add(scope,'summary',ui('論点の識別値'));
  add(scope,'small',topics.identity);
  if (topics.warnings.length) list(panel,topics.warnings,'warnings');
  if (topics.next) {
    const more = add(panel,'details');
    add(more,'summary',ui('次のページを取得する照会（--context 用）'));
    add(more,'code',topics.next);
  }
  if (!topics.items.length) {
    add(panel,'p',topics.warnings.length ? ui('この範囲で表示できる論点はありません。入力を確認してください。')
      : ui('条件に合う論点はありません。'),'empty');
    return;
  }
  const controls = add(panel,'div',null,'topic-controls');
  const search = add(add(controls,'label',ui('このページの論点を検索')),'input');
  search.type = 'search';
  const action = add(add(controls,'label',ui('次の行動')),'select');
  options(action, topics.items.map(t => [t.actionCode, t.action]));
  const count = add(panel,'small');
  count.setAttribute('role','status');
  function facts(parent,pairs) {
    if (!pairs.length) return;
    const dl = add(parent,'dl');
    for (const [key,value] of pairs) {
      add(dl,'dt',key);
      add(dl,'dd',value);
    }
  }
  const groups = topics.shared.map(group => {
    const section = add(panel,'section',null,'topic-wait');
    add(section,'h3',group.title);
    add(section,'p',group.meta);
    facts(section,group.work);
    return {section,ids:[group.id,...group.work.map(([id]) => id)]};
  });
  const cards = topics.items.map(t => {
    const card = add(panel,'article');
    add(card,'span',t.action,'topic-action');
    add(card,'h3',t.question);
    add(card,'small',t.meta);
    if (t.flags.length) add(card,'small',t.flags.join(' · '),'topic-note');
    facts(card,t.summary);
    const more = add(card,'details');
    add(more,'summary',ui('判断の経緯・反証・関連記録（{0}件）', t.links.length));
    list(more,t.history);
    facts(more,t.details);
    const links = add(more,'div',null,'links');
    for (const {key,title} of t.links) {
      if (byKey.has(key)) recordButton(links,byKey.get(key));
      else add(links,'small',title);
    }
    const linked = t.links.map(({key}) => byKey.get(key)?.title);
    return {id:t.id,card,action:t.actionCode,text:[t.terms,...linked].join(' ').toLowerCase()};
  });
  function filter() {
    const value = search.value.toLowerCase().trim();
    for (const item of cards) item.card.hidden =
      Boolean(action.value && item.action !== action.value || !item.text.includes(value));
    const visible = new Set(cards.filter(x => !x.card.hidden).map(x => x.id));
    for (const group of groups) group.section.hidden = !group.ids.some(id => visible.has(id));
    count.textContent = ui('このページで表示中 {0}件', visible.size);
  }
  search.oninput = action.onchange = filter;
  filter();
})();
