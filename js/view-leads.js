/* Leads: prospects, follow-ups, conversion to deals and quotes */
(function () {
  const CC = window.CC, E = CC.esc;
  CC.ui.leads = { q: '', f: 'all' };

  const tempLabel = { hot: 'Hot', warm: 'Warm', cold: 'Cold' };

  function filtered() {
    const u = CC.ui.leads, t = CC.ymd(), q = CC.lc(u.q);
    return CC.list('leads').filter(l => {
      if (u.f === 'due' && !(l.next && l.next <= t)) return false;
      if (u.f === 'hot' && l.temp !== 'hot') return false;
      if (u.f !== 'all' && u.f !== 'due' && u.f !== 'hot' && l.status !== u.f) return false;
      if (q && !CC.lc([l.name, l.company, l.phone, l.email, l.address, l.notes, l.source].join(' ')).includes(q)) return false;
      return true;
    }).sort((a, b) => (a.next || '9999').localeCompare(b.next || '9999') || (b.updated || 0) - (a.updated || 0));
  }

  function rows() {
    const list = filtered(), t = CC.ymd();
    if (!list.length) {
      const any = CC.list('leads').length;
      return `<div class="empty"><p>${any ? 'No leads match. Clear the search or pick another filter.' : 'No leads yet. Add the people you talk to and set a follow-up date so nobody slips.'}</p>${any ? '' : `<button type="button" class="btn primary" data-act="newLead">${CC.icon('plus')}Add your first lead</button>`}</div>`;
    }
    return `<div class="tbl-wrap"><table class="tbl stack tf"><thead><tr><th>Name</th><th>Status</th><th>Follow up</th><th>Source</th><th class="num">Est. value</th><th><span class="vh-only">Actions</span></th></tr></thead><tbody>
      ${list.map(l => `<tr>
        <td><button type="button" class="cell-link" data-act="openLead" data-id="${E(l.id)}"><span class="temp t-${E(l.temp || 'warm')}" title="${E(tempLabel[l.temp] || 'Warm')}"></span>${E(l.name)}</button>${l.company || l.address ? `<span class="cell-sub">${E(l.company || l.address)}</span>` : ''}</td>
        <td>${E(l.status || '')}${l.dealId ? ' <span class="tag">Converted</span>' : ''}</td>
        <td class="${l.next && l.next < t ? 'late' : ''}">${l.next ? E(CC.rel(l.next)) : '<span class="muted">Not set</span>'}</td>
        <td>${E(l.source || '')}</td>
        <td class="num">${l.value ? CC.money(l.value) : ''}</td>
        <td class="act-cell"><button type="button" class="icon-btn" data-act="leadMenu" data-id="${E(l.id)}" aria-label="More for ${E(l.name)}">${CC.icon('more')}</button></td>
      </tr>`).join('')}</tbody></table></div>`;
  }

  CC.views.leads = {
    render(root) {
      const pr = CC.state.profile, u = CC.ui.leads, t = CC.ymd();
      const all = CC.list('leads');
      const due = all.filter(l => l.next && l.next <= t).length;
      const chips = [{ v: 'all', l: 'All' }, { v: 'due', l: `Due (${due})` }, { v: 'hot', l: 'Hot' }].concat(pr.leadStatuses.map(s => ({ v: s, l: s })));
      root.innerHTML = `
      <header class="vh"><div><h1>Leads</h1><p class="sub">${CC.plural(all.length, 'lead')}, ${CC.plural(due, 'follow-up')} due today or overdue.</p></div>
        <div class="vh-a"><button type="button" class="btn primary" data-act="newLead">${CC.icon('plus')}Add lead</button></div></header>
      <div class="toolbar">
        <label class="search">${CC.icon('search')}<input id="leadQ" type="search" placeholder="Search leads" value="${E(u.q)}" aria-label="Search leads"></label>
        <div class="chips" role="group" aria-label="Filter leads">${chips.map(c => `<button type="button" class="chip${u.f === c.v ? ' on' : ''}" data-act="leadFilter" data-v="${E(c.v)}" aria-pressed="${u.f === c.v}">${E(c.l)}</button>`).join('')}</div>
      </div>
      <section class="panel flush" id="leadRows">${rows()}</section>`;
      const q = root.querySelector('#leadQ');
      q.addEventListener('input', CC.debounce(() => { u.q = q.value; root.querySelector('#leadRows').innerHTML = rows(); }, 120));
    }
  };

  CC.act.leadFilter = el => { CC.ui.leads.f = el.dataset.v; CC.render(); };
  CC.act.newLead = () => CC.openLead(null);
  CC.act.openLead = el => CC.openLead(el.dataset.id);
  CC.act.leadMenu = el => {
    const l = CC.state.leads[el.dataset.id];
    if (!l) return;
    const T = CC.T();
    CC.menu(el, [
      { label: 'Open', icon: 'leads', run: () => CC.openLead(l.id) },
      { label: `Convert to ${CC.lc(T.deal)}`, icon: 'arrow', run: () => convert(l) },
      { label: 'Build a quote', icon: 'quotes', run: () => CC.newQuote({ lead: l }) },
      { label: 'Add a note', icon: 'notes', run: () => CC.newNote({ linkType: 'lead', linkId: l.id, title: 'Call notes: ' + l.name }) },
      '-',
      { label: 'Delete lead', icon: 'trash', danger: true, run: () => removeLead(l) }
    ]);
  };

  async function removeLead(l) {
    const ok = await CC.confirm({ title: 'Delete this lead?', text: `${l.name} and their follow-up date will be removed. Notes linked to them stay in Notes.` });
    if (!ok) return;
    const prev = CC.del('leads', l.id);
    CC.render();
    CC.toast('Lead deleted', { undo: () => { CC.put('leads', prev); CC.render(); } });
  }

  function convert(l) {
    const T = CC.T(), pr = CC.state.profile;
    const p = pr.comp.products[0];
    const d = { ...(p ? CC.saleDefaults(p) : { value: 0 }), name: l.name, company: l.company || '', leadId: l.id, stage: pr.stages[0], expected: CC.addDays(CC.ymd(), 14), notes: l.notes || '' };
    if (l.value) d.value = CC.n(l.value);
    CC.openDeal(null, d, saved => {
      l.dealId = saved.id; CC.put('leads', l);
      CC.toast(`${l.name} is now a ${CC.lc(T.deal)}`);
    });
  }
  CC.convertLead = convert;

  CC.openLead = (id, prefill = {}) => {
    const pr = CC.state.profile, T = CC.T();
    const l = id ? CC.clone(CC.state.leads[id]) : { name: '', company: '', phone: '', email: '', address: '', source: pr.leadSources[0] || '', status: pr.leadStatuses[0] || '', temp: 'warm', next: CC.addDays(CC.ymd(), 1), value: '', notes: '', ...prefill };
    if (id && !CC.state.leads[id]) return;
    const linked = id ? CC.list('notes').filter(n => n.linkType === 'lead' && n.linkId === id).sort((a, b) => b.updated - a.updated) : [];
    const sources = [...new Set([...(pr.leadSources || []), l.source].filter(Boolean))];
    const statuses = [...new Set([...(pr.leadStatuses || []), l.status].filter(Boolean))];
    const body = `<form class="form" id="leadForm" novalidate>
      <div class="f2">
        ${CC.field('Name', `<input name="name" id="lf-name" value="${E(l.name)}" required autocomplete="off" autofocus>`)}
        ${CC.field('Company <span class="opt">optional</span>', `<input name="company" id="lf-company" value="${E(l.company)}" autocomplete="off">`)}
        ${CC.field('Phone', `<input name="phone" id="lf-phone" type="tel" value="${E(l.phone)}" autocomplete="off">`)}
        ${CC.field('Email', `<input name="email" id="lf-email" type="email" value="${E(l.email)}" autocomplete="off">`)}
      </div>
      ${CC.field('Address', `<input name="address" id="lf-address" value="${E(l.address)}" autocomplete="off">`)}
      <div class="f3">
        ${CC.field('Status', `<select name="status" id="lf-status">${CC.opts(statuses, l.status)}</select>`)}
        ${CC.field('Source', `<select name="source" id="lf-source">${CC.opts(sources, l.source)}</select>`)}
        ${CC.field('Est. value', `<input name="value" id="lf-value" inputmode="decimal" value="${E(l.value)}">`)}
      </div>
      <fieldset class="field"><legend class="lbl">How warm</legend><div class="seg" role="radiogroup">${['hot', 'warm', 'cold'].map(k => `<label><input type="radio" name="temp" value="${k}"${(l.temp || 'warm') === k ? ' checked' : ''}><span><i class="temp t-${k}"></i>${tempLabel[k]}</span></label>`).join('')}</div></fieldset>
      <div class="field"><label class="lbl" for="lf-next">Next follow-up</label><div class="date-row"><input name="next" id="lf-next" type="date" value="${E(l.next || '')}">
        <span class="quick">${[[1, 'Tomorrow'], [3, '3 days'], [7, '1 week']].map(([d, t]) => `<button type="button" class="chip" data-days="${d}">${t}</button>`).join('')}<button type="button" class="chip" data-days="">None</button></span></div></div>
      ${CC.field('Notes', `<textarea name="notes" id="lf-notes" rows="3" placeholder="What they care about, who decides, best time to reach them">${E(l.notes)}</textarea>`)}
      ${(l.phone || l.email) ? `<div class="contact-row">${l.phone ? `<a class="btn sm" href="tel:${E(l.phone.replace(/[^0-9+]/g, ''))}">${CC.icon('phone')}${E(l.phone)}</a>` : ''}${l.email ? `<a class="btn sm" href="mailto:${E(l.email)}">${CC.icon('mail')}${E(l.email)}</a>` : ''}</div>` : ''}
      ${id ? `<div class="linked"><div class="linked-h"><h3>Notes about ${E(l.name)}</h3><button type="button" class="btn sm" data-act="leadNote" data-id="${E(id)}">${CC.icon('plus')}Note</button></div>
        ${linked.length ? `<ul class="mini-list">${linked.map(n => `<li><button type="button" class="cell-link" data-act="openNote" data-id="${E(n.id)}">${E(n.title || 'Untitled')}</button><span class="muted">${E(CC.stamp(n.updated))}</span></li>`).join('')}</ul>` : '<p class="muted">No notes yet.</p>'}</div>` : ''}
    </form>`;
    const actions = [];
    if (id) actions.push({ label: 'Delete', kind: 'ghost danger-t left', onClick: () => { removeLead(CC.state.leads[id]); } });
    if (id) actions.push({ label: 'Quote', kind: 'ghost', onClick: m => { const s = save(m); if (!s) return false; CC.newQuote({ lead: s }); } });
    if (id && !l.dealId) actions.push({ label: `Convert to ${CC.lc(T.deal)}`, kind: '', onClick: m => { const s = save(m); if (!s) return false; setTimeout(() => convert(s)); } });
    actions.push({ label: id ? 'Save' : 'Add lead', kind: 'primary', onClick: m => { const s = save(m); if (!s) return false; CC.toast(id ? 'Lead saved' : 'Lead added'); CC.render(); } });
    function save(m) {
      const f = CC.formData(m.q('#leadForm'));
      if (!f.name) { const i = m.q('#lf-name'); i.setAttribute('aria-invalid', 'true'); i.focus(); CC.toast('Add a name first'); return null; }
      const base = id ? CC.state.leads[id] : {};
      const item = { ...base, ...f, value: f.value ? CC.n(f.value) : '' };
      return CC.put('leads', item);
    }
    CC.modal({
      title: id ? l.name : 'New lead', body, actions, size: 'wide',
      onOpen: m => {
        m.qa('[data-days]').forEach(b => b.onclick = () => { m.q('#lf-next').value = b.dataset.days === '' ? '' : CC.addDays(CC.ymd(), +b.dataset.days); });
        m.q('#leadForm').addEventListener('submit', e => e.preventDefault());
      }
    });
  };
  CC.act.leadNote = el => { const l = CC.state.leads[el.dataset.id]; if (l) CC.newNote({ linkType: 'lead', linkId: l.id, title: 'Call notes: ' + l.name }); };
})();
