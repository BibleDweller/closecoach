/* Persistence. In Claude: each person's own private db subtree, one document per item.
   Opened on its own: this browser's localStorage. */
(function () {
  const CC = window.CC;
  const KINDS = ['leads', 'deals', 'quotes', 'notes', 'drills', 'activity', 'paychecks'];
  const LSKEY = 'closecoach:v1';
  const S = CC.state = { profile: null };
  KINDS.forEach(k => (S[k] = {}));
  CC.KINDS = KINDS;
  CC.list = k => Object.values(S[k] || {});

  const store = CC.store = { mode: 'memory', db: null, base: '', stale: false, note: '', dead: false };
  let changed = () => { };
  store.onChange = fn => (changed = fn);
  store.emit = kind => changed(kind);

  /* ---------- local mode ---------- */
  let lsOK = true;
  function lsLoad() {
    try { const raw = localStorage.getItem(LSKEY); return raw ? JSON.parse(raw) : null; }
    catch (e) { lsOK = false; return null; }
  }
  const lsSave = CC.debounce(() => {
    if (store.mode !== 'local') return;
    try { localStorage.setItem(LSKEY, JSON.stringify(S)); }
    catch (e) { CC.toast('This browser blocked saving. Your changes last until you close the page.'); }
  }, 250);

  /* ---------- db mode: one write at a time per document ---------- */
  const queues = new Map();
  const timers = new Map();
  const pathOf = (kind, id) => kind === 'profile' ? store.base + '/profile' : `${store.base}/lists/${kind}/${id}`;
  const busy = path => timers.has(path) || (queues.get(path) && (queues.get(path).busy || queues.get(path).pending !== undefined));

  function dbWrite(path, data) {
    let q = queues.get(path);
    if (!q) { q = { busy: false, pending: undefined }; queues.set(path, q); }
    q.pending = data;
    if (!q.busy) flush(path, q);
  }
  async function flush(path, q) {
    q.busy = true;
    while (q.pending !== undefined) {
      const data = q.pending; q.pending = undefined;
      const ref = store.db.doc(path);
      for (let attempt = 0; attempt < 2; attempt++) {
        try { if (data === null) await ref.delete(); else await ref.set(data); break; }
        catch (e) {
          const code = e && e.code;
          if (code === 'unavailable' && attempt === 0) { await new Promise(r => setTimeout(r, 500 + Math.random() * 1000)); continue; }
          if (code === 'quota_exceeded') CC.toast('Your saved data is full. Delete old drills or notes to keep saving.');
          else if (code === 'revoked' || code === 'not_granted') { if (!store.dead) { store.dead = true; CC.toast('Saving is no longer available on this page. Copy anything you need before closing.'); } }
          else CC.toast('A change did not save. Check your connection and try again.');
          break;
        }
      }
    }
    q.busy = false;
  }
  function persist(kind, id, delay) {
    if (store.mode === 'local') return lsSave();
    if (store.mode === 'cloud') return CC.cloud.write(kind, id, delay);
    if (store.mode !== 'db') return;
    const path = pathOf(kind, id);
    const send = () => {
      const t = timers.get(path); if (t) clearTimeout(t.t);
      timers.delete(path);
      const v = kind === 'profile' ? S.profile : S[kind][id];
      dbWrite(path, v ? CC.clone(v) : null);
    };
    const prev = timers.get(path); if (prev) clearTimeout(prev.t);
    if (delay) timers.set(path, { t: setTimeout(send, delay), send }); else send();
  }

  /* ---------- public write API ---------- */
  CC.put = (kind, item, o = {}) => {
    if (!item.id) item.id = CC.uid(kind[0]);
    if (!item.created) item.created = Date.now();
    item.updated = Date.now();
    S[kind][item.id] = item;
    persist(kind, item.id, o.delay);
    return item;
  };
  CC.del = (kind, id) => {
    const prev = S[kind][id];
    delete S[kind][id];
    persist(kind, id, 0);
    return prev;
  };
  CC.saveProfile = (o = {}) => {
    S.profile.updated = Date.now();
    persist('profile', 'profile', o.delay);
  };
  /* Send anything still waiting on a typing pause, e.g. when the page is hidden */
  CC.flushAll = () => { [...timers.values()].forEach(t => t.send()); if (store.mode === 'local') lsSave.now && lsSave.now(); if (store.mode === 'cloud') CC.cloud.flush(); };
  window.addEventListener('pagehide', () => CC.flushAll());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') CC.flushAll(); });

  /* ---------- boot ---------- */
  store.init = async status => {
    const hasClaude = !!(window.claude && typeof window.claude.use === 'function');
    if (!hasClaude) return CC.cloud && CC.cloud.on ? CC.cloud.start(status) : initLocal('');
    let db = null, user = null, id = null;
    try { [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); } catch (e) { }
    try { id = user ? await user.id() : null; } catch (e) { }
    if (!db || !id) return initLocal('fallback');
    return initDb(db, id, status);
  };

  store.initLocal = initLocal;
  store.readLocal = lsLoad;
  store.LSKEY = LSKEY;
  function initLocal(why) {
    store.mode = 'local';
    const d = lsLoad();
    if (d) { S.profile = d.profile || null; KINDS.forEach(k => (S[k] = d[k] || {})); }
    if (why === 'fallback') store.note = lsOK ? 'Saving in this browser only. Open CloseCoach signed in to Claude to keep your data with your account.' : 'Saving is blocked here, so changes last until you close the page.';
    else if (!lsOK) store.note = 'This browser blocks saving, so changes last until you close the page.';
    if (!lsOK) store.mode = 'memory';
    return Promise.resolve();
  }

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function initDb(db, id, status) {
    store.mode = 'db'; store.db = db; store.base = 'data/users/' + id;
    return new Promise(resolve => {
      let done = false, cached = false;
      const finish = stale => { if (done) return; done = true; store.stale = !!stale; clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => { if (cached) finish(true); else status && status('slow'); }, 10000);

      db.doc(store.base + '/profile').onSnapshot(snap => {
        const m = snap.metadata || {};
        if (m.hasPendingWrites || busy(pathOf('profile'))) { if (!m.fromCache && !done) finish(false); return; }
        const data = snap.exists ? snap.data() : null;
        if (data && !same(S.profile, data)) { S.profile = CC.clone(data); if (done) changed('profile'); }
        if (m.fromCache) { if (data) cached = true; return; }
        if (store.stale) { store.stale = false; changed('fresh'); }
        finish(false);
      }, err => {
        store.dead = true;
        if (!done) { status && status('error', err); }
        else CC.toast('Lost the connection to your saved data. New changes may not save.');
      });

      KINDS.forEach(kind => {
        db.collection(`${store.base}/lists/${kind}`).onSnapshot(snap => {
          if (snap.metadata && snap.metadata.hasPendingWrites) return;
          const next = {};
          snap.docs.forEach(d => { const v = d.data(); if (v) next[d.id] = v; });
          let dirty = false;
          const cur = S[kind];
          Object.keys(next).forEach(k => {
            if (busy(pathOf(kind, k))) return;
            if (!same(cur[k], next[k])) { cur[k] = CC.clone(next[k]); dirty = true; }
          });
          if (!(snap.metadata && snap.metadata.fromCache)) {
            Object.keys(cur).forEach(k => { if (!(k in next) && !busy(pathOf(kind, k))) { delete cur[k]; dirty = true; } });
          }
          if (dirty && done) changed(kind);
        }, () => { });
      });
    });
  }

  /* ---------- import / export ---------- */
  CC.exportJSON = () => JSON.stringify({ app: 'CloseCoach', version: 1, exported: new Date().toISOString(), profile: S.profile, ...Object.fromEntries(KINDS.map(k => [k, S[k]])) }, null, 2);
  CC.importJSON = text => {
    const d = JSON.parse(text);
    if (!d || !d.profile || !d.profile.comp) throw new Error('That does not look like a CloseCoach export.');
    S.profile = d.profile; CC.saveProfile();
    KINDS.forEach(k => {
      const items = d[k] || {};
      Object.values(items).forEach(it => { if (it && it.id) CC.put(k, it); });
    });
  };
  CC.eraseAll = () => {
    KINDS.forEach(k => Object.keys(S[k]).forEach(id => CC.del(k, id)));
    if (store.mode === 'db') { store.db.doc(store.base + '/profile').delete().catch(() => { }); }
    S.profile = null;
    if (store.mode === 'local') { try { localStorage.removeItem(LSKEY); } catch (e) { } }
    if (store.mode === 'cloud') CC.cloud.write('profile', 'profile', 0);
  };
})();
