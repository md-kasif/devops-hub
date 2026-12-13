/* Cloud service concepts: AWS / GCP / Azure. Plain script (no modules) - loaded via <script>. */
window.SERVICES = [
  {
    id: 'compute-vm',
    category: 'Compute',
    anim: 'vm',
    icon: '🖥️',
    concept: 'Virtual Machines',
    summary: 'A virtual machine is a full server (CPU, RAM, disk, NIC) carved out of a physical host by a hypervisor. You pick the size and OS image, and you own everything from the OS up.',
    analogy: 'Like renting a furnished apartment: the building (hardware) is maintained by the landlord, but what you do inside - and keeping it clean - is on you.',
    clouds: {
      aws: {
        name: 'Amazon EC2',
        tagline: 'Resizable virtual servers on the Nitro hypervisor',
        what: 'EC2 provides virtual servers (instances) launched from AMIs into a subnet of a VPC. You choose an instance type (family + size), storage (EBS or instance store) and security groups. Use it when you need full OS control, custom agents, licensed software or workloads that do not fit containers/serverless.',
        how: ['You call RunInstances with an AMI, instance type, subnet and security groups', 'The EC2 control plane places the instance on a Nitro host in the chosen AZ (respecting placement groups)', 'The root EBS volume is created from the AMI snapshot and an ENI with a private IP is attached', 'cloud-init runs user data at boot; the instance fetches IAM role credentials from IMDSv2', 'Status checks (system + instance) report health; CloudWatch collects basic metrics'],
        features: ['Families: general (M7i/M8g), compute (C7g/C8g), memory (R7i/X2), GPU/accelerated (P5, G6, Inf2, Trn2)', 'Graviton (ARM) instances: ~20-40% better price/performance', 'Purchase options: On-Demand, Savings Plans, Reserved, Spot (up to 90% off, 2-minute interruption notice)', 'Placement groups: cluster, spread, partition', 'IMDSv2 (session-token metadata service), now default for new instance types', 'EC2 Instance Connect and SSM for keyless access', 'Hibernation, Dedicated Hosts for BYOL licensing'],
        ha: 'An instance lives in a single AZ. Achieve HA by running multiple instances across AZs behind a load balancer via an Auto Scaling group; use AMIs/launch templates for reproducibility and EBS snapshots (copied cross-region) for DR.',
        security: 'Enforce IMDSv2, attach least-privilege instance profiles instead of static keys, keep instances in private subnets with tight security groups, and use SSM Session Manager instead of open SSH. Encrypt EBS by default.',
        cost: 'Billed per second (Linux) while running. Right-size with Compute Optimizer, move steady workloads to Savings Plans, fault-tolerant ones to Spot, and prefer Graviton.',
        interview: ['Security groups are stateful allow-lists; NACLs are stateless and subnet-level with ordered allow/deny rules', 'Stop/start moves the instance to a new host (instance-store data is lost, public IPv4 changes unless Elastic IP); reboot keeps the host', 'Public IPv4 addresses are billed hourly since 2024 - a reason to push IPv6 and private subnets', 'Spot: design for interruption - use capacity-optimized allocation, multiple instance types and handle the 2-minute notice via EventBridge', 'Burstable T-family: watch CPU credit balance; unlimited mode can surprise you on the bill'],
        cli: 'aws ec2 run-instances --image-id ami-0abc123 --instance-type t3.micro \\\n  --subnet-id subnet-123 --security-group-ids sg-123 \\\n  --iam-instance-profile Name=web-role \\\n  --metadata-options HttpTokens=required',
        iac: 'resource "aws_instance" "web" {\n  ami                    = "ami-0abc123"\n  instance_type          = "t3.micro"\n  subnet_id              = aws_subnet.private.id\n  vpc_security_group_ids = [aws_security_group.web.id]\n  metadata_options { http_tokens = "required" }\n}'
      },
      gcp: {
        name: 'Compute Engine',
        tagline: 'Customizable VMs on Google infrastructure',
        what: 'Compute Engine runs VMs from public or custom images in a zone, attached to a VPC subnet. It offers predefined and custom machine types, live migration during host maintenance, and automatic sustained-use discounts. Use it for lift-and-shift, stateful software or anything needing kernel/OS control.',
        how: ['You create an instance specifying zone, machine type, boot image and network interface', 'The scheduler places it on a host; a boot Persistent Disk/Hyperdisk is cloned from the image', 'The VM gets an internal IP from the subnet (and optional external IP) and runs the startup-script from metadata', 'The attached service account provides OAuth tokens via the metadata server', 'During host maintenance the VM is live-migrated with no reboot (for most machine types)'],
        features: ['Machine families: E2 (cost-optimized), N2/N4, C3/C4 (compute), M3 (memory), A3/A4 (GPU), Axion-based C4A (ARM)', 'Custom machine types: choose exact vCPU and memory', 'Spot VMs (preemptible successor) at 60-91% discount', 'Sustained-use discounts (automatic) and committed-use discounts', 'Live migration and Shielded VM / Confidential VM', 'OS Login with IAM-managed SSH access', 'Instance templates and machine images'],
        ha: 'VMs are zonal. For HA use regional Managed Instance Groups spread across zones behind a load balancer, regional Persistent Disks for synchronous replication, and snapshot schedules or machine images for DR.',
        security: 'Use dedicated least-privilege service accounts (not the default Compute SA with Editor), enable OS Login and Shielded VM, avoid external IPs and reach VMs via IAP TCP forwarding.',
        cost: 'Per-second billing (1-minute minimum). Sustained-use discounts apply automatically on N1/N2; use CUDs for steady load, Spot for batch, and the rightsizing recommender.',
        interview: ['The default Compute Engine service account historically had the Editor role - a classic privilege-escalation finding; use custom SAs', 'Access scopes are legacy; IAM roles on the service account are what matter (set scope to cloud-platform)', 'Live migration means fewer maintenance reboots than other clouds, except GPU/some VMs which must terminate', 'Firewall rules are VPC-level and target VMs via network tags or service accounts - prefer service accounts'],
        cli: 'gcloud compute instances create web-1 --zone=europe-west1-b \\\n  --machine-type=e2-medium --image-family=debian-12 --image-project=debian-cloud \\\n  --subnet=app-subnet --no-address --service-account=web@proj.iam.gserviceaccount.com --scopes=cloud-platform',
        iac: 'resource "google_compute_instance" "web" {\n  name         = "web-1"\n  machine_type = "e2-medium"\n  zone         = "europe-west1-b"\n  boot_disk {\n    initialize_params { image = "debian-cloud/debian-12" }\n  }\n  network_interface { subnetwork = google_compute_subnetwork.app.id }\n}'
      },
      azure: {
        name: 'Azure Virtual Machines',
        tagline: 'On-demand Windows and Linux VMs',
        what: 'Azure VMs run in a resource group, attached to a VNet subnet through a NIC, with Managed Disks for OS and data. You choose a VM size series and image from the Marketplace or a Compute Gallery. Use them for lift-and-shift, Windows/AD workloads and anything needing full OS control.',
        how: ['ARM receives the deployment (VM + NIC + OS disk + optional public IP) in a resource group', 'The Azure fabric controller places the VM on a host in the selected region/availability zone', 'The OS Managed Disk is created from the image; the NIC gets a private IP from the subnet with an NSG applied', 'cloud-init or the Custom Script Extension configures the VM; managed identity provides tokens via IMDS', 'Azure monitors host health and can service-heal or redeploy the VM on failure'],
        features: ['Series: B (burstable), D (general), F (compute), E/M (memory), N (GPU), Cobalt-based ARM (Dpsv6)', 'Availability Zones (99.99% SLA across zones) and Availability Sets (fault/update domains)', 'Spot VMs, Reserved Instances and Azure Savings Plan for compute', 'Azure Hybrid Benefit to reuse Windows Server / SQL licenses', 'VM extensions, Azure Compute Gallery for golden images', 'Trusted Launch (Secure Boot, vTPM) default for Gen2'],
        ha: 'Deploy multiple VMs across Availability Zones (or an Availability Set within a datacenter) behind a Load Balancer, ideally via a VM Scale Set. Use Azure Site Recovery for cross-region DR.',
        security: 'Use managed identities, no public IPs (Azure Bastion or JIT access via Defender for Cloud), NSGs/ASGs on subnets, and encryption at host / disk encryption sets with CMK if required.',
        cost: 'Per-second billing while allocated; a stopped-but-allocated VM still bills - you must deallocate. Use Reservations/Savings Plans, Spot, B-series for idle workloads and Hybrid Benefit.',
        interview: ['Stopped (from inside OS) vs Stopped (deallocated): only deallocated stops compute charges and releases dynamic public IP', 'Availability Set = racks within one datacenter (99.95%); Availability Zones = separate datacenters (99.99%)', 'Every VM needs a NIC resource; NSGs can attach to NIC or subnet and both are evaluated', 'Temp disk (D: / /dev/sdb) is ephemeral and lost on redeploy/resize'],
        cli: 'az vm create -g rg-app -n web-1 --image Ubuntu2204 --size Standard_D2s_v5 \\\n  --vnet-name vnet-app --subnet snet-web --public-ip-address "" \\\n  --assign-identity --zone 1 --admin-username azureuser --generate-ssh-keys',
        iac: 'resource "azurerm_linux_virtual_machine" "web" {\n  name                  = "web-1"\n  resource_group_name   = azurerm_resource_group.app.name\n  location              = "westeurope"\n  size                  = "Standard_D2s_v5"\n  admin_username        = "azureuser"\n  network_interface_ids = [azurerm_network_interface.web.id]\n  os_disk {\n    caching              = "ReadWrite"\n    storage_account_type = "Premium_LRS"\n  }\n  source_image_reference {\n    publisher = "Canonical"\n    offer     = "0001-com-ubuntu-server-jammy"\n    sku       = "22_04-lts-gen2"\n    version   = "latest"\n  }\n}'
      }
    }
  },
  {
    id: 'compute-autoscale',
    category: 'Compute',
    anim: 'autoscale',
    icon: '📈',
    concept: 'Auto Scaling VM Groups',
    summary: 'A group of identical VMs created from a template whose size grows and shrinks automatically based on load or schedule, and which replaces unhealthy members on its own.',
    analogy: 'Like a supermarket opening more checkout lanes when queues get long and closing them when it is quiet - and replacing a cashier who calls in sick.',
    clouds: {
      aws: {
        name: 'EC2 Auto Scaling Groups',
        tagline: 'Self-healing, elastic fleets of EC2 instances',
        what: 'An Auto Scaling group (ASG) maintains a desired number of EC2 instances from a launch template across multiple AZs, between min and max bounds. It scales via policies driven by CloudWatch metrics and replaces instances failing EC2 or ELB health checks.',
        how: ['A launch template defines AMI, instance type(s), security groups and user data', 'The ASG launches instances balanced across the configured AZ subnets to reach desired capacity', 'Instances register with the ALB/NLB target group; failing health checks trigger replacement', 'CloudWatch metrics (e.g. CPU, ALBRequestCountPerTarget) feed a target-tracking policy that adjusts desired capacity', 'On scale-in, the termination policy picks instances; lifecycle hooks allow draining or log shipping first'],
        features: ['Target tracking, step, scheduled and predictive scaling', 'Mixed instances policy: multiple types + On-Demand/Spot split', 'Warm pools of pre-initialized instances for fast scale-out', 'Instance refresh for rolling AMI updates with checkpoints and auto-rollback', 'Lifecycle hooks (launching/terminating)', 'Capacity Rebalancing for Spot interruptions'],
        ha: 'Configure subnets in at least 2-3 AZs; the ASG rebalances across AZs and replaces failed instances automatically. Use ELB health checks (not just EC2) so app-level failures trigger replacement.',
        security: 'Use launch templates with IMDSv2 required and an instance profile; keep instances in private subnets and bake hardened AMIs (EC2 Image Builder).',
        cost: 'ASGs are free; you pay for the instances. Use mixed instances with Spot for stateless tiers, scale-in aggressively, and predictive scaling to avoid over-provisioning.',
        interview: ['Default health check type is EC2 only - forgetting to switch to ELB means a hung app is never replaced', 'Cooldowns vs instance warm-up: warm-up stops new instances skewing metrics during boot', 'Target tracking on ALBRequestCountPerTarget often beats CPU for web tiers', 'Instance refresh + launch template versions = immutable rolling deployments without CodeDeploy'],
        cli: 'aws autoscaling create-auto-scaling-group --auto-scaling-group-name web-asg \\\n  --launch-template LaunchTemplateName=web-lt,Version=\'$Latest\' \\\n  --min-size 2 --max-size 10 --desired-capacity 2 \\\n  --vpc-zone-identifier "subnet-a,subnet-b,subnet-c" \\\n  --target-group-arns arn:aws:elasticloadbalancing:...:targetgroup/web/abc \\\n  --health-check-type ELB --health-check-grace-period 120',
        iac: 'resource "aws_autoscaling_group" "web" {\n  min_size            = 2\n  max_size            = 10\n  vpc_zone_identifier = var.private_subnet_ids\n  target_group_arns   = [aws_lb_target_group.web.arn]\n  health_check_type   = "ELB"\n  launch_template {\n    id      = aws_launch_template.web.id\n    version = "$Latest"\n  }\n}'
      },
      gcp: {
        name: 'Managed Instance Groups (MIGs)',
        tagline: 'Autoscaled, autohealed groups of identical VMs',
        what: 'A MIG manages identical VMs from an instance template, either zonal or regional (spread across up to 3+ zones). It provides autoscaling, autohealing via health checks, and rolling or canary updates to new templates.',
        how: ['An instance template defines machine type, image, network and metadata', 'The regional MIG creates VMs distributed evenly across zones to match target size', 'An autohealing health check recreates VMs that fail the application probe', 'The autoscaler evaluates CPU, LB serving capacity, Cloud Monitoring metrics or schedules and resizes the group', 'Updates are rolled out with maxSurge/maxUnavailable, optionally as a canary with two templates'],
        features: ['Regional (multi-zone) or zonal MIGs', 'Autoscaling on CPU, LB utilization, custom metrics, schedules; predictive autoscaling', 'Autohealing with initial delay', 'Proactive and opportunistic rolling updates, canary updates', 'Stateful MIGs (preserve disks, IPs, names) for stateful apps', 'Resize requests and mixed machine types via instance flexibility'],
        ha: 'Use a regional MIG with target distribution shape EVEN or BALANCED across zones, behind a load balancer, with autohealing enabled.',
        security: 'Use a dedicated service account in the template, no external IPs, Shielded VM, and OS Login.',
        cost: 'No charge for the MIG itself. Use Spot VMs in the template for fault-tolerant workloads, scale-in controls to avoid flapping, and predictive autoscaling.',
        interview: ['Autohealing health checks should be more lenient than LB health checks to avoid mass recreation during overload', 'Instance templates are immutable - you create a new one and roll the MIG to it', 'Unmanaged instance groups exist only for load balancing heterogeneous VMs - no autoscaling', 'Scale-in controls limit how many VMs are removed in a time window'],
        cli: 'gcloud compute instance-groups managed create web-mig --region=europe-west1 \\\n  --template=web-tpl-v2 --size=3 --health-check=web-hc --initial-delay=120\ngcloud compute instance-groups managed set-autoscaling web-mig --region=europe-west1 \\\n  --min-num-replicas=3 --max-num-replicas=12 --target-cpu-utilization=0.6',
        iac: 'resource "google_compute_region_instance_group_manager" "web" {\n  name               = "web-mig"\n  region             = "europe-west1"\n  base_instance_name = "web"\n  version { instance_template = google_compute_instance_template.web.id }\n  auto_healing_policies {\n    health_check      = google_compute_health_check.web.id\n    initial_delay_sec = 120\n  }\n}'
      },
      azure: {
        name: 'Virtual Machine Scale Sets',
        tagline: 'Elastic sets of VMs with zone balancing',
        what: 'VM Scale Sets (VMSS) deploy and manage a set of VMs that autoscale on metrics or schedules. Flexible orchestration mode (now the default) supports mixed VM sizes and Spot/regular mixes; Uniform mode uses identical instances from one model.',
        how: ['A scale set model defines image, size, networking and extensions', 'Instances are spread across the selected Availability Zones and fault domains', 'Instances join the Load Balancer / Application Gateway backend pool', 'Azure Monitor autoscale rules (e.g. CPU > 70% for 10 min) add or remove instances within min/max', 'Automatic instance repairs replace instances failing the Application Health extension or LB probe'],
        features: ['Flexible vs Uniform orchestration modes', 'Autoscale on metrics, schedules and predictive autoscale', 'Automatic instance repairs', 'Rolling upgrades and automatic OS image upgrades', 'Spot priority mix (blend Spot and regular)', 'Up to 1000 instances (Flexible) per scale set'],
        ha: 'Spread instances across Availability Zones with zone balancing, put a zone-redundant Standard Load Balancer in front and enable automatic instance repairs.',
        security: 'Use managed identities, NSGs on the subnet, no instance public IPs, and automatic OS image upgrades for patching.',
        cost: 'Free orchestration; pay for VMs. Use Spot priority mix, reservations for the baseline and scale-in policies that remove the newest or oldest instances.',
        interview: ['Flexible orchestration is the recommended mode; Uniform is legacy for most new workloads', 'Autoscale needs both scale-out and scale-in rules or you will flap / never scale in', 'AKS node pools are VMSS under the hood', 'Overprovisioning (Uniform) spins extra VMs then deletes them to speed deployment'],
        cli: 'az vmss create -g rg-app -n web-vmss --image Ubuntu2204 --vm-sku Standard_D2s_v5 \\\n  --instance-count 2 --zones 1 2 3 --orchestration-mode Flexible \\\n  --vnet-name vnet-app --subnet snet-web --lb web-lb\naz monitor autoscale create -g rg-app --resource web-vmss \\\n  --resource-type Microsoft.Compute/virtualMachineScaleSets --min-count 2 --max-count 10 --count 2',
        iac: 'resource "azurerm_orchestrated_virtual_machine_scale_set" "web" {\n  name                        = "web-vmss"\n  resource_group_name         = azurerm_resource_group.app.name\n  location                    = "westeurope"\n  sku_name                    = "Standard_D2s_v5"\n  instances                   = 2\n  zones                       = ["1", "2", "3"]\n  platform_fault_domain_count = 1\n}'
      }
    }
  },
  {
    id: 'app-paas',
    category: 'Compute',
    anim: 'paas',
    icon: '🚀',
    concept: 'Platform as a Service (App Hosting)',
    summary: 'You push code (or a container) and the platform handles servers, OS patching, load balancing, scaling and deployment slots. You focus on the application only.',
    analogy: 'Like a hotel: you just bring your luggage (code); housekeeping, electricity and front desk are handled for you.',
    clouds: {
      aws: {
        name: 'AWS Elastic Beanstalk',
        tagline: 'Upload code, Beanstalk provisions the stack',
        what: 'Elastic Beanstalk takes an application bundle (Java, .NET, Node.js, Python, Go, PHP, Ruby, Docker) and provisions EC2, an Auto Scaling group, a load balancer and CloudWatch alarms via CloudFormation. You keep access to the underlying resources. Today many teams prefer App Runner, ECS Fargate or Lambda for new apps.',
        how: ['You upload a source bundle (zip) creating an application version stored in S3', 'Beanstalk creates or updates a CloudFormation stack for the environment', 'EC2 instances in an ASG behind an ALB are provisioned with the platform runtime', 'The deployment policy (all-at-once, rolling, immutable, traffic splitting) rolls out the new version', 'Enhanced health reporting aggregates instance and ALB metrics'],
        features: ['Managed platform updates (patch/minor) in a maintenance window', 'Deployment policies: rolling, rolling with additional batch, immutable, traffic splitting', 'Blue/green via environment CNAME swap', '.ebextensions and platform hooks for customization', 'Web server and worker (SQS-driven) environment tiers'],
        ha: 'Use a load-balanced environment with the ASG spanning multiple AZs; use an external RDS database (not one coupled to the environment lifecycle).',
        security: 'Assign a least-privilege instance profile, place instances in private subnets, enable managed platform updates, and keep secrets in Secrets Manager.',
        cost: 'No extra charge - you pay for the underlying EC2, ELB and other resources.',
        interview: ['Never create the RDS instance inside the Beanstalk environment - terminating the env deletes the DB', 'Blue/green is a CNAME swap so DNS TTL caching matters', 'Under the hood it is just CloudFormation + ASG + ELB - you can debug it like any EC2 stack', 'For new container web apps AWS points to App Runner or ECS Express Mode'],
        cli: 'eb init my-app --platform python-3.12 --region eu-west-1\neb create prod-env --elb-type application --instance-types t3.small\neb deploy',
        iac: 'resource "aws_elastic_beanstalk_environment" "prod" {\n  name                = "prod-env"\n  application         = aws_elastic_beanstalk_application.app.name\n  solution_stack_name = "64bit Amazon Linux 2023 v4.3.0 running Python 3.12"\n  setting {\n    namespace = "aws:autoscaling:launchconfiguration"\n    name      = "IamInstanceProfile"\n    value     = aws_iam_instance_profile.eb.name\n  }\n}'
      },
      gcp: {
        name: 'App Engine',
        tagline: 'Fully managed app platform (Standard and Flexible)',
        what: 'App Engine hosts web apps without managing servers. Standard environment runs sandboxed runtimes that scale to zero in seconds; Flexible runs your app in Docker containers on Compute Engine VMs. Google now recommends Cloud Run for most new workloads.',
        how: ['You run gcloud app deploy with an app.yaml describing runtime and scaling', 'Code is built (via Cloud Build) into a version of a service', 'Instances start on demand according to automatic, basic or manual scaling', 'Traffic is routed to versions; you can split traffic by IP, cookie or randomly', 'Requests come through the Google front end on appspot.com or a custom domain'],
        features: ['Standard: scale to zero, instance classes F1-F4', 'Flexible: custom runtimes, VM-based, minimum 1 instance', 'Services and versions with traffic splitting', 'Built-in task queues, cron (cron.yaml) and firewall', 'Only one App Engine app per project, region fixed at creation'],
        ha: 'App Engine is regional and spreads instances across zones automatically; for multi-region use separate projects behind a global load balancer with serverless NEGs.',
        security: 'Use a user-managed service account per version, App Engine firewall rules, IAP for internal apps and Secret Manager for credentials.',
        cost: 'Standard bills per instance-hour with a free tier and scales to zero; Flexible bills for underlying VM resources. Tune max_instances and idle instance settings.',
        interview: ['The region of an App Engine app cannot be changed after creation', 'Standard vs Flexible: scale-to-zero and fast startup vs arbitrary containers and VM access', 'For new apps, Cloud Run is the preferred path; App Engine is mature but legacy-ish', 'Traffic splitting enables canary releases natively'],
        cli: 'gcloud app deploy app.yaml --version=v42 --no-promote\ngcloud app services set-traffic default --splits=v42=0.1,v41=0.9',
        iac: 'resource "google_app_engine_standard_app_version" "v1" {\n  service    = "default"\n  version_id = "v1"\n  runtime    = "python312"\n  entrypoint { shell = "gunicorn -b :$PORT main:app" }\n  deployment {\n    zip { source_url = "https://storage.googleapis.com/${google_storage_bucket.src.name}/app.zip" }\n  }\n}'
      },
      azure: {
        name: 'Azure App Service',
        tagline: 'Managed hosting for web apps and APIs',
        what: 'App Service hosts web apps, REST APIs and containers on a managed App Service Plan (a set of VMs you size). It supports .NET, Java, Node.js, Python, PHP and custom containers on Windows or Linux, with deployment slots, autoscale and built-in authentication.',
        how: ['An App Service Plan defines the region, OS, pricing tier and instance count', 'You deploy code via zip deploy, GitHub Actions, Azure Pipelines or a container image', 'The front-end load balancers route requests to workers running your app', 'Deploy to a staging slot, warm it up, then swap slots with production', 'Autoscale rules on the plan add or remove worker instances'],
        features: ['Deployment slots with swap and slot-specific settings', 'Tiers: Basic, Standard, Premium v3/v4, Isolated v2 (App Service Environment)', 'VNet integration (outbound) and private endpoints (inbound)', 'Built-in authentication (Easy Auth) with Entra ID', 'Zone redundancy on Premium tiers', 'Managed certificates and custom domains'],
        ha: 'Use a Premium plan with zone redundancy (min 2-3 instances); for multi-region deploy to two regions behind Azure Front Door.',
        security: 'Use managed identity plus Key Vault references for secrets, private endpoints and access restrictions, HTTPS only and minimum TLS 1.2.',
        cost: 'You pay for the App Service Plan instances regardless of app count. Pack multiple apps into one plan, autoscale, and use reservations/savings plans for Premium v3.',
        interview: ['All apps in a plan share the same VMs - a noisy app affects neighbours', 'Slot swap warms up the target slot and swaps routing, but slot-sticky settings stay put', 'VNet integration is outbound only; inbound privacy requires private endpoints', 'ARR affinity cookie is on by default - disable it for stateless apps'],
        cli: 'az webapp up -g rg-app -n myapp-prod --runtime "PYTHON:3.12" --sku P1v3\naz webapp deployment slot swap -g rg-app -n myapp-prod --slot staging --target-slot production',
        iac: 'resource "azurerm_linux_web_app" "app" {\n  name                = "myapp-prod"\n  resource_group_name = azurerm_resource_group.app.name\n  location            = "westeurope"\n  service_plan_id     = azurerm_service_plan.plan.id\n  https_only          = true\n  identity { type = "SystemAssigned" }\n  site_config {\n    application_stack { python_version = "3.12" }\n  }\n}'
      }
    }
  },
  {
    id: 'containers-k8s',
    category: 'Containers',
    anim: 'k8s',
    icon: '☸️',
    concept: 'Managed Kubernetes',
    summary: 'The cloud runs and patches the Kubernetes control plane (API server, etcd, scheduler) for you; you run worker nodes (or let the provider manage them) and deploy containers with standard Kubernetes APIs.',
    analogy: 'Like an airport where the control tower (control plane) is run by the authority, while airlines (your teams) operate the planes (pods) on the runways (nodes).',
    clouds: {
      aws: {
        name: 'Amazon EKS',
        tagline: 'Managed Kubernetes control plane on AWS',
        what: 'EKS runs a highly available, upstream-conformant Kubernetes control plane across three AZs. Worker capacity comes from managed node groups, self-managed nodes, Karpenter, Fargate, or EKS Auto Mode which manages nodes, networking and storage add-ons for you.',
        how: ['kubectl sends a request to the EKS API endpoint (public, private or both)', 'IAM authenticates the caller; EKS access entries (or legacy aws-auth) map it to Kubernetes RBAC', 'The scheduler places pods on nodes provisioned by managed node groups or Karpenter / Auto Mode', 'The VPC CNI assigns each pod a real VPC IP from the subnet (or prefix delegation)', 'Pods get AWS permissions via EKS Pod Identity or IRSA; Services of type LoadBalancer / Ingress are realised by the AWS Load Balancer Controller'],
        features: ['EKS Auto Mode: AWS-managed nodes (Karpenter-based), CNI, EBS CSI and LB controller', 'Karpenter for fast, bin-packed, Spot-aware node provisioning', 'EKS Pod Identity and IRSA for pod-level IAM', 'Access entries API replacing aws-auth ConfigMap', 'Standard support 14 months per version, then paid extended support (12 months)', 'Managed add-ons: VPC CNI, CoreDNS, kube-proxy, EBS/EFS CSI'],
        ha: 'The control plane is multi-AZ by default. Spread node groups and pods across AZs with topology spread constraints, use PodDisruptionBudgets, and run multiple clusters (or regions) for blast-radius isolation.',
        security: 'Use a private API endpoint, Pod Identity/IRSA (never node-role credentials for apps), access entries with least privilege, Pod Security Standards, network policies and envelope encryption of secrets with KMS.',
        cost: 'About $0.10/hour per cluster (6x more in extended support) plus nodes. Use Karpenter consolidation, Spot for stateless workloads, Graviton and right-sized requests.',
        interview: ['VPC CNI IP exhaustion: each pod takes a VPC IP - mitigate with prefix delegation, secondary CIDRs (100.64/10) or custom networking', 'Upgrades: control plane one minor version at a time, then add-ons, then nodes; check deprecated APIs first', 'Extended support pricing is a common cost surprise for clusters that lag versions', 'IRSA uses an OIDC provider per cluster; Pod Identity avoids that and simplifies cross-account trust'],
        cli: 'eksctl create cluster --name prod --region eu-west-1 --version 1.33 --enable-auto-mode\naws eks update-kubeconfig --name prod --region eu-west-1',
        iac: 'module "eks" {\n  source          = "terraform-aws-modules/eks/aws"\n  version         = "~> 21.0"\n  name            = "prod"\n  kubernetes_version = "1.33"\n  vpc_id          = module.vpc.vpc_id\n  subnet_ids      = module.vpc.private_subnets\n  compute_config  = { enabled = true, node_pools = ["general-purpose"] }\n}'
      },
      gcp: {
        name: 'Google Kubernetes Engine (GKE)',
        tagline: 'The original managed Kubernetes, Standard or Autopilot',
        what: 'GKE runs the Kubernetes control plane and offers two modes: Standard (you manage node pools) and Autopilot (Google manages nodes; you pay per pod resource requests). It integrates deeply with Google VPC, IAM and Cloud Operations, and supports release channels for automatic upgrades.',
        how: ['kubectl authenticates with Google credentials (gke-gcloud-auth-plugin); IAM and Kubernetes RBAC authorise', 'The control plane (regional = replicas in 3 zones) schedules pods', 'In Autopilot, nodes are provisioned automatically to fit pod requests; in Standard, node pools plus cluster autoscaler / node auto-provisioning', 'VPC-native networking gives pods alias IPs from secondary ranges; Dataplane V2 (eBPF/Cilium) enforces network policy', 'Workload Identity Federation for GKE maps Kubernetes service accounts to IAM principals'],
        features: ['Autopilot mode with per-pod billing and hardened defaults', 'Release channels (Rapid, Regular, Stable, Extended) with maintenance windows', 'Regional clusters with multi-zone control plane', 'Dataplane V2, Gateway API controller, multi-cluster Gateway/Services', 'Workload Identity Federation, Binary Authorization, GKE Sandbox (gVisor)', 'Up to 65,000 nodes per cluster'],
        ha: 'Use regional clusters (control plane and nodes in 3 zones), PodDisruptionBudgets and topology spread; for multi-region use fleets with multi-cluster Gateway.',
        security: 'Private clusters (no public node IPs), Workload Identity Federation, Shielded GKE nodes, Binary Authorization, and authorized networks or DNS-based endpoint with IAM for the control plane.',
        cost: 'Cluster management fee ~$0.10/hour (one zonal/Autopilot cluster free per billing account via credit). Autopilot bills pod requests; Standard bills VMs - use Spot node pools and right-size requests.',
        interview: ['Autopilot vs Standard: operational simplicity and per-pod billing vs control over nodes, DaemonSets and privileged workloads', 'Plan secondary IP ranges for pods/services up front - they are hard to change later', 'Release channels auto-upgrade; use maintenance windows and exclusions for change control', 'Workload Identity Federation replaces exporting service account JSON keys into pods'],
        cli: 'gcloud container clusters create-auto prod --region=europe-west1 \\\n  --release-channel=regular --enable-private-nodes\ngcloud container clusters get-credentials prod --region=europe-west1',
        iac: 'resource "google_container_cluster" "prod" {\n  name             = "prod"\n  location         = "europe-west1"\n  enable_autopilot = true\n  network          = google_compute_network.vpc.id\n  subnetwork       = google_compute_subnetwork.gke.id\n  release_channel { channel = "REGULAR" }\n}'
      },
      azure: {
        name: 'Azure Kubernetes Service (AKS)',
        tagline: 'Managed Kubernetes integrated with Entra ID',
        what: 'AKS provides a managed control plane (free tier or Standard tier with uptime SLA) and node pools backed by VM Scale Sets. AKS Automatic offers an opinionated, production-ready mode where node provisioning, scaling and upgrades are managed for you.',
        how: ['kubectl authenticates via Entra ID (kubelogin); Azure RBAC or Kubernetes RBAC authorises', 'The managed control plane schedules pods onto VMSS-backed node pools', 'Azure CNI Overlay (or Azure CNI powered by Cilium) assigns pod IPs', 'Cluster autoscaler or Node Auto-Provisioning (Karpenter-based) adds nodes', 'Workload Identity federates Kubernetes service accounts with Entra managed identities to access Azure resources'],
        features: ['AKS Automatic and Standard modes', 'Free, Standard (99.95% SLA with AZs) and Premium (LTS) tiers', 'System and user node pools, Spot node pools', 'Azure CNI Overlay / Cilium dataplane, network policies', 'Microsoft Entra Workload ID', 'Auto-upgrade channels and planned maintenance', 'Long-term support (2 years) on Premium tier'],
        ha: 'Use Standard tier with availability zones for control plane and node pools, PodDisruptionBudgets, and multiple clusters across regions behind Front Door for regional resilience.',
        security: 'Private cluster or API server VNet integration, Entra ID integration with local accounts disabled, Workload Identity, Azure Policy for Kubernetes and Defender for Containers.',
        cost: 'Free tier has no control plane fee; Standard ~$0.10/cluster-hour. Pay for node VMs - use Spot pools, cluster autoscaler, and reservations for system pools.',
        interview: ['Kubenet is being retired - migrate to Azure CNI Overlay', 'System node pool must exist and should run only critical add-ons (taint CriticalAddonsOnly)', 'Disable local accounts so all access flows through Entra ID and is auditable', 'Node resource group (MC_*) is managed by AKS - do not modify resources there manually'],
        cli: 'az aks create -g rg-app -n prod --tier standard --zones 1 2 3 \\\n  --network-plugin azure --network-plugin-mode overlay \\\n  --enable-oidc-issuer --enable-workload-identity --enable-aad --disable-local-accounts\naz aks get-credentials -g rg-app -n prod',
        iac: 'resource "azurerm_kubernetes_cluster" "prod" {\n  name                = "prod"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.app.name\n  dns_prefix          = "prod"\n  sku_tier            = "Standard"\n  default_node_pool {\n    name       = "system"\n    vm_size    = "Standard_D4s_v5"\n    node_count = 3\n    zones      = ["1", "2", "3"]\n  }\n  identity { type = "SystemAssigned" }\n  oidc_issuer_enabled       = true\n  workload_identity_enabled = true\n}'
      }
    }
  },
  {
    id: 'containers-serverless',
    category: 'Containers',
    anim: 'container',
    icon: '📦',
    concept: 'Serverless Containers',
    summary: 'Run a container image without managing servers or a Kubernetes cluster. You define CPU/memory and scaling; the platform runs, scales and patches the underlying hosts.',
    analogy: 'Like shipping a sealed container by freight: you pack the box, the carrier handles the ships, cranes and routes.',
    clouds: {
      aws: {
        name: 'Amazon ECS on AWS Fargate (and App Runner)',
        tagline: 'Run containers without managing EC2 instances',
        what: 'ECS is AWS-native container orchestration; with the Fargate launch type each task runs in its own isolated micro-VM with no hosts to manage. App Runner is a simpler, fully managed option for HTTP services built from images or source. Use ECS Fargate for most microservices that do not need Kubernetes.',
        how: ['You register a task definition (image, CPU/memory, ports, IAM task role, logging)', 'An ECS service maintains the desired count of tasks across AZ subnets', 'Fargate provisions an isolated compute environment per task and attaches an ENI (awsvpc mode)', 'Tasks register with an ALB target group; the service scheduler replaces unhealthy tasks', 'Service Auto Scaling adjusts desired count on CPU, memory or request metrics'],
        features: ['Fargate and Fargate Spot (up to 70% off)', 'Task IAM roles and per-task ENIs with security groups', 'Rolling and blue/green deployments (native ECS blue/green, or CodeDeploy)', 'ECS Service Connect for service-to-service discovery and mesh-like traffic', 'Graviton (ARM64) support on Fargate', 'App Runner: source-to-URL, autoscaling, VPC connector'],
        ha: 'Run the service across subnets in multiple AZs with at least 2-3 tasks; ECS spreads tasks across AZs and replaces failed tasks. Deployment circuit breaker rolls back failed releases.',
        security: 'Separate task execution role (pull image, write logs) from task role (app permissions), inject secrets from Secrets Manager/SSM, run tasks in private subnets with read-only root filesystem.',
        cost: 'Fargate bills per vCPU and GB per second while tasks run. Use Fargate Spot for interruptible work, Graviton, Compute Savings Plans and right-sized task sizes.',
        interview: ['Task execution role vs task role is a classic question', 'awsvpc mode gives each task its own ENI - watch ENI/IP limits in small subnets', 'Fargate has no daemon sets or privileged containers - sidecars go in the task definition', 'Deployment circuit breaker with rollback prevents stuck deployments'],
        cli: 'aws ecs create-service --cluster prod --service-name api \\\n  --task-definition api:12 --desired-count 3 --launch-type FARGATE \\\n  --network-configuration "awsvpcConfiguration={subnets=[subnet-a,subnet-b],securityGroups=[sg-api],assignPublicIp=DISABLED}" \\\n  --deployment-configuration "deploymentCircuitBreaker={enable=true,rollback=true}"',
        iac: 'resource "aws_ecs_service" "api" {\n  name            = "api"\n  cluster         = aws_ecs_cluster.prod.id\n  task_definition = aws_ecs_task_definition.api.arn\n  desired_count   = 3\n  launch_type     = "FARGATE"\n  network_configuration {\n    subnets         = var.private_subnet_ids\n    security_groups = [aws_security_group.api.id]\n  }\n  deployment_circuit_breaker {\n    enable   = true\n    rollback = true\n  }\n}'
      },
      gcp: {
        name: 'Cloud Run',
        tagline: 'Serverless containers that scale to zero',
        what: 'Cloud Run runs stateless containers that listen on a port (services), run to completion (jobs) or pull work continuously (worker pools). It scales from zero to thousands of instances per request load, bills by usage and is built on Knative APIs. It is the default choice for new GCP apps.',
        how: ['You deploy a container image (or source, built by Cloud Build) creating an immutable revision', 'Requests hit the Google front end and are routed to revisions based on traffic splits', 'Instances start on demand; each handles up to the configured concurrency (default 80)', 'The autoscaler adds instances based on concurrency and CPU, scaling to zero when idle (unless min instances set)', 'The service account identity authenticates calls to other Google APIs; Direct VPC egress reaches private resources'],
        features: ['Services, jobs and worker pools', 'Request-based or instance-based billing; CPU always allocated option', 'Revisions with traffic splitting and tagged URLs for canaries', 'Min instances to avoid cold starts; up to 1000 concurrency per instance', 'Direct VPC egress, IAM-based invoker auth, IAP integration', 'GPU support (NVIDIA L4) for inference'],
        ha: 'Cloud Run is regional and spreads instances across zones automatically. For multi-region, deploy to several regions behind a global external Application Load Balancer with serverless NEGs.',
        security: 'Use a dedicated service account per service, require authentication (roles/run.invoker) for internal services, ingress set to internal or internal-and-cloud-load-balancing, and Binary Authorization.',
        cost: 'Pay per vCPU-second, GiB-second and requests (request-based billing) with a free tier. Raise concurrency to reduce instances; use min instances only where cold starts hurt.',
        interview: ['Concurrency is the key scaling knob: high concurrency means fewer instances and lower cost', 'With request-based billing, CPU is throttled outside requests - background work needs instance-based billing', 'Cloud Run functions are Cloud Run services under the hood', 'Cold start mitigation: min instances, startup CPU boost, smaller images'],
        cli: 'gcloud run deploy api --image=europe-west1-docker.pkg.dev/proj/apps/api:1.4.2 \\\n  --region=europe-west1 --service-account=api@proj.iam.gserviceaccount.com \\\n  --no-allow-unauthenticated --concurrency=80 --min-instances=1 --max-instances=50',
        iac: 'resource "google_cloud_run_v2_service" "api" {\n  name     = "api"\n  location = "europe-west1"\n  ingress  = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"\n  template {\n    service_account = google_service_account.api.email\n    scaling {\n      min_instance_count = 1\n      max_instance_count = 50\n    }\n    containers { image = "europe-west1-docker.pkg.dev/proj/apps/api:1.4.2" }\n  }\n}'
      },
      azure: {
        name: 'Azure Container Apps',
        tagline: 'Serverless containers on managed Kubernetes + KEDA',
        what: 'Container Apps runs containerized apps and jobs on a fully managed environment built on Kubernetes, KEDA, Dapr and Envoy, without exposing the Kubernetes API. It supports HTTP and event-driven scaling (including to zero), revisions with traffic splitting and Dapr sidecars.',
        how: ['You create a Container Apps environment (a secure boundary, optionally in your VNet)', 'You deploy a container app; each change to the template creates a new revision', 'Envoy-based ingress routes HTTP/TCP traffic to revisions per traffic weights', 'KEDA scale rules (HTTP concurrency, queue length, Kafka lag, custom) scale replicas from zero to max', 'Managed identity is used to pull from ACR and access Key Vault or other services'],
        features: ['Consumption and Dedicated (workload profiles) plans', 'KEDA-based scaling, scale to zero', 'Revisions, traffic splitting, blue/green labels', 'Dapr integration (service invocation, pub/sub, state)', 'Container Apps jobs (manual, scheduled, event-driven)', 'Serverless GPUs and dynamic sessions'],
        ha: 'Enable zone redundancy on the environment (requires VNet) and run at least 2-3 minimum replicas; use Front Door across regional environments for DR.',
        security: 'Use managed identities for ACR pulls and secrets (Key Vault references), internal-only environments with private endpoints, and mTLS between apps.',
        cost: 'Consumption plan bills per vCPU-second and GiB-second plus requests with a monthly free grant; idle replicas bill at a lower rate. Dedicated workload profiles bill per node.',
        interview: ['When to choose Container Apps over AKS: no need for Kubernetes API, CRDs or operators', 'KEDA scalers let you scale on queue depth - ideal for workers', 'Single vs multiple revision mode controls whether traffic splitting is possible', 'Environment VNet integration must be decided at creation time'],
        cli: 'az containerapp create -g rg-app -n api --environment cae-prod \\\n  --image myacr.azurecr.io/api:1.4.2 --registry-server myacr.azurecr.io --registry-identity system \\\n  --ingress external --target-port 8080 --min-replicas 1 --max-replicas 20',
        iac: 'resource "azurerm_container_app" "api" {\n  name                         = "api"\n  container_app_environment_id = azurerm_container_app_environment.prod.id\n  resource_group_name          = azurerm_resource_group.app.name\n  revision_mode                = "Single"\n  template {\n    min_replicas = 1\n    max_replicas = 20\n    container {\n      name   = "api"\n      image  = "myacr.azurecr.io/api:1.4.2"\n      cpu    = 0.5\n      memory = "1Gi"\n    }\n  }\n  ingress {\n    external_enabled = true\n    target_port      = 8080\n    traffic_weight {\n      latest_revision = true\n      percentage      = 100\n    }\n  }\n}'
      }
    }
  },
  {
    id: 'container-registry',
    category: 'Containers',
    anim: 'registry',
    icon: '🗃️',
    concept: 'Container Registry',
    summary: 'A private, managed store for container images and other OCI artifacts (Helm charts, SBOMs, signatures), with access control, vulnerability scanning and replication.',
    analogy: 'Like a secure warehouse of labelled, sealed boxes: builders drop boxes off, delivery trucks (clusters) pick up exactly the version they need.',
    clouds: {
      aws: {
        name: 'Amazon ECR',
        tagline: 'Private and public OCI registry on AWS',
        what: 'ECR stores Docker/OCI images and artifacts in private repositories per account and region, backed by S3. It integrates with IAM for auth, Inspector for vulnerability scanning and supports cross-region/cross-account replication and pull-through caches for upstream registries.',
        how: ['CI authenticates with aws ecr get-login-password (short-lived token, 12h)', 'docker push uploads layers and the manifest to the repository', 'Image scanning (basic or Inspector enhanced) runs on push and continuously', 'Replication rules copy images to other regions/accounts', 'ECS/EKS nodes pull images using their IAM role; lifecycle policies expire old images'],
        features: ['Tag immutability setting', 'Lifecycle policies to expire untagged / old images', 'Enhanced scanning with Amazon Inspector (OS + language packages)', 'Cross-region and cross-account replication', 'Pull-through cache for Docker Hub, GHCR, Quay, Kubernetes registry', 'OCI artifact support (Helm charts, signatures via Notation/Signer)'],
        ha: 'ECR is regional and highly available within the region. Use replication to other regions so clusters pull locally and survive a regional outage.',
        security: 'Enable tag immutability, KMS encryption, repository policies for cross-account access, VPC interface endpoints (plus S3 gateway endpoint) for private pulls, and image signing.',
        cost: 'Pay for storage (~$0.10/GB-month) and data transfer out; same-region pulls are free. Lifecycle policies are the main cost lever.',
        interview: ['Private subnets without NAT need ecr.api, ecr.dkr VPC endpoints and the S3 gateway endpoint (layers live in S3)', 'Mutable latest tags break reproducibility - enforce immutability and deploy by digest', 'Pull-through cache avoids Docker Hub rate limits', 'Cross-account pulls need both repository policy and the caller IAM permission'],
        cli: 'aws ecr get-login-password --region eu-west-1 | docker login --username AWS --password-stdin 123456789012.dkr.ecr.eu-west-1.amazonaws.com\ndocker push 123456789012.dkr.ecr.eu-west-1.amazonaws.com/api:1.4.2',
        iac: 'resource "aws_ecr_repository" "api" {\n  name                 = "api"\n  image_tag_mutability = "IMMUTABLE"\n  image_scanning_configuration { scan_on_push = true }\n  encryption_configuration { encryption_type = "KMS" }\n}'
      },
      gcp: {
        name: 'Artifact Registry',
        tagline: 'Universal package and container registry',
        what: 'Artifact Registry stores container images and language packages (Maven, npm, Python, Go, apt, yum) in regional or multi-regional repositories. It replaced Container Registry (gcr.io), which is shut down. Supports remote (proxy) and virtual repositories.',
        how: ['CI authenticates via gcloud credential helper or Workload Identity Federation', 'Images are pushed to LOCATION-docker.pkg.dev/PROJECT/REPO/IMAGE', 'Artifact Analysis scans images for vulnerabilities on push', 'IAM roles at repository level control who can read/write', 'GKE and Cloud Run pull using their service account identity; cleanup policies delete old versions'],
        features: ['Docker, Helm (OCI), Maven, npm, PyPI, Go, apt/yum formats', 'Standard, remote (upstream proxy/cache) and virtual repositories', 'Cleanup policies by age, tag or count', 'Vulnerability scanning via Artifact Analysis', 'CMEK and VPC Service Controls support', 'Image streaming for faster GKE pod startup'],
        ha: 'Choose a multi-region location (us, europe, asia) for geo-redundancy, or regional repositories close to the workloads with replicated copies via CI.',
        security: 'Grant roles/artifactregistry.reader to runtime service accounts at repository level, use Binary Authorization to only deploy attested images, and protect with VPC Service Controls.',
        cost: 'Storage per GB-month (first 0.5 GB free) and network egress; same-region pulls free. Use cleanup policies.',
        interview: ['gcr.io Container Registry is shut down - migration to Artifact Registry (gcr.io domain support repos) is expected knowledge', 'Remote repositories cache Docker Hub and avoid rate limits', 'Binary Authorization + attestations enforce supply-chain policy at deploy time', 'Repository-level IAM is preferred to project-wide roles'],
        cli: 'gcloud auth configure-docker europe-west1-docker.pkg.dev\ndocker push europe-west1-docker.pkg.dev/my-proj/apps/api:1.4.2',
        iac: 'resource "google_artifact_registry_repository" "apps" {\n  location      = "europe-west1"\n  repository_id = "apps"\n  format        = "DOCKER"\n  docker_config { immutable_tags = true }\n}'
      },
      azure: {
        name: 'Azure Container Registry (ACR)',
        tagline: 'Managed OCI registry with geo-replication',
        what: 'ACR is a private registry for container images and OCI artifacts. Basic, Standard and Premium SKUs differ in storage and throughput; Premium adds geo-replication, private endpoints and content trust. ACR Tasks can build images in the cloud.',
        how: ['CI authenticates with Entra ID (az acr login, service principal, or workload identity federation)', 'docker push uploads the image to myregistry.azurecr.io/repo:tag', 'Microsoft Defender for Containers scans images for vulnerabilities', 'Premium geo-replication copies content to replica regions automatically', 'AKS pulls images using the kubelet managed identity with AcrPull role'],
        features: ['SKUs: Basic, Standard, Premium', 'Geo-replication and zone redundancy (Premium)', 'ACR Tasks for cloud builds and base-image update triggers', 'Artifact cache (pull-through) for upstream registries', 'Private endpoints and dedicated data endpoints', 'Retention policies for untagged manifests and repository-scoped tokens'],
        ha: 'Premium SKU with zone redundancy and geo-replication to every region where you run clusters; clients transparently pull from the nearest replica.',
        security: 'Disable the admin user, use Entra RBAC (AcrPull/AcrPush) and managed identities, private endpoints with public network access disabled, and image signing with Notation.',
        cost: 'Daily fee per SKU plus storage beyond included quota and egress. Only Premium has geo-replication (charged per replica).',
        interview: ['Never use the admin user in production - it is a shared static credential', 'az aks update --attach-acr grants the AcrPull role to the kubelet identity', 'Geo-replication and private endpoints require Premium', 'ACR Tasks can auto-rebuild images when the base image is patched'],
        cli: 'az acr login -n myacr\ndocker push myacr.azurecr.io/api:1.4.2\naz aks update -g rg-app -n prod --attach-acr myacr',
        iac: 'resource "azurerm_container_registry" "acr" {\n  name                          = "myacr"\n  resource_group_name           = azurerm_resource_group.app.name\n  location                      = "westeurope"\n  sku                           = "Premium"\n  admin_enabled                 = false\n  public_network_access_enabled = false\n  georeplications {\n    location                = "northeurope"\n    zone_redundancy_enabled = true\n  }\n}'
      }
    }
  },
  {
    id: 'serverless-functions',
    category: 'Serverless',
    anim: 'serverless',
    icon: '⚡',
    concept: 'Functions as a Service',
    summary: 'Upload a function and the platform runs it in response to events (HTTP, queue messages, file uploads, schedules), scaling from zero automatically and billing only for execution time.',
    analogy: 'Like a taxi instead of owning a car: you pay per ride, there is no parking cost when idle, and more taxis appear when demand spikes.',
    clouds: {
      aws: {
        name: 'AWS Lambda',
        tagline: 'Event-driven, pay-per-millisecond compute',
        what: 'Lambda runs code (zip or container image up to 10 GB) in Firecracker micro-VMs in response to over 200 event sources. Functions get 128 MB to 10 GB memory (CPU scales with memory) and up to 15 minutes per invocation. Use it for event glue, APIs, stream processing and automation.',
        how: ['An event source (API Gateway, S3, SQS, EventBridge...) invokes the function synchronously, asynchronously or via event source mapping (poller)', 'Lambda finds a warm execution environment or creates one (cold start: download code, start runtime, run init)', 'The handler runs with the execution role credentials injected as environment variables', 'Concurrency scales per request - one environment handles one request at a time', 'Logs go to CloudWatch Logs; async failures go to DLQ or on-failure destinations'],
        features: ['Memory 128 MB - 10,240 MB, timeout up to 900 s, ephemeral /tmp up to 10 GB', 'Reserved and provisioned concurrency; SnapStart for Java, Python and .NET', 'Event source mappings for SQS, Kinesis, DynamoDB Streams, Kafka', 'Function URLs, response streaming, Lambda layers', 'Graviton (arm64) for ~20% lower price', 'Lambda Managed Instances / durable functions for long-running workflows'],
        ha: 'Lambda runs across multiple AZs in a region automatically. For multi-region, deploy to several regions with Route 53 failover or latency routing in front of API Gateway / function URLs.',
        security: 'One least-privilege execution role per function, resource-based policies for invokers, secrets from Secrets Manager (with caching extension), and VPC attachment only when needed.',
        cost: 'Pay per request and GB-second (1 ms granularity). Tune memory with Lambda Power Tuning, use arm64, and avoid provisioned concurrency except for latency-critical paths.',
        interview: ['Default account concurrency limit is 1,000 per region - one runaway function can throttle all others; use reserved concurrency', 'SQS + Lambda: set visibility timeout to at least 6x function timeout and use partial batch responses', 'Cold starts: driven by package size, runtime and VPC (largely fixed by Hyperplane ENIs)', 'Async invocations retry twice by default - functions must be idempotent'],
        cli: 'aws lambda create-function --function-name resize-image --runtime python3.13 \\\n  --architectures arm64 --handler app.handler --memory-size 512 --timeout 30 \\\n  --role arn:aws:iam::123456789012:role/resize-role --zip-file fileb://function.zip',
        iac: 'resource "aws_lambda_function" "resize" {\n  function_name = "resize-image"\n  runtime       = "python3.13"\n  architectures = ["arm64"]\n  handler       = "app.handler"\n  memory_size   = 512\n  timeout       = 30\n  role          = aws_iam_role.resize.arn\n  filename      = "function.zip"\n}'
      },
      gcp: {
        name: 'Cloud Run functions',
        tagline: 'Functions (formerly Cloud Functions) running on Cloud Run',
        what: 'Cloud Run functions (the evolution of Cloud Functions 2nd gen) let you deploy a single function from source; it is built into a container and runs on Cloud Run infrastructure. Triggers include HTTP and any Eventarc event (Pub/Sub, Cloud Storage, audit logs).',
        how: ['You deploy source code; Cloud Build packages it with buildpacks into a container image in Artifact Registry', 'A Cloud Run service is created for the function', 'HTTP requests or Eventarc triggers (CloudEvents format) invoke it', 'Each instance can handle multiple concurrent requests (configurable), scaling to zero when idle', 'Logs and metrics flow to Cloud Logging and Monitoring automatically'],
        features: ['Runtimes: Node.js, Python, Go, Java, .NET, Ruby, PHP', 'Up to 60 min for HTTP functions, concurrency up to 1000 per instance', 'Eventarc triggers for 100+ Google sources via audit logs', 'Min instances to reduce cold starts', 'Direct VPC egress and Secret Manager integration', 'Same pricing and features as Cloud Run services'],
        ha: 'Regional service with automatic zonal redundancy; deploy in multiple regions behind a global load balancer for regional failover.',
        security: 'Use a dedicated runtime service account, require IAM authentication for HTTP functions, set ingress to internal, and mount secrets from Secret Manager.',
        cost: 'Billed like Cloud Run (vCPU-seconds, memory, requests) with a free tier. Increase concurrency to reduce instance count.',
        interview: ['Cloud Functions 1st gen is legacy; 2nd gen became Cloud Run functions - one instance, many concurrent requests', 'Event-driven functions should be idempotent since delivery is at-least-once', 'Eventarc uses Pub/Sub under the hood for transport', 'Choosing between Cloud Run functions and Cloud Run services is mostly about developer experience'],
        cli: 'gcloud functions deploy resize-image --gen2 --region=europe-west1 --runtime=python313 \\\n  --entry-point=handler --trigger-bucket=uploads-bucket \\\n  --service-account=resize@proj.iam.gserviceaccount.com --memory=512Mi',
        iac: 'resource "google_cloudfunctions2_function" "resize" {\n  name     = "resize-image"\n  location = "europe-west1"\n  build_config {\n    runtime     = "python313"\n    entry_point = "handler"\n    source {\n      storage_source {\n        bucket = google_storage_bucket.src.name\n        object = "function.zip"\n      }\n    }\n  }\n  service_config {\n    available_memory      = "512Mi"\n    service_account_email = google_service_account.resize.email\n  }\n}'
      },
      azure: {
        name: 'Azure Functions',
        tagline: 'Event-driven functions with triggers and bindings',
        what: 'Azure Functions runs code triggered by HTTP, timers, queues, Event Grid, Event Hubs, Cosmos DB change feed and more, with declarative input/output bindings. Hosting plans include Flex Consumption (recommended serverless), Premium (pre-warmed, VNet) and Dedicated (App Service). Durable Functions add stateful orchestrations.',
        how: ['A trigger (HTTP request, queue message, timer...) fires an event', 'The scale controller monitors event sources and allocates instances (from zero on Flex Consumption)', 'The Functions host loads your code and passes trigger data and input bindings', 'Output bindings write results to queues, storage or databases without SDK boilerplate', 'Telemetry goes to Application Insights'],
        features: ['Plans: Flex Consumption, Premium (EP1-EP3), Dedicated, Container Apps hosting', 'Triggers and bindings for Storage, Service Bus, Event Hubs, Cosmos DB, Event Grid', 'Durable Functions: orchestrations, fan-out/fan-in, human interaction', 'Always-ready instances and per-instance concurrency in Flex Consumption', 'VNet integration (Flex Consumption and Premium)', 'Languages: C#, JavaScript/TypeScript, Python, Java, PowerShell, custom handlers'],
        ha: 'Enable zone redundancy on Flex Consumption or Premium plans; for regional DR deploy to two regions behind Front Door or Traffic Manager with geo-redundant storage.',
        security: 'Use managed identity for bindings (identity-based connections) instead of connection strings, Key Vault references, function keys only for low-risk HTTP and Entra auth for the rest.',
        cost: 'Flex Consumption bills per execution and GB-second with optional always-ready baseline; Premium bills per pre-warmed instance; Dedicated uses App Service pricing.',
        interview: ['Linux Consumption (legacy) is being retired in favour of Flex Consumption', 'Every function app requires a storage account - its availability affects the app', 'Durable Functions orchestrator code must be deterministic (replay model)', 'Premium plan eliminates cold starts with pre-warmed instances'],
        cli: 'az functionapp create -g rg-app -n resize-func --storage-account stfuncs \\\n  --flexconsumption-location westeurope --runtime python --runtime-version 3.12\nfunc azure functionapp publish resize-func',
        iac: 'resource "azurerm_function_app_flex_consumption" "resize" {\n  name                        = "resize-func"\n  resource_group_name         = azurerm_resource_group.app.name\n  location                    = "westeurope"\n  service_plan_id             = azurerm_service_plan.flex.id\n  storage_container_type      = "blobContainer"\n  storage_container_endpoint  = "${azurerm_storage_account.fn.primary_blob_endpoint}deploy"\n  storage_authentication_type = "SystemAssignedIdentity"\n  runtime_name                = "python"\n  runtime_version             = "3.12"\n  site_config {}\n}'
      }
    }
  },
  {
    id: 'storage-object',
    category: 'Storage',
    anim: 'objectstore',
    icon: '🪣',
    concept: 'Object Storage',
    summary: 'Virtually unlimited storage for files (objects) addressed by a key in a flat namespace (bucket/container), accessed over HTTP APIs. Ideal for backups, static assets, data lakes and logs.',
    analogy: 'Like a giant valet coat-check: you hand over an item, get a ticket (key), and can retrieve it any time without caring which shelf it is on.',
    clouds: {
      aws: {
        name: 'Amazon S3',
        tagline: 'Object storage with 11 nines of durability',
        what: 'S3 stores objects up to 5 TB in buckets, replicated across at least three AZs (for most classes) with 99.999999999% durability. It offers strong read-after-write consistency, multiple storage classes, lifecycle policies, versioning and event notifications. It is the backbone of data lakes, backups and static hosting.',
        how: ['A client sends a signed (SigV4) PUT request to the bucket endpoint', 'IAM policies, the bucket policy, Block Public Access and (optionally) SCP/RCP are evaluated', 'S3 encrypts the object (SSE-S3 by default, or SSE-KMS) and stores it redundantly across AZs', 'The write is acknowledged; subsequent reads are strongly consistent', 'Event notifications (to EventBridge, SQS, SNS, Lambda) and lifecycle rules act on the object'],
        features: ['Storage classes: Standard, Intelligent-Tiering, Standard-IA, One Zone-IA, Glacier Instant/Flexible/Deep Archive, Express One Zone', 'Versioning, Object Lock (WORM) and MFA delete', 'Cross-Region and Same-Region Replication (RTC for 15-min SLA)', 'Lifecycle transitions and expirations', 'S3 Tables (Apache Iceberg) and S3 Vectors', 'Presigned URLs and access points; Block Public Access on by default'],
        ha: 'Standard classes span 3+ AZs automatically. For regional DR enable Cross-Region Replication with versioning, optionally Multi-Region Access Points for active-active routing.',
        security: 'Keep Block Public Access on, disable ACLs (Bucket owner enforced), use bucket policies with aws:SourceVpce / aws:PrincipalOrgID conditions, SSE-KMS where audit is needed, and serve public content through CloudFront with OAC.',
        cost: 'Pay for storage per GB-month by class, requests and data transfer out. Use Intelligent-Tiering or lifecycle rules, expire noncurrent versions and incomplete multipart uploads, and S3 Bucket Keys to cut KMS costs.',
        interview: ['S3 is strongly consistent for all operations since Dec 2020', 'Request rate: 3,500 writes and 5,500 reads per second per prefix - spread keys across prefixes for hot workloads', 'SSE-KMS at scale hits KMS request quotas/costs - enable S3 Bucket Keys', 'Versioning + lifecycle on noncurrent versions or costs silently grow', 'Gateway VPC endpoint for S3 is free and avoids NAT data processing charges'],
        cli: 'aws s3 cp ./backup.tar.gz s3://my-backups-bucket/2026/12/ --sse aws:kms\naws s3api put-bucket-versioning --bucket my-backups-bucket --versioning-configuration Status=Enabled',
        iac: 'resource "aws_s3_bucket" "backups" {\n  bucket = "my-backups-bucket"\n}\n\nresource "aws_s3_bucket_versioning" "backups" {\n  bucket = aws_s3_bucket.backups.id\n  versioning_configuration { status = "Enabled" }\n}\n\nresource "aws_s3_bucket_public_access_block" "backups" {\n  bucket                  = aws_s3_bucket.backups.id\n  block_public_acls       = true\n  block_public_policy     = true\n  ignore_public_acls      = true\n  restrict_public_buckets = true\n}'
      },
      gcp: {
        name: 'Cloud Storage',
        tagline: 'Unified object storage with regional, dual and multi-region buckets',
        what: 'Cloud Storage stores objects in buckets located in a region, dual-region or multi-region, with strong global consistency and 11 nines durability. Storage classes (Standard, Nearline, Coldline, Archive) share the same API and millisecond latency, differing in price and minimum duration.',
        how: ['A client authenticates with an OAuth token or signed URL and uploads via JSON/XML API', 'IAM (uniform bucket-level access) is checked', 'The object is encrypted at rest (Google-managed, CMEK or CSEK) and stored redundantly', 'For dual/multi-region buckets, data is replicated geo-redundantly (turbo replication: 15-min RPO)', 'Pub/Sub notifications or Eventarc triggers fire; Object Lifecycle Management transitions or deletes objects'],
        features: ['Classes: Standard, Nearline (30d), Coldline (90d), Archive (365d), Autoclass', 'Location types: region, dual-region, multi-region', 'Object Versioning, soft delete (7 days default), retention policies and Bucket Lock', 'Uniform bucket-level access and Public Access Prevention', 'Signed URLs, Storage Transfer Service, Storage Insights', 'Hierarchical namespace buckets for analytics/AI workloads'],
        ha: 'Choose dual-region or multi-region buckets for geo-redundancy and automatic failover; enable turbo replication for a 15-minute RPO.',
        security: 'Enforce uniform bucket-level access and public access prevention via org policy, use CMEK where required, and protect data exfiltration with VPC Service Controls.',
        cost: 'Storage per GB-month by class and location, operations (Class A/B) and egress. Use Autoclass or lifecycle rules; beware early-deletion fees and retrieval costs on cold classes.',
        interview: ['All classes have millisecond access - cold classes cost retrieval fees and minimum storage durations, not latency', 'Soft delete is on by default and adds storage cost for frequently overwritten data', 'Uniform bucket-level access disables object ACLs - recommended', 'gsutil is legacy; use gcloud storage commands'],
        cli: 'gcloud storage buckets create gs://my-backups-bucket --location=europe-west1 \\\n  --uniform-bucket-level-access --public-access-prevention\ngcloud storage cp backup.tar.gz gs://my-backups-bucket/2026/12/',
        iac: 'resource "google_storage_bucket" "backups" {\n  name                        = "my-backups-bucket"\n  location                    = "EU"\n  uniform_bucket_level_access = true\n  public_access_prevention    = "enforced"\n  versioning { enabled = true }\n  lifecycle_rule {\n    condition { age = 90 }\n    action {\n      type          = "SetStorageClass"\n      storage_class = "COLDLINE"\n    }\n  }\n}'
      },
      azure: {
        name: 'Azure Blob Storage',
        tagline: 'Massively scalable object storage in storage accounts',
        what: 'Blob Storage stores block, append and page blobs in containers inside a storage account. Redundancy options range from LRS to GZRS/RA-GZRS, and access tiers (Hot, Cool, Cold, Archive) trade storage price for access cost. Enabling hierarchical namespace turns it into Data Lake Storage Gen2.',
        how: ['A client authenticates with Entra ID (preferred), SAS token or account key', 'The request goes to https://account.blob.core.windows.net/container/blob', 'Azure RBAC (e.g. Storage Blob Data Contributor) or SAS permissions are checked', 'Data is encrypted (Microsoft-managed or customer-managed keys) and replicated per the account redundancy setting', 'Event Grid emits BlobCreated events; lifecycle management moves blobs between tiers'],
        features: ['Redundancy: LRS, ZRS, GRS, RA-GRS, GZRS, RA-GZRS', 'Access tiers: Hot, Cool, Cold, Archive (rehydration hours)', 'Soft delete, versioning, point-in-time restore, immutable storage (WORM)', 'Object replication between accounts', 'Data Lake Storage Gen2 (hierarchical namespace, POSIX ACLs)', 'Private endpoints, SFTP and NFS 3.0 support'],
        ha: 'Use ZRS for zone resilience and GZRS/RA-GZRS for cross-region; customer-managed failover lets you promote the secondary region during an outage.',
        security: 'Disable shared key access and use Entra ID with RBAC, prefer user-delegation SAS, disable public blob access, and use private endpoints with firewall rules.',
        cost: 'Pay for capacity by tier, operations, data retrieval and geo-replication. Lifecycle policies to Cool/Cold/Archive; Archive has early deletion (180 days) and rehydration costs.',
        interview: ['Account keys grant full access - disable shared key auth and rotate if used', 'RA-GRS gives read access to the secondary endpoint; GRS alone requires failover', 'Archive tier is offline - rehydration can take up to 15 hours (standard priority)', 'Storage account names are globally unique and limited to 3-24 lowercase alphanumerics'],
        cli: 'az storage account create -g rg-data -n stbackups01 --sku Standard_GZRS \\\n  --allow-blob-public-access false --allow-shared-key-access false --min-tls-version TLS1_2\naz storage blob upload --account-name stbackups01 -c backups -f backup.tar.gz --auth-mode login',
        iac: 'resource "azurerm_storage_account" "backups" {\n  name                            = "stbackups01"\n  resource_group_name             = azurerm_resource_group.data.name\n  location                        = "westeurope"\n  account_tier                    = "Standard"\n  account_replication_type        = "GZRS"\n  allow_nested_items_to_be_public = false\n  shared_access_key_enabled       = false\n  blob_properties {\n    versioning_enabled = true\n  }\n}'
      }
    }
  },
  {
    id: 'storage-block',
    category: 'Storage',
    anim: 'blockstore',
    icon: '💽',
    concept: 'Block Storage (Network Disks)',
    summary: 'Network-attached virtual disks that a VM mounts like a local drive and formats with a filesystem. They persist independently of the VM and support snapshots, resizing and performance tiers.',
    analogy: 'Like a USB hard drive you can unplug from one laptop and plug into another - except it is in the data centre and replicated for safety.',
    clouds: {
      aws: {
        name: 'Amazon EBS',
        tagline: 'Persistent block volumes for EC2',
        what: 'EBS provides network-attached block volumes in a single AZ, replicated within that AZ. Volume types range from general-purpose SSD (gp3) to provisioned IOPS (io2 Block Express) and throughput HDD (st1/sc1). Snapshots are incremental and stored in S3.',
        how: ['You create a volume in a specific AZ with a type, size, IOPS and throughput', 'The volume is attached to an EC2 instance in the same AZ and appears as an NVMe device', 'The OS formats and mounts it; I/O travels over the Nitro network to the EBS storage fleet', 'Data is replicated within the AZ for durability', 'Snapshots capture incremental changes to S3 and can be copied cross-region or used to create new volumes'],
        features: ['gp3: baseline 3,000 IOPS / 125 MB/s, independently scalable to 80,000 IOPS / 2,000 MB/s', 'io2 Block Express: up to 256,000 IOPS, 99.999% durability, Multi-Attach', 'st1/sc1 HDD for throughput or cold workloads', 'Elastic Volumes: change size/type/IOPS online', 'Incremental snapshots, Fast Snapshot Restore, Recycle Bin', 'Encryption by default with KMS'],
        ha: 'Volumes are AZ-scoped. Use snapshots (Data Lifecycle Manager or AWS Backup) copied to another AZ/region; for HA the application must replicate (e.g. database replicas across AZs).',
        security: 'Enable EBS encryption by default per region, restrict snapshot sharing, and block public snapshot access at the account level.',
        cost: 'Pay per provisioned GB-month plus provisioned IOPS/throughput above baseline. Migrate gp2 to gp3 (about 20% cheaper), delete unattached volumes and old snapshots, archive old snapshots.',
        interview: ['gp2 IOPS scale with size (3 IOPS/GB, burst credits); gp3 decouples IOPS from size - migration is a classic quick win', 'Volumes cannot be attached across AZs - restore from snapshot to move', 'Volumes restored from snapshots are lazily loaded - initialize or use Fast Snapshot Restore', 'Instance store is faster but ephemeral'],
        cli: 'aws ec2 create-volume --availability-zone eu-west-1a --volume-type gp3 --size 200 \\\n  --iops 6000 --throughput 250 --encrypted\naws ec2 attach-volume --volume-id vol-0abc --instance-id i-0123 --device /dev/sdf',
        iac: 'resource "aws_ebs_volume" "data" {\n  availability_zone = "eu-west-1a"\n  type              = "gp3"\n  size              = 200\n  iops              = 6000\n  throughput        = 250\n  encrypted         = true\n}\n\nresource "aws_volume_attachment" "data" {\n  device_name = "/dev/sdf"\n  volume_id   = aws_ebs_volume.data.id\n  instance_id = aws_instance.web.id\n}'
      },
      gcp: {
        name: 'Persistent Disk and Hyperdisk',
        tagline: 'Durable network block storage for Compute Engine and GKE',
        what: 'Persistent Disk (pd-standard, pd-balanced, pd-ssd) and the newer Hyperdisk family provide network block storage for VMs. Hyperdisk lets you provision capacity, IOPS and throughput independently and is required on newest machine series (C4, N4). Disks can be zonal or regional (synchronously replicated across two zones).',
        how: ['You create a disk in a zone (or region for regional disks) with a type and size', 'The disk is attached to a VM in that zone and appears as a block device', 'Data is distributed across many physical disks in Google storage backend', 'Regional disks synchronously replicate writes to a second zone', 'Snapshots (incremental, stored multi-regionally by default) back up the disk'],
        features: ['PD types: standard (HDD), balanced, SSD, extreme', 'Hyperdisk: Balanced, Throughput, Extreme, ML; Hyperdisk Storage Pools', 'Regional PD / Hyperdisk Balanced High Availability for cross-zone replication', 'Online resize (grow only), multi-writer mode', 'Snapshot schedules, instant snapshots, asynchronous replication for DR', 'Performance scales with size (PD) or is provisioned (Hyperdisk)'],
        ha: 'Use regional disks so a VM can be failed over to the other zone with the disk force-attached; use async replication or snapshots for cross-region DR.',
        security: 'Encrypted at rest by default; use CMEK via Cloud KMS for regulated data and restrict snapshot access with IAM.',
        cost: 'Pay per provisioned GB (and provisioned IOPS/throughput for Hyperdisk). Use pd-balanced as default, storage pools for thin provisioning, and delete orphaned disks/snapshots.',
        interview: ['Persistent Disk performance depends on disk size and VM vCPU count - small disks are slow', 'Newer machine series (C3/C4/N4) support only Hyperdisk', 'Regional PD gives synchronous zonal replication - RPO zero for zone failure', 'Disks can only be shrunk by recreating them'],
        cli: 'gcloud compute disks create data-1 --zone=europe-west1-b --type=hyperdisk-balanced \\\n  --size=200GB --provisioned-iops=6000 --provisioned-throughput=290\ngcloud compute instances attach-disk web-1 --disk=data-1 --zone=europe-west1-b',
        iac: 'resource "google_compute_disk" "data" {\n  name                   = "data-1"\n  zone                   = "europe-west1-b"\n  type                   = "hyperdisk-balanced"\n  size                   = 200\n  provisioned_iops       = 6000\n  provisioned_throughput = 290\n}'
      },
      azure: {
        name: 'Azure Managed Disks',
        tagline: 'Block storage volumes managed by Azure',
        what: 'Managed Disks are block volumes for Azure VMs, managed as ARM resources without handling storage accounts. Types include Standard HDD, Standard SSD, Premium SSD, Premium SSD v2 and Ultra Disk. LRS disks live in one zone; ZRS disks replicate synchronously across three zones.',
        how: ['You create a disk with a SKU, size and (for v2/Ultra) IOPS and throughput', 'The disk is attached to a VM at a LUN; host caching (None/ReadOnly/ReadWrite) can be set', 'I/O flows from the VM to Azure Storage clusters, subject to both disk and VM size limits', 'Data is replicated three times locally (LRS) or across zones (ZRS)', 'Incremental snapshots and Azure Backup protect the disk'],
        features: ['Standard HDD, Standard SSD, Premium SSD, Premium SSD v2, Ultra Disk', 'Premium SSD v2 / Ultra: independently set IOPS and throughput', 'ZRS disks for zone redundancy, shared disks for clusters', 'Bursting (credit-based and on-demand)', 'Server-side encryption with platform or customer-managed keys; encryption at host', 'Incremental snapshots and disk restore points'],
        ha: 'Use ZRS disks or deploy VMs across zones with application-level replication; Azure Site Recovery or Backup for cross-region DR.',
        security: 'Use disk encryption sets with CMK if required, encryption at host for temp disks and caches, and disable public network access for disk export (private links for import/export).',
        cost: 'Billed per provisioned size tier (P10, P20...) for Premium SSD, or per GB + IOPS + throughput for v2/Ultra. Right-size tiers and remove unattached disks.',
        interview: ['VM size caps disk throughput - a fast disk on a small VM is throttled', 'Premium SSD v1 performance is tied to tier size; v2 decouples it', 'Ultra Disk and Premium SSD v2 do not support host caching', 'Unmanaged disks (page blobs in storage accounts) are retired'],
        cli: 'az disk create -g rg-app -n data-1 --size-gb 256 --sku PremiumV2_LRS \\\n  --disk-iops-read-write 6000 --disk-mbps-read-write 250 --zone 1\naz vm disk attach -g rg-app --vm-name web-1 --name data-1',
        iac: 'resource "azurerm_managed_disk" "data" {\n  name                 = "data-1"\n  location             = "westeurope"\n  resource_group_name  = azurerm_resource_group.app.name\n  storage_account_type = "PremiumV2_LRS"\n  create_option        = "Empty"\n  disk_size_gb         = 256\n  disk_iops_read_write = 6000\n  disk_mbps_read_write = 250\n  zone                 = "1"\n}'
      }
    }
  },
  {
    id: 'storage-file',
    category: 'Storage',
    anim: 'filestore',
    icon: '📁',
    concept: 'Managed File Storage (NFS/SMB)',
    summary: 'A shared, managed network filesystem that many VMs or containers mount at the same time over NFS or SMB, with POSIX semantics and directories.',
    analogy: 'Like a shared office filing cabinet that every employee can open at once, instead of each person keeping files in their own drawer.',
    clouds: {
      aws: {
        name: 'Amazon EFS',
        tagline: 'Serverless, elastic NFS file system',
        what: 'EFS is a fully managed NFSv4.1 file system that grows and shrinks automatically, mountable concurrently from thousands of EC2 instances, ECS/Fargate tasks, EKS pods and Lambda. Regional file systems store data across multiple AZs. For Windows (SMB), Lustre, NetApp ONTAP or OpenZFS use the FSx family.',
        how: ['You create a file system and mount targets (one ENI per AZ subnet)', 'Clients mount via the EFS mount helper using NFSv4.1 with TLS', 'Security groups on mount targets and file system policies control access', 'Writes are stored redundantly across AZs (Regional) with close-to-open consistency', 'Lifecycle management moves cold files to Infrequent Access or Archive'],
        features: ['Elastic throughput (recommended), provisioned and bursting modes', 'Storage classes: Standard, Infrequent Access, Archive', 'Regional and One Zone file systems', 'Access points enforcing POSIX user and root directory', 'EFS Replication to another region', 'EFS CSI driver for Kubernetes ReadWriteMany volumes'],
        ha: 'Regional file systems are multi-AZ; create a mount target in every AZ you use. Enable EFS Replication for cross-region DR (RPO typically minutes).',
        security: 'Encrypt at rest (KMS) and in transit (TLS mount option), restrict mount target security groups, and use IAM authorization with access points.',
        cost: 'Pay per GB-month stored by class plus throughput/access charges. Lifecycle to IA/Archive and Elastic throughput usually minimize cost.',
        interview: ['EFS = NFS for Linux; FSx for Windows File Server = SMB with AD', 'Bursting throughput tied to size caused many throttling incidents - Elastic throughput fixes that', 'Small-file metadata-heavy workloads (e.g. git, node_modules) perform poorly on NFS', 'Use access points to give each app its own root and UID/GID'],
        cli: 'aws efs create-file-system --performance-mode generalPurpose --throughput-mode elastic --encrypted\nsudo mount -t efs -o tls fs-0abc123:/ /mnt/shared',
        iac: 'resource "aws_efs_file_system" "shared" {\n  encrypted       = true\n  throughput_mode = "elastic"\n  lifecycle_policy { transition_to_ia = "AFTER_30_DAYS" }\n}\n\nresource "aws_efs_mount_target" "a" {\n  file_system_id  = aws_efs_file_system.shared.id\n  subnet_id       = var.private_subnet_a\n  security_groups = [aws_security_group.efs.id]\n}'
      },
      gcp: {
        name: 'Filestore',
        tagline: 'Managed NFS file servers',
        what: 'Filestore provides managed NFSv3 (and NFSv4.1 on some tiers) file shares for Compute Engine and GKE. Tiers include Basic (HDD/SSD), Zonal and Regional (high availability across zones), plus Enterprise for critical workloads. For massive scale-out, Google also offers Parallelstore, Managed Lustre and NetApp Volumes.',
        how: ['You create an instance with a tier, capacity and VPC network', 'Filestore allocates an IP range in your VPC (via private services access or direct peering)', 'Clients mount the share using its IP address and share name over NFS', 'Performance scales with provisioned capacity', 'Snapshots and backups protect the share'],
        features: ['Tiers: Basic HDD, Basic SSD, Zonal, Regional, Enterprise', 'Regional tier replicates across zones with 99.99% SLA', 'Snapshots (Zonal/Regional/Enterprise) and backups', 'GKE Filestore CSI driver for ReadWriteMany volumes', 'NFSv4.1 with Kerberos on supported tiers', 'Capacity scaling online on most tiers'],
        ha: 'Use the Regional (or Enterprise) tier for synchronous multi-zone replication; schedule backups to another region for DR.',
        security: 'Restrict access with IP-based export options, VPC firewall rules and CMEK; use VPC Service Controls for data perimeter.',
        cost: 'Billed per provisioned GiB-month by tier regardless of usage. Basic tiers have large minimum sizes (1 TiB) - consider NetApp Volumes for small shares.',
        interview: ['You pay for provisioned, not used, capacity', 'Basic tier is zonal with no SLA for zone failure - not for critical data', 'Filestore needs an IP range reserved in your VPC - plan CIDRs', 'Performance scales with capacity so you may over-provision for throughput'],
        cli: 'gcloud filestore instances create shared-fs --zone=europe-west1-b --tier=ZONAL \\\n  --file-share=name=vol1,capacity=1TB --network=name=vpc-main\nsudo mount 10.0.20.2:/vol1 /mnt/shared',
        iac: 'resource "google_filestore_instance" "shared" {\n  name     = "shared-fs"\n  location = "europe-west1"\n  tier     = "REGIONAL"\n  file_shares {\n    name        = "vol1"\n    capacity_gb = 1024\n  }\n  networks {\n    network = google_compute_network.vpc.name\n    modes   = ["MODE_IPV4"]\n  }\n}'
      },
      azure: {
        name: 'Azure Files',
        tagline: 'Managed SMB and NFS file shares',
        what: 'Azure Files offers fully managed file shares accessible via SMB 3.x (Windows, Linux, macOS) or NFS 4.1 (Linux, Premium/SSD only). It supports identity-based access with AD DS or Entra Kerberos, and Azure File Sync to cache shares on on-premises Windows servers.',
        how: ['You create a storage account (or the new Microsoft.FileShares resource) and a file share', 'Clients mount via SMB over port 445 or NFS 4.1 from within a VNet', 'Identity-based auth (AD DS / Entra Kerberos) plus share-level RBAC and NTFS ACLs authorize access', 'Data is replicated according to redundancy (LRS/ZRS/GRS)', 'Share snapshots and Azure Backup protect data; File Sync tiers cold files to the cloud'],
        features: ['Standard (HDD) and Premium (SSD) tiers; provisioned v2 billing model', 'SMB 3.1.1 with encryption and NFS 4.1', 'Identity-based access with AD DS, Entra Domain Services, Entra Kerberos', 'Azure File Sync for hybrid caching', 'Share snapshots, soft delete, Azure Backup integration', 'AKS persistent volumes via Azure Files CSI'],
        ha: 'Use ZRS for zonal resilience or GZRS/GRS for regional DR (customer-initiated failover); Azure Backup vaulted backups for ransomware protection.',
        security: 'Use private endpoints (port 445 is often blocked on the internet), identity-based auth instead of storage account keys, and require SMB encryption.',
        cost: 'Standard bills per used GB plus transactions; Premium bills per provisioned GiB. Provisioned v2 lets you set IOPS and throughput independently.',
        interview: ['NFS shares require Premium (SSD) and a VNet - no public endpoint support', 'ISPs often block SMB port 445 - use VPN/ExpressRoute or Azure File Sync', 'File shares are tied to a storage account - account-level limits and redundancy apply', 'Azure NetApp Files is the option for high-performance enterprise NAS'],
        cli: 'az storage share-rm create -g rg-app --storage-account stfiles01 --name shared \\\n  --quota 1024 --enabled-protocols SMB\nsudo mount -t cifs //stfiles01.file.core.windows.net/shared /mnt/shared -o vers=3.1.1,sec=ntlmssp,credentials=/etc/smbcredentials/stfiles01.cred',
        iac: 'resource "azurerm_storage_share" "shared" {\n  name               = "shared"\n  storage_account_id = azurerm_storage_account.files.id\n  quota              = 1024\n  enabled_protocol   = "SMB"\n}'
      }
    }
  },
  {
    id: 'db-relational',
    category: 'Databases',
    anim: 'database',
    icon: '🗄️',
    concept: 'Managed Relational Database',
    summary: 'A managed SQL database (PostgreSQL, MySQL, SQL Server...) where the provider handles provisioning, patching, backups, replication and failover while you manage schema, queries and tuning.',
    analogy: 'Like a bank vault service: you decide what goes in and who gets access, the bank handles guards, alarms, duplicates of the ledger and fire drills.',
    clouds: {
      aws: {
        name: 'Amazon RDS and Aurora',
        tagline: 'Managed MySQL, PostgreSQL, SQL Server, Oracle, MariaDB and Aurora',
        what: 'RDS runs standard database engines on managed instances with automated backups, patching and Multi-AZ failover. Aurora is AWS-built MySQL/PostgreSQL-compatible storage that replicates six copies across three AZs, supports up to 15 low-lag read replicas, Serverless v2 autoscaling and Global Database for cross-region.',
        how: ['The application connects to the cluster/writer endpoint (DNS) on port 5432/3306', 'Writes go to the primary instance; RDS Multi-AZ synchronously replicates to a standby (Aurora writes to a shared 6-way storage volume)', 'Automated backups and transaction logs to S3 enable point-in-time restore (up to 35 days)', 'Reads can be offloaded to read replicas via the reader endpoint', 'On primary failure, DNS flips to the standby/replica (typically 30-60s for RDS, often under 30s for Aurora)'],
        features: ['Engines: PostgreSQL, MySQL, MariaDB, SQL Server, Oracle, Db2; Aurora MySQL/PostgreSQL', 'Multi-AZ instance (1 standby) and Multi-AZ cluster (2 readable standbys)', 'Aurora Serverless v2 (scales in ACUs, can scale to zero), Aurora I/O-Optimized', 'Aurora Global Database (cross-region, under 1s lag) and Aurora DSQL (distributed)', 'RDS Proxy for connection pooling', 'Blue/Green deployments for low-downtime major upgrades', 'IAM database authentication and Performance Insights / Database Insights'],
        ha: 'Enable Multi-AZ (or Aurora replicas in other AZs) for automatic failover; use cross-region read replicas or Aurora Global Database for DR with managed switchover/failover.',
        security: 'Place in private DB subnet groups, encrypt with KMS (at creation only), enforce TLS, manage master credentials in Secrets Manager with rotation, use IAM auth where possible.',
        cost: 'Pay for instance hours, storage, I/O (Aurora Standard) and backups beyond DB size. Use Reserved Instances, Graviton, Aurora I/O-Optimized for I/O-heavy loads, and stop dev instances.',
        interview: ['RDS Multi-AZ standby is not readable (instance mode) - read replicas are async and for scaling, not HA', 'Encryption cannot be enabled on an existing unencrypted instance - snapshot, copy encrypted, restore', 'Applications must handle DNS-based failover (low TTL, retry, no long-lived DNS caching)', 'Engines past end of standard support are auto-enrolled into paid Extended Support', 'RDS Proxy helps Lambda-heavy workloads avoid connection storms'],
        cli: 'aws rds create-db-cluster --db-cluster-identifier orders --engine aurora-postgresql \\\n  --engine-version 16.4 --master-username admin --manage-master-user-password \\\n  --db-subnet-group-name db-private --vpc-security-group-ids sg-db --storage-encrypted',
        iac: 'resource "aws_rds_cluster" "orders" {\n  cluster_identifier          = "orders"\n  engine                      = "aurora-postgresql"\n  engine_version              = "16.4"\n  master_username             = "admin"\n  manage_master_user_password = true\n  db_subnet_group_name        = aws_db_subnet_group.private.name\n  vpc_security_group_ids      = [aws_security_group.db.id]\n  storage_encrypted           = true\n  backup_retention_period     = 14\n}'
      },
      gcp: {
        name: 'Cloud SQL and AlloyDB',
        tagline: 'Managed MySQL, PostgreSQL, SQL Server and PostgreSQL-compatible AlloyDB',
        what: 'Cloud SQL is managed MySQL, PostgreSQL and SQL Server with automated backups, HA and read replicas (Enterprise and Enterprise Plus editions). AlloyDB for PostgreSQL is a high-performance PostgreSQL-compatible database with disaggregated storage and a columnar engine for analytics. Spanner covers global, horizontally scalable relational needs.',
        how: ['Apps connect via private IP (Private Service Access or Private Service Connect) or the Cloud SQL Auth Proxy / language connectors', 'IAM database authentication or built-in users authenticate the session', 'HA configuration keeps a standby in another zone with synchronous regional PD replication', 'Automated backups and binary/WAL logs enable point-in-time recovery', 'On failure, the instance fails over to the standby keeping the same IP'],
        features: ['Cloud SQL editions: Enterprise and Enterprise Plus (99.99% SLA, data cache, near-zero downtime maintenance)', 'Read replicas, cross-region replicas, cascading replicas', 'Cloud SQL Auth Proxy and connectors with IAM authentication', 'AlloyDB: up to 4x faster transactional, columnar engine, AlloyDB Omni', 'Query Insights and recommenders', 'Database Migration Service for online migrations'],
        ha: 'Enable HA (regional) configuration; for DR use cross-region replicas and promote (or Enterprise Plus advanced DR with switchover). AlloyDB clusters have a regional HA primary and secondary clusters cross-region.',
        security: 'Use private IP only, IAM database authentication, the Auth Proxy for TLS without managing certificates, CMEK and org policies restricting public IP.',
        cost: 'Pay for vCPU, memory, storage and networking; HA doubles compute. Use CUDs, right-size, enable storage auto-increase carefully (storage cannot shrink).',
        interview: ['Failover keeps the same IP - unlike AWS DNS-based failover', 'Storage auto-increase is one-way: Cloud SQL disks cannot be reduced', 'Cloud SQL Auth Proxy authorizes with IAM and encrypts connections - no IP allowlisting', 'Choose Spanner when you need horizontal write scaling or multi-region strong consistency'],
        cli: 'gcloud sql instances create orders --database-version=POSTGRES_16 --edition=ENTERPRISE_PLUS \\\n  --tier=db-perf-optimized-N-4 --region=europe-west1 --availability-type=REGIONAL \\\n  --network=vpc-main --no-assign-ip --enable-point-in-time-recovery',
        iac: 'resource "google_sql_database_instance" "orders" {\n  name             = "orders"\n  database_version = "POSTGRES_16"\n  region           = "europe-west1"\n  settings {\n    tier              = "db-custom-4-16384"\n    availability_type = "REGIONAL"\n    ip_configuration {\n      ipv4_enabled    = false\n      private_network = google_compute_network.vpc.id\n    }\n    backup_configuration {\n      enabled                        = true\n      point_in_time_recovery_enabled = true\n    }\n  }\n  deletion_protection = true\n}'
      },
      azure: {
        name: 'Azure SQL Database and Azure Database for PostgreSQL',
        tagline: 'Managed SQL Server engine and Flexible Server for PostgreSQL/MySQL',
        what: 'Azure SQL Database is a PaaS SQL Server engine (single DB or elastic pools) with vCore/DTU models, Hyperscale and serverless tiers; SQL Managed Instance offers near-full SQL Server compatibility. Azure Database for PostgreSQL / MySQL Flexible Server runs community engines with zone-redundant HA.',
        how: ['Apps connect to server.database.windows.net (or postgres.database.azure.com) via private endpoint', 'Entra ID authentication (managed identity) or SQL logins authenticate', 'In Business Critical / zone-redundant HA, a synchronous replica in another zone stands by', 'Automated backups enable point-in-time restore (7-35 days) and long-term retention', 'Failover groups (SQL) or read replicas (Flexible Server) provide cross-region DR'],
        features: ['Azure SQL tiers: General Purpose, Business Critical, Hyperscale; serverless auto-pause', 'Elastic pools for multi-tenant databases', 'Auto-failover groups with read/write listener endpoints', 'Flexible Server: zone-redundant HA, burstable to memory-optimized SKUs, PgBouncer built in', 'Microsoft Defender for SQL, Ledger, Always Encrypted', 'Azure Hybrid Benefit for SQL licenses'],
        ha: 'Enable zone redundancy (SQL) or zone-redundant HA (Flexible Server); use auto-failover groups or geo-replicas for cross-region DR with listener endpoints that survive failover.',
        security: 'Use Entra-only authentication, private endpoints with public access disabled, TDE with CMK if required, auditing to Log Analytics and Defender for SQL.',
        cost: 'vCore pricing by compute and storage; serverless auto-pause for intermittent dev DBs, reservations and Hybrid Benefit for steady load, elastic pools for many small DBs.',
        interview: ['Failover group listener endpoints let apps keep the same connection string after regional failover', 'Hyperscale separates compute and page servers and scales to 128 TB', 'Azure Database for PostgreSQL Single Server is retired - Flexible Server is the target', 'DTU vs vCore: vCore gives transparency, Hybrid Benefit and independent storage scaling'],
        cli: 'az postgres flexible-server create -g rg-data -n orders-pg --version 16 \\\n  --tier GeneralPurpose --sku-name Standard_D4ds_v5 --high-availability ZoneRedundant \\\n  --vnet vnet-app --subnet snet-db --microsoft-entra-auth Enabled --password-auth Disabled',
        iac: 'resource "azurerm_postgresql_flexible_server" "orders" {\n  name                = "orders-pg"\n  resource_group_name = azurerm_resource_group.data.name\n  location            = "westeurope"\n  version             = "16"\n  sku_name            = "GP_Standard_D4ds_v5"\n  storage_mb          = 131072\n  delegated_subnet_id = azurerm_subnet.db.id\n  private_dns_zone_id = azurerm_private_dns_zone.pg.id\n  public_network_access_enabled = false\n  high_availability { mode = "ZoneRedundant" }\n  authentication {\n    active_directory_auth_enabled = true\n    password_auth_enabled         = false\n  }\n}'
      }
    }
  },
  {
    id: 'db-nosql',
    category: 'Databases',
    anim: 'nosql',
    icon: '🧩',
    concept: 'Managed NoSQL Database',
    summary: 'Horizontally scalable, schema-flexible databases (key-value, document, wide-column) that partition data across many nodes to deliver predictable low latency at any scale.',
    analogy: 'Like a huge library where every book has a call number (partition key) telling the librarian exactly which aisle to walk to - no searching through the whole building.',
    clouds: {
      aws: {
        name: 'Amazon DynamoDB',
        tagline: 'Serverless key-value and document database with single-digit ms latency',
        what: 'DynamoDB is a fully managed, serverless NoSQL database. Items are stored in tables, partitioned by partition key (and sorted by sort key), replicated across three AZs. It scales to millions of requests per second with on-demand or provisioned capacity and supports Global Tables for multi-region active-active.',
        how: ['The client sends a signed request (GetItem/PutItem/Query) to the regional endpoint', 'The request router hashes the partition key to locate the partition', 'Writes are replicated to three AZs and acknowledged after two of them persist', 'Reads are eventually consistent by default or strongly consistent on request', 'DynamoDB Streams emits item-level changes for Lambda, replication and CDC'],
        features: ['On-demand and provisioned (with auto scaling) capacity modes', 'Global Secondary and Local Secondary Indexes', 'Global Tables (multi-region, multi-active; strong consistency option)', 'Transactions (ACID across up to 100 items), TTL, PartiQL', 'Point-in-time recovery (up to 35 days) and on-demand backups', 'DAX in-memory cache, Streams and Kinesis integration, zero-ETL to OpenSearch/Redshift'],
        ha: 'Tables are multi-AZ by default (99.99% SLA). Use Global Tables for multi-region active-active (99.999%); handle last-writer-wins conflict semantics or use MRSC.',
        security: 'Use fine-grained IAM (dynamodb:LeadingKeys conditions), VPC gateway endpoints, KMS encryption (AWS-owned, AWS-managed or customer-managed), and enable deletion protection and PITR.',
        cost: 'On-demand bills per request; provisioned bills per RCU/WCU-hour (cheaper for steady load, reserved capacity available). Use Standard-IA table class for rarely accessed data and TTL to delete expired items for free.',
        interview: ['Hot partitions: design high-cardinality partition keys; each partition caps at ~3,000 RCU / 1,000 WCU', 'Single-table design and access-pattern-first modelling', 'GSIs are eventually consistent and have their own capacity - a throttled GSI throttles base-table writes', 'Scan is expensive - Query by key or add an index', 'Item size limit is 400 KB - store large blobs in S3'],
        cli: 'aws dynamodb create-table --table-name orders \\\n  --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \\\n  --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \\\n  --billing-mode PAY_PER_REQUEST',
        iac: 'resource "aws_dynamodb_table" "orders" {\n  name         = "orders"\n  billing_mode = "PAY_PER_REQUEST"\n  hash_key     = "pk"\n  range_key    = "sk"\n  attribute {\n    name = "pk"\n    type = "S"\n  }\n  attribute {\n    name = "sk"\n    type = "S"\n  }\n  point_in_time_recovery { enabled = true }\n  deletion_protection_enabled = true\n}'
      },
      gcp: {
        name: 'Firestore and Bigtable',
        tagline: 'Serverless document DB and petabyte-scale wide-column store',
        what: 'Firestore is a serverless document database with strong consistency, real-time listeners and offline mobile SDKs, in regional or multi-region locations; it also offers MongoDB compatibility. Bigtable is a wide-column, HBase-compatible database for very high throughput, low-latency workloads like time series, IoT and ad tech.',
        how: ['Firestore: clients read/write documents in collections; every query is served by an index', 'Writes are synchronously replicated across zones (or regions for multi-region) using Spanner-backed storage', 'Bigtable: rows are sorted by row key and split into tablets served by nodes', 'Bigtable nodes are compute only; data lives in Colossus, so scaling nodes is fast', 'Change streams (Bigtable) and real-time listeners / triggers (Firestore) propagate changes'],
        features: ['Firestore Native mode, Datastore mode, MongoDB-compatible API', 'Firestore multi-region locations with 99.999% SLA', 'Bigtable autoscaling, multi-cluster replication with app profiles', 'Bigtable HBase API, SQL query support and change streams', 'Point-in-time recovery and scheduled backups', 'TTL policies (Firestore) and garbage collection policies (Bigtable)'],
        ha: 'Firestore multi-region databases replicate synchronously across regions. Bigtable replicates across clusters in different zones/regions; multi-cluster routing gives automatic failover (eventually consistent).',
        security: 'Use IAM for server access and Firestore Security Rules for client SDK access, CMEK, and VPC Service Controls for data perimeters.',
        cost: 'Firestore bills per document read/write/delete plus storage; Bigtable bills per node-hour and storage (SSD or HDD). Avoid unbounded queries in Firestore and right-size Bigtable with autoscaling.',
        interview: ['Firestore hotspotting: avoid monotonically increasing document IDs and the 500/50/5 ramp-up rule', 'Bigtable row-key design is everything - avoid timestamps as key prefix', 'Bigtable is not cost-effective for small datasets (under ~1 TB)', 'Datastore mode vs Native mode is chosen per database'],
        cli: 'gcloud firestore databases create --database=orders --location=eur3 --type=firestore-native\ngcloud bigtable instances create telemetry --display-name=telemetry \\\n  --cluster-config=id=telemetry-c1,zone=europe-west1-b,autoscaling-min-nodes=1,autoscaling-max-nodes=5,autoscaling-cpu-target=60',
        iac: 'resource "google_firestore_database" "orders" {\n  name                    = "orders"\n  location_id             = "eur3"\n  type                    = "FIRESTORE_NATIVE"\n  point_in_time_recovery_enablement = "POINT_IN_TIME_RECOVERY_ENABLED"\n  delete_protection_state = "DELETE_PROTECTION_ENABLED"\n}'
      },
      azure: {
        name: 'Azure Cosmos DB',
        tagline: 'Globally distributed multi-model database',
        what: 'Cosmos DB is a globally distributed database with APIs for NoSQL (native), MongoDB (RU and vCore), Apache Cassandra, Gremlin and Table, plus PostgreSQL (distributed via Citus). Throughput is measured in Request Units (RUs); data is partitioned by a partition key and can be replicated to any number of regions with multi-region writes.',
        how: ['The client SDK connects to the account endpoint and caches the partition map', 'Requests are routed directly to the physical partition owning the partition key', 'Each partition is a replica set of four replicas within a region (across zones if enabled)', 'Writes are replicated to other regions according to the chosen consistency level', 'The change feed exposes ordered changes per partition for Functions or event processing'],
        features: ['Five consistency levels: Strong, Bounded Staleness, Session (default), Consistent Prefix, Eventual', 'Provisioned (manual/autoscale) and serverless throughput', 'Multi-region writes with conflict resolution policies', 'Change feed, TTL, integrated cache', 'Continuous backup with point-in-time restore', 'Vector search and full-text search for AI apps'],
        ha: 'Enable availability zones and add regions; with multi-region writes you get 99.999% SLA. Configure service-managed failover and preferred regions in the SDK.',
        security: 'Disable key-based auth (disableLocalAuth) and use Entra RBAC data-plane roles, private endpoints, CMK and Defender for Cosmos DB.',
        cost: 'Billed per provisioned RU/s (or consumed RUs in serverless) plus storage per region. Use autoscale, reserved capacity, tune indexing policy and pick a good partition key to avoid wasted RUs.',
        interview: ['Partition key choice cannot be changed in place - requires migration (container copy)', 'Session consistency is the default and best fit for most apps', 'Hot partitions throttle (429) even if total RU/s is sufficient - RUs are split evenly across physical partitions', 'Excluding unused paths from the indexing policy reduces write RU cost'],
        cli: 'az cosmosdb create -g rg-data -n orders-cosmos --default-consistency-level Session \\\n  --locations regionName=westeurope failoverPriority=0 isZoneRedundant=true \\\n  --locations regionName=northeurope failoverPriority=1 isZoneRedundant=true \\\n  --enable-automatic-failover true --disable-key-based-metadata-write-access true',
        iac: 'resource "azurerm_cosmosdb_account" "orders" {\n  name                = "orders-cosmos"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.data.name\n  offer_type          = "Standard"\n  kind                = "GlobalDocumentDB"\n  local_authentication_disabled = true\n  automatic_failover_enabled    = true\n  consistency_policy { consistency_level = "Session" }\n  geo_location {\n    location          = "westeurope"\n    failover_priority = 0\n    zone_redundant    = true\n  }\n  geo_location {\n    location          = "northeurope"\n    failover_priority = 1\n  }\n}'
      }
    }
  },
  {
    id: 'db-cache',
    category: 'Databases',
    anim: 'cache',
    icon: '🏎️',
    concept: 'Managed In-Memory Cache',
    summary: 'A managed in-memory key-value store (Redis, Valkey, Memcached) that serves hot data in sub-millisecond time, offloading databases and storing sessions, rate-limit counters and leaderboards.',
    analogy: 'Like keeping the most-used spices on the counter instead of walking to the pantry every time you cook.',
    clouds: {
      aws: {
        name: 'Amazon ElastiCache',
        tagline: 'Managed Valkey, Redis OSS and Memcached',
        what: 'ElastiCache runs Valkey (AWS-recommended, Redis-compatible), Redis OSS or Memcached either as self-designed node-based clusters or as ElastiCache Serverless, which scales automatically without capacity planning. MemoryDB is the durable (Multi-AZ transaction log) Redis/Valkey-compatible primary database option.',
        how: ['The app queries the cache first using the cluster or serverless endpoint', 'On a cache miss it reads the database and writes the value to the cache with a TTL (cache-aside)', 'In cluster mode, keys are hashed into 16,384 slots spread across shards', 'Each shard has a primary and replicas in other AZs; writes replicate asynchronously', 'If a primary fails, a replica is promoted automatically (Multi-AZ)'],
        features: ['Engines: Valkey, Redis OSS, Memcached', 'ElastiCache Serverless (pay per ECPU and GB stored)', 'Cluster mode enabled (up to 500 shards) with online resharding', 'Global Datastore for cross-region replication', 'Data tiering (memory + SSD) on r6gd nodes', 'Encryption in transit/at rest, RBAC users and IAM auth'],
        ha: 'Use Multi-AZ with automatic failover and at least one replica per shard (serverless is multi-AZ by default). Global Datastore provides cross-region read replicas and promotion for DR.',
        security: 'Enable TLS and encryption at rest, use RBAC/IAM authentication instead of a single AUTH token, place in private subnets with restrictive security groups.',
        cost: 'Node-based bills per node-hour (reserved nodes available); serverless bills per GB-hour and ECPUs. Valkey is priced lower than Redis OSS - migrating is a quick win.',
        interview: ['Cache-aside vs write-through vs write-behind trade-offs and cache stampede (use jittered TTLs / locking)', 'Replication is asynchronous - a failover can lose recent writes; cache is not a source of truth', 'Memcached: multi-threaded, no replication or persistence; Redis/Valkey: data structures, replication, pub/sub', 'Valkey is the open-source fork of Redis after the 2024 license change'],
        cli: 'aws elasticache create-serverless-cache --serverless-cache-name sessions --engine valkey \\\n  --subnet-ids subnet-a subnet-b --security-group-ids sg-cache',
        iac: 'resource "aws_elasticache_replication_group" "sessions" {\n  replication_group_id       = "sessions"\n  description                = "session cache"\n  engine                     = "valkey"\n  node_type                  = "cache.r7g.large"\n  num_node_groups            = 2\n  replicas_per_node_group    = 1\n  automatic_failover_enabled = true\n  multi_az_enabled           = true\n  transit_encryption_enabled = true\n  subnet_group_name          = aws_elasticache_subnet_group.cache.name\n}'
      },
      gcp: {
        name: 'Memorystore',
        tagline: 'Managed Valkey, Redis and Memcached',
        what: 'Memorystore offers Memorystore for Valkey and Memorystore for Redis Cluster (zero-downtime scaling, sharded, Private Service Connect networking), the classic Memorystore for Redis (standalone with Standard tier replica) and Memorystore for Memcached.',
        how: ['The app connects to the discovery/primary endpoint over private networking (PSC or private services access)', 'Cluster instances distribute keys across shards using hash slots', 'Each shard can have replicas in other zones; replication is asynchronous', 'On primary failure, a replica is promoted automatically', 'Optional RDB snapshots or AOF persistence protect data'],
        features: ['Memorystore for Valkey and for Redis Cluster: sharded, scale out/in without downtime', 'Standard tier HA with automatic failover (classic Redis)', 'Persistence options: RDB snapshots and AOF', 'IAM authentication and in-transit encryption', 'Cross-region replication for Valkey/Redis Cluster', 'Up to 99.99% SLA on multi-zone configurations'],
        ha: 'Use cluster instances with replicas across zones (multi-zone) or Standard tier for classic Redis; add cross-region secondary instances for DR.',
        security: 'Enable IAM auth and in-transit encryption, use Private Service Connect, and restrict access via VPC firewall rules.',
        cost: 'Billed per provisioned capacity (GB-hour or node-hour) by tier. Use CUDs, right-size shard count and set eviction policies.',
        interview: ['Basic tier has no replica - a maintenance event flushes the cache', 'Redis Cluster uses PSC so you avoid VPC peering range issues', 'Clients must support cluster mode (MOVED/ASK redirects)', 'Memorystore is VPC-only - no public endpoint'],
        cli: 'gcloud memorystore instances create sessions --location=europe-west1 \\\n  --shard-count=3 --replica-count=1 --node-type=highmem-medium \\\n  --psc-auto-connections=network=projects/my-proj/global/networks/vpc-main,projectId=my-proj',
        iac: 'resource "google_redis_cluster" "sessions" {\n  name           = "sessions"\n  region         = "europe-west1"\n  shard_count    = 3\n  replica_count  = 1\n  node_type      = "REDIS_HIGHMEM_MEDIUM"\n  authorization_mode      = "AUTH_MODE_IAM_AUTH"\n  transit_encryption_mode = "TRANSIT_ENCRYPTION_MODE_SERVER_AUTHENTICATION"\n  psc_configs { network = google_compute_network.vpc.id }\n}'
      },
      azure: {
        name: 'Azure Managed Redis (Azure Cache for Redis)',
        tagline: 'Managed Redis Enterprise-based cache',
        what: 'Azure Managed Redis is the current offering, built on Redis Enterprise, with Memory Optimized, Balanced, Compute Optimized and Flash tiers, active geo-replication and Redis modules (JSON, Search, TimeSeries). The older Azure Cache for Redis (Basic/Standard/Premium/Enterprise) is being retired in favour of it.',
        how: ['The app connects to the cache endpoint over TLS (port 10000 for Managed Redis, 6380 for classic)', 'Entra ID authentication (managed identity) or access keys authenticate the client', 'Data is sharded across Redis processes on the nodes (clustering policy OSS or Enterprise)', 'High availability keeps replicas on a separate node/zone with automatic failover', 'Active geo-replication syncs writes across regions using CRDTs'],
        features: ['Tiers: Memory Optimized, Balanced, Compute Optimized, Flash Optimized', 'Active-active geo-replication (CRDT-based)', 'Redis modules: RediSearch, RedisJSON, RedisBloom, TimeSeries', 'Zone redundancy by default with HA', 'Entra ID authentication, private endpoints', 'Persistence (RDB/AOF) and import/export'],
        ha: 'Keep high availability enabled (zone-redundant by default); use active geo-replication across regions for multi-region active-active.',
        security: 'Use Entra ID auth with access keys disabled, private endpoints with public access disabled, and TLS 1.2+ only.',
        cost: 'Billed per hour per SKU size; HA doubles nodes. Choose the tier by memory-to-vCPU ratio and use reservations for steady caches.',
        interview: ['Azure Cache for Redis Basic/Standard/Premium is on a retirement path - migrate to Azure Managed Redis', 'Basic tier has no SLA or replica', 'Clustering policy affects client compatibility: Enterprise policy appears as a single endpoint', 'Use connection multiplexing (e.g. a single ConnectionMultiplexer) to avoid connection exhaustion'],
        cli: 'az redisenterprise create -g rg-data -n sessions-redis --location westeurope \\\n  --sku Balanced_B5 --public-network-access Disabled',
        iac: 'resource "azurerm_managed_redis" "sessions" {\n  name                = "sessions-redis"\n  resource_group_name = azurerm_resource_group.data.name\n  location            = "westeurope"\n  sku_name            = "Balanced_B5"\n  default_database {\n    access_keys_authentication_enabled = false\n  }\n}'
      }
    }
  },
  {
    id: 'db-warehouse',
    category: 'Databases',
    anim: 'warehouse',
    icon: '🏛️',
    concept: 'Data Warehouse (Analytics)',
    summary: 'A columnar, massively parallel analytics database for running SQL over terabytes to petabytes of historical data for BI, reporting and ML feature engineering.',
    analogy: 'Like a central archive where every department sends copies of its records, organised so analysts can answer big questions across all of them in seconds.',
    clouds: {
      aws: {
        name: 'Amazon Redshift',
        tagline: 'Petabyte-scale cloud data warehouse',
        what: 'Redshift is a columnar MPP warehouse available as provisioned RA3 clusters (compute separated from Redshift Managed Storage) or Redshift Serverless (pay per RPU-hour). It queries data in S3 via Spectrum, integrates with zero-ETL from Aurora/RDS/DynamoDB, and supports data sharing across clusters and accounts.',
        how: ['Data is loaded with COPY from S3, streaming ingestion (Kinesis/MSK) or zero-ETL integrations', 'Tables are stored in compressed columnar blocks in Redshift Managed Storage, distributed by distribution style/key', 'The leader node parses the SQL and compiles a parallel query plan', 'Compute nodes/slices scan only the needed columns and blocks (zone maps, sort keys)', 'Results are aggregated by the leader and returned; concurrency scaling adds clusters for bursts'],
        features: ['Redshift Serverless and provisioned RA3 nodes', 'Spectrum for querying S3 (Parquet/Iceberg) data lakes', 'Zero-ETL integrations and streaming ingestion', 'Data sharing across clusters, accounts and regions', 'Concurrency scaling, materialized views, automatic table optimization', 'Redshift ML (SQL-based model training via SageMaker)'],
        ha: 'RA3 clusters support Multi-AZ deployments; automated snapshots can be copied cross-region for DR, and relocation to another AZ is supported.',
        security: 'Deploy in private subnets, enforce SSL, KMS encryption, IAM Identity Center/IAM auth, row-level and column-level security, and audit logging.',
        cost: 'Provisioned bills per node-hour (reserved nodes available); Serverless bills per RPU-hour with a base capacity setting. Use pause/resume, workload management and Parquet in S3 for cold data.',
        interview: ['Distribution style (KEY, EVEN, ALL, AUTO) and sort keys drive performance - poor choices cause data redistribution', 'VACUUM and ANALYZE are mostly automatic now but still relevant', 'Redshift Serverless vs provisioned: spiky/unpredictable vs steady 24x7 workloads', 'Zero-ETL removes DIY CDC pipelines from Aurora'],
        cli: 'aws redshift-serverless create-workgroup --workgroup-name analytics --namespace-name analytics-ns \\\n  --base-capacity 8 --subnet-ids subnet-a subnet-b subnet-c --security-group-ids sg-rs',
        iac: 'resource "aws_redshiftserverless_namespace" "analytics" {\n  namespace_name = "analytics-ns"\n  db_name        = "dw"\n}\n\nresource "aws_redshiftserverless_workgroup" "analytics" {\n  namespace_name = aws_redshiftserverless_namespace.analytics.namespace_name\n  workgroup_name = "analytics"\n  base_capacity  = 8\n  subnet_ids     = var.private_subnet_ids\n}'
      },
      gcp: {
        name: 'BigQuery',
        tagline: 'Serverless, highly scalable data warehouse',
        what: 'BigQuery is a fully serverless warehouse that separates storage (Capacitor columnar format on Colossus) from compute (Dremel slots). You load or stream data and query with standard SQL; there are no clusters to size. It also supports BigLake/Iceberg tables, BigQuery ML and built-in Gemini assistance.',
        how: ['Data arrives via batch load jobs, Storage Write API streaming, Datastream CDC or federated/BigLake tables', 'Data is stored in columnar format, optionally partitioned and clustered', 'A query is planned into a multi-stage execution tree by the Dremel engine', 'Slots (units of compute) scan columns in parallel, shuffling intermediate results in memory', 'Results are cached for 24 hours and returned or written to a destination table'],
        features: ['On-demand (per TB scanned) or capacity pricing with editions (Standard, Enterprise, Enterprise Plus) and slot autoscaling', 'Partitioning and clustering to prune scans', 'BigQuery ML, vector search and remote functions', 'Materialized views, BI Engine, search indexes', 'Time travel (up to 7 days) and fail-safe', 'Authorized views, row-level and column-level security (policy tags)'],
        ha: 'Data is replicated across zones within a region or multi-region location. For regional DR use cross-region dataset replication or managed disaster recovery (Enterprise Plus).',
        security: 'Use dataset/table-level IAM, policy tags and data masking, CMEK, VPC Service Controls to prevent exfiltration, and audit logs for data access.',
        cost: 'On-demand bills per TiB scanned; editions bill per slot-hour. Always partition and cluster, avoid SELECT *, set maximum bytes billed and custom quotas, and use physical storage billing for compressible data.',
        interview: ['LIMIT does not reduce bytes scanned on non-clustered tables - select fewer columns and filter partitions', 'Require partition filter on large tables to prevent accidental full scans', 'Slots and reservations: on-demand gets up to ~2,000 shared slots per project', 'Streaming inserts (legacy) vs Storage Write API (cheaper, exactly-once)'],
        cli: 'bq mk --table --time_partitioning_field=event_ts --clustering_fields=customer_id \\\n  analytics.events schema.json\nbq query --use_legacy_sql=false --maximum_bytes_billed=10000000000 \\\n  "SELECT customer_id, COUNT(*) FROM analytics.events WHERE DATE(event_ts) = CURRENT_DATE() GROUP BY 1"',
        iac: 'resource "google_bigquery_table" "events" {\n  dataset_id = google_bigquery_dataset.analytics.dataset_id\n  table_id   = "events"\n  time_partitioning {\n    type  = "DAY"\n    field = "event_ts"\n  }\n  clustering               = ["customer_id"]\n  require_partition_filter = true\n  schema                   = file("schema.json")\n}'
      },
      azure: {
        name: 'Azure Synapse Analytics (and Microsoft Fabric)',
        tagline: 'Dedicated and serverless SQL pools; Fabric Warehouse is the strategic successor',
        what: 'Synapse Analytics combines dedicated SQL pools (MPP warehouse, formerly SQL DW), serverless SQL pools over the data lake, Spark pools and pipelines. Microsoft now positions Microsoft Fabric (Fabric Data Warehouse and Lakehouse on OneLake, Delta Parquet) as the strategic SaaS analytics platform for new projects.',
        how: ['Data lands in ADLS Gen2 / OneLake via pipelines (Data Factory), COPY INTO or mirroring', 'Dedicated SQL pool distributes table rows across 60 distributions (hash, round-robin, replicated)', 'The control node builds a distributed plan and compute nodes process distributions in parallel', 'Serverless SQL queries Parquet/Delta/CSV in the lake on demand', 'Power BI connects for reporting (Direct Lake in Fabric)'],
        features: ['Dedicated SQL pools sized in DWUs, pause/resume', 'Serverless SQL pool billed per TB processed', 'Apache Spark pools and Synapse pipelines', 'Fabric: OneLake, Warehouse, Lakehouse, capacity-based F SKUs', 'Mirroring of Azure SQL, Cosmos DB, Snowflake into Fabric', 'Row-level, column-level security and dynamic data masking'],
        ha: 'Dedicated pools take automatic restore points and geo-backups (restore to paired region); Fabric data in OneLake is zone-redundant with optional BCDR capacity settings.',
        security: 'Use Entra ID only auth, managed VNet with data exfiltration protection, private endpoints, and workspace/item-level permissions.',
        cost: 'Dedicated pools bill per DWU-hour (pause when idle); serverless per TB scanned; Fabric bills per capacity unit (F SKU) with pay-as-you-go or reserved capacity.',
        interview: ['Hash distribution key choice avoids data movement (shuffle) - same as Redshift DISTKEY', 'Pausing a dedicated pool stops compute billing but storage still bills', 'For greenfield analytics, Microsoft steers customers toward Fabric', 'Serverless SQL pools are great for ad-hoc lake exploration without loading data'],
        cli: 'az synapse sql pool create -g rg-data --workspace-name syn-analytics -n dw \\\n  --performance-level DW200c\naz synapse sql pool pause -g rg-data --workspace-name syn-analytics -n dw',
        iac: 'resource "azurerm_synapse_sql_pool" "dw" {\n  name                 = "dw"\n  synapse_workspace_id = azurerm_synapse_workspace.analytics.id\n  sku_name             = "DW200c"\n  create_mode          = "Default"\n  storage_account_type = "GRS"\n}'
      }
    }
  },
  {
    id: 'net-vpc',
    category: 'Networking',
    anim: 'vpc',
    icon: '🌐',
    concept: 'Virtual Private Network (VPC)',
    summary: 'A logically isolated private network in the cloud where you define IP ranges, subnets, route tables and firewalls, and into which you deploy your resources.',
    analogy: 'Like a gated community: you design the streets (subnets), decide which gates open to the highway (internet gateway) and who the guards let in (firewalls).',
    clouds: {
      aws: {
        name: 'Amazon VPC',
        tagline: 'Isolated regional network with AZ-scoped subnets',
        what: 'A VPC is regional with one or more IPv4 CIDRs (and optional IPv6). Subnets live in a single AZ and are public or private depending on their route table. Security groups (stateful, per ENI) and NACLs (stateless, per subnet) filter traffic. VPCs connect via peering, Transit Gateway, PrivateLink or VPC Lattice.',
        how: ['You create a VPC with a CIDR (e.g. 10.0.0.0/16) in a region', 'You carve subnets per AZ (public, private app, private data)', 'Route tables decide next hops: Internet Gateway for public, NAT Gateway for private egress, TGW for other VPCs', 'Each ENI gets a private IP; security groups and NACLs evaluate every flow', 'VPC Flow Logs capture accepted/rejected traffic metadata'],
        features: ['Subnets per AZ, route tables, Internet and Egress-only Internet Gateways', 'Security groups (stateful, can reference other SGs) and NACLs (stateless)', 'Gateway endpoints (S3, DynamoDB) and interface endpoints (PrivateLink)', 'VPC peering, Transit Gateway, Cloud WAN, VPC Lattice', 'IPAM for CIDR planning, VPC sharing via RAM', 'Flow Logs, Reachability Analyzer, Network Access Analyzer'],
        ha: 'Create matching subnets in at least 2-3 AZs and deploy resources across them; use one NAT Gateway per AZ to avoid cross-AZ dependency.',
        security: 'Default-deny via security groups referencing other SGs, private subnets for workloads, VPC endpoints to keep traffic off the internet, Flow Logs enabled, and remove default VPCs.',
        cost: 'VPCs and subnets are free; you pay for NAT Gateways, endpoints, TGW attachments/data, public IPv4 addresses and cross-AZ data transfer.',
        interview: ['AWS reserves 5 IPs per subnet', 'VPC peering is non-transitive - use Transit Gateway for hub-and-spoke', 'Plan non-overlapping CIDRs across accounts and on-prem (IPAM) - overlap blocks peering/TGW', 'Security groups are stateful; NACL rules need ephemeral port ranges for return traffic', 'Cross-AZ traffic costs money - consider topology-aware routing'],
        cli: 'aws ec2 create-vpc --cidr-block 10.0.0.0/16 --tag-specifications "ResourceType=vpc,Tags=[{Key=Name,Value=prod}]"\naws ec2 create-subnet --vpc-id vpc-123 --cidr-block 10.0.1.0/24 --availability-zone eu-west-1a',
        iac: 'module "vpc" {\n  source             = "terraform-aws-modules/vpc/aws"\n  name               = "prod"\n  cidr               = "10.0.0.0/16"\n  azs                = ["eu-west-1a", "eu-west-1b", "eu-west-1c"]\n  private_subnets    = ["10.0.1.0/24", "10.0.2.0/24", "10.0.3.0/24"]\n  public_subnets     = ["10.0.101.0/24", "10.0.102.0/24", "10.0.103.0/24"]\n  enable_nat_gateway = true\n  one_nat_gateway_per_az = true\n}'
      },
      gcp: {
        name: 'Google Cloud VPC',
        tagline: 'Global VPC with regional subnets',
        what: 'A Google VPC network is a global resource; subnets are regional and span all zones in their region. One VPC can therefore host workloads in many regions with private connectivity over Google backbone and no peering. Shared VPC lets a host project share subnets with service projects.',
        how: ['You create a custom-mode VPC (global) and add regional subnets with primary and secondary ranges', 'VMs/GKE nodes get internal IPs from the subnet; routes are global by default', 'VPC firewall rules / hierarchical and network firewall policies filter traffic per target', 'Private Google Access lets VMs without external IPs reach Google APIs', 'Cloud Router + Cloud NAT handle egress; VPC Flow Logs record flows'],
        features: ['Global VPC, regional subnets, auto vs custom mode', 'Shared VPC (host/service projects)', 'VPC Network Peering and Network Connectivity Center', 'Hierarchical and global/regional network firewall policies with secure tags', 'Private Google Access, Private Service Connect', 'Secondary ranges (alias IPs) for GKE pods and services'],
        ha: 'Subnets are regional so resources spread across zones without new subnets; deploy across multiple regions within the same global VPC for regional resilience.',
        security: 'Use custom-mode VPCs (delete the default network), firewall policies with service-account or tag targets, Private Google Access, VPC Service Controls and Flow Logs.',
        cost: 'VPC itself is free; pay for egress (inter-zone, inter-region, internet), Cloud NAT, PSC endpoints and VPN/Interconnect.',
        interview: ['Global VPC is the key differentiator: multi-region without peering or transit', 'Shared VPC centralizes network admin while app teams own projects', 'VPC peering is non-transitive and has quotas; Network Connectivity Center provides hub-and-spoke', 'Firewall rules are stateful and have implied deny ingress / allow egress'],
        cli: 'gcloud compute networks create vpc-main --subnet-mode=custom --bgp-routing-mode=global\ngcloud compute networks subnets create app-ew1 --network=vpc-main --region=europe-west1 \\\n  --range=10.10.0.0/20 --enable-private-ip-google-access',
        iac: 'resource "google_compute_network" "vpc" {\n  name                    = "vpc-main"\n  auto_create_subnetworks = false\n  routing_mode            = "GLOBAL"\n}\n\nresource "google_compute_subnetwork" "app" {\n  name                     = "app-ew1"\n  network                  = google_compute_network.vpc.id\n  region                   = "europe-west1"\n  ip_cidr_range            = "10.10.0.0/20"\n  private_ip_google_access = true\n}'
      },
      azure: {
        name: 'Azure Virtual Network (VNet)',
        tagline: 'Regional private network with subnets spanning zones',
        what: 'A VNet is a regional private network with one or more address spaces; subnets span all availability zones in the region. NSGs filter traffic at subnet or NIC level, user-defined routes (UDRs) steer traffic (e.g. to Azure Firewall), and VNets connect via peering, Virtual WAN or VPN/ExpressRoute gateways.',
        how: ['You create a VNet with an address space (e.g. 10.1.0.0/16) in a region', 'You add subnets; some services require delegated or dedicated subnets (GatewaySubnet, AzureFirewallSubnet)', 'System routes provide VNet, internet and peering routes; UDRs override them', 'NSGs (and ASGs) evaluate inbound and outbound rules by priority', 'VNet flow logs record traffic; private endpoints bring PaaS services into the VNet'],
        features: ['Subnets spanning zones, delegated subnets for PaaS', 'NSGs and Application Security Groups', 'VNet peering (regional and global), Virtual WAN, Azure Virtual Network Manager', 'Private endpoints (Private Link) and service endpoints', 'User-defined routes and Azure Firewall integration', 'VNet flow logs and Network Watcher'],
        ha: 'Subnets span zones, so deploy zone-redundant resources inside them; use hub-and-spoke across two regions (or Virtual WAN) for regional resilience.',
        security: 'Hub-and-spoke with Azure Firewall for inspection, NSGs on every subnet, private endpoints with public access disabled for PaaS, and Azure Policy to deny public IPs.',
        cost: 'VNets are free; pay for peering data transfer, gateways, firewalls, private endpoints and public IPs.',
        interview: ['Azure reserves 5 IPs per subnet', 'Default outbound internet access for VMs is retired for new VNets (Sep 2025) - use NAT Gateway or firewall explicitly', 'Peering is non-transitive; use hub with gateway transit, AVNM or Virtual WAN', 'Private endpoint DNS (privatelink zones) is the most common misconfiguration'],
        cli: 'az network vnet create -g rg-net -n vnet-app --address-prefixes 10.1.0.0/16 \\\n  --subnet-name snet-web --subnet-prefixes 10.1.1.0/24\naz network nsg create -g rg-net -n nsg-web',
        iac: 'resource "azurerm_virtual_network" "app" {\n  name                = "vnet-app"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.net.name\n  address_space       = ["10.1.0.0/16"]\n}\n\nresource "azurerm_subnet" "web" {\n  name                 = "snet-web"\n  resource_group_name  = azurerm_resource_group.net.name\n  virtual_network_name = azurerm_virtual_network.app.name\n  address_prefixes     = ["10.1.1.0/24"]\n  default_outbound_access_enabled = false\n}'
      }
    }
  },
  {
    id: 'net-lb',
    category: 'Networking',
    anim: 'lb',
    icon: '⚖️',
    concept: 'Load Balancing',
    summary: 'Distributes incoming traffic across healthy backends, removing failed ones automatically. Layer 7 balancers route by host/path/headers and terminate TLS; Layer 4 balancers forward TCP/UDP with very high throughput.',
    analogy: 'Like a restaurant host who seats each arriving guest at the table of the least-busy waiter and skips any waiter on a break.',
    clouds: {
      aws: {
        name: 'Elastic Load Balancing (ALB / NLB)',
        tagline: 'Application, Network and Gateway Load Balancers',
        what: 'ELB includes the Application Load Balancer (L7 HTTP/HTTPS/gRPC with host/path rules, WAF integration, OIDC auth), the Network Load Balancer (L4 TCP/UDP/TLS, static IPs, millions of rps, preserves client IP) and the Gateway Load Balancer (inline third-party appliances via GENEVE). All are regional and span multiple AZs.',
        how: ['DNS resolves the LB name to node IPs in each enabled AZ', 'The listener (e.g. HTTPS:443) terminates TLS using an ACM certificate', 'Listener rules match host, path, headers or query and select a target group', 'The LB forwards to a healthy target (instance, IP or Lambda) using round robin or least outstanding requests', 'Health checks continuously mark targets healthy/unhealthy; deregistration delay drains connections'],
        features: ['ALB: path/host routing, weighted target groups, OIDC/Cognito auth, WAF, mTLS', 'NLB: static/Elastic IPs per AZ, TLS termination, PrivateLink endpoint services, security groups', 'GWLB for firewalls and IDS appliances', 'Cross-zone load balancing (ALB on by default, NLB off by default)', 'Target types: instance, IP, Lambda, ALB-behind-NLB', 'Access logs to S3, connection logs'],
        ha: 'Enable at least two AZs; the LB scales automatically. For multi-region, put LBs in several regions behind Route 53 latency/failover records or Global Accelerator.',
        security: 'Use internal LBs where possible, TLS 1.2+ security policies, AWS WAF on ALBs, restrict target security groups to the LB security group only.',
        cost: 'Hourly charge plus LCUs (ALB) / NLCUs (NLB) based on new connections, active connections, processed bytes and rule evaluations. Consolidate apps via host-based rules on a shared ALB.',
        interview: ['ALB vs NLB: L7 features vs static IPs, extreme performance, non-HTTP protocols and source IP preservation', 'Cross-zone off on NLB means uneven target counts per AZ cause imbalance', 'ALB IPs change - use alias records, or NLB/Global Accelerator for fixed IPs', 'Deregistration delay and health check thresholds affect deployment speed and error rates'],
        cli: 'aws elbv2 create-load-balancer --name web-alb --type application --scheme internet-facing \\\n  --subnets subnet-a subnet-b subnet-c --security-groups sg-alb\naws elbv2 create-listener --load-balancer-arn $ALB_ARN --protocol HTTPS --port 443 \\\n  --certificates CertificateArn=$CERT_ARN --default-actions Type=forward,TargetGroupArn=$TG_ARN',
        iac: 'resource "aws_lb" "web" {\n  name               = "web-alb"\n  load_balancer_type = "application"\n  subnets            = var.public_subnet_ids\n  security_groups    = [aws_security_group.alb.id]\n}\n\nresource "aws_lb_listener" "https" {\n  load_balancer_arn = aws_lb.web.arn\n  port              = 443\n  protocol          = "HTTPS"\n  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"\n  certificate_arn   = aws_acm_certificate.web.arn\n  default_action {\n    type             = "forward"\n    target_group_arn = aws_lb_target_group.web.arn\n  }\n}'
      },
      gcp: {
        name: 'Cloud Load Balancing',
        tagline: 'Global anycast L7 and L4 load balancers on Google front ends',
        what: 'Cloud Load Balancing offers Application Load Balancers (L7, external global/regional and internal) and Network Load Balancers (proxy or passthrough, L4). The global external Application LB uses a single anycast IP served from Google edge locations worldwide and routes to backends in any region.',
        how: ['The client connects to a single anycast IP; traffic enters Google network at the nearest edge (GFE)', 'The forwarding rule and target proxy terminate TLS (Google-managed or Certificate Manager certificates)', 'The URL map matches host/path and selects a backend service or bucket', 'The backend service picks the closest healthy backend (MIG, NEG, serverless NEG) with capacity', 'Health checks and outlier detection remove unhealthy endpoints; Cloud CDN and Cloud Armor plug into the backend service'],
        features: ['Global external ALB with single anycast IP and cross-region failover', 'Regional and cross-region internal ALBs (Envoy-based)', 'Passthrough and proxy Network Load Balancers', 'Backends: MIGs, zonal/serverless/internet/hybrid NEGs, Cloud Storage buckets', 'Advanced traffic management: weighted splitting, header-based routing, retries, mirroring', 'Integration with Cloud CDN, Cloud Armor and IAP'],
        ha: 'Global LBs are inherently multi-region: add backends in several regions and traffic shifts automatically when one becomes unhealthy or full.',
        security: 'Attach Cloud Armor policies, use SSL policies with modern TLS, IAP for internal apps, and allow backend firewall ingress only from Google health-check and proxy ranges.',
        cost: 'Charged per forwarding rule hour plus data processed. A single global LB with URL maps can front many services.',
        interview: ['One global anycast IP fronts backends in many regions - no DNS-based geo routing needed', 'Firewall rules must allow 130.211.0.0/22 and 35.191.0.0/16 for health checks', 'Passthrough NLB preserves client IP and does direct server return; proxy LBs do not', 'Serverless NEGs let you put Cloud Run / functions behind the same LB'],
        cli: 'gcloud compute backend-services create web-bes --global --protocol=HTTP \\\n  --health-checks=web-hc --load-balancing-scheme=EXTERNAL_MANAGED\ngcloud compute url-maps create web-map --default-service=web-bes',
        iac: 'module "lb" {\n  source  = "terraform-google-modules/lb-http/google"\n  name    = "web"\n  project = var.project_id\n  ssl     = true\n  managed_ssl_certificate_domains = ["www.example.com"]\n  backends = {\n    default = {\n      groups      = [{ group = google_compute_region_instance_group_manager.web.instance_group }]\n      health_check = { request_path = "/healthz" }\n    }\n  }\n}'
      },
      azure: {
        name: 'Azure Application Gateway and Azure Load Balancer',
        tagline: 'Regional L7 gateway with WAF and L4 load balancer',
        what: 'Application Gateway (v2) is a regional L7 load balancer with TLS termination, path/host routing, WAF and autoscaling; Application Gateway for Containers targets AKS. Azure Load Balancer (Standard) is an L4 TCP/UDP balancer, public or internal, zone-redundant. Global traffic uses Front Door (L7) or Traffic Manager (DNS).',
        how: ['The client connects to the frontend IP (public or private) of the gateway or load balancer', 'Application Gateway listeners terminate TLS (certs from Key Vault) and apply WAF rules', 'Routing rules match host/path and send traffic to a backend pool via HTTP settings', 'Azure Load Balancer hashes the 5-tuple and forwards packets to a healthy backend (no proxying)', 'Health probes remove failing backends from rotation'],
        features: ['App Gateway v2: autoscaling, zone redundancy, WAF v2, rewrites, mTLS', 'Application Gateway for Containers (Gateway API for AKS)', 'Standard Load Balancer: zone-redundant frontends, HA ports, outbound rules', 'Cross-region (global) Load Balancer tier', 'Gateway Load Balancer for NVAs', 'Diagnostics and access logs to Log Analytics'],
        ha: 'Deploy App Gateway v2 / Standard LB as zone-redundant across zones 1-3; use Front Door or Traffic Manager across regional gateways for multi-region.',
        security: 'Enable WAF in prevention mode, store certificates in Key Vault via managed identity, restrict backends with NSGs to the gateway subnet, end-to-end TLS.',
        cost: 'App Gateway v2 bills a fixed hourly fee plus capacity units; Standard LB bills per rule and processed data. Basic LB is retired - migrate to Standard.',
        interview: ['Basic Load Balancer was retired in Sept 2025 - Standard is secure by default (closed unless NSG allows)', 'App Gateway needs a dedicated subnet; size it (e.g. /24) for autoscale', 'Choosing between Front Door, Traffic Manager, App Gateway and Load Balancer: global vs regional, L7 vs L4/DNS', 'Azure LB does not terminate connections - backends see the client IP'],
        cli: 'az network application-gateway create -g rg-net -n agw-web --sku WAF_v2 --capacity 2 \\\n  --vnet-name vnet-app --subnet snet-agw --public-ip-address pip-agw --zones 1 2 3 \\\n  --priority 100 --servers 10.1.1.4 10.1.1.5',
        iac: 'resource "azurerm_lb" "internal" {\n  name                = "lb-app"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.net.name\n  sku                 = "Standard"\n  frontend_ip_configuration {\n    name      = "fe"\n    subnet_id = azurerm_subnet.app.id\n    zones     = ["1", "2", "3"]\n  }\n}'
      }
    }
  },
  {
    id: 'net-cdn',
    category: 'Networking',
    anim: 'cdn',
    icon: '🛰️',
    concept: 'Content Delivery Network (CDN)',
    summary: 'A global network of edge locations that caches content close to users, reducing latency and origin load, and often adds TLS termination, DDoS protection and edge logic.',
    analogy: 'Like a chain of neighbourhood convenience stores stocked from a central warehouse - customers get items quickly without driving to the warehouse.',
    clouds: {
      aws: {
        name: 'Amazon CloudFront',
        tagline: 'Global CDN with 600+ edge locations',
        what: 'CloudFront caches and delivers static and dynamic content, APIs and video from edge locations and regional edge caches. Origins can be S3, ALB, API Gateway, MediaPackage or any HTTP server. It integrates with WAF, Shield and runs code at the edge with CloudFront Functions and Lambda@Edge.',
        how: ['DNS (Route 53 alias) resolves the domain to the nearest edge location', 'The edge terminates TLS and checks its cache using the cache key (path, selected headers/cookies/query)', 'On a miss it asks the regional edge cache, then the origin (optionally via Origin Shield)', 'The response is cached according to Cache-Control / cache policy TTLs and returned', 'Invalidations or versioned file names refresh content'],
        features: ['Cache and origin request policies, Origin Shield', 'Origin Access Control (OAC) for private S3 origins', 'CloudFront Functions (lightweight JS) and Lambda@Edge', 'Signed URLs / signed cookies, field-level encryption', 'Origin failover groups, VPC origins', 'Flat-rate pricing plans bundling WAF and DDoS protection'],
        ha: 'CloudFront is a global service. Configure origin groups for automatic failover to a secondary origin (e.g. S3 bucket in another region).',
        security: 'Use OAC so S3 is not public, attach AWS WAF, enforce HTTPS and modern TLS, use signed URLs for private content, and restrict ALB origins to the CloudFront managed prefix list plus a secret header.',
        cost: 'Pay per GB transferred out and per request (or flat-rate plans); data from AWS origins to CloudFront is free. Improve cache hit ratio by minimizing cache key variance.',
        interview: ['ACM certificates for CloudFront must be in us-east-1', 'Including all headers/cookies in the cache key kills your hit ratio', 'Prefer versioned asset names over invalidations (first 1,000 paths/month free)', 'CloudFront Functions vs Lambda@Edge: sub-ms viewer manipulation vs full runtime with network access'],
        cli: 'aws cloudfront create-invalidation --distribution-id E1ABCDEF --paths "/index.html" "/assets/*"',
        iac: 'resource "aws_cloudfront_distribution" "site" {\n  enabled             = true\n  default_root_object = "index.html"\n  origin {\n    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name\n    origin_id                = "s3-site"\n    origin_access_control_id = aws_cloudfront_origin_access_control.site.id\n  }\n  default_cache_behavior {\n    target_origin_id       = "s3-site"\n    viewer_protocol_policy = "redirect-to-https"\n    allowed_methods        = ["GET", "HEAD"]\n    cached_methods         = ["GET", "HEAD"]\n    cache_policy_id        = "658327ea-f89d-4fab-a63d-7e88639e58f6"\n  }\n  restrictions {\n    geo_restriction { restriction_type = "none" }\n  }\n  viewer_certificate {\n    acm_certificate_arn = aws_acm_certificate.site.arn\n    ssl_support_method  = "sni-only"\n  }\n}'
      },
      gcp: {
        name: 'Cloud CDN',
        tagline: 'CDN integrated with the global external Application Load Balancer',
        what: 'Cloud CDN caches content at Google edge locations and is enabled per backend service or backend bucket on the global external Application Load Balancer. Media CDN is a separate offering for large-scale streaming and downloads.',
        how: ['A user request reaches the nearest Google edge via the LB anycast IP', 'If CDN is enabled on the backend, the edge checks its cache using the cache key', 'On a miss, the request goes to the origin (MIG, NEG, Cloud Storage bucket) or a cache fill from another cache', 'The response is cached based on cache mode (CACHE_ALL_STATIC, USE_ORIGIN_HEADERS, FORCE_CACHE_ALL)', 'Invalidations or versioned URLs refresh content'],
        features: ['Cache modes and TTL overrides, negative caching', 'Signed URLs and signed cookies', 'Custom cache keys (include/exclude host, protocol, query parameters)', 'Backend buckets for Cloud Storage origins', 'Cloud Armor edge security policies', 'Media CDN for streaming at scale'],
        ha: 'Inherits the global, multi-region nature of the external Application LB; add backends in multiple regions for origin resilience.',
        security: 'Use Cloud Armor edge policies, signed URLs for private content, HTTPS with Google-managed certificates, and private bucket origins with appropriate IAM.',
        cost: 'Pay for cache egress, cache fill and lookups. Maximize cache hit ratio and use backend buckets for static assets.',
        interview: ['Cloud CDN requires the global external Application LB - it is a checkbox on the backend', 'Cache key customization drastically affects hit ratio', 'Invalidations are rate-limited - prefer versioned URLs', 'Media CDN is for video/large-object delivery'],
        cli: 'gcloud compute backend-buckets create static-bb --gcs-bucket-name=my-static-site --enable-cdn \\\n  --cache-mode=CACHE_ALL_STATIC\ngcloud compute url-maps invalidate-cdn-cache web-map --path="/assets/*"',
        iac: 'resource "google_compute_backend_bucket" "static" {\n  name        = "static-bb"\n  bucket_name = google_storage_bucket.static.name\n  enable_cdn  = true\n  cdn_policy {\n    cache_mode  = "CACHE_ALL_STATIC"\n    default_ttl = 3600\n  }\n}'
      },
      azure: {
        name: 'Azure Front Door',
        tagline: 'Global L7 entry point with CDN, WAF and load balancing',
        what: 'Azure Front Door (Standard/Premium) combines a global CDN, layer-7 anycast load balancing across regions, TLS offload and WAF. Premium adds Private Link origins and managed bot protection. It replaces Azure CDN from Microsoft (classic) and Front Door classic, which are being retired.',
        how: ['Users connect via anycast to the nearest Front Door point of presence', 'The edge terminates TLS and applies WAF policies', 'Routes match domain and path patterns; caching rules decide whether to serve from cache', 'On a miss, the origin group selects an origin by health probes, latency and priority/weight', 'Rules engine can rewrite URLs, set headers or redirect'],
        features: ['Global HTTP load balancing with health probes and priority/weighted routing', 'Caching with compression and query string behaviors', 'WAF with managed rule sets and bot protection (Premium)', 'Private Link to origins (Premium)', 'Managed TLS certificates and custom domains', 'Rules engine and rule sets'],
        ha: 'Front Door is globally distributed; configure origin groups with origins in multiple regions for automatic failover.',
        security: 'Attach WAF policies, lock origins to Front Door by checking the X-Azure-FDID header and AzureFrontDoor.Backend service tag, or use Private Link origins.',
        cost: 'Base fee per profile tier plus data transfer and requests. Premium is significantly pricier - use Standard unless Private Link or bot protection is needed.',
        interview: ['Front Door vs Traffic Manager: L7 anycast proxy with caching vs DNS-based routing', 'Azure CDN from Edgio was shut down and Microsoft classic CDN is being retired - Front Door is the path', 'Origins must validate X-Azure-FDID to avoid bypass', 'Caching dynamic content requires explicit rules and query string handling'],
        cli: 'az afd profile create -g rg-edge --profile-name fd-web --sku Premium_AzureFrontDoor\naz afd endpoint create -g rg-edge --profile-name fd-web --endpoint-name web --enabled-state Enabled',
        iac: 'resource "azurerm_cdn_frontdoor_profile" "web" {\n  name                = "fd-web"\n  resource_group_name = azurerm_resource_group.edge.name\n  sku_name            = "Standard_AzureFrontDoor"\n}\n\nresource "azurerm_cdn_frontdoor_endpoint" "web" {\n  name                     = "web"\n  cdn_frontdoor_profile_id = azurerm_cdn_frontdoor_profile.web.id\n}'
      }
    }
  },
  {
    id: 'net-dns',
    category: 'Networking',
    anim: 'dns',
    icon: '🧭',
    concept: 'Managed DNS and Traffic Routing',
    summary: 'Authoritative DNS hosting for public and private zones, plus routing policies (failover, latency, geo, weighted) that steer users to healthy endpoints.',
    analogy: 'Like a phone directory operator who not only gives you the number but also the closest open branch of the shop you asked for.',
    clouds: {
      aws: {
        name: 'Amazon Route 53',
        tagline: 'Highly available DNS with health-checked routing',
        what: 'Route 53 hosts public and private hosted zones with a 100% availability SLA, supports routing policies (simple, weighted, latency, failover, geolocation, geoproximity, multivalue, IP-based) and health checks. It also registers domains and provides Resolver endpoints for hybrid DNS.',
        how: ['A client resolver queries the Route 53 name servers listed in the domain NS records', 'Route 53 evaluates the routing policy for the record (e.g. latency from resolver location)', 'Health checks (or CloudWatch alarms) remove unhealthy endpoints from answers', 'Alias records resolve directly to AWS resources (ALB, CloudFront, S3) for free at the apex', 'Private hosted zones answer only within associated VPCs; Resolver endpoints forward to/from on-prem'],
        features: ['Public and private hosted zones', 'Routing: weighted, latency, failover, geolocation, geoproximity, multivalue, IP-based', 'Health checks with string matching and calculated checks', 'Alias records (zone apex support)', 'Resolver inbound/outbound endpoints, DNS Firewall', 'DNSSEC signing, Application Recovery Controller for routing control'],
        ha: 'Route 53 itself is global with 100% SLA. Use failover or latency records with health checks for active-passive or active-active multi-region designs; ARC routing controls for deterministic failover.',
        security: 'Enable DNSSEC, Resolver DNS Firewall to block exfiltration domains, query logging, and restrict hosted zone changes via IAM.',
        cost: 'Per hosted zone per month plus per million queries; alias queries to AWS resources are free. Health checks are billed monthly.',
        interview: ['CNAME cannot exist at the zone apex - alias records solve it', 'DNS failover is bounded by TTL and client caching - keep TTLs low (60s) for failover records', 'Private hosted zone overlap with Resolver rules: most specific wins', 'Control plane is in us-east-1: rely on data-plane features (health checks, ARC) for failover, not API changes'],
        cli: 'aws route53 change-resource-record-sets --hosted-zone-id Z123 --change-batch file://failover-records.json',
        iac: 'resource "aws_route53_record" "primary" {\n  zone_id         = aws_route53_zone.main.zone_id\n  name            = "api.example.com"\n  type            = "A"\n  set_identifier  = "primary"\n  health_check_id = aws_route53_health_check.primary.id\n  failover_routing_policy { type = "PRIMARY" }\n  alias {\n    name                   = aws_lb.primary.dns_name\n    zone_id                = aws_lb.primary.zone_id\n    evaluate_target_health = true\n  }\n}'
      },
      gcp: {
        name: 'Cloud DNS',
        tagline: 'Scalable authoritative DNS with routing policies',
        what: 'Cloud DNS serves public and private managed zones on Google anycast name servers with a 100% SLA. It supports routing policies (weighted round robin, geolocation, failover with health checks), DNS peering and forwarding zones for hybrid setups, and response policies.',
        how: ['Resolvers query Cloud DNS anycast name servers for the zone', 'Records with routing policies return answers based on client location, weights or health', 'Private zones are visible only to authorized VPC networks', 'Forwarding zones and server policies integrate with on-prem DNS', 'DNS peering lets one VPC resolve names using another VPC zones'],
        features: ['Public, private, forwarding, peering and reverse lookup zones', 'Routing policies: WRR, geolocation, failover (with health checks for internal LBs and external endpoints)', 'DNSSEC for public zones', 'Response policies (DNS firewall-like overrides)', 'Cloud DNS for GKE (cluster-scoped DNS)', 'Inbound/outbound server policies'],
        ha: 'Cloud DNS is globally distributed with 100% SLA; combine with global load balancers or failover routing policies for multi-region apps.',
        security: 'Enable DNSSEC, DNS logging, restrict who can modify zones via IAM, and use response policies to block domains.',
        cost: 'Per managed zone per month and per million queries.',
        interview: ['With a global anycast LB you often need just one A record - geo routing is handled by the LB', 'Private zone resolution order: VPC private zones, forwarding, peering, then public', 'Cross-project DNS in Shared VPC uses peering zones or zones bound to the host network', '35.199.192.0/19 must be allowed on-prem for forwarding zone queries'],
        cli: 'gcloud dns managed-zones create example-zone --dns-name=example.com. --description="public zone" --dnssec-state=on\ngcloud dns record-sets create api.example.com. --zone=example-zone --type=A --ttl=60 --rrdatas=34.120.10.20',
        iac: 'resource "google_dns_managed_zone" "main" {\n  name     = "example-zone"\n  dns_name = "example.com."\n  dnssec_config { state = "on" }\n}\n\nresource "google_dns_record_set" "api" {\n  managed_zone = google_dns_managed_zone.main.name\n  name         = "api.example.com."\n  type         = "A"\n  ttl          = 60\n  rrdatas      = [google_compute_global_address.lb.address]\n}'
      },
      azure: {
        name: 'Azure DNS and Traffic Manager',
        tagline: 'Hosted DNS zones and DNS-based global traffic routing',
        what: 'Azure DNS hosts public zones and Private DNS zones linked to VNets (essential for private endpoints); Azure DNS Private Resolver bridges on-prem and Azure. Traffic Manager is DNS-based global load balancing with priority, weighted, performance, geographic, multivalue and subnet routing methods.',
        how: ['Resolvers query Azure DNS name servers for the public zone', 'For Traffic Manager, a CNAME points to the profile (app.trafficmanager.net)', 'Traffic Manager probes endpoints and returns the best healthy endpoint per routing method', 'Clients connect directly to the endpoint - Traffic Manager is not in the data path', 'Private DNS zones resolve names (including privatelink zones) for linked VNets'],
        features: ['Public and Private DNS zones, alias records', 'DNS Private Resolver inbound/outbound endpoints and forwarding rulesets', 'Traffic Manager routing: priority, weighted, performance, geographic, multivalue, subnet', 'Nested Traffic Manager profiles', 'DNSSEC for public zones', 'DNS security policies for filtering'],
        ha: 'Azure DNS has 100% SLA; Traffic Manager priority routing with health probes gives active-passive multi-region failover (bounded by TTL).',
        security: 'Use resource locks on zones, RBAC (DNS Zone Contributor), DNSSEC, and centralize privatelink zones in the hub subscription.',
        cost: 'Per zone per month and per million queries; Traffic Manager bills per million queries, health checks and endpoints.',
        interview: ['Private endpoints require privatelink.* private DNS zones linked to the VNet - most connectivity bugs are DNS', 'Traffic Manager is DNS only, so it works for any protocol but failover depends on TTL', 'Front Door vs Traffic Manager for HTTP: Front Door gives instant failover and caching', 'Use DNS Private Resolver instead of custom DNS VMs for hybrid resolution'],
        cli: 'az network dns zone create -g rg-dns -n example.com\naz network traffic-manager profile create -g rg-dns -n tm-api --routing-method Priority \\\n  --unique-dns-name api-example --ttl 30 --protocol HTTPS --port 443 --path /healthz',
        iac: 'resource "azurerm_traffic_manager_profile" "api" {\n  name                   = "tm-api"\n  resource_group_name    = azurerm_resource_group.dns.name\n  traffic_routing_method = "Priority"\n  dns_config {\n    relative_name = "api-example"\n    ttl           = 30\n  }\n  monitor_config {\n    protocol = "HTTPS"\n    port     = 443\n    path     = "/healthz"\n  }\n}'
      }
    }
  },
  {
    id: 'net-apigw',
    category: 'Networking',
    anim: 'apigw',
    icon: '🚪',
    concept: 'API Gateway / API Management',
    summary: 'A managed front door for APIs that handles routing, authentication, rate limiting, request transformation, versioning and analytics before requests reach your backends.',
    analogy: 'Like a hotel concierge desk: it checks your key card, tells you which floor to go to, and stops anyone trying to rush the lifts.',
    clouds: {
      aws: {
        name: 'Amazon API Gateway',
        tagline: 'Managed REST, HTTP and WebSocket APIs',
        what: 'API Gateway exposes REST APIs (feature-rich: usage plans, API keys, request validation, caching, WAF), HTTP APIs (cheaper, faster, JWT authorizers) and WebSocket APIs. Backends include Lambda, HTTP endpoints, AWS services and private resources through VPC links.',
        how: ['The client calls the stage endpoint (edge-optimized, regional or private)', 'Authorizers validate the request (IAM SigV4, Cognito/JWT, or Lambda authorizer)', 'Throttling and usage plans enforce rate and burst limits', 'The integration forwards to Lambda, HTTP backend or VPC link (NLB/ALB/Cloud Map)', 'Responses are optionally mapped/transformed and returned; logs and metrics go to CloudWatch'],
        features: ['REST, HTTP and WebSocket API types', 'Lambda, Cognito, JWT and IAM authorizers', 'Usage plans, API keys and throttling (account default 10,000 rps)', 'Stages, stage variables and canary releases', 'Private APIs via interface VPC endpoints, VPC links', 'Response caching and request validation (REST)'],
        ha: 'Regional service across multiple AZs. For multi-region use regional APIs in several regions with custom domains and Route 53 latency/failover routing.',
        security: 'Use authorizers on every route, WAF on REST APIs, resource policies for private APIs, mutual TLS on custom domains, and least-privilege integration roles.',
        cost: 'Per million requests (HTTP APIs roughly 70% cheaper than REST) plus data transfer and cache hours. Choose HTTP API unless you need REST-only features.',
        interview: ['Hard integration timeout of 29s (now raisable for regional REST APIs) - long jobs need async patterns', 'HTTP API vs REST API feature trade-offs', 'Lambda authorizer caching reduces cost and latency', 'Account-level throttle is shared by all APIs in a region'],
        cli: 'aws apigatewayv2 create-api --name orders-api --protocol-type HTTP \\\n  --target arn:aws:lambda:eu-west-1:123456789012:function:orders',
        iac: 'resource "aws_apigatewayv2_api" "orders" {\n  name          = "orders-api"\n  protocol_type = "HTTP"\n}\n\nresource "aws_apigatewayv2_integration" "lambda" {\n  api_id                 = aws_apigatewayv2_api.orders.id\n  integration_type       = "AWS_PROXY"\n  integration_uri        = aws_lambda_function.orders.invoke_arn\n  payload_format_version = "2.0"\n}'
      },
      gcp: {
        name: 'API Gateway and Apigee',
        tagline: 'Lightweight serverless gateway and full API management platform',
        what: 'API Gateway is a fully managed gateway for serverless backends (Cloud Run, functions, App Engine) configured with an OpenAPI spec. Apigee is an enterprise API management platform with developer portals, monetization, advanced policies, analytics and hybrid deployment. Cloud Endpoints (ESPv2) also exists for older setups.',
        how: ['You define the API with an OpenAPI 2.0 spec including x-google-backend', 'The gateway validates API keys or JWTs (Firebase, Auth0, Google ID tokens)', 'Requests are forwarded to backends using a service account identity', 'Apigee proxies apply policies (quota, spike arrest, OAuth, transformation) in proxy flows', 'Logs and metrics go to Cloud Logging/Monitoring (Apigee adds API analytics)'],
        features: ['API Gateway: OpenAPI-driven, serverless scaling, API keys, JWT validation', 'Apigee: policies, products, developer portal, monetization', 'Apigee X (Google-managed) and Apigee hybrid', 'Apigee Advanced API Security and analytics', 'Integration with Cloud Armor via load balancer', 'Pay-as-you-go Apigee option'],
        ha: 'API Gateway is regional; deploy gateways in multiple regions behind a global external LB. Apigee instances can be provisioned in multiple regions.',
        security: 'Require JWT/API key validation, use a dedicated gateway service account to invoke private backends, and front with Cloud Armor via the LB.',
        cost: 'API Gateway bills per million calls (with free tier); Apigee bills by subscription or pay-as-you-go per proxy calls and environments - significantly more expensive.',
        interview: ['API Gateway vs Apigee: simple serverless fronting vs full lifecycle API management', 'API Gateway only supports OpenAPI 2.0 specs', 'Backend auth uses Google-signed ID tokens from the gateway service account', 'Apigee hybrid runs the runtime on your own Kubernetes'],
        cli: 'gcloud api-gateway api-configs create orders-v1 --api=orders --openapi-spec=openapi.yaml \\\n  --backend-auth-service-account=gw@proj.iam.gserviceaccount.com\ngcloud api-gateway gateways create orders-gw --api=orders --api-config=orders-v1 --location=europe-west1',
        iac: 'resource "google_api_gateway_gateway" "orders" {\n  provider   = google-beta\n  gateway_id = "orders-gw"\n  region     = "europe-west1"\n  api_config = google_api_gateway_api_config.v1.id\n}'
      },
      azure: {
        name: 'Azure API Management (APIM)',
        tagline: 'Full API lifecycle management with gateway, portal and policies',
        what: 'API Management provides an API gateway, management plane and developer portal. Policies (XML) handle auth, rate limiting, caching, transformation and routing. Tiers range from Consumption (serverless) and Basic/Standard v2 to Premium (multi-region, VNet injection), plus a self-hosted gateway for Kubernetes/on-prem.',
        how: ['Clients call the APIM gateway endpoint with a subscription key and/or OAuth token', 'Inbound policies run: validate-jwt, rate-limit-by-key, IP filter, transformations', 'The request is forwarded to the backend (App Service, AKS, Functions, Logic Apps, any HTTP)', 'Outbound policies transform the response or cache it', 'Telemetry flows to Application Insights and Azure Monitor'],
        features: ['Tiers: Consumption, Developer, Basic v2, Standard v2, Premium (v2)', 'Policy engine (validate-jwt, rate limits, quotas, caching, mock responses)', 'Products, subscriptions and developer portal', 'Self-hosted gateway (container) for hybrid', 'Multi-region gateways and availability zones (Premium)', 'AI gateway policies for Azure OpenAI token limits'],
        ha: 'Premium tier supports availability zones and multi-region gateway deployment with a single management plane; for other tiers, deploy separate instances behind Front Door.',
        security: 'Use validate-jwt with Entra ID, managed identity to call backends, Key Vault-backed named values, VNet integration/private endpoints and backend restriction to APIM.',
        cost: 'Fixed hourly price per unit (except Consumption, billed per call). Premium is expensive - choose v2 tiers for VNet integration needs where possible.',
        interview: ['Subscription keys identify consumers but are not real authentication - combine with OAuth', 'Policy scopes: global, product, API, operation - order and base element matter', 'Classic Developer/Premium deployments take long to provision (30-45 min); v2 tiers are faster', 'Self-hosted gateway enables consistent policies on-prem and in other clouds'],
        cli: 'az apim create -g rg-api -n apim-orders --publisher-name Contoso --publisher-email api@contoso.com \\\n  --sku-name StandardV2\naz apim api import -g rg-api --service-name apim-orders --path orders --specification-format OpenApi --specification-path openapi.yaml',
        iac: 'resource "azurerm_api_management" "orders" {\n  name                = "apim-orders"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.api.name\n  publisher_name      = "Contoso"\n  publisher_email     = "api@contoso.com"\n  sku_name            = "StandardV2_1"\n  identity { type = "SystemAssigned" }\n}'
      }
    }
  },
  {
    id: 'net-nat',
    category: 'Networking',
    anim: 'nat',
    icon: '🔀',
    concept: 'NAT Gateway (Outbound Internet)',
    summary: 'Lets resources in private subnets reach the internet (for updates, external APIs) by translating their private IPs to shared public IPs, while blocking unsolicited inbound connections.',
    analogy: 'Like an office mailroom: employees send letters out under the company address, replies come back to the mailroom, but strangers cannot walk in to reach individual desks.',
    clouds: {
      aws: {
        name: 'NAT Gateway',
        tagline: 'Managed, scalable source NAT for private subnets',
        what: 'A NAT Gateway lives in a public subnet in one AZ with an Elastic IP and translates outbound IPv4 traffic from private subnets (or private NAT between VPCs/on-prem). It scales to 100 Gbps and supports up to 55,000 simultaneous connections per destination per IP. A Regional NAT Gateway mode now spans AZs automatically.',
        how: ['A private instance sends a packet to an internet IP; its route table points 0.0.0.0/0 to the NAT Gateway', 'The NAT Gateway rewrites the source IP/port to its Elastic IP', 'The packet leaves through the Internet Gateway of the public subnet', 'Return traffic matches the translation table and is forwarded back to the instance', 'Unsolicited inbound connections are dropped'],
        features: ['Public and private connectivity types', 'Up to 8 Elastic IPs (secondary IPs) to raise port limits', 'Automatic scaling to 100 Gbps', 'Zonal or regional availability mode', 'CloudWatch metrics (ErrorPortAllocation, PacketsDropCount)', 'DNS64/NAT64 for IPv6-only workloads'],
        ha: 'A zonal NAT Gateway is redundant within its AZ only - deploy one per AZ and route each private subnet to the local one (or use regional mode).',
        security: 'Keep workloads private, control egress with security groups or AWS Network Firewall/DNS Firewall, and log via VPC Flow Logs.',
        cost: 'Hourly fee plus per-GB data processing (often a top cost line). Use free S3/DynamoDB gateway endpoints and interface endpoints for AWS APIs, and avoid cross-AZ NAT traffic.',
        interview: ['NAT data processing charges for S3/ECR pulls are a classic cost trap - use VPC endpoints', 'A single NAT Gateway is a single-AZ point of failure', 'ErrorPortAllocation means SNAT port exhaustion to one destination - add IPs or spread destinations', 'NAT instances are legacy (manual HA, source/dest check disabled)'],
        cli: 'aws ec2 create-nat-gateway --subnet-id subnet-public-a --allocation-id eipalloc-123\naws ec2 create-route --route-table-id rtb-private-a --destination-cidr-block 0.0.0.0/0 --nat-gateway-id nat-0abc',
        iac: 'resource "aws_nat_gateway" "a" {\n  allocation_id = aws_eip.nat_a.id\n  subnet_id     = aws_subnet.public_a.id\n}\n\nresource "aws_route" "private_a_default" {\n  route_table_id         = aws_route_table.private_a.id\n  destination_cidr_block = "0.0.0.0/0"\n  nat_gateway_id         = aws_nat_gateway.a.id\n}'
      },
      gcp: {
        name: 'Cloud NAT',
        tagline: 'Software-defined, distributed NAT - no proxy VMs',
        what: 'Cloud NAT provides outbound NAT for VMs, GKE nodes, Cloud Run (Direct VPC egress) and serverless connectors without external IPs. It is not a gateway appliance: it is configured on a Cloud Router and implemented in the Andromeda SDN on each host, so there is no chokepoint.',
        how: ['You create a Cloud Router in the region and a NAT config listing subnets', 'Each VM is allocated a block of source ports on the NAT IPs (static or dynamic allocation)', 'Outbound packets are translated by the host SDN directly - no extra hop', 'Return traffic is matched to the port mapping and delivered', 'NAT logging records translations and port-exhaustion drops'],
        features: ['Public NAT and Private NAT (for NCC / overlapping ranges)', 'Auto-allocated or manual static NAT IPs', 'Dynamic port allocation (min/max ports per VM)', 'Endpoint-independent mapping options', 'NAT rules to choose IPs by destination', 'Logging of translations and errors'],
        ha: 'Cloud NAT is regional and distributed across zones by design; create one per region where you have private workloads.',
        security: 'Use manual static IPs when partners allowlist your egress, combine with firewall egress rules or Secure Web Proxy for filtering, and enable logging.',
        cost: 'Per-hour charge per VM using NAT (capped) plus per-GB processed. Use Private Google Access so traffic to Google APIs bypasses NAT.',
        interview: ['Cloud NAT is not a proxy and not in the data path as a VM - no bandwidth bottleneck', 'Port exhaustion with GKE: enable dynamic port allocation and increase max ports per VM', 'Cloud NAT does not apply to VMs with external IPs', 'Private Google Access avoids NAT for googleapis.com'],
        cli: 'gcloud compute routers create nat-router --network=vpc-main --region=europe-west1\ngcloud compute routers nats create nat-ew1 --router=nat-router --region=europe-west1 \\\n  --auto-allocate-nat-external-ips --nat-all-subnet-ip-ranges --enable-dynamic-port-allocation',
        iac: 'resource "google_compute_router_nat" "nat" {\n  name                               = "nat-ew1"\n  router                             = google_compute_router.nat.name\n  region                             = "europe-west1"\n  nat_ip_allocate_option             = "AUTO_ONLY"\n  source_subnetwork_ip_ranges_to_nat = "ALL_SUBNETWORKS_ALL_IP_RANGES"\n  enable_dynamic_port_allocation     = true\n  log_config {\n    enable = true\n    filter = "ERRORS_ONLY"\n  }\n}'
      },
      azure: {
        name: 'Azure NAT Gateway',
        tagline: 'Fully managed outbound connectivity for subnets',
        what: 'Azure NAT Gateway is attached to one or more subnets and provides outbound SNAT using up to 16 public IPs or prefixes (64,512 SNAT ports per IP). It takes precedence over load balancer outbound rules and instance public IPs for outbound. It is the recommended explicit outbound method now that default outbound access is retired.',
        how: ['You create a NAT Gateway with public IPs/prefixes and associate it with subnets', 'All outbound internet traffic from the subnet is automatically SNATed - no UDRs needed', 'SNAT ports are allocated on demand across all VMs in the subnet', 'Return traffic is mapped back to the originating VM', 'Inbound connections initiated from the internet are not allowed through the NAT'],
        features: ['Up to 16 public IPs / prefixes', 'On-demand SNAT port allocation (no pre-allocation per VM)', 'Zonal deployment; StandardV2 SKU adds zone redundancy', 'Precedence over LB outbound rules and instance-level public IPs', 'Metrics for SNAT connection count and dropped packets', 'Works with VMs, VMSS, AKS, App Service VNet integration'],
        ha: 'Standard NAT Gateway is zonal (or no-zone) - for zone resilience use a zone-redundant StandardV2 NAT Gateway, or a NAT gateway per zone with zonal subnets.',
        security: 'Combine with Azure Firewall (route through firewall which itself uses NAT Gateway) for egress filtering, and use public IP prefixes for partner allowlisting.',
        cost: 'Hourly resource fee plus per-GB processed. Use private endpoints/service endpoints for Azure PaaS traffic to avoid NAT processing.',
        interview: ['Default outbound access for new VNets was retired (Sept 2025) - explicit NAT is now required', 'NAT Gateway solves SNAT port exhaustion seen with LB outbound rules', 'Cannot be associated with GatewaySubnet', 'A NAT Gateway cannot span multiple VNets'],
        cli: 'az network nat gateway create -g rg-net -n nat-app --public-ip-addresses pip-nat --idle-timeout 4\naz network vnet subnet update -g rg-net --vnet-name vnet-app -n snet-web --nat-gateway nat-app',
        iac: 'resource "azurerm_nat_gateway" "app" {\n  name                = "nat-app"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.net.name\n  sku_name            = "Standard"\n}\n\nresource "azurerm_subnet_nat_gateway_association" "web" {\n  subnet_id      = azurerm_subnet.web.id\n  nat_gateway_id = azurerm_nat_gateway.app.id\n}'
      }
    }
  },
  {
    id: 'net-hybrid',
    category: 'Networking',
    anim: 'hybrid',
    icon: '🔗',
    concept: 'Hybrid Connectivity (VPN and Dedicated Links)',
    summary: 'Securely connects on-premises data centres or other clouds to your cloud network, either over encrypted IPsec tunnels on the internet or via private dedicated circuits with predictable latency.',
    analogy: 'VPN is like an armoured car on public roads; a dedicated interconnect is like building a private road between your two buildings.',
    clouds: {
      aws: {
        name: 'Site-to-Site VPN and AWS Direct Connect',
        tagline: 'IPsec tunnels and private dedicated connections',
        what: 'Site-to-Site VPN creates two IPsec tunnels (each up to 1.25 Gbps, 5 Gbps with large-bandwidth tunnels on TGW) from your customer gateway to a Virtual Private Gateway or Transit Gateway. Direct Connect provides dedicated (1/10/100/400 Gbps) or hosted connections from a DX location into AWS, using virtual interfaces (private, public, transit).',
        how: ['On-prem router (customer gateway) establishes IPsec tunnels to two AWS endpoints in different AZs', 'BGP sessions over the tunnels exchange routes dynamically', 'For Direct Connect, a cross-connect at a DX location links your router to AWS', 'A transit VIF to a Direct Connect gateway attaches to Transit Gateways in multiple regions', 'Route propagation and BGP attributes (AS_PATH, local pref) select primary/backup paths'],
        features: ['VPN: 2 tunnels per connection, BGP or static, accelerated VPN via Global Accelerator', 'Direct Connect: dedicated 1/10/100/400 Gbps, hosted 50 Mbps-25 Gbps', 'Direct Connect gateway for multi-region / multi-VPC access', 'MACsec encryption on dedicated connections', 'SiteLink for on-prem to on-prem over AWS backbone', 'Transit Gateway attachments for hub-and-spoke'],
        ha: 'Use two DX connections at two different DX locations (maximum resiliency model) plus VPN as backup; always configure both VPN tunnels with BGP.',
        security: 'Direct Connect is private but not encrypted by default - use MACsec or IPsec over DX; restrict propagated routes and use TGW route tables for segmentation.',
        cost: 'VPN: hourly per connection plus data out. DX: port-hour fee plus reduced data transfer out rates - cheaper at high volume.',
        interview: ['Direct Connect is not encrypted by default', 'Each VPN tunnel is capped (~1.25 Gbps) - ECMP over TGW to aggregate', 'Provisioning DX takes weeks - VPN first, DX later is a common pattern', 'BGP path selection: longest prefix match first, then local preference, AS_PATH'],
        cli: 'aws ec2 create-vpn-connection --type ipsec.1 --customer-gateway-id cgw-123 \\\n  --transit-gateway-id tgw-123 --options TunnelInsideIpVersion=ipv4',
        iac: 'resource "aws_customer_gateway" "dc" {\n  bgp_asn    = 65010\n  ip_address = "203.0.113.10"\n  type       = "ipsec.1"\n}\n\nresource "aws_vpn_connection" "dc" {\n  customer_gateway_id = aws_customer_gateway.dc.id\n  transit_gateway_id  = aws_ec2_transit_gateway.hub.id\n  type                = "ipsec.1"\n}'
      },
      gcp: {
        name: 'Cloud VPN and Cloud Interconnect',
        tagline: 'HA VPN and Dedicated/Partner/Cross-Cloud Interconnect',
        what: 'HA VPN provides IPsec tunnels with a 99.99% SLA when configured with two interfaces and BGP via Cloud Router. Cloud Interconnect offers Dedicated (10/100/400 Gbps), Partner (50 Mbps-50 Gbps via a service provider) and Cross-Cloud Interconnect (direct links to AWS, Azure, OCI).',
        how: ['An HA VPN gateway gets two external IPs (interfaces) in a region', 'Tunnels to your peer gateway carry BGP sessions with a Cloud Router', 'Cloud Router advertises VPC subnet routes and learns on-prem routes dynamically', 'For Interconnect, VLAN attachments connect your circuits to a Cloud Router', 'With global dynamic routing, learned routes are available in all regions of the VPC'],
        features: ['HA VPN with 99.99% SLA (two tunnels, two interfaces)', 'Dedicated Interconnect 10/100/400 Gbps', 'Partner Interconnect via service providers', 'Cross-Cloud Interconnect to other clouds', 'MACsec for Cloud Interconnect, HA VPN over Interconnect', 'Network Connectivity Center hub for site-to-site transit'],
        ha: 'Use HA VPN with two tunnels to two peer devices, and Interconnect in the 99.99% topology (four connections across two metros and edge availability domains).',
        security: 'Encrypt Interconnect with MACsec or HA VPN over Interconnect, filter advertised routes with custom route advertisements, and use firewall policies.',
        cost: 'VPN billed per tunnel-hour plus egress; Interconnect billed per circuit/VLAN attachment plus discounted egress.',
        interview: ['Classic VPN is deprecated for dynamic routing - use HA VPN', 'Global dynamic routing mode makes on-prem routes visible in all regions', '99.99% Interconnect needs connections in two metropolitan areas', 'Cloud Router uses BGP and MED/priority for path preference'],
        cli: 'gcloud compute vpn-gateways create ha-vpn-gw --network=vpc-main --region=europe-west1\ngcloud compute vpn-tunnels create tunnel-0 --vpn-gateway=ha-vpn-gw --interface=0 \\\n  --peer-external-gateway=onprem-gw --peer-external-gateway-interface=0 \\\n  --router=vpn-router --ike-version=2 --shared-secret=$PSK --region=europe-west1',
        iac: 'resource "google_compute_ha_vpn_gateway" "gw" {\n  name    = "ha-vpn-gw"\n  region  = "europe-west1"\n  network = google_compute_network.vpc.id\n}\n\nresource "google_compute_router" "vpn" {\n  name    = "vpn-router"\n  region  = "europe-west1"\n  network = google_compute_network.vpc.id\n  bgp { asn = 64514 }\n}'
      },
      azure: {
        name: 'VPN Gateway and ExpressRoute',
        tagline: 'IPsec VPN and private peering circuits',
        what: 'VPN Gateway provides site-to-site, point-to-site and VNet-to-VNet IPsec connectivity (VpnGw1-5 AZ SKUs, active-active). ExpressRoute provides private circuits (50 Mbps-10 Gbps, or 10/100 Gbps ExpressRoute Direct) through connectivity providers, with private peering to VNets and Microsoft peering to Microsoft 365/PaaS.',
        how: ['A VPN or ExpressRoute virtual network gateway is deployed in the GatewaySubnet of the hub VNet', 'For VPN, IPsec/IKE tunnels are established with your on-prem device, optionally with BGP', 'For ExpressRoute, the provider provisions a circuit with two redundant connections to Microsoft edge', 'The circuit is linked to the ExpressRoute gateway; BGP exchanges routes', 'Spoke VNets use gateway transit via peering (or Virtual WAN hubs)'],
        features: ['VPN SKUs VpnGw1AZ-VpnGw5AZ, active-active mode, BGP', 'Point-to-site VPN with Entra ID auth', 'ExpressRoute Local, Standard, Premium (global reach across geopolitical regions)', 'ExpressRoute Global Reach (connect on-prem sites via Microsoft backbone)', 'FastPath to bypass the gateway for high throughput', 'MACsec on ExpressRoute Direct'],
        ha: 'Use zone-redundant (AZ) gateway SKUs in active-active mode, two ExpressRoute circuits in different peering locations, and site-to-site VPN as backup.',
        security: 'ExpressRoute is private but unencrypted - add MACsec (Direct) or IPsec over ExpressRoute; inspect traffic in the hub with Azure Firewall.',
        cost: 'Gateways bill hourly by SKU; ExpressRoute bills per circuit (metered or unlimited data) plus the gateway. Premium add-on increases cost.',
        interview: ['The gateway subnet must be named GatewaySubnet (/27 or larger recommended)', 'Gateway creation can take 30-45 minutes', 'ExpressRoute and VPN can coexist for failover', 'Basic VPN SKU is legacy - no BGP, no active-active'],
        cli: 'az network vnet-gateway create -g rg-hub -n vpngw-hub --vnet vnet-hub --gateway-type Vpn \\\n  --vpn-type RouteBased --sku VpnGw2AZ --public-ip-addresses pip-vpngw-1 pip-vpngw-2 --asn 65515',
        iac: 'resource "azurerm_virtual_network_gateway" "vpn" {\n  name                = "vpngw-hub"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.hub.name\n  type                = "Vpn"\n  vpn_type            = "RouteBased"\n  sku                 = "VpnGw2AZ"\n  active_active       = true\n  enable_bgp          = true\n  ip_configuration {\n    name                 = "ipconf1"\n    public_ip_address_id = azurerm_public_ip.vpngw1.id\n    subnet_id            = azurerm_subnet.gateway.id\n  }\n  ip_configuration {\n    name                 = "ipconf2"\n    public_ip_address_id = azurerm_public_ip.vpngw2.id\n    subnet_id            = azurerm_subnet.gateway.id\n  }\n}'
      }
    }
  },
  {
    id: 'msg-queue',
    category: 'Messaging',
    anim: 'queue',
    icon: '📬',
    concept: 'Message Queue',
    summary: 'A durable buffer where producers drop messages and consumers pull them at their own pace, decoupling services, absorbing traffic spikes and enabling retries. Each message is processed by one consumer.',
    analogy: 'Like the ticket rail in a restaurant kitchen: waiters pin orders, cooks take them one by one, and orders are not lost if the kitchen gets busy.',
    clouds: {
      aws: {
        name: 'Amazon SQS',
        tagline: 'Fully managed message queues (Standard and FIFO)',
        what: 'SQS offers Standard queues (nearly unlimited throughput, at-least-once, best-effort ordering) and FIFO queues (exactly-once processing, ordered per message group, high-throughput mode up to 70,000 msg/s). Consumers poll, process and delete messages; failures reappear after the visibility timeout and can be redriven to a dead-letter queue.',
        how: ['A producer calls SendMessage; SQS stores the message redundantly across AZs', 'A consumer calls ReceiveMessage (long polling up to 20s)', 'The message becomes invisible for the visibility timeout while being processed', 'On success the consumer calls DeleteMessage; on failure it reappears for retry', 'After maxReceiveCount failures, the redrive policy moves it to a DLQ'],
        features: ['Standard and FIFO queues (message group IDs, deduplication IDs)', 'Message retention 1 minute to 14 days, max message size 1 MiB (extended client for S3 payloads)', 'Dead-letter queues and DLQ redrive', 'Delay queues and message timers', 'Long polling, batch APIs (10 messages)', 'SSE with SQS-managed keys or KMS'],
        ha: 'SQS is regional and multi-AZ by design. For multi-region, producers write to queues in multiple regions or use SNS fan-out across regions.',
        security: 'Use queue policies limiting SendMessage to specific SNS topics/principals (aws:SourceArn), SSE, and VPC interface endpoints.',
        cost: 'Per million requests (64 KB chunks); FIFO slightly pricier. Use batching and long polling to cut empty receives.',
        interview: ['Visibility timeout must exceed processing time (6x Lambda timeout for event source mappings)', 'Standard queues can deliver duplicates - consumers must be idempotent', 'FIFO throughput is per message group - choose group IDs for parallelism', 'Scale workers on ApproximateNumberOfMessagesVisible / backlog per instance'],
        cli: 'aws sqs create-queue --queue-name orders --attributes VisibilityTimeout=180,ReceiveMessageWaitTimeSeconds=20\naws sqs send-message --queue-url https://sqs.eu-west-1.amazonaws.com/123456789012/orders --message-body \'{"orderId":42}\'',
        iac: 'resource "aws_sqs_queue" "orders_dlq" {\n  name = "orders-dlq"\n}\n\nresource "aws_sqs_queue" "orders" {\n  name                       = "orders"\n  visibility_timeout_seconds = 180\n  receive_wait_time_seconds  = 20\n  redrive_policy = jsonencode({\n    deadLetterTargetArn = aws_sqs_queue.orders_dlq.arn\n    maxReceiveCount     = 5\n  })\n}'
      },
      gcp: {
        name: 'Cloud Tasks (and Pub/Sub pull)',
        tagline: 'Managed task queues with explicit dispatch; Pub/Sub for pull-based work queues',
        what: 'Cloud Tasks queues individual tasks and dispatches them as HTTP requests to a target (Cloud Run, App Engine, any HTTP endpoint) with rate limiting, retries and scheduling - push-style with explicit control. For classic competing-consumer pull queues, Pub/Sub pull subscriptions are used, with acknowledgement deadlines and dead-letter topics.',
        how: ['A producer creates a task in a queue with an HTTP target, payload and optional schedule time', 'Cloud Tasks dispatches tasks respecting max dispatches per second and max concurrent dispatches', 'The target handler returns 2xx to acknowledge; other codes trigger exponential backoff retries', 'With Pub/Sub pull, workers pull messages and must ack before the ack deadline', 'Unacked or failed messages are redelivered and, after max attempts, sent to a dead-letter topic'],
        features: ['Cloud Tasks: rate limits, retry config, scheduled delivery, task deduplication by name', 'OIDC/OAuth tokens on dispatch for authenticated targets', 'Pub/Sub pull subscriptions with ack deadlines and flow control', 'Dead-letter topics, retry policies, exactly-once delivery (pull)', 'Message ordering with ordering keys', 'Retention up to 31 days (Pub/Sub)'],
        ha: 'Both are regional/global managed services replicated across zones; Pub/Sub is global with regional storage policies.',
        security: 'Use service accounts with OIDC tokens for task targets, IAM roles on queues/subscriptions, and CMEK where required.',
        cost: 'Cloud Tasks bills per million operations (first million free); Pub/Sub bills per TiB of throughput and storage.',
        interview: ['Cloud Tasks = explicit invocation with rate control; Pub/Sub = implicit fan-out decoupling', 'Cloud Tasks deduplicates by task name - useful for idempotency', 'Pub/Sub exactly-once applies to pull subscriptions in a region', 'Set ack deadline to cover processing or extend it via modifyAckDeadline'],
        cli: 'gcloud tasks queues create orders --location=europe-west1 --max-dispatches-per-second=50 --max-attempts=10\ngcloud tasks create-http-task --queue=orders --location=europe-west1 \\\n  --url=https://worker-abc.a.run.app/process --oidc-service-account-email=tasks@proj.iam.gserviceaccount.com',
        iac: 'resource "google_cloud_tasks_queue" "orders" {\n  name     = "orders"\n  location = "europe-west1"\n  rate_limits {\n    max_dispatches_per_second = 50\n    max_concurrent_dispatches = 20\n  }\n  retry_config {\n    max_attempts = 10\n    min_backoff  = "1s"\n    max_backoff  = "300s"\n  }\n}'
      },
      azure: {
        name: 'Service Bus Queues and Storage Queues',
        tagline: 'Enterprise message broker and simple storage-backed queues',
        what: 'Azure Service Bus queues provide enterprise messaging: FIFO via sessions, duplicate detection, transactions, scheduled messages, dead-lettering and peek-lock semantics (AMQP 1.0). Azure Storage Queues are a simpler, cheaper REST-based queue for huge backlogs (up to 500 TB, 64 KB messages).',
        how: ['A producer sends a message to the Service Bus namespace queue', 'A consumer receives in peek-lock mode - the message is locked for the lock duration', 'The consumer completes the message on success, or abandons it to retry', 'After MaxDeliveryCount attempts the message moves to the dead-letter subqueue', 'Sessions guarantee ordered processing per session ID'],
        features: ['Service Bus tiers: Basic, Standard, Premium (dedicated messaging units, up to 100 MB messages)', 'Sessions (FIFO), duplicate detection, transactions, scheduled delivery', 'Dead-letter subqueues and auto-forwarding', 'Geo-replication and Geo-disaster recovery (Premium)', 'Storage Queues: 64 KB messages, 7-day default TTL, very cheap', 'KEDA and Functions triggers'],
        ha: 'Premium namespaces support availability zones and geo-replication; Storage Queues follow storage account redundancy (ZRS/GZRS).',
        security: 'Use Entra ID RBAC (Azure Service Bus Data Sender/Receiver) with managed identities, disable local SAS auth, and use private endpoints (Premium).',
        cost: 'Standard bills per operation plus base charge; Premium bills per messaging unit-hour. Storage Queues bill per operation and GB - cheapest for simple workloads.',
        interview: ['Peek-lock vs receive-and-delete: at-least-once vs at-most-once', 'Lock duration must exceed processing time or renew the lock', 'Choose Service Bus for ordering, transactions, duplicate detection; Storage Queues for simple, high-volume', 'Private endpoints and VNet integration require Premium tier'],
        cli: 'az servicebus namespace create -g rg-msg -n sb-orders --sku Premium --capacity 1 --zone-redundant true\naz servicebus queue create -g rg-msg --namespace-name sb-orders -n orders \\\n  --max-delivery-count 5 --lock-duration PT1M --enable-dead-lettering-on-message-expiration true',
        iac: 'resource "azurerm_servicebus_queue" "orders" {\n  name                                 = "orders"\n  namespace_id                         = azurerm_servicebus_namespace.orders.id\n  max_delivery_count                   = 5\n  lock_duration                        = "PT1M"\n  dead_lettering_on_message_expiration = true\n  requires_duplicate_detection         = true\n}'
      }
    }
  },
  {
    id: 'msg-pubsub',
    category: 'Messaging',
    anim: 'pubsub',
    icon: '📣',
    concept: 'Pub/Sub and Event Routing',
    summary: 'Publishers emit events to a topic or event bus and every interested subscriber receives its own copy (fan-out). Event routers add filtering rules so each target only gets the events it cares about.',
    analogy: 'Like a newspaper: the publisher prints once, and every subscriber gets their own copy delivered - some only subscribe to the sports section.',
    clouds: {
      aws: {
        name: 'Amazon SNS and Amazon EventBridge',
        tagline: 'Push-based fan-out topics and a serverless event bus',
        what: 'SNS topics push messages to many subscribers (SQS, Lambda, HTTP, email, SMS, Firehose) with subscription filter policies; FIFO topics preserve order into FIFO queues. EventBridge is an event bus with content-based rules routing events from AWS services, SaaS partners and your apps to 20+ targets, plus Pipes, Scheduler and schema registry.',
        how: ['A publisher sends a message to an SNS topic or PutEvents to an EventBridge bus', 'SNS evaluates each subscription filter policy; EventBridge evaluates rule event patterns', 'Matching subscribers/targets each receive a copy (push delivery)', 'Failed deliveries are retried with backoff and can go to a DLQ', 'Archives and replay (EventBridge) allow reprocessing past events'],
        features: ['SNS Standard and FIFO topics, message filtering (attributes or payload)', 'SNS fan-out to SQS (classic SNS+SQS pattern)', 'EventBridge rules, input transformers, cross-account and cross-region buses', 'EventBridge Pipes (source -> filter -> enrich -> target) and Scheduler', 'Archive and replay, schema registry', 'AWS service events (e.g. EC2 state change, Spot interruption)'],
        ha: 'Both are regional multi-AZ services; EventBridge global endpoints provide automatic regional failover for custom buses.',
        security: 'Use topic/bus resource policies restricting publishers, KMS encryption, and least-privilege target roles.',
        cost: 'SNS per million publishes plus deliveries; EventBridge per million custom events (AWS service events to default bus are free).',
        interview: ['SNS + SQS fan-out decouples consumers and adds buffering/retries per subscriber', 'EventBridge vs SNS: rich content filtering and many targets vs higher throughput and lower latency', 'EventBridge delivery is at-least-once - targets must be idempotent', 'Use DLQs on subscriptions/rules to catch delivery failures'],
        cli: 'aws events put-rule --name order-created --event-bus-name orders \\\n  --event-pattern \'{"source":["app.orders"],"detail-type":["OrderCreated"]}\'\naws events put-targets --rule order-created --event-bus-name orders --targets Id=1,Arn=arn:aws:sqs:eu-west-1:123456789012:billing',
        iac: 'resource "aws_sns_topic" "orders" {\n  name              = "orders"\n  kms_master_key_id = "alias/aws/sns"\n}\n\nresource "aws_sns_topic_subscription" "billing" {\n  topic_arn     = aws_sns_topic.orders.arn\n  protocol      = "sqs"\n  endpoint      = aws_sqs_queue.billing.arn\n  filter_policy = jsonencode({ type = ["OrderCreated"] })\n}'
      },
      gcp: {
        name: 'Pub/Sub and Eventarc',
        tagline: 'Global messaging service and event routing to Google targets',
        what: 'Pub/Sub is a global, horizontally scalable messaging service: publishers send to topics, each subscription (pull, push, BigQuery, Cloud Storage export) receives every message. Eventarc routes events from 100+ Google sources (via audit logs and direct events), Pub/Sub and third parties to Cloud Run, Workflows, GKE and functions in CloudEvents format; Eventarc Advanced adds a message bus with filtering and transformation.',
        how: ['A publisher sends a message to a topic; Pub/Sub stores it in multiple zones', 'Each subscription gets a copy; filters can restrict which messages a subscription receives', 'Push subscriptions deliver via HTTPS; pull subscribers fetch and ack', 'Unacked messages are redelivered and eventually dead-lettered', 'Eventarc triggers subscribe on your behalf and deliver CloudEvents to targets'],
        features: ['Push, pull, BigQuery and Cloud Storage subscriptions', 'Subscription filters, ordering keys, exactly-once delivery (pull)', 'Message retention up to 31 days, seek/replay to timestamp or snapshot', 'Schemas (Avro, Protobuf) on topics', 'Eventarc Standard triggers and Eventarc Advanced bus', 'Single message transforms (SMTs)'],
        ha: 'Pub/Sub is a global service with synchronous multi-zone replication; message storage policies can constrain regions for data residency.',
        security: 'Grant publisher/subscriber roles per topic/subscription, authenticate push endpoints with OIDC tokens, use CMEK and VPC Service Controls.',
        cost: 'Throughput-based (per TiB published/delivered) plus retained message storage; Eventarc bills per event for non-Google sources.',
        interview: ['Pub/Sub decouples with fan-out; Cloud Tasks gives explicit rate-controlled invocation', 'Ordering keys guarantee order per key but may reduce throughput', 'Seek to timestamp enables replay after a bad deployment', 'Eventarc uses Pub/Sub as transport under the hood'],
        cli: 'gcloud pubsub topics create orders\ngcloud pubsub subscriptions create billing-sub --topic=orders --ack-deadline=60 \\\n  --dead-letter-topic=orders-dlq --max-delivery-attempts=5 --message-filter=\'attributes.type = "OrderCreated"\'',
        iac: 'resource "google_pubsub_topic" "orders" {\n  name = "orders"\n}\n\nresource "google_pubsub_subscription" "billing" {\n  name                 = "billing-sub"\n  topic                = google_pubsub_topic.orders.id\n  ack_deadline_seconds = 60\n  filter               = "attributes.type = \\"OrderCreated\\""\n  dead_letter_policy {\n    dead_letter_topic     = google_pubsub_topic.orders_dlq.id\n    max_delivery_attempts = 5\n  }\n}'
      },
      azure: {
        name: 'Event Grid and Service Bus Topics',
        tagline: 'Reactive event routing and enterprise pub/sub messaging',
        what: 'Event Grid is a push-based event routing service: system topics for Azure resource events (e.g. BlobCreated), custom topics and namespaces (with MQTT broker and pull delivery), with filters and retry/dead-lettering. Service Bus topics provide durable pub/sub with subscriptions that each behave like a queue, supporting SQL filters, sessions and transactions.',
        how: ['A source publishes an event to an Event Grid topic (or a message to a Service Bus topic)', 'Event Grid evaluates subscription filters (event type, subject prefix/suffix, advanced filters)', 'Matching handlers (Functions, webhooks, Service Bus, Event Hubs, Storage Queues) receive pushed events', 'Service Bus copies each message into every matching subscription for consumers to pull', 'Failed deliveries retry with backoff and land in dead-letter storage/subqueue'],
        features: ['Event Grid system topics, custom topics, domains and namespaces', 'CloudEvents 1.0 schema, MQTT broker (namespaces), pull delivery', 'Advanced filtering, retry policies, dead-lettering to blob storage', 'Service Bus topics with SQL/correlation filters and actions', 'Service Bus sessions, duplicate detection, transactions', 'Managed identity delivery to handlers'],
        ha: 'Event Grid is zone-redundant with automatic geo-disaster recovery for most regions; Service Bus Premium supports zones and geo-replication.',
        security: 'Use Entra ID auth and managed identities for delivery, private endpoints, webhook validation handshakes and disable local (SAS) auth where possible.',
        cost: 'Event Grid bills per million operations (first 100k free); Service Bus per operation (Standard) or messaging unit (Premium).',
        interview: ['Event Grid = discrete reactive events, Event Hubs = telemetry streams, Service Bus = high-value business messages', 'Event Grid webhook endpoints must complete a validation handshake', 'Service Bus subscription filters run on message properties, not body', 'Event Grid delivers at-least-once and out of order'],
        cli: 'az eventgrid event-subscription create --name blob-to-func \\\n  --source-resource-id $(az storage account show -n stuploads --query id -o tsv) \\\n  --endpoint-type azurefunction --endpoint $FUNC_ID --included-event-types Microsoft.Storage.BlobCreated',
        iac: 'resource "azurerm_servicebus_topic" "orders" {\n  name         = "orders"\n  namespace_id = azurerm_servicebus_namespace.orders.id\n}\n\nresource "azurerm_servicebus_subscription" "billing" {\n  name               = "billing"\n  topic_id           = azurerm_servicebus_topic.orders.id\n  max_delivery_count = 5\n}'
      }
    }
  },
  {
    id: 'msg-stream',
    category: 'Messaging',
    anim: 'stream',
    icon: '🌊',
    concept: 'Event Streaming',
    summary: 'An append-only, partitioned, replayable log for high-volume event data (clickstreams, telemetry, CDC). Many consumer groups read the same stream independently at their own offsets.',
    analogy: 'Like a DVR recording live TV: everyone can watch the broadcast, but each viewer can pause, rewind or catch up from where they left off.',
    clouds: {
      aws: {
        name: 'Amazon Kinesis Data Streams and Amazon MSK',
        tagline: 'AWS-native streaming and managed Apache Kafka',
        what: 'Kinesis Data Streams ingests records into shards (1 MB/s or 1,000 records/s in, 2 MB/s out per shard) with on-demand or provisioned capacity and up to 365 days retention. Amazon MSK runs Apache Kafka (provisioned brokers, Express brokers or MSK Serverless) for Kafka-API compatibility and ecosystem (Connect, Streams).',
        how: ['Producers put records with a partition key (Kinesis) or key (Kafka) that hashes to a shard/partition', 'Records are appended in order within a shard/partition and replicated across 3 AZs', 'Consumers (KCL, Lambda, Flink, Kafka consumer groups) read from their own checkpointed position', 'Enhanced fan-out (Kinesis) gives each consumer dedicated 2 MB/s per shard', 'Data expires after the retention period; consumers can replay from any retained offset'],
        features: ['Kinesis on-demand and provisioned modes, retention 24h to 365 days', 'Enhanced fan-out and Lambda event source mapping', 'MSK provisioned, Express brokers (faster scaling) and Serverless', 'MSK Connect (managed Kafka Connect), tiered storage', 'IAM auth for both; MSK supports mTLS/SASL-SCRAM', 'Firehose to deliver streams to S3, Redshift, OpenSearch, Iceberg'],
        ha: 'Both replicate across three AZs; MSK clusters should use 3 AZs with replication factor 3 and min.insync.replicas=2. Use MSK Replicator for cross-region replication.',
        security: 'IAM authentication, KMS encryption at rest, TLS in transit, private connectivity (VPC endpoints / private MSK brokers).',
        cost: 'Kinesis on-demand bills per GB in/out plus stream hours; provisioned per shard-hour. MSK bills per broker-hour and storage (or per partition/throughput for Serverless).',
        interview: ['Hot shards from low-cardinality partition keys cause ProvisionedThroughputExceeded', 'Ordering is guaranteed only within a shard/partition', 'Kinesis vs MSK: serverless AWS-native vs Kafka ecosystem compatibility', 'Lambda with Kinesis: one batch per shard concurrently (parallelization factor up to 10); a poison record blocks the shard unless bisect/on-failure is configured'],
        cli: 'aws kinesis create-stream --stream-name clicks --stream-mode-details StreamMode=ON_DEMAND\naws kinesis put-record --stream-name clicks --partition-key user-42 --data $(echo -n \'{"page":"/home"}\' | base64)',
        iac: 'resource "aws_kinesis_stream" "clicks" {\n  name             = "clicks"\n  retention_period = 48\n  encryption_type  = "KMS"\n  kms_key_id       = "alias/aws/kinesis"\n  stream_mode_details { stream_mode = "ON_DEMAND" }\n}'
      },
      gcp: {
        name: 'Pub/Sub and Managed Service for Apache Kafka',
        tagline: 'Serverless streaming ingestion and fully managed Kafka',
        what: 'Pub/Sub serves as the serverless streaming backbone on GCP (no partitions to manage, autoscaling, replay via seek, ordering keys), commonly paired with Dataflow and BigQuery subscriptions. Google Cloud Managed Service for Apache Kafka runs open-source Kafka clusters sized in vCPU/memory with automatic rebalancing for teams that need the Kafka API.',
        how: ['Producers publish events to a Pub/Sub topic or Kafka topic', 'Pub/Sub scales automatically; Kafka distributes partitions across brokers in multiple zones', 'Consumers (Dataflow, subscribers, Kafka consumer groups) read independently', 'Retention enables replay: seek a subscription to a timestamp or reset Kafka offsets', 'Results are written to sinks like BigQuery, Bigtable or Cloud Storage'],
        features: ['Pub/Sub: global endpoints, no capacity planning, ordering keys, retention up to 31 days', 'BigQuery and Cloud Storage subscriptions for direct sinks', 'Managed Kafka: cluster sizing by vCPU/RAM, automatic broker rebalancing', 'Managed Kafka Connect clusters and schema registry', 'IAM-based auth for Kafka (SASL/OAUTHBEARER)', 'Pub/Sub Lite has been deprecated in favour of these options'],
        ha: 'Pub/Sub is multi-zone global; Managed Kafka spreads brokers across three zones with replication factor 3.',
        security: 'IAM on topics and clusters, CMEK, private connectivity via PSC for Kafka, VPC Service Controls.',
        cost: 'Pub/Sub bills per TiB throughput and storage; Managed Kafka bills per vCPU, memory and storage hours plus network.',
        interview: ['Pub/Sub has no partitions - parallelism is automatic, ordering only per ordering key', 'Pub/Sub Lite is deprecated (shutdown 2026) - migrate to Pub/Sub or Managed Kafka', 'Choose Managed Kafka for Kafka-native tooling, compacted topics and exactly-once Kafka transactions', 'Dataflow + Pub/Sub provides exactly-once processing semantics in pipelines'],
        cli: 'gcloud managed-kafka clusters create events --location=europe-west1 --cpu=3 --memory=3GiB \\\n  --subnets=projects/my-proj/regions/europe-west1/subnetworks/app-ew1\ngcloud managed-kafka topics create clicks --cluster=events --location=europe-west1 --partitions=12 --replication-factor=3',
        iac: 'resource "google_managed_kafka_cluster" "events" {\n  cluster_id = "events"\n  location   = "europe-west1"\n  capacity_config {\n    vcpu_count   = 3\n    memory_bytes = 3221225472\n  }\n  gcp_config {\n    access_config {\n      network_configs { subnet = google_compute_subnetwork.app.id }\n    }\n  }\n}'
      },
      azure: {
        name: 'Azure Event Hubs',
        tagline: 'Big-data streaming platform with a Kafka-compatible endpoint',
        what: 'Event Hubs ingests millions of events per second into partitioned event hubs, with consumer groups, checkpointing and Capture to ADLS/Blob. It exposes a native AMQP API and an Apache Kafka-compatible endpoint, so Kafka clients work without running Kafka. Tiers are Basic, Standard, Premium and Dedicated.',
        how: ['Producers send events (AMQP, HTTPS or Kafka protocol) with an optional partition key', 'Events are appended to a partition and retained (1 to 90 days by tier)', 'Each consumer group maintains its own position; processors checkpoint offsets to Blob storage', 'Capture writes events in Avro/Parquet to storage automatically', 'Stream Analytics, Functions, Databricks or Fabric consume the stream'],
        features: ['Throughput units (Standard), processing units (Premium), capacity units (Dedicated)', 'Kafka endpoint (Standard and above)', 'Event Hubs Capture to ADLS Gen2 / Blob', 'Schema Registry (Avro, JSON)', 'Auto-inflate for throughput units', 'Geo-replication and availability zones (Premium/Dedicated)'],
        ha: 'Zone redundancy is built in for supported regions; use Geo-replication (Premium/Dedicated) or Geo-DR alias for regional failover.',
        security: 'Use Entra ID RBAC (Data Sender/Receiver) with managed identities, disable local SAS auth, private endpoints and CMK (Premium).',
        cost: 'Standard bills per throughput unit-hour plus ingress events; Premium per processing unit-hour. Right-size partitions and TUs; enable auto-inflate with a cap.',
        interview: ['Partition count is fixed on Standard (can be increased on Premium/Dedicated) - plan for peak parallelism', 'Event Hubs for telemetry streams vs Service Bus for transactional messages', 'Kafka endpoint lets you migrate Kafka producers by changing connection config', 'One consumer per partition per consumer group for ordered processing (epoch receivers)'],
        cli: 'az eventhubs namespace create -g rg-stream -n evh-telemetry --sku Standard --capacity 2 --enable-auto-inflate --maximum-throughput-units 10\naz eventhubs eventhub create -g rg-stream --namespace-name evh-telemetry -n clicks --partition-count 16 --retention-time-in-hours 72 --cleanup-policy Delete',
        iac: 'resource "azurerm_eventhub_namespace" "telemetry" {\n  name                     = "evh-telemetry"\n  location                 = "westeurope"\n  resource_group_name      = azurerm_resource_group.stream.name\n  sku                      = "Standard"\n  capacity                 = 2\n  auto_inflate_enabled     = true\n  maximum_throughput_units = 10\n  local_authentication_enabled = false\n}\n\nresource "azurerm_eventhub" "clicks" {\n  name              = "clicks"\n  namespace_id      = azurerm_eventhub_namespace.telemetry.id\n  partition_count   = 16\n  message_retention = 3\n}'
      }
    }
  },
  {
    id: 'data-processing',
    category: 'Messaging',
    anim: 'etl',
    icon: '⚙️',
    concept: 'Stream and Batch Data Processing (ETL)',
    summary: 'Managed engines that extract data from sources, transform it (filter, join, aggregate, window) in batch or real time, and load it into warehouses, lakes or databases.',
    analogy: 'Like a factory assembly line: raw materials (events) arrive on a conveyor, stations clean and shape them, and finished products roll into the warehouse.',
    clouds: {
      aws: {
        name: 'Amazon Managed Service for Apache Flink and AWS Glue',
        tagline: 'Managed Flink for streaming and serverless Spark ETL',
        what: 'Amazon Managed Service for Apache Flink (formerly Kinesis Data Analytics) runs Flink applications for stateful stream processing over Kinesis and MSK. AWS Glue provides serverless Spark/Python ETL jobs, a crawler-populated Data Catalog (Hive-compatible metastore), Glue Studio visual jobs and data quality rules.',
        how: ['Sources (Kinesis, MSK, S3, JDBC) are registered; Glue crawlers infer schemas into the Data Catalog', 'A Flink application continuously reads streams, applying windows, joins and state with checkpoints', 'Glue Spark jobs run batch transformations on auto-provisioned DPUs', 'Job bookmarks / checkpoints track progress for incremental processing', 'Results land in S3 (Parquet/Iceberg), Redshift, OpenSearch or DynamoDB'],
        features: ['Managed Flink: Java/Python/SQL, Flink Studio notebooks, snapshots, autoscaling KPUs', 'Glue ETL jobs (Spark, Python shell, Ray), Glue Studio visual editor', 'Glue Data Catalog and crawlers, used by Athena, EMR, Redshift Spectrum', 'Glue Data Quality and sensitive data detection', 'Native Apache Iceberg/Hudi/Delta support', 'EMR (EC2, EKS, Serverless) for heavier Spark/Hadoop workloads'],
        ha: 'Managed Flink runs across AZs with checkpoints and snapshots for recovery; Glue jobs are regional and retried on failure. Store outputs in S3 for durability.',
        security: 'Least-privilege job roles, Lake Formation for fine-grained table permissions, KMS encryption of outputs and job bookmarks, VPC connections for JDBC sources.',
        cost: 'Managed Flink bills per KPU-hour; Glue bills per DPU-hour (per second, 1-minute minimum). Use Flex execution for non-urgent Glue jobs and auto scaling.',
        interview: ['Flink checkpoints and exactly-once sinks vs at-least-once delivery', 'Glue job bookmarks enable incremental loads - and can surprise you if not reset', 'Event time vs processing time and watermarks for late data', 'Glue vs EMR: serverless convenience vs control and cost at scale'],
        cli: 'aws glue start-job-run --job-name orders-daily-etl --arguments \'{"--run_date":"2026-12-07"}\'',
        iac: 'resource "aws_glue_job" "orders_etl" {\n  name              = "orders-daily-etl"\n  role_arn          = aws_iam_role.glue.arn\n  glue_version      = "5.0"\n  worker_type       = "G.1X"\n  number_of_workers = 10\n  command {\n    script_location = "s3://etl-scripts/orders_etl.py"\n    python_version  = "3"\n  }\n}'
      },
      gcp: {
        name: 'Dataflow',
        tagline: 'Serverless Apache Beam for unified batch and streaming',
        what: 'Dataflow runs Apache Beam pipelines (Java, Python, Go, YAML) as a fully managed, autoscaling service for both batch and streaming. Dataflow Prime, Streaming Engine and dynamic work rebalancing handle scaling, and Google-provided templates cover common pipelines like Pub/Sub to BigQuery. Dataproc is the managed Spark/Hadoop alternative.',
        how: ['You build a Beam pipeline (PCollections and transforms) or pick a template', 'Dataflow optimizes the graph (fusion) and launches workers', 'Streaming Engine moves state and shuffle off workers; windows and triggers handle event time', 'Horizontal autoscaling and dynamic work rebalancing adjust to backlog', 'Outputs write to BigQuery, Bigtable, GCS or Pub/Sub with exactly-once semantics'],
        features: ['Unified batch and streaming model with windows, watermarks and triggers', 'Streaming Engine, Dataflow Shuffle, Dataflow Prime (vertical autoscaling)', 'Flex and classic templates, Beam YAML', 'Exactly-once and at-least-once streaming modes', 'GPU workers for ML inference (RunInference)', 'Job monitoring UI with data freshness and stage graphs'],
        ha: 'Jobs are regional with workers spread across zones; for streaming DR, snapshot jobs and restart in another region, or run redundant pipelines.',
        security: 'Use a dedicated worker service account, private IPs only (no public worker IPs), CMEK and VPC Service Controls.',
        cost: 'Billed per vCPU, memory, storage and Streaming Engine/Shuffle usage per second. Use FlexRS for delayable batch, at-least-once mode for cheaper streaming, and right-size workers.',
        interview: ['Beam portability: same code runs on Dataflow, Flink or Spark runners', 'Update a running streaming job in place, or drain vs cancel to stop', 'Watermarks and allowed lateness determine how late data is handled', 'Hot keys limit parallelism - use combiners or key salting'],
        cli: 'gcloud dataflow flex-template run orders-stream --region=europe-west1 \\\n  --template-file-gcs-location=gs://dataflow-templates-europe-west1/latest/flex/PubSub_to_BigQuery_Flex \\\n  --parameters=inputSubscription=projects/proj/subscriptions/orders-sub,outputTableSpec=proj:analytics.orders',
        iac: 'resource "google_dataflow_flex_template_job" "orders" {\n  provider                = google-beta\n  name                    = "orders-stream"\n  region                  = "europe-west1"\n  container_spec_gcs_path = "gs://dataflow-templates-europe-west1/latest/flex/PubSub_to_BigQuery_Flex"\n  parameters = {\n    inputSubscription = google_pubsub_subscription.orders.id\n    outputTableSpec   = "proj:analytics.orders"\n  }\n}'
      },
      azure: {
        name: 'Azure Stream Analytics and Azure Data Factory',
        tagline: 'SQL-based real-time analytics and managed data integration',
        what: 'Azure Stream Analytics runs real-time queries written in a SQL-like language over Event Hubs, IoT Hub or Blob inputs, with windowing and outputs to SQL, Cosmos DB, Power BI or Fabric. Azure Data Factory orchestrates batch ETL/ELT with 90+ connectors, mapping data flows (Spark-based) and integration runtimes, and also exists as Data Factory in Microsoft Fabric.',
        how: ['Stream Analytics: a job defines inputs, a SQL query and outputs', 'Events are processed with tumbling, hopping, sliding or session windows in streaming units', 'Data Factory: pipelines chain activities (Copy, Data Flow, Notebook) triggered by schedule or events', 'Integration runtimes (Azure, self-hosted for on-prem, SSIS) move and transform data', 'Results land in ADLS, Synapse/Fabric, SQL or Cosmos DB with monitoring in Azure Monitor'],
        features: ['Stream Analytics: SQL query language, windowing, reference data joins, UDFs', 'Streaming units scaling, job diagram and no-code editor', 'Data Factory: pipelines, triggers, 90+ connectors, mapping data flows', 'Self-hosted integration runtime for on-prem sources', 'Managed VNet and private endpoints', 'Git integration and CI/CD for ADF pipelines'],
        ha: 'Stream Analytics jobs run in a region with automatic recovery and checkpointing; deploy paired jobs in two regions for DR. ADF is regional; keep pipelines in Git and redeploy to a secondary region.',
        security: 'Use managed identities for connections, Key Vault linked services for secrets, managed VNet integration runtime with private endpoints.',
        cost: 'Stream Analytics bills per streaming unit-hour; ADF bills per activity run, data movement DIU-hours and data flow vCore-hours.',
        interview: ['Stream Analytics windows: tumbling (fixed, non-overlapping), hopping (overlapping), sliding, session', 'Self-hosted IR is needed for on-prem or private network sources without line of sight', 'ADF CI/CD: develop in Git branch, publish ARM templates, deploy with parameter overrides', 'For complex streaming, Databricks Structured Streaming or Fabric Real-Time Intelligence are alternatives'],
        cli: 'az stream-analytics job start -g rg-stream -n asa-clicks --output-start-mode JobStartTime\naz datafactory pipeline create-run -g rg-data --factory-name adf-etl --name orders_daily',
        iac: 'resource "azurerm_stream_analytics_job" "clicks" {\n  name                = "asa-clicks"\n  resource_group_name = azurerm_resource_group.stream.name\n  location            = "westeurope"\n  streaming_units     = 3\n  transformation_query = <<QUERY\nSELECT page, COUNT(*) AS hits\nINTO [output]\nFROM [input] TIMESTAMP BY eventTime\nGROUP BY page, TumblingWindow(minute, 1)\nQUERY\n}'
      }
    }
  },
  {
    id: 'sec-iam',
    category: 'Security',
    anim: 'iam',
    icon: '🛡️',
    concept: 'Identity and Access Management',
    summary: 'Controls who (users, groups, workloads) can do what (actions) on which resources, under which conditions. Every API call in the cloud is authenticated and then authorized against these policies.',
    analogy: 'Like an office badge system: your badge proves who you are, and the access list decides which doors it opens and at what hours.',
    clouds: {
      aws: {
        name: 'AWS IAM',
        tagline: 'Policies, roles and federation for AWS accounts',
        what: 'IAM defines principals (users, roles, federated identities) and JSON policies (identity-based, resource-based, permission boundaries, session policies). Across an AWS Organization, SCPs and RCPs set maximum permissions. Humans should sign in via IAM Identity Center (SSO) and workloads use roles with temporary STS credentials.',
        how: ['A principal signs a request with credentials (ideally temporary STS credentials from an assumed role)', 'AWS authenticates the signature and builds the request context (principal, action, resource, conditions)', 'Policy evaluation: an explicit Deny anywhere wins', 'Organization SCPs/RCPs, permission boundaries and session policies must all allow', 'An identity-based or resource-based policy must explicitly Allow; otherwise implicit deny'],
        features: ['Roles with trust policies and STS AssumeRole (cross-account access)', 'IAM Identity Center for workforce SSO and permission sets', 'SCPs and RCPs in AWS Organizations', 'Permission boundaries for delegated administration', 'IAM Access Analyzer (external, unused access, policy validation)', 'ABAC with tags and condition keys; OIDC/SAML federation (e.g. GitHub Actions OIDC)'],
        ha: 'IAM is a global service with a highly available data plane replicated to every region; avoid dependencies on IAM control-plane changes (us-east-1) during incidents.',
        security: 'No root access keys (MFA on root), no long-lived IAM user keys, least-privilege via Access Analyzer-generated policies, SCP guardrails and OIDC federation for CI/CD.',
        cost: 'IAM, Identity Center and STS are free.',
        interview: ['Policy evaluation logic: explicit deny > SCP/RCP/boundary limits > explicit allow > implicit deny', 'Cross-account access needs both the trust policy in the target and permission to sts:AssumeRole in the source', 'Resource-based policies (S3, KMS) can grant access without an identity policy in the same account', 'Confused deputy: use ExternalId / aws:SourceArn / aws:SourceAccount conditions', 'GitHub Actions should use OIDC with a sub condition restricting repo and branch'],
        cli: 'aws iam create-role --role-name ci-deploy --assume-role-policy-document file://github-oidc-trust.json\naws iam attach-role-policy --role-name ci-deploy --policy-arn arn:aws:iam::123456789012:policy/deploy-app',
        iac: 'data "aws_iam_policy_document" "s3_read" {\n  statement {\n    actions   = ["s3:GetObject"]\n    resources = ["${aws_s3_bucket.assets.arn}/*"]\n  }\n}\n\nresource "aws_iam_role_policy" "app_s3_read" {\n  name   = "s3-read"\n  role   = aws_iam_role.app.id\n  policy = data.aws_iam_policy_document.s3_read.json\n}'
      },
      gcp: {
        name: 'Cloud IAM',
        tagline: 'Role bindings on a resource hierarchy',
        what: 'Cloud IAM grants roles (bundles of permissions) to principals (Google accounts, groups, service accounts, workforce/workload identity federation principals) on resources in the hierarchy: organization > folders > projects > resources. Allow policies inherit downward; deny policies and Principal Access Boundaries restrict, and IAM Conditions add attribute-based constraints.',
        how: ['A principal authenticates (Google identity, federated token or service account) and obtains an OAuth access token', 'The API checks deny policies attached up the hierarchy first', 'Then it evaluates the union of allow policies on the resource and all ancestors', 'IAM Conditions (time, resource name, tags) are evaluated on matching bindings', 'If a binding grants the required permission, the call succeeds'],
        features: ['Basic, predefined and custom roles', 'Service accounts, impersonation and short-lived credentials', 'Workload Identity Federation (AWS, Azure, GitHub, OIDC/SAML) and Workforce Identity Federation', 'IAM Conditions and secure tags', 'IAM deny policies, Principal Access Boundary policies', 'Policy Intelligence: recommender, Policy Analyzer, Policy Troubleshooter'],
        ha: 'Cloud IAM is a global service; policy changes typically propagate within seconds to minutes.',
        security: 'Avoid basic roles (Owner/Editor) in production, grant to groups not individuals, disable service account key creation by org policy and use impersonation or Workload Identity Federation instead.',
        cost: 'IAM is free.',
        interview: ['Policies are inherited and additive - you cannot remove an inherited allow with another allow (use deny policies)', 'Service account keys are the top credential-leak risk - prefer federation and impersonation', 'roles/iam.serviceAccountUser allows acting as a service account - effectively privilege escalation', 'Org policy constraints (what is allowed to be configured) differ from IAM (who can do what)'],
        cli: 'gcloud projects add-iam-policy-binding my-proj \\\n  --member=group:sre@example.com --role=roles/container.developer\ngcloud iam service-accounts add-iam-policy-binding deploy@my-proj.iam.gserviceaccount.com \\\n  --member=principalSet://iam.googleapis.com/projects/123/locations/global/workloadIdentityPools/github/attribute.repository/org/app \\\n  --role=roles/iam.workloadIdentityUser',
        iac: 'resource "google_project_iam_member" "sre_gke" {\n  project = "my-proj"\n  role    = "roles/container.developer"\n  member  = "group:sre@example.com"\n}'
      },
      azure: {
        name: 'Microsoft Entra ID and Azure RBAC',
        tagline: 'Cloud identity provider plus role-based access on Azure resources',
        what: 'Microsoft Entra ID (formerly Azure AD) is the identity provider for users, groups, applications (service principals) and managed identities. Azure RBAC assigns roles (Owner, Contributor, Reader, custom, data-plane roles) to principals at a scope: management group > subscription > resource group > resource. Conditional Access, PIM and deny assignments add controls.',
        how: ['The principal authenticates to Entra ID (MFA, Conditional Access evaluated) and receives an OAuth token', 'The token is presented to Azure Resource Manager or a data-plane endpoint', 'ARM checks deny assignments first', 'Then it looks for a role assignment at the scope or any parent scope granting the action (Actions/DataActions)', 'Azure Policy may still deny the request based on resource properties'],
        features: ['Built-in and custom RBAC roles, control-plane vs data-plane actions', 'Managed identities (system and user-assigned) and workload identity federation', 'Privileged Identity Management (just-in-time, approval, access reviews)', 'Conditional Access and MFA', 'Role assignment conditions (ABAC) for storage', 'Management group hierarchy for inherited assignments'],
        ha: 'Entra ID is a globally distributed service with regional redundancy; design break-glass accounts excluded from Conditional Access for emergencies.',
        security: 'Use PIM for privileged roles, managed identities instead of secrets, group-based assignments, break-glass accounts with monitoring, and federated credentials for CI/CD (no client secrets).',
        cost: 'Azure RBAC is free; Entra ID P1/P2 licences are needed for Conditional Access and PIM.',
        interview: ['Entra ID roles (directory: Global Administrator) are separate from Azure RBAC roles (resources: Owner)', 'Contributor cannot assign roles; User Access Administrator or Owner can', 'Data-plane access (e.g. read blobs) needs data roles - Owner alone does not grant DataActions', 'Managed identity vs service principal with secret: no credential to rotate or leak'],
        cli: 'az role assignment create --assignee-object-id $GROUP_ID --assignee-principal-type Group \\\n  --role "Storage Blob Data Reader" --scope /subscriptions/$SUB/resourceGroups/rg-data/providers/Microsoft.Storage/storageAccounts/stdata01',
        iac: 'resource "azurerm_role_assignment" "app_blob_reader" {\n  scope                = azurerm_storage_account.data.id\n  role_definition_name = "Storage Blob Data Reader"\n  principal_id         = azurerm_user_assigned_identity.app.principal_id\n}'
      }
    }
  },
  {
    id: 'sec-identity',
    category: 'Security',
    anim: 'identity',
    icon: '🪪',
    concept: 'Customer Identity (CIAM)',
    summary: 'Managed sign-up, sign-in and user directories for your application end users, with social logins, MFA and standard tokens (OIDC/OAuth 2.0, SAML), so you do not build authentication yourself.',
    analogy: 'Like a nightclub hiring a professional door team: they check IDs, stamp hands (tokens) and the bar staff just trust the stamp.',
    clouds: {
      aws: {
        name: 'Amazon Cognito',
        tagline: 'User pools for authentication and identity pools for AWS credentials',
        what: 'Cognito user pools are an OIDC identity provider with sign-up/sign-in, hosted Managed Login UI, MFA, social and SAML/OIDC federation, issuing ID, access and refresh JWTs. Identity pools exchange those tokens for temporary AWS credentials. Feature plans (Lite, Essentials, Plus) gate advanced features like passkeys and threat protection.',
        how: ['The user signs in via Managed Login or your UI using the Cognito SDK (SRP, passwordless or federation)', 'Cognito authenticates the user, enforcing MFA and Lambda triggers (pre-sign-up, pre-token generation)', 'It issues ID, access and refresh tokens signed with the user pool keys (JWKS)', 'Your API (API Gateway authorizer, ALB or backend) validates the JWT signature, issuer, audience and expiry', 'Optionally, an identity pool exchanges the token for scoped temporary AWS credentials'],
        features: ['User pools with Managed Login and custom domains', 'Federation with Google, Apple, Facebook, SAML and OIDC IdPs', 'MFA (TOTP, SMS, email), passkeys / WebAuthn, passwordless', 'Lambda triggers for custom auth flows and token customization', 'Threat protection (adaptive auth, compromised credentials) in Plus plan', 'Machine-to-machine client credentials grant'],
        ha: 'Cognito is a regional multi-AZ service; user pools cannot be replicated across regions natively, so multi-region DR requires custom export/sync or federation to an external IdP.',
        security: 'Use PKCE with the authorization code flow, short access token lifetimes, enable MFA and threat protection, and always validate tokens server-side.',
        cost: 'Priced per monthly active user by feature plan, with a free tier on Lite/Essentials; M2M bills per token request.',
        interview: ['ID token vs access token: identity claims for the client vs authorization for APIs', 'User pools are regional - lack of native multi-region replication is a DR consideration', 'User pool attributes like required attributes cannot be changed after creation', 'Identity pools map authenticated users to IAM roles (role-based or rule-based)'],
        cli: 'aws cognito-idp create-user-pool --pool-name customers --mfa-configuration OPTIONAL \\\n  --auto-verified-attributes email --user-pool-tier ESSENTIALS',
        iac: 'resource "aws_cognito_user_pool" "customers" {\n  name                     = "customers"\n  mfa_configuration        = "OPTIONAL"\n  auto_verified_attributes = ["email"]\n  software_token_mfa_configuration { enabled = true }\n  password_policy {\n    minimum_length    = 12\n    require_symbols   = true\n  }\n}'
      },
      gcp: {
        name: 'Identity Platform',
        tagline: 'Customer identity and access management built on Firebase Auth',
        what: 'Identity Platform adds enterprise features to Firebase Authentication: email/password, phone, social providers, SAML and OIDC federation, MFA, blocking functions and multi-tenancy. It issues Firebase ID tokens (JWT) that your backend verifies with the Admin SDK.',
        how: ['The client uses the Firebase/Identity Platform SDK to sign in the user', 'Identity Platform authenticates against the configured provider (password, Google, SAML IdP...)', 'Blocking functions can run before account creation or sign-in to enforce rules', 'An ID token (1 hour) and refresh token are returned to the client', 'Your backend verifies the ID token signature and claims via the Admin SDK'],
        features: ['Providers: email/password, phone, Google, Apple, Microsoft, GitHub, SAML, OIDC', 'Multi-factor auth (SMS, TOTP)', 'Multi-tenancy (separate user pools per tenant)', 'Blocking functions (beforeCreate, beforeSignIn)', 'Custom claims for authorization', 'Integration with IAP for external identities'],
        ha: 'Identity Platform is a global, Google-managed service with SLA; no regional failover design is needed by you.',
        security: 'Restrict authorized domains, enable MFA, enforce email verification, use App Check against abuse, and verify tokens server-side including revocation checks for sensitive operations.',
        cost: 'Free up to 50,000 monthly active users for most providers (lower for SAML/OIDC), then per-MAU tiers; SMS billed separately.',
        interview: ['Identity Platform vs Firebase Auth: same core, plus SAML/OIDC, multi-tenancy, SLA and blocking functions', 'Custom claims are limited in size (1000 bytes) and propagate on token refresh', 'IAP can use Identity Platform for external users of internal apps', 'Validate aud = project ID and iss in ID tokens'],
        cli: 'gcloud identity-platform config update --enable-email-signin\ngcloud identity-platform tenants create --display-name=customer-a',
        iac: 'resource "google_identity_platform_config" "default" {\n  project = "my-proj"\n  sign_in {\n    email {\n      enabled           = true\n      password_required = true\n    }\n  }\n  mfa { state = "ENABLED" }\n  authorized_domains = ["app.example.com"]\n}'
      },
      azure: {
        name: 'Microsoft Entra External ID',
        tagline: 'CIAM for customer-facing apps (successor to Azure AD B2C)',
        what: 'Entra External ID provides customer identity in an external tenant: self-service sign-up, branded sign-in, social and custom OIDC/SAML providers, MFA and user flows, issuing OIDC tokens. It is the successor to Azure AD B2C, which is no longer sold to new customers. B2B collaboration (guest access) also falls under External ID.',
        how: ['The app redirects users to the External ID tenant sign-in page using MSAL', 'A user flow handles sign-up/sign-in, attribute collection and MFA', 'Social or federated IdPs (Google, Facebook, Apple, OIDC) authenticate when chosen', 'Custom authentication extensions can call your APIs during token issuance', 'The app receives ID and access tokens and validates them against the tenant metadata'],
        features: ['External tenants for CIAM, workforce tenant for B2B', 'User flows for sign-up/sign-in with branding', 'Social, email OTP and custom OIDC/SAML federation', 'MFA and Conditional Access', 'Custom authentication extensions', 'Native authentication APIs for mobile'],
        ha: 'Globally distributed Microsoft-managed service; plan for token caching and graceful re-authentication on outages.',
        security: 'Use authorization code flow with PKCE, enable MFA and Conditional Access, protect custom extension APIs, and validate tokens (issuer, audience, signature).',
        cost: 'Monthly active user-based pricing with the first 50,000 MAU free; add-ons (e.g. SMS MFA) billed separately.',
        interview: ['Azure AD B2C is end-of-sale for new customers - External ID is the go-forward CIAM', 'External tenants are separate from your workforce tenant - keep customer and employee identities apart', 'B2B collaboration (guests) vs CIAM (customers) are different scenarios', 'MSAL handles token caching and refresh for you'],
        cli: 'az rest --method post --url https://graph.microsoft.com/v1.0/identity/authenticationEventsFlows --body @signup-flow.json',
        iac: 'resource "azuread_application" "shop" {\n  display_name     = "shop-web"\n  sign_in_audience = "AzureADMyOrg"\n  web {\n    redirect_uris = ["https://shop.example.com/auth/callback"]\n  }\n}'
      }
    }
  },
  {
    id: 'sec-secrets',
    category: 'Security',
    anim: 'secrets',
    icon: '🔐',
    concept: 'Secrets Management',
    summary: 'A central, encrypted, access-controlled, audited store for passwords, API keys, tokens and certificates, with versioning and automatic rotation, so secrets never live in code or images.',
    analogy: 'Like a hotel safe-deposit desk: only authorised guests can open their box, every opening is logged, and the lock combination can be changed regularly.',
    clouds: {
      aws: {
        name: 'AWS Secrets Manager and SSM Parameter Store',
        tagline: 'Rotating secrets store and hierarchical config/parameter store',
        what: 'Secrets Manager stores secrets encrypted with KMS, supports native rotation for RDS/Aurora/Redshift/DocumentDB via Lambda, cross-region replication and resource policies. SSM Parameter Store holds configuration and SecureString parameters in a hierarchy (/app/prod/db_url), cheaper but without built-in rotation.',
        how: ['A secret is created and encrypted with a KMS key (AWS managed or customer managed)', 'The application role calls GetSecretValue (or uses the caching client / Lambda extension / CSI driver)', 'IAM and the secret resource policy authorize the call; KMS decrypt permission is also required', 'CloudTrail logs the access', 'Rotation Lambda creates a new version (AWSPENDING -> AWSCURRENT) on schedule'],
        features: ['Managed rotation for RDS, Aurora, Redshift, DocumentDB; custom rotation Lambdas', 'Multi-region secret replication', 'Versioning with staging labels', 'Parameter Store standard (free) and advanced tiers, hierarchies and policies', 'Integration with ECS/EKS (Secrets Store CSI), Lambda extension, CloudFormation dynamic references', 'RDS manage-master-user-password integration'],
        ha: 'Both are regional multi-AZ services; replicate secrets to DR regions (Secrets Manager replica secrets).',
        security: 'Use customer-managed KMS keys for cross-account access, least-privilege on specific secret ARNs, enable rotation and alert on access anomalies via CloudTrail.',
        cost: 'Secrets Manager: per secret per month plus per 10,000 API calls. Parameter Store standard parameters are free; cache values client-side to cut calls.',
        interview: ['Secrets Manager vs Parameter Store: rotation, replication and cross-account vs cost', 'Rotation must handle the two-user (alternating) strategy to avoid downtime', 'Kubernetes: External Secrets Operator or Secrets Store CSI driver instead of baking secrets into manifests', 'Accessing a secret needs both secretsmanager:GetSecretValue and kms:Decrypt on a CMK'],
        cli: 'aws secretsmanager create-secret --name prod/orders/db --secret-string \'{"username":"app","password":"S3cr3t!"}\'\naws secretsmanager get-secret-value --secret-id prod/orders/db --query SecretString --output text',
        iac: 'resource "aws_secretsmanager_secret" "db" {\n  name       = "prod/orders/db"\n  kms_key_id = aws_kms_key.secrets.arn\n  replica { region = "eu-central-1" }\n}\n\nresource "aws_secretsmanager_secret_rotation" "db" {\n  secret_id           = aws_secretsmanager_secret.db.id\n  rotation_lambda_arn = aws_lambda_function.rotate.arn\n  rotation_rules { automatically_after_days = 30 }\n}'
      },
      gcp: {
        name: 'Secret Manager',
        tagline: 'Versioned secrets with IAM and audit logging',
        what: 'Secret Manager stores secrets as versioned payloads with global or user-managed replication (or regional secrets), IAM per secret, CMEK and audit logging. Rotation is triggered via Pub/Sub notifications on a schedule, with your function performing the actual rotation.',
        how: ['A secret is created with a replication policy; payloads are added as versions', 'A workload service account with roles/secretmanager.secretAccessor calls AccessSecretVersion', 'IAM authorizes and Cloud Audit Logs record the data access', 'Cloud Run and GKE can mount secrets as env vars or volumes', 'A rotation schedule publishes to Pub/Sub; a function creates a new version and disables old ones'],
        features: ['Automatic or user-managed replication; regional secrets', 'Versioning with enable/disable/destroy and aliases', 'Rotation schedules with Pub/Sub notifications', 'CMEK support', 'Secret Manager add-on for GKE (CSI driver)', 'Expiration (TTL) and annotations'],
        ha: 'Automatic replication stores secrets in multiple regions; use user-managed replication to pin locations for data residency.',
        security: 'Grant secretAccessor on individual secrets (not projects) to specific service accounts, use CMEK and VPC Service Controls, and reference versions explicitly in production.',
        cost: 'Per active secret version per month and per 10,000 access operations; rotation notifications billed separately.',
        interview: ['Referencing latest vs a pinned version: convenience vs controlled rollout', 'Rotation is notification-driven - Secret Manager does not rotate DB passwords itself', 'Cloud Run reads env-var secrets at startup; volume mounts fetch latest on read', 'Secret-level IAM limits blast radius compared to project-level roles'],
        cli: 'printf "S3cr3t!" | gcloud secrets create orders-db-password --data-file=- --replication-policy=automatic\ngcloud secrets versions access latest --secret=orders-db-password',
        iac: 'resource "google_secret_manager_secret" "db_password" {\n  secret_id = "orders-db-password"\n  replication {\n    auto {}\n  }\n}\n\nresource "google_secret_manager_secret_iam_member" "api" {\n  secret_id = google_secret_manager_secret.db_password.id\n  role      = "roles/secretmanager.secretAccessor"\n  member    = "serviceAccount:${google_service_account.api.email}"\n}'
      },
      azure: {
        name: 'Azure Key Vault (secrets)',
        tagline: 'Secrets, keys and certificates in a managed vault',
        what: 'Key Vault stores secrets (strings up to 25 KB), keys and certificates. Access is controlled via Azure RBAC (recommended) or legacy access policies. Apps use managed identities to read secrets; App Service, Functions and Container Apps support Key Vault references, and AKS uses the Secrets Store CSI driver.',
        how: ['A secret is set in the vault and versioned automatically', 'The app obtains a token with its managed identity from Entra ID', 'Key Vault checks RBAC (Key Vault Secrets User) and network rules (private endpoint/firewall)', 'The secret value is returned and the access is logged to diagnostic logs', 'Event Grid near-expiry events or rotation policies trigger rotation'],
        features: ['Secrets, keys and certificates in one vault', 'Azure RBAC data-plane roles (Key Vault Secrets User/Officer)', 'Soft delete (mandatory) and purge protection', 'Key Vault references in App Service, Functions, Container Apps', 'Event Grid events (SecretNearExpiry) for rotation', 'Private endpoints and firewall'],
        ha: 'Key Vault replicates within the region (and to the paired region where available) with automatic read-only failover; deploy separate vaults per region for independent DR.',
        security: 'Use RBAC authorization, managed identities, purge protection, private endpoints with public access disabled, and separate vaults per app/environment.',
        cost: 'Per 10,000 operations (Standard tier); Premium adds HSM-backed keys. Cache secrets in the app to reduce calls and throttling.',
        interview: ['Access policies vs Azure RBAC: RBAC is recommended and supports PIM and fine-grained scope', 'Soft delete means a deleted vault name stays reserved until purged', 'Key Vault throttling limits apply - cache secrets', 'One vault per application per environment limits blast radius'],
        cli: 'az keyvault secret set --vault-name kv-orders-prod --name db-password --value "S3cr3t!"\naz keyvault secret show --vault-name kv-orders-prod --name db-password --query value -o tsv',
        iac: 'resource "azurerm_key_vault" "orders" {\n  name                       = "kv-orders-prod"\n  location                   = "westeurope"\n  resource_group_name        = azurerm_resource_group.app.name\n  tenant_id                  = data.azurerm_client_config.current.tenant_id\n  sku_name                   = "standard"\n  rbac_authorization_enabled = true\n  purge_protection_enabled   = true\n  public_network_access_enabled = false\n}'
      }
    }
  },
  {
    id: 'sec-kms',
    category: 'Security',
    anim: 'kms',
    icon: '🗝️',
    concept: 'Key Management (Encryption Keys)',
    summary: 'A managed service that creates, stores and controls cryptographic keys inside HSMs, used by cloud services and apps for encryption at rest (envelope encryption) and signing, with rotation and audit.',
    analogy: 'Like a bank that keeps the master key in its vault: you never take the master key home - you bring your box and the bank locks or unlocks it for you.',
    clouds: {
      aws: {
        name: 'AWS KMS',
        tagline: 'Managed keys in FIPS 140-3 validated HSMs',
        what: 'KMS manages symmetric and asymmetric keys (and HMAC keys) that never leave its HSMs unencrypted. AWS services use envelope encryption: KMS generates data keys encrypted under your KMS key. Key policies are the primary access control; CloudHSM and external key stores (XKS) cover stricter requirements.',
        how: ['A service (e.g. S3, EBS) calls GenerateDataKey on your KMS key', 'KMS returns a plaintext data key and the same key encrypted under the KMS key', 'The service encrypts data with the plaintext key, stores the encrypted data key alongside, and discards the plaintext', 'To read, the service calls Decrypt with the encrypted data key; key policy, grants and IAM are evaluated', 'Every use is logged in CloudTrail'],
        features: ['AWS owned, AWS managed and customer managed keys', 'Key policies, grants and encryption context', 'Automatic rotation (configurable 90 days - 7 years) and on-demand rotation', 'Multi-Region keys', 'Asymmetric keys for signing, HMAC keys', 'Imported key material, CloudHSM custom key store, external key store'],
        ha: 'KMS is regional and highly available; use multi-Region keys when ciphertext must be decrypted in another region (e.g. DR, global tables).',
        security: 'Separate key administrators from key users in key policies, use encryption context conditions, never allow kms:* to broad principals, and monitor with CloudTrail.',
        cost: '$1 per customer managed key per month (plus rotations) and per 10,000 requests. Use S3 Bucket Keys and data key caching to reduce request volume.',
        interview: ['Envelope encryption: data keys encrypt data; the KMS key encrypts the data keys', 'Key policy is mandatory - without the account root statement, IAM policies cannot grant access', 'Deleting a key has a 7-30 day waiting period; disable first and alarm on use', 'Cross-account use requires both key policy and IAM permissions in the caller account', 'Rotation keeps the same key ID and old material for decrypting existing data'],
        cli: 'aws kms create-key --description "orders data key" --key-usage ENCRYPT_DECRYPT\naws kms enable-key-rotation --key-id 1234abcd-12ab-34cd-56ef-1234567890ab --rotation-period-in-days 365',
        iac: 'resource "aws_kms_key" "data" {\n  description             = "orders data key"\n  enable_key_rotation     = true\n  rotation_period_in_days = 365\n  deletion_window_in_days = 30\n}\n\nresource "aws_kms_alias" "data" {\n  name          = "alias/orders-data"\n  target_key_id = aws_kms_key.data.key_id\n}'
      },
      gcp: {
        name: 'Cloud KMS',
        tagline: 'Software, HSM and external keys with CMEK integration',
        what: 'Cloud KMS manages keys organized in key rings in a location, with protection levels software, HSM (Cloud HSM) or external (Cloud EKM). Services integrate via CMEK so your key wraps their data encryption keys. Autokey can provision CMEK keys automatically per resource.',
        how: ['You create a key ring in a location and a key with purpose and protection level', 'You grant the service agent (e.g. Cloud Storage service account) roles/cloudkms.cryptoKeyEncrypterDecrypter', 'The service generates a DEK, wraps it with your KMS key, and stores the wrapped DEK', 'On read, the service asks KMS to unwrap the DEK; IAM and key state are checked', 'Usage is recorded in Cloud Audit Logs; disabling the key makes data inaccessible'],
        features: ['Protection levels: SOFTWARE, HSM, EXTERNAL (EKM), EXTERNAL_VPC', 'Symmetric, asymmetric (sign/decrypt) and MAC keys', 'Automatic rotation schedules', 'Cloud KMS Autokey for CMEK provisioning', 'Key Access Justifications with EKM', 'Regional, multi-regional and global locations'],
        ha: 'Choose multi-region or global locations for keys protecting multi-region data; key availability affects every CMEK-protected resource.',
        security: 'Put keys in a dedicated security project, separate key admin and key user roles, enforce CMEK via org policies, and alert on key disable/destroy events.',
        cost: 'Per active key version per month (higher for HSM) and per 10,000 operations.',
        interview: ['Key rings and keys cannot be deleted - only key versions destroyed (with scheduled destruction delay)', 'CMEK grants go to the service agent, not your workload service account', 'Disabling a key is a crypto-shredding / kill switch for all data it protects', 'EKM keeps key material outside Google entirely'],
        cli: 'gcloud kms keyrings create app-ring --location=europe-west1\ngcloud kms keys create orders-data --keyring=app-ring --location=europe-west1 \\\n  --purpose=encryption --protection-level=hsm --rotation-period=90d --next-rotation-time=2027-01-01T00:00:00Z',
        iac: 'resource "google_kms_key_ring" "app" {\n  name     = "app-ring"\n  location = "europe-west1"\n}\n\nresource "google_kms_crypto_key" "orders" {\n  name            = "orders-data"\n  key_ring        = google_kms_key_ring.app.id\n  rotation_period = "7776000s"\n  version_template {\n    algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"\n    protection_level = "HSM"\n  }\n}'
      },
      azure: {
        name: 'Azure Key Vault (keys) and Managed HSM',
        tagline: 'Customer-managed keys in vaults or dedicated FIPS 140-3 Level 3 HSM pools',
        what: 'Key Vault keys (software-protected in Standard, HSM-protected in Premium) provide customer-managed keys for Storage, SQL TDE, disks, Cosmos DB and more. Azure Key Vault Managed HSM is a single-tenant, FIPS 140-3 Level 3 HSM pool with local RBAC and security domain, for stricter compliance.',
        how: ['You create an RSA or EC key in a vault or Managed HSM', 'The Azure service gets a managed identity with wrap/unwrap permission on the key', 'The service encrypts data with its own DEK and wraps that DEK with your key', 'On access, the service unwraps the DEK via Key Vault; RBAC, network rules and key state are checked', 'Rotation policies create new key versions; services with auto-key-rotation pick them up'],
        features: ['Software and HSM-protected keys (Premium)', 'Managed HSM: single tenant, security domain, local RBAC', 'Key rotation policies and auto-rotation', 'Bring your own key (BYOK) import', 'Disk encryption sets, TDE with CMK, storage CMK', 'Soft delete and purge protection (required for CMK)'],
        ha: 'Key Vault replicates within region and to the paired region; Managed HSM supports multi-region replication. A lost or purged key makes all dependent data unrecoverable.',
        security: 'Enable purge protection, restrict key permissions to the consuming service identities, separate key management from data access, and monitor key operations.',
        cost: 'Key Vault Premium bills per HSM key per month plus operations; Managed HSM bills per HSM pool hour (significantly higher).',
        interview: ['CMK scenarios require soft delete and purge protection on the vault', 'Key Vault Premium HSM keys are multi-tenant HSMs; Managed HSM is single-tenant with customer-controlled security domain', 'Revoking access to the key makes the dependent storage account or DB inaccessible - plan for it', 'Use user-assigned identities for CMK to avoid chicken-and-egg at creation'],
        cli: 'az keyvault key create --vault-name kv-keys-prod --name orders-cmk --kty RSA-HSM --size 3072\naz keyvault key rotation-policy update --vault-name kv-keys-prod --name orders-cmk --value @rotation-policy.json',
        iac: 'resource "azurerm_key_vault_key" "orders_cmk" {\n  name         = "orders-cmk"\n  key_vault_id = azurerm_key_vault.keys.id\n  key_type     = "RSA-HSM"\n  key_size     = 3072\n  key_opts     = ["wrapKey", "unwrapKey"]\n  rotation_policy {\n    automatic { time_before_expiry = "P30D" }\n    expire_after = "P365D"\n  }\n}'
      }
    }
  },
  {
    id: 'sec-waf',
    category: 'Security',
    anim: 'waf',
    icon: '🧱',
    concept: 'Web Application Firewall and DDoS Protection',
    summary: 'Inspects HTTP(S) requests at the edge or load balancer and blocks attacks (SQL injection, XSS, bots, abusive rates) while DDoS protection absorbs volumetric network floods.',
    analogy: 'Like a security checkpoint at a stadium: guards scan every bag for dangerous items and turn away crowds trying to storm the gates.',
    clouds: {
      aws: {
        name: 'AWS WAF and AWS Shield',
        tagline: 'Layer 7 rules plus managed DDoS protection',
        what: 'AWS WAF attaches web ACLs to CloudFront, ALB, API Gateway, AppSync, Cognito, App Runner and Verified Access. Rules include managed rule groups (Core rule set, Known bad inputs, SQLi, Bot Control, Account Takeover Prevention), rate-based rules and custom matches. Shield Standard is free L3/L4 protection; Shield Advanced adds DDoS response team, cost protection and L7 automatic mitigation.',
        how: ['A request reaches CloudFront/ALB/API Gateway with an associated web ACL', 'Shield absorbs volumetric L3/L4 attacks at the AWS edge', 'WAF evaluates rules in priority order: allow, block, count, CAPTCHA or challenge', 'Rate-based rules track requests per key (IP, header, etc.) over a window', 'Logs go to CloudWatch Logs, S3 or Firehose; metrics per rule in CloudWatch'],
        features: ['AWS Managed Rules and Marketplace rule groups', 'Rate-based rules with custom aggregation keys', 'Bot Control, Fraud Control (ATP, ACFP), CAPTCHA and challenge actions', 'Labels for multi-stage rule logic', 'Firewall Manager for organization-wide policies', 'Shield Advanced: SRT, cost protection, health-based detection'],
        ha: 'WAF and Shield are managed, scale automatically and are as available as the protected resource (global for CloudFront).',
        security: 'Start new rules in count mode, use managed rule groups plus rate limiting, protect origins so traffic cannot bypass CloudFront, and centralize logs.',
        cost: 'WAF bills per web ACL, per rule and per million requests (Bot Control/ATP extra). Shield Advanced is a monthly subscription per organization plus data transfer.',
        interview: ['Deploy rules in COUNT first to avoid false-positive outages', 'WAF on CloudFront protects at the edge; WAF on ALB only protects regionally and costs per region', 'Shield Advanced cost protection covers scaling charges during DDoS', 'Rate-based rules are the first line against credential stuffing and scraping'],
        cli: 'aws wafv2 associate-web-acl --web-acl-arn arn:aws:wafv2:eu-west-1:123456789012:regional/webacl/web/abc \\\n  --resource-arn arn:aws:elasticloadbalancing:eu-west-1:123456789012:loadbalancer/app/web-alb/xyz',
        iac: 'resource "aws_wafv2_web_acl" "web" {\n  name  = "web"\n  scope = "REGIONAL"\n  default_action {\n    allow {}\n  }\n  rule {\n    name     = "common"\n    priority = 1\n    override_action {\n      none {}\n    }\n    statement {\n      managed_rule_group_statement {\n        name        = "AWSManagedRulesCommonRuleSet"\n        vendor_name = "AWS"\n      }\n    }\n    visibility_config {\n      cloudwatch_metrics_enabled = true\n      metric_name                = "common"\n      sampled_requests_enabled   = true\n    }\n  }\n  visibility_config {\n    cloudwatch_metrics_enabled = true\n    metric_name                = "web"\n    sampled_requests_enabled   = true\n  }\n}'
      },
      gcp: {
        name: 'Google Cloud Armor',
        tagline: 'WAF and DDoS defense at Google edge',
        what: 'Cloud Armor attaches security policies to backend services of external Application Load Balancers (and network edge policies for passthrough NLBs/VMs). It provides preconfigured WAF rules (OWASP ModSecurity CRS), rate limiting, geo and IP rules, bot management with reCAPTCHA, and Adaptive Protection using ML to detect L7 DDoS.',
        how: ['Traffic hits the Google edge via the external load balancer anycast IP', 'Volumetric L3/L4 attacks are absorbed by Google infrastructure', 'Cloud Armor evaluates the security policy rules by priority (CEL-based custom expressions)', 'Matching requests are allowed, denied (403/404/502), throttled, rate-banned or redirected to reCAPTCHA', 'Logs land in Cloud Logging; Adaptive Protection alerts suggest rules'],
        features: ['Preconfigured WAF rules (SQLi, XSS, LFI, RCE...) with sensitivity levels', 'Rate limiting and rate-based ban', 'Custom rules language (CEL) with geo, IP, headers', 'Adaptive Protection (ML-based L7 DDoS detection)', 'Bot management with reCAPTCHA Enterprise', 'Cloud Armor Enterprise: DDoS response support, threat intelligence, named IP lists'],
        ha: 'Enforced at the global edge, scales automatically with the load balancer.',
        security: 'Use preview mode for new rules, combine WAF with rate limiting, restrict backends so they only accept traffic from the load balancer, and enable verbose logging when tuning.',
        cost: 'Standard: per policy, per rule and per million requests. Enterprise: subscription (paygo or annual) including Adaptive Protection and DDoS response.',
        interview: ['Preview mode = count mode: tune false positives before enforcing', 'Cloud Armor requires a Google load balancer (or network edge policies) - no protection for direct VM IPs otherwise', 'Sensitivity levels on CRS rules trade protection for false positives', 'Edge security policies apply to Cloud CDN cached content'],
        cli: 'gcloud compute security-policies create web-policy\ngcloud compute security-policies rules create 1000 --security-policy=web-policy \\\n  --expression="evaluatePreconfiguredWaf(\'sqli-v33-stable\', {\'sensitivity\': 1})" --action=deny-403\ngcloud compute backend-services update web-bes --security-policy=web-policy --global',
        iac: 'resource "google_compute_security_policy" "web" {\n  name = "web-policy"\n  rule {\n    action   = "deny(403)"\n    priority = 1000\n    match {\n      expr { expression = "evaluatePreconfiguredWaf(\'sqli-v33-stable\', {\'sensitivity\': 1})" }\n    }\n  }\n  rule {\n    action   = "allow"\n    priority = 2147483647\n    match {\n      versioned_expr = "SRC_IPS_V1"\n      config { src_ip_ranges = ["*"] }\n    }\n  }\n}'
      },
      azure: {
        name: 'Azure WAF and Azure DDoS Protection',
        tagline: 'WAF on Front Door / Application Gateway plus network DDoS protection',
        what: 'Azure Web Application Firewall runs on Azure Front Door (global edge), Application Gateway (regional) and Application Gateway for Containers, with Microsoft-managed Default Rule Set (OWASP-based), bot protection, rate limiting and custom rules. Azure DDoS Protection (Network or IP Protection SKU) adds adaptive L3/L4 mitigation, telemetry, rapid response and cost protection for public IPs in VNets.',
        how: ['Traffic arrives at Front Door edge or the Application Gateway frontend', 'DDoS infrastructure protection (always on) absorbs volumetric attacks; DDoS Protection plans tune per public IP', 'The WAF policy evaluates custom rules first, then managed rule sets', 'In prevention mode, matching requests are blocked, logged, or challenged (JS/CAPTCHA on Front Door)', 'Logs and metrics flow to Log Analytics and Microsoft Sentinel'],
        features: ['Default Rule Set (DRS 2.x), bot manager rule set', 'Custom rules: geo-filter, IP restriction, rate limiting', 'Detection vs prevention modes, exclusions per rule', 'JavaScript challenge and CAPTCHA (Front Door)', 'DDoS Network Protection (per VNet plan) and DDoS IP Protection (per IP)', 'DDoS Rapid Response and cost protection'],
        ha: 'Front Door WAF is global; Application Gateway WAF follows the gateway zone redundancy. DDoS Protection is always-on at the Azure edge.',
        security: 'Run detection mode first, then switch to prevention; enforce WAF via Azure Policy, lock origins to Front Door, and send logs to Sentinel.',
        cost: 'WAF on Front Door bills per policy, rule and requests (managed rules included in Premium); Application Gateway WAF_v2 is a higher SKU price. DDoS Network Protection is a monthly plan covering up to 100 public IPs.',
        interview: ['Detection mode logs only - forgetting to switch to prevention is a common audit finding', 'Front Door WAF vs App Gateway WAF: global edge vs regional/VNet-internal traffic', 'DDoS Network Protection covers all public IPs in linked VNets; IP Protection is per IP for smaller footprints', 'Use exclusions narrowly instead of disabling whole rule groups'],
        cli: 'az network front-door waf-policy create -g rg-edge -n wafweb --sku Premium_AzureFrontDoor --mode Prevention\naz network front-door waf-policy managed-rules add -g rg-edge --policy-name wafweb \\\n  --type Microsoft_DefaultRuleSet --version 2.1 --action Block',
        iac: 'resource "azurerm_cdn_frontdoor_firewall_policy" "web" {\n  name                = "wafweb"\n  resource_group_name = azurerm_resource_group.edge.name\n  sku_name            = "Premium_AzureFrontDoor"\n  mode                = "Prevention"\n  managed_rule {\n    type    = "Microsoft_DefaultRuleSet"\n    version = "2.1"\n    action  = "Block"\n  }\n}'
      }
    }
  },
  {
    id: 'sec-bastion',
    category: 'Security',
    anim: 'bastion',
    icon: '🏰',
    concept: 'Secure Admin Access (Bastion / Zero Trust)',
    summary: 'Provides audited, identity-based shell/RDP access to private instances without exposing SSH/RDP ports to the internet or managing jump-box keys.',
    analogy: 'Like a guarded reception desk that escorts verified visitors to a specific room and logs their visit, instead of handing out building keys.',
    clouds: {
      aws: {
        name: 'AWS Systems Manager Session Manager',
        tagline: 'Keyless, port-less shell access via the SSM agent',
        what: 'Session Manager gives interactive shell, port forwarding and SSH tunnelling to EC2 instances, on-prem servers and ECS tasks (ECS Exec) through the SSM agent, which opens an outbound connection to the SSM service. No inbound ports, bastion hosts or SSH keys are required; access is controlled with IAM and fully logged.',
        how: ['The SSM agent on the instance registers with Systems Manager using its instance profile (outbound HTTPS)', 'An engineer runs aws ssm start-session (or uses the console)', 'IAM authorizes ssm:StartSession for the target, optionally constrained by tags', 'Systems Manager brokers an encrypted WebSocket channel between client and agent', 'Session activity is streamed to CloudWatch Logs or S3 and the event recorded in CloudTrail'],
        features: ['Interactive sessions, port forwarding (including to remote hosts like RDS)', 'No inbound security group rules, no public IPs', 'IAM- and tag-based access control, Run As support', 'Session logging to S3/CloudWatch with KMS encryption', 'Works in private subnets via VPC endpoints (ssm, ssmmessages, ec2messages)', 'ECS Exec and EC2 Instance Connect Endpoint as complementary options'],
        ha: 'Managed regional service; ensure VPC endpoints exist in each AZ or NAT egress is available.',
        security: 'Restrict StartSession by tags and require MFA, encrypt and log sessions, remove port 22 from security groups and remove SSH keys from AMIs.',
        cost: 'Session Manager for EC2 is free (advanced instances tier for on-prem servers is charged); you pay for VPC endpoints and logging.',
        interview: ['Session Manager eliminates bastions and SSH key management - expected senior answer', 'Private subnets without NAT need ssm, ssmmessages and ec2messages interface endpoints', 'Port forwarding to remote hosts reaches RDS without exposing it', 'EC2 Instance Connect Endpoint is an alternative for native SSH without public IPs'],
        cli: 'aws ssm start-session --target i-0123456789abcdef0\naws ssm start-session --target i-0123 --document-name AWS-StartPortForwardingSessionToRemoteHost \\\n  --parameters host=orders.cluster-abc.eu-west-1.rds.amazonaws.com,portNumber=5432,localPortNumber=5432',
        iac: 'resource "aws_iam_role_policy_attachment" "ssm_core" {\n  role       = aws_iam_role.ec2.name\n  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"\n}\n\nresource "aws_vpc_endpoint" "ssmmessages" {\n  vpc_id              = module.vpc.vpc_id\n  service_name        = "com.amazonaws.eu-west-1.ssmmessages"\n  vpc_endpoint_type   = "Interface"\n  subnet_ids          = module.vpc.private_subnets\n  private_dns_enabled = true\n}'
      },
      gcp: {
        name: 'Identity-Aware Proxy (IAP)',
        tagline: 'Zero-trust access to VMs and web apps based on identity and context',
        what: 'IAP TCP forwarding tunnels SSH, RDP or any TCP port to VMs without external IPs, authorizing each connection by IAM (roles/iap.tunnelResourceAccessor) and optionally context-aware access levels. IAP for web apps protects HTTPS apps behind load balancers, App Engine and Cloud Run with Google identity.',
        how: ['The engineer runs gcloud compute ssh --tunnel-through-iap', 'gcloud opens a WebSocket to the IAP service authenticated with the user identity', 'IAP checks IAM permission and access levels (device, IP, location)', 'IAP connects to the VM from the 35.235.240.0/20 range on the target port', 'Access is logged in Cloud Audit Logs; OS Login maps the IAM identity to a Linux user'],
        features: ['TCP forwarding for SSH, RDP and arbitrary ports', 'No external IPs or bastion VMs required', 'Context-aware access with Access Context Manager', 'OS Login with 2FA and IAM-managed POSIX accounts', 'IAP for web apps (HTTPS), with signed headers to backends', 'Audit logging for every tunnel'],
        ha: 'IAP is a global managed service; no infrastructure to make redundant.',
        security: 'Allow ingress only from 35.235.240.0/20 on admin ports, grant tunnelResourceAccessor narrowly, enforce OS Login (with 2FA) via org policy, and add access levels for device posture.',
        cost: 'IAP TCP forwarding and IAP for web apps are free (Chrome Enterprise Premium adds advanced context-aware features).',
        interview: ['Firewall must allow 35.235.240.0/20 or IAP tunnels fail', 'IAP + OS Login removes SSH key sprawl in project metadata', 'IAP for web apps: backends must verify the signed JWT header to prevent bypass', 'Combine with no-external-IP org policy for a zero-trust posture'],
        cli: 'gcloud compute ssh web-1 --zone=europe-west1-b --tunnel-through-iap\ngcloud compute start-iap-tunnel db-1 5432 --local-host-port=localhost:5432 --zone=europe-west1-b',
        iac: 'resource "google_compute_firewall" "allow_iap_ssh" {\n  name          = "allow-iap-ssh"\n  network       = google_compute_network.vpc.name\n  direction     = "INGRESS"\n  source_ranges = ["35.235.240.0/20"]\n  allow {\n    protocol = "tcp"\n    ports    = ["22"]\n  }\n}\n\nresource "google_iap_tunnel_instance_iam_member" "sre" {\n  instance = google_compute_instance.web.name\n  zone     = "europe-west1-b"\n  role     = "roles/iap.tunnelResourceAccessor"\n  member   = "group:sre@example.com"\n}'
      },
      azure: {
        name: 'Azure Bastion',
        tagline: 'Managed RDP/SSH over TLS from the portal or native client',
        what: 'Azure Bastion is a managed PaaS jump service deployed into the AzureBastionSubnet of a VNet, providing RDP and SSH to VMs over TLS (port 443) from the Azure portal or native clients, without public IPs on VMs. SKUs: Developer (free, shared), Basic, Standard (native client, scaling, peered VNets) and Premium (session recording, private-only).',
        how: ['The engineer signs into the portal or runs az network bastion ssh with Entra ID', 'Azure RBAC checks Reader on the VM, NIC and Bastion resource', 'The client connects over HTTPS 443 to the Bastion host in AzureBastionSubnet', 'Bastion opens RDP/SSH to the VM private IP inside the VNet (or peered VNets)', 'Sessions are logged (and recorded on Premium) to diagnostics'],
        features: ['SKUs: Developer, Basic, Standard, Premium', 'Native client support (az CLI SSH/RDP), file transfer', 'Access to VMs in peered VNets (hub-and-spoke)', 'Entra ID authentication for Linux and Windows VMs', 'Session recording and private-only deployment (Premium)', 'Host scaling (Standard and above)'],
        ha: 'Deploy Bastion in the hub VNet; Standard/Premium support availability zones and instance scaling.',
        security: 'Remove public IPs from VMs, restrict NSGs to allow RDP/SSH only from AzureBastionSubnet, use Entra ID login for VMs, and combine with JIT VM access.',
        cost: 'Hourly per SKU plus outbound data; Developer SKU is free but limited. One Bastion in the hub can serve peered spokes.',
        interview: ['Requires a dedicated subnet named AzureBastionSubnet (/26 or larger)', 'Standard SKU is required for native client and peered-VNet access at scale', 'Bastion does not replace least-privilege RBAC on VMs', 'JIT access (Defender for Cloud) is an alternative opening NSG ports temporarily'],
        cli: 'az network bastion create -g rg-hub -n bas-hub --vnet-name vnet-hub --public-ip-address pip-bastion --sku Standard --enable-tunneling true\naz network bastion ssh -g rg-hub -n bas-hub --target-resource-id $VM_ID --auth-type AAD',
        iac: 'resource "azurerm_bastion_host" "hub" {\n  name                = "bas-hub"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.hub.name\n  sku                 = "Standard"\n  tunneling_enabled   = true\n  ip_configuration {\n    name                 = "config"\n    subnet_id            = azurerm_subnet.bastion.id\n    public_ip_address_id = azurerm_public_ip.bastion.id\n  }\n}'
      }
    }
  },
  {
    id: 'obs-monitoring',
    category: 'Observability',
    anim: 'monitoring',
    icon: '📊',
    concept: 'Metrics, Dashboards and Alerting',
    summary: 'Collects time-series metrics from cloud services, hosts and applications, visualises them on dashboards and fires alerts when thresholds or SLOs are breached.',
    analogy: 'Like the dashboard of a car: gauges for speed and fuel, and a warning light that turns on before the engine overheats.',
    clouds: {
      aws: {
        name: 'Amazon CloudWatch (Metrics and Alarms)',
        tagline: 'Native metrics, alarms and dashboards for AWS',
        what: 'CloudWatch collects metrics from 100+ AWS services automatically, plus custom metrics (PutMetricData, Embedded Metric Format, CloudWatch agent, OpenTelemetry). Alarms evaluate metrics or metric math and trigger SNS, Auto Scaling, EC2 actions or Systems Manager. Amazon Managed Service for Prometheus and Managed Grafana cover Prometheus-native stacks.',
        how: ['AWS services publish metrics to CloudWatch namespaces (e.g. AWS/EC2) at 1- or 5-minute resolution', 'The CloudWatch agent or OTel collector pushes OS and custom metrics', 'Alarms evaluate a metric over N of M datapoints against a threshold or anomaly band', 'State changes (OK/ALARM/INSUFFICIENT_DATA) trigger actions: SNS, Auto Scaling, EventBridge', 'Dashboards and Metrics Insights queries visualize data across accounts'],
        features: ['Standard and high-resolution (1s) custom metrics, metric math', 'Composite alarms and anomaly detection alarms', 'Cross-account observability (monitoring account)', 'Container Insights, Application Signals (SLOs), Synthetics canaries, RUM', 'Embedded Metric Format from logs', 'Metric retention up to 15 months (with roll-up)'],
        ha: 'Regional, multi-AZ service. Use cross-account/cross-region dashboards, and alarm on both regions in multi-region designs.',
        security: 'Restrict PutMetricData and alarm modification via IAM, encrypt SNS topics, and use VPC endpoints for private agents.',
        cost: 'Per custom metric, API request, alarm and dashboard. High-cardinality dimensions explode custom metric counts - aggregate before publishing.',
        interview: ['EC2 memory and disk metrics need the CloudWatch agent - not collected by default', 'Composite alarms reduce alert noise', 'Treat missing data configuration matters for sparse metrics', 'Each unique dimension combination is a separate billed metric', 'Alert on symptoms (latency, errors, SLO burn rate) rather than causes'],
        cli: 'aws cloudwatch put-metric-alarm --alarm-name api-5xx --namespace AWS/ApplicationELB \\\n  --metric-name HTTPCode_Target_5XX_Count --dimensions Name=LoadBalancer,Value=app/web-alb/abc \\\n  --statistic Sum --period 60 --evaluation-periods 5 --datapoints-to-alarm 3 \\\n  --threshold 10 --comparison-operator GreaterThanThreshold --alarm-actions arn:aws:sns:eu-west-1:123456789012:oncall',
        iac: 'resource "aws_cloudwatch_metric_alarm" "api_5xx" {\n  alarm_name          = "api-5xx"\n  namespace           = "AWS/ApplicationELB"\n  metric_name         = "HTTPCode_Target_5XX_Count"\n  dimensions          = { LoadBalancer = aws_lb.web.arn_suffix }\n  statistic           = "Sum"\n  period              = 60\n  evaluation_periods  = 5\n  datapoints_to_alarm = 3\n  threshold           = 10\n  comparison_operator = "GreaterThanThreshold"\n  alarm_actions       = [aws_sns_topic.oncall.arn]\n}'
      },
      gcp: {
        name: 'Cloud Monitoring',
        tagline: 'Metrics, dashboards, uptime checks, SLOs and alerting',
        what: 'Cloud Monitoring ingests system metrics from Google Cloud services, agent metrics (Ops Agent), custom and Prometheus metrics (Google Cloud Managed Service for Prometheus, queryable with PromQL). It provides dashboards, uptime checks, SLO monitoring and alerting policies with many notification channels.',
        how: ['Google Cloud services emit metrics automatically to Cloud Monitoring', 'Ops Agent / OpenTelemetry / Managed Prometheus collectors send VM and app metrics', 'Metrics scopes let one project view metrics of many projects', 'Alerting policies evaluate PromQL or metric conditions over a window', 'Incidents notify channels (PagerDuty, Slack, email, Pub/Sub, webhooks)'],
        features: ['Managed Service for Prometheus (PromQL, global query)', 'Alerting with PromQL, MQL (deprecated) or threshold conditions', 'Uptime checks and synthetic monitors', 'SLO monitoring with burn-rate alerts', 'Metrics scopes for multi-project views', 'Dashboards as code (JSON) and Grafana integration'],
        ha: 'Global managed service; uptime checks run from multiple regions around the world.',
        security: 'Use monitoring.viewer / editor roles carefully, scope metrics access by project, and protect notification channel secrets.',
        cost: 'Google Cloud system metrics are free; chargeable metrics (agent, custom, Prometheus samples) billed per MiB or per sample ingested, plus API reads.',
        interview: ['Managed Prometheus lets you keep PromQL dashboards while offloading storage and HA', 'A metrics scope (host project) aggregates metrics from many projects', 'Use SLO burn-rate alerts for symptom-based paging', 'Label cardinality drives Prometheus sample costs'],
        cli: 'gcloud monitoring policies create --policy-from-file=api-latency-policy.yaml\ngcloud monitoring uptime create web-uptime --resource-type=uptime-url --resource-labels=host=www.example.com,project_id=my-proj',
        iac: 'resource "google_monitoring_alert_policy" "api_errors" {\n  display_name = "API 5xx rate"\n  combiner     = "OR"\n  conditions {\n    display_name = "5xx > 5%"\n    condition_prometheus_query_language {\n      query    = "sum(rate(http_requests_total{code=~\\"5..\\"}[5m])) / sum(rate(http_requests_total[5m])) > 0.05"\n      duration = "300s"\n    }\n  }\n  notification_channels = [google_monitoring_notification_channel.oncall.id]\n}'
      },
      azure: {
        name: 'Azure Monitor',
        tagline: 'Unified platform for metrics, logs, alerts and insights',
        what: 'Azure Monitor collects platform metrics from all Azure resources automatically, guest/app metrics via Azure Monitor Agent and OpenTelemetry, and Prometheus metrics via Azure Monitor managed service for Prometheus (with Azure Managed Grafana). Alerts (metric, log search, activity log) trigger action groups.',
        how: ['Azure resources emit platform metrics to the metrics database automatically', 'Azure Monitor Agent with Data Collection Rules sends guest metrics/logs', 'Prometheus metrics from AKS go to an Azure Monitor workspace', 'Alert rules evaluate metrics or KQL queries with dynamic thresholds', 'Action groups notify (email, SMS, webhook, ITSM) or run automation (Functions, Logic Apps, runbooks)'],
        features: ['Platform metrics (93-day retention), metrics explorer', 'Metric alerts with dynamic thresholds, log search alerts', 'Action groups and alert processing rules', 'Managed Prometheus and Azure Managed Grafana', 'Insights: VM, Container, Network, Application Insights', 'Workbooks and dashboards'],
        ha: 'Regional service with platform redundancy; create alert rules and action groups resilient to regional outage (e.g. global action groups).',
        security: 'Use Monitoring Reader/Contributor roles, Azure Monitor Private Link Scope for private ingestion, and managed identities for agents.',
        cost: 'Platform metrics are free; costs come from custom metrics, Prometheus samples ingested, alert rules (per time series) and notifications.',
        interview: ['Azure Monitor Agent with DCRs replaced the legacy Log Analytics agent (retired 2024)', 'Activity log vs resource logs vs metrics: control plane vs data plane diagnostics vs numeric time series', 'Diagnostic settings must be configured per resource (or via Azure Policy) to export resource logs', 'Dynamic thresholds reduce manual tuning for seasonal metrics'],
        cli: 'az monitor metrics alert create -g rg-app -n cpu-high --scopes $VMSS_ID \\\n  --condition "avg Percentage CPU > 80" --window-size 5m --evaluation-frequency 1m \\\n  --action ag-oncall --severity 2',
        iac: 'resource "azurerm_monitor_metric_alert" "cpu_high" {\n  name                = "cpu-high"\n  resource_group_name = azurerm_resource_group.app.name\n  scopes              = [azurerm_orchestrated_virtual_machine_scale_set.web.id]\n  severity            = 2\n  criteria {\n    metric_namespace = "Microsoft.Compute/virtualMachineScaleSets"\n    metric_name      = "Percentage CPU"\n    aggregation      = "Average"\n    operator         = "GreaterThan"\n    threshold        = 80\n  }\n  action { action_group_id = azurerm_monitor_action_group.oncall.id }\n}'
      }
    }
  },
  {
    id: 'obs-logging',
    category: 'Observability',
    anim: 'logging',
    icon: '📜',
    concept: 'Centralized Logging',
    summary: 'Aggregates logs from services, VMs, containers and audit trails into one searchable store with retention policies, queries, log-based metrics and routing to archives or SIEMs.',
    analogy: 'Like a flight data recorder for your whole system: every event is written down so investigators can replay exactly what happened.',
    clouds: {
      aws: {
        name: 'Amazon CloudWatch Logs',
        tagline: 'Log ingestion, storage, query and subscriptions',
        what: 'CloudWatch Logs stores logs in log groups and streams from Lambda, ECS, EKS (Fluent Bit), VPC Flow Logs, CloudTrail, the CloudWatch agent and more. Logs Insights provides a query language (plus SQL and PPL); metric filters turn patterns into metrics and subscription filters stream logs to Lambda, Kinesis, Firehose or OpenSearch.',
        how: ['Agents or services call PutLogEvents into a log group / stream', 'Logs are stored encrypted with the retention configured per log group', 'Logs Insights queries scan log groups on demand', 'Metric filters create metrics and alarms from matching events', 'Subscription filters stream events in near real time to Firehose/Kinesis/Lambda (e.g. to S3 or a SIEM)'],
        features: ['Standard and Infrequent Access log classes', 'Logs Insights with pattern analysis and natural language query generation', 'Live Tail, anomaly detection', 'Metric and subscription filters, cross-account centralization', 'Data protection policies (mask PII)', 'KMS encryption and per-group retention'],
        ha: 'Regional multi-AZ service; centralize to a logging account and replicate archives in S3 to another region for DR/compliance.',
        security: 'Set retention, encrypt with KMS, centralize CloudTrail and VPC Flow Logs into a separate log-archive account with restricted access, and enable data protection masking.',
        cost: 'Per GB ingested (Infrequent Access is cheaper), stored and scanned by Logs Insights. Default retention is never expire - always set retention and export cold logs to S3.',
        interview: ['Default retention is infinite - a classic hidden cost', 'Ingestion cost dominates - filter debug logs at source', 'CloudTrail management events vs data events (S3 object/Lambda invoke) - data events cost extra', 'Structured JSON logs make Logs Insights queries far easier'],
        cli: 'aws logs put-retention-policy --log-group-name /ecs/api --retention-in-days 30\naws logs start-query --log-group-name /ecs/api --start-time $(date -d "-1 hour" +%s) --end-time $(date +%s) \\\n  --query-string "fields @timestamp, @message | filter level = \\"ERROR\\" | sort @timestamp desc | limit 50"',
        iac: 'resource "aws_cloudwatch_log_group" "api" {\n  name              = "/ecs/api"\n  retention_in_days = 30\n  kms_key_id        = aws_kms_key.logs.arn\n}'
      },
      gcp: {
        name: 'Cloud Logging',
        tagline: 'Log Router, buckets, Logs Explorer and Log Analytics',
        what: 'Cloud Logging ingests platform, audit, agent and application logs. The Log Router uses sinks to send logs to log buckets (with custom retention), BigQuery, Cloud Storage, Pub/Sub or other projects. Log Analytics lets you query log buckets with SQL, and log-based metrics feed Cloud Monitoring.',
        how: ['Services and agents (Ops Agent, GKE logging) write entries via the Logging API', 'The Log Router evaluates sinks (inclusion and exclusion filters) for each entry', 'Entries are stored in _Required (audit, 400 days), _Default (30 days) or custom buckets', 'Logs Explorer (Logging query language) and Log Analytics (SQL) query the data', 'Aggregated sinks at org/folder level centralize logs; log-based metrics drive alerts'],
        features: ['Admin Activity, Data Access, System Event and Policy Denied audit logs', 'Log Router sinks to buckets, BigQuery, GCS, Pub/Sub', 'Aggregated sinks at organization/folder level', 'Log Analytics (SQL) and linked BigQuery datasets', 'Exclusion filters to drop noisy logs before ingestion', 'CMEK for log buckets, log views for fine-grained access'],
        ha: 'Global service; log buckets can be regional or global. Route critical logs to multi-region storage for DR.',
        security: 'Centralize with aggregated sinks to a locked-down logging project, enable Data Access audit logs selectively, restrict access with log views, and use Bucket Lock for compliance.',
        cost: 'Per GiB ingested beyond the free allotment plus retention beyond 30 days; _Required bucket is free. Exclusion filters reduce cost.',
        interview: ['Data Access audit logs are off by default (except BigQuery) - enable for sensitive services', 'Exclusions only affect ingestion into buckets - the log was still routed to other sinks', 'Aggregated sinks with includeChildren centralize all projects', 'Admin Activity logs cannot be disabled and are free'],
        cli: 'gcloud logging sinks create org-audit-sink storage.googleapis.com/org-audit-archive \\\n  --organization=123456789 --include-children --log-filter=\'logName:"cloudaudit.googleapis.com"\'\ngcloud logging read \'resource.type="cloud_run_revision" AND severity>=ERROR\' --limit=20',
        iac: 'resource "google_logging_project_bucket_config" "app" {\n  project        = "my-proj"\n  location       = "europe-west1"\n  bucket_id      = "app-logs"\n  retention_days = 90\n  enable_analytics = true\n}\n\nresource "google_logging_project_sink" "app" {\n  name        = "app-sink"\n  destination = "logging.googleapis.com/${google_logging_project_bucket_config.app.id}"\n  filter      = "resource.type=\\"k8s_container\\""\n  unique_writer_identity = true\n}'
      },
      azure: {
        name: 'Azure Monitor Logs (Log Analytics)',
        tagline: 'KQL-powered log workspace for Azure and hybrid',
        what: 'Log Analytics workspaces store logs from diagnostic settings, Azure Monitor Agent (via Data Collection Rules), Container Insights, Application Insights and custom ingestion APIs. Data is queried with Kusto Query Language (KQL) and used by alerts, workbooks and Microsoft Sentinel.',
        how: ['Diagnostic settings route resource logs and activity logs to the workspace', 'Azure Monitor Agent sends VM logs per Data Collection Rule (with optional transformations)', 'Data lands in tables (Analytics, Basic or Auxiliary plans) with per-table retention', 'KQL queries power Logs blade, workbooks and log search alerts', 'Long-term retention keeps data up to 12 years; search jobs and restore query archived data'],
        features: ['KQL query language', 'Table plans: Analytics, Basic, Auxiliary (cheaper ingest)', 'Data Collection Rules with ingestion-time transformations', 'Interactive + long-term retention (up to 12 years)', 'Workspace-based Application Insights and Sentinel integration', 'Commitment tiers and dedicated clusters'],
        ha: 'Workspaces are regional; enable workspace replication for cross-region failover, or dual-home critical data.',
        security: 'Use resource-context or table-level RBAC, private link scopes, CMK via dedicated clusters, and limit who can modify diagnostic settings.',
        cost: 'Per GB ingested (Analytics plan highest; Basic/Auxiliary lower) and retention beyond included period. Use commitment tiers, DCR transformations to drop noise, and Basic logs for verbose data.',
        interview: ['Diagnostic settings are per resource - enforce them at scale with Azure Policy (DeployIfNotExists)', 'One central workspace vs per-team workspaces trade-off: RBAC, cost allocation, Sentinel', 'Ingestion-time transformations cut cost by filtering columns/rows before storage', 'Basic logs have limited KQL and pay-per-query'],
        cli: 'az monitor log-analytics workspace create -g rg-ops -n law-central --retention-time 90\naz monitor log-analytics query -w $WORKSPACE_ID \\\n  --analytics-query "ContainerLogV2 | where LogLevel == \'error\' | summarize count() by PodName | top 10 by count_"',
        iac: 'resource "azurerm_log_analytics_workspace" "central" {\n  name                = "law-central"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.ops.name\n  sku                 = "PerGB2018"\n  retention_in_days   = 90\n}'
      }
    }
  },
  {
    id: 'obs-tracing',
    category: 'Observability',
    anim: 'tracing',
    icon: '🔍',
    concept: 'Distributed Tracing and APM',
    summary: 'Follows a single request as it travels through many services, recording timed spans so you can see where latency and errors occur across a distributed system.',
    analogy: 'Like a parcel tracking number: you can see every depot the package passed through and exactly where it sat waiting.',
    clouds: {
      aws: {
        name: 'AWS X-Ray',
        tagline: 'Distributed tracing and service maps (OpenTelemetry-native)',
        what: 'X-Ray collects traces made of segments and subsegments from instrumented apps, Lambda, API Gateway, ALB headers and more, building service maps and latency/error analytics. AWS now recommends instrumenting with OpenTelemetry (ADOT / CloudWatch agent); X-Ray SDKs are in maintenance. CloudWatch Application Signals builds SLOs on top of this data.',
        how: ['An incoming request gets a trace ID (X-Amzn-Trace-Id or W3C traceparent header)', 'Instrumented code (OTel SDK) records spans for each operation and downstream call', 'The trace context propagates in headers to downstream services', 'The collector/agent batches spans and sends them to X-Ray', 'X-Ray assembles the trace, applies sampling rules and renders service maps and trace analytics'],
        features: ['Service maps and trace analytics', 'Sampling rules (reservoir + rate)', 'OpenTelemetry (ADOT) and W3C trace context support', 'Native Lambda and API Gateway tracing', 'Transaction Search (spans stored in CloudWatch Logs)', 'Integration with CloudWatch Application Signals and ServiceLens'],
        ha: 'Regional managed service; instrumentation should fail open so tracing outages never affect the request path.',
        security: 'Grant xray:PutTraceSegments only to workload roles, avoid putting PII in annotations/metadata, and use KMS encryption.',
        cost: 'Per traces recorded and retrieved/scanned. Tune sampling rules - 100% sampling at scale is expensive.',
        interview: ['Head-based sampling (decided at entry) vs tail-based sampling (decided after seeing the full trace)', 'X-Ray SDKs moved to maintenance - OpenTelemetry is the go-forward instrumentation', 'Annotations are indexed and searchable; metadata is not', 'Correlate trace IDs in logs to jump from traces to logs'],
        cli: 'aws xray get-trace-summaries --start-time $(date -d "-15 min" +%s) --end-time $(date +%s) \\\n  --filter-expression \'service("orders-api") AND responsetime > 2\'',
        iac: 'resource "aws_xray_sampling_rule" "orders" {\n  rule_name      = "orders-api"\n  priority       = 100\n  reservoir_size = 5\n  fixed_rate     = 0.05\n  host           = "*"\n  http_method    = "*"\n  url_path       = "*"\n  service_name   = "orders-api"\n  service_type   = "*"\n  resource_arn   = "*"\n  version        = 1\n}'
      },
      gcp: {
        name: 'Cloud Trace',
        tagline: 'Distributed tracing with OpenTelemetry and Telemetry API',
        what: 'Cloud Trace collects latency data from applications instrumented with OpenTelemetry (via the OTLP Telemetry API or exporters) and from managed services like Cloud Run, App Engine and load balancers. It shows trace waterfalls, latency distributions and integrates with Cloud Logging and Monitoring.',
        how: ['The incoming request carries or receives a W3C traceparent context', 'OpenTelemetry SDKs create spans for handlers, DB calls and RPCs', 'Context propagates to downstream services through headers', 'Spans are exported (OTLP to telemetry.googleapis.com or via collector) to Cloud Trace', 'Trace explorer displays waterfalls and links to correlated log entries'],
        features: ['OpenTelemetry-native ingestion via OTLP Telemetry API', 'Automatic tracing for Cloud Run, App Engine, load balancers', 'Trace explorer with latency heatmaps', 'Log-trace correlation (logging.googleapis.com/trace field)', 'Sampling controls in OTel SDK/collector', 'Integration with Application Monitoring / App Hub'],
        ha: 'Global managed service; use async exporters so the app is not affected if exports fail.',
        security: 'Grant cloudtrace.agent role to workload service accounts only and avoid sensitive data in span attributes.',
        cost: 'Per million spans ingested beyond the free monthly allotment. Control with sampling.',
        interview: ['Add the trace ID to structured logs to correlate Logging and Trace', 'OpenTelemetry is the recommended instrumentation; legacy Cloud Trace exporters are being phased out', 'W3C trace context replaced the legacy X-Cloud-Trace-Context header', 'Sampling decisions must propagate consistently across services'],
        cli: 'gcloud services enable cloudtrace.googleapis.com telemetry.googleapis.com\n# OTel collector exporter: otlphttp endpoint https://telemetry.googleapis.com with googleclientauth',
        iac: 'resource "google_project_iam_member" "trace_agent" {\n  project = "my-proj"\n  role    = "roles/cloudtrace.agent"\n  member  = "serviceAccount:${google_service_account.api.email}"\n}'
      },
      azure: {
        name: 'Application Insights',
        tagline: 'APM with distributed tracing, built on Azure Monitor',
        what: 'Application Insights (workspace-based) is the APM feature of Azure Monitor: request, dependency, exception and trace telemetry, an application map, live metrics, availability tests and failure analysis. Instrumentation uses the Azure Monitor OpenTelemetry Distro or auto-instrumentation for App Service, Functions and AKS.',
        how: ['The app is instrumented with the Azure Monitor OpenTelemetry Distro (or auto-instrumentation)', 'Requests and dependencies are recorded as spans with operation IDs (W3C trace context)', 'Telemetry is sent with the connection string to the ingestion endpoint', 'Data is stored in the linked Log Analytics workspace (AppRequests, AppDependencies tables)', 'Application map, transaction search and KQL queries show end-to-end traces'],
        features: ['Application map and end-to-end transaction view', 'Live metrics stream', 'Availability (standard) tests from global locations', 'Smart detection / failure anomalies', 'Sampling (adaptive, fixed-rate) and ingestion sampling', 'Azure Monitor OpenTelemetry Distro for .NET, Java, Node.js, Python'],
        ha: 'Data resides in the linked regional Log Analytics workspace; use workspace replication for regional resilience.',
        security: 'Use Entra ID (local auth disabled) for ingestion, private link scopes, and avoid sending PII in custom properties.',
        cost: 'Billed as Log Analytics ingestion and retention. Sampling and dropping noisy dependency telemetry control costs.',
        interview: ['Classic Application Insights resources are retired - must be workspace-based', 'Instrumentation keys are deprecated in favour of connection strings', 'Adaptive sampling keeps correlated telemetry together per operation', 'OpenTelemetry Distro is the recommended SDK over classic Application Insights SDKs'],
        cli: 'az monitor app-insights component create -g rg-ops -a appi-orders --location westeurope \\\n  --workspace $LAW_ID --kind web --disable-local-auth true',
        iac: 'resource "azurerm_application_insights" "orders" {\n  name                = "appi-orders"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.ops.name\n  workspace_id        = azurerm_log_analytics_workspace.central.id\n  application_type    = "web"\n  local_authentication_disabled = true\n}'
      }
    }
  },
  {
    id: 'cicd-build',
    category: 'CI/CD',
    anim: 'cicd',
    icon: '🔧',
    concept: 'CI Pipelines and Build Service',
    summary: 'Managed build and pipeline services that check out code on each change, run tests and security scans, build artifacts or container images, and orchestrate stages toward deployment.',
    analogy: 'Like an automated car factory line: every new design (commit) is assembled, quality-checked and only then shipped to dealers.',
    clouds: {
      aws: {
        name: 'AWS CodeBuild and AWS CodePipeline',
        tagline: 'Managed build containers and pipeline orchestration',
        what: 'CodeBuild runs build jobs defined in buildspec.yml on managed containers (Linux, ARM, Windows, GPU, Lambda compute) or reserved fleets, and can act as a self-hosted runner for GitHub Actions/GitLab. CodePipeline (V2) orchestrates stages - source (GitHub, GitLab, CodeConnections, S3, ECR), build, test, approval, deploy - with triggers and variables.',
        how: ['A push or PR event (via CodeConnections webhook) triggers the pipeline', 'The source stage fetches the commit as an artifact in S3', 'CodeBuild spins up a fresh container, runs install/pre_build/build/post_build phases from buildspec', 'Artifacts and images are pushed to S3/ECR; reports (tests, coverage) are published', 'Later stages run approvals and deploy actions (ECS, CodeDeploy, CloudFormation)'],
        features: ['buildspec.yml phases, caching (S3/local), batch builds', 'Compute: on-demand, reserved capacity fleets, Lambda compute, ARM/Graviton', 'CodeBuild-hosted GitHub Actions / GitLab runners', 'CodePipeline V2: triggers with git filters, pipeline variables, stage rollback', 'Cross-account deployments via assumed roles', 'Manual approvals and EventBridge notifications'],
        ha: 'Fully managed regional services; keep pipeline definitions in IaC so they can be recreated in another region.',
        security: 'Use per-project least-privilege service roles, secrets from Secrets Manager/Parameter Store in buildspec, run builds in VPC when accessing private resources, and avoid privileged mode unless building images.',
        cost: 'CodeBuild per build minute by compute type; CodePipeline V2 per action execution minute. Cache dependencies and right-size compute.',
        interview: ['Privileged mode is required for Docker-in-Docker builds - a security trade-off', 'Cross-account deploy: pipeline in tools account assumes deploy roles in target accounts with KMS-encrypted artifact bucket', 'CodeCommit was closed to new customers in 2024 (later reinstated) - most teams use GitHub/GitLab via CodeConnections', 'Prefer OIDC federation when using external CI (GitHub Actions) instead of IAM user keys'],
        cli: 'aws codebuild start-build --project-name api-build --source-version main\naws codepipeline start-pipeline-execution --name api-pipeline',
        iac: 'resource "aws_codebuild_project" "api" {\n  name         = "api-build"\n  service_role = aws_iam_role.codebuild.arn\n  artifacts { type = "CODEPIPELINE" }\n  environment {\n    compute_type    = "BUILD_GENERAL1_MEDIUM"\n    image           = "aws/codebuild/amazonlinux-x86_64-standard:5.0"\n    type            = "LINUX_CONTAINER"\n    privileged_mode = true\n  }\n  source {\n    type      = "CODEPIPELINE"\n    buildspec = "buildspec.yml"\n  }\n}'
      },
      gcp: {
        name: 'Cloud Build',
        tagline: 'Serverless CI/CD executing build steps in containers',
        what: 'Cloud Build executes builds defined in cloudbuild.yaml as a sequence of container steps sharing a /workspace volume. Triggers connect to GitHub, GitLab, Bitbucket and Cloud Source Repos (2nd gen repository connections). Private pools run builds inside your VPC; it produces SLSA provenance for supply-chain security.',
        how: ['A trigger fires on push, PR or tag (or manual/Pub/Sub/webhook)', 'Cloud Build starts a worker (default pool or private pool) and fetches source', 'Each step runs a container image (e.g. gcr.io/cloud-builders/docker) against /workspace', 'Images are pushed to Artifact Registry with build provenance', 'Later steps deploy (gcloud run deploy, kubectl, Cloud Deploy release)'],
        features: ['cloudbuild.yaml steps with parallelism via waitFor', 'Triggers for GitHub, GitLab, Bitbucket (2nd gen connections)', 'Private pools with VPC peering and custom machine types', 'SLSA level 3 build provenance and Binary Authorization integration', 'Secret Manager integration (availableSecrets)', 'Approval gates on triggers'],
        ha: 'Regional managed service; define triggers in IaC and use regional builds close to your registry.',
        security: 'Use a user-specified, least-privilege build service account (not the legacy default with Editor), private pools for private resources, and secrets from Secret Manager.',
        cost: 'Per build-minute by machine type with a free daily allotment on default pools; private pools billed per minute of worker time.',
        interview: ['The legacy Cloud Build default service account had broad permissions - new projects use the Compute default SA; best practice is a dedicated SA', 'Kaniko or Docker layer caching via --cache-from speeds up builds', 'Build provenance + Binary Authorization enforce that only CI-built images deploy', 'Private pools are needed to reach private GKE control planes or internal services'],
        cli: 'gcloud builds submit --region=europe-west1 --config=cloudbuild.yaml \\\n  --substitutions=_IMAGE=europe-west1-docker.pkg.dev/my-proj/apps/api:$(git rev-parse --short HEAD)',
        iac: 'resource "google_cloudbuild_trigger" "api" {\n  name            = "api-main"\n  location        = "europe-west1"\n  filename        = "cloudbuild.yaml"\n  service_account = google_service_account.build.id\n  repository_event_config {\n    repository = google_cloudbuildv2_repository.api.id\n    push { branch = "^main$" }\n  }\n}'
      },
      azure: {
        name: 'Azure Pipelines',
        tagline: 'YAML multi-stage pipelines in Azure DevOps',
        what: 'Azure Pipelines (part of Azure DevOps) runs YAML multi-stage pipelines with stages, jobs and steps on Microsoft-hosted agents, self-hosted agents or Managed DevOps Pools. It builds any language, publishes artifacts to Azure Artifacts or registries, and deploys anywhere. GitHub Actions is the alternative Microsoft-native option.',
        how: ['A commit or PR triggers azure-pipelines.yml from Azure Repos or GitHub', 'Jobs are scheduled on an agent (Microsoft-hosted VM or self-hosted / Managed DevOps Pool)', 'Steps and tasks run: restore, test, scan, build, docker push', 'Artifacts are published to pipeline artifacts, Azure Artifacts or ACR', 'Deployment stages target environments with approvals and checks'],
        features: ['YAML multi-stage pipelines and templates (extends for governance)', 'Microsoft-hosted, self-hosted agents and Managed DevOps Pools', 'Service connections with workload identity federation (no secrets)', 'Variable groups linked to Key Vault', 'Environments with approvals and checks', 'Azure Artifacts feeds for packages'],
        ha: 'Azure DevOps is a global SaaS; keep self-hosted agent pools across zones/regions to avoid single points of failure.',
        security: 'Use workload identity federation for service connections, required templates for pipeline governance, protected branches, and limit pipeline permissions per resource.',
        cost: 'One free Microsoft-hosted parallel job (with limits) then per parallel job per month; self-hosted parallel jobs are cheaper. Managed DevOps Pools bill Azure compute.',
        interview: ['Workload identity federation replaced client-secret service principals for Azure service connections', 'Templates with extends enforce security steps across all pipelines', 'Stages/jobs/steps hierarchy and dependsOn/condition logic', 'Classic release pipelines are legacy - multi-stage YAML is the standard'],
        cli: 'az pipelines run --name api-ci --branch main --organization https://dev.azure.com/contoso --project shop',
        iac: 'resource "azuredevops_build_definition" "api" {\n  project_id = azuredevops_project.shop.id\n  name       = "api-ci"\n  ci_trigger { use_yaml = true }\n  repository {\n    repo_type   = "TfsGit"\n    repo_id     = azuredevops_git_repository.api.id\n    branch_name = "refs/heads/main"\n    yml_path    = "azure-pipelines.yml"\n  }\n}'
      }
    }
  },
  {
    id: 'cicd-deploy',
    category: 'CI/CD',
    anim: 'deploy',
    icon: '🚢',
    concept: 'Continuous Delivery and Deployment Strategies',
    summary: 'Services that promote a built artifact through environments (dev, staging, prod) using safe strategies - rolling, blue/green, canary - with health checks, approvals and automatic rollback.',
    analogy: 'Like opening a new bridge lane by lane: let a few cars through first, watch for cracks, and reopen the old lane instantly if something looks wrong.',
    clouds: {
      aws: {
        name: 'AWS CodeDeploy',
        tagline: 'Automated deployments to EC2, on-prem, Lambda and ECS',
        what: 'CodeDeploy deploys application revisions to EC2/on-prem fleets (in-place or blue/green with ASGs), Lambda (traffic shifting between aliases) and ECS (blue/green with ALB target groups). Deployment configurations define canary, linear or all-at-once rollouts, with CloudWatch alarm-based automatic rollback. ECS now also has native blue/green and canary deployments.',
        how: ['A deployment is created for a deployment group with a revision (S3 bundle, AppSpec, task definition)', 'For EC2, the CodeDeploy agent runs lifecycle hooks from appspec.yml (BeforeInstall, AfterInstall, ValidateService)', 'For ECS/Lambda, a replacement (green) task set or version is created', 'Traffic shifts according to the config (e.g. Canary10Percent5Minutes) with optional test listener / hook Lambdas', 'If alarms fire or hooks fail, CodeDeploy rolls back traffic to the original (blue) version'],
        features: ['Compute platforms: EC2/on-prem, Lambda, ECS', 'In-place and blue/green deployments', 'Predefined and custom canary/linear configs', 'Lifecycle hooks and validation Lambdas', 'Automatic rollback on failure or CloudWatch alarm', 'Integration with CodePipeline and ASG'],
        ha: 'Regional managed service; deployments target multi-AZ ASGs/ECS services so capacity is maintained during rollout (minimum healthy hosts).',
        security: 'Least-privilege service role, signed revisions in an encrypted S3 bucket, and restricted agent instance profiles.',
        cost: 'Free for EC2, Lambda and ECS; per on-premises instance update.',
        interview: ['Blue/green for ECS swaps ALB listener target groups - test listener allows pre-traffic validation', 'Lambda canary uses alias weighted routing between versions', 'Alarm-based rollback needs meaningful alarms (error rate, latency), not just CPU', 'ECS native blue/green now removes the need for CodeDeploy in many ECS setups'],
        cli: 'aws deploy create-deployment --application-name api --deployment-group-name prod \\\n  --deployment-config-name CodeDeployDefault.ECSCanary10Percent5Minutes \\\n  --revision revisionType=AppSpecContent,appSpecContent={content=file://appspec.json}',
        iac: 'resource "aws_codedeploy_deployment_group" "prod" {\n  app_name               = aws_codedeploy_app.api.name\n  deployment_group_name  = "prod"\n  service_role_arn       = aws_iam_role.codedeploy.arn\n  deployment_config_name = "CodeDeployDefault.ECSCanary10Percent5Minutes"\n  auto_rollback_configuration {\n    enabled = true\n    events  = ["DEPLOYMENT_FAILURE", "DEPLOYMENT_STOP_ON_ALARM"]\n  }\n  alarm_configuration { alarms = ["api-5xx"] }\n}'
      },
      gcp: {
        name: 'Cloud Deploy',
        tagline: 'Managed continuous delivery to GKE, Cloud Run and GKE Enterprise',
        what: 'Cloud Deploy defines a delivery pipeline as an ordered sequence of targets (dev, staging, prod). A release is rendered once (Skaffold) and promoted across targets with approvals, canary or blue/green-style strategies, deploy verification, automation rules and rollback. Targets include GKE, Cloud Run and custom targets.',
        how: ['CI creates a release referencing built image digests (gcloud deploy releases create)', 'Cloud Deploy renders manifests with Skaffold for each target', 'A rollout deploys to the first target; deploy verification jobs can run tests', 'Promotion to the next target may require approval; canary phases shift traffic (e.g. 25%, 50%)', 'Rollback redeploys the previous successful release'],
        features: ['Delivery pipelines with ordered targets and parallel (multi-target) deployments', 'Canary strategies for GKE (Gateway API / service networking) and Cloud Run', 'Approvals, deploy verification, deploy hooks', 'Automation rules (auto-promote, repair rollouts)', 'Deploy policies to block rollouts in freeze windows', 'Audit trail and DORA-style metrics'],
        ha: 'Regional managed service; artifacts are rendered and stored so rollouts are reproducible across targets and regions.',
        security: 'Separate execution service accounts per target, IAM approval roles (clouddeploy.approver), Binary Authorization on targets, and release by image digest.',
        cost: 'Per active delivery pipeline per month (first one free) plus underlying Cloud Build execution.',
        interview: ['Render once, promote many: the exact same manifests move through environments', 'Canary on GKE requires Gateway API or service networking configuration', 'Deploy policies implement change freezes', 'Separate CI (Cloud Build) from CD (Cloud Deploy) for auditability'],
        cli: 'gcloud deploy releases create rel-1-4-2 --delivery-pipeline=api --region=europe-west1 \\\n  --images=api=europe-west1-docker.pkg.dev/my-proj/apps/api@sha256:abc123\ngcloud deploy releases promote --release=rel-1-4-2 --delivery-pipeline=api --region=europe-west1',
        iac: 'resource "google_clouddeploy_delivery_pipeline" "api" {\n  name     = "api"\n  location = "europe-west1"\n  serial_pipeline {\n    stages { target_id = "staging" }\n    stages {\n      target_id = "prod"\n      strategy {\n        canary {\n          canary_deployment { percentages = [25, 50] }\n          runtime_config {\n            cloud_run { automatic_traffic_control = true }\n          }\n        }\n      }\n    }\n  }\n}'
      },
      azure: {
        name: 'Azure Pipelines environments and App Service deployment slots',
        tagline: 'Gated deployment jobs plus slot swaps for zero-downtime releases',
        what: 'Azure Pipelines deployment jobs target environments (Kubernetes namespaces, VMs) with approvals, business-hours checks, Azure Monitor gates and strategies (runOnce, rolling, canary). App Service and Functions deployment slots allow deploying to staging, warming up and swapping into production with instant rollback by swapping back.',
        how: ['A YAML deployment job targets an environment (e.g. prod) with a strategy', 'Environment checks run: approvals, branch control, Azure Monitor alert queries', 'The release is deployed to a staging slot (App Service) or canary pods (AKS)', 'Health is validated; the slot is swapped or canary increments are promoted', 'If something fails, swap back or the postRouteTraffic/on failure hooks roll back'],
        features: ['Environments with approvals and checks', 'Deployment strategies: runOnce, rolling, canary with lifecycle hooks', 'App Service deployment slots, auto-swap and swap with preview', 'Traffic routing percentage to slots (testing in production)', 'Deployment history and traceability per environment', 'Kubernetes manifest task with canary (SMI or pod-based) strategies'],
        ha: 'Slots run on the same App Service Plan instances (zone-redundant if the plan is); deploy to multiple regions in parallel stages behind Front Door.',
        security: 'Use environment approvals and branch control checks, workload identity federation service connections, and slot-sticky settings for secrets per environment.',
        cost: 'Included in Azure Pipelines parallel jobs; slots require Standard tier or higher and share plan resources.',
        interview: ['Slot swap performs warm-up on the source slot before switching routing - near-zero downtime', 'Sticky (slot) settings stay with the slot - e.g. prod connection strings', 'Environment checks are evaluated before a deployment job starts and are defined outside YAML (protected resources)', 'Swap back is the fastest rollback'],
        cli: 'az webapp deployment slot swap -g rg-app -n myapp-prod --slot staging --target-slot production\naz webapp traffic-routing set -g rg-app -n myapp-prod --distribution staging=10',
        iac: 'resource "azurerm_linux_web_app_slot" "staging" {\n  name           = "staging"\n  app_service_id = azurerm_linux_web_app.app.id\n  site_config {\n    application_stack { python_version = "3.12" }\n  }\n}'
      }
    }
  },
  {
    id: 'iac-native',
    category: 'IaC',
    anim: 'iac',
    icon: '📐',
    concept: 'Native Infrastructure as Code',
    summary: 'Declare infrastructure in versioned templates; the cloud engine computes the diff against current state and creates, updates or deletes resources in dependency order, with drift detection and rollback.',
    analogy: 'Like an architect blueprint handed to a builder: change the blueprint and the builder works out exactly what to add, modify or demolish.',
    clouds: {
      aws: {
        name: 'AWS CloudFormation and AWS CDK',
        tagline: 'Declarative stacks and code-first constructs that synthesize to CloudFormation',
        what: 'CloudFormation provisions stacks from JSON/YAML templates, tracking state server-side, ordering resources by dependencies and rolling back on failure. Change sets preview changes; StackSets deploy across accounts and regions. The AWS CDK lets you define infrastructure in TypeScript, Python, Java, Go or C# and synthesizes CloudFormation templates.',
        how: ['You author a template (or CDK app, which cdk synth turns into a template)', 'Create a change set to preview adds, modifications and replacements', 'CloudFormation builds a dependency graph and calls service APIs in order, in parallel where possible', 'On failure it rolls back to the last known good state (or pauses with disable-rollback)', 'Drift detection compares actual resource configuration to the template'],
        features: ['Change sets, stack policies, termination protection', 'StackSets with service-managed permissions across AWS Organizations', 'Nested stacks, modules, macros and Hooks (proactive policy checks)', 'Drift detection and resource import', 'IaC generator (scan existing resources into templates)', 'CDK constructs (L1/L2/L3), cdk diff, CDK Pipelines'],
        ha: 'Managed service; state is stored by AWS so there is no state file to lose. Use StackSets to stamp identical stacks across regions for DR.',
        security: 'Use stack service roles, Hooks or Guard rules for policy as code, termination protection on critical stacks, and no secrets in parameters (use dynamic references).',
        cost: 'Free for AWS resource types (charges apply for third-party/registry extension handler operations).',
        interview: ['Replacement vs update: some property changes (e.g. RDS identifier) replace the resource - always review change sets', 'UPDATE_ROLLBACK_FAILED and how to continue rollback or skip resources', 'CloudFormation vs Terraform: managed state and AWS-only vs multi-cloud and plan/state management', 'DeletionPolicy: Retain / Snapshot for stateful resources'],
        cli: 'aws cloudformation deploy --stack-name network --template-file vpc.yaml \\\n  --parameter-overrides Env=prod --capabilities CAPABILITY_NAMED_IAM --no-execute-changeset\ncdk diff && cdk deploy --require-approval broadening',
        iac: 'resource "aws_cloudformation_stack" "network" {\n  name          = "network"\n  template_body = file("vpc.yaml")\n  parameters    = { Env = "prod" }\n  capabilities  = ["CAPABILITY_NAMED_IAM"]\n}'
      },
      gcp: {
        name: 'Infrastructure Manager',
        tagline: 'Managed Terraform execution on Google Cloud',
        what: 'Infrastructure Manager (Infra Manager) is Google Cloud native IaC service that runs Terraform configurations for you: it stores state, executes plans/applies with Cloud Build under a service account and records revisions. Deployment Manager is deprecated (end of support March 2026) and Google recommends Infra Manager or Terraform directly; Config Connector offers a Kubernetes-native alternative.',
        how: ['You point Infra Manager to Terraform config in a Git repo or Cloud Storage', 'A preview runs terraform plan and stores the result', 'Applying creates a deployment revision executed by Cloud Build with a chosen service account', 'Terraform state is stored and locked by the service', 'Revisions and resources can be listed, audited and rolled forward/back by applying earlier configs'],
        features: ['Managed Terraform state and locking', 'Previews (plan) and deployment revisions', 'Execution with a dedicated service account via Cloud Build', 'Git or Cloud Storage as config source', 'Integration with Cloud Asset Inventory and audit logs', 'Alternatives: Terraform with GCS backend, Config Connector (KRM), Deployment Manager (deprecated)'],
        ha: 'Managed regional service with Google-hosted state; configs in Git allow redeploying in another region or project.',
        security: 'Use a least-privilege service account per deployment, store config in protected repos, and enforce org policy constraints plus policy validation in CI.',
        cost: 'Billed for Cloud Build execution minutes and storage used; the service itself has minimal cost.',
        interview: ['Deployment Manager is deprecated - Terraform is the de facto IaC on GCP', 'Terraform state on GCS supports locking natively; protect the bucket with versioning', 'Config Connector manages GCP resources as Kubernetes CRDs - good for GitOps', 'Use project factories / fabric modules for landing zones'],
        cli: 'gcloud infra-manager deployments apply projects/my-proj/locations/europe-west1/deployments/network \\\n  --service-account=projects/my-proj/serviceAccounts/infra@my-proj.iam.gserviceaccount.com \\\n  --git-source-repo=https://github.com/org/infra --git-source-directory=network --git-source-ref=main',
        iac: 'terraform {\n  backend "gcs" {\n    bucket = "my-proj-tfstate"\n    prefix = "network"\n  }\n}\n\nresource "google_storage_bucket" "tfstate" {\n  name                        = "my-proj-tfstate"\n  location                    = "EU"\n  uniform_bucket_level_access = true\n  versioning { enabled = true }\n}'
      },
      azure: {
        name: 'ARM templates and Bicep',
        tagline: 'Azure Resource Manager declarative deployments, with Bicep as the friendly DSL',
        what: 'Azure Resource Manager (ARM) deploys resources declaratively from JSON templates; Bicep is a concise DSL that transpiles to ARM JSON with modules, type safety and day-zero support for new resource types. Deployments target resource group, subscription, management group or tenant scope; what-if previews changes and Deployment Stacks manage lifecycles and deny settings.',
        how: ['You author main.bicep with parameters, resources and modules', 'Bicep compiles to an ARM JSON template', 'az deployment group what-if previews create/modify/delete', 'ARM resolves dependencies and deploys resources in parallel where possible (incremental mode by default)', 'Deployment history is recorded; Deployment Stacks can delete or detach unmanaged resources and block changes'],
        features: ['Bicep modules and the Bicep public registry / Azure Verified Modules', 'What-if operation', 'Deployment scopes: resource group, subscription, management group, tenant', 'Deployment Stacks with deny assignments', 'Template specs for sharing', 'Native state in Azure - no state file'],
        ha: 'ARM is a globally available control plane; templates in Git let you redeploy into a paired region for DR.',
        security: 'Use @secure() parameters and Key Vault references, deploy via pipelines with workload identity federation, and enforce Azure Policy alongside templates.',
        cost: 'Free.',
        interview: ['Incremental vs complete mode: complete deletes resources not in the template (dangerous)', 'Bicep has no state file - ARM is the source of truth, unlike Terraform', 'What-if can produce noise for some resource providers', 'Azure Verified Modules provide standardized Bicep and Terraform modules'],
        cli: 'az deployment group what-if -g rg-app --template-file main.bicep --parameters env=prod\naz deployment group create -g rg-app --template-file main.bicep --parameters env=prod',
        iac: 'resource "azurerm_resource_group_template_deployment" "app" {\n  name                = "app"\n  resource_group_name = azurerm_resource_group.app.name\n  deployment_mode     = "Incremental"\n  template_content    = file("main.json")\n  parameters_content  = jsonencode({ env = { value = "prod" } })\n}'
      }
    }
  },
  {
    id: 'backup-dr',
    category: 'Resilience',
    anim: 'backup',
    icon: '♻️',
    concept: 'Backup and Disaster Recovery',
    summary: 'Centralised, policy-driven backups across services plus replication and orchestrated failover of whole workloads to another zone or region, measured by RPO (data loss) and RTO (downtime).',
    analogy: 'Like insurance plus a spare house: backups are the photo album in a safe, DR is a furnished second home you can move into if the first one burns down.',
    clouds: {
      aws: {
        name: 'AWS Backup and AWS Elastic Disaster Recovery',
        tagline: 'Policy-based backups and block-level replication for fast recovery',
        what: 'AWS Backup centralizes backups for EC2, EBS, RDS/Aurora, DynamoDB, EFS, FSx, S3, EKS and more with backup plans, vaults, cross-region/cross-account copy and Vault Lock (WORM). Elastic Disaster Recovery (DRS) continuously replicates servers at block level into a low-cost staging area and launches recovery instances in minutes (RPO seconds, RTO minutes).',
        how: ['Backup plans define schedules, retention and lifecycle (cold storage) and select resources by tags', 'AWS Backup triggers service-native snapshots/backups and stores recovery points in a vault', 'Copy rules replicate recovery points to another region/account (logically air-gapped vault option)', 'DRS agents replicate disk writes continuously to a staging subnet in the recovery region', 'During failover, DRS launches recovery instances from the latest or point-in-time snapshot; failback reverses replication'],
        features: ['Backup plans, tag-based selection, Organizations backup policies', 'Vault Lock (compliance mode WORM) and logically air-gapped vaults', 'Cross-region and cross-account copies', 'Restore testing and Backup Audit Manager', 'DRS: continuous block replication, point-in-time recovery, drills without disruption', 'Supports on-prem and other-cloud servers as DRS sources'],
        ha: 'Backup is regional; copy to another region and account for isolation. DR strategies: backup/restore, pilot light, warm standby, multi-site active-active - choose by RPO/RTO and cost.',
        security: 'Separate backup account with Vault Lock, KMS keys per vault, deny delete via SCPs, and periodic restore testing to prove recoverability.',
        cost: 'AWS Backup bills per GB-month of backup storage (warm/cold) plus restores and copies; DRS bills per replicated server hour plus staging storage and compute during drills.',
        interview: ['RPO vs RTO and mapping the four DR strategies to them', 'Backups in the same account are not ransomware-safe - use cross-account, Vault Lock or air-gapped vaults', 'Untested backups do not count - automate restore testing', 'DRS vs pilot light: DRS keeps only replication servers running until failover'],
        cli: 'aws backup start-backup-job --backup-vault-name prod-vault \\\n  --resource-arn arn:aws:rds:eu-west-1:123456789012:cluster:orders \\\n  --iam-role-arn arn:aws:iam::123456789012:role/backup-role',
        iac: 'resource "aws_backup_plan" "daily" {\n  name = "daily-35d"\n  rule {\n    rule_name         = "daily"\n    target_vault_name = aws_backup_vault.prod.name\n    schedule          = "cron(0 3 * * ? *)"\n    lifecycle { delete_after = 35 }\n    copy_action {\n      destination_vault_arn = aws_backup_vault.dr.arn\n      lifecycle { delete_after = 35 }\n    }\n  }\n}\n\nresource "aws_backup_selection" "tagged" {\n  name         = "backup-tagged"\n  plan_id      = aws_backup_plan.daily.id\n  iam_role_arn = aws_iam_role.backup.arn\n  selection_tag {\n    type  = "STRINGEQUALS"\n    key   = "backup"\n    value = "daily"\n  }\n}'
      },
      gcp: {
        name: 'Backup and DR Service',
        tagline: 'Centralized, immutable backups for VMs, disks, databases and GKE',
        what: 'Google Cloud Backup and DR Service manages backups for Compute Engine VMs, Persistent Disks, Cloud SQL, AlloyDB, Filestore and other workloads using backup plans and backup vaults that are immutable and indelible (enforced retention), isolated from the source project. Backup for GKE protects cluster state and volumes. Cross-region DR uses regional replication features (regional PD async replication, Cloud SQL cross-region replicas).',
        how: ['You create a backup vault in a region with a minimum enforced retention', 'Backup plans define schedules and retention; you attach them to VMs, disks or databases', 'The service takes application-consistent backups into the vault, managed in a separate project', 'Vault immutability prevents deletion or shortening of retention, even by admins', 'Restores recreate resources in the same or a different project/region'],
        features: ['Backup vaults with enforced retention (immutable, indelible)', 'Backup plans for Compute Engine, disks, Cloud SQL, AlloyDB, Filestore', 'Management console for databases and file systems on VMs (Backup and DR appliance)', 'Backup for GKE (manifests and PV data)', 'Cross-project and cross-region restore', 'Persistent Disk Asynchronous Replication for low-RPO DR'],
        ha: 'Use multi-region or remote-region backup vaults for regional failure, combined with regional PDs/HA databases for zonal failure and async replication for low RPO.',
        security: 'Vaults live in a separate managed project; enforce retention, restrict vault IAM roles, and alert on backup failures via Cloud Monitoring.',
        cost: 'Billed per protected GiB and backup storage per month; snapshot-based options billed per snapshot storage.',
        interview: ['Immutable vaults are the ransomware answer - admins cannot delete backups before retention ends', 'Snapshots alone are not backups if they live in the same project with the same admins', 'Regional resources (regional PD, regional MIG, Cloud SQL HA) address zonal failure; backups/replicas address regional failure', 'Define RPO/RTO per tier and test restores regularly'],
        cli: 'gcloud backup-dr backup-vaults create prod-vault --location=europe-west1 \\\n  --backup-min-enforced-retention=30d\ngcloud backup-dr backup-plans create daily-vm --location=europe-west1 \\\n  --backup-vault=projects/my-proj/locations/europe-west1/backupVaults/prod-vault \\\n  --resource-type=compute.googleapis.com/Instance \\\n  --backup-rule=rule-id=daily,retention-days=30,recurrence=DAILY,backup-window-start=2,backup-window-end=6',
        iac: 'resource "google_backup_dr_backup_vault" "prod" {\n  location                                   = "europe-west1"\n  backup_vault_id                            = "prod-vault"\n  backup_minimum_enforced_retention_duration = "2592000s"\n}'
      },
      azure: {
        name: 'Azure Backup and Azure Site Recovery',
        tagline: 'Vault-based backup and orchestrated VM replication and failover',
        what: 'Azure Backup protects VMs, Managed Disks, SQL/SAP HANA in VMs, Azure Files, Blobs, AKS and PostgreSQL using Recovery Services vaults and Backup vaults, with soft delete, immutability and cross-region restore. Azure Site Recovery (ASR) continuously replicates VMs (Azure-to-Azure, VMware, Hyper-V, physical) to a secondary region and orchestrates failover with recovery plans.',
        how: ['A backup policy defines schedule and retention and is applied to protected items', 'Snapshots are taken (instant restore tier) then transferred to the vault', 'GRS vaults with Cross Region Restore allow restoring in the paired region', 'ASR replicates VM disk changes continuously to cache storage and replica disks in the target region', 'Recovery plans orchestrate ordered failover, scripts and test failovers into isolated VNets'],
        features: ['Recovery Services vaults and Backup vaults', 'Soft delete, immutable vaults, multi-user authorization (Resource Guard)', 'Cross Region Restore (GRS vaults)', 'Enhanced policy (multiple backups per day) for VMs', 'ASR: continuous replication, app-consistent recovery points, recovery plans', 'Test failover without impacting production'],
        ha: 'Use zone-redundant or geo-redundant vault storage and Cross Region Restore; use ASR for low RTO VM failover between regions, and native replication (SQL failover groups, Cosmos multi-region) for PaaS.',
        security: 'Enable immutability and soft delete, use Resource Guard (MUA) for critical operations, private endpoints for vaults, and Azure Policy to auto-enable backup.',
        cost: 'Azure Backup bills per protected instance plus backup storage (LRS/ZRS/GRS); ASR bills per protected instance per month plus replica storage and compute during failover.',
        interview: ['Backup vs Site Recovery: point-in-time restore vs continuous replication with low RTO', 'Always run test failovers into isolated networks', 'Immutable vault + MUA protects against rogue admins and ransomware', 'Vault storage redundancy cannot be changed after items are protected'],
        cli: 'az backup protection enable-for-vm -g rg-backup --vault-name rsv-prod --vm web-1 --policy-name DailyPolicy\naz backup protection backup-now -g rg-backup --vault-name rsv-prod --container-name web-1 --item-name web-1 --backup-management-type AzureIaasVM',
        iac: 'resource "azurerm_recovery_services_vault" "prod" {\n  name                = "rsv-prod"\n  location            = "westeurope"\n  resource_group_name = azurerm_resource_group.backup.name\n  sku                 = "Standard"\n  storage_mode_type   = "GeoRedundant"\n  cross_region_restore_enabled = true\n  soft_delete_enabled = true\n  immutability        = "Unlocked"\n}\n\nresource "azurerm_backup_protected_vm" "web" {\n  resource_group_name = azurerm_resource_group.backup.name\n  recovery_vault_name = azurerm_recovery_services_vault.prod.name\n  source_vm_id        = azurerm_linux_virtual_machine.web.id\n  backup_policy_id    = azurerm_backup_policy_vm.daily.id\n}'
      }
    }
  }
];
