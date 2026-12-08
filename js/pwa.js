/* Install to Home Screen: the browser's install prompt where there is one, instructions on iPhone and iPad */
(function () {
  const CC = window.CC;
  const HIDE = 'closecoach:installTip';
  const pwa = CC.pwa = { prompt: null };
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const hidden = () => { try { return localStorage.getItem(HIDE) === '1'; } catch (e) { return true; } };
  const served = () => /^https?:$/.test(location.protocol) && !(window.claude && typeof window.claude.use === 'function') && !CC.framed;

  pwa.can = () => served() && !standalone() && (!!pwa.prompt || ios());

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    pwa.prompt = e;
    sync();
  });
  window.addEventListener('appinstalled', () => { pwa.prompt = null; sync(); CC.toast('CloseCoach is on your home screen'); });

  pwa.init = () => {
    if (served() && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
    sync();
  };
  function sync() {
    const b = document.getElementById('installBtn');
    if (b) b.hidden = !pwa.can();
    if (CC.current === 'today' && document.querySelector('.install-tip') == null && CC.installTip() && CC.render) CC.render();
  }

  pwa.install = async () => {
    if (pwa.prompt) {
      const p = pwa.prompt; pwa.prompt = null;
      p.prompt();
      try { await p.userChoice; } catch (e) { }
      sync();
      return;
    }
    CC.modal({
      title: 'Add CloseCoach to your home screen', size: 'small',
      body: `<ol class="steps-list"><li>Tap the Share button${CC.icon('send', 'inl')} in Safari's toolbar.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. CloseCoach opens full screen, like an app.</li></ol>`,
      actions: [{ label: 'Got it', kind: 'primary' }]
    });
  };
  CC.act.installApp = () => pwa.install();
  CC.act.hideInstall = () => { try { localStorage.setItem(HIDE, '1'); } catch (e) { } const t = document.querySelector('.install-tip'); if (t) t.remove(); };

  /* A small dismissible tip on Today */
  CC.installTip = () => {
    if (!pwa.can() || hidden()) return '';
    return `<div class="install-tip"><div><b>Put CloseCoach on your home screen.</b> It opens full screen, like an app, so logging a sale takes one tap.</div>
      <div class="it-a"><button type="button" class="btn sm primary" data-act="installApp">${ios() && !pwa.prompt ? 'Show me how' : 'Install app'}</button><button type="button" class="icon-btn sm" data-act="hideInstall" aria-label="Hide this tip">${CC.icon('x')}</button></div></div>`;
  };
})();
