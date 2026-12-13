/* DevOps Hub - Scenario-based questions reported in Big-4 (PwC, Deloitte, KPMG, EY) DevOps / Cloud interviews.
   Compiled from public candidate write-ups (Glassdoor, Medium, Substack, community GitHub collections, 2024-2026).
   firms = where this (or a very close variant) was reported. freq = reported repeatedly across firms/rounds.
   Schema: { id, topic, firms, freq, level, q, ctx, steps[], identify, fix, prevent, followups[] } */
window.SCENARIOS = [
  /* ------------------------------------------------ TERRAFORM / IaC */
  {
    id: 'sc-tf-drift', topic: 'Terraform', firms: ['PwC', 'Deloitte', 'KPMG', 'EY'], freq: true, level: 'senior',
    q: 'A manual change was made to a production resource in the console. Now terraform plan wants to revert it - or even recreate the resource. How do you reconcile without downtime?',
    ctx: 'Someone opened port 443 on a security group and increased an RDS instance size during an incident last night.',
    steps: [
      '<b>Don\'t apply yet.</b> Run <code>terraform plan</code> and read every change - especially <code>-/+</code> (replace).',
      '<b>Find who/why</b> in audit logs (CloudTrail / Activity Log / Cloud Audit Logs) and talk to them - was it an intentional hotfix?',
      '<b>Unwanted change</b> (e.g. SSH open to the world) → <code>terraform apply</code> reverts reality back to code.',
      '<b>Wanted change</b> → update the <code>.tf</code> code to match, run <code>terraform apply -refresh-only</code> to sync state, then confirm <code>terraform plan</code> shows <i>No changes</i>.',
      '<b>Replacement of a stateful resource</b> → stop; align the code with reality, add <code>lifecycle { prevent_destroy = true }</code>; use <code>moved</code>/<code>import</code> rather than destroy/create.',
      '<b>Prevent</b>: read-only console in prod, guardrail policies, nightly drift detection pipeline.'
    ],
    identify: `terraform plan -refresh-only               # shows only drift
terraform plan -detailed-exitcode; echo $?  # 2 = changes present (use in a nightly job)
aws cloudtrail lookup-events --lookup-attributes AttributeKey=ResourceName,AttributeValue=sg-0abc`,
    fix: `# Wanted hotfix -> codify then sync state
instance_class = "db.r6g.xlarge"     # updated in code
terraform apply -refresh-only        # state <- reality, no infra change
terraform plan                       # "No changes. Your infrastructure matches the configuration."`,
    prevent: 'Break-glass role for console changes with alerting, SCP/Azure Policy denies, drift detection with Slack/Teams alerts, every change via PR.',
    followups: ['What is the difference between -refresh-only and a normal apply?', 'How do you ignore attributes changed by an external system (ignore_changes)?', 'How do you detect drift across 200 workspaces?']
  },
  {
    id: 'sc-tf-lock', topic: 'Terraform', firms: ['PwC', 'Deloitte', 'KPMG', 'EY'], freq: true, level: 'senior',
    q: 'Your pipeline fails with "Error acquiring the state lock". The previous apply was cancelled half-way. How do you know the lock is stale, release it safely, and continue?',
    ctx: 'Nobody else should be applying, but you have 3 pipelines (network, platform, app) that share a backend bucket.',
    steps: [
      'Read the <b>Lock Info</b>: ID, Who, Operation, Created. Old timestamp + a CI runner whose job is already cancelled = likely stale.',
      '<b>Prove no run is active</b>: check CI for running jobs on that state, HCP/Terraform Cloud run list, ask the team.',
      'Inspect the lock object: S3 <code>.tflock</code> / DynamoDB item / GCS <code>default.tflock</code> / Azure blob lease.',
      'Release: <code>terraform force-unlock &lt;LOCK_ID&gt;</code> from the same root module. If that fails, delete the lock object / break the blob lease.',
      'The apply was <b>half-done</b>: push <code>errored.tfstate</code> if it exists, run <code>terraform plan</code>, import orphaned resources, then apply to converge.',
      'Prevent: CI concurrency per state, <code>-lock-timeout</code>, don\'t cancel applies, small states.'
    ],
    identify: `aws s3 cp s3://tf-state/prod/app/terraform.tfstate.tflock - | jq .
az storage blob show -c tfstate -n app.tfstate --account-name sttf --query properties.lease
gsutil cat gs://tf-state/prod/app/default.tflock`,
    fix: `terraform force-unlock 6f2c1d3e-8a4b-4c1e-9b7a-2d5e8f0a1b3c
terraform state push errored.tfstate     # only if TF saved it locally after failing
terraform plan                           # reconcile partial apply
terraform import aws_lb.app arn:aws:elasticloadbalancing:...   # orphan created but not in state
terraform apply`,
    prevent: 'GitLab <code>resource_group: tf-prod-app</code>, GitHub <code>concurrency: tf-prod-app</code>, Azure DevOps exclusive lock check; versioned state bucket.',
    followups: ['Does force-unlock change infrastructure?', 'Why is -lock=false dangerous?', 'How does S3 native locking (use_lockfile) differ from DynamoDB?']
  },
  {
    id: 'sc-tf-partial', topic: 'Terraform', firms: ['Deloitte', 'KPMG', 'PwC'], freq: true, level: 'senior',
    q: 'terraform apply failed after creating some infrastructure. What will you do?',
    steps: [
      'Terraform has <b>no rollback</b>; created resources remain and are in state.',
      'Read the error: quota, permission, capacity, timeout, dependency?',
      'Check state vs reality: <code>terraform state list</code>, cloud console/CLI. Import anything created but unrecorded (typical after timeouts).',
      'Fix the cause, re-run <code>terraform apply</code> - it is idempotent and converges.',
      'If a resource is half-broken, <code>terraform apply -replace=ADDR</code>.'
    ],
    identify: `terraform state list
terraform plan
ls errored.tfstate`,
    fix: `terraform import azurerm_kubernetes_cluster.aks /subscriptions/.../managedClusters/aks-prod
terraform apply -replace=azurerm_linux_virtual_machine.jump
terraform apply`,
    prevent: 'Pre-flight quota checks, timeouts blocks, smaller root modules.',
    followups: ['What is errored.tfstate?', 'How would you roll back an infra change?']
  },
  {
    id: 'sc-tf-code', topic: 'Terraform', firms: ['KPMG', 'Deloitte'], freq: false, level: 'mid',
    q: 'Here is Terraform code - will it work? (an Azure VM with a missing resource_group_name and a dependency problem)',
    ctx: 'Reported in Azure-focused rounds: the interviewer shares code and asks you to find the bugs live.',
    steps: [
      'Read top-down: providers & backend → variables → resources → references.',
      'Check <b>required arguments</b> (e.g. <code>resource_group_name</code>, <code>location</code>) - <code>terraform validate</code> catches these.',
      'Check <b>implicit dependencies</b>: reference attributes (<code>azurerm_subnet.app.id</code>) instead of hard-coded names so Terraform orders creation correctly.',
      'Look for cycles, wrong types, count/for_each misuse, hard-coded secrets.'
    ],
    identify: `terraform fmt -check && terraform validate
tflint && checkov -d .`,
    fix: `resource "azurerm_network_interface" "vm" {
  name                = "nic-app"
  location            = azurerm_resource_group.app.location
  resource_group_name = azurerm_resource_group.app.name      # was missing
  ip_configuration {
    name                          = "ipconfig"
    subnet_id                     = azurerm_subnet.app.id    # implicit dependency
    private_ip_address_allocation = "Dynamic"
  }
}`,
    prevent: 'Pre-commit hooks with fmt/validate/tflint, PR plan output.',
    followups: ['Implicit vs explicit dependencies?', 'When do you need depends_on?']
  },
  {
    id: 'sc-tf-envs', topic: 'Terraform', firms: ['PwC', 'EY', 'Deloitte'], freq: true, level: 'senior',
    q: 'How would you structure Terraform for dev, test and prod across multiple teams, and promote changes safely?',
    steps: [
      '<b>Versioned modules</b> (registry/Git tags) for networks, clusters, databases.',
      '<b>Separate root module + state per env & component</b> (e.g. <code>envs/prod/network</code>) - small blast radius; workspaces only for truly identical envs.',
      'Separate cloud accounts/subscriptions/projects per env; separate backend keys.',
      'Pipeline: PR → fmt/validate/tflint/checkov → plan posted to PR → approval → apply the saved plan. Promote by bumping module version dev → test → prod.',
      'OIDC identities: read-only for plan, write for apply on protected branches only.'
    ],
    identify: `envs/
  dev/network/main.tf   -> module "vpc" { source = "git::...//vpc?ref=v2.3.0" }
  prod/network/main.tf  -> module "vpc" { source = "git::...//vpc?ref=v2.2.1" }`,
    fix: `terraform -chdir=envs/prod/network plan -out=tfplan
terraform -chdir=envs/prod/network apply tfplan`,
    prevent: 'Policy as code (OPA/Sentinel), Terragrunt or Terraform Stacks for DRY configs.',
    followups: ['Workspaces vs directories?', 'How do you share outputs between states (remote state / data sources)?']
  },

  /* ------------------------------------------------ KUBERNETES */
  {
    id: 'sc-k8s-pending', topic: 'Kubernetes', firms: ['PwC', 'Deloitte', 'KPMG'], freq: true, level: 'senior',
    q: 'New worker nodes join the EKS/AKS cluster successfully, but pods stay Pending. What could be the reasons?',
    steps: [
      '<code>kubectl describe pod</code> → <b>FailedScheduling</b> event shows the reason per node.',
      'Taints on the new node pool without tolerations; nodeSelector/affinity labels not on new nodes.',
      'Requests larger than node allocatable; ResourceQuota exhausted.',
      'Pod IP exhaustion (EKS VPC CNI: max pods per ENI; subnet out of IPs) - pods show <i>FailedCreatePodSandBox</i>.',
      'PVC zone mismatch: volume in AZ-a, new nodes in AZ-b.',
      'Nodes joined but not Ready (CNI not initialised) - check <code>kubectl get nodes</code> and aws-node / azure-cni pods.'
    ],
    identify: `kubectl describe pod web-7c9 | sed -n '/Events/,$p'
kubectl get nodes -o custom-columns=NAME:.metadata.name,TAINTS:.spec.taints,ZONE:.metadata.labels.topology\\.kubernetes\\.io/zone
kubectl -n kube-system logs ds/aws-node | grep -i "ipamd\\|insufficient"`,
    fix: `# EKS IP exhaustion -> prefix delegation (more pod IPs per node)
kubectl set env ds aws-node -n kube-system ENABLE_PREFIX_DELEGATION=true
# New pool tainted for system workloads -> add toleration or remove taint
kubectl taint nodes -l agentpool=user CriticalAddonsOnly=true:NoSchedule-`,
    prevent: 'Size subnets for pods (/19+), capacity dashboards, StorageClass WaitForFirstConsumer.',
    followups: ['Difference between requests and limits for scheduling?', 'How does Karpenter decide what node to launch?']
  },
  {
    id: 'sc-k8s-crash', topic: 'Kubernetes', firms: ['Deloitte', 'KPMG', 'EY', 'PwC'], freq: true, level: 'mid',
    q: 'After a deployment, pods are in CrashLoopBackOff in production. Walk me through your steps.',
    steps: [
      '<b>Mitigate first</b>: is the old ReplicaSet still serving? If impact → <code>kubectl rollout undo</code> (or git revert with GitOps).',
      '<code>kubectl describe pod</code>: Last State, Reason, Exit Code (1 app error, 137 OOM/kill, 127 command not found).',
      '<code>kubectl logs --previous</code> for the crashed container\'s output.',
      'Diff what changed: image, ConfigMap, Secret, env vars, probes, resources.',
      'Typical: missing secret key, DB unreachable, liveness probe too aggressive, OOMKilled.'
    ],
    identify: `kubectl get pods -n shop
kubectl describe pod orders-xyz -n shop
kubectl logs orders-xyz -n shop --previous
kubectl rollout history deploy/orders -n shop`,
    fix: `kubectl rollout undo deploy/orders -n shop
# then fix forward, e.g. add startupProbe / correct secret key / raise memory limit`,
    prevent: 'Canary + automated analysis, startup probes, config validation at boot.',
    followups: ['Liveness vs readiness vs startup probe?', 'How do you debug a distroless container with no shell (kubectl debug)?']
  },
  {
    id: 'sc-k8s-ns', topic: 'Kubernetes', firms: ['PwC', 'Deloitte'], freq: true, level: 'senior',
    q: 'Pods in one namespace communicate fine internally, but pods from another namespace cannot reach them even though the Service exists. How do you troubleshoot?',
    steps: [
      'Use the <b>FQDN</b>: <code>svc.namespace.svc.cluster.local</code> - short names only resolve in the same namespace.',
      'Check <b>NetworkPolicies</b> on both sides (ingress in target, egress in source, DNS port 53).',
      'Timeout = likely policy drop; "connection refused" = nothing listening / wrong port.',
      'Check Service selector & EndpointSlices; test with a debug pod from the source namespace.',
      'Service mesh? Check mTLS mode / AuthorizationPolicy (Istio) blocking cross-namespace.'
    ],
    identify: `kubectl -n web run t --rm -it --image=nicolaka/netshoot -- bash -c 'nslookup orders.shop.svc.cluster.local; curl -m3 -v http://orders.shop:80'
kubectl get netpol -n shop -o yaml`,
    fix: `ingress:
  - from:
      - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: web } }
    ports: [{ port: 8080, protocol: TCP }]`,
    prevent: 'Namespace isolation designed up front, policy tests, Hubble/flow logs.',
    followups: ['How do NetworkPolicies get enforced (CNI)?', 'AND vs OR semantics in NetworkPolicy selectors?']
  },
  {
    id: 'sc-k8s-node', topic: 'Kubernetes', firms: ['PwC', 'EY'], freq: true, level: 'mid',
    q: 'What happens when a Kubernetes worker node fails in production, and how do you make sure users don\'t notice?',
    steps: [
      'Kubelet stops heartbeating → node <b>NotReady</b> after ~40s; pods get <code>node.kubernetes.io/unreachable</code> taint and are evicted after 300s (default toleration).',
      'Deployment controller recreates pods on healthy nodes; Endpoints remove the dead pods once NotReady.',
      'Cluster Autoscaler/Karpenter or the node group replaces the VM.',
      'User impact avoided by: ≥2-3 replicas, <b>topology spread / anti-affinity across zones</b>, PDBs, readiness probes, enough headroom.',
      'StatefulSet pods with RWO volumes need the volume detached - can take minutes.'
    ],
    identify: `kubectl get nodes; kubectl describe node <n> | grep -A8 Conditions
kubectl get pods -A -o wide --field-selector spec.nodeName=<n>`,
    fix: `topologySpreadConstraints:
  - maxSkew: 1
    topologyKey: topology.kubernetes.io/zone
    whenUnsatisfiable: DoNotSchedule
    labelSelector: { matchLabels: { app: orders } }`,
    prevent: 'Multi-AZ node groups, PDBs, lower tolerationSeconds for critical apps, chaos tests.',
    followups: ['What is a PDB and when does it NOT protect you?', 'Cordon vs drain?']
  },
  {
    id: 'sc-k8s-slow', topic: 'Kubernetes', firms: ['KPMG', 'Deloitte', 'EY'], freq: true, level: 'senior',
    q: 'Users report the application on AKS/EKS is slow. How do you diagnose a microservice performance problem?',
    steps: [
      'Scope: which endpoints, all users or some, since when, what changed (deploy, traffic, config)?',
      'Golden signals per service (latency p95/p99, traffic, errors, saturation) in Grafana/Azure Monitor/CloudWatch.',
      '<b>Distributed tracing</b> to find the slow hop (DB query, external API, another service).',
      'Pod level: CPU <b>throttling</b> (limits too low), memory/GC, restarts; node pressure; HPA maxed out.',
      'Dependencies: DB connection pool exhaustion, slow queries, cache miss storm, DNS latency.',
      'Mitigate (scale out, rollback), then fix root cause and add an SLO alert.'
    ],
    identify: `kubectl top pods -n shop --sort-by=cpu
# CPU throttling ratio
sum(rate(container_cpu_cfs_throttled_periods_total{namespace="shop"}[5m])) by (pod)
  / sum(rate(container_cpu_cfs_periods_total{namespace="shop"}[5m])) by (pod)
histogram_quantile(0.99, sum(rate(http_server_request_duration_seconds_bucket[5m])) by (le, route))`,
    fix: `# Remove CPU limit (keep request) for latency-sensitive services or raise it
resources: { requests: { cpu: "500m", memory: 1Gi }, limits: { memory: 1Gi } }
kubectl scale deploy/orders --replicas=8 -n shop   # immediate mitigation`,
    prevent: 'SLOs per user journey, load tests in pipeline, tracing everywhere (OpenTelemetry).',
    followups: ['What is CPU throttling and why does it hurt latency?', 'p50 vs p99?']
  },
  {
    id: 'sc-k8s-upgrade', topic: 'Kubernetes', firms: ['Deloitte', 'PwC', 'KPMG'], freq: true, level: 'senior',
    q: 'How do you upgrade a production Kubernetes cluster (e.g. 1.32 → 1.33) with zero downtime?',
    steps: [
      'Read release notes; scan for <b>removed APIs</b> (pluto / kubent) and fix manifests/Helm charts.',
      'Upgrade in dev → staging first; check add-on compatibility (CNI, CSI, CoreDNS, ingress/gateway, service mesh).',
      'Upgrade control plane (managed: one command), one minor version at a time.',
      'Node pools: surge upgrade / blue-green node pools; PDBs ensure pods move gradually.',
      'Validate (smoke tests, dashboards), keep rollback = old node pool until verified.'
    ],
    identify: `kubent            # or: pluto detect-helm -owide
kubectl get pdb -A`,
    fix: `az aks upgrade -g rg-prod -n aks-prod --control-plane-only --kubernetes-version 1.33.2
az aks nodepool upgrade -g rg-prod --cluster-name aks-prod -n user --kubernetes-version 1.33.2 --max-surge 33%
# EKS: aws eks update-cluster-version ... then managed node group update
# GKE: release channels + maintenance windows + surge upgrades`,
    prevent: 'Release channels, regular cadence, upgrade runbook, pre-upgrade API checks in CI.',
    followups: ['What blocks a node drain?', 'Blue/green cluster upgrade vs in-place?']
  },
  {
    id: 'sc-k8s-secret', topic: 'Kubernetes', firms: ['EY', 'Deloitte', 'KPMG', 'PwC'], freq: true, level: 'mid',
    q: 'How do you manage secrets for applications on Kubernetes? Developers currently commit them in YAML.',
    steps: [
      'K8s Secrets are only <b>base64</b>, not encrypted - committing them = leaked.',
      'Store secrets in Vault / AWS Secrets Manager / Azure Key Vault / GCP Secret Manager.',
      'Sync via <b>External Secrets Operator</b> or mount via <b>Secrets Store CSI driver</b>; pods authenticate with workload identity.',
      'Enable etcd encryption with KMS; RBAC restricts <code>get secrets</code>.',
      'Rotate the leaked ones, scan Git history, add pre-commit secret scanning.'
    ],
    identify: `gitleaks detect --source . --log-opts=--all
kubectl get secret db -o jsonpath='{.data.password}' | base64 -d   # shows why base64 != encryption`,
    fix: `apiVersion: external-secrets.io/v1
kind: ExternalSecret
metadata: { name: orders-db, namespace: shop }
spec:
  refreshInterval: 1h
  secretStoreRef: { name: azure-kv, kind: ClusterSecretStore }
  target: { name: orders-db }
  data:
    - secretKey: password
      remoteRef: { key: orders-db-password }`,
    prevent: 'Sealed Secrets/SOPS if secrets must live in Git (encrypted), push protection.',
    followups: ['ESO vs CSI driver?', 'How does Workload Identity avoid storing credentials?']
  },

  /* ------------------------------------------------ CI/CD */
  {
    id: 'sc-ci-design', topic: 'CI/CD', firms: ['KPMG', 'Deloitte', 'PwC', 'EY'], freq: true, level: 'mid',
    q: 'Design an end-to-end CI/CD pipeline for deploying a containerised application to AKS/EKS. Explain each stage.',
    steps: [
      '<b>CI</b>: checkout → build & unit tests → SAST (SonarQube) + SCA → build image (multi-stage) → scan image (Trivy) → SBOM + sign (cosign) → push to ACR/ECR with immutable tag (git SHA).',
      '<b>CD</b>: update Helm values/image tag in a GitOps repo → Argo CD syncs dev → automated tests → promote to test/UAT → approval gate → prod canary/blue-green → monitor → full rollout or auto-rollback.',
      'Secrets via Key Vault/Secrets Manager; pipeline auth via OIDC/workload identity federation.',
      'Infra pipeline separate from app pipeline.'
    ],
    identify: `stages: [build, test, scan, package, deploy-dev, deploy-test, approve, deploy-prod]`,
    fix: `# Azure DevOps multi-stage YAML (excerpt)
stages:
- stage: Build
  jobs:
  - job: image
    steps:
    - task: Docker@2
      inputs: { command: buildAndPush, containerRegistry: acr-conn, repository: orders, tags: $(Build.SourceVersion) }
    - script: trivy image --exit-code 1 --severity CRITICAL myacr.azurecr.io/orders:$(Build.SourceVersion)
- stage: Prod
  dependsOn: Build
  jobs:
  - deployment: deploy
    environment: prod            # approvals & checks configured on the environment
    strategy: { runOnce: { deploy: { steps: [ { script: "helm upgrade --install orders ./chart --set image.tag=$(Build.SourceVersion) --wait --atomic" } ] } } }`,
    prevent: 'Build once, promote the same artifact; quality gates; DORA metrics.',
    followups: ['How do you roll back?', 'How do you keep secrets out of pipelines?', 'Pipeline triggers didn\'t fire - how do you troubleshoot?']
  },
  {
    id: 'sc-ci-trigger', topic: 'CI/CD', firms: ['KPMG', 'Deloitte'], freq: false, level: 'mid',
    q: 'Your pipeline trigger did not run after a merge. How do you troubleshoot?',
    steps: [
      'Check trigger config: branch filters, path filters, <code>pr</code> vs <code>trigger</code>, YAML on the target branch (Azure DevOps reads trigger from the branch being pushed).',
      'Check service connection/webhook delivery (GitHub/GitLab webhook logs), repository permissions.',
      '<code>[skip ci]</code> in commit message? Pipeline disabled? Branch protection / required approvals pending?',
      'Agent pool capacity - queued but not running.'
    ],
    identify: `# GitHub: Settings -> Webhooks -> Recent deliveries
# Azure DevOps: Pipeline -> ... -> Triggers ; check "Override YAML trigger" settings`,
    fix: `trigger:
  branches: { include: [main, release/*] }
  paths: { include: [src/*, charts/*] }
pr:
  branches: { include: [main] }`,
    prevent: 'Pipeline templates, monitoring of queue time.',
    followups: ['CI vs scheduled vs manual triggers?']
  },
  {
    id: 'sc-ci-rollback', topic: 'CI/CD', firms: ['PwC', 'Deloitte', 'EY', 'KPMG'], freq: true, level: 'senior',
    q: 'A release went to production and error rates spiked. How do you roll back, and how would you design the pipeline so this is automatic next time?',
    steps: [
      'Immediate: roll back to last known-good artifact (<code>helm rollback</code>, <code>kubectl rollout undo</code>, swap blue/green, or git revert in GitOps).',
      'Database migrations must be backward-compatible (<b>expand/contract</b>) so the old version still works.',
      'Automate: canary with Argo Rollouts/Flagger analysing Prometheus metrics (error rate, latency) and auto-aborting.',
      'Feature flags to disable features without redeploying.',
      'Postmortem: why didn\'t tests catch it?'
    ],
    identify: `helm history orders -n shop
kubectl argo rollouts get rollout orders -n shop`,
    fix: `helm rollback orders 41 -n shop --wait
# Argo Rollouts canary with analysis
strategy:
  canary:
    steps: [ { setWeight: 10 }, { pause: { duration: 5m } }, { setWeight: 50 }, { pause: { duration: 10m } } ]
    analysis:
      templates: [ { templateName: error-rate } ]`,
    prevent: 'Progressive delivery, SLO-based gates, backward-compatible schema changes.',
    followups: ['Blue/green vs canary?', 'How do you roll back a DB migration?']
  },
  {
    id: 'sc-ci-secret', topic: 'CI/CD', firms: ['KPMG', 'EY', 'Deloitte'], freq: true, level: 'mid',
    q: 'How do you keep secrets secure within a pipeline, and what would you do if a credential was leaked in Git?',
    steps: [
      'No secrets in code or YAML. Use the platform secret store (Key Vault-linked variable groups, GitHub secrets, GitLab masked/protected vars) or fetch at runtime from a vault.',
      'Prefer <b>OIDC / workload identity federation</b> - no long-lived cloud keys at all.',
      'Leak: <b>rotate/revoke immediately</b>, check audit logs for misuse, then purge history and add scanning.'
    ],
    identify: `gitleaks detect --source . --log-opts=--all`,
    fix: `# Azure DevOps service connection using Workload Identity federation (no client secret)
az devops service-endpoint azurerm create --azure-rm-service-principal-id ... --name prod-wif
# GitHub -> Azure
- uses: azure/login@v2
  with: { client-id: "<app-id>", tenant-id: "<tenant>", subscription-id: "<sub>" }   # OIDC, no secret`,
    prevent: 'Push protection, pre-commit hooks, least-privilege service connections per environment.',
    followups: ['How does OIDC federation work under the hood?']
  },
  {
    id: 'sc-ci-slow', topic: 'CI/CD', firms: ['Deloitte', 'PwC'], freq: false, level: 'mid',
    q: 'The build pipeline takes 45 minutes. How do you make it faster?',
    steps: [
      'Measure stage durations first.',
      'Cache dependencies and Docker layers (BuildKit registry cache), order Dockerfile for caching.',
      'Parallelise tests/jobs, run only affected modules (monorepo tooling), shift slow E2E to post-merge.',
      'Bigger/ephemeral runners, autoscaling agents.'
    ],
    identify: `# Pipeline analytics -> stage durations ; docker build --progress=plain`,
    fix: `- uses: actions/cache@v4
  with: { path: ~/.m2/repository, key: maven-\${{ hashFiles('**/pom.xml') }} }`,
    prevent: 'Pipeline duration SLO, regular review.',
    followups: ['How do you handle flaky tests?']
  },

  /* ------------------------------------------------ DOCKER */
  {
    id: 'sc-dk-multistage', topic: 'Docker', firms: ['Deloitte', 'KPMG', 'EY', 'PwC'], freq: true, level: 'mid',
    q: 'Your Docker image is 1.2 GB. How would you reduce it, and what is the difference between a multi-stage and a single-stage Dockerfile?',
    steps: [
      'Single-stage ships compilers, build tools, source and caches in the final image.',
      '<b>Multi-stage</b>: build in a full SDK stage, then <code>COPY --from=build</code> only the artifact into a slim/distroless runtime image.',
      'Minimal base (alpine/distroless/chainguard), <code>.dockerignore</code>, combine RUN steps and clean package caches.',
      'Result: smaller, faster pulls, fewer CVEs, no secrets/source in the final image.'
    ],
    identify: `docker images orders; docker history orders:latest; dive orders:latest`,
    fix: `FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q dependency:go-offline
COPY src ./src
RUN mvn -q package -DskipTests

FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /src/target/app.jar /app/app.jar
USER app
ENTRYPOINT ["java","-XX:MaxRAMPercentage=75","-jar","/app/app.jar"]`,
    prevent: 'Shared base images and Dockerfile templates, size budget in CI.',
    followups: ['CMD vs ENTRYPOINT?', 'COPY vs ADD?', 'How does layer caching work?']
  },
  {
    id: 'sc-dk-exit', topic: 'Docker', firms: ['Deloitte', 'KPMG'], freq: true, level: 'mid',
    q: 'A container stops immediately after starting. How do you troubleshoot?',
    steps: [
      '<code>docker ps -a</code> for exit code; <code>docker logs</code>; <code>docker inspect</code>.',
      'Exit 0 = main process ended (backgrounded daemon); 1 = app error; 127 = command missing; 137 = killed/OOM.',
      'Run with <code>--entrypoint sh</code> to inspect files/env; check CRLF line endings in scripts.'
    ],
    identify: `docker ps -a --filter name=api
docker logs api
docker inspect api --format '{{.State.ExitCode}} {{.State.OOMKilled}}'`,
    fix: `CMD ["nginx","-g","daemon off;"]    # run in foreground as PID 1`,
    prevent: 'Healthchecks, exec form, smoke test in CI.',
    followups: ['Why must PID 1 handle signals?']
  },

  /* ------------------------------------------------ CLOUD / NETWORKING */
  {
    id: 'sc-net-db', topic: 'Networking', firms: ['KPMG', 'Deloitte', 'EY'], freq: true, level: 'senior',
    q: 'An app server can\'t connect to a managed database (Azure SQL / RDS) over Private Link / private endpoint. How do you troubleshoot?',
    steps: [
      '<b>DNS first</b>: does the DB hostname resolve to the <b>private IP</b>? (private DNS zone linked to the VNet/VPC, e.g. <code>privatelink.database.windows.net</code>).',
      'Network path: NSG/Security Group/NACL rules, route tables, firewall/UDRs, peering.',
      'Port test: <code>nc -vz host 1433/5432</code>.',
      'DB side: firewall rules, public access disabled?, auth (user, AAD/IAM auth), TLS required.',
      'Logs: VPC Flow Logs / NSG flow logs show ACCEPT/REJECT.'
    ],
    identify: `nslookup orders-sql.database.windows.net     # expect 10.x private IP via privatelink CNAME
nc -vz orders-sql.database.windows.net 1433
az network nic show-effective-route-table -g rg -n vm-nic -o table
az network watcher test-ip-flow --direction Outbound --protocol TCP --local 10.1.2.4:50000 --remote 10.1.5.4:1433 --vm vm-app -g rg`,
    fix: `az network private-dns link vnet create -g rg-dns -n link-app \\
  --zone-name privatelink.database.windows.net --virtual-network vnet-app --registration-enabled false`,
    prevent: 'Private DNS zones managed centrally (hub), IaC for endpoints, connectivity tests in deployment.',
    followups: ['Private endpoint vs service endpoint?', 'How does hub-and-spoke DNS resolution work?']
  },
  {
    id: 'sc-net-url', topic: 'Networking', firms: ['PwC', 'Deloitte', 'EY', 'KPMG'], freq: true, level: 'mid',
    q: 'A website is not reachable from the internet but works internally. Walk me through end-to-end troubleshooting.',
    steps: [
      'DNS: public record correct? TTL/propagation? (<code>dig +trace</code>)',
      'Edge: CDN/WAF blocking? Certificate valid?',
      'Load balancer: listener, health checks (all targets unhealthy?), security group allowing 0.0.0.0/0 on 443.',
      'Backend: Gateway/Ingress route, Service, pods Ready.',
      'Return path: NAT/routes, NACLs (stateless need ephemeral ports).'
    ],
    identify: `dig +short shop.example.com
curl -vk https://shop.example.com --resolve shop.example.com:443:<LB-IP>
aws elbv2 describe-target-health --target-group-arn $TG`,
    fix: `# e.g. health check path returns 302 -> targets unhealthy -> 503
aws elbv2 modify-target-group --target-group-arn $TG --health-check-path /healthz --matcher HttpCode=200`,
    prevent: 'Synthetic probes from outside, health endpoints that don\'t redirect.',
    followups: ['What happens when you type a URL in the browser?']
  },
  {
    id: 'sc-aws-cost', topic: 'Cloud', firms: ['PwC', 'Deloitte', 'KPMG'], freq: true, level: 'senior',
    q: 'The client\'s cloud bill increased 40% this month. How do you investigate and reduce cost?',
    steps: [
      'Cost Explorer / Cost Management / Billing reports grouped by service, account, tag - find the delta.',
      'Usual suspects: NAT gateway data processing, cross-AZ/egress traffic, oversized/idle instances, unattached disks & old snapshots, log ingestion, forgotten dev environments.',
      'Quick wins: rightsizing, schedules for non-prod, storage lifecycle, spot for stateless, Savings Plans/Reservations for baseline.',
      'Governance: mandatory tags, budgets + anomaly alerts, showback per team (FinOps).'
    ],
    identify: `aws ce get-cost-and-usage --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY \\
  --metrics UnblendedCost --group-by Type=DIMENSION,Key=SERVICE
aws ec2 describe-volumes --filters Name=status,Values=available   # unattached EBS`,
    fix: `# S3 / Blob lifecycle to cheaper tiers; VPC endpoints instead of NAT for S3/ECR traffic
aws ec2 create-vpc-endpoint --vpc-id vpc-1 --service-name com.amazonaws.eu-west-1.s3 --route-table-ids rtb-1`,
    prevent: 'Budgets & anomaly detection, tagging policy, monthly FinOps review.',
    followups: ['Savings Plans vs Reserved Instances?', 'Why is NAT gateway expensive?']
  },
  {
    id: 'sc-aks-connect', topic: 'Cloud', firms: ['KPMG', 'Deloitte'], freq: false, level: 'mid',
    q: 'How do you connect to a private AKS/EKS cluster from your laptop, and how do you control who can access it?',
    steps: [
      'Get credentials: <code>az aks get-credentials</code> / <code>aws eks update-kubeconfig</code> / <code>gcloud container clusters get-credentials</code>.',
      'Private API server → access via VPN/ExpressRoute, a bastion/jump host, or <code>az aks command invoke</code>.',
      'AuthN with Entra ID / IAM (EKS access entries); AuthZ via Kubernetes RBAC or Azure RBAC for K8s, groups not individuals.',
      'Disable local accounts; JIT elevation with PIM for admin.'
    ],
    identify: `kubectl config current-context; kubectl auth whoami`,
    fix: `az aks get-credentials -g rg-prod -n aks-prod
az aks command invoke -g rg-prod -n aks-prod --command "kubectl get pods -A"
aws eks create-access-entry --cluster-name prod --principal-arn arn:aws:iam::123:role/platform-admins`,
    prevent: 'No static kubeconfigs with admin certs; audit logs.',
    followups: ['What is kubelogin?']
  },

  /* ------------------------------------------------ LINUX */
  {
    id: 'sc-lx-fstab', topic: 'Linux', firms: ['EY'], freq: false, level: 'senior',
    q: 'A Linux server does not boot after someone edited /etc/fstab. How do you recover?',
    steps: [
      'Boot into emergency/rescue mode (GRUB → edit → add <code>systemd.unit=emergency.target</code>) or use cloud serial console.',
      'Remount root read-write: <code>mount -o remount,rw /</code>.',
      'Fix or comment the bad line; use UUIDs and <code>nofail</code> for non-critical mounts.',
      'Validate with <code>mount -a</code> / <code>findmnt --verify</code> before reboot.',
      'Cloud alternative: detach the root disk, attach to a rescue VM, fix the file, reattach.'
    ],
    identify: `journalctl -xb | grep -i "mount\\|fstab"
findmnt --verify`,
    fix: `mount -o remount,rw /
vi /etc/fstab
# UUID=1234-ABCD  /data  xfs  defaults,nofail  0 2
mount -a && systemctl daemon-reload && reboot`,
    prevent: 'Config management (Ansible) with validation, nofail on data disks.',
    followups: ['How do you upgrade RHEL 7 to 8 in place (leapp)?']
  },
  {
    id: 'sc-lx-disk', topic: 'Linux', firms: ['Deloitte', 'EY', 'KPMG', 'PwC'], freq: true, level: 'mid',
    q: 'A production server shows "disk full" but du doesn\'t show large files. What do you do?',
    steps: [
      '<code>df -h</code> (space) and <code>df -i</code> (inodes - many tiny files).',
      '<code>du -xh / | sort -h | tail</code> to locate directories.',
      'Deleted-but-open files still hold space: <code>lsof +L1</code> → restart/truncate the process\'s file.',
      'Clean logs safely (logrotate, <code>journalctl --vacuum-size</code>), docker prune; expand volume if needed.'
    ],
    identify: `df -h; df -i
sudo lsof +L1 | sort -k7 -n | tail
sudo du -xh /var | sort -h | tail -20`,
    fix: `: > /proc/<PID>/fd/<FD>           # truncate a deleted-but-open log file
journalctl --vacuum-size=500M
# cloud: grow the disk then growpart /dev/nvme0n1 1 && xfs_growfs /`,
    prevent: 'Disk alerts at 80%, logrotate, ship logs off-host.',
    followups: ['What is an inode?', 'How do you find what process uses high CPU?']
  },

  /* ------------------------------------------------ MONITORING */
  {
    id: 'sc-mon-design', topic: 'Monitoring', firms: ['PwC', 'Deloitte', 'KPMG', 'EY'], freq: true, level: 'senior',
    q: 'How would you set up monitoring and alerting for a microservices platform on Kubernetes? What would you alert on?',
    steps: [
      'Metrics: Prometheus (kube-prometheus-stack) or managed (Amazon Managed Prometheus, Azure Monitor managed Prometheus, Google Managed Prometheus) + <b>Grafana</b> dashboards.',
      'Logs: Fluent Bit → Loki / Elasticsearch / CloudWatch / Log Analytics. Traces: OpenTelemetry → Tempo/Jaeger/X-Ray/App Insights.',
      'Dashboards: golden signals per service, cluster capacity, business KPIs.',
      'Alert on <b>symptoms/SLOs</b> (error rate, latency, burn rate), not raw CPU; route by team via Alertmanager to PagerDuty/Teams/Slack with runbook links.'
    ],
    identify: `helm upgrade --install kps prometheus-community/kube-prometheus-stack -n monitoring --create-namespace`,
    fix: `- alert: HighErrorRate
  expr: sum(rate(http_requests_total{code=~"5.."}[5m])) by (service) / sum(rate(http_requests_total[5m])) by (service) > 0.02
  for: 5m
  labels: { severity: critical }
  annotations: { summary: "{{ $labels.service }} 5xx > 2%", runbook_url: "https://runbooks/5xx" }`,
    prevent: 'Monitoring as code (dashboards/alerts in Git), SLO reviews.',
    followups: ['SLI vs SLO vs SLA?', 'How do you avoid alert fatigue?', 'Pull vs push metrics?']
  },

  /* ------------------------------------------------ SECURITY */
  {
    id: 'sc-sec-harden', topic: 'Security', firms: ['EY', 'KPMG', 'Deloitte', 'PwC'], freq: true, level: 'senior',
    q: 'A client asks you to secure their Kubernetes platform and CI/CD supply chain. What controls do you put in place?',
    steps: [
      '<b>Identity</b>: SSO + RBAC by groups, no shared admin kubeconfigs, workload identity for pods.',
      '<b>Cluster</b>: private API endpoint, Pod Security Admission "restricted", NetworkPolicies default-deny, etcd encryption, audit logs.',
      '<b>Supply chain</b>: SAST/SCA/image scanning, SBOM, signed images (cosign), admission policy allowing only signed images from approved registries (Kyverno/Gatekeeper).',
      '<b>Secrets</b>: external secret store, rotation.',
      '<b>Runtime</b>: Falco/Defender/GuardDuty runtime detection; CSPM; CIS benchmark scans (kube-bench).',
      'Map controls to compliance (ISO 27001, SOC 2, PCI) - Big-4 clients care about evidence.'
    ],
    identify: `kube-bench run --targets node,policies
trivy k8s --report summary cluster`,
    fix: `apiVersion: kyverno.io/v1
kind: ClusterPolicy
metadata: { name: verify-signed-images }
spec:
  validationFailureAction: Enforce
  rules:
    - name: cosign
      match: { any: [ { resources: { kinds: [Pod] } } ] }
      verifyImages:
        - imageReferences: ["myacr.azurecr.io/*"]
          attestors: [ { entries: [ { keys: { publicKeys: "-----BEGIN PUBLIC KEY-----..." } } ] } ]`,
    prevent: 'Policy as code, continuous compliance reporting.',
    followups: ['What is SLSA?', 'How do you handle a zero-day CVE in a base image across 300 services?']
  },
  {
    id: 'sc-sec-iam', topic: 'Security', firms: ['PwC', 'KPMG', 'EY'], freq: true, level: 'mid',
    q: 'How do you implement least privilege for applications and engineers in AWS/Azure/GCP?',
    steps: [
      'Separate accounts/subscriptions/projects per environment, guardrails at org level (SCPs / Azure Policy / Org Policies).',
      'Humans: SSO groups, read-only by default, JIT elevation (PIM / IAM Identity Center), MFA.',
      'Workloads: managed identities / IAM roles / service accounts - no static keys; scope to specific resources.',
      'Review: Access Analyzer / IAM Recommender / Entra access reviews to remove unused permissions.'
    ],
    identify: `aws accessanalyzer list-findings --analyzer-arn $A
gcloud recommender recommendations list --recommender=google.iam.policy.Recommender --project p --location global`,
    fix: `{ "Effect": "Allow", "Action": ["s3:GetObject"], "Resource": "arn:aws:s3:::reports-prod/exports/*" }`,
    prevent: 'Policy linting in CI, periodic access reviews.',
    followups: ['RBAC vs ABAC?', 'What is a permission boundary?']
  },

  /* ------------------------------------------------ DR / HA */
  {
    id: 'sc-dr-region', topic: 'Disaster Recovery', firms: ['PwC', 'Deloitte', 'KPMG', 'EY'], freq: true, level: 'senior',
    q: 'The primary cloud region goes down. Design a DR strategy for a critical application with RTO 1 hour and RPO 5 minutes.',
    steps: [
      'Clarify RTO/RPO, budget and data residency (e.g. EU-only).',
      'RTO 1h / RPO 5 min → <b>warm standby</b> (or pilot light with automation): infra pre-provisioned by IaC in DR region at small scale.',
      'Data: cross-region read replica / geo-replication (async, seconds lag) for DB; object storage cross-region replication; container images replicated.',
      'Traffic: DNS failover (Route 53 health checks / Traffic Manager / Front Door / Cloud DNS routing policies) with low TTL.',
      'Runbook: promote replica → scale DR compute → switch DNS → verify. Automate and <b>test with game days</b>.',
      'Failback plan once primary is healthy.'
    ],
    identify: `aws rds describe-db-instances --region eu-central-1 --query "DBInstances[].{id:DBInstanceIdentifier,lag:ReplicaLag}"
# measure replication lag vs RPO continuously`,
    fix: `aws rds promote-read-replica --db-instance-identifier orders-dr --region eu-central-1
aws autoscaling update-auto-scaling-group --auto-scaling-group-name app-dr --min-size 6 --desired-capacity 6 --region eu-central-1
# Route 53 failover record flips automatically when the primary health check fails`,
    prevent: 'Quarterly DR drills, IaC for both regions, alert on replication lag > RPO.',
    followups: ['Backup & restore vs pilot light vs warm standby vs active-active?', 'How do you avoid split-brain on failback?']
  },
  {
    id: 'sc-dr-delete', topic: 'Disaster Recovery', firms: ['Deloitte', 'EY'], freq: false, level: 'senior',
    q: 'Someone accidentally deleted a production database table / namespace. How do you recover and prevent it?',
    steps: [
      'Stop the bleeding: freeze deploys, identify the exact time of deletion from audit logs.',
      'DB: Point-in-time restore to a <b>new</b> instance just before deletion, extract the table, re-import (don\'t overwrite prod blindly).',
      'K8s: restore namespace from Velero backup; GitOps re-creates manifests but not data.',
      'Prevent: deletion protection, least privilege, soft delete, protected namespaces, backups tested.'
    ],
    identify: `aws rds describe-db-instance-automated-backups --db-instance-identifier orders-prod
velero backup get`,
    fix: `aws rds restore-db-instance-to-point-in-time --source-db-instance-identifier orders-prod \\
  --target-db-instance-identifier orders-restore --restore-time 2026-12-12T09:14:00Z
pg_dump -h orders-restore... -t public.invoices | psql -h orders-prod...
velero restore create --from-backup nightly-20261212 --include-namespaces billing`,
    prevent: 'deletion_protection = true, prevent_destroy, RBAC, backup immutability.',
    followups: ['RPO of your backup strategy?']
  },

  /* ------------------------------------------------ MESSAGING */
  {
    id: 'sc-msg-choose', topic: 'Messaging', firms: ['PwC', 'Deloitte', 'KPMG'], freq: true, level: 'senior',
    q: 'When would you use SQS vs SNS vs Kafka (or Service Bus vs Event Hubs, IBM MQ)? A client wants to decouple their order system.',
    steps: [
      '<b>Queue (SQS, Service Bus queue, IBM MQ, RabbitMQ)</b>: work distribution, each message processed by one consumer, DLQ, retries.',
      '<b>Pub/Sub fan-out (SNS, Pub/Sub, Service Bus topics, EventBridge)</b>: one event → many independent subscribers.',
      '<b>Stream (Kafka/MSK, Event Hubs, Kinesis)</b>: high throughput, ordered per partition, replay/retention, multiple consumer groups, event sourcing/analytics.',
      '<b>IBM MQ</b>: enterprise/mainframe integration, strict transactional (XA) exactly-once delivery - common in banks.',
      'Typical: SNS → multiple SQS queues (fan-out + buffering), or Kafka for event backbone; always idempotent consumers + DLQ.'
    ],
    identify: `# Requirements checklist: ordering? replay? throughput? fan-out? transactions? latency? managed vs self-hosted?`,
    fix: `aws sns subscribe --topic-arn arn:aws:sns:eu-west-1:123:orders --protocol sqs \\
  --notification-endpoint arn:aws:sqs:eu-west-1:123:billing-queue`,
    prevent: 'Schema registry, DLQs, consumer lag alerts.',
    followups: ['How do you guarantee ordering?', 'At-least-once vs exactly-once?', 'What is the outbox pattern?']
  },
  {
    id: 'sc-msg-lag', topic: 'Messaging', firms: ['Deloitte', 'PwC'], freq: false, level: 'senior',
    q: 'Kafka consumer lag keeps increasing and orders are delayed by an hour. What do you do?',
    steps: [
      'Check lag per partition: one hot partition (bad key) vs all partitions.',
      'Consumers: count ≤ partitions? frequent rebalances (processing > max.poll.interval.ms)? errors/retries?',
      'Downstream bottleneck (DB)? Scale consumers with KEDA, increase partitions, batch writes.',
      'Poison messages → DLT.'
    ],
    identify: `kafka-consumer-groups.sh --bootstrap-server $B --describe --group orders`,
    fix: `kafka-topics.sh --bootstrap-server $B --alter --topic orders --partitions 24
# consumer config
max.poll.records=200
max.poll.interval.ms=600000`,
    prevent: 'Lag alerts, autoscaling, capacity planning.',
    followups: ['Why can\'t you have more active consumers than partitions?']
  },

  /* ------------------------------------------------ GIT */
  {
    id: 'sc-git-strategy', topic: 'Git', firms: ['Deloitte', 'KPMG', 'EY', 'PwC'], freq: true, level: 'mid',
    q: 'A wrong commit was pushed to main and deployed. How do you undo it? Also explain your branching strategy.',
    steps: [
      'Shared branch → <code>git revert &lt;sha&gt;</code> (new commit, history preserved). Never force-push main.',
      'Local/unpushed → <code>git reset</code>.',
      'Branching: trunk-based with short-lived feature branches + PRs + feature flags (fast delivery); GitFlow for versioned releases with release/hotfix branches.',
      'Protect main: required reviews, status checks, signed commits.'
    ],
    identify: `git log --oneline -5`,
    fix: `git revert a1b2c3d && git push origin main
git cherry-pick <fix-sha>      # bring a hotfix into a release branch`,
    prevent: 'Branch protection, CI on PRs, CODEOWNERS.',
    followups: ['Merge vs rebase?', 'How do you resolve a merge conflict?']
  },

  /* ------------------------------------------------ INGRESS */
  {
    id: 'sc-ing-retire', topic: 'Ingress', firms: ['PwC', 'Deloitte'], freq: true, level: 'senior',
    q: 'ingress-nginx is retired. Your client runs 150 Ingress objects on it. What is your migration plan?',
    ctx: 'Kubernetes SIG Network retired the community ingress-nginx controller in March 2026 - no more releases or security patches.',
    steps: [
      '<b>Risk</b>: existing installs keep working but new CVEs stay unpatched - security/audit finding.',
      '<b>Inventory</b> all Ingresses and annotations (rewrite, auth, snippets, body size, affinity) - these are what break.',
      'Choose target: <b>Gateway API</b> with Envoy Gateway / Istio / Cilium / cloud-native (GKE Gateway, AWS Load Balancer Controller + Gateway API, Application Gateway for Containers); or a maintained Ingress controller (Traefik, HAProxy, F5 NGINX Ingress) as a stop-gap.',
      'Convert with <code>ingress2gateway</code>, then fix annotations it drops; replace snippets with filters/policies.',
      'Run new controller <b>side-by-side</b> with a new LB IP, test, shift DNS gradually (weighted), monitor, decommission old.'
    ],
    identify: `kubectl get ingress -A --no-headers | wc -l
kubectl get ingress -A -o json | jq -r '.items[].metadata.annotations|keys[]' | sort | uniq -c | sort -rn
kubectl get pods -A -l app.kubernetes.io/name=ingress-nginx -o jsonpath='{..image}'`,
    fix: `ingress2gateway print --providers=ingress-nginx --all-namespaces --emitter=envoy-gateway > gw.yaml
kubectl apply -f gw.yaml --dry-run=server`,
    prevent: 'Track EOL of platform components; avoid controller-specific snippets.',
    followups: ['Why is Gateway API better than Ingress?', 'What is a ReferenceGrant?']
  }
];
