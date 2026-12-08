/* The quota scale and the pace chart, drawn at real pixel size */
(function () {
  const CC = window.CC;
  CC._ros = [];
  CC.observe = (el, draw) => {
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    CC._ros.push(ro);
    draw();
  };
  CC.unobserveAll = () => { CC._ros.forEach(r => r.disconnect()); CC._ros = []; };

  const E = CC.esc;
  const txt = (x, y, s, a = 'start', cls = '') => `<text x="${x.toFixed(1)}" y="${y}" text-anchor="${a}" class="${cls}">${E(s)}</text>`;

  /* res: compute() result; ghost: {attain, label} or null */
  CC.drawGauge = (host, res, ghost) => {
    host._g = { res, ghost };
    if (host._draw) return host._draw();
    const draw = host._draw = () => {
      const { res, ghost } = host._g;
      const W = host.clientWidth;
      if (!W) return;
      const H = 116, L = 16, R = 16;
      const narrow = W < 520;
      const att = res.attain, g = ghost ? ghost.attain : 0;
      const max = Math.max(150, Math.ceil((Math.max(att, g) + 12) / 50) * 50);
      const x = p => L + Math.min(p, max) / max * (W - L - R);
      const yT = 64;
      let s = '';
      // tier bands
      const tiers = res.tiers.filter(t => t.at > 0);
      tiers.forEach((t, i) => {
        const x0 = x(t.at), x1 = x(i + 1 < tiers.length ? tiers[i + 1].at : max);
        const shade = 0.22 + i * 0.16;
        s += `<rect x="${x0}" y="32" width="${Math.max(0, x1 - x0)}" height="${yT - 32}" class="band" style="opacity:${shade}"/>`;
        s += `<path d="M${x0} 32V${yT}" class="band-edge"/>`;
        if (x1 - x0 > 46) s += txt(x0 + 7, 49, CC.dec(t.mult, 2) + '×', 'start', 'band-t');
      });
      // progress
      s += `<rect x="${L}" y="${yT - 7}" width="${Math.max(0, x(att) - L)}" height="7" class="fill"/>`;
      // track + ticks
      s += `<path d="M${L} ${yT}H${W - R}" class="track"/>`;
      const step = 10;
      for (let p = 0; p <= max + 0.01; p += step) {
        const major = p % 50 === 0;
        if (narrow && !major) continue;
        s += `<path d="M${x(p)} ${yT}v${major ? 11 : 5}" class="${major ? 'tick-m' : 'tick'}"/>`;
        if (major && (!narrow || p % 100 === 0 || p === 50)) {
          const a = p === 0 ? 'start' : p >= max ? 'end' : 'middle';
          s += txt(x(p), 90, p === 100 ? CC.T().quota : p + '%', a, p === 100 ? 'tl strong' : 'tl');
        }
      }
      s += `<path d="M${x(100)} 26V${yT + 11}" class="quota"/>`;
      // bonus marks
      let lastBx = -99;
      res.bonuses.forEach(b => {
        let p = null;
        if (b.basis === 'pct') p = b.at;
        else if (res.quota && (CC.state.profile.comp.basis === 'count')) p = b.at / res.quota * 100;
        if (p == null || p > max) return;
        const bx = x(p);
        s += `<path d="M${bx} ${yT - 5}l5 5-5 5-5-5z" class="${b.hit ? 'bonus hit' : 'bonus'}"/>`;
        if (bx - lastBx > 70) { s += txt(Math.min(W - R, Math.max(L, bx)), 110, '+' + CC.money(b.amount, { compact: true }), bx < L + 30 ? 'start' : bx > W - R - 30 ? 'end' : 'middle', 'tb'); lastBx = bx; }
      });
      // ghost pointer
      if (ghost && Math.abs(g - att) > 0.2) {
        const gx = x(g);
        s += `<path d="M${gx} 24V${yT + 3}" class="ghost"/><path d="M${gx - 6} 16h12l-6 8z" class="ghost-h"/>`;
        const lab = ghost.label || CC.pct(g);
        s += txt(Math.min(W - R, Math.max(L, gx)), 11, lab, gx < L + 40 ? 'start' : gx > W - R - 40 ? 'end' : 'middle', 'gl');
      }
      // pointer
      const px = x(att);
      s += `<path d="M${px} 24V${yT + 3}" class="ptr"/><path d="M${px - 7} 15h14l-7 9z" class="ptr-h"/>`;
      if (!ghost || Math.abs(x(g) - px) > 90) s += txt(Math.min(W - R, Math.max(L, px)), 11, CC.pct(att), px < L + 30 ? 'start' : px > W - R - 30 ? 'end' : 'middle', 'pl');
      host.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Quota attainment ${CC.pct(att)}">${s}</svg>`;
    };
    CC.observe(host, draw);
  };

  /* Cumulative attainment through the period against an even pace */
  CC.drawPace = (host, res) => {
    const per = res.per;
    const draw = () => {
      const W = host.clientWidth, H = host.clientHeight || 240;
      if (!W) return;
      const m = { l: 44, r: 14, t: 18, b: 28 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const last = per.current ? per.elapsed : per.days;
      const byDay = new Array(per.days + 1).fill(0);
      res.lines.forEach(l => { const i = CC.daysBetween(per.start, l.d.closeDate) + 1; if (i >= 1 && i <= per.days) byDay[i] += res.quota ? l.contrib / res.quota * 100 : 0; });
      const pts = []; let c = 0;
      for (let i = 0; i <= last; i++) { c += byDay[i]; pts.push(c); }
      const ymax = Math.max(110, Math.ceil(c * 1.12 / 10) * 10);
      const X = i => m.l + i / per.days * iw;
      const Y = v => m.t + ih - v / ymax * ih;
      let s = '';
      [0, 50, 100].concat(ymax >= 160 ? [150] : []).forEach(v => {
        s += `<path d="M${m.l} ${Y(v)}H${W - m.r}" class="${v === 100 ? 'grid q' : 'grid'}"/>`;
        s += txt(m.l - 8, Y(v) + 4, v + '%', 'end', 'tl');
      });
      s += `<path d="M${X(0)} ${Y(0)}L${X(per.days)} ${Y(100)}" class="pace"/>`;
      let d = `M${X(0)} ${Y(0)}`;
      pts.forEach((v, i) => { if (i) d += `H${X(i)}V${Y(v)}`; });
      s += `<path d="${d}V${Y(0)}Z" class="area"/><path d="${d}" class="line"/>`;
      const lx = X(last), ly = Y(c);
      s += `<circle cx="${lx}" cy="${ly}" r="4.5" class="dot"/>`;
      // x labels
      const xs = [[0, per.start], [per.days, per.end]];
      if (per.current && last > per.days * 0.15 && last < per.days * 0.85) xs.push([last, CC.ymd()]);
      xs.forEach(([i, dt]) => {
        const a = i === 0 ? 'start' : i === per.days ? 'end' : 'middle';
        s += txt(X(i), H - 8, i === last && per.current && i !== per.days && i !== 0 ? 'Today' : CC.fmtDate(dt, per.kind === 'year' ? { month: 'short' } : { month: 'short', day: 'numeric' }), a, 'tl');
      });
      s += txt(W - m.r, Y(100) - 7, CC.T().quota, 'end', 'tl strong');
      host.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Attainment over the period compared with an even pace">${s}</svg>`;
    };
    CC.observe(host, draw);
  };

  /* Readouts that sit above the scale */
  CC.gaugeHead = (res, o = {}) => {
    const pr = CC.state.profile, per = res.per;
    const T = CC.T();
    const proj = o.projected;
    const quotaTxt = res.quota ? `${CC.basisLabel(pr.comp.basis, res.achieved)} of ${CC.basisLabel(pr.comp.basis, res.quota)}` : CC.basisLabel(pr.comp.basis, res.achieved);
    return `<div class="readouts">
      <div class="ro big"><span class="ro-l">${per.current ? 'Commission so far this ' + CC.periodWord(per.kind) : 'Commission in ' + E(per.label)}</span><span class="ro-v">${CC.money(res.earned)}</span>${CC.perCheck() > 0 ? `<span class="ro-x">Salary paid separately: ${CC.money(CC.salaryBetween(per.start, per.end))} for ${CC.plural(CC.paydays(per.start, per.end).length, 'paycheck')} this ${CC.periodWord(per.kind)}</span>` : ''}${res.draw > 0 ? `<span class="ro-x">${res.drawOwed > 0 ? `${CC.money(res.draw)} draw advance, ${CC.money(res.drawOwed)} not yet covered` : `${CC.money(res.draw)} draw covered`}</span>` : ''}</div>
      <div class="ro"><span class="ro-l">${E(T.won)}</span><span class="ro-v sm">${E(quotaTxt)}</span></div>
      ${proj ? `<div class="ro"><span class="ro-l">On pace for</span><span class="ro-v sm">${CC.money(proj.earned)}</span></div>` : ''}
      ${per.current ? `<div class="ro"><span class="ro-l">Left in ${E(per.label)}</span><span class="ro-v sm">${CC.plural(per.left, 'day')}</span></div>` : ''}
    </div>`;
  };
})();
