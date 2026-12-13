/* Core question bank: fundamentals, linux, git, networking, security */
window.QB = window.QB || [];
window.QB.push(

  /* ===================== FUNDAMENTALS ===================== */
  {
    id: 'fundamentals-001',
    cat: 'fundamentals',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What is DevOps, really? How would you explain it beyond "Dev and Ops working together"?',
    a: `<p>DevOps is a <b>socio-technical operating model</b> that optimises the whole value stream from idea to running software, so that an organisation can ship small changes <b>fast and safely</b> and learn from production. It is culture + practices + tooling, in that order.</p>
<h4>CALMS framework</h4>
<ul>
<li><b>Culture</b> - shared ownership ("you build it, you run it"), blameless learning, psychological safety.</li>
<li><b>Automation</b> - CI/CD, IaC, automated tests, self-service platforms; remove manual hand-offs.</li>
<li><b>Lean</b> - small batches, limit WIP, eliminate waste (waiting, rework, hand-offs).</li>
<li><b>Measurement</b> - DORA metrics, SLOs, value stream flow metrics.</li>
<li><b>Sharing</b> - shared dashboards, runbooks, postmortems, inner source.</li>
</ul>
<h4>The Three Ways (Phoenix Project / DevOps Handbook)</h4>
<ol>
<li><b>Flow</b> - make work move left-to-right quickly (small batches, CI, trunk-based dev).</li>
<li><b>Feedback</b> - fast right-to-left feedback (monitoring, alerts, tests, peer review).</li>
<li><b>Continual learning and experimentation</b> - blameless postmortems, game days, chaos engineering.</li>
</ol>
<p>What to say: "DevOps is not a team or a job title; if a 'DevOps team' becomes a new silo between Dev and Ops, you have just renamed the wall."</p>`,
    tips: ['Name CALMS or the Three Ways explicitly', 'Say DevOps is not a team or a toolset - show you understand the anti-pattern'],
    followups: ['What is the difference between DevOps and SRE?', 'How do you measure whether a DevOps transformation is working?'],
    tags: ['culture', 'calms', 'three-ways']
  },
  {
    id: 'fundamentals-002',
    cat: 'fundamentals',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Explain the DORA metrics. What are the benchmarks and how would you actually measure them?',
    a: `<p>DORA (DevOps Research and Assessment, Accelerate book) identified metrics that predict both software delivery performance and organisational performance. Two measure <b>throughput</b>, two measure <b>stability</b> - and the key finding is that elite teams are better at <i>both</i>; speed and stability are not a trade-off.</p>
<table>
<tr><th>Metric</th><th>Definition</th><th>Elite</th><th>Low</th></tr>
<tr><td>Deployment frequency</td><td>How often you deploy to prod</td><td>On demand, multiple/day</td><td>&lt; once per month</td></tr>
<tr><td>Lead time for changes</td><td>Commit to running in prod</td><td>&lt; 1 day (often &lt; 1 hour)</td><td>&gt; 1 month</td></tr>
<tr><td>Change failure rate</td><td>% of deploys causing degradation/rollback/hotfix</td><td>~0-15%</td><td>&gt; 30-45%</td></tr>
<tr><td>Failed deployment recovery time (formerly MTTR)</td><td>Time to restore after a failed change</td><td>&lt; 1 hour</td><td>&gt; 1 week</td></tr>
</table>
<p>Recent reports add <b>reliability</b> (meeting SLO targets) and more recently <b>rework rate</b> as a fifth signal.</p>
<h4>How to measure (automatically, not via surveys)</h4>
<ul>
<li><b>Deploy frequency</b>: count successful prod deployment events from the CD tool (Argo CD sync, pipeline "deploy-prod" job, GitLab environments API).</li>
<li><b>Lead time</b>: for each deploy, take commits included (git log prev_sha..new_sha) and compute deploy_time - commit_time; report the <b>median</b>, not the mean.</li>
<li><b>Change failure rate</b>: link incidents/rollbacks/hotfix deploys to the deployment that caused them (incident tool tag, revert commits, rollback events) / total deploys.</li>
<li><b>Recovery time</b>: incident opened to resolved, for change-caused incidents.</li>
</ul>
<p>Tools: GitLab Value Stream / DORA API, Four Keys (Google open source, BigQuery), Sleuth, LinearB, Backstage plugins.</p>`,
    tips: ['State that elite performers improve speed AND stability together', 'Use medians and trends per team, never compare teams as a league table'],
    followups: ['How would you stop teams gaming these metrics?', 'Which metric would you improve first in a low-performing org?'],
    tags: ['dora', 'metrics', 'accelerate']
  },
  {
    id: 'fundamentals-003',
    cat: 'fundamentals',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Agile vs DevOps - what is the difference and how do they relate?',
    a: `<p><b>Agile</b> addresses the gap between the <i>business and development</i>: iterative delivery, short feedback loops with customers, adapting to change (Scrum, Kanban). <b>DevOps</b> addresses the gap between <i>development and operations</i>: getting that iteratively-built software into production quickly, safely and repeatedly, and running it.</p>
<table>
<tr><th></th><th>Agile</th><th>DevOps</th></tr>
<tr><td>Focus</td><td>Building the right thing iteratively</td><td>Delivering and running it reliably</td></tr>
<tr><td>Feedback from</td><td>Customers / stakeholders (sprint review)</td><td>Production systems (telemetry, incidents)</td></tr>
<tr><td>Cadence unit</td><td>Sprint (1-4 weeks)</td><td>Each commit / deploy</td></tr>
<tr><td>Key practices</td><td>Backlog, standups, retros, user stories</td><td>CI/CD, IaC, monitoring, on-call, SRE</td></tr>
<tr><td>Done means</td><td>Potentially shippable increment</td><td>Running in prod and observable</td></tr>
</table>
<p>They are complementary: Agile without DevOps produces a "shippable" increment every two weeks that then waits six weeks for a release window ("water-Scrum-fall"). DevOps extends the Agile definition of done all the way to production.</p>`,
    followups: ['What is water-Scrum-fall and how do you fix it?'],
    tags: ['agile', 'culture', 'sdlc']
  },
  {
    id: 'fundamentals-004',
    cat: 'fundamentals',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Continuous Integration vs Continuous Delivery vs Continuous Deployment - what is the precise difference?',
    a: `<ul>
<li><b>Continuous Integration</b> - every developer merges to the mainline at least daily; every merge triggers an automated build + tests that complete in minutes (target &lt; 10 min). A broken main is fixed or reverted immediately. CI is a <i>practice</i>, not a Jenkins server - long-lived feature branches with CI jobs are not CI.</li>
<li><b>Continuous Delivery</b> - every change that passes the pipeline produces a <b>releasable artifact</b> that has been deployed to production-like environments; release to prod is a <b>business decision</b> (one click), not an engineering event.</li>
<li><b>Continuous Deployment</b> - no human gate: every green change goes to production automatically, typically behind progressive delivery (canary + automated analysis + feature flags).</li>
</ul>
<h4>Key principles</h4>
<ul>
<li><b>Build once, promote the same artifact</b> (immutable image digest) through environments; only config differs.</li>
<li>Separate <b>deploy</b> (code in prod) from <b>release</b> (users see it) with feature flags.</li>
<li>Continuous Deployment requires strong automated tests, observability and fast automated rollback - in regulated environments, Continuous Delivery with an automated, auditable approval is the common compromise.</li>
</ul>`,
    diagram: { title: 'CI to CD pipeline', flow: ['Commit to main', 'Build + Unit Test', ['SAST/SCA', 'Integration Test'], 'Artifact (digest)', 'Staging Deploy', 'Prod (manual vs auto)'] },
    tips: ['Stress "build once, promote everywhere"', 'Distinguish deploy from release (feature flags)'],
    followups: ['How do you handle database migrations in continuous deployment?', 'What gates would you put before prod?'],
    tags: ['ci', 'cd', 'pipeline']
  },
  {
    id: 'fundamentals-005',
    cat: 'fundamentals',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: Your org deploys a monolith once a month with a 6-hour change window and frequent rollbacks. Leadership wants daily deployments within a year. Walk me through your plan.',
    a: `<p>I would treat it as a value-stream problem, not a tooling purchase.</p>
<ol>
<li><b>Baseline (weeks 1-3)</b>: value stream map from commit to prod; measure the four DORA metrics; find where time is spent (usually waiting: manual QA, CAB approvals, environment provisioning, merge hell).</li>
<li><b>Make releases boring</b>: fully automate the deploy (single pipeline, IaC for environments, scripted DB migrations with expand/contract), so the 6-hour window becomes a 15-minute job. Practise it in staging daily.</li>
<li><b>Shrink batch size</b>: move to trunk-based development with short-lived branches (&lt; 1-2 days) and feature flags; monthly releases cause risky big-bang changes - risk scales with batch size.</li>
<li><b>Build test confidence</b>: test pyramid, cut flaky tests, contract tests; target CI under 10-15 minutes. Shift manual regression into automated suites incrementally.</li>
<li><b>Reduce blast radius</b>: blue/green or canary, automated health checks and one-click rollback; decouple DB changes from code deploys.</li>
<li><b>Observability + SLOs</b>: you cannot deploy daily without knowing within minutes if a deploy hurt users.</li>
<li><b>Fix governance</b>: replace CAB-for-everything with standard pre-approved changes backed by pipeline evidence (tests, scans, peer review) - auditors accept automated controls.</li>
<li><b>Iterate</b>: monthly to bi-weekly to weekly to daily; strangler-fig out the parts of the monolith that change most often.</li>
</ol>
<p>Success criteria: deploy frequency up, lead time down, and change failure rate <i>also</i> down - otherwise we are just shipping incidents faster.</p>`,
    diagram: { title: 'Release acceleration path', flow: ['Measure (VSM+DORA)', 'Automate deploy', 'Trunk + flags', 'Test automation', 'Canary + rollback', 'Daily deploys'] },
    tips: ['Start with measurement and value stream mapping, not tools', 'Emphasise smaller batches reduce risk', 'Mention governance/CAB change - it is usually the real bottleneck in enterprises'],
    followups: ['How do you handle schema changes with daily deploys?', 'How do you convince a risk-averse CAB?'],
    tags: ['transformation', 'dora', 'scenario', 'release-management']
  },
  {
    id: 'fundamentals-006',
    cat: 'fundamentals',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Walk through the SDLC phases and explain how DevOps changes each one.',
    a: `<table>
<tr><th>Phase</th><th>Traditional</th><th>DevOps approach</th></tr>
<tr><td>Plan</td><td>Big upfront requirements</td><td>Small backlog items, include non-functional reqs (SLOs, security, observability) from day one</td></tr>
<tr><td>Code</td><td>Long-lived branches</td><td>Trunk-based, code review, pre-commit hooks, IDE security linting</td></tr>
<tr><td>Build</td><td>Manual / nightly</td><td>CI on every commit, reproducible builds, versioned artifacts</td></tr>
<tr><td>Test</td><td>Separate QA phase at the end</td><td>Automated test pyramid in pipeline; shift-left security (SAST/SCA)</td></tr>
<tr><td>Release</td><td>Release manager, change window</td><td>Automated promotion, approvals as code, feature flags</td></tr>
<tr><td>Deploy</td><td>Runbook, manual steps</td><td>IaC + GitOps, canary/blue-green, automated rollback</td></tr>
<tr><td>Operate</td><td>Separate ops team</td><td>"You build it, you run it", on-call shared, SRE practices</td></tr>
<tr><td>Monitor</td><td>Infra uptime only</td><td>Observability (metrics, logs, traces), SLOs, feedback into Plan</td></tr>
</table>
<p>The model becomes the infinite loop (Plan-Code-Build-Test-Release-Deploy-Operate-Monitor). The biggest shift: quality, security and operability are built in at every stage instead of inspected at the end - <b>shift left</b> on testing and security, <b>shift right</b> on testing in production (canaries, synthetic monitoring, chaos).</p>`,
    tags: ['sdlc', 'shift-left', 'lifecycle']
  },
  {
    id: 'fundamentals-007',
    cat: 'fundamentals',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'You are asked to roll out DORA metrics across 200 engineering teams. How do you do it without the metrics being gamed or becoming toxic?',
    a: `<p>Goodhart's law: "when a measure becomes a target, it ceases to be a good measure." The design goal is metrics for <b>team learning</b>, not performance management.</p>
<h4>Principles</h4>
<ul>
<li><b>Never use DORA for individual performance or team rankings.</b> Communicate this explicitly from leadership - otherwise teams split deploys to inflate frequency or stop tagging incidents to hide CFR.</li>
<li><b>Measure in pairs</b>: throughput (frequency, lead time) is always shown alongside stability (CFR, recovery time). Gaming one degrades the other visibly.</li>
<li><b>Automate collection</b> from systems of record (VCS, CD, incident tool) - no self-reporting. Standardise event schemas: deployment event (service, sha, env, timestamp, status), incident event linked to deploy.</li>
<li><b>Compare a team to its own trend</b>, not to other teams; a payments core team and a marketing site legitimately differ.</li>
<li><b>Add context metrics</b>: SPACE framework / developer experience surveys, flow metrics (flow time, WIP), on-call load - DORA alone misses burnout.</li>
</ul>
<h4>Rollout</h4>
<ol>
<li>Pilot with 3-5 volunteer teams, refine definitions (what counts as a "failure"? what is a "deploy" for a mobile app or a library?).</li>
<li>Publish a platform dashboard (Four Keys / GitLab DORA API / Backstage) per team, owned by the team.</li>
<li>Use it in retros: "lead time went up - where is the wait?" Pair it with platform investment so teams can actually improve.</li>
<li>Report to leadership in aggregate (distribution of teams across performance bands) and as trends.</li>
</ol>`,
    tips: ['Quote Goodhart\'s law', 'Say metrics are for teams to improve, not for managers to rank', 'Mention SPACE / DevEx as complementary'],
    followups: ['How do you define a change failure for a team that deploys via feature flags?'],
    tags: ['dora', 'metrics', 'leadership', 'goodhart']
  },
  {
    id: 'fundamentals-008',
    cat: 'fundamentals',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: A config change pushed by an engineer took down checkout for 45 minutes. How do you run the postmortem?',
    a: `<p>Run a <b>blameless</b> postmortem: assume everyone acted reasonably with the information and tools they had. The question is not "who pushed it?" but "why did our system allow a single config push to take down checkout for 45 minutes?"</p>
<h4>Process</h4>
<ol>
<li><b>Within 24-48h</b> draft the doc while memory is fresh; incident commander or owner writes, everyone involved contributes.</li>
<li><b>Timeline</b> with UTC timestamps: change merged, deployed, first alert, page acknowledged, diagnosis, mitigation, resolution. Highlight detection time (TTD) and mitigation time (TTM).</li>
<li><b>Impact</b>: users affected, failed orders, revenue, SLO error budget consumed.</li>
<li><b>Contributing factors</b> (not a single "root cause"): no config validation, config deployed globally at once instead of progressively, no canary, alert fired on infra metric not on checkout success rate, rollback took 20 minutes because it was manual.</li>
<li><b>What went well</b> as well as what went badly.</li>
<li><b>Action items</b>: specific, owned, dated, prioritised - e.g. schema validation in CI for config, progressive config rollout by region, SLO burn-rate alert on checkout, one-click config rollback. Track them to completion; an unactioned postmortem is theatre.</li>
<li><b>Share widely</b> and review in a postmortem forum so other teams learn.</li>
</ol>
<p>Treat config as code: config changes cause a large share of major outages (several big public cloud outages were config pushes), so they deserve the same canary/rollback rigour as binaries.</p>`,
    diagram: { title: 'Blameless postmortem', flow: ['Mitigate first', 'Timeline', 'Impact', 'Contributing factors', 'Owned actions', 'Share + track'] },
    tips: ['Use the word blameless and explain why (people hide info otherwise)', 'Talk about contributing factors and systemic fixes, not human error', 'Mention TTD/TTM and tracked action items'],
    followups: ['What is the 5 whys technique and its limitations?', 'How do you make sure action items actually get done?'],
    tags: ['postmortem', 'incident', 'culture', 'scenario']
  },
  {
    id: 'fundamentals-009',
    cat: 'fundamentals',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain SLI, SLO, SLA and error budgets.',
    a: `<ul>
<li><b>SLI</b> (indicator) - a measured ratio of good events to total events, e.g. % of HTTP requests that return non-5xx in &lt; 300 ms.</li>
<li><b>SLO</b> (objective) - internal target for the SLI over a window, e.g. 99.9% over 28 days.</li>
<li><b>SLA</b> (agreement) - external contract with financial penalties; always looser than the SLO (e.g. SLA 99.5%, SLO 99.9%) so you have warning before breaching.</li>
<li><b>Error budget</b> = 1 - SLO. 99.9% over 30 days = 43.2 minutes of allowed unavailability (99.99% = 4.3 min, 99.95% = 21.6 min).</li>
</ul>
<h4>Why error budgets matter</h4>
<p>They turn reliability into a shared, data-driven decision between product and engineering: budget remaining means ship features and take risk; budget exhausted means freeze risky launches and spend effort on reliability. 100% is the wrong target - users cannot tell 99.99% from 100% through their own flaky networks, and the cost grows exponentially.</p>
<p>Alert on <b>burn rate</b> (e.g. multi-window: 2% of monthly budget burned in 1 hour = page; 5% in 6 hours = page; 10% in 3 days = ticket) rather than on raw CPU.</p>`,
    tips: ['Do the error budget math out loud (99.9% = ~43 min/month)', 'Mention burn-rate alerting'],
    followups: ['How do you choose good SLIs for a batch pipeline?'],
    tags: ['sre', 'slo', 'reliability']
  },
  {
    id: 'fundamentals-010',
    cat: 'fundamentals',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'DevOps vs SRE vs Platform Engineering - how do they differ and when would you build a platform team?',
    a: `<ul>
<li><b>DevOps</b> - the cultural philosophy and set of practices (shared ownership, automation, flow, feedback).</li>
<li><b>SRE</b> - Google's concrete implementation: "class SRE implements interface DevOps". Software engineers doing ops: SLOs, error budgets, toil cap (&lt; 50%), blameless postmortems, capacity planning.</li>
<li><b>Platform engineering</b> - building an <b>Internal Developer Platform (IDP)</b> offered as a product: golden paths, self-service infra, paved-road CI/CD templates, portals like Backstage. Goal: reduce cognitive load of stream-aligned teams.</li>
</ul>
<h4>When to build a platform team</h4>
<p>When "you build it, you run it" starts to overload product teams: every team reinvents Terraform modules, pipelines, k8s manifests, observability setups. Signals: duplicated tooling, long onboarding (weeks to first deploy), inconsistent security posture.</p>
<p>Using Team Topologies language: stream-aligned teams own services; the platform team provides an X-as-a-Service interaction; enabling teams coach. Key success factor: treat the platform as a <b>product</b> - user research, roadmap, adoption metrics, optional not mandated (the paved road should be the easiest road). Anti-pattern: a "DevOps team" that takes tickets to do deployments for others - that is just a new ops silo.</p>`,
    tags: ['sre', 'platform-engineering', 'team-topologies']
  },
  {
    id: 'fundamentals-011',
    cat: 'fundamentals',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: In a regulated bank, every production change requires a weekly CAB meeting, causing 2-week lead times. How would you modernise change management while staying compliant?',
    a: `<p>Regulators (SOX, PCI-DSS, DORA-EU, etc.) require <b>controls</b> - segregation of duties, approval, traceability, tested changes - not a meeting. The approach is to encode those controls into the pipeline and produce better evidence than a CAB does.</p>
<h4>Steps</h4>
<ol>
<li><b>Classify changes</b> (ITIL already supports this): standard (pre-approved, low risk, repeatable), normal, emergency. Goal: move 80-90% of changes into "standard" by proving the pipeline is the control.</li>
<li><b>Controls as code</b>:
<ul>
<li>Segregation of duties: mandatory peer review by someone other than the author (branch protection, CODEOWNERS); the author cannot approve their own MR.</li>
<li>Testing evidence: required pipeline stages (unit, integration, SAST, SCA, image scan) - merge blocked unless green.</li>
<li>Traceability: commit linked to ticket, artifact signed, deploy event recorded with sha, approver, time - immutable audit log.</li>
<li>Access: no human prod access by default; break-glass with JIT access and recording.</li>
</ul></li>
<li><b>Auto-create the change record</b> from the pipeline (ServiceNow/Jira API) with evidence attached; auto-close on successful deploy.</li>
<li><b>Risk-based routing</b>: only high-risk changes (schema migrations on core ledger, network changes) go to a human CAB, which becomes a lightweight advisory review.</li>
<li><b>Work with audit/risk early</b>: pilot one service, show auditors the evidence trail, get sign-off, then scale.</li>
</ol>
<p>Accelerate research found that external CAB approval correlates with <i>worse</i> delivery performance and <i>no</i> improvement in change failure rate - a strong data point for the conversation with risk.</p>`,
    tips: ['Separate "control objective" from "control implementation"', 'Cite the Accelerate finding on CABs', 'Involve audit/compliance as a partner, not an obstacle'],
    followups: ['How do you handle emergency changes?', 'How would you prove segregation of duties to an auditor?'],
    tags: ['compliance', 'change-management', 'enterprise', 'scenario']
  },
  {
    id: 'fundamentals-012',
    cat: 'fundamentals',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Compare deployment strategies: rolling, blue/green, canary, feature flags, shadow/dark launches. When would you choose each?',
    a: `<table>
<tr><th>Strategy</th><th>How</th><th>Pros</th><th>Cons / when not</th></tr>
<tr><td>Recreate</td><td>Stop old, start new</td><td>Simple, no version mix</td><td>Downtime</td></tr>
<tr><td>Rolling</td><td>Replace instances in batches (maxSurge/maxUnavailable)</td><td>No extra capacity, default in k8s</td><td>Two versions live together; slow rollback; blast radius grows each batch</td></tr>
<tr><td>Blue/green</td><td>Full parallel env, switch traffic at LB/DNS</td><td>Instant rollback, test green before switch</td><td>2x capacity; DB schema must work for both; DNS TTL caching if switching via DNS</td></tr>
<tr><td>Canary</td><td>1% then 5%, 25%, 100% with automated analysis (Argo Rollouts, Flagger)</td><td>Smallest blast radius, real-traffic validation</td><td>Needs good metrics and enough traffic for statistical significance; more complex</td></tr>
<tr><td>Feature flags</td><td>Code deployed dark, enabled per user/segment</td><td>Decouples deploy from release, instant kill switch, A/B testing</td><td>Flag debt, combinatorial testing, need cleanup discipline</td></tr>
<tr><td>Shadow / dark launch</td><td>Mirror prod traffic to new version, discard responses</td><td>Test performance under real load with zero user impact</td><td>Side effects (writes, payments, emails) must be stubbed; cost</td></tr>
</table>
<h4>Senior-level points</h4>
<ul>
<li>The hard part is usually <b>state</b>: use expand/contract (parallel change) migrations so N and N+1 both work with the schema.</li>
<li>Canary analysis should compare canary vs baseline (not vs history) on golden signals: error rate, p99 latency, saturation, plus business KPIs.</li>
<li>Combine them: canary deploy of the binary + feature flag for the risky feature.</li>
</ul>`,
    tips: ['Bring up database schema compatibility (expand/contract)', 'Mention automated canary analysis tools (Argo Rollouts, Flagger, Spinnaker Kayenta)'],
    followups: ['How do you roll back a deployment that included a DB migration?'],
    tags: ['deployment', 'canary', 'blue-green', 'feature-flags']
  },

  /* ===================== LINUX ===================== */
  {
    id: 'linux-001',
    cat: 'linux',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What happens when the Linux OOM killer is triggered and how do you investigate and prevent it?',
    a: `<p>When the kernel cannot satisfy a memory allocation (after reclaiming page cache and swapping), it invokes the <b>OOM killer</b>, which picks a victim by <code>oom_score</code> (mostly proportional to RSS + swap usage, adjusted by <code>oom_score_adj</code> from -1000 to +1000) and sends <b>SIGKILL</b>. In containers, the cgroup memory limit triggers a <b>cgroup OOM</b> - only processes in that cgroup are candidates (Kubernetes shows <code>OOMKilled</code>, exit code 137 = 128 + 9).</p>
<h4>Investigate</h4>
<pre>dmesg -T | grep -iE 'killed process|out of memory'
journalctl -k --since "1 hour ago" | grep -i oom
cat /proc/&lt;pid&gt;/oom_score /proc/&lt;pid&gt;/oom_score_adj
free -h ; vmstat 1 5          # si/so columns = swap in/out
ps aux --sort=-rss | head
kubectl describe pod X | grep -A3 'Last State'   # Reason: OOMKilled</pre>
<p>The kernel log prints a memory table of every process at the moment of the kill - use it to see who was really consuming memory (the victim is not always the culprit).</p>
<h4>Prevent</h4>
<ul>
<li>Fix the leak / right-size: set container requests = realistic usage, limits with headroom; for JVM use <code>-XX:MaxRAMPercentage=75</code> so heap respects cgroup limits.</li>
<li>Protect critical daemons: <code>OOMScoreAdjust=-900</code> in the systemd unit (sshd, kubelet already protected).</li>
<li>Overcommit policy: <code>vm.overcommit_memory</code> (0 heuristic, 1 always, 2 strict with <code>overcommit_ratio</code>).</li>
<li>Alert before it happens: memory working set vs limit &gt; 90%, PSI (<code>/proc/pressure/memory</code>), or use systemd-oomd / earlyoom for userspace early killing.</li>
</ul>`,
    tips: ['Mention exit code 137 and cgroup-level OOM for containers', 'Say the killed process is not necessarily the one leaking'],
    followups: ['What is the difference between RSS, VSZ and working set?', 'How does memory overcommit work?'],
    tags: ['memory', 'oom', 'troubleshooting', 'kernel']
  },
  {
    id: 'linux-002',
    cat: 'linux',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: Production server disk is 100% full at 3am and the app is failing. Walk me through what you do.',
    a: `<p><b>Priority 1: restore service safely, then find root cause.</b> Communicate in the incident channel first.</p>
<h4>1. Confirm what is full - blocks or inodes</h4>
<pre>df -hT          # which filesystem, how full
df -i           # inode exhaustion looks like "No space left" with free blocks</pre>
<h4>2. Find the big consumers (stay on one filesystem with -x)</h4>
<pre>du -xh --max-depth=1 / 2&gt;/dev/null | sort -rh | head
du -xh /var --max-depth=2 | sort -rh | head
find / -xdev -type f -size +500M -exec ls -lh {} \\; 2&gt;/dev/null
ncdu -x /       # if installed</pre>
<h4>3. Check for deleted-but-open files (classic trap: df says full, du disagrees)</h4>
<pre>lsof +L1                         # files with link count 0 still held open
lsof -nP | grep '(deleted)'
# free space without restarting the process:
: &gt; /proc/&lt;pid&gt;/fd/&lt;fd&gt;          # truncate via file descriptor
# or restart/reload the process holding it</pre>
<h4>4. Quick, safe wins</h4>
<ul>
<li>Truncate (not delete) a runaway active log: <code>truncate -s 0 /var/log/app/app.log</code> - deleting it keeps the space allocated while the app has it open.</li>
<li>Rotated/compressed old logs: <code>find /var/log -name "*.gz" -mtime +7 -delete</code>.</li>
<li>Journal: <code>journalctl --vacuum-size=500M</code>.</li>
<li>Docker: <code>docker system df</code> then <code>docker image prune -a</code> / <code>docker builder prune</code>.</li>
<li>Package cache: <code>apt-get clean</code> / <code>dnf clean all</code>; old kernels.</li>
<li>Check reserved blocks: ext4 reserves 5% for root (<code>tune2fs -l</code>), useful emergency headroom, <code>tune2fs -m 1</code> as a last resort.</li>
<li>Cloud: extend the volume online (EBS modify-volume, then <code>growpart</code> + <code>resize2fs</code>/<code>xfs_growfs</code>).</li>
</ul>
<h4>5. Root cause and prevention</h4>
<ul>
<li>Why did it fill? Debug logging left on, logrotate broken (missing <code>copytruncate</code> or postrotate HUP), core dumps, a stuck job writing temp files, tmp never cleaned.</li>
<li>Prevent: logrotate with size limits, ship logs off-box, separate partitions/volumes for /var/log and data, alert at 80%/90% <b>and</b> on fill-rate prediction (Prometheus <code>predict_linear(node_filesystem_avail_bytes[6h], 4*3600) &lt; 0</code>), inode alerts too.</li>
</ul>`,
    diagram: { title: 'Disk full triage', flow: ['df -h / df -i', 'du -xh | sort -rh', 'lsof +L1 (deleted)', ['Truncate logs', 'Prune docker/journal'], 'Extend volume', 'RCA + alerts'] },
    tips: ['Check inodes too (df -i) - interviewers love this', 'Mention deleted-but-open files with lsof +L1 and truncate instead of rm', 'Close with prevention: predictive alerting and log rotation'],
    followups: ['df shows 100% but du shows 40% - why?', 'How would you automate prevention across 1000 servers?'],
    tags: ['disk', 'troubleshooting', 'scenario', 'on-call']
  },
  {
    id: 'linux-003',
    cat: 'linux',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain processes vs threads, fork/exec, and the Linux process states you see in ps/top.',
    a: `<ul>
<li><b>Process</b> - an instance of a program with its own virtual address space, file descriptors, PID. <b>Thread</b> - a schedulable unit sharing the process address space and FDs (in Linux both are tasks created with <code>clone()</code>, threads just share more).</li>
<li><b>fork()</b> creates a child as a copy of the parent (copy-on-write pages, so it is cheap); <b>exec()</b> replaces the child's image with a new program. A shell runs <code>ls</code> via fork + exec, then <code>wait()</code>s for exit status.</li>
</ul>
<h4>Process states (STAT column)</h4>
<table>
<tr><th>Code</th><th>State</th><th>Meaning</th></tr>
<tr><td>R</td><td>Running/runnable</td><td>On CPU or in run queue</td></tr>
<tr><td>S</td><td>Interruptible sleep</td><td>Waiting for event (socket, timer); most processes</td></tr>
<tr><td>D</td><td>Uninterruptible sleep</td><td>Waiting on I/O in kernel (disk, NFS); cannot be killed, even by SIGKILL; counts toward load average</td></tr>
<tr><td>Z</td><td>Zombie</td><td>Exited, parent has not called wait() to reap it</td></tr>
<tr><td>T</td><td>Stopped</td><td>SIGSTOP / Ctrl+Z or being traced</td></tr>
<tr><td>I</td><td>Idle kernel thread</td><td>Does not count in load</td></tr>
</table>
<pre>ps -eo pid,ppid,stat,ni,%cpu,%mem,cmd --sort=-%cpu | head
ps -eLf | grep java      # show threads (LWP)
top -H -p &lt;pid&gt;          # per-thread CPU</pre>`,
    followups: ['Why can you not kill a process in D state?', 'What does copy-on-write mean for fork?'],
    tags: ['processes', 'threads', 'fundamentals']
  },
  {
    id: 'linux-004',
    cat: 'linux',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: Load average on an 8-core box is 40 but top shows CPU 70% idle. Users report slowness. What is happening and how do you troubleshoot?',
    a: `<p>Linux load average counts tasks that are <b>runnable (R) plus uninterruptible sleep (D)</b>, averaged over 1, 5, 15 minutes. High load with idle CPU almost always means many tasks stuck in <b>D state waiting on I/O</b> - slow disk, saturated EBS volume, hung NFS mount, or storage path issues. Load is meaningful only relative to core count (load 8 on 8 cores = fully used).</p>
<h4>Troubleshooting flow</h4>
<pre>uptime; nproc                     # load vs cores
top  (look at %wa / iowait, st = steal on VMs)
vmstat 1        # r = run queue, b = blocked (D), wa = iowait
ps -eo pid,stat,wchan:32,cmd | awk '$2 ~ /D/'   # who is in D and where
iostat -xz 1    # %util ~100, high await (ms), aqu-sz = disk saturated
iotop -o        # which processes do I/O
pidstat -d 1
cat /proc/pressure/io            # PSI: time stalled on I/O
mount | grep nfs; dmesg -T | grep -iE 'nfs|blocked for more than|i/o error'</pre>
<h4>Typical causes and fixes</h4>
<ul>
<li><b>Disk saturation</b> (iostat await high, util 100%): noisy job (backup, log compaction), burst credits exhausted on cloud gp2/st1 volumes - check provisioned IOPS/throughput; move to gp3 with more IOPS, spread I/O.</li>
<li><b>Hung NFS / network storage</b>: processes pile up in D on that mount; fix the server/network, use <code>soft,timeo</code> options where data safety allows.</li>
<li><b>Memory pressure causing swap thrash</b>: vmstat si/so high - it is really a memory problem showing up as I/O.</li>
<li><b>CPU steal</b> (st column high) on VMs: noisy neighbour or burstable instance out of CPU credits (t3).</li>
</ul>
<p>Conversely, high load with 100% user CPU means genuine CPU contention - then use <code>top</code>, <code>pidstat -u 1</code>, <code>perf top</code> to find the hot process/function.</p>`,
    diagram: { title: 'High load triage', flow: ['uptime vs nproc', 'top: us / wa / st', ['wa high: iostat -x', 'us high: perf top'], 'ps STAT=D + wchan', 'Fix source'] },
    tips: ['Say load includes D-state tasks, not just CPU', 'Use vmstat r vs b columns and iostat await', 'Mention CPU steal and burst credits for cloud VMs'],
    followups: ['What is iowait exactly?', 'How does PSI improve on load average?'],
    tags: ['load-average', 'performance', 'io', 'scenario']
  },
  {
    id: 'linux-005',
    cat: 'linux',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain Linux signals: SIGTERM vs SIGKILL, SIGHUP, SIGINT. Why does PID 1 matter in containers?',
    a: `<table>
<tr><th>Signal</th><th>No.</th><th>Default</th><th>Use</th></tr>
<tr><td>SIGHUP</td><td>1</td><td>Terminate</td><td>Terminal closed; by convention daemons reload config (nginx -s reload)</td></tr>
<tr><td>SIGINT</td><td>2</td><td>Terminate</td><td>Ctrl+C</td></tr>
<tr><td>SIGKILL</td><td>9</td><td>Kill</td><td>Cannot be caught/ignored; no cleanup; exit code 137</td></tr>
<tr><td>SIGTERM</td><td>15</td><td>Terminate</td><td>Polite shutdown request; can be caught for graceful drain; default for kill</td></tr>
<tr><td>SIGSTOP / SIGCONT</td><td>19 / 18</td><td>Stop / resume</td><td>Pause a process (SIGSTOP uncatchable)</td></tr>
<tr><td>SIGCHLD</td><td>17</td><td>Ignore</td><td>Child exited - parent should wait()</td></tr>
</table>
<p>Always send SIGTERM first, wait, then SIGKILL. Kubernetes does exactly this: preStop hook, SIGTERM, wait <code>terminationGracePeriodSeconds</code> (default 30s), then SIGKILL.</p>
<h4>PID 1 in containers</h4>
<ul>
<li>The kernel does not apply default signal handlers to PID 1 - if your app does not install a SIGTERM handler, it ignores SIGTERM and gets SIGKILLed after the grace period (slow, ungraceful shutdowns).</li>
<li>Shell form <code>CMD java -jar app.jar</code> runs under <code>/bin/sh -c</code>, which becomes PID 1 and does not forward signals. Use exec form <code>CMD ["java","-jar","app.jar"]</code> or <code>exec</code> in entrypoint scripts.</li>
<li>PID 1 must reap zombies; use <code>tini</code> / <code>docker run --init</code> / <code>dumb-init</code> if the app spawns children.</li>
</ul>
<pre>trap 'echo draining; kill -TERM "$child"; wait "$child"' TERM
kill -l ; kill -15 &lt;pid&gt; ; pkill -HUP nginx</pre>`,
    tips: ['Mention exit codes 137 (SIGKILL) and 143 (SIGTERM)', 'PID 1 signal handling and exec-form CMD shows real container experience'],
    followups: ['How do you implement graceful shutdown for a web service on Kubernetes?'],
    tags: ['signals', 'processes', 'containers']
  },
  {
    id: 'linux-006',
    cat: 'linux',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What are zombie and orphan processes? You see 5,000 zombies on a host - what do you do?',
    a: `<ul>
<li><b>Zombie (Z, &lt;defunct&gt;)</b>: a process that has exited but whose parent has not yet called <code>wait()</code> to read its exit status. It holds no memory or CPU - only a process table entry and a <b>PID</b>.</li>
<li><b>Orphan</b>: a running process whose parent died; it is re-parented to PID 1 (or a subreaper like systemd --user / tini), which reaps it when it exits. Orphans are normal (that is how daemons double-fork).</li>
</ul>
<h4>Why 5,000 zombies matter</h4>
<p>They are harmless individually, but they consume PIDs. When <code>pid_max</code> (<code>/proc/sys/kernel/pid_max</code>, often 32768 or 4194304) or a cgroup <code>pids.max</code> limit is hit, <b>fork fails</b> - "Resource temporarily unavailable", nothing new can start, including your SSH session's shell.</p>
<h4>Fix</h4>
<pre>ps -eo pid,ppid,stat,cmd | awk '$3 ~ /Z/' | head
ps -o ppid= -p &lt;zombie_pid&gt;          # find the parent
ps -eo ppid,stat | awk '$2~/Z/{print $1}' | sort | uniq -c | sort -rn   # worst parent
kill -s SIGCHLD &lt;parent_pid&gt;          # nudge parent to reap (often useless if buggy)
kill &lt;parent_pid&gt;                     # zombies re-parent to PID 1, which reaps them</pre>
<p>You <b>cannot kill a zombie</b> - it is already dead; you must fix or kill its parent. Root cause is a bug in the parent (not handling SIGCHLD / not waiting), or a container whose PID 1 is an app that does not reap children - fix with <code>tini</code> / <code>--init</code> / <code>shareProcessNamespace</code>.</p>`,
    tips: ['Say clearly: you kill the parent, not the zombie', 'Explain the real risk is PID exhaustion'],
    followups: ['What is a subreaper?', 'How do you limit PIDs per container?'],
    tags: ['processes', 'zombie', 'troubleshooting']
  },
  {
    id: 'linux-007',
    cat: 'linux',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What is an inode? Explain hard links vs soft links and what happens when you delete a file.',
    a: `<p>An <b>inode</b> is the filesystem data structure holding a file's <b>metadata</b>: type, permissions, owner, size, timestamps (atime/mtime/ctime), link count and pointers to data blocks (extents). It does <b>not</b> contain the filename - names live in <b>directory entries</b> that map name to inode number.</p>
<pre>ls -i file ; stat file ; df -i</pre>
<table>
<tr><th></th><th>Hard link</th><th>Soft (symbolic) link</th></tr>
<tr><td>What it is</td><td>Another directory entry pointing to the same inode</td><td>A separate inode whose content is a path</td></tr>
<tr><td>Cross filesystem</td><td>No (inode numbers are per FS)</td><td>Yes</td></tr>
<tr><td>Directories</td><td>No (prevents loops)</td><td>Yes</td></tr>
<tr><td>Target deleted</td><td>Data remains while link count &gt; 0</td><td>Dangling link</td></tr>
<tr><td>Command</td><td><code>ln a b</code></td><td><code>ln -s a b</code></td></tr>
</table>
<h4>What delete really does</h4>
<p><code>rm</code> calls <code>unlink()</code>: removes the directory entry and decrements link count. Blocks are freed only when <b>link count = 0 AND no process has the file open</b>. That is why deleting a 50 GB log that nginx still writes to frees nothing (<code>lsof +L1</code> shows it).</p>
<h4>Inode exhaustion</h4>
<p>ext4 fixes inode count at mkfs time (<code>-i bytes-per-inode</code>). Millions of tiny files (session files, mail queue, cache) can exhaust inodes with free blocks remaining - "No space left on device" while <code>df -h</code> shows 40%. Find them: <code>find / -xdev -type d -size +1M</code> or <code>du --inodes -x / | sort -n | tail</code>. XFS allocates inodes dynamically, so it is less prone.</p>`,
    tips: ['Point out the filename is not in the inode', 'Connect to the deleted-but-open file and inode exhaustion troubleshooting'],
    followups: ['What is the difference between mtime and ctime?'],
    tags: ['filesystem', 'inode', 'links']
  },
  {
    id: 'linux-008',
    cat: 'linux',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain Linux file permissions including setuid, setgid, sticky bit, umask and ACLs.',
    a: `<p>Each file has owner/group/other with read (4), write (2), execute (1). <code>chmod 750 file</code> = rwxr-x---.</p>
<ul>
<li>On <b>directories</b>: r = list names, w = create/delete entries (deleting a file needs write on the <i>directory</i>, not the file), x = traverse/enter.</li>
<li><b>setuid (4xxx)</b>: executable runs with the file owner's UID - e.g. <code>/usr/bin/passwd</code> (-rwsr-xr-x). Security risk; audit with <code>find / -perm -4000 -type f</code>.</li>
<li><b>setgid (2xxx)</b>: on executables runs as group; on directories new files inherit the directory's group - great for shared team dirs.</li>
<li><b>Sticky bit (1xxx)</b>: on directories only the file owner (or root) can delete files - <code>/tmp</code> is drwxrwxrwt.</li>
<li><b>umask</b>: bits removed from default permissions (files 666, dirs 777). umask 022 gives 644 files / 755 dirs; 027 gives 640 / 750.</li>
<li><b>ACLs</b> for finer grants beyond one group: <code>setfacl -m u:deploy:rx /opt/app</code>, <code>getfacl</code>; default ACLs (<code>-d</code>) for inheritance. A "+" in ls -l indicates an ACL.</li>
</ul>
<pre>chmod u+x,g-w file ; chmod 2775 /shared ; chown -R app:app /opt/app
stat -c '%a %U:%G %n' file
lsattr / chattr +i file     # immutable attribute, even root cannot modify until removed</pre>
<p>Beyond DAC: SELinux/AppArmor (MAC) can still deny access with correct permissions - check <code>ausearch -m avc</code> / <code>getenforce</code> when "permission denied" makes no sense.</p>`,
    followups: ['Why is chmod 777 a bad fix?', 'How do you troubleshoot permission denied when permissions look right?'],
    tags: ['permissions', 'security', 'filesystem']
  },
  {
    id: 'linux-009',
    cat: 'linux',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Explain the Linux boot process and how systemd manages services. How do you debug a service that fails to start?',
    a: `<h4>Boot sequence</h4>
<ol>
<li><b>Firmware</b> (UEFI/BIOS) POST, finds boot device.</li>
<li><b>Bootloader</b> (GRUB2) loads kernel + initramfs with kernel cmdline.</li>
<li><b>Kernel</b> initialises hardware, mounts initramfs, which loads drivers needed to mount the real root FS.</li>
<li><b>systemd (PID 1)</b> starts, reaches <code>default.target</code> (multi-user.target / graphical.target) by starting units in parallel according to dependencies.</li>
</ol>
<h4>systemd essentials</h4>
<pre>[Unit]
Description=My API
After=network-online.target
Wants=network-online.target

[Service]
User=app
ExecStart=/opt/api/bin/api --port 8080
Restart=on-failure
RestartSec=5
LimitNOFILE=65536
MemoryMax=2G
Environment=ENV=prod

[Install]
WantedBy=multi-user.target</pre>
<p><code>Wants/Requires</code> define dependency; <code>After/Before</code> define ordering only - a common confusion.</p>
<h4>Debugging a failing service</h4>
<pre>systemctl status api -l --no-pager     # exit code, last log lines
journalctl -u api -b --no-pager -n 100 # logs since boot
journalctl -u api -f                   # follow
systemctl cat api                      # effective unit incl. drop-ins
systemd-analyze verify /etc/systemd/system/api.service
sudo -u app /opt/api/bin/api           # run manually as the service user
systemctl daemon-reload                # after editing units!
systemd-analyze blame / critical-chain # slow boot</pre>
<p>Common culprits: forgot <code>daemon-reload</code>, wrong user permissions, relative paths / missing env (systemd does not load your shell profile), port already bound (<code>ss -ltnp</code>), SELinux denial, start-limit hit (<code>systemctl reset-failed</code>). Use drop-ins (<code>systemctl edit api</code>) rather than editing vendor units.</p>`,
    diagram: { title: 'Linux boot', flow: ['UEFI/BIOS', 'GRUB2', 'Kernel + initramfs', 'systemd (PID 1)', 'default.target'] },
    tips: ['Know the difference between Wants/Requires and After', 'Mention journalctl -u and systemctl cat / drop-ins'],
    followups: ['What is a systemd timer and how does it compare to cron?'],
    tags: ['systemd', 'boot', 'services', 'troubleshooting']
  },
  {
    id: 'linux-010',
    cat: 'linux',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Interpret the output of free -h. Explain page cache, buffers, available memory, swap and how cgroups account memory.',
    a: `<pre>              total   used   free  shared  buff/cache  available
Mem:           31Gi   12Gi  600Mi   1.1Gi        18Gi       17Gi
Swap:         2.0Gi  100Mi  1.9Gi</pre>
<ul>
<li><b>free</b> is nearly useless on its own - Linux deliberately uses idle RAM for <b>page cache</b> ("unused RAM is wasted RAM"). Low free is normal.</li>
<li><b>buff/cache</b>: page cache (file contents) + buffers (block device metadata) + reclaimable slab. Clean cache can be dropped instantly when apps need memory.</li>
<li><b>available</b>: kernel estimate of memory usable for new workloads without swapping (free + reclaimable cache). <b>This is the number to alert on.</b></li>
<li><b>shared</b>: tmpfs / shared memory - counted in cache but <i>not</i> reclaimable.</li>
<li><b>Swap</b>: a little used swap is fine (cold pages paged out). The danger signal is sustained swap <i>activity</i> (<code>vmstat</code> si/so &gt; 0). <code>vm.swappiness</code> (default 60) tunes preference for swapping anon pages vs dropping cache; Kubernetes historically required swap off.</li>
</ul>
<h4>cgroups (containers)</h4>
<ul>
<li>cgroup v2 <code>memory.current</code> includes page cache attributed to the cgroup. Kubernetes uses <b>working set</b> = usage - inactive_file; that is what is compared against limits for eviction and what <code>kubectl top</code> shows.</li>
<li>A container doing heavy file I/O can look "near limit" due to cache, but active cache cannot always be reclaimed fast enough - a real cause of surprise OOMKills.</li>
<li><code>memory.high</code> throttles and reclaims; <code>memory.max</code> triggers OOM. PSI (<code>memory.pressure</code>) shows stall time.</li>
</ul>
<pre>cat /proc/meminfo | egrep 'MemAvailable|Dirty|AnonPages|Slab|Shmem'
slabtop -o ; smem -tk ; pmap -x &lt;pid&gt;
cat /sys/fs/cgroup/&lt;path&gt;/memory.stat</pre>
<p>Never run <code>echo 3 &gt; /proc/sys/vm/drop_caches</code> in prod as a "fix" - it just hurts performance and hides the real issue.</p>`,
    tips: ['Say "available" is the metric to watch, not "free"', 'Mention container working set vs RSS'],
    followups: ['RSS vs PSS vs USS?', 'Why might a Java app get OOMKilled while heap looks fine?'],
    tags: ['memory', 'performance', 'cgroups', 'kernel']
  },
  {
    id: 'linux-011',
    cat: 'linux',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: An application server cannot connect to its database on port 5432. Walk me through troubleshooting layer by layer with Linux networking commands.',
    a: `<p>Work bottom-up and capture the exact error first: "connection refused" (RST - nothing listening / rejected), "timeout" (packets dropped - firewall/SG/routing), "no route to host", or DNS failure all point to different layers.</p>
<pre># 1. DNS - does the name resolve to the expected IP?
dig +short db.internal ; getent hosts db.internal   # getent honours /etc/hosts + nsswitch
# 2. Routing / interface
ip addr ; ip route get 10.20.3.15
# 3. Reachability (ICMP may be blocked - not conclusive)
ping -c3 10.20.3.15 ; mtr -rwzc 50 10.20.3.15 ; traceroute -T -p 5432 10.20.3.15
# 4. TCP port
nc -vz -w3 10.20.3.15 5432
timeout 3 bash -c '&lt;/dev/tcp/10.20.3.15/5432' &amp;&amp; echo open
# 5. On the DB server: listening on the right interface?
ss -ltnp | grep 5432          # 127.0.0.1:5432 = only local! needs listen_addresses='*'
# 6. Firewalls
iptables -L -n -v ; nft list ruleset ; firewall-cmd --list-all
# 7. Packet capture on both ends
tcpdump -nni any host 10.20.3.15 and port 5432
# 8. App layer
psql "host=db.internal user=app sslmode=require" -c 'select 1'
# check pg_hba.conf, max_connections, TLS</pre>
<h4>Interpret</h4>
<ul>
<li>SYN out, nothing back: security group / NACL / firewall drop, or wrong route (asymmetric routing).</li>
<li>SYN out, RST back: port closed or iptables REJECT.</li>
<li>TCP OK, auth fails: pg_hba / credentials / TLS mode.</li>
<li>Works intermittently: connection pool exhaustion, DB max_connections, conntrack table full (<code>dmesg | grep conntrack</code>), DNS TTL pointing to an old IP after failover.</li>
</ul>
<p>In cloud also check: security groups both directions (SG is stateful, NACL is stateless - ephemeral ports 1024-65535 must be allowed back), route tables, VPC peering/TGW routes, private DNS zone association.</p>`,
    diagram: { title: 'Connectivity triage', flow: ['DNS (dig/getent)', 'Route (ip route get)', 'TCP (nc -vz)', 'Listener (ss -ltnp)', 'Firewall/SG', 'App auth (psql)'] },
    tips: ['Distinguish refused vs timeout - it localises the problem immediately', 'Mention tcpdump on both sides', 'Call out stateful SG vs stateless NACL in cloud'],
    followups: ['What is conntrack and how can it break connections?', 'How would you debug this from inside a Kubernetes pod?'],
    tags: ['networking', 'troubleshooting', 'scenario', 'tcpdump']
  },
  {
    id: 'linux-012',
    cat: 'linux',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: A Java service is at 400% CPU (or completely hung) with nothing useful in the logs. How do you find out what it is doing?',
    a: `<h4>High CPU</h4>
<pre>top -H -p &lt;pid&gt;                 # hottest thread IDs (TID)
printf '%x\\n' &lt;tid&gt;             # convert to hex (nid in thread dump)
jstack &lt;pid&gt; &gt; td.txt  (or jcmd &lt;pid&gt; Thread.print)
grep -A20 'nid=0x&lt;hex&gt;' td.txt  # the stack of the hot thread
jstat -gcutil &lt;pid&gt; 1000         # is it GC thrashing? (FGC climbing, O ~100%)
perf top -p &lt;pid&gt;  / async-profiler flamegraph</pre>
<p>Common outcomes: GC death spiral (heap full - really a memory problem), infinite loop / regex catastrophic backtracking, busy-spin on a lock, excessive logging.</p>
<h4>Hung (0% CPU, not responding)</h4>
<pre>cat /proc/&lt;pid&gt;/status | grep State   # S? D?
cat /proc/&lt;pid&gt;/wchan ; cat /proc/&lt;pid&gt;/stack  # kernel function it waits in
strace -fp &lt;pid&gt; -tt -T                # which syscall it is blocked on (futex, read, connect)
ls -l /proc/&lt;pid&gt;/fd | wc -l ; cat /proc/&lt;pid&gt;/limits   # FD exhaustion?
lsof -p &lt;pid&gt; -nP | grep -E 'TCP|ESTAB'
ss -tnp | grep &lt;pid&gt;                   # stuck connections, Recv-Q/Send-Q
jstack &lt;pid&gt;                           # deadlock? ("Found one Java-level deadlock")</pre>
<ul>
<li><code>futex</code> waits + jstack showing all workers BLOCKED: lock contention / deadlock or exhausted connection pool waiting on a slow downstream.</li>
<li>Blocked in <code>read()</code> on a socket with no timeout: missing client timeouts - always set connect/read timeouts.</li>
<li>"Too many open files": FD leak; check <code>ulimit -n</code> / <code>LimitNOFILE</code>.</li>
</ul>
<p>Capture evidence <b>before restarting</b> (3 thread dumps 5-10 s apart, heap histogram <code>jcmd &lt;pid&gt; GC.class_histogram</code>), then restart to restore service. strace has significant overhead - use briefly in prod; prefer eBPF tools (<code>offcputime</code>, <code>profile</code> from bcc) on hot paths.</p>`,
    tips: ['Capture evidence before restarting', 'Show the top -H to hex TID to jstack technique', 'Mention strace overhead and eBPF alternatives'],
    followups: ['What is a flame graph and how do you read it?', 'How do you analyse a heap dump?'],
    tags: ['performance', 'strace', 'debugging', 'scenario', 'jvm']
  },
  {
    id: 'linux-013',
    cat: 'linux',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you write production-grade Bash scripts? Show the practices you follow.',
    a: `<pre>#!/usr/bin/env bash
set -Eeuo pipefail          # exit on error, unset vars, failures inside pipes
IFS=$'\\n\\t'
trap 'echo "ERROR line $LINENO: $BASH_COMMAND" &gt;&amp;2' ERR
trap 'rm -rf "$TMPDIR_WORK"' EXIT

readonly LOG_DIR="\${1:?usage: $0 &lt;log_dir&gt; [days]}"
readonly DAYS="\${2:-7}"
TMPDIR_WORK="$(mktemp -d)"

log() { printf '%s [%s] %s\\n' "$(date -Is)" "$1" "$2" &gt;&amp;2; }

main() {
  [[ -d "$LOG_DIR" ]] || { log ERROR "no such dir: $LOG_DIR"; exit 2; }
  exec 9&gt;/var/lock/cleanup.lock
  flock -n 9 || { log WARN "already running"; exit 0; }   # no overlapping cron runs
  find "$LOG_DIR" -type f -name '*.log' -mtime +"$DAYS" -print0 |
    while IFS= read -r -d '' f; do
      gzip -9 "$f" &amp;&amp; log INFO "compressed $f"
    done
}
main "$@"</pre>
<h4>Practices</h4>
<ul>
<li><b>Strict mode</b> (<code>set -Eeuo pipefail</code>) but know its gotchas (e.g. <code>grep</code> with no match returns 1; use <code>|| true</code> intentionally).</li>
<li><b>Quote every variable</b> ("$var") - unquoted vars break on spaces and glob characters.</li>
<li><code>[[ ]]</code> over <code>[ ]</code>; <code>$(...)</code> over backticks; <code>-print0</code> / <code>read -d ''</code> for filenames.</li>
<li><b>Idempotent</b>: safe to re-run (check before create, <code>mkdir -p</code>, <code>ln -sfn</code>).</li>
<li>Locking with <code>flock</code>, temp files via <code>mktemp</code>, cleanup with <code>trap EXIT</code>.</li>
<li>Meaningful exit codes, logs to stderr, <code>--dry-run</code> flag for destructive actions.</li>
<li>Lint with <b>shellcheck</b> in CI; test with bats. When logic exceeds ~100-150 lines or needs data structures / API calls, switch to Python or Go.</li>
</ul>`,
    tips: ['Mention shellcheck and set -euo pipefail', 'Say when you would NOT use bash'],
    followups: ['What does pipefail change exactly?', 'How do you parse JSON in a shell script?'],
    tags: ['bash', 'scripting', 'automation']
  },

  /* ===================== GIT ===================== */
  {
    id: 'git-001',
    cat: 'git',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Merge vs rebase - how do they differ and when do you use each?',
    a: `<ul>
<li><b>git merge</b> integrates branches by creating a <b>merge commit</b> with two parents. History is preserved exactly as it happened (non-destructive) but can become noisy.</li>
<li><b>git rebase</b> replays your commits on top of the target branch, creating <b>new commits with new SHAs</b>. Result: linear history, easier <code>git log</code>/<code>bisect</code>, but history is rewritten.</li>
</ul>
<h4>Golden rule</h4>
<p><b>Never rebase commits that others have based work on</b> (shared/public branches). Rebasing your own local feature branch onto latest main is fine; then push with <code>git push --force-with-lease</code> (refuses if the remote moved unexpectedly, unlike <code>--force</code>).</p>
<h4>Practical workflow</h4>
<pre>git fetch origin
git rebase origin/main            # keep feature branch current
git rebase -i origin/main         # squash/fixup/reword before review
git push --force-with-lease
# integrate into main via MR: merge commit, squash merge, or rebase+fast-forward</pre>
<table>
<tr><th>Option</th><th>Pros</th><th>Cons</th></tr>
<tr><td>Merge commit</td><td>True history, easy to revert whole feature (<code>git revert -m 1</code>)</td><td>Busy graph</td></tr>
<tr><td>Squash merge</td><td>One clean commit per MR on main</td><td>Loses granular commits</td></tr>
<tr><td>Rebase + FF</td><td>Linear and granular</td><td>Every commit must be green / meaningful</td></tr>
</table>
<p>Use <code>git pull --rebase</code> (or <code>pull.rebase=true</code>) to avoid pointless "Merge branch main of..." commits.</p>`,
    diagram: { title: 'Rebase feature onto main', flow: ['main: A-B-C', 'feature: A-D-E', 'git rebase main', "feature: C-D'-E'", 'Fast-forward main'] },
    tips: ['State the golden rule about shared branches', 'Mention --force-with-lease rather than --force'],
    followups: ['What does git pull --rebase do?', 'How do you abort a rebase gone wrong?'],
    tags: ['merge', 'rebase', 'history']
  },
  {
    id: 'git-002',
    cat: 'git',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Compare trunk-based development, GitFlow and GitHub Flow. Which would you recommend for a large engineering org and why?',
    a: `<table>
<tr><th></th><th>GitFlow</th><th>GitHub Flow</th><th>Trunk-based</th></tr>
<tr><td>Branches</td><td>main, develop, feature/*, release/*, hotfix/*</td><td>main + short feature branches + PR</td><td>main (trunk) + very short-lived branches (&lt; 1-2 days) or direct commits</td></tr>
<tr><td>Release</td><td>Scheduled versioned releases</td><td>Deploy from main after merge</td><td>Main is always releasable; release by deploy or release branch cut from trunk</td></tr>
<tr><td>Integration</td><td>Late, big merges</td><td>Per PR</td><td>Continuous (at least daily)</td></tr>
<tr><td>Best for</td><td>Versioned products with multiple supported versions (on-prem software, mobile, libraries)</td><td>Small/medium SaaS teams</td><td>High-velocity SaaS, CI/CD, big tech (Google, Meta)</td></tr>
<tr><td>Risk</td><td>Merge hell, slow feedback, contradicts CI</td><td>Branches can get long-lived</td><td>Needs strong tests, feature flags, discipline</td></tr>
</table>
<h4>Recommendation</h4>
<p>For a SaaS org practising CI/CD: <b>trunk-based development</b> with short-lived branches + PR review, feature flags for incomplete work, and release branches cut from trunk only if needed (fixes go to trunk first, then cherry-pick to the release branch). DORA research links trunk-based development to elite performance. GitFlow is still reasonable where you must maintain several versions in parallel - choose based on release model, not fashion.</p>`,
    tips: ['Tie the choice to the release model', 'Mention feature flags as an enabler of trunk-based development', 'Fix forward on trunk, then cherry-pick to release branches'],
    followups: ['How do you handle a hotfix in trunk-based development?'],
    tags: ['branching', 'trunk-based', 'gitflow']
  },
  {
    id: 'git-003',
    cat: 'git',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain git reset (soft, mixed, hard) vs git revert vs git restore.',
    a: `<p>Git has three areas: <b>HEAD</b> (commit history), <b>index</b> (staging) and <b>working tree</b>.</p>
<table>
<tr><th>Command</th><th>Moves HEAD/branch</th><th>Index</th><th>Working tree</th><th>Use</th></tr>
<tr><td><code>reset --soft HEAD~1</code></td><td>Yes</td><td>Kept (changes staged)</td><td>Kept</td><td>Redo last commit / squash locally</td></tr>
<tr><td><code>reset --mixed HEAD~1</code> (default)</td><td>Yes</td><td>Reset</td><td>Kept (unstaged)</td><td>Uncommit and re-stage selectively</td></tr>
<tr><td><code>reset --hard HEAD~1</code></td><td>Yes</td><td>Reset</td><td><b>Discarded</b></td><td>Throw away local work (dangerous)</td></tr>
<tr><td><code>revert &lt;sha&gt;</code></td><td>No - adds a new commit</td><td>-</td><td>-</td><td>Undo on shared branches safely</td></tr>
<tr><td><code>restore &lt;file&gt;</code></td><td>No</td><td><code>--staged</code> unstages</td><td>Discards file changes</td><td>File-level undo</td></tr>
</table>
<ul>
<li><b>reset rewrites history</b> - only for local/unpushed commits. On <b>main</b> or any shared branch, use <b>revert</b>, which keeps an audit trail.</li>
<li>Reverting a merge commit: <code>git revert -m 1 &lt;merge_sha&gt;</code> (keep parent 1 = main line). Note: re-merging the same branch later needs a revert of the revert.</li>
<li>Even <code>reset --hard</code> is recoverable for committed work via <code>git reflog</code>; uncommitted changes are not (unless they were staged: <code>git fsck --lost-found</code>).</li>
</ul>`,
    tips: ['Say revert for shared branches, reset only locally', 'Mention reflog as the safety net'],
    followups: ['How do you undo a pushed commit on main?'],
    tags: ['reset', 'revert', 'undo']
  },
  {
    id: 'git-004',
    cat: 'git',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: A developer ran git reset --hard and lost a day of commits, and someone else force-pushed over a shared branch. How do you recover both?',
    a: `<h4>1. Local lost commits - reflog</h4>
<p>The <b>reflog</b> records every movement of HEAD and branch tips locally (kept ~90 days by default; unreachable entries ~30 days). Commits are not deleted until garbage collected.</p>
<pre>git reflog                       # find the entry before the reset, e.g. HEAD@{3}
git reflog show feature/x
git branch rescue abc1234        # or: git reset --hard HEAD@{3}
git log --oneline rescue</pre>
<p>If reflog is gone (fresh clone, deleted branch): <code>git fsck --lost-found --unreachable</code> to find dangling commits, then <code>git show</code> them.</p>
<h4>2. Force-pushed shared branch</h4>
<ul>
<li>Anyone who has the old tip locally can restore it: check their <code>git reflog show origin/main</code> (remote-tracking refs are reflogged too) and push it back: <code>git push --force-with-lease origin abc1234:main</code>.</li>
<li>The push output of the force-push shows "+ old...new (forced update)" - the old SHA is right there.</li>
<li>Hosting platforms help: GitHub's Events API / "activity" view and GitLab's push events / audit logs show the previous SHA; CI systems also log the commit they built.</li>
<li>Coordinate: tell the team to stop pushing until fixed; those who pulled the bad history need <code>git fetch</code> + <code>git reset --hard origin/main</code> (after saving their own work).</li>
</ul>
<h4>3. Prevent</h4>
<ul>
<li>Branch protection: no force pushes, no deletion, required reviews on main/release branches.</li>
<li>Use <code>--force-with-lease</code> by default (alias it), and back up/mirror repos.</li>
</ul>`,
    diagram: { title: 'Recover lost commits', flow: ['Stop + communicate', 'git reflog', 'Find old SHA', 'git branch rescue SHA', 'Push back / merge', 'Protect branch'] },
    tips: ['Explain commits are not gone until gc - reflog is local', 'Mention remote-tracking reflog and platform audit logs for force-push recovery', 'Finish with branch protection as prevention'],
    followups: ['How long does reflog keep entries?', 'What does git gc --prune do?'],
    tags: ['reflog', 'recovery', 'scenario', 'force-push']
  },
  {
    id: 'git-005',
    cat: 'git',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'When and how do you use git cherry-pick? What are the pitfalls when backporting fixes to release branches?',
    a: `<p><code>git cherry-pick &lt;sha&gt;</code> applies the <b>diff</b> introduced by a commit onto the current branch as a new commit (new SHA). Typical use: backport a fix from main to <code>release/2.3</code>, or rescue one commit from an abandoned branch.</p>
<pre>git switch release/2.3
git cherry-pick -x a1b2c3d            # -x appends "(cherry picked from commit ...)" for traceability
git cherry-pick A^..B                 # a range, oldest first
git cherry-pick -m 1 &lt;merge_sha&gt;      # picking a merge commit
git cherry-pick --continue | --abort | --skip
git cherry -v release/2.3 main        # which commits are not yet in the release branch</pre>
<h4>Pitfalls</h4>
<ul>
<li><b>Hidden dependencies</b>: the fix relies on an earlier refactor not present in the release branch - compiles fail or behaviour subtly differs. Pick in chronological order and include prerequisites.</li>
<li><b>Duplicate commits</b>: the same change exists with different SHAs on both branches; later merges usually handle it but can conflict.</li>
<li><b>Direction</b>: fix on main first ("upstream first"), then backport - otherwise the fix is lost in the next release (regression).</li>
<li>Always run the release branch's pipeline; tests may differ.</li>
<li>Automate for many branches: bots/labels (e.g. "backport-2.3") that open cherry-pick MRs.</li>
</ul>`,
    tips: ['Mention -x for traceability and upstream-first policy', 'Talk about dependency ordering of commits'],
    followups: ['Cherry-pick vs merging the release branch back into main?'],
    tags: ['cherry-pick', 'release', 'hotfix']
  },
  {
    id: 'git-006',
    cat: 'git',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: A developer committed an AWS access key to a public (or internal) repo and pushed. What do you do, in order?',
    a: `<p><b>Assume it is compromised the moment it is pushed</b> - bots scan public GitHub within seconds. Rewriting history is cleanup, not remediation.</p>
<ol>
<li><b>Revoke/rotate immediately</b>: deactivate the key (<code>aws iam update-access-key --status Inactive</code>), issue a new one, update consumers (ideally move them to roles/OIDC so no long-lived key is needed).</li>
<li><b>Investigate usage</b>: CloudTrail for the access key ID - unexpected regions, <code>RunInstances</code> (crypto mining), IAM changes (new users/keys = persistence), S3 data access. Check billing anomalies. Escalate to security incident process if anything suspicious.</li>
<li><b>Remove from history</b>: <code>git filter-repo --replace-text secrets.txt</code> (or BFG), force-push all branches and tags, ask the platform to purge cached views/PR refs, have everyone re-clone. Forks and clones may still have it - another reason rotation comes first.</li>
<li><b>Postmortem + prevention</b>:
<ul>
<li>Pre-commit secret scanning (gitleaks, detect-secrets, trufflehog) and server-side push protection (GitHub push protection, GitLab secret detection).</li>
<li>Remove the need for static keys: OIDC federation from CI to cloud, IAM roles, Vault dynamic credentials.</li>
<li><code>.gitignore</code> for .env files, secrets via secret manager.</li>
</ul></li>
</ol>`,
    tips: ['Rotate first, rewrite history second', 'Check CloudTrail for misuse and persistence', 'Prevention: push protection + eliminate long-lived keys via OIDC'],
    followups: ['How does GitHub Actions OIDC to AWS work?'],
    tags: ['secrets', 'security', 'scenario', 'incident']
  },
  {
    id: 'git-007',
    cat: 'git',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'How do you resolve merge conflicts effectively? What tools and strategies help?',
    a: `<p>A conflict occurs when both sides changed the same lines (or one modified and the other deleted a file) since the merge base.</p>
<pre>git status                         # list conflicted files
git diff                           # shows &lt;&lt;&lt;&lt;&lt;&lt;&lt; ours ======= theirs &gt;&gt;&gt;&gt;&gt;&gt;&gt; markers
git config --global merge.conflictstyle zdiff3   # also shows the common ancestor - hugely helpful
git mergetool                      # vimdiff/meld/VS Code
git checkout --ours path ; git checkout --theirs path   # take one side for a file
git add path ; git merge --continue   (or git rebase --continue)
git merge --abort                  # bail out</pre>
<h4>Strategies</h4>
<ul>
<li>Understand <b>intent</b> of both changes - talk to the other author; do not just pick a side.</li>
<li><b>Note</b>: during a rebase, "ours" is the branch being rebased onto (upstream) and "theirs" is your commit - the reverse of merge.</li>
<li>Run tests after resolving - a textually clean merge can still be semantically broken.</li>
<li><code>git rerere</code> (<code>rerere.enabled=true</code>) remembers resolutions so repeated rebases do not re-ask.</li>
<li>Lock files (package-lock.json): regenerate rather than hand-merge.</li>
<li>Prevent: small, short-lived branches, frequent rebases on main, code ownership boundaries, formatting tools (avoid whitespace churn).</li>
</ul>`,
    tips: ['Mention diff3/zdiff3 conflict style and rerere', 'Note ours/theirs swap during rebase'],
    tags: ['conflicts', 'merge', 'workflow']
  },
  {
    id: 'git-008',
    cat: 'git',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What are Git hooks? How would you use client-side vs server-side hooks in an enterprise?',
    a: `<p>Hooks are scripts in <code>.git/hooks/</code> that Git runs at lifecycle events. Exit non-zero to abort the action.</p>
<table>
<tr><th>Client-side</th><th>Use</th></tr>
<tr><td>pre-commit</td><td>Lint, format, secret scanning (gitleaks), terraform fmt/validate</td></tr>
<tr><td>commit-msg</td><td>Enforce Conventional Commits / ticket ID (e.g. ABC-123)</td></tr>
<tr><td>pre-push</td><td>Run fast unit tests</td></tr>
</table>
<table>
<tr><th>Server-side</th><th>Use</th></tr>
<tr><td>pre-receive</td><td>Reject pushes: secrets, large files, unsigned commits, force pushes, policy violations</td></tr>
<tr><td>update</td><td>Per-branch rules</td></tr>
<tr><td>post-receive</td><td>Notifications, trigger CI/deploy (now mostly webhooks)</td></tr>
</table>
<h4>Key point</h4>
<p>Client hooks are <b>not versioned with the repo</b> and are trivially bypassed (<code>git commit --no-verify</code>), so they are a developer convenience, never a control. Share them via the <b>pre-commit</b> framework (<code>.pre-commit-config.yaml</code>, versioned) or <code>core.hooksPath</code>. Real enforcement must happen server-side: pre-receive hooks (self-hosted GitLab/GHES), push rules, branch protection, required status checks in CI, and push protection secret scanning.</p>
<pre># .pre-commit-config.yaml
repos:
  - repo: https://github.com/gitleaks/gitleaks
    rev: v8.18.0
    hooks: [{id: gitleaks}]
  - repo: https://github.com/antonbabenko/pre-commit-terraform
    rev: v1.86.0
    hooks: [{id: terraform_fmt}, {id: terraform_validate}]</pre>`,
    tips: ['Stress client hooks are bypassable - enforce in CI/server', 'Mention the pre-commit framework'],
    tags: ['hooks', 'automation', 'policy']
  },
  {
    id: 'git-009',
    cat: 'git',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Monorepo vs polyrepo: trade-offs, and how do you make a large monorepo work at scale?',
    a: `<table>
<tr><th></th><th>Monorepo</th><th>Polyrepo</th></tr>
<tr><td>Atomic cross-project changes</td><td>Yes - one commit changes API + all callers</td><td>Coordinated multi-repo PRs, version bumps</td></tr>
<tr><td>Dependency management</td><td>Single version policy, no diamond hell</td><td>Each repo pins versions; drift</td></tr>
<tr><td>Code sharing / refactoring</td><td>Easy, global visibility</td><td>Harder, needs published packages</td></tr>
<tr><td>Access control</td><td>Coarse (CODEOWNERS helps)</td><td>Natural per-repo permissions</td></tr>
<tr><td>Tooling burden</td><td>High: need smart builds, VCS scaling</td><td>Low per repo, high in aggregate</td></tr>
<tr><td>CI</td><td>Must build only what changed</td><td>Simple per repo</td></tr>
</table>
<h4>Making a monorepo scale</h4>
<ul>
<li><b>Build system with dependency graph and caching</b>: Bazel, Pants, Nx, Turborepo, Gradle - build/test only <i>affected</i> targets, with remote cache and remote execution.</li>
<li><b>Git scaling</b>: partial clone (<code>git clone --filter=blob:none</code>), sparse checkout (<code>git sparse-checkout set services/payments</code>), <code>git maintenance start</code> (commit-graph, prefetch), fsmonitor; Scalar for very large repos. Google/Meta use custom VCS (Piper, Sapling).</li>
<li><b>CI</b>: path-based triggers / affected-target detection, merge queues to keep main green with high commit rates.</li>
<li><b>Ownership</b>: CODEOWNERS per directory, required reviews per path.</li>
<li><b>Large binaries</b>: Git LFS or artifact store, never raw binaries in history.</li>
</ul>
<p>Choose based on org structure and tooling investment: monorepo pays off when teams share lots of code and you can fund a build/infra team; polyrepo fits autonomous teams with stable interfaces.</p>`,
    tips: ['Mention affected-only builds and remote caching', 'Partial clone + sparse checkout show real scaling knowledge'],
    followups: ['How does a merge queue work?'],
    tags: ['monorepo', 'scaling', 'build-systems']
  },
  {
    id: 'git-010',
    cat: 'git',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Explain Git internals: objects, refs, and what actually happens on git commit.',
    a: `<p>Git is a <b>content-addressable key-value store</b> with a DAG of commits on top.</p>
<ul>
<li><b>blob</b> - file contents (no name), keyed by SHA-1 (SHA-256 optional) of the content.</li>
<li><b>tree</b> - a directory: list of (mode, name, blob/tree SHA).</li>
<li><b>commit</b> - pointer to a root tree + parent commit(s) + author/committer + message.</li>
<li><b>annotated tag</b> - object pointing to a commit with tagger, message, optional signature.</li>
<li><b>refs</b> - human names for SHAs: <code>refs/heads/main</code> is just a file containing a commit SHA. <b>A branch is a movable pointer</b>; HEAD is a symbolic ref to the current branch (or a SHA when detached).</li>
</ul>
<h4>git commit, step by step</h4>
<ol>
<li><code>git add</code> already wrote blobs into <code>.git/objects</code> and updated the index.</li>
<li>Commit builds tree objects from the index.</li>
<li>Writes a commit object (tree, parent = current HEAD).</li>
<li>Moves the current branch ref to the new commit SHA (and records it in reflog).</li>
</ol>
<pre>git cat-file -t HEAD ; git cat-file -p HEAD
git cat-file -p HEAD^{tree}
git rev-parse main ; cat .git/HEAD
git count-objects -vH ; git gc   # loose objects packed into packfiles with delta compression</pre>
<p>Consequences worth stating: identical files are stored once; changing any byte changes the SHA up the chain (integrity, tamper evidence); branching is O(1) (writing 41 bytes); rebase/cherry-pick must create new commits because parents are part of the hash.</p>`,
    diagram: { title: 'Git object model', flow: ['ref: main', 'commit', 'tree (root dir)', ['blob: file A', 'tree: subdir'], 'blob: file B'] },
    tips: ['Say a branch is just a pointer to a commit', 'Explain why rebase changes SHAs'],
    tags: ['internals', 'objects', 'refs']
  },
  {
    id: 'git-011',
    cat: 'git',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: A performance regression appeared somewhere in the last 300 commits on main. How do you find the culprit quickly?',
    a: `<p>Use <b>git bisect</b>, a binary search over history: 300 commits takes at most ceil(log2 300) = <b>9 steps</b>.</p>
<pre>git bisect start
git bisect bad HEAD
git bisect good v4.2.0            # last known good release
# git checks out the midpoint; test it, then:
git bisect good   |   git bisect bad   |   git bisect skip   (unbuildable)
git bisect reset                  # when done</pre>
<h4>Automate it</h4>
<pre>git bisect run ./perf-check.sh    # exit 0 = good, 1-124 = bad, 125 = skip
# perf-check.sh: build, run benchmark, fail if p95 &gt; threshold</pre>
<ul>
<li>For flaky/noisy perf tests, run the benchmark several times and compare medians against a threshold with margin.</li>
<li>Merge-heavy history: <code>git bisect start --first-parent</code> to bisect only merges into main (find the offending PR first, then bisect inside it).</li>
<li>Keep every commit on main buildable (squash/rebase discipline) - otherwise bisect hits lots of skips.</li>
<li>Alternatives before bisect: correlate the regression start time with deploy events in dashboards - deploy markers on Grafana often narrow it to one release.</li>
</ul>`,
    diagram: { title: 'git bisect', flow: ['mark bad (HEAD)', 'mark good (v4.2)', 'test midpoint', ['good: right half', 'bad: left half'], 'repeat ~log2(n)', 'first bad commit'] },
    tips: ['Do the log2 math (300 commits = ~9 steps)', 'Mention git bisect run for automation', 'Mention deploy markers in dashboards as a first narrowing step'],
    tags: ['bisect', 'debugging', 'scenario']
  },
  {
    id: 'git-012',
    cat: 'git',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Design the branch protection and merge policy for a repository used by 500 engineers with continuous deployment.',
    a: `<h4>Goals</h4>
<p>Main always green and deployable, high merge throughput, traceability for audit, minimal friction.</p>
<h4>Policy</h4>
<ul>
<li><b>Protected main</b>: no direct pushes, no force push, no deletion; changes only via MR/PR.</li>
<li><b>Reviews</b>: at least 1-2 approvals, <b>CODEOWNERS</b> required per path (platform, security-sensitive dirs need owners), dismiss stale approvals on new commits, author cannot approve own change (segregation of duties).</li>
<li><b>Required status checks</b>: build, unit/integration tests, lint, SAST/SCA/secret scan, IaC policy checks - must pass on the <i>merged result</i>.</li>
<li><b>Merge queue</b> (GitHub merge queue, GitLab merge trains, Bors/Mergify): with 500 engineers, "branch must be up to date" causes endless rebase races; a queue tests PRs speculatively in batches against the future main and merges in order.</li>
<li><b>Linear history</b>: squash or rebase merges; Conventional Commits for automated changelogs/semver.</li>
<li><b>Signed commits</b> (GPG/SSH/Sigstore gitsign) and verified identities, plus commit-to-ticket linkage for audit.</li>
<li><b>Release branches/tags</b> protected; only CI identity can create release tags.</li>
<li><b>Break-glass</b>: documented emergency bypass by a small admin group, audited and reviewed after the fact.</li>
</ul>
<p>Manage all of this <b>as code</b> (Terraform GitHub/GitLab providers, org rulesets) so every repo gets the same baseline and drift is detected.</p>`,
    tips: ['Merge queues are the key insight at this scale', 'Mention policies-as-code via Terraform/org rulesets'],
    followups: ['How do you keep CI time low enough for a merge queue?'],
    tags: ['branch-protection', 'governance', 'scale']
  },

  /* ===================== NETWORKING ===================== */
  {
    id: 'networking-001',
    cat: 'networking',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What happens when you type https://www.example.com into a browser and press Enter? Go as deep as you can.',
    a: `<ol>
<li><b>URL parsing + HSTS</b>: browser parses scheme/host/path; if the host is on the HSTS preload list it forces HTTPS.</li>
<li><b>DNS resolution</b>: browser cache, OS cache (systemd-resolved / nscd), <code>/etc/hosts</code>, then the configured recursive resolver, which walks root, .com TLD, example.com authoritative servers (unless cached by TTL). Possibly a CNAME to a CDN, resolved to an anycast edge IP close to the user. Happy Eyeballs races IPv6 and IPv4.</li>
<li><b>TCP handshake</b> (SYN, SYN-ACK, ACK) to port 443 - 1 RTT. (For HTTP/3, QUIC over UDP combines transport and TLS.)</li>
<li><b>TLS 1.3 handshake</b> - 1 RTT: ClientHello with SNI + ALPN (h2) + key share; server returns cert chain, key share; client validates the chain to a trusted root, hostname and expiry/revocation; session keys derived (ECDHE, forward secrecy).</li>
<li><b>HTTP request</b>: <code>GET / HTTP/2</code> with headers, cookies.</li>
<li><b>Server side path</b>: CDN edge (cache hit returns immediately) then WAF, then L7 load balancer (TLS termination, routing by host/path), then reverse proxy/ingress, then app server, which may hit caches (Redis) and databases.</li>
<li><b>Response</b>: status, headers (Cache-Control, Set-Cookie), compressed body (gzip/brotli).</li>
<li><b>Rendering</b>: parse HTML into DOM, fetch CSS/JS/images (multiplexed over the same h2 connection), build CSSOM, render tree, layout, paint, composite; JS execution may trigger more API calls.</li>
</ol>
<p>Under the hood at each hop: ARP for the default gateway MAC, routing via the ISP and BGP, NAT at the home router, TCP congestion control (slow start) affecting the first bytes.</p>`,
    diagram: { title: 'URL to page', flow: ['DNS lookup', 'TCP handshake', 'TLS handshake', 'HTTP request', ['CDN / WAF', 'LB / App'], 'Render page'] },
    tips: ['Structure the answer by layers and hops, then go deep where the interviewer shows interest', 'Mention CDN, LB, TLS termination - the DevOps-relevant parts'],
    followups: ['Where would you look if the page is slow?', 'How does a CDN decide which edge to serve from?'],
    tags: ['http', 'dns', 'tls', 'fundamentals']
  },
  {
    id: 'networking-002',
    cat: 'networking',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain the OSI and TCP/IP models and how you use them when troubleshooting.',
    a: `<table>
<tr><th>OSI</th><th>TCP/IP</th><th>Examples</th><th>Troubleshooting tools</th></tr>
<tr><td>7 Application</td><td rowspan="3">Application</td><td>HTTP, DNS, gRPC, SMTP</td><td>curl -v, dig, app logs</td></tr>
<tr><td>6 Presentation</td><td>TLS, encoding, compression</td><td>openssl s_client</td></tr>
<tr><td>5 Session</td><td>Sessions, RPC</td><td>-</td></tr>
<tr><td>4 Transport</td><td>Transport</td><td>TCP, UDP, QUIC; ports</td><td>ss, nc, tcpdump</td></tr>
<tr><td>3 Network</td><td>Internet</td><td>IP, ICMP, routing</td><td>ping, ip route, traceroute, mtr</td></tr>
<tr><td>2 Data link</td><td rowspan="2">Link</td><td>Ethernet, MAC, ARP, VLAN</td><td>ip neigh, ethtool</td></tr>
<tr><td>1 Physical</td><td>Cables, NIC, signal</td><td>ethtool, link lights</td></tr>
</table>
<p>Use it as a <b>systematic troubleshooting method</b>: work bottom-up (is the interface up, is there a route, does the port answer, does TLS succeed, does the app respond correctly) or top-down from the error message. It also frames load balancer discussions (L4 vs L7) and firewall rules (L3/L4 security groups vs L7 WAF).</p>
<pre>curl -v https://api.example.com/health   # DNS, TCP connect, TLS, HTTP all in one view
curl -w '%{time_namelookup} %{time_connect} %{time_appconnect} %{time_starttransfer}\\n' -o /dev/null -s https://site</pre>`,
    tips: ['Show how you use the model practically, not just recite it', 'curl -w timing breakdown is a strong practical touch'],
    tags: ['osi', 'tcp-ip', 'troubleshooting']
  },
  {
    id: 'networking-003',
    cat: 'networking',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain the TCP three-way handshake, connection teardown and TIME_WAIT.',
    a: `<h4>Handshake</h4>
<ol>
<li>Client sends <b>SYN</b> with initial sequence number x (state SYN_SENT).</li>
<li>Server replies <b>SYN-ACK</b>: its ISN y, ack = x+1 (SYN_RECV; half-open connection in the SYN queue).</li>
<li>Client sends <b>ACK</b> = y+1; both ESTABLISHED; connection moves to the accept queue until the app calls <code>accept()</code>.</li>
</ol>
<p>Costs 1 RTT before data can flow - why connection reuse (keep-alive, pooling) matters.</p>
<h4>Teardown (4-way)</h4>
<p>FIN, ACK, FIN, ACK (each side closes its direction independently). The side that closes first enters <b>TIME_WAIT</b> for 2 x MSL (60 s on Linux) to absorb delayed packets and ensure the final ACK arrives.</p>
<h4>Operational relevance</h4>
<ul>
<li>Many TIME_WAIT sockets on a client calling the same destination can exhaust ephemeral ports (<code>net.ipv4.ip_local_port_range</code>, default 32768-60999 = ~28k). Fix with connection pooling/keep-alive; <code>tcp_tw_reuse=1</code> helps outbound. Never use the removed <code>tcp_tw_recycle</code>.</li>
<li>Many CLOSE_WAIT = <b>your application</b> is not closing sockets (bug/leak).</li>
<li>SYN flood: fills SYN queue; mitigated with SYN cookies (<code>tcp_syncookies</code>). Accept queue overflow: raise <code>somaxconn</code> and listen backlog.</li>
<li>RST = connection refused / aborted.</li>
</ul>
<pre>ss -tan state time-wait | wc -l
ss -s
ss -ltn    # Recv-Q on a LISTEN socket = accept queue backlog</pre>`,
    diagram: { title: 'TCP 3-way handshake', flow: ['Client: SYN (seq=x)', 'Server: SYN-ACK', 'Client: ACK (y+1)', 'ESTABLISHED'] },
    tips: ['Explain CLOSE_WAIT means app bug, TIME_WAIT is normal', 'Link handshake cost to connection pooling'],
    followups: ['Why does TIME_WAIT exist?', 'What is TCP slow start?'],
    tags: ['tcp', 'handshake', 'sockets']
  },
  {
    id: 'networking-004',
    cat: 'networking',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Walk through DNS resolution in detail. What record types and DNS pitfalls should a DevOps engineer know?',
    a: `<h4>Resolution path for api.example.com</h4>
<ol>
<li>Application calls <code>getaddrinfo()</code>; OS checks <code>/etc/nsswitch.conf</code> order: <code>/etc/hosts</code>, local cache (systemd-resolved, nscd).</li>
<li>Stub resolver queries the recursive resolver in <code>/etc/resolv.conf</code> (corporate DNS, VPC resolver at .2, 8.8.8.8, CoreDNS in k8s).</li>
<li>Recursive resolver (if not cached): root servers return .com NS, then TLD servers return example.com NS, then authoritative server returns the answer.</li>
<li>Answer is cached at each layer for its <b>TTL</b>.</li>
</ol>
<h4>Records</h4>
<p>A / AAAA (IPv4/6), CNAME (alias - not allowed at zone apex, hence ALIAS/ANAME/Route 53 alias records), MX, TXT (SPF, DKIM, domain verification), NS, SOA (serial, negative-caching TTL), SRV (service discovery), PTR (reverse), CAA (which CAs may issue certs).</p>
<h4>Pitfalls</h4>
<ul>
<li><b>TTL planning for migrations</b>: lower TTL (e.g. 3600 to 60) at least one old-TTL period <i>before</i> a cutover.</li>
<li><b>Negative caching</b>: an NXDOMAIN is cached for the SOA minimum - querying a record before creating it can "break" it for a while.</li>
<li>Clients that ignore TTL (old JVMs caching forever: <code>networkaddress.cache.ttl</code>).</li>
<li><b>Kubernetes ndots:5</b>: external names get several search-domain lookups first - latency and load on CoreDNS; use FQDN with trailing dot or tune ndots; NodeLocal DNSCache.</li>
<li>Split-horizon DNS (private vs public zones) confusion; conntrack races on UDP DNS causing 5 s timeouts.</li>
</ul>
<pre>dig api.example.com +trace
dig @8.8.8.8 example.com A +short ; dig -x 1.2.3.4
dig example.com SOA ; resolvectl status</pre>`,
    diagram: { title: 'DNS resolution', flow: ['App / OS cache', 'Recursive resolver', 'Root (.)', 'TLD (.com)', 'Authoritative NS', 'Answer + TTL cache'] },
    tips: ['Mention TTL lowering before migrations and negative caching', 'Kubernetes ndots:5 shows hands-on depth'],
    followups: ['Why can CNAME not be at the zone apex?', 'How would you debug intermittent DNS timeouts in Kubernetes?'],
    tags: ['dns', 'resolution', 'kubernetes']
  },
  {
    id: 'networking-005',
    cat: 'networking',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Explain the TLS handshake (1.2 vs 1.3). How do certificate chains, SNI and forward secrecy work, and how do you debug TLS issues?',
    a: `<h4>TLS 1.3 (1-RTT)</h4>
<ol>
<li><b>ClientHello</b>: supported ciphers, <b>key share</b> (ECDHE public key, e.g. X25519), <b>SNI</b> (hostname so the server picks the right cert), <b>ALPN</b> (h2/http/1.1).</li>
<li><b>ServerHello</b>: chosen cipher + its key share. Both derive the handshake secret now, so everything after is <b>encrypted</b> - including the certificate.</li>
<li>Server sends Certificate, CertificateVerify (signature proving it owns the private key), Finished.</li>
<li>Client validates chain, sends Finished; application data flows. Total: 1 RTT (TLS 1.2 needed 2 RTT).</li>
</ol>
<p><b>0-RTT</b> resumption (PSK) lets clients send data immediately but it is <b>replayable</b> - only for idempotent requests.</p>
<h4>Differences from 1.2</h4>
<ul>
<li>Removed RSA key exchange, static DH, CBC, SHA-1, RC4, renegotiation; only AEAD ciphers (AES-GCM, ChaCha20-Poly1305).</li>
<li><b>Forward secrecy mandatory</b>: ephemeral ECDHE keys per session, so stealing the server's private key later cannot decrypt recorded traffic (with RSA key exchange in 1.2 it could).</li>
</ul>
<h4>Certificate chain</h4>
<p>Leaf cert (signed by) intermediate CA (signed by) root CA in the client trust store. Server must send leaf + intermediates; a missing intermediate works in browsers (AIA fetching) but breaks curl/Java clients - a classic outage.</p>
<h4>Debugging</h4>
<pre>openssl s_client -connect api.example.com:443 -servername api.example.com -showcerts
openssl x509 -in cert.pem -noout -subject -issuer -dates -ext subjectAltName
curl -vI https://api.example.com
nmap --script ssl-enum-ciphers -p 443 host</pre>
<p>Common failures: expired cert (automate with cert-manager / ACME, alert at 30 days), hostname not in SAN, missing intermediate, clock skew, client trust store missing private CA, SNI not sent by old clients, TLS version/cipher mismatch.</p>`,
    diagram: { title: 'TLS 1.3 handshake', flow: ['ClientHello + KeyShare', 'ServerHello + KeyShare', ['Cert (encrypted)', 'CertVerify'], 'Finished (both)', 'Encrypted data'] },
    tips: ['Point out 1-RTT vs 2-RTT and mandatory forward secrecy', 'Mention missing intermediate certs and cert expiry automation from real outages'],
    followups: ['How does mTLS differ?', 'What is OCSP stapling?'],
    tags: ['tls', 'security', 'certificates', 'handshake']
  },
  {
    id: 'networking-006',
    cat: 'networking',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Compare HTTP/1.1, HTTP/2 and HTTP/3. What problems does each solve?',
    a: `<table>
<tr><th></th><th>HTTP/1.1</th><th>HTTP/2</th><th>HTTP/3</th></tr>
<tr><td>Transport</td><td>TCP</td><td>TCP (TLS in practice)</td><td>QUIC over UDP (TLS 1.3 built in)</td></tr>
<tr><td>Format</td><td>Text</td><td>Binary frames</td><td>Binary frames</td></tr>
<tr><td>Concurrency</td><td>One request at a time per connection (pipelining unusable) - browsers open ~6 connections/host</td><td>Multiplexed streams over one connection</td><td>Independent streams</td></tr>
<tr><td>Head-of-line blocking</td><td>At HTTP level</td><td>Solved at HTTP level, but <b>TCP-level HOL</b> remains: one lost packet stalls all streams</td><td>Solved - loss affects only its stream</td></tr>
<tr><td>Headers</td><td>Repeated plain text</td><td>HPACK compression</td><td>QPACK</td></tr>
<tr><td>Handshake</td><td>TCP + TLS = 2-3 RTT</td><td>Same</td><td>1 RTT, 0-RTT resumption</td></tr>
<tr><td>Other</td><td>-</td><td>Server push (deprecated), stream priorities</td><td>Connection migration (connection ID survives Wi-Fi to 4G change)</td></tr>
</table>
<h4>DevOps implications</h4>
<ul>
<li>HTTP/2 makes domain sharding and sprite/bundling hacks counter-productive.</li>
<li><b>gRPC uses HTTP/2</b>: long-lived multiplexed connections break naive L4 load balancing (all requests stick to one backend) - need L7 (Envoy, service mesh) or client-side LB.</li>
<li>HTTP/3 requires UDP 443 open through firewalls/LBs; browsers discover it via <code>Alt-Svc</code> header and fall back to h2.</li>
<li>Many setups terminate h2/h3 at the edge (CDN/LB) and talk HTTP/1.1 to backends.</li>
</ul>`,
    tips: ['Explain TCP head-of-line blocking as the reason for QUIC', 'The gRPC + L4 LB imbalance point is a strong senior signal'],
    tags: ['http', 'http2', 'quic', 'grpc']
  },
  {
    id: 'networking-007',
    cat: 'networking',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'L4 vs L7 load balancing - how do they work, and when do you choose each?',
    a: `<table>
<tr><th></th><th>L4 (transport)</th><th>L7 (application)</th></tr>
<tr><td>Decision based on</td><td>IP, port, protocol (5-tuple)</td><td>HTTP host, path, headers, cookies, gRPC method</td></tr>
<tr><td>Connection</td><td>Passes through / NAT, often preserves client IP; one client connection maps to one backend connection</td><td>Terminates client connection (and usually TLS), opens new connections to backends</td></tr>
<tr><td>Performance</td><td>Very high throughput, low latency, millions of conn/s</td><td>More CPU (parsing, TLS)</td></tr>
<tr><td>Features</td><td>TCP/UDP any protocol, static IPs</td><td>Path routing, header rewrite, WAF, auth, retries, canary weights, per-request balancing</td></tr>
<tr><td>Examples</td><td>AWS NLB, GCP passthrough NLB, IPVS, MetalLB</td><td>AWS ALB, GCP HTTPS LB, Envoy, NGINX, HAProxy (http mode), Istio</td></tr>
</table>
<h4>Algorithms</h4>
<p>Round robin, least connections, least outstanding requests (good for variable request cost), consistent hashing (cache affinity), weighted (canaries). Health checks: active (probe /healthz) and passive (outlier detection).</p>
<h4>Choosing</h4>
<ul>
<li>L4: non-HTTP protocols (databases, MQTT, game UDP), extreme throughput, need static IPs or client IP preservation, TLS passthrough for end-to-end encryption.</li>
<li>L7: microservices routing, gRPC/HTTP2 (per-request balancing), WAF, auth offload, canary/blue-green traffic splitting.</li>
<li>Common pattern: L4 in front (static IP, DDoS absorption) then L7 proxies/ingress behind it.</li>
</ul>
<p>Client IP behind L7: <code>X-Forwarded-For</code>; behind L4 with proxies: PROXY protocol.</p>`,
    diagram: { title: 'Typical LB layering', flow: ['Client', 'L4 LB (NLB)', 'L7 proxy / Ingress', ['/api: svc A', '/web: svc B'], 'Pods'] },
    tips: ['Explain L7 terminates connections and can balance per request', 'Mention X-Forwarded-For / PROXY protocol for client IP'],
    followups: ['How does sticky session work and why avoid it?', 'What is connection draining?'],
    tags: ['load-balancing', 'l4', 'l7', 'proxy']
  },
  {
    id: 'networking-008',
    cat: 'networking',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'CIDR and subnetting: how many hosts in a /26? Split 10.0.0.0/16 into subnets for 3 AZs with public and private tiers.',
    a: `<p>CIDR prefix /n means the first n bits are network; host addresses = 2^(32-n). Usable = total - 2 (network + broadcast) on traditional networks; <b>AWS reserves 5</b> per subnet (network, VPC router .1, DNS .2, future .3, broadcast); Azure also reserves 5; GCP reserves 4.</p>
<table>
<tr><th>Prefix</th><th>Mask</th><th>Addresses</th><th>Usable (classic)</th><th>Usable (AWS)</th></tr>
<tr><td>/16</td><td>255.255.0.0</td><td>65,536</td><td>65,534</td><td>65,531</td></tr>
<tr><td>/20</td><td>255.255.240.0</td><td>4,096</td><td>4,094</td><td>4,091</td></tr>
<tr><td>/24</td><td>255.255.255.0</td><td>256</td><td>254</td><td>251</td></tr>
<tr><td>/26</td><td>255.255.255.192</td><td>64</td><td>62</td><td>59</td></tr>
<tr><td>/28</td><td>255.255.255.240</td><td>16</td><td>14</td><td>11</td></tr>
</table>
<h4>Splitting 10.0.0.0/16</h4>
<p>Private subnets need most IPs (pods/nodes), public need few (LBs, NAT gateways). Using /19 for private (8,192 each) and /22 for public:</p>
<pre>Private AZ-a 10.0.0.0/19    (10.0.0.0  - 10.0.31.255)
Private AZ-b 10.0.32.0/19   (10.0.32.0 - 10.0.63.255)
Private AZ-c 10.0.64.0/19   (10.0.64.0 - 10.0.95.255)
Public  AZ-a 10.0.96.0/22
Public  AZ-b 10.0.100.0/22
Public  AZ-c 10.0.104.0/22
Remaining 10.0.108.0 - 10.0.255.255 reserved for growth (DB tier, new AZ)</pre>
<p>Quick math tricks: each prefix bit halves the block; the block size in the interesting octet = 256 - mask octet (/26: 256-192 = 64, so subnets start at .0, .64, .128, .192). Checking membership: 10.0.37.5 is in 10.0.32.0/19 because 37 lies in the 32-63 block.</p>
<p>Plan for Kubernetes: with VPC-native pod IPs (AWS VPC CNI, GKE alias IPs) pods consume subnet IPs fast - size generously and never overlap with on-prem or peered VPC ranges.</p>`,
    tips: ['Do the math quickly and mention AWS reserving 5 IPs', 'Leave room for growth and avoid overlap with peered networks'],
    followups: ['Is 10.0.37.5 in 10.0.32.0/20?', 'Why do Kubernetes clusters run out of IPs?'],
    tags: ['cidr', 'subnetting', 'vpc']
  },
  {
    id: 'networking-009',
    cat: 'networking',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Explain NAT (SNAT, DNAT, PAT) and how it differs from forward and reverse proxies.',
    a: `<h4>NAT (L3/L4, rewrites packet headers)</h4>
<ul>
<li><b>SNAT</b>: rewrite source IP - private instances reaching the internet via a NAT gateway / home router. With <b>PAT</b> (masquerade) many hosts share one public IP, distinguished by source port: ~64k ports per destination IP:port tuple, so heavy egress to one endpoint can hit <b>port exhaustion</b> (AWS NAT GW: 55k simultaneous connections per unique destination; add IPs or use VPC endpoints).</li>
<li><b>DNAT</b>: rewrite destination IP/port - port forwarding, Kubernetes Services (kube-proxy iptables/IPVS DNATs ClusterIP to pod IP), L4 load balancers.</li>
<li>State is tracked in <b>conntrack</b>; a full conntrack table (<code>nf_conntrack: table full, dropping packet</code>) drops new connections.</li>
</ul>
<pre>iptables -t nat -L -n -v
conntrack -S ; sysctl net.netfilter.nf_conntrack_max</pre>
<h4>Proxies (L7, terminate connections)</h4>
<ul>
<li><b>Forward proxy</b>: acts on behalf of <i>clients</i> going out (Squid, corporate egress proxy) - egress filtering, caching, auditing. Clients are configured with <code>HTTP_PROXY/HTTPS_PROXY/NO_PROXY</code>; HTTPS uses CONNECT tunnels unless TLS interception.</li>
<li><b>Reverse proxy</b>: acts on behalf of <i>servers</i> (NGINX, Envoy, HAProxy, CDN, ingress) - TLS termination, routing, caching, rate limiting, hiding backends.</li>
<li><b>Transparent proxy</b>: intercepts without client config (iptables REDIRECT/TPROXY - how Istio sidecars capture traffic).</li>
</ul>
<p>Key difference: NAT is transparent to the application and works at packet level for any protocol; a proxy understands the protocol and creates two separate connections, enabling L7 features (and adding latency).</p>`,
    tips: ['Mention SNAT port exhaustion on NAT gateways and conntrack', 'Forward = client side, reverse = server side - say it crisply'],
    followups: ['How does NO_PROXY bite people in Kubernetes?'],
    tags: ['nat', 'proxy', 'conntrack']
  },
  {
    id: 'networking-010',
    cat: 'networking',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: Users see intermittent 502 and 504 errors from your load balancer. How do you troubleshoot?',
    a: `<p>First, know the semantics: <b>502 Bad Gateway</b> = the LB/proxy got an invalid or no response from the backend (connection reset, refused, closed early). <b>504 Gateway Timeout</b> = backend did not respond within the LB timeout. 503 = no healthy backends / overload.</p>
<h4>Steps</h4>
<ol>
<li><b>Scope</b>: % of requests, which paths/backends/AZs, since when, correlate with deploys, scaling events or traffic spikes.</li>
<li><b>LB metrics and access logs</b>: e.g. ALB <code>HTTPCode_ELB_502</code> vs <code>HTTPCode_Target_5XX</code> (who generated the error?), <code>target_processing_time</code>, <code>error_reason</code> in logs; NGINX <code>upstream_status</code>, <code>upstream_response_time</code>.</li>
<li><b>Classic 502 cause - keep-alive mismatch</b>: backend idle timeout shorter than the LB idle timeout (e.g. Node.js default 5 s vs ALB 60 s). The backend closes an idle connection exactly as the LB reuses it, giving a reset and a 502. Fix: backend keep-alive timeout &gt; LB idle timeout.</li>
<li><b>Deploy-related 502s</b>: pods killed before being removed from LB targets. Fix: readiness probes, preStop sleep (5-15 s) + graceful SIGTERM handling, connection draining / deregistration delay.</li>
<li><b>504s</b>: slow backends - check app latency p99, DB slow queries, thread/connection pool exhaustion, downstream dependencies; align timeouts across layers (client &gt; LB &gt; app &gt; DB) and add circuit breakers.</li>
<li><b>Capacity</b>: CPU throttling (container limits), OOMKills, autoscaling lag, max connections on backend, SNAT port exhaustion.</li>
<li><b>Health checks</b>: flapping targets - too aggressive thresholds or health endpoint depending on downstreams.</li>
</ol>`,
    diagram: { title: '502/504 triage', flow: ['Scope + timeline', 'LB vs target 5xx', ['502: resets/deploys', '504: slow backend'], 'Timeouts alignment', 'Fix + verify'] },
    tips: ['Explain 502 vs 504 precisely', 'Keep-alive timeout mismatch and graceful shutdown are the senior-level answers', 'Correlate with deploys/scaling events'],
    followups: ['How do you implement graceful shutdown on Kubernetes?', 'How should timeouts be layered?'],
    tags: ['load-balancing', 'troubleshooting', 'scenario', 'http']
  },
  {
    id: 'networking-011',
    cat: 'networking',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: Under peak load, a service calling a third-party API starts failing with "cannot assign requested address" and connection timeouts. Diagnose and fix.',
    a: `<p><code>EADDRNOTAVAIL</code> ("cannot assign requested address") on <code>connect()</code> means <b>ephemeral port exhaustion</b>: every outbound connection to the same destination IP:port needs a unique local port, and they are all used (many in TIME_WAIT).</p>
<h4>Confirm</h4>
<pre>ss -s
ss -tan state time-wait dst 203.0.113.10 | wc -l
sysctl net.ipv4.ip_local_port_range      # default 32768 60999 = 28,232 ports
# at 500 new conn/s with 60s TIME_WAIT: 30,000 sockets - exhausted
dmesg | grep conntrack                   # also check conntrack table
# behind a NAT gateway: check its ErrorPortAllocation metric (AWS)</pre>
<h4>Root cause</h4>
<p>Almost always the client opens a <b>new connection per request</b> (no keep-alive / pooling, or <code>Connection: close</code>), so each request leaves a socket in TIME_WAIT for 60 s.</p>
<h4>Fixes, in order of preference</h4>
<ol>
<li><b>Connection pooling + keep-alive</b> in the HTTP client (reuse one HTTP client instance; size pool appropriately). Turns 500 conn/s into a few dozen persistent connections.</li>
<li>Use HTTP/2 to multiplex requests over fewer connections.</li>
<li>Kernel tuning as mitigation: widen <code>ip_local_port_range</code> to 1024-65535, <code>net.ipv4.tcp_tw_reuse=1</code> (safe for outbound with timestamps).</li>
<li>Scale source IPs: more NAT gateway IPs / egress IPs, more pods spread across nodes.</li>
<li>Resilience: timeouts, retries with exponential backoff + jitter (retries without backoff make it worse), circuit breaker, bulkhead per dependency.</li>
</ol>`,
    diagram: { title: 'Port exhaustion analysis', flow: ['EADDRNOTAVAIL', 'ss: TIME_WAIT count', 'New conn per request?', ['Pool + keep-alive', 'tw_reuse / ports'], 'More egress IPs'] },
    tips: ['Name ephemeral port exhaustion and do the math', 'Lead with connection pooling, not sysctl hacks', 'Mention NAT gateway port allocation limits'],
    followups: ['Why not just lower the TIME_WAIT duration?'],
    tags: ['tcp', 'performance', 'scenario', 'nat']
  },
  {
    id: 'networking-012',
    cat: 'networking',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Design an IP addressing and connectivity plan for a multi-region, multi-account cloud estate connected to on-premises.',
    a: `<h4>Principles</h4>
<ul>
<li><b>No overlapping CIDRs</b> anywhere you may ever route between (on-prem, all VPCs/VNets, partner links, VPN pools, Kubernetes pod/service ranges). Overlap forces NAT hacks forever.</li>
<li><b>Hierarchical, summarisable allocation</b>: e.g. 10.0.0.0/8 split into a /12 per region, a /16 per environment within a region, /20-/22 per workload VPC. Summary routes keep route tables small and make firewall rules readable.</li>
<li><b>Central IPAM</b> as source of truth (AWS VPC IPAM, Azure IPAM, NetBox, Infoblox) with Terraform allocating from pools automatically - no spreadsheets.</li>
<li>Consider <b>RFC 6598 100.64.0.0/10</b> or non-routable secondary ranges for Kubernetes pods (custom networking), so pods do not consume scarce routable space.</li>
</ul>
<h4>Connectivity</h4>
<ul>
<li><b>Hub-and-spoke</b>: Transit Gateway / Azure Virtual WAN / GCP NCC per region; spokes attach; inter-region peering between hubs. Avoid full-mesh VPC peering (n^2, non-transitive).</li>
<li>On-prem via redundant Direct Connect / ExpressRoute / Interconnect (2 locations) with BGP, plus site-to-site VPN as backup.</li>
<li>Segmentation by route tables (prod cannot route to dev), centralised egress (NAT + firewall/proxy inspection) and centralised ingress where required.</li>
<li><b>DNS</b>: hybrid resolution - Route 53 Resolver endpoints / Azure DNS Private Resolver forwarding to on-prem and vice versa; private hosted zones shared across accounts.</li>
<li>PrivateLink / Private Service Connect for service exposure across accounts with overlapping ranges or for SaaS.</li>
</ul>
<p>Document a growth model: number of regions x environments x workloads x expected IPs per workload, with 2-4x headroom.</p>`,
    tips: ['Lead with "no overlap" and central IPAM', 'Hub-and-spoke over mesh peering; mention hybrid DNS', 'Mention 100.64/10 for pod ranges'],
    followups: ['How do you handle a merger with overlapping 10.0.0.0/16 networks?'],
    tags: ['architecture', 'ipam', 'hybrid', 'vpc']
  },

  /* ===================== SECURITY ===================== */
  {
    id: 'security-001',
    cat: 'security',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What is DevSecOps and what does "shift-left" mean in practice?',
    a: `<p><b>DevSecOps</b> makes security a shared responsibility integrated into every stage of delivery, automated in the pipeline, instead of a gate at the end run by a separate team. <b>Shift-left</b> means finding issues as early as possible, where they are cheapest to fix - a vulnerability caught in the IDE costs minutes; in production it costs an incident.</p>
<h4>In practice, by stage</h4>
<ul>
<li><b>Plan</b>: threat modelling (STRIDE) for new features, security requirements as acceptance criteria.</li>
<li><b>Code</b>: IDE plugins, pre-commit secret scanning, secure coding guidelines, peer review.</li>
<li><b>Build/CI</b>: SAST, SCA (dependency CVEs, licences), IaC scanning (Checkov, tfsec/Trivy, KICS), container image scanning, SBOM generation, artifact signing.</li>
<li><b>Test</b>: DAST against staging, API fuzzing.</li>
<li><b>Deploy</b>: admission policies (Kyverno/OPA Gatekeeper), signature verification, secrets from a vault.</li>
<li><b>Run</b> ("shift-right"): runtime detection (Falco, GuardDuty), WAF, continuous compliance (CSPM), vulnerability rescans of running images.</li>
</ul>
<p>Make it work culturally: fast, low-noise tooling (fail builds only on high/critical with fix available), security champions in each team, paved-road templates where the secure way is the default, and metrics like mean time to remediate.</p>`,
    tips: ['Mention developer experience - noisy tools get ignored', 'Shift-left plus shift-right, not one or the other'],
    followups: ['How do you handle false positives at scale?'],
    tags: ['devsecops', 'shift-left', 'culture']
  },
  {
    id: 'security-002',
    cat: 'security',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain SAST, DAST, SCA and IAST. Where does each fit in the pipeline?',
    a: `<table>
<tr><th>Type</th><th>What it analyses</th><th>Finds</th><th>When</th><th>Tools</th></tr>
<tr><td><b>SAST</b> (static)</td><td>Source code / bytecode without running it</td><td>SQL injection patterns, XSS, hardcoded secrets, insecure APIs</td><td>Every commit/MR</td><td>SonarQube, Semgrep, CodeQL, Checkmarx, Fortify</td></tr>
<tr><td><b>SCA</b></td><td>Third-party dependencies and licences</td><td>Known CVEs (log4j), licence violations (GPL)</td><td>Every build + continuously (new CVEs appear for old code)</td><td>Snyk, Dependabot, Renovate, OWASP Dependency-Check, Trivy, Grype</td></tr>
<tr><td><b>DAST</b> (dynamic)</td><td>Running app from outside (black box)</td><td>Runtime issues: misconfig, auth flaws, injection, headers</td><td>Staging after deploy; nightly</td><td>OWASP ZAP, Burp Suite</td></tr>
<tr><td><b>IAST</b></td><td>Agent inside running app during tests</td><td>Vulns with exact code location, fewer false positives</td><td>During integration/QA tests</td><td>Contrast, Seeker</td></tr>
</table>
<ul>
<li>SAST: early and cheap, but false positives and no runtime context.</li>
<li>DAST: realistic, language-agnostic, but late, slower, and limited coverage.</li>
<li>SCA often gives the best ROI: 70-90% of a modern app's code is open source dependencies.</li>
<li>Complement with secret scanning, IaC scanning, container scanning and pen tests.</li>
</ul>`,
    tips: ['Note SCA must run continuously, not just at build', 'Discuss false positive management and break-the-build thresholds'],
    tags: ['sast', 'dast', 'sca', 'pipeline']
  },
  {
    id: 'security-003',
    cat: 'security',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you manage secrets in a modern CI/CD and Kubernetes environment?',
    a: `<h4>Principles</h4>
<ul>
<li>Never in Git, images, or plain CI variables visible in logs. Centralise in a secrets manager: <b>HashiCorp Vault</b>, AWS Secrets Manager / SSM, Azure Key Vault, GCP Secret Manager.</li>
<li><b>Identity-based access, no secret zero</b>: workloads authenticate with their platform identity (Kubernetes service account JWT, IAM role / IRSA / Workload Identity, CI OIDC token) instead of a bootstrap password.</li>
<li><b>Short-lived and dynamic</b>: Vault database engine issues per-pod DB credentials with a TTL (e.g. 1 h) and revokes them; cloud STS credentials instead of access keys.</li>
<li><b>Rotation</b> automated; audit every read; least privilege per secret path.</li>
<li>Encryption at rest with KMS (envelope encryption) - e.g. Kubernetes etcd encryption for Secret objects, which are only base64 by default.</li>
</ul>
<h4>Kubernetes delivery patterns</h4>
<ul>
<li><b>External Secrets Operator</b>: syncs from the cloud secret manager into k8s Secrets (GitOps-friendly; Git holds only references).</li>
<li><b>Secrets Store CSI Driver</b>: mounts secrets as files directly from the vault, optionally without creating k8s Secrets.</li>
<li><b>Vault Agent injector</b>: sidecar renders and renews secrets.</li>
<li><b>Sealed Secrets / SOPS</b>: encrypted secrets committed to Git, decrypted in-cluster or at deploy.</li>
</ul>
<h4>CI/CD</h4>
<p>Use OIDC federation (GitHub Actions / GitLab id_tokens to AWS/Azure/GCP) to get short-lived cloud credentials per job, scoped by repo + branch claims; mask secrets in logs; protected variables only on protected branches.</p>
<p>Prefer files over environment variables (env vars leak via <code>/proc/&lt;pid&gt;/environ</code>, crash dumps, child processes and debug endpoints).</p>`,
    diagram: { title: 'Dynamic secret flow', flow: ['Pod SA token', 'Vault k8s auth', 'Policy check', 'Dynamic DB cred (TTL)', 'App connects', 'Auto revoke'] },
    tips: ['Mention dynamic, short-lived credentials and identity-based auth', 'Point out k8s Secrets are only base64 - enable KMS encryption', 'OIDC from CI to cloud instead of static keys'],
    followups: ['What is the secret zero problem?', 'How would you rotate a database password with zero downtime?'],
    tags: ['secrets', 'vault', 'kubernetes', 'oidc']
  },
  {
    id: 'security-004',
    cat: 'security',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What is software supply chain security? Explain SBOMs, artifact signing with cosign, and SLSA.',
    a: `<p>Attacks increasingly target the build and dependency chain rather than the app: SolarWinds (compromised build system), Codecov (tampered CI script), xz-utils (malicious maintainer backdoor), dependency confusion and typosquatting on npm/PyPI.</p>
<h4>Building blocks</h4>
<ul>
<li><b>SBOM</b> (SPDX or CycloneDX): inventory of every component and version in an artifact. Generated at build (Syft, Trivy, BuildKit), stored/attested with the image. Lets you answer "are we affected by CVE-X?" in minutes.</li>
<li><b>Signing with Sigstore cosign</b>: sign images by digest; <b>keyless</b> mode uses the CI's OIDC identity to get a short-lived cert from Fulcio and records the signature in the Rekor transparency log - no long-lived signing keys to protect.</li>
<li><b>Provenance attestations</b> (in-toto/SLSA format): who built what, from which commit, with which builder.</li>
<li><b>Verification at deploy</b>: admission controller (Kyverno verifyImages, Sigstore policy-controller, Connaisseur) rejects unsigned images or ones not built by your pipeline.</li>
</ul>
<pre>syft registry.example.com/app@sha256:abc... -o cyclonedx-json &gt; sbom.json
cosign sign --yes registry.example.com/app@sha256:abc...        # keyless via OIDC
cosign attest --yes --type cyclonedx --predicate sbom.json registry.example.com/app@sha256:abc...
cosign verify registry.example.com/app@sha256:abc... \\
  --certificate-identity-regexp 'https://github.com/org/app/.*' \\
  --certificate-oidc-issuer https://token.actions.githubusercontent.com</pre>
<h4>SLSA levels (v1.0 build track)</h4>
<p>L1: provenance exists. L2: hosted build platform, signed provenance. L3: hardened, isolated builds where provenance cannot be forged by the build steps.</p>
<p>Plus: pin dependencies by hash/lockfiles, private registry proxy (Artifactory/Nexus), reference images by digest not tag, pin CI actions to SHAs, OpenSSF Scorecard for dependencies.</p>`,
    diagram: { title: 'Supply chain controls', flow: ['Signed commits', 'Hermetic build', ['SBOM (syft)', 'Provenance'], 'cosign sign', 'Registry', 'Admission verify'] },
    tips: ['Cite a real attack (SolarWinds, xz, Codecov)', 'Keyless signing + verification at admission is the full loop', 'Reference images by digest'],
    followups: ['How do you protect against dependency confusion?', 'What does Rekor give you?'],
    tags: ['supply-chain', 'sbom', 'cosign', 'slsa']
  },
  {
    id: 'security-005',
    cat: 'security',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Design a secure CI/CD pipeline. What controls do you put at each stage, and how do you secure the pipeline itself?',
    a: `<h4>Security in the pipeline</h4>
<ol>
<li><b>Pre-merge</b>: secret scanning, SAST, SCA, IaC scan, lint, unit tests, required reviews + CODEOWNERS.</li>
<li><b>Build</b>: minimal base images, reproducible builds, image scan (Trivy/Grype) failing on critical-with-fix, SBOM, sign + provenance.</li>
<li><b>Test</b>: DAST/API scan in ephemeral env, integration tests.</li>
<li><b>Deploy</b>: policy-as-code gates (OPA/Conftest on Terraform plans, Kyverno in-cluster), signature verification, approvals for prod recorded in audit log.</li>
<li><b>Runtime</b>: continuous image rescans, runtime detection, drift detection.</li>
</ol>
<h4>Security <i>of</i> the pipeline (often forgotten - CI is a high-value target with prod credentials)</h4>
<ul>
<li><b>No long-lived cloud credentials</b>: OIDC federation with claims bound to repo/branch/environment.</li>
<li><b>Least-privilege pipeline identities</b>: separate roles for plan vs apply, per environment; prod deploy only from protected branches.</li>
<li><b>Ephemeral, isolated runners</b>: fresh VM/container per job, no Docker socket mounting, no privileged mode; separate runner pools for prod deploys.</li>
<li><b>Untrusted code</b>: forked PRs must not access secrets (GitHub <code>pull_request_target</code> pitfalls).</li>
<li><b>Pin third-party actions/plugins by commit SHA</b> (tj-actions/changed-files compromise 2025 leaked secrets from thousands of repos).</li>
<li>Protect pipeline definitions themselves: CODEOWNERS on <code>.gitlab-ci.yml</code>/workflows, required templates included centrally.</li>
<li>Audit logs and alerts on pipeline config changes and unusual deploys.</li>
</ul>`,
    diagram: { title: 'Secure pipeline', flow: ['Commit + secret scan', ['SAST', 'SCA / IaC scan'], 'Build + image scan', 'SBOM + sign', 'Policy gate', 'Deploy (verify sig)'] },
    tips: ['Cover both security IN the pipeline and security OF the pipeline', 'Mention pinning actions by SHA and OIDC instead of static keys'],
    followups: ['How do you stop a malicious PR from stealing CI secrets?'],
    tags: ['cicd', 'pipeline-security', 'devsecops']
  },
  {
    id: 'security-006',
    cat: 'security',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you implement least privilege across cloud IAM, Kubernetes and human access in a large organisation?',
    a: `<h4>Humans</h4>
<ul>
<li>SSO via IdP (Okta/Entra ID) for everything, MFA (phishing-resistant FIDO2), no local IAM users.</li>
<li><b>No standing production access</b>: just-in-time elevation (AWS IAM Identity Center + approval workflow, Azure PIM, Teleport, Vault) time-boxed (1-4 h), with session recording.</li>
<li>Role-based groups mapped to job functions; quarterly access reviews; automatic deprovisioning on leave (SCIM).</li>
<li>Break-glass accounts: sealed credentials, alert on any use.</li>
</ul>
<h4>Workloads</h4>
<ul>
<li>One identity per service (IRSA / EKS Pod Identity / GKE Workload Identity / Azure Workload Identity), never node-wide instance roles shared by all pods.</li>
<li>Start from zero and grant specific actions on specific resources; use conditions (source VPC, tags).</li>
<li>Right-size from data: IAM Access Analyzer policy generation from CloudTrail, GCP IAM Recommender, unused-permission reports.</li>
</ul>
<h4>Guardrails</h4>
<ul>
<li>Org-level SCPs / Azure Policy / GCP Org Policy: deny disabling CloudTrail, deny regions not used, deny public S3, deny IAM user creation.</li>
<li>Permission boundaries so teams can create roles without escalating privileges.</li>
<li>Kubernetes RBAC: namespace-scoped Roles, no cluster-admin for humans by default, avoid wildcards, restrict <code>pods/exec</code>, secrets read and <code>escalate/bind/impersonate</code> verbs.</li>
<li>Policy-as-code checks on IAM in Terraform PRs (no <code>"Action": "*"</code>).</li>
</ul>
<p>Balance with usability: if least privilege blocks people daily, they will find workarounds - make the request-access path fast and self-service.</p>`,
    tips: ['Mention JIT access and no standing prod access', 'Data-driven right-sizing (Access Analyzer, recommender)', 'Guardrails via SCPs and permission boundaries'],
    followups: ['How would you detect privilege escalation paths?'],
    tags: ['iam', 'least-privilege', 'rbac', 'access']
  },
  {
    id: 'security-007',
    cat: 'security',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How does mTLS work, and how would you roll out mTLS between hundreds of microservices?',
    a: `<p>In normal TLS only the server proves its identity. In <b>mutual TLS</b> the server also sends a CertificateRequest and the client presents its own certificate and proves possession of the private key. Both sides verify the peer's cert chains to a trusted CA, giving <b>strong service identity, encryption in transit and integrity</b> - the foundation for authorising "service A may call service B".</p>
<h4>The hard part is certificate lifecycle at scale</h4>
<ul>
<li>Internal CA hierarchy (offline root, intermediate in Vault PKI / AWS Private CA / cert-manager / SPIRE).</li>
<li><b>Short-lived certs</b> (hours to a day) automatically issued and rotated, so revocation is rarely needed.</li>
<li>Workload identity standard: <b>SPIFFE</b> IDs like <code>spiffe://prod.example.com/ns/payments/sa/api</code> in the cert SAN.</li>
</ul>
<h4>Rollout with a service mesh (Istio / Linkerd / Cilium)</h4>
<ol>
<li>Install mesh; sidecars (or ambient ztunnel) get certs from the mesh CA automatically and rotate them.</li>
<li>Start in <b>PERMISSIVE</b> mode: accept both plaintext and mTLS; monitor which traffic is still plaintext (Kiali, telemetry).</li>
<li>Migrate namespace by namespace; flip to <b>STRICT</b> PeerAuthentication.</li>
<li>Add AuthorizationPolicies (identity-based allow lists), default deny.</li>
</ol>
<p>Watch out for: non-mesh clients (jobs, legacy VMs, external callers), health checks from the kubelet, latency/CPU overhead of sidecars, and CA root rotation planning (trust bundle overlap).</p>`,
    diagram: { title: 'mTLS handshake', flow: ['ClientHello', 'Server cert + CertReq', ['Client verifies srv', 'Client sends cert'], 'Server verifies client', 'Encrypted + authz'] },
    tips: ['Mention PERMISSIVE then STRICT migration', 'Short-lived certs and SPIFFE identity show depth'],
    followups: ['mTLS vs JWT for service-to-service auth?'],
    tags: ['mtls', 'service-mesh', 'zero-trust', 'pki']
  },
  {
    id: 'security-008',
    cat: 'security',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What is the OWASP Top 10, and which items are most relevant for a DevOps engineer?',
    a: `<p>OWASP Top 10 (2021 edition, 2025 update in progress) ranks the most critical web application risks: A01 Broken Access Control, A02 Cryptographic Failures, A03 Injection (incl. XSS), A04 Insecure Design, A05 Security Misconfiguration, A06 Vulnerable and Outdated Components, A07 Identification and Authentication Failures, A08 Software and Data Integrity Failures, A09 Security Logging and Monitoring Failures, A10 Server-Side Request Forgery (SSRF).</p>
<h4>Where DevOps directly owns mitigations</h4>
<ul>
<li><b>A05 Misconfiguration</b>: hardened baselines (CIS benchmarks), IaC scanning, no default credentials, debug endpoints disabled, security headers (HSTS, CSP), public bucket guardrails.</li>
<li><b>A06 Vulnerable components</b>: SCA, Dependabot/Renovate, image rebuilds on base-image patches, patch SLAs (critical within 7 days).</li>
<li><b>A08 Integrity failures</b>: signed artifacts, verified CI pipelines, no unsigned auto-updates - supply chain.</li>
<li><b>A09 Logging/monitoring</b>: centralised logs, audit trails, alerting on auth failures, retention.</li>
<li><b>A10 SSRF</b>: the Capital One breach used SSRF to hit the EC2 metadata service - enforce <b>IMDSv2</b> (hop limit 1), egress restrictions, network policies.</li>
<li><b>A02 Crypto</b>: TLS everywhere, KMS-managed keys, no secrets in code.</li>
</ul>
<p>Also know the OWASP API Security Top 10 and the OWASP Kubernetes Top 10 for platform work.</p>`,
    tips: ['Connect items to DevOps controls rather than reciting the list', 'The Capital One SSRF + IMDSv2 example lands well'],
    tags: ['owasp', 'appsec', 'web-security']
  },
  {
    id: 'security-009',
    cat: 'security',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: A critical zero-day like Log4Shell is announced on Friday evening. You run 500 services. Walk me through your response.',
    a: `<h4>1. Mobilise (first hour)</h4>
<p>Open an incident with security, assign an incident commander, set up a channel and a status cadence. Read the advisory: affected versions, exploitability, mitigations, IOCs.</p>
<h4>2. Find exposure fast - this is where preparation pays off</h4>
<ul>
<li>Query <b>SBOMs</b> / SCA inventory (Dependency-Track, Snyk, GitHub dependency graph) for the vulnerable package across all repos <i>and</i> deployed images.</li>
<li>Scan running images in registries and clusters (Trivy, cloud-native scanners), including transitive and shaded jars (log4j hid inside fat jars).</li>
<li>Do not forget vendor appliances, COTS software, and build tools (Jenkins, Elasticsearch).</li>
<li>Prioritise: internet-facing + vulnerable + sensitive data first.</li>
</ul>
<h4>3. Mitigate immediately, before patching completes</h4>
<ul>
<li>WAF rules blocking exploit patterns (<code>jndi:</code> lookups), knowing obfuscation bypasses exist.</li>
<li>Config mitigations from the advisory (e.g. <code>log4j2.formatMsgNoLookups=true</code> - later shown incomplete), restrict egress (Log4Shell needed outbound LDAP).</li>
</ul>
<h4>4. Patch at scale</h4>
<p>Automated dependency bump PRs (Renovate/Dependabot) across repos, rebuild base images, fast-track through pipelines with expedited approvals, canary then roll out; track progress on a dashboard (services patched / total).</p>
<h4>5. Hunt for compromise</h4>
<p>Search logs for exploit strings and suspicious outbound connections since the disclosure date (and earlier); check for persistence; rotate credentials accessible from compromised hosts.</p>
<h4>6. Afterwards</h4>
<p>Postmortem: how long did "are we affected?" take? Improve SBOM coverage, egress controls, patch automation.</p>`,
    diagram: { title: 'Zero-day response', flow: ['Incident + triage', 'SBOM / scan inventory', ['WAF / config mitig.', 'Egress block'], 'Patch + rebuild', 'Threat hunt', 'Postmortem'] },
    tips: ['Show you can answer "where are we affected" in minutes via SBOMs', 'Mitigate (WAF/egress) in parallel with patching', 'Include threat hunting for prior exploitation'],
    followups: ['How do you handle a vulnerable dependency with no fix available?'],
    tags: ['vulnerability-management', 'incident', 'scenario', 'sbom']
  },
  {
    id: 'security-010',
    cat: 'security',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Scenario: GuardDuty alerts that credentials belonging to your CI deployment role are being used from an unknown IP. What do you do?',
    a: `<p>Treat as an active security incident. Goals in order: <b>contain, assess, eradicate, recover, learn</b> - while preserving evidence.</p>
<h4>Contain (minutes)</h4>
<ul>
<li>Engage security incident response; open an incident.</li>
<li>Revoke active sessions for the role: attach an inline deny policy with <code>aws:TokenIssueTime</code> condition ("Revoke active sessions" in the console) - deleting a role does not invalidate already-issued STS tokens until expiry.</li>
<li>If static keys exist, deactivate them. Pause deploy pipelines using that role; isolate affected CI runners (do not destroy - snapshot for forensics).</li>
</ul>
<h4>Assess</h4>
<ul>
<li>CloudTrail (org trail, all regions) filtered by the access key / role session: what APIs were called? Look for persistence (CreateUser, CreateAccessKey, new roles, trust policy changes, Lambda backdoors), data access (S3 GetObject, Secrets Manager GetSecretValue), resource creation (crypto-mining instances in unused regions), and disabling logging.</li>
<li>How were creds stolen? Compromised runner, malicious dependency or CI action, leaked logs, a fork PR with secret access, a cached credential on a self-hosted runner.</li>
</ul>
<h4>Eradicate and recover</h4>
<ul>
<li>Remove persistence, rotate every secret the role could read, rebuild runners from clean images, redeploy artifacts from verified (signed) builds - an attacker with deploy rights may have tampered with images.</li>
</ul>
<h4>Learn / harden</h4>
<ul>
<li>OIDC federation with tight trust conditions (<code>sub</code> = repo:org/app:ref:refs/heads/main, environment claim) and short session duration.</li>
<li>Ephemeral runners, pinned actions, least-privilege per-environment deploy roles, SCP guardrails, alerting on role use outside CI IP ranges (<code>aws:SourceIp</code> / VPC conditions).</li>
</ul>`,
    diagram: { title: 'Credential compromise IR', flow: ['Revoke sessions', 'Isolate runners', 'CloudTrail scope', ['Find persistence', 'Find entry point'], 'Rotate + rebuild', 'Harden (OIDC)'] },
    tips: ['Know that deleting a role does not kill existing STS sessions - revoke via TokenIssueTime deny', 'Look for persistence mechanisms', 'Assume artifacts may be tampered - redeploy from verified builds'],
    followups: ['How would you design CI credentials so this cannot happen again?'],
    tags: ['incident-response', 'iam', 'cicd', 'scenario']
  },
  {
    id: 'security-011',
    cat: 'security',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How do you harden containers and Kubernetes workloads, from image build to runtime?',
    a: `<h4>Image</h4>
<ul>
<li>Minimal bases: distroless, Chainguard/Wolfi, Alpine, or scratch for static Go binaries - fewer packages, fewer CVEs, no shell for attackers.</li>
<li>Multi-stage builds (no compilers in final image), pin base by digest, rebuild regularly for patches, scan and sign.</li>
<li><code>USER 10001</code> - non-root numeric UID.</li>
</ul>
<h4>Pod securityContext</h4>
<pre>securityContext:
  runAsNonRoot: true
  runAsUser: 10001
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities: { drop: ["ALL"] }
  seccompProfile: { type: RuntimeDefault }
automountServiceAccountToken: false</pre>
<h4>Cluster controls</h4>
<ul>
<li><b>Pod Security Admission</b> <code>restricted</code> profile per namespace; Kyverno/Gatekeeper for custom rules (allowed registries, signed images, no :latest, required limits).</li>
<li><b>NetworkPolicies</b> default-deny ingress and egress per namespace, then allow explicitly; block metadata endpoint 169.254.169.254.</li>
<li>RBAC least privilege, no hostPath/hostNetwork/privileged, separate node pools for sensitive workloads, gVisor/Kata for untrusted code.</li>
<li>Secrets via external manager, etcd encryption with KMS, private API endpoint, audit logging enabled.</li>
<li>CIS Kubernetes Benchmark checks (kube-bench), managed node OS (Bottlerocket, COS).</li>
</ul>
<h4>Runtime</h4>
<p><b>Falco</b> / Tetragon (eBPF) detect shells in containers, unexpected process execution, writes to /etc, outbound connections to unusual IPs; feed to SIEM. Plus drift detection: a read-only root FS makes drift obvious.</p>`,
    tips: ['Show a concrete securityContext', 'Default-deny NetworkPolicy and PSA restricted', 'Mention runtime detection with Falco/eBPF'],
    followups: ['What capabilities would a container legitimately need?', 'Why is mounting the Docker socket dangerous?'],
    tags: ['containers', 'kubernetes', 'hardening', 'runtime-security']
  },
  {
    id: 'security-012',
    cat: 'security',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'What is Zero Trust? How would you move an enterprise from a perimeter/VPN model to Zero Trust?',
    a: `<p>Zero Trust (NIST SP 800-207, Google BeyondCorp) replaces "trusted inside the network" with <b>"never trust, always verify"</b>: every request is authenticated, authorised and encrypted based on <b>identity (user + workload), device posture and context</b>, regardless of network location. Assume breach; minimise blast radius.</p>
<h4>Pillars</h4>
<ul>
<li><b>Identity</b>: strong SSO + phishing-resistant MFA; workload identity (SPIFFE, cloud IAM).</li>
<li><b>Device</b>: managed, compliant devices (MDM, EDR, disk encryption, patch level) as an access signal.</li>
<li><b>Network</b>: micro-segmentation, mTLS between services, no flat networks.</li>
<li><b>Application</b>: access through an identity-aware proxy (Google IAP, Cloudflare Access, Zscaler ZPA, Teleport) per app instead of network-level VPN access.</li>
<li><b>Data</b>: classification, encryption, DLP.</li>
<li><b>Visibility and automation</b>: continuous evaluation, centralised logs, policy engine that can revoke in real time.</li>
</ul>
<h4>Migration roadmap</h4>
<ol>
<li>Inventory apps, users, data flows; strengthen identity foundation (SSO everywhere, MFA, device management).</li>
<li>Put internal web apps behind an identity-aware proxy one by one, with device posture checks; start with low-risk apps, then admin tools (SSH/kube via Teleport/IAP with short-lived certs).</li>
<li>Service-to-service: mesh mTLS + authorisation policies, default-deny network policies.</li>
<li>Shrink and finally retire the VPN for most users; keep it only for legacy protocols.</li>
<li>Measure: % apps behind IAP, standing privileges removed, lateral movement paths reduced.</li>
</ol>
<p>It is a multi-year journey, not a product purchase - vendors selling "Zero Trust in a box" is a red flag worth mentioning.</p>`,
    tips: ['Cite NIST 800-207 / BeyondCorp', 'Identity + device + context per request, not network location', 'Present an incremental roadmap, not a big bang'],
    followups: ['How does Zero Trust apply to CI/CD pipelines?'],
    tags: ['zero-trust', 'architecture', 'identity', 'beyondcorp']
  }
);
