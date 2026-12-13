/* DevOps Hub - core: state, router, shared components, home/services/compare/playbook pages */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const CLOUD_NAMES = { aws: 'AWS', gcp: 'Google Cloud', azure: 'Azure' };

  /* ---------------- persistent state ---------------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('dh_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('dh_' + k, JSON.stringify(v)); } catch (e) { } }
  };
  const S = {
    cloud: store.get('cloud', 'aws'),
    progress: store.get('progress', { known: {}, review: {} }),
    checklist: store.get('checklist', {}),
    mockHistory: store.get('mockHistory', [])
  };
  const saveProgress = () => { store.set('progress', S.progress); updateSideProgress(); };

  /* ---------------- cleanup registry (scenes, timers) ---------------- */
  let cleanups = [];
  const onCleanup = fn => cleanups.push(fn);
  function runCleanups() { cleanups.forEach(f => { try { f(); } catch (e) { } }); cleanups = []; }

  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = msg; document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  /* ---------------- data accessors ---------------- */
  const QB = () => window.QB || [];
  const SERVICES = () => window.SERVICES || [];
  const svcById = id => SERVICES().find(s => s.id === id);

  /* ---------------- scene component ---------------- */
  // Builds toolbar + animated SVG + caption + click-to-explain panel.
  function mountScene(host, def, o) {
    o = o || {};
    host.innerHTML = `<div class="scene-wrap">
      <div class="scene-toolbar"></div>
      <div class="scene-svg"></div>
      <div class="scene-caption"><span class="muted small">${o.hint || '💡 Click any component to learn what it does. Use the buttons to simulate failures and load.'}</span></div>
    </div>`;
    const wrap = $('.scene-wrap', host), tb = $('.scene-toolbar', host), cap = $('.scene-caption', host), svgHost = $('.scene-svg', host);
    let panel = null;
    const closePanel = () => { if (panel) { panel.remove(); panel = null; } };
    const inst = Scene.create(svgHost, def, {
      cloud: S.cloud,
      onNodeClick: (n, cloud) => {
        closePanel();
        panel = document.createElement('div'); panel.className = 'node-panel';
        const svc = n.svc && svcById(n.svc);
        const sc = svc && svc.clouds[cloud];
        panel.innerHTML = `<button class="close">✕</button>
          <div class="eyebrow">${svc ? esc(svc.category) : 'Component'}</div>
          <h3>${n.icon ? n.icon + ' ' : ''}${esc(Scene.label(n.label, cloud))}</h3>
          ${n.sub ? `<div class="muted small">${esc(Scene.label(n.sub, cloud))}</div>` : ''}
          <p>${n.role || ''}</p>
          ${sc ? `<h4>${esc(sc.name)}</h4><p class="small">${esc(sc.what)}</p>
            <button class="btn sm primary deep">Deep dive with animation →</button>` : ''}`;
        wrap.appendChild(panel);
        $('.close', panel).onclick = closePanel;
        const d = $('.deep', panel); if (d) d.onclick = () => openService(n.svc);
        o.onNode && o.onNode(n);
      },
      onBackground: closePanel,
      onStep: (i, s, total) => { cap.innerHTML = `<span class="stepno">STEP ${i + 1}/${total}</span><span>${s.text}</span>`; o.onStep && o.onStep(i, s); },
      onStepEnd: () => { const b = $('[data-act=autoplay]', tb); if (b) b.textContent = '▶ Auto-play'; },
      onArrive: o.onArrive
    });
    // toolbar
    let html = '';
    if (def.flows && def.flows.length) html += `<button class="btn sm" data-act="pause">⏸ Pause traffic</button>`;
    if (def.steps && def.steps.length) html += `<button class="btn sm primary" data-act="autoplay">▶ Auto-play</button><button class="btn sm" data-act="prev">◀ Prev</button><button class="btn sm" data-act="next">Next ▶</button>`;
    (o.actions || []).forEach((a, i) => { html += `<button class="btn sm danger" data-action="${i}">${esc(a.label)}</button>`; });
    html += `<span class="spacer"></span><button class="btn sm" data-act="reset">↺ Reset</button>`;
    tb.innerHTML = html;
    const actState = {};
    tb.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'pause') { const p = inst.toggle(); b.textContent = p ? '⏸ Pause traffic' : '▶ Resume traffic'; }
      if (act === 'autoplay') { if (b.textContent.includes('Auto')) { inst.steps.play(); b.textContent = '⏸ Stop'; } else { inst.steps.stop(); b.textContent = '▶ Auto-play'; } }
      if (act === 'next') inst.steps.next();
      if (act === 'prev') inst.steps.prev();
      if (act === 'reset') {
        inst.reset(); inst.steps.clear(); closePanel();
        $$('[data-action]', tb).forEach(x => x.classList.remove('on')); for (const k in actState) delete actState[k];
        cap.innerHTML = `<span class="muted small">Reset. ${def.steps ? 'Press ▶ Auto-play or Next to walk through the flow.' : 'Click components or simulate events.'}</span>`;
        o.onReset && o.onReset();
      }
      if (b.dataset.action != null) {
        const i = +b.dataset.action, a = o.actions[i];
        actState[i] = !actState[i]; b.classList.toggle('on', actState[i]);
        inst.apply(a, actState[i]);
        cap.innerHTML = actState[i] ? `<span class="stepno" style="background:var(--bad);color:#fff">EVENT</span><span>${a.text}</span>` : `<span class="muted small">Restored: ${esc(a.label)}</span>`;
        o.onAction && o.onAction(a, actState[i]);
      }
    };
    onCleanup(() => inst.destroy());
    inst.caption = html => { cap.innerHTML = html; };
    return inst;
  }

  /* ---------------- service deep-dive modal ---------------- */
  function openModal(html, onClose) {
    const back = document.createElement('div'); back.className = 'modal-back';
    back.innerHTML = `<div class="modal">${html}</div>`;
    document.body.appendChild(back);
    const close = () => { back.remove(); document.removeEventListener('keydown', key); onClose && onClose(); };
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    back.addEventListener('click', e => { if (e.target === back) close(); });
    $$('.modal-close', back).forEach(b => b.onclick = close);
    return { el: back, close };
  }

  function openService(id, cloudOverride) {
    const svc = svcById(id);
    if (!svc) { toast('Service catalog is still loading…'); return; }
    let cloud = cloudOverride || S.cloud, inst = null, timer = 0;
    const m = openModal(`<div class="modal-head"><span style="font-size:30px">${svc.icon}</span><div><div class="eyebrow">${esc(svc.category)} · ${esc(svc.concept)}</div><h2 class="svc-title"></h2></div>
      <div class="cloud-switch" style="margin-left:auto;width:260px">${['aws', 'gcp', 'azure'].map(c => `<button data-c="${c}">${c === 'gcp' ? 'GCP' : c.toUpperCase()}</button>`).join('')}</div>
      <button class="modal-close" style="margin-left:10px">✕</button></div><div class="modal-body"></div>`, () => { inst && inst.destroy(); clearInterval(timer); document.body.dataset.cloud = S.cloud; });
    const body = $('.modal-body', m.el);
    function draw() {
      inst && inst.destroy(); clearInterval(timer);
      const c = svc.clouds[cloud];
      document.body.dataset.cloud = cloud; // accent follows modal tab
      $('.svc-title', m.el).textContent = c.name;
      $$('.cloud-switch button', m.el).forEach(b => b.classList.toggle('active', b.dataset.c === cloud));
      const others = ['aws', 'gcp', 'azure'].filter(x => x !== cloud).map(x => `<b>${CLOUD_NAMES[x]}:</b> ${esc(svc.clouds[x].name)}`).join(' &nbsp;·&nbsp; ');
      body.innerHTML = `
        <p class="muted" style="margin-top:0">${esc(c.tagline || '')}</p>
        <div class="grid g2">
          <div>
            <div class="svc-anim"></div>
            <div class="card mt" style="padding:14px"><b>💡 Analogy:</b> <span class="muted">${esc(svc.analogy || '')}</span></div>
          </div>
          <div>
            <p style="margin-top:0">${esc(c.what)}</p>
            <h4>How it works</h4>
            <ol class="steps how">${(c.how || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>
          </div>
        </div>
        <div class="grid g3 mt">
          <div class="card"><h4 style="margin-top:0">Key features</h4><ul class="ticks small">${(c.features || []).map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>
          <div class="card"><h4 style="margin-top:0">HA · Security · Cost</h4><dl class="kv small"><dt>HA / DR</dt><dd>${esc(c.ha)}</dd><dt>Security</dt><dd>${esc(c.security)}</dd><dt>Cost</dt><dd>${esc(c.cost)}</dd></dl></div>
          <div class="card"><h4 style="margin-top:0">🎯 Interview talking points</h4><ul class="ticks stars small">${(c.interview || []).map(f => `<li>${esc(f)}</li>`).join('')}</ul></div>
        </div>
        <div class="grid g2 mt">
          <div><h4>CLI</h4><pre>${esc(c.cli)}</pre></div>
          <div><h4>Terraform</h4><pre>${esc(c.iac)}</pre></div>
        </div>
        <div class="card mt small"><b>Equivalent services →</b> ${others}</div>`;
      const sdef = window.LABS.SVC[svc.anim];
      if (sdef) {
        const host = $('.svc-anim', body);
        host.innerHTML = '<div class="scene-wrap"><div class="s"></div></div>';
        inst = Scene.create($('.s', host), sdef, { cloud });
      }
      const lis = $$('.how li', body); let k = 0;
      const tickHow = () => { lis.forEach((li, i) => li.classList.toggle('on', i === k)); k = (k + 1) % Math.max(1, lis.length); };
      tickHow(); timer = setInterval(tickHow, 2600);
    }
    $$('.cloud-switch button', m.el).forEach(b => b.onclick = () => { cloud = b.dataset.c; draw(); });
    draw();
  }

  /* ---------------- flow diagram + question rendering (shared) ---------------- */
  function diagramHTML(d) {
    if (!d || !d.flow) return '';
    return `<div class="diagram">${d.title ? `<div class="dtitle">📐 ${esc(d.title)}</div>` : ''}${window.flowSVG(d)}</div>`;
  }

  /* ================= PAGES ================= */
  const Pages = {};

  /* ---------------- HOME ---------------- */
  Pages.home = function (root) {
    const qs = QB(), known = Object.keys(S.progress.known).length;
    const cats = {}; qs.forEach(q => { cats[q.cat] = cats[q.cat] || { t: 0, k: 0 }; cats[q.cat].t++; if (S.progress.known[q.id]) cats[q.cat].k++; });
    const qod = qs.length ? qs[Math.floor((Date.now() / 86400000) % qs.length)] : null;
    root.innerHTML = `
      <div class="hero">
        <div class="hero-svg"></div>
        <div class="eyebrow">Interview Command Center · ${CLOUD_NAMES[S.cloud]} mode</div>
        <h2>Become <span class="grad">interview-ready</span><br>for senior DevOps roles.</h2>
        <p>Live animated cloud architectures, CI/CD and Kubernetes internals you can click through, deployment strategies in motion, and a ${qs.length}+ question bank with diagrams and real scenarios - for AWS, GCP and Azure.</p>
        <div class="row mt">
          <a class="btn primary" href="#/architectures">▶ Explore live architectures</a>
          <a class="btn" href="#/practice">🎤 Start a mock interview</a>
          <a class="btn" href="#/questions">📚 Question bank</a>
        </div>
      </div>
      <div class="grid g4 mb">
        <div class="card stat"><b>${qs.length}</b><span>interview questions</span></div>
        <div class="card stat"><b>${SERVICES().length * 3}</b><span>cloud services explained (${SERVICES().length} × 3 clouds)</span></div>
        <div class="card stat"><b>${window.ARCHITECTURES.length}</b><span>live reference architectures</span></div>
        <div class="card stat"><b>${known}</b><span>questions mastered (${qs.length ? Math.round(known * 100 / qs.length) : 0}%)</span></div>
      </div>
      <div class="grid g3">
        ${[
        ['architectures', '🏗️', 'Live Architectures', '2-tier, 3-tier multi-AZ, K8s microservices, serverless, streaming, multi-region DR - with failure simulation.'],
        ['services', '🧩', 'Cloud Services Explorer', 'Every core service with animation, how it works, HA, security, cost, CLI and Terraform.'],
        ['cicd', '🚀', 'CI/CD Pipeline Simulator', 'Run a real-world pipeline: build, scan, sign, GitOps, approval, canary and auto-rollback.'],
        ['strategies', '🔀', 'Deployment Strategies', 'Rolling, blue/green, canary, A/B, shadow, feature flags - animated with live traffic.'],
        ['kubernetes', '☸️', 'Kubernetes Internals', 'kubectl apply journey, Service networking, HPA + Cluster Autoscaler, troubleshooting.'],
        ['iac', '📝', 'Infrastructure as Code', 'Terraform workflow, state & locking per cloud, drift, modules, Ansible.'],
        ['messaging', '📨', 'Messaging & Events', 'Queues vs pub/sub vs streams, DLQs, consumer groups - break them and watch.'],
        ['scenarios', '🏢', 'Big-4 Scenario Questions', 'PwC, Deloitte, KPMG & EY scenario questions with 🔥 frequency labels, commands, fixes and follow-ups.'],
        ['errors', '🩺', 'Errors & Fixes', 'CrashLoopBackOff, stale Terraform state locks, drift, OOMKilled, 502s, DLQs… symptom → identify → fix → prevent.'],
        ['docker', '🐳', 'Docker Deep Dive', 'Multi-stage vs single-stage builds, layer caching, best practices, networking - with bug/fix examples.'],
        ['ingress', '🚪', 'Ingress & Gateway API', 'Why ingress-nginx was retired (Mar 2026), Gateway API, controller options and a migration runbook.'],
        ['brokers', '📬', 'Message Brokers', 'SQS, SNS, Kafka, IBM MQ, RabbitMQ, Service Bus, Event Hubs, Pub/Sub - compared with CLI examples.'],
        ['monitoring', '📈', 'Monitoring & Grafana', 'Prometheus, Grafana, Loki, Tempo, OpenTelemetry, PromQL and alerting without fatigue.'],
        ['security', '🛡️', 'Security', 'Defence in depth per cloud, secure pipelines and real misconfiguration → fix examples.'],
        ['dr', '🌪️', 'Disaster Recovery', 'RTO/RPO, the 4 DR strategies, Terraform/CLI implementations, runbook and DR testing.'],
        ['questions', '📚', 'Question Bank', 'Senior-level answers with animated diagrams, tips and follow-ups. Track what you know.'],
        ['playbook', '🎯', 'Interview Playbook', 'How to answer design & scenario questions, STAR stories, final-week checklist.']
      ].map(([r, i, t, d]) => `<div class="card nav-card" data-go="${r}"><div class="big-ico">${i}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}
      </div>
      <div class="grid g2 mt">
        <div class="card">
          <div class="row"><h3 style="margin:0">📅 Question of the day</h3><span class="spacer"></span>${qod ? `<span class="pill lvl-${qod.level}">${qod.level}</span>` : ''}</div>
          ${qod ? `<p style="font-size:16px;font-weight:600">${esc(qod.q)}</p><a class="btn sm" href="#/questions?id=${qod.id}">Reveal answer →</a>` : '<p class="muted">Question bank loading…</p>'}
        </div>
        <div class="card">
          <h3 style="margin-top:0">📊 Your progress by topic</h3>
          <div class="grid g2" style="gap:10px 18px">
          ${Object.keys(cats).sort().map(c => `<div class="small"><div class="row"><span>${esc(catLabel(c))}</span><span class="spacer"></span><span class="muted">${cats[c].k}/${cats[c].t}</span></div><div class="bar"><i style="width:${cats[c].k * 100 / cats[c].t}%"></i></div></div>`).join('')}
          </div>
        </div>
      </div>`;
    $$('[data-go]', root).forEach(c => c.onclick = () => location.hash = '#/' + c.dataset.go);
    // decorative hero animation
    const C = (a, g, z) => ({ aws: a, gcp: g, azure: z });
    const hero = Scene.create($('.hero-svg', root), {
      w: 520, h: 300, nodes: [
        { id: 'u', x: 60, y: 150, label: 'Users', icon: '👥' },
        { id: 'lb', x: 200, y: 150, label: C('ALB', 'Cloud LB', 'App Gateway'), icon: '⚖️' },
        { id: 'k1', x: 350, y: 70, label: C('EKS', 'GKE', 'AKS'), icon: '☸️' },
        { id: 'k2', x: 350, y: 230, label: C('Lambda', 'Cloud Run', 'Functions'), icon: 'λ' },
        { id: 'db', x: 470, y: 150, label: 'DB', icon: '🛢️', small: true }
      ], edges: [['u', 'lb'], ['lb', 'k1'], ['lb', 'k2'], ['k1', 'db'], ['k2', 'db']],
      flows: [{ path: ['u', 'lb', 'k1', 'db'], every: 700 }, { path: ['u', 'lb', 'k2', 'db'], every: 800, color: '#2ee59d' }]
    }, { cloud: S.cloud });
    onCleanup(() => hero.destroy());
  };

  /* ---------------- SERVICES ---------------- */
  let svcFilter = 'All', svcSearch = '';
  Pages.services = function (root) {
    const all = SERVICES();
    const cats = ['All', ...Array.from(new Set(all.map(s => s.category)))];
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${CLOUD_NAMES[S.cloud]}</div><h2>Cloud Services Explorer</h2>
      <p>Click any service for an animated deep dive: what it is, how it works under the hood, HA, security, cost, CLI, Terraform and the sharp points interviewers probe. Switch clouds in the sidebar to see the equivalent services.</p></div>
      <input class="input" id="svcq" placeholder="🔍 Search services…" style="width:280px" value="${esc(svcSearch)}"></div>
      <div class="chips mb" id="svccats">${cats.map(c => `<button class="chip ${c === svcFilter ? 'active' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div class="grid g4" id="svcgrid"></div>`;
    function draw() {
      const q = svcSearch.toLowerCase();
      const list = all.filter(s => (svcFilter === 'All' || s.category === svcFilter) && (!q || JSON.stringify([s.concept, s.clouds.aws.name, s.clouds.gcp.name, s.clouds.azure.name, s.summary]).toLowerCase().includes(q)));
      $('#svcgrid', root).innerHTML = list.length ? list.map(s => {
        const c = s.clouds[S.cloud];
        return `<div class="card svc-card" data-id="${s.id}"><div class="ico">${s.icon}</div><div class="concept">${esc(s.concept)}</div><h3>${esc(c.name)}</h3><p>${esc(c.tagline || s.summary)}</p>
        <div class="others">${['aws', 'gcp', 'azure'].filter(x => x !== S.cloud).map(x => `${x.toUpperCase()}: ${esc(s.clouds[x].name)}`).join(' · ')}</div></div>`;
      }).join('') : `<div class="empty" style="grid-column:1/-1">${all.length ? 'No services match.' : 'Service catalog is loading - refresh in a moment.'}</div>`;
      $$('.svc-card', root).forEach(c => c.onclick = () => openService(c.dataset.id));
    }
    $('#svcq', root).oninput = e => { svcSearch = e.target.value; draw(); };
    $('#svccats', root).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; svcFilter = b.dataset.c; $$('.chip', root).forEach(x => x.classList.toggle('active', x === b)); draw(); };
    draw();
  };

  /* ---------------- COMPARE ---------------- */
  Pages.compare = function (root) {
    const all = SERVICES();
    const cats = Array.from(new Set(all.map(s => s.category)));
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">Cheat sheet</div><h2>AWS ↔ GCP ↔ Azure</h2><p>Service equivalence across the three clouds - the fastest way to translate your experience into the interviewer's cloud. Click a row for the animated deep dive.</p></div>
      <button class="btn" onclick="window.print()">🖨 Print / PDF</button></div>
      <div class="card">
      <table><tr><th style="width:16%">Concept</th><th style="color:#ffc266">AWS</th><th style="color:#9fc2ff">Google Cloud</th><th style="color:#8fdcff">Azure</th></tr>
      ${cats.map(cat => `<tr><td colspan="4" style="background:rgba(120,150,210,.07);font-weight:800;letter-spacing:.08em;text-transform:uppercase;font-size:11.5px;color:var(--accent-2)">${esc(cat)}</td></tr>` +
      all.filter(s => s.category === cat).map(s => `<tr data-id="${s.id}" style="cursor:pointer"><td>${s.icon} <b>${esc(s.concept)}</b></td><td>${esc(s.clouds.aws.name)}</td><td>${esc(s.clouds.gcp.name)}</td><td>${esc(s.clouds.azure.name)}</td></tr>`).join('')).join('')}
      </table></div>
      <h3 class="mt">Key model differences interviewers ask about</h3>
      <div class="card"><table>
        <tr><th>Topic</th><th>AWS</th><th>Google Cloud</th><th>Azure</th></tr>
        <tr><td>Resource hierarchy</td><td>Organization → OUs → Accounts (SCPs)</td><td>Organization → Folders → Projects (Org Policies)</td><td>Tenant → Management Groups → Subscriptions → Resource Groups (Azure Policy)</td></tr>
        <tr><td>VPC scope</td><td>Regional VPC, subnets per AZ</td><td><b>Global</b> VPC, regional subnets spanning zones</td><td>Regional VNet, subnets span zones</td></tr>
        <tr><td>Firewalling</td><td>Security Groups (stateful, instance) + NACLs (stateless, subnet)</td><td>VPC firewall rules / policies (stateful, by tag or service account)</td><td>NSGs (stateful, subnet/NIC) + ASGs, Azure Firewall</td></tr>
        <tr><td>Workload identity</td><td>IAM roles: instance profiles, IRSA / EKS Pod Identity</td><td>Service accounts, Workload Identity Federation</td><td>Managed identities, Entra Workload ID</td></tr>
        <tr><td>Global L7 LB</td><td>CloudFront + ALB (ALB is regional), Global Accelerator</td><td>Global external Application LB (single anycast IP)</td><td>Front Door (global), App Gateway (regional)</td></tr>
        <tr><td>Zonal model</td><td>AZs (az IDs differ per account!)</td><td>Zones; regional resources (MIGs, GKE, Cloud SQL HA)</td><td>Availability Zones 1-3 (logical per subscription), paired regions</td></tr>
        <tr><td>Native IaC</td><td>CloudFormation / CDK</td><td>Infrastructure Manager (Terraform)</td><td>ARM / Bicep</td></tr>
      </table></div>`;
    $$('tr[data-id]', root).forEach(r => r.onclick = () => openService(r.dataset.id));
  };

  /* ---------------- PLAYBOOK ---------------- */
  const CHECKLIST = {
    'Core must-knows': ['Explain what happens when you type a URL (DNS → TCP → TLS → LB → app)', 'Linux troubleshooting: high CPU, disk full, OOM, zombie processes, load average', 'Git: merge vs rebase, revert vs reset, branching strategy you used', 'Networking: CIDR math, NAT, L4 vs L7 LB, TLS handshake'],
    'Containers & Kubernetes': ['Dockerfile best practices: multi-stage, non-root, layer caching', 'kubectl apply journey through the control plane', 'Probes, requests/limits, QoS, HPA vs VPA vs Cluster Autoscaler', 'Debug CrashLoopBackOff / ImagePullBackOff / Pending / OOMKilled', 'Services, Ingress/Gateway API, NetworkPolicy, RBAC', 'Rolling update params, PDBs, topology spread'],
    'CI/CD & Delivery': ['Design a pipeline for 50 microservices (templates, monorepo vs polyrepo)', 'GitOps with Argo CD/Flux: pull vs push', 'Blue/green vs canary vs rolling - trade-offs & tools per cloud', 'Secrets in pipelines: OIDC federation, no static keys', 'Supply chain: SBOM, image signing, admission policies'],
    'IaC': ['Terraform state, remote backend & locking per cloud', 'Drift detection & handling manual changes', 'Modules, environments layout, workspaces vs directories', 'terraform import / moved blocks / state mv', 'Policy as code (OPA, Sentinel, Checkov)'],
    'Cloud architecture': ['Draw a 3-tier multi-AZ architecture in your target cloud', 'Multi-region DR: RTO/RPO and the 4 strategies', 'IAM model of your target cloud (roles, SAs, managed identities)', 'Queues vs pub/sub vs streams; DLQ & idempotency', 'Serverless trade-offs: cold starts, limits, cost', 'Cost optimization levers (rightsizing, commitments, spot, storage tiers)'],
    'SRE & Observability': ['SLI / SLO / SLA & error budgets', 'Metrics, logs, traces; RED/USE/golden signals', 'Prometheus architecture & alerting without fatigue', 'Incident management & blameless postmortems'],
    'Behavioral': ['3 STAR stories: an outage you led, a pipeline you built, a cost/perf win', 'A conflict with dev/security teams and how you resolved it', 'A failure and what you changed afterwards', 'Questions to ask the interviewer']
  };
  Pages.playbook = function (root) {
    const total = Object.values(CHECKLIST).flat().length;
    const done = Object.values(S.checklist).filter(Boolean).length;
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">Strategy</div><h2>Interview Playbook</h2><p>Knowing the tech is half the battle. This is how senior candidates structure answers - plus a readiness checklist to track your preparation.</p></div></div>
      <div class="grid g2">
        <div class="card">
          <h3>🏗️ System design answer framework (35-45 min)</h3>
          <ol class="steps">
            <li><b>Clarify requirements (5 min):</b> users/QPS, latency, availability target (99.9 vs 99.99), data size, RTO/RPO, compliance, budget.</li>
            <li><b>High-level design (10 min):</b> draw edge → LB → compute → data → async. Name the services in their cloud.</li>
            <li><b>Deep dive (15 min):</b> HA across AZs, scaling, data model & caching, security layers, deployment strategy.</li>
            <li><b>Operations (5 min):</b> CI/CD, IaC, observability (SLOs, dashboards, alerts), DR runbooks.</li>
            <li><b>Trade-offs (5 min):</b> cost vs resilience, managed vs self-hosted, what you'd do with 10x traffic.</li>
          </ol>
        </div>
        <div class="card">
          <h3>🚨 Troubleshooting / scenario framework</h3>
          <ol class="steps">
            <li><b>Stabilize first:</b> impact? Mitigate (rollback, scale, failover, feature flag) before root-causing.</li>
            <li><b>Scope:</b> what changed recently (deploys, config, traffic)? One host, one AZ, everyone?</li>
            <li><b>Observe top-down:</b> golden signals → service dashboards → logs → traces → host/pod level.</li>
            <li><b>Hypothesize & test:</b> narrow systematically; say the commands you would run.</li>
            <li><b>Fix & prevent:</b> permanent fix, alert/test gaps, blameless postmortem with action items.</li>
          </ol>
        </div>
        <div class="card">
          <h3>⭐ STAR stories (prepare 5)</h3>
          <p class="muted small">Situation → Task → Action → Result. Quantify results: "cut deploy time from 45 to 8 minutes", "reduced cloud spend 32% ($40k/month)", "MTTR from 2h to 15min".</p>
          <ul class="ticks small">
            <li><b>Ownership:</b> led a P1 outage end-to-end, ran the postmortem.</li>
            <li><b>Impact:</b> built/migrated a CI/CD platform or GitOps adoption.</li>
            <li><b>Scale:</b> migration (on-prem → cloud, VMs → Kubernetes).</li>
            <li><b>Cost / efficiency:</b> rightsizing, spot, autoscaling, storage tiering.</li>
            <li><b>Influence:</b> convinced teams to adopt standards (golden paths, IaC modules, security scanning).</li>
          </ul>
        </div>
        <div class="card">
          <h3>💬 Phrases that signal seniority</h3>
          <ul class="ticks small">
            <li>"It depends on the RTO/RPO and budget - let me state my assumptions."</li>
            <li>"I'd make the failure domain the AZ, not the instance."</li>
            <li>"Build once, promote the same artifact through environments."</li>
            <li>"Mitigate first, root-cause second."</li>
            <li>"I'd measure this with an SLO and alert on burn rate, not on CPU."</li>
            <li>"Least privilege with short-lived credentials via workload identity - no static keys."</li>
          </ul>
          <h4>Ask the interviewer</h4>
          <ul class="ticks small"><li>How do you deploy to production today and how often?</li><li>What does on-call look like and what was your last major incident?</li><li>Where is the platform on the IaC / GitOps journey?</li></ul>
        </div>
      </div>
      <div class="card mt">
        <div class="row"><h3 style="margin:0">✅ Readiness checklist</h3><span class="spacer"></span><b id="ckcount">${done}/${total}</b></div>
        <div class="bar mb"><i id="ckbar" style="width:${done * 100 / total}%"></i></div>
        <div class="grid g2">${Object.entries(CHECKLIST).map(([g, items]) => `<div><h4>${esc(g)}</h4>${items.map((it, i) => { const k = g + '|' + i; return `<label class="check-item ${S.checklist[k] ? 'done' : ''}"><input type="checkbox" data-k="${esc(k)}" ${S.checklist[k] ? 'checked' : ''}><span>${esc(it)}</span></label>`; }).join('')}</div>`).join('')}</div>
      </div>`;
    $$('input[data-k]', root).forEach(cb => cb.onchange = () => {
      S.checklist[cb.dataset.k] = cb.checked; store.set('checklist', S.checklist);
      cb.parentElement.classList.toggle('done', cb.checked);
      const d = Object.values(S.checklist).filter(Boolean).length;
      $('#ckcount', root).textContent = `${d}/${total}`; $('#ckbar', root).style.width = (d * 100 / total) + '%';
    });
  };

  /* ---------------- category labels ---------------- */
  const CAT_LABELS = {
    fundamentals: 'DevOps Fundamentals', linux: 'Linux', git: 'Git', networking: 'Networking', security: 'DevSecOps',
    docker: 'Docker', kubernetes: 'Kubernetes', helm: 'Helm', servicemesh: 'Service Mesh',
    cicd: 'CI/CD', deployment: 'Deployment Strategies', iac: 'IaC (Terraform/Ansible)', observability: 'Observability', sre: 'SRE & Reliability',
    aws: 'AWS', gcp: 'Google Cloud', azure: 'Azure', multicloud: 'Multi-cloud', design: 'System Design'
  };
  function catLabel(c) { return CAT_LABELS[c] || c; }

  /* ---------------- router ---------------- */
  const ROUTES = [
    { r: 'home', t: 'Home', i: '🏠', g: 'Start' },
    { r: 'architectures', t: 'Live Architectures', i: '🏗️', g: 'Learn visually' },
    { r: 'services', t: 'Services Explorer', i: '🧩', g: 'Learn visually' },
    { r: 'cicd', t: 'CI/CD Pipeline', i: '🚀', g: 'Learn visually' },
    { r: 'strategies', t: 'Deploy Strategies', i: '🔀', g: 'Learn visually' },
    { r: 'kubernetes', t: 'Kubernetes', i: '☸️', g: 'Learn visually' },
    { r: 'iac', t: 'Infra as Code', i: '📝', g: 'Learn visually' },
    { r: 'messaging', t: 'Messaging & Events', i: '📨', g: 'Learn visually' },
    { r: 'docker', t: 'Docker & Images', i: '🐳', g: 'Deep dives' },
    { r: 'ingress', t: 'Ingress & Gateway API', i: '🚪', g: 'Deep dives' },
    { r: 'brokers', t: 'Message Brokers', i: '📬', g: 'Deep dives' },
    { r: 'monitoring', t: 'Monitoring & Grafana', i: '📈', g: 'Deep dives' },
    { r: 'security', t: 'Security', i: '🛡️', g: 'Deep dives' },
    { r: 'dr', t: 'Disaster Recovery', i: '🌪️', g: 'Deep dives' },
    { r: 'errors', t: 'Errors & Fixes', i: '🩺', g: 'Deep dives', badge: () => Object.values(window.ERRORS || {}).flat().length },
    { r: 'scenarios', t: 'Big-4 Scenarios', i: '🏢', g: 'Practice', badge: () => (window.SCENARIOS || []).length },
    { r: 'questions', t: 'Question Bank', i: '📚', g: 'Practice', badge: () => QB().length },
    { r: 'practice', t: 'Mock Interview', i: '🎤', g: 'Practice' },
    { r: 'compare', t: 'Cloud Cheat Sheet', i: '📋', g: 'Practice' },
    { r: 'playbook', t: 'Interview Playbook', i: '🎯', g: 'Practice' },
    { r: 'glossary', t: 'Glossary', i: '🔤', g: 'Practice' }
  ];
  function buildNav() {
    let g = '', html = '';
    ROUTES.forEach(x => {
      if (x.g !== g) { g = x.g; html += `<div class="nav-label">${g}</div>`; }
      html += `<a href="#/${x.r}" data-r="${x.r}"><span class="ico">${x.i}</span>${x.t}${x.badge ? `<span class="badge">${x.badge()}</span>` : ''}</a>`;
    });
    $('#nav').innerHTML = html;
  }
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [r, q] = h.split('?');
    const params = {}; (q || '').split('&').filter(Boolean).forEach(p => { const [k, v] = p.split('='); params[k] = decodeURIComponent(v || ''); });
    return { route: r || 'home', params };
  }
  function render() {
    runCleanups();
    const { route, params } = parseHash();
    const fn = Pages[route] || Pages.home;
    $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.r === route));
    const main = $('#main');
    main.innerHTML = '<div class="page"></div>';
    main.scrollTop = 0;
    fn($('.page', main), params);
  }
  function setCloud(c) {
    S.cloud = c; store.set('cloud', c);
    document.body.dataset.cloud = c;
    $$('#cloudSwitch button').forEach(b => b.classList.toggle('active', b.dataset.c === c));
    const keepScroll = $('#main').scrollTop;
    render();
    $('#main').scrollTop = keepScroll;
  }
  function updateSideProgress() {
    const t = QB().length, k = Object.keys(S.progress.known).filter(id => QB().some(q => q.id === id)).length;
    const el = $('#sideProgress'); if (!el) return;
    el.innerHTML = `<div class="row"><b style="color:var(--text)">Interview readiness</b><span class="spacer"></span>${t ? Math.round(k * 100 / t) : 0}%</div><div class="bar"><i style="width:${t ? k * 100 / t : 0}%"></i></div><div class="mt" style="margin-top:6px">${k} of ${t} questions mastered</div>`;
  }

  // expose for other page modules
  window.DH = { $, $$, esc, sleep, S, store, saveProgress, onCleanup, toast, mountScene, openService, openModal, diagramHTML, Pages, catLabel, CAT_LABELS, QB, SERVICES, CLOUD_NAMES, updateSideProgress };

  document.addEventListener('DOMContentLoaded', () => {
    document.body.dataset.cloud = S.cloud;
    buildNav();
    $$('#cloudSwitch button').forEach(b => { b.classList.toggle('active', b.dataset.c === S.cloud); b.onclick = () => setCloud(b.dataset.c); });
    window.addEventListener('hashchange', render);
    document.addEventListener('keydown', e => {
      if (e.target.matches('input, textarea, select')) return;
      if (e.key === '1') setCloud('aws'); if (e.key === '2') setCloud('gcp'); if (e.key === '3') setCloud('azure');
    });
    updateSideProgress();
    render();
  });
})();
