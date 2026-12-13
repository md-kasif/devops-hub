/* DevOps Hub - Frequent production errors per topic: symptom → cause → identify → fix → prevent.
   Schema: { id, t, freq, err, cause(html), identify(code), fix(code), note(html), prevent(html) } */
window.ERRORS = {
  /* =========================================================== KUBERNETES */
  kubernetes: [
    {
      id: 'k-crashloop', t: 'Pod stuck in CrashLoopBackOff', freq: true,
      err: `NAME                     READY   STATUS             RESTARTS      AGE
orders-7d9f8c6b5-x2kfp   0/1     CrashLoopBackOff   6 (2m ago)    9m`,
      cause: 'The container starts and exits again and again. Kubelet restarts it with exponential back-off (10s, 20s, 40s … 5 min). Typical causes: app throws on startup (missing env var / secret / config), wrong command/entrypoint, can\'t reach DB, <b>liveness probe kills it</b> before it is ready, or OOMKilled.',
      identify: `kubectl get pod orders-7d9f8c6b5-x2kfp -o wide
kubectl describe pod orders-7d9f8c6b5-x2kfp      # Events + "Last State: Terminated, Reason, Exit Code"
kubectl logs orders-7d9f8c6b5-x2kfp --previous   # logs of the CRASHED container (key flag!)
kubectl get events --sort-by=.lastTimestamp -n shop

# Exit code tells you a lot:
#  1   = application error          137 = SIGKILL (OOMKilled or liveness kill)
#  127 = command not found          143 = SIGTERM (graceful stop)
#  126 = permission / not executable  0 = process finished (wrong for a long-running server!)`,
      fix: `# Example: logs show  "Error: DATABASE_URL is not defined"
# -> the Secret key name is wrong in the Deployment
env:
  - name: DATABASE_URL
    valueFrom:
      secretKeyRef:
        name: orders-db        # must exist in the SAME namespace
        key: url               # was "URL" -> keys are case-sensitive

# Example: liveness probe killing a slow-starting JVM -> add a startupProbe
startupProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  failureThreshold: 30       # 30 x 10s = up to 5 min to start
  periodSeconds: 10
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10

kubectl rollout restart deploy/orders -n shop
# Need to debug a container that dies instantly? Override the command:
kubectl debug orders-7d9f8c6b5-x2kfp -it --copy-to=dbg --container=orders -- sh`,
      note: 'Always read <code>--previous</code> logs and the exit code first. If the fix is not obvious and production is impacted, <b>roll back first</b> (<code>kubectl rollout undo deploy/orders</code>) then root-cause.',
      prevent: 'Startup probes for slow apps, config validation at boot (fail fast with a clear message), schema-validated Helm values, canary rollouts with automatic rollback, alert on <code>kube_pod_container_status_restarts_total</code> increase.'
    },
    {
      id: 'k-pending', t: 'Pod stuck in Pending', freq: true,
      err: `Warning  FailedScheduling  default-scheduler  0/6 nodes are available: 3 Insufficient cpu,
  2 node(s) had untolerated taint {dedicated: gpu}, 1 node(s) didn't match pod's node affinity/selector.`,
      cause: 'The scheduler cannot find a node satisfying the pod: not enough <b>requested</b> CPU/memory (requests, not actual usage), taints without tolerations, nodeSelector/affinity mismatch, PVC not bound or volume in another AZ, ResourceQuota exceeded, max pods per node / out of pod IPs (VPC CNI), or the autoscaler has hit its max nodes.',
      identify: `kubectl describe pod <pod> | sed -n '/Events/,$p'     # the scheduler tells you WHY
kubectl describe nodes | grep -A6 "Allocated resources"   # requested vs allocatable
kubectl get pvc -n shop                                  # PVC Pending? -> storage problem
kubectl describe quota -n shop                           # quota exhausted?
kubectl get nodes -L topology.kubernetes.io/zone,node.kubernetes.io/instance-type
kubectl -n kube-system logs deploy/cluster-autoscaler | grep -i "scale.up\\|max"   # or Karpenter logs`,
      fix: `# 1) Requests too large for any node -> right-size
resources:
  requests: { cpu: 500m, memory: 512Mi }    # was cpu: 4 on 2-vCPU nodes
  limits:   { memory: 512Mi }

# 2) Taint present -> add matching toleration (only if pod SHOULD run there)
tolerations:
  - { key: dedicated, operator: Equal, value: gpu, effect: NoSchedule }

# 3) PVC bound to a volume in AZ-a but only AZ-b has capacity -> use
#    volumeBindingMode: WaitForFirstConsumer in the StorageClass

# 4) Autoscaler at max -> raise node group max / Karpenter NodePool limits
eksctl scale nodegroup --cluster prod --name ng-general --nodes-max 20
# AKS: az aks nodepool update --enable-cluster-autoscaler --min-count 3 --max-count 20 ...
# GKE: gcloud container node-pools update general --enable-autoscaling --max-nodes 20 ...`,
      note: 'Interview tip: say "<b>describe the pod and read the FailedScheduling event</b>" first - it lists the exact reason per node.',
      prevent: 'Set requests from VPA recommendations, LimitRanges with defaults, capacity alerts on allocatable vs requested, StorageClasses with <code>WaitForFirstConsumer</code>, monitor pod-IP exhaustion (prefix delegation on EKS).'
    },
    {
      id: 'k-imagepull', t: 'ImagePullBackOff / ErrImagePull', freq: true,
      err: `Failed to pull image "123456789012.dkr.ecr.eu-west-1.amazonaws.com/orders:1.4.2":
rpc error: code = NotFound desc = failed to resolve reference ... not found
-- or --
pull access denied, repository does not exist or may require authorization
-- or --
toomanyrequests: You have reached your pull rate limit`,
      cause: 'Wrong image name/tag, tag was deleted/overwritten, node has no permission to the private registry, missing <code>imagePullSecrets</code>, Docker Hub rate limits, or the node cannot reach the registry (private subnet without NAT / VPC endpoint / Private Link).',
      identify: `kubectl describe pod <pod> | grep -A3 -i "failed to pull"
# Does the tag exist?
aws ecr describe-images --repository-name orders --image-ids imageTag=1.4.2
gcloud artifacts docker tags list europe-docker.pkg.dev/proj/repo/orders
az acr repository show-tags -n myacr --repository orders
# Can the node reach the registry? (from a debug pod on that node)
kubectl debug node/<node> -it --image=busybox -- nslookup 123456789012.dkr.ecr.eu-west-1.amazonaws.com`,
      fix: `# Auth fixes per cloud
# EKS: node IAM role needs AmazonEC2ContainerRegistryReadOnly (or ECR pull policy)
# AKS: attach ACR to the cluster's kubelet identity
az aks update -n prod-aks -g rg-prod --attach-acr myacr
# GKE: grant node SA roles/artifactregistry.reader on the repository

# External registry -> imagePullSecret
kubectl create secret docker-registry regcred -n shop \\
  --docker-server=registry.example.com --docker-username=bot --docker-password="$TOKEN"
spec:
  imagePullSecrets: [{ name: regcred }]

# Private subnets: add VPC endpoints (ecr.api, ecr.dkr, s3) or NAT`,
      note: 'Use <b>immutable tags</b> (or digests <code>@sha256:...</code>) so a tag can never "disappear" or change under you.',
      prevent: 'Immutable tags + digest pinning, pull-through cache / mirror for Docker Hub, registry access verified in cluster bootstrap, admission policy allowing only approved registries.'
    },
    {
      id: 'k-oom', t: 'OOMKilled (exit code 137)', freq: true,
      err: `Last State:  Terminated
  Reason:    OOMKilled
  Exit Code: 137`,
      cause: 'The container used more memory than its <b>limit</b>, so the kernel cgroup OOM killer terminated it. Common: JVM heap set larger than container limit, memory leak, loading big files into memory, limit simply too small. If the <i>node</i> runs out of memory, kubelet evicts BestEffort/Burstable pods first.',
      identify: `kubectl describe pod <pod> | grep -B2 -A4 "Last State"
kubectl top pod <pod> --containers                    # live usage (metrics-server)
# PromQL - memory vs limit over time:
container_memory_working_set_bytes{pod=~"orders.*"}
  / on(pod,container) kube_pod_container_resource_limits{resource="memory"}
kubectl get events -A --field-selector reason=Evicted   # node-pressure evictions`,
      fix: `resources:
  requests: { memory: 1Gi }
  limits:   { memory: 1Gi }         # requests = limits for memory -> predictable
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=75.0" # heap follows the container limit (JDK 10+)
# Leak suspected -> capture heap dump before restart, compare over time
kubectl exec <pod> -- jcmd 1 GC.heap_dump /tmp/heap.hprof && kubectl cp <pod>:/tmp/heap.hprof .`,
      note: 'Raising the limit is a mitigation; if usage grows steadily over hours it is a <b>leak</b> - fix the code.',
      prevent: 'Alert at 90% of memory limit, VPA recommendations, load tests with realistic payloads, set memory requests = limits for critical services (Guaranteed QoS).'
    },
    {
      id: 'k-svc', t: 'Service has no endpoints / 503 from Gateway or Ingress', freq: true,
      err: `$ kubectl get endpointslices -l kubernetes.io/service-name=orders
NAME           ADDRESSTYPE   PORTS     ENDPOINTS   AGE
orders-8k2xp   IPv4          <unset>   <none>      3h
# Gateway / Ingress returns: 503 Service Unavailable / "no healthy upstream"`,
      cause: 'Service <code>selector</code> labels don\'t match pod labels, pods are not Ready (readiness probe failing), wrong <code>targetPort</code>, or the pods are in another namespace. Gateway/Ingress points to a wrong service name/port.',
      identify: `kubectl get svc orders -o jsonpath='{.spec.selector}'; echo
kubectl get pods -l app=orders --show-labels            # do labels match?
kubectl get pods -l app=orders -o wide                  # READY 0/1 ?
kubectl describe pod <pod> | grep -A5 Readiness
# Test from inside the cluster, bypassing Ingress:
kubectl run tmp --rm -it --image=curlimages/curl -- curl -sv http://orders.shop.svc.cluster.local:80/health`,
      fix: `# Selector said app: order-svc but pods have app: orders
apiVersion: v1
kind: Service
metadata: { name: orders, namespace: shop }
spec:
  selector: { app: orders }       # must match pod template labels exactly
  ports:
    - port: 80
      targetPort: 8080            # the CONTAINER port (or its name: http)`,
      note: 'Work outside-in: DNS → Gateway/Ingress → Service → EndpointSlice → Pod → container port.',
      prevent: 'Helm charts generate selectors from one helper (no copy-paste), kubeconform/kube-linter in CI, synthetic checks per route.'
    },
    {
      id: 'k-netpol', t: 'Pods in another namespace cannot reach a Service (NetworkPolicy)', freq: true,
      err: `$ kubectl exec -n web deploy/frontend -- curl -m3 http://orders.shop.svc.cluster.local
curl: (28) Connection timed out after 3001 milliseconds
# but from inside namespace "shop" it works`,
      cause: 'A <b>default-deny NetworkPolicy</b> in the target namespace only allows same-namespace traffic, or egress from the source namespace is blocked (including DNS on UDP/TCP 53). Timeouts (not "connection refused") are typical for policy drops.',
      identify: `kubectl get networkpolicy -n shop -o yaml
kubectl get networkpolicy -n web -o yaml          # egress rules on the SOURCE side too
kubectl get ns web --show-labels                  # namespaceSelector uses NS labels
# Cilium: hubble observe --namespace shop --verdict DROPPED
# Calico: calicoctl get networkpolicy -o wide`,
      fix: `apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: allow-from-web, namespace: shop }
spec:
  podSelector: { matchLabels: { app: orders } }
  policyTypes: [Ingress]
  ingress:
    - from:
        - namespaceSelector:
            matchLabels: { kubernetes.io/metadata.name: web }   # auto label on every NS
          podSelector:
            matchLabels: { app: frontend }   # same list item = AND (NS and pod)
      ports: [{ protocol: TCP, port: 8080 }]`,
      note: 'Classic trap: <code>namespaceSelector</code> and <code>podSelector</code> as <b>two separate list items</b> means OR (much wider access); in the same item means AND.',
      prevent: 'Policies as code reviewed per team, network-policy tests in CI (e.g. Cyclonus/netassert), always allow DNS egress to kube-dns explicitly.'
    },
    {
      id: 'k-notready', t: 'Node NotReady / pods evicted', freq: true,
      err: `NAME                          STATUS     ROLES    AGE   VERSION
ip-10-0-3-41.ec2.internal     NotReady   <none>   12d   v1.33.4
Conditions: DiskPressure True  -- "kubelet has disk pressure"`,
      cause: 'Kubelet stopped reporting (crashed, node hung, network partition), node under Disk/Memory/PID pressure (container logs or images filled the disk), CNI plugin broken, or the cloud VM was terminated (spot reclaim). After ~5 min pods are evicted and rescheduled.',
      identify: `kubectl describe node ip-10-0-3-41.ec2.internal | sed -n '/Conditions/,/Addresses/p'
kubectl get pods -A -o wide --field-selector spec.nodeName=ip-10-0-3-41.ec2.internal
# On the node (SSM / IAP / az ssh):
systemctl status kubelet; journalctl -u kubelet --since "30 min ago" | tail -50
df -h /var/lib/containerd /var/log;  crictl images | wc -l`,
      fix: `# Drain safely and let the autoscaler replace it (immutable nodes)
kubectl cordon ip-10-0-3-41.ec2.internal
kubectl drain ip-10-0-3-41.ec2.internal --ignore-daemonsets --delete-emptydir-data --timeout=5m
# Disk pressure: clean unused images (kubelet GC normally does this)
crictl rmi --prune
# Managed node groups: just terminate the instance - ASG/MIG/VMSS replaces it`,
      note: 'Treat nodes as cattle: replace rather than repair, but capture logs first for the RCA.',
      prevent: 'Log rotation (containerLogMaxSize), bigger/ separate root volumes, node-problem-detector, PDBs + topology spread so one node loss never causes downtime, spot interruption handler.'
    },
    {
      id: 'k-pvc', t: 'PVC stuck Pending / Multi-Attach error', freq: false,
      err: `Warning  ProvisioningFailed  persistentvolumeclaim/data-db-0  storageclass.storage.k8s.io "gp3" not found
-- or --
Multi-Attach error for volume "pvc-1a2b" Volume is already exclusively attached to one node`,
      cause: 'StorageClass name wrong or CSI driver not installed, quota for disks reached, or a ReadWriteOnce block volume is still attached to the old node when the pod moves (common after a node crash). Zonal disks cannot attach to nodes in another zone.',
      identify: `kubectl describe pvc data-db-0
kubectl get storageclass
kubectl get volumeattachments | grep pvc-1a2b
kubectl -n kube-system get pods | grep -i csi`,
      fix: `# Install/enable CSI driver (EKS add-on example)
aws eks create-addon --cluster-name prod --addon-name aws-ebs-csi-driver \\
  --service-account-role-arn arn:aws:iam::123456789012:role/ebs-csi
# Stale attachment after node died: delete the old pod forcibly / the VolumeAttachment
kubectl delete pod db-0 --grace-period=0 --force
# Shared write needed by many pods? use RWX storage (EFS / Filestore / Azure Files)`,
      note: 'RWO disks are zonal - StatefulSets should spread replicas across zones each with its own PVC.',
      prevent: 'Default StorageClass with WaitForFirstConsumer, CSI drivers as managed add-ons in IaC, disk quota monitoring.'
    },
    {
      id: 'k-dns', t: 'Intermittent DNS timeouts inside the cluster', freq: false,
      err: `getaddrinfo EAI_AGAIN orders.shop.svc.cluster.local
dial tcp: lookup api.partner.com on 172.20.0.10:53: read udp ... i/o timeout`,
      cause: 'CoreDNS pods overloaded/too few replicas, <code>ndots:5</code> causing 4-5 extra lookups for every external name, conntrack races on UDP, NetworkPolicy blocking port 53, or upstream resolver limits (e.g. AWS VPC resolver 1024 pps per ENI).',
      identify: `kubectl -n kube-system get pods -l k8s-app=kube-dns -o wide
kubectl -n kube-system top pods -l k8s-app=kube-dns
kubectl run dnsutils --rm -it --image=registry.k8s.io/e2e-test-images/jessie-dnsutils:1.3 -- \\
  sh -c 'cat /etc/resolv.conf; time nslookup api.partner.com'
# CoreDNS metrics: coredns_dns_request_duration_seconds, coredns_forward_requests_total`,
      fix: `# Scale CoreDNS + run NodeLocal DNSCache (caches on every node, avoids conntrack races)
kubectl -n kube-system scale deploy coredns --replicas=4
# Reduce search-path amplification for apps calling external FQDNs
spec:
  dnsConfig:
    options: [{ name: ndots, value: "2" }]
# Or call external names with a trailing dot: api.partner.com.`,
      note: '"It\'s always DNS" - check it early when errors are intermittent and affect many services.',
      prevent: 'NodeLocal DNSCache, CoreDNS autoscaler (cluster-proportional), DNS latency SLO alert.'
    },
    {
      id: 'k-rbac', t: 'Forbidden: User/ServiceAccount cannot list resource', freq: false,
      err: `Error from server (Forbidden): pods is forbidden: User "system:serviceaccount:ci:deployer"
cannot list resource "pods" in API group "" in the namespace "shop"`,
      cause: 'No Role/ClusterRole binding grants that verb on that resource in that namespace. Often the binding is in the wrong namespace or points to the wrong service account name.',
      identify: `kubectl auth can-i list pods -n shop --as=system:serviceaccount:ci:deployer
kubectl auth can-i --list -n shop --as=system:serviceaccount:ci:deployer
kubectl get rolebinding,clusterrolebinding -A -o wide | grep deployer`,
      fix: `apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata: { name: deployer, namespace: shop }
rules:
  - apiGroups: ["", "apps"]
    resources: ["pods", "deployments", "services", "configmaps"]
    verbs: ["get", "list", "watch", "create", "update", "patch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata: { name: deployer, namespace: shop }
subjects: [{ kind: ServiceAccount, name: deployer, namespace: ci }]
roleRef: { kind: Role, name: deployer, apiGroup: rbac.authorization.k8s.io }`,
      note: 'Grant the minimum verbs in the minimum namespace - avoid binding <code>cluster-admin</code> to CI.',
      prevent: 'RBAC defined in Git, periodic access reviews (rbac-tool / kubectl-who-can), GitOps so CI never needs cluster write access.'
    },
    {
      id: 'k-rollout', t: 'Deployment rollout stuck (ProgressDeadlineExceeded)', freq: false,
      err: `$ kubectl rollout status deploy/orders
Waiting for deployment "orders" rollout to finish: 1 of 4 updated replicas are available...
error: deployment "orders" exceeded its progress deadline`,
      cause: 'New pods never become Ready (bad image, failing readiness, Pending for capacity) so the rolling update cannot proceed. Old pods keep serving because of <code>maxUnavailable</code>.',
      identify: `kubectl rollout history deploy/orders
kubectl get rs -l app=orders                 # new RS has 0 ready
kubectl describe deploy orders | grep -A5 Conditions
kubectl get pods -l app=orders --sort-by=.metadata.creationTimestamp`,
      fix: `kubectl rollout undo deploy/orders                 # back to previous ReplicaSet
kubectl rollout undo deploy/orders --to-revision=7
# GitOps users: revert the commit in Git instead (otherwise Argo CD re-applies the bad version)
git revert <sha> && git push`,
      note: 'With Argo CD / Flux, a manual <code>kubectl rollout undo</code> is overwritten by the next sync - <b>roll back in Git</b>.',
      prevent: 'Argo Rollouts / Flagger canary with analysis, sensible progressDeadlineSeconds, readiness probes that reflect real readiness.'
    }
  ],

  /* =========================================================== IaC / TERRAFORM */
  iac: [
    {
      id: 'tf-lock', t: 'Error acquiring the state lock (stale lock after a crashed apply)', freq: true,
      err: `│ Error: Error acquiring the state lock
│ Error message: operation error S3: PutObject, https response error StatusCode: 412, PreconditionFailed
│ Lock Info:
│   ID:        6f2c1d3e-8a4b-4c1e-9b7a-2d5e8f0a1b3c
│   Path:      tf-state-prod/network/terraform.tfstate
│   Operation: OperationTypeApply
│   Who:       runner@gitlab-runner-7f9c
│   Version:   1.13.4
│   Created:   2026-12-10 09:41:07 UTC
│ Terraform acquires a state lock to protect the state from being written
│ by multiple users at the same time.`,
      cause: 'Every plan/apply takes a lock so two runs can\'t write state at once. If a run is <b>killed mid-apply</b> (CI job cancelled/timeout, runner pod evicted, laptop closed, network cut) Terraform never gets to release the lock. The lock stays even though nobody is running → every later run fails. <br><b>It may also be a REAL lock</b> - someone/another pipeline is applying right now. Never unlock blindly.',
      identify: `# STEP 1 - read "Who", "Operation" and "Created" in the Lock Info above.
#   Created hours ago + Who = a CI runner whose job is finished/cancelled -> stale
#   Created 30 s ago -> someone is applying RIGHT NOW -> wait (use -lock-timeout)

# STEP 2 - prove nothing is running
#   - CI: check the pipeline/job list for running Terraform jobs on that state
#   - Terraform Cloud/HCP: workspace -> Runs (shows the active run)
#   - Ask in the team channel: "anyone applying network/prod?"

# STEP 3 - look at the lock object itself
# AWS S3 native locking (TF >= 1.10/1.11, use_lockfile = true):
aws s3api head-object --bucket tf-state-prod --key network/terraform.tfstate.tflock
aws s3 cp s3://tf-state-prod/network/terraform.tfstate.tflock - | jq .
# AWS legacy DynamoDB lock table (deprecated):
aws dynamodb scan --table-name tf-locks \\
  --filter-expression "attribute_exists(Info)" --query "Items[].{id:LockID.S,info:Info.S}"
# GCP (GCS backend creates <prefix>/default.tflock):
gsutil ls gs://tf-state-prod/network/ ; gsutil cat gs://tf-state-prod/network/default.tflock
# Azure (blob lease):
az storage blob show --account-name sttfstate --container-name tfstate \\
  --name network.tfstate --query "properties.lease"   # state: leased, status: locked`,
      fix: `# STEP 4 - release it (from the SAME root module dir, same backend config)
terraform force-unlock 6f2c1d3e-8a4b-4c1e-9b7a-2d5e8f0a1b3c
terraform force-unlock -force 6f2c1d3e-...      # non-interactive (CI cleanup job)

# If force-unlock itself fails, remove the lock manually:
aws s3 rm s3://tf-state-prod/network/terraform.tfstate.tflock                 # S3 native
aws dynamodb delete-item --table-name tf-locks \\
  --key '{"LockID":{"S":"tf-state-prod/network/terraform.tfstate"}}'          # DynamoDB
gsutil rm gs://tf-state-prod/network/default.tflock                            # GCS
az storage blob lease break --account-name sttfstate -c tfstate -b network.tfstate  # Azure

# STEP 5 - the apply was HALF-DONE: reconcile before doing anything else
terraform plan          # shows what exists vs what's in state
# resources created in the cloud but missing from state -> import them
terraform import aws_db_instance.orders orders-prod
# then a normal plan/apply to finish the remaining changes`,
      note: '<code>force-unlock</code> only deletes the lock record - it does not change infrastructure. The real risk is that the interrupted apply left state <b>out of sync</b>, so always run a plan right after and import/clean up partial resources. Terraform also writes <code>errored.tfstate</code> locally if it could not upload state - push it with <code>terraform state push errored.tfstate</code>.',
      prevent: '<ul><li>CI concurrency control: one job per state (GitLab <code>resource_group</code>, GitHub <code>concurrency:</code> with <code>cancel-in-progress: false</code>, Azure DevOps exclusive lock check).</li><li><code>-lock-timeout=10m</code> so concurrent runs wait instead of failing.</li><li>Never use <code>-lock=false</code>.</li><li>Don\'t cancel an apply mid-way; give jobs enough timeout.</li><li>Small states per component so a stuck lock blocks less.</li><li>Migrate S3 backends to <code>use_lockfile = true</code> (DynamoDB locking is deprecated).</li><li>Versioned state bucket so a corrupt state can be restored.</li></ul>'
    },
    {
      id: 'tf-drift', t: 'Drift: someone changed a resource manually in the console', freq: true,
      err: `$ terraform plan
  # aws_security_group.web will be updated in-place
  ~ resource "aws_security_group" "web" {
      ~ ingress = [
          - { cidr_blocks = ["0.0.0.0/0"], from_port = 22, to_port = 22, ... },   # added by hand!
        ]
    }
  # aws_db_instance.orders must be replaced
-/+ resource "aws_db_instance" "orders" {
      ~ storage_encrypted = true -> false # forces replacement`,
      cause: 'Someone hot-fixed production in the console/CLI (opened a port, resized an instance, changed a tag or setting). State + code now disagree with reality. The next apply will <b>revert</b> the manual change - or worse, <b>replace</b> a resource (downtime/data loss) if the changed attribute forces recreation.',
      identify: `# Detect drift without proposing config changes
terraform plan -refresh-only
# Scheduled drift detection in CI (exit 0 = clean, 1 = error, 2 = changes/drift)
terraform plan -detailed-exitcode -lock=false -input=false; echo "exit=$?"
# Who changed it? audit logs:
aws cloudtrail lookup-events --lookup-attributes AttributeKey=ResourceName,AttributeValue=sg-0abc123
gcloud logging read 'protoPayload.resourceName:"instances/web-1"' --limit 20
az monitor activity-log list --resource-id <id> --offset 7d`,
      fix: `# DECIDE: is the manual change wanted?

# A) NOT wanted (e.g. SSH open to world) -> re-apply code to revert it
terraform apply                         # puts reality back to the code

# B) WANTED (e.g. hotfix: instance type raised during an incident) -> codify it
#    1. update the .tf code to match reality
resource "aws_instance" "app" {
  instance_type = "m6i.xlarge"          # was m6i.large, changed by hand in the incident
}
#    2. accept the real values into state, then verify plan is clean
terraform apply -refresh-only           # updates state only, no infra change
terraform plan                          # must say "No changes"

# C) Plan wants to REPLACE a stateful resource -> STOP. Change code to match reality
#    or use lifecycle guards; never let it destroy a DB
resource "aws_db_instance" "orders" {
  lifecycle {
    prevent_destroy = true
    ignore_changes  = [tags["LastModifiedBy"]]   # attributes managed outside TF
  }
}

# D) A whole resource was created by hand -> adopt it (TF >= 1.5)
import {
  to = aws_s3_bucket.reports
  id = "acme-reports-prod"
}
terraform plan -generate-config-out=generated.tf`,
      note: 'Senior answer: <b>"First I check whether the drift is intentional. If not, I revert by applying; if yes, I codify it and run apply -refresh-only so state matches. I never apply a plan that replaces a stateful resource without understanding why."</b>',
      prevent: 'Read-only console for humans in prod (break-glass role only), SCP / Azure Policy / Org Policy deny manual changes, nightly drift-detection pipeline with alerts, Terraform Cloud/Spacelift drift detection, tag resources <code>managed-by=terraform</code>.'
    },
    {
      id: 'tf-partial', t: 'Apply failed half-way (partial apply)', freq: true,
      err: `aws_db_subnet_group.main: Creation complete after 2s
aws_db_instance.orders: Still creating... [10m0s elapsed]
╷
│ Error: creating EC2 Instance: InsufficientInstanceCapacity ...
│ Error: waiting for RDS DB Instance (orders-prod) create: timeout while waiting for state`,
      cause: 'Terraform is <b>not transactional</b> - there is no automatic rollback. Resources created before the error stay and are recorded in state; the failed one may exist in the cloud but not in state (timeout), or be "tainted".',
      identify: `terraform state list | grep orders          # what TF thinks exists
terraform plan                               # what still needs doing
aws rds describe-db-instances --db-instance-identifier orders-prod   # what really exists
ls errored.tfstate 2>/dev/null               # state that could not be uploaded`,
      fix: `# 1. If state upload failed, push the saved state first
terraform state push errored.tfstate
# 2. Resource exists in cloud but not in state -> import
terraform import aws_db_instance.orders orders-prod
# 3. Resource marked tainted/broken -> recreate it explicitly
terraform apply -replace=aws_instance.app
# 4. Fix the root cause (capacity/quota/permission) and re-run apply
#    (re-running is safe: TF converges to desired state - idempotent)
terraform apply`,
      note: 'Terraform is declarative: after fixing the cause, <b>re-running apply converges</b>; only orphans (created but not recorded) need import or manual cleanup.',
      prevent: 'Pre-check quotas, realistic <code>timeouts {}</code> blocks, small blast-radius states, apply in pipelines (not laptops), keep state bucket versioned.'
    },
    {
      id: 'tf-exists', t: 'Resource already exists (409 / EntityAlreadyExists)', freq: true,
      err: `Error: creating IAM Role (app-role): EntityAlreadyExists: Role with name app-role already exists.
Error: A resource with the ID "/subscriptions/.../resourceGroups/rg-app" already exists -
to be managed via Terraform this resource needs to be imported into the State.`,
      cause: 'The object was created manually, by another state/workspace, or by an earlier apply whose state was lost.',
      identify: `terraform state list | grep app-role       # not in this state
grep -r "app-role" ../*/                    # managed by another root module?
aws iam get-role --role-name app-role`,
      fix: `# Adopt it with an import block (reviewable in the PR, TF >= 1.5)
import {
  to = azurerm_resource_group.app
  id = "/subscriptions/0000-.../resourceGroups/rg-app"
}
terraform plan    # shows "1 to import", fix any attribute differences, then apply
# If another state already owns it -> do NOT import twice; reference it with a data source
data "aws_iam_role" "app" { name = "app-role" }`,
      note: 'One resource must be owned by exactly <b>one</b> state, otherwise two pipelines fight over it.',
      prevent: 'Naming conventions with env prefixes, no console creation in managed accounts, ownership map of which repo owns which resources.'
    },
    {
      id: 'tf-replace', t: 'Plan wants to destroy & recreate something important', freq: true,
      err: `  # module.db.aws_db_instance.this must be replaced
-/+ resource "aws_db_instance" "this" {
      ~ identifier = "orders-prod" -> "orders-production" # forces replacement
Plan: 1 to add, 0 to change, 1 to destroy.`,
      cause: 'Changing an immutable attribute (name, AZ, engine, encryption), renaming a resource address/module (TF sees "delete old, create new"), changing <code>count</code> index ordering, or provider upgrade changing defaults.',
      identify: `terraform plan -out=tfplan
terraform show -json tfplan | jq -r '.resource_changes[] | select(.change.actions|index("delete")) | .address'
# CI gate: fail the pipeline when a plan contains deletes for protected types`,
      fix: `# Renamed in code? tell TF it moved - no destroy
moved {
  from = aws_db_instance.this
  to   = module.db.aws_db_instance.this
}
# count -> for_each to stop index shifting
resource "aws_iam_user" "u" {
  for_each = toset(var.users)
  name     = each.value
}
# Protect stateful resources
lifecycle { prevent_destroy = true }`,
      note: 'Read every <code>-/+</code> in a plan; automated policy (OPA/Conftest/Sentinel) should block deletes of databases, buckets and KMS keys.',
      prevent: 'Plan review mandatory in PR, policy-as-code delete guards, <code>moved</code> blocks for refactors, pin provider versions and read upgrade guides.'
    },
    {
      id: 'tf-provider', t: 'Provider / version mismatch, lock file conflicts', freq: false,
      err: `Error: Inconsistent dependency lock file
  - provider registry.terraform.io/hashicorp/aws: locked version selection 5.70.0 doesn't match
    the updated version constraints "~> 6.0"
Error: state snapshot was created by Terraform v1.13.4, which is newer than current v1.9.8`,
      cause: 'Different engineers/runners use different Terraform or provider versions; constraints changed without updating <code>.terraform.lock.hcl</code>.',
      identify: `terraform version
cat .terraform.lock.hcl | grep -A2 'provider "registry.terraform.io/hashicorp/aws"'`,
      fix: `terraform {
  required_version = "~> 1.13"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
}
terraform init -upgrade                       # re-resolve and update the lock file
terraform providers lock -platform=linux_amd64 -platform=darwin_arm64 -platform=windows_amd64
git add .terraform.lock.hcl                   # COMMIT the lock file`,
      note: 'Pin the Terraform version in CI (tfenv / setup-terraform / container image) - everyone uses the same binary.',
      prevent: 'Commit the lock file, Renovate/Dependabot for provider bumps with plan in PR, one CI image for all runs.'
    },
    {
      id: 'tf-cycle', t: 'Cycle error / dependency problems', freq: false,
      err: `Error: Cycle: aws_security_group.app, aws_security_group.db`,
      cause: 'Two resources reference each other (e.g. two security groups with inline rules allowing each other).',
      identify: `terraform graph -draw-cycles | dot -Tsvg > graph.svg`,
      fix: `# Break the cycle: create the groups empty, then add rules as separate resources
resource "aws_security_group" "app" { name = "app"; vpc_id = var.vpc_id }
resource "aws_security_group" "db"  { name = "db";  vpc_id = var.vpc_id }
resource "aws_vpc_security_group_ingress_rule" "db_from_app" {
  security_group_id            = aws_security_group.db.id
  referenced_security_group_id = aws_security_group.app.id
  from_port = 5432
  to_port   = 5432
  ip_protocol = "tcp"
}`,
      note: 'Use standalone rule resources instead of inline blocks; use <code>depends_on</code> only for hidden dependencies.',
      prevent: 'Module design with clear inputs/outputs, avoid inline blocks that reference each other.'
    },
    {
      id: 'tf-secret', t: 'Secrets leaked into state or plan output', freq: false,
      err: `# terraform.tfstate (plain JSON)
"password": "SuperSecret123!",`,
      cause: 'Terraform stores all attribute values in state - including generated passwords and secrets passed as variables. <code>sensitive = true</code> only hides it from CLI output, not from state.',
      identify: `terraform state pull | jq '..|.password? // empty'
# CI logs: search for secrets printed by plan`,
      fix: `# Let the cloud generate/manage the secret - never pass it through TF
resource "aws_db_instance" "orders" {
  manage_master_user_password = true          # stored in Secrets Manager, rotated
}
# TF >= 1.11: ephemeral values/write-only args never stored in state
ephemeral "random_password" "db" { length = 24 }
# Protect the state itself: encrypted bucket + KMS, tight IAM, no local state`,
      note: 'Treat state as a secret: encrypted at rest, versioned, accessible only to the pipeline identity.',
      prevent: 'Secret scanning (gitleaks/trufflehog) in CI, ephemeral resources, managed secret generation, state access audit.'
    },
    {
      id: 'tf-auth', t: 'Pipeline cannot authenticate to the cloud', freq: false,
      err: `Error: No valid credential sources found
Error: building AzureRM Client: obtain subscription() from Azure CLI: ... Please run 'az login'
Error: google: could not find default credentials`,
      cause: 'Runner has no credentials, OIDC trust is misconfigured (wrong subject/audience), token expired, or static keys rotated.',
      identify: `aws sts get-caller-identity
az account show
gcloud auth list
# GitHub OIDC: check the "sub" claim, e.g. repo:acme/infra:ref:refs/heads/main`,
      fix: `# GitHub Actions -> AWS with OIDC (no static keys)
permissions: { id-token: write, contents: read }
- uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::123456789012:role/gh-terraform
    aws-region: eu-west-1
# Trust policy condition must match the repo/branch:
"StringLike": { "token.actions.githubusercontent.com:sub": "repo:acme/infra:ref:refs/heads/main" }`,
      note: 'Short-lived OIDC credentials beat long-lived access keys in every interview answer.',
      prevent: 'Workload identity federation for all pipelines, separate plan (read-only) and apply (write) roles.'
    }
  ],

  /* =========================================================== DOCKER */
  docker: [
    {
      id: 'd-big', t: 'Image is huge (1.5 GB) and builds are slow', freq: true,
      err: `REPOSITORY   TAG     SIZE
orders       1.4.2   1.52GB`,
      cause: 'Single-stage build ships the compiler, build tools, caches and source code; <code>COPY . .</code> before installing dependencies busts the layer cache on every code change; no <code>.dockerignore</code> (node_modules, .git sent as build context).',
      identify: `docker history orders:1.4.2 --no-trunc --format "{{.Size}}\\t{{.CreatedBy}}" | sort -h | tail
dive orders:1.4.2           # explore layers & wasted space
docker build --progress=plain .   # see which steps are CACHED`,
      fix: `# Multi-stage + cache-friendly ordering (see Docker page for full comparison)
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./          # deps layer cached until package files change
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM gcr.io/distroless/nodejs22-debian12
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER nonroot
CMD ["dist/server.js"]
# .dockerignore
.git
node_modules
*.md
.env`,
      note: 'Typical result: 1.5 GB → 150 MB, faster pulls, smaller attack surface, fewer CVEs.',
      prevent: 'Multi-stage templates per language, image size budget check in CI, BuildKit cache mounts / registry cache.'
    },
    {
      id: 'd-exit', t: 'Container exits immediately (Exited (0) / (1))', freq: true,
      err: `$ docker ps -a
CONTAINER ID  IMAGE       STATUS                     NAMES
3f1c2a9d      orders:1.4  Exited (0) 2 seconds ago   orders`,
      cause: 'Containers live as long as PID 1. Exit 0: the main process finished (e.g. started a daemon in background, or CMD runs a script that ends). Exit 1: app error. Exit 127: command not found (wrong path, missing binary in slim image, Windows CRLF line endings in the entrypoint script).',
      identify: `docker logs orders
docker inspect orders --format '{{.State.ExitCode}} {{.State.Error}}'
docker run -it --entrypoint sh orders:1.4    # explore the image interactively
file entrypoint.sh                           # "with CRLF line terminators" = Windows line endings`,
      fix: `# Run the server in the FOREGROUND as PID 1, exec form so signals arrive
CMD ["nginx", "-g", "daemon off;"]
# Entrypoint scripts must end with exec so the app replaces the shell
#!/bin/sh
set -e
envsubst < /tmpl/config > /app/config
exec "$@"
# Fix CRLF: add *.sh text eol=lf to .gitattributes, or RUN sed -i 's/\\r$//' entrypoint.sh`,
      note: 'Shell form <code>CMD npm start</code> runs under <code>/bin/sh -c</code>, which swallows SIGTERM → slow, ungraceful shutdowns (10s then SIGKILL).',
      prevent: 'Exec-form CMD/ENTRYPOINT, tini/dumb-init for zombie reaping, .gitattributes for line endings, container smoke test in CI.'
    },
    {
      id: 'd-perm', t: 'Permission denied when running as non-root', freq: true,
      err: `Error: EACCES: permission denied, open '/app/logs/app.log'
mkdir: cannot create directory '/data': Permission denied`,
      cause: 'Files were copied as root, then the image switches to <code>USER app</code>; or Kubernetes <code>runAsNonRoot</code> / OpenShift random UID can\'t write to the directory; or <code>readOnlyRootFilesystem: true</code>.',
      identify: `docker run --rm -it --entrypoint sh orders:1.4 -c 'id; ls -la /app'
kubectl exec <pod> -- id`,
      fix: `RUN addgroup -S app && adduser -S app -G app
COPY --chown=app:app . /app
RUN mkdir -p /app/logs && chown -R app:app /app/logs
USER app
# OpenShift (random UID, group 0): make dirs group-writable
RUN chgrp -R 0 /app && chmod -R g=u /app
# Kubernetes read-only root FS: mount writable emptyDir only where needed
volumeMounts: [{ name: tmp, mountPath: /tmp }]`,
      note: 'Log to stdout/stderr instead of files - the platform collects them.',
      prevent: 'Non-root base images (distroless :nonroot, chainguard), PSA "restricted" in dev clusters so issues show early.'
    },
    {
      id: 'd-cache', t: 'Every build reinstalls all dependencies (cache bust)', freq: false,
      err: `#7 [3/5] COPY . .
#8 [4/5] RUN npm ci       <- runs every time, 4 minutes`,
      cause: 'Layer cache is invalidated from the first changed instruction downward. Copying source before installing dependencies means any code change reinstalls everything. CI runners are ephemeral so there is no local cache.',
      identify: `docker build --progress=plain . 2>&1 | grep -E "CACHED|RUN"`,
      fix: `# syntax=docker/dockerfile:1.7
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci     # BuildKit cache mount
COPY . .
# CI: reuse cache from the registry
docker buildx build --cache-from type=registry,ref=$REG/orders:buildcache \\
  --cache-to type=registry,ref=$REG/orders:buildcache,mode=max -t $REG/orders:$SHA --push .`,
      note: 'Order instructions from least to most frequently changing.',
      prevent: 'Registry or GitHub Actions cache backends, shared Dockerfile templates.'
    },
    {
      id: 'd-disk', t: 'No space left on device (build agent / host)', freq: false,
      err: `failed to register layer: write /var/lib/docker/...: no space left on device`,
      cause: 'Old images, stopped containers, dangling build cache and volumes fill /var/lib/docker on long-lived build agents.',
      identify: `docker system df -v
df -h /var/lib/docker`,
      fix: `docker system prune -af --filter "until=72h"
docker builder prune -af --filter "until=72h"
docker volume prune -f      # careful: removes unused volumes (data!)`,
      note: 'Prefer ephemeral CI runners (fresh VM/pod per job) over long-lived agents.',
      prevent: 'Scheduled prune job, disk alerts at 80%, ephemeral runners.'
    },
    {
      id: 'd-net', t: 'Container cannot reach another container (localhost confusion)', freq: false,
      err: `Error: connect ECONNREFUSED 127.0.0.1:5432`,
      cause: 'Inside a container <code>localhost</code> means that container itself. Services on the same user-defined network must be addressed by service/container name. The default bridge network has no DNS.',
      identify: `docker network ls; docker network inspect app_default
docker exec api getent hosts db`,
      fix: `# docker compose - services resolve each other by name
services:
  api:
    environment:
      DATABASE_URL: postgres://app:pw@db:5432/app     # "db", not localhost
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:17
    healthcheck: { test: ["CMD", "pg_isready", "-U", "app"], interval: 5s }`,
      note: 'Same concept in Kubernetes: call the Service DNS name, never localhost (unless it is a sidecar in the same pod).',
      prevent: 'Config by environment variables, compose healthchecks.'
    },
    {
      id: 'd-cve', t: 'Pipeline blocked: critical CVEs in image scan', freq: true,
      err: `orders:1.4.2 (debian 12.6)
Total: 3 (CRITICAL: 3)
│ openssl │ CVE-2026-XXXX │ CRITICAL │ 3.0.13-1 │ 3.0.15-1 │`,
      cause: 'Outdated base image or OS packages; vulnerable application dependencies; using a fat base image with many unneeded packages.',
      identify: `trivy image --severity HIGH,CRITICAL --ignore-unfixed orders:1.4.2
grype orders:1.4.2
docker scout cves orders:1.4.2`,
      fix: `# Rebuild on a patched/minimal base and update packages
FROM eclipse-temurin:21-jre-alpine      # or distroless / chainguard
RUN apk upgrade --no-cache
# Accept a non-exploitable finding only with an expiry, documented in .trivyignore
# CVE-2026-XXXX  # not reachable: lib not loaded, review by 2027-01-31`,
      note: 'Fail the build on fixable CRITICAL/HIGH; track unfixable ones with exceptions that expire.',
      prevent: 'Automated base image rebuilds (Renovate), minimal images, registry re-scanning of deployed images.'
    }
  ],

  /* =========================================================== INGRESS / GATEWAY */
  ingress: [
    {
      id: 'g-502', t: '502 Bad Gateway / 504 Gateway Timeout behind the gateway', freq: true,
      err: `HTTP/1.1 502 Bad Gateway      upstream connect error or disconnect/reset before headers
HTTP/1.1 504 Gateway Timeout  upstream request timeout`,
      cause: '502: backend closed the connection or isn\'t listening on that port (pods restarting, wrong port, keep-alive timeout of app shorter than proxy\'s). 504: backend too slow for the route timeout.',
      identify: `kubectl get httproute orders -n shop -o yaml | yq '.status'      # Accepted/ResolvedRefs conditions
kubectl get endpointslices -l kubernetes.io/service-name=orders -n shop
kubectl logs -n envoy-gateway-system deploy/envoy-default-eg -c envoy | grep " 50[24] "
# Envoy response flags in access log: UF=upstream failure, UT=upstream timeout, NR=no route`,
      fix: `# Raise timeout on the route (Gateway API v1.2+)
rules:
  - matches: [{ path: { type: PathPrefix, value: /reports } }]
    timeouts: { request: 60s, backendRequest: 55s }
    backendRefs: [{ name: reports, port: 80 }]
# App keep-alive must be LONGER than the proxy idle timeout (e.g. Node.js)
server.keepAliveTimeout = 75000; server.headersTimeout = 76000;`,
      note: 'Check the route <b>status conditions</b> first - most Gateway API problems are visible there.',
      prevent: 'Readiness probes + preStop sleep for graceful draining, timeouts defined per route, alert on 5xx ratio per route.'
    },
    {
      id: 'g-route', t: 'HTTPRoute not attached ("NotAllowedByListeners" / 404)', freq: true,
      err: `status:
  parents:
  - conditions:
    - type: Accepted
      status: "False"
      reason: NotAllowedByListeners`,
      cause: 'The Gateway listener only allows routes from its own namespace (default <code>allowedRoutes.namespaces.from: Same</code>), hostname mismatch between route and listener, wrong <code>sectionName</code>, or backend in another namespace without a <code>ReferenceGrant</code>.',
      identify: `kubectl get gateway -A
kubectl describe httproute orders -n shop
kubectl get referencegrant -A`,
      fix: `# Gateway (owned by platform team) - allow routes from labelled namespaces
listeners:
  - name: https
    protocol: HTTPS
    port: 443
    hostname: "*.example.com"
    allowedRoutes:
      namespaces:
        from: Selector
        selector: { matchLabels: { gateway-access: "true" } }
# Route in another namespace referencing a Service cross-namespace needs:
apiVersion: gateway.networking.k8s.io/v1beta1
kind: ReferenceGrant
metadata: { name: allow-shop-routes, namespace: backend }
spec:
  from: [{ group: gateway.networking.k8s.io, kind: HTTPRoute, namespace: shop }]
  to:   [{ group: "", kind: Service }]`,
      note: 'This role separation (platform owns Gateway, app teams own Routes) is exactly why Gateway API replaced annotation-heavy Ingress.',
      prevent: 'Namespace labels managed by IaC, route conformance checks in CI.'
    },
    {
      id: 'g-tls', t: 'TLS certificate expired / wrong certificate served', freq: true,
      err: `curl: (60) SSL certificate problem: certificate has expired
NET::ERR_CERT_COMMON_NAME_INVALID`,
      cause: 'cert-manager failed to renew (ACME HTTP-01 challenge blocked, DNS-01 permissions), secret in wrong namespace, SNI hostname not matching any listener → default cert served.',
      identify: `echo | openssl s_client -connect shop.example.com:443 -servername shop.example.com 2>/dev/null \\
  | openssl x509 -noout -subject -issuer -dates
kubectl get certificate,certificaterequest,order,challenge -A
kubectl describe certificate shop-tls -n gateway`,
      fix: `apiVersion: cert-manager.io/v1
kind: Certificate
metadata: { name: shop-tls, namespace: gateway }   # same namespace as the Gateway
spec:
  secretName: shop-tls
  dnsNames: [shop.example.com]
  issuerRef: { name: letsencrypt-dns, kind: ClusterIssuer }
# Force renewal after fixing the issuer
cmctl renew shop-tls -n gateway`,
      note: 'DNS-01 challenges work for wildcard certs and private clusters.',
      prevent: 'Alert on certificate expiry < 21 days (blackbox exporter <code>probe_ssl_earliest_cert_expiry</code>), managed certificates where possible.'
    },
    {
      id: 'g-migrate', t: 'Behaviour changed after migrating from ingress-nginx annotations', freq: true,
      err: `# Worked before with ingress-nginx:
nginx.ingress.kubernetes.io/rewrite-target: /$2
nginx.ingress.kubernetes.io/proxy-body-size: "50m"
nginx.ingress.kubernetes.io/configuration-snippet: |
  more_set_headers "X-Frame-Options: DENY";
# After migration: 404s on rewritten paths, 413 Request Entity Too Large, missing headers`,
      cause: 'ingress-nginx annotations are controller-specific and do not exist in Gateway API. Conversion tools (ingress2gateway) warn about or <b>drop</b> unsupported ones (snippets, auth-url, affinity, body size). Regex rewrites need explicit filters.',
      identify: `# inventory every annotation in use before migrating
kubectl get ingress -A -o json | jq -r '.items[].metadata.annotations | keys[]' | sort | uniq -c | sort -rn
ingress2gateway print --providers=ingress-nginx --all-namespaces > gateway-resources.yaml`,
      fix: `rules:
  - matches: [{ path: { type: PathPrefix, value: /api } }]
    filters:
      - type: URLRewrite                         # replaces rewrite-target
        urlRewrite: { path: { type: ReplacePrefixMatch, replacePrefixMatch: / } }
      - type: ResponseHeaderModifier             # replaces snippet headers
        responseHeaderModifier:
          add: [{ name: X-Frame-Options, value: DENY }]
    backendRefs: [{ name: api, port: 80 }]
# body size / rate-limit / auth -> implementation policy CRDs
# (e.g. Envoy Gateway ClientTrafficPolicy / BackendTrafficPolicy / SecurityPolicy)`,
      note: 'Run old and new controllers <b>side by side</b>, compare responses, then shift DNS gradually.',
      prevent: 'Ban snippet annotations, keep a migration test suite of curl checks per route.'
    }
  ],

  /* =========================================================== MESSAGING */
  messaging: [
    {
      id: 'm-dup', t: 'Messages processed twice (duplicates)', freq: true,
      err: `Order 8812 charged twice - payment-service logs show the same messageId processed at 10:01:02 and 10:01:35`,
      cause: 'At-least-once delivery: processing took longer than the SQS visibility timeout / Pub/Sub ack deadline / Kafka <code>max.poll.interval.ms</code>, so the broker redelivered it; or consumer crashed after doing the work but before ack/commit.',
      identify: `# SQS: compare processing time to VisibilityTimeout
aws sqs get-queue-attributes --queue-url $Q --attribute-names VisibilityTimeout ApproximateNumberOfMessagesNotVisible
# Kafka: rebalances in consumer logs
grep -i "rebalanc\\|CommitFailedException" consumer.log
kafka-consumer-groups.sh --bootstrap-server $B --describe --group payments`,
      fix: `# 1) Idempotent consumer - dedupe on a business key (the real fix)
INSERT INTO processed_messages(message_id) VALUES (:id) ON CONFLICT DO NOTHING;
-- only if 1 row inserted -> process the payment (in the same DB transaction)

# 2) Visibility timeout > max processing time (SQS), or extend while working
aws sqs set-queue-attributes --queue-url $Q --attributes VisibilityTimeout=300
# 3) Kafka: commit offsets AFTER processing; producer enable.idempotence=true`,
      note: 'Exactly-once delivery end-to-end is a myth outside a single system; design for <b>idempotency</b>.',
      prevent: 'Idempotency keys in every message, outbox pattern on the producer, contract tests.'
    },
    {
      id: 'm-backlog', t: 'Queue backlog / consumer lag keeps growing', freq: true,
      err: `ApproximateAgeOfOldestMessage: 5400 s     |   kafka consumer-group LAG: 2,340,000`,
      cause: 'Producers outpace consumers: traffic spike, slow downstream (DB), too few consumers, Kafka partitions fewer than consumers (extra consumers idle), poison messages being retried forever.',
      identify: `kafka-consumer-groups.sh --bootstrap-server $B --describe --group orders  # LAG per partition
aws cloudwatch get-metric-statistics --namespace AWS/SQS --metric-name ApproximateAgeOfOldestMessage ...
# Azure Service Bus: active message count; Pub/Sub: oldest_unacked_message_age`,
      fix: `# Scale consumers on lag/queue depth with KEDA
apiVersion: keda.sh/v1alpha1
kind: ScaledObject
metadata: { name: orders-consumer }
spec:
  scaleTargetRef: { name: orders-consumer }
  maxReplicaCount: 24            # Kafka: <= number of partitions
  triggers:
    - type: kafka
      metadata: { bootstrapServers: kafka:9092, consumerGroup: orders, topic: orders, lagThreshold: "1000" }
# Kafka: more partitions = more parallelism (plan keys; ordering is per partition)
kafka-topics.sh --bootstrap-server $B --alter --topic orders --partitions 24`,
      note: 'Alert on <b>age of oldest message</b> / lag growth - depth alone is misleading.',
      prevent: 'Autoscaling on lag, DLQ for poison messages, capacity tests, back-pressure on producers.'
    },
    {
      id: 'm-poison', t: 'Poison message blocks the queue / infinite retries', freq: true,
      err: `JsonParseException: Unexpected character ('<' (code 60)) at offset 0  (x 4,212 retries)`,
      cause: 'A malformed or unprocessable message fails every time and is redelivered forever, wasting capacity and (for ordered queues/partitions) blocking everything behind it.',
      identify: `aws sqs get-queue-attributes --queue-url $Q --attribute-names RedrivePolicy
# messages with high ApproximateReceiveCount = poison candidates`,
      fix: `# SQS: send to DLQ after 5 receives
aws sqs set-queue-attributes --queue-url $Q --attributes '{
 "RedrivePolicy":"{\\"deadLetterTargetArn\\":\\"arn:aws:sqs:eu-west-1:123:orders-dlq\\",\\"maxReceiveCount\\":\\"5\\"}"}'
# After the fix, move messages back
aws sqs start-message-move-task --source-arn arn:aws:sqs:eu-west-1:123:orders-dlq
# Kafka: catch error -> publish to orders.DLT topic -> commit offset -> continue
# IBM MQ: BOTHRESH + BOQNAME on the queue (backout queue)`,
      note: 'Every queue needs a DLQ and an alarm on DLQ depth > 0.',
      prevent: 'Schema validation (Schema Registry), DLQ + alert, redrive tooling.'
    },
    {
      id: 'm-order', t: 'Events processed out of order', freq: false,
      err: `Account 42: "closed" processed before "deposit" -> deposit rejected`,
      cause: 'Standard queues and parallel consumers don\'t guarantee order; Kafka only orders within one partition; retries reorder messages.',
      identify: `# Check message keys / group IDs used by the producer`,
      fix: `# Kafka: same key -> same partition -> ordered
producer.send(new ProducerRecord<>("accounts", accountId, event));
# SQS FIFO: MessageGroupId per entity
aws sqs send-message --queue-url $FIFO --message-group-id account-42 --message-deduplication-id evt-991 --message-body ...
# Pub/Sub: enable message ordering + ordering_key ; Service Bus: sessions`,
      note: 'Order only per entity, not globally - global order kills throughput.',
      prevent: 'Version numbers in events so consumers can drop stale updates.'
    }
  ],

  /* =========================================================== MONITORING */
  monitoring: [
    {
      id: 'mon-target', t: 'Prometheus target DOWN / no data in Grafana', freq: true,
      err: `Get "http://10.0.4.21:8080/metrics": context deadline exceeded       state=DOWN
Grafana panel: "No data"`,
      cause: 'ServiceMonitor label selector doesn\'t match the Service, wrong port name, NetworkPolicy blocks Prometheus, app does not expose /metrics, or Grafana datasource/variable points elsewhere.',
      identify: `# Prometheus UI -> Status -> Targets (shows error per target)
kubectl get servicemonitor -n shop orders -o yaml
kubectl get prometheus -A -o jsonpath='{..serviceMonitorSelector}'   # must match SM labels!
kubectl run tmp --rm -it --image=curlimages/curl -- curl -s http://orders.shop:8080/metrics | head`,
      fix: `apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: orders
  namespace: shop
  labels: { release: kube-prometheus-stack }   # what the Prometheus CR selects
spec:
  selector: { matchLabels: { app: orders } }
  endpoints: [{ port: http-metrics, path: /metrics, interval: 30s }]   # port NAME from the Service`,
      note: 'The Helm chart default only picks ServiceMonitors with the <code>release</code> label - most common gotcha.',
      prevent: 'Alert on <code>up == 0</code>, include ServiceMonitor in the app Helm chart.'
    },
    {
      id: 'mon-card', t: 'Prometheus OOM / slow due to high cardinality', freq: true,
      err: `prometheus-0  OOMKilled   |  query: "query processing would load too many samples"`,
      cause: 'Labels with unbounded values (user_id, request path with IDs, pod names on short-lived jobs) create millions of time series.',
      identify: `# Top series by metric name
topk(10, count by (__name__)({__name__=~".+"}))
# Prometheus UI -> Status -> TSDB Status (highest cardinality labels)`,
      fix: `# Drop/relabel the offending label at scrape time
metricRelabelings:
  - action: labeldrop
    regex: user_id
  - sourceLabels: [path]
    regex: "/orders/[0-9]+"
    targetLabel: path
    replacement: "/orders/:id"`,
      note: 'Never put IDs in metric labels - put them in logs/traces.',
      prevent: 'Cardinality limits (sample_limit), review metrics in PRs, recording rules for heavy dashboards.'
    },
    {
      id: 'mon-fatigue', t: 'Alert fatigue: hundreds of alerts, real incident missed', freq: true,
      err: `#alerts channel: 412 messages today - "CPU > 80% on node-17" ...`,
      cause: 'Alerting on causes (CPU, memory) instead of symptoms (user impact), no grouping/inhibition, no ownership.',
      identify: `# Count alerts by name over 30 days, find ones never acted on
count_over_time(ALERTS{alertstate="firing"}[30d])`,
      fix: `# SLO burn-rate alert (multi-window) instead of CPU thresholds
- alert: CheckoutErrorBudgetBurn
  expr: |
    (sum(rate(http_requests_total{job="checkout",code=~"5.."}[1h])) / sum(rate(http_requests_total{job="checkout"}[1h]))) > (14.4 * 0.001)
    and
    (sum(rate(http_requests_total{job="checkout",code=~"5.."}[5m])) / sum(rate(http_requests_total{job="checkout"}[5m]))) > (14.4 * 0.001)
  for: 2m
  labels: { severity: page, team: payments }
  annotations: { runbook_url: "https://runbooks/checkout-errors" }
# Alertmanager: group_by [alertname, cluster], inhibit warnings when critical fires`,
      note: 'Every page must be actionable, urgent and have a runbook.',
      prevent: 'Monthly alert review, SLO-based alerting, routing by team label.'
    }
  ],

  /* =========================================================== CI/CD */
  cicd: [
    {
      id: 'ci-works-local', t: 'Works on my machine, fails in the pipeline', freq: true,
      err: `npm ERR! Cannot find module 'sharp'   |   java: invalid target release: 21`,
      cause: 'Different tool versions, OS/architecture (Mac arm64 vs Linux amd64), dependencies not locked, environment variables or secrets missing in CI.',
      identify: `# Print versions in the pipeline
node -v; java -version; terraform version; uname -m
# Reproduce locally in the same container image as CI
docker run --rm -it -v $PWD:/src -w /src node:22 bash`,
      fix: `# Run CI jobs inside a pinned image and use lock files
image: node:22.11-bookworm
script:
  - npm ci            # uses package-lock.json exactly (npm install may change it)
# Multi-arch images when developers use arm64
docker buildx build --platform linux/amd64,linux/arm64 -t $REG/app:$SHA --push .`,
      note: 'Containerised builds make CI reproducible.',
      prevent: 'Lock files committed, pinned toolchains (.tool-versions, devcontainers).'
    },
    {
      id: 'ci-secret', t: 'Secret leaked in a commit or pipeline log', freq: true,
      err: `GitGuardian: AWS Access Key detected in commit a1b2c3d (config/settings.py)`,
      cause: 'Hard-coded credential pushed to Git; or a script printed an environment variable in the log.',
      identify: `gitleaks detect --source . --log-opts="--all"
trufflehog git file://. --only-verified`,
      fix: `# 1) REVOKE/ROTATE the secret immediately - assume it is compromised
aws iam update-access-key --access-key-id AKIA... --status Inactive --user-name ci-bot
aws iam delete-access-key --access-key-id AKIA... --user-name ci-bot
# 2) Check audit logs for misuse (CloudTrail by access key id)
# 3) Remove from history (git filter-repo) - rotation is still mandatory
git filter-repo --path config/settings.py --invert-paths
# 4) Move to a secret manager + OIDC, add pre-commit secret scanning`,
      note: 'Rotation first, history rewrite second - deleting the commit does not un-leak it.',
      prevent: 'Pre-commit hooks + server-side push protection, OIDC federation instead of static keys, masked variables.'
    },
    {
      id: 'ci-flaky', t: 'Flaky tests randomly fail the pipeline', freq: false,
      err: `Expected 200, received 503 (passes on retry)`,
      cause: 'Tests depend on timing, shared state, order, or external services.',
      identify: `# Track failure rates per test in CI analytics; rerun the same commit N times`,
      fix: `# Quarantine flaky tests (separate non-blocking job) and fix them; use testcontainers
# for real dependencies instead of shared environments; wait for readiness, not sleep()`,
      note: 'Blanket auto-retry hides real bugs - quarantine with an owner and a deadline.',
      prevent: 'Hermetic tests, test isolation, flake dashboards.'
    }
  ],

  /* =========================================================== SECURITY */
  security: [
    {
      id: 's-public', t: 'Public storage bucket / data exposure found', freq: true,
      err: `Security Hub: S3.8 S3 general purpose buckets should block public access - FAILED (acme-exports)`,
      cause: 'Bucket ACL/policy allowed public read for a quick share; account-level Block Public Access disabled.',
      identify: `aws s3api get-public-access-block --bucket acme-exports
aws s3api get-bucket-policy-status --bucket acme-exports
gcloud storage buckets describe gs://acme-exports --format="value(iam_configuration)"
az storage account show -n stacme --query allowBlobPublicAccess`,
      fix: `aws s3control put-public-access-block --account-id 123456789012 --public-access-block-configuration \\
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
gcloud storage buckets update gs://acme-exports --public-access-prevention
az storage account update -n stacme --allow-blob-public-access false
# Share files with pre-signed / signed URLs that expire instead`,
      note: 'Then check access logs to know if data was actually downloaded - that decides breach notification.',
      prevent: 'Org-level guardrails (SCP, Org Policy constraints/storage.publicAccessPrevention, Azure Policy), CSPM alerts, IaC scanning (Checkov/tfsec).'
    },
    {
      id: 's-priv', t: 'Privileged container / running as root flagged', freq: true,
      err: `Error creating: pods "app-..." is forbidden: violates PodSecurity "restricted:latest":
allowPrivilegeEscalation != false, runAsNonRoot != true, seccompProfile ...`,
      cause: 'Namespace enforces Pod Security Standard "restricted" and the pod spec lacks a hardened securityContext.',
      identify: `kubectl get ns shop --show-labels | grep pod-security
kubectl label --dry-run=server --overwrite ns shop pod-security.kubernetes.io/enforce=restricted`,
      fix: `securityContext:            # pod level
  runAsNonRoot: true
  runAsUser: 10001
  seccompProfile: { type: RuntimeDefault }
containers:
  - name: app
    securityContext:
      allowPrivilegeEscalation: false
      readOnlyRootFilesystem: true
      capabilities: { drop: ["ALL"] }`,
      note: 'Put this in the shared Helm library chart so every team gets it by default.',
      prevent: 'PSA labels on all namespaces, Kyverno/Gatekeeper policies, image built to run non-root.'
    }
  ],

  /* =========================================================== DR */
  dr: [
    {
      id: 'dr-restore', t: 'Backups exist but restore fails / takes too long', freq: true,
      err: `Restore of orders-prod snapshot: 6h 40m  (RTO target: 1h)
pg_restore: error: could not execute query: ERROR: role "app_rw" does not exist`,
      cause: 'Restores were never tested: missing roles/secrets/KMS key access in the DR region, huge single snapshot, manual steps undocumented.',
      identify: `# Measure in a game day: time from "declare disaster" to "traffic served" vs RTO
# Check cross-region copy and KMS key availability
aws rds describe-db-snapshots --region eu-central-1 --snapshot-type manual`,
      fix: `# Automate restore as code and test monthly
aws rds restore-db-instance-to-point-in-time --region eu-central-1 \\
  --source-db-instance-automated-backups-arn arn:aws:rds:eu-west-1:123:auto-backup:ab-xyz \\
  --target-db-instance-identifier orders-dr --use-latest-restorable-time
# Velero for Kubernetes objects + volumes
velero restore create --from-backup daily-20261212 --include-namespaces shop`,
      note: '"A backup you have not restored is a hope, not a backup."',
      prevent: 'Scheduled restore tests, multi-region KMS keys, runbooks as code, warm standby for tight RTO.'
    },
    {
      id: 'dr-ransom', t: 'Backups deleted/encrypted by attacker (ransomware)', freq: false,
      err: `CloudTrail: DeleteBackupVault / DeleteDBSnapshot by compromised admin role`,
      cause: 'Backups in the same account with the same admin permissions as production.',
      identify: `# Audit who can delete backups; check for vault lock / immutability`,
      fix: `# Immutable, isolated backups
aws backup put-backup-vault-lock-configuration --backup-vault-name prod-vault \\
  --min-retention-days 35 --changeable-for-days 3      # compliance mode = nobody can delete
# Copy to a separate "backup" account / project / subscription with separate admins
# Azure: immutable vaults + soft delete ; GCP: Backup vaults with enforced retention`,
      note: 'Logically air-gapped, immutable copies are now a standard audit question.',
      prevent: 'Separate backup account, vault lock, MFA delete, alert on backup deletions.'
    }
  ]
};
