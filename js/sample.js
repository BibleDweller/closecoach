/* Example workspace, only written when the person asks for it */
(function () {
  const CC = window.CC;

  const PEOPLE = ['Dana Whitfield', 'Marcus Ortiz', 'Priya Raman', 'Tom Becker', 'Alicia Gomez', 'Ken Yamada', 'Jordan Ellis', 'Rosa Delgado', 'Will Harper', 'Nina Kowalski', 'Andre Morgan', 'Beth Callahan', 'Omar Haddad', 'Grace Lin', 'Luis Romero', 'Hannah Price', 'Derek Shaw', 'Mei Chen', 'Carla Jensen', 'Sean Murphy', 'Fatima Noor', 'Gary Holt', 'Ivy Brooks', 'Paolo Ricci'];
  const STREETS = ['Larkspur Ln', 'Juniper Ct', 'Ridgeview Dr', 'Old Mill Rd', 'Sycamore St', 'Briar Hollow Way', 'Cedar Bend Dr', 'Westbrook Ave', 'Quail Run', 'Maple Terrace'];
  const COMPANIES = ['Keystone Freight', 'Harbor & Pine Dental Group', 'Brightline Clinics', 'Ostara Foods', 'Calder Robotics', 'Meridian Credit Union', 'Fernway Property Management', 'Tallgrass Logistics', 'Bluewater Staffing', 'Granite Peak Construction', 'Lumen Eye Care', 'Northfield Charter Schools'];
  const TITLES = ['VP Operations', 'Director of IT', 'COO', 'Head of Finance', 'Office Manager', 'Director of Ops'];

  CC.buildSample = () => {
    const pr = CC.state.profile;
    const isB2B = pr.typeId === 'saas';
    let seed = 20261208;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const pick = a => a[Math.floor(rnd() * a.length)];
    const between = (a, b) => a + rnd() * (b - a);
    const today = CC.ymd();
    const per = CC.period(pr.comp.period, 0);
    const prev = CC.period(pr.comp.period, -1);
    const products = pr.comp.products;
    const main = products[0];
    const out = { leads: [], deals: [], quotes: [], notes: [], activity: [] };
    let pi = 0;
    const person = () => PEOPLE[(pi++) % PEOPLE.length];
    const phone = () => `(555) 01${String(Math.floor(between(10, 99)))}-${String(Math.floor(between(1000, 9999)))}`;
    const addr = () => `${Math.floor(between(100, 9800))} ${pick(STREETS)}`;
    const mail = nm => nm.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '') + '@example.com';
    const who = () => {
      if (isB2B) { const c = COMPANIES[(pi) % COMPANIES.length]; const nm = person(); return { name: nm, company: c, title: pick(TITLES) }; }
      return { name: person(), company: '' };
    };
    const sale = p => {
      const d = CC.saleDefaults(p);
      const f = between(0.8, 1.25);
      return { productId: p.id, value: Math.round(d.value * f), qty: Math.round(d.qty * f * 10) / 10 || d.qty, monthly: Math.round(d.monthly * f * 100) / 100, gross: Math.round(d.gross * f) };
    };
    const choose = () => (rnd() < 0.72 ? main : pick(products));
    const dateIn = (a, b) => CC.addDays(a, Math.floor(between(0, Math.max(0, CC.daysBetween(a, b)) + 0.999)));

    // Won this period, a little behind pace
    const goal = CC.n(pr.comp.quota) * (per.elapsed / per.days) * 0.92;
    let got = 0, guard = 0;
    while (got < goal && guard++ < 60) {
      const c = who(), p = choose(), s = sale(p);
      if (pr.comp.basis !== 'count' && p !== main && rnd() < 0.5) continue;
      out.deals.push({ id: CC.uid('d'), name: c.name, company: c.company, ...s, stage: 'won', closeDate: dateIn(per.start, today), notes: '', sample: true });
      got += CC.contrib(s, pr.comp.basis);
    }
    // Last period
    for (let i = 0; i < 4; i++) { const c = who(), p = choose(); out.deals.push({ id: CC.uid('d'), name: c.name, company: c.company, ...sale(p), stage: 'won', closeDate: dateIn(prev.start, prev.end), sample: true }); }
    // Open pipeline
    pr.stages.forEach((st, si) => {
      const k = si === pr.stages.length - 1 ? 2 : 2 + (si % 2);
      for (let i = 0; i < k; i++) {
        const c = who(), p = choose();
        out.deals.push({ id: CC.uid('d'), name: c.name, company: c.company, ...sale(p), stage: st, expected: CC.addDays(today, Math.floor(between(2, 30))), sample: true });
      }
    });
    // Lost
    for (let i = 0; i < 2; i++) { const c = who(), p = choose(); out.deals.push({ id: CC.uid('d'), name: c.name, company: c.company, ...sale(p), stage: 'lost', closeDate: dateIn(per.start, today), lostReason: i ? 'Went with a competitor' : 'Price', sample: true }); }

    // Leads
    const st = pr.leadStatuses, src = pr.leadSources;
    const nexts = [-3, -1, 0, 0, 1, 3, 6, 10, null];
    nexts.forEach((off, i) => {
      const c = who();
      out.leads.push({
        id: CC.uid('l'), name: c.name, company: c.company, title: c.title || '', phone: phone(), email: mail(c.name), address: isB2B ? '' : addr(),
        status: st[Math.min(i % (st.length - 1), st.length - 2)], temp: ['hot', 'warm', 'cold'][i % 3], source: src[i % src.length],
        next: off == null ? '' : CC.addDays(today, off), value: Math.round(CC.saleDefaults(main).value * (0.72 + ((i * 37) % 11) / 18) / 10) * 10, notes: i === 0 ? 'Asked to come back when both decision makers are home.' : '', sample: true
      });
    });

    // Quotes
    const lead0 = out.leads[2];
    const qItems = products.slice(0, Math.min(products.length, 2)).map(p => ({ desc: p.name, qty: CC.n(p.qty) || 1, unit: p.unit || '', price: CC.n(p.price), recurring: !!p.recurring, productId: p.id }));
    out.quotes.push({ id: CC.uid('q'), number: 'Q-' + (pr.quoteSeq++), customer: lead0.name, company: lead0.company, email: lead0.email, phone: lead0.phone, address: lead0.address, leadId: lead0.id, items: qItems, discount: 0, discountType: 'amt', tax: 0, valid: CC.addDays(today, pr.quote.valid || 14), terms: pr.quote.terms, status: 'sent', date: CC.addDays(today, -2), sample: true });
    const lead1 = out.leads[4];
    out.quotes.push({ id: CC.uid('q'), number: 'Q-' + (pr.quoteSeq++), customer: lead1.name, company: lead1.company, email: lead1.email, phone: lead1.phone, address: lead1.address, leadId: lead1.id, items: qItems.slice(0, 1), discount: 5, discountType: 'pct', tax: 0, valid: CC.addDays(today, pr.quote.valid || 14), terms: pr.quote.terms, status: 'draft', date: today, sample: true });

    // Notes
    const ob = CC.preset(pr.typeId).objections[0];
    out.notes.push({ id: CC.uid('n'), title: 'Objection I keep hearing', body: `"${ob.text}"\n\nWhat worked today: ${ob.answer}\n\nNext time: ask one more question before answering.`, tags: ['Objection'], pinned: true, sample: true });
    out.notes.push({ id: CC.uid('n'), title: `Debrief: ${out.leads[0].name}`, body: 'Good rapport. They lit up when we talked about the monthly number.\nMissed: never asked who else is involved.\nNext step: follow up Thursday with both of them.', tags: ['Debrief'], linkType: 'lead', linkId: out.leads[0].id, sample: true });
    out.notes.push({ id: CC.uid('n'), title: 'Opening line to test', body: 'Lead with a question about them, not the product. Keep the first 10 seconds about their day.', tags: ['Script'], sample: true });

    // Activity, last 14 days
    const keys = pr.activity.map(a => a.k);
    const base = [42, 14, 4, 3];
    for (let i = 13; i >= 0; i--) {
      const day = CC.addDays(today, -i);
      const wd = CC.parse(day).getDay();
      if (wd === 0) continue;
      const counts = {};
      keys.forEach((k, j) => (counts[k] = Math.max(0, Math.round((base[j] || 3) * between(0.6, 1.3) * (isB2B && j === 0 ? 1.4 : 1)))));
      if (i === 0) keys.forEach((k, j) => (counts[k] = Math.round(counts[k] * 0.45)));
      out.activity.push({ id: day, date: day, counts, sample: true });
    }
    return out;
  };

  CC.loadSample = () => {
    const s = CC.buildSample();
    Object.keys(s).forEach(k => s[k].forEach(it => CC.put(k, it)));
    CC.saveProfile();
  };
  CC.removeSample = () => {
    let n = 0;
    CC.KINDS.forEach(k => CC.list(k).forEach(it => { if (it.sample) { CC.del(k, it.id); n++; } }));
    return n;
  };
})();
