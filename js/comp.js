/* Comp engine: periods, per-sale commission, accelerators, bonuses, draw, projections */
(function () {
  const CC = window.CC;
  const n = v => CC.n(v);

  CC.period = (kind, offset = 0) => {
    const ref = new Date();
    let y = ref.getFullYear(), m = ref.getMonth(), s, e, label;
    if (kind === 'year') { y += offset; s = new Date(y, 0, 1); e = new Date(y, 11, 31); label = String(y); }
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
  CC.periodWord = k => ({ month: 'month', quarter: 'quarter', year: 'year' }[k] || 'month');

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
      const have = b.basis === 'pct' ? attain : count;
      return { ...b, at: n(b.at), amount: n(b.amount), hit: have >= n(b.at) };
    }).sort((a, b) => (a.basis || '').localeCompare(b.basis || '') || a.at - b.at);
    const bonusTotal = bonuses.filter(b => b.hit).reduce((s, b) => s + b.amount, 0);
    const basePay = n(comp.base) * ({ month: 1 / 12, quarter: 1 / 4, year: 1 }[comp.period] || 1 / 12);
    const variable = commission + spiffs + bonusTotal;
    const draw = n(comp.draw);
    const drawTopUp = draw > 0 ? Math.max(0, draw - variable) : 0;
    const total = basePay + variable + drawTopUp;
    const nextTier = tiers.find(t => t.at > attain && t.at > 0) || null;
    const nextBonus = bonuses.find(b => !b.hit) || null;
    return { per, won, lines, quota, achieved: cum, attain, count, commission, baseCommission, accel: commission - baseCommission, spiffs, bonuses, bonusTotal, basePay, variable, draw, drawTopUp, total, tiers, nextTier, nextBonus, multNow: multAt(attain) };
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

  /* Open pipeline: what open deals would pay at today's multiplier */
  CC.openDeals = () => CC.list('deals').filter(d => d.stage !== 'won' && d.stage !== 'lost');
})();
