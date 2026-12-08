/* Drills: roleplay against a practice buyer, objection reps, history */
(function () {
  const CC = window.CC, E = CC.esc;
  CC.ui.drills = { tab: 'roleplay', session: null, obj: null, revealed: false };
  const SKILLS = [['opening', 'Opening'], ['discovery', 'Discovery'], ['objections', 'Handling objections'], ['close', 'Asking for the close']];
  const LEVEL = { Easy: 1, Medium: 2, Hard: 3 };
  const LEVEL_RULE = {
    Easy: "You're open to the idea and warm up quickly when the rep is friendly and clear.",
    Medium: "You're polite but guarded. You need real answers before you warm up.",
    Hard: "You're skeptical and short on time. Vague or long answers make you push back harder; you need two solid reasons before you soften."
  };
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

  /* ---------- AI helpers ---------- */
  CC.ask = async (input, o = {}) => {
    const s = CC.cap.sample;
    if (!s) throw { code: 'not_granted' };
    const r = await s(input, { cache: false, onText: o.onText, signal: o.signal });
    return (r && r.text) || '';
  };
  CC.askJSON = async input => {
    const s = CC.cap.sample;
    if (!s) throw { code: 'not_granted' };
    if (typeof s.json === 'function') { try { return await s.json(input); } catch (e) { if (e && (e.code === 'not_granted' || e.code === 'rate_limited')) throw e; } }
    const r = await s(input, { cache: false });
    const t = ((r && r.text) || '').replace(/```json|```/g, '');
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    return JSON.parse(t.slice(a, b + 1));
  };
  function aiError(e) {
    const c = e && e.code;
    if (c === 'not_granted') { CC.cap.sample = null; return 'Claude is not available for drills here, so the scripted buyer takes over.'; }
    if (c === 'rate_limited') return 'Claude needs a moment. Wait a few seconds, then send again.';
    return 'The practice buyer did not answer. Send your line again.';
  }

  const ctx = () => {
    const pr = CC.state.profile, p = CC.preset(pr.typeId);
    const prods = pr.comp.products.map(x => x.name).join(', ');
    return `The rep sells ${p.id === 'custom' ? 'products and services' : p.name.toLowerCase()}${pr.company ? ' for ' + pr.company : ''}. What they offer: ${prods}.`;
  };
  const transcriptText = tr => tr.map(m => (m.who === 'buyer' ? 'Buyer: ' : 'Rep: ') + m.text).join('\n');

  function buyerPrompt(s) {
    const sc = s.scenario;
    return `You are playing the buyer in a sales practice drill. Stay fully in character.

${ctx()}
Scenario: ${sc.title}
Setting: ${sc.setting}
You are: ${sc.persona}
Difficulty: ${sc.level}. ${LEVEL_RULE[sc.level] || LEVEL_RULE.Medium}
Concerns you hold. Raise them naturally, one at a time, in your own words, when they fit the conversation. Never list them:
${sc.concerns.map(c => '- ' + c).join('\n')}
If you hesitate at the end, it sounds like: ${sc.hold}

How to behave:
- Reply with only your next spoken line as the buyer: one to three short sentences of plain speech. No stage directions, no quotation marks, no name labels.
- React to what the rep actually said. Acknowledging your concern, asking good questions and tying the offer to what you care about warms you up. Being pushy, vague or long-winded makes you resist.
- Only agree to move forward once your main concerns are handled and the rep clearly asks for a commitment. When you agree, finish your line with [DEAL].
- If the rep is rude, or you have firmly decided no, finish your line with [END].
- Never mention that this is practice, a drill, or an AI.

Conversation so far:
${transcriptText(s.tr)}
Buyer:`;
  }

  function scorePrompt(s) {
    const sc = s.scenario;
    return `You are a sales coach scoring a practice roleplay. ${ctx()}
Scenario: ${sc.title}. Setting: ${sc.setting}. Buyer: ${sc.persona}. The rep's goal: ${sc.goal}

Transcript:
${transcriptText(s.tr)}

Score the rep only. Each skill is 0 to 10, where 5 is average, 7 is solid and 9 or more is rare. Judge only what is in the transcript; a skill the rep never got to scores low.
Return JSON only, exactly this shape:
{"opening":0,"discovery":0,"objections":0,"close":0,"overall":0,"summary":"one sentence verdict","strengths":["specific strength","specific strength"],"fix":"the single most useful change for next time, specific to this conversation","better":{"said":"a short line the rep actually said, quoted exactly","try":"a stronger version of that line"}}
overall is 0 to 100.`;
  }

  /* ---------- dictation & voice ---------- */
  let dictBase = '', dictBound = false;
  CC.bindDictation = () => {
    const d = CC.cap.dictation;
    if (!d || dictBound) return;
    dictBound = true;
    try {
      d.onPartial(({ text }) => { const t = CC._dictTarget; if (t && t.isConnected) t.value = (dictBase + ' ' + text).trim(); });
      d.onFinal(({ text }) => { const t = CC._dictTarget; if (t && t.isConnected) { dictBase = (dictBase + ' ' + text).trim(); t.value = dictBase; t.dispatchEvent(new Event('input', { bubbles: true })); } });
      d.onState(({ state }) => { CC._dictOn = state === 'listening'; document.querySelectorAll('[data-act=mic]').forEach(b => { b.classList.toggle('on', CC._dictOn); b.setAttribute('aria-pressed', CC._dictOn); }); });
    } catch (e) { }
  };
  CC.act.mic = el => {
    const d = CC.cap.dictation;
    if (!d) return;
    if (CC._dictOn) { d.stop().catch(() => { }); return; }
    const t = document.getElementById(el.dataset.for);
    CC._dictTarget = t; dictBase = t ? t.value.trim() : '';
    d.start().catch(e => {
      if (e && e.code === 'not_granted') { CC.cap.dictation = null; document.querySelectorAll('[data-act=mic]').forEach(b => b.remove()); CC.toast('Microphone is off for this page. Type your answers instead.'); }
      else if (e && e.code !== 'dismissed') CC.toast('Could not start the microphone.');
    });
  };
  const micBtn = forId => CC.cap.dictation ? `<button type="button" class="icon-btn mic" data-act="mic" data-for="${forId}" aria-label="Speak your answer" aria-pressed="false">${CC.icon('drills')}</button>` : '';
  const speakOn = () => !!CC.cap.tts && store('cc:speak') === '1';
  function speak(text) {
    if (!speakOn()) return;
    CC.cap.tts.speak(text, { voice: 'rounded' }).catch(e => { if (e && e.code === 'not_granted') { CC.cap.tts = null; } });
  }
  CC.act.speakToggle = el => {
    const on = !speakOn();
    store('cc:speak', on ? '1' : '0');
    el.setAttribute('aria-pressed', on);
    el.classList.toggle('on', on);
    if (!on && CC.cap.tts) try { CC.cap.tts.stop(); } catch (e) { }
  };

  /* ---------- picker ---------- */
  function meter(level) {
    const n = LEVEL[level] || 2;
    return `<span class="meter" title="${E(level)}" aria-label="${E(level)}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
  }
  function picker() {
    const sc = CC.scenarios();
    const pr = CC.state.profile;
    const last = {};
    CC.list('drills').forEach(d => { if (!last[d.scenarioId] || last[d.scenarioId].created < d.created) last[d.scenarioId] = d; });
    return `<div class="engine ${CC.cap.sample ? 'ai' : ''}">${CC.cap.sample
      ? `${CC.icon('drills')}<p><b>Claude plays the buyer</b> and scores you when you finish. ${CC.cap.dictation ? 'Use the mic to say your lines out loud.' : ''}</p>`
      : `${CC.icon('drills')}<p><b>Scripted buyer.</b> The buyer raises each concern in turn and you rate yourself at the end. ${window.claude ? '' : 'Open CloseCoach inside Claude to practice against a live AI buyer.'}</p>`}</div>
    <div class="scen-grid">${sc.map(s => {
      const custom = (pr.customScenarios || []).some(c => c.id === s.id);
      const l = last[s.id];
      return `<article class="scen">
        <header><span class="lvl">${meter(s.level)}${E(s.level)}</span>${custom ? `<button type="button" class="icon-btn sm" data-act="scenMenu" data-id="${E(s.id)}" aria-label="Edit or delete">${CC.icon('more')}</button>` : ''}</header>
        <h3>${E(s.title)}</h3><p class="scen-set">${E(s.setting)}</p><p class="scen-who">${E(s.persona)}</p>
        <footer><span class="muted">${l ? (l.overall != null ? 'Last score ' + CC.int(l.overall) : 'Practiced') + ', ' + E(CC.fmtDate(CC.ymd(new Date(l.created)))) : 'Not practiced yet'}</span><button type="button" class="btn" data-act="startScenario" data-id="${E(s.id)}">${CC.icon('play')}Start</button></footer>
      </article>`;
    }).join('')}
      <button type="button" class="scen add" data-act="newScenario">${CC.icon('plus')}<span class="h3">Write your own scenario</span><span class="muted">Use a real conversation you lost, or one you dread.</span></button>
    </div>`;
  }

  /* ---------- session ---------- */
  CC.act.startScenario = el => {
    const sc = CC.scenarios().find(s => s.id === el.dataset.id);
    if (!sc) return;
    if (CC.closeModals) CC.closeModals();
    CC.ui.drills.session = { scenario: sc, mode: CC.cap.sample ? 'ai' : 'scripted', tr: [{ who: 'buyer', text: sc.opener }], beat: 0, t0: Date.now(), busy: false, over: false, result: null };
    CC.ui.drills.tab = 'roleplay';
    if (location.hash !== '#drills') location.hash = 'drills'; else CC.render();
    setTimeout(() => speak(sc.opener), 50);
  };

  function bubbles(s) {
    const who = s.scenario.persona.split(/[,(]/)[0].trim();
    return s.tr.map(m => `<div class="msg ${m.who}"><span class="msg-who">${m.who === 'buyer' ? E(who) : 'You'}</span><p>${E(m.text)}</p></div>`).join('') +
      (s.busy ? `<div class="msg buyer typing" id="streaming"><span class="msg-who">${E(who)}</span><p><span class="dots"><i></i><i></i><i></i></span></p></div>` : '');
  }

  function sessionView(root) {
    const s = CC.ui.drills.session, sc = s.scenario;
    if (s.result) return scoreView(root, s);
    if (s.over) return rateView(root, s);
    root.innerHTML = `
      <header class="vh"><div><button type="button" class="back" data-act="leaveDrill">${CC.icon('left')}All drills</button><h1>${E(sc.title)}</h1><p class="sub">${E(sc.level)} buyer. ${s.mode === 'ai' ? 'Claude is playing the buyer.' : 'Scripted buyer.'}</p></div>
        <div class="vh-a"><span class="timer" id="timer">0:00</span>${CC.cap.tts ? `<button type="button" class="btn ${speakOn() ? 'on' : ''}" data-act="speakToggle" aria-pressed="${speakOn()}">${CC.icon('speaker')}Read buyer aloud</button>` : ''}
        <button type="button" class="btn primary" data-act="endDrill">${CC.icon('flag')}End and score</button></div></header>
      <div class="drill">
        <section class="panel convo"><div class="msgs" id="msgs" aria-live="polite">${bubbles(s)}</div>
          <form class="composer" id="composer"><label class="vh-only" for="say">Your line</label><textarea id="say" rows="2" placeholder="Say what you'd say. Enter sends, Shift+Enter for a new line."></textarea>${micBtn('say')}<button type="submit" class="btn primary" id="sendBtn" aria-label="Send">${CC.icon('send')}</button></form>
        </section>
        <aside class="panel brief">
          <h2>The setup</h2><p>${E(sc.setting)}</p>
          <h3>Who you're talking to</h3><p>${E(sc.persona)}</p>
          <h3>Your goal</h3><p>${E(sc.goal)}</p>
          <h3>Keep in mind</h3><ul class="tips"><li>Ask before you answer. One question uncovers more than three claims.</li><li>Use their words back to them.</li><li>Ask for a clear next step before you finish.</li></ul>
        </aside>
      </div>`;
    const msgs = root.querySelector('#msgs');
    msgs.scrollTop = msgs.scrollHeight;
    const say = root.querySelector('#say');
    const form = root.querySelector('#composer');
    form.addEventListener('submit', e => { e.preventDefault(); send(say.value); });
    say.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(say.value); } });
    if (window.matchMedia('(pointer:fine)').matches) say.focus();
    clearInterval(CC._timer);
    const tick = () => { const el = document.getElementById('timer'); if (!el) return clearInterval(CC._timer); const sec = Math.floor((Date.now() - s.t0) / 1000); el.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
    tick(); CC._timer = setInterval(tick, 1000);
  }

  const ACK = ['Hm.', 'Okay.', 'Fair enough.', 'I hear you.', 'Sure.'];
  const closeRe = /\b(sign|get (you |this |it |things )?(started|going|scheduled|set up)|move forward|go ahead|ready to|set (it|you|that) up|schedule|book|lock (it |you )?in|paperwork|agreement|approve|next step|today|tonight|tomorrow|this week|start date|install|deliver|bind|apply|submit)\b/i;

  async function send(text) {
    const s = CC.ui.drills.session;
    text = (text || '').trim();
    if (!s || s.busy || s.over || !text) return;
    if (CC._dictOn && CC.cap.dictation) CC.cap.dictation.stop().catch(() => { });
    s.tr.push({ who: 'rep', text });
    const say = document.getElementById('say'); if (say) say.value = '';
    dictBase = '';
    if (s.mode === 'scripted') {
      s.beat++;
      const sc = s.scenario;
      let line, end = null;
      const asked = /\?/.test(text);
      if (s.beat <= sc.concerns.length) line = (asked && s.beat > 1 ? ACK[s.beat % ACK.length] + ' ' : '') + sc.concerns[s.beat - 1];
      else if (s.beat === sc.concerns.length + 1) line = sc.hold;
      else { const closed = closeRe.test(text) && /\?|let's|lets/i.test(text); line = closed ? 'Okay. You answered what I needed. What do we do next?' : "I appreciate your time. Let me think it over and I'll reach out."; end = closed ? 'deal' : 'end'; }
      s.busy = true; refreshMsgs();
      setTimeout(() => { s.busy = false; s.tr.push({ who: 'buyer', text: line }); speak(line); if (end) { s.outcome = end; finish(s); } else refreshMsgs(); }, 650 + Math.min(1200, line.length * 12));
      return;
    }
    s.busy = true; refreshMsgs();
    try {
      const raw = await CC.ask(buyerPrompt(s), {
        onText: ({ text: t }) => { const el = document.querySelector('#streaming p'); if (el && t && !/^thinking/i.test(t)) el.textContent = clean(t); }
      });
      let out = clean(raw);
      const deal = /\[DEAL\]/i.test(raw), ended = /\[END\]/i.test(raw);
      if (!out) out = deal ? "Okay, let's do it." : '...';
      s.busy = false;
      s.tr.push({ who: 'buyer', text: out });
      speak(out);
      if (deal || ended) { s.outcome = deal ? 'deal' : 'end'; finish(s); } else refreshMsgs();
    } catch (e) {
      s.busy = false;
      s.tr.pop();
      const msg = aiError(e);
      if (!CC.cap.sample) { s.mode = 'scripted'; s.beat = s.tr.filter(m => m.who === 'rep').length; }
      CC.toast(msg);
      if (CC.current === 'drills') { CC.render(); const sy = document.getElementById('say'); if (sy) sy.value = text; }
    }
  }
  const clean = t => String(t || '').replace(/\[(DEAL|END)\]/gi, '').replace(/^\s*(buyer|prospect|customer)\s*:\s*/i, '').replace(/^["“]|["”]$/g, '').trim();

  function refreshMsgs() {
    const m = document.getElementById('msgs');
    if (!m || !CC.ui.drills.session) return;
    m.innerHTML = bubbles(CC.ui.drills.session);
    m.scrollTop = m.scrollHeight;
    const b = document.getElementById('sendBtn'); if (b) b.disabled = CC.ui.drills.session.busy;
  }

  async function finish(s) {
    s.over = true;
    s.secs = Math.round((Date.now() - s.t0) / 1000);
    clearInterval(CC._timer);
    const reps = s.tr.filter(m => m.who === 'rep').length;
    if (s.mode === 'ai' && CC.cap.sample && reps >= 2) {
      s.scoring = true; CC.render();
      try {
        const j = await CC.askJSON(scorePrompt(s));
        const c = v => Math.max(0, Math.min(10, Math.round(CC.n(v))));
        const scores = {}; SKILLS.forEach(([k]) => (scores[k] = c(j[k])));
        s.result = {
          scores, overall: Math.max(0, Math.min(100, Math.round(CC.n(j.overall) || (Object.values(scores).reduce((a, b) => a + b, 0) * 2.5)))),
          summary: String(j.summary || ''), strengths: (Array.isArray(j.strengths) ? j.strengths : []).map(String).slice(0, 3), fix: String(j.fix || ''),
          better: j.better && j.better.try ? { said: String(j.better.said || ''), try: String(j.better.try) } : null, by: 'ai'
        };
        save(s);
      } catch (e) { s.scoring = false; CC.toast('Scoring did not come back. Rate yourself instead.'); }
      s.scoring = false;
      CC.render();
    } else CC.render();
  }

  function stats(s) {
    const reps = s.tr.filter(m => m.who === 'rep');
    const words = reps.reduce((a, m) => a + m.text.split(/\s+/).filter(Boolean).length, 0);
    const buyerWords = s.tr.filter(m => m.who === 'buyer').reduce((a, m) => a + m.text.split(/\s+/).filter(Boolean).length, 0);
    return { turns: reps.length, questions: reps.filter(m => /\?/.test(m.text)).length, avg: reps.length ? words / reps.length : 0, talk: words + buyerWords ? words / (words + buyerWords) * 100 : 0, closed: reps.some(m => closeRe.test(m.text) && /\?|let's|lets/i.test(m.text)) };
  }
  const statRow = st => `<ul class="stats">
    <li><span class="ro-l">Questions you asked</span><span class="ro-v sm">${st.questions}</span></li>
    <li><span class="ro-l">Words per turn</span><span class="ro-v sm">${CC.int(st.avg)}</span></li>
    <li><span class="ro-l">Your share of the talking</span><span class="ro-v sm">${CC.pct(st.talk)}</span></li>
    <li><span class="ro-l">Asked for a commitment</span><span class="ro-v sm">${st.closed ? 'Yes' : 'No'}</span></li></ul>`;

  function rateView(root, s) {
    const st = stats(s);
    if (s.scoring) {
      root.innerHTML = `<header class="vh"><div><h1>${E(s.scenario.title)}</h1><p class="sub">Scoring your conversation.</p></div></header><section class="panel scoring"><div class="boot-dial"></div><p>Claude is reading the transcript and scoring each skill.</p></section>`;
      return;
    }
    root.innerHTML = `
      <header class="vh"><div><button type="button" class="back" data-act="leaveDrill">${CC.icon('left')}All drills</button><h1>How did that go?</h1><p class="sub">${E(s.scenario.title)}. ${s.outcome === 'deal' ? 'The buyer agreed to move forward.' : s.outcome === 'end' ? 'The buyer ended it.' : 'You ended the drill.'}</p></div></header>
      <div class="cols-2-1 top">
        <section class="panel"><header class="ph"><h2>Rate yourself</h2></header>
          <form class="form" id="rateForm">${SKILLS.map(([k, l]) => `<fieldset class="field rate"><legend class="lbl">${l}</legend><div class="seg">${[1, 2, 3, 4, 5].map(v => `<label><input type="radio" name="${k}" value="${v}"${v === 3 ? ' checked' : ''}><span>${v}</span></label>`).join('')}</div></fieldset>`).join('')}
          ${CC.field('One thing to do differently next time', `<input name="fix" id="rf-fix" placeholder="Ask who else decides before pricing">`)}
          <div class="row-end"><button type="button" class="btn ghost" data-act="discardDrill">Don't save</button><button type="submit" class="btn primary">Save scorecard</button></div></form></section>
        <section class="panel"><header class="ph"><h2>From the transcript</h2></header>${statRow(st)}
          <details class="tr-d"><summary>Read the conversation</summary><div class="msgs static">${bubbles({ ...s, busy: false })}</div></details></section>
      </div>`;
    root.querySelector('#rateForm').addEventListener('submit', e => {
      e.preventDefault();
      const f = CC.formData(e.target);
      const scores = {}; SKILLS.forEach(([k]) => (scores[k] = CC.n(f[k]) * 2));
      s.result = { scores, overall: Math.round(Object.values(scores).reduce((a, b) => a + b, 0) * 2.5), summary: 'Self-rated.', strengths: [], fix: f.fix || '', better: null, by: 'self' };
      save(s); CC.render();
    });
  }

  function save(s) {
    const r = s.result;
    const item = CC.put('drills', { scenarioId: s.scenario.id, title: s.scenario.title, level: s.scenario.level, mode: s.mode, by: r.by, tr: s.tr.slice(0, 80), scores: r.scores, overall: r.overall, summary: r.summary, strengths: r.strengths, fix: r.fix, better: r.better, outcome: s.outcome || 'stopped', secs: s.secs || 0 });
    s.savedId = item.id;
  }

  function card(r, extra = '') {
    return `<div class="scorecard">
      <div class="sc-top"><div class="sc-big"><span>${CC.int(r.overall)}</span><small>/100</small></div><p class="sc-sum">${E(r.summary || '')}</p></div>
      <div class="sc-bars">${SKILLS.map(([k, l]) => `<div class="sc-row"><span>${l}</span><span class="sc-bar"><span style="width:${(CC.n(r.scores[k]) * 10).toFixed(0)}%"></span></span><span class="sc-v">${CC.int(r.scores[k])}</span></div>`).join('')}</div>
      ${r.strengths && r.strengths.length ? `<h3>What worked</h3><ul class="tips">${r.strengths.map(x => `<li>${E(x)}</li>`).join('')}</ul>` : ''}
      ${r.fix ? `<h3>Fix next time</h3><p>${E(r.fix)}</p>` : ''}
      ${r.better ? `<h3>Say it better</h3><div class="better">${r.better.said ? `<p class="said">${E(r.better.said)}</p>` : ''}<p class="try">${E(r.better.try)}</p></div>` : ''}
      ${extra}</div>`;
  }

  function scoreView(root, s) {
    root.innerHTML = `
      <header class="vh"><div><button type="button" class="back" data-act="leaveDrill">${CC.icon('left')}All drills</button><h1>${E(s.scenario.title)}</h1><p class="sub">${s.outcome === 'deal' ? 'The buyer agreed to move forward.' : s.outcome === 'end' ? 'The buyer ended the conversation.' : 'You ended the drill.'} ${CC.plural(Math.round((s.secs || 0) / 60) || 1, 'minute')}.</p></div>
        <div class="vh-a"><button type="button" class="btn" data-act="startScenario" data-id="${E(s.scenario.id)}">${CC.icon('redo')}Run it again</button><button type="button" class="btn primary" data-act="leaveDrill">Done</button></div></header>
      <div class="cols-2-1 top"><section class="panel">${card(s.result)}</section>
        <section class="panel"><header class="ph"><h2>Transcript</h2></header>${statRow(stats(s))}<div class="msgs static">${bubbles({ ...s, busy: false })}</div></section></div>`;
  }

  CC.act.endDrill = async () => {
    const s = CC.ui.drills.session;
    if (!s || s.over) return;
    if (!s.tr.some(m => m.who === 'rep')) { CC.ui.drills.session = null; clearInterval(CC._timer); return CC.render(); }
    s.outcome = s.outcome || 'stopped';
    finish(s);
  };
  CC.act.leaveDrill = async () => {
    const s = CC.ui.drills.session;
    if (s && !s.result && !s.over && s.tr.some(m => m.who === 'rep')) {
      if (!(await CC.confirm({ title: 'Leave without scoring?', text: 'This conversation will not be saved.', ok: 'Leave' }))) return;
    }
    if (CC.cap.tts) try { CC.cap.tts.stop(); } catch (e) { }
    CC.ui.drills.session = null; clearInterval(CC._timer); CC.render();
  };
  CC.act.discardDrill = () => { CC.ui.drills.session = null; CC.render(); };

  /* ---------- custom scenarios ---------- */
  function scenarioForm(sc) {
    const isNew = !sc;
    sc = sc || { title: '', setting: '', persona: '', goal: '', level: 'Medium', opener: '', concerns: ['', '', ''], hold: '' };
    CC.modal({
      title: isNew ? 'Write a scenario' : 'Edit scenario', size: 'wide',
      body: `<form class="form" id="scForm">
        <div class="f2">${CC.field('Title', `<input name="title" id="sf-title" value="${E(sc.title)}" placeholder="Callback after the first visit" autofocus>`)}
        ${CC.field('Difficulty', `<select name="level" id="sf-level">${CC.opts(['Easy', 'Medium', 'Hard'], sc.level)}</select>`)}</div>
        ${CC.field('Setting', `<input name="setting" id="sf-setting" value="${E(sc.setting)}" placeholder="Where you are and what just happened">`)}
        ${CC.field('The buyer', `<input name="persona" id="sf-persona" value="${E(sc.persona)}" placeholder="Name, age, situation, what they care about">`)}
        ${CC.field('Your goal', `<input name="goal" id="sf-goal" value="${E(sc.goal)}" placeholder="Book the appointment, get the signature">`)}
        ${CC.field('Their first line', `<input name="opener" id="sf-opener" value="${E(sc.opener)}" placeholder="What they say when you start">`)}
        ${[0, 1, 2].map(i => CC.field(`Concern ${i + 1}`, `<input name="c${i}" id="sf-c${i}" value="${E(sc.concerns[i] || '')}" placeholder="In their words">`)).join('')}
        ${CC.field('How they stall at the end', `<input name="hold" id="sf-hold" value="${E(sc.hold)}" placeholder="Let me think about it">`)}
      </form>`,
      actions: [{ label: 'Cancel', kind: 'ghost' }, {
        label: isNew ? 'Add scenario' : 'Save', kind: 'primary', onClick: m => {
          const f = CC.formData(m.q('#scForm'));
          if (!f.title || !f.opener) { CC.toast('Add at least a title and their first line'); return false; }
          const item = { id: sc.id || CC.uid('sc'), title: f.title, level: f.level, setting: f.setting, persona: f.persona || 'A prospective buyer', goal: f.goal || 'Get a clear next step.', opener: f.opener, concerns: [f.c0, f.c1, f.c2].filter(Boolean), hold: f.hold || "Let me think about it." };
          if (!item.concerns.length) item.concerns = ["I'm not sure this is for us."];
          const pr = CC.state.profile;
          pr.customScenarios = (pr.customScenarios || []).filter(x => x.id !== item.id).concat([item]);
          CC.saveProfile(); CC.render(); CC.toast(isNew ? 'Scenario added' : 'Scenario saved');
        }
      }]
    });
  }
  CC.act.newScenario = () => scenarioForm(null);
  CC.act.scenMenu = el => {
    const pr = CC.state.profile, sc = (pr.customScenarios || []).find(x => x.id === el.dataset.id);
    if (!sc) return;
    CC.menu(el, [{ label: 'Edit', icon: 'notes', run: () => scenarioForm(sc) }, { label: 'Delete', icon: 'trash', danger: true, run: () => { pr.customScenarios = pr.customScenarios.filter(x => x.id !== sc.id); CC.saveProfile(); CC.render(); CC.toast('Scenario deleted'); } }]);
  };

  /* ---------- objection reps ---------- */
  const RATE = [{ v: 2, l: 'Nailed it' }, { v: 1, l: 'Almost' }, { v: 0, l: 'Missed it' }];
  function mastery(id) {
    const r = (CC.state.profile.reps || {})[id];
    if (!r || !r.hist || !r.hist.length) return -1;
    return r.hist.reduce((a, b) => a + b, 0) / r.hist.length;
  }
  function objectionsView() {
    const u = CC.ui.drills, list = CC.objections();
    if (!list.length) return '<p class="empty">No objections yet.</p>';
    const order = list.slice().sort((a, b) => mastery(a.id) - mastery(b.id));
    if (!list.find(o => o.id === u.obj)) { u.obj = order[0].id; u.revealed = false; }
    const o = list.find(x => x.id === u.obj);
    const reps = CC.state.profile.reps || {};
    const idx = list.indexOf(o);
    return `<div class="obj">
      <section class="panel obj-card">
        <div class="obj-meta"><span>${idx + 1} of ${list.length}</span>${reps[o.id] ? `<span>Practiced ${CC.plural(reps[o.id].n, 'time')}</span>` : '<span>New</span>'}</div>
        <blockquote class="obj-q">${E(o.text)}</blockquote>
        <div class="field"><label class="lbl" for="objA">Your answer</label><div class="say-row"><textarea id="objA" rows="3" placeholder="Answer it the way you would at the door or on the call"></textarea>${micBtn('objA')}</div></div>
        <div class="row-end left">${!u.revealed ? `<button type="button" class="btn primary" data-act="objReveal">Show a strong answer</button>${CC.cap.sample ? `<button type="button" class="btn" data-act="objFeedback">Get feedback</button>` : ''}` : ''}<button type="button" class="btn ghost" data-act="objNext">Skip</button></div>
        <div id="objFb" class="obj-fb" aria-live="polite" hidden></div>
        ${u.revealed ? `<div class="obj-ans"><span class="pill">${E(o.tactic || 'Your answer')}</span><p>${E(o.answer || '')}</p>
          <div class="rate-row"><span class="lbl">How close were you?</span>${RATE.map(r => `<button type="button" class="btn" data-act="objRate" data-v="${r.v}">${r.l}</button>`).join('')}</div></div>` : ''}
      </section>
      <aside class="panel obj-list"><header class="ph"><h2>Your objections</h2><button type="button" class="ph-link" data-act="newObjection">Add one</button></header>
        <ul>${order.map(x => { const m = mastery(x.id); const r = reps[x.id]; return `<li class="${x.id === o.id ? 'on' : ''}"><button type="button" data-act="objPick" data-id="${E(x.id)}"><span class="ol-t">${E(x.text)}</span><span class="ol-m" aria-label="${m < 0 ? 'Not practiced' : 'Recent results'}">${(r && r.hist ? r.hist : []).slice(-5).map(v => `<i class="r${v}"></i>`).join('') || '<em>new</em>'}</span></button></li>`; }).join('')}</ul></aside>
    </div>`;
  }
  CC.act.objReveal = () => { const a = document.getElementById('objA'); CC.ui.drills.draft = a ? a.value : ''; CC.ui.drills.revealed = true; CC.render(); const b = document.getElementById('objA'); if (b) b.value = CC.ui.drills.draft || ''; };
  CC.act.objPick = el => { CC.ui.drills.obj = el.dataset.id; CC.ui.drills.revealed = false; CC.render(); };
  CC.act.objNext = () => {
    const list = CC.objections(), u = CC.ui.drills;
    const order = list.slice().sort((a, b) => mastery(a.id) - mastery(b.id)).filter(o => o.id !== u.obj);
    u.obj = order.length ? order[0].id : u.obj; u.revealed = false; CC.render();
  };
  CC.act.objRate = el => {
    const pr = CC.state.profile, id = CC.ui.drills.obj;
    pr.reps = pr.reps || {};
    const r = pr.reps[id] || { n: 0, hist: [] };
    r.n++; r.hist = (r.hist || []).concat([+el.dataset.v]).slice(-5); r.at = CC.ymd();
    pr.reps[id] = r;
    CC.saveProfile({ delay: 400 });
    CC.act.objNext();
  };
  CC.act.objFeedback = async el => {
    const a = document.getElementById('objA'), fb = document.getElementById('objFb');
    const o = CC.objections().find(x => x.id === CC.ui.drills.obj);
    if (!a || !a.value.trim()) { CC.toast('Write or say your answer first'); return; }
    el.disabled = true; fb.hidden = false; fb.textContent = 'Reading your answer...';
    try {
      await CC.ask(`You coach sales reps on objection handling. ${ctx()}
The buyer said: "${o.text}"
The rep answered: "${a.value.trim()}"
In two or three short sentences, say what worked and what to change. Then give one stronger line the rep could say, starting with "Try:". Plain text, no headings, no lists.`, { onText: ({ text }) => { if (text && !/^thinking/i.test(text)) fb.textContent = text; } }).then(t => { fb.textContent = t; });
    } catch (e) { fb.textContent = aiError(e); }
    el.disabled = false;
  };
  CC.act.newObjection = () => {
    CC.modal({
      title: 'Add an objection', body: `<form class="form" id="obForm">${CC.field('What they say', `<input name="text" id="of-text" placeholder="We're going to wait until spring" autofocus>`)}${CC.field('Approach <span class="opt">optional</span>', `<input name="tactic" id="of-tactic" placeholder="Agree, then find the real reason">`)}${CC.field('Your best answer', `<textarea name="answer" id="of-answer" rows="3"></textarea>`)}</form>`,
      actions: [{ label: 'Cancel', kind: 'ghost' }, {
        label: 'Add objection', kind: 'primary', onClick: m => {
          const f = CC.formData(m.q('#obForm'));
          if (!f.text) { CC.toast('Add what the buyer says'); return false; }
          const pr = CC.state.profile;
          const item = { id: CC.uid('ob'), text: f.text, tactic: f.tactic, answer: f.answer || 'Write your best answer here once you find one that works.' };
          pr.customObjections = (pr.customObjections || []).concat([item]);
          CC.saveProfile(); CC.ui.drills.obj = item.id; CC.ui.drills.revealed = false; CC.render();
        }
      }]
    });
  };

  /* ---------- history ---------- */
  function history() {
    const ds = CC.list('drills').sort((a, b) => b.created - a.created);
    if (!ds.length) return `<div class="empty"><p>No drills yet. Finished roleplays land here with their scorecards.</p></div>`;
    const recent = ds.slice(0, 10).reverse();
    const spark = recent.length > 1 ? `<div class="hist-trend" aria-label="Scores of your last ${recent.length} drills">${recent.map(d => `<span title="${E(d.title)}: ${CC.int(d.overall)}" style="height:${Math.max(6, CC.n(d.overall))}%"></span>`).join('')}</div>` : '';
    return `${spark}<section class="panel flush"><div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Date</th><th>Scenario</th><th>Scored by</th><th>Outcome</th><th class="num">Score</th></tr></thead><tbody>
      ${ds.map(d => `<tr><td>${E(CC.stamp(d.created))}</td><td><button type="button" class="cell-link" data-act="openDrill" data-id="${E(d.id)}">${E(d.title)}</button></td><td>${d.by === 'ai' ? 'Claude' : 'You'}</td><td>${d.outcome === 'deal' ? 'Buyer agreed' : d.outcome === 'end' ? 'Buyer ended it' : 'Stopped'}</td><td class="num">${CC.int(d.overall)}</td></tr>`).join('')}
    </tbody></table></div></section>`;
  }
  CC.act.openDrill = el => {
    const d = CC.state.drills[el.dataset.id];
    if (!d) return;
    const s = { scenario: { persona: 'Buyer' }, tr: d.tr || [], busy: false };
    const sc = CC.scenarios().find(x => x.id === d.scenarioId);
    if (sc) s.scenario = sc;
    CC.modal({
      title: d.title, size: 'wide', sub: E(CC.stamp(d.created)),
      body: card(d, `<h3>Transcript</h3><div class="msgs static">${bubbles(s)}</div>`),
      actions: [{ label: 'Delete', kind: 'ghost danger-t left', onClick: () => { const prev = CC.del('drills', d.id); CC.render(); CC.toast('Drill deleted', { undo: () => { CC.put('drills', prev); CC.render(); } }); } }, ...(sc ? [{ label: 'Run it again', kind: 'primary', onClick: () => CC.act.startScenario({ dataset: { id: sc.id } }) }] : [])]
    });
  };

  CC.views.drills = {
    render(root) {
      const u = CC.ui.drills;
      if (u.session) return sessionView(root);
      const ds = CC.list('drills');
      const week = ds.filter(d => d.created > Date.now() - 7 * 864e5).length;
      const tabs = [['roleplay', 'Roleplay'], ['objections', 'Objection reps'], ['history', 'History']];
      root.innerHTML = `
      <header class="vh"><div><h1>Drills</h1><p class="sub">${ds.length ? `${CC.plural(ds.length, 'roleplay')} so far, ${week} this week.` : 'No roleplays yet.'} Scenarios and objections are written for ${E(CC.preset(CC.state.profile.typeId).name.toLowerCase())}.</p></div>
        <div class="vh-a"><div class="seg sm" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${u.tab === k}" class="${u.tab === k ? 'on' : ''}" data-act="drillTab" data-v="${k}">${l}</button>`).join('')}</div></div></header>
      ${u.tab === 'roleplay' ? picker() : u.tab === 'objections' ? objectionsView() : history()}`;
    }
  };
  CC.act.drillTab = el => { CC.ui.drills.tab = el.dataset.v; CC.render(); };
})();
