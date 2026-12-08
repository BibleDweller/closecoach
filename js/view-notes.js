/* Notes: quick capture, templates, tags, links to leads and deals */
(function () {
  const CC = window.CC, E = CC.esc;
  CC.ui.notes = { id: null, q: '', tag: '' };
  const TEMPLATES = [
    { k: 'blank', l: 'Blank note', title: '', body: '', tags: [] },
    { k: 'debrief', l: 'Call debrief', title: 'Debrief: ', body: 'Who:\nWhat they care about:\nObjections:\nWhat worked:\nWhat I would change:\nNext step and date:', tags: ['Debrief'] },
    { k: 'objection', l: 'Objection I heard', title: 'Objection: ', body: 'What they said:\nWhat I said:\nWhat I will say next time:', tags: ['Objection'] },
    { k: 'script', l: 'Line to try', title: 'Line: ', body: 'The line:\nWhen to use it:\nHow it landed:', tags: ['Script'] },
    { k: 'week', l: 'Weekly review', title: 'Week of ' + CC.fmtDate(CC.ymd()), body: 'Wins:\nNumbers this week:\nWhere deals stalled:\nOne skill to drill next week:', tags: ['Review'] }
  ];

  const linkName = n => {
    if (!n.linkId) return '';
    const x = n.linkType === 'deal' ? CC.state.deals[n.linkId] : CC.state.leads[n.linkId];
    return x ? x.name : '';
  };

  CC.newNote = (o = {}) => {
    const n = CC.put('notes', { title: o.title || '', body: o.body || '', tags: o.tags || [], pinned: false, linkType: o.linkType || '', linkId: o.linkId || '' });
    CC.ui.notes.id = n.id; CC.ui.notes.q = ''; CC.ui.notes.tag = '';
    if (CC.closeModals) CC.closeModals();
    if (location.hash !== '#notes') location.hash = 'notes'; else CC.render();
    setTimeout(() => { const t = document.getElementById(o.title ? 'nBody' : 'nTitle'); if (t) { t.focus(); if (t.setSelectionRange) t.setSelectionRange(t.value.length, t.value.length); } }, 30);
  };
  CC.act.openNote = el => {
    CC.ui.notes.id = el.dataset.id;
    if (CC.closeModals) CC.closeModals();
    if (location.hash !== '#notes') location.hash = 'notes'; else CC.render();
  };
  CC.act.newNoteMenu = el => CC.menu(el, TEMPLATES.map(t => ({ label: t.l, run: () => CC.newNote({ title: t.title, body: t.body, tags: t.tags.slice() }) })));

  function filtered() {
    const u = CC.ui.notes, q = CC.lc(u.q);
    return CC.list('notes').filter(n => (!u.tag || (n.tags || []).includes(u.tag)) && (!q || CC.lc(n.title + ' ' + n.body + ' ' + (n.tags || []).join(' ') + ' ' + linkName(n)).includes(q)))
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated);
  }
  function listHTML() {
    const ns = filtered(), id = CC.ui.notes.id;
    if (!ns.length) return `<p class="empty-s">${CC.list('notes').length ? 'No notes match.' : 'No notes yet. Capture objections, debriefs and lines that worked while they are fresh.'}</p>`;
    return `<ul class="nlist">${ns.map(n => `<li class="${n.id === id ? 'on' : ''}"><button type="button" data-act="openNote" data-id="${E(n.id)}">
      <span class="nl-t">${n.pinned ? CC.icon('bookmark', 'pin') : ''}${E(n.title || 'Untitled')}</span>
      <span class="nl-s">${E((n.body || '').split('\n').find(x => x.trim()) || 'Empty note')}</span>
      <span class="nl-m">${E(CC.stamp(n.updated))}${linkName(n) ? ', ' + E(linkName(n)) : ''}</span></button></li>`).join('')}</ul>`;
  }

  CC.views.notes = {
    render(root) {
      const u = CC.ui.notes;
      const n = u.id && CC.state.notes[u.id];
      if (u.id && !n) u.id = null;
      const tags = [...new Set(CC.list('notes').flatMap(x => x.tags || []))].sort();
      const T = CC.T();
      const links = [{ v: '', l: 'Not linked' }].concat(CC.list('leads').sort((a, b) => a.name.localeCompare(b.name)).map(l => ({ v: 'lead:' + l.id, l: 'Lead: ' + l.name })), CC.list('deals').sort((a, b) => a.name.localeCompare(b.name)).map(d => ({ v: 'deal:' + d.id, l: T.deal + ': ' + d.name })));
      root.innerHTML = `
      <header class="vh"><div><h1>Notes</h1><p class="sub">${CC.plural(CC.list('notes').length, 'note')}. Saved as you type.</p></div>
        <div class="vh-a"><button type="button" class="btn primary" data-act="newNoteMenu">${CC.icon('plus')}New note</button></div></header>
      <div class="notes ${n ? 'has-open' : ''}">
        <section class="panel nside">
          <label class="search">${CC.icon('search')}<input id="nQ" type="search" placeholder="Search notes" value="${E(u.q)}" aria-label="Search notes"></label>
          ${tags.length ? `<div class="chips">${['', ...tags].map(t => `<button type="button" class="chip${u.tag === t ? ' on' : ''}" data-act="noteTag" data-v="${E(t)}">${E(t || 'All')}</button>`).join('')}</div>` : ''}
          <div id="nList">${listHTML()}</div>
        </section>
        <section class="panel neditor">${n ? `
          <div class="ne-top"><button type="button" class="back only-narrow" data-act="noteClose">${CC.icon('left')}Notes</button><span class="saved" id="nSaved">Saved</span>
            <button type="button" class="icon-btn ${n.pinned ? 'on' : ''}" data-act="notePin" aria-pressed="${!!n.pinned}" aria-label="Pin note">${CC.icon('bookmark')}</button>
            <button type="button" class="icon-btn" data-act="noteCopy" aria-label="Copy note">${CC.icon('copy')}</button>
            <button type="button" class="icon-btn" data-act="noteDel" aria-label="Delete note">${CC.icon('trash')}</button></div>
          <input id="nTitle" class="ne-title" value="${E(n.title)}" placeholder="Title" aria-label="Title">
          <div class="ne-meta"><label class="field"><span class="lbl">Tags</span><input id="nTags" value="${E((n.tags || []).join(', '))}" placeholder="Objection, Debrief"></label>
            <label class="field"><span class="lbl">Linked to</span><select id="nLink">${CC.opts(links, n.linkId ? n.linkType + ':' + n.linkId : '')}</select></label></div>
          <textarea id="nBody" class="ne-body" placeholder="Write here" aria-label="Note">${E(n.body)}</textarea>`
          : `<div class="empty"><p>Pick a note or start a new one. Templates help you debrief a call in two minutes.</p><div class="tpl-row">${TEMPLATES.slice(1).map(t => `<button type="button" class="btn" data-act="noteTpl" data-k="${t.k}">${E(t.l)}</button>`).join('')}</div></div>`}</section>
      </div>`;
      const q = root.querySelector('#nQ');
      q.addEventListener('input', CC.debounce(() => { u.q = q.value; root.querySelector('#nList').innerHTML = listHTML(); }, 120));
      if (!n) return;
      const saved = root.querySelector('#nSaved');
      const commit = () => {
        n.title = root.querySelector('#nTitle').value;
        n.body = root.querySelector('#nBody').value;
        n.tags = root.querySelector('#nTags').value.split(',').map(s => s.trim()).filter(Boolean);
        const lk = root.querySelector('#nLink').value;
        n.linkType = lk ? lk.split(':')[0] : ''; n.linkId = lk ? lk.slice(lk.indexOf(':') + 1) : '';
        CC.put('notes', n, { delay: 700 });
        saved.textContent = 'Saving';
        clearTimeout(CC._nsT); CC._nsT = setTimeout(() => { saved.textContent = 'Saved'; const l = root.querySelector('#nList'); if (l) l.innerHTML = listHTML(); }, 800);
      };
      ['#nTitle', '#nBody', '#nTags'].forEach(s => root.querySelector(s).addEventListener('input', commit));
      root.querySelector('#nLink').addEventListener('change', commit);
      const body = root.querySelector('#nBody');
      const grow = () => { body.style.height = 'auto'; body.style.height = Math.max(320, body.scrollHeight + 4) + 'px'; };
      body.addEventListener('input', grow); grow();
    }
  };
  CC.act.noteTag = el => { CC.ui.notes.tag = el.dataset.v; CC.render(); };
  CC.act.noteClose = () => { CC.ui.notes.id = null; CC.render(); };
  CC.act.noteTpl = el => { const t = TEMPLATES.find(x => x.k === el.dataset.k); CC.newNote({ title: t.title, body: t.body, tags: t.tags.slice() }); };
  CC.act.notePin = () => { const n = CC.state.notes[CC.ui.notes.id]; if (!n) return; n.pinned = !n.pinned; CC.put('notes', n); CC.render(); };
  CC.act.noteCopy = () => { const n = CC.state.notes[CC.ui.notes.id]; if (n) CC.copy((n.title ? n.title + '\n\n' : '') + n.body, 'Note copied'); };
  CC.act.noteDel = async () => {
    const n = CC.state.notes[CC.ui.notes.id]; if (!n) return;
    if (!(await CC.confirm({ title: 'Delete this note?', text: n.title || 'Untitled note' }))) return;
    const prev = CC.del('notes', n.id); CC.ui.notes.id = null; CC.render();
    CC.toast('Note deleted', { undo: () => { CC.put('notes', prev); CC.ui.notes.id = prev.id; CC.render(); } });
  };
})();
