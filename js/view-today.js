/* Today: quota instrument, pace, activity counters, what needs doing */
(function () {
  const CC = window.CC, E = CC.esc;

  function greeting() {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }

  CC.nextLine = res => {
    const pr = CC.state.profile, T = CC.T(), parts = [];
    const b = res.nextBonus;
    if (b) {
      if (b.basis === 'pct') parts.push(`${CC.dec(b.at - res.attain, 1)} points to the ${CC.money(b.amount)} bonus`);
      else parts.push(`${CC.plural(b.at - res.count, CC.lc(T.deal))} more to the ${CC.money(b.amount)} bonus`);
    }
    const t = res.nextTier;
    if (t && res.quota) {
      const need = (t.at / 100) * res.quota - res.achieved;
      parts.push(`${CC.dec(t.mult, 2)}× pay starts in ${CC.basisLabel(pr.comp.basis, Math.max(0, need))}`);
    } else if (res.multNow > 1) parts.push(`You're earning ${CC.dec(res.multNow, 2)}× on every ${CC.lc(T.deal)} now`);
    if (res.count) parts.push(`average ${CC.money(res.commission / res.count)} per ${CC.lc(T.deal)}`);
    return parts.length ? `<p class="nextline">${parts.map(E).join('<span class="sep" aria-hidden="true"></span>')}</p>` : '';
  };

  function paceFinding(res) {
    const per = res.per;
    if (!res.quota) return 'Your year so far';
    if (!per.current) return `Finished ${per.label} at ${CC.pct(res.attain)} of quota`;
    const expected = per.elapsed / per.days * 100;
    const diff = res.attain - expected;
    if (res.attain >= 100) return `Quota hit with ${CC.plural(per.left, 'day')} to spare`;
    if (diff >= 2) return `${CC.dec(diff, 0)} points ahead of pace`;
    if (diff <= -2) return `${CC.dec(-diff, 0)} points behind pace`;
    return 'Right on pace for quota';
  }

  function counters() {
    const pr = CC.state.profile, day = CC.ymd();
    const rec = CC.state.activity[day] || { id: day, date: day, counts: {} };
    const sold = CC.list('deals').filter(d => d.stage === 'won' && d.closeDate === day).length;
    const tiles = pr.activity.map(a => `<div class="ctr" data-k="${E(a.k)}">
        <span class="ctr-l">${E(a.l)}</span>
        <span class="ctr-v" aria-live="polite">${CC.int(rec.counts[a.k] || 0)}</span>
        <span class="ctr-b"><button type="button" class="icon-btn sm" data-act="ctr" data-k="${E(a.k)}" data-d="-1" aria-label="Subtract one ${E(a.l)}">−</button><button type="button" class="btn sm" data-act="ctr" data-k="${E(a.k)}" data-d="1" aria-label="Add one ${E(a.l)}">${CC.icon('plus')}</button></span>
      </div>`).join('');
    // 14-day funnel
    const from = CC.addDays(day, -13);
    const sums = {};
    CC.list('activity').filter(r => r.date >= from && r.date <= day).forEach(r => pr.activity.forEach(a => (sums[a.k] = (sums[a.k] || 0) + (CC.n(r.counts && r.counts[a.k])))));
    const sales = CC.list('deals').filter(d => d.stage === 'won' && d.closeDate >= from && d.closeDate <= day).length;
    const rows = pr.activity.map(a => ({ l: a.l, v: sums[a.k] || 0 })).concat([{ l: CC.T().deals + ' closed', v: sales, strong: true }]);
    const top = Math.max(1, ...rows.map(r => r.v));
    const first = rows[0];
    const ratio = sales && first.v ? `${CC.dec(first.v / sales, 0)} ${CC.lc(first.l)} per ${CC.lc(CC.T().deal)}` : '';
    const funnel = rows.map((r, i) => {
      const conv = i && rows[i - 1].v ? CC.pct(r.v / rows[i - 1].v * 100) : '';
      return `<div class="fn-row${r.strong ? ' strong' : ''}"><span class="fn-l">${E(r.l)}</span><span class="fn-bar"><span style="width:${(r.v / top * 100).toFixed(1)}%"></span></span><span class="fn-v">${CC.int(r.v)}</span><span class="fn-c">${conv}</span></div>`;
    }).join('');
    return `<div class="ctrs">${tiles}</div>
      <div class="funnel"><div class="funnel-h"><h3>Last 14 days</h3>${ratio ? `<span class="pill">${E(ratio)}</span>` : ''}</div>${funnel}
      ${sold ? `<p class="hint">${CC.plural(sold, CC.lc(CC.T().deal))} closed today counts from your ${E(CC.T().deals.toLowerCase())}.</p>` : ''}</div>`;
  }

  CC.act.ctr = el => {
    const day = CC.ymd(), k = el.dataset.k, d = +el.dataset.d;
    const rec = CC.state.activity[day] || { id: day, date: day, counts: {} };
    rec.counts = { ...(rec.counts || {}) };
    rec.counts[k] = Math.max(0, (rec.counts[k] || 0) + d);
    CC.put('activity', rec, { delay: 800 });
    const tile = el.closest('.ctr');
    if (tile) {
      tile.querySelector('.ctr-v').textContent = CC.int(rec.counts[k]);
      if (d > 0) { tile.classList.remove('bump'); void tile.offsetWidth; tile.classList.add('bump'); }
    }
    clearTimeout(CC._ctrT);
    CC._ctrT = setTimeout(() => { const f = document.querySelector('#ctrPanel'); if (f && CC.current === 'today') { f.innerHTML = counters(); } }, 1200);
  };

  function followUps() {
    const t = CC.ymd();
    const due = CC.list('leads').filter(l => l.next && l.next <= t).sort((a, b) => a.next.localeCompare(b.next));
    if (!due.length) return `<p class="empty-s">Nothing due today. Set follow-up dates on your leads and they'll line up here.</p>`;
    return `<ul class="rows">${due.slice(0, 7).map(l => `<li>
      <button type="button" class="row-main" data-act="openLead" data-id="${E(l.id)}"><span class="r-t">${E(l.name)}</span><span class="r-s">${E(l.status || '')}${l.company ? ', ' + E(l.company) : ''}</span></button>
      <span class="r-when ${l.next < t ? 'late' : ''}">${E(CC.rel(l.next))}</span>
      <button type="button" class="btn sm" data-act="snooze" data-id="${E(l.id)}">Done</button></li>`).join('')}</ul>
      ${due.length > 7 ? `<a class="more-link" href="#leads">${due.length - 7} more due</a>` : ''}`;
  }
  CC.act.snooze = el => {
    const l = CC.state.leads[el.dataset.id];
    if (!l) return;
    const set = days => { l.next = days == null ? '' : CC.addDays(CC.ymd(), days); CC.put('leads', l); CC.toast(days == null ? 'Follow-up cleared' : `Next follow-up ${CC.rel(l.next).toLowerCase()}`); CC.render(); };
    CC.menu(el, [{ label: 'Follow up tomorrow', run: () => set(1) }, { label: 'In 3 days', run: () => set(3) }, { label: 'Next week', run: () => set(7) }, { label: 'In 2 weeks', run: () => set(14) }, '-', { label: 'No more follow-ups', run: () => set(null) }]);
  };

  function closing() {
    const open = CC.openDeals().filter(d => d.expected).sort((a, b) => a.expected.localeCompare(b.expected)).slice(0, 6);
    const T = CC.T();
    if (!open.length) return `<p class="empty-s">No open ${E(T.deals.toLowerCase())} with a close date. Add one and set when you expect it to close.</p>`;
    const t = CC.ymd();
    return `<ul class="rows">${open.map(d => `<li>
      <button type="button" class="row-main" data-act="openDeal" data-id="${E(d.id)}"><span class="r-t">${E(d.name)}</span><span class="r-s">${E(d.stage)}, ${CC.money(d.value, { compact: true })}</span></button>
      <span class="r-when ${d.expected < t ? 'late' : ''}">${E(CC.rel(d.expected))}</span>
      <span class="r-pay" title="Commission at your base rate">${CC.money(CC.baseComm(d))}</span></li>`).join('')}</ul>`;
  }

  function practice() {
    const drills = CC.list('drills').sort((a, b) => b.created - a.created);
    const week = drills.filter(d => d.created > Date.now() - 7 * 864e5);
    const scored = drills.filter(d => d.overall != null).slice(0, 5);
    const avg = scored.length ? scored.reduce((s, d) => s + d.overall, 0) / scored.length : null;
    const sc = CC.scenarios();
    const done = new Set(drills.map(d => d.scenarioId));
    const next = sc.find(s => !done.has(s.id)) || sc[Math.floor((Date.now() / 864e5) % sc.length)];
    return `<div class="prac">
      <div class="prac-n"><span class="ro-l">Average of last ${scored.length || 5} drills</span><span class="ro-v sm">${avg == null ? 'No drills yet' : CC.int(avg) + ' / 100'}</span></div>
      <div class="prac-n"><span class="ro-l">This week</span><span class="ro-v sm">${CC.plural(week.length, 'session')}</span></div>
      ${next ? `<div class="prac-next"><span class="r-s">Up next: ${E(next.level)}</span><span class="r-t">${E(next.title)}</span><button type="button" class="btn" data-act="startScenario" data-id="${E(next.id)}">${CC.icon('play')}Start drill</button></div>` : ''}
    </div>`;
  }

  function quotesWaiting() {
    const q = CC.list('quotes').filter(x => x.status === 'sent');
    if (!q.length) return '';
    const total = q.reduce((s, x) => s + CC.quoteTotals(x).total, 0);
    return `<a class="strip" href="#quotes">${CC.icon('quotes')}<span>${CC.plural(q.length, 'quote')} sent and waiting on an answer, ${CC.money(total)} in total</span>${CC.icon('right')}</a>`;
  }

  CC.views.today = {
    render(root) {
      const pr = CC.state.profile, T = CC.T();
      const per = CC.period(pr.comp.period, 0);
      const res = CC.project(per);
      const d = new Date();
      root.innerHTML = `
      <header class="vh"><div><h1>${greeting()}${pr.name ? ', ' + E(pr.name.split(' ')[0]) : ''}</h1>
        <p class="sub">${E(d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}. ${E(CC.preset(pr.typeId).name)}, paid ${E(CC.periodWord(pr.comp.period))}ly.</p></div>
        <div class="vh-a"><button type="button" class="btn" data-act="newLead">${CC.icon('plus')}Lead</button><button type="button" class="btn primary" data-act="logSale">${CC.icon('plus')}Log a ${E(CC.lc(T.deal))}</button></div></header>
      <section class="panel instrument">${CC.gaugeHead(res, { projected: res.count && per.current ? res.projected : null })}<div class="gauge" id="gauge"></div>${CC.nextLine(res)}</section>
      <div class="cols-2-1">
        <section class="panel grow"><header class="ph"><h2>${E(paceFinding(res))}</h2><a class="ph-link" href="#comp">See your statement</a></header><div class="fig pace" id="pace"></div></section>
        <section class="panel" aria-labelledby="ctrH"><header class="ph"><h2 id="ctrH">Today's numbers</h2></header><div id="ctrPanel">${counters()}</div></section>
      </div>
      ${quotesWaiting()}
      <div class="cols-3">
        <section class="panel"><header class="ph"><h2>Follow-ups due</h2><a class="ph-link" href="#leads">All leads</a></header>${followUps()}</section>
        <section class="panel"><header class="ph"><h2>Closing soon</h2><a class="ph-link" href="#sales">All ${E(T.deals.toLowerCase())}</a></header>${closing()}</section>
        <section class="panel"><header class="ph"><h2>Practice</h2><a class="ph-link" href="#drills">All drills</a></header>${practice()}</section>
      </div>`;
      CC.drawGauge(root.querySelector('#gauge'), res, res.count && per.current && res.projected.attain > res.attain ? { attain: res.projected.attain, label: 'Pace ' + CC.pct(res.projected.attain) } : null);
      CC.drawPace(root.querySelector('#pace'), res);
    }
  };
})();
