/* Boot, routing, shell */
(function () {
  const CC = window.CC, E = CC.esc;
  const ROUTES = ['today', 'leads', 'sales', 'quotes', 'comp', 'drills', 'notes', 'profile'];
  const TITLES = { today: 'Today', leads: 'Leads', sales: 'Sales', quotes: 'Quotes', comp: 'Pay', drills: 'Drills', notes: 'Notes', profile: 'Your plan' };
  CC.MARK = document.querySelector('.brand .mark').outerHTML;

  CC.closeModals = () => { document.querySelectorAll('.scrim [data-x]').forEach(b => b.click()); document.querySelectorAll('.pop').forEach(p => p.remove()); };

  let lastView = null;
  CC.render = () => {
    const root = document.getElementById('view');
    CC.unobserveAll();
    clearInterval(CC._timerNoop);
    if (CC.gateView) { CC.current = 'gate'; return CC.gateView(root); }
    if (!CC.state.profile) {
      document.body.classList.add('onboarding');
      CC.current = 'onboard';
      return CC.views.onboard.render(root);
    }
    document.body.classList.remove('onboarding');
    let v = location.hash.slice(1);
    if (!ROUTES.includes(v)) v = 'today';
    // Leads and Quotes now live inside Sales. Old links still work and open the matching tab.
    if (v === 'leads' || v === 'quotes') { CC.ui.salesHub = v; v = 'sales'; }
    const changed = v !== lastView;
    lastView = v; CC.current = v;
    document.querySelectorAll('[data-v]').forEach(a => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const more = document.querySelector('[data-act=moreTabs]');
    if (more) more.classList.toggle('cur', ['drills', 'notes', 'profile'].includes(v));
    document.body.dataset.view = v;
    try { CC.views[v].render(root); }
    catch (e) {
      console.error(e);
      root.innerHTML = `<div class="panel empty"><p>Something went wrong showing this page.</p><p class="muted">${E(e && e.message)}</p><a class="btn" href="#today">Go to Today</a></div>`;
    }
    if (changed) { window.scrollTo(0, 0); const h = root.querySelector('h1'); if (h && CC._navByUser) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
    CC._navByUser = false;
    document.title = (TITLES[v] === 'Sales' ? CC.T().deals : TITLES[v]) + ' · CloseCoach';
    CC.syncFoot();
  };

  /* Sidebar footer: a small live readout of the period */
  CC.syncFoot = () => {
    const f = document.getElementById('sideFoot');
    if (!f || !CC.state.profile) return;
    const pr = CC.state.profile, per = CC.period(pr.comp.period, 0), res = CC.compute(per);
    const w = Math.min(100, res.attain / 1.5);
    f.innerHTML = `<a href="#comp" class="foot-g" aria-label="${E(per.label)}: ${CC.pct(res.attain)} of ${CC.lc(CC.T().quota)}, ${CC.money(res.earned)} earned">
      <span class="fg-l">${E(per.label)}</span><span class="fg-v">${CC.money(res.earned, { compact: true })}</span>
      <span class="fg-bar"><span style="width:${w.toFixed(1)}%"></span><i style="left:${(100 / 1.5).toFixed(1)}%"></i></span><span class="fg-p">${CC.pct(res.attain)} of ${CC.lc(CC.T().quota)}</span></a>
      <span class="fg-type">${E(CC.preset(pr.typeId).name)}</span>
      ${CC.store.note || CC.store.stale ? `<span class="fg-note">${E(CC.store.stale ? 'Showing saved copy. Reconnecting.' : CC.store.note)}</span>` : ''}
      ${CC.pwa && CC.pwa.can() ? `<button type="button" class="side-btn" id="installBtn" data-act="installApp">${CC.icon('plus')}Install app</button>` : ''}
      ${acctLine()}`;
  };
  function acctLine() {
    const c = CC.cloud;
    if (!c || !c.on) return '';
    if (c.user) return `<div class="fg-acct"><span class="fg-em" title="${E(c.user.email || '')}">${E(c.user.email || 'Signed in')}</span><button type="button" class="link-btn" data-act="signOut">Sign out</button></div>`;
    if (CC.store.guest) return `<div class="fg-acct"><span class="fg-em">Saved on this device</span><button type="button" class="link-btn" data-act="cloudJoin">Sign in to sync</button></div>`;
    return '';
  }
  CC.syncShell = () => {
    if (!CC.state.profile) return;
    const T = CC.T();
    document.querySelectorAll('[data-term=deals]').forEach(s => (s.textContent = T.deals));
    CC.syncFoot();
  };

  CC.act.moreTabs = el => {
    const c = CC.cloud, extra = [];
    if (CC.pwa && CC.pwa.can()) extra.push({ label: 'Install app', icon: 'plus', run: () => CC.pwa.install() });
    if (c && c.on && c.user) extra.push({ label: 'Sign out', icon: 'left', run: () => c.signOut() });
    else if (c && c.on && CC.store.guest) extra.push({ label: 'Sign in to sync', icon: 'profile', run: () => CC.act.cloudJoin() });
    CC.menu(el, [
      { label: 'Drills', icon: 'drills', run: () => go('drills') },
      { label: 'Notes', icon: 'notes', run: () => go('notes') },
      { label: 'Your plan', icon: 'profile', run: () => go('profile') },
      ...(extra.length ? ['-', ...extra] : [])
    ]);
  };
  function go(v) { CC._navByUser = true; if (location.hash === '#' + v) CC.render(); else location.hash = v; }

  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a) CC._navByUser = true; });
  window.addEventListener('hashchange', () => { CC.closeModals(); CC.render(); });

  /* Refresh when data changes elsewhere, without clobbering typing */
  let pending = false;
  const refresh = CC.debounce(() => {
    const a = document.activeElement;
    const typing = a && a.closest && a.closest('#view') && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'range' && a.type !== 'checkbox' && a.type !== 'radio'));
    if (typing || document.querySelector('.scrim') || (CC.ui.drills.session && CC.current === 'drills')) { pending = true; return; }
    pending = false;
    const y = window.scrollY; CC.syncShell(); CC.render(); window.scrollTo(0, y);
  }, 120);
  CC.store.onChange(kind => { if (CC.state.profile && (kind === 'profile' || kind === 'cloud')) CC.state.profile = migrate(CC.state.profile); refresh(); });
  document.addEventListener('focusout', () => { if (pending) setTimeout(refresh, 400); });

  /* Optional capabilities: AI buyer, dictation, voice */
  function loadCaps() {
    if (!(window.claude && typeof window.claude.use === 'function')) return;
    ['sample', 'dictation', 'tts'].forEach(name => {
      window.claude.use(name).then(ns => {
        CC.cap[name] = ns || null;
        if (name === 'dictation' && ns) CC.bindDictation();
        if (ns && CC.current === 'drills' && !CC.ui.drills.session) CC.render();
      }).catch(() => { CC.cap[name] = null; });
    });
  }

  async function boot() {
    const msg = document.getElementById('bootMsg');
    loadCaps();
    await CC.store.init((state, err) => {
      if (!msg) return;
      if (state === 'loading') msg.textContent = 'Loading your data';
      if (state === 'slow') msg.textContent = 'Still connecting to your saved data. It will open as soon as it arrives.';
      if (state === 'error') msg.textContent = 'Your saved data could not be reached. Reload the page to try again.';
    });
    if (CC.state.profile) { CC.state.profile = migrate(CC.state.profile); }
    CC.syncShell();
    CC.render();
    if (CC.cloud && CC.cloud.afterBoot) CC.cloud.afterBoot();
    if (CC.pwa) CC.pwa.init();
  }
  function migrate(pr) {
    const base = CC.profileFrom(pr.typeId || 'custom', pr);
    const out = { ...base, ...pr };
    const pc = { ...(pr.comp || {}) };
    out.comp = CC.normComp({ ...base.comp, ...pc, hasDraw: pc.hasDraw != null ? !!pc.hasDraw : CC.n(pc.draw) > 0, pay: pc.pay || base.comp.pay });
    ['stages', 'leadStatuses', 'leadSources', 'activity'].forEach(k => { if (!Array.isArray(out[k]) || !out[k].length) out[k] = base[k]; });
    out.terms = { ...base.terms, ...(pr.terms || {}) };
    out.quote = { ...base.quote, ...(pr.quote || {}) };
    if (!Array.isArray(out.comp.products) || !out.comp.products.length) out.comp.products = base.comp.products;
    return out;
  }
  boot();
})();
