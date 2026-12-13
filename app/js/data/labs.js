/* Interactive lab scenes: Kubernetes internals, IaC, messaging, and per-service mini animations */
(function () {
  const C = (aws, gcp, azure) => ({ aws, gcp, azure });

  /* ======================= KUBERNETES ======================= */
  const K8S = {};
  K8S.apply = {
    name: 'kubectl apply journey', icon: '🚀',
    intro: 'Step through exactly what happens - component by component - when you run <code>kubectl apply -f deployment.yaml</code> for a Deployment with 2 replicas. This is one of the most-asked senior Kubernetes questions.',
    scene: {
      w: 1100, h: 560,
      groups: [
        { kind: 'plane', x: 200, y: 26, w: 380, h: 510, label: C('Control plane (managed by EKS)', 'Control plane (managed by GKE)', 'Control plane (managed by AKS)') },
        { id: 'n1', kind: 'node', x: 630, y: 26, w: 450, h: 245, label: 'Worker node-1' },
        { id: 'n2', kind: 'node', x: 630, y: 291, w: 450, h: 245, label: 'Worker node-2' }
      ],
      nodes: [
        { id: 'kubectl', x: 85, y: 280, label: 'kubectl', sub: 'you', icon: '⌨️', role: 'CLI that talks REST/HTTPS to the API server using your kubeconfig credentials (cloud auth plugins: aws eks get-token, gke-gcloud-auth-plugin, kubelogin).' },
        { id: 'api', x: 320, y: 280, label: 'kube-apiserver', sub: 'authn · authz · admission', icon: '🧠', role: 'The only component that talks to etcd. Everything (controllers, scheduler, kubelets) watches the API server. Stateless and horizontally scalable.' },
        { id: 'etcd', x: 320, y: 470, label: 'etcd', sub: 'Raft key-value store', icon: '🗃️', role: 'Distributed, strongly consistent KV store holding all cluster state. Quorum = (n/2)+1, so run 3 or 5 members. Back it up (etcdctl snapshot save) on self-managed clusters.' },
        { id: 'ccm', x: 320, y: 95, label: 'cloud-controller', sub: 'LBs · routes · nodes', icon: '☁️', role: 'Integrates with the cloud API: creates load balancers for Service type=LoadBalancer, manages node lifecycle and routes.' },
        { id: 'sched', x: 480, y: 160, label: 'kube-scheduler', sub: 'filter → score → bind', icon: '🎯', role: 'Watches Pods with no nodeName. Filters nodes (resources, taints/tolerations, affinity, topology spread), scores the rest, then binds the Pod to the best node.' },
        { id: 'cm', x: 480, y: 400, label: 'controller-mgr', sub: 'reconcile loops', icon: '🔁', role: 'Runs controllers (Deployment, ReplicaSet, Node, Job, EndpointSlice…): each watches desired vs actual state and acts to converge them.' },
        { id: 'kubelet-1', x: 720, y: 95, label: 'kubelet', icon: '🤖', group: 'n1', role: 'Node agent: watches Pods bound to its node, calls the container runtime via CRI, runs probes, reports status and node heartbeats (Lease objects).' },
        { id: 'rt-1', x: 880, y: 95, label: 'containerd', sub: 'CRI runtime', icon: '📦', group: 'n1', role: 'Pulls images, creates the pod sandbox (pause container + network namespace) and runs containers via runc.' },
        { id: 'proxy-1', x: 720, y: 205, label: 'kube-proxy', sub: 'iptables / IPVS', icon: '🔀', group: 'n1', role: 'Programs iptables/IPVS rules so traffic to a Service ClusterIP is DNAT-ed to a ready pod IP. (eBPF CNIs like Cilium can replace it.)' },
        { id: 'pod-1', x: 1000, y: 175, label: 'Pod web-1', sub: '10.0.1.15', icon: '🟢', group: 'n1', hidden: true, role: 'Running pod with an IP from the CNI (VPC CNI / GKE Dataplane / Azure CNI).' },
        { id: 'kubelet-2', x: 720, y: 360, label: 'kubelet', icon: '🤖', group: 'n2', role: 'Node agent on node-2.' },
        { id: 'rt-2', x: 880, y: 360, label: 'containerd', sub: 'CRI runtime', icon: '📦', group: 'n2', role: 'Container runtime on node-2.' },
        { id: 'proxy-2', x: 720, y: 470, label: 'kube-proxy', sub: 'iptables / IPVS', icon: '🔀', group: 'n2', role: 'Service routing rules on node-2.' },
        { id: 'pod-2', x: 1000, y: 440, label: 'Pod web-2', sub: '10.0.2.31', icon: '🟢', group: 'n2', hidden: true, role: 'Second replica, scheduled to a different node/zone thanks to topology spread.' }
      ],
      edges: [
        ['kubectl', 'api', { label: 'HTTPS REST' }], ['api', 'etcd'], ['ccm', 'api'], ['sched', 'api'], ['cm', 'api'],
        ['api', 'kubelet-1'], ['api', 'kubelet-2'], ['kubelet-1', 'rt-1'], ['kubelet-2', 'rt-2'], ['rt-1', 'pod-1'], ['rt-2', 'pod-2'],
        ['api', 'proxy-1', { dashed: true }], ['api', 'proxy-2', { dashed: true }]
      ],
      flows: [
        { path: ['kubelet-1', 'api'], every: 2600, color: '#8d9bb5', speed: 140 },
        { path: ['kubelet-2', 'api'], every: 2600, color: '#8d9bb5', speed: 140 },
        { path: ['api', 'etcd'], every: 2000, color: '#cfa8ff', speed: 140 }
      ],
      steps: [
        { path: ['kubectl', 'api'], text: '<b>kubectl</b> reads your kubeconfig, computes the patch (client-side or <code>--server-side</code> apply) and sends an HTTPS request to the <b>API server</b>.' },
        { hl: ['api'], text: 'API server pipeline: <b>Authentication</b> (cert / OIDC token / cloud IAM) → <b>Authorization</b> (RBAC: can this user create deployments in this namespace?) → <b>Mutating admission</b> (defaults, sidecar injection) → <b>schema validation</b> → <b>Validating admission</b> (OPA Gatekeeper / Kyverno policies).' },
        { path: ['api', 'etcd'], text: 'The Deployment object is persisted in <b>etcd</b> (Raft consensus, quorum write). kubectl returns <code>deployment.apps/web created</code> - nothing is running yet!' },
        { path: ['cm', 'api', 'etcd'], text: 'The <b>Deployment controller</b> (in controller-manager) is watching Deployments: it creates a <b>ReplicaSet</b>. The ReplicaSet controller then creates <b>2 Pod objects</b> with an empty <code>spec.nodeName</code>.' },
        { path: ['sched', 'api'], text: 'The <b>scheduler</b> sees unscheduled Pods. <b>Filter</b>: enough CPU/memory requests? taints tolerated? affinity / topology spread satisfied? <b>Score</b>: spread, image locality, least allocated. Then it <b>binds</b> web-1 → node-1 and web-2 → node-2.' },
        { path: ['api', 'kubelet-1'], hl: ['kubelet-2'], text: 'Each <b>kubelet</b> watches for Pods bound to its node and receives the Pod spec.' },
        { path: ['kubelet-1', 'rt-1', 'pod-1'], apply: [{ show: ['pod-1'] }], text: 'kubelet → <b>CRI</b> → containerd: create pod sandbox, <b>CNI</b> plugin allocates a pod IP, pull the image (imagePullPolicy), start init containers then app containers. Mount volumes/secrets via CSI.' },
        { path: ['kubelet-2', 'rt-2', 'pod-2'], apply: [{ show: ['pod-2'] }], text: 'Same on node-2. Startup / liveness / readiness <b>probes</b> begin. Only when the readiness probe passes is the Pod marked <b>Ready</b>.' },
        { path: ['kubelet-1', 'api', 'etcd'], hl: ['proxy-1', 'proxy-2', 'cm'], text: 'kubelet reports status. The <b>EndpointSlice controller</b> adds ready Pod IPs to the Service, and every <b>kube-proxy</b> updates iptables/IPVS rules. Traffic to the Service now reaches the new pods. 🎉' }
      ]
    }
  };

  K8S.service = {
    name: 'Service & Ingress traffic', icon: '🔀',
    intro: 'How a request reaches a pod: cloud LB → Ingress controller → Service (ClusterIP, a virtual IP) → kube-proxy/eBPF picks a <b>ready</b> endpoint. Fail a readiness probe and watch the pod drop out of rotation without restarting.',
    scene: {
      w: 1000, h: 470,
      groups: [
        { kind: 'cluster', x: 270, y: 20, w: 715, h: 430, label: 'Kubernetes cluster' },
        { kind: 'node', x: 640, y: 50, w: 320, h: 120, label: 'node-1' },
        { kind: 'node', x: 640, y: 180, w: 320, h: 120, label: 'node-2' },
        { kind: 'node', x: 640, y: 310, w: 320, h: 125, label: 'node-3' }
      ],
      nodes: [
        { id: 'client', x: 70, y: 235, label: 'Client', icon: '👤', role: 'curl https://shop.example.com/api' },
        { id: 'lb', x: 185, y: 235, label: C('NLB/ALB', 'Cloud LB', 'Azure LB'), icon: '⚖️', svc: 'net-lb', role: 'Cloud load balancer created by the Service type=LoadBalancer of the ingress controller (or directly by the Gateway controller).' },
        { id: 'ing', x: 340, y: 235, label: 'Gateway / Ingress', sub: 'host/path rules', icon: '🚪', role: 'Gateway API controller (Envoy Gateway, Istio, Cilium, cloud gateways): TLS termination, routing by host/path, rate limits. Community ingress-nginx was retired in March 2026 (no more security patches) - new clusters should use Gateway API. See the Ingress &amp; Gateway page.' },
        { id: 'dns', x: 490, y: 90, label: 'CoreDNS', sub: 'svc.cluster.local', icon: '📒', role: 'Resolves orders.shop.svc.cluster.local → ClusterIP. Check ndots:5 overhead for external names.' },
        { id: 'svc', x: 490, y: 235, label: 'Service', sub: 'ClusterIP 172.20.4.10', icon: '🎛️', role: 'Stable virtual IP + DNS name. Selector app=orders → EndpointSlices with ready pod IPs. Types: ClusterIP, NodePort, LoadBalancer, ExternalName, headless.' },
        { id: 'p1', x: 790, y: 112, label: 'orders-7d9f', sub: 'Ready ✓', icon: '🟢', role: 'Ready pod - in EndpointSlice.' },
        { id: 'p2', x: 790, y: 242, label: 'orders-5kq2', sub: 'Ready ✓', icon: '🟢', role: 'Ready pod - in EndpointSlice.' },
        { id: 'p3', x: 790, y: 372, label: 'orders-x81m', sub: 'Ready ✓', icon: '🟢', role: 'Ready pod - in EndpointSlice.' },
        { id: 'p4', x: 910, y: 372, label: 'orders-new', sub: 'scaled', icon: '🟢', hidden: true, small: true, role: 'New replica after kubectl scale --replicas=4.' }
      ],
      edges: [['client', 'lb'], ['lb', 'ing'], ['ing', 'svc'], ['ing', 'dns', { dashed: true }], ['svc', 'p1'], ['svc', 'p2'], ['svc', 'p3'], ['svc', 'p4']],
      flows: [0, 1, 2, 3].map(k => ({ paths: [['client', 'lb', 'ing', 'svc', 'p1'], ['client', 'lb', 'ing', 'svc', 'p2'], ['client', 'lb', 'ing', 'svc', 'p3'], ['client', 'lb', 'ing', 'svc', 'p4']].slice(k).concat([['client', 'lb', 'ing', 'svc', 'p1'], ['client', 'lb', 'ing', 'svc', 'p2'], ['client', 'lb', 'ing', 'svc', 'p3'], ['client', 'lb', 'ing', 'svc', 'p4']].slice(0, k)), every: 700 + k * 40 }))
        .concat([{ path: ['ing', 'dns'], every: 2600, color: '#8d9bb5' }])
    },
    actions: [
      { label: '❌ p2 fails readiness', down: ['p2'], text: 'Readiness probe fails (e.g. DB pool exhausted). The pod is NOT restarted (that is liveness), it is removed from EndpointSlices so kube-proxy stops sending it traffic. When it recovers it is added back. Rule: readiness = "can I serve?", liveness = "am I deadlocked?".' },
      { label: '➕ Scale to 4', show: ['p4'], text: 'kubectl scale deploy/orders --replicas=4 (or HPA). The new pod receives traffic only after it becomes Ready - add a startupProbe for slow-booting JVM apps.' }
    ]
  };

  K8S.scale = {
    name: 'Autoscaling: HPA + Cluster Autoscaler', icon: '📈',
    intro: 'Two layers of autoscaling: <b>HPA</b> adds pods based on metrics; when pods cannot fit (Pending), the <b>Cluster Autoscaler / Karpenter / GKE NAP / AKS NAP</b> adds nodes. Trigger them in order.',
    scene: {
      w: 1000, h: 470,
      groups: [
        { kind: 'node', x: 330, y: 30, w: 300, h: 260, label: 'node-1 (4 vCPU) - full' },
        { kind: 'ext', x: 660, y: 30, w: 320, h: 260, label: C('new node via Karpenter / CA', 'new node via GKE autoscaler', 'new node via AKS autoscaler') },
        { kind: 'plane', x: 120, y: 330, w: 860, h: 120, label: 'Autoscaling control loop' }
      ],
      nodes: [
        { id: 'users', x: 70, y: 160, label: 'Traffic', icon: '👥', role: 'Incoming requests.' },
        { id: 'svc', x: 210, y: 160, label: 'Service', icon: '🎛️', role: 'Load-balances across ready pods.' },
        { id: 'p1', x: 410, y: 100, label: 'api-1', small: true, color: '#4f8cff', role: 'requests: cpu 500m, memory 512Mi' },
        { id: 'p2', x: 550, y: 100, label: 'api-2', small: true, color: '#4f8cff', role: 'requests: cpu 500m' },
        { id: 'p3', x: 410, y: 220, label: 'api-3', sub: 'HPA', small: true, color: '#4f8cff', hidden: true, role: 'Added by HPA.' },
        { id: 'p4', x: 550, y: 220, label: 'api-4', sub: 'HPA', small: true, color: '#4f8cff', hidden: true, role: 'Added by HPA.' },
        { id: 'p5', x: 740, y: 120, label: 'api-5', sub: 'was Pending', small: true, color: '#2ee59d', hidden: true, role: 'Was Pending (Insufficient cpu) until the new node joined.' },
        { id: 'p6', x: 890, y: 120, label: 'api-6', sub: 'was Pending', small: true, color: '#2ee59d', hidden: true, role: 'Was Pending until the new node joined.' },
        { id: 'ms', x: 230, y: 395, label: 'metrics-server', icon: '📏', role: 'Scrapes kubelet resource metrics every ~15s. Custom/external metrics come from Prometheus Adapter or KEDA.' },
        { id: 'hpa', x: 470, y: 395, label: 'HPA', sub: 'target CPU 70%', icon: '📐', role: 'desiredReplicas = ceil(currentReplicas × currentMetric / targetMetric). Default sync 15s, scale-down stabilization 5 min.' },
        { id: 'ca', x: 760, y: 395, label: C('Karpenter', 'Cluster Autoscaler', 'Cluster Autoscaler'), sub: 'watches Pending pods', icon: '🏗️', role: 'Scales nodes when pods are unschedulable due to resources and removes underutilized nodes. Karpenter picks right-sized instance types directly.' }
      ],
      edges: [['users', 'svc'], ['svc', 'p1'], ['svc', 'p2'], ['svc', 'p3'], ['svc', 'p4'], ['svc', 'p5'], ['svc', 'p6'], ['ms', 'hpa', { label: 'CPU 92%' }], ['hpa', 'ca', { dashed: true, label: 'pods Pending' }], ['p1', 'ms', { dashed: true }]],
      flows: [0, 1, 2].map(k => ({ paths: [['users', 'svc', 'p1'], ['users', 'svc', 'p2'], ['users', 'svc', 'p3'], ['users', 'svc', 'p4'], ['users', 'svc', 'p5'], ['users', 'svc', 'p6']].map((_, i, a) => a[(i + k * 2) % a.length]), every: 700 }))
        .concat([{ path: ['p1', 'ms', 'hpa'], every: 2200, color: '#ffb547' }, { if: 'pending', path: ['hpa', 'ca'], every: 1500, color: '#ff5c7a' }])
    },
    actions: [
      { label: '1️⃣ Load spike → HPA', show: ['p3', 'p4'], rate: 2.4, text: 'CPU averages 92% vs target 70% → HPA computes ceil(2 × 92/70) = 3, then 4 as load continues. New pods fit on node-1. Requires resource REQUESTS to be set - HPA utilisation is a percentage of requests.' },
      { label: '2️⃣ More load → nodes', show: ['p5', 'p6'], rate: 3.2, flags: ['pending'], text: 'HPA wants 6 replicas but node-1 is full → 2 pods are Pending (FailedScheduling: Insufficient cpu). Cluster Autoscaler / Karpenter sees them, provisions a node (~45-90s), pods schedule there. Over-provisioning with low-priority "balloon" pods hides that delay.' }
    ]
  };

  /* ======================= IaC ======================= */
  const IAC = {
    scene: {
      w: 1100, h: 520,
      groups: [
        { kind: 'ext', x: 20, y: 150, w: 300, h: 200, label: 'Developer workflow' },
        { kind: 'plane', x: 330, y: 40, w: 430, h: 450, label: 'CI/CD (GitHub Actions / GitLab / Atlantis)' },
        { kind: 'vpc', x: 840, y: 40, w: 245, h: 450, label: C('AWS account', 'GCP project', 'Azure subscription') }
      ],
      nodes: [
        { id: 'dev', x: 90, y: 250, label: 'Engineer', icon: '👩‍💻', role: 'Writes HCL using reusable modules (vpc, gke/eks/aks, db).' },
        { id: 'git', x: 240, y: 250, label: 'Pull request', icon: '🌿', role: 'Infra changes go through PR review like app code. Branch protection + CODEOWNERS.' },
        { id: 'ci', x: 420, y: 250, label: 'Static checks', sub: 'fmt · validate · tflint · checkov', icon: '🧪', role: 'terraform fmt -check, terraform validate, tflint, Checkov/Trivy config scan, OPA/Conftest policies. Authenticates to the cloud with OIDC (no long-lived keys).' },
        { id: 'plan', x: 590, y: 120, label: 'terraform plan', sub: 'refresh + diff', icon: '📝', role: 'init (providers, backend) → refresh real state → compute diff → save plan file (-out=tfplan). The plan is posted to the PR.' },
        { id: 'review', x: 590, y: 250, label: 'Review + policy', sub: 'Sentinel / OPA', icon: '👀', role: 'Humans review the plan (watch for "destroy"/"replace"!), policy-as-code blocks e.g. public buckets, oversized instances, missing tags; cost estimate with Infracost.' },
        { id: 'apply', x: 590, y: 390, label: 'terraform apply', sub: 'saved plan', icon: '🚀', role: 'Applies exactly the reviewed plan after merge/approval. Walks the dependency graph in parallel (default -parallelism=10).' },
        { id: 'state', x: 420, y: 430, label: C('S3 backend', 'GCS backend', 'azurerm backend'), sub: C('use_lockfile / DynamoDB lock', 'object generation lock', 'blob lease lock'), icon: '🗄️', role: 'Remote state: encrypted, versioned bucket. Locking prevents concurrent applies (S3 native lockfile in TF ≥1.10 or DynamoDB; GCS native locking; Azure Blob lease). State contains secrets - restrict access!' },
        { id: 'capi', x: 790, y: 250, label: C('AWS APIs', 'Google APIs', 'ARM API'), icon: '☁️', role: 'Provider plugins translate resources into cloud API calls (CRUD).' },
        { id: 'r-vpc', x: 965, y: 120, label: C('VPC + subnets', 'VPC + subnets', 'VNet + subnets'), icon: '🕸️', svc: 'net-vpc', role: 'Created first - other resources depend on it (implicit dependency via references).' },
        { id: 'r-k8s', x: 965, y: 250, label: C('EKS cluster', 'GKE cluster', 'AKS cluster'), icon: '☸️', svc: 'containers-k8s', role: 'Created after the network.' },
        { id: 'r-db', x: 965, y: 380, label: C('RDS', 'Cloud SQL', 'Azure SQL'), icon: '🛢️', svc: 'db-relational', role: 'lifecycle { prevent_destroy = true } on stateful resources.' },
        { id: 'console', x: 965, y: 470, label: 'ClickOps change', icon: '🖱️', small: true, hidden: true, role: 'Someone edited a resource manually in the console → drift.' }
      ],
      edges: [['dev', 'git'], ['git', 'ci'], ['ci', 'plan'], ['plan', 'state', { dashed: true, label: 'lock + read' }], ['plan', 'review'], ['review', 'apply'], ['apply', 'capi'], ['capi', 'r-vpc'], ['capi', 'r-k8s'], ['capi', 'r-db'], ['apply', 'state', { label: 'write' }], ['console', 'r-db', { dashed: true }]],
      flows: [],
      steps: [
        { path: ['dev', 'git'], text: 'Engineer changes HCL (e.g. bumps node count, adds a subnet) and opens a <b>pull request</b>. Modules are versioned (git tags / private registry).' },
        { path: ['git', 'ci'], text: 'CI runs <code>terraform fmt -check</code>, <code>validate</code>, <b>tflint</b> and <b>Checkov/Trivy</b> security scans. Cloud auth via <b>OIDC federation</b> (GitHub → IAM role / Workload Identity Federation / Entra federated credential).' },
        { path: ['ci', 'plan', 'state'], text: '<code>terraform init</code> configures the remote backend; <code>terraform plan -out=tfplan</code> <b>acquires the state lock</b>, refreshes real infrastructure and computes the diff: <code>+ create  ~ update  - destroy  -/+ replace</code>.' },
        { path: ['plan', 'review'], text: 'The plan is posted as a PR comment. Reviewers + <b>policy as code</b> (OPA/Sentinel) + <b>Infracost</b> check it. Watch for unexpected <b>-/+ replace</b> on databases!' },
        { path: ['review', 'apply'], text: 'After approval & merge, CI runs <code>terraform apply tfplan</code> - applying exactly what was reviewed (a stale plan is rejected if state changed).' },
        { path: ['apply', 'capi', 'r-vpc'], hl: ['r-k8s', 'r-db'], text: 'Terraform builds a <b>dependency graph</b> from references and calls cloud APIs in order, in parallel where possible: network first, then cluster and database.' },
        { path: ['apply', 'state'], text: 'New state (resource IDs + attributes) is written to the backend (versioned bucket = history/rollback) and the <b>lock is released</b>.' },
        { path: ['console', 'r-db'], apply: [{ show: ['console'] }], text: '<b>Drift:</b> someone changes the DB in the console. A scheduled <code>terraform plan -detailed-exitcode</code> (exit 2 = changes) detects it → alert → either revert by applying, or codify the change. Prevent with read-only console roles.' }
      ]
    },
    code: {
      aws: `# backend.tf
terraform {
  required_version = ">= 1.10"
  required_providers { aws = { source = "hashicorp/aws", version = "~> 5.0" } }
  backend "s3" {
    bucket       = "acme-tfstate-prod"
    key          = "network/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true          # S3-native locking (DynamoDB table no longer required)
  }
}

provider "aws" { region = var.region }

# main.tf - 3-tier foundation using community modules
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.0"
  name    = "prod"
  cidr    = "10.0.0.0/16"
  azs              = ["us-east-1a", "us-east-1b"]
  public_subnets   = ["10.0.0.0/24", "10.0.1.0/24"]
  private_subnets  = ["10.0.10.0/24", "10.0.11.0/24"]
  database_subnets = ["10.0.20.0/24", "10.0.21.0/24"]
  enable_nat_gateway     = true
  one_nat_gateway_per_az = true
}

resource "aws_lb" "web" {
  name               = "web-alb"
  load_balancer_type = "application"
  subnets            = module.vpc.public_subnets
  security_groups    = [aws_security_group.alb.id]
}

resource "aws_autoscaling_group" "app" {
  vpc_zone_identifier = module.vpc.private_subnets
  min_size = 2
  max_size = 10
  target_group_arns   = [aws_lb_target_group.app.arn]
  launch_template { id = aws_launch_template.app.id, version = "$Latest" }
  instance_refresh { strategy = "Rolling" }
}

resource "aws_db_instance" "main" {
  engine                 = "postgres"
  instance_class         = "db.r6g.large"
  multi_az               = true
  db_subnet_group_name   = module.vpc.database_subnet_group
  manage_master_user_password = true   # stored & rotated in Secrets Manager
  storage_encrypted      = true
  deletion_protection    = true
  lifecycle { prevent_destroy = true }
}`,
      gcp: `# backend.tf
terraform {
  required_providers { google = { source = "hashicorp/google", version = "~> 6.0" } }
  backend "gcs" {
    bucket = "acme-tfstate-prod"      # versioning enabled, uniform bucket-level access
    prefix = "network"
  }                                   # GCS backend locks natively
}

provider "google" {
  project = var.project_id
  region  = "us-central1"
}

resource "google_compute_network" "vpc" {
  name                    = "prod-vpc"
  auto_create_subnetworks = false     # custom mode VPC (global resource)
}

resource "google_compute_subnetwork" "app" {
  name                     = "app-us-central1"
  ip_cidr_range            = "10.10.0.0/20"
  region                   = "us-central1"
  network                  = google_compute_network.vpc.id
  private_ip_google_access = true
  secondary_ip_range { range_name = "pods",     ip_cidr_range = "10.20.0.0/14" }
  secondary_ip_range { range_name = "services", ip_cidr_range = "10.24.0.0/20" }
}

resource "google_compute_router_nat" "nat" {
  name                               = "prod-nat"
  router                             = google_compute_router.r.name
  region                             = "us-central1"
  nat_ip_allocate_option             = "AUTO_ONLY"
  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"
}

resource "google_container_cluster" "gke" {
  name             = "prod-gke"
  location         = "us-central1"    # regional = control plane + nodes across 3 zones
  enable_autopilot = true
  network          = google_compute_network.vpc.id
  subnetwork       = google_compute_subnetwork.app.id
  ip_allocation_policy {
    cluster_secondary_range_name  = "pods"
    services_secondary_range_name = "services"
  }
  private_cluster_config { enable_private_nodes = true }
}

resource "google_sql_database_instance" "pg" {
  name             = "prod-pg"
  database_version = "POSTGRES_16"
  region           = "us-central1"
  deletion_protection = true
  settings {
    tier              = "db-custom-4-16384"
    availability_type = "REGIONAL"    # HA: synchronous standby in another zone
    ip_configuration { ipv4_enabled = false, private_network = google_compute_network.vpc.id }
    backup_configuration { enabled = true, point_in_time_recovery_enabled = true }
  }
}`,
      azure: `# backend.tf
terraform {
  required_providers { azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" } }
  backend "azurerm" {
    resource_group_name  = "rg-tfstate"
    storage_account_name = "acmetfstateprod"
    container_name       = "tfstate"
    key                  = "network.tfstate"
    use_azuread_auth     = true       # RBAC instead of storage keys; blob lease = lock
  }
}

provider "azurerm" { features {} }

resource "azurerm_resource_group" "rg" {
  name     = "rg-prod-eastus"
  location = "eastus"
}

resource "azurerm_virtual_network" "vnet" {
  name                = "vnet-prod"
  address_space       = ["10.0.0.0/16"]
  location            = azurerm_resource_group.rg.location
  resource_group_name = azurerm_resource_group.rg.name
}

resource "azurerm_subnet" "aks" {
  name                 = "snet-aks"
  resource_group_name  = azurerm_resource_group.rg.name
  virtual_network_name = azurerm_virtual_network.vnet.name
  address_prefixes     = ["10.0.0.0/20"]
}

resource "azurerm_kubernetes_cluster" "aks" {
  name                = "aks-prod"
  location            = azurerm_resource_group.rg.location
  resource_group_name = azurerm_resource_group.rg.name
  dns_prefix          = "aksprod"
  oidc_issuer_enabled       = true
  workload_identity_enabled = true
  default_node_pool {
    name                 = "system"
    vm_size              = "Standard_D4s_v5"
    zones                = ["1", "2", "3"]
    auto_scaling_enabled = true
    min_count            = 3
    max_count            = 6
    vnet_subnet_id       = azurerm_subnet.aks.id
  }
  identity { type = "SystemAssigned" }
  network_profile {
    network_plugin      = "azure"
    network_plugin_mode = "overlay"
    network_data_plane  = "cilium"
  }
}

resource "azurerm_mssql_server" "sql" {
  name                          = "sql-prod-acme"
  resource_group_name           = azurerm_resource_group.rg.name
  location                      = azurerm_resource_group.rg.location
  version                       = "12.0"
  public_network_access_enabled = false
  azuread_administrator { login_username = "sql-admins", object_id = var.sql_admin_group_id }
}`
    },
    layout: `infra/
├── modules/                  # reusable, versioned building blocks
│   ├── network/              # main.tf variables.tf outputs.tf versions.tf
│   ├── kubernetes/
│   └── database/
├── envs/
│   ├── dev/                  # one root module (and state) per env
│   │   ├── main.tf           # module "network" { source = "../../modules/network" ... }
│   │   ├── backend.tf        # key = "dev/terraform.tfstate"
│   │   └── terraform.tfvars
│   ├── staging/
│   └── prod/
├── policies/                 # OPA / Checkov custom policies
└── .github/workflows/terraform.yml   # plan on PR, apply on merge (OIDC)`,
    ansible: `# Ansible: configuration management (agentless, push over SSH/WinRM)
# inventory: dynamic from cloud (aws_ec2 / gcp_compute / azure_rm plugins)
- name: Configure web tier
  hosts: tag_role_web
  become: true
  roles:
    - common          # users, sshd hardening, node_exporter
    - nginx
  tasks:
    - name: Deploy nginx config
      ansible.builtin.template:
        src: nginx.conf.j2
        dest: /etc/nginx/nginx.conf
        validate: nginx -t -c %s
      notify: reload nginx      # handlers run only if something changed (idempotency)
  handlers:
    - name: reload nginx
      ansible.builtin.service: { name: nginx, state: reloaded }

# Terraform = provision infrastructure (declarative, state)
# Ansible   = configure what runs on it (procedural-ish, idempotent modules, no state file)
# Modern pattern: Packer + Ansible bake immutable images, Terraform deploys them.`
  };

  /* ======================= MESSAGING ======================= */
  const MSG = {};
  MSG.queue = {
    name: 'Queue · competing consumers', icon: '📨',
    intro: '<b>Point-to-point</b>: each message is processed by exactly one consumer. Consumers compete, scale horizontally, and failed messages are retried then parked in a <b>Dead-Letter Queue</b>. Kill the consumers and watch the backlog build safely.',
    scene: {
      w: 1000, h: 440,
      nodes: [
        { id: 'p1', x: 80, y: 140, label: 'Order API', icon: '🛒', role: 'Producer: sends OrderPlaced and returns 202 Accepted immediately.' },
        { id: 'p2', x: 80, y: 300, label: 'Checkout API', icon: '💳', role: 'Second producer.' },
        { id: 'queue', x: 360, y: 220, label: C('SQS queue', 'Pub/Sub sub (pull)', 'Service Bus queue'), sub: C('visibility timeout 30s', 'ack deadline 60s', 'peek-lock 60s'), icon: '📨', svc: 'msg-queue', w: 200, role: 'Durable buffer. Message becomes invisible/locked while a consumer works on it; if not deleted/acked in time it reappears (at-least-once).' },
        { id: 'c1', x: 680, y: 110, label: 'worker-1', icon: '⚙️', role: 'Consumer: long-polls, processes, then deletes/acks.' },
        { id: 'c2', x: 680, y: 220, label: 'worker-2', icon: '⚙️', role: 'Competing consumer.' },
        { id: 'c3', x: 680, y: 330, label: 'worker-3', sub: 'autoscaled', icon: '⚙️', hidden: true, role: 'Added by KEDA / ASG scaling on queue depth.' },
        { id: 'db', x: 900, y: 220, label: 'Orders DB', icon: '🛢️', role: 'Idempotent writes (upsert on message id) so redelivery is harmless.' },
        { id: 'dlq', x: 360, y: 395, label: 'Dead-letter queue', icon: '🪦', svc: 'msg-queue', role: 'After maxReceiveCount / MaxDeliveryCount / max_delivery_attempts the message is moved here. Alarm on depth > 0, inspect, fix, redrive.' }
      ],
      edges: [['p1', 'queue'], ['p2', 'queue'], ['queue', 'c1'], ['queue', 'c2'], ['queue', 'c3'], ['c1', 'db'], ['c2', 'db'], ['c3', 'db'], ['queue', 'dlq', { dashed: true, label: 'after 5 failed attempts' }]],
      flows: [
        { paths: [['p1', 'queue', 'c1', 'db'], ['p1', 'queue', 'c2', 'db'], ['p1', 'queue', 'c3', 'db']], every: 600, partial: true },
        { paths: [['p2', 'queue', 'c2', 'db'], ['p2', 'queue', 'c3', 'db'], ['p2', 'queue', 'c1', 'db']], every: 650, partial: true },
        { paths: [['p1', 'queue', 'c3', 'db'], ['p2', 'queue', 'c1', 'db']], every: 700, partial: true, rateFlag: 'burst' },
        { if: 'poison', path: ['queue', 'dlq'], every: 1400, color: '#ff5c7a' }
      ]
    },
    actions: [
      { label: '💥 Consumers crash', down: ['c1', 'c2'], text: 'All consumers are down. Producers keep succeeding - messages accumulate in the queue (retention: SQS up to 14 days, Pub/Sub 7 days default up to 31, Service Bus TTL). Alert on queue age/depth. When consumers return they drain the backlog.' },
      { label: '☠️ Poison message', flags: ['poison'], text: 'A malformed message makes the consumer throw every time. After N receives it moves to the DLQ instead of blocking the queue forever (FIFO queues would otherwise stall a message group).' },
      { label: '📈 Scale consumers', show: ['c3'], flags: ['burst'], text: 'Autoscale consumers on backlog per worker (KEDA ScaledObject, ASG target tracking on custom metric). Throughput = consumers × batch size / processing time.' }
    ]
  };
  MSG.pubsub = {
    name: 'Pub/Sub · fan-out', icon: '📣',
    intro: '<b>Publish/subscribe</b>: one event, many independent subscribers. Each subscription gets its own copy and its own retry/backlog, so a slow subscriber never affects the others. Classic pattern: SNS → multiple SQS queues.',
    scene: {
      w: 1000, h: 440,
      nodes: [
        { id: 'pub', x: 90, y: 220, label: 'Orders svc', sub: 'publishes OrderPlaced', icon: '🛒', role: 'Publisher - does not know who consumes.' },
        { id: 'topic', x: 320, y: 220, label: C('SNS topic', 'Pub/Sub topic', 'Service Bus topic'), icon: '📣', svc: 'msg-pubsub', role: 'Fan-out point. Message filtering (SNS filter policies, Pub/Sub subscription filters, Service Bus SQL filters) delivers only relevant events.' },
        { id: 's1', x: 560, y: 100, label: C('SQS: email', 'Sub: email', 'Subscription: email'), icon: '📥', role: 'Subscription/queue for the email service.' },
        { id: 's2', x: 560, y: 220, label: C('SQS: inventory', 'Sub: inventory', 'Subscription: inventory'), icon: '📥', role: 'Subscription for inventory.' },
        { id: 's3', x: 560, y: 340, label: C('Firehose: analytics', 'BigQuery sub', 'Sub: analytics'), icon: '📥', role: 'Analytics sink.' },
        { id: 'c1', x: 820, y: 100, label: 'Email sender', icon: '✉️', role: 'Sends confirmation emails.' },
        { id: 'c2', x: 820, y: 220, label: 'Inventory', icon: '📦', role: 'Reserves stock.' },
        { id: 'c3', x: 820, y: 340, label: 'Data lake', icon: '🏬', role: 'Stores events for analytics.' }
      ],
      edges: [['pub', 'topic'], ['topic', 's1'], ['topic', 's2'], ['topic', 's3'], ['s1', 'c1'], ['s2', 'c2'], ['s3', 'c3']],
      flows: [
        { path: ['pub', 'topic', 's1', 'c1'], every: 1100, color: '#5cc8ff', partial: true },
        { path: ['pub', 'topic', 's2', 'c2'], every: 1100, color: '#2ee59d', partial: true },
        { path: ['pub', 'topic', 's3', 'c3'], every: 1100, color: '#ffb547', partial: true }
      ]
    },
    actions: [
      { label: '💥 Inventory service down', down: ['c2'], text: 'Only the inventory subscription backs up - email and analytics continue normally. That isolation is the point of per-subscriber queues. When inventory recovers it processes its backlog.' }
    ]
  };
  MSG.stream = {
    name: 'Stream · partitions & consumer groups', icon: '🌊',
    intro: 'A <b>log</b> split into partitions/shards. Order is guaranteed <b>within</b> a partition (same key → same partition). Each <b>consumer group</b> tracks its own offsets, so many applications can read the same data independently and replay it.',
    scene: {
      w: 1000, h: 460,
      groups: [
        { kind: 'plane', x: 280, y: 50, w: 220, h: 360, label: C('Kinesis stream / MSK topic', 'Pub/Sub / Managed Kafka', 'Event Hub') },
        { kind: 'private', x: 600, y: 40, w: 220, h: 230, label: 'Consumer group A' },
        { kind: 'data', x: 600, y: 300, w: 220, h: 130, label: 'Consumer group B' }
      ],
      nodes: [
        { id: 'prod', x: 110, y: 230, label: 'Producers', sub: 'key = customerId', icon: '📤', role: 'hash(partitionKey) % partitions decides the partition.' },
        { id: 'P0', x: 390, y: 120, label: 'Partition 0', icon: '▤', role: 'Ordered, append-only, offsets 0..n.' },
        { id: 'P1', x: 390, y: 230, label: 'Partition 1', icon: '▤', role: 'Ordered, append-only.' },
        { id: 'P2', x: 390, y: 340, label: 'Partition 2', icon: '▤', role: 'Ordered, append-only.' },
        { id: 'a1', x: 710, y: 110, label: 'consumer A1', sub: 'P0, P1', icon: '⚙️', role: 'Owns P0 and P1. Max parallelism of a group = number of partitions.' },
        { id: 'a2', x: 710, y: 210, label: 'consumer A2', sub: 'P2', icon: '⚙️', role: 'Owns P2.' },
        { id: 'b1', x: 710, y: 370, label: 'analytics B1', sub: 'all partitions', icon: '📊', role: 'Independent group with its own offsets/checkpoints.' },
        { id: 'sink', x: 920, y: 160, label: 'Order state', icon: '🛢️', role: 'Downstream store.' }
      ],
      edges: [['prod', 'P0'], ['prod', 'P1'], ['prod', 'P2'], ['P0', 'a1'], ['P1', 'a1'], ['P2', 'a2'], ['P0', 'a2', { dashed: true }], ['P1', 'a2', { dashed: true }], ['P0', 'b1'], ['P1', 'b1'], ['P2', 'b1'], ['a1', 'sink'], ['a2', 'sink']],
      flows: [
        { paths: [['prod', 'P0', 'a1', 'sink'], ['prod', 'P0', 'a2', 'sink']], every: 1000, color: '#5cc8ff' },
        { paths: [['prod', 'P1', 'a1', 'sink'], ['prod', 'P1', 'a2', 'sink']], every: 1000, color: '#2ee59d' },
        { path: ['prod', 'P2', 'a2', 'sink'], every: 1000, color: '#ffb547' },
        { path: ['P0', 'b1'], every: 1500, color: '#5cc8ff' }, { path: ['P1', 'b1'], every: 1500, color: '#2ee59d' }, { path: ['P2', 'b1'], every: 1500, color: '#ffb547' }
      ]
    },
    actions: [
      { label: '💥 Consumer A1 dies', down: ['a1'], text: 'Group A rebalances: A2 takes over P0 and P1 and resumes from the last committed offset/checkpoint (records after the last commit are re-read → consumers must be idempotent). Group B is unaffected.' }
    ]
  };
  MSG.compare = `<table>
    <tr><th>Need</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
    <tr><td>Work queue (point-to-point)</td><td>SQS Standard / FIFO</td><td>Pub/Sub pull subscription, Cloud Tasks</td><td>Service Bus queue, Storage Queue</td></tr>
    <tr><td>Fan-out pub/sub</td><td>SNS (→ SQS), EventBridge</td><td>Pub/Sub topics + subscriptions</td><td>Service Bus topics, Event Grid</td></tr>
    <tr><td>Event routing / event bus</td><td>EventBridge (rules, schema registry, pipes)</td><td>Eventarc</td><td>Event Grid</td></tr>
    <tr><td>Streaming log / replay</td><td>Kinesis Data Streams, MSK (Kafka)</td><td>Pub/Sub (seek/replay), Managed Service for Apache Kafka</td><td>Event Hubs (Kafka-compatible endpoint)</td></tr>
    <tr><td>Ordering</td><td>SQS FIFO (message group id), Kinesis per shard</td><td>Ordering keys</td><td>Service Bus sessions, Event Hubs per partition</td></tr>
    <tr><td>Exactly-once</td><td>SQS FIFO dedup (5-min window)</td><td>Pub/Sub exactly-once delivery (pull, regional)</td><td>Service Bus duplicate detection</td></tr>
    <tr><td>Max message</td><td>SQS 256 KB (1 MiB in newer limits; S3 pointer for more)</td><td>10 MB</td><td>Service Bus 256 KB std / 100 MB premium</td></tr>
    <tr><td>DLQ</td><td>Redrive policy (maxReceiveCount)</td><td>Dead-letter topic (max_delivery_attempts 5-100)</td><td>Built-in $DeadLetterQueue (MaxDeliveryCount)</td></tr>
  </table>`;

  /* ======================= SERVICE MINI ANIMATIONS ======================= */
  const N = (id, x, y, label, icon, extra) => Object.assign({ id, x, y, label, icon }, extra || {});
  const S = (nodes, edges, flows, groups) => ({ w: 680, h: 250, nodes, edges, flows, groups: groups || [] });
  const SVC = {
    vm: S([N('u', 70, 125, 'SSH / users', '👤'), N('hv', 250, 125, 'Hypervisor', '🧱', { sub: 'Nitro / KVM / Hyper-V' }), N('vm1', 440, 70, 'VM 1', '🖥️', { sub: 'vCPU · RAM' }), N('vm2', 440, 180, 'VM 2', '🖥️'), N('disk', 610, 125, 'Block disk', '💽')],
      [['u', 'hv'], ['hv', 'vm1'], ['hv', 'vm2'], ['vm1', 'disk'], ['vm2', 'disk']], [{ paths: [['u', 'hv', 'vm1', 'disk']], every: 1000 }, { path: ['u', 'hv', 'vm2', 'disk'], every: 1200 }]),
    autoscale: S([N('lb', 80, 125, 'Load balancer', '⚖️'), N('as', 270, 205, 'Scaling policy', '📐', { sub: 'CPU > 60%' }), N('i1', 300, 60, 'instance', '🖥️', { small: true }), N('i2', 430, 60, 'instance', '🖥️', { small: true }), N('i3', 560, 60, 'instance', '🖥️', { small: true, hidden: true }), N('mon', 470, 205, 'Metrics', '📈')],
      [['lb', 'i1'], ['lb', 'i2'], ['lb', 'i3'], ['i2', 'mon', { dashed: true }], ['mon', 'as']], [{ paths: [['lb', 'i1'], ['lb', 'i2']], every: 700 }, { paths: [['lb', 'i2'], ['lb', 'i3'], ['lb', 'i1']], every: 800 }, { path: ['mon', 'as'], every: 2000, color: '#ffb547' }]),
    paas: S([N('dev', 70, 125, 'git push / zip', '👩‍💻'), N('plat', 270, 125, 'PaaS platform', '🧰', { sub: 'build · run · scale' }), N('s1', 480, 60, 'staging slot', '🟡'), N('s2', 480, 190, 'production', '🟢'), N('u', 630, 190, 'Users', '👥')],
      [['dev', 'plat'], ['plat', 's1'], ['plat', 's2'], ['u', 's2']], [{ path: ['dev', 'plat', 's1'], every: 1800, color: '#2ee59d' }, { path: ['u', 's2'], every: 700 }]),
    k8s: S([N('cp', 110, 125, 'Control plane', '🧠', { sub: 'managed' }), N('n1', 340, 60, 'Node pool A', '🖥️'), N('n2', 340, 190, 'Node pool B', '🖥️'), N('p1', 540, 40, 'pod', '🟦', { small: true }), N('p2', 540, 100, 'pod', '🟦', { small: true }), N('p3', 540, 190, 'pod', '🟩', { small: true })],
      [['cp', 'n1'], ['cp', 'n2'], ['n1', 'p1'], ['n1', 'p2'], ['n2', 'p3']], [{ path: ['cp', 'n1', 'p1'], every: 1300 }, { path: ['cp', 'n1', 'p2'], every: 1500 }, { path: ['cp', 'n2', 'p3'], every: 1400 }, { paths: [['n1', 'cp'], ['n2', 'cp']], every: 2400, color: '#8d9bb5' }]),
    container: S([N('u', 70, 125, 'Requests', '👥'), N('fe', 240, 125, 'Managed endpoint', '🌐', { sub: 'HTTPS + autoscale' }), N('c1', 440, 60, 'container', '📦', { small: true }), N('c2', 440, 125, 'container', '📦', { small: true }), N('c3', 440, 190, 'container', '📦', { small: true }), N('img', 610, 125, 'Image registry', '🗂️')],
      [['u', 'fe'], ['fe', 'c1'], ['fe', 'c2'], ['fe', 'c3'], ['img', 'c2', { dashed: true }]], [{ paths: [['u', 'fe', 'c1'], ['u', 'fe', 'c2'], ['u', 'fe', 'c3']], every: 600 }, { paths: [['u', 'fe', 'c3'], ['u', 'fe', 'c1']], every: 900 }]),
    registry: S([N('ci', 80, 125, 'CI build', '🏗️'), N('reg', 290, 125, 'Registry', '🗂️', { sub: 'repo:tag@sha256' }), N('scan', 290, 215, 'Vuln scan', '🔍', { small: true }), N('k1', 520, 60, 'Cluster A', '☸️'), N('k2', 520, 190, 'Cluster B', '☸️')],
      [['ci', 'reg', { label: 'push' }], ['reg', 'scan'], ['reg', 'k1', { label: 'pull' }], ['reg', 'k2']], [{ path: ['ci', 'reg', 'scan'], every: 1800, color: '#2ee59d' }, { path: ['reg', 'k1'], every: 1300 }, { path: ['reg', 'k2'], every: 1500 }]),
    serverless: S([N('ev', 70, 125, 'Event', '⚡', { sub: 'HTTP · queue · schedule' }), N('rt', 260, 125, 'Function service', 'λ'), N('f1', 450, 50, 'instance (warm)', '🟢', { small: true }), N('f2', 450, 125, 'instance (cold start)', '🟡', { small: true }), N('f3', 450, 200, 'instance', '🟢', { small: true }), N('db', 620, 125, 'Downstream', '🗄️')],
      [['ev', 'rt'], ['rt', 'f1'], ['rt', 'f2'], ['rt', 'f3'], ['f1', 'db'], ['f2', 'db'], ['f3', 'db']], [{ paths: [['ev', 'rt', 'f1', 'db'], ['ev', 'rt', 'f3', 'db']], every: 600 }, { path: ['ev', 'rt', 'f2', 'db'], every: 1500, speed: 110 }]),
    objectstore: S([N('u', 70, 125, 'Client', '👤', { sub: 'PUT / GET' }), N('api', 250, 125, 'REST API', '🌐', { sub: 'bucket/key' }), N('z1', 470, 50, 'Copy · zone A', '🧊', { small: true }), N('z2', 470, 125, 'Copy · zone B', '🧊', { small: true }), N('z3', 470, 200, 'Copy · zone C', '🧊', { small: true }), N('cold', 630, 125, 'Archive tier', '❄️', { small: true })],
      [['u', 'api'], ['api', 'z1'], ['api', 'z2'], ['api', 'z3'], ['z2', 'cold', { dashed: true, label: 'lifecycle' }]], [{ path: ['u', 'api', 'z1'], every: 1000 }, { path: ['u', 'api', 'z2'], every: 1000 }, { path: ['u', 'api', 'z3'], every: 1000 }, { path: ['z2', 'cold'], every: 3000, color: '#5cc8ff' }]),
    blockstore: S([N('vm', 90, 125, 'VM', '🖥️'), N('vol', 300, 125, 'Volume', '💽', { sub: 'IOPS · throughput' }), N('rep', 300, 215, 'Replica (same AZ)', '💽', { small: true }), N('snap', 540, 125, 'Snapshot', '📸', { sub: 'incremental → object store' })],
      [['vm', 'vol', { label: 'attach' }], ['vol', 'rep'], ['vol', 'snap']], [{ path: ['vm', 'vol', 'rep'], every: 700 }, { path: ['vol', 'snap'], every: 2600, color: '#2ee59d' }]),
    filestore: S([N('a', 90, 60, 'VM / pod A', '🖥️'), N('b', 90, 190, 'VM / pod B', '🖥️'), N('fs', 340, 125, 'Shared file system', '📁', { sub: 'NFS / SMB' }), N('z', 560, 125, 'Multi-AZ storage', '🧊')],
      [['a', 'fs'], ['b', 'fs'], ['fs', 'z']], [{ path: ['a', 'fs', 'z'], every: 900 }, { path: ['b', 'fs', 'z'], every: 1000 }]),
    database: S([N('app', 80, 125, 'App', '⚙️'), N('ep', 240, 125, 'Endpoint (DNS)', '🔗'), N('pri', 430, 60, 'Primary', '🛢️', { sub: 'read/write' }), N('stb', 430, 190, 'Standby (other AZ)', '🛢️', { sub: 'sync' }), N('rr', 610, 60, 'Read replica', '📖', { small: true })],
      [['app', 'ep'], ['ep', 'pri'], ['ep', 'stb', { dashed: true }], ['pri', 'stb'], ['pri', 'rr', { label: 'async' }]], [{ paths: [['app', 'ep', 'pri'], ['app', 'ep', 'stb']], every: 800 }, { path: ['pri', 'stb'], every: 1200, color: '#cfa8ff' }, { path: ['pri', 'rr'], every: 1800, color: '#cfa8ff' }]),
    nosql: S([N('app', 80, 125, 'App', '⚙️', { sub: 'get/put by key' }), N('router', 260, 125, 'Request router', '🧭', { sub: 'hash(partition key)' }), N('p1', 470, 50, 'Partition 1', '🗄️', { small: true }), N('p2', 470, 125, 'Partition 2', '🗄️', { small: true }), N('p3', 470, 200, 'Partition 3', '🗄️', { small: true }), N('rep', 630, 125, 'Replicas', '🌎', { small: true })],
      [['app', 'router'], ['router', 'p1'], ['router', 'p2'], ['router', 'p3'], ['p2', 'rep']], [{ path: ['app', 'router', 'p1'], every: 900 }, { path: ['app', 'router', 'p2'], every: 800 }, { path: ['app', 'router', 'p3'], every: 1000 }, { path: ['p2', 'rep'], every: 1600, color: '#cfa8ff' }]),
    cache: S([N('app', 90, 125, 'App', '⚙️'), N('cache', 320, 60, 'Redis cache', '⚡', { sub: 'hit ~1ms' }), N('db', 320, 200, 'Database', '🛢️', { sub: 'miss ~10ms' }), N('rep', 560, 60, 'Replica (AZ-b)', '⚡', { small: true })],
      [['app', 'cache', { label: '1. GET' }], ['app', 'db', { label: '2. on miss' }], ['cache', 'rep']], [{ path: ['app', 'cache'], every: 500 }, { path: ['app', 'db'], every: 1800, color: '#ffb547' }, { path: ['cache', 'rep'], every: 1400, color: '#cfa8ff' }]),
    warehouse: S([N('src', 80, 60, 'Batch loads', '📥'), N('st', 80, 190, 'Streaming', '🌊'), N('stor', 320, 125, 'Columnar storage', '🏬', { sub: 'separated from compute' }), N('cmp', 540, 125, 'MPP compute', '🧮'), N('bi', 640, 220, 'BI / SQL', '📊', { small: true })],
      [['src', 'stor'], ['st', 'stor'], ['stor', 'cmp'], ['cmp', 'bi']], [{ path: ['src', 'stor', 'cmp', 'bi'], every: 1400 }, { path: ['st', 'stor'], every: 700, color: '#2ee59d' }]),
    vpc: S([N('igw', 90, 125, 'Internet gateway', '🌐'), N('pub', 300, 60, 'Public subnet', '🟩', { sub: 'LB, NAT' }), N('priv', 300, 190, 'Private subnet', '🟦', { sub: 'apps, DBs' }), N('rt', 520, 125, 'Route tables', '🗺️', { sub: '+ firewall rules' }), N('peer', 640, 210, 'Peering / TGW', '🔗', { small: true })],
      [['igw', 'pub'], ['pub', 'priv'], ['pub', 'rt', { dashed: true }], ['priv', 'rt', { dashed: true }], ['priv', 'peer']], [{ path: ['igw', 'pub', 'priv'], every: 900 }, { path: ['priv', 'peer'], every: 1600, color: '#cfa8ff' }]),
    lb: S([N('u', 70, 125, 'Clients', '👥'), N('lb', 260, 125, 'Load balancer', '⚖️', { sub: 'L4 / L7 · TLS' }), N('t1', 480, 50, 'target AZ-a', '🖥️', { small: true }), N('t2', 480, 125, 'target AZ-b', '🖥️', { small: true }), N('t3', 480, 200, 'target (unhealthy)', '🖥️', { small: true }), N('hc', 640, 125, 'Health checks', '❤️', { small: true })],
      [['u', 'lb'], ['lb', 't1'], ['lb', 't2'], ['lb', 't3'], ['hc', 't3', { dashed: true }]], [{ paths: [['u', 'lb', 't1'], ['u', 'lb', 't2']], every: 500 }, { paths: [['u', 'lb', 't2'], ['u', 'lb', 't1']], every: 650 }]),
    cdn: S([N('u1', 70, 60, 'User (EU)', '🧑'), N('u2', 70, 190, 'User (Asia)', '🧑'), N('e1', 280, 60, 'Edge POP', '📡', { sub: 'cache HIT' }), N('e2', 280, 190, 'Edge POP', '📡', { sub: 'cache MISS' }), N('origin', 540, 125, 'Origin', '🏠', { sub: 'LB / bucket' })],
      [['u1', 'e1'], ['u2', 'e2'], ['e1', 'origin', { dashed: true }], ['e2', 'origin']], [{ path: ['u1', 'e1'], every: 500 }, { path: ['u2', 'e2', 'origin'], every: 1600, color: '#ffb547' }, { path: ['u2', 'e2'], every: 700 }]),
    dns: S([N('c', 70, 125, 'Browser', '🧑'), N('res', 230, 125, 'Resolver', '🔎', { sub: 'cache / recursive' }), N('root', 420, 40, 'Root (.)', '🌳', { small: true }), N('tld', 420, 125, 'TLD (.com)', '🏷️', { small: true }), N('auth', 420, 210, 'Authoritative', '📒', { sub: 'hosted zone', small: true }), N('lb', 610, 125, 'IP of LB', '⚖️')],
      [['c', 'res'], ['res', 'root'], ['res', 'tld'], ['res', 'auth'], ['c', 'lb', { dashed: true }]], [{ path: ['c', 'res', 'root'], every: 2400 }, { path: ['res', 'tld'], every: 2400 }, { path: ['res', 'auth'], every: 2400 }, { path: ['c', 'lb'], every: 900, color: '#2ee59d' }]),
    apigw: S([N('c', 70, 125, 'Client', '📱'), N('gw', 270, 125, 'API Gateway', '🚦', { sub: 'auth · throttle · transform' }), N('b1', 500, 50, '/users → service', '⚙️', { small: true }), N('b2', 500, 125, '/orders → function', 'λ', { small: true }), N('b3', 500, 200, '/legacy → VM', '🖥️', { small: true })],
      [['c', 'gw'], ['gw', 'b1'], ['gw', 'b2'], ['gw', 'b3']], [{ path: ['c', 'gw', 'b1'], every: 1000 }, { path: ['c', 'gw', 'b2'], every: 900 }, { path: ['c', 'gw', 'b3'], every: 1300 }]),
    nat: S([N('p1', 90, 70, 'Private VM', '🖥️'), N('p2', 90, 180, 'Private pod', '📦'), N('nat', 330, 125, 'NAT', '🚪', { sub: 'SNAT to public IP' }), N('net', 560, 125, 'Internet', '🌐', { sub: 'outbound only' })],
      [['p1', 'nat'], ['p2', 'nat'], ['nat', 'net']], [{ path: ['p1', 'nat', 'net'], every: 1100 }, { path: ['p2', 'nat', 'net'], every: 1300 }]),
    hybrid: S([N('dc', 90, 125, 'On-prem DC', '🏢'), N('vpn', 320, 60, 'IPsec VPN', '🔒', { sub: 'over internet' }), N('dx', 320, 190, 'Dedicated link', '🔌', { sub: '1-100 Gbps private' }), N('vpc', 560, 125, 'Cloud VPC', '☁️', { sub: 'BGP routes' })],
      [['dc', 'vpn'], ['dc', 'dx'], ['vpn', 'vpc'], ['dx', 'vpc']], [{ path: ['dc', 'dx', 'vpc'], every: 600 }, { path: ['dc', 'vpn', 'vpc'], every: 1600, color: '#ffb547' }]),
    queue: S([N('p', 80, 125, 'Producer', '📤'), N('q', 300, 125, 'Queue', '📨', { sub: 'buffer · retry' }), N('c1', 520, 70, 'Consumer 1', '⚙️'), N('c2', 520, 180, 'Consumer 2', '⚙️'), N('dlq', 300, 220, 'DLQ', '🪦', { small: true })],
      [['p', 'q'], ['q', 'c1'], ['q', 'c2'], ['q', 'dlq', { dashed: true }]], [{ paths: [['p', 'q', 'c1'], ['p', 'q', 'c2']], every: 600 }, { paths: [['p', 'q', 'c2'], ['p', 'q', 'c1']], every: 700 }, { path: ['q', 'dlq'], every: 4000, color: '#ff5c7a' }]),
    pubsub: S([N('p', 80, 125, 'Publisher', '📣'), N('t', 280, 125, 'Topic', '📡'), N('s1', 480, 50, 'Subscriber A', '📥', { small: true }), N('s2', 480, 125, 'Subscriber B', '📥', { small: true }), N('s3', 480, 200, 'Subscriber C', '📥', { small: true })],
      [['p', 't'], ['t', 's1'], ['t', 's2'], ['t', 's3']], [{ path: ['p', 't', 's1'], every: 1100 }, { path: ['p', 't', 's2'], every: 1100, color: '#2ee59d' }, { path: ['p', 't', 's3'], every: 1100, color: '#ffb547' }]),
    stream: S([N('p', 80, 125, 'Producers', '📤'), N('s0', 300, 50, 'Shard / partition 0', '▤', { small: true }), N('s1', 300, 125, 'Shard / partition 1', '▤', { small: true }), N('s2', 300, 200, 'Shard / partition 2', '▤', { small: true }), N('g1', 540, 80, 'Consumer group A', '⚙️'), N('g2', 540, 180, 'Consumer group B', '📊')],
      [['p', 's0'], ['p', 's1'], ['p', 's2'], ['s0', 'g1'], ['s1', 'g1'], ['s2', 'g1'], ['s1', 'g2'], ['s2', 'g2']], [{ path: ['p', 's0', 'g1'], every: 800 }, { path: ['p', 's1', 'g2'], every: 900, color: '#2ee59d' }, { path: ['p', 's2', 'g1'], every: 850, color: '#ffb547' }]),
    etl: S([N('src', 80, 125, 'Sources', '📥', { sub: 'stream / files' }), N('ex', 260, 125, 'Extract', '🔽'), N('tr', 420, 125, 'Transform', '🧮', { sub: 'windows · joins' }), N('ld', 590, 125, 'Load', '🏬')],
      [['src', 'ex'], ['ex', 'tr'], ['tr', 'ld']], [{ path: ['src', 'ex', 'tr', 'ld'], every: 700 }]),
    iam: S([N('who', 80, 125, 'Principal', '🧑', { sub: 'user · role · SA' }), N('authn', 250, 125, 'Authenticate', '🪪'), N('pol', 430, 125, 'Evaluate policies', '📜', { sub: 'explicit deny wins' }), N('ok', 610, 60, 'Allow', '✅', { small: true }), N('no', 610, 190, 'Deny', '⛔', { small: true })],
      [['who', 'authn'], ['authn', 'pol'], ['pol', 'ok'], ['pol', 'no']], [{ path: ['who', 'authn', 'pol', 'ok'], every: 1100, color: '#2ee59d' }, { path: ['who', 'authn', 'pol', 'no'], every: 2300, color: '#ff5c7a' }]),
    identity: S([N('u', 80, 125, 'End user', '🧑'), N('idp', 280, 125, 'User directory', '🪪', { sub: 'sign-up · MFA · social' }), N('tok', 470, 60, 'JWT tokens', '🎟️', { small: true }), N('api', 600, 160, 'Your API', '⚙️')],
      [['u', 'idp'], ['idp', 'tok'], ['u', 'api', { label: 'Bearer token' }]], [{ path: ['u', 'idp', 'tok'], every: 1800, color: '#cfa8ff' }, { path: ['u', 'api'], every: 800 }]),
    secrets: S([N('app', 80, 125, 'Workload', '⚙️', { sub: 'with identity' }), N('sm', 310, 125, 'Secret store', '🔐', { sub: 'versioned · audited' }), N('kms', 310, 215, 'KMS key', '🔑', { small: true }), N('rot', 540, 125, 'Rotation job', '♻️', { sub: 'e.g. every 30d' })],
      [['app', 'sm', { label: 'GET secret' }], ['sm', 'kms'], ['rot', 'sm']], [{ path: ['app', 'sm', 'kms'], every: 1100 }, { path: ['rot', 'sm'], every: 3000, color: '#2ee59d' }]),
    kms: S([N('svc', 80, 125, 'Service', '⚙️'), N('kms', 300, 125, 'KMS', '🔑', { sub: 'CMK never leaves HSM' }), N('dek', 520, 60, 'Data key (DEK)', '🗝️', { small: true }), N('data', 520, 190, 'Encrypted data', '🔒')],
      [['svc', 'kms', { label: 'GenerateDataKey' }], ['kms', 'dek'], ['dek', 'data', { label: 'envelope encryption' }]], [{ path: ['svc', 'kms', 'dek', 'data'], every: 1300 }]),
    waf: S([N('good', 70, 60, 'Real users', '👥'), N('bad', 70, 190, 'Attackers', '☠️'), N('waf', 300, 125, 'WAF / DDoS', '🛡️', { sub: 'OWASP rules · rate limit' }), N('app', 540, 125, 'Application', '⚙️')],
      [['good', 'waf'], ['bad', 'waf'], ['waf', 'app']], [{ path: ['good', 'waf', 'app'], every: 700, color: '#2ee59d' }, { path: ['bad', 'waf'], every: 300, color: '#ff5c7a' }]),
    bastion: S([N('adm', 80, 125, 'Engineer', '👩‍💻', { sub: 'SSO + MFA' }), N('br', 300, 125, 'Managed access', '🔑', { sub: 'IAM-authorized, logged' }), N('vm', 540, 125, 'Private VM', '🖥️', { sub: 'no public IP, no port 22' })],
      [['adm', 'br'], ['br', 'vm']], [{ path: ['adm', 'br', 'vm'], every: 1000 }]),
    monitoring: S([N('r', 80, 60, 'Resources', '🖥️'), N('a', 80, 190, 'Apps', '⚙️', { sub: 'custom metrics' }), N('m', 300, 125, 'Metrics store', '📈'), N('al', 500, 70, 'Alert policy', '🚨', { small: true }), N('d', 500, 190, 'Dashboards', '📊', { small: true }), N('p', 640, 70, 'On-call', '📟', { small: true })],
      [['r', 'm'], ['a', 'm'], ['m', 'al'], ['m', 'd'], ['al', 'p']], [{ path: ['r', 'm', 'd'], every: 900 }, { path: ['a', 'm', 'al', 'p'], every: 2400, color: '#ff5c7a' }]),
    logging: S([N('s1', 80, 60, 'Containers', '📦'), N('s2', 80, 190, 'VMs / audit', '🖥️'), N('ag', 270, 125, 'Agent / router', '🚚'), N('st', 470, 125, 'Log store', '🗂️', { sub: 'query · retention' }), N('arch', 630, 200, 'Archive', '🪣', { small: true })],
      [['s1', 'ag'], ['s2', 'ag'], ['ag', 'st'], ['st', 'arch']], [{ path: ['s1', 'ag', 'st'], every: 600 }, { path: ['s2', 'ag', 'st'], every: 800 }, { path: ['st', 'arch'], every: 2600, color: '#5cc8ff' }]),
    tracing: S([N('fe', 80, 125, 'frontend', '🌐', { sub: 'trace-id abc' }), N('o', 260, 60, 'orders', '⚙️', { small: true }), N('p', 260, 190, 'payments', '💳', { small: true }), N('db', 440, 125, 'DB call', '🛢️', { small: true }), N('col', 610, 125, 'Trace backend', '🔭', { sub: 'spans · latency' })],
      [['fe', 'o'], ['fe', 'p'], ['o', 'db'], ['o', 'col', { dashed: true }], ['p', 'col', { dashed: true }]], [{ path: ['fe', 'o', 'db'], every: 1200 }, { path: ['fe', 'p'], every: 1200 }, { paths: [['o', 'col'], ['p', 'col']], every: 900, color: '#cfa8ff' }]),
    cicd: S([N('git', 70, 125, 'Git push', '🌿'), N('b', 210, 125, 'Build', '🏗️'), N('t', 340, 125, 'Test', '🧪'), N('s', 470, 125, 'Scan', '🔍'), N('a', 610, 125, 'Artifact', '📦')],
      [['git', 'b'], ['b', 't'], ['t', 's'], ['s', 'a']], [{ path: ['git', 'b', 't', 's', 'a'], every: 1400, color: '#2ee59d' }]),
    deploy: S([N('a', 80, 125, 'Artifact', '📦'), N('dev', 250, 125, 'dev', '🧪'), N('stg', 400, 125, 'staging', '🔬'), N('ap', 400, 215, 'Approval', '✋', { small: true }), N('prod', 580, 125, 'prod (canary)', '🚀')],
      [['a', 'dev'], ['dev', 'stg'], ['stg', 'prod'], ['stg', 'ap', { dashed: true }]], [{ path: ['a', 'dev', 'stg', 'prod'], every: 1700, color: '#2ee59d' }]),
    iac: S([N('code', 80, 125, 'Template / HCL', '📝'), N('eng', 280, 125, 'IaC engine', '⚙️', { sub: 'plan / change set' }), N('st', 280, 215, 'State', '🗄️', { small: true }), N('r1', 500, 50, 'Network', '🕸️', { small: true }), N('r2', 500, 125, 'Compute', '🖥️', { small: true }), N('r3', 500, 200, 'Database', '🛢️', { small: true })],
      [['code', 'eng'], ['eng', 'st'], ['eng', 'r1'], ['eng', 'r2'], ['eng', 'r3']], [{ path: ['code', 'eng', 'r1'], every: 1300 }, { path: ['code', 'eng', 'r2'], every: 1500 }, { path: ['code', 'eng', 'r3'], every: 1700 }, { path: ['eng', 'st'], every: 1800, color: '#cfa8ff' }]),
    backup: S([N('src', 80, 125, 'Workloads', '🖥️', { sub: 'VMs · DBs · disks' }), N('pol', 260, 125, 'Backup policy', '🗓️', { sub: 'schedule · retention' }), N('vault', 450, 60, 'Backup vault', '🏦', { sub: 'immutable / locked' }), N('dr', 450, 190, 'DR region copy', '🌎', { small: true }), N('rest', 630, 125, 'Restore test', '♻️', { small: true })],
      [['src', 'pol'], ['pol', 'vault'], ['vault', 'dr'], ['vault', 'rest']], [{ path: ['src', 'pol', 'vault', 'dr'], every: 1500 }, { path: ['vault', 'rest'], every: 2600, color: '#2ee59d' }])
  };

  window.LABS = { K8S, IAC, MSG, SVC };
})();
