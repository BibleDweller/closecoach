/* Comp: the quota scale, a pay statement, what-if and income-goal calculators */
(function () {
  const CC = window.CC, E = CC.esc;
  CC.ui.comp = { off: 0, prod: null, k: 0, value: null, goal: null };

  function statement(res) {
    const pr = CC.state.profile, T = CC.T();
    const rows = [];
    if (res.basePay) rows.push(`<tr><td>Base salary</td><td class="muted">${CC.money(pr.comp.base)} a year</td><td class="num">${CC.money(res.basePay)}</td></tr>`);
    res.lines.slice().reverse().forEach(l => {
      const p = CC.product(l.d.productId);
      rows.push(`<tr><td><button type="button" class="cell-link" data-act="openDeal" data-id="${E(l.d.id)}">${E(l.d.name)}</button><span class="cell-sub">${E(CC.fmtDate(l.d.closeDate))}, ${E(p ? p.name : '')}</span></td>
        <td class="muted">${E(CC.payExplain(l.d, p))}${l.mult > 1.001 ? `, at ${CC.dec(l.mult, 2)}×` : ''}${l.spiff ? `, plus ${CC.money(l.spiff)} spiff` : ''}</td>
        <td class="num">${CC.money(l.comm + l.spiff)}</td></tr>`);
    });
    res.bonuses.filter(b => b.hit).forEach(b => rows.push(`<tr><td>Bonus</td><td class="muted">${b.basis === 'pct' ? `Reached ${CC.pct(b.at)} of quota` : `${CC.plural(b.at, CC.lc(T.deal))} in the ${CC.periodWord(pr.comp.period)}`}</td><td class="num">${CC.money(b.amount)}</td></tr>`));
    if (res.drawTopUp > 0) rows.push(`<tr><td>Draw top-up</td><td class="muted">Your ${CC.money(res.draw)} draw covers the gap. Usually paid back from later commission.</td><td class="num">${CC.money(res.drawTopUp)}</td></tr>`);
    return `<div class="tbl-wrap"><table class="tbl stub stack tf"><thead><tr><th>Item</th><th>How it's figured</th><th class="num">Amount</th></tr></thead>
      <tbody>${rows.join('') || `<tr><td colspan="3" class="muted">Nothing ${E(CC.lc(T.won))} in ${E(res.per.label)} yet.</td></tr>`}</tbody>
      <tfoot>${res.accel > 0.5 ? `<tr class="sub-t"><td colspan="2">Of which accelerators added</td><td class="num">${CC.money(res.accel)}</td></tr>` : ''}<tr><td colspan="2">Total for ${E(res.per.label)}</td><td class="num">${CC.money(res.total)}</td></tr></tfoot></table></div>`;
  }

  function rateCard() {
    const pr = CC.state.profile;
    return `<ul class="ratecard">${pr.comp.products.map(p => {
      const s = CC.saleDefaults(p);
      return `<li><span class="rc-n">${E(p.name)}</span><span class="rc-r">${E(CC.ruleText(p))}</span><span class="rc-x">A typical one pays <b>${CC.money(CC.baseComm(s, p))}</b></span></li>`;
    }).join('')}</ul>`;
  }

  function whatOut(res, p, k) {
    const u = CC.ui.comp, T = CC.T(), per = res.per;
    if (!p) return '';
    const what = k ? CC.compute(per, CC.synth(p, u.value, k, per)) : null;
    if (what) return `<span class="ro-l">You'd earn</span><span class="ro-v">${CC.money(what.total)}</span><span class="calc-d">${CC.money(what.total - res.total)} more, ${CC.pct(what.attain)} of quota${what.multNow > 1 ? `, paid at ${CC.dec(what.multNow, 2)}× by the end` : ''}.</span>`;
    return `<span class="ro-l">Move the slider to see</span><span class="ro-v muted">${CC.money(res.total)}</span><span class="calc-d">Each extra ${E(CC.lc(T.deal))} like this pays about ${CC.money(CC.baseComm(CC.scaledSale(p, u.value), p) * res.multNow)} right now.</span>`;
  }
  function paceText(need, per) {
    if (!per.current || per.left <= 0) return '';
    const wk = per.left / 7;
    if (wk < 1.5 || need / wk < 1) return `, in the ${CC.plural(per.left, 'day')} left`;
    return `, about ${CC.dec(need / wk, need / wk >= 10 ? 0 : 1)} a week for the ${CC.plural(Math.round(wk), 'week')} left`;
  }
  function goalOut(res, p) {
    const u = CC.ui.comp, T = CC.T(), per = res.per;
    if (!p) return '';
    const need = CC.salesToGoal(per, p, u.value, u.goal);
    if (need === 0) return `<span class="ro-v sm">Already there</span><span class="calc-d">You've earned ${CC.money(res.total)} in ${E(per.label)}.</span>`;
    if (need == null) return `<span class="ro-v sm">Out of reach</span><span class="calc-d">That goal needs more than 4,000 more ${E(T.deals.toLowerCase())} at this value.</span>`;
    return `<span class="ro-l">You need</span><span class="ro-v">${CC.int(need)} more</span><span class="calc-d">${E(p.name)} at ${CC.money(u.value)} each${paceText(need, per)}.</span>`;
  }

  CC.views.comp = {
    render(root) {
      const pr = CC.state.profile, T = CC.T(), u = CC.ui.comp;
      const per = CC.period(pr.comp.period, u.off);
      const res = CC.compute(per);
      const prods = pr.comp.products;
      if (!prods.find(p => p.id === u.prod)) { u.prod = prods[0] ? prods[0].id : null; u.value = null; }
      const p = CC.product(u.prod);
      const defVal = p ? CC.saleDefaults(p).value : 0;
      if (u.value == null) u.value = Math.round(defVal);
      const maxK = Math.max(10, Math.ceil(pr.comp.basis === 'count' ? CC.n(pr.comp.quota) : (CC.n(pr.comp.quota) / Math.max(1, u.value))) + 2);
      const k = Math.min(u.k, Math.min(maxK, 200));
      const what = p && k ? CC.compute(per, CC.synth(p, u.value, k, per)) : null;
      const goalDefault = Math.round((res.total || 0) * 1.5 / 100) * 100 || 5000;
      if (u.goal == null) u.goal = goalDefault;
      root.innerHTML = `
      <header class="vh"><div><h1>Comp</h1><p class="sub">${E(CC.preset(pr.typeId).name)}, quota ${E(CC.basisLabel(pr.comp.basis, CC.n(pr.comp.quota)))} a ${E(CC.periodWord(pr.comp.period))}.</p></div>
        <div class="vh-a"><a class="btn" href="#profile">Edit your plan</a></div></header>
      <div class="period-nav"><button type="button" class="icon-btn" data-act="compPer" data-d="-1" aria-label="Previous">${CC.icon('left')}</button><h2>${E(per.label)}</h2><button type="button" class="icon-btn" data-act="compPer" data-d="1" aria-label="Next" ${u.off >= 0 ? 'disabled' : ''}>${CC.icon('right')}</button>${u.off ? `<button type="button" class="link-btn" data-act="compNow">Back to this ${E(CC.periodWord(per.kind))}</button>` : ''}</div>
      <section class="panel instrument">${CC.gaugeHead(res)}<div class="gauge" id="gauge"></div>${CC.nextLine(res)}</section>
      <div class="cols-2-1 top">
        <section class="panel"><header class="ph"><h2>Pay statement</h2><button type="button" class="ph-link" data-act="stubCopy">Copy</button></header>${statement(res)}</section>
        <div class="stack-col">
          <section class="panel calc" aria-labelledby="wiH"><header class="ph"><h2 id="wiH">What if you close more</h2></header>
            ${p ? `<div class="form">
              ${CC.field('Product', `<select id="wi-prod">${CC.opts(prods.map(x => ({ v: x.id, l: x.name })), u.prod)}</select>`)}
              ${CC.field('Typical contract value', `<input id="wi-val" inputmode="decimal" value="${E(u.value)}">`)}
              <div class="field"><label class="lbl" for="wi-k">More ${E(T.deals.toLowerCase())} this ${E(CC.periodWord(per.kind))}</label><div class="range-row"><input type="range" id="wi-k" min="0" max="${maxK}" step="1" value="${k}"><output id="wi-ko">${k}</output></div></div>
              <div class="calc-out" id="wiOut">${whatOut(res, p, k)}</div>
            </div>` : '<p class="muted">Add a product in Your plan first.</p>'}
          </section>
          <section class="panel calc" aria-labelledby="goalH"><header class="ph"><h2 id="goalH">Hit an income goal</h2></header>
            ${p ? `<div class="form">${CC.field(`I want to earn this ${E(CC.periodWord(per.kind))}`, `<input id="goal" inputmode="decimal" value="${E(u.goal)}">`)}
              <div class="calc-out" id="goalOut">${goalOut(res, p)}</div></div>` : ''}
          </section>
        </div>
      </div>
      <section class="panel"><header class="ph"><h2>Your rate card</h2><a class="ph-link" href="#profile">Change rates</a></header>${rateCard()}
        ${(pr.comp.tiers || []).length || (pr.comp.bonuses || []).length || CC.n(pr.comp.draw) || CC.n(pr.comp.base) ? `<ul class="plan-facts">
          ${(pr.comp.tiers || []).filter(t => CC.n(t.at) > 0).map(t => `<li>From ${CC.pct(t.at)} of quota, every ${E(CC.lc(T.deal))} pays ${CC.dec(t.mult, 2)}×</li>`).join('')}
          ${(pr.comp.bonuses || []).filter(b => CC.n(b.at) > 0).map(b => `<li>${CC.money(b.amount)} bonus at ${b.basis === 'pct' ? CC.pct(b.at) + ' of quota' : CC.plural(CC.n(b.at), CC.lc(T.deal))}</li>`).join('')}
          ${CC.n(pr.comp.base) ? `<li>Base salary ${CC.money(pr.comp.base)} a year</li>` : ''}
          ${CC.n(pr.comp.draw) ? `<li>Draw of ${CC.money(pr.comp.draw)} a ${E(CC.periodWord(pr.comp.period))}</li>` : ''}
        </ul>` : ''}</section>`;
      CC.drawGauge(root.querySelector('#gauge'), res, what ? { attain: what.attain, label: `+${k}: ${CC.pct(what.attain)}` } : null);
      const gauge = root.querySelector('#gauge');
      const upd = () => {
        const kk = Math.min(CC.ui.comp.k, 200);
        const w = p && kk ? CC.compute(per, CC.synth(p, u.value, kk, per)) : null;
        const o = root.querySelector('#wiOut'); if (o) o.innerHTML = whatOut(res, p, kk);
        const go = root.querySelector('#goalOut'); if (go) go.innerHTML = goalOut(res, p);
        CC.drawGauge(gauge, res, w ? { attain: w.attain, label: `+${kk}: ${CC.pct(w.attain)}` } : null);
      };
      const wp = root.querySelector('#wi-prod');
      if (wp) wp.onchange = () => { u.prod = wp.value; u.value = null; CC.render(); };
      const wv = root.querySelector('#wi-val');
      if (wv) wv.oninput = CC.debounce(() => { u.value = CC.n(wv.value); upd(); }, 250);
      const wk = root.querySelector('#wi-k');
      if (wk) wk.oninput = () => { u.k = +wk.value; root.querySelector('#wi-ko').textContent = wk.value; upd(); };
      const g = root.querySelector('#goal');
      if (g) g.oninput = CC.debounce(() => { u.goal = CC.n(g.value); upd(); }, 300);
    }
  };

  CC.act.compPer = el => { CC.ui.comp.off = Math.min(0, CC.ui.comp.off + +el.dataset.d); CC.ui.comp.k = 0; CC.render(); };
  CC.act.compNow = () => { CC.ui.comp.off = 0; CC.render(); };
  CC.act.stubCopy = () => {
    const pr = CC.state.profile;
    const res = CC.compute(CC.period(pr.comp.period, CC.ui.comp.off));
    const L = [`Pay statement, ${res.per.label}`, ''];
    if (res.basePay) L.push(`Base salary: ${CC.money(res.basePay)}`);
    res.lines.forEach(l => L.push(`${CC.fmtDate(l.d.closeDate)} ${l.d.name}: ${CC.money(l.comm + l.spiff)} (${CC.payExplain(l.d)}${l.mult > 1.001 ? ', at ' + CC.dec(l.mult, 2) + 'x' : ''})`));
    res.bonuses.filter(b => b.hit).forEach(b => L.push(`Bonus: ${CC.money(b.amount)}`));
    if (res.drawTopUp) L.push(`Draw top-up: ${CC.money(res.drawTopUp)}`);
    L.push('', `Total: ${CC.money(res.total)}`, `Quota: ${CC.pct(res.attain)}`);
    CC.copy(L.join('\n'), 'Statement copied');
  };
})();
