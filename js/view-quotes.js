/* Quotes: list, builder with a live printed preview, copy as text, convert to a deal */
(function () {
  const CC = window.CC, E = CC.esc;
  CC.ui.quotes = { id: null };
  const STATUS = [{ v: 'draft', l: 'Draft' }, { v: 'sent', l: 'Sent' }, { v: 'accepted', l: 'Accepted' }, { v: 'declined', l: 'Declined' }];
  const statusL = v => (STATUS.find(s => s.v === v) || STATUS[0]).l;

  CC.quoteTotals = q => {
    let one = 0, mo = 0;
    (q.items || []).forEach(it => { const a = CC.n(it.qty) * CC.n(it.price); if (it.recurring) mo += a; else one += a; });
    const pct = q.discountType === 'pct' ? CC.n(q.discount) / 100 : 0;
    const disc = q.discountType === 'pct' ? one * pct : Math.min(one, CC.n(q.discount));
    const moDisc = mo * pct;
    const tax = CC.n(q.tax) / 100;
    const oneNet = one - disc, moNet = mo - moDisc;
    const total = oneNet * (1 + tax), monthly = moNet * (1 + tax);
    return { one, mo, disc, moDisc, taxOne: oneNet * tax, taxMo: moNet * tax, total, monthly, firstYear: total + monthly * 12 };
  };

  CC.newQuote = ({ lead, deal } = {}) => {
    const pr = CC.state.profile;
    let items;
    if (deal) {
      const p = CC.product(deal.productId);
      if (p) {
        const unitPrice = p.recurring ? (CC.n(deal.monthly) / (CC.n(deal.qty) || 1)) : (CC.n(deal.value) / (CC.n(deal.qty) || 1));
        items = [{ desc: p.name, qty: CC.n(deal.qty) || 1, unit: p.unit || '', price: Math.round(unitPrice * 100) / 100 || CC.n(p.price), recurring: !!p.recurring, productId: p.id }];
      }
    }
    if (!items) {
      const p = pr.comp.products[0];
      items = p ? [{ desc: p.name, qty: CC.n(p.qty) || 1, unit: p.unit || '', price: CC.n(p.price), recurring: !!p.recurring, productId: p.id }] : [{ desc: '', qty: 1, unit: '', price: 0, recurring: false }];
    }
    const src = lead || deal || {};
    const ld = deal && deal.leadId ? CC.state.leads[deal.leadId] : null;
    const q = {
      id: CC.uid('q'), number: 'Q-' + (pr.quoteSeq || 1001), customer: src.name || '', company: src.company || '', email: src.email || (ld && ld.email) || '', phone: src.phone || (ld && ld.phone) || '', address: src.address || (ld && ld.address) || '',
      leadId: lead ? lead.id : (deal && deal.leadId) || '', dealId: deal ? deal.id : '', items, discount: 0, discountType: 'amt', tax: 0,
      valid: CC.addDays(CC.ymd(), (pr.quote && pr.quote.valid) || 14), terms: (pr.quote && pr.quote.terms) || '', status: 'draft', date: CC.ymd()
    };
    pr.quoteSeq = (pr.quoteSeq || 1001) + 1;
    CC.saveProfile();
    CC.put('quotes', q);
    CC.ui.quotes.id = q.id;
    if (CC.closeModals) CC.closeModals();
    if (location.hash !== '#quotes') location.hash = 'quotes'; else CC.render();
  };

  function list(root) {
    const qs = CC.list('quotes').sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created);
    const T = CC.T();
    const sent = qs.filter(q => q.status === 'sent');
    const acc = qs.filter(q => q.status === 'accepted').length, dec = qs.filter(q => q.status === 'declined').length;
    const anyMo = qs.some(q => CC.quoteTotals(q).monthly > 0);
    root.innerHTML = `
      <header class="vh"><div><h1>Quotes</h1><p class="sub">${CC.plural(qs.length, 'quote')}, ${sent.length} waiting on an answer${acc + dec ? `, ${CC.pct(acc / (acc + dec) * 100)} accepted` : ''}.</p></div>
      <div class="vh-a"><button type="button" class="btn primary" data-act="newQuote">${CC.icon('plus')}New quote</button></div></header>
      <section class="panel flush">${qs.length ? `<div class="tbl-wrap"><table class="tbl stack tf"><thead><tr><th>Number</th><th>${E(T.customer)}</th><th>Date</th><th>Status</th><th class="num">Due at signing</th>${anyMo ? '<th class="num">Monthly</th>' : ''}</tr></thead><tbody>
        ${qs.map(q => { const t = CC.quoteTotals(q); return `<tr><td><button type="button" class="cell-link" data-act="openQuote" data-id="${E(q.id)}">${E(q.number)}</button></td><td>${E(q.customer || 'No name yet')}${q.company ? `<span class="cell-sub">${E(q.company)}</span>` : ''}</td><td>${E(CC.fmtDate(q.date))}</td><td><span class="status s-${E(q.status)}">${statusL(q.status)}</span></td><td class="num">${CC.money(t.total)}</td>${anyMo ? `<td class="num">${t.monthly ? CC.money(t.monthly, { cents: true }) : ''}</td>` : ''}</tr>`; }).join('')}
      </tbody></table></div>` : `<div class="empty"><p>No quotes yet. Build one from a lead, a ${E(CC.lc(T.deal))}, or from scratch. Your products and prices fill in for you.</p><button type="button" class="btn primary" data-act="newQuote">${CC.icon('plus')}Build a quote</button></div>`}</section>`;
  }

  function paper(q) {
    const pr = CC.state.profile, t = CC.quoteTotals(q);
    const from = pr.company || pr.name || 'Your company';
    const rows = (q.items || []).filter(it => it.desc || CC.n(it.price)).map(it => {
      const a = CC.n(it.qty) * CC.n(it.price);
      return `<tr><td>${E(it.desc || 'Item')}${it.recurring ? ' <span class="pp-mo">monthly</span>' : ''}</td><td class="num">${CC.dec(it.qty, 2)}${it.unit ? ' ' + E(it.unit) : ''}</td><td class="num">${CC.money(it.price, { cents: CC.n(it.price) % 1 !== 0 })}</td><td class="num">${CC.money(a, { cents: a % 1 !== 0 })}${it.recurring ? '/mo' : ''}</td></tr>`;
    }).join('');
    return `<div class="pp-head"><div><div class="pp-co">${E(from)}</div>${pr.company && pr.name ? `<div class="pp-rep">${E(pr.name)}</div>` : ''}</div>
      <div class="pp-doc"><div class="pp-title">${E((pr.quote && pr.quote.title) || 'Quote')}</div><dl><dt>No.</dt><dd>${E(q.number)}</dd><dt>Date</dt><dd>${E(CC.fmtDate(q.date, { month: 'short', day: 'numeric', year: 'numeric' }))}</dd><dt>Valid until</dt><dd>${E(CC.fmtDate(q.valid, { month: 'short', day: 'numeric', year: 'numeric' }))}</dd></dl></div></div>
      <div class="pp-to"><div class="pp-l">Prepared for</div><div class="pp-name">${E(q.customer || 'Customer name')}</div>${[q.company, q.address, q.email, q.phone].filter(Boolean).map(x => `<div>${E(x)}</div>`).join('')}</div>
      <table class="pp-items"><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="muted">Add a line item</td></tr>'}</tbody></table>
      <div class="pp-tot">
        ${t.one ? `<div><span>Subtotal</span><span>${CC.money(t.one)}</span></div>` : ''}
        ${t.disc ? `<div><span>Discount${q.discountType === 'pct' ? ' ' + CC.dec(q.discount, 2) + '%' : ''}</span><span>−${CC.money(t.disc)}</span></div>` : ''}
        ${t.taxOne ? `<div><span>Tax ${CC.dec(q.tax, 3)}%</span><span>${CC.money(t.taxOne)}</span></div>` : ''}
        ${t.one ? `<div class="pp-grand"><span>Total due</span><span>${CC.money(t.total)}</span></div>` : ''}
        ${t.mo ? `<div class="${t.one ? '' : 'pp-grand'}"><span>Monthly${t.moDisc ? ' after discount' : ''}</span><span>${CC.money(t.monthly, { cents: true })}/mo</span></div>` : ''}
        ${t.mo && t.one ? `<div class="pp-fy"><span>First-year value</span><span>${CC.money(t.firstYear)}</span></div>` : ''}
        ${t.mo && !t.one ? `<div class="pp-fy"><span>Annual value</span><span>${CC.money(t.firstYear)}</span></div>` : ''}
      </div>
      ${q.terms ? `<div class="pp-terms">${E(q.terms)}</div>` : ''}
      <div class="pp-sign"><div><span></span>Accepted by</div><div><span></span>Date</div></div>`;
  }

  CC.quoteText = q => {
    const pr = CC.state.profile, t = CC.quoteTotals(q);
    const L = [];
    L.push(`${(pr.quote && pr.quote.title) || 'Quote'} ${q.number}`);
    L.push(`From: ${[pr.name, pr.company].filter(Boolean).join(', ') || 'Your company'}`);
    L.push(`For: ${[q.customer, q.company].filter(Boolean).join(', ')}`);
    L.push(`Date: ${CC.fmtDate(q.date, { month: 'short', day: 'numeric', year: 'numeric' })}, valid until ${CC.fmtDate(q.valid, { month: 'short', day: 'numeric', year: 'numeric' })}`);
    L.push('');
    (q.items || []).filter(it => it.desc || CC.n(it.price)).forEach(it => {
      const a = CC.n(it.qty) * CC.n(it.price);
      L.push(`- ${it.desc}: ${CC.dec(it.qty, 2)}${it.unit ? ' ' + it.unit : ''} x ${CC.money(it.price, { cents: true })} = ${CC.money(a, { cents: true })}${it.recurring ? ' per month' : ''}`);
    });
    L.push('');
    if (t.disc) L.push(`Discount: -${CC.money(t.disc, { cents: true })}`);
    if (t.taxOne) L.push(`Tax: ${CC.money(t.taxOne, { cents: true })}`);
    if (t.one) L.push(`Total due: ${CC.money(t.total, { cents: true })}`);
    if (t.mo) L.push(`Monthly: ${CC.money(t.monthly, { cents: true })}`);
    if (q.terms) { L.push(''); L.push(q.terms); }
    return L.join('\n');
  };

  function itemRow(it, i) {
    return `<div class="qi" data-i="${i}">
      <input class="qi-d" data-f="desc" value="${E(it.desc)}" placeholder="Description" aria-label="Description, line ${i + 1}">
      <input class="qi-q" data-f="qty" inputmode="decimal" value="${E(it.qty)}" aria-label="Quantity, line ${i + 1}">
      <input class="qi-p" data-f="price" inputmode="decimal" value="${E(it.price)}" aria-label="Unit price, line ${i + 1}">
      <label class="qi-m" title="Billed monthly"><input type="checkbox" data-f="recurring"${it.recurring ? ' checked' : ''}><span>Monthly</span></label>
      <button type="button" class="icon-btn sm" data-rm="${i}" aria-label="Remove line ${i + 1}">${CC.icon('x')}</button>
    </div>`;
  }

  function editor(root, q) {
    const pr = CC.state.profile, T = CC.T();
    const leads = CC.list('leads').sort((a, b) => a.name.localeCompare(b.name));
    root.innerHTML = `
      <header class="vh"><div><button type="button" class="back" data-act="quotesBack">${CC.icon('left')}All quotes</button><h1>${E(q.number)}</h1><p class="sub" id="qSaved">${E((pr.quote && pr.quote.title) || 'Quote')} for ${E(q.customer || 'a new ' + CC.lc(T.customer))}</p></div>
        <div class="vh-a"><select id="qStatus" class="sel-pill" aria-label="Quote status">${CC.opts(STATUS, q.status)}</select>
        <button type="button" class="btn" data-act="quoteCopy">${CC.icon('copy')}Copy as text</button>
        ${CC.framed ? '' : `<button type="button" class="btn" data-act="quotePrint">${CC.icon('print')}Print</button>`}
        <button type="button" class="btn primary" data-act="quoteToDeal">${q.dealId && CC.state.deals[q.dealId] ? 'Open ' + E(CC.lc(T.deal)) : 'Make it a ' + E(CC.lc(T.deal))}</button>
        <button type="button" class="icon-btn" data-act="quoteMenu" aria-label="More">${CC.icon('more')}</button></div></header>
      <div class="q-edit">
        <form class="panel form q-form" id="qForm" novalidate>
          <h2>${E(T.customer)}</h2>
          ${leads.length ? CC.field('Fill from a lead', `<select id="qLead"><option value="">Choose a lead</option>${CC.opts(leads.map(l => ({ v: l.id, l: l.name })), '')}</select>`) : ''}
          <div class="f2">
            ${CC.field('Name', `<input name="customer" id="q-customer" value="${E(q.customer)}" autocomplete="off">`)}
            ${CC.field('Company <span class="opt">optional</span>', `<input name="company" id="q-company" value="${E(q.company)}" autocomplete="off">`)}
            ${CC.field('Email', `<input name="email" id="q-email" type="email" value="${E(q.email)}" autocomplete="off">`)}
            ${CC.field('Phone', `<input name="phone" id="q-phone" type="tel" value="${E(q.phone)}" autocomplete="off">`)}
          </div>
          ${CC.field('Address', `<input name="address" id="q-address" value="${E(q.address)}" autocomplete="off">`)}
          <h2>Line items</h2>
          <div class="qi-head" aria-hidden="true"><span>Description</span><span>Qty</span><span>Unit price</span><span></span><span></span></div>
          <div id="qItems">${q.items.map(itemRow).join('')}</div>
          <div class="qi-add"><button type="button" class="btn sm" id="qAddLine">${CC.icon('plus')}Blank line</button>
            <select id="qAddProd" class="sel-pill" aria-label="Add a product"><option value="">Add a product</option>${CC.opts(pr.comp.products.map(p => ({ v: p.id, l: p.name })), '')}</select></div>
          <div class="f3">
            ${CC.field('Discount', `<span class="in-group"><input name="discount" id="q-discount" inputmode="decimal" value="${E(q.discount || '')}"><select name="discountType" id="q-dtype" aria-label="Discount type">${CC.opts([{ v: 'amt', l: '$' }, { v: 'pct', l: '%' }], q.discountType)}</select></span>`)}
            ${CC.field('Tax %', `<input name="tax" id="q-tax" inputmode="decimal" value="${E(q.tax || '')}">`)}
            ${CC.field('Valid until', `<input name="valid" id="q-valid" type="date" value="${E(q.valid)}">`)}
          </div>
          ${CC.field('Terms', `<textarea name="terms" id="q-terms" rows="3">${E(q.terms)}</textarea>`)}
        </form>
        <div class="q-paper"><div class="paper" id="paper">${paper(q)}</div></div>
      </div>`;
    const form = root.querySelector('#qForm');
    const saveSoon = () => { CC.put('quotes', q, { delay: 600 }); root.querySelector('#paper').innerHTML = paper(q); };
    const readTop = () => { const f = CC.formData(form); ['customer', 'company', 'email', 'phone', 'address', 'terms', 'valid', 'discountType'].forEach(k => (q[k] = f[k] || '')); q.discount = CC.n(f.discount); q.tax = CC.n(f.tax); };
    const readItems = () => {
      root.querySelectorAll('.qi').forEach(r => {
        const it = q.items[+r.dataset.i];
        if (!it) return;
        it.desc = r.querySelector('[data-f=desc]').value; it.qty = CC.n(r.querySelector('[data-f=qty]').value); it.price = CC.n(r.querySelector('[data-f=price]').value); it.recurring = r.querySelector('[data-f=recurring]').checked;
      });
    };
    const redrawItems = () => { root.querySelector('#qItems').innerHTML = q.items.map(itemRow).join(''); };
    form.addEventListener('input', () => { readTop(); readItems(); saveSoon(); });
    form.addEventListener('change', () => { readTop(); readItems(); saveSoon(); });
    form.addEventListener('submit', e => e.preventDefault());
    root.querySelector('#qItems').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; q.items.splice(+b.dataset.rm, 1); redrawItems(); saveSoon(); });
    root.querySelector('#qAddLine').onclick = () => { q.items.push({ desc: '', qty: 1, unit: '', price: 0, recurring: false }); redrawItems(); saveSoon(); const last = root.querySelector('.qi:last-child .qi-d'); if (last) last.focus(); };
    root.querySelector('#qAddProd').onchange = e => {
      const p = CC.product(e.target.value); e.target.value = '';
      if (!p) return;
      q.items.push({ desc: p.name, qty: CC.n(p.qty) || 1, unit: p.unit || '', price: CC.n(p.price), recurring: !!p.recurring, productId: p.id });
      redrawItems(); saveSoon();
    };
    const ql = root.querySelector('#qLead');
    if (ql) ql.onchange = () => {
      const l = CC.state.leads[ql.value]; if (!l) return;
      Object.assign(q, { customer: l.name, company: l.company || '', email: l.email || '', phone: l.phone || '', address: l.address || '', leadId: l.id });
      ['customer', 'company', 'email', 'phone', 'address'].forEach(k => (root.querySelector('#q-' + k).value = q[k]));
      saveSoon();
    };
    root.querySelector('#qStatus').onchange = e => { q.status = e.target.value; CC.put('quotes', q); CC.toast('Marked ' + statusL(q.status).toLowerCase()); };
  }

  CC.views.quotes = {
    render(root) {
      const id = CC.ui.quotes.id;
      const q = id && CC.state.quotes[id];
      if (q) { if (!Array.isArray(q.items)) q.items = []; editor(root, q); } else { CC.ui.quotes.id = null; list(root); }
    }
  };

  const cur = () => CC.state.quotes[CC.ui.quotes.id];
  CC.act.newQuote = () => CC.newQuote({});
  CC.act.openQuote = el => { CC.ui.quotes.id = el.dataset.id; CC.render(); window.scrollTo(0, 0); };
  CC.act.quotesBack = () => { CC.ui.quotes.id = null; CC.render(); };
  CC.act.quoteCopy = () => { const q = cur(); if (q) CC.copy(CC.quoteText(q), 'Quote copied. Paste it into a text or email.'); };
  CC.act.quotePrint = () => { try { window.print(); } catch (e) { CC.toast('Printing is not available here. Use Copy as text.'); } };
  CC.act.quoteMenu = el => {
    const q = cur(); if (!q) return;
    CC.menu(el, [
      { label: 'Duplicate', icon: 'copy', run: () => { const pr = CC.state.profile; const c = CC.clone(q); c.id = CC.uid('q'); c.number = 'Q-' + (pr.quoteSeq || 1001); pr.quoteSeq = (pr.quoteSeq || 1001) + 1; CC.saveProfile(); c.status = 'draft'; c.date = CC.ymd(); c.dealId = ''; delete c.created; CC.put('quotes', c); CC.ui.quotes.id = c.id; CC.render(); CC.toast('Duplicated as ' + c.number); } },
      '-',
      { label: 'Delete quote', icon: 'trash', danger: true, run: async () => { if (!(await CC.confirm({ title: 'Delete ' + q.number + '?', text: 'The quote and its line items will be removed.' }))) return; const prev = CC.del('quotes', q.id); CC.ui.quotes.id = null; CC.render(); CC.toast('Quote deleted', { undo: () => { CC.put('quotes', prev); CC.render(); } }); } }
    ]);
  };
  CC.act.quoteToDeal = () => {
    const q = cur(); if (!q) return;
    if (q.dealId && CC.state.deals[q.dealId]) return CC.openDeal(q.dealId);
    const pr = CC.state.profile, t = CC.quoteTotals(q);
    const first = q.items.find(it => it.productId && CC.product(it.productId)) || q.items[0] || {};
    const stage = q.status === 'accepted' ? 'won' : (pr.stages.find(s => /propos|quot|estimate|pencil|negotiat/i.test(s)) || pr.stages[Math.min(2, pr.stages.length - 1)]);
    CC.openDeal(null, {
      name: q.customer, company: q.company, productId: first.productId || (pr.comp.products[0] || {}).id, stage,
      value: Math.round((t.mo ? t.firstYear : t.total) * 100) / 100, monthly: Math.round(t.monthly * 100) / 100, qty: CC.n(first.qty) || 1,
      gross: 0, leadId: q.leadId || '', expected: CC.addDays(CC.ymd(), 10), closeDate: stage === 'won' ? CC.ymd() : '', notes: 'From quote ' + q.number
    }, saved => { q.dealId = saved.id; CC.put('quotes', q); });
  };
})();
