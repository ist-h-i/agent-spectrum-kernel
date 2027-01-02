
// Runs after the standard local report. Reuse its detail dialog and graph.
{
  const cases = JSON.parse(get('data').textContent).decisions;
  const panel = document.createElement('section');
  panel.id = 'decision-panel';
  panel.setAttribute('aria-label',ui('設計の根拠と変更の影響'));
  get('search').before(panel);
  add(panel,'h2',cases.length > 1 ? ui('変更案を比較') : ui('設計の根拠と変更の影響'), 'case-title');
  const picker = add(panel, 'div', null, 'case-picker');
  const holder = add(panel,'div');
  let selected;
  const back = button(panel,ui('変更案に戻る'),() => {
    selected.focus();
    selected.scrollIntoView({ block:'center' });
  });
  // The standard view buttons live inside the view switcher.
  get('views').after(back);
  back.hidden = true;
  function fold(parent, title, values) {
    if (!values.length) return;
    const section = add(parent,'details');
    add(section,'summary',ui('{0} · {1}件',title,values.length));
    list(section,values);
  }
  function show(c) {
    holder.replaceChildren();
    back.hidden = true;
    for (const b of picker.children) b.setAttribute('aria-pressed',String(b.dataset.id === c.id));
    const headline = add(holder,'div',null,'case-headline');
    headline.setAttribute('role','status');
    for (const change of c.changes) add(headline,'h2',change);
    add(headline,'small',ui('{0}　評価案です。変更の承認や検証は行いません。',c.coverage));
    fold(holder,ui('判断に必要な確認事項'),c.gaps);
    fold(holder,ui('ファイル単位の候補'),c.files);
    fold(holder,ui('変更前後の差と以前の経路'),c.differences);
    const groups = new Map();
    for (const e of c.rows) {
      if (!groups.has(e.key)) groups.set(e.key, []);
      groups.get(e.key).push(e);
    }
    const layout = add(holder,'div',null,'case-layout');
    const menu = add(layout,'div',null,'case-list');
    const article = add(layout,'div',null,'case-detail');
    article.setAttribute('aria-live','polite');
    function select(key, jump) {
      for (const b of menu.children) b.setAttribute('aria-pressed',String(b.dataset.key === key));
      selected = menu.querySelector('[aria-pressed=true]');
      article.replaceChildren();
      const first = groups.get(key)[0];
      const title = add(article,'h2',first.title);
      title.tabIndex = -1;
      add(article,'small',first.id);
      for (const [index, e] of groups.get(key).entries()) {
        const body = index ? add(article,'details') : article;
        if (index) add(body,'summary',ui('別の経路　{0} · {1}',e.action,e.reason));
        const reason = add(body,'p',null,'case-reason');
        add(reason,'strong',e.action + '　');
        add(reason,'span',e.reason);
        const dl = add(body,'dl');
        for (const [k,v] of e.details) {
          add(dl,'dt',ui(k));
          const value = add(dl,'dd',v);
          if (k === '経路') value.className = 'case-path';
        }
      }
      for (const note of c.notes.filter(n => n.keys.includes(key))) {
        const block = add(article,'p',null,note.proposal ? 'proposal' : 'recorded');
        add(block,'strong',note.status + '　' + note.meaning);
        add(block,'span',note.subject + ' → ' + note.basis);
        add(block,'span',note.context);
        add(block,'span',note.source);
      }
      const links = add(article,'div',null,'case-picker');
      const record = byKey.get(key);
      if (record) button(links,ui('検査・実行記録を開く'),() => inspect(record));
      if (record) button(links,ui('関係図で見る'),() => {
        reset(); focusKey = key; view = '関係図'; render();
        back.hidden = false;
        get('count').tabIndex = -1;
        get('count').focus();
        get('views').scrollIntoView({ block:'start' });
      });
      button(links,ui('一覧に戻る'),() => selected.focus());
      if (jump && matchMedia('(max-width: 760px)').matches) {
        title.focus(); title.scrollIntoView({ block:'start' });
      }
    }
    for (const [key, group] of groups) {
      const row = button(menu,null,() => select(key,true));
      row.dataset.key = key;
      const record = byKey.get(key);
      const id = record ? [record.namespace,record.id,record.version].join(' / ') : ui('変更前のみ　{0}',group[0].id);
      add(row,'small',[...new Set(group.map(e => e.action))].join(ui('・')) + '　' + id +
        (group.length > 1 ? '　' + ui('{0}経路',group.length) : ''));
      add(row,'strong',group[0].title);
    }
    select(c.rows[0].key,false);
    add(holder,'small',ui('→ 参照先　← 参照元　実線は記載済みの補足、破線は候補です。'));
    fold(holder,ui('関係の補足'),c.notes.map(n => n.text));
    fold(holder,ui('照会の識別値'),[c.query_fingerprint]);
  }
  for (const c of cases) {
    const repeated = cases.some(other => other !== c && other.aspect === c.aspect);
    const b = button(picker, repeated ? c.aspect + '　' + c.id : c.aspect, () => show(c));
    b.dataset.id = c.id;
  }
  picker.hidden = cases.length === 1;
  show(cases[0]);
}
