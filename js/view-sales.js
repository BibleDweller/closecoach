/* Sales pipeline: board by stage, closed list, the deal sheet with live pay */
(function () {
  const CC = window.CC, E = CC.esc;
  CC.ui.sales = { mode: 'board', off: 0 };

  const stageName = s => s === 'won' ? CC.T().won : s === 'lost' ? 'Lost' : s;

  CC.payExplain = (d, p) => {
    p = p || CC.product(d.productId);
    if (!p) return '';
    const r = CC.n(p.rate), u = p.unit || 'unit';
    let t = '';
    switch (p.pay) {
      case 'flat': t = `Flat ${CC.money(r)}`; break;
      case 'pct': t = `${CC.dec(r, 2)}% of ${CC.money(d.value)}`; break;
      case 'pct_gross': t = `${CC.dec(r, 2)}% of ${CC.money(d.gross)} gross`; break;
      case 'per_unit': t = `${CC.dec(d.qty, 2)} ${u} × ${CC.money(r, { cents: r % 1 !== 0 })}`; break;
      case 'multiple': t = `${CC.dec(r, 2)} × ${CC.money(d.monthly, { cents: true })} a month`; break;
      case 'over_base': t = `${CC.money(d.value)} minus ${CC.int(d.qty)} ${u} at ${CC.money(r, { cents: true })} redline`; break;
    }
    const split = p.split === '' || p.split == null ? 100 : CC.n(p.split);
    if (split !== 100) t += `, you keep ${CC.dec(split, 1)}%`;
    const raw = CC.baseComm({ ...d }, { ...p, min: 0 });
    if (CC.n(p.min) > 0 && raw < CC.n(p.min)) t += `. Minimum ${CC.money(p.min)} applies`;
    return t;
  };

  function card(d) {
    const T = CC.T(), t = CC.ymd();
    const p = CC.product(d.productId);
    const pay = CC.baseComm(d);
    const when = d.stage === 'won' || d.stage === 'lost' ? CC.fmtDate(d.closeDate) : d.expected ? CC.rel(d.expected) : '';
    return `<article class="card" draggable="true" data-id="${E(d.id)}">
      <button type="button" class="card-main" data-act="openDeal" data-id="${E(d.id)}">
        <span class="c-t">${E(d.name)}</span><span class="c-s">${E(d.company || (p ? p.name : ''))}</span></button>
      <div class="c-f"><span class="c-v">${CC.money(d.value, { compact: true })}</span><span class="c-pay" title="What this ${E(CC.lc(T.deal))} pays you at your base rate">${CC.money(pay, { cents: false })}</span></div>
      <div class="c-f2"><span class="c-when ${d.stage !== 'won' && d.stage !== 'lost' && d.expected && d.expected < t ? 'late' : ''}">${E(when)}</span>
        <button type="button" class="icon-btn sm" data-act="dealMenu" data-id="${E(d.id)}" aria-label="Move or change ${E(d.name)}">${CC.icon('more')}</button></div>
    </article>`;
  }

  function board() {
    const pr = CC.state.profile, T = CC.T();
    const per = CC.period(pr.comp.period, 0);
    const deals = CC.list('deals');
    const cols = pr.stages.map(s => ({ key: s, label: s, items: deals.filter(d => d.stage === s) }));
    const known = new Set(pr.stages.concat(['won', 'lost']));
    const orphans = deals.filter(d => !known.has(d.stage));
    if (orphans.length) cols[0].items = cols[0].items.concat(orphans);
    cols.push({ key: 'won', label: `${T.won} this ${CC.periodWord(per.kind)}`, items: deals.filter(d => d.stage === 'won' && d.closeDate >= per.start && d.closeDate <= per.end), cls: 'won' });
    cols.push({ key: 'lost', label: `Lost this ${CC.periodWord(per.kind)}`, items: deals.filter(d => d.stage === 'lost' && d.closeDate >= per.start && d.closeDate <= per.end), cls: 'lost' });
    return `<div class="board" id="board">${cols.map(c => {
      c.items.sort((a, b) => (c.key === 'won' || c.key === 'lost') ? (b.closeDate || '').localeCompare(a.closeDate || '') : (a.expected || '9').localeCompare(b.expected || '9'));
      const tot = c.items.reduce((s, d) => s + CC.n(d.value), 0);
      return `<section class="col ${c.cls || ''}" data-stage="${E(c.key)}" aria-label="${E(c.label)}">
        <header class="col-h"><h2>${E(c.label)}</h2><span class="col-n">${c.items.length}</span><span class="col-v">${CC.money(tot, { compact: true })}</span></header>
        <div class="col-b">${c.items.slice(0, 30).map(card).join('') || '<p class="col-empty">Drop here</p>'}${c.items.length > 30 ? `<button type="button" class="more-link" data-act="salesMode" data-v="closed">${c.items.length - 30} more in Closed</button>` : ''}</div>
      </section>`;
    }).join('')}</div>`;
  }

  function closed() {
    const pr = CC.state.profile, T = CC.T(), u = CC.ui.sales;
    const per = CC.period(pr.comp.period, u.off);
    const res = CC.compute(per);
    const lost = CC.list('deals').filter(d => d.stage === 'lost' && d.closeDate >= per.start && d.closeDate <= per.end);
    const winRate = res.count + lost.length ? res.count / (res.count + lost.length) * 100 : null;
    const rows = res.lines.slice().reverse().map(l => {
      const p = CC.product(l.d.productId);
      return `<tr><td>${E(CC.fmtDate(l.d.closeDate))}</td><td><button type="button" class="cell-link" data-act="openDeal" data-id="${E(l.d.id)}">${E(l.d.name)}</button></td><td>${E(p ? p.name : '')}</td><td class="num">${CC.money(l.d.value)}</td><td class="num">${l.mult > 1.001 ? `<span class="mult">${CC.dec(l.mult, 2)}×</span>` : ''}${CC.money(l.comm + l.spiff)}</td></tr>`;
    }).join('');
    return `<div class="period-nav"><button type="button" class="icon-btn" data-act="salesPer" data-d="-1" aria-label="Previous ${CC.periodWord(per.kind)}">${CC.icon('left')}</button><h2>${E(per.label)}</h2><button type="button" class="icon-btn" data-act="salesPer" data-d="1" aria-label="Next ${CC.periodWord(per.kind)}" ${u.off >= 0 ? 'disabled' : ''}>${CC.icon('right')}</button>
      <span class="pn-stats"><span>${CC.plural(res.count, CC.lc(T.deal))} ${E(CC.lc(T.won))}</span><span>${CC.plural(lost.length, 'lost', 'lost')}</span>${winRate != null ? `<span>Win rate ${CC.pct(winRate)}</span>` : ''}</span></div>
      <section class="panel flush">${res.count ? `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Date</th><th>${E(T.customer)}</th><th>Product</th><th class="num">Value</th><th class="num">Paid you</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="3">Total</td><td class="num">${CC.money(res.lines.reduce((s, l) => s + CC.n(l.d.value), 0))}</td><td class="num">${CC.money(res.commission + res.spiffs)}</td></tr></tfoot></table></div>`
        : `<div class="empty"><p>Nothing ${E(CC.lc(T.won))} in ${E(per.label)}.</p></div>`}</section>
      ${lost.length ? `<section class="panel"><header class="ph"><h2>Lost in ${E(per.label)}</h2></header><ul class="rows">${lost.map(d => `<li><button type="button" class="row-main" data-act="openDeal" data-id="${E(d.id)}"><span class="r-t">${E(d.name)}</span><span class="r-s">${E(d.lostReason || 'No reason noted')}</span></button><span class="r-pay muted">${CC.money(d.value)}</span></li>`).join('')}</ul></section>` : ''}`;
  }

  /* Sales is one place with four tabs: log sales, leads, quotes and the deal pipeline. */
  const HUB = [['tally', 'Log sales'], ['leads', 'Leads'], ['quotes', 'Quotes'], ['deals', 'Pipeline']];
  CC.views.sales = {
    render(root) {
      const hub = CC.ui.salesHub || 'tally';
      root.innerHTML = `<nav class="hub" role="tablist" aria-label="Sales tools">${HUB.map(([v, l]) => `<button type="button" role="tab" aria-selected="${hub === v}" class="${hub === v ? 'on' : ''}" data-act="salesHub" data-v="${v}">${E(l)}</button>`).join('')}</nav><div id="hubBody"></div>`;
      const body = root.querySelector('#hubBody');
      if (hub === 'tally') return tallyPage(body);
      if (hub === 'leads') return CC.views.leads.render(body);
      if (hub === 'quotes') return CC.views.quotes.render(body);
      return dealsPage(body);
    }
  };

  CC.act.salesHub = el => { CC.ui.salesHub = el.dataset.v; CC.render(); };
  CC.act.goTally = () => { CC.ui.salesHub = 'tally'; if (location.hash !== '#sales') location.hash = 'sales'; else CC.render(); };

  function tallyPage(body) {
    const pr = CC.state.profile;
    body.innerHTML = `${pr.tally ? CC.tallyPanel(CC.dailyPlan()) : `<p class="hint">Turn on the quick tally in Your plan to log each sale with one tap.</p>`}`;
  }

  function dealsPage(root) {
    const T = CC.T(), u = CC.ui.sales;
    const open = CC.openDeals();
    const openVal = open.reduce((s, d) => s + CC.n(d.value), 0);
    const openPay = open.reduce((s, d) => s + CC.baseComm(d), 0);
    root.innerHTML = `
    <header class="vh"><div><h1>Pipeline</h1><p class="sub">${CC.plural(open.length, 'open ' + CC.lc(T.deal))} worth ${CC.money(openVal)}, about ${CC.money(openPay)} to you if they all close.</p></div>
      <div class="vh-a"><div class="seg sm" role="tablist"><button type="button" role="tab" aria-selected="${u.mode === 'board'}" class="${u.mode === 'board' ? 'on' : ''}" data-act="salesMode" data-v="board">Pipeline</button><button type="button" role="tab" aria-selected="${u.mode === 'closed'}" class="${u.mode === 'closed' ? 'on' : ''}" data-act="salesMode" data-v="closed">Closed</button></div>
      <button type="button" class="btn primary" data-act="newDeal">${CC.icon('plus')}New ${E(CC.lc(T.deal))}</button></div></header>
    ${u.mode === 'board' ? board() : closed()}`;
    if (u.mode === 'board') { bindDnD(root); edgeFade(root.querySelector('#board')); }
  }

  /* Fade the board's edge while more columns sit off screen */
  function edgeFade(b) {
    if (!b) return;
    const upd = () => {
      b.classList.toggle('more-r', b.scrollLeft + b.clientWidth < b.scrollWidth - 4);
      b.classList.toggle('more-l', b.scrollLeft > 4);
    };
    b.addEventListener('scroll', upd, { passive: true });
    CC.observe(b, upd);
    upd();
  }

  function bindDnD(root) {
    const b = root.querySelector('#board');
    let dragId = null;
    b.addEventListener('dragstart', e => { const c = e.target.closest('.card'); if (!c) return; dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragId); } catch (_) { } });
    b.addEventListener('dragend', e => { const c = e.target.closest('.card'); if (c) c.classList.remove('dragging'); b.querySelectorAll('.col.over').forEach(x => x.classList.remove('over')); });
    b.addEventListener('dragover', e => { const col = e.target.closest('.col'); if (!col || !dragId) return; e.preventDefault(); b.querySelectorAll('.col.over').forEach(x => x !== col && x.classList.remove('over')); col.classList.add('over'); });
    b.addEventListener('drop', e => { const col = e.target.closest('.col'); if (!col || !dragId) return; e.preventDefault(); moveDeal(dragId, col.dataset.stage); dragId = null; });
  }

  function moveDeal(id, stage) {
    const d = CC.state.deals[id];
    if (!d || d.stage === stage) return;
    const T = CC.T(), prevStage = d.stage, prevClose = d.closeDate;
    d.stage = stage;
    if (stage === 'won' || stage === 'lost') { if (!d.closeDate || prevStage !== stage) d.closeDate = CC.ymd(); }
    CC.put('deals', d);
    CC.render();
    const undo = () => { d.stage = prevStage; d.closeDate = prevClose; CC.put('deals', d); CC.render(); };
    if (stage === 'won') {
      const res = CC.compute(CC.period(CC.state.profile.comp.period, 0));
      const line = res.lines.find(l => l.d.id === id);
      CC.toast(`${T.won}. ${d.name} pays you ${CC.money(line ? line.comm + line.spiff : CC.baseComm(d))}${line && line.mult > 1.001 ? ' at ' + CC.dec(line.mult, 2) + '×' : ''}.`, { undo });
    } else CC.toast(`Moved to ${stageName(stage)}`, { undo });
  }
  CC.moveDeal = moveDeal;

  CC.act.salesMode = el => { CC.ui.sales.mode = el.dataset.v; CC.render(); };
  CC.act.salesPer = el => { CC.ui.sales.off = Math.min(0, CC.ui.sales.off + +el.dataset.d); CC.render(); };
  CC.act.openDeal = el => CC.openDeal(el.dataset.id);
  CC.act.newDeal = () => {
    const pr = CC.state.profile, p = pr.comp.products[0];
    CC.openDeal(null, { ...(p ? CC.saleDefaults(p) : {}), stage: pr.stages[0], expected: CC.addDays(CC.ymd(), 14) });
  };
  CC.act.logSale = () => {
    const pr = CC.state.profile, p = pr.comp.products[0];
    CC.openDeal(null, { ...(p ? CC.saleDefaults(p) : {}), stage: 'won', closeDate: CC.ymd() });
  };
  CC.act.dealMenu = el => {
    const d = CC.state.deals[el.dataset.id];
    if (!d) return;
    const pr = CC.state.profile, T = CC.T();
    const items = [{ label: 'Open', icon: 'sales', run: () => CC.openDeal(d.id) }, '-'];
    pr.stages.filter(s => s !== d.stage).forEach(s => items.push({ label: 'Move to ' + s, run: () => moveDeal(d.id, s) }));
    if (d.stage !== 'won') items.push({ label: 'Mark as ' + CC.lc(T.won), icon: 'check', run: () => moveDeal(d.id, 'won') });
    if (d.stage !== 'lost') items.push({ label: 'Mark as lost', icon: 'x', run: () => moveDeal(d.id, 'lost') });
    items.push('-', { label: 'Delete', icon: 'trash', danger: true, run: () => removeDeal(d) });
    CC.menu(el, items);
  };

  async function removeDeal(d) {
    const ok = await CC.confirm({ title: `Delete this ${CC.lc(CC.T().deal)}?`, text: `${d.name}, ${CC.money(d.value)}. If it was ${CC.lc(CC.T().won)}, your comp statement changes too.` });
    if (!ok) return;
    const prev = CC.del('deals', d.id);
    CC.render();
    CC.toast('Deleted', { undo: () => { CC.put('deals', prev); CC.render(); } });
  }

  CC.openDeal = (id, prefill = {}, onSaved) => {
    const pr = CC.state.profile, T = CC.T();
    if (id && !CC.state.deals[id]) return;
    const d = id ? CC.clone(CC.state.deals[id]) : { name: '', company: '', productId: (pr.comp.products[0] || {}).id, stage: pr.stages[0], value: 0, qty: 1, monthly: 0, gross: 0, spiff: '', notes: '', ...prefill };
    const stages = pr.stages.map(s => ({ v: s, l: s })).concat([{ v: 'won', l: T.won }, { v: 'lost', l: 'Lost' }]);
    if (!stages.some(s => s.v === d.stage)) stages.unshift({ v: d.stage, l: d.stage });
    const leads = CC.list('leads').sort((a, b) => a.name.localeCompare(b.name));
    const body = `<form class="form" id="dealForm" novalidate>
      <div class="f2">
        ${CC.field(E(T.customer), `<input name="name" id="df-name" value="${E(d.name)}" autocomplete="off" required autofocus>`)}
        ${CC.field('Company <span class="opt">optional</span>', `<input name="company" id="df-company" value="${E(d.company || '')}" autocomplete="off">`)}
      </div>
      <div class="f2">
        ${CC.field('Product', `<select name="productId" id="df-product">${CC.opts(pr.comp.products.map(p => ({ v: p.id, l: p.name })), d.productId)}</select>`)}
        ${CC.field('Stage', `<select name="stage" id="df-stage">${CC.opts(stages, d.stage)}</select>`)}
      </div>
      <div class="f3 nums">
        ${CC.field('Contract value', `<input name="value" id="df-value" inputmode="decimal" value="${E(d.value)}">`)}
        ${CC.field(`Size <span class="opt" id="df-unit"></span>`, `<input name="qty" id="df-qty" inputmode="decimal" value="${E(d.qty)}">`, 'f-qty')}
        ${CC.field('Monthly amount', `<input name="monthly" id="df-monthly" inputmode="decimal" value="${E(d.monthly)}">`, 'f-monthly')}
        ${CC.field('Gross profit', `<input name="gross" id="df-gross" inputmode="decimal" value="${E(d.gross)}">`, 'f-gross')}
        ${CC.field('Spiff <span class="opt">optional</span>', `<input name="spiff" id="df-spiff" inputmode="decimal" value="${E(d.spiff || '')}">`)}
      </div>
      <button type="button" class="link-btn" id="df-defaults">Fill typical numbers for this product</button>
      <div class="f2">
        ${CC.field('Expected close', `<input name="expected" id="df-expected" type="date" value="${E(d.expected || '')}">`, 'f-open')}
        ${CC.field('Close date', `<input name="closeDate" id="df-close" type="date" value="${E(d.closeDate || '')}">`, 'f-closed')}
        ${CC.field('Why it was lost', `<input name="lostReason" id="df-lost" value="${E(d.lostReason || '')}" placeholder="Price, timing, went with a competitor">`, 'f-lost')}
        ${CC.field('Lead <span class="opt">optional</span>', `<select name="leadId" id="df-lead"><option value="">None</option>${CC.opts(leads.map(l => ({ v: l.id, l: l.name })), d.leadId)}</select>`)}
      </div>
      ${CC.field('Notes', `<textarea name="notes" id="df-notes" rows="2">${E(d.notes || '')}</textarea>`)}
      <div class="paybox" aria-live="polite"><span class="ro-l">This pays you</span><span class="ro-v" id="df-pay"></span><span class="pay-why" id="df-why"></span></div>
    </form>`;
    const actions = [];
    if (id) actions.push({ label: 'Delete', kind: 'ghost danger-t left', onClick: () => { removeDeal(CC.state.deals[id]); } });
    if (id) actions.push({ label: 'Quote', kind: 'ghost', onClick: m => { const s = save(m); if (!s) return false; CC.newQuote({ deal: s }); } });
    actions.push({ label: id ? 'Save' : (d.stage === 'won' ? 'Log ' + CC.lc(T.deal) : 'Add ' + CC.lc(T.deal)), kind: 'primary', onClick: m => { const s = save(m); if (!s) return false; } });
    function read(m) {
      const f = CC.formData(m.q('#dealForm'));
      return { ...f, value: CC.n(f.value), qty: CC.n(f.qty) || 1, monthly: CC.n(f.monthly), gross: CC.n(f.gross), spiff: f.spiff === '' ? '' : CC.n(f.spiff) };
    }
    function save(m) {
      const f = read(m);
      if (!f.name) { const i = m.q('#df-name'); i.setAttribute('aria-invalid', 'true'); i.focus(); CC.toast(`Add the ${CC.lc(T.customer)}'s name first`); return null; }
      if ((f.stage === 'won' || f.stage === 'lost') && !f.closeDate) f.closeDate = CC.ymd();
      const base = id ? CC.state.deals[id] : {};
      const item = CC.put('deals', { ...base, ...f });
      if (onSaved) onSaved(item);
      if (!id && item.stage === 'won') {
        const res = CC.compute(CC.period(pr.comp.period, 0));
        const line = res.lines.find(l => l.d.id === item.id);
        CC.toast(`Logged. ${item.name} pays you ${CC.money(line ? line.comm + line.spiff : CC.baseComm(item))}.`);
      } else CC.toast(id ? 'Saved' : `${T.deal} added`);
      CC.render();
      return item;
    }
    CC.modal({
      title: id ? d.name : (d.stage === 'won' ? `Log a ${CC.lc(T.deal)}` : `New ${CC.lc(T.deal)}`), body, actions, size: 'wide',
      onOpen: m => {
        const form = m.q('#dealForm');
        form.addEventListener('submit', e => e.preventDefault());
        const sync = () => {
          const f = read(m);
          const p = CC.product(f.productId);
          const show = (cls, on) => m.qa('.' + cls).forEach(x => (x.hidden = !on));
          show('f-qty', p && (p.pay === 'per_unit' || p.pay === 'over_base' || pr.comp.basis === 'qty'));
          show('f-monthly', p && (p.pay === 'multiple' || p.recurring));
          show('f-gross', p && p.pay === 'pct_gross');
          show('f-open', f.stage !== 'won' && f.stage !== 'lost');
          show('f-closed', f.stage === 'won' || f.stage === 'lost');
          show('f-lost', f.stage === 'lost');
          m.q('#df-unit').textContent = p && p.unit ? `in ${p.unit}` : '';
          const pay = CC.baseComm(f, p) + CC.n(f.spiff);
          m.q('#df-pay').textContent = CC.money(pay);
          m.q('#df-why').textContent = p ? CC.payExplain(f, p) + (CC.n(f.spiff) ? `, plus ${CC.money(f.spiff)} spiff` : '') : 'Add a product in Your plan to see pay.';
        };
        form.addEventListener('input', sync);
        form.addEventListener('change', e => {
          if (e.target.name === 'stage' && (e.target.value === 'won' || e.target.value === 'lost') && !m.q('#df-close').value) m.q('#df-close').value = CC.ymd();
          sync();
        });
        m.q('#df-defaults').onclick = () => {
          const p = CC.product(m.q('#df-product').value);
          if (!p) return;
          const s = CC.saleDefaults(p);
          m.q('#df-value').value = Math.round(s.value * 100) / 100; m.q('#df-qty').value = s.qty; m.q('#df-monthly').value = Math.round(s.monthly * 100) / 100; m.q('#df-gross').value = Math.round(s.gross);
          sync();
        };
        sync();
      }
    });
  };
})();
