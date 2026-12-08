/* CloseCoach core: helpers, formatting, dialogs, toasts, icons */
window.CC = window.CC || {};
(function () {
  const CC = window.CC;
  CC.act = {};      // click actions, keyed by data-act
  CC.views = {};    // view modules
  CC.ui = {};       // transient UI state per view
  CC.cap = { sample: null, dictation: null, tts: null };

  /* ---------- text & ids ---------- */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  CC.esc = v => (v == null ? '' : String(v).replace(/[&<>"']/g, c => ESC[c]));
  CC.uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  CC.debounce = (fn, ms) => {
    let t = null, args = [];
    const d = (...a) => { args = a; clearTimeout(t); t = setTimeout(() => { t = null; fn(...args); }, ms); };
    d.now = () => { if (t) { clearTimeout(t); t = null; fn(...args); } };
    return d;
  };
  CC.clone = o => JSON.parse(JSON.stringify(o));
  CC.plural = (n, one, many) => `${CC.int(n)} ${n === 1 ? one : (many || one + 's')}`;

  /* ---------- numbers ---------- */
  CC.n = v => { const x = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(x) ? x : 0; };
  const fmt = {};
  function nf(key, opts) {
    if (!fmt[key]) { try { fmt[key] = new Intl.NumberFormat(undefined, opts); } catch (e) { fmt[key] = new Intl.NumberFormat(undefined, { ...opts, currency: 'USD' }); } }
    return fmt[key];
  }
  CC.money = (v, o = {}) => {
    const cur = (CC.state && CC.state.profile && CC.state.profile.currency) || 'USD';
    v = +v || 0;
    if (o.compact && Math.abs(v) >= 10000) return nf(cur + 'c', { style: 'currency', currency: cur, notation: 'compact', maximumFractionDigits: 1 }).format(v);
    const cents = o.cents != null ? o.cents : Math.round(v * 100) % 100 !== 0 && Math.abs(v) < 1000;
    return nf(cur + (cents ? 'd' : 'w'), { style: 'currency', currency: cur, minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 }).format(v);
  };
  CC.int = v => nf('int', { maximumFractionDigits: 0 }).format(Math.round(+v || 0));
  CC.dec = (v, d = 1) => nf('d' + d, { maximumFractionDigits: d }).format(+v || 0);
  CC.pct = (v, d = 0) => CC.dec(v, d) + '%';

  /* ---------- dates (local, YYYY-MM-DD strings) ---------- */
  const pad = n => String(n).padStart(2, '0');
  CC.ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  CC.parse = s => { if (!s) return null; const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  CC.addDays = (s, n) => { const d = CC.parse(s); d.setDate(d.getDate() + n); return CC.ymd(d); };
  CC.daysBetween = (a, b) => Math.round((CC.parse(b) - CC.parse(a)) / 864e5);
  CC.fmtDate = (s, o) => (s ? CC.parse(s).toLocaleDateString(undefined, o || { month: 'short', day: 'numeric' }) : '');
  CC.rel = s => {
    if (!s) return '';
    const n = CC.daysBetween(CC.ymd(), s);
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n === -1) return 'Yesterday';
    if (n < 0) return `${-n} days overdue`;
    if (n < 7) return CC.parse(s).toLocaleDateString(undefined, { weekday: 'long' });
    return CC.fmtDate(s);
  };
  CC.stamp = ms => { const d = new Date(ms); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };

  /* ---------- icons (sprite lives in index.html) ---------- */
  CC.icon = (name, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  /* ---------- terms of the chosen sales type ---------- */
  CC.T = (pr = CC.state.profile) => {
    const t = (pr && pr.terms) || {};
    return {
      deal: t.deal || 'Deal', deals: t.deals || 'Deals', customer: t.customer || 'Customer',
      customers: t.customers || (t.customer ? t.customer + 's' : 'Customers'), won: t.won || 'Closed',
      quota: t.quota || 'Quota'
    };
  };
  CC.lc = s => String(s || '').toLowerCase();

  /* ---------- delegated events ---------- */
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a || a.disabled) return;
    const fn = CC.act[a.dataset.act];
    if (fn) { e.preventDefault(); fn(a, e); }
  });

  /* ---------- toasts ---------- */
  CC.toast = (msg, o = {}) => {
    const box = document.getElementById('toasts');
    if (!box) return;
    if (o.key) box.querySelectorAll('.toast').forEach(x => { if (x.dataset.key === o.key) x.remove(); });
    const t = document.createElement('div');
    t.className = 'toast';
    if (o.key) t.dataset.key = o.key;
    t.innerHTML = `<span></span>${o.undo ? '<button type="button" class="toast-btn">Undo</button>' : ''}`;
    t.firstChild.textContent = msg;
    box.appendChild(t);
    const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 200); };
    if (o.undo) t.querySelector('button').onclick = () => { o.undo(); kill(); };
    setTimeout(kill, o.undo ? 6000 : 3200);
  };

  /* ---------- modal sheets ---------- */
  let mcount = 0;
  CC.modal = ({ title, body = '', actions = [], size = '', onOpen, onClose, sub = '' }) => {
    const id = 'm' + (++mcount);
    const prev = document.activeElement;
    const scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.innerHTML = `<div class="sheet ${size}" role="dialog" aria-modal="true" aria-labelledby="${id}">
      <header class="sheet-h"><div><h2 id="${id}">${CC.esc(title)}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div>
      <button type="button" class="icon-btn" data-x aria-label="Close">${CC.icon('x')}</button></header>
      <div class="sheet-b">${body}</div>
      ${actions.length ? `<footer class="sheet-f">${actions.map((a, i) => `<button type="button" class="btn ${a.kind || ''}" data-i="${i}">${CC.esc(a.label)}</button>`).join('')}</footer>` : ''}
    </div>`;
    document.body.appendChild(scrim);
    document.body.classList.add('locked');
    const sheet = scrim.firstElementChild;
    const api = {
      root: sheet,
      close() {
        if (!scrim.isConnected) return;
        scrim.remove();
        if (!document.querySelector('.scrim')) document.body.classList.remove('locked');
        document.removeEventListener('keydown', onKey, true);
        if (onClose) onClose();
        if (prev && prev.focus && prev.isConnected) prev.focus();
      },
      q: s => sheet.querySelector(s),
      qa: s => [...sheet.querySelectorAll(s)]
    };
    function onKey(e) {
      if (document.querySelector('.scrim:last-of-type') !== scrim) return;
      if (e.key === 'Escape') { e.stopPropagation(); api.close(); }
      if (e.key === 'Tab') {
        const f = [...sheet.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', onKey, true);
    scrim.addEventListener('mousedown', e => { if (e.target === scrim) api.close(); });
    sheet.querySelector('[data-x]').onclick = () => api.close();
    sheet.querySelectorAll('.sheet-f [data-i]').forEach(b => {
      b.onclick = async () => {
        const a = actions[+b.dataset.i];
        const r = a.onClick ? await a.onClick(api) : undefined;
        if (r !== false) api.close();
      };
    });
    if (onOpen) onOpen(api);
    const f = sheet.querySelector('[autofocus]') || sheet.querySelector('.sheet-b input,.sheet-b select,.sheet-b textarea');
    if (f && window.matchMedia('(pointer:fine)').matches) f.focus(); else sheet.querySelector('[data-x]').focus();
    return api;
  };

  CC.confirm = ({ title, text = '', ok = 'Delete', danger = true }) => new Promise(res => {
    let done = false;
    CC.modal({
      title, size: 'small', body: `<p class="lead-text">${CC.esc(text)}</p>`,
      actions: [
        { label: 'Cancel', kind: 'ghost', onClick: () => { done = true; res(false); } },
        { label: ok, kind: danger ? 'danger' : 'primary', onClick: () => { done = true; res(true); } }
      ],
      onClose: () => { if (!done) res(false); }
    });
  });

  /* ---------- popover menu ---------- */
  CC.menu = (anchor, items) => {
    document.querySelectorAll('.pop').forEach(p => p.remove());
    const pop = document.createElement('div');
    pop.className = 'pop';
    pop.setAttribute('role', 'menu');
    pop.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button type="button" role="menuitem" data-i="${i}" class="${it.danger ? 'danger' : ''}">${it.icon ? CC.icon(it.icon) : ''}<span>${CC.esc(it.label)}</span></button>`).join('');
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let left = Math.min(window.innerWidth - w - 8, Math.max(8, r.right - w));
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    const close = () => { pop.remove(); document.removeEventListener('mousedown', out, true); document.removeEventListener('keydown', key, true); };
    const out = e => { if (!pop.contains(e.target)) close(); };
    const key = e => { if (e.key === 'Escape') { close(); anchor.focus(); } };
    setTimeout(() => { document.addEventListener('mousedown', out, true); document.addEventListener('keydown', key, true); });
    pop.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { close(); items[+b.dataset.i].run(); });
    const firstBtn = pop.querySelector('button');
    if (firstBtn) firstBtn.focus();
  };

  /* ---------- clipboard ---------- */
  CC.copy = async (text, msg = 'Copied') => {
    try { await navigator.clipboard.writeText(text); CC.toast(msg); }
    catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (_) { }
      ta.remove();
      CC.toast(ok ? msg : 'Copy was blocked. Select the text and copy it yourself.');
    }
  };

  /* ---------- form helpers ---------- */
  CC.opts = (list, sel) => list.map(o => {
    const v = typeof o === 'object' ? o.v : o, l = typeof o === 'object' ? o.l : o;
    return `<option value="${CC.esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${CC.esc(l)}</option>`;
  }).join('');
  CC.formData = root => {
    const o = {};
    root.querySelectorAll('[name]').forEach(el => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.value.trim();
    });
    return o;
  };
  CC.field = (label, input, cls = '') => `<label class="field ${cls}"><span class="lbl">${label}</span>${input}</label>`;

  /* Label table cells so stacked rows on phones show their column name */
  new MutationObserver(() => {
    document.querySelectorAll('.stack td:not([data-l])').forEach(c => {
      let i = 0, p = c;
      while ((p = p.previousElementSibling)) i += p.colSpan;
      const head = c.closest('table').tHead;
      c.dataset.l = head && head.rows[0] && head.rows[0].cells[i] ? head.rows[0].cells[i].textContent.trim() : '';
    });
  }).observe(document.documentElement, { childList: true, subtree: true });

  CC.framed = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
})();
