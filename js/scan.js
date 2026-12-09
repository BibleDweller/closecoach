/* Scan a comp sheet: read a photo on this phone, then let the person check the rows before anything is added.
   Nothing is uploaded. The text reader is loaded only when someone scans. */
(function () {
  const CC = window.CC, E = CC.esc;
  const VENDOR = 'js/vendor/ocr/';

  /* ---------- reading one line of the sheet ---------- */
  const PCT = /(\d+(?:\.\d+)?)\s*%/g;
  const NUM = /\$?\s*(\d[\d,]*(?:\.\d{1,2})?)/g;
  const cleanName = s => s.replace(/[|•·—–_*#]+/g, ' ').replace(/[^A-Za-z0-9&'()\/\-\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const toNum = s => parseFloat(String(s).replace(/,/g, ''));

  /* Turn one line of text into a product guess. Returns null for lines with no numbers (headings, blanks). */
  CC.parseSheetLine = line => {
    const raw = String(line || '').replace(/\s+/g, ' ').trim();
    if (!raw) return null;
    const pcts = [...raw.matchAll(PCT)].map(m => toNum(m[1]));
    const rest = raw.replace(PCT, ' ');
    const firstNum = raw.search(/\$?\s*\d/);
    if (firstNum < 0) return null;
    const name = cleanName(raw.slice(0, firstNum));
    const money = [...rest.matchAll(NUM)].map(m => toNum(m[1])).filter(v => v >= 0 && !(v >= 1990 && v <= 2100 && !/\$/.test(rest)));
    let pay = 'flat', rate = 0, price = 0;
    if (pcts.length) {
      pay = 'pct'; rate = pcts[0];
      price = money.length ? money[0] : 0;
    } else if (money.length >= 2) {
      const hi = Math.max(...money), lo = Math.min(...money);
      price = hi; rate = lo;
    } else if (money.length === 1) {
      rate = money[0];
    }
    const cat = /accessor/i.test(name) ? 'Accessory' : /add-?on|warrant|protect|plan/i.test(name) ? 'Add-on' : '';
    return { raw, name, cat, pay, rate, price, ok: !!name && rate > 0 };
  };
  CC.parseSheet = text => String(text || '').split(/\r?\n/).map(CC.parseSheetLine).filter(Boolean);

  /* ---------- loading and reading the photo ---------- */
  let loading = null;
  function loadReader() {
    if (window.Tesseract && window.Tesseract.createWorker) return Promise.resolve(window.Tesseract);
    if (loading) return loading;
    loading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = VENDOR + 'tesseract.min.js';
      s.onload = () => (window.Tesseract ? res(window.Tesseract) : rej(new Error('reader')));
      s.onerror = () => { loading = null; rej(new Error('reader')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  /* Shrink the photo and boost contrast so faint print reads better */
  async function toCanvas(file) {
    let src, w, h;
    try { src = await createImageBitmap(file); w = src.width; h = src.height; }
    catch (e) {
      src = new Image(); src.src = URL.createObjectURL(file);
      await src.decode(); w = src.naturalWidth; h = src.naturalHeight;
    }
    if (!w || !h) throw new Error('photo');
    const k = Math.min(1, 1800 / w);
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0, c.width, c.height);
    const img = g.getImageData(0, 0, c.width, c.height), d = img.data, hist = new Array(256).fill(0);
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      d[i] = d[i + 1] = d[i + 2] = v; hist[v]++;
    }
    const total = c.width * c.height; let acc = 0, lo = 0, hi = 255;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.02) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.02) { hi = v; break; } }
    const span = Math.max(1, hi - lo);
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.max(0, Math.min(255, Math.round((d[i] - lo) * 255 / span)));
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /* Ask Claude to read the sheet. Returns rows already shaped like the review table, or throws err.code. */
  async function readWithClaude(file) {
    const canvas = await toCanvas(file);
    const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.88));
    if (!blob) throw { code: 'photo' };
    const data = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
    let resp;
    try {
      resp = await fetch('/api/read-sheet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: data, media_type: 'image/jpeg' }) });
    } catch { throw { code: 'offline' }; }
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) throw { code: body.error || 'failed', status: resp.status };
    return (body.rows || []).map(r => ({
      name: r.name, cat: r.category || '', pay: r.pay || 'flat',
      rate: r.commission == null ? 0 : r.commission,
      price: r.customer_price == null ? 0 : r.customer_price,
      raw: r.note || '', ok: !!r.name && r.commission != null
    }));
  }

  async function readPhoto(file, progress) {
    const T = await loadReader();
    const canvas = await toCanvas(file);
    const worker = await T.createWorker('eng', 1, {
      workerPath: VENDOR + 'worker.min.js',
      corePath: VENDOR,
      langPath: VENDOR + 'lang',
      logger: m => { if (m.status === 'recognizing text' && progress) progress(Math.round((m.progress || 0) * 100)); }
    });
    try {
      const { data } = await worker.recognize(canvas);
      return data.text || '';
    } finally { await worker.terminate(); }
  }

  /* ---------- the sheet: photo, then a checked table ---------- */
  const PAY_OPTS = Object.keys(CC.PAY || {}).map(k => ({ v: k, l: CC.PAY[k].l }));
  const CAT_OPTS = [{ v: '', l: 'None' }, { v: 'Product', l: 'Product' }, { v: 'Add-on', l: 'Add-on' }, { v: 'Accessory', l: 'Accessory' }, { v: 'Service', l: 'Service' }];

  function reviewHTML(rows) {
    if (!rows.length) return `<div class="scan-none"><p>No product lines found in that photo.</p><p class="muted">Try again with the sheet flat, straight on and in good light, or add products by hand.</p></div>`;
    return `<p class="hint">Check each row. Commission is what you're paid, Customer pays is the typical price. Untick any row you don't want.</p>
      <div class="scan-head" aria-hidden="true"><span></span><span>Product</span><span>Category</span><span>Paid as</span><span>Your commission</span><span>Customer pays</span></div>
      <ul class="scan-rows">${rows.map((r, i) => `<li class="scan-row${r.ok ? '' : ' weak'}" data-i="${i}">
        <label class="scan-inc"><input type="checkbox" data-k="inc"${r.ok ? ' checked' : ''} aria-label="Include ${E(r.name || 'this row')}"></label>
        <input data-k="name" value="${E(r.name)}" aria-label="Product name" placeholder="Name">
        <select data-k="cat" aria-label="Category">${CC.opts(CAT_OPTS, r.cat)}</select>
        <select data-k="pay" aria-label="Paid as">${CC.opts(PAY_OPTS, r.pay)}</select>
        <input data-k="rate" inputmode="decimal" value="${E(r.rate || '')}" aria-label="Your commission">
        <input data-k="price" inputmode="decimal" value="${E(r.price || '')}" aria-label="Customer pays">
        <small class="scan-raw" title="What the photo said">${E(r.raw)}</small>
      </li>`).join('')}</ul>`;
  }

  /* Keep the rows that are ticked. Replace clears the typical products first. */
  function apply(api, replace) {
    const rows = [...api.root.querySelectorAll('.scan-row')].filter(li => li.querySelector('[data-k=inc]').checked).map(li => {
      const g = k => li.querySelector(`[data-k=${k}]`).value;
      return { name: g('name').trim(), cat: g('cat'), pay: g('pay'), rate: CC.n(g('rate')), price: CC.n(g('price')) };
    }).filter(r => r.name && r.rate >= 0);
    if (!rows.length) { CC.toast('Tick at least one row with a name'); return false; }
    const comp = api.comp;
    if (replace) comp.products = [];
    rows.forEach(r => comp.products.push({ id: CC.uid('p'), name: r.name, cat: r.cat, pay: CC.PAY[r.pay] ? r.pay : 'flat', rate: r.rate, price: r.price, qty: 1, unit: 'sale', split: 100 }));
    CC.toast(`${replace ? 'Replaced with' : 'Added'} ${CC.plural(rows.length, 'product')} from the sheet`);
    if (api.done) api.done();
  }

  CC.scanSheet = (comp, done) => {
    const m = CC.modal({
      title: 'Scan a comp sheet', size: 'wide',
      sub: 'Take a clear photo of your pay table, flat and in good light. Claude reads the photo to find your products. The app does not keep it.',
      body: `<div class="scan-in" id="scanIn"><div class="btn-row tight">
          <label class="btn primary scan-pick">${CC.icon('copy')}Take a photo<input type="file" accept="image/*" capture="environment" id="scanCam"></label>
          <label class="btn scan-pick">${CC.icon('copy')}Choose a photo<input type="file" accept="image/*" id="scanFile"></label></div>
        <p class="hint">Rows are never added until you tick them and press a button below.</p></div>
        <div id="scanOut" aria-live="polite"></div>`,
      actions: [
        { label: 'Cancel', kind: 'ghost' },
        { label: 'Add to my products', kind: 'ghost', onClick: api => apply(api, false) },
        { label: 'Replace my products', kind: 'primary', onClick: api => apply(api, true) }
      ]
    });
    m.comp = comp; m.done = done;
    const pick = id => m.q(id).addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const out = m.q('#scanOut'), inn = m.q('#scanIn');
      inn.hidden = true;
      out.innerHTML = `<div class="scan-busy"><div class="boot-dial"></div><p id="scanMsg">Reading the photo…</p></div>`;
      let rows = null, note = '';
      try {
        rows = await readWithClaude(f);
      } catch (err) {
        if (err.code === 'photo' || err.code === 'too_big' || err.code === 'refused') {
          inn.hidden = false;
          out.innerHTML = `<p class="gate-err">${err.code === 'too_big' ? 'That photo is too large. Try a closer shot of the sheet.' : err.code === 'refused' ? 'The reader could not use that photo. Try another one, or add products by hand.' : 'That photo could not be opened. Try another one.'}</p>`;
          return;
        }
        // The AI reader is unavailable, so read on this phone instead.
        try {
          rows = CC.parseSheet(await readPhoto(f, pct => { const p = m.q('#scanMsg'); if (p) p.textContent = `Reading the photo… ${pct}%`; }));
          note = `<p class="hint">Read on this phone without AI, so check the rows closely.</p>`;
        } catch (e2) {
          inn.hidden = false;
          out.innerHTML = `<p class="gate-err">The photo could not be read. Check your connection once, then try again, or add products by hand.</p>`;
          return;
        }
      }
      out.innerHTML = note + reviewHTML(rows);
      m.root.querySelector('.sheet-b').scrollTop = 0;
    });
    pick('#scanFile'); pick('#scanCam');
    setTimeout(() => { const b = m.q('.scan-pick'); if (b) b.focus(); }, 0);
  };
  CC.act.scanSheet = el => {
    const comp = el.dataset.target === 'draft' ? CC.ui.onb.draft.comp : CC.state.profile.comp;
    CC.scanSheet(comp, () => { if (el.dataset.target === 'draft') CC.render(); else { CC.saveProfile(); CC.render(); } });
  };
})();
