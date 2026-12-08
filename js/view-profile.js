/* Your plan (settings) and first-run setup */
(function () {
  const CC = window.CC, E = CC.esc;
  const BASIS = [{ v: 'value', l: 'Revenue (contract value)' }, { v: 'count', l: 'Number of sales' }, { v: 'qty', l: 'Units sold' }];
  const PERIODS = [{ v: 'week', l: 'Weekly' }, { v: 'month', l: 'Monthly' }, { v: 'quarter', l: 'Quarterly' }, { v: 'year', l: 'Yearly' }];
  const LAG = [{ v: '0', l: 'On the same payday' }, { v: '1', l: 'One payday later' }];

  /* The two most recent paydays on a weekday, for "when were you paid last" */
  const lastTwo = wd => { const a = CC.lastWeekday(wd); return [a, CC.addDays(a, -7)]; };
  /* Keep a bi-weekly anchor on the chosen weekday */
  CC.fixPay = c => {
    const pay = c.pay;
    if (pay.freq !== 'biweek') return;
    const wd = +pay.weekday || 0;
    if (!pay.last || CC.parse(pay.last).getDay() !== wd) pay.last = CC.lastWeekday(wd);
  };

  /* Goal, paydays, salary and draw: shared by Your plan and first-run setup */
  function planFields(c, T) {
    const pay = c.pay, word = CC.periodWord(c.period), wd = +pay.weekday || 0;
    const two = lastTwo(wd);
    const recent = pay.freq === 'biweek' ? (CC.paydays(CC.addDays(CC.ymd(), -13), CC.ymd(), pay).pop() || two[0]) : two[0];
    return `<h3 class="h3">Your ${E(CC.lc(T.quota))}</h3>
      <div class="f4">
        ${CC.field(`${E(T.quota)} period`, `<select data-c="period" id="pc-period">${CC.opts(PERIODS, c.period)}</select>`)}
        ${CC.field('Measured in', `<select data-c="basis" id="pc-basis">${CC.opts(BASIS, c.basis)}</select>`)}
        ${CC.field(`${E(T.quota)} per ${word}`, `<input data-c="quota" id="pc-quota" inputmode="decimal" value="${E(c.quota)}">`)}
        ${c.period !== 'year' ? CC.field('Daily commission target <span class="opt">$, optional</span>', `<input data-c="daily" id="pc-daily" inputmode="decimal" value="${E(c.daily || '')}" placeholder="Auto">`) : ''}
      </div>
      ${c.period !== 'year' ? `<p class="hint">Leave the daily target empty and CloseCoach sets one each day from what's left of your ${E(CC.lc(T.quota))}. ${CC.field('Days you work a week', `<select data-c="workDays" id="pc-wd">${CC.opts([3, 4, 5, 6, 7].map(n => ({ v: String(n), l: String(n) })), String(c.workDays || 5))}</select>`, 'inline-f')}</p>` : ''}
      <h3 class="h3">Paydays</h3>
      <div class="f4">
        ${CC.field('How often you are paid', `<select data-pay="freq" id="pp-freq">${CC.opts(CC.PAYFREQ, pay.freq)}</select>`)}
        ${pay.freq === 'week' || pay.freq === 'biweek' ? CC.field('Payday', `<select data-pay="weekday" id="pp-wd">${CC.opts(CC.WEEKDAYS.map((l, i) => ({ v: String(i), l })), String(wd))}</select>`) : ''}
        ${pay.freq === 'biweek' ? CC.field('Last payday', `<select data-pay="last" id="pp-last">${CC.opts(two.map(d => ({ v: d, l: CC.fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' }) })), recent)}</select>`) : ''}
        ${CC.field('Commission is paid', `<select data-pay="lag" id="pp-lag">${CC.opts(LAG, String(pay.lag || 0))}</select>`)}
      </div>
      <h3 class="h3">Salary and draw</h3>
      <div class="f4">
        ${CC.field('Base salary <span class="opt">per year, if any</span>', `<input data-c="base" id="pc-base" inputmode="decimal" value="${E(c.base || '')}" placeholder="None">`)}
        ${CC.field('Salary per paycheck <span class="opt">exact amount, optional</span>', `<input data-c="paycheck" id="pc-check" inputmode="decimal" value="${E(c.paycheck || '')}" placeholder="From base">`)}
        <div class="field draw-q"><span class="lbl">Do you get a draw?</span><label class="check"><input type="checkbox" data-cb="hasDraw" id="pc-hasdraw"${c.hasDraw ? ' checked' : ''}><span>Yes, an advance against commission</span></label></div>
        ${c.hasDraw ? CC.field(`Draw <span class="opt">per ${word}</span>`, `<input data-c="draw" id="pc-draw" inputmode="decimal" value="${E(c.draw || '')}" placeholder="0">`) : ''}
      </div>
      ${c.hasDraw ? `<p class="hint">A draw is shown on its own and never counted as money you earned. CloseCoach shows how much of it your commission covers.</p>` : ''}`;
  }
  /* Apply one plan field change; returns true when the form should redraw */
  function applyPlan(c, t) {
    if (t.dataset.cb) { c[t.dataset.cb] = t.checked; if (t.dataset.cb === 'hasDraw' && !t.checked) c.draw = 0; return true; }
    if (t.dataset.pay) {
      const f = t.dataset.pay;
      c.pay[f] = f === 'weekday' || f === 'lag' ? +t.value : t.value;
      if (f !== 'last') CC.fixPay(c);
      return true;
    }
    if (t.dataset.c && t.tagName === 'SELECT') { c[t.dataset.c] = t.dataset.c === 'workDays' ? +t.value : t.value; return true; }
    return false;
  }

  function typeGrid(sel, act) {
    return `<div class="types">${CC.PRESETS.map(p => `<button type="button" class="type${p.id === sel ? ' on' : ''}" data-act="${act}" data-id="${p.id}" aria-pressed="${p.id === sel}">
      <span class="type-n">${E(p.name)}</span><span class="type-b">${E(p.blurb)}</span><span class="type-p">Paid on: ${E(p.paidOn)}</span></button>`).join('')}</div>`;
  }

  function prodRow(p, i) {
    const pay = CC.PAY[p.pay] || CC.PAY.pct;
    return `<div class="prod" data-i="${i}">
      <label class="field p-name"><span class="lbl">Product</span><input data-f="name" value="${E(p.name)}"></label>
      <label class="field p-cat"><span class="lbl">Category <span class="opt">optional</span></span><input data-f="cat" list="catList" value="${E(p.cat || '')}" placeholder="Product"></label>
      <label class="field p-pay"><span class="lbl">Paid as</span><select data-f="pay">${CC.opts(Object.keys(CC.PAY).map(k => ({ v: k, l: CC.PAY[k].l })), p.pay)}</select></label>
      <label class="field p-rate"><span class="lbl">Your commission <span class="opt">${E(pay.sym)}</span></span><input data-f="rate" inputmode="decimal" value="${E(p.rate)}"></label>
      <label class="field p-split"><span class="lbl">You keep <span class="opt">%</span></span><input data-f="split" inputmode="decimal" value="${E(p.split == null || p.split === '' ? 100 : p.split)}"></label>
      <label class="field p-min"><span class="lbl">Minimum <span class="opt">$</span></span><input data-f="min" inputmode="decimal" value="${E(p.min || '')}" placeholder="None"></label>
      <label class="field p-price"><span class="lbl">Customer pays <span class="opt">typical, per ${E(p.unit || 'unit')}${p.recurring ? ', monthly' : ''}</span></span><input data-f="price" inputmode="decimal" value="${E(p.price)}"></label>
      <label class="field p-qty"><span class="lbl">Typical size</span><input data-f="qty" inputmode="decimal" value="${E(p.qty)}"></label>
      <label class="field p-unit"><span class="lbl">Unit</span><input data-f="unit" value="${E(p.unit || '')}" placeholder="unit"></label>
      ${p.pay === 'pct_gross' ? `<label class="field p-gm"><span class="lbl">Typical margin <span class="opt">%</span></span><input data-f="gm" inputmode="decimal" value="${E(p.gm || '')}"></label>` : ''}
      <label class="check p-rec"><input type="checkbox" data-f="recurring"${p.recurring ? ' checked' : ''}><span>Priced monthly</span></label>
      <div class="p-ex"><span class="ro-l">Typical one pays</span><span class="ro-v sm" data-ex>${CC.money(CC.baseComm(CC.saleDefaults(p), p))}</span></div>
      <button type="button" class="icon-btn p-rm" data-rmprod="${i}" aria-label="Remove ${E(p.name)}">${CC.icon('trash')}</button>
    </div>`;
  }

  function sectionNav() {
    return `<nav class="scroll subnav" aria-label="Sections"><a href="#profile" data-jump="pf-you">You</a><a href="#profile" data-jump="pf-pay">How you get paid</a><a href="#profile" data-jump="pf-pipe">Pipeline and words</a><a href="#profile" data-jump="pf-quote">Quotes</a><a href="#profile" data-jump="pf-data">Your data</a></nav>`;
  }

  CC.views.profile = {
    render(root) {
      const pr = CC.state.profile, c = pr.comp, T = CC.T(), pre = CC.preset(pr.typeId);
      const sampleN = CC.KINDS.reduce((s, k) => s + CC.list(k).filter(x => x.sample).length, 0);
      const cl = CC.cloud && CC.cloud.on ? CC.cloud : null;
      const where = CC.store.mode === 'cloud' ? `Signed in as ${cl.user.email || 'you'}. Saved to your account, private to you, and kept in sync on every device where you sign in.` : CC.store.mode === 'db' ? 'Saved to your Claude account and private to you. If you share CloseCoach with your team, each person gets their own separate workspace.' : CC.store.mode === 'local' ? (cl ? 'Saved in this browser only. Create a free account to keep it safe and use it on your phone and computer.' : 'Saved in this browser on this device.') : 'Not saved. This browser blocks storage, so copy an export before you close the page.';
      const acct = CC.store.mode === 'cloud' ? `<button type="button" class="btn" data-act="signOut">Sign out</button>` : cl && CC.store.mode === 'local' ? `<button type="button" class="btn primary" data-act="cloudJoin">Create an account or sign in</button>` : '';
      root.innerHTML = `
      <header class="vh"><div><h1>Your plan</h1><p class="sub">Everything here shapes the rest of CloseCoach. Changes save as you type.</p></div><div class="vh-a"><span class="saved" id="pfSaved"></span></div></header>
      ${sectionNav()}
      <form class="pf" id="pf" novalidate>
      <section class="panel" id="pf-you"><header class="ph"><h2>You</h2></header>
        <div class="current-type"><div><span class="ro-l">What you sell</span><span class="ct-n">${E(pre.name)}</span><span class="muted">${E(pre.blurb)}</span></div><button type="button" class="btn" data-act="changeType">Change sales type</button></div>
        <div class="f3">${CC.field('Your name', `<input name="name" id="pf-name" value="${E(pr.name)}" autocomplete="name">`)}${CC.field('Company <span class="opt">shown on quotes</span>', `<input name="company" id="pf-company" value="${E(pr.company)}" autocomplete="organization">`)}${CC.field('Currency', `<select name="currency" id="pf-currency">${CC.opts([...new Set([pr.currency, ...CC.CURRENCIES])], pr.currency)}</select>`)}</div>
      </section>

      <section class="panel" id="pf-pay"><header class="ph"><h2>How you get paid</h2><a class="ph-link" href="#comp">See it on your statement</a></header>
        ${planFields(c, T)}
        <h3 class="h3">What each sale pays</h3>
        <p class="hint">Add every kind of sale you make, including add-ons and accessories. "Over redline" pays you everything above a base price per unit, as solar reps are often paid. "You keep" is your split after the house.</p>
        <datalist id="catList"><option value="Product"><option value="Add-on"><option value="Accessory"><option value="Service"></datalist>
        <div id="prods">${c.products.map(prodRow).join('')}</div>
        <div class="btn-row tight"><button type="button" class="btn sm" id="addProd">${CC.icon('plus')}Add a product</button><button type="button" class="btn sm" data-act="scanSheet" data-target="plan">${CC.icon('copy')}Scan a comp sheet</button></div>
        <label class="check gap-t"><input type="checkbox" data-pr="tally" id="pf-tally"${pr.tally ? ' checked' : ''}><span>Show the quick tally on Today, so each ${E(CC.lc(T.deal))} is one tap</span></label>
        <div class="f2 rules">
          <div><h3 class="h3">Accelerators</h3><p class="hint">Higher pay once you pass a share of your ${E(CC.lc(T.quota))}. Applies to the part of each sale above the line.</p>
            <div id="tiers">${(c.tiers || []).map((t, i) => `<div class="rule" data-i="${i}">From <input data-t="at" inputmode="decimal" value="${E(t.at)}" aria-label="Starts at percent of ${E(CC.lc(T.quota))}">% of ${E(CC.lc(T.quota))}, pay <input data-t="mult" inputmode="decimal" value="${E(t.mult)}" aria-label="Multiplier">× <button type="button" class="icon-btn sm" data-rmtier="${i}" aria-label="Remove accelerator">${CC.icon('x')}</button></div>`).join('') || '<p class="muted">None.</p>'}</div>
            <button type="button" class="btn sm" id="addTier">${CC.icon('plus')}Accelerator</button></div>
          <div><h3 class="h3">Bonuses</h3><p class="hint">One-time amounts when you hit a number in the ${CC.periodWord(c.period)}.</p>
            <div id="bonuses">${(c.bonuses || []).map((b, i) => `<div class="rule" data-i="${i}"><input data-b="amount" inputmode="decimal" value="${E(b.amount)}" aria-label="Bonus amount"> at <input data-b="at" inputmode="decimal" value="${E(b.at)}" aria-label="Threshold"><select data-b="basis" aria-label="Threshold type">${CC.opts([{ v: 'count', l: CC.lc(T.deals) }, { v: 'pct', l: '% of ' + CC.lc(T.quota) }], b.basis || 'count')}</select><button type="button" class="icon-btn sm" data-rmbonus="${i}" aria-label="Remove bonus">${CC.icon('x')}</button></div>`).join('') || '<p class="muted">None.</p>'}</div>
            <button type="button" class="btn sm" id="addBonus">${CC.icon('plus')}Bonus</button></div>
        </div>
      </section>

      <section class="panel" id="pf-pipe"><header class="ph"><h2>Pipeline and words</h2></header>
        <div class="f2">
          <div><h3 class="h3">Stages before the close</h3><div id="stages">${pr.stages.map((s, i) => `<div class="stage-r" data-i="${i}"><span class="stage-n">${i + 1}</span><input data-s value="${E(s)}" data-old="${E(s)}" aria-label="Stage ${i + 1}"><button type="button" class="icon-btn sm" data-up="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>${CC.icon('left', 'rot90')}</button><button type="button" class="icon-btn sm" data-rmstage="${i}" aria-label="Remove stage" ${pr.stages.length > 1 ? '' : 'disabled'}>${CC.icon('x')}</button></div>`).join('')}</div>
            <button type="button" class="btn sm" id="addStage">${CC.icon('plus')}Stage</button></div>
          <div><h3 class="h3">Words CloseCoach uses</h3><div class="f2">
            ${CC.field('One sale is a', `<input data-w="deal" id="pw-deal" value="${E(T.deal)}">`)}${CC.field('Plural', `<input data-w="deals" id="pw-deals" value="${E(T.deals)}">`)}
            ${CC.field('Your buyer is a', `<input data-w="customer" id="pw-customer" value="${E(T.customer)}">`)}${CC.field('Closed means', `<input data-w="won" id="pw-won" value="${E(T.won)}">`)}</div></div>
        </div>
        <div class="f2 gap-t">
          ${CC.field('Lead statuses <span class="opt">comma separated</span>', `<textarea data-list="leadStatuses" id="pl-status" rows="2">${E(pr.leadStatuses.join(', '))}</textarea>`)}
          ${CC.field('Lead sources <span class="opt">comma separated</span>', `<textarea data-list="leadSources" id="pl-source" rows="2">${E(pr.leadSources.join(', '))}</textarea>`)}
        </div>
        <h3 class="h3">Daily activity you count</h3>
        <div class="f4">${pr.activity.map((a, i) => CC.field(`Counter ${i + 1}`, `<input data-act-i="${i}" id="pa-${i}" value="${E(a.l)}">`)).join('')}</div>
      </section>

      <section class="panel" id="pf-quote"><header class="ph"><h2>Quotes</h2></header>
        <div class="f3">${CC.field('Document title', `<input data-q="title" id="pq-title" value="${E(pr.quote.title)}">`)}${CC.field('Valid for <span class="opt">days</span>', `<input data-q="valid" id="pq-valid" inputmode="numeric" value="${E(pr.quote.valid)}">`)}${CC.field('Next quote number', `<input data-seq id="pq-seq" inputmode="numeric" value="${E(pr.quoteSeq)}">`)}</div>
        ${CC.field('Standard terms', `<textarea data-q="terms" id="pq-terms" rows="3">${E(pr.quote.terms)}</textarea>`, 'gap-t')}
        <div class="logo-f gap-t"><span class="lbl">Logo <span class="opt">shown at the top of every quote</span></span>
          <div class="logo-row">${pr.quote.logo ? `<img class="logo-prev" src="${E(pr.quote.logo)}" alt="Your logo">` : '<span class="logo-none">No logo yet</span>'}
          <label class="btn sm file-btn">${pr.quote.logo ? 'Replace' : 'Upload a logo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" id="logoIn" class="vh-only"></label>
          ${pr.quote.logo ? '<button type="button" class="btn sm" id="logoRm">Remove</button>' : ''}</div>
          <p class="hint">PNG, JPG or SVG. It is resized to fit, so any size works.</p></div>
      </section>
      </form>

      <section class="panel" id="pf-data"><header class="ph"><h2>Your data</h2></header>
        <p>${E(where)}</p>
        <div class="btn-row">
          ${acct}
          <button type="button" class="btn" data-act="exportData">${CC.icon('copy')}Copy a backup</button>
          <button type="button" class="btn" data-act="importData">Restore from a backup</button>
          ${sampleN ? `<button type="button" class="btn" data-act="removeSample">Remove example data (${sampleN})</button>` : `<button type="button" class="btn" data-act="addSample">Add example data</button>`}
          <button type="button" class="btn danger-t" data-act="eraseAll">${CC.icon('trash')}Erase everything</button>
        </div>
      </section>`;
      bind(root);
    }
  };

  function bind(root) {
    const pr = CC.state.profile, c = pr.comp;
    const saved = root.querySelector('#pfSaved');
    const save = () => { CC.saveProfile({ delay: 500 }); saved.textContent = 'Saving'; clearTimeout(CC._pfT); CC._pfT = setTimeout(() => (saved.textContent = 'Saved'), 700); CC.syncShell(); };
    const keep = fn => () => { const y = window.scrollY; fn(); CC.render(); window.scrollTo(0, y); save(); };
    root.querySelectorAll('[data-jump]').forEach(a => a.onclick = e => { e.preventDefault(); const t = document.getElementById(a.dataset.jump); if (t) t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
    const form = root.querySelector('#pf');
    form.addEventListener('submit', e => e.preventDefault());
    form.addEventListener('input', e => {
      const t = e.target;
      if (t.name === 'name' || t.name === 'company') { pr[t.name] = t.value; return save(); }
      if (t.dataset.c && t.tagName === 'INPUT') { c[t.dataset.c] = CC.n(t.value); return save(); }
      if (t.dataset.w) { pr.terms = { ...pr.terms, [t.dataset.w]: t.value }; if (t.dataset.w === 'customer') pr.terms.customers = t.value + 's'; return save(); }
      if (t.dataset.list) { pr[t.dataset.list] = t.value.split(',').map(s => s.trim()).filter(Boolean); return save(); }
      if (t.dataset.actI != null) { pr.activity[+t.dataset.actI].l = t.value; return save(); }
      if (t.dataset.q) { pr.quote[t.dataset.q] = t.dataset.q === 'valid' ? CC.n(t.value) : t.value; return save(); }
      if (t.dataset.seq != null) { pr.quoteSeq = Math.max(1, Math.round(CC.n(t.value))); return save(); }
      const row = t.closest('.prod');
      if (row && t.dataset.f && t.type !== 'checkbox' && t.tagName === 'INPUT') {
        const p = c.products[+row.dataset.i];
        p[t.dataset.f] = t.dataset.f === 'name' || t.dataset.f === 'unit' || t.dataset.f === 'cat' ? t.value : (t.value === '' ? '' : CC.n(t.value));
        row.querySelector('[data-ex]').textContent = CC.money(CC.baseComm(CC.saleDefaults(p), p));
        return save();
      }
      const tr = t.closest('#tiers .rule');
      if (tr && t.dataset.t) { c.tiers[+tr.dataset.i][t.dataset.t] = CC.n(t.value); c.tiers.sort((a, b) => a.at - b.at); return save(); }
      const br = t.closest('#bonuses .rule');
      if (br && t.dataset.b && t.tagName === 'INPUT') { c.bonuses[+br.dataset.i][t.dataset.b] = CC.n(t.value); return save(); }
      if (t.dataset.s != null) {
        const i = +t.closest('.stage-r').dataset.i, old = pr.stages[i], nv = t.value.trim();
        if (!nv) return;
        pr.stages[i] = nv;
        CC.list('deals').filter(d => d.stage === old).forEach(d => { d.stage = nv; CC.put('deals', d, { delay: 900 }); });
        return save();
      }
    });
    form.addEventListener('change', e => {
      const t = e.target;
      if (t.name === 'currency') { pr.currency = t.value; save(); return CC.render(); }
      if (t.dataset.pr) { pr[t.dataset.pr] = t.checked; save(); return; }
      if (t.dataset.cb || t.dataset.pay || (t.dataset.c && t.tagName === 'SELECT')) { keep(() => applyPlan(c, t))(); return; }
      const row = t.closest('.prod');
      if (row && (t.dataset.f === 'pay' || t.dataset.f === 'recurring')) { keep(() => { c.products[+row.dataset.i][t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; })(); return; }
      const br = t.closest('#bonuses .rule');
      if (br && t.dataset.b === 'basis') { c.bonuses[+br.dataset.i].basis = t.value; save(); }
    });
    const logoIn = root.querySelector('#logoIn');
    if (logoIn) logoIn.addEventListener('change', async () => {
      const f = logoIn.files && logoIn.files[0];
      if (!f) return;
      try { pr.quote.logo = await CC.logoFromFile(f); save(); CC.render(); CC.toast('Logo added to your quotes'); }
      catch (err) { CC.toast(err.message || 'That image could not be read. Try a PNG or JPG.'); }
    });
    form.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'logoRm') { keep(() => { pr.quote.logo = ''; })(); return; }
      if (b.id === 'addProd') return keep(() => c.products.push({ id: CC.uid('p'), name: 'New product', cat: '', pay: 'pct', rate: 10, price: 1000, qty: 1, unit: 'sale' }))();
      if (b.dataset.rmprod != null) {
        if (c.products.length < 2) return CC.toast('Keep at least one product');
        const p = c.products[+b.dataset.rmprod];
        const used = CC.list('deals').filter(d => d.productId === p.id).length;
        if (used) return CC.confirm({ title: `Remove ${p.name}?`, text: `${CC.plural(used, 'sale')} use it. They will be paid as your first product instead.`, ok: 'Remove' }).then(ok => ok && keep(() => c.products.splice(+b.dataset.rmprod, 1))());
        return keep(() => c.products.splice(+b.dataset.rmprod, 1))();
      }
      if (b.id === 'addTier') return keep(() => { c.tiers = c.tiers || []; const last = c.tiers[c.tiers.length - 1]; c.tiers.push({ at: last ? CC.n(last.at) + 25 : 100, mult: last ? CC.n(last.mult) + 0.25 : 1.25 }); })();
      if (b.dataset.rmtier != null) return keep(() => c.tiers.splice(+b.dataset.rmtier, 1))();
      if (b.id === 'addBonus') return keep(() => { c.bonuses = c.bonuses || []; c.bonuses.push({ at: c.basis === 'count' ? CC.n(c.quota) : 100, amount: 500, basis: c.basis === 'count' ? 'count' : 'pct' }); })();
      if (b.dataset.rmbonus != null) return keep(() => c.bonuses.splice(+b.dataset.rmbonus, 1))();
      if (b.id === 'addStage') return keep(() => pr.stages.push('New stage'))();
      if (b.dataset.up != null) return keep(() => { const i = +b.dataset.up; [pr.stages[i - 1], pr.stages[i]] = [pr.stages[i], pr.stages[i - 1]]; })();
      if (b.dataset.rmstage != null) {
        const i = +b.dataset.rmstage, st = pr.stages[i];
        const target = i > 0 ? pr.stages[i - 1] : pr.stages[1];
        const n = CC.list('deals').filter(d => d.stage === st).length;
        const go = () => keep(() => { pr.stages.splice(i, 1); CC.list('deals').filter(d => d.stage === st).forEach(d => { d.stage = target; CC.put('deals', d); }); })();
        if (n) return CC.confirm({ title: `Remove ${st}?`, text: `${CC.plural(n, 'open ' + CC.lc(CC.T().deal))} will move to ${target}.`, ok: 'Remove' }).then(ok => ok && go());
        return go();
      }
    });
  }

  CC.act.changeType = () => {
    const pr = CC.state.profile;
    CC.modal({
      title: 'What do you sell?', size: 'wide', sub: 'Switching loads that type\'s pay plan, stages, quote template and drills. Your leads, deals, quotes and notes stay.',
      body: typeGrid(pr.typeId, 'pickType')
    });
  };
  CC.act.pickType = async el => {
    const id = el.dataset.id, pr = CC.state.profile;
    if (id === pr.typeId) { CC.closeModals(); return; }
    const p = CC.preset(id);
    const ok = await CC.confirm({ title: `Switch to ${p.name}?`, text: 'Your comp plan, stages, lead lists and quote defaults are replaced with the defaults for this type. You can edit them after.', ok: 'Switch', danger: false });
    if (!ok) return;
    const next = CC.profileFrom(id, pr);
    CC.state.profile = next;
    CC.list('deals').forEach(d => { if (d.stage !== 'won' && d.stage !== 'lost' && !next.stages.includes(d.stage)) { d.stage = next.stages[0]; CC.put('deals', d); } if (!next.comp.products.find(x => x.id === d.productId)) { d.productId = next.comp.products[0].id; CC.put('deals', d); } });
    CC.saveProfile();
    CC.closeModals();
    CC.syncShell();
    CC.render();
    CC.toast(`Set up for ${p.name}`);
  };

  CC.act.exportData = () => CC.copy(CC.exportJSON(), 'Backup copied. Paste it somewhere safe, like a note or an email to yourself.');
  CC.act.importData = () => {
    CC.modal({
      title: 'Restore from a backup', size: 'wide', body: `<p class="hint">Paste a backup you copied from CloseCoach. Items with the same id are replaced; nothing else is deleted.</p><textarea id="impT" rows="10" class="mono-area" aria-label="Backup text"></textarea>`,
      actions: [{ label: 'Cancel', kind: 'ghost' }, { label: 'Restore', kind: 'primary', onClick: m => { try { CC.importJSON(m.q('#impT').value); CC.syncShell(); CC.render(); CC.toast('Backup restored'); } catch (e) { CC.toast(e.message && e.message.includes('CloseCoach') ? e.message : 'That text is not a valid backup. Copy the whole thing and try again.'); return false; } } }]
    });
  };
  CC.act.addSample = () => { CC.loadSample(); CC.render(); CC.toast('Example data added. Remove it any time from Your plan.'); };
  CC.act.removeSample = async () => {
    if (!(await CC.confirm({ title: 'Remove example data?', text: 'Only the example leads, deals, quotes, notes and activity are removed. Anything you added stays.', ok: 'Remove' }))) return;
    const n = CC.removeSample(); CC.render(); CC.toast(`Removed ${CC.plural(n, 'example item')}`);
  };
  CC.act.eraseAll = async () => {
    if (!(await CC.confirm({ title: 'Erase everything?', text: 'Every lead, deal, quote, note, drill and your plan will be deleted. Copy a backup first if you might want it.', ok: 'Erase everything' }))) return;
    CC.eraseAll(); CC.ui.onb = { step: 1 }; location.hash = ''; CC.render();
  };

  /* ---------- first run ---------- */
  CC.ui.onb = { step: 1 };
  CC.views.onboard = {
    render(root) {
      const o = CC.ui.onb;
      document.body.classList.add('onboarding');
      if (o.step === 1 || !o.draft) {
        root.innerHTML = `<div class="onb"><div class="onb-head">${CC.MARK}<h1>What do you sell?</h1>
          <p class="sub">CloseCoach sets up your pay plan, pipeline stages, quote template and practice drills for your kind of sales. You can change any of it later.</p>
          ${CC.store.note ? `<p class="note">${E(CC.store.note)}</p>` : ''}</div>${typeGrid(o.typeId, 'onbType')}</div>`;
        return;
      }
      const d = o.draft, c = d.comp, pre = CC.preset(d.typeId);
      if (o.step === 2) {
        const T = CC.T(d), cats = pre.categories || null;
        const ex = p => CC.money(CC.baseComm(CC.saleDefaults(p), p));
        root.innerHTML = `<div class="onb"><div class="onb-head"><button type="button" class="back" data-act="onbBack">${CC.icon('left')}Sales type</button><h1>How do you get paid?</h1>
          <p class="sub">These are typical numbers for ${E(pre.name.toLowerCase())}. Change them to match your plan so your pay math is right. You can fine-tune splits and minimums later in Your plan.</p></div>
          <form class="panel form onb-form" id="onbForm" novalidate>
            <div class="f3">${CC.field('Your name', `<input name="name" id="ob-name" value="${E(d.name)}" autocomplete="name" placeholder="First and last">`)}${CC.field('Company <span class="opt">optional</span>', `<input name="company" id="ob-company" value="${E(d.company)}" autocomplete="organization">`)}${CC.field('Currency', `<select name="currency" id="ob-cur">${CC.opts(CC.CURRENCIES, d.currency)}</select>`)}</div>
            <h3 class="h3">What you sell and what each one pays you</h3>
            <p class="hint">Add everything you sell${cats ? ', including add-ons and accessories' : ''}. Typical price is what one usually sells for, so CloseCoach can estimate your pay.</p>
            <div class="onb-prods${cats ? ' has-cat' : ''}">
              <div class="onb-ph" aria-hidden="true"><span>Product</span>${cats ? '<span>Category</span>' : ''}<span>Paid as</span><span>Your commission</span><span>Customer pays</span><span>You earn</span><span></span></div>
              ${c.products.map((p, i) => `<div class="onb-prod" data-i="${i}">
                <input data-f="name" value="${E(p.name)}" aria-label="Product name" placeholder="Product name">
                ${cats ? `<select data-f="cat" aria-label="Category">${CC.opts([...new Set([...(p.cat && !cats.includes(p.cat) ? [p.cat] : []), ...cats])], p.cat || cats[0])}</select>` : ''}
                <select data-f="pay" aria-label="Paid as">${CC.opts(Object.keys(CC.PAY).map(k => ({ v: k, l: CC.PAY[k].l })), p.pay)}</select>
                <label class="in-unit"><input data-f="rate" inputmode="decimal" value="${E(p.rate)}" aria-label="Your commission, ${E(CC.PAY[p.pay].rate)}"><span>${E(CC.PAY[p.pay].sym)}</span></label>
                <label class="in-unit pre"><span>$</span><input data-f="price" inputmode="decimal" value="${E(p.price)}" aria-label="Customer pays, typical"></label>
                <span class="onb-ex" data-ex>${ex(p)}</span>
                <button type="button" class="icon-btn sm" data-onbrm="${i}" aria-label="Remove ${E(p.name || 'product')}"${c.products.length < 2 ? ' disabled' : ''}>${CC.icon('x')}</button>
              </div>`).join('')}
            </div>
            <div class="btn-row tight"><button type="button" class="btn sm" id="onbAdd">${CC.icon('plus')}Add another product</button><button type="button" class="btn sm" data-act="scanSheet" data-target="draft">${CC.icon('copy')}Scan a comp sheet</button></div>
            ${planFields(c, T)}
            <div class="row-end"><button type="submit" class="btn primary">Continue</button></div>
          </form></div>`;
        const f = root.querySelector('#onbForm');
        const redraw = () => { const y = window.scrollY; CC.render(); window.scrollTo(0, y); };
        f.addEventListener('input', e => {
          const t = e.target, r = t.closest('.onb-prod');
          if (r && t.tagName === 'INPUT') { const p = c.products[+r.dataset.i]; p[t.dataset.f] = t.dataset.f === 'name' ? t.value : CC.n(t.value); r.querySelector('[data-ex]').textContent = ex(p); return; }
          if (t.name === 'name' || t.name === 'company') d[t.name] = t.value;
          else if (t.dataset.c && t.tagName === 'INPUT') c[t.dataset.c] = CC.n(t.value);
        });
        f.addEventListener('change', e => {
          const t = e.target, r = t.closest('.onb-prod');
          if (r && t.tagName === 'SELECT') { c.products[+r.dataset.i][t.dataset.f] = t.value; if (t.dataset.f === 'pay') redraw(); return; }
          if (t.name === 'currency') { d.currency = t.value; return; }
          if (applyPlan(c, t)) redraw();
        });
        f.addEventListener('click', e => {
          const b = e.target.closest('button');
          if (!b) return;
          if (b.id === 'onbAdd') {
            const tpl = c.products.find(p => p.pay === 'pct') || c.products[0] || {};
            c.products.push({ id: CC.uid('p'), name: '', cat: cats ? cats[cats.length - 1] : '', pay: tpl.pay || 'pct', rate: tpl.rate || 10, price: 100, qty: 1, unit: 'sale', split: 100 });
            redraw();
            const rows = root.querySelectorAll('.onb-prod [data-f="name"]');
            if (rows.length) rows[rows.length - 1].focus();
          } else if (b.dataset.onbrm != null && c.products.length > 1) { c.products.splice(+b.dataset.onbrm, 1); redraw(); }
        });
        f.addEventListener('submit', e => {
          e.preventDefault();
          c.products.forEach((p, i) => { if (!String(p.name).trim()) p.name = `Product ${i + 1}`; });
          o.step = 3; CC.render(); window.scrollTo(0, 0);
        });
        return;
      }
      root.innerHTML = `<div class="onb"><div class="onb-head"><button type="button" class="back" data-act="onbBack">${CC.icon('left')}Pay plan</button><h1>Start with example data?</h1>
        <p class="sub">Example leads, ${E(d.terms.deals.toLowerCase())} and a quote show how everything fits together. They're marked as examples and you can remove them in one click.</p></div>
        <div class="onb-choice">
          <button type="button" class="choice" data-act="onbFinish" data-sample="1"><span class="type-n">Show me with examples</span><span class="type-b">A realistic ${E(CC.periodWord(c.period))} in progress: leads to call, open ${E(d.terms.deals.toLowerCase())}, and a quota you're chasing.</span></button>
          <button type="button" class="choice" data-act="onbFinish" data-sample="0"><span class="type-n">Start empty</span><span class="type-b">A clean workspace. Add your first lead or log a ${E(CC.lc(d.terms.deal))} to begin.</span></button>
        </div></div>`;
    }
  };
  CC.act.onbType = el => { const o = CC.ui.onb; const keep = o.draft && o.draft.typeId === el.dataset.id ? o.draft : null; o.typeId = el.dataset.id; o.draft = keep || CC.profileFrom(el.dataset.id, o.draft ? { name: o.draft.name, company: o.draft.company, currency: o.draft.currency } : {}); CC.fixPay(o.draft.comp); o.step = 2; CC.render(); window.scrollTo(0, 0); };
  CC.act.onbBack = () => { CC.ui.onb.step = Math.max(1, CC.ui.onb.step - 1); CC.render(); };
  CC.act.onbFinish = el => {
    const o = CC.ui.onb;
    CC.state.profile = o.draft;
    CC.saveProfile();
    if (el.dataset.sample === '1') CC.loadSample();
    document.body.classList.remove('onboarding');
    CC.ui.onb = { step: 1 };
    CC.syncShell();
    location.hash = 'today';
    CC.render();
    CC.toast(el.dataset.sample === '1' ? 'Example data loaded. Remove it any time from Your plan.' : 'All set. Add your first lead to get going.');
  };
})();
