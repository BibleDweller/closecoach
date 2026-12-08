/* Comp: the quota scale, a pay statement, what-if and income-goal calculators */
(function () {
  const CC = window.CC, E = CC.esc;
  CC.ui.comp = { tab: 'statement', off: 0, prod: null, k: 0, value: null, goal: null, cal: 0, day: null };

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
    res.bonuses.filter(b => b.hit).forEach(b => rows.push(`<tr><td>Bonus</td><td class="muted">${b.basis === 'pct' ? `Reached ${CC.pct(b.at)} of ${CC.lc(CC.T().quota)}` : `${CC.plural(b.at, CC.lc(T.deal))} in the ${CC.periodWord(pr.comp.period)}`}</td><td class="num">${CC.money(b.amount)}</td></tr>`));
    return `<div class="tbl-wrap"><table class="tbl stub stack tf"><thead><tr><th>Item</th><th>How it's figured</th><th class="num">Amount</th></tr></thead>
      <tbody>${rows.join('') || `<tr><td colspan="3" class="muted">Nothing ${E(CC.lc(T.won))} in ${E(res.per.label)} yet.</td></tr>`}</tbody>
      <tfoot>${res.accel > 0.5 ? `<tr class="sub-t"><td colspan="2">Of which accelerators added</td><td class="num">${CC.money(res.accel)}</td></tr>` : ''}<tr><td colspan="2">Total for ${E(res.per.label)}</td><td class="num">${CC.money(res.total)}</td></tr></tfoot></table></div>${drawNote(res)}`;
  }

  function drawNote(res) {
    if (!(res.draw > 0)) return '';
    return `<div class="draw-note"><b>Draw advance: ${CC.money(res.draw)}</b> <span>${res.drawOwed > 0
      ? `Your commission covers ${CC.money(res.draw - res.drawOwed)} of it so far. The other ${CC.money(res.drawOwed)} is an advance you pay back from future commission, so it is not counted as earnings.`
      : `Your commission covers it in full, so nothing is owed back.`}</span></div>`;
  }

  function focusList(per) {
    const ideas = CC.focusIdeas(per);
    if (!ideas.length) return '';
    return `<section class="panel" aria-labelledby="fxH"><header class="ph"><h2 id="fxH">Where to focus</h2></header>
      <ol class="focus">${ideas.map(i => `<li><div><span class="fx-t">${E(i.title)}</span><span class="fx-d">${E(i.detail)}</span></div><span class="fx-g">+${CC.money(i.gain)}</span></li>`).join('')}</ol></section>`;
  }

  function rateCard() {
    const pr = CC.state.profile;
    return `<ul class="ratecard">${pr.comp.products.map(p => {
      const s = CC.saleDefaults(p);
      return `<li><span class="rc-n">${E(p.name)}${p.cat ? `<small>${E(p.cat)}</small>` : ''}</span><span class="rc-r">${E(CC.ruleText(p))}</span><span class="rc-x">A typical one pays <b>${CC.money(CC.baseComm(s, p))}</b></span></li>`;
    }).join('')}</ul>`;
  }

  function whatOut(res, p, k) {
    const u = CC.ui.comp, T = CC.T(), per = res.per;
    if (!p) return '';
    const what = k ? CC.compute(per, CC.synth(p, u.value, k, per)) : null;
    if (what) return `<span class="ro-l">You'd earn</span><span class="ro-v">${CC.money(what.total)}</span><span class="calc-d">${CC.money(what.total - res.total)} more, ${CC.pct(what.attain)} of ${CC.lc(CC.T().quota)}${what.multNow > 1 ? `, paid at ${CC.dec(what.multNow, 2)}× by the end` : ''}.</span>`;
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
    if (need === 0) return `<span class="ro-v sm">Already there</span><span class="calc-d">Your pay for ${E(per.label)} is ${CC.money(res.total)}.</span>`;
    if (need == null) return `<span class="ro-v sm">Out of reach</span><span class="calc-d">That goal needs more than 4,000 more ${E(T.deals.toLowerCase())} at this value.</span>`;
    return `<span class="ro-l">You need</span><span class="ro-v">${CC.int(need)} more</span><span class="calc-d">${E(p.name)} at ${CC.money(u.value)} each${paceText(need, per)}.</span>`;
  }

  /* ---------- payday helpers shared with Today ---------- */
  CC.paydayInfo = () => {
    const next = CC.nextPayday();
    if (!next) return null;
    const t = CC.ymd(), pp = CC.payPeriodOf(next), pay = CC.payFor(pp);
    let pace = null;
    if (!CC.paySched().lag && t >= pp.start) {
      const el = CC.daysBetween(pp.start, t) + 1, tot = CC.daysBetween(pp.start, pp.end) + 1;
      if (pay.commission > 0 && el < tot) pace = pay.base + pay.commission * tot / el;
    }
    return { next, daysTo: CC.daysBetween(t, next), pp, pay, pace };
  };
  CC.inDays = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;

  /* ---------- tabs ---------- */
  const TABS = [['statement', 'Statement'], ['calendar', 'Calendar'], ['pay', 'Paychecks']];

  function statementTab(root, pr, T, u) {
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
    return { per, res, p, k, what, html: `
      <div class="period-nav"><button type="button" class="icon-btn" data-act="compPer" data-d="-1" aria-label="Previous">${CC.icon('left')}</button><h2>${E(per.label)}</h2><button type="button" class="icon-btn" data-act="compPer" data-d="1" aria-label="Next" ${u.off >= 0 ? 'disabled' : ''}>${CC.icon('right')}</button>${u.off ? `<button type="button" class="link-btn" data-act="compNow">Back to this ${E(CC.periodWord(per.kind))}</button>` : ''}</div>
      <section class="panel instrument">${CC.gaugeHead(res)}<div class="gauge" id="gauge"></div>${CC.nextLine(res)}</section>
      <div class="cols-2-1 top">
        <section class="panel"><header class="ph"><h2>Pay statement</h2><button type="button" class="ph-link" data-act="stubCopy">Copy</button></header>${statement(res)}</section>
        <div class="stack-col">
          ${per.current ? focusList(per) : ''}
          <section class="panel calc" aria-labelledby="wiH"><header class="ph"><h2 id="wiH">What if you close more</h2></header>
            ${p ? `<div class="form">
              ${CC.field('Product', `<select id="wi-prod">${CC.opts(prods.map(x => ({ v: x.id, l: x.name })), u.prod)}</select>`)}
              ${CC.field('Typical sale value', `<input id="wi-val" inputmode="decimal" value="${E(u.value)}">`)}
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
        ${(pr.comp.tiers || []).length || (pr.comp.bonuses || []).length || (pr.comp.hasDraw && CC.n(pr.comp.draw)) || CC.n(pr.comp.base) ? `<ul class="plan-facts">
          ${(pr.comp.tiers || []).filter(t => CC.n(t.at) > 0).map(t => `<li>From ${CC.pct(t.at)} of ${CC.lc(T.quota)}, every ${E(CC.lc(T.deal))} pays ${CC.dec(t.mult, 2)}×</li>`).join('')}
          ${(pr.comp.bonuses || []).filter(b => CC.n(b.at) > 0).map(b => `<li>${CC.money(b.amount)} bonus at ${b.basis === 'pct' ? CC.pct(b.at) + ' of ' + CC.lc(T.quota) : CC.plural(CC.n(b.at), CC.lc(T.deal))}</li>`).join('')}
          ${CC.n(pr.comp.base) ? `<li>Base salary ${CC.money(pr.comp.base)} a year</li>` : ''}
          ${pr.comp.hasDraw && CC.n(pr.comp.draw) ? `<li>Draw of ${CC.money(pr.comp.draw)} a ${E(CC.periodWord(pr.comp.period))}, paid back from commission</li>` : ''}
        </ul>` : ''}</section>` };
  }

  function calendarTab(pr, u) {
    const ref = new Date(), first = new Date(ref.getFullYear(), ref.getMonth() + u.cal, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const start = CC.ymd(first), end = CC.ymd(last), t = CC.ymd();
    const days = CC.dailyEarnings(start, end);
    const pds = CC.paydays(start, end);
    const paydays = new Set(pds);
    const checks = CC.state.paychecks || {};
    const vals = Object.values(days).map(e => e.amount);
    const max = Math.max(0, ...vals), total = vals.reduce((a, b) => a + b, 0);
    const selling = Object.keys(days).filter(k => days[k].amount > 0);
    const bestKey = selling.slice().sort((a, b) => days[b].amount - days[a].amount)[0];
    const label = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const lead = (first.getDay() + 6) % 7;
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(null);
    for (let d = 1; d <= last.getDate(); d++) cells.push(CC.ymd(new Date(first.getFullYear(), first.getMonth(), d)));
    while (cells.length % 7) cells.push(null);
    const heat = a => !(a > 0) || !max ? '' : ` h${Math.min(4, 1 + Math.floor(a / max * 3.999))}`;
    let grid = '';
    for (let r = 0; r < cells.length / 7; r++) {
      const wk = cells.slice(r * 7, r * 7 + 7);
      const wsum = wk.reduce((s, k) => s + (k && days[k] ? days[k].amount : 0), 0);
      grid += wk.map(k => {
        if (!k) return '<div class="cd empty" aria-hidden="true"></div>';
        const a = days[k] ? days[k].amount : 0, dn = CC.parse(k).getDate();
        const pay = paydays.has(k);
        const cls = `cd${heat(a)}${k === t ? ' today' : ''}${k > t ? ' future' : ''}${u.day === k ? ' sel' : ''}${pay ? ' is-pay' : ''}`;
        const lbl = `${CC.fmtDate(k, { weekday: 'long', month: 'long', day: 'numeric' })}: ${a ? CC.money(a) + ' in commission' : 'no commission'}${pay ? ', payday' : ''}`;
        return `<button type="button" class="${cls}" data-act="calDay" data-d="${k}" aria-label="${E(lbl)}" aria-pressed="${u.day === k}">
          <span class="cd-top"><span class="cd-n">${dn}</span>${pay ? '<span class="cd-p" aria-hidden="true" title="Payday">$</span>' : ''}</span>
          <span class="cd-v">${a ? CC.money(a, { cents: false }) : '<span class="cd-z">–</span>'}</span></button>`;
      }).join('') + `<div class="cd wk"><span class="cd-n">Week</span><span class="cd-v">${wsum ? CC.money(wsum, { cents: false }) : '<span class="cd-z">–</span>'}</span></div>`;
    }
    const sel = u.day && u.day >= start && u.day <= end ? u.day : null;
    const se = sel && days[sel];
    const salary = CC.salaryBetween(start, end);
    /* Each payday this month: what it covers, commission, salary, and what was actually paid */
    const pdRows = pds.map(d => {
      const pp = CC.payFor(CC.payPeriodOf(d)), rec = checks['pc-' + d];
      const actual = rec && rec.actual !== '' && rec.actual != null ? CC.n(rec.actual) : null;
      const future = d > t;
      return `<li><span class="pd-when"><b>${E(CC.fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' }))}</b><span class="muted">covers ${E(CC.fmtDate(pp.range.start))} to ${E(CC.fmtDate(pp.range.end))}</span></span>
        <span class="pd-amt"><span>${CC.money(pp.commission, { cents: false })} commission</span>${pp.base > 0 ? `<span>${CC.money(pp.base, { cents: false })} salary</span>` : ''}</span>
        <span class="pd-tot">${future || actual == null ? `<span class="muted">${future ? 'Expected' : 'Not entered'}</span> ${CC.money(pp.expected, { cents: false })}` : `Paid ${CC.money(actual, { cents: false })}`}</span></li>`;
    }).join('');
    const nextPay = CC.nextPayday(t);
    const nextInfo = nextPay && CC.payFor(CC.payPeriodOf(nextPay));
    return `<div class="period-nav"><button type="button" class="icon-btn" data-act="calMonth" data-d="-1" aria-label="Previous month">${CC.icon('left')}</button><h2>${E(label)}</h2><button type="button" class="icon-btn" data-act="calMonth" data-d="1" aria-label="Next month" ${u.cal >= 0 ? 'disabled' : ''}>${CC.icon('right')}</button>${u.cal ? '<button type="button" class="link-btn" data-act="calNow">Back to this month</button>' : ''}</div>
      <section class="panel pnl">
        <div class="readouts cal-ro">
          <div class="ro big"><span class="ro-l">Commission in ${E(label)}</span><span class="ro-v">${CC.money(total)}</span></div>
          <div class="ro"><span class="ro-l">Salary on paydays</span><span class="ro-v sm">${salary > 0 ? CC.money(salary, { cents: false }) : 'None'}</span></div>
          <div class="ro"><span class="ro-l">Best day</span><span class="ro-v sm">${bestKey ? `${CC.money(days[bestKey].amount, { cents: false })}, ${E(CC.fmtDate(bestKey))}` : 'None yet'}</span></div>
          <div class="ro"><span class="ro-l">Days with sales</span><span class="ro-v sm">${selling.length}</span></div>
          <div class="ro"><span class="ro-l">Average on those days</span><span class="ro-v sm">${selling.length ? CC.money(total / selling.length, { cents: false }) : '–'}</span></div>
        </div>
        <div class="cal" role="group" aria-label="Commission by day, ${E(label)}">
          ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Week'].map(d => `<div class="ch">${d}</div>`).join('')}
          ${grid}
        </div>
        <p class="hint cal-key"><span class="key-p" aria-hidden="true">$</span> Payday. Each day shows the commission you earned that day. Salary is paid separately and counted on paydays.</p>
      </section>
      <div class="cols-2-1 top">
        <section class="panel" aria-labelledby="pdlH"><header class="ph"><h2 id="pdlH">Paydays this month</h2><a class="ph-link" href="#comp" data-act="compTab" data-v="pay">Enter paychecks</a></header>
          ${pds.length ? `<ul class="pd-list">${pdRows}</ul>` : '<p class="empty-s">No paydays fall in this month.</p>'}
        </section>
        <section class="panel" aria-labelledby="nxH"><header class="ph"><h2 id="nxH">Next payday</h2></header>
          ${nextInfo ? `<div class="pd-d"><span class="pd-date">${E(CC.fmtDate(nextPay, { weekday: 'short', month: 'short', day: 'numeric' }))}</span><span class="pd-in">${E(CC.inDays(CC.daysBetween(t, nextPay)))}</span></div>
          <dl class="pd-l"><div><dt>Commission so far</dt><dd class="money">${CC.money(nextInfo.commission, { cents: false })}</dd></div>${nextInfo.base > 0 ? `<div><dt>Salary</dt><dd>${CC.money(nextInfo.base, { cents: false })}</dd></div>` : ''}<div><dt>Expected</dt><dd>${CC.money(nextInfo.expected, { cents: false })}</dd></div></dl>
          <p class="hint">Covers ${E(CC.fmtDate(nextInfo.range.start))} to ${E(CC.fmtDate(nextInfo.range.end))}.</p>` : '<p class="empty-s">Set how often you are paid in Your plan to see paydays here.</p>'}
        </section>
      </div>
      ${sel ? `<section class="panel" aria-live="polite"><header class="ph"><h2>${E(CC.fmtDate(sel, { weekday: 'long', month: 'long', day: 'numeric' }))}</h2><span class="ph-meta">${se ? CC.money(se.amount) : '$0'}</span></header>
        ${se ? `<ul class="day-list">${se.items.map(i => i.bonus
          ? `<li><span>Bonus reached</span><b>${CC.money(i.pay)}</b></li>`
          : `<li><button type="button" class="cell-link" data-act="openDeal" data-id="${E(i.d.id)}">${E(i.d.name || 'Sale')}</button><span class="muted">${E((CC.product(i.d.productId) || {}).name || '')}${i.mult > 1.001 ? `, at ${CC.dec(i.mult, 2)}×` : ''}</span><b>${CC.money(i.pay)}</b></li>`).join('')}</ul>`
          : `<p class="muted">Nothing earned this day.</p>`}</section>` : ''}`;
  }

  function payTab(pr, T) {
    const info = CC.paydayInfo();
    const sched = CC.paySched();
    const freq = (CC.PAYFREQ.find(f => f.v === sched.freq) || CC.PAYFREQ[3]).l.replace(/ \(.*\)$/, '');
    const periods = CC.payPeriods(6);
    const checks = CC.state.paychecks || {};
    const rows = periods.map((pp, i) => {
      const pay = CC.payFor(pp), rec = checks['pc-' + pp.payday], future = pp.payday > CC.ymd();
      const actual = rec && rec.actual !== '' && rec.actual != null ? CC.n(rec.actual) : null;
      const diff = actual == null ? null : actual - pay.expected;
      const dTxt = diff == null ? '' : Math.abs(diff) < 1 ? '<span class="ok">Matches</span>' : diff < 0 ? `<span class="short">${CC.money(-diff)} short</span>` : `<span class="over">${CC.money(diff)} over</span>`;
      return `<tr${i === 0 ? ' class="cur"' : ''}><td>${E(CC.fmtDate(pp.payday, { weekday: 'short', month: 'short', day: 'numeric' }))}${i === 0 ? `<span class="cell-sub">Next, ${CC.inDays(info.daysTo)}</span>` : ''}</td>
        <td class="muted">${E(CC.fmtDate(pay.range.start))} to ${E(CC.fmtDate(pay.range.end))}</td>
        <td class="num">${CC.money(pay.expected)}${pay.base > 0 ? `<span class="cell-sub">${CC.money(pay.base)} salary</span>` : ''}</td>
        <td class="num">${future ? '<span class="muted">Not paid yet</span>' : `<label class="vh-only" for="pc-${pp.payday}">Paid on ${E(CC.fmtDate(pp.payday))}</label><input class="pc-in" id="pc-${pp.payday}" data-pay="${pp.payday}" inputmode="decimal" placeholder="Amount" value="${actual == null ? '' : E(actual)}">`}</td>
        <td class="num pc-diff">${dTxt}</td></tr>`;
    }).join('');
    const check = CC.perCheck ? (CC.state.profile.comp.paycheck || '') : '';
    const salaryCard = `<section class="panel salary-card"><header class="ph"><h2>Your paycheck</h2><a class="ph-link" href="#profile">Pay schedule</a></header>
        <p class="hint">If you get a base check, type exactly what it is. CloseCoach adds it to every payday and checks it against what you're paid below.</p>
        <label class="field sal-f"><span class="lbl">Salary per paycheck <span class="opt">${E(freq)}</span></span><input id="pay-check" inputmode="decimal" value="${E(check)}" placeholder="None"></label></section>`;
    return `${salaryCard}${info ? `<section class="panel payday-card">
        <div class="readouts">
          <div class="ro big"><span class="ro-l">Next payday, ${E(CC.fmtDate(info.next, { weekday: 'long', month: 'short', day: 'numeric' }))}</span><span class="ro-v">${CC.money(info.pay.expected)}</span><span class="ro-x">expected so far, ${E(CC.inDays(info.daysTo))}</span></div>
          ${info.pace ? `<div class="ro"><span class="ro-l">At your pace</span><span class="ro-v sm">${CC.money(info.pace, { cents: false })}</span></div>` : ''}
          <div class="ro"><span class="ro-l">Covers</span><span class="ro-v sm">${E(CC.fmtDate(info.pay.range.start))} to ${E(CC.fmtDate(info.pay.range.end))}</span></div>
          <div class="ro"><span class="ro-l">You're paid</span><span class="ro-v sm">${E(freq)}</span></div>
        </div></section>` : ''}
      <section class="panel flush"><header class="ph pad"><h2>Check your paychecks</h2><a class="ph-link" href="#profile">Pay schedule</a></header>
        <p class="hint pad">Type what each paycheck actually paid. CloseCoach compares it with what your plan says you earned${sched.lag ? ' in the period before, since your commission is paid one payday late' : ''}, so you can spot a missed ${E(CC.lc(T.deal))} or a wrong rate.</p>
        <div class="tbl-wrap"><table class="tbl stack tf pc-tbl"><thead><tr><th>Payday</th><th>Work counted</th><th class="num">Expected</th><th class="num">Paid</th><th class="num">Difference</th></tr></thead><tbody>${rows}</tbody></table></div>
      </section>`;
  }

  CC.views.comp = {
    render(root) {
      const pr = CC.state.profile, T = CC.T(), u = CC.ui.comp;
      const sched = CC.paySched();
      const freq = (CC.PAYFREQ.find(f => f.v === sched.freq) || CC.PAYFREQ[3]).l.replace(/ \(.*\)$/, '').toLowerCase();
      const top = `<header class="vh"><div><h1>Comp</h1><p class="sub">${E(CC.preset(pr.typeId).name)}, ${E(CC.lc(T.quota))} ${E(CC.basisLabel(pr.comp.basis, CC.n(pr.comp.quota)))} a ${E(CC.periodWord(pr.comp.period))}, paid ${E(freq)}.</p></div>
        <div class="vh-a"><div class="seg sm" role="tablist" aria-label="Comp views">${TABS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${u.tab === k}" class="${u.tab === k ? 'on' : ''}" data-act="compTab" data-v="${k}">${l}</button>`).join('')}</div>
        <a class="btn" href="#profile">Edit your plan</a></div></header>`;
      if (u.tab === 'calendar') { root.innerHTML = top + calendarTab(pr, u); return; }
      if (u.tab === 'pay') {
        root.innerHTML = top + payTab(pr, T);
        const pc = root.querySelector('#pay-check');
        if (pc) pc.addEventListener('change', () => { CC.state.profile.comp.paycheck = CC.n(pc.value); CC.saveProfile(); CC.render(); });
        root.querySelectorAll('.pc-in').forEach(inp => {
          inp.addEventListener('change', () => {
            const id = 'pc-' + inp.dataset.pay, v = inp.value.trim();
            const rec = (CC.state.paychecks || {})[id] || { id, payday: inp.dataset.pay };
            rec.actual = v === '' ? '' : CC.n(v);
            CC.put('paychecks', rec);
            CC.render();
          });
        });
        return;
      }
      const st = statementTab(root, pr, T, u);
      const { per, res, p, what, k } = st;
      root.innerHTML = top + st.html;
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

  CC.act.compTab = el => { CC.ui.comp.tab = el.dataset.v; if (location.hash !== '#comp') location.hash = 'comp'; else CC.render(); };
  CC.act.calMonth = el => { CC.ui.comp.cal = Math.min(0, CC.ui.comp.cal + +el.dataset.d); CC.ui.comp.day = null; CC.render(); };
  CC.act.calNow = () => { CC.ui.comp.cal = 0; CC.ui.comp.day = null; CC.render(); };
  CC.act.calDay = el => { CC.ui.comp.day = CC.ui.comp.day === el.dataset.d ? null : el.dataset.d; CC.render(); };
  CC.act.compPer = el => { CC.ui.comp.off = Math.min(0, CC.ui.comp.off + +el.dataset.d); CC.ui.comp.k = 0; CC.render(); };
  CC.act.compNow = () => { CC.ui.comp.off = 0; CC.render(); };
  CC.act.stubCopy = () => {
    const pr = CC.state.profile;
    const res = CC.compute(CC.period(pr.comp.period, CC.ui.comp.off));
    const L = [`Pay statement, ${res.per.label}`, ''];
    if (res.basePay) L.push(`Base salary: ${CC.money(res.basePay)}`);
    res.lines.forEach(l => L.push(`${CC.fmtDate(l.d.closeDate)} ${l.d.name}: ${CC.money(l.comm + l.spiff)} (${CC.payExplain(l.d)}${l.mult > 1.001 ? ', at ' + CC.dec(l.mult, 2) + 'x' : ''})`));
    res.bonuses.filter(b => b.hit).forEach(b => L.push(`Bonus: ${CC.money(b.amount)}`));
    if (res.draw > 0) L.push(`Draw advance: ${CC.money(res.draw)}${res.drawOwed > 0 ? ` (${CC.money(res.drawOwed)} owed back from future commission)` : ' (covered)'}`);
    L.push('', `Total: ${CC.money(res.total)}`, `${CC.T().quota}: ${CC.pct(res.attain)}`);
    CC.copy(L.join('\n'), 'Statement copied');
  };
})();
