/* DevOps Hub - Question bank, flashcards, mock interview */
(function () {
  const { $, $$, esc, S, store, saveProgress, onCleanup, Pages, catLabel, QB, diagramHTML, CLOUD_NAMES, toast } = window.DH;

  const F = { cat: 'all', level: 'all', cloud: 'all', scenario: false, status: 'all', q: '', limit: 30 };
  const GROUPS = [
    ['Foundations', ['fundamentals', 'linux', 'git', 'networking', 'security']],
    ['Containers', ['docker', 'kubernetes', 'helm', 'servicemesh']],
    ['Delivery & Ops', ['cicd', 'deployment', 'iac', 'observability', 'sre']],
    ['Cloud', ['aws', 'gcp', 'azure', 'multicloud', 'design']]
  ];

  function matches(q) {
    if (F.cat !== 'all' && q.cat !== F.cat) return false;
    if (F.level !== 'all' && q.level !== F.level) return false;
    if (F.cloud === 'mine' && q.cloud !== 'all' && q.cloud !== S.cloud) return false;
    if (F.scenario && !q.scenario) return false;
    if (F.status === 'known' && !S.progress.known[q.id]) return false;
    if (F.status === 'review' && !S.progress.review[q.id]) return false;
    if (F.status === 'new' && (S.progress.known[q.id] || S.progress.review[q.id])) return false;
    if (F.q) { const t = F.q.toLowerCase(); if (!(q.q.toLowerCase().includes(t) || (q.tags || []).join(' ').toLowerCase().includes(t) || q.a.toLowerCase().includes(t))) return false; }
    return true;
  }

  function qMeta(q) {
    return `<span class="pill lvl-${q.level}">${q.level}</span><span class="pill cat">${esc(catLabel(q.cat))}</span>${q.cloud !== 'all' ? `<span class="pill cloud-${q.cloud}">${q.cloud.toUpperCase()}</span>` : ''}${q.scenario ? '<span class="pill scn">scenario</span>' : ''}`;
  }
  function answerHTML(q) {
    return `<div class="answer">${q.a}</div>${diagramHTML(q.diagram)}
      ${q.tips && q.tips.length ? `<div class="tipbox"><b>🎯 What interviewers want to hear</b><ul class="ticks">${q.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
      ${q.followups && q.followups.length ? `<div class="tipbox fu"><b>↪ Likely follow-ups</b><ul class="ticks">${q.followups.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}`;
  }

  Pages.questions = function (root, params) {
    const all = QB();
    if (params.id) { F.cat = 'all'; F.level = 'all'; F.cloud = 'all'; F.scenario = false; F.status = 'all'; F.q = ''; }
    const count = c => all.filter(q => q.cat === c).length;
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${all.length} questions · senior level</div><h2>Question Bank</h2>
      <p>Senior-level answers with animated diagrams, real scenarios, what interviewers want to hear, and likely follow-ups. Mark questions as <b>✓ known</b> or <b>★ review</b> - progress is saved in your browser.</p></div>
      <div class="row"><input class="input" id="qq" placeholder="🔍 Search questions, answers, tags…" style="width:320px" value="${esc(F.q)}"><button class="btn" id="expandAll">⤢ Expand all</button></div></div>
      <div class="qb-layout">
        <div class="qb-filters">
          <div class="card" style="padding:12px">
            <div class="catlist" id="cats">
              <button data-c="all" class="${F.cat === 'all' ? 'active' : ''}"><span>All topics</span><span>${all.length}</span></button>
              ${GROUPS.map(([g, cs]) => `<div class="nav-label" style="padding-left:10px">${g}</div>` + cs.filter(c => count(c)).map(c => `<button data-c="${c}" class="${F.cat === c ? 'active' : ''}"><span>${esc(catLabel(c))}</span><span>${count(c)}</span></button>`).join('')).join('')}
            </div>
          </div>
          <div class="card" style="padding:12px">
            <div class="small muted mb" style="margin-bottom:6px">Level</div>
            <div class="chips" id="lvl">${['all', 'mid', 'senior', 'expert'].map(l => `<button class="chip ${F.level === l ? 'active' : ''}" data-v="${l}">${l}</button>`).join('')}</div>
            <div class="small muted" style="margin:12px 0 6px">Status</div>
            <div class="chips" id="st">${[['all', 'All'], ['new', 'New'], ['review', '★ Review'], ['known', '✓ Known']].map(([v, l]) => `<button class="chip ${F.status === v ? 'active' : ''}" data-v="${v}">${l}</button>`).join('')}</div>
            <div class="small muted" style="margin:12px 0 6px">Filters</div>
            <label class="check-item"><input type="checkbox" id="fScn" ${F.scenario ? 'checked' : ''}><span>Scenario-based only</span></label>
            <label class="check-item"><input type="checkbox" id="fCloud" ${F.cloud === 'mine' ? 'checked' : ''}><span>Hide other clouds (show ${CLOUD_NAMES[S.cloud]} + generic)</span></label>
          </div>
        </div>
        <div><div class="row mb"><span class="muted small" id="qcount"></span></div><div id="qlist"></div></div>
      </div>`;

    function draw() {
      const list = params.id ? all.filter(q => q.id === params.id) : all.filter(matches);
      $('#qcount', root).innerHTML = params.id ? `Showing 1 question · <a href="#/questions">show all</a>` : `${list.length} questions match`;
      const shown = list.slice(0, F.limit);
      $('#qlist', root).innerHTML = shown.length ? shown.map((q, i) => `
        <div class="qcard ${params.id ? 'open' : ''}" data-id="${q.id}">
          <div class="qhead"><span class="qn">#${i + 1}</span><div class="qt">${esc(q.q)}<div class="qmeta">${qMeta(q)}</div></div>
            <span class="status">${S.progress.known[q.id] ? '✅' : S.progress.review[q.id] ? '⭐' : ''}</span></div>
          <div class="qbody">${params.id ? answerHTML(q) : ''}<div class="row mt qactions">
            <button class="btn sm ok ${S.progress.known[q.id] ? 'on' : ''}" data-mark="known">✓ I know this</button>
            <button class="btn sm ${S.progress.review[q.id] ? 'primary' : ''}" data-mark="review">★ Review later</button></div></div>
        </div>`).join('') + (list.length > F.limit ? `<div style="text-align:center"><button class="btn" id="more">Load more (${list.length - F.limit} remaining)</button></div>` : '')
        : `<div class="empty">No questions match these filters.</div>`;
      const more = $('#more', root); if (more) more.onclick = () => { F.limit += 30; draw(); };
    }
    $('#qlist', root).onclick = e => {
      const card = e.target.closest('.qcard'); if (!card) return;
      const q = all.find(x => x.id === card.dataset.id);
      const mk = e.target.closest('[data-mark]');
      if (mk) {
        const kind = mk.dataset.mark, other = kind === 'known' ? 'review' : 'known';
        if (S.progress[kind][q.id]) delete S.progress[kind][q.id]; else { S.progress[kind][q.id] = 1; delete S.progress[other][q.id]; }
        saveProgress();
        $('[data-mark=known]', card).classList.toggle('on', !!S.progress.known[q.id]);
        $('[data-mark=review]', card).classList.toggle('primary', !!S.progress.review[q.id]);
        $('.status', card).textContent = S.progress.known[q.id] ? '✅' : S.progress.review[q.id] ? '⭐' : '';
        return;
      }
      if (e.target.closest('.qhead')) {
        const body = $('.qbody', card);
        if (!card.classList.contains('open') && !$('.answer', body)) body.insertAdjacentHTML('afterbegin', answerHTML(q));
        card.classList.toggle('open');
      }
    };
    const reset = () => { F.limit = 30; if (params.id) { params.id = null; } draw(); };
    $('#cats', root).onclick = e => { const b = e.target.closest('button'); if (!b) return; F.cat = b.dataset.c; $$('#cats button', root).forEach(x => x.classList.toggle('active', x === b)); reset(); };
    $('#lvl', root).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; F.level = b.dataset.v; $$('#lvl .chip', root).forEach(x => x.classList.toggle('active', x === b)); reset(); };
    $('#st', root).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; F.status = b.dataset.v; $$('#st .chip', root).forEach(x => x.classList.toggle('active', x === b)); reset(); };
    $('#fScn', root).onchange = e => { F.scenario = e.target.checked; reset(); };
    $('#fCloud', root).onchange = e => { F.cloud = e.target.checked ? 'mine' : 'all'; reset(); };
    let st; $('#qq', root).oninput = e => { clearTimeout(st); st = setTimeout(() => { F.q = e.target.value.trim(); reset(); }, 200); };
    $('#expandAll', root).onclick = () => {
      $$('.qcard', root).forEach(card => { const q = all.find(x => x.id === card.dataset.id); const body = $('.qbody', card); if (!$('.answer', body)) body.insertAdjacentHTML('afterbegin', answerHTML(q)); card.classList.add('open'); });
    };
    draw();
  };

  /* ======================= PRACTICE: flashcards + mock interview ======================= */
  let practiceMode = 'mock';
  Pages.practice = function (root) {
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">Practice</div><h2>Mock Interview & Flashcards</h2>
      <p>Simulate the real thing: a timed round of questions weighted towards senior/expert and scenario questions for <b>${CLOUD_NAMES[S.cloud]}</b>. Answer out loud, reveal the model answer, rate yourself, and get a report of weak areas.</p></div></div>
      <div class="tabs" id="pTabs"><button data-k="mock" class="${practiceMode === 'mock' ? 'active' : ''}">🎤 Mock interview</button><button data-k="flash" class="${practiceMode === 'flash' ? 'active' : ''}">🃏 Flashcards</button><button data-k="history" class="${practiceMode === 'history' ? 'active' : ''}">📈 History</button></div>
      <div id="pBody"></div>`;
    $('#pTabs', root).onclick = e => { const b = e.target.closest('button'); if (!b) return; practiceMode = b.dataset.k; Pages.practice(root); };
    const body = $('#pBody', root);
    if (practiceMode === 'mock') mock(body);
    if (practiceMode === 'flash') flash(body);
    if (practiceMode === 'history') history(body);
  };

  function pickQuestions(n, opts) {
    const all = QB().filter(q => (q.cloud === 'all' || q.cloud === S.cloud) && (!opts.cats.length || opts.cats.includes(q.cat)));
    const weight = q => (q.level === 'expert' ? 3 : q.level === 'senior' ? 2 : 1) + (q.scenario ? 2 : 0) + (S.progress.review[q.id] ? 2 : 0) + (S.progress.known[q.id] ? -1.5 : 0) + (q.cloud === S.cloud ? 1 : 0);
    const pool = all.map(q => ({ q, k: Math.random() * Math.max(.3, weight(q)) }));
    pool.sort((a, b) => b.k - a.k);
    return pool.slice(0, n).map(x => x.q);
  }

  function mock(body) {
    const { GROUPS: G } = { GROUPS };
    body.innerHTML = `<div class="card" style="max-width:860px">
      <h3>Configure your round</h3>
      <div class="row mb"><span class="muted small">Questions:</span><div class="chips" id="mN">${[5, 10, 15].map(n => `<button class="chip ${n === 10 ? 'active' : ''}" data-v="${n}">${n}</button>`).join('')}</div>
      <span class="muted small" style="margin-left:14px">Minutes per question:</span><div class="chips" id="mT">${[2, 3, 5].map(n => `<button class="chip ${n === 3 ? 'active' : ''}" data-v="${n}">${n}</button>`).join('')}</div></div>
      <div class="muted small mb" style="margin-bottom:6px">Focus (leave empty for a mixed senior loop):</div>
      <div class="chips mb" id="mC">${G.flatMap(g => g[1]).map(c => `<button class="chip" data-v="${c}">${esc(catLabel(c))}</button>`).join('')}</div>
      <button class="btn primary" id="mStart">🎤 Start interview</button></div>`;
    let n = 10, t = 3; const cats = new Set();
    $('#mN', body).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; n = +b.dataset.v; $$('#mN .chip', body).forEach(x => x.classList.toggle('active', x === b)); };
    $('#mT', body).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; t = +b.dataset.v; $$('#mT .chip', body).forEach(x => x.classList.toggle('active', x === b)); };
    $('#mC', body).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; const v = b.dataset.v; cats.has(v) ? cats.delete(v) : cats.add(v); b.classList.toggle('active'); };
    $('#mStart', body).onclick = () => {
      const qs = pickQuestions(n, { cats: Array.from(cats) });
      if (!qs.length) { toast('No questions for that selection'); return; }
      runMock(body, qs, t);
    };
  }

  function runMock(body, qs, minutes) {
    let i = 0, timer = 0, left = 0; const ratings = [];
    onCleanup(() => clearInterval(timer));
    function show() {
      clearInterval(timer);
      const q = qs[i]; left = minutes * 60;
      body.innerHTML = `<div class="card">
        <div class="row"><span class="eyebrow">Question ${i + 1} of ${qs.length}</span>${qMeta(q)}<span class="spacer"></span><span class="timer" id="tm"></span></div>
        <div class="bar mb"><i style="width:${i * 100 / qs.length}%"></i></div>
        <h2 style="font-size:22px;margin:16px 0">${esc(q.q)}</h2>
        <p class="muted small">🗣 Answer out loud as if the interviewer is listening. Structure it: definition → how it works → real example → trade-offs.</p>
        <div class="row"><button class="btn primary" id="reveal">👁 Reveal model answer</button><button class="btn" id="skip">Skip →</button></div>
        <div id="ans" style="display:none" class="mt"></div></div>`;
      const tm = $('#tm', body);
      const tick = () => { const m = Math.floor(left / 60), s = left % 60; tm.textContent = `${m}:${String(s).padStart(2, '0')}`; tm.classList.toggle('low', left <= 20); if (left-- <= 0) { clearInterval(timer); reveal(); } };
      tick(); timer = setInterval(tick, 1000);
      $('#reveal', body).onclick = reveal;
      $('#skip', body).onclick = () => { ratings.push({ id: q.id, cat: q.cat, r: 0 }); next(); };
      function reveal() {
        clearInterval(timer);
        const a = $('#ans', body); if (a.style.display === 'block') return;
        a.style.display = 'block';
        a.innerHTML = `<div class="card" style="background:rgba(5,9,18,.5)">${answerHTML(q)}</div>
          <div class="row mt"><b>How well did you answer?</b><div class="rate row">${[1, 2, 3, 4, 5].map(r => `<button data-r="${r}" title="${['', 'Blank', 'Weak', 'OK', 'Good', 'Nailed it'][r]}">${r}</button>`).join('')}</div><span class="muted small">1 = blank · 5 = nailed it</span></div>`;
        $$('.rate button', a).forEach(b => b.onclick = () => {
          const r = +b.dataset.r; ratings.push({ id: q.id, cat: q.cat, r });
          if (r >= 4) { S.progress.known[q.id] = 1; delete S.progress.review[q.id]; } else if (r <= 2) { S.progress.review[q.id] = 1; delete S.progress.known[q.id]; }
          saveProgress(); next();
        });
        $('#reveal', body).style.display = 'none';
      }
    }
    function next() { i++; if (i < qs.length) show(); else report(); }
    function report() {
      clearInterval(timer);
      const avg = ratings.reduce((s, x) => s + x.r, 0) / ratings.length;
      const byCat = {}; ratings.forEach(x => { byCat[x.cat] = byCat[x.cat] || []; byCat[x.cat].push(x.r); });
      const weak = Object.entries(byCat).map(([c, rs]) => [c, rs.reduce((a, b) => a + b, 0) / rs.length]).sort((a, b) => a[1] - b[1]);
      const score = Math.round(avg * 20);
      S.mockHistory.push({ d: new Date().toISOString(), score, n: ratings.length, cloud: S.cloud });
      store.set('mockHistory', S.mockHistory.slice(-50));
      const verdict = score >= 80 ? ['🟢', 'Strong hire signal', 'You are interview-ready on these topics. Keep sharpening scenario depth.'] : score >= 60 ? ['🟡', 'Lean hire', 'Solid base. Review the weak areas below and redo a round tomorrow.'] : ['🔴', 'Needs more prep', 'Focus on the weak topics below - use the visual labs, then retry.'];
      body.innerHTML = `<div class="card" style="text-align:center;padding:34px">
        <div style="font-size:54px">${verdict[0]}</div><h2>${verdict[1]} · ${score}/100</h2><p class="muted">${verdict[2]}</p>
        <div class="row" style="justify-content:center"><button class="btn primary" id="again">🔁 New round</button><a class="btn" href="#/questions">📚 Review in question bank</a></div></div>
        <div class="card mt"><h3>Topic breakdown</h3>${weak.map(([c, r]) => `<div class="small mb" style="margin-bottom:10px"><div class="row"><span>${esc(catLabel(c))}</span><span class="spacer"></span><b>${r.toFixed(1)}/5</b></div><div class="bar"><i style="width:${r * 20}%;${r < 3 ? 'background:var(--bad)' : ''}"></i></div></div>`).join('')}</div>`;
      $('#again', body).onclick = () => mock(body);
    }
    show();
  }

  function flash(body) {
    let deck = QB().filter(q => q.cloud === 'all' || q.cloud === S.cloud), i = 0, cat = 'all';
    const shuffle = () => { deck = deck.slice().sort(() => Math.random() - .5); i = 0; };
    body.innerHTML = `<div class="row mb"><select class="input" id="fc"><option value="all">All topics</option>${GROUPS.flatMap(g => g[1]).map(c => `<option value="${c}">${esc(catLabel(c))}</option>`).join('')}<option value="__review">★ My review list</option></select>
      <button class="btn" id="fs">🔀 Shuffle</button><span class="spacer"></span><span class="muted small">Click card or press <kbd>Space</kbd> to flip · <kbd>←</kbd> <kbd>→</kbd> navigate · <kbd>K</kbd> known</span></div>
      <div class="flash" id="card"><div class="flash-inner"><div class="flash-face flash-front"></div><div class="flash-face flash-back"></div></div></div>
      <div class="row mt" style="justify-content:center"><button class="btn" id="fp">◀ Prev</button><span id="fpos" class="muted"></span><button class="btn" id="fn">Next ▶</button><button class="btn ok" id="fk">✓ Known</button><button class="btn" id="fr">★ Review</button></div>`;
    const card = $('#card', body);
    function filter() {
      const all = QB().filter(q => q.cloud === 'all' || q.cloud === S.cloud);
      deck = cat === 'all' ? all : cat === '__review' ? all.filter(q => S.progress.review[q.id]) : all.filter(q => q.cat === cat);
      shuffle(); draw();
    }
    function draw() {
      card.classList.remove('flipped');
      if (!deck.length) { $('.flash-front', card).innerHTML = '<p class="muted">No cards in this deck.</p>'; $('.flash-back', card).innerHTML = ''; $('#fpos', body).textContent = '0/0'; return; }
      const q = deck[i];
      $('.flash-front', card).innerHTML = `<div class="qmeta" style="justify-content:center;display:flex;gap:6px">${qMeta(q)}</div><h3 style="margin-top:18px">${esc(q.q)}</h3><p class="muted small">Think through your answer, then flip.</p>`;
      setTimeout(() => { $('.flash-back', card).innerHTML = answerHTML(q); }, 50);
      $('#fpos', body).textContent = `${i + 1} / ${deck.length}${S.progress.known[q.id] ? ' · ✅' : S.progress.review[q.id] ? ' · ⭐' : ''}`;
    }
    const nav = d => { if (!deck.length) return; i = (i + d + deck.length) % deck.length; draw(); };
    const mark = kind => { const q = deck[i]; if (!q) return; S.progress[kind][q.id] = 1; delete S.progress[kind === 'known' ? 'review' : 'known'][q.id]; saveProgress(); toast(kind === 'known' ? '✅ Marked as known' : '⭐ Added to review'); nav(1); };
    card.onclick = e => { if (e.target.closest('a,button')) return; card.classList.toggle('flipped'); };
    $('#fp', body).onclick = () => nav(-1); $('#fn', body).onclick = () => nav(1);
    $('#fk', body).onclick = () => mark('known'); $('#fr', body).onclick = () => mark('review');
    $('#fs', body).onclick = () => { shuffle(); draw(); };
    $('#fc', body).onchange = e => { cat = e.target.value; filter(); };
    const key = e => { if (e.target.matches('input,select,textarea')) return; if (e.key === ' ') { e.preventDefault(); card.classList.toggle('flipped'); } if (e.key === 'ArrowRight') nav(1); if (e.key === 'ArrowLeft') nav(-1); if (e.key === 'k' || e.key === 'K') mark('known'); };
    document.addEventListener('keydown', key); onCleanup(() => document.removeEventListener('keydown', key));
    shuffle(); draw();
  }

  function history(body) {
    const h = S.mockHistory;
    if (!h.length) { body.innerHTML = '<div class="empty">No mock interviews yet - run one to start tracking your readiness trend.</div>'; return; }
    const W = 800, H = 220, pad = 30;
    const pts = h.map((x, i) => [pad + (h.length === 1 ? (W - 2 * pad) / 2 : i * (W - 2 * pad) / (h.length - 1)), H - pad - x.score / 100 * (H - 2 * pad)]);
    body.innerHTML = `<div class="card"><h3>Readiness trend</h3>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">
        ${[0, 60, 80, 100].map(v => `<line x1="${pad}" x2="${W - pad}" y1="${H - pad - v / 100 * (H - 2 * pad)}" y2="${H - pad - v / 100 * (H - 2 * pad)}" stroke="rgba(140,170,230,.15)"/><text x="4" y="${H - pad - v / 100 * (H - 2 * pad) + 4}" fill="#8d9bb5" font-size="10">${v}</text>`).join('')}
        <polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
        ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="var(--accent)"><title>${h[i].score}/100 · ${h[i].cloud.toUpperCase()} · ${new Date(h[i].d).toLocaleString()}</title></circle>`).join('')}
      </svg>
      <table class="mt"><tr><th>Date</th><th>Cloud</th><th>Questions</th><th>Score</th></tr>${h.slice().reverse().map(x => `<tr><td>${new Date(x.d).toLocaleString()}</td><td>${x.cloud.toUpperCase()}</td><td>${x.n}</td><td><b>${x.score}</b>/100</td></tr>`).join('')}</table></div>`;
  }
})();
