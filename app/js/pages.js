/* DevOps Hub - visual lab pages */
(function () {
  const { $, $$, esc, sleep, S, onCleanup, mountScene, Pages, CLOUD_NAMES } = window.DH;

  function tabs(root, sel, items, onPick, active) {
    const el = $(sel, root);
    el.innerHTML = items.map(([k, label]) => `<button data-k="${k}" class="${k === active ? 'active' : ''}">${label}</button>`).join('');
    el.onclick = e => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach(x => x.classList.toggle('active', x === b)); onPick(b.dataset.k); };
  }

  /* ======================= ARCHITECTURES ======================= */
  let archSel = 'three-tier', archTab = 'overview';
  Pages.architectures = function (root, params) {
    if (params.id) archSel = params.id;
    const A = window.ARCHITECTURES;
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${CLOUD_NAMES[S.cloud]} · live simulation</div><h2>Live Reference Architectures</h2>
      <p>Watch requests flow through real-world architectures. Click any component to see its role and the ${CLOUD_NAMES[S.cloud]} service behind it. Inject failures (AZ outage, DB crash, traffic spike, DDoS) and watch the system heal. Switch cloud in the sidebar - labels and services change instantly.</p></div>
      <div class="legend"><span><i style="background:#5cc8ff"></i>user request</span><span><i style="background:#2ee59d"></i>static / CI</span><span><i style="background:#cfa8ff"></i>replication / async</span><span><i style="background:#ffb547"></i>metrics / egress</span><span><i style="background:#ff5c7a"></i>attack / failure</span></div></div>
      <div class="arch-layout">
        <div class="arch-list">${A.map(a => `<div class="arch-item ${a.id === archSel ? 'active' : ''}" data-id="${a.id}"><b>${a.icon} ${esc(a.name)}</b><span>${esc(a.tagline)}</span></div>`).join('')}</div>
        <div>
          <div id="archScene"></div>
          <div class="card mt"><div class="tabs" id="archTabs"></div><div id="archBody"></div></div>
        </div>
      </div>`;
    const a = A.find(x => x.id === archSel) || A[0];
    mountScene($('#archScene', root), a.scene, { actions: a.actions });
    $$('.arch-item', root).forEach(el => el.onclick = () => { archSel = el.dataset.id; Pages.architectures(root, {}); });
    const services = Array.from(new Set(a.scene.nodes.filter(n => n.svc).map(n => n.svc)));
    function body(t) {
      archTab = t;
      const b = $('#archBody', root);
      if (t === 'overview') b.innerHTML = a.overview;
      if (t === 'build') b.innerHTML = `<p class="muted">How this architecture is <b>built and deployed on ${CLOUD_NAMES[S.cloud]}</b> end to end:</p><ol class="steps">${a.build[S.cloud].map(s => `<li><b>${esc(s.t)}:</b> ${esc(s.d)}</li>`).join('')}</ol>`;
      if (t === 'strategy') b.innerHTML = `<h3>🔀 ${esc(a.strategy.name)}</h3>${a.strategy.html}<a class="btn sm" href="#/strategies">See strategies animated →</a>`;
      if (t === 'services') {
        b.innerHTML = `<p class="muted">Services used in this design (${CLOUD_NAMES[S.cloud]}). Click for the deep dive.</p><div class="grid g3">${services.map(id => { const s = window.DH.SERVICES().find(x => x.id === id); return s ? `<div class="card svc-card" data-id="${id}" style="padding:12px"><span class="ico" style="font-size:20px">${s.icon}</span> <b>${esc(s.clouds[S.cloud].name)}</b><p>${esc(s.concept)}</p></div>` : ''; }).join('')}</div>`;
        $$('.svc-card', b).forEach(c => c.onclick = () => window.DH.openService(c.dataset.id));
      }
      if (t === 'talk') b.innerHTML = `<p class="muted">Points that make you sound like a senior engineer when discussing this design:</p><ul class="ticks stars">${a.talking.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
    }
    tabs(root, '#archTabs', [['overview', '📖 Overview'], ['build', '🏗️ Build & Deploy'], ['strategy', '🔀 Deployment strategy'], ['services', '🧩 Services used'], ['talk', '🎯 Interview talking points']], body, archTab);
    body(archTab);
  };

  /* ======================= KUBERNETES ======================= */
  let k8sTab = 'apply';
  Pages.kubernetes = function (root) {
    const K = window.LABS.K8S;
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${{ aws: 'Amazon EKS', gcp: 'Google GKE', azure: 'Azure AKS' }[S.cloud]}</div><h2>Kubernetes Internals</h2>
      <p>The control plane, worker nodes and networking - animated step by step. These three labs cover the most common senior Kubernetes interview questions.</p></div></div>
      <div class="tabs" id="k8sTabs"></div>
      <p id="k8sIntro" class="muted"></p>
      <div id="k8sScene"></div>
      <div class="grid g2 mt">
        <div class="card"><h3>📦 Core objects cheat sheet</h3><table>
          <tr><th>Object</th><th>What it does</th></tr>
          <tr><td><b>Pod</b></td><td>Smallest unit: 1+ containers sharing network namespace & volumes.</td></tr>
          <tr><td><b>Deployment</b></td><td>Manages ReplicaSets for stateless apps; rolling updates & rollbacks.</td></tr>
          <tr><td><b>StatefulSet</b></td><td>Stable identity (pod-0, pod-1), ordered rollout, per-pod PVCs - databases, Kafka.</td></tr>
          <tr><td><b>DaemonSet</b></td><td>One pod per node - log agents, CNI, node-exporter.</td></tr>
          <tr><td><b>Job / CronJob</b></td><td>Run-to-completion / scheduled batch work.</td></tr>
          <tr><td><b>Service</b></td><td>Stable virtual IP + DNS over changing pod IPs (ClusterIP, NodePort, LoadBalancer, headless).</td></tr>
          <tr><td><b>Ingress / Gateway</b></td><td>L7 HTTP routing into the cluster; Gateway API is the role-oriented successor.</td></tr>
          <tr><td><b>ConfigMap / Secret</b></td><td>Config & sensitive data (Secrets are only base64 - encrypt etcd / use external secret stores).</td></tr>
          <tr><td><b>PV / PVC / StorageClass</b></td><td>Persistent storage claimed dynamically through CSI drivers (EBS, PD, Azure Disk).</td></tr>
          <tr><td><b>HPA / VPA</b></td><td>Scale replicas horizontally / adjust requests vertically.</td></tr>
          <tr><td><b>PDB</b></td><td>Minimum available pods during voluntary disruptions (drains, upgrades).</td></tr>
          <tr><td><b>NetworkPolicy</b></td><td>Pod-level firewall (needs a CNI that enforces it: Calico, Cilium, Dataplane V2).</td></tr>
          <tr><td><b>RBAC</b></td><td>Role/ClusterRole + RoleBinding: who can do what on which resources.</td></tr>
        </table></div>
        <div class="card"><h3>🩺 Troubleshooting quick reference</h3><table>
          <tr><th>Symptom</th><th>Usual causes → first commands</th></tr>
          <tr><td><b>Pending</b></td><td>Insufficient CPU/mem, taints, affinity, PVC unbound, quota → <code>kubectl describe pod</code> (Events)</td></tr>
          <tr><td><b>ImagePullBackOff</b></td><td>Wrong tag, private registry auth, rate limits, node can't reach registry (NAT/endpoint)</td></tr>
          <tr><td><b>CrashLoopBackOff</b></td><td>App error, bad config/secret, failing liveness probe → <code>kubectl logs --previous</code></td></tr>
          <tr><td><b>OOMKilled</b></td><td>Memory limit too low / leak (exit code 137) → raise limit, check JVM heap vs container limit</td></tr>
          <tr><td><b>Running, not Ready</b></td><td>Readiness probe failing → check probe path/port, dependencies</td></tr>
          <tr><td><b>Service no traffic</b></td><td>Selector/label mismatch, wrong targetPort → <code>kubectl get endpointslices</code></td></tr>
          <tr><td><b>Node NotReady</b></td><td>kubelet down, disk/memory pressure, CNI issues → <code>kubectl describe node</code>, <code>journalctl -u kubelet</code></td></tr>
          <tr><td><b>DNS failures</b></td><td>CoreDNS overloaded, ndots:5, NetworkPolicy blocking UDP 53 → <code>kubectl run -it dnsutils ... nslookup</code></td></tr>
        </table>
        <h3 class="mt">☁️ Managed Kubernetes differences</h3><table>
          <tr><th></th><th>EKS</th><th>GKE</th><th>AKS</th></tr>
          <tr><td>Hands-off mode</td><td>EKS Auto Mode / Fargate</td><td>Autopilot</td><td>AKS Automatic</td></tr>
          <tr><td>Node autoscaling</td><td>Karpenter / CA</td><td>CA + NAP</td><td>CA / NAP (Karpenter)</td></tr>
          <tr><td>Pod networking</td><td>VPC CNI (pod = VPC IP)</td><td>VPC-native alias IPs, Dataplane V2</td><td>Azure CNI (Overlay) + Cilium</td></tr>
          <tr><td>Pod → cloud IAM</td><td>Pod Identity / IRSA</td><td>Workload Identity Federation</td><td>Workload Identity</td></tr>
          <tr><td>Control plane cost</td><td>Hourly per cluster</td><td>Hourly fee (free tier credit)</td><td>Free tier / Standard SLA tier</td></tr>
        </table></div>
      </div>`;
    function show(k) {
      k8sTab = k; const lab = K[k];
      $('#k8sIntro', root).innerHTML = lab.intro;
      mountScene($('#k8sScene', root), lab.scene, { actions: lab.actions, hint: lab.scene.steps ? '▶ Press Auto-play (or Next) to walk through each step. Click components for details.' : undefined });
    }
    tabs(root, '#k8sTabs', Object.entries(K).map(([k, v]) => [k, v.icon + ' ' + v.name]), show, k8sTab);
    show(k8sTab);
  };

  /* ======================= CI/CD ======================= */
  let pipeEngine = 'native', pipeFail = 'none';
  Pages.cicd = function (root) {
    const P = window.PIPELINE, c = S.cloud, CLc = P.CL[c];
    let selected = 'source', running = false, cancelled = false, approveResolve = null;
    const status = {};
    onCleanup(() => { cancelled = true; approveResolve && approveResolve(); });
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${CLOUD_NAMES[c]} · ${CLc.cluster}</div><h2>CI/CD Pipeline Simulator</h2>
      <p>A production-grade pipeline for a containerized microservice deploying to ${CLc.cluster}. Press <b>Run pipeline</b> and watch every stage execute with realistic logs. Inject a failure to see how quality gates and automatic rollback protect production. Click any stage to learn what it does and which tools fit each cloud.</p></div></div>
      <div class="card">
        <div class="row">
          <span class="muted small">Tooling:</span>
          <div class="chips" id="engines">${Object.entries(P.ENGINES).map(([k, e]) => `<button class="chip ${k === pipeEngine ? 'active' : ''}" data-k="${k}">${esc(e.name(c))}</button>`).join('')}</div>
          <span class="spacer"></span>
          <span class="muted small">Inject failure:</span>
          <select class="input" id="fail"><option value="none">None (happy path)</option><option value="cve">Critical CVE in image</option><option value="canary">Bug caught by canary</option></select>
          <button class="btn primary" id="run">▶ Run pipeline</button>
        </div>
        <div class="pipe" id="pipe"></div>
      </div>
      <div class="grid g2 mt">
        <div><div class="row mb" style="margin-bottom:8px"><b>📟 Pipeline logs</b><span class="spacer"></span><span class="muted small" id="elapsed"></span></div><div class="terminal" id="term"><div class="l dim">Press ▶ Run pipeline to start…</div></div></div>
        <div class="card" id="stageInfo"></div>
      </div>
      <div class="card mt"><div class="row"><h3 style="margin:0">📄 <span id="cfgName"></span></h3><span class="spacer"></span><span class="muted small">Pipeline as code for ${CLOUD_NAMES[c]} - switch tooling above</span></div><pre id="cfg" style="max-height:520px"></pre></div>`;
    $('#fail', root).value = pipeFail;
    const term = $('#term', root);
    function drawPipe() {
      $('#pipe', root).innerHTML = P.STAGES.map(s => `<div class="stage ${status[s.id] || ''} ${selected === s.id ? 'sel' : ''}" data-id="${s.id}"><div class="dot">${status[s.id] === 'done' ? '✔' : status[s.id] === 'failed' ? '✖' : s.icon}</div><div class="nm">${esc(s.name)}</div><div class="tl">${esc(s.tl)}</div></div>`).join('');
      $$('.stage', root).forEach(el => el.onclick = () => { selected = el.dataset.id; drawPipe(); info(); });
    }
    function info() {
      const s = P.STAGES.find(x => x.id === selected);
      $('#stageInfo', root).innerHTML = `<div class="eyebrow">Stage</div><h3>${s.icon} ${esc(s.name)}</h3><p>${s.desc}</p>
        <dl class="kv small"><dt>AWS</dt><dd>${esc(s.tools.aws)}</dd><dt>GCP</dt><dd>${esc(s.tools.gcp)}</dd><dt>Azure</dt><dd>${esc(s.tools.azure)}</dd></dl>
        <h4>Best practices</h4><ul class="ticks small">${s.best.map(b => `<li>${esc(b)}</li>`).join('')}</ul>`;
    }
    function cfg() {
      $('#cfgName', root).textContent = P.ENGINES[pipeEngine].file(c);
      $('#cfg', root).textContent = P.config(pipeEngine, c);
    }
    function log(cls, text) { const d = document.createElement('div'); d.className = 'l ' + cls; d.textContent = text; term.appendChild(d); term.scrollTop = term.scrollHeight; }
    async function run() {
      if (running) return; running = true; cancelled = false;
      const btn = $('#run', root); btn.disabled = true; btn.textContent = '⏳ Running…';
      for (const k in status) delete status[k];
      term.innerHTML = ''; const t0 = Date.now();
      const tick = setInterval(() => { const e = $('#elapsed', root); if (e) e.textContent = ((Date.now() - t0) / 1000).toFixed(1) + 's (simulated ×60)'; }, 100);
      onCleanup(() => clearInterval(tick));
      log('dim', `# ${P.ENGINES[pipeEngine].name(c)} · target ${CLc.cluster} · auth: ${CLc.auth}`);
      let failed = false;
      for (const s of P.STAGES) {
        if (cancelled) break;
        selected = s.id; status[s.id] = 'running'; drawPipe(); info();
        log('cmd', `\n▶ Stage: ${s.name}`);
        if (s.gate) {
          status[s.id] = 'waiting'; drawPipe();
          log('warn', '⏸ Manual approval required - click "Approve" (auto-approves in 8s)');
          const ab = document.createElement('button'); ab.className = 'btn sm primary'; ab.textContent = '✋ Approve production deploy'; ab.style.margin = '6px 0';
          term.appendChild(ab); term.scrollTop = term.scrollHeight;
          await new Promise(r => { approveResolve = r; ab.onclick = r; setTimeout(r, 8000); });
          ab.remove(); if (cancelled) break;
        }
        const lines = s.logs(CLc, pipeFail);
        for (const [cls, txt] of lines) { if (cancelled) break; await sleep(s.dur / lines.length); log(cls, txt); }
        if (s.fail && s.fail === pipeFail) {
          status[s.id] = 'failed'; drawPipe(); failed = true;
          if (pipeFail === 'cve') { log('err', '\n✖ PIPELINE FAILED at "' + s.name + '" - production untouched.'); break; }
        } else { status[s.id] = 'done'; drawPipe(); }
      }
      if (!cancelled) {
        if (!failed) log('ok', '\n🎉 PIPELINE SUCCEEDED - commit 7f3c2ab is live in production.');
        else if (pipeFail === 'canary') log('warn', '\n↩ Canary aborted and rolled back automatically - this is the pipeline working as designed.');
      }
      clearInterval(tick); running = false; btn.disabled = false; btn.textContent = '▶ Run again';
    }
    $('#run', root).onclick = run;
    $('#fail', root).onchange = e => pipeFail = e.target.value;
    $('#engines', root).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; pipeEngine = b.dataset.k; $$('#engines .chip', root).forEach(x => x.classList.toggle('active', x === b)); cfg(); };
    drawPipe(); info(); cfg();
  };

  /* ======================= DEPLOYMENT STRATEGIES ======================= */
  let stratSel = 'canary';
  Pages.strategies = function (root) {
    const P = window.PIPELINE;
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">Progressive delivery</div><h2>Deployment Strategies</h2>
      <p>Each dot is a real request. <span style="color:var(--v1)">■ v1</span> = current version, <span style="color:var(--v2)">■ v2</span> = new release. Press play to watch how traffic and pods change during each strategy, and compare downtime, risk and cost.</p></div></div>
      <div class="chips mb" id="strats">${P.STRATEGIES.map(s => `<button class="chip ${s.id === stratSel ? 'active' : ''}" data-k="${s.id}">${s.icon} ${esc(s.name)}</button>`).join('')}</div>
      <div class="grid" style="grid-template-columns: 1.5fr 1fr">
        <div class="scene-wrap">
          <div class="scene-toolbar"><button class="btn sm primary" id="sPlay">▶ Play</button><button class="btn sm" id="sPrev">◀</button><button class="btn sm" id="sNext">▶</button><button class="btn sm" id="sReset">↺ Reset</button><span id="failWrap"></span><span class="spacer"></span><span class="small muted" id="sStep"></span></div>
          <svg id="sSvg" viewBox="0 0 900 400"></svg>
          <div class="scene-caption" id="sCap"></div>
        </div>
        <div class="card" id="sInfo"></div>
      </div>
      <div class="card mt"><h3>📊 Strategy comparison</h3><table>
        <tr><th>Strategy</th><th>Downtime</th><th>Rollback</th><th>Infra cost</th><th>Risk</th><th>${CLOUD_NAMES[S.cloud]} tooling</th></tr>
        ${P.STRATEGIES.map(s => `<tr><td>${s.icon} <b>${esc(s.name)}</b></td><td>${s.downtime}</td><td>${s.rollback}</td><td>${s.cost}</td><td>${s.risk}</td><td class="small">${esc(s.tools[S.cloud])}</td></tr>`).join('')}
      </table></div>`;

    const NS = 'http://www.w3.org/2000/svg';
    const svg = $('#sSvg', root);
    let strat, frames, fi = 0, playing = false, playT = 0, failMode = false, packets = [], raf = 0, spawnT = 0, last = performance.now();
    svg.innerHTML = `<defs><filter id="sg"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g id="sPk"></g><g id="sStatic"></g><g id="sPods"></g>`;
    const gStatic = $('#sStatic', svg), gPods = $('#sPods', svg), gPk = $('#sPk', svg);
    gStatic.innerHTML = `
      <g transform="translate(30,170)"><rect width="100" height="60" rx="12" fill="#0f1a2e" stroke="rgba(140,170,230,.35)"/><text x="50" y="27" text-anchor="middle" font-size="20">👥</text><text x="50" y="48" text-anchor="middle" fill="#e6edf7" font-size="12" font-weight="600">Users</text></g>
      <g transform="translate(220,160)"><rect width="140" height="80" rx="12" fill="#0f1a2e" stroke="var(--accent)" stroke-width="1.6"/><text x="70" y="30" text-anchor="middle" font-size="20">⚖️</text><text x="70" y="52" text-anchor="middle" fill="#e6edf7" font-size="12" font-weight="600">Router / LB</text><text id="wTxt" x="70" y="69" text-anchor="middle" fill="#8d9bb5" font-size="10.5"></text></g>
      <g transform="translate(220,262)"><rect width="140" height="8" rx="4" fill="rgba(120,150,210,.2)"/><rect id="wBar" width="0" height="8" rx="4" fill="var(--v2)"/></g>
      <text id="err503" x="290" y="140" text-anchor="middle" fill="#ff5c7a" font-size="14" font-weight="800" opacity="0">503 Service Unavailable</text>`;
    function podPos(i, n, envs) {
      if (envs) { const col = i < 4 ? 0 : 1, row = i % 4; return { x: 520 + col * 190, y: 60 + row * 80 }; }
      const h = 62, total = n * h; return { x: 600, y: 200 - total / 2 + i * h + 10 };
    }
    function drawFrame() {
      const f = frames[fi];
      gPods.innerHTML = '';
      if (strat.envs) {
        gPods.innerHTML += `<rect x="505" y="28" width="170" height="345" rx="14" fill="rgba(79,140,255,.06)" stroke="rgba(79,140,255,.5)" stroke-dasharray="6 5"/><text x="518" y="47" fill="#9fc2ff" font-size="11" font-weight="800">BLUE ENV</text>
          <rect x="695" y="28" width="170" height="345" rx="14" fill="rgba(46,229,157,.05)" stroke="rgba(46,229,157,.5)" stroke-dasharray="6 5"/><text x="708" y="47" fill="#7ff0c2" font-size="11" font-weight="800">GREEN ENV</text>`;
      }
      f.pods.forEach((p, i) => {
        const pos = podPos(i, f.pods.length, strat.envs);
        if (!p) { gPods.innerHTML += `<rect x="${pos.x}" y="${pos.y}" width="140" height="44" rx="10" fill="none" stroke="rgba(140,170,230,.2)" stroke-dasharray="4 4"/>`; return; }
        const v = p[0], st = p[1] || '';
        const col = v === '1' ? '#4f8cff' : '#2ee59d';
        const op = st === 't' ? .35 : st === 's' ? .55 : 1;
        const label = st === 's' ? 'starting…' : st === 't' ? 'terminating' : 'Ready';
        gPods.innerHTML += `<g opacity="${op}"><rect x="${pos.x}" y="${pos.y}" width="140" height="44" rx="10" fill="${col}22" stroke="${st === 't' ? '#ff5c7a' : col}" stroke-width="1.6" ${st === 's' ? 'stroke-dasharray="5 4"' : ''}>${st === 's' ? '<animate attributeName="opacity" values="1;.4;1" dur="1s" repeatCount="indefinite"/>' : ''}</rect>
          <text x="${pos.x + 14}" y="${pos.y + 27}" fill="${col}" font-size="15" font-weight="800">v${v}</text><text x="${pos.x + 46}" y="${pos.y + 27}" fill="#b7c7e0" font-size="11">pod · ${label}</text></g>`;
      });
      const w2 = f.mirror ? 0 : f.w2;
      $('#wTxt', svg).textContent = f.mirror ? 'v1 100% · mirror → v2' : `v1 ${100 - w2}% · v2 ${w2}%`;
      $('#wBar', svg).setAttribute('width', 140 * w2 / 100);
      $('#sCap', root).innerHTML = `<span class="stepno" ${f.bad ? 'style="background:var(--bad);color:#fff"' : ''}>${fi + 1}/${frames.length}</span><span>${f.t}</span>`;
      $('#sStep', root).textContent = strat.name;
    }
    function readyPods(v) { const f = frames[fi]; return f.pods.map((p, i) => ({ p, i })).filter(x => x.p && x.p[0] === v && !x.p[1]); }
    function spawn() {
      const f = frames[fi];
      let v = Math.random() * 100 < f.w2 ? '2' : '1';
      const seg = f.seg && v === '2';
      const send = (ver, ghost) => {
        const rp = readyPods(ver);
        const pts = [{ x: 130, y: 200 }, { x: 290, y: 200 }];
        let fail = false, pod = null;
        if (!rp.length) fail = true; else { pod = rp[Math.floor(Math.random() * rp.length)]; const pos = podPos(pod.i, f.pods.length, strat.envs); pts.push({ x: pos.x, y: pos.y + 22 }); }
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('r', ghost ? 3.5 : 4.5); c.setAttribute('filter', 'url(#sg)');
        const bad = (f.bad && ver === '2');
        c.setAttribute('fill', ghost ? 'rgba(46,229,157,.45)' : seg ? '#cfa8ff' : ver === '1' ? '#5c9dff' : '#2ee59d');
        gPk.appendChild(c);
        packets.push({ c, pts, seg: 0, t: 0, fail, bad, ghost });
      };
      send(v, false);
      if (f.mirror) send('2', true);
    }
    function loop(now) {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      spawnT += dt; if (spawnT > .16) { spawnT = 0; spawn(); }
      packets = packets.filter(p => {
        let move = 330 * dt;
        while (move > 0 && p.seg < p.pts.length - 1) {
          const a = p.pts[p.seg], b = p.pts[p.seg + 1], len = Math.hypot(b.x - a.x, b.y - a.y), rem = (1 - p.t) * len;
          if (move >= rem) { move -= rem; p.seg++; p.t = 0; } else { p.t += move / len; move = 0; }
        }
        if (p.seg >= p.pts.length - 1) {
          if (p.fail) { const e = $('#err503', svg); e.setAttribute('opacity', 1); clearTimeout(e._t); e._t = setTimeout(() => e.setAttribute('opacity', 0), 400); }
          if (p.bad) { p.c.setAttribute('fill', '#ff5c7a'); p.c.setAttribute('r', 7); setTimeout(() => p.c.remove(), 200); return false; }
          p.c.remove(); return false;
        }
        const a = p.pts[p.seg], b = p.pts[p.seg + 1];
        p.c.setAttribute('cx', a.x + (b.x - a.x) * p.t); p.c.setAttribute('cy', a.y + (b.y - a.y) * p.t);
        return true;
      });
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    onCleanup(() => { cancelAnimationFrame(raf); clearInterval(playT); });

    function setPlaying(on) {
      playing = on; clearInterval(playT);
      $('#sPlay', root).textContent = on ? '⏸ Pause' : '▶ Play';
      if (on) playT = setInterval(() => { if (fi < frames.length - 1) { fi++; drawFrame(); } else setPlaying(false); }, 2800);
    }
    function load(id) {
      stratSel = id; strat = P.STRATEGIES.find(s => s.id === id);
      frames = failMode && strat.failFrames ? strat.failFrames : strat.frames; fi = 0;
      gPk.innerHTML = ''; packets = [];
      $('#failWrap', root).innerHTML = strat.canFail ? `<button class="btn sm danger ${failMode ? 'on' : ''}" id="sFail">🐞 Inject bug in v2</button>` : '';
      const fb = $('#sFail', root); if (fb) fb.onclick = () => { failMode = !failMode; load(stratSel); setPlaying(true); };
      $('#sInfo', root).innerHTML = `<div class="eyebrow">Strategy</div><h3>${strat.icon} ${esc(strat.name)}</h3><p>${strat.summary}</p>
        <dl class="kv small"><dt>Downtime</dt><dd>${strat.downtime}</dd><dt>Rollback</dt><dd>${strat.rollback}</dd><dt>Infra cost</dt><dd>${strat.cost}</dd><dt>Risk</dt><dd>${strat.risk}</dd></dl>
        <h4>Tools by cloud</h4><dl class="kv small"><dt>AWS</dt><dd>${esc(strat.tools.aws)}</dd><dt>GCP</dt><dd>${esc(strat.tools.gcp)}</dd><dt>Azure</dt><dd>${esc(strat.tools.azure)}</dd></dl>`;
      drawFrame();
    }
    $('#strats', root).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; $$('#strats .chip', root).forEach(x => x.classList.toggle('active', x === b)); failMode = false; setPlaying(false); load(b.dataset.k); };
    $('#sPlay', root).onclick = () => { if (!playing && fi >= frames.length - 1) { fi = 0; drawFrame(); } setPlaying(!playing); };
    $('#sNext', root).onclick = () => { setPlaying(false); if (fi < frames.length - 1) { fi++; drawFrame(); } };
    $('#sPrev', root).onclick = () => { setPlaying(false); if (fi > 0) { fi--; drawFrame(); } };
    $('#sReset', root).onclick = () => { setPlaying(false); fi = 0; drawFrame(); };
    load(stratSel);
  };

  /* ======================= IaC ======================= */
  let iacTab = 'tf';
  Pages.iac = function (root) {
    const I = window.LABS.IAC, c = S.cloud;
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${CLOUD_NAMES[c]} · Terraform</div><h2>Infrastructure as Code</h2>
      <p>The full Terraform delivery workflow as used in large companies: PR → static checks → plan → review & policy → apply → state. Step through it, then study production-style code for ${CLOUD_NAMES[c]}.</p></div></div>
      <div id="iacScene"></div>
      <div class="grid g4 mt">
        <div class="card"><h4 style="margin-top:0">🗄️ State</h4><p class="small muted">Maps config → real resource IDs. Remote, encrypted, versioned, locked. Never edit by hand; use <code>state mv/rm</code>, <code>import</code> & <code>moved</code> blocks.</p></div>
        <div class="card"><h4 style="margin-top:0">🔒 Locking</h4><p class="small muted">${{ aws: 'S3 backend with <code>use_lockfile = true</code> (TF ≥ 1.10) or a DynamoDB table.', gcp: 'GCS backend locks natively using object generation preconditions.', azure: 'azurerm backend takes a blob lease on the state file.' }[c]} Stuck lock → <code>terraform force-unlock ID</code> (only when sure no apply runs).</p></div>
        <div class="card"><h4 style="margin-top:0">🧭 Drift</h4><p class="small muted">Scheduled <code>plan -detailed-exitcode</code>; exit 2 = drift. Fix by re-applying or codifying. Prevent with read-only console access & SCP/Org policies.</p></div>
        <div class="card"><h4 style="margin-top:0">🧱 Modules & envs</h4><p class="small muted">Versioned modules + one root module/state per env & component (small blast radius). Workspaces suit identical envs only.</p></div>
      </div>
      <div class="card mt"><div class="tabs" id="iacTabs"></div><div id="iacBody"></div></div>`;
    mountScene($('#iacScene', root), I.scene, { hint: '▶ Press Auto-play (or Next) to follow a change from PR to cloud resources. Click components for details.' });
    function body(k) {
      iacTab = k; const b = $('#iacBody', root);
      if (k === 'tf') b.innerHTML = `<p class="muted small">Production-style Terraform for ${CLOUD_NAMES[c]} (switch cloud in the sidebar).</p><pre style="max-height:560px">${esc(I.code[c])}</pre>`;
      if (k === 'layout') b.innerHTML = `<pre>${esc(I.layout)}</pre>`;
      if (k === 'ansible') b.innerHTML = `<pre>${esc(I.ansible)}</pre>`;
      if (k === 'cmds') b.innerHTML = `<table>
        <tr><th>Command</th><th>When / why</th></tr>
        <tr><td><code>terraform init -upgrade</code></td><td>Download providers/modules, configure backend; -upgrade to newer allowed versions (lock file .terraform.lock.hcl).</td></tr>
        <tr><td><code>terraform plan -out=tfplan</code></td><td>Preview and save the exact plan for apply.</td></tr>
        <tr><td><code>terraform apply tfplan</code></td><td>Apply the reviewed plan only.</td></tr>
        <tr><td><code>terraform plan -refresh-only</code></td><td>See drift without proposing config changes.</td></tr>
        <tr><td><code>terraform import</code> / <code>import {}</code> block</td><td>Adopt existing resources (TF ≥ 1.5 can generate config: <code>plan -generate-config-out</code>).</td></tr>
        <tr><td><code>moved { from = ... to = ... }</code></td><td>Refactor/rename resources without destroy/recreate.</td></tr>
        <tr><td><code>terraform state mv / rm / list / show</code></td><td>State surgery: split states, stop managing a resource.</td></tr>
        <tr><td><code>terraform apply -replace=ADDR</code></td><td>Force recreation (replaces deprecated taint).</td></tr>
        <tr><td><code>terraform force-unlock LOCK_ID</code></td><td>Remove a stale lock after a crashed run.</td></tr>
        <tr><td><code>terraform fmt -check -recursive && terraform validate</code></td><td>CI static checks.</td></tr></table>`;
    }
    tabs(root, '#iacTabs', [['tf', '🌐 Terraform (' + CLOUD_NAMES[c] + ')'], ['layout', '📁 Repo layout'], ['ansible', '🅰️ Ansible'], ['cmds', '⌨️ Command cheatsheet']], body, iacTab);
    body(iacTab);
  };

  /* ======================= MESSAGING ======================= */
  let msgTab = 'queue';
  Pages.messaging = function (root) {
    const M = window.LABS.MSG;
    root.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${CLOUD_NAMES[S.cloud]}</div><h2>Messaging & Event-Driven Architecture</h2>
      <p>Queues, pub/sub and streams solve different problems. Break consumers, inject poison messages and watch backlogs, DLQs and rebalancing in action.</p></div></div>
      <div class="tabs" id="msgTabs"></div>
      <p id="msgIntro" class="muted"></p>
      <div id="msgScene"></div>
      <div class="grid g2 mt">
        <div class="card"><h3>☁️ Which service for which job?</h3>${M.compare}</div>
        <div class="card"><h3>🧠 Patterns interviewers expect</h3>
          <ul class="ticks small">
            <li><b>Idempotent consumers:</b> at-least-once delivery means duplicates - dedupe on message ID / use upserts.</li>
            <li><b>Dead-letter queues:</b> park poison messages after N attempts; alert on DLQ depth; redrive after fix.</li>
            <li><b>Visibility timeout / ack deadline</b> &gt; processing time, or extend it - otherwise duplicates.</li>
            <li><b>Transactional outbox:</b> write the event to an outbox table in the same DB transaction, relay publishes it - avoids dual-write inconsistency.</li>
            <li><b>Saga pattern:</b> distributed transactions via a sequence of local transactions + compensating actions (choreography or orchestration with Step Functions / Workflows / Durable Functions).</li>
            <li><b>Backpressure & autoscaling</b> on queue depth/age (KEDA).</li>
            <li><b>Ordering</b> costs throughput: FIFO groups / ordering keys / partitions.</li>
            <li><b>Claim-check:</b> large payloads in object storage, pointer in the message.</li>
          </ul></div>
      </div>`;
    function show(k) {
      msgTab = k; const lab = M[k];
      $('#msgIntro', root).innerHTML = lab.intro;
      let depth = 0, drainT = 0;
      const consumersOf = { queue: ['c1', 'c2', 'c3'], pubsub: ['c1', 'c2', 'c3'], stream: [] }[k];
      const inst = mountScene($('#msgScene', root), lab.scene, {
        actions: lab.actions,
        onArrive: (id, opt) => {
          const endId = opt && opt.end;
          if (endId && id !== endId && (id === 'queue' || /^s\d$/.test(id))) { depth++; inst.setBadge(id, depth); }
        },
        onAction: (a, on) => { if (!on && depth > 0) { clearInterval(drainT); const target = k === 'queue' ? 'queue' : 's2'; drainT = setInterval(() => { depth = Math.max(0, depth - 1); inst.setBadge(target, depth || null); if (!depth) clearInterval(drainT); }, 120); } },
        onReset: () => { depth = 0; clearInterval(drainT); }
      });
      void consumersOf;
      onCleanup(() => clearInterval(drainT));
    }
    tabs(root, '#msgTabs', Object.entries(M).filter(([k]) => k !== 'compare').map(([k, v]) => [k, v.icon + ' ' + v.name]), show, msgTab);
    show(msgTab);
  };
})();
