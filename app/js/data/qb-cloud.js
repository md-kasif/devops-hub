/* Cloud question bank: AWS, GCP, Azure, multi-cloud and system design. */
window.QB = window.QB || [];
window.QB.push(
  /* ============================ AWS ============================ */
  {
    id: 'aws-001',
    cat: 'aws',
    level: 'senior',
    cloud: 'aws',
    scenario: false,
    q: 'Walk me through how you would design a production VPC with public and private subnets across 3 AZs.',
    a: `<p><b>Goal:</b> nothing that does not need to be internet-reachable gets a public IP, every tier survives the loss of an AZ, and the CIDR plan leaves room for growth and peering.</p>
<h4>CIDR plan</h4>
<ul>
<li>Pick a non-overlapping block from the org IPAM pool (e.g. <code>10.20.0.0/16</code>). Overlap with on-prem or other VPCs blocks Transit Gateway/peering later, and it cannot be fixed without rebuilding.</li>
<li>Per AZ (a/b/c): public <code>/24</code> (ALB, NAT GW only), private-app <code>/20</code> (EKS nodes/pods eat IPs fast), private-data <code>/24</code> (RDS, ElastiCache), and optionally a small TGW-attachment <code>/28</code>.</li>
<li>Keep about 40% unallocated. You can add secondary CIDRs later, e.g. <code>100.64.0.0/16</code> for EKS custom networking.</li>
</ul>
<h4>Routing</h4>
<table><tr><th>Subnet</th><th>Default route</th><th>Notes</th></tr>
<tr><td>Public</td><td>0.0.0.0/0 to IGW</td><td>ALB, NAT GW, bastion (better: none, use SSM)</td></tr>
<tr><td>Private-app</td><td>0.0.0.0/0 to NAT GW <b>in the same AZ</b></td><td>One route table per AZ so an AZ failure doesn't kill egress in the others</td></tr>
<tr><td>Private-data</td><td>No internet route</td><td>Only VPC-local + endpoints</td></tr></table>
<h4>Supporting pieces</h4>
<ul>
<li><b>Gateway endpoints</b> for S3/DynamoDB (free, and they take load off the NAT). <b>Interface endpoints</b> for ECR, STS, Secrets Manager, CloudWatch Logs, SSM.</li>
<li>VPC Flow Logs to S3 (Parquet) for forensics; Route 53 Resolver query logging.</li>
<li>Security groups referencing each other (alb-sg to app-sg to db-sg) rather than CIDRs.</li>
<li>Built with Terraform modules; VPC sharing via AWS RAM from a central network account so app accounts just consume subnets.</li>
</ul>
<pre>aws ec2 create-route --route-table-id rtb-app-a \\
  --destination-cidr-block 0.0.0.0/0 --nat-gateway-id nat-0a1b...</pre>`,
    diagram: { title: 'Inbound and egress paths', flow: ['Internet', 'IGW', 'ALB (public)', ['App AZ-a', 'App AZ-b', 'App AZ-c'], 'RDS (data subnet)'] },
    tips: ['Mention one NAT GW per AZ and per-AZ route tables', 'Talk about IP exhaustion with EKS and IPAM', 'Prefer SSM Session Manager over bastions'],
    followups: ['How would you handle EKS pod IP exhaustion?', 'How do you share this VPC with 20 application accounts?'],
    tags: ['networking', 'vpc']
  },
  {
    id: 'aws-002',
    cat: 'aws',
    level: 'mid',
    cloud: 'aws',
    scenario: false,
    q: 'Security Group vs Network ACL: what is the difference and when would you use each?',
    a: `<table><tr><th></th><th>Security Group</th><th>NACL</th></tr>
<tr><td>Attached to</td><td>ENI (instance, ALB, RDS, Lambda in VPC)</td><td>Subnet</td></tr>
<tr><td>State</td><td><b>Stateful</b>: return traffic is allowed automatically</td><td><b>Stateless</b>: you must allow ephemeral ports 1024-65535 for return traffic</td></tr>
<tr><td>Rules</td><td>Allow only</td><td>Allow and Deny, evaluated in order by rule number, first match wins</td></tr>
<tr><td>Sources</td><td>CIDR, prefix list, <b>other SG</b></td><td>CIDR only</td></tr>
<tr><td>Default</td><td>Deny all in, allow all out</td><td>Default NACL allows all</td></tr>
<tr><td>Limits</td><td>60 rules per SG, 5 SGs per ENI (adjustable)</td><td>20 rules per direction (max 40)</td></tr></table>
<p><b>How I use them:</b> SGs are the primary control: micro-segmentation by referencing SG IDs (app-sg only accepts 8080 from alb-sg). NACLs are a coarse guardrail: block a known-bad CIDR fast during an incident, or enforce "the data subnet never talks to the public subnet" as a second layer that an app team can't change with an SG edit.</p>
<p><b>Classic gotcha:</b> someone adds an outbound NACL rule for 443 only, and responses to inbound connections on ephemeral ports get dropped. Symptom: TCP handshakes complete in one direction, then time out.</p>`,
    tips: ['Say "stateful vs stateless" and mention ephemeral ports', 'SG-to-SG referencing is the big operational win'],
    followups: ['How would you block a single malicious IP hitting your ALB? (NACL vs WAF)'],
    tags: ['networking', 'security']
  },
  {
    id: 'aws-003',
    cat: 'aws',
    level: 'expert',
    cloud: 'aws',
    scenario: false,
    q: 'Explain IAM policy evaluation logic, including SCPs, permission boundaries, resource policies and session policies.',
    a: `<p>Every request starts as an <b>implicit deny</b>. AWS then gathers every applicable policy type and evaluates them:</p>
<ol>
<li><b>Explicit Deny anywhere</b> (identity, resource, SCP, RCP, boundary, session) results in DENY. Nothing overrides it.</li>
<li><b>Organizations SCPs</b> (and Resource Control Policies) must allow the action for the principal's account. SCPs never grant; they set the maximum. They don't apply to the management account or to service-linked roles.</li>
<li><b>Resource-based policy</b> (S3 bucket policy, KMS key policy, SQS, Lambda): within the same account, an allow here can be enough even without an identity allow (if the principal is named as the IAM user/role ARN).</li>
<li><b>Permission boundary</b> on the user/role: the effective permissions are the <i>intersection</i> of the identity policy and the boundary.</li>
<li><b>Session policy</b> (passed on AssumeRole or federation): further intersects.</li>
<li><b>Identity-based policy</b> must allow it.</li>
</ol>
<h4>Cross-account</h4>
<p>Both sides must allow: the identity policy in account A <b>and</b> the resource policy (or the role trust policy) in account B. KMS is stricter: the key policy must allow it, either directly or by delegating to IAM in the key's account.</p>
<h4>Debugging tools</h4>
<pre>aws iam simulate-principal-policy \\
  --policy-source-arn arn:aws:iam::111122223333:role/ci-deployer \\
  --action-names s3:PutObject \\
  --resource-arns arn:aws:s3:::artifacts-prod/*
aws sts decode-authorization-message --encoded-message &lt;msg&gt;</pre>
<p>CloudTrail <code>errorCode=AccessDenied</code> events now include which policy type caused the deny ("with an explicit deny in a service control policy"), which saves hours.</p>
<h4>Real-world pattern</h4>
<p>Delegated admin: let app teams create roles, but require <code>iam:PermissionsBoundary</code> = <code>arn:...:policy/dev-boundary</code> in the condition on <code>iam:CreateRole</code>, so they cannot escalate beyond the boundary.</p>`,
    diagram: { title: 'Evaluation order', flow: ['Explicit deny?', 'SCP / RCP allow?', 'Resource policy', 'Permission boundary', 'Session policy', 'Identity allow?'] },
    tips: ['Explicit deny always wins; SCPs only filter, never grant', 'Mention cross-account needs both sides', 'Permission boundaries for safe delegation'],
    followups: ['Why does an admin in a member account still get AccessDenied?', 'How does aws:PrincipalOrgID help in bucket policies?'],
    tags: ['iam', 'security']
  },
  {
    id: 'aws-004',
    cat: 'aws',
    level: 'senior',
    cloud: 'aws',
    scenario: false,
    q: 'How does STS AssumeRole work and how would you set up cross-account access for a CI/CD pipeline?',
    a: `<p><b>AssumeRole</b> exchanges the caller's credentials for <b>temporary credentials</b> (AccessKeyId, SecretAccessKey, SessionToken), valid for 15 minutes up to the role's max session duration (1-12 h; role chaining caps at 1 h).</p>
<p>Two policies decide it:</p>
<ul>
<li><b>Trust policy</b> on the target role: <i>who</i> may assume it (principal, plus conditions such as <code>sts:ExternalId</code>, <code>aws:PrincipalOrgID</code>, OIDC <code>sub</code> claims).</li>
<li><b>Identity policy</b> on the caller: must allow <code>sts:AssumeRole</code> on that role ARN.</li>
</ul>
<h4>CI/CD pattern (no long-lived keys)</h4>
<ol>
<li>GitHub Actions/GitLab gets an OIDC token. A role in the <b>tooling account</b> trusts <code>token.actions.githubusercontent.com</code> with a condition on <code>sub = repo:org/app:environment:prod</code>.</li>
<li>That role can only <code>sts:AssumeRole</code> into <code>deployer</code> roles in the dev/stage/prod accounts.</li>
<li>Each deployer role trusts only the tooling role ARN and has a permission boundary.</li>
</ol>
<pre>{
  "Effect": "Allow",
  "Principal": {"Federated": "arn:aws:iam::111:oidc-provider/token.actions.githubusercontent.com"},
  "Action": "sts:AssumeRoleWithWebIdentity",
  "Condition": {
    "StringEquals": {"token.actions.githubusercontent.com:aud": "sts.amazonaws.com"},
    "StringLike":   {"token.actions.githubusercontent.com:sub": "repo:acme/payments:environment:prod"}
  }
}</pre>
<pre>aws sts assume-role --role-arn arn:aws:iam::222:role/deployer \\
  --role-session-name pipeline-4711 --duration-seconds 3600</pre>
<p><b>ExternalId</b> exists to stop the confused-deputy problem when a third-party SaaS assumes roles in many customer accounts. Use a unique session name (pipeline run ID) so CloudTrail shows exactly which run did what; <code>sts:SourceIdentity</code> persists across chained roles.</p>`,
    diagram: { title: 'Keyless CI deploy', flow: ['CI job OIDC token', 'STS WebIdentity', 'Tooling role', 'AssumeRole', 'Prod deployer role'] },
    tips: ['Trust policy vs permission policy distinction', 'OIDC federation instead of access keys', 'Scope the OIDC sub claim to repo + environment'],
    followups: ['What is the confused deputy problem?', 'How would you audit what a pipeline did in prod?'],
    tags: ['iam', 'cicd', 'security']
  },
  {
    id: 'aws-005',
    cat: 'aws',
    level: 'expert',
    cloud: 'aws',
    scenario: false,
    q: 'IRSA vs EKS Pod Identity: how do they work under the hood and which would you choose?',
    a: `<h4>IRSA (IAM Roles for Service Accounts)</h4>
<ul>
<li>Every EKS cluster has an OIDC issuer. You register it as an IAM OIDC provider in the account.</li>
<li>Annotate the ServiceAccount with <code>eks.amazonaws.com/role-arn</code>. A mutating webhook injects <code>AWS_ROLE_ARN</code>, <code>AWS_WEB_IDENTITY_TOKEN_FILE</code> and a projected SA token (audience <code>sts.amazonaws.com</code>).</li>
<li>The SDK calls <code>AssumeRoleWithWebIdentity</code>. The role trust policy pins <code>sub = system:serviceaccount:ns:sa</code>.</li>
<li>Pain points: one OIDC provider per cluster per account (limit 100), and trust policies must be edited for every new cluster, which makes blue/green cluster upgrades awkward. Cross-account needs an OIDC provider in each target account.</li>
</ul>
<h4>EKS Pod Identity (2023+)</h4>
<ul>
<li>Install the <code>eks-pod-identity-agent</code> add-on (DaemonSet on a link-local address, 169.254.170.23).</li>
<li>Create an <b>association</b> (cluster + namespace + SA to role) via the EKS API. The role trusts the service principal <code>pods.eks.amazonaws.com</code>, the same trust policy for every cluster.</li>
<li>SDK uses the container credentials provider and gets creds from the agent, which calls <code>eks-auth:AssumeRoleForPodIdentity</code>.</li>
<li>Session tags (<code>eks-cluster-name</code>, <code>kubernetes-namespace</code>) enable ABAC: one role for many tenants, scoped by tag.</li>
</ul>
<pre>aws eks create-pod-identity-association --cluster-name prod \\
  --namespace payments --service-account payments-api \\
  --role-arn arn:aws:iam::111:role/payments-api</pre>
<p><b>My choice:</b> Pod Identity for new EKS clusters (simpler trust, reusable roles, no OIDC provider sprawl, ABAC). Keep IRSA where you need it: Fargate pods (historically unsupported by Pod Identity), self-managed Kubernetes on EC2, or tooling that only speaks web-identity. Either way, block IMDS from pods (<code>httpPutResponseHopLimit=1</code>) so pods can't fall back to the node role.</p>`,
    tips: ['Explain the OIDC/webhook mechanics for IRSA', 'Highlight IMDS hop limit to avoid node-role fallback', 'ABAC via session tags is a strong senior point'],
    followups: ['A pod is getting the node role instead of its own role. Why?'],
    tags: ['eks', 'iam', 'kubernetes']
  },
  {
    id: 'aws-006',
    cat: 'aws',
    level: 'senior',
    cloud: 'aws',
    scenario: false,
    q: 'When do you use VPC endpoints (Gateway vs Interface) and PrivateLink? How is PrivateLink different from VPC peering?',
    a: `<table><tr><th></th><th>Gateway endpoint</th><th>Interface endpoint (PrivateLink)</th></tr>
<tr><td>Services</td><td>S3, DynamoDB only</td><td>Most AWS services, SaaS, your own NLB-fronted services</td></tr>
<tr><td>Mechanism</td><td>Prefix-list route in the route table</td><td>ENI with private IP in your subnet + private DNS</td></tr>
<tr><td>Cost</td><td>Free</td><td>About $0.01/h per AZ + $0.01/GB</td></tr>
<tr><td>From on-prem / peered VPC</td><td>No</td><td>Yes</td></tr></table>
<p><b>Why it matters:</b> (1) security: traffic never leaves the AWS network, and endpoint policies plus <code>aws:SourceVpce</code> conditions in bucket policies let you say "this bucket is only reachable from our VPCs"; (2) cost: NAT GW processing is $0.045/GB, so pulling 10 TB/month of ECR images through NAT costs about $450 vs pennies through endpoints.</p>
<h4>PrivateLink vs peering</h4>
<ul>
<li><b>Peering</b> connects whole networks. It's bidirectional, needs non-overlapping CIDRs, and isn't transitive.</li>
<li><b>PrivateLink</b> exposes <i>one service</i> (behind an NLB/GWLB) one way, consumer to provider. CIDRs can overlap and the consumer can't reach anything else. This is the right pattern for platform teams offering a service to hundreds of accounts, or for SaaS.</li>
</ul>
<pre>aws ec2 create-vpc-endpoint --vpc-id vpc-1 --vpc-endpoint-type Interface \\
  --service-name com.amazonaws.eu-west-1.ecr.dkr \\
  --subnet-ids subnet-a subnet-b subnet-c --security-group-ids sg-endpoints \\
  --private-dns-enabled</pre>
<p>At scale, centralise interface endpoints in a shared-services VPC behind Transit Gateway with Route 53 private hosted zones shared to spokes. That saves endpoint-hours across 50 VPCs, at the cost of TGW data charges.</p>`,
    tips: ['Mention NAT data processing cost savings', 'PrivateLink works with overlapping CIDRs'],
    tags: ['networking', 'security', 'cost']
  },
  {
    id: 'aws-007',
    cat: 'aws',
    level: 'expert',
    cloud: 'aws',
    scenario: true,
    q: 'You have 60 VPCs across 25 accounts plus on-prem over Direct Connect. Peering has become unmanageable. Design the network with Transit Gateway.',
    a: `<h4>Requirements</h4>
<ul><li>Any-to-any where allowed, isolation between prod and non-prod, centralised egress and inspection, on-prem reachability, multi-region.</li></ul>
<h4>Architecture</h4>
<ul>
<li><b>Network account</b> owns one TGW per region, shared via AWS RAM to the Organization.</li>
<li><b>TGW route tables as segments:</b> <code>prod</code>, <code>nonprod</code>, <code>shared-services</code>, <code>egress/inspection</code>, <code>on-prem</code>. Attachments associate with one table and propagate into the tables that may reach them. Prod and non-prod don't propagate into each other, so they're isolated.</li>
<li><b>Centralised egress:</b> spoke default route goes to TGW, then to the egress VPC (NAT GWs) through <b>AWS Network Firewall</b> or a GWLB + third-party appliances. Enable <b>appliance mode</b> on the inspection attachment to keep flows symmetric across AZs.</li>
<li><b>Hybrid:</b> Direct Connect Gateway to a Transit VIF to TGW, 2 x DX connections in different locations plus Site-to-Site VPN as backup (BGP, prefer DX via AS-path/local-pref).</li>
<li><b>Multi-region:</b> TGW inter-region peering (static routes), or AWS Cloud WAN if you want policy-driven global segments.</li>
<li><b>DNS:</b> Route 53 Resolver inbound/outbound endpoints in shared services; forwarding rules shared via RAM.</li>
</ul>
<h4>Numbers and trade-offs</h4>
<ul>
<li>TGW costs about $0.05/h per attachment + <b>$0.02/GB processed</b>. Heavy east-west flows (e.g. a data-lake VPC pulling TBs) may justify a direct peering on the side; peering within an AZ is free.</li>
<li>Bandwidth up to 100 Gbps per VPC attachment; MTU 8500 (1500 over VPN).</li>
<li>IPAM is mandatory first: overlapping CIDRs must be re-IP'd or fronted with PrivateLink/private NAT.</li>
</ul>
<pre>aws ec2 create-transit-gateway --description core-euw1 \\
  --options DefaultRouteTableAssociation=disable,DefaultRouteTablePropagation=disable,AutoAcceptSharedAttachments=enable</pre>
<p>Turn the default association/propagation <b>off</b>. Otherwise every new attachment can reach everything, which breaks segmentation.</p>`,
    diagram: { title: 'Hub and spoke via TGW', flow: ['Spoke VPCs', 'Transit Gateway', 'Inspection VPC', 'Egress NAT', 'Internet'] },
    tips: ['Use TGW route tables for segmentation and disable default propagation', 'Appliance mode for stateful inspection', 'Know the $0.02/GB processing charge'],
    followups: ['When would you pick Cloud WAN over TGW?', 'How do you handle overlapping CIDRs from an acquisition?'],
    tags: ['networking', 'hybrid', 'architecture']
  },
  {
    id: 'aws-008',
    cat: 'aws',
    level: 'mid',
    cloud: 'aws',
    scenario: false,
    q: 'ECS vs EKS vs Fargate: how do you decide?',
    a: `<p>Fargate is a <b>compute mode</b>, not an orchestrator. It runs under ECS or EKS. So there are really two decisions: which orchestrator, and EC2 or Fargate capacity.</p>
<table><tr><th></th><th>ECS</th><th>EKS</th></tr>
<tr><td>Control plane cost</td><td>Free</td><td>$0.10/h per cluster (about $73/mo), more on extended support</td></tr>
<tr><td>Learning curve / ops</td><td>Low, AWS-native</td><td>High: upgrades every ~14 months, add-ons, CNI, Karpenter</td></tr>
<tr><td>Ecosystem</td><td>AWS-only</td><td>Helm, Operators, Argo CD, service meshes, portable skills</td></tr>
<tr><td>Multi-cloud / hybrid</td><td>No (ECS Anywhere limited)</td><td>Yes: same API on GKE/AKS/on-prem</td></tr></table>
<table><tr><th></th><th>EC2 launch type</th><th>Fargate</th></tr>
<tr><td>Ops</td><td>Patch AMIs, scale nodes</td><td>None: per-task microVM isolation</td></tr>
<tr><td>Cost</td><td>Cheapest at high utilisation, plus Spot/RIs</td><td>About 20-40% premium per vCPU, but no idle nodes</td></tr>
<tr><td>Limits</td><td>GPUs, DaemonSets, privileged, custom kernels</td><td>No DaemonSets/GPU/privileged, max 16 vCPU/120 GB</td></tr></table>
<p><b>Heuristic:</b> small team, AWS-only, simple web services: ECS on Fargate. Org with a platform team, 50+ services, need for operators/GitOps/portability: EKS with Karpenter on EC2 (Spot + Graviton), and Fargate for spiky or untrusted workloads. Spiky event-driven work under 15 minutes: Lambda.</p>`,
    tips: ['Point out Fargate is a capacity type for both', 'Talk about operational cost of EKS upgrades, not just $ cost'],
    tags: ['containers', 'eks', 'ecs']
  },
  {
    id: 'aws-009',
    cat: 'aws',
    level: 'expert',
    cloud: 'aws',
    scenario: false,
    q: 'Describe EKS architecture end to end and how you run it in production (networking, scaling, upgrades).',
    a: `<h4>Control plane</h4>
<p>AWS-managed: API servers and etcd across 3 AZs in an AWS-owned VPC, reached through cross-account ENIs in your subnets. The endpoint can be public, private, or both. For prod, use private + public restricted to CI CIDRs, or private only behind a VPN.</p>
<h4>Data plane</h4>
<ul>
<li><b>Managed node groups</b> (ASG-backed), <b>Karpenter</b> (provisions right-sized EC2 directly from pending pods, consolidates, handles Spot interruptions), <b>Fargate profiles</b>, or <b>EKS Auto Mode</b> (AWS manages Karpenter, CNI, LB controller and node AMIs).</li>
<li><b>VPC CNI:</b> pods get real VPC IPs. Watch IP exhaustion: enable <b>prefix delegation</b> (/28 per ENI slot, so an m5.large goes from 29 to 110 pods), custom networking on a 100.64/10 secondary CIDR, or IPv6.</li>
<li>Security Groups for Pods for pods that need RDS access by SG.</li>
</ul>
<h4>Access and identity</h4>
<p>EKS <b>access entries</b> (replacing the aws-auth ConfigMap), Pod Identity/IRSA for workloads, and the AWS Load Balancer Controller (ALB Ingress, NLB IP mode).</p>
<h4>Upgrades</h4>
<ul>
<li>Minor version every ~4 months; standard support 14 months, then extended support at 6x control-plane price.</li>
<li>Process: check deprecated APIs (<code>kubent</code>, <code>pluto</code>, EKS upgrade insights), upgrade control plane (one minor at a time), then add-ons (CNI, CoreDNS, kube-proxy), then nodes (Karpenter drift replaces nodes automatically; PDBs protect availability).</li>
<li>For high-risk upgrades: blue/green clusters behind Route 53 weighted records, Argo CD syncing both.</li>
</ul>
<pre>aws eks update-cluster-version --name prod --kubernetes-version 1.31
aws eks describe-insights --cluster-name prod   # deprecated API usage
kubectl get nodeclaims   # Karpenter</pre>`,
    diagram: { title: 'EKS request path', flow: ['ALB', 'AWS LB Controller', 'Pod (VPC CNI IP)', 'Pod Identity', 'AWS APIs'] },
    tips: ['Mention prefix delegation and IP planning', 'Karpenter or Auto Mode for node management', 'Have a concrete upgrade runbook'],
    followups: ['How do you upgrade with zero downtime?', 'Pods stuck Pending with "insufficient pods". Fix?'],
    tags: ['eks', 'kubernetes']
  },
  {
    id: 'aws-010',
    cat: 'aws',
    level: 'senior',
    cloud: 'aws',
    scenario: true,
    q: 'Users report intermittent 502/504s from an ALB in front of an EC2 Auto Scaling Group. How do you troubleshoot?',
    a: `<h4>1. Classify the error source</h4>
<ul>
<li>CloudWatch: <code>HTTPCode_ELB_5XX_Count</code> (generated by the ALB) vs <code>HTTPCode_Target_5XX_Count</code> (from your app). Check <code>TargetResponseTime</code>, <code>UnHealthyHostCount</code>, <code>RejectedConnectionCount</code>.</li>
<li>ALB access logs in S3 / Athena: <code>elb_status_code</code>, <code>target_status_code</code>, <code>target_processing_time</code> = -1 means the connection to the target failed.</li>
</ul>
<h4>2. Common causes</h4>
<table><tr><th>Symptom</th><th>Likely cause</th><th>Fix</th></tr>
<tr><td>502 sporadically, target_status_code "-"</td><td>App keep-alive timeout shorter than ALB idle timeout (60 s), so the target closes the connection the ALB reuses</td><td>Set app keep-alive above ALB idle timeout (e.g. nginx <code>keepalive_timeout 75s</code>, Node <code>server.keepAliveTimeout=65000</code>)</td></tr>
<tr><td>502/504 during scale-in or deploy</td><td>Instances terminated with in-flight requests</td><td>Deregistration delay (30-300 s), ASG lifecycle hook, graceful SIGTERM handling</td></tr>
<tr><td>5xx right after scale-out</td><td>Health check passes before the app is warm, or grace period too short</td><td>Real <code>/healthz</code> that checks dependencies lightly, health-check grace period, warm pools</td></tr>
<tr><td>504</td><td>Target slower than idle timeout, or SG/NACL drops</td><td>Profile slow queries, check DB connections, verify SG allows the ALB SG on the target port</td></tr>
<tr><td>Spikes at traffic bursts</td><td>CPU saturation, scaling too slow</td><td>Target tracking on <code>ALBRequestCountPerTarget</code>, predictive scaling, warm pools</td></tr></table>
<h4>3. Commands</h4>
<pre>aws elbv2 describe-target-health --target-group-arn $TG
aws autoscaling describe-scaling-activities --auto-scaling-group-name web-asg --max-items 20</pre>
<pre>-- Athena on ALB logs
SELECT elb_status_code, target_status_code, count(*)
FROM alb_logs WHERE time &gt; '2026-12-01T10:00' GROUP BY 1,2 ORDER BY 3 DESC;</pre>
<p>Correlate the timestamps with deployments and scaling activities. Most intermittent 502s come down to keep-alive or deregistration.</p>`,
    diagram: { title: 'Where 5xx can originate', flow: ['Client', 'ALB', 'Target Group', ['EC2 AZ-a', 'EC2 AZ-b'], 'Database'] },
    tips: ['Separate ELB_5XX from Target_5XX first', 'Know the keep-alive vs idle timeout issue', 'Mention deregistration delay and lifecycle hooks'],
    followups: ['How would you make deployments zero-downtime on this ASG?'],
    tags: ['troubleshooting', 'ec2', 'load-balancing']
  },
  {
    id: 'aws-011',
    cat: 'aws',
    level: 'senior',
    cloud: 'aws',
    scenario: false,
    q: 'Explain Lambda cold starts and concurrency. How do you control both?',
    a: `<h4>Cold start</h4>
<p>A new execution environment (Firecracker microVM) must download code, start the runtime and run your init code outside the handler. Typical cost: 100-300 ms for Node/Python, 1-3 s+ for Java/.NET with big frameworks, plus VPC ENI setup (largely solved since Hyperplane ENIs in 2019).</p>
<p><b>Mitigations:</b></p>
<ul>
<li>Smaller packages, lazy imports, initialise SDK clients outside the handler so they're reused.</li>
<li><b>SnapStart</b> (Java, Python, .NET): snapshots the initialised environment. Watch out for uniqueness (random seeds, connections) after restore.</li>
<li><b>Provisioned concurrency</b>: pre-warmed environments, billed per hour. Combine with Application Auto Scaling on a schedule or utilisation.</li>
<li>arm64 (Graviton): about 20% cheaper and often faster init. More memory also gives proportionally more CPU.</li>
</ul>
<h4>Concurrency</h4>
<ul>
<li>Concurrency is roughly requests/sec x average duration (s). 500 rps x 0.2 s = 100 concurrent.</li>
<li>Account regional limit defaults to 1,000 (raisable). Scaling rate: each function can add 1,000 concurrent environments every 10 seconds.</li>
<li><b>Reserved concurrency</b> guarantees capacity and also <i>caps</i> a function. Use it to protect a downstream RDS from 1,000 parallel connections, or set it to 0 as a kill switch.</li>
<li>Excess sync invocations get throttled (429). Async/SQS sources retry with back-off. For SQS event source mappings, use <b>maximum concurrency</b> on the ESM rather than reserved concurrency to avoid message churn.</li>
</ul>
<pre>aws lambda put-function-concurrency --function-name orders --reserved-concurrent-executions 50
aws lambda put-provisioned-concurrency-config --function-name orders \\
  --qualifier live --provisioned-concurrent-executions 20</pre>
<p>For RDS behind Lambda, put <b>RDS Proxy</b> in between for connection pooling.</p>`,
    diagram: { title: 'Lambda invoke path', flow: ['Event source', 'Concurrency check', ['Warm env', 'Cold start init'], 'Handler', 'RDS Proxy'] },
    tips: ['Give the concurrency formula', 'Reserved = cap and guarantee; provisioned = warm', 'RDS Proxy for connection storms'],
    followups: ['Why is the SQS max-concurrency setting better than reserved concurrency?'],
    tags: ['serverless', 'lambda']
  },
  {
    id: 'aws-012',
    cat: 'aws',
    level: 'mid',
    cloud: 'aws',
    scenario: false,
    q: 'S3: what is its consistency model, which storage classes would you use and how do you secure a bucket?',
    a: `<h4>Consistency</h4>
<p>Since December 2020, S3 gives <b>strong read-after-write consistency</b> for all PUTs, DELETEs and LISTs at no extra cost. Concurrent writers to the same key: last writer wins. Use conditional writes (<code>If-None-Match</code>, <code>If-Match</code>) or object lock for coordination.</p>
<h4>Storage classes</h4>
<table><tr><th>Class</th><th>Use</th><th>Notes</th></tr>
<tr><td>Standard</td><td>Hot data</td><td>11 nines durability, 3+ AZs</td></tr>
<tr><td>Intelligent-Tiering</td><td>Unknown or changing access</td><td>Auto-tiers, small monitoring fee, no retrieval fees. A good default for data lakes</td></tr>
<tr><td>Standard-IA / One Zone-IA</td><td>Accessed monthly</td><td>30-day minimum, retrieval fee; One Zone loses data if the AZ is lost</td></tr>
<tr><td>Glacier Instant / Flexible / Deep Archive</td><td>Archive</td><td>ms / minutes-hours / 12 h retrieval; 90/90/180-day minimums</td></tr>
<tr><td>Express One Zone</td><td>Low-latency ML/analytics</td><td>Single-digit ms, directory buckets</td></tr></table>
<p>Use lifecycle rules to transition and expire objects, and expire non-current versions and incomplete multipart uploads (a hidden cost).</p>
<h4>Security checklist</h4>
<ul>
<li>Block Public Access at the <b>account</b> level; Object Ownership = bucket owner enforced (ACLs disabled).</li>
<li>Default encryption SSE-KMS with a bucket key (cuts KMS request costs about 99%).</li>
<li>Bucket policy: deny <code>aws:SecureTransport=false</code>, restrict by <code>aws:SourceVpce</code> or <code>aws:PrincipalOrgID</code>.</li>
<li>Versioning + MFA delete or Object Lock (compliance mode) for ransomware protection; replication for DR.</li>
<li>Access logging / CloudTrail data events, Macie for PII, IAM Access Analyzer for external access.</li>
</ul>`,
    tips: ['Know S3 is strongly consistent now', 'Account-level Block Public Access', 'Lifecycle for multipart uploads and old versions'],
    tags: ['storage', 's3', 'security']
  },
  {
    id: 'aws-013',
    cat: 'aws',
    level: 'senior',
    cloud: 'aws',
    scenario: false,
    q: 'RDS Multi-AZ vs read replicas vs Aurora: explain the differences and failover behaviour.',
    a: `<table><tr><th></th><th>RDS Multi-AZ (instance)</th><th>Multi-AZ DB cluster</th><th>Read replica</th><th>Aurora</th></tr>
<tr><td>Purpose</td><td>HA</td><td>HA + readable standbys</td><td>Read scaling, cross-region DR</td><td>HA + scale</td></tr>
<tr><td>Replication</td><td>Synchronous block-level</td><td>Semi-sync, 2 readable standbys</td><td>Async (lag seconds to minutes)</td><td>Shared storage volume, 6 copies across 3 AZs, quorum 4/6 write</td></tr>
<tr><td>Standby readable?</td><td>No</td><td>Yes</td><td>Yes</td><td>Up to 15 replicas, about 10-20 ms lag</td></tr>
<tr><td>Failover</td><td>60-120 s, DNS flip</td><td>Under 35 s typically</td><td>Manual promote</td><td>About 30 s; under 10 s with RDS Proxy / AWS JDBC wrapper</td></tr></table>
<h4>Aurora specifics</h4>
<ul>
<li>Storage auto-grows to 128 TiB; tolerates losing an AZ plus one more copy for reads.</li>
<li><b>Global Database:</b> storage-level replication to up to 5 secondary regions, typically under 1 s lag. Managed switchover with RPO 0; unplanned failover RPO about 1 s, RTO about 1 min.</li>
<li><b>Serverless v2:</b> scales in 0.5 ACU steps (can scale to 0 now). Good for spiky or dev workloads.</li>
<li>Cloning (copy-on-write) for fast prod-like test databases; Backtrack (MySQL) to rewind minutes without a restore.</li>
</ul>
<h4>Operational notes</h4>
<ul>
<li>Apps must reconnect on failover: short DNS TTL, connection-pool validation, retries. RDS Proxy keeps client connections open during failover.</li>
<li>Read replicas don't give HA unless you promote them. Promotion is one-way.</li>
</ul>
<pre>aws rds failover-db-cluster --db-cluster-identifier orders-aurora   # game-day test</pre>`,
    tips: ['Multi-AZ = HA, replicas = scale; Aurora blends both', 'Quote failover times and the 6-copy storage model', 'Test failover regularly'],
    followups: ['Design cross-region DR for a 2 TB Postgres with RPO under 1 minute.'],
    tags: ['databases', 'ha']
  },
  {
    id: 'aws-014',
    cat: 'aws',
    level: 'expert',
    cloud: 'aws',
    scenario: true,
    q: 'A DynamoDB table is throttling even though consumed capacity is far below provisioned. What is going on and how do you fix it?',
    a: `<p>This is the classic <b>hot partition</b> problem. Table capacity is spread across partitions, and each partition has hard limits: <b>3,000 RCU and 1,000 WCU per second</b> (and 10 GB). If one partition key gets most of the traffic, you throttle while the table-level average looks idle.</p>
<h4>Diagnose</h4>
<ul>
<li>Enable <b>CloudWatch Contributor Insights</b> for DynamoDB to see the most-accessed and most-throttled keys.</li>
<li>Check <code>ThrottledRequests</code> per operation, GSI throttling (<b>a throttled GSI back-pressures writes on the base table</b>), and <code>OnlineIndexThrottleEvents</code>.</li>
</ul>
<h4>Fix</h4>
<ul>
<li><b>Better key design:</b> high-cardinality partition keys (userId, orderId), not date, status or tenant=bigCustomer.</li>
<li><b>Write sharding:</b> append a suffix <code>pk = "2026-12-07#" + (hash % 10)</code>, and scatter-gather on read.</li>
<li>Adaptive capacity already moves throughput to hot partitions and isolates frequently accessed items (split for heat). It helps, but it can't beat the per-partition limits.</li>
<li><b>DAX</b> or ElastiCache for read-heavy hot keys.</li>
<li>On-demand mode for spiky traffic. Note it scales up to double the previous peak instantly; beyond that it ramps. Pre-warm by setting warm throughput before a launch.</li>
<li>Make sure GSIs have enough capacity and use a well-distributed key too.</li>
</ul>
<h4>Single-table design reminder</h4>
<p>Model access patterns first, then choose PK/SK (e.g. <code>PK=CUSTOMER#123</code>, <code>SK=ORDER#2026-12-07#987</code>) and overload GSIs. Avoid Scans in hot paths.</p>
<pre>aws dynamodb update-contributor-insights --table-name orders --contributor-insights-action ENABLE</pre>`,
    tips: ['Know per-partition limits: 3000 RCU / 1000 WCU', 'Contributor Insights to find hot keys', 'GSI throttling affects base table writes'],
    tags: ['databases', 'dynamodb', 'troubleshooting']
  },
  {
    id: 'aws-015',
    cat: 'aws',
    level: 'senior',
    cloud: 'aws',
    scenario: false,
    q: 'SQS vs SNS vs Kinesis vs EventBridge: when do you use which?',
    a: `<table><tr><th></th><th>SQS</th><th>SNS</th><th>Kinesis Data Streams</th><th>EventBridge</th></tr>
<tr><td>Pattern</td><td>Queue, point-to-point</td><td>Pub/sub fan-out (push)</td><td>Ordered stream, multiple consumers replay</td><td>Event bus with content routing</td></tr>
<tr><td>Ordering</td><td>FIFO queues (per message group)</td><td>FIFO topics</td><td>Per shard (partition key)</td><td>None</td></tr>
<tr><td>Retention</td><td>Up to 14 days</td><td>None (deliver or DLQ)</td><td>24 h to 365 days, replayable</td><td>Archive + replay</td></tr>
<tr><td>Throughput</td><td>Standard: nearly unlimited; FIFO 300 tps (3,000 batched, high-throughput mode far more)</td><td>Very high</td><td>1 MB/s or 1,000 rec/s in per shard (or on-demand)</td><td>Soft limits per region, thousands/s</td></tr>
<tr><td>Best for</td><td>Decoupling, work queues, buffering, DLQ</td><td>Fan-out to SQS/Lambda/HTTP/SMS</td><td>Clickstream, logs, analytics, CDC</td><td>SaaS/AWS service events, cross-account routing, schemas, scheduler</td></tr></table>
<h4>Common combinations</h4>
<ul>
<li><b>SNS to multiple SQS queues</b> (fan-out with per-consumer buffering and retries).</li>
<li><b>EventBridge rules to SQS to Lambda</b> for domain events with filtering; EventBridge Pipes for source-to-target with enrichment.</li>
<li><b>Kinesis to Firehose to S3/Redshift</b> for analytics.</li>
</ul>
<h4>Senior details</h4>
<ul>
<li>SQS visibility timeout should be at least 6x the Lambda timeout. Use a redrive policy with maxReceiveCount 3-5 to a DLQ, and DLQ redrive to replay.</li>
<li>All of these are <b>at-least-once</b>, so consumers must be idempotent (dedupe on message ID/business key in DynamoDB with a conditional put).</li>
<li>Kinesis vs MSK: Kafka API compatibility, longer retention, ecosystem (Connect, Streams) vs fully managed simplicity.</li>
</ul>`,
    diagram: { title: 'Fan-out pattern', flow: ['Producer', 'SNS / EventBridge', ['SQS billing', 'SQS shipping', 'SQS analytics'], 'Consumers', 'DLQ'] },
    tips: ['Idempotency because of at-least-once', 'Know visibility timeout and DLQ setup', 'SNS+SQS fan-out pattern'],
    tags: ['messaging', 'serverless']
  },
  {
    id: 'aws-016',
    cat: 'aws',
    level: 'mid',
    cloud: 'aws',
    scenario: false,
    q: 'Explain Route 53 routing policies and how you would use them for multi-region active-active and failover.',
    a: `<table><tr><th>Policy</th><th>Behaviour</th><th>Use case</th></tr>
<tr><td>Simple</td><td>One record, multiple values returned randomly</td><td>Basic</td></tr>
<tr><td>Weighted</td><td>Split by weight (e.g. 90/10)</td><td>Canary, blue/green, cluster migrations</td></tr>
<tr><td>Latency</td><td>Region with lowest latency for the resolver</td><td>Active-active global apps</td></tr>
<tr><td>Failover</td><td>Primary/secondary based on health check</td><td>Active-passive DR</td></tr>
<tr><td>Geolocation</td><td>By continent/country</td><td>Data residency, localisation, licensing</td></tr>
<tr><td>Geoproximity</td><td>Distance with bias</td><td>Shift traffic between regions gradually</td></tr>
<tr><td>Multivalue answer</td><td>Up to 8 healthy records</td><td>Client-side load balancing</td></tr>
<tr><td>IP-based</td><td>By client CIDR</td><td>ISP-specific routing</td></tr></table>
<h4>Active-active design</h4>
<ul>
<li>Latency records to ALBs in eu-west-1 and us-east-1, each with <b>Evaluate Target Health</b>, plus health checks on a deep <code>/health</code> endpoint.</li>
<li>Combine policies by nesting: geolocation (EU users) points to a failover record set (primary eu-west-1, secondary eu-central-1).</li>
<li>DNS caching: keep TTL at 60 s. Some clients ignore TTL, which is why <b>Global Accelerator</b> (anycast IPs, failover in seconds, no DNS) suits strict RTOs.</li>
<li><b>Route 53 ARC</b> (Application Recovery Controller) routing controls give you a manual, highly available "big red switch" and readiness checks, which beats relying only on automated health checks that can flap.</li>
</ul>
<pre>aws route53 change-resource-record-sets --hosted-zone-id Z123 --change-batch file://weighted-canary.json</pre>`,
    tips: ['Nesting policies (geo + failover)', 'DNS TTL caveats; Global Accelerator for faster failover', 'ARC for controlled failover'],
    tags: ['dns', 'ha', 'networking']
  },
  {
    id: 'aws-017',
    cat: 'aws',
    level: 'senior',
    cloud: 'aws',
    scenario: false,
    q: 'How do CodePipeline, CodeBuild and CodeDeploy fit together, and how do you do blue/green or canary deployments with them?',
    a: `<ul>
<li><b>CodePipeline</b>: orchestration (source, build, test, approval, deploy stages). V2 pipelines support git tags/branch triggers, variables, and per-execution pricing.</li>
<li><b>CodeBuild</b>: ephemeral build containers defined by <code>buildspec.yml</code>; VPC access, caching (S3/local), reserved-capacity fleets, and it can run as a GitHub Actions runner.</li>
<li><b>CodeDeploy</b>: deploys to EC2/on-prem (agent + <code>appspec.yml</code> with lifecycle hooks), <b>ECS</b> (blue/green by swapping ALB target groups), and <b>Lambda</b> (alias traffic shifting).</li>
</ul>
<h4>Deployment configs</h4>
<table><tr><th>Target</th><th>Options</th></tr>
<tr><td>Lambda</td><td><code>Canary10Percent5Minutes</code>, <code>Linear10PercentEvery1Minute</code>, AllAtOnce</td></tr>
<tr><td>ECS</td><td>Blue/green with test listener (port 8443) for validation hooks, then canary/linear shift. ECS now also has native blue/green in the service itself</td></tr>
<tr><td>EC2</td><td>In-place (OneAtATime, HalfAtATime) or blue/green with a new ASG</td></tr></table>
<p><b>Automatic rollback</b>: attach CloudWatch alarms (5xx rate, p99 latency) to the deployment group; CodeDeploy rolls back when an alarm fires. Lambda hooks (<code>BeforeAllowTraffic</code>) run smoke tests.</p>
<pre># buildspec.yml
version: 0.2
phases:
  pre_build:
    commands:
      - aws ecr get-login-password | docker login --username AWS --password-stdin $REPO
  build:
    commands:
      - docker build -t $REPO:$CODEBUILD_RESOLVED_SOURCE_VERSION .
      - docker push $REPO:$CODEBUILD_RESOLVED_SOURCE_VERSION
artifacts:
  files: [appspec.yaml, taskdef.json]</pre>
<p><b>Honest take:</b> many enterprises use GitHub Actions/GitLab for CI and Argo CD for EKS. The AWS Code* tools work well for ECS/Lambda in AWS-only shops, and for cross-account pipelines (with KMS-encrypted artifacts and cross-account roles).</p>`,
    tips: ['Alarm-based automatic rollback', 'Know ECS blue/green with target-group swap', 'Cross-account artifact KMS key gotcha'],
    tags: ['cicd', 'deployment']
  },
  {
    id: 'aws-018',
    cat: 'aws',
    level: 'expert',
    cloud: 'aws',
    scenario: false,
    q: 'How would you structure AWS Organizations for a large enterprise, and what SCPs would you put in place?',
    a: `<h4>OU structure (AWS Control Tower / landing zone)</h4>
<ul>
<li><b>Root</b> to <b>Security</b> OU (Log Archive, Audit/Security Tooling), <b>Infrastructure</b> OU (Network, Shared Services), <b>Workloads</b> OU split into Prod / Non-Prod, <b>Sandbox</b>, <b>Policy Staging</b> (test SCPs first), and <b>Suspended</b>.</li>
<li>One account per workload per environment. Accounts are the strongest blast-radius and billing boundary.</li>
<li>IAM Identity Center with permission sets federated to Entra ID/Okta; no IAM users.</li>
<li>Delegated admin for GuardDuty, Security Hub, Config, IAM Access Analyzer, Firewall Manager in the Audit account. Org-wide CloudTrail to Log Archive with Object Lock.</li>
</ul>
<h4>SCP examples</h4>
<ul>
<li>Deny leaving the org; deny disabling CloudTrail, GuardDuty, Config, or deleting flow logs.</li>
<li>Region restriction: deny <code>aws:RequestedRegion</code> not in [eu-west-1, eu-central-1], excluding global services (IAM, Route 53, CloudFront, Support).</li>
<li>Deny root user actions in member accounts (and use centralised root access management).</li>
<li>Deny creating IAM users/access keys; require IMDSv2 (<code>ec2:MetadataHttpTokens=required</code>); deny unencrypted EBS/RDS.</li>
<li>Protect platform roles: deny modifying <code>role/platform-*</code> unless <code>aws:PrincipalArn</code> is the platform pipeline.</li>
</ul>
<pre>{
  "Effect": "Deny",
  "NotAction": ["iam:*","organizations:*","route53:*","cloudfront:*","support:*","sts:*"],
  "Resource": "*",
  "Condition": {"StringNotEquals": {"aws:RequestedRegion": ["eu-west-1","eu-central-1"]},
                "ArnNotLike": {"aws:PrincipalArn": "arn:aws:iam::*:role/break-glass"}}
}</pre>
<p>Also use <b>Resource Control Policies</b> (data perimeter: e.g. S3 only accessible by principals in the org), tag policies, backup policies, and declarative policies for EC2 settings. SCPs have a 5,120-character limit and 5 per target, so use deny-lists with NotAction carefully.</p>`,
    tips: ['Account-per-workload-per-env', 'SCPs are guardrails, test them in a staging OU', 'Mention data perimeter with RCPs'],
    followups: ['How do you handle break-glass access?'],
    tags: ['governance', 'security', 'organizations']
  },
  {
    id: 'aws-019',
    cat: 'aws',
    level: 'mid',
    cloud: 'aws',
    scenario: false,
    q: 'What are the six pillars of the AWS Well-Architected Framework and how do you actually use it?',
    a: `<ol>
<li><b>Operational Excellence</b>: IaC, small reversible changes, runbooks, observability, learning from incidents.</li>
<li><b>Security</b>: strong identity foundation (least privilege, no long-lived keys), traceability, defence in depth, encryption, incident response automation.</li>
<li><b>Reliability</b>: multi-AZ, automatic recovery, tested backups/DR, quotas management, scale horizontally.</li>
<li><b>Performance Efficiency</b>: right instance families (Graviton), serverless, caching, global edge, experiment often.</li>
<li><b>Cost Optimization</b>: consumption model, tagging and showback, Savings Plans, right-sizing, kill idle resources.</li>
<li><b>Sustainability</b>: maximise utilisation, managed services, efficient hardware, data lifecycle.</li>
</ol>
<p><b>How I use it:</b> run Well-Architected reviews in the WA Tool before major launches and yearly per critical workload. Add Lenses (Serverless, Containers, SaaS, Financial Services). Turn the high-risk issues into backlog items with owners. Bake the answers into guardrails: AWS Config conformance packs, Security Hub standards (FSBP, CIS), and Trusted Advisor checks, so it is enforced continuously instead of being a one-time questionnaire.</p>`,
    tags: ['architecture', 'governance']
  },
  {
    id: 'aws-020',
    cat: 'aws',
    level: 'senior',
    cloud: 'aws',
    scenario: true,
    q: 'A CloudFormation stack update failed and is stuck in UPDATE_ROLLBACK_FAILED. What do you do, and how do you avoid it?',
    a: `<h4>Why it happens</h4>
<p>During rollback, CloudFormation couldn't restore a resource to its previous state. Typical reasons: the resource was changed or deleted manually (drift), an IAM permission was removed, a dependency like a security group is in use, or a custom resource Lambda never responded.</p>
<h4>Recover</h4>
<ol>
<li>Find the failing resource: <code>aws cloudformation describe-stack-events --stack-name app</code>.</li>
<li>Fix the root cause if possible (recreate the deleted resource, restore permissions), then:
<pre>aws cloudformation continue-update-rollback --stack-name app
# if a resource can't be fixed, skip it (it is marked rolled back, state may diverge)
aws cloudformation continue-update-rollback --stack-name app \\
  --resources-to-skip MyCustomResource</pre></li>
<li>For a custom resource that hangs: send a SUCCESS response manually to the pre-signed S3 ResponseURL from its log, or wait for the timeout (up to 1 h).</li>
<li>Run drift detection afterwards and reconcile.</li>
</ol>
<h4>Prevent</h4>
<ul>
<li>Always deploy via <b>change sets</b> and review replacements (<code>Replacement: True</code> on a database is a disaster).</li>
<li><b>Stack policies</b> and <code>DeletionPolicy: Retain/Snapshot</code> + <code>UpdateReplacePolicy</code> on stateful resources; termination protection.</li>
<li>No manual console changes; detect drift on a schedule and use Config rules.</li>
<li>Small, layered stacks (network, data, app) with exports/SSM parameters; StackSets for multi-account baselines.</li>
<li>Use the <code>--disable-rollback</code> / "preserve successfully provisioned resources" option in dev to debug faster.</li>
<li>Lint with <code>cfn-lint</code> and <code>cfn-guard</code> policy rules in CI.</li>
</ul>`,
    tips: ['Know continue-update-rollback with resources-to-skip', 'Change sets + DeletionPolicy for stateful resources', 'Drift is usually the root cause'],
    tags: ['iac', 'cloudformation', 'troubleshooting']
  },
  {
    id: 'aws-021',
    cat: 'aws',
    level: 'expert',
    cloud: 'aws',
    scenario: true,
    q: 'Your NAT Gateway bill jumped from $2k to $18k in a month. How do you investigate and fix it?',
    a: `<h4>Investigate</h4>
<ul>
<li>Cost Explorer filtered by usage type <code>NatGateway-Bytes</code> vs <code>NatGateway-Hours</code>, grouped by account/region. CUR in Athena gives resource-level detail.</li>
<li>CloudWatch per NAT GW: <code>BytesOutToDestination</code>, <code>BytesInFromDestination</code>. A big inbound number usually means downloads (images, packages, S3).</li>
<li><b>VPC Flow Logs</b> on the NAT ENI, queried in Athena to find top talkers by source and destination IP:
<pre>SELECT srcaddr, dstaddr, sum(bytes)/1e9 AS gb
FROM vpc_flow_logs WHERE interface_id='eni-nat...' AND day='2026-12-03'
GROUP BY 1,2 ORDER BY gb DESC LIMIT 20;</pre></li>
<li>Map destination IPs to services (AWS ip-ranges.json prefixes for S3/ECR/DynamoDB).</li>
</ul>
<h4>Typical culprits and fixes</h4>
<table><tr><th>Culprit</th><th>Fix</th></tr>
<tr><td>S3 / DynamoDB traffic via NAT</td><td>Gateway endpoints (free)</td></tr>
<tr><td>ECR image pulls from a large EKS fleet, Karpenter churn</td><td>ECR interface endpoints + S3 gateway endpoint (layers live in S3), image caching, smaller images</td></tr>
<tr><td>CloudWatch Logs / Secrets / STS calls</td><td>Interface endpoints</td></tr>
<tr><td>Cross-AZ: instances using a NAT in another AZ</td><td>NAT per AZ with per-AZ route tables (also removes $0.01/GB cross-AZ)</td></tr>
<tr><td>A misbehaving app in a retry loop to an external API, or a log shipper sending to SaaS</td><td>Fix the app; compress; use PrivateLink to the SaaS if offered</td></tr>
<tr><td>Docker Hub/package mirrors</td><td>Pull-through cache in ECR, CodeArtifact</td></tr></table>
<p><b>Prevention:</b> AWS Budgets + Cost Anomaly Detection alerts per account, tag NAT GWs, and a review of endpoint coverage in the landing zone baseline. NAT processing is $0.045/GB: 300 TB = about $13.5k, so a few endpoints usually pay for themselves the same day.</p>`,
    diagram: { title: 'Fix: bypass NAT', flow: ['Private subnet', ['S3 gateway endpoint', 'ECR interface endpoint'], 'AWS service (no NAT)'] },
    tips: ['Use flow logs + Athena to find top talkers', 'Gateway endpoints for S3/DynamoDB first', 'Mention Cost Anomaly Detection'],
    tags: ['cost', 'networking', 'troubleshooting']
  },
  /* ============================ GCP ============================ */
  {
    id: 'gcp-001',
    cat: 'gcp',
    level: 'mid',
    cloud: 'gcp',
    scenario: false,
    q: 'Explain the GCP resource hierarchy and how IAM policy inheritance works through it.',
    a: `<p><b>Organization</b> (tied to a Cloud Identity / Workspace domain) contains <b>Folders</b> (nest up to 10 levels), which contain <b>Projects</b>, which contain <b>Resources</b>.</p>
<ul>
<li><b>Projects</b> are the unit of billing linkage, API enablement, quotas and the default IAM boundary. Each has an immutable project ID, a name and a project number.</li>
<li><b>IAM allow policies are inherited downward and are additive.</b> A role granted on a folder applies to every project under it, and you cannot remove an inherited grant lower down with an allow policy.</li>
<li>To subtract, use <b>IAM deny policies</b> (attached at org/folder/project) or <b>Organization Policies</b> (constraints such as <code>constraints/iam.disableServiceAccountKeyCreation</code>, <code>gcp.resourceLocations</code>, <code>compute.vmExternalIpAccess</code>, <code>iam.allowedPolicyMemberDomains</code>).</li>
<li>Effective policy = union of allows on the resource and its ancestors, minus denies.</li>
</ul>
<p><b>Typical layout:</b> Org, then folders <code>Common</code> (networking host projects, logging, security), <code>Prod</code>, <code>Non-Prod</code>, <code>Sandbox</code>, often with a per-business-unit level. Build it with the Cloud Foundation Fabric or the Terraform example foundation, with a project factory for new projects.</p>
<pre>gcloud resource-manager folders create --display-name=Prod --organization=123456789
gcloud projects create pay-api-prod --folder=987654321
gcloud resource-manager org-policies enable-enforce \\
  iam.disableServiceAccountKeyCreation --organization=123456789</pre>`,
    diagram: { title: 'Policy inheritance', flow: ['Organization', 'Folder (Prod)', 'Folder (BU)', 'Project', 'Resource'] },
    tips: ['Allow policies are additive and inherited', 'Deny policies and Org Policies to restrict', 'Project = billing/quota/API boundary'],
    tags: ['governance', 'iam']
  },
  {
    id: 'gcp-002',
    cat: 'gcp',
    level: 'senior',
    cloud: 'gcp',
    scenario: false,
    q: 'How do service accounts work in GCP, and what are the best practices to avoid key leakage?',
    a: `<p>A service account is both an <b>identity</b> (it can be granted roles) and a <b>resource</b> (others can be granted roles <i>on</i> it, e.g. <code>roles/iam.serviceAccountUser</code> to attach it to a VM, or <code>roles/iam.serviceAccountTokenCreator</code> to impersonate it).</p>
<h4>Best practices</h4>
<ul>
<li><b>No user-managed keys.</b> Enforce <code>iam.disableServiceAccountKeyCreation</code>. Workloads on GCP use attached SAs through the metadata server; GKE uses Workload Identity Federation for GKE; external systems (GitHub, AWS, Azure, on-prem) use <b>Workload Identity Federation</b>.</li>
<li><b>One SA per workload</b> with narrow predefined or custom roles. Never use the Compute Engine default SA (it historically got Editor). Disable automatic Editor grants with the org policy <code>iam.automaticIamGrantsForDefaultServiceAccounts</code>.</li>
<li>Humans <b>impersonate</b> SAs for admin tasks (short-lived tokens, audited) instead of downloading keys:
<pre>gcloud config set auth/impersonate_service_account tf-admin@seed.iam.gserviceaccount.com
terraform plan   # uses short-lived impersonated credentials</pre></li>
<li>Use IAM Recommender (role recommendations from 90 days of usage) to shrink permissions, and the Policy Analyzer to find who can access what.</li>
<li>Use IAM Conditions for time-bound or resource-scoped grants (e.g. only buckets with a given prefix, expiry timestamps for break-glass).</li>
<li>If keys are unavoidable: rotate every 90 days, store in Secret Manager, set the key expiry org policy, and alert on key creation through Cloud Audit Logs.</li>
</ul>`,
    tips: ['Disable SA key creation org-wide', 'Impersonation over keys', 'Never use the default compute SA'],
    tags: ['iam', 'security']
  },
  {
    id: 'gcp-003',
    cat: 'gcp',
    level: 'expert',
    cloud: 'gcp',
    scenario: false,
    q: 'Explain Workload Identity Federation (for external CI and other clouds) and Workload Identity Federation for GKE.',
    a: `<h4>Workload Identity Federation (external)</h4>
<ol>
<li>Create a <b>workload identity pool</b> and a <b>provider</b> (OIDC: GitHub, GitLab, Azure AD/Entra, Kubernetes; or AWS; or SAML).</li>
<li>Map attributes from the external token (<code>google.subject = assertion.sub</code>, <code>attribute.repository = assertion.repository</code>) and set an <b>attribute condition</b> so only your org's tokens are accepted.</li>
<li>The external workload exchanges its token at <b>STS</b> (<code>sts.googleapis.com</code>) for a federated token. It then either uses it directly (grant roles to <code>principalSet://...</code>) or impersonates a service account.</li>
</ol>
<pre>gcloud iam workload-identity-pools providers create-oidc github \\
  --location=global --workload-identity-pool=ci \\
  --issuer-uri=https://token.actions.githubusercontent.com \\
  --attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository \\
  --attribute-condition="assertion.repository_owner=='acme'"

gcloud projects add-iam-policy-binding pay-prod \\
  --role=roles/run.developer \\
  --member="principalSet://iam.googleapis.com/projects/123/locations/global/workloadIdentityPools/ci/attribute.repository/acme/payments"</pre>
<h4>Workload Identity Federation for GKE</h4>
<ul>
<li>Enable on the cluster (<code>--workload-pool=PROJECT.svc.id.goog</code>) and the node pool (<code>GKE_METADATA</code> mode). The GKE metadata server on each node intercepts metadata requests from pods.</li>
<li>Modern approach: grant IAM roles <b>directly to the Kubernetes ServiceAccount principal</b>, with no Google SA needed:
<pre>gcloud projects add-iam-policy-binding pay-prod --role=roles/pubsub.subscriber \\
  --member="principal://iam.googleapis.com/projects/123/locations/global/workloadIdentityPools/pay-prod.svc.id.goog/subject/ns/payments/sa/worker"</pre></li>
<li>Legacy approach: bind the KSA to a GSA with <code>roles/iam.workloadIdentityUser</code> and annotate the KSA with <code>iam.gke.io/gcp-service-account</code>. Still needed for a few APIs that don't support federated principals.</li>
<li>Caveat: the identity pool is per project, so namespaces with the same name in different clusters of the same project share identity ("identity sameness"). Isolate sensitive workloads in separate projects.</li>
</ul>`,
    diagram: { title: 'Federation flow', flow: ['External OIDC token', 'Google STS', 'Federated token', 'SA impersonation', 'Google APIs'] },
    tips: ['Attribute conditions are essential to restrict which external tokens are accepted', 'Direct KSA principal grants (no GSA)', 'Identity sameness across clusters in a project'],
    tags: ['iam', 'gke', 'security', 'cicd']
  },
  {
    id: 'gcp-004',
    cat: 'gcp',
    level: 'senior',
    cloud: 'gcp',
    scenario: false,
    q: 'How is a GCP VPC different from an AWS VPC? Explain Shared VPC, Private Google Access and Cloud NAT.',
    a: `<h4>Global VPC</h4>
<ul>
<li>A GCP VPC is a <b>global</b> resource; <b>subnets are regional</b> (span all zones in the region). One VPC can have subnets in us-central1 and europe-west1 that route to each other privately with no peering or transit gateway.</li>
<li>Firewall rules are VPC-wide (stateful), targeted by network tags or, better, by <b>service accounts</b>. Hierarchical firewall policies at org/folder level and global network firewall policies (with Secure Tags and FQDN/geo/threat-intel objects) layer on top.</li>
<li>Routes are global; dynamic routing mode (regional/global) controls how Cloud Router learns BGP routes.</li>
</ul>
<h4>Shared VPC</h4>
<p>A <b>host project</b> owns the VPC; <b>service projects</b> attach and deploy resources into its subnets. The network team keeps control of subnets, firewalls and hybrid connectivity, while app teams own their projects. Grant <code>roles/compute.networkUser</code> per subnet to service project principals (including the GKE and Cloud Run service agents). This is the standard enterprise pattern, usually one host project per environment.</p>
<h4>Private Google Access (PGA)</h4>
<p>A per-subnet flag that lets VMs without external IPs reach Google APIs (Storage, BigQuery, Artifact Registry). For VPC Service Controls, route to <code>restricted.googleapis.com</code> (199.36.153.4/30) via private DNS zones. Use <b>Private Service Connect</b> endpoints for an internal IP for Google APIs, or to consume or publish services across VPCs (the PrivateLink equivalent).</p>
<h4>Cloud NAT</h4>
<p>Managed, software-defined (no gateway VM, no single choke point, through Cloud Router). Configured per region. Watch <b>port allocation</b>: the default is 64 ports per VM. Busy nodes calling the same destination exhaust ports, which shows up as <code>OUT_OF_RESOURCES</code> drops. Enable dynamic port allocation, raise min ports, and add NAT IPs.</p>
<pre>gcloud compute routers nats create nat-euw1 --router=cr-euw1 --region=europe-west1 \\
  --auto-allocate-nat-external-ips --nat-all-subnet-ip-ranges \\
  --enable-dynamic-port-allocation --min-ports-per-vm=256 --enable-logging</pre>`,
    tips: ['Global VPC with regional subnets is the key difference', 'Shared VPC host/service projects', 'Cloud NAT port exhaustion'],
    followups: ['Pods on GKE get intermittent timeouts calling an external API. Where do you look?'],
    tags: ['networking', 'vpc']
  },
  {
    id: 'gcp-005',
    cat: 'gcp',
    level: 'senior',
    cloud: 'gcp',
    scenario: false,
    q: 'GKE Standard vs Autopilot: what are the differences and which would you choose for a platform?',
    a: `<table><tr><th></th><th>Standard</th><th>Autopilot</th></tr>
<tr><td>Nodes</td><td>You manage node pools (machine types, upgrades, autoscaling)</td><td>Google manages nodes; you just deploy pods</td></tr>
<tr><td>Billing</td><td>Per node (VM), whether used or not</td><td>Per pod resource requests (vCPU/mem/ephemeral storage), or node-based for specific compute classes</td></tr>
<tr><td>Security</td><td>You configure hardening</td><td>Hardened by default: no privileged pods, no SSH to nodes, Shielded nodes, Workload Identity always on</td></tr>
<tr><td>Flexibility</td><td>Full: privileged DaemonSets, custom kernels, any machine type</td><td>Restricted; compute classes (Balanced, Scale-Out, Performance, Accelerator) and allowlisted partner DaemonSets</td></tr>
<tr><td>SLA</td><td>Control plane (regional 99.95%)</td><td>Control plane + pods 99.9% across multiple zones</td></tr></table>
<h4>Choosing</h4>
<ul>
<li><b>Autopilot</b>: default for most stateless microservice platforms. No bin-packing or node upgrade toil, and you pay only for requests, which pushes teams to set them properly. Low utilisation clusters save a lot.</li>
<li><b>Standard</b>: highly bin-packed large clusters where per-node pricing with CUDs/Spot is cheaper, special networking/security agents, GPUs/TPUs with custom setups, or workloads needing node-level tuning (sysctls, huge pages).</li>
</ul>
<p>Either way: regional clusters, release channels (Regular for prod, Rapid in a canary cluster), maintenance windows and exclusions, private nodes, Dataplane V2 (eBPF/Cilium, network policy + logging), Gateway API, and fleet management for multi-cluster. Autopilot features can now be used from Standard clusters by running workloads on Autopilot compute classes, so the line is blurring.</p>
<pre>gcloud container clusters create-auto platform-prod --region=europe-west1 \\
  --release-channel=regular --enable-private-nodes --network=shared-vpc ...</pre>`,
    tips: ['Autopilot bills on pod requests', 'Release channels and maintenance windows', 'Know Autopilot restrictions'],
    tags: ['gke', 'kubernetes']
  },
  {
    id: 'gcp-006',
    cat: 'gcp',
    level: 'mid',
    cloud: 'gcp',
    scenario: false,
    q: 'GKE vs Cloud Run vs App Engine vs Cloud Run functions: how do you choose a compute platform on GCP?',
    a: `<table><tr><th>Platform</th><th>Model</th><th>Best for</th><th>Limits / notes</th></tr>
<tr><td>Cloud Run (services, jobs, worker pools)</td><td>Serverless containers, scale to zero, request or instance billing</td><td>HTTP APIs, event consumers, batch jobs</td><td>Up to 1,000 concurrent requests per instance, 60 min request timeout, GPUs available, sidecars supported</td></tr>
<tr><td>Cloud Run functions (formerly Cloud Functions 2nd gen)</td><td>Function code, built into a Cloud Run service</td><td>Glue code, Eventarc triggers</td><td>Same runtime as Cloud Run</td></tr>
<tr><td>App Engine Standard/Flexible</td><td>PaaS</td><td>Legacy apps already on it</td><td>Few new investments; prefer Cloud Run for new work</td></tr>
<tr><td>GKE</td><td>Kubernetes</td><td>Many services, stateful workloads, service mesh, custom operators, portability</td><td>Most flexible, most ops</td></tr>
<tr><td>Compute Engine / MIGs</td><td>VMs</td><td>Lift-and-shift, licensed software, special OS needs</td><td>Full control</td></tr></table>
<p><b>My default:</b> Cloud Run first for stateless containers. It gives you revisions with traffic splitting, VPC egress (Direct VPC egress), IAM-based invocation, min-instances to avoid cold starts, and Binary Authorization. Move to GKE when you need things Cloud Run can't do: non-HTTP protocols at scale, DaemonSets, stateful sets, very high sustained utilisation where Autopilot is cheaper, or a shared platform for dozens of teams.</p>
<pre>gcloud run deploy api --image=europe-docker.pkg.dev/p/app/api:1.4.2 \\
  --region=europe-west1 --min-instances=2 --concurrency=80 --no-allow-unauthenticated
gcloud run services update-traffic api --to-revisions=api-00042=10</pre>`,
    tips: ['Cloud Run as default for stateless', 'Know that Cloud Functions is now Cloud Run functions', 'Traffic splitting between revisions'],
    tags: ['compute', 'serverless']
  },
  {
    id: 'gcp-007',
    cat: 'gcp',
    level: 'senior',
    cloud: 'gcp',
    scenario: false,
    q: 'Explain Pub/Sub delivery semantics: ordering, exactly-once, acknowledgements, dead-lettering.',
    a: `<ul>
<li><b>Default: at-least-once</b> delivery. A message is redelivered if it isn't acked within the <b>ack deadline</b> (10 s default, up to 600 s; client libraries extend leases automatically).</li>
<li><b>Ordering keys:</b> messages with the same key, published in the same region, are delivered in order if the subscription has ordering enabled. A failed message blocks later ones with that key until acked. Throughput is about 1 MB/s per ordering key.</li>
<li><b>Exactly-once delivery</b> (pull subscriptions, regional): no redelivery after a successful ack, and the ack returns success or failure so you know. It doesn't make your side effects exactly-once, so still design idempotent consumers.</li>
<li><b>Dead-letter topics:</b> after max delivery attempts (5-100), forward to a DLT. The Pub/Sub service agent needs publisher rights on the DLT and subscriber rights on the source. Combine with a <b>retry policy</b> (exponential back-off 10 s to 600 s).</li>
<li><b>Retention:</b> unacked messages up to 7 days on the subscription; topic retention up to 31 days enables <b>seek</b> to a timestamp or snapshot for replay after a bad deploy.</li>
<li><b>Subscription types:</b> pull, push (HTTPS with OIDC auth), and export subscriptions straight to BigQuery or Cloud Storage with no code.</li>
<li><b>Filtering</b> on attributes at the subscription level reduces consumer cost.</li>
</ul>
<pre>gcloud pubsub subscriptions create orders-worker --topic=orders \\
  --ack-deadline=60 --enable-message-ordering \\
  --dead-letter-topic=orders-dlq --max-delivery-attempts=5 \\
  --min-retry-delay=10s --max-retry-delay=600s
gcloud pubsub subscriptions seek orders-worker --time=2026-12-07T09:00:00Z</pre>
<p>Monitor <code>subscription/oldest_unacked_message_age</code> and <code>num_undelivered_messages</code>: those are your backlog SLO signals.</p>`,
    diagram: { title: 'Delivery with DLQ', flow: ['Publisher', 'Topic', 'Subscription', 'Subscriber (ack)', 'Dead-letter topic'] },
    tips: ['At-least-once by default; idempotency still required', 'Ordering keys block on failure', 'Seek/snapshot for replay'],
    tags: ['messaging', 'pubsub']
  },
  {
    id: 'gcp-008',
    cat: 'gcp',
    level: 'senior',
    cloud: 'gcp',
    scenario: false,
    q: 'Cloud SQL high availability: how does it work and how does it compare to AlloyDB and Spanner?',
    a: `<h4>Cloud SQL HA</h4>
<ul>
<li>Regional instance: primary in zone A, standby in zone B, with <b>synchronous replication to a regional persistent disk</b>. On failure, the standby takes over the same IP in about 60 s. The standby isn't readable.</li>
<li>Read replicas (async, in-region or cross-region) for scaling and DR; a cross-region replica can be promoted. <b>Enterprise Plus</b> edition adds under-1-second-downtime maintenance, a 99.99% SLA, data cache, and advanced DR with replica failover and switchover.</li>
<li>Connect through the <b>Cloud SQL Auth Proxy</b> / connectors (IAM auth, TLS) over private IP (Private Service Access or PSC). Managed Connection Pooling is available on Enterprise Plus.</li>
<li>PITR via binary logs / WAL archiving; automated backups retained for 7-365 days.</li>
</ul>
<table><tr><th></th><th>Cloud SQL</th><th>AlloyDB</th><th>Spanner</th></tr>
<tr><td>Engine</td><td>MySQL, PostgreSQL, SQL Server</td><td>PostgreSQL-compatible, disaggregated storage</td><td>Proprietary, GoogleSQL or PostgreSQL dialect</td></tr>
<tr><td>Scale</td><td>Vertical (up to about 96 vCPU / 624 GB, 64 TB)</td><td>Vertical primary + read pools, columnar engine for analytics</td><td>Horizontal, effectively unlimited, strongly consistent</td></tr>
<tr><td>SLA</td><td>99.95% (99.99% Ent Plus)</td><td>99.99%</td><td>99.99% regional, 99.999% multi-region</td></tr>
<tr><td>When</td><td>Typical OLTP apps</td><td>High-performance Postgres, HTAP</td><td>Global, massive-scale OLTP needing external consistency</td></tr></table>
<pre>gcloud sql instances create orders-pg --database-version=POSTGRES_16 \\
  --edition=ENTERPRISE_PLUS --tier=db-perf-optimized-N-8 --region=europe-west1 \\
  --availability-type=REGIONAL --no-assign-ip --network=projects/host/global/networks/shared
gcloud sql instances failover orders-pg   # test it</pre>`,
    tips: ['Synchronous regional PD for HA, standby not readable', 'Know when to escalate to AlloyDB or Spanner', 'Auth Proxy + IAM DB auth'],
    tags: ['databases', 'ha']
  },
  {
    id: 'gcp-009',
    cat: 'gcp',
    level: 'expert',
    cloud: 'gcp',
    scenario: false,
    q: 'Spanner vs Bigtable vs Firestore vs BigQuery: pick the right database and explain key design pitfalls for each.',
    a: `<table><tr><th>Service</th><th>Type</th><th>Use case</th><th>Key pitfall</th></tr>
<tr><td>Spanner</td><td>Globally distributed relational, strongly consistent (TrueTime)</td><td>Global financial ledgers, inventory, gaming state at huge scale</td><td>Monotonically increasing primary keys (timestamps, sequences) create hotspots. Use UUIDv4, bit-reversed sequences, or hash prefixes. Use interleaved tables for parent-child locality</td></tr>
<tr><td>Bigtable</td><td>Wide-column NoSQL (HBase API), single-digit ms at millions of ops/s</td><td>Time-series, IoT, ad-tech, ML feature stores</td><td>Row key design is everything: only one index (row key, sorted lexicographically). Avoid timestamp-first keys; use <code>deviceId#reverseTimestamp</code>. Use Key Visualizer to find hotspots</td></tr>
<tr><td>Firestore</td><td>Serverless document DB, real-time listeners, offline sync</td><td>Mobile/web apps, user profiles</td><td>Writes to a single document limited to about 1/s sustained; sequential document IDs or indexed timestamp fields cause hotspotting (500/50/5 ramp-up rule)</td></tr>
<tr><td>BigQuery</td><td>Serverless columnar data warehouse</td><td>Analytics, BI, ML (BigQuery ML)</td><td>Cost: on-demand bills per TB scanned. <code>SELECT *</code> on an unpartitioned table is expensive. Partition by date, cluster by filter columns, require partition filters, set max bytes billed</td></tr></table>
<h4>BigQuery cost controls</h4>
<pre>bq query --use_legacy_sql=false --maximum_bytes_billed=10000000000 \\
  'SELECT user_id, COUNT(*) FROM analytics.events
   WHERE event_date = "2026-12-06" GROUP BY 1'
-- table DDL
CREATE TABLE analytics.events (...) PARTITION BY event_date CLUSTER BY user_id
OPTIONS (require_partition_filter = TRUE);</pre>
<p>For predictable spend, use editions with slot reservations (autoscaling baseline + max) instead of on-demand. Spanner sizing: compute in processing units (1,000 PU = 1 node), roughly 10k reads or 2k writes per second per node as a planning figure.</p>`,
    tips: ['Hotspotting is the common theme: key design', 'BigQuery partitioning + clustering + bytes billed caps', 'Spanner = horizontal relational with external consistency'],
    tags: ['databases', 'data']
  },
  {
    id: 'gcp-010',
    cat: 'gcp',
    level: 'senior',
    cloud: 'gcp',
    scenario: false,
    q: 'Describe a secure CI/CD flow on GCP using Cloud Build, Artifact Registry, Binary Authorization and Cloud Deploy.',
    a: `<ol>
<li><b>Trigger:</b> Cloud Build trigger on a GitHub/GitLab repository (2nd-gen connections), running in a <b>private pool</b> inside your VPC with a dedicated, least-privilege build service account (not the legacy Cloud Build SA).</li>
<li><b>Build:</b> <code>cloudbuild.yaml</code> runs tests, builds the image, pushes it to <b>Artifact Registry</b> (regional Docker repo). Container Scanning (Artifact Analysis) scans for CVEs. Cloud Build generates <b>SLSA level 3 provenance</b>.</li>
<li><b>Attest:</b> on passing tests and vulnerability policy, create a Binary Authorization attestation (KMS-signed).</li>
<li><b>Release:</b> <code>gcloud deploy releases create</code> hands off to <b>Cloud Deploy</b>, which renders manifests (Skaffold: Helm or Kustomize) and promotes through a delivery pipeline <code>dev &gt; staging &gt; prod</code>, with <b>approval required</b> on prod, canary strategy (e.g. 10%, 50%, 100% with verification jobs) and automatic rollback.</li>
<li><b>Admission:</b> the GKE / Cloud Run <b>Binary Authorization policy</b> only admits images signed by the required attestors and from your Artifact Registry.</li>
</ol>
<pre># cloudbuild.yaml
steps:
- name: gcr.io/cloud-builders/docker
  args: [build, -t, europe-docker.pkg.dev/$PROJECT_ID/app/api:$SHORT_SHA, .]
- name: gcr.io/cloud-builders/docker
  args: [push, europe-docker.pkg.dev/$PROJECT_ID/app/api:$SHORT_SHA]
- name: gcr.io/google.com/cloudsdktool/cloud-sdk
  entrypoint: gcloud
  args: [deploy, releases, create, rel-$SHORT_SHA, --delivery-pipeline=api,
         --region=europe-west1, --images=api=europe-docker.pkg.dev/$PROJECT_ID/app/api:$SHORT_SHA]
options:
  pool: {name: projects/$PROJECT_ID/locations/europe-west1/workerPools/private}
  requestedVerifyOption: VERIFIED   # SLSA provenance</pre>
<p>Also: Artifact Registry remote repositories as a pull-through cache for Docker Hub/PyPI/Maven, virtual repositories to combine them, cleanup policies to delete untagged images, and VPC-SC around the build and registry projects. Container Registry (gcr.io) is deprecated; migrate to Artifact Registry.</p>`,
    diagram: { title: 'Supply chain', flow: ['Git push', 'Cloud Build', 'Artifact Registry', 'Binary Authorization', 'Cloud Deploy', 'GKE / Cloud Run'] },
    tips: ['Private pools + dedicated build SA', 'Binary Authorization for admission control', 'Cloud Deploy approvals and canary verification'],
    tags: ['cicd', 'supply-chain', 'security']
  },
  {
    id: 'gcp-011',
    cat: 'gcp',
    level: 'senior',
    cloud: 'gcp',
    scenario: false,
    q: 'How does the Global external Application Load Balancer work, and where does Cloud Armor fit in?',
    a: `<ul>
<li>A <b>single anycast IP</b> announced from 100+ Google edge locations. Users connect to the nearest Google Front End (GFE), TLS terminates at the edge, and traffic rides Google's backbone to the closest healthy backend with capacity. That gives cross-region failover with no DNS change.</li>
<li>Components: forwarding rule (IP:443), target HTTPS proxy (certificates via Certificate Manager), URL map (host/path routing, header-based routing, traffic splitting, redirects, rewrites), backend services (MIGs, NEGs: zonal for GKE pods, serverless for Cloud Run, internet NEGs for external origins), and health checks.</li>
<li><b>Cloud CDN</b> on backend services; <b>IAP</b> for zero-trust access to internal apps.</li>
<li>For GKE, use the Gateway API with <code>gke-l7-global-external-managed</code>, and multi-cluster Gateways for multi-region clusters.</li>
</ul>
<h4>Cloud Armor</h4>
<ul>
<li>Security policies attached to backend services: L7 WAF with preconfigured OWASP CRS rules (sqli, xss, lfi, rce), IP/geo allow and deny, custom CEL expressions, <b>rate limiting</b> (throttle or rate-based ban), bot management with reCAPTCHA, and <b>Adaptive Protection</b> (ML-based L7 DDoS detection that suggests rules).</li>
<li>Always-on L3/L4 DDoS protection comes from the edge. Cloud Armor Enterprise adds DDoS response support and bill protection.</li>
<li>Roll out rules in <b>preview mode</b> first and inspect the logs before enforcing.</li>
</ul>
<pre>gcloud compute security-policies rules create 1000 --security-policy=edge \\
  --expression="evaluatePreconfiguredWaf('sqli-v33-stable', {'sensitivity': 1})" \\
  --action=deny-403 --preview
gcloud compute security-policies rules create 2000 --security-policy=edge \\
  --src-ip-ranges='*' --action=throttle --rate-limit-threshold-count=600 \\
  --rate-limit-threshold-interval-sec=60 --conform-action=allow \\
  --exceed-action=deny-429 --enforce-on-key=IP</pre>`,
    diagram: { title: 'Global L7 path', flow: ['User', 'Anycast IP / GFE', 'Cloud Armor + CDN', 'URL map', ['Backend europe-west1', 'Backend us-central1']] },
    tips: ['Single anycast IP, failover without DNS', 'Preview mode before enforcing WAF rules', 'Serverless NEGs for Cloud Run'],
    tags: ['networking', 'load-balancing', 'security']
  },
  {
    id: 'gcp-012',
    cat: 'gcp',
    level: 'expert',
    cloud: 'gcp',
    scenario: false,
    q: 'What are VPC Service Controls and how do you roll them out without breaking everything?',
    a: `<p><b>VPC Service Controls</b> creates a <b>service perimeter</b> around projects so that Google-managed APIs (BigQuery, Cloud Storage, Spanner, Secret Manager, etc.) can only be accessed from inside the perimeter or from explicitly allowed contexts. It mitigates <b>data exfiltration</b> even with valid stolen credentials: a leaked SA key used from a laptop can't run <code>gsutil cp gs://pii-bucket</code> to an attacker's bucket.</p>
<h4>Building blocks</h4>
<ul>
<li><b>Perimeters</b> (projects + restricted services), <b>access levels</b> (Access Context Manager: IP ranges, device policy, identity), <b>ingress/egress rules</b> (allow a specific identity/project/method across a perimeter), and <b>perimeter bridges</b> (now mostly replaced by ingress/egress rules).</li>
<li>Private connectivity: <code>restricted.googleapis.com</code> VIP via DNS so on-prem and VPC traffic goes to supported services only.</li>
</ul>
<h4>Rollout plan</h4>
<ol>
<li>Inventory data projects and the flows into them (CI/CD, BI tools, partners, Looker, Dataflow).</li>
<li>Create the perimeter in <b>dry-run mode</b>. Violations are logged (<code>protoPayload.metadata.dryRun=true</code>) but not blocked.</li>
<li>Run for 2-4 weeks. Use the VPC-SC troubleshooter and the violation dashboard to write ingress/egress rules for legitimate flows.</li>
<li>Enforce per environment, starting with non-prod. Keep a break-glass access level.</li>
<li>Manage everything in Terraform; changes go through review because a bad rule can stop production pipelines.</li>
</ol>
<pre>gcloud access-context-manager perimeters dry-run create data_prod \\
  --policy=POLICY_ID --perimeter-title="data prod" \\
  --perimeter-resources=projects/111,projects/222 \\
  --perimeter-restricted-services=bigquery.googleapis.com,storage.googleapis.com</pre>
<p>Common breakages: Cloud Build in a project outside the perimeter pushing to Artifact Registry inside it; console users off-VPN; cross-project BigQuery queries; service agents of Google-managed services.</p>`,
    tips: ['Data exfiltration protection, complementary to IAM', 'Dry-run mode first', 'Ingress/egress rules for legitimate flows'],
    tags: ['security', 'networking', 'data']
  },
  {
    id: 'gcp-013',
    cat: 'gcp',
    level: 'mid',
    cloud: 'gcp',
    scenario: false,
    q: 'How do you manage secrets on GCP and get them into GKE and Cloud Run workloads?',
    a: `<ul>
<li><b>Secret Manager</b> stores versioned secrets, encrypted with Google-managed keys or CMEK (Cloud KMS). Replication: automatic (global) or user-managed regions for residency. Regional secrets are also available.</li>
<li>IAM per secret: workloads get <code>roles/secretmanager.secretAccessor</code> only on the secrets they need. Data Access audit logs record every access.</li>
<li>Rotation: rotation schedules publish Pub/Sub notifications to a rotation function. Reference versions explicitly (e.g. <code>:5</code>) in prod and promote deliberately, or <code>latest</code> with restarts.</li>
</ul>
<h4>Consuming</h4>
<table><tr><th>Platform</th><th>Method</th></tr>
<tr><td>Cloud Run</td><td>Native: <code>--set-secrets=DB_PASS=db-pass:latest</code> (env var, resolved at instance start) or mounted as a file (fetched on read, so it picks up new versions)</td></tr>
<tr><td>GKE</td><td>Secret Manager add-on (CSI driver, mounts as files using Workload Identity), or External Secrets Operator syncing to Kubernetes Secrets. Enable application-layer secrets encryption with KMS for etcd</td></tr>
<tr><td>Cloud Build</td><td><code>availableSecrets.secretManager</code> mapped to env vars in steps</td></tr></table>
<pre>printf 's3cr3t' | gcloud secrets create db-pass --data-file=- --replication-policy=automatic
gcloud secrets add-iam-policy-binding db-pass \\
  --member=serviceAccount:api@p.iam.gserviceaccount.com --role=roles/secretmanager.secretAccessor
gcloud run deploy api --image=... --set-secrets=DB_PASS=db-pass:latest</pre>
<p>Better still, remove the secret entirely: Cloud SQL IAM database authentication, and Workload Identity for Google APIs.</p>`,
    tips: ['Per-secret IAM bindings', 'Prefer secretless (IAM DB auth)', 'CSI driver or External Secrets on GKE'],
    tags: ['security', 'secrets']
  },
  {
    id: 'gcp-014',
    cat: 'gcp',
    level: 'senior',
    cloud: 'gcp',
    scenario: false,
    q: 'How do you design observability on GCP with Cloud Monitoring and Cloud Logging at enterprise scale?',
    a: `<h4>Logging</h4>
<ul>
<li>Every log goes through the <b>Log Router</b>. Sinks at the <b>organization or folder</b> level (with <code>--include-children</code>) route to a central logging project: log buckets (with Log Analytics enabled for SQL queries), BigQuery for long-term analysis, Cloud Storage for cheap archive with retention lock, Pub/Sub for a SIEM such as Splunk or Google SecOps.</li>
<li><b>Exclusion filters</b> control cost (ingestion is about $0.50/GiB after the free tier): drop health-check and debug logs, sample high-volume request logs. Audit logs (Admin Activity) are always on and free; Data Access logs must be enabled and can be very large.</li>
<li>Structured JSON logs with <code>severity</code>, <code>logging.googleapis.com/trace</code> for correlation with Cloud Trace.</li>
</ul>
<h4>Monitoring</h4>
<ul>
<li><b>Metrics scopes</b>: one scoping project views metrics from many projects.</li>
<li><b>Google Cloud Managed Service for Prometheus</b> for GKE: PodMonitoring CRDs, PromQL in Cloud Monitoring and Grafana, global query, 24-month retention.</li>
<li><b>SLOs</b> as first-class objects (request-based or window-based), with <b>burn-rate alerts</b> (e.g. 2% budget in 1 h = page; 5% in 6 h = ticket).</li>
<li>Uptime checks from multiple regions, alerting policies to PagerDuty / Slack via notification channels, and runbook links in documentation fields.</li>
<li>OpenTelemetry collectors sending traces to Cloud Trace and metrics through the Telemetry (OTLP) API.</li>
</ul>
<pre>gcloud logging sinks create org-audit \\
  logging.googleapis.com/projects/central-logs/locations/europe-west1/buckets/audit \\
  --organization=123456789 --include-children \\
  --log-filter='logName:"cloudaudit.googleapis.com"'</pre>`,
    tips: ['Aggregated org-level sinks', 'Exclusion filters for cost', 'SLO burn-rate alerting'],
    tags: ['observability', 'logging', 'monitoring']
  },
  {
    id: 'gcp-015',
    cat: 'gcp',
    level: 'expert',
    cloud: 'gcp',
    scenario: true,
    q: 'Design a streaming pipeline on GCP: 200k events/sec from mobile apps, real-time dashboards, and an analytics warehouse. Use Pub/Sub, Dataflow and BigQuery.',
    a: `<h4>Requirements</h4>
<ul><li>200k events/s peak (about 1 KB each, so roughly 200 MB/s), under 1 minute end-to-end latency to dashboards, exactly-once results in the warehouse, replay ability, late data up to 1 h.</li></ul>
<h4>Architecture</h4>
<ol>
<li><b>Ingest:</b> mobile SDK to a Cloud Run (or GKE) collector behind the global external ALB + Cloud Armor. It validates the schema and publishes to Pub/Sub. A <b>Pub/Sub schema</b> (Avro/Protobuf) enforces the contract on the topic.</li>
<li><b>Buffer:</b> Pub/Sub topic with 7-day retention; a separate subscription per consumer (Dataflow, raw archive export to Cloud Storage).</li>
<li><b>Process:</b> Dataflow (Apache Beam) streaming job with Streaming Engine and autoscaling: parse, enrich (side input from a Bigtable/Memorystore lookup), dedupe on event_id, fixed 1-minute windows with allowed lateness of 1 h and triggers, and a dead-letter output for bad records to a BigQuery error table.</li>
<li><b>Store:</b> BigQuery via the <b>Storage Write API</b> (exactly-once semantics), table partitioned by event date and clustered by app_id and event_type. Aggregates go to a materialised view or Bigtable for sub-second dashboards.</li>
<li><b>Serve:</b> Looker / Looker Studio on BigQuery with BI Engine.</li>
</ol>
<h4>HA / DR</h4>
<p>Pub/Sub is global and durable. Dataflow is regional, so for a regional outage, keep a template ready to launch in a second region (snapshot or drain-and-replace), and use Pub/Sub seek to replay. Raw events in a multi-region Cloud Storage bucket allow a full rebuild of BigQuery.</p>
<h4>Security</h4>
<p>VPC-SC perimeter around the data projects, CMEK, column-level security and policy tags on PII, Dataflow workers with private IPs and a dedicated SA, DLP inspection on ingestion.</p>
<h4>CI/CD</h4>
<p>Beam pipeline in Flex Templates built by Cloud Build. Deploy with an in-place <b>update</b> (<code>--update</code> with transform mapping) for compatible changes, or drain + replace for incompatible ones. Schema changes go through a schema registry review.</p>
<h4>Observability</h4>
<p>Pub/Sub <code>oldest_unacked_message_age</code>, Dataflow system lag and data freshness, BigQuery write errors, DLQ row counts, all with SLO alerts.</p>
<h4>Trade-offs</h4>
<ul><li>BigQuery subscription (Pub/Sub directly to BigQuery) is simpler and cheaper if no transformation is needed.</li><li>Kafka (Managed Service for Apache Kafka) if you need Kafka ecosystem compatibility.</li><li>Dataflow costs: Streaming Engine + Dataflow Prime right-fitting; consider at-least-once mode for lower cost when duplicates are acceptable.</li></ul>`,
    diagram: { title: 'Streaming pipeline', flow: ['Mobile apps', 'Cloud Run collector', 'Pub/Sub', 'Dataflow', ['BigQuery', 'Bigtable (live)'], 'Looker'] },
    tips: ['Address late data, dedupe and DLQ explicitly', 'Storage Write API for exactly-once', 'Replay via Pub/Sub seek and raw archive'],
    followups: ['How would you deploy a breaking change to the Dataflow job without data loss?'],
    tags: ['data', 'streaming', 'architecture']
  },
  {
    id: 'gcp-016',
    cat: 'gcp',
    level: 'senior',
    cloud: 'gcp',
    scenario: true,
    q: 'GKE pods intermittently fail to reach an external partner API with connection timeouts, while other traffic is fine. Troubleshoot.',
    a: `<h4>Hypotheses, in order of likelihood</h4>
<ol>
<li><b>Cloud NAT port exhaustion.</b> Many pods on a node calling the <i>same destination IP:port</i> share the node's NAT port allocation (64 by default). Check:
<pre>gcloud compute routers get-nat-mapping-info cr-euw1 --region=europe-west1
# Cloud Monitoring: router.googleapis.com/nat/dropped_sent_packets_count
#   reason = OUT_OF_RESOURCES
#   nat/port_usage close to allocated ports</pre>
Fix: enable dynamic port allocation (min 64, max 65536), raise min ports per VM, add NAT IPs, lower TCP TIME_WAIT timeout (default 120 s down to 30 s), and reuse HTTP connections (keep-alive pooling) in the client.</li>
<li><b>Partner IP allowlist:</b> the partner allowlisted some NAT IPs but Cloud NAT auto-allocated new ones when scaling. Fix: manual NAT IP allocation with reserved static IPs that you share with the partner.</li>
<li><b>Conntrack / SNAT on the node</b> (if not using Cloud NAT for pods, e.g. IP masquerade misconfig), or kube-dns/DNS timeouts (check NodeLocal DNSCache; <code>ndots:5</code> causing 5 lookups per name).</li>
<li><b>Firewall egress rules or hierarchical policies</b> denying a new partner IP range after a DNS change. Firewall rules logging and Connectivity Tests help here.</li>
<li>MTU issues for large responses over VPN/Interconnect (1460 vs 1500).</li>
</ol>
<h4>Method</h4>
<ul><li>Correlate the timeouts with the pod count per node and traffic peaks.</li><li>Enable NAT logging (errors only) and check for dropped translations.</li><li>Run Network Intelligence Center Connectivity Tests from a pod IP to the destination.</li><li>Run curl with timing from a debug pod: <code>kubectl debug</code> with netshoot.</li></ul>`,
    tips: ['Cloud NAT port exhaustion is the classic answer', 'Static NAT IPs for partner allowlists', 'Mention DNS ndots and NodeLocal DNSCache as secondary'],
    tags: ['troubleshooting', 'networking', 'gke']
  },
  /* ============================ AZURE ============================ */
  {
    id: 'azure-001',
    cat: 'azure',
    level: 'mid',
    cloud: 'azure',
    scenario: false,
    q: 'Explain the Azure resource hierarchy: management groups, subscriptions, resource groups. How do you structure a landing zone?',
    a: `<p><b>Microsoft Entra tenant</b> contains the <b>Tenant Root Group</b>, then <b>management groups</b> (up to 6 levels deep), then <b>subscriptions</b>, then <b>resource groups</b>, then <b>resources</b>.</p>
<ul>
<li><b>Management groups</b> hold RBAC assignments and Azure Policy assignments that are inherited by everything below.</li>
<li><b>Subscriptions</b> are the billing, quota and scale boundary (and a hard isolation unit). Subscription vending automates creating them for teams.</li>
<li><b>Resource groups</b> are lifecycle containers. Resources in an RG should share a lifecycle; deleting the RG deletes everything in it. An RG has a region for its metadata, but its resources can be anywhere.</li>
</ul>
<h4>Azure Landing Zone (Cloud Adoption Framework) layout</h4>
<pre>Tenant Root
 +-- Contoso (intermediate root)
     +-- Platform
     |    +-- Identity      (domain controllers, if any)
     |    +-- Management    (Log Analytics, Automation)
     |    +-- Connectivity  (hub VNet / Virtual WAN, Firewall, DNS)
     +-- Landing Zones
     |    +-- Corp    (private, connected to hub)
     |    +-- Online  (internet-facing)
     +-- Sandbox
     +-- Decommissioned</pre>
<p>Policies at the intermediate root (allowed regions, diagnostic settings to Log Analytics, Defender for Cloud on), stricter ones at Corp (deny public IPs, require Private Endpoints). Deploy it with the ALZ Bicep or Terraform (AVM) modules.</p>
<pre>az account management-group create --name corp --parent landingzones
az account management-group subscription add --name corp --subscription sub-payments-prod</pre>`,
    diagram: { title: 'Azure hierarchy', flow: ['Entra tenant', 'Root mgmt group', 'Landing Zones MG', 'Subscription', 'Resource group', 'Resource'] },
    tips: ['Subscriptions as scale/billing units; subscription vending', 'Policy and RBAC inherited from management groups', 'Know the CAF landing zone layout'],
    tags: ['governance']
  },
  {
    id: 'azure-002',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: false,
    q: 'Azure RBAC vs Azure Policy vs Entra ID roles: what is the difference? Give examples of each.',
    a: `<table><tr><th></th><th>Azure RBAC</th><th>Azure Policy</th><th>Entra ID roles</th></tr>
<tr><td>Question it answers</td><td><b>Who</b> can do <b>what</b> on which scope</td><td><b>What state</b> resources must be in, regardless of who</td><td>Who can administer the <b>directory</b> (users, groups, apps)</td></tr>
<tr><td>Scope</td><td>MG, subscription, RG, resource</td><td>MG, subscription, RG</td><td>Tenant or administrative units</td></tr>
<tr><td>Example</td><td>Contributor on rg-payments for the payments team group; Key Vault Secrets User for an app's managed identity</td><td>Deny VMs outside westeurope; require tag CostCenter; deploy diagnostic settings if missing</td><td>Global Administrator, Application Administrator, User Administrator</td></tr></table>
<h4>Azure Policy effects</h4>
<ul>
<li><code>Deny</code>, <code>Audit</code>, <code>Append</code>/<code>Modify</code> (e.g. add tags, enforce TLS settings), <code>DeployIfNotExists</code> (remediation using a managed identity), <code>AuditIfNotExists</code>, <code>DenyAction</code> (block deletes), <code>Manual</code>.</li>
<li>Group policies into <b>initiatives</b> (e.g. Microsoft cloud security benchmark, CIS, ISO 27001); exemptions with expiry dates.</li>
<li>Policy evaluates on create/update and periodically for compliance; remediation tasks fix existing resources.</li>
</ul>
<h4>RBAC details</h4>
<ul>
<li>RBAC is additive. <b>Deny assignments</b> exist but are only created by Azure (deployment stacks, managed apps).</li>
<li>Control-plane actions vs <b>dataActions</b>: Owner on a storage account doesn't automatically read blobs when using Entra auth; you need Storage Blob Data Reader.</li>
<li>Use <b>PIM</b> (Privileged Identity Management) for just-in-time elevation with approval and justification. No standing Owner.</li>
<li>Role assignment conditions (ABAC) for storage, and constrained delegation of the User Access Administrator role.</li>
</ul>
<pre>az role assignment create --assignee-object-id $GROUP_ID --assignee-principal-type Group \\
  --role "Contributor" --scope /subscriptions/$SUB/resourceGroups/rg-payments
az policy assignment create --name allowed-locations --scope /providers/Microsoft.Management/managementGroups/corp \\
  --policy e56962a6-4747-49cd-b67b-bf8b01975c4c --params '{"listOfAllowedLocations":{"value":["westeurope","northeurope"]}}'</pre>`,
    tips: ['RBAC = who, Policy = what state', 'Control-plane vs data-plane roles', 'PIM for just-in-time access'],
    tags: ['governance', 'iam', 'security']
  },
  {
    id: 'azure-003',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: false,
    q: 'System-assigned vs user-assigned managed identities: how do they work and when do you use each?',
    a: `<p>A managed identity is a service principal in Entra ID whose credentials Azure manages and rotates. Code gets tokens from the local endpoint (IMDS at <code>169.254.169.254</code>, or <code>IDENTITY_ENDPOINT</code> in App Service/Functions). <code>DefaultAzureCredential</code> in the Azure SDKs handles it.</p>
<table><tr><th></th><th>System-assigned</th><th>User-assigned</th></tr>
<tr><td>Lifecycle</td><td>Tied to the resource; deleted with it</td><td>Standalone resource</td></tr>
<tr><td>Sharing</td><td>One resource only</td><td>Many resources can share it</td></tr>
<tr><td>Pre-provisioning</td><td>Exists only after the resource is created</td><td>Create first, grant RBAC, then create resources (no chicken-and-egg problem)</td></tr>
<tr><td>Typical use</td><td>A single VM or Function accessing Key Vault</td><td>VMSS / scale-out sets, AKS workload identity, blue/green slots, IaC where RBAC must exist before deployment</td></tr></table>
<p><b>Why user-assigned is often preferred in enterprises:</b> RBAC propagation can take minutes, and with system-assigned identities a freshly created resource starts failing until its role assignment propagates. A UAMI created and authorised in an earlier pipeline stage avoids that. It also survives resource recreation, so role assignments don't churn.</p>
<p><b>Caveats:</b> tokens are cached for up to 24 h, so revoked RBAC can take time to take effect. Managed identities can't be used across tenants directly (use federated credentials on an app registration). Limit who can assign a UAMI to resources (the Managed Identity Operator role), because whoever attaches it gets its permissions.</p>
<pre>az identity create -g rg-app -n id-orders-api
az role assignment create --assignee-object-id $(az identity show -g rg-app -n id-orders-api --query principalId -o tsv) \\
  --assignee-principal-type ServicePrincipal --role "Key Vault Secrets User" --scope $KV_ID
az webapp identity assign -g rg-app -n orders-api --identities $UAMI_ID</pre>`,
    tips: ['UAMI avoids RBAC propagation race conditions', 'DefaultAzureCredential', 'Managed Identity Operator role is sensitive'],
    tags: ['iam', 'security']
  },
  {
    id: 'azure-004',
    cat: 'azure',
    level: 'mid',
    cloud: 'azure',
    scenario: false,
    q: 'Explain VNets, NSGs and Application Security Groups. How do NSG rules get evaluated?',
    a: `<ul>
<li><b>VNet</b>: regional, spans all availability zones in the region. Subnets are also regional (unlike AWS, where subnets are per AZ). Azure reserves 5 IPs per subnet.</li>
<li><b>NSG</b>: stateful L3/L4 rules (priority 100-4096, lower number = evaluated first, first match wins). Can be attached to a <b>subnet</b> and/or a <b>NIC</b>.</li>
<li><b>Evaluation:</b> inbound traffic hits the subnet NSG first, then the NIC NSG; outbound runs NIC first, then subnet. Traffic must be allowed by <b>both</b> if both exist.</li>
<li>Default rules (65000+): allow VNet-to-VNet (which includes peered VNets and on-prem via gateway), allow AzureLoadBalancer inbound, deny all other inbound; allow outbound to the internet.</li>
<li><b>Service tags</b> (<code>Storage.WestEurope</code>, <code>AzureMonitor</code>, <code>AzureCloud</code>) replace hard-coded Microsoft IP ranges.</li>
<li><b>Application Security Groups</b>: logical groups of NICs (e.g. asg-web, asg-api). Rules like "asg-web to asg-api on 8443" work without IPs, similar to AWS SG referencing.</li>
</ul>
<pre>az network nsg rule create -g rg-net --nsg-name nsg-app -n allow-web-to-api \\
  --priority 200 --direction Inbound --access Allow --protocol Tcp \\
  --source-asgs asg-web --destination-asgs asg-api --destination-port-ranges 8443</pre>
<p><b>Ops tips:</b> NSG flow logs are being retired in favour of <b>VNet flow logs</b> (traffic analytics in Log Analytics). Network Watcher <i>IP flow verify</i> and <i>effective security rules</i> show exactly which rule allowed or blocked a flow. Note that the default allow-VNet rule is broad; in zero-trust designs add an explicit deny-VNet-inbound at priority 4000 and allow only what's needed. Also, outbound internet "default outbound access" is being retired for new VNets, so plan explicit egress (NAT Gateway or Firewall).</p>`,
    tips: ['Both subnet and NIC NSGs must allow', 'ASGs for IP-less micro-segmentation', 'Default outbound access retirement'],
    tags: ['networking', 'security']
  },
  {
    id: 'azure-005',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: false,
    q: 'Design a hub-spoke network on Azure. How do VNet peering, Azure Firewall, UDRs and Virtual WAN fit together?',
    a: `<h4>Hub-spoke (customer-managed)</h4>
<ul>
<li><b>Hub VNet</b> (Connectivity subscription): Azure Firewall (Premium for TLS inspection/IDPS), VPN/ExpressRoute gateways, Azure Bastion, DNS Private Resolver.</li>
<li><b>Spokes</b>: one per workload/environment, peered to the hub. Peering is <b>non-transitive</b>: spoke A can't reach spoke B through the hub unless traffic is routed through an NVA or the firewall.</li>
<li><b>UDRs</b> on spoke subnets: <code>0.0.0.0/0</code> to the firewall private IP (forced tunnelling). Spoke-to-spoke traffic goes through the firewall for inspection. Disable gateway route propagation on spoke route tables so on-prem routes don't bypass the firewall.</li>
<li>Peering settings: hub <code>allowGatewayTransit</code>, spoke <code>useRemoteGateways</code> so spokes use the hub's ExpressRoute.</li>
<li>Private DNS zones (privatelink.*) linked to the hub; the DNS Private Resolver handles on-prem conditional forwarding.</li>
</ul>
<h4>Virtual WAN alternative</h4>
<p>Microsoft-managed hubs with built-in transitive routing between spokes, branches (SD-WAN), VPN and ExpressRoute, plus <b>routing intent</b> to send all private/internet traffic through a secured hub (Azure Firewall). Better for many regions and branches. Less control over hub internals, and some services (e.g. certain NVAs) are constrained.</p>
<h4>Numbers</h4>
<ul><li>Peering: 500 peerings per VNet (more with Azure Virtual Network Manager). Data is charged about $0.01/GB each way in-region, more globally.</li><li>Azure Firewall Standard about $1.25/h + $0.016/GB; Premium higher. Consider one firewall per region.</li></ul>
<p>Manage peerings and security admin rules at scale with <b>Azure Virtual Network Manager</b> (connectivity configurations for hub-spoke or mesh, plus security admin rules that override NSGs).</p>`,
    diagram: { title: 'Hub-spoke', flow: [['Spoke A', 'Spoke B'], 'UDR 0.0.0.0/0', 'Hub: Azure Firewall', ['ExpressRoute GW', 'Internet']] },
    tips: ['Peering is non-transitive; route through the firewall', 'UDR + disable gateway route propagation', 'Know when to choose Virtual WAN'],
    tags: ['networking', 'architecture']
  },
  {
    id: 'azure-006',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: true,
    q: 'An app in a spoke VNet can\'t connect to Azure SQL after you added a Private Endpoint and disabled public access. It worked from your laptop before. Troubleshoot.',
    a: `<p>This is almost always <b>DNS</b>.</p>
<h4>How Private Endpoint DNS should work</h4>
<p><code>myserver.database.windows.net</code> is a CNAME to <code>myserver.privatelink.database.windows.net</code>, which must resolve to the <b>private IP</b> (e.g. 10.1.4.5) through a private DNS zone <code>privatelink.database.windows.net</code> linked to the VNet that is doing the resolution.</p>
<h4>Checklist</h4>
<ol>
<li>From the app (Kudu console, a VM, or a debug pod): <code>nslookup myserver.database.windows.net</code>. If it returns a public IP, DNS is wrong.</li>
<li>Is the private DNS zone <b>linked to the VNet</b> the app's DNS resolution happens in? In hub-spoke with custom DNS servers or DNS Private Resolver, the zone must be linked to the hub VNet where the resolver lives, and spokes must use that resolver.</li>
<li>Does the A record exist? A Private Endpoint DNS zone group automates this. Policy (<code>DeployIfNotExists</code>) usually creates zone groups in the central zone.</li>
<li>Custom DNS servers on-prem: conditional forwarder for <code>database.windows.net</code> to the DNS Private Resolver inbound endpoint (not to <code>168.63.129.16</code> directly from on-prem; that address only works from inside Azure).</li>
<li>Duplicate private DNS zones (one per spoke) cause split-brain. Centralise.</li>
<li>Network path: NSG on the PE subnet (network policies for PEs must be enabled for NSG/UDR to apply), UDRs sending traffic to a firewall that doesn't allow 1433, or asymmetric routing through the firewall.</li>
<li>App Service / Functions need <b>VNet integration</b> to reach the PE at all, and <code>WEBSITE_VNET_ROUTE_ALL</code> / route all enabled.</li>
<li>Azure SQL connection policy: with Redirect, clients also need ports 11000-11999 to the PE.</li>
</ol>
<pre>az network private-dns link vnet list -g rg-dns -z privatelink.database.windows.net -o table
az network private-endpoint dns-zone-group list -g rg-app --endpoint-name pe-sql
az network watcher test-connectivity ...   # or Connection troubleshoot</pre>`,
    diagram: { title: 'Correct PE resolution', flow: ['App (spoke)', 'DNS Private Resolver', 'privatelink zone', 'Private IP 10.1.4.5', 'Azure SQL PE'] },
    tips: ['Lead with DNS: CNAME to privatelink zone', 'Central private DNS zones linked to the hub', '168.63.129.16 is only reachable from Azure'],
    tags: ['troubleshooting', 'networking', 'dns']
  },
  {
    id: 'azure-007',
    cat: 'azure',
    level: 'mid',
    cloud: 'azure',
    scenario: false,
    q: 'Application Gateway vs Front Door vs Azure Load Balancer vs Traffic Manager: when do you use which?',
    a: `<table><tr><th>Service</th><th>Layer / scope</th><th>Key features</th><th>Use when</th></tr>
<tr><td>Azure Load Balancer</td><td>L4, regional (cross-region tier available)</td><td>TCP/UDP, HA ports, zone-redundant, very low latency</td><td>Non-HTTP traffic, NVAs, internal LBs, AKS Services of type LoadBalancer</td></tr>
<tr><td>Application Gateway (v2)</td><td>L7, regional</td><td>Path/host routing, TLS termination, WAF, autoscaling, private frontends</td><td>Regional web apps, internal L7 in a VNet, AGIC / Application Gateway for Containers in AKS</td></tr>
<tr><td>Front Door (Standard/Premium)</td><td>L7, global anycast edge</td><td>Global HTTP load balancing, CDN caching, WAF, Private Link origins (Premium), fast failover</td><td>Global or multi-region web apps and APIs, edge security</td></tr>
<tr><td>Traffic Manager</td><td>DNS-based, global</td><td>Priority, weighted, performance, geographic, multivalue routing</td><td>Non-HTTP global failover, or when you need DNS-level steering only</td></tr></table>
<h4>Common combos</h4>
<ul>
<li><b>Front Door + Private Link to an internal App Gateway or App Service</b>: global edge WAF with private origins (lock origins to Front Door with Private Link or the <code>X-Azure-FDID</code> header check and the AzureFrontDoor.Backend service tag).</li>
<li>Front Door to App Gateway in each region (regional WAF + path routing into AKS).</li>
<li>Traffic Manager for TCP-level multi-region failover; cross-region Load Balancer for global L4 with static anycast IP.</li>
</ul>
<p>Failover speed: Front Door reacts in seconds (health probes, no DNS caching), while Traffic Manager depends on DNS TTL (set to 30-60 s, but clients may cache longer).</p>`,
    tips: ['Classify by L4/L7 and regional/global', 'Lock origins to Front Door', 'DNS TTL caveat with Traffic Manager'],
    tags: ['networking', 'load-balancing']
  },
  {
    id: 'azure-008',
    cat: 'azure',
    level: 'expert',
    cloud: 'azure',
    scenario: false,
    q: 'AKS networking: kubenet vs Azure CNI vs Azure CNI Overlay vs Cilium. How do you choose, and how do you plan IPs?',
    a: `<table><tr><th>Model</th><th>Pod IPs</th><th>Pros</th><th>Cons</th></tr>
<tr><td>kubenet</td><td>Private pod CIDR, NAT through node; UDRs per node</td><td>Saves VNet IPs</td><td>400-node limit, UDR management, no Windows, extra hop. <b>Being retired (March 2028)</b>, so don't choose it for new clusters</td></tr>
<tr><td>Azure CNI (flat / node subnet)</td><td>VNet IPs for every pod, pre-allocated per node (max-pods)</td><td>Pods directly routable from on-prem/peered VNets</td><td>IP-hungry: 50 nodes x 30 pods = 1,500+ IPs reserved</td></tr>
<tr><td>Azure CNI with dynamic pod IP allocation</td><td>VNet IPs from a separate pod subnet, allocated in batches</td><td>Better utilisation, separate NSG/policy for pods</td><td>Still uses VNet space</td></tr>
<tr><td><b>Azure CNI Overlay</b></td><td>Pods from a private overlay CIDR (e.g. 10.244.0.0/16), nodes from the VNet</td><td>Scales to 5,000 nodes / 250 pods per node, conserves IPs, no UDRs</td><td>Pods not directly routable from outside (SNAT to node IP), use ingress/LB</td></tr>
<tr><td>Azure CNI powered by Cilium</td><td>Overlay or VNet mode, eBPF dataplane</td><td>Fast network policy, no kube-proxy iptables, Hubble observability via Advanced Container Networking Services</td><td>Linux only (mostly), newer</td></tr></table>
<p><b>Default recommendation in 2026:</b> Azure CNI Overlay with the Cilium dataplane. Choose flat Azure CNI only if something outside the cluster must reach pod IPs directly.</p>
<h4>IP planning</h4>
<ul>
<li>Node subnet: (max nodes + surge nodes during upgrade) per node pool, e.g. a /22.</li>
<li>Service CIDR and pod overlay CIDR must not overlap with the VNet, peered VNets, or on-prem.</li>
<li>Egress: <code>outboundType</code> = <code>userDefinedRouting</code> to Azure Firewall, or a managed NAT Gateway (avoids LB SNAT port exhaustion).</li>
</ul>
<pre>az aks create -g rg-aks -n aks-prod --network-plugin azure --network-plugin-mode overlay \\
  --network-dataplane cilium --pod-cidr 10.244.0.0/16 --vnet-subnet-id $SUBNET \\
  --outbound-type userDefinedRouting --zones 1 2 3 \\
  --enable-oidc-issuer --enable-workload-identity --tier standard</pre>`,
    tips: ['kubenet retirement', 'Overlay + Cilium as the modern default', 'Plan for upgrade surge nodes in the subnet'],
    tags: ['aks', 'kubernetes', 'networking']
  },
  {
    id: 'azure-009',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: false,
    q: 'How does Microsoft Entra Workload ID work on AKS, and why did it replace pod-managed identity?',
    a: `<p><b>Microsoft Entra Workload ID</b> uses OIDC <b>federated identity credentials</b>. It replaced AAD pod-managed identity (deprecated), which intercepted IMDS calls through NMI DaemonSet pods: fragile, slow, and with security concerns.</p>
<h4>Flow</h4>
<ol>
<li>Enable the cluster OIDC issuer and the workload identity add-on (<code>--enable-oidc-issuer --enable-workload-identity</code>).</li>
<li>Create a user-assigned managed identity (or an app registration) and add a <b>federated credential</b>: issuer = cluster OIDC URL, subject = <code>system:serviceaccount:payments:api</code>, audience = <code>api://AzureADTokenExchange</code>.</li>
<li>Annotate the Kubernetes ServiceAccount with <code>azure.workload.identity/client-id</code> and label the pod <code>azure.workload.identity/use: "true"</code>.</li>
<li>A mutating webhook injects <code>AZURE_CLIENT_ID</code>, <code>AZURE_TENANT_ID</code>, <code>AZURE_FEDERATED_TOKEN_FILE</code> and the projected token. The Azure Identity SDK exchanges it for an Entra access token.</li>
</ol>
<pre>az identity federated-credential create --name aks-payments-api \\
  --identity-name id-payments-api -g rg-app \\
  --issuer $(az aks show -g rg-aks -n aks-prod --query oidcIssuerProfile.issuerUrl -o tsv) \\
  --subject system:serviceaccount:payments:api --audience api://AzureADTokenExchange</pre>
<p><b>Notes:</b> there's a limit of 20 federated credentials per identity, and blue/green clusters each need their own credential (different issuer). Token propagation can take a few seconds after creation. The same mechanism federates GitHub Actions and Azure DevOps (workload identity federation service connections) with no secrets. It's equivalent to AWS IRSA and GKE Workload Identity.</p>`,
    diagram: { title: 'Workload ID flow', flow: ['Pod SA token', 'Entra token exchange', 'Federated credential', 'Access token', 'Key Vault / Storage'] },
    tips: ['Federated credentials (issuer + subject + audience)', 'Pod-managed identity is deprecated', 'Same pattern for CI federation'],
    tags: ['aks', 'iam', 'security']
  },
  {
    id: 'azure-010',
    cat: 'azure',
    level: 'mid',
    cloud: 'azure',
    scenario: false,
    q: 'How do App Service deployment slots work, and what are the gotchas when swapping?',
    a: `<ul>
<li>Slots (Standard tier and above: 5 on Standard, 20 on Premium) are live apps with their own hostnames (<code>app-staging.azurewebsites.net</code>) on the same App Service plan.</li>
<li><b>Swap</b> exchanges routing between slots with no cold start in prod: Azure first applies the target slot's settings to the source, <b>warms up</b> the instances (hits <code>/</code> or the paths in <code>applicationInitialization</code>), and then switches the routing.</li>
<li><b>Swap with preview</b> (multi-phase): apply settings, validate, then complete or cancel.</li>
<li><b>Auto-swap</b> for continuous deployment to staging; <b>Traffic routing</b> (testing in production) sends x% of users to a slot via the <code>x-ms-routing-name</code> cookie.</li>
</ul>
<h4>Gotchas</h4>
<ul>
<li><b>Sticky settings</b> ("deployment slot setting") stay with the slot: e.g. a staging DB connection string. Non-sticky settings move with the code. Getting this wrong points prod code at the staging DB.</li>
<li>Managed identity is per slot. Grant RBAC (Key Vault, SQL) to both slots' identities, or use a shared user-assigned identity.</li>
<li>Slots share the plan's compute. A load test against staging hurts production.</li>
<li>Database schema changes must be backward compatible (expand/contract), because after a swap the old code can still be swapped back.</li>
<li>Rollback = swap again (fast, but the old instances are cold if they've been recycled).</li>
<li>Some settings, such as VNet integration and certificate bindings, behave differently between slots; check the docs list of swapped vs not-swapped settings.</li>
</ul>
<pre>az webapp deployment slot swap -g rg-web -n shop --slot staging --target-slot production
az webapp traffic-routing set -g rg-web -n shop --distribution staging=10</pre>`,
    tips: ['Sticky vs swapped settings', 'Warm-up via applicationInitialization', 'Expand/contract DB changes for safe rollback'],
    tags: ['deployment', 'paas']
  },
  {
    id: 'azure-011',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: false,
    q: 'Azure Functions hosting plans: Consumption vs Flex Consumption vs Premium vs Dedicated vs Container Apps. Which and why?',
    a: `<table><tr><th>Plan</th><th>Scaling</th><th>Cold start</th><th>VNet</th><th>Notes</th></tr>
<tr><td>Consumption (legacy, Windows)</td><td>Event-driven, up to 200 instances</td><td>Yes</td><td>No</td><td>5-10 min timeout. Linux Consumption is being retired; move to Flex</td></tr>
<tr><td><b>Flex Consumption</b></td><td>Per-function scaling, up to 1,000 instances, concurrency-based</td><td>Mitigated with always-ready instances</td><td>Yes</td><td>The modern serverless default, Linux, pay-per-use, choice of instance memory</td></tr>
<tr><td>Premium (EP1-EP3)</td><td>Event-driven with pre-warmed instances</td><td>No (always-ready)</td><td>Yes</td><td>Unlimited duration, larger instances, minimum 1 instance billed always</td></tr>
<tr><td>Dedicated (App Service plan)</td><td>Manual/autoscale</td><td>No (Always On)</td><td>Yes</td><td>Use existing App Service capacity, predictable cost</td></tr>
<tr><td>Container Apps</td><td>KEDA-based</td><td>Scale-to-zero possible</td><td>Yes</td><td>Functions in containers alongside microservices</td></tr></table>
<h4>Senior considerations</h4>
<ul>
<li><b>Durable Functions</b> for orchestration (fan-out/fan-in, human approval, sagas). The storage backend (Azure Storage, Netherite, MSSQL, Durable Task Scheduler) affects throughput.</li>
<li>Use identity-based connections (<code>AzureWebJobsStorage__accountName</code> + managed identity) instead of connection strings.</li>
<li>Set <code>maxConcurrentCalls</code>/batch sizes on Service Bus triggers and protect downstream databases.</li>
<li>Run-from-package deployment; deployment slots on Premium/Dedicated.</li>
<li>Application Insights sampling to keep telemetry costs under control.</li>
</ul>`,
    tips: ['Flex Consumption is the new default', 'Premium for no cold start + VNet', 'Durable Functions for orchestration'],
    tags: ['serverless', 'functions']
  },
  {
    id: 'azure-012',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: false,
    q: 'Service Bus vs Event Grid vs Event Hubs: compare them and give a use case for each.',
    a: `<table><tr><th></th><th>Service Bus</th><th>Event Grid</th><th>Event Hubs</th></tr>
<tr><td>Category</td><td>Enterprise <b>message broker</b> (commands)</td><td><b>Event routing</b> (discrete reactive events)</td><td><b>Event streaming</b> (telemetry, big data)</td></tr>
<tr><td>Model</td><td>Queues + topics/subscriptions, pull</td><td>Push to handlers (webhooks, Functions, queues), MQTT broker, pull delivery on namespaces</td><td>Partitioned log, consumer groups, Kafka protocol endpoint</td></tr>
<tr><td>Ordering</td><td>FIFO with <b>sessions</b></td><td>No</td><td>Per partition</td></tr>
<tr><td>Delivery</td><td>At-least-once (peek-lock) or at-most-once (receive and delete); duplicate detection; transactions</td><td>At-least-once with retries (24 h) and dead-letter to storage</td><td>At-least-once; consumer checkpoints offsets</td></tr>
<tr><td>Retention</td><td>Until consumed (TTL), DLQ built in</td><td>Retries only</td><td>1-90 days (Premium/Dedicated), Capture to ADLS</td></tr>
<tr><td>Use case</td><td>Order processing, payments, workflows needing ordering/transactions</td><td>Blob created triggers processing; resource events to automation</td><td>IoT telemetry, clickstream, log ingestion to Stream Analytics/Databricks/Fabric</td></tr></table>
<h4>Senior details</h4>
<ul>
<li>Service Bus Premium: dedicated messaging units, VNet/Private Endpoints, geo-replication, messages up to 100 MB. Lock duration and <code>MaxDeliveryCount</code> (default 10) before dead-lettering.</li>
<li>Event Hubs throughput: Standard 1 MB/s in per throughput unit, auto-inflate; partitions fixed at creation on Standard (plan ahead, e.g. 32).</li>
<li>Common pattern: Event Grid notifies "file arrived", a Function puts work onto Service Bus, workers process with sessions per customer.</li>
</ul>`,
    diagram: { title: 'Typical combo', flow: ['Blob created', 'Event Grid', 'Function', 'Service Bus queue', 'Workers (sessions)'] },
    tips: ['Messages (commands) vs events vs streams', 'Service Bus sessions for ordering', 'Event Hubs has a Kafka endpoint'],
    tags: ['messaging']
  },
  {
    id: 'azure-013',
    cat: 'azure',
    level: 'expert',
    cloud: 'azure',
    scenario: false,
    q: 'Explain the five Cosmos DB consistency levels and how partitioning affects cost and performance.',
    a: `<table><tr><th>Level</th><th>Guarantee</th><th>Cost / latency</th><th>Use</th></tr>
<tr><td>Strong</td><td>Linearisable reads; always the latest committed write</td><td>Highest; reads cost 2x RU; multi-region writes not allowed</td><td>Financial balances (single write region)</td></tr>
<tr><td>Bounded staleness</td><td>Reads lag by at most K versions or T time, in order</td><td>High</td><td>Near-strong across regions with a known lag bound</td></tr>
<tr><td><b>Session</b> (default)</td><td>Read-your-writes, monotonic reads within a client session token</td><td>Low</td><td>Most user-centric apps</td></tr>
<tr><td>Consistent prefix</td><td>Never see out-of-order writes, but may be stale</td><td>Low</td><td>Feeds, timelines</td></tr>
<tr><td>Eventual</td><td>No ordering guarantee</td><td>Lowest</td><td>Counters, likes, non-critical reads</td></tr></table>
<h4>Partitioning</h4>
<ul>
<li>Data is spread across physical partitions by <b>partition key</b> hash. Each physical partition is limited to <b>10,000 RU/s</b> and 50 GB; a logical partition (one key value) maxes at 20 GB.</li>
<li>Provisioned RU/s are divided evenly across physical partitions. A hot key throttles (HTTP 429) even if total RU/s look fine, the same pattern as DynamoDB.</li>
<li>Choose high-cardinality keys used in most queries (tenantId + userId via <b>hierarchical partition keys</b>). Cross-partition queries fan out and cost more RU.</li>
<li>Cost levers: autoscale (scales between 10% and 100% of max), serverless for spiky dev, indexing policy (exclude unused paths to cut write RU), point reads (1 KB = 1 RU) instead of queries, TTL, and integrated cache.</li>
</ul>
<pre>az cosmosdb sql container create -a cosmos-orders -g rg-data -d shop -n orders \\
  --partition-key-path /customerId --max-throughput 20000   # autoscale
az cosmosdb update -n cosmos-orders -g rg-data --default-consistency-level Session</pre>
<p>Multi-region writes give 99.999% availability; conflict resolution is last-writer-wins on <code>_ts</code> by default, or a custom stored procedure.</p>`,
    tips: ['Session is the default and the usual right answer', 'Physical partition limit 10k RU/s causes hot-partition 429s', 'Hierarchical partition keys'],
    tags: ['databases', 'cosmosdb']
  },
  {
    id: 'azure-014',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: false,
    q: 'Show how you would structure a multi-stage Azure DevOps YAML pipeline with environments, approvals and templates.',
    a: `<ul>
<li><b>Stages</b> (Build, Dev, Staging, Prod), then <b>jobs</b>, then <b>steps</b>. <b>Deployment jobs</b> target <b>Environments</b>, which carry approvals and checks (manual approval, business hours, Azure Monitor alert gates, required template, exclusive lock), plus deployment history.</li>
<li><b>Templates</b> (stage/job/step) in a central repo, referenced with <code>resources.repositories</code> and pinned to a tag. Use <code>extends</code> templates plus a "required template" check on prod environments so only approved pipeline shapes can deploy.</li>
<li>Service connections using <b>workload identity federation</b> (no secrets), scoped to a resource group, with their own approvals.</li>
<li>Variable groups linked to Key Vault, and runtime parameters.</li>
</ul>
<pre>trigger: { branches: { include: [main] } }
resources:
  repositories:
    - repository: templates
      type: git
      name: platform/pipeline-templates
      ref: refs/tags/v3.2.0
stages:
- stage: Build
  jobs:
  - template: jobs/docker-build.yml@templates
    parameters: { image: orders-api }
- stage: Staging
  dependsOn: Build
  jobs:
  - deployment: DeployStaging
    environment: orders-staging
    strategy:
      runOnce:
        deploy:
          steps:
          - template: steps/helm-deploy.yml@templates
            parameters: { serviceConnection: sc-aks-staging }
- stage: Prod
  dependsOn: Staging
  condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
  jobs:
  - deployment: DeployProd
    environment: orders-prod     # approvals + checks configured here
    strategy:
      canary:
        increments: [10, 50]
        deploy:
          steps:
          - template: steps/helm-deploy.yml@templates</pre>
<p>Also mention: branch policies (PR build validation, minimum reviewers), Managed DevOps Pools or VMSS agents in your VNet for private resources, and pipeline caching. Note that runtime expressions use <code>$[ ]</code>, compile-time template expressions use double braces with a dollar sign, and macros use <code>$( )</code>.</p>`,
    diagram: { title: 'Pipeline stages', flow: ['Build', 'Dev', 'Staging', 'Approval check', 'Prod (canary)'] },
    tips: ['Approvals live on Environments, not in YAML', 'extends templates + required template check for governance', 'Workload identity federation service connections'],
    tags: ['cicd', 'azure-devops']
  },
  {
    id: 'azure-015',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: false,
    q: 'Bicep vs ARM templates vs Terraform on Azure: how do they compare, and how do you safely deploy infrastructure changes?',
    a: `<ul>
<li><b>ARM JSON</b>: the native deployment language, verbose. Every Azure deployment is ARM underneath.</li>
<li><b>Bicep</b>: a DSL that transpiles to ARM. Day-0 support for new resource types and API versions, no state file (Azure is the state), modules, Bicep registry (ACR), <code>.bicepparam</code> files, and Azure Verified Modules.</li>
<li><b>Terraform</b> (azurerm/azapi): multi-cloud, a state file (remote in a storage account with blob lease locking), a huge ecosystem, plan output. The azapi provider covers new features quickly.</li>
</ul>
<h4>Safe deployment</h4>
<ul>
<li><b>What-if</b> before every deployment (the Bicep equivalent of terraform plan), posted to the PR:
<pre>az deployment group what-if -g rg-app -f main.bicep -p prod.bicepparam
az deployment group create  -g rg-app -f main.bicep -p prod.bicepparam --mode Incremental</pre></li>
<li>Use <b>Incremental</b> mode. Complete mode deletes anything not in the template. For managed cleanup, use <b>deployment stacks</b> (<code>az stack group create --action-on-unmanage deleteResources --deny-settings-mode denyWriteAndDelete</code>), which also protect resources from out-of-band edits.</li>
<li>Resource locks (CanNotDelete) on critical resources such as DNS zones and Key Vaults; Key Vault soft delete + purge protection.</li>
<li>Lint with <code>bicep lint</code> and PSRule for Azure in CI; Azure Policy as the runtime guardrail.</li>
</ul>
<pre>param location string = resourceGroup().location
param env string
resource kv 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: 'kv-orders-&#36;{env}'
  location: location
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enablePurgeProtection: true
    publicNetworkAccess: 'Disabled'
  }
}</pre>
<p><b>My choice:</b> Terraform in multi-cloud enterprises; Bicep for Azure-only shops that want zero state management and day-0 features.</p>`,
    tips: ['what-if is the plan equivalent', 'Deployment stacks for lifecycle + deny settings', 'Never Complete mode at RG scope without care'],
    tags: ['iac', 'bicep', 'terraform']
  },
  {
    id: 'azure-016',
    cat: 'azure',
    level: 'mid',
    cloud: 'azure',
    scenario: false,
    q: 'Availability sets vs availability zones vs VM Scale Sets: what SLAs do they give and when do you use each?',
    a: `<table><tr><th>Option</th><th>Protects against</th><th>VM SLA</th></tr>
<tr><td>Single VM, Premium SSD</td><td>Nothing structural</td><td>99.9%</td></tr>
<tr><td>Availability set</td><td>Rack (fault domain: up to 3) and planned maintenance (update domain: up to 20) failures <b>within one datacenter</b></td><td>99.95%</td></tr>
<tr><td>Availability zones</td><td>An entire datacenter failure (physically separate zones with independent power, cooling, network)</td><td>99.99%</td></tr>
<tr><td>VMSS Flexible orchestration</td><td>Spreads across zones and/or fault domains, autoscaling, mixed Spot/regular</td><td>Inherits zone SLA</td></tr></table>
<ul>
<li>Use <b>zones</b> for anything new in regions that support them. Zone-redundant services (Standard LB, App Gateway v2, ZRS storage, zone-redundant SQL) complement zonal VMs.</li>
<li>Availability sets remain for regions without zones, or legacy apps needing low latency inside one datacenter.</li>
<li>Cross-zone latency is typically under 2 ms round trip; chatty synchronous workloads may need proximity placement groups (but those reduce resilience).</li>
<li>Zone numbers are <b>logical per subscription</b>: zone 1 in subscription A may be a different datacenter from zone 1 in subscription B. This matters for cross-subscription architectures (check the availability zone peers API).</li>
</ul>
<pre>az vmss create -g rg-web -n vmss-web --orchestration-mode Flexible --zones 1 2 3 \\
  --image Ubuntu2204 --instance-count 3 --platform-fault-domain-count 1</pre>`,
    tips: ['Quote the SLAs: 99.9 / 99.95 / 99.99', 'Logical zone mapping per subscription', 'VMSS Flex as the default'],
    tags: ['ha', 'compute']
  },
  {
    id: 'azure-017',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: true,
    q: 'Your Log Analytics bill has tripled and queries are slow. How do you design and optimise Azure Monitor, Log Analytics and Application Insights?',
    a: `<h4>Find the cost</h4>
<pre>Usage
| where TimeGenerated &gt; ago(30d) and IsBillable
| summarize GB = sum(Quantity) / 1000 by DataType
| sort by GB desc</pre>
<p>Typical offenders: <code>ContainerLogV2</code> from chatty AKS pods, <code>AzureDiagnostics</code> with everything enabled, App Insights dependency/request telemetry without sampling, verbose Firewall logs, and Defender data.</p>
<h4>Reduce</h4>
<ul>
<li><b>Data collection rules (DCRs)</b> with ingestion-time transformations (KQL) to drop or trim columns and rows before they're billed.</li>
<li><b>Table plans</b>: move high-volume, rarely queried tables (e.g. container debug logs, firewall flows) to the <b>Basic</b> or <b>Auxiliary</b> logs plan (much cheaper ingestion, limited query features); keep Analytics for alerting data.</li>
<li>Per-table retention; archive (up to 12 years) instead of long interactive retention.</li>
<li><b>Commitment tiers</b> (100 GB/day and up) for 15-30% discounts once volume is stable; use a dedicated cluster when above about 500 GB/day.</li>
<li>App Insights: adaptive/fixed sampling (keep 10-20% of successful requests, 100% of failures), and drop health-probe telemetry with a telemetry processor. Use a workspace-based App Insights resource.</li>
<li>AKS: Container Insights cost presets, filter namespaces like kube-system, and use Managed Prometheus for metrics instead of logging metrics.</li>
</ul>
<h4>Design</h4>
<ul>
<li>A few central workspaces (per region / data-residency boundary) rather than hundreds. RBAC by resource-context (users see logs of resources they can access) or table-level RBAC.</li>
<li>Diagnostic settings enforced through Azure Policy (<code>DeployIfNotExists</code>).</li>
<li>Alerting: metric alerts for fast signals, log search alerts for complex ones, action groups to ITSM/PagerDuty, and <b>alert processing rules</b> for maintenance suppression.</li>
<li>Fast queries: filter on <code>TimeGenerated</code> first, use <code>has</code> over <code>contains</code>, and project early.</li>
</ul>`,
    tips: ['Usage table to find top data types', 'Basic/Auxiliary plans and DCR transformations', 'App Insights sampling'],
    tags: ['observability', 'cost', 'troubleshooting']
  },
  {
    id: 'azure-018',
    cat: 'azure',
    level: 'senior',
    cloud: 'azure',
    scenario: false,
    q: 'How do you secure Key Vault and Azure SQL for a production workload, and what are the Azure SQL HA options?',
    a: `<h4>Key Vault</h4>
<ul>
<li><b>RBAC authorisation model</b> (not legacy access policies): Key Vault Secrets User for apps, Key Vault Administrator via PIM only.</li>
<li>Soft delete (always on, 7-90 days) + <b>purge protection</b>; Private Endpoint + public network access disabled; diagnostic logs (AuditEvent) to Log Analytics.</li>
<li>One vault per app per environment (limits blast radius and throttling: about 4,000 transactions per 10 s per vault). Cache secrets in the app.</li>
<li>Rotation: Event Grid <code>SecretNearExpiry</code> event triggers a rotation Function; Managed HSM for FIPS 140-3 Level 3 keys and CMK for storage/SQL TDE.</li>
<li>AKS: Secrets Store CSI driver with workload identity. App Service: Key Vault references <code>@Microsoft.KeyVault(SecretUri=...)</code>.</li>
</ul>
<h4>Azure SQL security</h4>
<ul>
<li><b>Microsoft Entra-only authentication</b> (disable SQL auth); apps connect with managed identity, so there is no password at all.</li>
<li>Private Endpoint, deny public access; TDE with customer-managed key; Defender for SQL; auditing to Log Analytics; Always Encrypted for highly sensitive columns.</li>
</ul>
<h4>HA / DR options</h4>
<table><tr><th>Option</th><th>Details</th></tr>
<tr><td>Zone-redundant (General Purpose / Business Critical / Hyperscale)</td><td>Replicas across zones; Business Critical has Always On with 3 secondaries and a free readable replica</td></tr>
<tr><td>Active geo-replication</td><td>Up to 4 readable secondaries in any region, async</td></tr>
<tr><td><b>Failover groups</b></td><td>Group of databases with read-write and read-only listener endpoints that stay the same after failover; customer- or Microsoft-managed failover policy. RPO about 5 s, RTO under 1 h SLA (usually minutes)</td></tr>
<tr><td>Backups</td><td>PITR 1-35 days; long-term retention up to 10 years; geo-redundant backup storage for geo-restore</td></tr></table>
<pre>az sql failover-group create -g rg-data -s sql-weu -n fg-orders --partner-server sql-neu \\
  --add-db orders --failover-policy Manual
az sql failover-group set-primary -g rg-data -s sql-neu -n fg-orders   # DR drill</pre>`,
    tips: ['Entra-only auth + managed identity = passwordless', 'Purge protection on Key Vault', 'Failover groups give stable listener endpoints'],
    tags: ['security', 'databases', 'secrets']
  },
  /* ============================ MULTI-CLOUD ============================ */
  {
    id: 'multicloud-001',
    cat: 'multicloud',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Map the core services across AWS, GCP and Azure (compute, containers, serverless, storage, databases, messaging, IaC, CI/CD).',
    a: `<table><tr><th>Category</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>VMs / autoscaling</td><td>EC2 + Auto Scaling Groups</td><td>Compute Engine + Managed Instance Groups</td><td>Virtual Machines + VM Scale Sets</td></tr>
<tr><td>Managed Kubernetes</td><td>EKS</td><td>GKE (Standard/Autopilot)</td><td>AKS</td></tr>
<tr><td>Serverless containers</td><td>ECS on Fargate, App Runner</td><td>Cloud Run</td><td>Container Apps</td></tr>
<tr><td>Functions</td><td>Lambda</td><td>Cloud Run functions</td><td>Azure Functions</td></tr>
<tr><td>PaaS web</td><td>Elastic Beanstalk</td><td>App Engine</td><td>App Service</td></tr>
<tr><td>Object storage</td><td>S3</td><td>Cloud Storage</td><td>Blob Storage / ADLS Gen2</td></tr>
<tr><td>Block / file</td><td>EBS / EFS, FSx</td><td>Persistent Disk, Hyperdisk / Filestore</td><td>Managed Disks / Azure Files, NetApp Files</td></tr>
<tr><td>Relational</td><td>RDS, Aurora</td><td>Cloud SQL, AlloyDB, Spanner</td><td>Azure SQL, Database for PostgreSQL/MySQL Flexible Server</td></tr>
<tr><td>NoSQL</td><td>DynamoDB</td><td>Firestore, Bigtable</td><td>Cosmos DB</td></tr>
<tr><td>Cache</td><td>ElastiCache / MemoryDB</td><td>Memorystore</td><td>Azure Cache for Redis / Managed Redis</td></tr>
<tr><td>Warehouse</td><td>Redshift</td><td>BigQuery</td><td>Synapse / Microsoft Fabric</td></tr>
<tr><td>Queue</td><td>SQS</td><td>Pub/Sub (pull), Cloud Tasks</td><td>Service Bus queues, Storage Queues</td></tr>
<tr><td>Pub/sub, events</td><td>SNS, EventBridge</td><td>Pub/Sub, Eventarc</td><td>Service Bus topics, Event Grid</td></tr>
<tr><td>Streaming</td><td>Kinesis, MSK</td><td>Pub/Sub, Managed Kafka, Dataflow</td><td>Event Hubs</td></tr>
<tr><td>IaC</td><td>CloudFormation, CDK</td><td>Infrastructure Manager (Terraform)</td><td>ARM / Bicep</td></tr>
<tr><td>CI/CD</td><td>CodePipeline / CodeBuild / CodeDeploy</td><td>Cloud Build, Cloud Deploy</td><td>Azure DevOps Pipelines, GitHub Actions</td></tr>
<tr><td>Registry</td><td>ECR</td><td>Artifact Registry</td><td>Azure Container Registry</td></tr>
<tr><td>Secrets / keys</td><td>Secrets Manager, KMS</td><td>Secret Manager, Cloud KMS</td><td>Key Vault</td></tr>
<tr><td>Monitoring</td><td>CloudWatch, X-Ray</td><td>Cloud Monitoring / Logging / Trace</td><td>Azure Monitor, Log Analytics, App Insights</td></tr>
<tr><td>CDN / edge</td><td>CloudFront</td><td>Cloud CDN, Media CDN</td><td>Front Door</td></tr>
<tr><td>DNS</td><td>Route 53</td><td>Cloud DNS</td><td>Azure DNS, Traffic Manager</td></tr>
<tr><td>WAF</td><td>AWS WAF, Shield</td><td>Cloud Armor</td><td>Azure WAF, DDoS Protection</td></tr>
<tr><td>Private service access</td><td>PrivateLink</td><td>Private Service Connect</td><td>Private Link / Private Endpoint</td></tr>
<tr><td>Hybrid connectivity</td><td>Direct Connect</td><td>Cloud Interconnect</td><td>ExpressRoute</td></tr></table>`,
    tips: ['Know the modern names (Entra ID, Artifact Registry, Cloud Run functions)', 'Mention where equivalents differ in semantics, not just names'],
    tags: ['multicloud', 'fundamentals']
  },
  {
    id: 'multicloud-002',
    cat: 'multicloud',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Compare the networking models: AWS regional VPC vs GCP global VPC vs Azure VNet.',
    a: `<table><tr><th></th><th>AWS VPC</th><th>GCP VPC</th><th>Azure VNet</th></tr>
<tr><td>Scope</td><td>Regional</td><td><b>Global</b></td><td>Regional</td></tr>
<tr><td>Subnet scope</td><td><b>Single AZ</b></td><td>Regional (all zones)</td><td>Regional (all zones)</td></tr>
<tr><td>CIDR</td><td>Set on the VPC (+ secondary CIDRs); subnets carve from it</td><td>No VPC-level CIDR; each subnet has its own range (+ secondary ranges for GKE pods/services)</td><td>Address space on the VNet (multiple allowed)</td></tr>
<tr><td>Firewalling</td><td>Security groups (ENI, stateful) + NACLs (subnet, stateless)</td><td>VPC firewall rules / network firewall policies (stateful), targeted by tags or service accounts; hierarchical policies</td><td>NSGs (subnet/NIC, stateful) + ASGs; Azure Firewall</td></tr>
<tr><td>Internet egress</td><td>IGW + NAT Gateway per AZ</td><td>Cloud NAT (regional, software-defined)</td><td>NAT Gateway / Azure Firewall (default outbound being retired)</td></tr>
<tr><td>Multi-VPC connectivity</td><td>Peering (non-transitive), Transit Gateway, Cloud WAN</td><td>Peering (non-transitive), Shared VPC, Network Connectivity Center</td><td>Peering (non-transitive), hub-spoke with Firewall/NVA, Virtual WAN, AVNM</td></tr>
<tr><td>Multi-tenant sharing</td><td>VPC sharing via RAM</td><td>Shared VPC (host/service projects)</td><td>Subnet delegation across subscriptions is limited; usually peering</td></tr>
<tr><td>Reserved IPs per subnet</td><td>5</td><td>4</td><td>5</td></tr></table>
<h4>Design implications</h4>
<ul>
<li>On GCP, a multi-region app can live in one VPC with one set of firewall policies. On AWS/Azure you build per-region networks and connect them (TGW peering, global VNet peering).</li>
<li>AWS subnet-per-AZ means you think about AZ placement when sizing subnets; on Azure/GCP the zone is a property of the resource, not the subnet.</li>
<li>Firewalling identity: GCP firewall rules by service account and AWS SG referencing give identity-like segmentation; Azure uses ASGs.</li>
<li>Load balancing: GCP's global anycast L7 LB is native to the global VPC model; AWS uses Global Accelerator / CloudFront; Azure uses Front Door.</li>
</ul>`,
    diagram: { title: 'Scope of a network', flow: ['AWS: VPC per region', 'Subnet per AZ', 'GCP: one global VPC', 'Regional subnets', 'Azure: VNet per region'] },
    tips: ['GCP VPC is global; AWS subnets are AZ-scoped', 'Peering is non-transitive in all three', 'Name the transit options per cloud'],
    tags: ['multicloud', 'networking']
  },
  {
    id: 'multicloud-003',
    cat: 'multicloud',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Compare the IAM models of AWS, GCP and Azure. How do workloads get credentials in each?',
    a: `<table><tr><th></th><th>AWS IAM</th><th>GCP IAM</th><th>Azure RBAC + Entra ID</th></tr>
<tr><td>Identity store</td><td>IAM users/roles per account; Identity Center for humans</td><td>Google accounts / Cloud Identity / Workforce Identity Federation</td><td>Microsoft Entra ID (tenant)</td></tr>
<tr><td>Policy attachment</td><td><b>Identity-based</b> JSON policies on principals + resource policies</td><td><b>Resource-based</b> allow policies: bindings of member to role on a resource, inherited down the hierarchy</td><td>Role assignments: principal + role definition + scope, inherited from MG down</td></tr>
<tr><td>Granularity</td><td>Actions, resources, rich conditions</td><td>Predefined/custom roles; IAM Conditions</td><td>Built-in/custom roles; actions vs dataActions; ABAC conditions</td></tr>
<tr><td>Guardrails</td><td>SCPs, RCPs, permission boundaries</td><td>Org Policies, IAM deny policies, PAB</td><td>Azure Policy, deny assignments (limited), PIM</td></tr>
<tr><td>Workload identity (in-cloud)</td><td>Instance profile/role, Lambda execution role, Pod Identity/IRSA</td><td>Attached service account via metadata server; Workload Identity Federation for GKE</td><td>Managed identity (system/user-assigned); Entra Workload ID on AKS</td></tr>
<tr><td>External federation</td><td>OIDC/SAML providers, AssumeRoleWithWebIdentity, IAM Roles Anywhere (X.509)</td><td>Workload Identity Federation pools</td><td>Federated identity credentials on app registrations/managed identities</td></tr>
<tr><td>Default stance</td><td>Implicit deny</td><td>No access unless granted</td><td>No access unless assigned</td></tr></table>
<h4>Key mental-model differences</h4>
<ul>
<li>AWS: "what can this principal do" (policies attached to identity). Cross-account access means assuming a role in the other account.</li>
<li>GCP: "who can do what on this resource" (policy on the resource). Cross-project access means granting a principal from anywhere directly on the resource.</li>
<li>Azure: directory roles (Entra) are separate from resource roles (Azure RBAC), which surprises people coming from AWS.</li>
</ul>
<p><b>Cross-cloud workload auth without secrets:</b> an AWS workload calls GCP via WIF with an AWS provider; a GCP workload calls Azure through a federated credential trusting <code>accounts.google.com</code>; a GKE pod calls AWS through AssumeRoleWithWebIdentity with an OIDC provider for the GKE issuer.</p>`,
    diagram: { title: 'Workload credentials', flow: ['Workload', ['IAM role (AWS)', 'Service account (GCP)', 'Managed identity'], 'Short-lived token', 'Cloud API'] },
    tips: ['Identity-centric (AWS) vs resource-centric (GCP) policies', 'Entra roles vs Azure RBAC split', 'Secretless federation across clouds'],
    tags: ['multicloud', 'iam', 'security']
  },
  {
    id: 'multicloud-004',
    cat: 'multicloud',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Leadership wants a "multi-cloud strategy" to avoid lock-in. How do you respond, and what would you actually build?',
    a: `<h4>First, clarify the driver</h4>
<table><tr><th>Driver</th><th>Implication</th></tr>
<tr><td>Regulatory (e.g. DORA exit plans, concentration risk)</td><td>Need a documented, tested exit strategy, not necessarily active-active</td></tr>
<tr><td>Best-of-breed (BigQuery for analytics, Azure for M365/Entra integration)</td><td>Workload-per-cloud placement: the most common and sensible pattern</td></tr>
<tr><td>M&amp;A</td><td>Federate identity, network and observability; consolidate over time</td></tr>
<tr><td>Commercial leverage</td><td>Portability of new workloads, not live failover</td></tr>
<tr><td>Resilience to a full provider outage</td><td>The most expensive option; usually only for a few tier-0 services</td></tr></table>
<h4>Honest trade-offs</h4>
<ul>
<li>Active-active across clouds roughly doubles infra cost, needs teams skilled in both, and pushes you to the lowest common denominator (no DynamoDB, no Spanner). Data gravity and egress costs ($0.05-0.09/GB) make cross-cloud data sync expensive.</li>
<li>Most outages are regional, not provider-wide. Multi-region in one cloud covers 95% of the risk at a fraction of the cost.</li>
</ul>
<h4>What I would build: a portable platform layer</h4>
<ul>
<li><b>Identity:</b> one IdP (Entra ID / Okta) federated into AWS Identity Center, GCP Workforce Identity, and Azure. Workload federation instead of keys.</li>
<li><b>IaC:</b> Terraform/OpenTofu with per-cloud modules behind a common interface; policy as code with OPA/Conftest/Sentinel.</li>
<li><b>Runtime:</b> Kubernetes (EKS/GKE/AKS) + Argo CD + Helm/Kustomize as the common deployment target. Crossplane or a platform API for self-service.</li>
<li><b>Observability:</b> OpenTelemetry everywhere, a vendor-neutral backend (Grafana stack, Datadog).</li>
<li><b>Data:</b> open formats (Parquet/Iceberg), PostgreSQL rather than proprietary engines where it doesn't hurt, Kafka-compatible streaming.</li>
<li><b>Network:</b> private interconnect (e.g. AWS Interconnect multicloud / partner cross-connects, Equinix Fabric) and non-overlapping IPAM across clouds.</li>
<li><b>Security:</b> CNAPP/CSPM covering all clouds, central SIEM.</li>
</ul>
<p><b>Answer to leadership:</b> "Primary cloud for most workloads, use managed services where they give a real advantage, keep a portable path for tier-0, and test the exit plan yearly." That satisfies regulators and keeps velocity.</p>`,
    tips: ['Ask what problem multi-cloud solves before designing', 'Quantify the cost of lowest common denominator and egress', 'Portability layer: K8s, Terraform, OTel, open data formats'],
    tags: ['multicloud', 'strategy', 'architecture']
  },
  {
    id: 'multicloud-005',
    cat: 'multicloud',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Compare managed Kubernetes across EKS, GKE and AKS from a platform engineer\'s perspective.',
    a: `<table><tr><th></th><th>EKS</th><th>GKE</th><th>AKS</th></tr>
<tr><td>Control plane cost</td><td>$0.10/h; extended support $0.60/h</td><td>$0.10/h (one free zonal/Autopilot cluster credit per billing account)</td><td>Free tier (no SLA); Standard $0.10/h with SLA; Premium adds LTS</td></tr>
<tr><td>Hands-off mode</td><td>EKS Auto Mode</td><td>Autopilot</td><td>AKS Automatic</td></tr>
<tr><td>Node autoscaling</td><td>Karpenter (AWS-originated), Cluster Autoscaler</td><td>Cluster Autoscaler + node auto-provisioning (ComputeClasses)</td><td>Cluster Autoscaler, Node Auto Provisioning (Karpenter-based)</td></tr>
<tr><td>CNI</td><td>VPC CNI (pods get VPC IPs), prefix delegation</td><td>VPC-native alias IPs, Dataplane V2 (Cilium)</td><td>Azure CNI Overlay / Cilium</td></tr>
<tr><td>Workload identity</td><td>Pod Identity / IRSA</td><td>Workload Identity Federation for GKE</td><td>Entra Workload ID</td></tr>
<tr><td>Upgrades</td><td>Manual-ish; you trigger control plane, add-ons, nodes</td><td>Release channels with auto-upgrades, maintenance windows, surge / blue-green node pool upgrades</td><td>Auto-upgrade channels, node OS auto-upgrade, planned maintenance</td></tr>
<tr><td>Multi-cluster</td><td>Limited native (use Argo CD, VPC Lattice)</td><td>Fleets, multi-cluster Gateway/Services, Config Sync, Policy Controller</td><td>Azure Kubernetes Fleet Manager</td></tr>
<tr><td>Max scale</td><td>Large (100k-node clusters for AI announced)</td><td>65,000 nodes (Standard)</td><td>5,000 nodes</td></tr></table>
<p><b>Takeaways:</b> GKE is the most mature and opinionated (auto-upgrades, fleets). EKS gives the deepest AWS integration but needs the most assembly (add-ons, Karpenter, LB controller), which Auto Mode now reduces. AKS integrates tightly with Entra, Azure Policy (Gatekeeper) and Defender. A portable platform standardises on Gateway API, Argo CD, External Secrets, cert-manager, OTel and Kyverno/Gatekeeper on top of all three.</p>`,
    tips: ['Know each cloud’s hands-off mode: Auto Mode / Autopilot / AKS Automatic', 'Upgrade strategy differences', 'Portable add-on stack'],
    tags: ['multicloud', 'kubernetes']
  },
  {
    id: 'multicloud-006',
    cat: 'multicloud',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'You need private connectivity between workloads in AWS, GCP and Azure plus two on-prem data centers. Design it.',
    a: `<h4>Requirements</h4>
<ul><li>Private (no internet) paths, more than 1 Gbps between clouds, 99.99% availability, centralised routing and inspection policy, non-overlapping addressing.</li></ul>
<h4>Options</h4>
<table><tr><th>Option</th><th>Pros</th><th>Cons</th></tr>
<tr><td>IPsec VPN mesh (AWS VPN, GCP HA VPN, Azure VPN Gateway)</td><td>Fast to set up, cheap</td><td>About 1.25-3 Gbps per tunnel, internet path, jitter</td></tr>
<tr><td>Colocation hub (Equinix / Megaport): Direct Connect + Cloud Interconnect (Partner) + ExpressRoute into virtual routers at the colo</td><td>Private, high bandwidth, low latency, on-prem joins the same fabric</td><td>Monthly port + circuit costs, BGP skills</td></tr>
<tr><td>Native cloud-to-cloud (GCP Cross-Cloud Interconnect, AWS Interconnect multicloud)</td><td>Managed, dedicated 10/100 Gbps</td><td>Pairwise, region pairs limited</td></tr></table>
<h4>Recommended design</h4>
<ul>
<li>Two colo metros (e.g. Frankfurt + Amsterdam), each with virtual routers (or physical) peering via BGP to: AWS Direct Connect Gateway to Transit Gateway; GCP Partner/Dedicated Interconnect to Cloud Router (Network Connectivity Center hub); Azure ExpressRoute to the Virtual WAN hub or hub VNet gateway; and on-prem DCs over dark fibre/MPLS.</li>
<li>Redundancy: 2 connections per cloud per metro (the 99.99% topologies each provider documents), BGP with BFD; VPN backups over the internet.</li>
<li><b>IPAM:</b> a global plan (AWS IPAM / Infoblox), e.g. 10.0.0.0/10 AWS, 10.64.0.0/10 GCP, 10.128.0.0/10 Azure, 172.16.0.0/12 on-prem. Summarise routes per cloud and respect route limits (e.g. AWS DX 100 prefixes per BGP session from you, ExpressRoute 4,000 private peering prefixes on Standard).</li>
<li><b>DNS:</b> conditional forwarding between Route 53 Resolver endpoints, Cloud DNS forwarding/inbound policies, Azure DNS Private Resolver, and on-prem DNS.</li>
<li><b>Security:</b> inspection in each cloud hub (Network Firewall / Cloud NGFW / Azure Firewall), MACsec on dedicated links where supported, mTLS at the application layer anyway (zero trust).</li>
</ul>
<h4>Trade-offs</h4>
<p>Egress through interconnects is cheaper per GB than internet egress, but ports cost a fixed monthly amount. For a few hundred GB/month, HA VPN is fine. Go colo once you exceed about 1 Gbps sustained or need predictable latency.</p>`,
    diagram: { title: 'Colo-based interconnect', flow: [['AWS TGW', 'GCP Cloud Router', 'Azure vWAN'], ['Direct Connect', 'Interconnect', 'ExpressRoute'], 'Colo routers x2 metros', 'On-prem DCs'] },
    tips: ['Global IPAM plan before anything', 'Redundant links in 2 metros with BGP/BFD', 'Mention DNS forwarding across clouds'],
    tags: ['multicloud', 'networking', 'hybrid']
  },
  {
    id: 'multicloud-007',
    cat: 'multicloud',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'How do serverless functions compare across Lambda, Cloud Run functions and Azure Functions (limits, scaling, cold starts)?',
    a: `<table><tr><th></th><th>AWS Lambda</th><th>Cloud Run functions</th><th>Azure Functions (Flex Consumption)</th></tr>
<tr><td>Max timeout</td><td>15 min</td><td>60 min (HTTP), 9 min for event-driven</td><td>Unbounded with always-ready instances; 30 min default</td></tr>
<tr><td>Concurrency per instance</td><td>1 request per environment</td><td>Up to 1,000 (configurable)</td><td>Configurable per-instance concurrency for HTTP</td></tr>
<tr><td>Memory</td><td>128 MB to 10 GB (CPU proportional, up to 6 vCPU)</td><td>Up to 32 GiB, 8 vCPU</td><td>512 MB, 2 GB, 4 GB instance sizes</td></tr>
<tr><td>Cold start mitigation</td><td>Provisioned concurrency, SnapStart</td><td>Min instances, startup CPU boost</td><td>Always-ready instances</td></tr>
<tr><td>Packaging</td><td>Zip or container image (10 GB)</td><td>Source (buildpacks) or container</td><td>Zip package; containers via Container Apps</td></tr>
<tr><td>Event sources</td><td>Native integrations + event source mappings (SQS, Kinesis, DynamoDB Streams, Kafka)</td><td>Eventarc (100+ sources), Pub/Sub, Cloud Storage</td><td>Triggers and bindings (Service Bus, Event Hubs, Cosmos DB change feed, Blob)</td></tr>
<tr><td>Orchestration</td><td>Step Functions, Lambda durable functions</td><td>Workflows</td><td>Durable Functions</td></tr></table>
<p><b>The key architectural difference:</b> Lambda is one request per environment, so concurrency equals environments, and downstream connection counts scale linearly (hence RDS Proxy). Cloud Run multiplexes many requests per instance, which is cheaper for I/O-bound APIs but means your code must be thread-safe. Billing follows: Lambda per GB-second of each invocation; Cloud Run per instance time (request-based or instance-based billing).</p>`,
    tips: ['Per-instance concurrency is the big model difference', 'Name the orchestration service per cloud'],
    tags: ['multicloud', 'serverless']
  },
  /* ============================ SYSTEM DESIGN ============================ */
  {
    id: 'design-001',
    cat: 'design',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Design a highly available 3-tier web application across multiple availability zones.',
    a: `<h4>1. Requirements</h4>
<ul><li>99.95-99.99% availability, survive the loss of one AZ with no manual action, about 5k rps peak, p99 under 300 ms, stateless app tier, relational data, RPO under 1 min and RTO under 5 min within the region.</li></ul>
<h4>2. Architecture</h4>
<ol>
<li><b>Edge:</b> DNS, then CDN + WAF (static assets cached, dynamic requests passed through).</li>
<li><b>Web/app tier:</b> L7 load balancer spanning 3 AZs; stateless app instances or containers in private subnets, autoscaled, at least 2 per AZ. Sessions in Redis or JWT, never on local disk.</li>
<li><b>Data tier:</b> managed relational database with a synchronous standby in another AZ, read replicas for reporting, a cache in front for hot reads. Object storage for uploads.</li>
</ol>
<h4>3. Per-cloud service choices</h4>
<table><tr><th>Layer</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>DNS / CDN / WAF</td><td>Route 53, CloudFront, AWS WAF</td><td>Cloud DNS, Cloud CDN, Cloud Armor</td><td>Azure DNS, Front Door + WAF</td></tr>
<tr><td>Load balancer</td><td>ALB (cross-zone)</td><td>Global/regional external Application LB</td><td>Application Gateway v2 (zone-redundant)</td></tr>
<tr><td>Compute</td><td>ASG across 3 AZs, or ECS/EKS</td><td>Regional MIG, or GKE / Cloud Run</td><td>VMSS Flex zones 1-3, or AKS / App Service zone-redundant</td></tr>
<tr><td>Database</td><td>Aurora PostgreSQL (Multi-AZ, readers)</td><td>Cloud SQL regional HA / AlloyDB</td><td>Azure SQL zone-redundant / PostgreSQL Flexible Server zone-redundant HA</td></tr>
<tr><td>Cache</td><td>ElastiCache Valkey/Redis Multi-AZ</td><td>Memorystore (HA)</td><td>Azure Managed Redis (zone-redundant)</td></tr>
<tr><td>Static/uploads</td><td>S3</td><td>Cloud Storage</td><td>Blob Storage (ZRS)</td></tr></table>
<h4>4. HA / DR</h4>
<ul>
<li>N+1 per AZ: size so 2 AZs can carry 100% of peak (each AZ runs at about 50-66% at peak). Health checks drive replacement; LB stops routing to unhealthy targets in seconds.</li>
<li>DB failover about 30-60 s; apps use retry with exponential back-off + jitter and connection-pool validation.</li>
<li>Backups: automated snapshots + PITR, copied cross-region; quarterly restore tests. A cross-region DR tier is a separate decision (see the multi-region DR design).</li>
</ul>
<h4>5. Security</h4>
<ul><li>Only the LB is public; app and DB in private subnets; SG/firewall chain LB, then app, then DB.</li><li>TLS everywhere (managed certs), encryption at rest with KMS/CMEK, secrets in Secrets Manager / Secret Manager / Key Vault via workload identity.</li><li>WAF managed rules + rate limiting; patching through image pipelines (golden AMIs / images), no SSH (SSM / IAP / Bastion).</li></ul>
<h4>6. Deployment / CI-CD</h4>
<p>Terraform for infrastructure; app via pipeline building immutable images; rolling or blue/green deploys with health-check gates; database migrations backward-compatible (expand/contract).</p>
<h4>7. Observability</h4>
<p>RED metrics at the LB (rate, errors, duration), per-AZ dashboards, DB metrics (connections, replica lag, CPU), distributed tracing (OpenTelemetry), SLO of 99.95% with burn-rate alerts, synthetic checks from multiple regions.</p>
<h4>8. Trade-offs</h4>
<ul><li>Cross-AZ data transfer (about $0.01/GB each way on AWS) is the cost of HA; keep chatty services AZ-aware where possible.</li><li>Containers on Kubernetes vs VMs: faster deploys and bin packing vs more platform complexity.</li><li>Aurora vs standard RDS: faster failover and readers for about 20% more cost.</li></ul>`,
    diagram: { title: '3-tier HA', flow: ['DNS + CDN/WAF', 'L7 LB (3 AZs)', ['App AZ-a', 'App AZ-b', 'App AZ-c'], 'Cache', 'DB primary + standby'] },
    tips: ['Size for N-1 AZ capacity', 'State out of the app tier', 'Give per-cloud service names and failover numbers'],
    followups: ['How would you extend this to multi-region?', 'What happens to in-flight requests during DB failover?'],
    tags: ['design', 'ha', 'architecture']
  },
  {
    id: 'design-002',
    cat: 'design',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design multi-region disaster recovery for a payments platform with RTO 15 minutes and RPO 1 minute.',
    a: `<h4>1. Requirements</h4>
<ul><li>RTO 15 min and RPO 1 min for tier-0 (payments API + ledger DB); tier-1 services RTO 4 h. Regulated: DR must be tested twice a year with evidence. Data residency within the EU.</li></ul>
<h4>2. Pick the DR strategy</h4>
<table><tr><th>Strategy</th><th>RTO / RPO</th><th>Cost</th></tr>
<tr><td>Backup &amp; restore</td><td>Hours / hours</td><td>$</td></tr>
<tr><td>Pilot light (data replicated, compute off)</td><td>10s of minutes / seconds-minutes</td><td>$$</td></tr>
<tr><td><b>Warm standby</b> (scaled-down full stack running)</td><td>Minutes / seconds</td><td>$$$</td></tr>
<tr><td>Active-active</td><td>Near zero / near zero</td><td>$$$$ + application complexity</td></tr></table>
<p>RTO 15 min + RPO 1 min means <b>warm standby</b> for tier-0 (pilot light usually can't reliably scale up and validate in 15 min), and pilot light for tier-1.</p>
<h4>3. Architecture</h4>
<ul>
<li><b>Primary region</b> (e.g. Frankfurt) full capacity; <b>secondary</b> (e.g. Ireland/Netherlands) running at about 20-30% capacity with autoscaling ready to scale to 100%.</li>
<li><b>Data:</b> storage-level async replication with lag under 1 s. Object storage with cross-region replication (with replication-time SLA). Kafka/queues mirrored, or designed to be replayable from the ledger.</li>
<li><b>Traffic:</b> DNS failover or anycast global LB with health checks; a manual "big red button" (avoid automatic failover for a ledger to prevent split brain).</li>
<li>IaC deploys identical stacks in both regions from the same pipeline; secrets and config replicated; container images replicated to the DR registry.</li>
</ul>
<h4>4. Per-cloud services</h4>
<table><tr><th>Concern</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Database</td><td>Aurora Global Database (RPO about 1 s, managed failover)</td><td>Spanner multi-region (RPO 0) or Cloud SQL cross-region replica / AlloyDB secondary cluster</td><td>Azure SQL failover groups / Cosmos DB multi-region</td></tr>
<tr><td>Objects</td><td>S3 CRR with Replication Time Control (15 min SLA)</td><td>Dual-region bucket with turbo replication (15 min RPO)</td><td>GRS / GZRS, object replication</td></tr>
<tr><td>Traffic</td><td>Route 53 ARC routing controls, Global Accelerator</td><td>Global external Application LB</td><td>Front Door</td></tr>
<tr><td>VM / server DR</td><td>AWS Elastic Disaster Recovery</td><td>Backup and DR Service</td><td>Azure Site Recovery</td></tr>
<tr><td>Backups</td><td>AWS Backup (cross-region, cross-account, vault lock)</td><td>Backup and DR vaults</td><td>Azure Backup with immutable vaults</td></tr></table>
<h4>5. Failover runbook (target 15 min)</h4>
<ol><li>T+0-3: detection (SLO burn alerts + synthetic checks from 3 locations) and incident commander declares DR.</li><li>T+3-6: fence the primary (stop writes), promote the secondary DB (<code>aws rds failover-global-cluster</code> / <code>az sql failover-group set-primary</code>).</li><li>T+6-10: scale the DR region to full capacity (pre-provisioned capacity reservations), flip routing control.</li><li>T+10-15: smoke tests, reconciliation jobs for in-flight payments (idempotency keys make retries safe).</li></ol>
<h4>6. Security</h4>
<p>Separate DR account/project with independent break-glass identities, KMS multi-region keys (or replicated keys), immutable backups in a separate account to survive ransomware or a compromised admin.</p>
<h4>7. CI/CD and observability</h4>
<p>Every deploy goes to both regions (DR drift is the number one reason DR fails). Dashboards for replication lag (alert if over 30 s, since that threatens RPO), DR readiness checks (capacity, quotas, certificate validity), and quarterly game days with timed evidence.</p>
<h4>8. Trade-offs</h4>
<ul><li>Warm standby costs roughly 30-50% extra on top of the primary.</li><li>Async replication means a sub-second window of possible loss; for RPO 0 you need synchronous multi-region (Spanner, Cosmos DB strong in a single write region, or application-level dual writes), which adds write latency (10-30 ms in-continent).</li><li>Manual failover adds minutes but avoids a split-brain ledger.</li></ul>`,
    diagram: { title: 'Warm standby DR', flow: ['Users', 'Global LB / DNS ARC', ['Primary region', 'DR region (30%)'], 'Async DB replication', 'Immutable backups'] },
    tips: ['Map RTO/RPO to a DR tier and justify it', 'Data replication lag is what determines RPO', 'Regular game days and deploying to both regions'],
    followups: ['How do you prevent split brain on failback?', 'How would you get RPO to zero?'],
    tags: ['design', 'dr', 'ha']
  },
  {
    id: 'design-003',
    cat: 'design',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Design a serverless image processing pipeline: users upload images that must be resized into thumbnails, scanned for malware and indexed.',
    a: `<h4>1. Requirements</h4>
<ul><li>Up to 2M uploads/day, peaks of 500/s, images up to 50 MB, thumbnails available within 10 s, malware never served, pay-per-use, no servers.</li></ul>
<h4>2. Architecture</h4>
<ol>
<li>Client requests a <b>pre-signed / signed upload URL</b> from an API (auth, size and type limits). Uploads go straight to an <i>incoming</i> bucket, never through your API.</li>
<li>Object-created event goes to a queue (buffering and retries), then the <b>scan</b> function (malware scan engine; reject or quarantine).</li>
<li>Clean files are copied to the <i>clean</i> bucket, which emits an event fanned out to: resize function (several sizes, WebP/AVIF), metadata/labels extraction (vision API), and indexing in a NoSQL table.</li>
<li>A workflow/orchestrator coordinates steps and handles failures; failed items go to a DLQ.</li>
<li>Thumbnails are served through a CDN with origin access control.</li>
</ol>
<h4>3. Per-cloud services</h4>
<table><tr><th>Component</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Storage</td><td>S3 (incoming / clean / thumbs)</td><td>Cloud Storage</td><td>Blob Storage</td></tr>
<tr><td>Events + buffer</td><td>S3 Event Notifications / EventBridge, SQS</td><td>Eventarc / Pub/Sub notifications</td><td>Event Grid, Service Bus / Storage Queue</td></tr>
<tr><td>Compute</td><td>Lambda (arm64, container image with libvips)</td><td>Cloud Run functions / Cloud Run jobs</td><td>Azure Functions Flex Consumption</td></tr>
<tr><td>Orchestration</td><td>Step Functions (Express)</td><td>Workflows</td><td>Durable Functions</td></tr>
<tr><td>Malware scan</td><td>GuardDuty Malware Protection for S3</td><td>Custom ClamAV on Cloud Run / partner</td><td>Defender for Storage malware scanning</td></tr>
<tr><td>Labels / metadata</td><td>Rekognition, DynamoDB</td><td>Cloud Vision API, Firestore</td><td>Azure AI Vision, Cosmos DB</td></tr>
<tr><td>CDN</td><td>CloudFront + OAC</td><td>Cloud CDN</td><td>Front Door</td></tr></table>
<h4>4. Scaling and resilience</h4>
<ul>
<li>500/s x about 2 s processing = 1,000 concurrent executions; request a quota increase and cap concurrency so downstream APIs (vision) aren't throttled.</li>
<li>Queue between event and function absorbs spikes; visibility timeout at 6x the function timeout; maxReceiveCount 3, then DLQ with alerting and a redrive tool.</li>
<li>Idempotent: deterministic output keys (<code>thumbs/{hash}/{size}.webp</code>), so retries simply overwrite. Avoid recursive triggers (function writing to the bucket that triggers it).</li>
<li>Big files (50 MB+) or video: a container job instead of a function.</li>
</ul>
<h4>5. Security</h4>
<ul><li>Upload URLs valid for 5 minutes with content-length range conditions; buckets private, Block Public Access.</li><li>Least-privilege roles per function (read incoming, write clean only).</li><li>Quarantine bucket with restricted access; KMS encryption; strip EXIF GPS data for privacy.</li></ul>
<h4>6. CI/CD</h4>
<p>SAM / CDK / Terraform; function versions + aliases with canary traffic shift (10% for 5 minutes) and alarm-based rollback; integration test that uploads a test image and EICAR test file in staging.</p>
<h4>7. Observability</h4>
<p>Metrics: queue age, DLQ depth, function errors/throttles/duration p99, end-to-end latency (upload timestamp to thumbnail ready, as a custom metric). Tracing via X-Ray / Cloud Trace / App Insights. Cost per 1,000 images as a business KPI.</p>
<h4>8. Trade-offs</h4>
<ul><li>Functions are cheap at variable load; at a steady high volume a containerised worker on Fargate/Cloud Run/Container Apps can be 2-3x cheaper.</li><li>Orchestrator adds per-transition cost but makes retries and visibility far easier than chaining functions with events.</li></ul>`,
    diagram: { title: 'Image pipeline', flow: ['Signed URL upload', 'Incoming bucket', 'Queue + malware scan', 'Clean bucket event', ['Resize fn', 'Label fn', 'Index DB'], 'CDN'] },
    tips: ['Direct-to-bucket uploads with signed URLs', 'Queue + DLQ + idempotent writes', 'Avoid recursive triggers'],
    tags: ['design', 'serverless', 'event-driven']
  },
  {
    id: 'design-004',
    cat: 'design',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design an event-driven order processing system with queues, retries and dead-letter queues. How do you guarantee no lost or double-charged orders?',
    a: `<h4>1. Requirements</h4>
<ul><li>10k orders/min peak, order accepted in under 200 ms, steps: payment, inventory reservation, shipping, notification. No lost orders, no double charges, failures handled with compensation.</li></ul>
<h4>2. Architecture</h4>
<ol>
<li><b>Order API</b> validates, writes the order (status PENDING) and an event to an <b>outbox table in the same DB transaction</b> (transactional outbox). Returns 202 with the order ID. Clients send an <code>Idempotency-Key</code> header.</li>
<li>An outbox relay (CDC such as Debezium, DynamoDB Streams, Cosmos change feed) publishes <code>OrderCreated</code> to the event bus/topic.</li>
<li>Each service has its <b>own queue subscribed to the topic</b> (fan-out). Consumers are idempotent: a processed-message table keyed by event ID, conditional writes.</li>
<li><b>Saga orchestration</b> (workflow engine) coordinates payment, inventory and shipping, with compensations: if shipping fails, release inventory and refund payment.</li>
<li>Retries: immediate retry (x3) for transient errors, then delayed retries with back-off, then DLQ. Poison messages go to DLQ quickly, with no endless loops.</li>
</ol>
<h4>3. Per-cloud services</h4>
<table><tr><th>Component</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Topic / fan-out</td><td>SNS or EventBridge</td><td>Pub/Sub topic</td><td>Service Bus topic</td></tr>
<tr><td>Per-consumer queues</td><td>SQS (FIFO with MessageGroupId=orderId where ordering matters)</td><td>Pub/Sub subscriptions with ordering keys</td><td>Service Bus subscriptions with sessions</td></tr>
<tr><td>DLQ</td><td>SQS redrive policy (maxReceiveCount 5)</td><td>Dead-letter topic (max delivery attempts)</td><td>Built-in DLQ (MaxDeliveryCount)</td></tr>
<tr><td>Saga</td><td>Step Functions</td><td>Workflows</td><td>Durable Functions / Logic Apps</td></tr>
<tr><td>Order store + outbox</td><td>Aurora / DynamoDB + Streams</td><td>Cloud SQL / Spanner change streams</td><td>Azure SQL / Cosmos DB change feed</td></tr>
<tr><td>Consumers</td><td>Lambda / ECS / EKS (KEDA)</td><td>Cloud Run / GKE</td><td>Functions / Container Apps (KEDA)</td></tr></table>
<h4>4. Correctness guarantees</h4>
<ul>
<li><b>No lost orders:</b> outbox pattern (no dual write between the DB and the broker), durable queues, ack only after successful processing.</li>
<li><b>No double charges:</b> brokers are at-least-once, so the payment service passes an idempotency key (orderId) to the payment provider and stores the result; duplicate messages return the stored result.</li>
<li>Ordering only where needed (per order), never global, so that throughput scales.</li>
</ul>
<h4>5. HA / DR</h4>
<p>Managed brokers are multi-AZ by default. Multi-region: active-passive with replicated DB, and replay from the outbox for in-flight events after failover (consumers' idempotency makes replay safe).</p>
<h4>6. Security</h4>
<p>Per-service identities with send-only or receive-only rights per queue, encryption with KMS, PII minimised in events (event carries the ID; consumers fetch details), schema registry with versioning.</p>
<h4>7. CI/CD</h4>
<p>Contract tests on event schemas (backward-compatible changes only), consumers deployed before producers emit new fields, canary consumers.</p>
<h4>8. Observability</h4>
<p>Queue depth and <b>age of oldest message</b> (the best backlog signal), DLQ depth > 0 pages, trace context propagated in message attributes (W3C traceparent), saga state dashboards, business metric "orders stuck in PENDING over 5 min".</p>
<h4>9. Trade-offs</h4>
<ul><li>Orchestration (central, visible) vs choreography (looser coupling but harder to reason about); I'd orchestrate the payment saga and use choreography for notifications/analytics.</li><li>FIFO queues limit throughput; use them only per entity.</li></ul>`,
    diagram: { title: 'Order flow', flow: ['Order API', 'DB + outbox', 'Topic', ['Payment queue', 'Inventory queue', 'Shipping queue'], 'Saga orchestrator', 'DLQ + alerts'] },
    tips: ['Transactional outbox to avoid dual writes', 'Idempotency keys end-to-end', 'Age of oldest message as the key metric'],
    followups: ['How do you safely redrive 50k messages from a DLQ after a bug fix?'],
    tags: ['design', 'event-driven', 'messaging']
  },
  {
    id: 'design-005',
    cat: 'design',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design an internal platform to run 100+ microservices on Kubernetes for 30 product teams.',
    a: `<h4>1. Requirements</h4>
<ul><li>30 teams, 100-300 services, self-service onboarding in under 1 day, multi-environment (dev/stage/prod), 99.95% platform SLO, security and cost guardrails, upgrades without app team involvement.</li></ul>
<h4>2. Architecture</h4>
<ul>
<li><b>Cluster topology:</b> not one cluster per team (too many to run) and not one giant cluster (blast radius). Use a few clusters per environment per region, e.g. prod-euw-1/2 (multi-tenant, namespaces per team-service), plus dedicated clusters for special needs (PCI, GPU).</li>
<li><b>Tenancy:</b> namespace per team-environment, with ResourceQuotas, LimitRanges, NetworkPolicies (default deny), RBAC groups from the IdP, and workload identity per service account.</li>
<li><b>GitOps:</b> Argo CD (ApplicationSets generating apps per cluster/team), app config in Git, Helm/Kustomize golden chart.</li>
<li><b>Golden paths:</b> Backstage portal with templates creating repo + CI + namespace + cloud resources (Crossplane / Terraform via Atlantis or ACK/Config Connector/ASO).</li>
<li><b>Add-ons:</b> Karpenter / node auto-provisioning, ingress via Gateway API, cert-manager, External Secrets, external-dns, Kyverno or Gatekeeper policies, service mesh (Istio ambient / Linkerd) only if mTLS and traffic shifting justify it, KEDA for event-driven scaling.</li>
</ul>
<h4>3. Per-cloud services</h4>
<table><tr><th>Need</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Cluster</td><td>EKS (Auto Mode or Karpenter)</td><td>GKE (Autopilot / Standard) with fleets</td><td>AKS (Automatic / Standard) + Fleet Manager</td></tr>
<tr><td>Workload identity</td><td>EKS Pod Identity</td><td>Workload Identity Federation for GKE</td><td>Entra Workload ID</td></tr>
<tr><td>Registry</td><td>ECR (replication, scan on push)</td><td>Artifact Registry</td><td>ACR (geo-replication)</td></tr>
<tr><td>Secrets</td><td>Secrets Manager</td><td>Secret Manager</td><td>Key Vault</td></tr>
<tr><td>Metrics/logs</td><td>Amazon Managed Prometheus/Grafana, CloudWatch</td><td>Managed Service for Prometheus, Cloud Logging</td><td>Azure Monitor managed Prometheus, Managed Grafana</td></tr></table>
<h4>4. HA / DR</h4>
<p>Regional clusters across 3 zones, PDBs and topology spread constraints required by policy, two prod clusters per region for blue/green cluster upgrades, everything re-creatable from Git (cluster as cattle), Velero for the few stateful bits; databases stay in managed services outside the cluster.</p>
<h4>5. Security</h4>
<p>Pod Security Standards "restricted", image signing (cosign) + admission verification, only internal registries allowed, SBOMs, runtime detection (Falco / GuardDuty / Defender / Security Command Center), private API endpoints, no cluster-admin for humans (break-glass via PIM/JIT).</p>
<h4>6. CI/CD</h4>
<p>Shared CI templates (build, test, scan, sign, push), then a PR to the GitOps repo bumping the image tag (or Argo CD Image Updater); progressive delivery with Argo Rollouts (canary with Prometheus analysis); environment promotion through PRs.</p>
<h4>7. Observability</h4>
<p>OpenTelemetry auto-instrumentation, per-team dashboards and SLOs out of the box, cost allocation per namespace (Kubecost/OpenCost, GKE cost allocation, split cost allocation data on AWS), platform SLOs (API server availability, deploy lead time).</p>
<h4>8. Trade-offs</h4>
<ul><li>Shared clusters: efficient (60-70% utilisation) but noisy neighbours and shared upgrade schedules; mitigated by quotas, priority classes, and dedicated node pools.</li><li>Service mesh adds latency (about 1-3 ms per hop with sidecars) and ops work; start without one unless mTLS is mandated.</li><li>Measure platform success with DORA metrics and developer satisfaction, not just uptime.</li></ul>`,
    diagram: { title: 'Platform golden path', flow: ['Backstage template', 'Repo + CI', 'Registry (signed)', 'GitOps repo', 'Argo CD', ['Prod cluster A', 'Prod cluster B']] },
    tips: ['Justify cluster topology and tenancy model', 'Golden paths + guardrails, not tickets', 'Blue/green clusters for upgrades'],
    followups: ['How do you handle a team that needs cluster-wide CRDs?', 'How do you upgrade Kubernetes across 12 clusters?'],
    tags: ['design', 'kubernetes', 'platform-engineering']
  },
  {
    id: 'design-006',
    cat: 'design',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design CI/CD and GitOps for a regulated company (bank / healthcare) that needs audit trails, segregation of duties and change approval.',
    a: `<h4>1. Requirements</h4>
<ul><li>Segregation of duties (the author can't approve their own prod change), full traceability from commit to production, evidence for auditors (SOX, PCI DSS, DORA, HIPAA), signed artifacts, deploy daily without a manual change board for standard changes.</li></ul>
<h4>2. Architecture</h4>
<ol>
<li><b>Source:</b> protected main branch, mandatory PR review (2 reviewers, CODEOWNERS), signed commits, branch rulesets, no direct pushes (including admins).</li>
<li><b>CI</b> on ephemeral, isolated runners: unit tests, SAST, SCA/licence checks, secrets scanning, IaC scanning (Checkov/tfsec), container scan; build once, produce an <b>SBOM</b> and <b>SLSA provenance</b>, sign with cosign/KMS-backed keys.</li>
<li><b>Artifact</b> pushed to an immutable registry (tag immutability); promoted between environments by digest, never rebuilt.</li>
<li><b>GitOps CD:</b> environment repos; promotion to prod is a PR that needs approval from a separate "release approver" group. Argo CD / Flux pulls (no CI credentials into prod clusters). Admission control verifies signatures and provenance.</li>
<li><b>Change management:</b> pipeline automatically creates/updates the ServiceNow change record with links (PR, tests, scan results) and pre-approved standard changes go through without a CAB; normal changes wait for approval through an API gate.</li>
</ol>
<h4>3. Per-cloud services</h4>
<table><tr><th>Concern</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>CI</td><td>CodeBuild / GitHub Actions with OIDC</td><td>Cloud Build private pools</td><td>Azure Pipelines / GitHub Actions, Managed DevOps Pools</td></tr>
<tr><td>Signing / attestation</td><td>AWS Signer, KMS + cosign</td><td>Binary Authorization + Cloud KMS, SLSA provenance</td><td>Notation + Key Vault, ACR</td></tr>
<tr><td>Admission</td><td>Kyverno / Gatekeeper on EKS</td><td>Binary Authorization on GKE / Cloud Run</td><td>Azure Policy (Ratify / image integrity) on AKS</td></tr>
<tr><td>Approvals</td><td>CodePipeline manual approval / GitHub environments</td><td>Cloud Deploy approvals</td><td>Azure DevOps environments + checks</td></tr>
<tr><td>Audit</td><td>CloudTrail Lake, Config</td><td>Cloud Audit Logs</td><td>Activity Log, Azure DevOps audit streams</td></tr></table>
<h4>4. Security</h4>
<ul><li>No long-lived cloud credentials anywhere: OIDC federation scoped per repo + environment.</li><li>Prod deploy identity only usable by the GitOps controller; humans have read-only prod with JIT elevation via PIM/Identity Center/PAM, logged and time-boxed.</li><li>Policy as code (OPA) gates: no critical CVEs, required labels, approved base images.</li></ul>
<h4>5. HA / DR of the toolchain</h4>
<p>The pipeline is a tier-1 system itself: replicated registries, backups of Git and Argo config, documented break-glass deploy path for incidents (with retrospective approval).</p>
<h4>6. Observability and evidence</h4>
<p>Every deployment emits an event (who, what digest, which approval, which change ticket) to an immutable log (WORM storage, 7 years). DORA metrics dashboard. Auditors get a self-service report instead of screenshots.</p>
<h4>7. Trade-offs</h4>
<ul><li>Strict approvals slow lead time; offset with small batches and risk-based classification (standard vs normal changes).</li><li>GitOps pull model improves security but needs tooling for drift and secret management (External Secrets).</li></ul>`,
    diagram: { title: 'Regulated delivery', flow: ['PR + 2 reviewers', 'CI: test, scan, SBOM', 'Sign + provenance', 'Promotion PR approval', 'Argo CD (pull)', 'Admission verify'] },
    tips: ['Build once, promote by digest', 'Separate approver from author; enforced, not policy text', 'Automated evidence and change tickets'],
    tags: ['design', 'cicd', 'gitops', 'compliance']
  },
  {
    id: 'design-007',
    cat: 'design',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'How would you migrate a large on-prem Java monolith with an Oracle database to the cloud?',
    a: `<h4>1. Requirements and discovery</h4>
<ul><li>Discover dependencies (agent-based discovery tools, flow logs, interviews): integrations, batch jobs, file shares, hard-coded IPs, licensing. Define business goals: data center exit date, cost, agility. Define downtime tolerance (e.g. a 2 h maintenance window).</li></ul>
<h4>2. Strategy (the 7 Rs)</h4>
<p>Rehost, Replatform, Repurchase, Refactor, Relocate, Retain, Retire. For a monolith with a deadline: <b>replatform first, then refactor incrementally</b>:</p>
<ol>
<li><b>Phase 1 (move):</b> containerise the monolith (or run it on VMs), managed DB, same architecture. Low risk.</li>
<li><b>Phase 2 (improve):</b> CI/CD, autoscaling, observability, cache, externalised sessions/config.</li>
<li><b>Phase 3 (modernise):</b> <b>strangler fig</b>: put a gateway in front, carve out bounded contexts (e.g. notifications, search) as new services, route paths to them gradually.</li>
</ol>
<h4>3. Per-cloud services</h4>
<table><tr><th>Concern</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Discovery / planning</td><td>Migration Hub, Application Discovery Service, Transform</td><td>Migration Center</td><td>Azure Migrate</td></tr>
<tr><td>VM rehost</td><td>Application Migration Service (MGN)</td><td>Migrate to Virtual Machines</td><td>Azure Migrate server migration</td></tr>
<tr><td>Containers</td><td>ECS/EKS</td><td>GKE / Cloud Run</td><td>AKS / App Service / Container Apps</td></tr>
<tr><td>Oracle path</td><td>RDS for Oracle (lift) or Aurora PostgreSQL via SCT + DMS</td><td>Oracle Database@Google Cloud, or AlloyDB via Database Migration Service</td><td>Oracle Database@Azure, or Azure PostgreSQL via DMS / ora2pg</td></tr>
<tr><td>Hybrid link</td><td>Direct Connect</td><td>Cloud Interconnect</td><td>ExpressRoute</td></tr></table>
<h4>4. Data migration with minimal downtime</h4>
<ul><li>Full load + <b>CDC</b> replication (DMS / Database Migration Service / GoldenGate) while the old system runs; validate row counts and checksums; cut over in a window: freeze writes, wait for CDC lag 0, switch connection strings, keep reverse replication for rollback.</li><li>Oracle to PostgreSQL conversion is the biggest risk: PL/SQL packages, sequences, data types. Budget for it or keep Oracle initially (Oracle Database@cloud services avoid licensing headaches).</li></ul>
<h4>5. HA / DR, security</h4>
<p>Multi-AZ from day one (improves over the single on-prem DC), landing zone with guardrails before the first workload, identity federated with the corporate IdP, secrets moved out of property files into the secret manager.</p>
<h4>6. CI/CD</h4>
<p>Containerise with a reproducible build, IaC for all environments, automated regression suite (the critical safety net for refactoring), blue/green cutover by DNS or LB weights.</p>
<h4>7. Observability</h4>
<p>Baseline on-prem performance first (latency, throughput, batch durations) so you can prove parity. APM agents (OpenTelemetry Java agent) before and after.</p>
<h4>8. Trade-offs</h4>
<ul><li>Lift-and-shift is fast but often costs more than on-prem unless right-sized; plan the optimisation phase.</li><li>Latency between cloud app and on-prem dependencies during transition (chatty JDBC over WAN kills performance), so migrate tightly coupled pieces together ("move groups").</li></ul>`,
    diagram: { title: 'Strangler migration', flow: ['On-prem monolith', 'Rehost / replatform', 'API gateway', ['Monolith (cloud)', 'New services'], 'Managed DB (CDC)'] },
    tips: ['Use the 7 Rs and phase the migration', 'CDC-based DB migration with rollback path', 'Move groups to avoid chatty WAN calls'],
    tags: ['design', 'migration']
  },
  {
    id: 'design-008',
    cat: 'design',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Black Friday is in 6 weeks and marketing expects 10x normal traffic. How do you prepare the platform?',
    a: `<h4>1. Requirements</h4>
<ul><li>10x baseline (say 2k rps to 20k rps, with 30-second bursts to 30k), checkout must stay up (degrading browsing is acceptable), p99 checkout under 1 s, zero data loss on orders.</li></ul>
<h4>2. Plan (6 weeks)</h4>
<ol>
<li><b>Week 1: model and find bottlenecks.</b> Map the critical path (CDN, LB, web, cart, checkout, payment, DB). Identify non-elastic components: the relational DB, third-party payment API rate limits, licence-bound systems, NAT ports, cloud quotas.</li>
<li><b>Week 2: quotas and capacity.</b> Raise quotas (vCPU, Lambda concurrency, LB capacity units, IP addresses). Buy <b>capacity reservations</b> / reserved capacity in the regions and AZs you need. Pre-warm load balancers where applicable (AWS ALB LCU reservation, contact support for others).</li>
<li><b>Weeks 2-4: harden.</b>
<ul><li>CDN: cache product pages and APIs aggressively (stale-while-revalidate); offload 80-90% of reads.</li><li>Cache-aside Redis for catalogue/pricing; DB read replicas; connection pooling (RDS Proxy / PgBouncer).</li><li>Make checkout asynchronous: accept order into a queue, process at a controlled rate.</li><li>Virtual waiting room for extreme bursts.</li><li>Feature flags to switch off expensive features (recommendations, live inventory counts) under load.</li><li>Rate limiting and bot protection at the WAF (scalpers).</li></ul></li>
<li><b>Weeks 4-5: load test</b> at 15x with realistic user journeys (k6 / Gatling / Distributed Load Testing on AWS), in a prod-like environment or prod at night. Run chaos tests: kill an AZ, slow the payment API.</li>
<li><b>Week 6: freeze and operate.</b> Change freeze, pre-scale (scheduled scaling raises the minimums the night before, since reactive autoscaling is too slow for a 30-second spike), war room, runbooks, on-call rota with vendors on standby.</li>
</ol>
<h4>3. Per-cloud services</h4>
<table><tr><th>Lever</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Edge cache + WAF</td><td>CloudFront + WAF + Shield Advanced</td><td>Cloud CDN + Cloud Armor</td><td>Front Door Premium</td></tr>
<tr><td>Pre-scaling</td><td>ASG scheduled / predictive scaling, warm pools, ODCRs</td><td>MIG scaling schedules, reservations</td><td>VMSS scheduled autoscale, capacity reservations</td></tr>
<tr><td>Queue buffering</td><td>SQS</td><td>Pub/Sub</td><td>Service Bus</td></tr>
<tr><td>K8s burst capacity</td><td>Karpenter + overprovisioning pause pods</td><td>GKE balloon pods / Autopilot</td><td>AKS NAP + overprovisioning</td></tr>
<tr><td>Load test</td><td>Distributed Load Testing on AWS</td><td>k6 on GKE</td><td>Azure Load Testing</td></tr></table>
<h4>4. Observability</h4>
<p>Business dashboard (orders/min, conversion, payment success rate) next to technical SLOs; alerts tuned for the event; real-user monitoring.</p>
<h4>5. Trade-offs</h4>
<ul><li>Over-provisioning for a day costs far less than lost revenue; scale back down automatically afterwards.</li><li>Graceful degradation (serve cached, slightly stale prices or stock) beats total failure; agree on it with the business in advance.</li></ul>`,
    diagram: { title: 'Peak traffic shape', flow: ['Users / bots', 'CDN + WAF + queue room', 'Pre-scaled app tier', 'Redis cache', 'Order queue', 'DB (pooled)'] },
    tips: ['Identify non-elastic bottlenecks and quotas first', 'Pre-scale; reactive autoscaling is too slow for spikes', 'Load test above target and practise failure'],
    followups: ['The payment provider limits you to 500 tps. What do you do?'],
    tags: ['design', 'scaling', 'performance']
  },
  {
    id: 'design-009',
    cat: 'design',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Leadership asks you to reduce the cloud bill by 40% within two quarters without hurting reliability. What is your plan?',
    a: `<h4>1. Visibility first (weeks 1-3)</h4>
<ul><li>Enable detailed billing exports: AWS CUR 2.0 / Data Exports to Athena, GCP billing export to BigQuery, Azure Cost Management exports (FOCUS format to compare clouds).</li><li>Enforce tagging/labels (team, service, env) with policy; aim for 95%+ allocated spend. Showback dashboards per team.</li><li>Find the top 20 line items; usually 80% of spend sits in compute, databases, storage, data transfer and logging.</li></ul>
<h4>2. Quick wins (month 1-2, typically 15-20%)</h4>
<ul>
<li>Delete waste: unattached disks, old snapshots, idle load balancers, unused IPs (AWS charges for public IPv4 now), orphaned dev environments. Schedule non-prod off at nights/weekends (about 65% saving on those resources).</li>
<li>Right-size: compute optimiser recommendations (AWS Compute Optimizer, GCP Recommender, Azure Advisor). Many VMs and pods run under 20% CPU.</li>
<li>Storage lifecycle policies and intelligent tiering; log retention and exclusion filters (logging is often 5-10% of the bill).</li>
<li>Network: VPC endpoints instead of NAT, keep traffic in-AZ, CDN for egress.</li>
</ul>
<h4>3. Commitments (month 2-3, another 15-25%)</h4>
<ul><li>Cover the stable baseline (around 70-80% of steady usage) with Savings Plans / Reserved Instances (AWS), committed use discounts (GCP), reservations / savings plans (Azure). 1-year no-upfront for flexibility, 3-year for very stable workloads (up to about 66-72% off).</li><li>Spot / Spot VMs / Azure Spot for stateless, fault-tolerant work (CI runners, batch, K8s with Karpenter): 60-90% off.</li></ul>
<h4>4. Architectural (quarter 2, 10-20%)</h4>
<ul><li>ARM: Graviton / Axion / Cobalt instances, about 20-40% better price-performance.</li><li>Kubernetes efficiency: set requests from real usage (VPA recommendations), consolidation (Karpenter), bin-packing; typical clusters run at 30% utilisation.</li><li>Move spiky workloads to serverless; managed DB right-sizing, Aurora I/O-Optimized vs Standard choice; gp2 to gp3 (20% cheaper).</li></ul>
<h4>5. Governance so it stays down</h4>
<ul><li>FinOps practice: monthly reviews with teams, unit economics (cost per order/customer), budgets + anomaly detection alerts, cost estimates in PRs (Infracost).</li></ul>
<h4>Per-cloud tooling</h4>
<table><tr><th></th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Analysis</td><td>Cost Explorer, CUR, Cost Optimization Hub</td><td>Billing reports, BigQuery export, FinOps hub</td><td>Cost Management + Advisor</td></tr>
<tr><td>Commitments</td><td>Savings Plans, RIs</td><td>CUDs (resource and spend-based)</td><td>Reservations, Savings Plan for compute</td></tr>
<tr><td>Spot</td><td>EC2 Spot</td><td>Spot VMs</td><td>Azure Spot VMs</td></tr></table>
<h4>Trade-offs</h4>
<p>Commitments lock you in, so right-size <b>before</b> committing. Spot needs interruption handling. Don't cut redundancy that protects SLOs: measure reliability alongside cost every month.</p>`,
    diagram: { title: 'Cost reduction phases', flow: ['Visibility + tagging', 'Kill waste', 'Right-size', 'Commitments + Spot', 'Architecture changes', 'FinOps governance'] },
    tips: ['Visibility and allocation first', 'Right-size before buying commitments', 'Show expected % per lever to reach 40%'],
    tags: ['design', 'cost', 'finops']
  },
  {
    id: 'design-010',
    cat: 'design',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design a multi-tenant SaaS platform. How do you isolate tenants, and how do you handle a large enterprise tenant that demands dedicated resources?',
    a: `<h4>1. Requirements</h4>
<ul><li>2,000 SMB tenants + 20 enterprise tenants, noisy-neighbour protection, per-tenant data isolation, per-tenant cost visibility, data residency (EU/US), tenant onboarding fully automated.</li></ul>
<h4>2. Isolation models</h4>
<table><tr><th>Model</th><th>Isolation</th><th>Cost per tenant</th><th>Use for</th></tr>
<tr><td><b>Pool</b> (shared everything, tenant_id column)</td><td>Logical (row-level security)</td><td>Lowest</td><td>SMB / free tier</td></tr>
<tr><td><b>Bridge</b> (shared compute, schema or DB per tenant)</td><td>Data-level</td><td>Medium</td><td>Mid-market</td></tr>
<tr><td><b>Silo</b> (dedicated stack / account / project / subscription)</td><td>Strong</td><td>Highest</td><td>Enterprise, regulated</td></tr></table>
<p>Use a <b>tiered, cell-based</b> design: the same IaC deploys a "cell" (complete stack). Pooled cells host many small tenants; a silo cell hosts one enterprise tenant. A global control plane handles onboarding, routing and billing.</p>
<h4>3. Architecture</h4>
<ul>
<li><b>Routing:</b> tenant resolved from the subdomain or JWT claim at the edge; a tenant catalogue maps tenant to cell to region.</li>
<li><b>Identity:</b> tenant-aware tokens; the tenant ID is a claim, enforced in every layer (API, DB row-level security, storage prefix).</li>
<li><b>Data isolation in pooled cells:</b> PostgreSQL RLS policies, or per-tenant IAM credentials scoped by tag/prefix (AWS ABAC with session tags, e.g. <code>dynamodb:LeadingKeys</code> = tenant ID).</li>
<li><b>Noisy neighbours:</b> per-tenant rate limits and quotas at the API gateway, per-tenant queues or fair scheduling, and moving heavy tenants to their own cell.</li>
</ul>
<h4>4. Per-cloud services</h4>
<table><tr><th>Need</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Silo boundary</td><td>Account per enterprise tenant (Organizations)</td><td>Project per tenant (folders)</td><td>Subscription per tenant</td></tr>
<tr><td>Tenant identity</td><td>Cognito / external IdP, IAM ABAC</td><td>Identity Platform (multi-tenancy)</td><td>Entra External ID</td></tr>
<tr><td>Rate limiting</td><td>API Gateway usage plans</td><td>Apigee / API Gateway quotas</td><td>API Management products/policies</td></tr>
<tr><td>Cost per tenant</td><td>Cost allocation tags, split cost allocation</td><td>Labels + BigQuery billing export</td><td>Tags + Cost Management</td></tr></table>
<h4>5. HA/DR, security, deployment</h4>
<ul><li>Cells limit blast radius: a bad deploy hits one cell first (deploy waves: canary cell, then pooled cells, then enterprise silos at agreed windows).</li><li>Per-tenant encryption keys (envelope encryption, customer-managed keys for enterprise / BYOK).</li><li>Automated tenant provisioning pipeline (Step Functions / Workflows / Durable Functions) creating accounts, DBs, DNS.</li></ul>
<h4>6. Observability</h4>
<p>Every log/metric/trace carries tenant_id; per-tenant SLO dashboards for enterprise customers; cost per tenant vs revenue per tenant.</p>
<h4>7. Trade-offs</h4>
<p>Silos are simpler to reason about for security but multiply operational overhead (hundreds of stacks to upgrade), so automation is mandatory. Pools are efficient but need rigorous testing of tenant isolation (automated cross-tenant access tests in CI).</p>`,
    diagram: { title: 'Cell-based SaaS', flow: ['Tenant request', 'Edge + tenant router', 'Tenant catalogue', ['Pooled cell', 'Silo cell (enterprise)'], 'Per-tenant data/keys'] },
    tips: ['Pool / bridge / silo vocabulary', 'Cells for blast radius and tiering', 'Tenant context enforced at every layer'],
    tags: ['design', 'saas', 'multi-tenancy']
  },
  {
    id: 'design-011',
    cat: 'design',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Design a centralised observability platform (logs, metrics, traces) for 200 services across multiple accounts and clusters.',
    a: `<h4>1. Requirements</h4>
<ul><li>About 5 TB logs/day, 20M active metric series, traces for all services, 30 days hot search, 1-year (security logs 7-year) retention, multi-account, cost under control, OpenTelemetry-based to avoid vendor lock-in.</li></ul>
<h4>2. Architecture</h4>
<ol>
<li><b>Instrumentation:</b> OpenTelemetry SDKs/auto-instrumentation; structured JSON logs with trace_id; standard resource attributes (service.name, env, team).</li>
<li><b>Collection:</b> OTel Collector as DaemonSet (logs, node metrics) + gateway Deployment (tail-based sampling, attribute processing, routing). Fluent Bit is an option for logs.</li>
<li><b>Pipeline:</b> Kafka / Kinesis / Pub/Sub / Event Hubs buffer for logs, so backend outages don't drop data.</li>
<li><b>Backends:</b> metrics in Prometheus-compatible long-term storage (Mimir / managed Prometheus), logs in Loki / OpenSearch / cloud native, traces in Tempo / Jaeger / cloud native; Grafana as the single pane.</li>
<li><b>Tiering:</b> hot (7-30 days, searchable) then cold object storage (Parquet, queried with Athena / BigQuery / ADX when needed).</li>
</ol>
<h4>3. Per-cloud services</h4>
<table><tr><th>Signal</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Metrics</td><td>Amazon Managed Service for Prometheus</td><td>Managed Service for Prometheus</td><td>Azure Monitor managed Prometheus</td></tr>
<tr><td>Logs</td><td>CloudWatch Logs (cross-account), OpenSearch</td><td>Cloud Logging (org sinks, Log Analytics)</td><td>Log Analytics workspaces</td></tr>
<tr><td>Traces</td><td>X-Ray / CloudWatch Application Signals</td><td>Cloud Trace</td><td>Application Insights</td></tr>
<tr><td>Dashboards</td><td>Amazon Managed Grafana</td><td>Cloud Monitoring / Grafana</td><td>Azure Managed Grafana</td></tr>
<tr><td>Cross-account</td><td>CloudWatch cross-account observability (OAM)</td><td>Metrics scopes, aggregated sinks</td><td>Central workspaces + Azure Lighthouse</td></tr></table>
<h4>4. Cost control</h4>
<ul><li>Drop debug logs in prod at the collector; sample traces (keep 100% errors and slow traces, about 5-10% of the rest with tail sampling).</li><li>Cardinality governance: block high-cardinality labels (user_id, request_id) in metrics; per-team series limits.</li><li>Chargeback per team by ingestion volume.</li></ul>
<h4>5. HA, security</h4>
<p>Collectors with persistent queues, backends replicated across zones; PII scrubbing processors; RBAC per team (multi-tenant Grafana orgs / Loki tenants); security logs into a separate locked account feeding the SIEM.</p>
<h4>6. Deployment</h4>
<p>Collector config, dashboards and alert rules as code (Grafana provisioning, PrometheusRule CRDs) in Git, deployed by GitOps; SLO definitions generated from service catalogue metadata (OpenSLO / Sloth).</p>
<h4>7. Trade-offs</h4>
<p>Self-hosted LGTM stack: cheapest at scale but needs a team. SaaS (Datadog, Grafana Cloud, New Relic): fastest but can cost millions at 5 TB/day. Cloud-native: integrated but fragmented across clouds. OpenTelemetry keeps the option to switch.</p>`,
    diagram: { title: 'Telemetry pipeline', flow: ['Apps (OTel SDK)', 'OTel Collectors', 'Buffer (Kafka)', ['Metrics store', 'Log store', 'Trace store'], 'Grafana + alerts'] },
    tips: ['OpenTelemetry for portability', 'Tail sampling and cardinality control for cost', 'Buffer to protect against backend outages'],
    tags: ['design', 'observability']
  },
  {
    id: 'design-012',
    cat: 'design',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design a globally distributed, low-latency API (users on 4 continents) with active-active regions. How do you handle the data layer?',
    a: `<h4>1. Requirements</h4>
<ul><li>p95 under 100 ms for reads worldwide, writes under 300 ms, survive a full region loss with no manual action, 99.99% availability, user data subject to residency rules (EU data stays in the EU).</li></ul>
<h4>2. Architecture</h4>
<ul>
<li><b>Edge:</b> anycast global LB / CDN routes users to the nearest healthy region; edge caching for public GET responses; edge auth (JWT validation) where possible.</li>
<li><b>Regions:</b> 3-4 (us-east, eu-west, ap-southeast, sa-east), each a complete stateless stack.</li>
<li><b>Data, the hard part.</b> Classify data:
<table><tr><th>Data class</th><th>Approach</th></tr>
<tr><td>Reference/catalogue (read-heavy)</td><td>Single writer, replicated read replicas + cache in every region</td></tr>
<tr><td>User profile / sessions</td><td><b>Home region</b> per user (partitioned by geography); cross-region requests routed to the home region; satisfies residency</td></tr>
<tr><td>Globally shared, must be consistent (inventory, balances)</td><td>Globally consistent DB (Spanner, Cosmos DB strong in one write region, Aurora DSQL) and accept higher write latency</td></tr>
<tr><td>Counters, likes, carts</td><td>Multi-writer with conflict resolution (CRDTs / last-writer-wins)</td></tr></table></li>
</ul>
<h4>3. Per-cloud services</h4>
<table><tr><th>Need</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Global entry</td><td>CloudFront + Global Accelerator / Route 53 latency</td><td>Global external Application LB</td><td>Front Door</td></tr>
<tr><td>Multi-writer NoSQL</td><td>DynamoDB global tables (now with multi-region strong consistency option)</td><td>Firestore multi-region / Bigtable replication</td><td>Cosmos DB multi-region writes</td></tr>
<tr><td>Globally consistent SQL</td><td>Aurora DSQL, Aurora Global Database (single writer)</td><td>Spanner multi-region</td><td>Cosmos DB for PostgreSQL / Azure SQL geo-replication (single writer)</td></tr>
<tr><td>Cache</td><td>ElastiCache Global Datastore</td><td>Memorystore per region</td><td>Azure Managed Redis active geo-replication</td></tr></table>
<h4>4. HA / DR</h4>
<p>Each region sized at N+1 (with 4 regions, each runs at 75% max so 3 can absorb the 4th). Health-based routing at the edge; failover tested monthly by draining a region. Home-region users fail over to a designated partner region (within the same residency zone).</p>
<h4>5. Security</h4>
<p>Region-specific KMS keys, data residency enforced via policy (allowed regions per data class), WAF at the edge, mTLS between regions.</p>
<h4>6. CI/CD</h4>
<p>Deploy region by region in waves (smallest-traffic region first, bake time 1 h, automatic rollback on SLO regression). Never deploy all regions simultaneously.</p>
<h4>7. Observability</h4>
<p>Per-region SLOs + a global SLO, replication lag dashboards, conflict-rate metrics for multi-writer tables, synthetic probes from every continent.</p>
<h4>8. Trade-offs</h4>
<ul><li>CAP/PACELC: you trade consistency for latency. Strongly consistent global writes cost a cross-continent round trip (100-200 ms).</li><li>Multi-writer means conflict handling in the application. Avoid it for money.</li><li>Cost: 4 full stacks plus cross-region replication traffic ($0.02/GB on AWS between regions).</li></ul>`,
    diagram: { title: 'Global active-active', flow: ['Users (4 continents)', 'Anycast edge + CDN', ['US region', 'EU region', 'APAC region'], 'Data by class', 'Home-region replicas'] },
    tips: ['Classify data by consistency need', 'Home-region pattern for residency', 'Wave deployments per region'],
    tags: ['design', 'global', 'databases']
  },
  {
    id: 'design-013',
    cat: 'design',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design a secure, self-service landing zone for 200+ accounts / projects / subscriptions, so teams get an environment in minutes.',
    a: `<h4>1. Requirements</h4>
<ul><li>Teams request an environment via a portal or PR; it's ready in under 30 minutes with networking, identity, logging, security tooling and budgets. Guardrails prevent drift from security baselines. Central teams don't become a ticket bottleneck.</li></ul>
<h4>2. Architecture</h4>
<ol>
<li><b>Hierarchy:</b> org with OUs / folders / management groups for Platform, Prod, Non-prod, Sandbox, Suspended. Preventive guardrails at the top.</li>
<li><b>Vending machine:</b> a Git repo with one YAML file per account (owner, cost center, env, network size). A merged PR triggers a pipeline that creates the account, places it in the hierarchy, attaches a network (IPAM allocation + hub attachment), configures SSO groups, deploys the baseline (logging, security, budgets), and registers it in the CMDB.</li>
<li><b>Baseline stack:</b> centralised audit logs, threat detection, config recording, default-deny public storage, encryption defaults, budget alerts, DNS delegation.</li>
<li><b>Detective + corrective controls:</b> compliance rules with auto-remediation.</li>
</ol>
<h4>3. Per-cloud services</h4>
<table><tr><th>Component</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Landing zone framework</td><td>Control Tower + Account Factory for Terraform (AFT)</td><td>Cloud Foundation Fabric / Terraform example foundation, project factory</td><td>Azure Landing Zones (ALZ) + subscription vending module</td></tr>
<tr><td>Preventive guardrails</td><td>SCPs, RCPs, declarative policies</td><td>Organization Policies, IAM deny</td><td>Azure Policy (Deny), management group RBAC</td></tr>
<tr><td>Detective</td><td>Config, Security Hub, GuardDuty</td><td>Security Command Center</td><td>Defender for Cloud, Policy compliance</td></tr>
<tr><td>Identity</td><td>IAM Identity Center</td><td>Cloud Identity / Workforce Identity Federation</td><td>Entra ID + PIM</td></tr>
<tr><td>Network</td><td>IPAM + Transit Gateway via RAM</td><td>Shared VPC host projects</td><td>Hub/Virtual WAN + AVNM</td></tr>
<tr><td>Logging</td><td>Org CloudTrail to Log Archive account</td><td>Org-level log sinks</td><td>Diagnostic settings policy to central Log Analytics</td></tr></table>
<h4>4. Security</h4>
<ul><li>No IAM users / keys; SSO only, permission sets mapped to IdP groups; break-glass accounts in a safe with alerting on use.</li><li>Region restrictions, no public IPs in Corp zones, mandatory encryption, mandatory tags.</li><li>Security tooling delegated to a security account the workload teams can't modify.</li></ul>
<h4>5. Deployment</h4>
<p>Everything in Terraform with policy tests (OPA) in CI. Guardrail changes go first to a policy-staging OU with canary accounts. Account baselines updated via StackSets / pipeline fan-out with drift detection.</p>
<h4>6. Observability</h4>
<p>Compliance score per account, guardrail violation trends, time-to-provision metric, cost per account dashboards.</p>
<h4>7. Trade-offs</h4>
<p>Tight preventive guardrails reduce risk but create friction; use an exception process with expiry (policy exemptions) and sandbox OUs with looser rules plus spending caps. Control Tower is quick to start but less flexible than a fully custom Terraform landing zone.</p>`,
    diagram: { title: 'Account vending', flow: ['PR: account.yaml', 'Vending pipeline', 'Create + place in OU', 'Network + SSO', 'Security baseline', 'Ready (minutes)'] },
    tips: ['Account vending as code via PRs', 'Preventive vs detective vs corrective controls', 'Test guardrails in a staging OU'],
    tags: ['design', 'governance', 'landing-zone']
  },
  {
    id: 'design-014',
    cat: 'design',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Design progressive delivery (canary / blue-green) with automated rollback for a high-traffic service.',
    a: `<h4>1. Requirements</h4>
<ul><li>50 deploys/day across services, a bad release must reach under 5% of users and be rolled back automatically within 5 minutes, no manual babysitting, database changes included.</li></ul>
<h4>2. Strategy comparison</h4>
<table><tr><th>Strategy</th><th>Rollback speed</th><th>Cost</th><th>Risk exposure</th></tr>
<tr><td>Rolling</td><td>Slow (roll forward/back)</td><td>Low</td><td>Gradual but uncontrolled</td></tr>
<tr><td>Blue/green</td><td>Instant (switch back)</td><td>2x capacity during deploy</td><td>All users at switch time</td></tr>
<tr><td><b>Canary</b></td><td>Fast</td><td>Small extra</td><td>Controlled % of users</td></tr>
<tr><td>Feature flags</td><td>Instant, no deploy</td><td>Low</td><td>Per user/segment</td></tr></table>
<h4>3. Architecture</h4>
<ol>
<li>Deploy the new version alongside the old (Kubernetes: Argo Rollouts / Flagger; serverless: version aliases; VMs: second target group).</li>
<li>Shift traffic in steps: 1%, 5%, 25%, 50%, 100%, with a 5-10 min pause per step.</li>
<li><b>Automated analysis</b> at each step: compare canary vs baseline on error rate, p99 latency, saturation and business KPIs (checkout success), using Prometheus/CloudWatch/Cloud Monitoring queries. Fail, then automatic abort and traffic back to stable.</li>
<li>Decouple deploy from release with feature flags (OpenFeature + LaunchDarkly / Unleash / AppConfig).</li>
</ol>
<h4>4. Per-cloud services</h4>
<table><tr><th>Target</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Kubernetes</td><td>EKS + Argo Rollouts with ALB weighted target groups</td><td>GKE + Gateway API traffic splitting / Cloud Deploy canary</td><td>AKS + Argo Rollouts / Flagger with App Gateway for Containers</td></tr>
<tr><td>Serverless / PaaS</td><td>Lambda alias weights + CodeDeploy alarms; ECS blue/green</td><td>Cloud Run revision traffic splits</td><td>App Service slots traffic routing; Container Apps revisions</td></tr>
<tr><td>Feature flags</td><td>AppConfig feature flags</td><td>Firebase Remote Config / third party</td><td>App Configuration feature manager</td></tr></table>
<h4>5. Database changes</h4>
<p>Expand/contract: add nullable columns/tables (expand), deploy code writing both, backfill, switch reads, then remove old columns (contract) in a later release. Every app version must work with the schema of N-1 and N+1. Never couple a destructive migration to a canary.</p>
<h4>6. Observability</h4>
<p>Version label on all metrics and traces so canary and baseline can be compared; deployment annotations on dashboards; DORA metrics (change failure rate, MTTR).</p>
<h4>7. Trade-offs</h4>
<p>Low-traffic services don't produce statistically meaningful canary signals at 1%: use longer bake times, synthetic traffic, or blue/green with smoke tests. Session stickiness can skew canary results. Header-based routing lets internal users test first.</p>`,
    diagram: { title: 'Canary with analysis', flow: ['New version', '1% to 5% traffic', 'Metric analysis', '25% to 50%', '100% promote', 'Auto rollback on fail'] },
    tips: ['Automated analysis vs baseline, not just health checks', 'Expand/contract DB migrations', 'Low-traffic canary limitation'],
    tags: ['design', 'deployment', 'cicd']
  },
  {
    id: 'design-015',
    cat: 'design',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design a backup and ransomware-resilient recovery strategy for the company\'s cloud estate.',
    a: `<h4>1. Requirements</h4>
<ul><li>Assume an attacker gains admin credentials in a production account. Backups must survive deletion and encryption attempts; recover critical systems within 24 h; meet 3-2-1-1-0 (3 copies, 2 media, 1 offsite, 1 immutable/air-gapped, 0 errors in restore tests).</li></ul>
<h4>2. Architecture</h4>
<ul>
<li><b>Central backup policies</b> applied by tag (e.g. <code>backup=gold</code>: hourly snapshots 7 days, daily 35 days, monthly 1 year).</li>
<li><b>Logical air gap:</b> backups copied to a separate <b>vault account/project/subscription</b> in another region, under a different identity boundary (ideally a separate org/tenant for the most critical data), with no standing human access.</li>
<li><b>Immutability:</b> WORM vault locks in compliance mode (can't be shortened, even by root), object lock on storage, legal holds.</li>
<li><b>Infrastructure recovery:</b> IaC and Git repos backed up outside the primary platform; container images and artifacts replicated; secrets/keys backup (KMS keys are a single point of failure: a deleted key makes encrypted backups useless; use multi-region keys and deletion waiting periods).</li>
<li><b>Isolated recovery environment:</b> clean account/VPC where backups are restored and scanned before reconnecting to production.</li>
</ul>
<h4>3. Per-cloud services</h4>
<table><tr><th>Capability</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Central backup</td><td>AWS Backup + Organizations backup policies</td><td>Backup and DR Service, backup plans</td><td>Azure Backup, Backup Center / Business Continuity Center</td></tr>
<tr><td>Immutable vault</td><td>Backup Vault Lock (compliance), logically air-gapped vault</td><td>Backup vaults with enforced retention</td><td>Immutable vaults (locked), soft delete, multi-user authorisation (Resource Guard)</td></tr>
<tr><td>Object immutability</td><td>S3 Object Lock</td><td>Bucket Lock / object retention</td><td>Blob immutable storage (WORM)</td></tr>
<tr><td>Threat detection</td><td>GuardDuty (incl. malware scan of backups)</td><td>Security Command Center</td><td>Defender for Cloud</td></tr></table>
<h4>4. Detection and response</h4>
<p>Alerts on mass deletion, backup policy changes, KMS key disable/schedule-deletion, unusual snapshot sharing, and spikes in S3/Blob write or encryption activity. A runbook covering containment (revoke sessions, SCP deny-all on the compromised account), forensics, recovery order by business priority.</p>
<h4>5. Testing</h4>
<p>Automated restore tests weekly for samples (AWS Backup restore testing, scripted elsewhere) with integrity checks; a full ransomware game day yearly with the business. Measure actual RTO.</p>
<h4>6. Trade-offs</h4>
<p>Compliance-mode locks mean mistakes (wrong retention) can't be undone and cost money until expiry: test in governance mode first. Cross-region copies double storage cost; tier old backups to cold/archive tiers.</p>`,
    diagram: { title: 'Backup isolation', flow: ['Prod accounts', 'Backup policies by tag', 'Cross-account copy', 'Locked vault (WORM)', 'Isolated restore env'] },
    tips: ['Separate identity boundary for backups', 'Immutable compliance locks + KMS key protection', 'Test restores, not just backups'],
    tags: ['design', 'security', 'dr', 'backup']
  },
  {
    id: 'design-016',
    cat: 'design',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Design a scalable CI build infrastructure for 500 engineers (thousands of jobs/day) that is fast, secure and cheap.',
    a: `<h4>1. Requirements</h4>
<ul><li>5,000 jobs/day with peaks around 10:00-16:00, queue time under 30 s, builds under 10 min, untrusted PR code isolated from secrets, cost-efficient, private network access to internal registries.</li></ul>
<h4>2. Architecture</h4>
<ul>
<li><b>Ephemeral runners</b>: one job per runner, destroyed afterwards (no state leaks between jobs or tenants). Kubernetes-based autoscaling (Actions Runner Controller, GitLab Runner Kubernetes executor) or VM-based autoscaling.</li>
<li><b>Autoscaling on queue depth</b>, scale to near zero at night; warm pool for the morning.</li>
<li><b>Spot capacity</b> for most jobs (with retries), on-demand for release builds.</li>
<li><b>Caching:</b> dependency caches in object storage, Docker layer caching (BuildKit registry cache), remote build cache (Bazel/Gradle/Nx), pull-through registry caches for Docker Hub/npm/Maven to avoid rate limits and egress.</li>
<li><b>Isolation:</b> runner pools per trust level: untrusted fork PRs on a pool with no secrets and no network to internal systems; trusted main-branch builds on a pool with OIDC federation to clouds. Rootless/Kaniko/BuildKit builds, or microVMs (Firecracker / gVisor / Kata) for strong isolation.</li>
</ul>
<h4>3. Per-cloud services</h4>
<table><tr><th>Need</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Runner compute</td><td>EKS + Karpenter Spot, or CodeBuild-hosted runners</td><td>GKE Spot node pools, Cloud Build private pools</td><td>AKS Spot pools, Managed DevOps Pools</td></tr>
<tr><td>Cache storage</td><td>S3 + ECR pull-through cache</td><td>Cloud Storage + Artifact Registry remote repos</td><td>Blob + ACR cache rules</td></tr>
<tr><td>Packages</td><td>CodeArtifact</td><td>Artifact Registry (Maven/npm/PyPI)</td><td>Azure Artifacts</td></tr>
<tr><td>Cloud auth</td><td>OIDC to IAM roles</td><td>Workload Identity Federation</td><td>Federated credentials</td></tr></table>
<h4>4. Security</h4>
<p>Least-privilege tokens per job (scoped GITHUB_TOKEN / CI_JOB_TOKEN), pinned action/image versions by digest, egress allowlisting for build pools, secrets only in protected environments, audit of runner registrations, SLSA provenance generated by the trusted builder.</p>
<h4>5. Observability</h4>
<p>Queue time, job duration percentiles, cache hit ratio, failure rate split into infra vs test failures, flaky test tracking, cost per pipeline. Slow pipelines are a developer productivity issue worth real money: 500 engineers x 10 min waiting/day is about 80 engineer-hours daily.</p>
<h4>6. Trade-offs</h4>
<p>Self-hosted runners: cheaper at scale and allow private access, but you own patching and security. SaaS-hosted larger runners: zero ops but cost more per minute. Spot can interrupt long builds, so keep jobs short and retryable.</p>`,
    diagram: { title: 'CI runner platform', flow: ['Git event', 'Job queue', 'Autoscaler', ['Untrusted pool', 'Trusted pool (OIDC)'], 'Caches + registry', 'Signed artifact'] },
    tips: ['Ephemeral, one-job runners', 'Separate trust pools for fork PRs', 'Caching layers and Spot for cost'],
    tags: ['design', 'cicd', 'platform-engineering']
  },
  {
    id: 'design-017',
    cat: 'design',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Your primary region has a major outage right now and the status page is still green. Walk through how you respond.',
    a: `<h4>1. First 5 minutes: assess</h4>
<ul><li>Declare an incident, assign an <b>incident commander</b>, communications lead and ops lead; open the bridge and status channel.</li><li>Confirm scope with your own signals rather than the provider status page (often delayed 15-60 min): SLO burn alerts, synthetic probes from outside the region, error rates by AZ/service, provider health APIs (AWS Health / Personal Health Dashboard, GCP Service Health, Azure Service Health / Resource Health).</li><li>Single AZ, or the whole region? A specific service (e.g. the control plane: can't launch instances) vs data plane (running workloads failing)?</li></ul>
<h4>2. Mitigate within the region if possible</h4>
<ul><li>AZ problem: evacuate the zone (AWS ARC zonal shift / zonal autoshift, drain nodes in that zone, LB cross-zone settings). Systems sized N+1 per AZ absorb it.</li><li>Control-plane problem: <b>stop deployments and scaling changes</b> (a scale-in now could remove capacity you can't get back), pause autoscaler scale-in and cluster autoscaler, avoid restarting healthy instances.</li></ul>
<h4>3. Decide on regional failover</h4>
<ul><li>Use pre-agreed criteria: e.g. if tier-0 SLO breach is expected to exceed 30 min, fail over. The decision belongs to the IC with business sign-off; it was agreed before the incident.</li><li>Execute the runbook: fence writes in primary, promote DB replicas in the DR region (Aurora Global / Cloud SQL replica / SQL failover group), scale DR compute, switch traffic (Route 53 ARC routing control, global LB backend weights, Front Door origin priority).</li><li>Verify with smoke tests and business metrics; communicate status to customers every 30 min.</li></ul>
<h4>4. Pitfalls I would watch for</h4>
<ul><li>Hidden regional dependencies: IAM Identity Center / SSO, KMS keys, secrets, CI/CD, container registries, DNS hosted in the failed region. That's why break-glass credentials and registries are replicated ahead of time.</li><li>Capacity: every customer in the region fails over at once, so DR regions run out of instance types. Capacity reservations or warm standby help.</li><li>Data divergence: record the replication position at promotion; reconcile later.</li></ul>
<h4>5. Recovery and failback</h4>
<p>Don't fail back immediately when the provider says "resolved". Wait for stability, re-establish replication in reverse, and fail back in a planned window. Then run a blameless post-incident review: timeline, detection gap (status page lag), action items (automation of manual steps, dependency map).</p>`,
    diagram: { title: 'Incident flow', flow: ['Detect (own signals)', 'Declare + roles', 'Freeze changes', 'AZ evacuate / failover', 'Verify + comms', 'Failback + review'] },
    tips: ['Trust your own telemetry over the status page', 'Freeze scale-in and deploys during control-plane issues', 'Hidden regional dependencies (SSO, KMS, registries)'],
    tags: ['design', 'incident-response', 'dr']
  },
  {
    id: 'design-018',
    cat: 'design',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design secure access to internal applications and cloud consoles for 5,000 employees and contractors without a traditional VPN (zero trust).',
    a: `<h4>1. Requirements</h4>
<ul><li>Employees and contractors access 300 internal web apps, SSH/RDP to some hosts, and cloud consoles. Strong authentication, device posture checks, least privilege, full audit, and contractors limited to specific apps. Remove the flat VPN network access.</li></ul>
<h4>2. Architecture principles</h4>
<ul><li>Never trust the network location; verify identity + device + context on every request.</li><li>Applications are not exposed directly; an <b>identity-aware proxy</b> sits in front of them.</li><li>Short-lived, just-in-time privileged access.</li></ul>
<h4>3. Components</h4>
<ol>
<li><b>Identity provider</b> with phishing-resistant MFA (FIDO2/passkeys), conditional access (device compliance through MDM, location, risk score), groups provisioned via SCIM.</li>
<li><b>Web apps</b> behind an identity-aware proxy: users authenticate at the proxy, which passes signed identity headers/JWTs to the app; the app verifies them.</li>
<li><b>SSH/RDP</b> through brokered sessions with no inbound ports: session manager, IAP TCP forwarding, Bastion; sessions recorded.</li>
<li><b>Cloud consoles</b> via SSO with role/permission sets; privileged roles only through JIT elevation with approval and time limits.</li>
<li><b>Service-to-service</b>: workload identity and mTLS (service mesh) instead of network trust.</li>
</ol>
<h4>4. Per-cloud services</h4>
<table><tr><th>Need</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
<tr><td>Identity-aware app access</td><td>AWS Verified Access</td><td>Identity-Aware Proxy (IAP), Chrome Enterprise Premium</td><td>Entra Application Proxy / Global Secure Access (Entra Private Access)</td></tr>
<tr><td>Shell access</td><td>SSM Session Manager</td><td>IAP TCP forwarding, OS Login</td><td>Azure Bastion, Entra login for VMs</td></tr>
<tr><td>Console SSO + JIT</td><td>IAM Identity Center + temporary elevated access (TEAM)</td><td>Privileged Access Manager (PAM)</td><td>Entra PIM</td></tr>
<tr><td>Device / context policy</td><td>Verified Access trust providers</td><td>Access Context Manager access levels</td><td>Conditional Access</td></tr></table>
<pre>aws ssm start-session --target i-0abc123
gcloud compute ssh vm-1 --tunnel-through-iap --zone=europe-west1-b
az network bastion ssh -n bas-hub -g rg-hub --target-resource-id $VM_ID --auth-type AAD</pre>
<h4>5. Rollout</h4>
<p>Inventory apps and classify by sensitivity; start with low-risk web apps behind the proxy while VPN still exists; migrate SSH/RDP; contractors first (biggest risk reduction); then retire the VPN for most users. Keep a small, tightly controlled admin path for break-glass.</p>
<h4>6. Observability</h4>
<p>Centralised access logs (proxy, IdP sign-ins, session recordings) into the SIEM; alerts on impossible travel, privilege elevation outside change windows, and access from non-compliant devices.</p>
<h4>7. Trade-offs</h4>
<p>Legacy thick-client apps and non-HTTP protocols are hard to put behind proxies; use a ZTNA client (Entra Private Access, Cloudflare/Zscaler) for those. Strong device checks need mature MDM, so contractor devices may need a managed virtual desktop instead.</p>`,
    diagram: { title: 'Zero-trust access', flow: ['User + device', 'IdP + MFA + posture', 'Identity-aware proxy', ['Internal web apps', 'SSH/RDP broker'], 'Audit to SIEM'] },
    tips: ['Identity + device + context per request', 'No inbound ports for admin access', 'JIT privileged access with approval'],
    tags: ['design', 'security', 'zero-trust']
  }
);
