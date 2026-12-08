/* Comp engine: periods, per-sale commission, accelerators, bonuses, draw, projections */
(function () {
  const CC = window.CC;
  const n = v => CC.n(v);

  CC.period = (kind, offset = 0) => {
    const ref = new Date();
    let y = ref.getFullYear(), m = ref.getMonth(), s, e, label;
    if (kind === 'week') {
      const dow = (ref.getDay() + 6) % 7;
      s = new Date(y, m, ref.getDate() - dow + offset * 7);
      e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
      label = 'Week of ' + s.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } else if (kind === 'year') { y += offset; s = new Date(y, 0, 1); e = new Date(y, 11, 31); label = String(y); }
    else if (kind === 'quarter') {
      let q = Math.floor(m / 3) + offset;
      y += Math.floor(q / 4); q = ((q % 4) + 4) % 4;
      s = new Date(y, q * 3, 1); e = new Date(y, q * 3 + 3, 0); label = `Q${q + 1} ${y}`;
    } else {
      s = new Date(y, m + offset, 1); e = new Date(s.getFullYear(), s.getMonth() + 1, 0);
      label = s.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    }
    const start = CC.ymd(s), end = CC.ymd(e), t = CC.ymd();
    const days = CC.daysBetween(start, end) + 1;
    const elapsed = t < start ? 0 : t > end ? days : CC.daysBetween(start, t) + 1;
    return { kind, offset, start, end, label, days, elapsed, left: days - elapsed, current: t >= start && t <= end };
  };
  CC.periodWord = k => ({ week: 'week', month: 'month', quarter: 'quarter', year: 'year' }[k] || 'month');

  /* The goal period that contains a date */
  CC.periodOf = (kind, ymd) => {
    const d = CC.parse(ymd), t = new Date();
    let off;
    if (kind === 'week') off = Math.floor(CC.daysBetween(CC.period('week', 0).start, ymd) / 7);
    else if (kind === 'year') off = d.getFullYear() - t.getFullYear();
    else if (kind === 'quarter') off = (d.getFullYear() - t.getFullYear()) * 4 + Math.floor(d.getMonth() / 3) - Math.floor(t.getMonth() / 3);
    else off = (d.getFullYear() - t.getFullYear()) * 12 + d.getMonth() - t.getMonth();
    return CC.period(kind, off);
  };

  CC.product = id => {
    const ps = CC.state.profile.comp.products || [];
    return ps.find(p => p.id === id) || ps[0] || null;
  };

  /* What one sale pays before accelerators */
  CC.baseComm = (d, p) => {
    p = p || CC.product(d.productId);
    if (!p) return 0;
    const r = n(p.rate), v = n(d.value), q = n(d.qty) || 1, mo = n(d.monthly), g = n(d.gross);
    let c = 0;
    switch (p.pay) {
      case 'flat': c = r; break;
      case 'pct': c = v * r / 100; break;
      case 'pct_gross': c = g * r / 100; break;
      case 'per_unit': c = q * r; break;
      case 'multiple': c = mo * r; break;
      case 'over_base': c = Math.max(0, v - r * q); break;
    }
    const split = p.split === '' || p.split == null ? 100 : n(p.split);
    c = c * split / 100;
    if (n(p.min) > 0) c = Math.max(c, n(p.min));
    return c;
  };

  /* Plain-language rule for a product */
  CC.ruleText = p => {
    const r = n(p.rate), u = p.unit || 'unit';
    let t = '';
    switch (p.pay) {
      case 'flat': t = `${CC.money(r)} per sale`; break;
      case 'pct': t = `${CC.dec(r, 2)}% of contract value`; break;
      case 'pct_gross': t = `${CC.dec(r, 2)}% of gross profit`; break;
      case 'per_unit': t = `${CC.money(r, { cents: r % 1 !== 0 })} per ${u}`; break;
      case 'multiple': t = `${CC.dec(r, 2)}× the monthly amount`; break;
      case 'over_base': t = `everything above ${CC.money(r, { cents: true })} per ${u}`; break;
    }
    const split = p.split === '' || p.split == null ? 100 : n(p.split);
    if (split !== 100) t += `, you keep ${CC.dec(split, 1)}%`;
    if (n(p.min) > 0) t += `, minimum ${CC.money(n(p.min))}`;
    return t;
  };

  /* Default figures for one sale of a product */
  CC.saleDefaults = p => {
    const q = n(p.qty) || 1, price = n(p.price);
    const monthly = p.recurring ? price * q : 0;
    const value = p.recurring ? monthly * 12 : price * q;
    return { productId: p.id, value, qty: q, monthly, gross: value * n(p.gm) / 100 };
  };
  CC.scaledSale = (p, value) => {
    const d = CC.saleDefaults(p);
    if (value == null || !(d.value > 0)) return d;
    const f = n(value) / d.value;
    return { ...d, value: n(value), monthly: d.monthly * f, gross: d.gross * f };
  };

  CC.contrib = (d, basis) => basis === 'count' ? 1 : basis === 'qty' ? (n(d.qty) || 1) : n(d.value);
  CC.basisLabel = (basis, amount) => {
    const T = CC.T();
    if (basis === 'count') return CC.plural(Math.round(amount * 10) / 10, CC.lc(T.deal));
    if (basis === 'qty') return CC.int(amount) + ' units';
    return CC.money(amount);
  };

  CC.wonIn = (per, deals) => (deals || CC.list('deals')).filter(d => d.stage === 'won' && d.closeDate >= per.start && d.closeDate <= per.end);

  /* Full statement for a period. extra = synthetic sales for what-ifs */
  CC.compute = (per, extra = [], dealsIn) => {
    const pr = CC.state.profile, comp = pr.comp;
    const won = CC.wonIn(per, dealsIn).concat(extra)
      .sort((a, b) => (a.closeDate || '').localeCompare(b.closeDate || '') || (a.created || 0) - (b.created || 0));
    const quota = n(comp.quota);
    const tiers = [{ at: 0, mult: 1 }, ...(comp.tiers || []).filter(t => n(t.at) > 0).map(t => ({ at: n(t.at), mult: n(t.mult) || 1 }))].sort((a, b) => a.at - b.at);
    const multAt = a => { let m = 1; tiers.forEach(t => { if (a >= t.at) m = t.mult; }); return m; };
    let cum = 0;
    const lines = won.map(d => {
      const c = CC.contrib(d, comp.basis);
      const before = quota ? cum / quota * 100 : 0;
      cum += c;
      const after = quota ? cum / quota * 100 : 0;
      let mult = multAt(before);
      if (quota && after > before) {
        let acc = 0;
        tiers.forEach((t, i) => {
          const hi = i + 1 < tiers.length ? tiers[i + 1].at : Infinity;
          acc += Math.max(0, Math.min(after, hi) - Math.max(before, t.at)) * t.mult;
        });
        mult = acc / (after - before);
      }
      const base = CC.baseComm(d);
      return { d, contrib: c, base, mult, comm: base * mult, spiff: n(d.spiff), after };
    });
    const commission = lines.reduce((s, l) => s + l.comm, 0);
    const baseCommission = lines.reduce((s, l) => s + l.base, 0);
    const spiffs = lines.reduce((s, l) => s + l.spiff, 0);
    const attain = quota ? cum / quota * 100 : 0;
    const count = won.length;
    const bonuses = (comp.bonuses || []).filter(b => n(b.at) > 0).map(b => {
      const at = n(b.at), have = b.basis === 'pct' ? attain : count;
      let hitDate = null;
      if (have >= at) {
        for (let i = 0; i < lines.length; i++) {
          if ((b.basis === 'pct' ? lines[i].after : i + 1) >= at) { hitDate = lines[i].d.closeDate || per.end; break; }
        }
      }
      return { ...b, at, amount: n(b.amount), hit: have >= at, hitDate };
    }).sort((a, b) => (a.basis || '').localeCompare(b.basis || '') || a.at - b.at);
    const bonusTotal = bonuses.filter(b => b.hit).reduce((s, b) => s + b.amount, 0);
    const basePay = n(comp.base) * ({ week: 1 / 52, month: 1 / 12, quarter: 1 / 4, year: 1 }[comp.period] || 1 / 12);
    const baseSoFar = per.current ? basePay * per.elapsed / per.days : per.offset < 0 ? basePay : 0;
    const variable = commission + spiffs + bonusTotal;
    /* A draw is an advance against commission: shown on its own, never counted as earnings */
    const draw = comp.hasDraw ? n(comp.draw) : 0;
    const drawOwed = draw > 0 ? Math.max(0, draw - variable) : 0;
    const total = basePay + variable;
    const nextTier = tiers.find(t => t.at > attain && t.at > 0) || null;
    const nextBonus = bonuses.find(b => !b.hit) || null;
    return { per, won, lines, quota, achieved: cum, attain, count, commission, baseCommission, accel: commission - baseCommission, spiffs, bonuses, bonusTotal, basePay, baseSoFar, variable, earned: variable, draw, drawOwed, total, tiers, nextTier, nextBonus, multNow: multAt(attain) };
  };

  /* Run-rate projection: repeat this period's own mix of sales at the current pace */
  CC.project = per => {
    const now = CC.compute(per);
    if (!per.current || per.elapsed < 1 || !now.count) return { ...now, projected: now };
    const pace = per.days / per.elapsed;
    const extraCount = Math.max(0, Math.round(now.count * pace) - now.count);
    const extra = [];
    for (let i = 0; i < extraCount; i++) {
      const src = now.won[i % now.won.length];
      extra.push({ ...src, id: 'proj' + i, closeDate: per.end, created: Date.now() + i, synthetic: true });
    }
    return { ...now, projected: CC.compute(per, extra) };
  };

  CC.synth = (p, value, k, per) => {
    const out = [];
    for (let i = 0; i < k; i++) out.push({ ...CC.scaledSale(p, value), id: 'w' + i, stage: 'won', closeDate: per.end, created: Date.now() + i, synthetic: true });
    return out;
  };

  /* How many more sales of product p (at value) to reach a total pay target */
  CC.salesToGoal = (per, p, value, target) => {
    const now = CC.compute(per);
    if (now.total >= target) return 0;
    if (!p) return null;
    let lo = 0, hi = 1;
    while (CC.compute(per, CC.synth(p, value, hi, per)).total < target) {
      hi *= 2;
      if (hi > 4096) return null;
    }
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (CC.compute(per, CC.synth(p, value, mid, per)).total >= target) hi = mid; else lo = mid;
    }
    return hi;
  };

  /* ---------- pay schedule: when paychecks land ---------- */
  CC.PAYFREQ = [{ v: 'week', l: 'Every week' }, { v: 'biweek', l: 'Every two weeks' }, { v: 'semimonth', l: 'Twice a month (15th and last day)' }, { v: 'month', l: 'Once a month (last day)' }];
  CC.WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  CC.paySched = () => (CC.state.profile.comp.pay || { freq: 'month', weekday: 5, last: '', lag: 0 });
  /* The latest date with this weekday on or before a date */
  CC.lastWeekday = (wd, from = CC.ymd()) => CC.addDays(from, -((CC.parse(from).getDay() - wd + 7) % 7));
  const lastDay = (y, m) => CC.ymd(new Date(y, m + 1, 0));

  CC.paydays = (from, to, p = CC.paySched()) => {
    const out = [];
    if (p.freq === 'week' || p.freq === 'biweek') {
      const step = p.freq === 'week' ? 7 : 14;
      const anchor = p.freq === 'biweek' && /^\d{4}-\d{2}-\d{2}$/.test(p.last || '') ? p.last : CC.lastWeekday(+p.weekday || 0);
      let d = CC.addDays(anchor, Math.floor(CC.daysBetween(anchor, from) / step) * step);
      while (d < from) d = CC.addDays(d, step);
      for (; d <= to; d = CC.addDays(d, step)) out.push(d);
      return out;
    }
    const a = CC.parse(from), b = CC.parse(to);
    for (let y = a.getFullYear(), m = a.getMonth(); y < b.getFullYear() || (y === b.getFullYear() && m <= b.getMonth()); m === 11 ? (y++, m = 0) : m++) {
      const days = p.freq === 'semimonth' ? [CC.ymd(new Date(y, m, 15)), lastDay(y, m)] : [lastDay(y, m)];
      days.forEach(d => { if (d >= from && d <= to) out.push(d); });
    }
    return out;
  };
  /* The work days a payday covers: the period ending on payday */
  CC.payPeriodOf = payday => {
    const p = CC.paySched(), d = CC.parse(payday);
    let start;
    if (p.freq === 'week') start = CC.addDays(payday, -6);
    else if (p.freq === 'biweek') start = CC.addDays(payday, -13);
    else if (p.freq === 'semimonth') start = d.getDate() <= 15 ? CC.ymd(new Date(d.getFullYear(), d.getMonth(), 1)) : CC.ymd(new Date(d.getFullYear(), d.getMonth(), 16));
    else start = CC.ymd(new Date(d.getFullYear(), d.getMonth(), 1));
    return { payday, start, end: payday };
  };
  CC.nextPayday = (from = CC.ymd()) => CC.paydays(from, CC.addDays(from, 45))[0];
  CC.prevPayday = (before = CC.ymd()) => CC.paydays(CC.addDays(before, -45), CC.addDays(before, -1)).pop();
  /* Pay periods: `back` finished ones plus the current one, newest first */
  CC.payPeriods = back => {
    const out = [], next = CC.nextPayday();
    if (!next) return out;
    out.push(CC.payPeriodOf(next));
    let d = next;
    for (let i = 0; i < back; i++) { d = CC.prevPayday(d); if (!d) break; out.push(CC.payPeriodOf(d)); }
    return out;
  };

  /* What each day earned: commission and spiffs on the day of the sale, bonuses on the day they were reached */
  CC.dailyEarnings = (start, end) => {
    const kind = CC.state.profile.comp.period, map = {};
    const add = (day, pay, item) => { const e = map[day] || (map[day] = { amount: 0, items: [] }); e.amount += pay; e.items.push(item); };
    let per = CC.periodOf(kind, start), guard = 0;
    while (per.start <= end && guard++ < 400) {
      const res = CC.compute(per);
      res.lines.forEach(l => { const day = l.d.closeDate; if (day >= start && day <= end) add(day, l.comm + l.spiff, { d: l.d, pay: l.comm + l.spiff, mult: l.mult }); });
      res.bonuses.forEach(b => { if (b.hit && b.hitDate >= start && b.hitDate <= end) add(b.hitDate, b.amount, { bonus: b, pay: b.amount }); });
      per = CC.period(kind, per.offset + 1);
    }
    return map;
  };
  CC.sumDays = map => Object.values(map).reduce((s, e) => s + e.amount, 0);

  /* Expected paycheck for a pay period: salary share plus what the covered days earned */
  CC.payFor = pp => {
    const pr = CC.state.profile, c = pr.comp, p = CC.paySched();
    let range = pp;
    if (p.lag) { const prev = CC.prevPayday(pp.payday); range = prev ? CC.payPeriodOf(prev) : pp; }
    const commission = CC.sumDays(CC.dailyEarnings(range.start, range.end));
    const base = CC.perCheck();
    return { ...pp, range, commission, base, expected: base + commission };
  };
  /* Salary for one paycheck: the exact amount you enter if you have one, else your yearly salary spread over the year */
  CC.perCheck = () => {
    const c = CC.state.profile.comp, p = CC.paySched();
    if (n(c.paycheck) > 0) return n(c.paycheck);
    return n(c.base) / ({ week: 52, biweek: 26, semimonth: 24, month: 12 }[p.freq] || 12);
  };
  /* Salary for the paydays that fall between two dates (inclusive) */
  CC.salaryBetween = (from, to) => CC.perCheck() * CC.paydays(from, to).length;

  /* Ideas for where the next sale pays most, for the current goal period */
  const isExtra = p => /add-?on|accessor|warrant|protect/i.test((p && p.cat) || '');
  CC.focusIdeas = per => {
    const pr = CC.state.profile, ps = (pr.comp.products || []).filter(p => p.name), T = CC.T();
    if (!ps.length || (!per.current && per.offset < 0)) return [];
    const now = CC.compute(per);
    const gain = extra => CC.compute(per, extra).variable - now.variable;
    const ideas = [];
    const one = ps.map(p => ({ p, g: gain(CC.synth(p, null, 1, per)) })).filter(x => x.g > 0).sort((a, b) => b.g - a.g);
    if (!one.length) return [];
    const best = one[0];
    const gap = one.length > 1 ? best.g - one[1].g : 0;
    ideas.push({ key: 'best', title: `One more ${best.p.name}`, gain: best.g, detail: one.length > 1 && gap >= 1 ? `Pays the most per ${CC.lc(T.deal)} right now, about ${CC.money(gap, { cents: false })} more than ${one[1].p.name}.` : `What one more typical ${CC.lc(T.deal)} adds to your pay this ${CC.periodWord(per.kind)}.` });

    const mile = [];
    if (now.nextBonus) mile.push({ kind: 'bonus', b: now.nextBonus, label: `the ${CC.money(now.nextBonus.amount)} bonus` });
    if (now.nextTier) mile.push({ kind: 'tier', t: now.nextTier, label: `${CC.dec(now.nextTier.mult, 2)}× pay` });
    mile.slice(0, 1).forEach(m => {
      let k = null;
      if (m.kind === 'bonus' && m.b.basis !== 'pct') k = Math.max(1, Math.ceil(m.b.at - now.count));
      else {
        const at = m.kind === 'bonus' ? m.b.at : m.t.at;
        for (let i = 1; i <= 200; i++) if (CC.compute(per, CC.synth(best.p, null, i, per)).attain >= at) { k = i; break; }
      }
      if (!k || k > 60) return;
      const g = gain(CC.synth(best.p, null, k, per)), plain = best.g * k, extra = g - plain;
      if (extra < 25) return;
      ideas.push({ key: 'mile', title: `Reach ${m.label}`, gain: extra, detail: `${CC.plural(k, 'more ' + CC.lc(T.deal), 'more ' + CC.lc(T.deals))} like your ${best.p.name} gets you there. That adds ${CC.money(extra, { cents: false })} on top of the ${CC.money(plain, { cents: false })} those ${CC.lc(k === 1 ? T.deal : T.deals)} pay anyway.` });
    });

    const extras = one.filter(x => isExtra(x.p));
    const mains = now.won.filter(d => !isExtra(CC.product(d.productId))).length;
    if (extras.length && mains >= 2) {
      const ad = extras[0].p, k = Math.ceil(mains / 2), g = gain(CC.synth(ad, null, k, per));
      ideas.push({ key: 'attach', title: `Add a ${ad.name} to half your ${CC.lc(T.deals)}`, gain: g, detail: `That's ${k} more, sold alongside the ${mains} ${CC.lc(T.deals)} you already have this ${CC.periodWord(per.kind)}.` });
    }
    return ideas.sort((a, b) => b.gain - a.gain).slice(0, 3);
  };

  /* Open pipeline: what open deals would pay at today's multiplier */
  CC.openDeals = () => CC.list('deals').filter(d => d.stage !== 'won' && d.stage !== 'lost');
})();
