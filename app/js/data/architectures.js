/* Reference architectures: live animated scenes + build/deploy walkthroughs per cloud */
(function () {
  const C = (aws, gcp, azure) => ({ aws, gcp, azure });
  const cart = (...arrs) => arrs.reduce((acc, a) => acc.flatMap(p => a.map(x => p.concat(x))), [[]]);
  const rot = (arr, k) => arr.slice(k).concat(arr.slice(0, k));
  const AZA = C('Availability Zone A', 'Zone a (us-central1-a)', 'Availability Zone 1');
  const AZB = C('Availability Zone B', 'Zone b (us-central1-b)', 'Availability Zone 2');
  const REGION = C('Region: us-east-1', 'Region: us-central1', 'Region: East US');
  const VPC = C('VPC 10.0.0.0/16', 'VPC network (global)', 'VNet 10.0.0.0/16');
  const MON = C('CloudWatch', 'Cloud Monitoring', 'Azure Monitor');

  const A = [];

  /* ======================= 1. TWO-TIER ======================= */
  {
    const apps = ['app-a', 'app-b', 'app-a2', 'app-b2'];
    const dbs = ['db-p', 'db-s'];
    const base = cart(['users'], ['lb'], apps, dbs);
    A.push({
      id: 'two-tier', icon: '🧱', name: '2-Tier Web App', tagline: 'App servers + managed DB, Multi-AZ',
      overview: `<p>The classic starting point: a <b>presentation/application tier</b> (VMs running the web app behind a load balancer) and a <b>data tier</b> (managed relational DB). The app tier runs in an auto-scaling group across <b>two Availability Zones</b>; the database runs <b>Multi-AZ</b> with a synchronous standby.</p>
      <ul><li><b>Request path:</b> DNS → Load Balancer → healthy app instance (any AZ) → DB primary endpoint.</li>
      <li><b>HA:</b> lose an AZ and the LB stops routing there; ASG/MIG/VMSS replaces capacity in the healthy AZ; DB fails over to the standby (same endpoint/DNS name).</li>
      <li><b>When to use:</b> internal tools, small SaaS, monolith lift-and-shift. Weakness: web + business logic scale together.</li></ul>`,
      scene: {
        w: 1100, h: 560,
        groups: [
          { id: 'region', kind: 'region', x: 300, y: 18, w: 785, h: 528, label: REGION },
          { id: 'vpc', kind: 'vpc', x: 318, y: 44, w: 750, h: 488, label: VPC },
          { id: 'az-a', kind: 'az', x: 520, y: 70, w: 530, h: 210, label: AZA },
          { id: 'az-b', kind: 'az', x: 520, y: 300, w: 530, h: 210, label: AZB },
          { kind: 'private', x: 548, y: 96, w: 190, h: 172, label: 'App subnet' },
          { kind: 'data', x: 790, y: 96, w: 230, h: 172, label: 'DB subnet' },
          { kind: 'private', x: 548, y: 326, w: 190, h: 172, label: 'App subnet' },
          { kind: 'data', x: 790, y: 326, w: 230, h: 172, label: 'DB subnet' }
        ],
        nodes: [
          { id: 'users', x: 70, y: 300, label: 'Users', icon: '👥', role: 'Browsers / mobile apps hitting https://app.example.com.' },
          { id: 'dns', x: 190, y: 150, label: C('Route 53', 'Cloud DNS', 'Azure DNS'), icon: '🧭', svc: 'net-dns', role: 'Resolves app.example.com to the load balancer (alias/A record). Health-checked records enable failover.' },
          { id: 'lb', x: 420, y: 300, label: C('ALB', 'HTTPS Load Balancer', 'App Gateway'), sub: 'TLS termination', icon: '⚖️', svc: 'net-lb', role: 'Layer-7 LB: terminates TLS (ACM / Google-managed / Key Vault cert), health-checks instances and spreads traffic across both AZs.' },
          { id: 'app-a', x: 640, y: 150, label: C('EC2 (ASG)', 'VM (MIG)', 'VM (VMSS)'), sub: 'app server', icon: '🖥️', group: 'az-a', svc: 'compute-autoscale', role: 'Stateless app instance built from a golden image (Packer). Session state lives in the DB/cache, never on local disk.' },
          { id: 'app-a2', x: 640, y: 228, label: C('EC2 (ASG)', 'VM (MIG)', 'VM (VMSS)'), sub: 'scaled out', icon: '🖥️', group: 'az-a', svc: 'compute-autoscale', hidden: true, role: 'Instance added by target-tracking autoscaling (e.g. CPU 60% / requests per target).' },
          { id: 'app-b', x: 640, y: 380, label: C('EC2 (ASG)', 'VM (MIG)', 'VM (VMSS)'), sub: 'app server', icon: '🖥️', group: 'az-b', svc: 'compute-autoscale', role: 'Same launch template / instance template in the second AZ - the group spreads instances evenly across zones.' },
          { id: 'app-b2', x: 640, y: 458, label: C('EC2 (ASG)', 'VM (MIG)', 'VM (VMSS)'), sub: 'scaled out', icon: '🖥️', group: 'az-b', svc: 'compute-autoscale', hidden: true, role: 'Scaled-out instance in AZ-B.' },
          { id: 'db-p', x: 905, y: 182, label: C('RDS Primary', 'Cloud SQL Primary', 'Azure SQL Primary'), sub: 'read/write', icon: '🛢️', group: 'az-a', svc: 'db-relational', role: 'Primary DB instance. The app connects to a stable endpoint (DNS name), not an IP, so failover is transparent apart from a reconnect.' },
          { id: 'db-s', x: 905, y: 412, label: C('RDS Standby', 'Cloud SQL Standby', 'Zone-redundant replica'), sub: 'sync replication', icon: '🛢️', group: 'az-b', svc: 'db-relational', role: 'Synchronous standby in another AZ (RPO ≈ 0). Not readable on classic RDS Multi-AZ - use read replicas for read scaling.' },
          { id: 'mon', x: 420, y: 470, label: MON, sub: 'metrics + alarms', icon: '📈', svc: 'obs-monitoring', role: 'Collects LB 5xx, latency p99, instance CPU, DB connections; drives autoscaling and paging alerts.' }
        ],
        edges: [
          ['users', 'dns', { dashed: true, label: 'DNS lookup' }], ['users', 'lb', { label: 'HTTPS :443' }],
          ['lb', 'app-a'], ['lb', 'app-b'], ['lb', 'app-a2'], ['lb', 'app-b2'],
          ['app-a', 'db-p'], ['app-b', 'db-p'], ['app-a2', 'db-p'], ['app-b2', 'db-p'],
          ['app-a', 'db-s', { dashed: true }], ['app-b', 'db-s', { dashed: true }],
          ['db-p', 'db-s', { label: 'sync replication', lx: 46 }],
          ['app-a', 'mon', { dashed: true, noArrow: true }], ['app-b', 'mon', { dashed: true, noArrow: true }]
        ],
        flows: [
          { paths: base, every: 800 },
          { paths: rot(base, 2), every: 800 },
          { paths: rot(base, 4), every: 900 },
          { paths: rot(base, 6), every: 950 },
          { path: ['users', 'dns'], every: 2600, color: '#8d9bb5' },
          { path: ['db-p', 'db-s'], every: 1600, color: '#cfa8ff' },
          { paths: [['app-b', 'mon'], ['app-a', 'mon']], every: 2400, color: '#ffb547', speed: 120 }
        ]
      },
      actions: [
        { label: '💥 Fail AZ-A', down: ['az-a'], text: 'AZ-A is gone. The LB health checks fail for AZ-A targets within ~10-30s and traffic shifts to AZ-B. The DB fails over to the standby (RDS ~60-120s, Cloud SQL HA ~60s, Azure SQL zone-redundant: automatic). The ASG/MIG/VMSS launches replacement capacity in healthy zones. Users see a brief blip, not an outage.' },
        { label: '🛢️ Kill DB primary', down: ['db-p'], text: 'Primary DB crashed. Managed Multi-AZ promotes the standby and repoints the DNS endpoint; apps reconnect (make sure connection pools retry and have short DNS TTL caching). RPO ≈ 0 thanks to synchronous replication; RTO ≈ 1-2 min.' },
        { label: '📈 Traffic spike', show: ['app-a2', 'app-b2'], rate: 2.2, text: 'Target-tracking autoscaling (e.g. ALBRequestCountPerTarget or CPU 60%) adds instances in both AZs. New instances register with the LB only after passing health checks (warm-up/grace period).' }
      ],
      build: {
        aws: [
          { t: 'Code & bake', d: 'Developer pushes to GitHub/CodeCommit. CodeBuild runs unit tests and builds the artifact (JAR/zip). Packer bakes a golden AMI with the runtime + CloudWatch agent.' },
          { t: 'Infra as Code', d: 'Terraform/CloudFormation creates VPC (2 public + 2 private + 2 DB subnets across 2 AZs), ALB, target group, Launch Template, Auto Scaling Group (min 2, spread across AZs) and RDS Multi-AZ.' },
          { t: 'Pipeline', d: 'CodePipeline: Source → Build (CodeBuild) → Deploy (CodeDeploy with appspec.yml hooks: ApplicationStop, BeforeInstall, AfterInstall, ApplicationStart, ValidateService).' },
          { t: 'Release', d: 'CodeDeploy in-place rolling (OneAtATime / HalfAtATime) or Blue/Green: creates a replacement ASG, shifts the ALB target group, keeps the old fleet for quick rollback. Alternatively ASG Instance Refresh with a new AMI.' },
          { t: 'Operate', d: 'CloudWatch alarms on 5xx/latency trigger automatic CodeDeploy rollback. Secrets from Secrets Manager via instance role (no keys on disk). SSM Session Manager instead of SSH bastions.' }
        ],
        gcp: [
          { t: 'Code & bake', d: 'Push to GitHub → Cloud Build trigger runs tests, builds the artifact, and uses Packer (or startup script) to produce a custom image stored in an image family.' },
          { t: 'Infra as Code', d: 'Terraform creates a custom VPC with a regional subnet, firewall rules (allow 130.211.0.0/22 & 35.191.0.0/16 health-check ranges), regional Managed Instance Group from an instance template, external HTTPS LB and Cloud SQL with HA (regional) configuration.' },
          { t: 'Pipeline', d: 'Cloud Build steps: test → build → create new instance template version → `gcloud compute instance-groups managed rolling-action start-update`.' },
          { t: 'Release', d: 'MIG rolling update with maxSurge=3, maxUnavailable=0 or a canary update (two versions with targetSize 10%). Rollback = rolling update back to the previous template.' },
          { t: 'Operate', d: 'MIG autohealing (health check recreates broken VMs), autoscaling on CPU/LB utilization, Cloud Monitoring uptime checks, IAP TCP forwarding instead of public SSH.' }
        ],
        azure: [
          { t: 'Code & bake', d: 'Push to Azure Repos/GitHub → Azure Pipelines CI runs tests and publishes a build artifact. Azure Image Builder (Packer-based) creates a VM image into an Azure Compute Gallery.' },
          { t: 'Infra as Code', d: 'Bicep/Terraform creates VNet with app and DB subnets + NSGs, zone-redundant Application Gateway (WAF v2), a VM Scale Set spread across zones 1-2-3, and Azure SQL (zone-redundant) or PostgreSQL Flexible Server with zone-redundant HA.' },
          { t: 'Pipeline', d: 'Multi-stage YAML pipeline: build stage → deploy stage targeting an Environment with approvals and checks.' },
          { t: 'Release', d: 'VMSS rolling upgrade policy (maxBatchInstancePercent 20%, pause between batches) with Application Health extension; or deploy a new VMSS and switch App Gateway backend pool (blue/green).' },
          { t: 'Operate', d: 'Azure Monitor autoscale rules, Application Insights for request telemetry, Azure Bastion for admin access, Key Vault references for secrets via managed identity.' }
        ]
      },
      strategy: { name: 'Rolling (or Blue/Green via target-group swap)', html: `<p><b>Rolling</b> is the default: replace instances in batches while the LB drains connections (deregistration delay 30-300s). Keep <code>maxUnavailable=0</code> with a surge so capacity never drops.</p><p><b>Blue/Green</b> for risky releases: build a parallel fleet, smoke test it via a test listener, then swap the LB target group. Rollback = swap back in seconds. Costs 2x capacity during the cut-over.</p><p><b>DB changes:</b> always backward compatible (expand → migrate → contract) because old and new app versions run simultaneously.</p>` },
      talking: [
        'Stateless app tier: sessions in DB/Redis so any instance can die - prerequisite for autoscaling and rolling deploys.',
        'Multi-AZ DB standby is for HA, read replicas are for read scaling - interviewers love this distinction.',
        'Health checks: LB health check (shallow /healthz) vs deep checks; avoid deep checks that cascade a DB blip into removing every instance.',
        'Private subnets for app & DB; only the LB is public. Egress via NAT. Admin access via SSM/IAP/Bastion, no port 22 to the world.',
        'Connection draining + graceful shutdown (SIGTERM handling) avoids 5xx during deploys.'
      ]
    });
  }

  /* ======================= 2. THREE-TIER ======================= */
  {
    const webs = ['web-a', 'web-b', 'web-a2', 'web-b2'];
    const apps = ['app-a', 'app-b', 'app-a2', 'app-b2'];
    const dbs = ['cache-a', 'db-p', 'db-r'];
    const base = cart(['users'], ['cdn'], ['alb'], webs, ['ilb'], apps, dbs);
    const flows = [0, 5, 10, 15, 20].map((k, i) => ({ paths: rot(base, k), every: 900 + i * 60 }));
    A.push({
      id: 'three-tier', icon: '🏛️', name: '3-Tier HA (Multi-AZ)', tagline: 'Web / App / Data tiers, CDN, WAF, NAT',
      overview: `<p>The interview favourite. Three independently scalable tiers in <b>separate subnets</b> with security groups/firewall rules allowing only tier-to-tier traffic:</p>
      <ul><li><b>Edge:</b> DNS → CDN + WAF (static assets cached at the edge, OWASP rules, rate limiting, DDoS protection).</li>
      <li><b>Web tier</b> (public LB → web servers in private subnets): SSR / reverse proxy.</li>
      <li><b>App tier</b> behind an <b>internal</b> LB: business APIs. Not reachable from the internet.</li>
      <li><b>Data tier:</b> managed SQL (Multi-AZ + read replica) and Redis cache. Only the app tier SG can reach port 5432/6379.</li>
      <li><b>Egress</b> through NAT gateways (one per AZ on AWS to avoid cross-AZ dependency).</li></ul>`,
      scene: {
        w: 1200, h: 720,
        groups: [
          { id: 'region', kind: 'region', x: 262, y: 14, w: 925, h: 694, label: REGION },
          { id: 'vpc', kind: 'vpc', x: 280, y: 40, w: 890, h: 600, label: VPC },
          { id: 'az-a', kind: 'az', x: 300, y: 70, w: 850, h: 270, label: AZA },
          { id: 'az-b', kind: 'az', x: 300, y: 362, w: 850, h: 270, label: AZB, labelBottom: true },
          { kind: 'public', x: 330, y: 96, w: 140, h: 230, label: 'Public' },
          { kind: 'private', x: 505, y: 96, w: 150, h: 230, label: 'Web subnet' },
          { kind: 'private', x: 770, y: 96, w: 150, h: 230, label: 'App subnet' },
          { kind: 'data', x: 960, y: 96, w: 175, h: 230, label: 'Data subnet' },
          { kind: 'public', x: 330, y: 388, w: 140, h: 230, label: 'Public' },
          { kind: 'private', x: 505, y: 388, w: 150, h: 230, label: 'Web subnet' },
          { kind: 'private', x: 770, y: 388, w: 150, h: 230, label: 'App subnet' },
          { kind: 'data', x: 960, y: 388, w: 175, h: 230, label: 'Data subnet' }
        ],
        nodes: [
          { id: 'users', x: 55, y: 355, label: 'Users', icon: '👥', role: 'Global users.' },
          { id: 'attacker', x: 55, y: 520, label: 'Botnet', icon: '☠️', hidden: true, role: 'Simulated L7 DDoS / SQLi attempts.' },
          { id: 'dns', x: 175, y: 215, label: C('Route 53', 'Cloud DNS', 'Azure DNS'), icon: '🧭', svc: 'net-dns', role: 'Alias record to the CDN distribution.' },
          { id: 'cdn', x: 175, y: 355, label: C('CloudFront', 'Cloud CDN', 'Front Door'), sub: C('+ WAF / Shield', '+ Cloud Armor', '+ WAF policy'), icon: '🛡️', svc: 'net-cdn', role: 'Edge cache for static assets + WAF (managed OWASP rules, rate-based rules, geo blocking) + DDoS protection. Forwards dynamic /api requests to the origin LB.' },
          { id: 'static', x: 175, y: 560, label: C('S3 (static)', 'Cloud Storage', 'Blob Storage'), icon: '🪣', svc: 'storage-object', role: 'JS/CSS/images origin. Private bucket accessed via OAC / signed URLs / Private Link.' },
          { id: 'alb', x: 400, y: 351, label: C('Public ALB', 'Ext. HTTPS LB', 'App Gateway'), icon: '⚖️', svc: 'net-lb', role: 'Internet-facing L7 load balancer in public subnets of both AZs. Only accepts traffic from the CDN (prefix list / header secret / Private Link origin).' },
          { id: 'nat-a', x: 400, y: 150, label: C('NAT GW', 'Cloud NAT', 'NAT Gateway'), icon: '🚪', group: 'az-a', svc: 'net-nat', role: 'Outbound-only internet for private subnets (OS patches, 3rd-party APIs). AWS: one per AZ for zonal independence. GCP Cloud NAT is regional & software-defined.' },
          { id: 'internet', x: 70, y: 70, label: 'Internet APIs', icon: '🌐', small: true, role: 'External dependencies (payment provider, package mirrors).' },
          { id: 'web-a', x: 580, y: 165, label: C('Web EC2', 'Web VM', 'Web VMSS'), sub: 'nginx / SSR', icon: '🖥️', group: 'az-a', svc: 'compute-autoscale', role: 'Web tier: reverse proxy / server-side rendering. Stateless, autoscaled independently from the app tier.' },
          { id: 'web-a2', x: 580, y: 255, label: C('Web EC2', 'Web VM', 'Web VMSS'), sub: 'scaled', icon: '🖥️', group: 'az-a', hidden: true, svc: 'compute-autoscale', role: 'Scaled-out web instance.' },
          { id: 'web-b', x: 580, y: 457, label: C('Web EC2', 'Web VM', 'Web VMSS'), sub: 'nginx / SSR', icon: '🖥️', group: 'az-b', svc: 'compute-autoscale', role: 'Web tier instance in AZ-B.' },
          { id: 'web-b2', x: 580, y: 547, label: C('Web EC2', 'Web VM', 'Web VMSS'), sub: 'scaled', icon: '🖥️', group: 'az-b', hidden: true, svc: 'compute-autoscale', role: 'Scaled-out web instance.' },
          { id: 'ilb', x: 712, y: 351, label: 'Internal LB', icon: '⚖️', svc: 'net-lb', small: true, role: 'Private load balancer for the app tier - no public IP. Decouples web from app scaling.' },
          { id: 'app-a', x: 845, y: 165, label: C('App EC2', 'App VM', 'App VMSS'), sub: 'REST API', icon: '⚙️', group: 'az-a', svc: 'compute-autoscale', role: 'Business logic tier. Pulls secrets at startup using its instance identity.' },
          { id: 'app-a2', x: 845, y: 255, label: C('App EC2', 'App VM', 'App VMSS'), sub: 'scaled', icon: '⚙️', group: 'az-a', hidden: true, svc: 'compute-autoscale', role: 'Scaled-out API instance.' },
          { id: 'app-b', x: 845, y: 457, label: C('App EC2', 'App VM', 'App VMSS'), sub: 'REST API', icon: '⚙️', group: 'az-b', svc: 'compute-autoscale', role: 'API instance in AZ-B.' },
          { id: 'app-b2', x: 845, y: 547, label: C('App EC2', 'App VM', 'App VMSS'), sub: 'scaled', icon: '⚙️', group: 'az-b', hidden: true, svc: 'compute-autoscale', role: 'Scaled-out API instance.' },
          { id: 'db-p', x: 1048, y: 150, label: C('Aurora Writer', 'Cloud SQL Primary', 'Azure SQL Primary'), icon: '🛢️', group: 'az-a', svc: 'db-relational', role: 'Writer endpoint. Aurora: storage replicated 6 ways across 3 AZs; failover to a replica in ~30s.' },
          { id: 'cache-a', x: 1048, y: 255, label: C('ElastiCache', 'Memorystore', 'Azure Redis'), sub: 'Redis primary', icon: '⚡', group: 'az-a', svc: 'db-cache', role: 'Cache-aside for hot reads and session store. Multi-AZ with automatic failover.' },
          { id: 'db-r', x: 1048, y: 457, label: C('Aurora Reader', 'Cloud SQL Replica', 'Readable secondary'), sub: 'failover target', icon: '🛢️', group: 'az-b', svc: 'db-relational', role: 'Read replica in AZ-B: serves read traffic via the reader endpoint and is promoted on primary failure.' },
          { id: 'cache-b', x: 1048, y: 562, label: C('ElastiCache', 'Memorystore', 'Azure Redis'), sub: 'replica', icon: '⚡', group: 'az-b', svc: 'db-cache', role: 'Redis replica in the second AZ.' },
          { id: 'mon', x: 520, y: 675, label: MON, icon: '📈', svc: 'obs-monitoring', small: true, role: 'Dashboards + alarms: ALB 5xx, target response time p99, DB CPU/connections, cache hit ratio.' },
          { id: 'secrets', x: 740, y: 675, label: C('Secrets Manager', 'Secret Manager', 'Key Vault'), icon: '🔐', svc: 'sec-secrets', small: true, role: 'DB credentials with automatic rotation. Instances fetch them using their IAM role / service account / managed identity.' },
          { id: 'bastion', x: 960, y: 675, label: C('SSM Session Mgr', 'IAP TCP', 'Azure Bastion'), icon: '🔑', svc: 'sec-bastion', small: true, role: 'Audited shell access without opening port 22 or managing SSH keys.' }
        ],
        edges: [
          ['users', 'dns', { dashed: true }], ['users', 'cdn', { label: 'HTTPS' }], ['attacker', 'cdn'], ['cdn', 'static', { label: '/static/*' }], ['cdn', 'alb', { label: '/api/*' }],
          ['alb', 'web-a'], ['alb', 'web-b'], ['alb', 'web-a2'], ['alb', 'web-b2'],
          ['web-a', 'ilb'], ['web-b', 'ilb'], ['web-a2', 'ilb'], ['web-b2', 'ilb'],
          ['ilb', 'app-a'], ['ilb', 'app-b'], ['ilb', 'app-a2'], ['ilb', 'app-b2'],
          ['app-a', 'db-p'], ['app-a', 'cache-a'], ['app-b', 'db-r'], ['app-b', 'db-p'], ['app-a2', 'cache-a'], ['app-b2', 'db-r'], ['app-b', 'cache-a'], ['app-a', 'db-r'],
          ['db-p', 'db-r', { dashed: true }], ['cache-a', 'cache-b', { dashed: true }],
          ['app-a', 'nat-a', { dashed: true }], ['nat-a', 'internet']
        ],
        flows: flows.concat([
          { path: ['users', 'cdn', 'static'], every: 1300, color: '#2ee59d' },
          { path: ['db-p', 'db-r'], every: 1800, color: '#cfa8ff' },
          { path: ['cache-a', 'cache-b'], every: 2100, color: '#cfa8ff' },
          { paths: [['app-a', 'nat-a', 'internet']], every: 3000, color: '#ffb547' },
          { if: 'attack', path: ['attacker', 'cdn'], every: 110, color: '#ff5c7a', speed: 260 }
        ])
      },
      actions: [
        { label: '💥 Fail AZ-A', down: ['az-a'], text: 'Whole AZ lost. Both LBs stop routing to AZ-A, Aurora promotes the reader in AZ-B (~30s), Redis promotes its replica, autoscaling rebuilds capacity in AZ-B. Note: because AWS NAT Gateways are zonal, AZ-B keeps egress only if it has its OWN NAT GW - a classic design-review catch.' },
        { label: '🛢️ Kill DB writer', down: ['db-p'], text: 'Writer failure: the cluster endpoint flips to the promoted replica. Apps must retry on connection errors; use RDS Proxy / PgBouncer / Cloud SQL Auth Proxy to absorb reconnect storms.' },
        { label: '📈 Black Friday spike', show: ['web-a2', 'web-b2', 'app-a2', 'app-b2'], rate: 2.6, text: 'Web and app tiers scale independently (different metrics: web on request count, app on CPU / queue latency). Pre-warm before known events with scheduled scaling; cache hit ratio and DB connection limits become the real bottleneck.' },
        { label: '☠️ DDoS / SQLi attack', show: ['attacker'], flags: ['attack'], text: 'Malicious traffic is absorbed at the edge: Shield/Cloud Armor/Azure DDoS handle L3/L4 floods; WAF managed rules block SQLi/XSS and rate-based rules throttle abusive IPs. Nothing reaches the origin - red packets stop at the edge.' }
      ],
      build: {
        aws: [
          { t: 'Network foundation', d: 'Terraform module: VPC /16, 3 subnet tiers × 2-3 AZs, IGW, NAT GW per AZ, route tables, VPC endpoints for S3/ECR/Secrets Manager (keeps traffic private and cuts NAT cost).' },
          { t: 'Security layers', d: 'SG chaining: alb-sg ← cloudfront prefix list; web-sg ← alb-sg; app-sg ← ilb-sg; db-sg ← app-sg:5432. NACLs left mostly default. WAF web ACL attached to CloudFront.' },
          { t: 'CI', d: 'CodeBuild/GitHub Actions (OIDC role, no static keys): unit tests, SonarQube, dependency scan, build AMI with Packer per tier, push artifacts to S3/CodeArtifact.' },
          { t: 'CD', d: 'CodeDeploy Blue/Green per tier: new ASG from new Launch Template version, test listener validation, traffic shift on ALB, automatic rollback on CloudWatch alarm. Static assets synced to S3 + CloudFront invalidation.' },
          { t: 'Data', d: 'Aurora PostgreSQL with 1 writer + 1-2 readers, Flyway/Liquibase migrations run as a pipeline step before the app deploy (expand/contract).' }
        ],
        gcp: [
          { t: 'Network foundation', d: 'Shared VPC host project; regional subnets for web/app; Private Service Access range for Cloud SQL & Memorystore; Cloud NAT + Cloud Router; Private Google Access on subnets.' },
          { t: 'Security layers', d: 'Firewall rules by network tags / service accounts (web-sa → app-sa:8080), Cloud Armor policy (preconfigured WAF rules, rate limiting) on the global external Application LB.' },
          { t: 'CI', d: 'Cloud Build trigger: tests, SAST, build images per tier, store in Artifact Registry (or bake VM images); SBOM + Binary Authorization attestation.' },
          { t: 'CD', d: 'Regional MIGs per tier with rolling/canary updates; or move tiers to GKE / Cloud Run and use Cloud Deploy with canary phases. Static assets to a Cloud Storage backend bucket behind Cloud CDN.' },
          { t: 'Data', d: 'Cloud SQL HA (regional, synchronous standby in another zone) + read replica; Memorystore Standard tier (replica + failover).' }
        ],
        azure: [
          { t: 'Network foundation', d: 'Hub-spoke: hub VNet with Azure Firewall / Bastion; spoke VNet with web/app/data subnets, NSGs + ASGs, NAT Gateway on private subnets, Private Endpoints for SQL & Redis & Key Vault.' },
          { t: 'Security layers', d: 'Front Door Premium + WAF policy at the edge, Private Link origin to the internal App Gateway or Load Balancer, NSG rules referencing ASGs (web-asg → app-asg:8080).' },
          { t: 'CI', d: 'Azure Pipelines (or GitHub Actions with workload identity federation): build, test, scan, publish artifact / container image to ACR.' },
          { t: 'CD', d: 'Zone-redundant VMSS per tier with rolling upgrades; or App Service with deployment slots (staging → swap) for web/app tiers. Environments with approval gates for prod.' },
          { t: 'Data', d: 'Azure SQL Business Critical (zone-redundant, readable secondary) or PostgreSQL Flexible Server zone-redundant HA; Azure Cache for Redis with zone redundancy.' }
        ]
      },
      strategy: { name: 'Blue/Green per tier + canary at the edge', html: `<p>Each tier is deployed independently. Use <b>Blue/Green</b> for the web/app tiers (AWS CodeDeploy, GCP MIG canary update, Azure App Service slot swap / VMSS) and the CDN for gradual rollout of frontend assets (versioned file names = instant rollback).</p><p>Order matters: <b>DB migration (expand)</b> → <b>app tier</b> → <b>web tier</b> → <b>contract migration</b> in a later release.</p>` },
      talking: [
        'Defense in depth: WAF at edge → public LB only in public subnets → SG chaining → private data subnets → encryption at rest with KMS → secrets rotation.',
        'NAT Gateway per AZ (AWS) avoids an AZ-level single point of failure and cross-AZ data charges; VPC endpoints reduce NAT cost.',
        'Read replicas + cache-aside reduce DB load; mention cache invalidation and thundering herd (request coalescing, jittered TTLs).',
        'Independent scaling per tier with different metrics; scheduled scaling for known peaks.',
        'Know the RTO/RPO of each layer: stateless tiers ≈ seconds, DB failover ≈ 30-120s, RPO≈0 with sync replication.'
      ]
    });
  }

  /* ======================= 3. MICROSERVICES ON K8S ======================= */
  {
    const fes = ['fe-1', 'fe-2', 'fe-h', 'fe-r'];
    const ords = ['orders-1', 'orders-2', 'orders-h', 'orders-r'];
    const req = cart(['users'], ['lb'], ['ingress'], fes, ords, ['db']);
    const asyncP = cart(ords, ['queue'], ['worker-1', 'worker-2'], ['db']);
    const payP = cart(ords, ['pay-1', 'pay-2']);
    A.push({
      id: 'k8s-micro', icon: '☸️', name: 'Microservices on Kubernetes', tagline: 'EKS / GKE / AKS + GitOps + queue',
      overview: `<p>A production-grade microservices platform: services run as <b>Deployments</b> spread over worker nodes in multiple AZs, exposed through an <b>Ingress / Gateway API</b> controller backed by the cloud load balancer. Synchronous calls go service-to-service (optionally via a service mesh with mTLS); slow work is pushed to a <b>message queue</b> and handled by worker pods that autoscale on queue depth (KEDA).</p>
      <ul><li><b>Delivery:</b> CI builds & scans images → registry; <b>Argo CD</b> (GitOps) syncs manifests from Git into the cluster.</li>
      <li><b>Identity:</b> pods get cloud permissions via <b>IRSA / EKS Pod Identity</b>, <b>GKE Workload Identity</b>, or <b>AKS Workload Identity</b> - no static keys.</li>
      <li><b>Resilience:</b> replicas ≥ 2 with topology spread across zones, PodDisruptionBudgets, readiness probes, HPA + Cluster Autoscaler/Karpenter.</li></ul>`,
      scene: {
        w: 1200, h: 690,
        groups: [
          { id: 'cluster', kind: 'cluster', x: 268, y: 22, w: 700, h: 500, label: C('EKS cluster', 'GKE cluster', 'AKS cluster') },
          { id: 'node-1', kind: 'node', x: 425, y: 52, w: 530, h: 140, label: C('node-1 · us-east-1a', 'node-1 · zone a', 'node-1 · zone 1') },
          { id: 'node-2', kind: 'node', x: 425, y: 205, w: 530, h: 140, label: C('node-2 · us-east-1b', 'node-2 · zone b', 'node-2 · zone 2') },
          { id: 'node-3', kind: 'node', x: 425, y: 358, w: 530, h: 150, label: C('node-3 · us-east-1c', 'node-3 · zone c', 'node-3 · zone 3') },
          { kind: 'ext', x: 30, y: 560, w: 600, h: 110, label: 'CI pipeline' }
        ],
        nodes: [
          { id: 'users', x: 60, y: 285, label: 'Users', icon: '👥', role: 'Clients calling the public API.' },
          { id: 'lb', x: 185, y: 285, label: C('ALB / NLB', 'Cloud LB', 'App Gateway'), sub: C('LB Controller', 'GKE Gateway', 'AGIC / AGC'), icon: '⚖️', svc: 'net-lb', role: 'Cloud LB provisioned automatically by the in-cluster controller from Ingress/Gateway resources (AWS Load Balancer Controller, GKE Gateway controller, Application Gateway for Containers).' },
          { id: 'ingress', x: 345, y: 285, label: 'Ingress', sub: 'Gateway API', icon: '🚪', role: 'L7 routing rules: host/path → Service. TLS via cert-manager or cloud-managed certs.' },
          { id: 'prom', x: 345, y: 120, label: 'Prometheus', sub: 'scrapes /metrics', icon: '🔥', role: 'Pull-based metrics (kube-prometheus-stack). Alertmanager pages on SLO burn rate. Managed options: Amazon Managed Prometheus, Google Managed Prometheus, Azure Monitor managed Prometheus.' },
          { id: 'argocd', x: 345, y: 450, label: 'Argo CD', sub: 'GitOps sync', icon: '🐙', role: 'Continuously reconciles cluster state with the Git repo of manifests/Helm charts. Drift is detected and auto-healed; rollback = git revert.' },
          { id: 'fe-1', x: 500, y: 128, label: 'frontend', sub: 'pod', small: true, group: 'node-1', color: '#4f8cff', role: 'frontend Deployment replica (BFF). Readiness probe gates traffic.' },
          { id: 'orders-1', x: 630, y: 128, label: 'orders', sub: 'pod', small: true, group: 'node-1', color: '#ffb547', role: 'orders service replica: writes to Postgres, publishes OrderCreated to the queue.' },
          { id: 'worker-1', x: 760, y: 128, label: 'worker', sub: 'pod', small: true, group: 'node-1', color: '#cfa8ff', role: 'Async consumer scaled by KEDA on queue depth.' },
          { id: 'fe-h', x: 885, y: 128, label: 'frontend', sub: 'HPA +1', small: true, group: 'node-1', color: '#4f8cff', hidden: true, role: 'Replica added by the HorizontalPodAutoscaler (CPU 70% target).' },
          { id: 'fe-2', x: 500, y: 281, label: 'frontend', sub: 'pod', small: true, group: 'node-2', color: '#4f8cff', role: 'Second frontend replica in another zone (topologySpreadConstraints).' },
          { id: 'orders-2', x: 630, y: 281, label: 'orders', sub: 'pod', small: true, group: 'node-2', color: '#ffb547', role: 'orders replica in zone b.' },
          { id: 'pay-1', x: 760, y: 281, label: 'payments', sub: 'pod', small: true, group: 'node-2', color: '#2ee59d', role: 'payments service: mTLS-only, NetworkPolicy allows ingress solely from orders.' },
          { id: 'orders-h', x: 885, y: 281, label: 'orders', sub: 'HPA +1', small: true, group: 'node-2', color: '#ffb547', hidden: true, role: 'HPA scaled orders replica.' },
          { id: 'pay-2', x: 500, y: 438, label: 'payments', sub: 'pod', small: true, group: 'node-3', color: '#2ee59d', role: 'payments replica in zone c.' },
          { id: 'worker-2', x: 630, y: 438, label: 'worker', sub: 'pod', small: true, group: 'node-3', color: '#cfa8ff', role: 'Second worker replica.' },
          { id: 'fe-r', x: 760, y: 438, label: 'frontend', sub: 'rescheduled', small: true, group: 'node-3', color: '#4f8cff', hidden: true, role: 'Recreated by the ReplicaSet controller after node-2 died (after ~5 min default toleration for not-ready nodes, or immediately if evicted).' },
          { id: 'orders-r', x: 885, y: 438, label: 'orders', sub: 'rescheduled', small: true, group: 'node-3', color: '#ffb547', hidden: true, role: 'Rescheduled orders pod.' },
          { id: 'queue', x: 1085, y: 128, label: C('SQS', 'Pub/Sub', 'Service Bus'), sub: 'order events', icon: '📨', svc: 'msg-queue', role: 'Decouples orders from slow downstream work (emails, invoicing). DLQ after N failed deliveries.' },
          { id: 'db', x: 1085, y: 281, label: C('Aurora PG', 'Cloud SQL / AlloyDB', 'Azure DB for PG'), icon: '🛢️', svc: 'db-relational', role: 'Managed Postgres (HA). Each service owns its schema/database - no shared tables between services.' },
          { id: 'secrets', x: 1085, y: 438, label: C('Secrets Manager', 'Secret Manager', 'Key Vault'), icon: '🔐', svc: 'sec-secrets', role: 'Mounted into pods by the Secrets Store CSI driver or synced by External Secrets Operator, authenticated with workload identity.' },
          { id: 'dev', x: 95, y: 615, label: 'Developer', icon: '👩‍💻', role: 'Opens a PR; merge to main triggers CI.' },
          { id: 'git', x: 240, y: 615, label: 'Git repo', icon: '🌿', role: 'App repo + separate config/manifests repo (GitOps). CI bumps the image tag in the config repo.' },
          { id: 'ci', x: 390, y: 615, label: C('CodeBuild', 'Cloud Build', 'Azure Pipelines'), sub: 'test · scan · build', icon: '🏗️', svc: 'cicd-build', role: 'Builds the image (multi-stage), runs tests, Trivy scan, signs with cosign, generates SBOM.' },
          { id: 'registry', x: 545, y: 615, label: C('ECR', 'Artifact Registry', 'ACR'), icon: '📦', svc: 'container-registry', role: 'Private image registry with scan-on-push and immutable tags. Nodes pull via node identity.' },
          { id: 'mesh', x: 1085, y: 600, label: 'Observability', sub: 'OTel · Grafana', icon: '🔭', svc: 'obs-tracing', role: 'OpenTelemetry collector exports traces/metrics/logs to X-Ray / Cloud Trace / App Insights or Grafana stack.' }
        ],
        edges: [
          ['users', 'lb', { label: 'HTTPS' }], ['lb', 'ingress'], ['ingress', 'fe-1'], ['ingress', 'fe-2'], ['ingress', 'fe-h'], ['ingress', 'fe-r'],
          ['fe-1', 'orders-1'], ['fe-2', 'orders-2'], ['fe-1', 'orders-2', { dashed: true }], ['fe-2', 'orders-1', { dashed: true }],
          ['orders-1', 'queue'], ['orders-2', 'pay-1'], ['orders-1', 'db'], ['queue', 'worker-1'], ['queue', 'worker-2'], ['worker-2', 'db'],
          ['prom', 'fe-1', { dashed: true }], ['dev', 'git'], ['git', 'ci'], ['ci', 'registry'], ['git', 'argocd', { dashed: true, label: 'watch manifests' }],
          ['registry', 'pay-2', { dashed: true, label: 'image pull' }], ['orders-2', 'secrets', { dashed: true }], ['pay-1', 'mesh', { dashed: true }]
        ],
        flows: [
          { paths: req, every: 850 }, { paths: rot(req, 5), every: 900 }, { paths: rot(req, 10), every: 950 },
          { paths: asyncP, every: 1500, color: '#cfa8ff' }, { paths: rot(asyncP, 3), every: 1700, color: '#cfa8ff' },
          { paths: payP, every: 1600, color: '#2ee59d' },
          { paths: [['prom', 'fe-1'], ['prom', 'fe-2']], every: 2500, color: '#ff8a5c', speed: 140 },
          { path: ['dev', 'git', 'ci', 'registry'], every: 3600, color: '#2ee59d' },
          { path: ['git', 'argocd'], every: 3600, color: '#ffb547' }
        ]
      },
      actions: [
        { label: '💥 Kill node-2', down: ['node-2'], show: ['fe-r', 'orders-r'], text: 'node-2 stops heartbeating → node controller marks it NotReady → after the toleration (default 300s) pods are evicted → ReplicaSets create replacements → scheduler places them on node-3. With ≥2 replicas spread across zones, users saw no outage because the Service endpoints removed the dead pods immediately when readiness failed.' },
        { label: '📈 HPA scale-out', show: ['fe-h', 'orders-h'], rate: 2.4, text: 'Traffic grows → metrics-server reports CPU > 70% → HPA increases replicas → if pods are Pending for lack of capacity, Cluster Autoscaler / Karpenter / GKE Autopilot / AKS node autoprovisioning adds nodes (~60-90s).' },
        { label: '🛢️ DB outage', down: ['db'], text: 'Database is unreachable: synchronous paths fail (circuit breakers should open and return fast errors / degraded responses), while async order events stay safely in the queue and are processed once the DB recovers. This is why queues improve resilience.' }
      ],
      build: {
        aws: [
          { t: 'Cluster', d: 'Terraform (terraform-aws-modules/eks): EKS with managed node groups or Karpenter, private endpoint, add-ons (VPC CNI, CoreDNS, kube-proxy, EBS CSI), AWS Load Balancer Controller, ExternalDNS, cert-manager.' },
          { t: 'CI', d: 'GitHub Actions/CodeBuild: test → docker build (multi-stage, distroless) → Trivy/Inspector scan → push to ECR (immutable tags = git SHA) → cosign sign → PR to config repo bumping the tag.' },
          { t: 'CD (GitOps)', d: 'Argo CD ApplicationSet per env (dev → staging → prod). Argo Rollouts canary 10% → 50% → 100% with analysis on CloudWatch/Prometheus error rate.' },
          { t: 'Identity & secrets', d: 'EKS Pod Identity / IRSA maps a Kubernetes ServiceAccount to an IAM role; External Secrets Operator syncs from Secrets Manager.' },
          { t: 'Messaging', d: 'SQS standard queue with DLQ (maxReceiveCount 5); KEDA scaler on ApproximateNumberOfMessagesVisible.' }
        ],
        gcp: [
          { t: 'Cluster', d: 'Terraform: regional GKE (Autopilot or Standard with node auto-provisioning), private nodes, Dataplane V2 (eBPF NetworkPolicy), Workload Identity enabled, Gateway API.' },
          { t: 'CI', d: 'Cloud Build: test → build with Kaniko/Buildpacks → push to Artifact Registry (vulnerability scanning) → Binary Authorization attestation.' },
          { t: 'CD', d: 'Cloud Deploy delivery pipeline (dev → staging → prod) with canary strategy and approvals, or Argo CD / Config Sync for GitOps.' },
          { t: 'Identity & secrets', d: 'GKE Workload Identity Federation: KSA principal granted roles directly; Secret Manager CSI add-on.' },
          { t: 'Messaging', d: 'Pub/Sub topic + pull subscription with dead-letter topic and retry policy; KEDA or HPA on external metric num_undelivered_messages.' }
        ],
        azure: [
          { t: 'Cluster', d: 'Terraform/Bicep: AKS with Azure CNI Overlay + Cilium, availability zones 1-2-3, system & user node pools, cluster autoscaler, Application Gateway for Containers / managed NGINX ingress.' },
          { t: 'CI', d: 'Azure Pipelines: test → build → push to ACR → Defender for Containers scan; ACR tasks for base image updates.' },
          { t: 'CD', d: 'GitOps with Flux (AKS GitOps extension) or Argo CD; Azure Pipelines environments with approvals for prod; Flagger for canary.' },
          { t: 'Identity & secrets', d: 'AKS Workload Identity (federated credential on a user-assigned managed identity); Key Vault Secrets Store CSI driver.' },
          { t: 'Messaging', d: 'Service Bus queue with dead-lettering (MaxDeliveryCount 10); KEDA azure-servicebus scaler.' }
        ]
      },
      strategy: { name: 'Canary with automated analysis (Argo Rollouts / Flagger / Cloud Deploy)', html: `<p>Each microservice ships independently. A <b>canary</b> sends 5-10% of traffic to the new ReplicaSet, an <b>AnalysisTemplate</b> queries Prometheus (error rate &lt; 1%, p99 &lt; 300ms) and automatically promotes or aborts. Rolling updates (<code>maxSurge: 25%</code>, <code>maxUnavailable: 0</code>) are the safe default for low-risk services.</p><p>Contract safety between services: backward-compatible APIs, consumer-driven contract tests (Pact), and versioned events.</p>` },
      talking: [
        'Requests/limits + HPA + Cluster Autoscaler/Karpenter: HPA scales pods, CA/Karpenter scales nodes - explain how they interact (Pending pods trigger node scale-up).',
        'PodDisruptionBudgets + topologySpreadConstraints keep services available during node drains/upgrades and zone failures.',
        'GitOps: Git is the source of truth, pull-based deploys, no cluster credentials in CI, easy audit and rollback.',
        'Workload identity instead of static cloud keys in Kubernetes Secrets.',
        'Async via queues for resilience: retries with backoff, idempotent consumers, DLQ alerts.'
      ]
    });
  }

  /* ======================= 4. SERVERLESS ======================= */
  {
    const api = [['users', 'apigw', 'fn-api', 'nosql'], ['users', 'apigw', 'fn-api2', 'nosql']];
    A.push({
      id: 'serverless', icon: '⚡', name: 'Serverless App', tagline: 'Static SPA + API + event processing',
      overview: `<p>No servers to patch: a static SPA served from object storage via CDN, an API gateway fronting <b>functions</b>, a serverless NoSQL database, and an <b>event-driven</b> pipeline for uploads (object created → event bus → queue → worker function).</p>
      <ul><li><b>Scales to zero</b> and to thousands of concurrent executions automatically; pay per request.</li>
      <li><b>Watch-outs:</b> cold starts, concurrency limits (account/region quotas), execution time limits (Lambda 15 min), idempotency (at-least-once events), observability across many small functions.</li></ul>`,
      scene: {
        w: 1100, h: 560,
        groups: [
          { kind: 'region', x: 300, y: 30, w: 785, h: 515, label: C('Managed services (no VPC needed)', 'Fully managed', 'Fully managed') },
          { kind: 'danger', x: 840, y: 470, w: 160, h: 70, label: '' }
        ],
        nodes: [
          { id: 'users', x: 70, y: 290, label: 'Users', icon: '👥', role: 'SPA in the browser.' },
          { id: 'cdn', x: 200, y: 150, label: C('CloudFront', 'Cloud CDN', 'Front Door'), icon: '🌍', svc: 'net-cdn', role: 'Serves the SPA bundle from edge locations.' },
          { id: 'static', x: 390, y: 80, label: C('S3 website', 'Cloud Storage', 'Blob static site'), icon: '🪣', svc: 'storage-object', role: 'index.html + JS bundles. Hashed filenames, long cache TTLs; index.html with short TTL.' },
          { id: 'auth', x: 200, y: 440, label: C('Cognito', 'Identity Platform', 'Entra External ID'), icon: '🪪', svc: 'sec-identity', role: 'User sign-up/sign-in (OIDC). Issues a JWT the API gateway validates before invoking any function.' },
          { id: 'apigw', x: 400, y: 290, label: C('API Gateway', 'API Gateway', 'API Management'), sub: 'JWT auth · throttling', icon: '🚦', svc: 'net-apigw', role: 'Routes /api/* to functions; validates JWT, enforces rate limits/usage plans, request validation.' },
          { id: 'fn-api', x: 590, y: 220, label: C('Lambda', 'Cloud Run function', 'Azure Function'), sub: 'API handler', icon: 'λ', svc: 'serverless-functions', role: 'Stateless handler, one execution environment per concurrent request (Lambda). Reuses DB connections across warm invocations.' },
          { id: 'fn-api2', x: 590, y: 130, label: C('Lambda', 'Cloud Run function', 'Azure Function'), sub: 'concurrent copy', icon: 'λ', svc: 'serverless-functions', hidden: true, role: 'Additional concurrent execution environments spin up automatically (cold start ~100ms-1s+ depending on runtime/package size).' },
          { id: 'nosql', x: 800, y: 220, label: C('DynamoDB', 'Firestore', 'Cosmos DB'), icon: '🗄️', svc: 'db-nosql', role: 'Serverless key-value/document DB. Design the partition key for even distribution; on-demand capacity.' },
          { id: 'uploads', x: 400, y: 450, label: C('S3 uploads', 'GCS uploads', 'Blob uploads'), icon: '🪣', svc: 'storage-object', role: 'Users PUT files directly via presigned/signed URLs - the API never proxies large payloads.' },
          { id: 'events', x: 590, y: 450, label: C('EventBridge', 'Eventarc', 'Event Grid'), icon: '📣', svc: 'msg-pubsub', role: 'Object-created event routed by rules to targets.' },
          { id: 'queue', x: 760, y: 380, label: C('SQS', 'Pub/Sub', 'Service Bus'), icon: '📨', svc: 'msg-queue', role: 'Buffers events, smooths bursts, enables retries + DLQ; batch size & visibility timeout tuned to function timeout.' },
          { id: 'worker', x: 960, y: 300, label: C('Lambda worker', 'Cloud Run fn worker', 'Function worker'), sub: 'thumbnail / OCR', icon: 'λ', svc: 'serverless-functions', role: 'Processes the file and writes metadata to the DB. Must be idempotent (events are at-least-once).' },
          { id: 'dlq', x: 920, y: 505, label: C('SQS DLQ', 'Dead-letter topic', 'Dead-letter queue'), icon: '🪦', svc: 'msg-queue', role: 'Poison messages land here after max receive count; alarm on DLQ depth > 0.' },
          { id: 'mon', x: 800, y: 90, label: C('CloudWatch + X-Ray', 'Monitoring + Trace', 'App Insights'), icon: '🔭', svc: 'obs-tracing', small: true, role: 'Per-function metrics (duration, errors, throttles, concurrency) and distributed tracing.' }
        ],
        edges: [
          ['users', 'cdn'], ['cdn', 'static'], ['users', 'auth', { label: 'login → JWT' }], ['users', 'apigw', { label: 'Bearer JWT' }],
          ['apigw', 'fn-api'], ['apigw', 'fn-api2'], ['fn-api', 'nosql'], ['fn-api2', 'nosql'], ['users', 'uploads', { label: 'presigned PUT' }],
          ['uploads', 'events'], ['events', 'queue'], ['queue', 'worker'], ['worker', 'nosql'], ['queue', 'dlq', { dashed: true }], ['fn-api', 'mon', { dashed: true }]
        ],
        flows: [
          { path: ['users', 'cdn', 'static'], every: 1600, color: '#2ee59d' },
          { path: ['users', 'auth'], every: 2600, color: '#cfa8ff' },
          { paths: api, every: 700 }, { paths: [api[1], api[0]], every: 760, rateFlag: 'burst' },
          { path: ['users', 'uploads', 'events', 'queue', 'worker', 'nosql'], every: 1500, color: '#ffb547', partial: true },
          { if: 'poison', path: ['queue', 'dlq'], every: 1500, color: '#ff5c7a' }
        ]
      },
      actions: [
        { label: '🚀 Traffic burst', show: ['fn-api2'], rate: 3, flags: ['burst'], text: 'Concurrency scales automatically (Lambda: +1000 concurrent envs every 10s per function). Watch for account concurrency limits, throttling (429) and downstream DB limits - use reserved/provisioned concurrency for latency-critical paths.' },
        { label: '☠️ Worker failing', down: ['worker'], flags: ['poison'], text: 'The worker throws on a bad file. Messages are retried (visibility timeout) and after maxReceiveCount move to the DLQ. Healthy messages continue once fixed; redrive the DLQ after deploying the fix. Without a queue, these events would be lost or retried uncontrolled.' }
      ],
      build: {
        aws: [
          { t: 'IaC', d: 'AWS SAM / CDK / Serverless Framework / Terraform define functions, API Gateway (HTTP API), DynamoDB, S3 + event notifications → EventBridge, SQS + DLQ, IAM roles per function (least privilege).' },
          { t: 'CI', d: 'Unit tests + lint, package (zip or container image ≤10GB), `sam build`, security scan, upload artifacts to S3.' },
          { t: 'CD', d: '`sam deploy` via CodePipeline per stage account. Lambda versions + aliases; CodeDeploy traffic shifting (Canary10Percent5Minutes / Linear10PercentEvery1Minute) with CloudWatch alarms for auto-rollback.' },
          { t: 'Frontend', d: 'Build SPA → `aws s3 sync` → CloudFront invalidation of /index.html only.' }
        ],
        gcp: [
          { t: 'IaC', d: 'Terraform: Cloud Run functions (2nd gen = Cloud Run), API Gateway or Cloud Run behind global LB, Firestore, Cloud Storage + Eventarc trigger, Pub/Sub + dead-letter topic, per-function service accounts.' },
          { t: 'CI', d: 'Cloud Build: tests, build via buildpacks, push to Artifact Registry.' },
          { t: 'CD', d: '`gcloud run deploy --no-traffic` then `gcloud run services update-traffic --to-revisions=NEW=10` → gradual increase; Cloud Deploy supports Cloud Run canary.' },
          { t: 'Frontend', d: 'Firebase Hosting or Cloud Storage bucket behind LB + Cloud CDN.' }
        ],
        azure: [
          { t: 'IaC', d: 'Bicep/Terraform: Function App (Flex Consumption plan), API Management (consumption tier), Cosmos DB serverless, Storage + Event Grid subscription, Service Bus queue with dead-lettering, managed identities.' },
          { t: 'CI', d: 'Azure Pipelines / GitHub Actions: build, test, `func pack` / zip deploy artifact.' },
          { t: 'CD', d: 'Deploy to a staging slot (where the plan supports slots) and swap, or use App Service / Container Apps revisions with traffic splitting.' },
          { t: 'Frontend', d: 'Azure Static Web Apps (built-in CI/CD and preview environments per PR) or Blob static website + Front Door.' }
        ]
      },
      strategy: { name: 'Traffic shifting with weighted aliases / revisions', html: `<p>Functions are versioned immutably. An <b>alias</b> (Lambda) or <b>traffic split</b> (Cloud Run revisions, Container Apps revisions, slots) sends a percentage to the new version - <b>canary</b> or <b>linear</b> - and CloudWatch/Monitoring alarms roll back automatically.</p>` },
      talking: [
        'Cold starts: package size, runtime choice, VPC attachment (much improved with Hyperplane ENIs), provisioned concurrency / min instances, SnapStart for Java.',
        'Idempotency keys for at-least-once delivery; partial batch failure reporting for SQS-triggered Lambdas.',
        'Throttling & concurrency limits protect downstream systems (reserved concurrency as a bulkhead).',
        'Presigned URLs avoid API payload limits (API Gateway 10MB, Lambda 6MB sync).',
        'Cost model: great for spiky/low traffic; at constant high throughput containers can be cheaper.'
      ]
    });
  }

  /* ======================= 5. EVENT STREAMING ======================= */
  {
    const prods = ['iot', 'web', 'svc'];
    A.push({
      id: 'streaming', icon: '🌊', name: 'Real-time Data Pipeline', tagline: 'Stream ingest → process → warehouse',
      overview: `<p>Event-driven analytics: producers publish events to a <b>durable stream</b>; a <b>stream processor</b> does windowed aggregations and anomaly detection; results land in a <b>data warehouse</b> for BI, while raw events are archived to a data lake for replay and batch ETL.</p>
      <ul><li>The stream decouples producers from consumers and <b>retains</b> data (Kinesis 24h-365d, Pub/Sub up to 31d, Event Hubs 1-90d), so a crashed consumer simply resumes from its checkpoint.</li>
      <li>Ordering is per <b>partition/shard/ordering key</b>; throughput scales with partitions.</li>
      <li>Exactly-once outcomes come from idempotent sinks + checkpointing (Flink/Beam), not from the transport.</li></ul>`,
      scene: {
        w: 1100, h: 520,
        groups: [
          { kind: 'ext', x: 18, y: 50, w: 150, h: 420, label: 'Producers' },
          { kind: 'region', x: 190, y: 30, w: 895, h: 470, label: C('AWS analytics', 'GCP data platform', 'Azure data platform') }
        ],
        nodes: [
          { id: 'iot', x: 92, y: 130, label: 'IoT / Mobile', icon: '📱', role: 'Devices sending telemetry (MQTT via IoT Core/Hub or HTTPS).' },
          { id: 'web', x: 92, y: 260, label: 'Clickstream', icon: '🌐', role: 'Web/app analytics events.' },
          { id: 'svc', x: 92, y: 390, label: 'Microservices', icon: '⚙️', role: 'Domain events (OrderPlaced, PaymentFailed).' },
          { id: 'ingest', x: 290, y: 260, label: C('Kinesis Streams', 'Pub/Sub', 'Event Hubs'), sub: 'partitions · retention', icon: '🌊', svc: 'msg-stream', role: 'Durable, partitioned, replayable log. Capacity: Kinesis shards (1MB/s in each) or on-demand; Event Hubs throughput/processing units; Pub/Sub autoscaling.' },
          { id: 'proc', x: 500, y: 170, label: C('Managed Flink', 'Dataflow', 'Stream Analytics'), sub: 'windows · anomaly', icon: '🧮', svc: 'data-processing', role: 'Stateful stream processing: tumbling/sliding windows, joins, watermarks for late data, checkpoints for exactly-once state.' },
          { id: 'proc2', x: 500, y: 85, label: C('Flink (scaled)', 'Dataflow worker+', 'SU scaled'), icon: '🧮', svc: 'data-processing', hidden: true, role: 'Autoscaled processing capacity (Dataflow horizontal autoscaling / Flink parallelism).' },
          { id: 'raw', x: 500, y: 380, label: C('Firehose → S3', 'GCS raw zone', 'ADLS Gen2 raw'), sub: 'data lake (parquet)', icon: '🪣', svc: 'storage-object', role: 'Cheap immutable archive for replay, ML training and compliance. Partitioned by date.' },
          { id: 'wh', x: 720, y: 170, label: C('Redshift', 'BigQuery', 'Synapse / Fabric'), icon: '🏬', svc: 'db-warehouse', role: 'Columnar warehouse for SQL analytics. BigQuery supports streaming inserts / Storage Write API directly.' },
          { id: 'etl', x: 720, y: 300, label: C('AWS Glue', 'Dataflow batch', 'Data Factory'), sub: 'nightly batch', icon: '🔁', svc: 'data-processing', role: 'Batch ETL / backfills from the lake into the warehouse.' },
          { id: 'alert', x: 720, y: 420, label: C('Lambda', 'Cloud Run fn', 'Azure Function'), sub: 'anomaly alert', icon: 'λ', svc: 'serverless-functions', role: 'Triggered on anomaly events from the processor.' },
          { id: 'bi', x: 950, y: 170, label: C('QuickSight', 'Looker', 'Power BI'), icon: '📊', role: 'Dashboards over the warehouse.' },
          { id: 'notify', x: 950, y: 420, label: C('SNS', 'Pub/Sub → PagerDuty', 'Event Grid → Teams'), icon: '🚨', svc: 'msg-pubsub', role: 'Fan-out notifications to on-call / chat.' }
        ],
        edges: [
          ['iot', 'ingest'], ['web', 'ingest'], ['svc', 'ingest'], ['ingest', 'proc'], ['ingest', 'proc2'], ['ingest', 'raw', { label: 'archive' }],
          ['proc', 'wh'], ['proc2', 'wh'], ['raw', 'etl'], ['etl', 'wh'], ['wh', 'bi'], ['proc', 'alert', { dashed: true, label: 'anomaly' }], ['alert', 'notify']
        ],
        flows: prods.map((p, i) => ({ paths: [[p, 'ingest', 'proc', 'wh', 'bi'], [p, 'ingest', 'proc2', 'wh', 'bi']], every: 700 + i * 90, partial: true }))
          .concat(prods.map((p, i) => ({ paths: [[p, 'ingest', 'proc2', 'wh'], [p, 'ingest', 'proc', 'wh']], every: 900 + i * 70, partial: true, rateFlag: 'spike' })))
          .concat([
            { path: ['ingest', 'raw'], every: 1200, color: '#2ee59d' },
            { path: ['raw', 'etl', 'wh'], every: 2800, color: '#cfa8ff' },
            { path: ['proc', 'alert', 'notify'], every: 3400, color: '#ff5c7a' }
          ])
      },
      actions: [
        { label: '📈 10x event spike', show: ['proc2'], rate: 2.8, flags: ['spike'], text: 'The stream absorbs the burst (it is a buffer). Processing autoscales: Dataflow adds workers based on backlog & CPU, Flink rescales parallelism, Stream Analytics streaming units scale. Producers only throttle if partition write limits are hit - choose partition keys with high cardinality to avoid hot shards.' },
        { label: '💥 Processor crash', down: ['proc'], text: 'Processing stops but nothing is lost: events accumulate in the stream within the retention window (watch the consumer lag / iterator age metric). On restart the job resumes from its last checkpoint/offset and catches up. Alert on lag, not just on errors.' }
      ],
      build: {
        aws: [
          { t: 'IaC', d: 'Terraform: Kinesis Data Streams (on-demand), Firehose to S3 (Parquet conversion via Glue schema), Managed Service for Apache Flink app, Redshift Serverless, Glue catalog + crawlers.' },
          { t: 'Code', d: 'Flink job (Java/PyFlink) built with Maven in CodeBuild, JAR uploaded to S3, application updated with snapshot to preserve state.' },
          { t: 'Deploy', d: 'Update Flink application with a savepoint/snapshot → new version resumes from state. Blue/green for breaking schema changes with a schema registry (Glue Schema Registry).' }
        ],
        gcp: [
          { t: 'IaC', d: 'Terraform: Pub/Sub topic + subscriptions (with schema), Dataflow Flex Template, BigQuery datasets with partitioned tables, GCS lake buckets with lifecycle rules.' },
          { t: 'Code', d: 'Apache Beam pipeline packaged as a Flex Template container in Artifact Registry via Cloud Build.' },
          { t: 'Deploy', d: '`gcloud dataflow flex-template run --update` (in-place update with compatible transforms) or drain the old job and start the new one. BigQuery subscriptions can write Pub/Sub directly into tables for simple cases.' }
        ],
        azure: [
          { t: 'IaC', d: 'Bicep/Terraform: Event Hubs namespace (Capture to ADLS Gen2), Stream Analytics job (or Databricks / Fabric Real-Time Intelligence), Synapse or Fabric warehouse, Data Factory pipelines.' },
          { t: 'Code', d: 'Stream Analytics SQL query stored in Git; ASA CI/CD npm package builds ARM templates.' },
          { t: 'Deploy', d: 'Azure Pipelines deploys the ASA job (stop → update → start from last output time) and Data Factory via ARM template export / publish branch.' }
        ]
      },
      strategy: { name: 'Stateful job upgrade with savepoints / drain & replace', html: `<p>Streaming jobs are <b>stateful</b>: upgrades must preserve state. Take a <b>savepoint</b> (Flink) or use Dataflow <b>update</b>, deploy the new version from that state, and keep the old job version ready to restore. For incompatible changes run the new job in parallel writing to a new table (blue/green), backfill from the lake, then switch consumers.</p>` },
      talking: [
        'Queue vs stream: queues delete on ack and spread work; streams retain an ordered log that many consumer groups can replay independently.',
        'Partition key choice = ordering + throughput. Hot keys create hot shards.',
        'At-least-once delivery + idempotent writes (MERGE/upsert with event id) ≈ effectively-once.',
        'Monitor consumer lag (iterator age / oldest unacked message age / Event Hubs incoming vs outgoing).',
        'Schema evolution with a schema registry (Avro/Protobuf, backward compatible).'
      ]
    });
  }

  /* ======================= 6. MULTI-REGION DR ======================= */
  A.push({
    id: 'multi-region', icon: '🌎', name: 'Multi-Region DR', tagline: 'Warm standby, global DNS failover',
    overview: `<p>Protects against a <b>full regional outage</b>. The primary region serves traffic; a DR region runs a scaled-down copy (<b>warm standby</b>) with continuously replicated data. Global DNS / a global load balancer health-checks the primary and fails over automatically.</p>
    <table><tr><th>Strategy</th><th>RTO</th><th>RPO</th><th>Cost</th></tr>
    <tr><td>Backup & restore</td><td>hours</td><td>hours (last backup)</td><td>$</td></tr>
    <tr><td>Pilot light (data replicated, compute off)</td><td>10s of minutes</td><td>minutes</td><td>$$</td></tr>
    <tr><td><b>Warm standby</b> (small running copy)</td><td>minutes</td><td>seconds</td><td>$$$</td></tr>
    <tr><td>Active-active multi-region</td><td>~0 (seconds)</td><td>~0 / seconds</td><td>$$$$</td></tr></table>`,
    scene: {
      w: 1200, h: 600,
      groups: [
        { id: 'region-a', kind: 'region', x: 330, y: 40, w: 410, h: 520, label: C('us-east-1 · PRIMARY', 'us-central1 · PRIMARY', 'East US · PRIMARY') },
        { id: 'region-b', kind: 'az', x: 790, y: 40, w: 395, h: 520, label: C('us-west-2 · DR (warm)', 'us-east1 · DR (warm)', 'West US 2 · DR (warm)') }
      ],
      nodes: [
        { id: 'users', x: 70, y: 300, label: 'Users', icon: '👥', role: 'Global users.' },
        { id: 'gdns', x: 215, y: 300, label: C('Route 53', 'Global LB / DNS', 'Front Door'), sub: 'health-checked failover', icon: '🧭', svc: 'net-dns', role: 'Route 53 failover routing with health checks, GCP global external LB (anycast IP, automatic cross-region failover), Azure Front Door / Traffic Manager priority routing.' },
        { id: 'lb-a', x: 420, y: 300, label: 'Load Balancer', icon: '⚖️', group: 'region-a', svc: 'net-lb', role: 'Regional entry point in the primary region.' },
        { id: 'app-a', x: 560, y: 220, label: 'App fleet', sub: '100% capacity', icon: '⚙️', group: 'region-a', svc: 'containers-k8s', role: 'Full production capacity.' },
        { id: 'app-a2', x: 560, y: 390, label: 'App fleet', sub: '100% capacity', icon: '⚙️', group: 'region-a', svc: 'containers-k8s', role: 'Full production capacity (second AZ).' },
        { id: 'db-a', x: 670, y: 120, label: C('Aurora Global (W)', 'Cloud SQL primary', 'Azure SQL primary'), icon: '🛢️', group: 'region-a', svc: 'db-relational', role: 'Writer. Aurora Global Database replicates storage cross-region with typical lag < 1s; Cloud SQL cross-region read replica; Azure SQL failover groups / active geo-replication.' },
        { id: 'obj-a', x: 670, y: 490, label: C('S3 bucket', 'GCS bucket', 'Blob (GRS)'), icon: '🪣', group: 'region-a', svc: 'storage-object', role: 'Object storage with cross-region replication (S3 CRR / GCS dual- or multi-region / Azure GRS/GZRS).' },
        { id: 'lb-b', x: 880, y: 300, label: 'Load Balancer', icon: '⚖️', group: 'region-b', svc: 'net-lb', role: 'Pre-provisioned LB in DR region (IaC keeps both regions identical).' },
        { id: 'app-b', x: 1000, y: 300, label: 'App fleet', sub: '20% capacity', icon: '⚙️', group: 'region-b', svc: 'containers-k8s', role: 'Warm standby: same version deployed by the same pipeline, scaled down.' },
        { id: 'app-b2', x: 1000, y: 410, label: 'App fleet', sub: 'scaled to 100%', icon: '⚙️', group: 'region-b', hidden: true, svc: 'containers-k8s', role: 'Scaled up during failover (autoscaling or runbook).' },
        { id: 'db-b', x: 1085, y: 120, label: C('Aurora Global (R)', 'DR replica', 'Geo-secondary'), icon: '🛢️', group: 'region-b', svc: 'db-relational', role: 'Async replica → promoted to writer during failover (Aurora global failover ~1 min, managed planned switchover with RPO 0).' },
        { id: 'obj-b', x: 1085, y: 490, label: C('S3 replica', 'GCS (dual-region)', 'Blob secondary'), icon: '🪣', group: 'region-b', svc: 'storage-object', role: 'Replicated objects.' }
      ],
      edges: [
        ['users', 'gdns'], ['gdns', 'lb-a', { label: 'primary' }], ['gdns', 'lb-b', { dashed: true, label: 'failover' }],
        ['lb-a', 'app-a'], ['lb-a', 'app-a2'], ['app-a', 'db-a'], ['app-a2', 'db-a'], ['lb-b', 'app-b'], ['lb-b', 'app-b2'], ['app-b', 'db-b'], ['app-b2', 'db-b'],
        ['db-a', 'db-b', { label: 'async replication (<1s lag)' }], ['obj-a', 'obj-b', { label: 'cross-region replication' }], ['app-a2', 'obj-a']
      ],
      flows: [
        { paths: [['users', 'gdns', 'lb-a', 'app-a', 'db-a'], ['users', 'gdns', 'lb-b', 'app-b', 'db-b']], every: 800 },
        { paths: [['users', 'gdns', 'lb-a', 'app-a2', 'db-a'], ['users', 'gdns', 'lb-b', 'app-b2', 'db-b'], ['users', 'gdns', 'lb-b', 'app-b', 'db-b']], every: 850 },
        { paths: [['users', 'gdns', 'lb-a', 'app-a2', 'obj-a'], ['users', 'gdns', 'lb-b', 'app-b', 'db-b']], every: 1300 },
        { path: ['db-a', 'db-b'], every: 1200, color: '#cfa8ff' },
        { path: ['obj-a', 'obj-b'], every: 1900, color: '#cfa8ff' },
        { path: ['gdns', 'lb-b'], every: 2400, color: '#8d9bb5', speed: 140 }
      ]
    },
    actions: [
      { label: '🌋 Region outage', down: ['region-a'], show: ['app-b2'], text: 'Primary region fails. Health checks fail (e.g. 3 × 10s) → DNS/global LB routes to the DR region → DB replica promoted to writer (Aurora Global failover / Cloud SQL replica promotion / Azure SQL failover group) → DR fleet scales from 20% to 100%. RTO ≈ minutes, RPO ≈ replication lag (seconds). Run game days to prove it!' }
    ],
    build: {
      aws: [
        { t: 'IaC per region', d: 'One Terraform root module instantiated per region (provider alias), same modules → identical stacks. Global resources (Route 53, IAM) in a separate state.' },
        { t: 'Data', d: 'Aurora Global Database, DynamoDB Global Tables (active-active), S3 CRR with Replication Time Control, ECR replication, Secrets Manager replica secrets, KMS multi-Region keys.' },
        { t: 'Pipeline', d: 'Deploy to the DR region first-ish or in parallel waves (region by region) so both always run the same version; Route 53 ARC (Application Recovery Controller) for controlled failover.' },
        { t: 'Prove it', d: 'Quarterly game days with AWS FIS (Fault Injection Service); runbooks automated with SSM Automation.' }
      ],
      gcp: [
        { t: 'IaC per region', d: 'Terraform modules per region; global external Application LB with backends in both regions (it is global by design - one anycast IP).' },
        { t: 'Data', d: 'Cloud SQL cross-region replica (or Spanner multi-region for active-active, 99.999%), GCS dual-region buckets with turbo replication, Artifact Registry multi-region.' },
        { t: 'Pipeline', d: 'Cloud Deploy targets per region (multi-target / parallel deployment).' },
        { t: 'Prove it', d: 'DR drills: promote replica, verify LB failover with backend health; Backup and DR Service for VM/DB backups.' }
      ],
      azure: [
        { t: 'IaC per region', d: 'Bicep/Terraform deployed to paired regions; Front Door Premium (global anycast) with origin groups and priority routing.' },
        { t: 'Data', d: 'Azure SQL auto-failover groups (listener endpoint stays the same), Cosmos DB multi-region writes, GZRS/RA-GZRS storage, ACR geo-replication.' },
        { t: 'Pipeline', d: 'Multi-stage pipeline with region stages (deploy West after East passes health).' },
        { t: 'Prove it', d: 'Azure Site Recovery for VM workloads, Chaos Studio experiments, documented failover runbooks.' }
      ]
    },
    strategy: { name: 'Region-by-region progressive rollout (waves)', html: `<p>Never deploy to all regions at once. Big companies use <b>waves</b>: canary region → one region → remaining regions, with bake time and automated health checks between waves. This limits blast radius and keeps the DR region a known-good fallback.</p>` },
    talking: [
      'Define RTO/RPO with the business first, then choose backup/restore, pilot light, warm standby or active-active.',
      'Async cross-region replication means RPO > 0; synchronous cross-region replication adds latency to every write.',
      'DNS TTLs and client caching affect failover time; global anycast LBs (GCP LB, Front Door) fail over faster than DNS.',
      'Avoid hidden single-region dependencies: CI/CD, secrets, container registry, IAM/identity, DNS control plane.',
      'Untested DR = no DR. Game days, chaos experiments, and automated runbooks.'
    ]
  });

  window.ARCHITECTURES = A;
})();
