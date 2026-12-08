/* Accounts and sync. When Supabase is configured: email and password sign-in,
   one row per saved item (private to its owner by row level security),
   a copy on this device for fast starts, and incremental pulls by updated_at. */
(function () {
  const CC = window.CC, E = CC.esc;
  const cfg = window.CC_CONFIG || {};
  const store = CC.store, S = CC.state;
  const TABLE = 'cc_items';
  const GUEST = 'closecoach:guest', RESET = 'closecoach:reset';
  const cloud = CC.cloud = { on: !!(cfg.supabaseUrl && cfg.supabaseKey), sb: null, user: null };

  const ls = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } },
    del: k => { try { localStorage.removeItem(k); } catch (e) { } }
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const K = (kind, id) => kind + '\u0001' + id;

  /* ---------- load the client library only when accounts are on ---------- */
  function loadLib() {
    return new Promise((res, rej) => {
      if (window.supabase && window.supabase.createClient) return res();
      const s = document.createElement('script');
      s.src = 'js/vendor/supabase.js';
      s.onload = () => (window.supabase && window.supabase.createClient ? res() : rej(new Error('lib')));
      s.onerror = () => rej(new Error('lib'));
      document.head.appendChild(s);
    });
  }

  /* Errors a sign-in link can bring back in the address bar */
  function urlError() {
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
    const d = q.get('error_description') || h.get('error_description');
    if (!d) return '';
    if (/expired|invalid/i.test(d)) return 'That link has expired or was already used. Request a new one.';
    return d.replace(/\+/g, ' ');
  }
  function cleanUrl() {
    const q = new URLSearchParams(location.search);
    ['code', 'error', 'error_code', 'error_description', 'type'].forEach(k => q.delete(k));
    const route = /^#[a-z]+$/.test(location.hash) ? location.hash : '';
    const qs = q.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + route);
  }

  /* ---------- start: signed in, guest, or show the sign-in screen ---------- */
  cloud.start = async status => {
    try { await loadLib(); }
    catch (e) {
      store.initLocal('');
      store.note = 'Could not reach the sign-in service, so this session saves in this browser only.';
      return;
    }
    const err = urlError();
    const hadCode = new URLSearchParams(location.search).has('code');
    let recovering = hadCode && Date.now() - (+ls.get(RESET) || 0) < 3 * 3600e3;
    const sb = cloud.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'closecoach-auth' }
    });
    sb.auth.onAuthStateChange(ev => {
      if (ev === 'PASSWORD_RECOVERY') { recovering = true; if (gate.open) setTimeout(() => show('newpass'), 0); }
      if (ev === 'SIGNED_OUT' && cloud.user) setTimeout(() => location.reload(), 0);
    });
    let session = null;
    try { session = (await sb.auth.getSession()).data.session; } catch (e) { }
    cleanUrl();
    if (session && recovering) { ls.del(RESET); return gateWait('newpass'); }
    if (session) { if (await enter(session.user, status)) return; return gateWait('offline'); }
    if (ls.get(GUEST) === '1') return guest();
    return gateWait(hadCode && !err ? 'confirmed' : 'signin', err);
  };

  function guest() {
    store.initLocal('');
    store.guest = true;
  }

  /* ---------- signed in: copy on this device first, then the server ---------- */
  let uid = '', cacheKey = '', since = '';
  const pending = new Set(), inflight = new Set();

  function readCache() { try { const raw = ls.get(cacheKey); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  const writeCache = CC.debounce(() => {
    if (!cacheKey) return;
    const state = { profile: S.profile };
    CC.KINDS.forEach(k => (state[k] = S[k]));
    ls.set(cacheKey, JSON.stringify({ v: 1, since, pending: [...pending, ...inflight], state }));
  }, 300);

  async function enter(user, status) {
    cloud.user = user; uid = user.id;
    store.mode = 'cloud'; store.guest = false; store.note = '';
    ls.del(GUEST);
    cacheKey = 'closecoach:cloud:' + uid;
    const c = readCache();
    if (c && c.state) {
      S.profile = c.state.profile || null;
      CC.KINDS.forEach(k => (S[k] = c.state[k] || {}));
      since = c.since || '';
      (c.pending || []).forEach(k => pending.add(k));
    }
    if (c && c.state && c.state.profile) {
      pull().then(d => { if (d) store.emit('cloud'); if (pending.size) cloud.flush(); }).catch(pullFailed);
    } else {
      status && status('loading');
      try { await pull(); }
      catch (e) {
        pullFailed(e);
        if (!tableMissing(e)) return false;
      }
      if (pending.size) cloud.flush();
    }
    startPolling();
    return true;
  }

  const tableMissing = e => !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|could not find the table/i.test(e.message || ''));
  function pullFailed(e) {
    if (tableMissing(e)) {
      store.note = 'Signed in, but the CloseCoach table is missing in Supabase, so changes stay on this device. Run supabase/schema.sql to finish setup.';
      console.warn('CloseCoach: run supabase/schema.sql in your Supabase project.', e);
    } else if (e && (e.status === 401 || /jwt|token/i.test(e.message || ''))) {
      store.note = 'Your sign-in expired. Sign out and back in to keep syncing.';
    } else store.note = navigator.onLine === false ? 'Offline. Changes are kept on this device and sync when you reconnect.' : 'Could not reach your account just now. Changes are kept on this device.';
    if (CC.syncFoot) CC.syncFoot();
  }

  /* Pull everything changed since the last pull. Rows waiting to upload win. */
  let pulling = null;
  function pull() {
    if (pulling) return pulling;
    pulling = (async () => {
      const from = since ? new Date(new Date(since.replace(/(\.\d{3})\d+/, '$1')).getTime() - 5000).toISOString() : '';
      let page = 0, got = [], max = since, dirty = false;
      do {
        let q = cloud.sb.from(TABLE).select('kind,id,data,deleted,updated_at').order('updated_at', { ascending: true }).order('id', { ascending: true }).range(page * 1000, page * 1000 + 999);
        if (from) q = q.gt('updated_at', from);
        const { data, error } = await q;
        if (error) throw error;
        got = data || [];
        got.forEach(r => { if (apply(r)) dirty = true; if (!max || r.updated_at > max) max = r.updated_at; });
        page++;
      } while (got.length === 1000);
      since = max || since;
      if (store.note && !/missing/.test(store.note)) { store.note = ''; if (CC.syncFoot) CC.syncFoot(); }
      writeCache();
      return dirty;
    })();
    return pulling.finally(() => { pulling = null; });
  }
  function apply(r) {
    const k = K(r.kind, r.id);
    if (pending.has(k) || inflight.has(k)) return false;
    const gone = r.deleted || r.data == null;
    if (r.kind === 'profile') {
      if (gone) { if (S.profile) { S.profile = null; return true; } return false; }
      if (same(S.profile, r.data)) return false;
      S.profile = r.data; return true;
    }
    if (!CC.KINDS.includes(r.kind)) return false;
    const cur = S[r.kind];
    if (gone) { if (cur[r.id]) { delete cur[r.id]; return true; } return false; }
    if (same(cur[r.id], r.data)) return false;
    cur[r.id] = r.data; return true;
  }

  /* ---------- uploads: batched, retried, kept on this device until sent ---------- */
  let timer = null, sending = null, retry = 0, warned = false;
  cloud.write = (kind, id, delay) => {
    pending.add(K(kind, id));
    writeCache();
    clearTimeout(timer);
    timer = setTimeout(cloud.flush, delay || 0);
  };
  cloud.flush = () => {
    clearTimeout(timer); timer = null;
    if (sending) { sending.then(() => pending.size && cloud.flush()); return sending; }
    if (!pending.size || !cloud.sb || !uid) return Promise.resolve();
    const keys = [...pending];
    pending.clear(); keys.forEach(k => inflight.add(k));
    const rows = keys.map(k => {
      const [kind, id] = k.split('\u0001');
      const v = kind === 'profile' ? S.profile : (S[kind] || {})[id];
      return { user_id: uid, kind, id, data: v == null ? null : v, deleted: v == null };
    });
    sending = (async () => {
      let failed = null;
      for (let i = 0; i < rows.length && !failed; i += 200) {
        const { error } = await cloud.sb.from(TABLE).upsert(rows.slice(i, i + 200), { onConflict: 'user_id,kind,id' });
        if (error) failed = error;
      }
      keys.forEach(k => inflight.delete(k));
      if (failed) {
        keys.forEach(k => pending.add(k));
        retry = Math.min(60000, retry ? retry * 2 : 3000);
        timer = setTimeout(cloud.flush, retry);
        if (!warned) { warned = true; pullFailed(failed); CC.toast(tableMissing(failed) ? 'Saved on this device. Finish the Supabase setup to sync it.' : 'Saved on this device. It will sync when the connection is back.'); }
      } else {
        retry = 0;
        if (warned) { warned = false; store.note = ''; if (CC.syncFoot) CC.syncFoot(); }
      }
      writeCache();
    })().finally(() => { sending = null; });
    return sending;
  };
  cloud.unsynced = () => pending.size + inflight.size;

  /* Check for changes from other devices when the page comes back into view */
  let last = 0;
  function tick(force) {
    if (store.mode !== 'cloud' || document.visibilityState !== 'visible') return;
    if (!force && Date.now() - last < 15000) return;
    last = Date.now();
    pull().then(d => d && store.emit('cloud')).catch(() => { });
  }
  let polling = false;
  function startPolling() {
    if (polling) return;
    polling = true;
    setInterval(() => tick(true), 60000);
    window.addEventListener('focus', () => tick());
    document.addEventListener('visibilitychange', () => tick());
    window.addEventListener('online', () => { cloud.flush(); tick(true); });
  }

  /* ---------- after the app opens: offer to bring data saved without an account ---------- */
  cloud.afterBoot = () => {
    if (store.mode !== 'cloud' || !uid) return;
    const flag = 'closecoach:moved:' + uid;
    if (ls.get(flag)) return;
    const local = store.readLocal();
    if (!local || !local.profile) return;
    const counts = CC.KINDS.map(k => [k, Object.keys(local[k] || {}).length]).filter(([, n]) => n);
    const words = { leads: 'lead', deals: CC.lc(CC.T(local.profile).deal), quotes: 'quote', notes: 'note', drills: 'drill', activity: 'activity day', paychecks: 'paycheck' };
    const list = counts.filter(([k]) => k !== 'activity').map(([k, n]) => CC.plural(n, words[k] || k)).join(', ');
    const has = !!S.profile;
    CC.modal({
      title: 'Add this device\'s data to your account?',
      sub: has ? 'Your account already has a plan, so it stays as it is.' : '',
      body: `<p class="lead-text">This browser has CloseCoach data saved without an account${list ? `: ${E(list)}` : ''}. Add it to your account so it syncs to every device where you sign in.</p>`,
      actions: [
        { label: 'Not now', kind: 'ghost', onClick: () => ls.set(flag, 'skip') },
        { label: 'Add to my account', kind: 'primary', onClick: () => {
          if (!S.profile) { S.profile = CC.clone(local.profile); CC.saveProfile(); }
          let n = 0;
          CC.KINDS.forEach(k => Object.values(local[k] || {}).forEach(it => { if (it && it.id && !S[k][it.id]) { S[k][it.id] = CC.clone(it); cloud.write(k, it.id, 50); n++; } }));
          ls.set(flag, 'done');
          ls.set(store.LSKEY + ':backup', JSON.stringify(local));
          ls.del(store.LSKEY);
          store.emit('cloud');
          setTimeout(() => { CC.syncShell(); CC.render(); }, 0);
          CC.toast(n ? `Added ${CC.plural(n, 'item')} to your account` : 'Your plan was added to your account');
        } }
      ]
    });
  };

  /* ---------- sign out, and moving from guest to an account ---------- */
  cloud.signOut = async () => {
    const ok = await CC.confirm({ title: 'Sign out?', text: 'Your data stays in your account. Sign in on any device to pick up where you left off. The copy on this device is removed.', ok: 'Sign out', danger: false });
    if (!ok) return;
    CC.flushAll();
    try { await cloud.flush(); } catch (e) { }
    const left = cloud.unsynced();
    if (left && !(await CC.confirm({ title: 'Some changes have not synced', text: `${CC.plural(left, 'change')} could not reach your account yet. If you sign out now they are lost. Reconnect and wait a moment to keep them.`, ok: 'Sign out anyway' }))) return;
    try { await cloud.sb.auth.signOut(); } catch (e) { }
    ls.del(cacheKey);
    cloud.user = null;
    location.hash = '';
    location.reload();
  };
  CC.act.signOut = () => cloud.signOut();
  CC.act.cloudJoin = () => { ls.del(GUEST); location.hash = ''; location.reload(); };

  /* ---------- the sign-in screen ---------- */
  const gate = { open: false, resolve: null, status: null, email: '' };
  function gateWait(screen, err) {
    gate.open = true;
    document.body.classList.add('gate');
    CC.gateView = root => draw(root);
    if (!gate.promise) gate.promise = new Promise(resolve => (gate.resolve = resolve));
    show(screen, err);
    return gate.promise;
  }
  function close() {
    gate.open = false;
    CC.gateView = null;
    document.body.classList.remove('gate');
    const r = gate.resolve; gate.resolve = null; gate.promise = null;
    if (r) r();
  }
  function show(screen, err) {
    gate.screen = screen; gate.err = err || ''; gate.info = '';
    draw(document.getElementById('view'));
  }

  const SCREENS = {
    signin: () => ({
      title: 'Sign in to CloseCoach',
      sub: 'Your leads, sales, quotes and pay plan on every device you use.',
      form: `${field('Email', 'email', 'email', 'email')}${field('Password', 'password', 'password', 'current-password')}
        <button type="submit" class="btn primary wide">Sign in</button>
        <button type="button" class="link-btn" data-g="forgot">Forgot your password?</button>`,
      foot: `<p>New to CloseCoach? <button type="button" class="link-btn" data-g="signup">Create an account</button></p>`
    }),
    signup: () => ({
      title: 'Create your account',
      sub: 'Free. Your data stays private to you and syncs between your phone and computer.',
      form: `${field('Email', 'email', 'email', 'email')}${field('Password <span class="opt">at least 8 characters</span>', 'password', 'password', 'new-password', 'minlength="8"')}
        <button type="submit" class="btn primary wide">Create account</button>`,
      foot: `<p>Already have an account? <button type="button" class="link-btn" data-g="signin">Sign in</button></p>`
    }),
    forgot: () => ({
      title: 'Reset your password',
      sub: 'Enter the email you signed up with and we\'ll send a link to choose a new password.',
      form: `${field('Email', 'email', 'email', 'email')}<button type="submit" class="btn primary wide">Send reset link</button>`,
      foot: `<p><button type="button" class="link-btn" data-g="signin">Back to sign in</button></p>`
    }),
    sent: () => ({
      title: 'Check your email',
      sub: gate.sentText || 'We sent you a link.',
      form: '',
      foot: `<p><button type="button" class="link-btn" data-g="signin">Back to sign in</button></p>`
    }),
    confirmed: () => ({
      title: 'Email confirmed',
      sub: 'Sign in to start using CloseCoach.',
      form: `${field('Email', 'email', 'email', 'email')}${field('Password', 'password', 'password', 'current-password')}<button type="submit" class="btn primary wide">Sign in</button>`,
      foot: '', screenAs: 'signin'
    }),
    newpass: () => ({
      title: 'Choose a new password',
      sub: 'Use at least 8 characters.',
      form: `${field('New password', 'password', 'password', 'new-password', 'minlength="8"')}<button type="submit" class="btn primary wide">Save password</button>`,
      foot: ''
    }),
    offline: () => ({
      title: 'Your data did not load',
      sub: 'CloseCoach could not reach your account. Check your connection and try again.',
      form: `<button type="submit" class="btn primary wide">Try again</button>`,
      foot: `<p><button type="button" class="link-btn" data-g="out">Sign out</button></p>`
    })
  };
  function field(label, name, type, ac, extra = '') {
    const v = name === 'email' ? ` value="${E(gate.email)}"` : '';
    return CC.field(label, `<input name="${name}" id="g-${name}" type="${type}" autocomplete="${ac}" required ${extra}${v}${name === 'email' ? ' inputmode="email" spellcheck="false" autocapitalize="off"' : ''}>`);
  }

  function draw(root) {
    if (!root) return;
    const s = SCREENS[gate.screen]();
    const showGuest = ['signin', 'signup', 'confirmed'].includes(gate.screen);
    root.innerHTML = `<div class="gate-w"><div class="gate-c">
      <div class="gate-brand">${CC.MARK}<span>CloseCoach</span></div>
      <h1>${E(s.title)}</h1><p class="sub">${E(s.sub)}</p>
      <form class="panel form gate-f" id="gateForm" novalidate>
        <p class="gate-err" role="alert"${gate.err ? '' : ' hidden'}>${E(gate.err)}</p>
        <p class="gate-info" role="status"${gate.info ? '' : ' hidden'}>${E(gate.info)}</p>
        ${s.form}
      </form>
      <div class="gate-foot">${s.foot}</div>
      ${showGuest ? `<div class="gate-guest"><button type="button" class="link-btn" data-g="guest">Use without an account</button><span>Saves in this browser only. You can create an account later.</span></div>` : ''}
    </div></div>`;
    const f = root.querySelector('#gateForm');
    const first = f.querySelector('input:not([value]), input[value=""]') || f.querySelector('input');
    if (first && matchMedia('(pointer:fine)').matches) first.focus();
    f.addEventListener('submit', e => { e.preventDefault(); submit(f); });
    root.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
      const g = b.dataset.g;
      const em = f.querySelector('[name=email]'); if (em) gate.email = em.value.trim();
      if (g === 'guest') { ls.set(GUEST, '1'); guest(); close(); return; }
      if (g === 'out') { cloud.sb.auth.signOut().finally(() => location.reload()); return; }
      show(g);
    });
  }

  function say(msg) {
    const p = document.querySelector('.gate-err');
    if (p) { p.textContent = msg; p.hidden = !msg; }
  }
  function friendly(err) {
    const m = (err && err.message) || '', st = err && err.status;
    if (/invalid login credentials/i.test(m)) return 'That email and password don\'t match. Try again, or reset your password.';
    if (/not confirmed/i.test(m)) return 'Confirm your email first. Open the link we sent you, then sign in.';
    if (/already registered|already exists/i.test(m)) return 'There\'s already an account with that email. Sign in instead.';
    if (/password/i.test(m) && /(weak|short|least|characters)/i.test(m)) return 'Choose a longer password: at least 8 characters.';
    if (/same.*password|different from the old/i.test(m)) return 'Choose a password you haven\'t used here before.';
    if (st === 429 || /rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute, then try again.';
    if (/fetch|network|failed to/i.test(m) || navigator.onLine === false) return 'Couldn\'t reach the sign-in service. Check your connection.';
    return m || 'Something went wrong. Try again.';
  }

  async function submit(f) {
    const btn = f.querySelector('[type=submit]');
    const val = n => { const el = f.querySelector(`[name=${n}]`); return el ? el.value.trim() : ''; };
    const email = val('email'), password = f.querySelector('[name=password]') ? f.querySelector('[name=password]').value : '';
    if (email) gate.email = email;
    const scr = gate.screen;
    if (f.querySelector('[name=email]') && !/^\S+@\S+\.\S+$/.test(email)) return say('Enter your email address.');
    if (f.querySelector('[name=password]') && !password) return say('Enter your password.');
    if ((scr === 'signup' || scr === 'newpass') && password.length < 8) return say('Choose a password with at least 8 characters.');
    say('');
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = 'One moment';
    const done = () => { btn.disabled = false; btn.textContent = label; };
    const back = location.origin + location.pathname;
    try {
      if (scr === 'signin' || scr === 'confirmed') {
        const { data, error } = await cloud.sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await finish(data.user);
      } else if (scr === 'signup') {
        const { data, error } = await cloud.sb.auth.signUp({ email, password, options: { emailRedirectTo: back } });
        if (error) throw error;
        if (data.session) return finish(data.user);
        if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) throw new Error('User already registered');
        gate.sentText = `We sent a link to ${email}. Open it on this device to confirm your account, then sign in.`;
        show('sent');
      } else if (scr === 'forgot') {
        ls.set(RESET, String(Date.now()));
        const { error } = await cloud.sb.auth.resetPasswordForEmail(email, { redirectTo: back });
        if (error) throw error;
        gate.sentText = `If ${email} has an account, a reset link is on its way. Open it on this device to choose a new password.`;
        show('sent');
      } else if (scr === 'newpass') {
        const { data, error } = await cloud.sb.auth.updateUser({ password });
        if (error) throw error;
        ls.del(RESET);
        CC.toast('Password saved');
        await finish(data.user);
      } else if (scr === 'offline') {
        const { data } = await cloud.sb.auth.getUser();
        if (data && data.user) await finish(data.user); else show('signin');
      }
    } catch (e) { done(); say(friendly(e)); }
  }
  async function finish(user) {
    const view = document.getElementById('view');
    if (view) view.innerHTML = '<div class="boot"><div class="boot-dial"></div><p id="bootMsg">Opening your workspace</p></div>';
    if (await enter(user, null)) close(); else show('offline');
  }
})();
