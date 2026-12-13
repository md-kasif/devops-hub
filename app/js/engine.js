/* ============================================================
   Scene engine: animated, clickable SVG architecture diagrams
   - nodes / groups / edges with cloud-aware labels
   - continuous "live traffic" flows (packets moving along paths)
   - failure simulation (down nodes/groups, auto re-routing)
   - narrated step-through mode
   ============================================================ */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function L(v, cloud) {
    if (v == null) return '';
    if (typeof v === 'object') return v[cloud] != null ? v[cloud] : (v.all != null ? v.all : '');
    return String(v);
  }

  const GROUP_STYLE = {
    region:  { stroke: 'rgba(140,170,230,.40)', fill: 'rgba(80,110,170,.035)', dash: '9 6', color: '#8d9bb5' },
    vpc:     { stroke: 'var(--accent)', fill: 'rgba(120,150,210,.03)', dash: '', color: 'var(--accent-2)' },
    az:      { stroke: 'rgba(92,200,255,.45)', fill: 'rgba(92,200,255,.03)', dash: '6 5', color: '#7fd3ff' },
    public:  { stroke: 'rgba(46,229,157,.40)', fill: 'rgba(46,229,157,.06)', dash: '', color: '#7ff0c2' },
    private: { stroke: 'rgba(79,140,255,.40)', fill: 'rgba(79,140,255,.07)', dash: '', color: '#9fc2ff' },
    data:    { stroke: 'rgba(180,120,255,.45)', fill: 'rgba(180,120,255,.07)', dash: '', color: '#cfa8ff' },
    cluster: { stroke: 'var(--accent)', fill: 'rgba(255,255,255,.02)', dash: '', color: 'var(--accent-2)' },
    plane:   { stroke: 'rgba(255,181,71,.5)', fill: 'rgba(255,181,71,.06)', dash: '', color: '#ffcd80' },
    node:    { stroke: 'rgba(140,170,230,.4)', fill: 'rgba(140,170,230,.05)', dash: '', color: '#b7c7e0' },
    ext:     { stroke: 'rgba(140,170,230,.25)', fill: 'rgba(0,0,0,0)', dash: '3 5', color: '#8d9bb5' },
    danger:  { stroke: 'rgba(255,92,122,.5)', fill: 'rgba(255,92,122,.06)', dash: '5 5', color: '#ff9aae' }
  };

  function create(container, def, opts) {
    opts = opts || {};
    let cloud = opts.cloud || 'aws';
    const W = def.w || 1000, H = def.h || 560;
    const state = {
      down: new Set(), hidden: new Set(), shown: new Set(), flags: new Set(),
      rate: 1, badges: {}, hl: new Set(), selected: null, playing: opts.autoplay !== false
    };
    (def.nodes || []).forEach(n => { if (n.hidden) state.hidden.add(n.id); });

    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid meet' });
    container.innerHTML = '';
    container.appendChild(svg);
    const defs = el('defs', {}, svg);
    defs.innerHTML = `
      <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <filter id="pglow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="rgba(140,170,230,.45)"/></marker>`;
    const gGroups = el('g', {}, svg), gEdges = el('g', {}, svg), gPackets = el('g', {}, svg), gNodes = el('g', {}, svg);

    const nodeMap = {}; let nodeEls = {}; let edgeEls = [];

    function nodeSize(n) {
      const label = L(n.label, cloud), sub = L(n.sub, cloud);
      const len = Math.max(label.length * 7.1, sub.length * 5.9);
      return { w: n.w || Math.max(n.small ? 70 : 104, Math.min(210, len + (n.icon ? 48 : 26))), h: n.h || (n.small ? 40 : (sub ? 52 : 44)) };
    }
    function isDown(id) {
      if (state.down.has(id)) return true;
      const n = nodeMap[id]; if (!n) return false;
      return !!(n.group && [].concat(n.group).some(g => state.down.has(g)));
    }
    function isHidden(id) { return state.hidden.has(id) && !state.shown.has(id); }
    function healthy(id) { return nodeMap[id] && !isDown(id) && !isHidden(id); }

    function render() {
      gGroups.innerHTML = ''; gEdges.innerHTML = ''; gNodes.innerHTML = ''; nodeEls = {};
      // groups
      (def.groups || []).forEach(g => {
        const st = GROUP_STYLE[g.kind] || GROUP_STYLE.region;
        const gg = el('g', { class: 'sg-group' }, gGroups);
        const r = el('rect', { x: g.x, y: g.y, width: g.w, height: g.h, rx: 14 }, gg);
        const down = state.down.has(g.id);
        r.style.stroke = down ? 'var(--bad)' : st.stroke; r.style.fill = down ? 'rgba(255,92,122,.08)' : st.fill;
        r.style.strokeWidth = '1.4'; if (st.dash || down) r.style.strokeDasharray = down ? '4 4' : st.dash;
        const t = el('text', { x: g.x + 12, y: g.labelBottom ? g.y + g.h - 9 : g.y + 18 }, gg);
        t.textContent = L(g.label, cloud) + (down ? '  ✖ OUTAGE' : '');
        t.style.fill = down ? 'var(--bad)' : st.color;
      });
      // nodes positions
      (def.nodes || []).forEach(n => { nodeMap[n.id] = n; n._s = nodeSize(n); });
      // edges
      edgeEls = [];
      (def.edges || []).forEach(e => {
        const [a, b, o] = e; const A = nodeMap[a], B = nodeMap[b]; if (!A || !B) return;
        const p1 = clip(A, B), p2 = clip(B, A);
        const line = el('line', { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: 'sg-edge' + (o && o.dashed ? ' dashed' : ''), 'marker-end': o && o.noArrow ? '' : 'url(#arr)' }, gEdges);
        let lab = null;
        if (o && o.label) {
          lab = el('text', { x: (p1.x + p2.x) / 2 + (o.lx || 0), y: (p1.y + p2.y) / 2 - 5 + (o.ly || 0), 'text-anchor': 'middle', class: 'sg-edge-label' }, gEdges);
          lab.textContent = L(o.label, cloud);
        }
        edgeEls.push({ a, b, line, lab });
      });
      // nodes
      (def.nodes || []).forEach(n => {
        const { w, h } = n._s;
        const g = el('g', { class: 'sg-node', transform: `translate(${n.x - w / 2},${n.y - h / 2})` }, gNodes);
        el('rect', { class: 'box', width: w, height: h, rx: 10 }, g);
        if (n.color) { const bar = el('rect', { width: 4, height: h - 16, x: 0, y: 8, rx: 2 }, g); bar.style.fill = n.color; }
        const sub = L(n.sub, cloud);
        const tx = n.icon ? 38 : w / 2, anchor = n.icon ? 'start' : 'middle';
        if (n.icon) { const ic = el('text', { class: 'ico', x: 11, y: h / 2 + 6 }, g); ic.textContent = n.icon; }
        const t = el('text', { class: 'lbl', x: tx, y: sub ? h / 2 - 3 : h / 2 + 4.5, 'text-anchor': anchor }, g);
        t.textContent = L(n.label, cloud);
        if (sub) { const s = el('text', { class: 'sub', x: tx, y: h / 2 + 12, 'text-anchor': anchor }, g); s.textContent = sub; }
        const x = el('g', { class: 'xmark' }, g);
        el('circle', { cx: w - 2, cy: 2, r: 9, fill: '#ff5c7a' }, x);
        const xt = el('text', { x: w - 2, y: 6, 'text-anchor': 'middle', fill: '#fff', 'font-size': 11, 'font-weight': 800 }, x); xt.textContent = '✕';
        const bg = el('g', { class: 'badge' }, g);
        g.addEventListener('click', ev => { ev.stopPropagation(); select(n.id); opts.onNodeClick && opts.onNodeClick(n, cloud); });
        nodeEls[n.id] = { g, badge: bg, w, h };
      });
      refresh();
    }

    function clip(A, B) {
      const dx = B.x - A.x, dy = B.y - A.y; const w = A._s.w / 2 + 3, h = A._s.h / 2 + 3;
      if (dx === 0 && dy === 0) return { x: A.x, y: A.y };
      const s = Math.min(dx !== 0 ? w / Math.abs(dx) : Infinity, dy !== 0 ? h / Math.abs(dy) : Infinity);
      return { x: A.x + dx * s, y: A.y + dy * s };
    }

    function refresh() {
      for (const id in nodeEls) {
        const ne = nodeEls[id];
        ne.g.classList.toggle('down', isDown(id));
        ne.g.classList.toggle('hidden', isHidden(id));
        ne.g.classList.toggle('hl', state.hl.has(id) || state.selected === id);
        ne.badge.innerHTML = '';
        const b = state.badges[id];
        if (b != null && b !== '') {
          const r = el('rect', { x: ne.w - 22, y: -10, width: Math.max(26, String(b).length * 7 + 12), height: 18, rx: 9, fill: '#ff5c7a' }, ne.badge);
          const t = el('text', { x: ne.w - 22 + Math.max(26, String(b).length * 7 + 12) / 2, y: 3, 'text-anchor': 'middle', fill: '#fff', 'font-size': 11, 'font-weight': 800 }, ne.badge);
          t.textContent = b; void r;
        }
      }
      edgeEls.forEach(e => {
        const hid = isHidden(e.a) || isHidden(e.b);
        const dead = isDown(e.a) || isDown(e.b);
        e.line.style.display = hid ? 'none' : '';
        if (e.lab) e.lab.style.display = hid ? 'none' : '';
        e.line.classList.toggle('dead', dead);
        e.line.classList.toggle('active', !dead && state.hl.has(e.a) && state.hl.has(e.b) && activePairs.has(e.a + '>' + e.b));
      });
    }
    let activePairs = new Set();

    function select(id) { state.selected = id; refresh(); }

    // ---------------- packets ----------------
    let packets = [];
    const flowTimers = (def.flows || []).map((f, i) => -Math.random() * (f.every || 1400) - i * 180);
    function pickPath(f) {
      if (f.if && !state.flags.has(f.if)) return null;
      if (f.unless && state.flags.has(f.unless)) return null;
      const paths = f.paths || [f.path];
      for (const p of paths) if (p.every(healthy)) return p;
      if (f.partial) { // travel until first unhealthy node (e.g. message piling up in a queue)
        const p = paths[0]; const out = [];
        for (const id of p) { if (!healthy(id)) break; out.push(id); }
        return out.length > 1 ? out : null;
      }
      return null;
    }
    function spawn(path, color, speed, opt) {
      const pts = path.map(id => ({ x: nodeMap[id].x, y: nodeMap[id].y, id }));
      const r = (opt && opt.big) ? 7 : 4.6;
      const c = el('circle', { r, class: 'sg-packet', cx: pts[0].x, cy: pts[0].y, filter: 'url(#pglow)' }, gPackets);
      c.style.fill = color === 'accent' ? 'var(--accent)' : (color || '#5cc8ff');
      packets.push({ pts, seg: 0, t: 0, el: c, speed: speed || 190, opt: opt || {} });
    }
    function pulse(id) {
      const ne = nodeEls[id]; if (!ne) return;
      ne.g.classList.remove('pulse'); void ne.g.getBBox; ne.g.classList.add('pulse');
      setTimeout(() => ne.g.classList.remove('pulse'), 500);
    }

    let last = performance.now(), raf = 0, alive = true;
    function tick(now) {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (state.playing) {
        (def.flows || []).forEach((f, i) => {
          flowTimers[i] += dt * 1000 * state.rate * (f.rateFlag && state.flags.has(f.rateFlag) ? (f.rateMul || 3) : 1);
          const every = f.every || 1400;
          if (flowTimers[i] >= every) {
            flowTimers[i] = 0;
            const p = pickPath(f);
            if (p) spawn(p, f.color, f.speed, { flow: i, end: (f.paths || [f.path])[0].slice(-1)[0] });
          }
        });
      }
      packets = packets.filter(p => {
        if (!state.playing && !p.opt.step) return true;
        let move = p.speed * dt;
        while (move > 0 && p.seg < p.pts.length - 1) {
          const a = p.pts[p.seg], b = p.pts[p.seg + 1];
          const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const remain = (1 - p.t) * len;
          if (move >= remain) {
            move -= remain; p.seg++; p.t = 0; pulse(b.id);
            if (!p.opt.step && p.seg < p.pts.length - 1 && !healthy(p.pts[p.seg].id)) { p.seg = p.pts.length - 1; }
          } else { p.t += move / len; move = 0; }
        }
        if (p.seg >= p.pts.length - 1) {
          p.el.remove();
          if (opts.onArrive) opts.onArrive(p.pts[p.pts.length - 1].id, p.opt);
          if (p.opt.done) p.opt.done();
          return false;
        }
        const a = p.pts[p.seg], b = p.pts[p.seg + 1];
        p.el.setAttribute('cx', a.x + (b.x - a.x) * p.t);
        p.el.setAttribute('cy', a.y + (b.y - a.y) * p.t);
        return true;
      });
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);

    // ---------------- step mode ----------------
    const steps = def.steps || [];
    let stepIdx = -1, stepAuto = false, stepTimer = 0;
    function goStep(i) {
      clearTimeout(stepTimer);
      if (!steps.length) return;
      stepIdx = Math.max(0, Math.min(steps.length - 1, i));
      const s = steps[stepIdx];
      if (s.apply) s.apply.forEach(a => applyAction(a, true));
      state.hl = new Set([...(s.path || []), ...(s.hl || [])]);
      activePairs = new Set();
      (s.path || []).forEach((id, k, arr) => { if (k) { activePairs.add(arr[k - 1] + '>' + id); activePairs.add(id + '>' + arr[k - 1]); } });
      refresh();
      opts.onStep && opts.onStep(stepIdx, s, steps.length, cloud);
      const after = () => { if (stepAuto) stepTimer = setTimeout(() => { if (stepIdx < steps.length - 1) goStep(stepIdx + 1); else { stepAuto = false; opts.onStepEnd && opts.onStepEnd(); } }, s.hold || 1900); };
      if (s.path && s.path.length > 1) spawn(s.path.filter(id => nodeMap[id]), 'accent', 230, { step: true, big: true, done: after });
      else after();
    }

    // ---------------- actions (chaos / scale) ----------------
    function applyAction(a, on) {
      (a.down || []).forEach(id => on ? state.down.add(id) : state.down.delete(id));
      const appear = [];
      (a.show || []).forEach(id => { if (on && !state.shown.has(id)) appear.push(id); on ? state.shown.add(id) : state.shown.delete(id); });
      (a.hide || []).forEach(id => on ? state.hidden.add(id) : state.hidden.delete(id));
      (a.flags || []).forEach(f => on ? state.flags.add(f) : state.flags.delete(f));
      if (a.rate) state.rate = on ? a.rate : 1;
      render();
      appear.forEach(id => nodeEls[id] && nodeEls[id].g.classList.add('appear'));
    }

    render();
    svg.addEventListener('click', () => { state.selected = null; refresh(); opts.onBackground && opts.onBackground(); });

    return {
      svg,
      setCloud(c) { cloud = c; render(); },
      play() { state.playing = true; },
      pause() { state.playing = false; },
      toggle() { state.playing = !state.playing; return state.playing; },
      isPlaying() { return state.playing; },
      apply: applyAction,
      reset() { state.down.clear(); state.shown.clear(); state.flags.clear(); state.hidden = new Set((def.nodes || []).filter(n => n.hidden).map(n => n.id)); state.rate = 1; state.badges = {}; state.hl.clear(); render(); },
      setBadge(id, v) { state.badges[id] = v; refresh(); },
      highlight(ids) { state.hl = new Set(ids || []); activePairs = new Set(); refresh(); },
      select,
      steps: {
        count: () => steps.length,
        index: () => stepIdx,
        go: goStep,
        next() { goStep(stepIdx + 1); },
        prev() { goStep(stepIdx - 1); },
        play() { stepAuto = true; goStep(stepIdx >= steps.length - 1 ? 0 : stepIdx + 1); },
        stop() { stepAuto = false; clearTimeout(stepTimer); },
        clear() { stepAuto = false; clearTimeout(stepTimer); stepIdx = -1; state.hl.clear(); activePairs = new Set(); refresh(); }
      },
      destroy() { alive = false; cancelAnimationFrame(raf); clearTimeout(stepTimer); }
    };
  }

  // ---------------- Question flow diagrams ----------------
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function flowSVG(diagram) {
    const cols = (diagram.flow || []).map(c => Array.isArray(c) ? c : [c]);
    if (!cols.length) return '';
    // wrap long labels onto two lines so 6-step flows stay readable
    const wrap = s => {
      s = String(s); if (s.length <= 14) return [s];
      const mid = s.length / 2; let best = -1;
      for (let i = 0; i < s.length; i++) if (s[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
      return best < 0 ? [s] : [s.slice(0, best), s.slice(best + 1)];
    };
    const maxLen = Math.max(...cols.flat().map(s => Math.max(...wrap(s).map(l => l.length))));
    const bw = Math.max(96, Math.min(150, maxLen * 7.4 + 22)), bh = 46, gap = 38, vgap = 10;
    const maxRows = Math.max(...cols.map(c => c.length));
    const H = maxRows * bh + (maxRows - 1) * vgap + 24;
    const W = cols.length * bw + (cols.length - 1) * gap + 20;
    let boxes = [], out = '';
    cols.forEach((col, ci) => {
      const colH = col.length * bh + (col.length - 1) * vgap;
      const y0 = (H - colH) / 2; const x = 10 + ci * (bw + gap);
      boxes.push(col.map((label, ri) => ({ x, y: y0 + ri * (bh + vgap), label })));
    });
    let id = 0; const uid = 'f' + Math.random().toString(36).slice(2, 8);
    for (let ci = 0; ci < boxes.length - 1; ci++) {
      boxes[ci].forEach(a => boxes[ci + 1].forEach(b => {
        const x1 = a.x + bw, y1 = a.y + bh / 2, x2 = b.x - 4, y2 = b.y + bh / 2, mx = (x1 + x2) / 2;
        const d = `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
        const pid = uid + (id++);
        out += `<path id="${pid}" class="flow-edge" d="${d}" marker-end="url(#${uid}a)"/>`;
        out += `<circle r="3.6" class="flow-dot"><animateMotion dur="${1.6 + ci * 0.05}s" repeatCount="indefinite" begin="${(ci * 0.35).toFixed(2)}s"><mpath href="#${pid}"/></animateMotion></circle>`;
      }));
    }
    boxes.flat().forEach((b, i) => {
      out += `<g><rect class="flow-box" x="${b.x}" y="${b.y}" width="${bw}" height="${bh}" rx="9"/>`
        + (lines => lines.map((l, k) => `<text class="flow-text" x="${b.x + bw / 2}" y="${b.y + bh / 2 + 4.5 + (k - (lines.length - 1) / 2) * 15}" text-anchor="middle">${esc(l)}</text>`).join(''))(wrap(b.label)) + `</g>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="max-width:100%;height:auto"><defs><marker id="${uid}a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="var(--accent)"/></marker></defs>${out}</svg>`;
  }

  window.Scene = { create, label: L };
  window.flowSVG = flowSVG;
})();
