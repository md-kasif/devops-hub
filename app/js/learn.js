/* DevOps Hub - learning pages: Big-4 scenarios, Errors & Fixes, topic deep dives (Docker, Ingress, Monitoring,
   Security, DR, Brokers), glossary page + hover tooltips for every abbreviation. */
(function () {
  const { $, $$, esc, S, Pages, saveProgress, CLOUD_NAMES } = window.DH;
  const ERR = () => window.ERRORS || {};
  const SC = () => window.SCENARIOS || [];
  const TOPIC_NAMES = { kubernetes: '☸️ Kubernetes', iac: '📝 Terraform / IaC', docker: '🐳 Docker', ingress: '🚪 Ingress & Gateway', messaging: '📨 Messaging', monitoring: '📈 Monitoring', cicd: '🚀 CI/CD', security: '🛡️ Security', dr: '🌪️ Disaster Recovery' };
  const FIRMS = ['PwC', 'Deloitte', 'KPMG', 'EY'];

  function tabs(el, items, onPick, active) {
    el.innerHTML = items.map(([k, label]) => `<button data-k="${k}" class="${k === active ? 'active' : ''}">${label}</button>`).join('');
    el.onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach(x => x.classList.toggle('active', x === b)); onPick(b.dataset.k); };
  }

  /* ================= Errors & Fixes component ================= */
  function errorCard(x, topic) {
    return `<details class="err-card" id="err-${x.id}">
      <summary><span class="err-ico">🐞</span><span class="err-t">${esc(x.t)}</span>
        ${x.freq ? '<span class="pill hot">🔥 frequent</span>' : ''}${topic ? `<span class="pill cat">${TOPIC_NAMES[topic] || topic}</span>` : ''}</summary>
      <div class="err-body">
        <div class="err-step s1"><div class="err-lbl">1 · Symptom / error you see</div><pre class="pre-bad">${esc(x.err)}</pre></div>
        <div class="err-step s2"><div class="err-lbl">2 · Why it happens</div><div class="small">${x.cause}</div></div>
        <div class="err-step s3"><div class="err-lbl">3 · 🔍 How to identify</div><pre>${esc(x.identify)}</pre></div>
        <div class="err-step s4"><div class="err-lbl">4 · ✅ Fix</div><pre class="pre-ok">${esc(x.fix)}</pre>${x.note ? `<div class="small note">💡 ${x.note}</div>` : ''}</div>
        <div class="err-step s5"><div class="err-lbl">5 · 🛡️ Prevent it next time</div><div class="small">${x.prevent}</div></div>
      </div></details>`;
  }
  function errorsSection(key, title) {
    const list = ERR()[key] || [];
    if (!list.length) return '';
    const sorted = list.slice().sort((a, b) => (b.freq ? 1 : 0) - (a.freq ? 1 : 0));
    return `<div class="card mt errs-section">
      <div class="row"><h3 style="margin:0">🩺 ${title || 'Frequent errors & how to fix them'}</h3><span class="spacer"></span>
      <span class="muted small">${list.length} issues · ${list.filter(x => x.freq).length} 🔥 frequent · each: symptom → identify → fix → prevent</span>
      <a class="btn sm" href="#/errors?t=${key}">Open in Errors hub →</a></div>
      <div class="mt">${sorted.map(x => errorCard(x)).join('')}</div></div>`;
  }
  window.DH.errorsSection = errorsSection;

  /* ================= Errors hub page ================= */
  let EF = { t: 'all', q: '', freq: false };
  Pages.errors = function (root, params) {
    if (params.t) EF.t = params.t;
    const all = ERR();
    const total = Object.values(all).flat().length;
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">Production troubleshooting</div><h2>🩺 Errors & Fixes</h2>
      <p>The errors that actually get reported in production and in interviews. Every entry follows the same pattern: <b>symptom you see → why → how to identify (commands) → fix (code) → prevention</b>. Answer scenario questions in exactly this order.</p></div>
      <input class="input" id="eq" placeholder="🔍 Search errors, commands, messages…" style="width:320px" value="${esc(EF.q)}"></div>
      <div class="chips mb" id="et">${[['all', `All (${total})`], ...Object.keys(all).map(k => [k, `${TOPIC_NAMES[k] || k} (${all[k].length})`])].map(([k, l]) => `<button class="chip ${EF.t === k ? 'active' : ''}" data-k="${k}">${l}</button>`).join('')}</div>
      <label class="check-item" style="display:inline-flex"><input type="checkbox" id="ef" ${EF.freq ? 'checked' : ''}><span>🔥 Frequently reported only</span></label>
      <div class="row"><span class="spacer"></span><button class="btn sm" id="eExp">⤢ Expand all</button><button class="btn sm" id="eCol">⤡ Collapse all</button></div>
      <div id="elist" class="mt"></div>`;
    function draw() {
      const q = EF.q.toLowerCase();
      const items = Object.entries(all).filter(([k]) => EF.t === 'all' || EF.t === k)
        .flatMap(([k, list]) => list.map(x => ({ x, k })))
        .filter(({ x }) => (!EF.freq || x.freq) && (!q || JSON.stringify(x).toLowerCase().includes(q)))
        .sort((a, b) => (b.x.freq ? 1 : 0) - (a.x.freq ? 1 : 0));
      $('#elist', root).innerHTML = items.length ? items.map(({ x, k }) => errorCard(x, EF.t === 'all' ? k : null)).join('') : '<div class="empty">No errors match.</div>';
      if (params.id) { const d = $('#err-' + params.id, root); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); } }
    }
    $('#et', root).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; EF.t = b.dataset.k; $$('#et .chip', root).forEach(x => x.classList.toggle('active', x === b)); draw(); };
    $('#ef', root).onchange = e => { EF.freq = e.target.checked; draw(); };
    let st; $('#eq', root).oninput = e => { clearTimeout(st); st = setTimeout(() => { EF.q = e.target.value.trim(); draw(); }, 200); };
    $('#eExp', root).onclick = () => $$('.err-card', root).forEach(d => d.open = true);
    $('#eCol', root).onclick = () => $$('.err-card', root).forEach(d => d.open = false);
    draw();
  };

  /* ================= Big-4 Scenario questions ================= */
  let SF = { firm: 'all', topic: 'all', freq: false, level: 'all', q: '', status: 'all' };
  function firmPills(f) { return f.map(x => `<span class="pill firm firm-${x.toLowerCase()}">${x}</span>`).join(''); }
  function scenarioBody(s) {
    return `${s.ctx ? `<div class="scn-ctx">📍 <b>Situation:</b> ${s.ctx}</div>` : ''}
      <div class="grid g2 scn-grid">
        <div><div class="err-lbl">🧠 How to answer (step by step)</div><ol class="steps scn-steps">${s.steps.map(x => `<li>${x}</li>`).join('')}</ol></div>
        <div><div class="err-lbl">🔍 Identify - commands you would run</div><pre>${esc(s.identify)}</pre>
             <div class="err-lbl">✅ Fix - example</div><pre class="pre-ok">${esc(s.fix)}</pre></div>
      </div>
      <div class="tipbox"><b>🛡️ Prevention (say this to sound senior)</b>${s.prevent}</div>
      ${s.followups && s.followups.length ? `<div class="tipbox fu"><b>↪ Likely follow-up questions</b><ul class="ticks">${s.followups.map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>` : ''}`;
  }
  Pages.scenarios = function (root, params) {
    const all = SC();
    const topics = Array.from(new Set(all.map(s => s.topic)));
    const cnt = f => all.filter(s => s.firms.includes(f)).length;
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">Big-4 interview prep · PwC · Deloitte · KPMG · EY</div><h2>🏢 Scenario-Based Questions</h2>
      <p>Real-world production scenarios reported by candidates in Big-4 DevOps / Cloud / Platform interviews (2024-2026). Each one has a step-by-step answer, the commands to identify the problem, a fix, prevention and follow-ups. <span class="pill hot">🔥 frequently asked</span> = reported repeatedly across firms and rounds.</p></div>
      <input class="input" id="sq" placeholder="🔍 Search scenarios…" style="width:300px" value="${esc(SF.q)}"></div>
      <div class="grid g4 mb">
        ${FIRMS.map(f => `<div class="card stat firm-card firm-${f.toLowerCase()}" data-f="${f}"><b>${cnt(f)}</b><span>${f} scenarios</span></div>`).join('')}
      </div>
      <div class="card" style="padding:14px">
        <div class="row"><span class="muted small" style="width:60px">Firm</span><div class="chips" id="sFirm">${['all', ...FIRMS].map(f => `<button class="chip ${SF.firm === f ? 'active' : ''}" data-v="${f}">${f === 'all' ? 'All firms' : f}</button>`).join('')}</div></div>
        <div class="row mt" style="margin-top:8px"><span class="muted small" style="width:60px">Topic</span><div class="chips" id="sTopic">${['all', ...topics].map(t => `<button class="chip ${SF.topic === t ? 'active' : ''}" data-v="${t}">${t === 'all' ? 'All topics' : t} <span class="n">${t === 'all' ? all.length : all.filter(s => s.topic === t).length}</span></button>`).join('')}</div></div>
        <div class="row mt" style="margin-top:8px"><span class="muted small" style="width:60px">Level</span><div class="chips" id="sLvl">${['all', 'mid', 'senior'].map(l => `<button class="chip ${SF.level === l ? 'active' : ''}" data-v="${l}">${l}</button>`).join('')}</div>
          <span class="muted small" style="margin-left:14px">Status</span><div class="chips" id="sSt">${[['all', 'All'], ['new', 'New'], ['review', '★ Review'], ['known', '✓ Known']].map(([v, l]) => `<button class="chip ${SF.status === v ? 'active' : ''}" data-v="${v}">${l}</button>`).join('')}</div>
          <label class="check-item" style="margin-left:10px"><input type="checkbox" id="sFreq" ${SF.freq ? 'checked' : ''}><span>🔥 Frequently asked only</span></label>
          <span class="spacer"></span><button class="btn sm" id="sExp">⤢ Expand all</button></div>
      </div>
      <div class="row mt"><span class="muted small" id="scount"></span></div>
      <div id="slist" class="mt"></div>
      <p class="small muted mt">Sources: public candidate reports on Glassdoor, Medium, Substack and community interview collections. Firm tags show where a question (or a close variant) was reported - not an official question list. Interviews vary by team, service line (Consulting / Advisory / Tax-tech / internal IT) and cloud.</p>`;
    function match(s) {
      if (params.id) return s.id === params.id;
      if (SF.firm !== 'all' && !s.firms.includes(SF.firm)) return false;
      if (SF.topic !== 'all' && s.topic !== SF.topic) return false;
      if (SF.level !== 'all' && s.level !== SF.level) return false;
      if (SF.freq && !s.freq) return false;
      if (SF.status === 'known' && !S.progress.known[s.id]) return false;
      if (SF.status === 'review' && !S.progress.review[s.id]) return false;
      if (SF.status === 'new' && (S.progress.known[s.id] || S.progress.review[s.id])) return false;
      if (SF.q && !JSON.stringify(s).toLowerCase().includes(SF.q.toLowerCase())) return false;
      return true;
    }
    function draw() {
      const list = all.filter(match).sort((a, b) => (b.freq ? 1 : 0) - (a.freq ? 1 : 0) || b.firms.length - a.firms.length);
      $('#scount', root).innerHTML = params.id ? `Showing 1 scenario · <a href="#/scenarios">show all</a>` : `${list.length} scenarios match · ${list.filter(s => s.freq).length} frequently asked`;
      $('#slist', root).innerHTML = list.length ? list.map((s, i) => `
        <div class="qcard scn-card ${s.freq ? 'is-hot' : ''} ${params.id ? 'open' : ''}" data-id="${s.id}">
          <div class="qhead"><span class="qn">#${i + 1}</span><div class="qt">${esc(s.q)}
            <div class="qmeta">${s.freq ? '<span class="pill hot">🔥 Frequently asked</span>' : ''}${firmPills(s.firms)}<span class="pill cat">${esc(s.topic)}</span><span class="pill lvl-${s.level}">${s.level}</span></div></div>
            <span class="status">${S.progress.known[s.id] ? '✅' : S.progress.review[s.id] ? '⭐' : ''}</span></div>
          <div class="qbody">${params.id ? scenarioBody(s) : ''}<div class="row mt">
            <button class="btn sm ok ${S.progress.known[s.id] ? 'on' : ''}" data-mark="known">✓ I can answer this</button>
            <button class="btn sm ${S.progress.review[s.id] ? 'primary' : ''}" data-mark="review">★ Review later</button></div></div>
        </div>`).join('') : '<div class="empty">No scenarios match these filters.</div>';
    }
    $('#slist', root).onclick = e => {
      const card = e.target.closest('.qcard'); if (!card) return;
      const s = all.find(x => x.id === card.dataset.id);
      const mk = e.target.closest('[data-mark]');
      if (mk) {
        const kind = mk.dataset.mark, other = kind === 'known' ? 'review' : 'known';
        if (S.progress[kind][s.id]) delete S.progress[kind][s.id]; else { S.progress[kind][s.id] = 1; delete S.progress[other][s.id]; }
        saveProgress();
        $('[data-mark=known]', card).classList.toggle('on', !!S.progress.known[s.id]);
        $('[data-mark=review]', card).classList.toggle('primary', !!S.progress.review[s.id]);
        $('.status', card).textContent = S.progress.known[s.id] ? '✅' : S.progress.review[s.id] ? '⭐' : '';
        return;
      }
      if (e.target.closest('.qhead')) {
        const body = $('.qbody', card);
        if (!$('.scn-grid', body)) body.insertAdjacentHTML('afterbegin', scenarioBody(s));
        card.classList.toggle('open');
      }
    };
    const chip = (sel, key) => $(sel, root).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; SF[key] = b.dataset.v; params.id = null; $$(sel + ' .chip', root).forEach(x => x.classList.toggle('active', x === b)); draw(); };
    chip('#sFirm', 'firm'); chip('#sTopic', 'topic'); chip('#sLvl', 'level'); chip('#sSt', 'status');
    $$('.firm-card', root).forEach(c => c.onclick = () => { SF.firm = c.dataset.f; params.id = null; $$('#sFirm .chip', root).forEach(x => x.classList.toggle('active', x.dataset.v === SF.firm)); draw(); });
    $('#sFreq', root).onchange = e => { SF.freq = e.target.checked; params.id = null; draw(); };
    let st; $('#sq', root).oninput = e => { clearTimeout(st); st = setTimeout(() => { SF.q = e.target.value.trim(); params.id = null; draw(); }, 200); };
    $('#sExp', root).onclick = () => $$('.qcard', root).forEach(card => { const s = all.find(x => x.id === card.dataset.id); const body = $('.qbody', card); if (!$('.scn-grid', body)) body.insertAdjacentHTML('afterbegin', scenarioBody(s)); card.classList.add('open'); });
    draw();
  };

  /* ================= Topic deep-dive pages ================= */
  const topicTab = {};
  function topicPage(key) {
    return function (root) {
      const T = window.TOPICS[key];
      root.innerHTML = `
        <div class="page-head"><div><div class="eyebrow">${esc(T.eyebrow)} · ${CLOUD_NAMES[S.cloud]}</div><h2>${T.icon} ${esc(T.title)}</h2><p>${T.intro}</p></div></div>
        <div class="tabs" id="tTabs"></div>
        <div id="tBody" class="topic-body"></div>
        ${errorsSection(T.errors)}`;
      const show = k => { topicTab[key] = k; const t = T.tabs.find(x => x[0] === k); $('#tBody', root).innerHTML = t[2]; };
      const first = topicTab[key] || T.tabs[0][0];
      tabs($('#tTabs', root), T.tabs.map(t => [t[0], t[1]]), show, first);
      show(first);
    };
  }
  ['docker', 'ingress', 'monitoring', 'security', 'dr', 'brokers'].forEach(k => { Pages[k] = topicPage(k); });

  /* ================= Enhance existing pages with errors panels ================= */
  function wrap(name, after) {
    const orig = Pages[name]; if (!orig) return;
    Pages[name] = function (root, params) { orig(root, params); root.insertAdjacentHTML('beforeend', after()); };
  }
  wrap('kubernetes', () => `
    <div class="card mt callout"><b>🚪 Ingress update (2026):</b> the community <code>ingress-nginx</code> controller was retired in March 2026 - no more security patches. Use <b>Gateway API</b> (Envoy Gateway, Istio, Cilium, GKE Gateway, AWS LB Controller, Application Gateway for Containers). <a href="#/ingress">See the Ingress & Gateway page →</a></div>
    ${errorsSection('kubernetes', 'Frequent Kubernetes errors - identify & fix')}`);
  wrap('iac', () => `
    <div class="card mt">
      <h3 style="margin-top:0">🔒 Is this state lock stale? - decision guide</h3>
      <div class="decision">
        <div class="d-q">Error acquiring the state lock</div><i>↓</i>
        <div class="d-q">Read Lock Info: <b>Who</b> · <b>Operation</b> · <b>Created</b></div><i>↓</i>
        <div class="d-split">
          <div class="d-a warn"><b>Created seconds/minutes ago, Who = active user/job</b><br>Real lock → <b>wait</b>. Re-run with <code>-lock-timeout=10m</code>. Never unlock.</div>
          <div class="d-a bad"><b>Created long ago, job cancelled / runner gone / laptop closed</b><br>Likely stale → confirm no CI job / HCP run / teammate is applying.</div>
        </div><i>↓</i>
        <div class="d-q ok"><code>terraform force-unlock &lt;ID&gt;</code> (fallback: delete <code>.tflock</code> / DynamoDB item / GCS lock / break Azure blob lease)</div><i>↓</i>
        <div class="d-q">Apply was interrupted → <code>terraform state push errored.tfstate</code> (if present) → <code>terraform plan</code> → <code>import</code> orphans → <code>apply</code></div>
      </div>
      <p class="small muted">Where the lock lives: <b>AWS</b> <code>s3://bucket/key.tflock</code> (use_lockfile, TF ≥ 1.10/1.11) or DynamoDB item (deprecated) · <b>GCP</b> <code>gs://bucket/prefix/default.tflock</code> · <b>Azure</b> blob lease on the state blob · <b>HCP Terraform</b> workspace lock in the UI.</p>
    </div>
    <div class="card mt">
      <h3 style="margin-top:0">🧭 Someone changed config directly in the environment - what now?</h3>
      <div class="grid g3">
        <div class="card vs-bad"><h4 style="margin-top:0">❌ Change NOT wanted</h4><p class="small">e.g. port 22 opened to 0.0.0.0/0 by hand.</p><pre>terraform plan      # shows the revert
terraform apply     # reality := code</pre></div>
        <div class="card vs-good"><h4 style="margin-top:0">✅ Change wanted (hotfix)</h4><p class="small">e.g. instance resized during incident.</p><pre># 1. update .tf to the new value
terraform apply -refresh-only  # state := reality
terraform plan                 # "No changes"</pre></div>
        <div class="card"><h4 style="margin-top:0">⚠️ Plan wants to REPLACE</h4><p class="small">Stateful resource (DB, bucket) shows <code>-/+</code>.</p><pre>lifecycle { prevent_destroy = true }
# align code with reality / moved {} / import {}
# never apply a replace of a DB blindly</pre></div>
      </div>
    </div>
    ${errorsSection('iac', 'Frequent Terraform / IaC errors - identify & fix')}`);
  wrap('messaging', () => `
    <div class="card mt callout"><b>📬 Which broker?</b> SQS, SNS, EventBridge, Kafka/MSK, Kinesis, RabbitMQ, <b>IBM MQ</b>, ActiveMQ, Azure Service Bus / Event Hubs / Event Grid, Google Pub/Sub, Pulsar, NATS - compared with CLI examples. <a href="#/brokers">Open Message Brokers compared →</a></div>
    ${errorsSection('messaging', 'Frequent messaging errors - identify & fix')}`);
  wrap('cicd', () => errorsSection('cicd', 'Frequent CI/CD errors - identify & fix'));

  /* ================= Glossary page ================= */
  let GQ = '';
  Pages.glossary = function (root) {
    const G = window.GLOSSARY || {};
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">Reference</div><h2>🔤 Glossary - every abbreviation explained</h2>
      <p>${Object.keys(G).length} short forms used across the hub. Tip: anywhere in the app, <span class="gl-demo">hover any dotted-underlined term</span> (like <abbr class="gl" data-k="RTO">RTO</abbr>) to see its long form and what it is used for.</p></div>
      <input class="input" id="gq" placeholder="🔍 Search terms…" style="width:300px" value="${esc(GQ)}"></div>
      <div id="glist" class="gloss-grid"></div>`;
    function draw() {
      const q = GQ.toLowerCase();
      const keys = Object.keys(G).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
        .filter(k => !q || (k + ' ' + G[k][0] + ' ' + G[k][1]).toLowerCase().includes(q));
      $('#glist', root).innerHTML = keys.map(k => `<div class="card gloss-item no-gl"><div class="gk">${esc(k)}</div><div class="gl-long">${esc(G[k][0])}</div><div class="small muted">${esc(G[k][1])}</div></div>`).join('') || '<div class="empty">No terms match.</div>';
    }
    let st; $('#gq', root).oninput = e => { clearTimeout(st); st = setTimeout(() => { GQ = e.target.value.trim(); draw(); }, 150); };
    draw();
  };

  /* ================= Glossary hover tooltips ================= */
  const G = window.GLOSSARY || {};
  const keys = Object.keys(G).sort((a, b) => b.length - a.length);
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const RE = new RegExp('(?<![\\w-])(' + keys.map(reEsc).join('|') + ')(?=s?(?![\\w-]))', 'g');
  const SKIP = new Set(['PRE', 'CODE', 'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'ABBR', 'KBD', 'BUTTON', 'NAV', 'TITLE']);
  const SKIP_CLS = ['no-gl', 'gl-tip', 'terminal', 'sidebar', 'pill', 'chip', 'btn', 'tabs', 'stat'];
  const isSkip = n => SKIP.has(n.tagName) || n.namespaceURI === 'http://www.w3.org/2000/svg' || (n.classList && SKIP_CLS.some(c => n.classList.contains(c)));
  function skipEl(el) {
    for (let n = el; n && n !== document.body; n = n.parentNode) if (n.nodeType === 1 && isSkip(n)) return true;
    return false;
  }
  function processNode(rootNode) {
    if (!rootNode || !keys.length) return;
    if (rootNode.nodeType === 3) { if (rootNode.parentNode && !skipEl(rootNode.parentNode)) wrapText(rootNode); return; }
    if (rootNode.nodeType !== 1 || skipEl(rootNode)) return;
    const w = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: n => n.nodeType === 1 ? (isSkip(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) : NodeFilter.FILTER_ACCEPT
    });
    const texts = []; let n; while ((n = w.nextNode())) texts.push(n);
    texts.forEach(wrapText);
  }
  function wrapText(t) {
    const s = t.nodeValue; if (!s || s.length < 2) return;
    RE.lastIndex = 0; if (!RE.test(s)) return;
    RE.lastIndex = 0;
    const frag = document.createDocumentFragment(); let last = 0, m;
    while ((m = RE.exec(s))) {
      if (m.index > last) frag.appendChild(document.createTextNode(s.slice(last, m.index)));
      const a = document.createElement('abbr'); a.className = 'gl'; a.dataset.k = m[1]; a.textContent = m[1]; a.tabIndex = 0;
      frag.appendChild(a); last = m.index + m[1].length;
    }
    if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
    t.parentNode.replaceChild(frag, t);
  }
  // tooltip element
  let tip = null;
  function showTip(el) {
    const d = G[el.dataset.k]; if (!d) return;
    if (!tip) { tip = document.createElement('div'); tip.className = 'gl-tip'; document.body.appendChild(tip); }
    tip.innerHTML = `<div class="gl-k">${esc(el.dataset.k)}</div><div class="gl-long">${esc(d[0])}</div><div class="gl-d">${esc(d[1])}</div>`;
    tip.style.display = 'block';
    const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = Math.min(window.innerWidth - tw - 10, Math.max(10, r.left + r.width / 2 - tw / 2));
    let y = r.top - th - 8; if (y < 8) y = r.bottom + 8;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  const hideTip = () => { if (tip) tip.style.display = 'none'; };
  document.addEventListener('mouseover', e => { const a = e.target.closest && e.target.closest('abbr.gl'); if (a) showTip(a); });
  document.addEventListener('mouseout', e => { const a = e.target.closest && e.target.closest('abbr.gl'); if (a && !a.contains(e.relatedTarget)) hideTip(); });
  document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('abbr.gl')) showTip(e.target); });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('scroll', hideTip, true);

  // observe DOM changes (page renders, expanded answers, modals) - batched per animation frame
  let pending = new Set(), scheduled = false, obs;
  function flush() {
    scheduled = false;
    obs.disconnect();
    pending.forEach(n => { if (n.isConnected) processNode(n); });
    pending.clear();
    obs.takeRecords();
    obs.observe(document.body, { childList: true, subtree: true });
  }
  obs = new MutationObserver(muts => {
    for (const m of muts) {
      if (m.target.namespaceURI === 'http://www.w3.org/2000/svg' || (m.target.closest && m.target.closest('svg, .terminal, .gl-tip'))) continue;
      m.addedNodes.forEach(n => pending.add(n));
    }
    if (pending.size && !scheduled) { scheduled = true; requestAnimationFrame(flush); }
  });
  document.addEventListener('DOMContentLoaded', () => {
    processNode(document.body);
    obs.observe(document.body, { childList: true, subtree: true });
  });
})();
