window.QB = window.QB || [];
window.QB.push(
  {
    id: 'cicd-001',
    cat: 'cicd',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain the difference between Continuous Integration, Continuous Delivery and Continuous Deployment.',
    a: `<p><b>Continuous Integration (CI)</b>: every developer merges to mainline at least daily; each push triggers an automated build + fast tests (unit, lint, SAST) so integration problems surface within minutes, not at release time. Output is a <i>versioned, immutable artifact</i>.</p>
<p><b>Continuous Delivery (CD)</b>: every artifact that passes the pipeline is <i>releasable</i> — it has been deployed to production-like environments and passed integration/acceptance tests. The final push to production is a <b>business decision</b> (manual approval / button).</p>
<p><b>Continuous Deployment</b>: removes the human gate — every green change goes to production automatically, protected by progressive delivery (canary + automated analysis), feature flags and fast rollback.</p>
<table><tr><th></th><th>CI</th><th>Continuous Delivery</th><th>Continuous Deployment</th></tr>
<tr><td>Prod release</td><td>n/a</td><td>Manual approval</td><td>Automatic</td></tr>
<tr><td>Prerequisite</td><td>Trunk-based / short branches, fast tests</td><td>Env parity, artifact promotion</td><td>Very high test confidence, canary analysis, flags</td></tr></table>
<p>Key nuance: Continuous Deployment decouples <b>deploy</b> from <b>release</b> — code ships dark behind feature flags, and "release" is flipping a flag.</p>`,
    diagram: { title: 'CI -> CD -> Continuous Deployment', flow: ['Commit', 'Build + unit test', 'Artifact', 'Deploy staging', 'Approval gate?', 'Production'] },
    tips: ['Mention that Continuous Deployment requires decoupling deploy from release (feature flags).', 'Tie it to DORA metrics: deployment frequency, lead time, change failure rate, MTTR.'],
    followups: ['What would stop you from moving a team from Delivery to Deployment?', 'How do DORA metrics relate to these practices?'],
    tags: ['ci', 'cd', 'fundamentals', 'dora']
  },
  {
    id: 'cicd-002',
    cat: 'cicd',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design a CI/CD platform for an organisation with 50 microservices, 8 teams and Kubernetes in 3 environments (dev, staging, prod).',
    a: `<h4>Principles</h4>
<ul><li><b>Build once, promote many</b>: one immutable image per commit (tagged with git SHA, referenced by digest), promoted through envs — never rebuilt.</li>
<li><b>Paved road via templates</b>: a central pipeline library (GitLab CI <code>include</code> / GitHub reusable workflows / Jenkins shared library) versioned with semver, so 50 repos don't own 50 bespoke pipelines. Teams override only parameters.</li>
<li><b>CI push, CD pull</b>: CI builds/tests/publishes; deployment is GitOps (Argo CD) reading an env-config repo — clusters need no inbound credentials from CI.</li></ul>
<h4>Pipeline stages per service</h4>
<ol><li>Lint, unit tests, SAST (Semgrep/Sonar), secret scan (gitleaks) — target &lt; 10 min.</li>
<li>Build image (BuildKit/Kaniko, layer cache in registry), SBOM (Syft), vuln scan (Trivy, fail on CRITICAL with fix available), sign (cosign, keyless OIDC).</li>
<li>Push to registry; open PR / commit to <code>env-config/dev</code> bumping the image digest.</li>
<li>Argo CD syncs dev; contract tests (Pact) + smoke tests run as post-sync hooks.</li>
<li>Auto-promote to staging; integration/perf tests; then prod PR requiring approval (or auto with Argo Rollouts canary + Prometheus analysis).</li></ol>
<h4>Cross-cutting</h4>
<ul><li>Runners: ephemeral K8s pod runners with autoscaling; separate runner pools for prod-deploy jobs.</li>
<li>Auth: OIDC federation to cloud (no static keys); Vault/External Secrets for runtime secrets.</li>
<li>Admission control: Kyverno/Gatekeeper only admits signed images from the corporate registry.</li>
<li>Observability of the platform: DORA metrics, pipeline duration p50/p95, flaky-test rate per repo.</li>
<li>Independent deployability: services versioned independently; backward-compatible APIs (consumer-driven contracts) so no "release train" of 50 services.</li></ul>`,
    diagram: { title: '50-service delivery platform', flow: ['Git push', ['Test + SAST', 'Build + scan'], 'Sign + push image', 'Bump env-config', 'Argo CD sync', 'Canary + analysis'] },
    tips: ['Lead with "build once, promote the same digest" and templated pipelines — interviewers look for platform thinking, not one Jenkinsfile.', 'Mention independent deployability and contract testing; a 50-service release train is an anti-pattern.', 'Quantify: CI feedback under 10 minutes, lead time to prod under a day.'],
    followups: ['How do you roll out a breaking change in the shared pipeline template?', 'How do you handle a change that spans 3 services?'],
    tags: ['pipeline-design', 'microservices', 'gitops', 'platform']
  },
  {
    id: 'cicd-003',
    cat: 'cicd',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Describe Jenkins architecture and how you would run Jenkins agents on Kubernetes at scale.',
    a: `<p><b>Controller</b> (formerly master): schedules builds, holds config/job definitions/credentials, serves UI, stores build history in <code>JENKINS_HOME</code>. It should run <b>zero executors</b> — builds on the controller are a security and stability risk.</p>
<p><b>Agents</b>: execute steps; connect via inbound (JNLP/WebSocket) or SSH. Static VM agents waste capacity; dynamic agents scale to zero.</p>
<h4>Kubernetes plugin</h4>
<p>Each build gets an ephemeral pod: a <code>jnlp</code> container plus tool containers (maven, kaniko, kubectl). Pod is deleted after the build — clean workspace, no state drift.</p>
<pre>pipeline {
  agent {
    kubernetes {
      yaml '''
apiVersion: v1
kind: Pod
spec:
  serviceAccountName: jenkins-build
  containers:
  - name: maven
    image: maven:3.9-eclipse-temurin-21
    command: ['sleep','infinity']
    resources: { requests: { cpu: "1", memory: 2Gi } }
  - name: kaniko
    image: gcr.io/kaniko-project/executor:debug
    command: ['sleep','infinity']
'''
    }
  }
  stages {
    stage('Build') { steps { container('maven') { sh 'mvn -B verify' } } }
    stage('Image') { steps { container('kaniko') {
      sh '/kaniko/executor --destination=$REGISTRY/app:$GIT_COMMIT --cache=true'
    } } }
  }
}</pre>
<h4>Scaling and resilience</h4>
<ul><li>Controller as StatefulSet with PVC; JCasC (Configuration as Code) + Job DSL / seed jobs so the controller is reproducible from git.</li>
<li>Avoid Docker-in-Docker privileged pods; use Kaniko/BuildKit rootless.</li>
<li>Maven/npm cache on a shared PVC or remote cache (Artifactory proxy) — ephemeral pods otherwise re-download the world.</li>
<li>Large orgs: multiple controllers per business unit (or CloudBees Operations Center) — a single controller with 2000 jobs becomes a bottleneck (JVM heap, plugin upgrades blast radius).</li>
<li>Node pool for agents with cluster autoscaler / Karpenter, spot instances for CI pods.</li></ul>`,
    diagram: { title: 'Jenkins on Kubernetes', flow: ['Webhook', 'Controller queue', 'K8s plugin', 'Ephemeral agent pod', ['maven', 'kaniko'], 'Pod deleted'] },
    tips: ['Say "zero executors on the controller" and "JCasC" — signals production experience.', 'Mention plugin sprawl as Jenkins\'s main operational risk.'],
    followups: ['How do you upgrade Jenkins plugins safely?', 'How do you back up Jenkins?'],
    tags: ['jenkins', 'kubernetes', 'agents', 'jcasc']
  },
  {
    id: 'cicd-004',
    cat: 'cicd',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Declarative vs scripted Jenkins pipelines, and how do Jenkins shared libraries work?',
    a: `<table><tr><th></th><th>Declarative</th><th>Scripted</th></tr>
<tr><td>Syntax</td><td><code>pipeline { stages { ... } }</code>, opinionated structure</td><td>Groovy <code>node { }</code>, full language</td></tr>
<tr><td>Validation</td><td>Validated before run; <code>post</code>, <code>when</code>, <code>options</code>, restart from stage</td><td>Errors at runtime</td></tr>
<tr><td>Use</td><td>Default for 95% of pipelines</td><td>Complex dynamic logic (or inside <code>script { }</code> blocks)</td></tr></table>
<p>Both compile to the same CPS-transformed Groovy run on the controller — so heavy logic in Groovy loads the <b>controller</b>, not the agent. Do work in <code>sh</code> steps.</p>
<h4>Shared libraries</h4>
<pre>(repo) jenkins-lib/
  vars/standardPipeline.groovy   // global steps: call(Map cfg)
  src/org/acme/Docker.groovy     // classes
  resources/templates/pod.yaml   // libraryResource()</pre>
<pre>// Jenkinsfile in each of 50 repos
@Library('jenkins-lib@v3.2.0') _
standardPipeline(lang: 'java', deployTo: ['dev','staging'])</pre>
<ul><li>Pin library versions (tag) — <code>@main</code> means one bad commit breaks every pipeline at once.</li>
<li>Libraries configured as "trusted" (global) run outside the Groovy sandbox — protect that repo with code review like production code.</li>
<li>Unit test libraries with JenkinsPipelineUnit.</li></ul>`,
    tips: ['Point out that Groovy executes on the controller — keep logic in shell steps.', 'Version-pin the shared library and roll out via canary repos.'],
    followups: ['How would you test a change to a shared library before rolling it out to 200 repos?'],
    tags: ['jenkins', 'shared-library', 'groovy']
  },
  {
    id: 'cicd-005',
    cat: 'cicd',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do GitLab CI stages, rules, needs (DAG) and runners work? Show an efficient .gitlab-ci.yml.',
    a: `<ul><li><b>Stages</b>: ordered groups; by default a stage starts only after the entire previous stage succeeds.</li>
<li><b>needs</b>: turns the pipeline into a DAG — a job starts as soon as its listed dependencies finish, ignoring stage barriers. Also limits which artifacts are downloaded.</li>
<li><b>rules</b>: evaluated top-down, first match wins; replaces legacy <code>only/except</code>. Supports <code>if</code>, <code>changes</code>, <code>exists</code>, <code>when: manual|never|delayed</code>.</li>
<li><b>Runners</b>: shared/group/project; executors: Kubernetes (pod per job), Docker, shell. Select with <code>tags</code>. Use protected runners for deploy jobs (only run on protected branches).</li></ul>
<pre>stages: [build, test, package, deploy]

workflow:
  rules:
    - if: \$CI_PIPELINE_SOURCE == "merge_request_event"
    - if: \$CI_COMMIT_BRANCH == \$CI_DEFAULT_BRANCH
    - if: \$CI_COMMIT_TAG

build:
  stage: build
  image: maven:3.9-eclipse-temurin-21
  cache: { key: { files: [pom.xml] }, paths: [.m2/repository] }
  script: mvn -B -Dmaven.repo.local=.m2/repository package -DskipTests
  artifacts: { paths: [target/*.jar], expire_in: 1 day }

unit:
  stage: test
  needs: [build]
  script: mvn -B test
  artifacts: { reports: { junit: target/surefire-reports/*.xml } }

image:
  stage: package
  needs: [build]          # runs in parallel with unit tests
  image: { name: gcr.io/kaniko-project/executor:debug, entrypoint: [""] }
  script:
    - /kaniko/executor --context . --destination \$CI_REGISTRY_IMAGE:\$CI_COMMIT_SHORT_SHA

deploy_prod:
  stage: deploy
  needs: [unit, image]
  environment: production
  resource_group: production   # serialize deploys
  rules:
    - if: \$CI_COMMIT_BRANCH == \$CI_DEFAULT_BRANCH
      when: manual</pre>
<p>Other power tools: <code>include:</code> (templates/components), <code>extends</code>, <code>parallel:matrix</code>, parent-child pipelines (<code>trigger: include:</code>) for monorepos, <code>interruptible: true</code> to auto-cancel superseded MR pipelines.</p>`,
    diagram: { title: 'GitLab DAG with needs', flow: ['build', ['unit', 'image'], 'deploy_prod'] },
    tips: ['Explain that needs breaks stage barriers and cuts pipeline wall-time.', 'Mention resource_group to prevent concurrent deploys to the same env.'],
    followups: ['How do you avoid duplicate branch + MR pipelines?', 'What is the difference between cache and artifacts?'],
    tags: ['gitlab', 'dag', 'runners', 'rules']
  },
  {
    id: 'cicd-006',
    cat: 'cicd',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How does GitHub Actions OIDC federation to a cloud provider work, and why is it better than storing cloud keys as secrets?',
    a: `<p>GitHub's OIDC provider issues a short-lived signed JWT per job (claims: <code>repo</code>, <code>ref</code>, <code>environment</code>, <code>job_workflow_ref</code>, <code>sub</code>). The cloud trusts GitHub's issuer and exchanges the JWT for temporary credentials — <b>no long-lived keys exist to leak or rotate</b>.</p>
<pre>permissions:
  id-token: write
  contents: read
jobs:
  deploy:
    environment: prod
    runs-on: ubuntu-latest
    steps:
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789012:role/gha-deploy-prod
          aws-region: eu-west-1
      - run: aws sts get-caller-identity</pre>
<h4>Trust policy — the critical part is the sub condition</h4>
<pre>"Condition": {
  "StringEquals": {
    "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
    "token.actions.githubusercontent.com:sub": "repo:acme/payments:environment:prod"
  }
}</pre>
<ul><li><b>GCP</b>: Workload Identity Federation pool + provider with <code>attribute.repository</code> condition; <code>google-github-actions/auth</code> impersonates a service account.</li>
<li><b>Azure</b>: Entra app registration / user-assigned managed identity with federated credential matching <code>sub</code>; <code>azure/login</code> with client-id, tenant-id, subscription-id (no secret).</li></ul>
<p>Pitfall: wildcard subject like <code>repo:acme/*</code> lets <i>any</i> repo (or a fork-triggered workflow) assume the prod role. Scope to repo + environment (environments can require reviewers) or ref.</p>`,
    diagram: { title: 'GitHub OIDC to cloud', flow: ['Job requests JWT', 'GitHub OIDC issuer', 'Cloud STS validates', 'Check sub/aud claims', 'Temp credentials', 'Deploy'] },
    tips: ['Stress scoping the sub claim to repo + environment; wildcards are the classic misconfiguration.'],
    followups: ['How would you do the same from GitLab CI?', 'How do you limit which branch can deploy to prod?'],
    tags: ['github-actions', 'oidc', 'security', 'iam']
  },
  {
    id: 'cicd-007',
    cat: 'cicd',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you version artifacts and promote them across environments?',
    a: `<p><b>Rule: build once, deploy the same bytes everywhere.</b> Rebuilding per env breaks traceability and can pull different dependencies.</p>
<ul><li><b>Tag scheme</b>: immutable <code>app:1.14.2</code> (semver from release tag) and/or <code>app:git-3f9c2ab</code>; deploy by <b>digest</b> (<code>app@sha256:...</code>) — tags are mutable pointers.</li>
<li>Never deploy <code>:latest</code>; enable tag immutability in ECR / Artifact Registry / ACR.</li>
<li><b>Promotion</b> options:
<ol><li>GitOps: PR bumping the digest in <code>envs/staging/values.yaml</code> → <code>envs/prod</code>. Audit trail = git history.</li>
<li>Registry promotion: copy/retag between repos (<code>crane copy</code>, <code>gcloud artifacts docker tags add</code>, JFrog promote <code>dev-local → prod-local</code>), with prod registry only writable by the promotion job.</li></ol></li>
<li>Configuration is <b>separate</b> from the artifact: env-specific values injected at deploy (Helm values, ConfigMaps, secrets manager).</li>
<li>Attach provenance: SBOM, SLSA attestation, cosign signature; admission policy verifies before running in prod.</li></ul>
<pre>crane digest registry/app:git-3f9c2ab
# sha256:ab12...
yq -i '.image.digest = "sha256:ab12..."' envs/prod/payments/values.yaml</pre>`,
    diagram: { title: 'Artifact promotion', flow: ['Build once', 'Push app@sha256', 'dev', 'staging', 'prod', 'Same digest'] },
    tips: ['Say "deploy by digest, not tag" and "config separated from artifact".'],
    followups: ['How do you trace a running pod back to the commit and pipeline that built it?'],
    tags: ['artifacts', 'promotion', 'versioning', 'registry']
  },
  {
    id: 'cicd-008',
    cat: 'cicd',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What caching strategies do you use to speed up CI pipelines?',
    a: `<ul><li><b>Dependency cache</b> keyed on lockfile hash (<code>package-lock.json</code>, <code>pom.xml</code>, <code>go.sum</code>): exact hit restores fully; fallback key restores partial cache.</li>
<li><b>Docker layer cache</b>: order Dockerfile from least to most frequently changed (copy lockfile, install deps, then copy source). Use BuildKit <code>--cache-to/--cache-from type=registry</code> for ephemeral runners; <code>RUN --mount=type=cache,target=/root/.m2</code>.</li>
<li><b>Artifact proxy</b>: Nexus/Artifactory as pull-through cache — speeds builds and protects from upstream outages/rate limits (Docker Hub).</li>
<li><b>Build-system remote cache</b>: Bazel, Gradle build cache, Nx/Turborepo — skips unchanged targets entirely; huge in monorepos.</li>
<li><b>Test splitting/parallelism</b>: split by historical timing across N runners.</li></ul>
<pre># GitHub Actions
- uses: actions/cache@v4
  with:
    path: ~/.m2/repository
    key: m2-\${{ runner.os }}-\${{ hashFiles('**/pom.xml') }}
    restore-keys: m2-\${{ runner.os }}-</pre>
<p>Cache vs artifact: cache is a best-effort speed-up that may be missing; artifacts are required outputs passed between jobs. Never put secrets in caches; beware cache poisoning from untrusted PR branches (scope caches per branch/protected refs).</p>`,
    tips: ['Distinguish cache (best-effort) from artifacts (guaranteed) and mention cache poisoning.'],
    tags: ['caching', 'performance', 'docker', 'buildkit']
  },
  {
    id: 'cicd-009',
    cat: 'cicd',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Your main-branch pipeline fails ~15% of the time due to flaky tests and developers just click retry. How do you fix this?',
    a: `<h4>1. Measure</h4>
<ul><li>Collect JUnit reports centrally; a test is flaky if it both passed and failed on the same commit. Rank by failure frequency × pipeline cost.</li>
<li>Track a KPI: "main pipeline success rate" (target &gt; 95%) and "retry rate".</li></ul>
<h4>2. Contain (days)</h4>
<ul><li><b>Quarantine</b>: move known flaky tests to a non-blocking job with an owner ticket and SLA (e.g. fix or delete within 2 weeks).</li>
<li>Auto-retry only <i>individual tests</i> once (Surefire <code>rerunFailingTestsCount=1</code>, pytest-rerunfailures) and <b>report</b> them as flaky — don't hide them.</li>
<li>Block new flakiness: run new/changed tests N times in MR pipelines.</li></ul>
<h4>3. Root-cause common patterns</h4>
<ul><li>Time/sleep-based waits → poll with timeout; async ordering assumptions.</li>
<li>Shared state: test order dependence, shared DB, fixed ports → Testcontainers per job, random ports, transaction rollback.</li>
<li>External dependencies → mocks/contract tests; real calls only in a smaller e2e suite.</li>
<li>Resource starvation on CI runners → set CPU requests on runner pods; noisy neighbours.</li>
<li>Test pyramid inverted (too many UI e2e tests) → push coverage down.</li></ul>
<h4>4. Culture</h4>
<p>Flaky tests destroy trust: people ignore red builds and real regressions slip through. Make the flaky dashboard visible and make owning teams accountable.</p>`,
    tips: ['Quarantine with ownership and SLA, not blanket retries.', 'Explain why flakiness is dangerous: normalised red builds hide real failures.', 'Give concrete root causes (shared state, time, ordering).'],
    followups: ['How do you detect flakiness automatically?'],
    tags: ['flaky-tests', 'testing', 'reliability']
  },
  {
    id: 'cicd-010',
    cat: 'cicd',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What are quality gates and how do you integrate SonarQube into a pipeline?',
    a: `<p>A <b>quality gate</b> is a pass/fail policy evaluated in the pipeline that blocks a merge or promotion. Examples: coverage on new code &ge; 80%, zero new blocker/critical issues, no new security hotspots unreviewed, duplications &lt; 3%, no CRITICAL CVEs with fixes, license policy.</p>
<p><b>SonarQube "Clean as You Code"</b>: gate on <i>new code</i> only — legacy debt doesn't block teams, but nothing gets worse.</p>
<pre>sonar:
  stage: test
  image: sonarsource/sonar-scanner-cli
  variables:
    SONAR_HOST_URL: https://sonar.acme.internal
    GIT_DEPTH: 0              # full history for blame / new-code detection
  script:
    - sonar-scanner -Dsonar.projectKey=payments
        -Dsonar.qualitygate.wait=true
        -Dsonar.coverage.jacoco.xmlReportPaths=target/site/jacoco/jacoco.xml
  rules:
    - if: \$CI_PIPELINE_SOURCE == "merge_request_event"</pre>
<ul><li><code>sonar.qualitygate.wait=true</code> makes the job poll the server and fail if the gate is red (Jenkins: <code>waitForQualityGate</code> with webhook).</li>
<li>MR decoration posts issues inline on the merge request.</li>
<li>Coverage must be produced by the test job (JaCoCo) and passed as artifact.</li>
<li>Gates belong in multiple places: MR (code), image (Trivy/Grype), deploy (policy: signed image, no root), post-deploy (SLO canary analysis).</li></ul>`,
    tips: ['Mention gating on new code only, so legacy debt does not block delivery.'],
    tags: ['sonarqube', 'quality-gates', 'sast']
  },
  {
    id: 'cicd-011',
    cat: 'cicd',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What is GitOps? Compare Argo CD and Flux, and explain push vs pull deployment models.',
    a: `<p><b>GitOps principles</b> (OpenGitOps): declarative desired state, versioned and immutable in git, <b>pulled</b> automatically by agents, <b>continuously reconciled</b> (drift is corrected).</p>
<table><tr><th>Push (CI deploys)</th><th>Pull (GitOps agent)</th></tr>
<tr><td>CI runner holds cluster credentials (kubeconfig) — big blast radius</td><td>Agent inside cluster; CI never touches the cluster</td></tr>
<tr><td>Drift is not detected after deploy</td><td>Continuous reconciliation, drift alerts / self-heal</td></tr>
<tr><td>Simple, works for anything (VMs, serverless)</td><td>Kubernetes-centric; needs config repo design</td></tr>
<tr><td>Cluster API must be reachable from CI</td><td>Works for private clusters (outbound only)</td></tr></table>
<table><tr><th></th><th>Argo CD</th><th>Flux v2</th></tr>
<tr><td>UX</td><td>Rich UI, app tree, diff view, SSO/RBAC projects</td><td>CLI/CRD-first, no native UI (Weave GitOps/Capacitor)</td></tr>
<tr><td>Model</td><td>Application / ApplicationSet CRDs</td><td>GitRepository, Kustomization, HelmRelease controllers</td></tr>
<tr><td>Multi-cluster</td><td>Hub-and-spoke from one Argo</td><td>Typically Flux per cluster</td></tr>
<tr><td>Extras</td><td>Sync waves/hooks, Argo Rollouts</td><td>Image automation controllers, Flagger</td></tr></table>
<pre>apiVersion: argoproj.io/v1alpha1
kind: Application
metadata: { name: payments-prod, namespace: argocd }
spec:
  project: payments
  source:
    repoURL: https://git.acme.com/platform/env-config.git
    path: envs/prod/payments
    targetRevision: main
  destination: { server: https://kubernetes.default.svc, namespace: payments }
  syncPolicy:
    automated: { prune: true, selfHeal: true }
    syncOptions: [CreateNamespace=true]</pre>
<p>Separate <b>app source repo</b> from <b>env config repo</b> so CI commits to config don't retrigger app builds and access control differs.</p>`,
    diagram: { title: 'GitOps pull model', flow: ['CI builds image', 'PR to config repo', 'Merge', 'Argo CD detects', 'Reconcile cluster', 'Self-heal drift'] },
    tips: ['Security argument: no cluster credentials in CI.', 'Mention ApplicationSets for many clusters/services.'],
    followups: ['How do you manage secrets in a GitOps repo?', 'How do you promote between environments in GitOps?'],
    tags: ['gitops', 'argocd', 'flux', 'kubernetes']
  },
  {
    id: 'cicd-012',
    cat: 'cicd',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How do you handle secrets in CI/CD pipelines and in GitOps?',
    a: `<h4>Pipeline secrets</h4>
<ul><li><b>Prefer no secrets</b>: OIDC federation to clouds, registries and Vault (JWT auth) gives short-lived credentials per job.</li>
<li>When unavoidable: CI secret store with masking + protection (only on protected branches/environments), never in repo or image layers, never <code>echo</code>ed, no <code>set -x</code>.</li>
<li>Vault: <code>vault write auth/jwt/login role=ci jwt=\$CI_JOB_JWT_V2</code> (GitLab <code>id_tokens</code>) → dynamic DB creds with 1 h TTL.</li>
<li>Untrusted fork PRs must not get secrets (GitHub <code>pull_request</code> vs dangerous <code>pull_request_target</code>).</li>
<li>Scan: gitleaks/trufflehog pre-commit and in CI; rotate immediately on leak (git history rewrite is not enough).</li></ul>
<h4>GitOps / runtime secrets</h4>
<table><tr><th>Approach</th><th>How</th><th>Trade-off</th></tr>
<tr><td>External Secrets Operator</td><td>CRD references secret in AWS SM / GCP SM / Key Vault / Vault; operator syncs to K8s Secret</td><td>Source of truth outside git; best for enterprises</td></tr>
<tr><td>Sealed Secrets</td><td>Encrypt with cluster public key; commit SealedSecret</td><td>Simple; key per cluster, rotation is manual</td></tr>
<tr><td>SOPS + KMS</td><td>Encrypted values in git; Flux/Argo plugin decrypts</td><td>Diffable; KMS IAM controls decrypt</td></tr>
<tr><td>CSI Secrets Store</td><td>Mount secret as volume directly from provider</td><td>No K8s Secret object (unless sync enabled)</td></tr></table>
<p>Also: enable etcd encryption at rest (KMS), RBAC limiting <code>get secrets</code>, and workload identity (IRSA / GKE WI / Azure WI) so pods fetch secrets without static creds.</p>`,
    tips: ['Lead with "eliminate secrets via OIDC/workload identity", then the fallback options.', 'Mention the pull_request_target / fork PR risk.'],
    tags: ['secrets', 'vault', 'external-secrets', 'security']
  },
  {
    id: 'cicd-013',
    cat: 'cicd',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How do you design CI pipelines for a large monorepo so that every commit does not build everything?',
    a: `<ul><li><b>Change detection</b>: compute affected projects from the diff against merge-base. Simple: path filters (<code>rules:changes</code>, GitHub <code>paths</code>, <code>dorny/paths-filter</code>). Correct: dependency-graph aware tools — Bazel (<code>bazel query 'rdeps(//..., set(changed))'</code>), Nx affected, Turborepo, Pants, Gradle.</li>
<li><b>Dynamic child pipelines</b>: a generator job emits YAML for only affected services.
<pre>generate:
  script: ./ci/affected.sh \$CI_MERGE_REQUEST_DIFF_BASE_SHA &gt; child.yml
  artifacts: { paths: [child.yml] }
run-affected:
  needs: [generate]
  trigger:
    include: [{ artifact: child.yml, job: generate }]
    strategy: depend</pre></li>
<li><b>Remote build cache + hermetic builds</b>: unchanged targets are cache hits (Bazel remote cache / BuildBuddy, Gradle cache, Nx Cloud) — reduces 40 min builds to minutes.</li>
<li><b>Shared libraries</b> change → all dependents rebuild; that's correct, not a bug. Mitigate with sharding.</li>
<li><b>Merge queue</b> (GitHub merge queue, GitLab merge trains) so main stays green with high commit volume.</li>
<li><b>CODEOWNERS</b> per directory for review routing; per-service deploy pipelines still independent.</li>
<li>Safety nets: periodic full build (nightly) to catch missed edges in path-based detection; shallow clones + sparse checkout for speed.</li></ul>
<p>Trade-off: path filters are cheap but miss transitive deps (lib change doesn't rebuild consumers) — fine for &lt; 20 projects with few shared libs; beyond that adopt a graph-aware build tool.</p>`,
    diagram: { title: 'Monorepo affected builds', flow: ['Diff vs merge-base', 'Dependency graph', 'Affected targets', 'Remote cache check', 'Build only misses', 'Merge queue'] },
    tips: ['Contrast path filters vs graph-aware tools and explain the transitive dependency miss.', 'Mention merge queues/trains for keeping main green.'],
    tags: ['monorepo', 'bazel', 'nx', 'pipeline-design']
  },
  {
    id: 'cicd-014',
    cat: 'cicd',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How do you secure the CI/CD pipeline itself (software supply chain security)?',
    a: `<p>The pipeline has write access to production — it is a prime target (SolarWinds, Codecov, tj-actions/changed-files 2025 compromise).</p>
<h4>Source</h4><ul><li>Branch protection, required reviews, CODEOWNERS on pipeline files and IaC, signed commits.</li><li>Pipeline definitions for prod deploys come from protected templates, not editable per MR.</li></ul>
<h4>Build</h4><ul><li>Ephemeral, isolated runners; no privileged Docker; separate runner pools for untrusted MRs vs prod deploys.</li>
<li>Pin third-party actions/images by <b>commit SHA / digest</b>, not tags (<code>uses: actions/checkout@b4ffde6...</code>); Dependabot/Renovate to update.</li>
<li>Least-privilege tokens: GitHub <code>permissions:</code> default read-only; GitLab job token allowlist.</li>
<li>Dependency pinning via lockfiles, private proxy registry, typosquat/dependency-confusion protection (scoped namespaces).</li></ul>
<h4>Artifact</h4><ul><li>SBOM (Syft/CycloneDX), vuln scan, <b>sign</b> with cosign/Sigstore, SLSA provenance attestation (target SLSA L3: hardened, isolated build).</li></ul>
<h4>Deploy</h4><ul><li>Admission control (Kyverno/Gatekeeper/Binary Authorization on GKE) verifies signature and provenance; deny unsigned.</li><li>OIDC short-lived creds; environment protection rules with required approvers; audit logs shipped to SIEM.</li></ul>
<pre>cosign sign --yes registry/app@sha256:ab12...
cosign verify registry/app@sha256:ab12... \\
  --certificate-identity-regexp 'https://github.com/acme/.*' \\
  --certificate-oidc-issuer https://token.actions.githubusercontent.com</pre>`,
    diagram: { title: 'Supply chain controls', flow: ['Protected source', 'Hermetic build', 'SBOM + scan', 'Sign + attest', 'Admission verify', 'Run'] },
    tips: ['Reference SLSA levels and signing/verification end to end.', 'Mention pinning actions by SHA, with a real compromise as an example.'],
    followups: ['What is SLSA level 3 and how would you reach it?'],
    tags: ['security', 'supply-chain', 'slsa', 'cosign']
  },
  {
    id: 'cicd-015',
    cat: 'cicd',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Pipelines that used to take 12 minutes now take 45 minutes. How do you investigate and fix it?',
    a: `<ol><li><b>Find where time goes</b>: compare job durations over time (GitLab CI analytics, Jenkins Pipeline Stage View, GitHub Actions usage metrics / OpenTelemetry CI exporters). Is it queue time (waiting for runner) or execution time?</li>
<li><b>Queue time high</b> → runner capacity: autoscaler limits, K8s node pool max, spot interruptions, concurrency limits; pods pending due to resource requests. Fix: scale runners, right-size requests.</li>
<li><b>Execution time high</b>, check:
<ul><li>Cache misses (key changed? cache backend slow? runner moved to new cluster without shared cache?).</li>
<li>Docker layer cache lost on ephemeral runners → registry cache.</li>
<li>Dependency downloads from internet throttled (Docker Hub rate limit, Maven Central) → proxy.</li>
<li>Test suite growth — slowest tests report; parallelize/shard; move e2e to post-merge.</li>
<li>Serial stages that could be DAG (<code>needs</code>).</li>
<li>Full git clone of a big repo → <code>GIT_DEPTH</code>/shallow + sparse checkout.</li></ul></li>
<li><b>Prevent regression</b>: alert on p95 pipeline duration; budget (e.g. MR pipeline &lt; 15 min) owned by platform team.</li></ol>`,
    tips: ['Separate queue time from execution time first — it splits the problem in half.', 'Use data (stage-level timing trends), not guesses.'],
    tags: ['performance', 'troubleshooting', 'runners']
  },
  {
    id: 'cicd-016',
    cat: 'cicd',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'How do you promote changes between environments in a GitOps setup, and how do you structure the config repo?',
    a: `<h4>Avoid branch-per-environment</h4>
<p>dev/staging/prod branches drift, merges become cherry-pick nightmares and diffs between envs are hard to see. Prefer <b>directory-per-environment on a single main branch</b>.</p>
<pre>env-config/
  base/payments/            # Kustomize base or Helm chart reference
  envs/
    dev/payments/kustomization.yaml     # image digest, replicas: 1
    staging/payments/kustomization.yaml
    prod-eu/payments/kustomization.yaml
    prod-us/payments/kustomization.yaml
  clusters/prod-eu/apps.yaml           # ApplicationSet generators</pre>
<h4>Promotion flow</h4>
<ol><li>CI pushes image; bot commits digest to <code>envs/dev</code> (auto-merge).</li>
<li>After dev smoke tests pass, bot opens PR copying the digest to <code>envs/staging</code>.</li>
<li>Prod PR requires CODEOWNERS approval (or auto-merge when staging SLO checks pass); deploy prod-eu first, then prod-us (wave).</li></ol>
<p>Tools: Argo CD Image Updater / Flux image automation for dev; Kargo (Akuity) or Telefonistka for promotion pipelines; plain CI with <code>kustomize edit set image</code>.</p>
<pre>cd envs/staging/payments
kustomize edit set image payments=registry/payments@sha256:ab12...
git commit -am "promote payments ab12 to staging" &amp;&amp; git push</pre>
<p>Rollback = <code>git revert</code> of the promotion commit (Argo syncs back). Disable auto-sync rollback loops: if you do an emergency <code>argocd app rollback</code>, auto-sync must be paused or git will reconcile forward again.</p>`,
    diagram: { title: 'GitOps promotion', flow: ['Image digest', 'envs/dev (auto)', 'Smoke tests', 'PR envs/staging', 'Approval', 'envs/prod waves'] },
    tips: ['Argue against branch-per-env with reasons.', 'Mention rollback via git revert and the auto-sync pitfall.'],
    tags: ['gitops', 'promotion', 'kustomize', 'argocd']
  },
  {
    id: 'cicd-017',
    cat: 'cicd',
    level: 'senior',
    cloud: 'aws',
    scenario: false,
    q: 'How would you build a CI/CD pipeline on native AWS services and when would you choose it over GitLab/GitHub/Jenkins?',
    a: `<ul><li><b>CodeCommit</b> is closed to new customers (since 2024) — source is usually GitHub/GitLab via <b>CodeConnections</b> (formerly CodeStar Connections).</li>
<li><b>CodeBuild</b>: managed build containers defined by <code>buildspec.yml</code>; can also act as a self-hosted GitHub Actions runner.</li>
<li><b>CodeDeploy</b>: deploys to EC2/ASG (in-place or blue/green), ECS (blue/green with traffic shifting via ALB: <code>Canary10Percent5Minutes</code>, <code>Linear10PercentEvery1Minute</code>), Lambda (alias traffic shifting) with CloudWatch alarm-based automatic rollback.</li>
<li><b>CodePipeline</b>: orchestration, manual approval actions, cross-account deploys via assumed roles and KMS-encrypted artifact bucket.</li></ul>
<pre>version: 0.2
phases:
  pre_build:
    commands:
      - aws ecr get-login-password | docker login --username AWS --password-stdin \$ECR
  build:
    commands:
      - docker build -t \$ECR/app:\$CODEBUILD_RESOLVED_SOURCE_VERSION .
      - docker push \$ECR/app:\$CODEBUILD_RESOLVED_SOURCE_VERSION
      - printf '[{"name":"app","imageUri":"%s"}]' \$ECR/app:\$CODEBUILD_RESOLVED_SOURCE_VERSION &gt; imagedefinitions.json
artifacts:
  files: [imagedefinitions.json, appspec.yaml, taskdef.json]</pre>
<p><b>Choose native</b> when: AWS-only workloads, need IAM-native auth with no external runners, ECS/Lambda blue-green with alarm rollback out of the box, compliance wants everything in-account. <b>Choose GitLab/GitHub</b> for developer experience, multi-cloud, richer ecosystem and MR integration. Common hybrid: GitHub Actions for CI + OIDC, CodeDeploy or Argo CD for CD.</p>`,
    tips: ['Mention CodeCommit deprecation for new customers — shows current knowledge.', 'Explain cross-account deployment with roles and a KMS key on the artifact bucket.'],
    tags: ['aws', 'codepipeline', 'codebuild', 'codedeploy']
  },
  {
    id: 'cicd-018',
    cat: 'cicd',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'A developer accidentally committed an AWS access key to a public GitHub repo 20 minutes ago. Walk through your response.',
    a: `<ol><li><b>Revoke first, clean later</b>: deactivate and delete the key immediately (<code>aws iam update-access-key --status Inactive</code> then <code>delete-access-key</code>). Bots scrape GitHub within <i>seconds</i>; assume it is compromised. (AWS may already have attached the <code>AWSCompromisedKeyQuarantine</code> policy.)</li>
<li><b>Assess blast radius</b>: what policies did the principal have? Query CloudTrail for the key ID since the commit time:
<pre>aws cloudtrail lookup-events \\
  --lookup-attributes AttributeKey=AccessKeyId,AttributeValue=AKIA... \\
  --start-time 2026-12-07T09:00:00Z</pre>
Look for RunInstances in odd regions (crypto mining), new IAM users/keys, S3 GetObject bursts, disabled CloudTrail/GuardDuty.</li>
<li><b>Contain</b>: delete attacker-created resources/users/keys, check all regions, review GuardDuty findings, billing anomalies.</li>
<li><b>Clean the repo</b>: rewrite history (<code>git filter-repo</code> / BFG), force-push, ask GitHub to purge cached views — but rotation is what actually matters; forks and clones keep the secret.</li>
<li><b>Communicate</b>: security incident ticket, notify security team, compliance if data accessed.</li>
<li><b>Prevent</b> (postmortem actions): eliminate long-lived IAM user keys (SSO + OIDC for CI), GitHub push protection + secret scanning, pre-commit gitleaks, SCP denying <code>iam:CreateAccessKey</code> outside break-glass, budget alarms.</li></ol>`,
    diagram: { title: 'Leaked credential response', flow: ['Revoke key', 'CloudTrail audit', 'Contain + cleanup', 'Purge history', 'Notify', 'Prevent recurrence'] },
    tips: ['Order matters: revoke before history rewrite.', 'Mention that bots exploit leaked keys within minutes, and CloudTrail investigation.', 'End with systemic prevention, not just "be careful".'],
    tags: ['security', 'incident', 'secrets', 'aws']
  }
);
window.QB.push(
  {
    id: 'deployment-001',
    cat: 'deployment',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Compare recreate, rolling, blue-green, canary, A/B and shadow deployments.',
    a: `<table><tr><th>Strategy</th><th>How</th><th>Pros</th><th>Cons</th></tr>
<tr><td>Recreate</td><td>Stop all v1, start v2</td><td>Simple; no version mixing</td><td>Downtime</td></tr>
<tr><td>Rolling</td><td>Replace instances in batches (maxSurge/maxUnavailable)</td><td>No extra capacity, K8s default</td><td>v1+v2 coexist; slow rollback; no traffic control</td></tr>
<tr><td>Blue-green</td><td>Full v2 stack beside v1; switch router</td><td>Instant switch &amp; rollback; test green before switch</td><td>2x capacity; DB/state must be compatible; all users at once</td></tr>
<tr><td>Canary</td><td>Shift 1% → 5% → 25% → 100% with metric checks</td><td>Limits blast radius; data-driven</td><td>Needs traffic splitting + good metrics; slower</td></tr>
<tr><td>A/B test</td><td>Route by user attribute to variants</td><td>Business experiments</td><td>Product tool, not a deployment safety mechanism</td></tr>
<tr><td>Shadow / dark</td><td>Mirror real traffic to v2, discard responses</td><td>Test with prod load, zero user impact</td><td>Side effects (writes, emails, payments) must be stubbed; 2x load</td></tr></table>
<pre># Kubernetes rolling update tuning
strategy:
  type: RollingUpdate
  rollingUpdate: { maxSurge: 25%, maxUnavailable: 0 }
minReadySeconds: 10</pre>
<p>Rolling updates are only safe with correct <b>readiness probes</b>, <b>preStop hook + graceful shutdown</b> (drain connections before SIGTERM kills the pod) and PodDisruptionBudgets.</p>`,
    diagram: { title: 'Canary progression', flow: ['v2 at 1%', 'Analyze metrics', '10%', '50%', '100%', 'Retire v1'] },
    tips: ['Distinguish A/B (business experiment) from canary (risk reduction).', 'Mention shadow traffic side effects on writes.'],
    tags: ['deployment-strategies', 'canary', 'blue-green', 'rolling']
  },
  {
    id: 'deployment-002',
    cat: 'deployment',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'A production deploy just finished and the error rate jumped from 0.2% to 5%. What do you do?',
    a: `<h4>First 5 minutes: mitigate, don't debug</h4>
<ol><li><b>Correlate</b>: does the spike start exactly at the deploy time? Is it only on new pods (<code>version</code> label in metrics)? Check if anything else changed (config, flag flips, dependency incident).</li>
<li><b>Roll back</b> immediately if correlated — rollback is the cheapest, safest mitigation. Don't "fix forward" under pressure unless rollback is impossible (e.g. irreversible migration).
<pre>kubectl argo rollouts abort payments     # canary: traffic back to stable
kubectl rollout undo deploy/payments     # plain Deployment
git revert &lt;promotion-commit&gt;           # GitOps (pause auto-sync if using argocd app rollback)</pre></li>
<li>If a feature flag guards the change, turning it off is even faster.</li>
<li><b>Declare an incident</b> if SLO impact is significant: incident commander, comms channel, status page.</li></ol>
<h4>After mitigation</h4>
<ul><li>Confirm recovery in metrics (error rate back to baseline, error budget burn).</li>
<li>Investigate with logs/traces of failing requests on v2: which endpoints, which status codes (5xx vs 4xx), which downstreams.</li>
<li>Freeze further deploys of that service until understood.</li>
<li>Blameless postmortem: why didn't the pipeline catch it? Why did 100% of users get it — was there no canary? Action items: automated canary analysis with rollback, better tests, alerting on per-version error rates.</li></ul>`,
    diagram: { title: 'Bad deploy response', flow: ['Alert fires', 'Correlate w/ deploy', 'Rollback / flag off', 'Verify recovery', 'Root cause', 'Postmortem'] },
    tips: ['Say "mitigate first, root cause later" — rollback before debugging.', 'Mention checking whether errors are isolated to new-version pods.', 'Close with how to prevent it: automated canary analysis.'],
    followups: ['What if the deploy included a DB migration that cannot be rolled back?'],
    tags: ['incident', 'rollback', 'canary']
  },
  {
    id: 'deployment-003',
    cat: 'deployment',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How do you perform zero-downtime database schema migrations (expand/contract)?',
    a: `<p>During any rolling/canary/blue-green deploy, <b>old and new code run simultaneously against the same database</b>. Every schema change must be compatible with both N and N+1. Hence <b>expand → migrate → contract</b> across multiple releases.</p>
<h4>Example: rename column <code>name</code> → <code>full_name</code></h4>
<ol><li><b>Expand</b> (release 1): <code>ALTER TABLE users ADD COLUMN full_name text NULL;</code> Code writes to both columns, reads old.</li>
<li><b>Backfill</b>: batched job (<code>UPDATE ... WHERE id BETWEEN x AND y</code>, 1–10k rows per batch, throttled) to avoid long locks and replication lag.</li>
<li><b>Switch reads</b> (release 2): code reads <code>full_name</code>, still dual-writes.</li>
<li><b>Contract</b> (release 3, after rollback window): stop writing <code>name</code>, then <code>DROP COLUMN name</code>.</li></ol>
<h4>Rules</h4>
<ul><li>Never in one release: rename/drop column, change type, add NOT NULL without default.</li>
<li>Postgres: <code>CREATE INDEX CONCURRENTLY</code>; add constraint <code>NOT VALID</code> then <code>VALIDATE CONSTRAINT</code>; set <code>lock_timeout = '5s'</code> so DDL fails fast instead of queueing behind a long transaction and blocking all traffic.</li>
<li>MySQL: online DDL / gh-ost / pt-online-schema-change for big tables.</li>
<li>Migrations run as a separate pipeline step (K8s Job / Argo PreSync hook) with tools like Flyway/Liquibase, versioned with the app, idempotent, forward-only.</li>
<li>Rollback of app code is safe because the schema is backward compatible; rolling back schema is rarely done — fix forward.</li></ul>`,
    diagram: { title: 'Expand / contract', flow: ['Add new column', 'Dual write', 'Backfill batches', 'Read new column', 'Stop old writes', 'Drop old column'] },
    tips: ['Key insight: old and new code run against the same schema simultaneously.', 'Mention lock_timeout and CONCURRENTLY — real production experience.'],
    followups: ['How do you handle migrations in blue-green where green needs a different schema?'],
    tags: ['database', 'migrations', 'zero-downtime', 'expand-contract']
  },
  {
    id: 'deployment-004',
    cat: 'deployment',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How does Argo Rollouts (or Flagger) automate canary analysis? Show an example.',
    a: `<p>Argo Rollouts replaces the Deployment with a <code>Rollout</code> CRD that controls ReplicaSets and traffic weights (via Istio, NGINX, ALB, Gateway API, SMI). <code>AnalysisTemplates</code> query Prometheus/Datadog/CloudWatch during steps; failure triggers <b>automatic abort and rollback</b>.</p>
<pre>apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata: { name: payments }
spec:
  replicas: 10
  strategy:
    canary:
      canaryService: payments-canary
      stableService: payments-stable
      trafficRouting: { istio: { virtualService: { name: payments } } }
      analysis:
        templates: [{ templateName: success-rate }]
        startingStep: 1
      steps:
        - setWeight: 5
        - pause: { duration: 5m }
        - setWeight: 25
        - pause: { duration: 10m }
        - setWeight: 50
        - pause: { duration: 10m }
---
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata: { name: success-rate }
spec:
  metrics:
    - name: success-rate
      interval: 1m
      failureLimit: 2
      successCondition: result[0] &gt;= 0.99
      provider:
        prometheus:
          address: http://prometheus:9090
          query: |
            sum(rate(http_requests_total{app="payments",role="canary",code!~"5.."}[2m]))
            / sum(rate(http_requests_total{app="payments",role="canary"}[2m]))</pre>
<ul><li>Also gate on latency p99 and compare canary vs stable (relative) rather than absolute thresholds to avoid false positives from global incidents.</li>
<li>Low traffic services: 5% of 2 rps gives no statistical signal — use longer pauses, synthetic load, or header-based canary.</li>
<li><b>Flagger</b> is the Flux-ecosystem equivalent: keeps a normal Deployment and creates <code>-primary</code>/<code>-canary</code> copies, with built-in request-success-rate and duration metrics and webhooks for load tests.</li></ul>`,
    diagram: { title: 'Automated canary', flow: ['setWeight 5%', 'AnalysisRun', ['Pass: promote', 'Fail: abort'], '25% / 50%', 'Full promotion'] },
    tips: ['Mention comparing canary vs stable and the low-traffic statistical problem.'],
    tags: ['argo-rollouts', 'flagger', 'canary', 'progressive-delivery']
  },
  {
    id: 'deployment-005',
    cat: 'deployment',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do feature flags change your deployment strategy, and what are the risks?',
    a: `<p>Feature flags <b>decouple deploy from release</b>: code ships to prod disabled (dark), then is enabled gradually by user segment, percentage, region or tenant — and turned off in seconds without a deploy.</p>
<h4>Flag types</h4>
<ul><li><b>Release toggles</b> — short-lived, remove after rollout.</li>
<li><b>Ops toggles / kill switches</b> — long-lived; disable expensive features under load.</li>
<li><b>Experiment toggles</b> — A/B tests.</li>
<li><b>Permission toggles</b> — entitlement per customer.</li></ul>
<p>Tools: LaunchDarkly, Unleash, Flagsmith, AWS AppConfig, OpenFeature SDK standard for vendor neutrality.</p>
<h4>Risks and controls</h4>
<ul><li><b>Flag debt</b>: combinatorial explosion of untested paths. Each flag gets an owner and expiry; lint/CI fails on stale flags.</li>
<li>Flag changes are production changes: audit log, approvals for prod, and they must show up in incident timelines (Knight Capital lost $440M partly due to repurposed flag code).</li>
<li>Evaluation must be local/cached — flag service outage must not take down the app (safe defaults).</li>
<li>Test both on and off states in CI.</li></ul>`,
    tips: ['Use the phrase "decouple deploy from release" and mention flag debt and safe defaults.'],
    tags: ['feature-flags', 'progressive-delivery', 'release']
  },
  {
    id: 'deployment-006',
    cat: 'deployment',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What rollback strategies exist and when is rolling back not possible?',
    a: `<ul><li><b>Redeploy previous artifact</b> (immutable versioned images make this trivial): <code>kubectl rollout undo</code>, <code>helm rollback payments 41</code>, GitOps <code>git revert</code>.</li>
<li><b>Traffic switch</b>: blue-green flip back; canary abort sends 100% to stable — seconds.</li>
<li><b>Feature flag off</b>: fastest, no deploy.</li>
<li><b>Roll forward</b>: hotfix through the pipeline — only when rollback is impossible or fix is trivial and well understood.</li></ul>
<h4>When rollback is hard/impossible</h4>
<ul><li>Destructive or non-backward-compatible DB migration already applied (dropped column, data transformed).</li>
<li>New version wrote data in a format old version can't read (event schema change on Kafka, cache format).</li>
<li>External side effects: messages sent, payments captured, API contract published to partners.</li>
<li>Coordinated multi-service changes deployed in lockstep.</li></ul>
<p>Design for rollback: expand/contract migrations, tolerant readers, schema registry compatibility (BACKWARD/FULL), version N-1 compatibility tests in CI, and a <b>practised</b> rollback (run it in game days). Keep rollback time objective: e.g. &lt; 5 minutes.</p>`,
    tips: ['List concrete cases where rollback fails (migrations, data formats) and how to design for it.'],
    tags: ['rollback', 'deployment', 'resilience']
  },
  {
    id: 'deployment-007',
    cat: 'deployment',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Design a blue-green deployment for a stateful web application with sessions, a database and background workers.',
    a: `<ul><li><b>Traffic layer</b>: switch at load balancer / DNS / service mesh. Prefer LB target group swap or K8s Service selector change over DNS (TTL caching makes DNS rollbacks slow).
<pre>kubectl patch svc web -p '{"spec":{"selector":{"app":"web","slot":"green"}}}'</pre></li>
<li><b>Sessions</b>: externalize to Redis/DB or use stateless JWT so users don't get logged out on switch; drain connections on blue (connection draining / deregistration delay 30–300 s).</li>
<li><b>Database</b>: shared between blue and green (two DBs means data divergence). Schema must be compatible with both versions → expand/contract. Migration runs before green goes live.</li>
<li><b>Background workers/consumers</b>: only one colour should consume queues/cron at a time, or both must be idempotent. Green workers start disabled; switch consumption together with traffic, or use leader election.</li>
<li><b>Caches/queues</b>: versioned cache keys if format changed; message schemas backward compatible.</li>
<li><b>Validation</b>: smoke + synthetic tests against green via a private route/header before switch.</li>
<li><b>Rollback</b>: flip selector back; keep blue running for the rollback window (e.g. 1–24 h) then scale down.</li></ul>
<p>Cost: 2x compute during the window — mitigate by scaling blue down after the window, or use canary instead for large fleets.</p>`,
    diagram: { title: 'Blue-green switch', flow: ['Deploy green', 'Run migration (expand)', 'Smoke test green', 'Switch LB', 'Drain blue', 'Keep blue for rollback'] },
    tips: ['Cover the hard parts: shared DB, sessions, and workers double-consuming.', 'Explain why DNS switching is risky (TTL).'],
    tags: ['blue-green', 'stateful', 'design']
  },
  {
    id: 'deployment-008',
    cat: 'deployment',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What makes a Kubernetes rolling deployment truly zero-downtime?',
    a: `<ol><li><b>Readiness probe</b> reflecting ability to serve (dependencies warmed, caches loaded) — traffic only routes to ready pods.</li>
<li><code>maxUnavailable: 0</code>, <code>maxSurge: 1+</code> so capacity never drops.</li>
<li><b>Graceful shutdown</b>: on termination the pod is removed from endpoints <i>asynchronously</i> while SIGTERM is sent. Add a <code>preStop</code> sleep (5–15 s) so kube-proxy/ingress/LB stop sending traffic before the app stops, then the app finishes in-flight requests.
<pre>lifecycle:
  preStop: { exec: { command: ["sleep", "10"] } }
terminationGracePeriodSeconds: 45</pre></li>
<li>App handles SIGTERM (stop accepting, drain, close DB pools). Beware shell-form ENTRYPOINT where PID 1 is <code>sh</code> and doesn't forward signals.</li>
<li><b>PodDisruptionBudget</b> for node drains; enough replicas (&ge; 2) spread across zones (topologySpreadConstraints).</li>
<li>Backward-compatible APIs/schema since v1 and v2 serve concurrently.</li>
<li>Cloud LBs with direct pod targeting (AWS LB Controller IP mode, GKE NEG): use pod readiness gates and deregistration delay.</li></ol>`,
    tips: ['The preStop sleep and endpoint-removal race is the detail that separates seniors.'],
    tags: ['kubernetes', 'rolling-update', 'graceful-shutdown']
  },
  {
    id: 'deployment-009',
    cat: 'deployment',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'You need to roll out a risky change to a global service running in 6 regions. What is your rollout plan?',
    a: `<ol><li><b>Pre-prod</b>: staging soak with prod-like load; shadow traffic if the change is performance-sensitive.</li>
<li><b>Wave-based rollout</b> (cells/regions): canary region with lowest traffic/business impact first → 1 more region → half → all. Never deploy multiple regions simultaneously (AWS/Google rollout practice).</li>
<li>Within each region: canary 1% → 10% → 50% → 100% with automated analysis on error rate, latency p99, saturation and <b>business metrics</b> (checkout success).</li>
<li><b>Bake time</b> between waves (e.g. 1–24 h) to catch slow-burn issues (memory leaks, daily batch jobs, timezone peaks).</li>
<li><b>Feature flag</b> around new behaviour for instant global kill switch.</li>
<li>Avoid deploying on Fridays/peak events; change freeze calendar; on-call aware and staffed.</li>
<li><b>Automatic halts</b>: any alarm pauses the pipeline globally; rollback per region tested.</li>
<li>Config changes get the same treatment as code (many global outages are config pushes — e.g. CrowdStrike 2024, Cloudflare 2019 regex).</li></ol>`,
    diagram: { title: 'Wave rollout', flow: ['Staging soak', 'Canary region', 'Bake', 'Wave 2 (2 regions)', 'Bake', 'Remaining regions'] },
    tips: ['Mention bake time, cell/wave deployment and treating config like code.', 'Cite a real global outage caused by a simultaneous push.'],
    tags: ['progressive-delivery', 'multi-region', 'release-strategy']
  },
  {
    id: 'deployment-010',
    cat: 'deployment',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What is a dark launch / shadow deployment and how do you implement traffic mirroring?',
    a: `<p><b>Dark launch</b>: new code path runs in production for real requests but its result isn't shown to users (or the feature is enabled only internally). <b>Shadowing</b>: the proxy duplicates live requests to v2 and discards v2's responses.</p>
<pre># Istio VirtualService mirroring 20% to v2
http:
  - route:
      - destination: { host: search, subset: v1 }
        weight: 100
    mirror: { host: search, subset: v2 }
    mirrorPercentage: { value: 20.0 }</pre>
<ul><li>Mirrored requests are fire-and-forget; Host header gets <code>-shadow</code> suffix.</li>
<li>Great for read-heavy services, performance testing, comparing responses (diffy-style).</li>
<li>Danger: non-idempotent side effects (DB writes, emails, payments, downstream calls) — v2 must run against stubs or a sandbox DB.</li>
<li>Capacity: v2 plus its dependencies receive extra load.</li></ul>`,
    tips: ['Emphasise side-effect isolation for mirrored writes.'],
    tags: ['shadow', 'dark-launch', 'istio']
  },
  {
    id: 'iac-001',
    cat: 'iac',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What is Terraform state, why does it exist and how does locking work across AWS, GCP and Azure backends?',
    a: `<p><b>State</b> maps resources in your config to real objects (IDs), caches attributes, tracks dependencies for destroy ordering and metadata. Without it Terraform couldn't know that <code>aws_instance.web</code> is <code>i-0abc</code>. It often contains <b>secrets in plaintext</b> → encrypt and restrict access.</p>
<h4>Remote backends and locking</h4>
<table><tr><th>Backend</th><th>Locking</th></tr>
<tr><td>S3</td><td>Native lockfile <code>use_lockfile = true</code> (Terraform 1.10+, conditional writes) — DynamoDB table locking is deprecated</td></tr>
<tr><td>GCS</td><td>Built-in: writes a <code>.tflock</code> object with generation preconditions</td></tr>
<tr><td>azurerm (Blob)</td><td>Built-in blob lease</td></tr>
<tr><td>Terraform Cloud / HCP</td><td>Built-in run queue</td></tr></table>
<pre>terraform {
  backend "s3" {
    bucket       = "acme-tfstate-prod"
    key          = "network/terraform.tfstate"
    region       = "eu-west-1"
    encrypt      = true
    use_lockfile = true
  }
}</pre>
<p>If two engineers apply simultaneously, the second gets <code>Error acquiring the state lock</code> with lock ID, holder and timestamp. Without locking, both would read the same serial and the last writer wins — corrupting state / orphaning resources.</p>
<p>Best practice: versioned bucket (recover previous state), encryption with KMS, separate state per component/env, access only for CI role.</p>`,
    diagram: { title: 'Terraform lifecycle', flow: ['Write HCL', 'init (backend)', 'Acquire lock', 'plan (refresh)', 'apply', 'Write state + unlock'] },
    tips: ['Mention S3 native lockfile replacing DynamoDB — shows you are current.', 'State contains secrets — encryption and access control.'],
    followups: ['How do you recover a corrupted state?'],
    tags: ['terraform', 'state', 'backend', 'locking']
  },
  {
    id: 'iac-002',
    cat: 'iac',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'terraform apply failed halfway through (CI runner killed) and now the state is locked. What do you do?',
    a: `<ol><li><b>Confirm nobody is actually running</b>: the lock info shows who/where/when. Check CI for a running job on that workspace; never force-unlock a live apply.</li>
<li><b>Release the lock</b>:
<pre>terraform force-unlock &lt;LOCK_ID&gt;
# S3 lockfile: the .tflock object; GCS: default.tflock; Azure: break blob lease
az storage blob lease break --container-name tfstate --blob-name prod.tfstate --account-name acmetf</pre></li>
<li><b>Assess state</b>: Terraform writes state incrementally as resources complete, so partial progress is usually recorded. If the process was SIGKILLed, the final write may be missing; check for <code>errored.tfstate</code> in the working dir (Terraform writes it if it can't persist state) and push it: <code>terraform state push errored.tfstate</code>.</li>
<li>Run <code>terraform plan</code>. Typical outcomes:
<ul><li>Resource created in cloud but not in state → plan wants to create a duplicate or fails with "already exists" → <code>terraform import</code> it (or <code>import</code> block).</li>
<li>Resource marked <b>tainted</b> (creation started but failed) → will be replaced; <code>terraform untaint</code> if it's actually healthy.</li></ul></li>
<li>Apply to converge; verify.</li>
<li><b>Prevent</b>: run applies in CI with adequate timeouts, graceful termination (Terraform handles SIGINT by finishing in-flight ops), state bucket versioning for rollback, smaller state files to reduce blast radius.</li></ol>`,
    diagram: { title: 'Recover a broken apply', flow: ['Check lock holder', 'force-unlock', 'Push errored.tfstate?', 'terraform plan', 'import / untaint', 'apply'] },
    tips: ['First verify the lock is stale — force-unlocking a running apply corrupts state.', 'Mention errored.tfstate and import for orphaned resources.', 'Bucket versioning as a safety net.'],
    tags: ['terraform', 'state', 'locking', 'troubleshooting']
  },
  {
    id: 'iac-003',
    cat: 'iac',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Someone changed infrastructure manually in the cloud console. How do you detect and handle drift?',
    a: `<h4>Detect</h4>
<ul><li>Scheduled drift job (nightly) per state: <code>terraform plan -detailed-exitcode -refresh-only</code> → exit code 2 means drift → alert Slack/ticket. Terraform Cloud/Spacelift/env0 have built-in drift detection.</li>
<li>Cloud-native: AWS Config rules, CloudFormation drift detection, Azure Policy, GCP Asset Inventory; CloudTrail/Audit Logs to find <i>who</i> changed it.</li></ul>
<pre>terraform plan -refresh-only -detailed-exitcode -lock=false
echo \$?   # 0 = no changes, 1 = error, 2 = drift</pre>
<h4>Handle — decide per change</h4>
<ul><li><b>Unwanted change</b> (hotfix someone forgot, or misconfig): normal <code>terraform apply</code> reverts to code.</li>
<li><b>Legitimate change</b> (emergency fix during incident): codify it in HCL via PR, then plan shows no diff. <code>terraform apply -refresh-only</code> accepts real-world values into state but doesn't change code — code still needs updating.</li>
<li><b>New resources created manually</b>: <code>import</code> blocks to bring them under management or delete them.</li>
<li>Attributes changed by external systems legitimately (autoscaler desired_count, tags by a governance tool): <code>lifecycle { ignore_changes = [desired_capacity] }</code>.</li></ul>
<h4>Prevent</h4>
<ul><li>Console read-only for humans in prod; changes only via pipeline role; break-glass role with alerts for emergencies.</li>
<li>SCPs / Azure Policy deny; GitOps-style reconcile (Crossplane, or scheduled apply for low-risk stacks).</li></ul>`,
    diagram: { title: 'Drift handling', flow: ['Scheduled plan', 'Exit code 2', 'Who changed? (audit)', ['Revert via apply', 'Codify in HCL'], 'Lock down console'] },
    tips: ['Explain both directions: revert vs codify — not every drift should be overwritten blindly.', 'Prevention via read-only console and break-glass.'],
    tags: ['terraform', 'drift', 'governance']
  },
  {
    id: 'iac-004',
    cat: 'iac',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'count vs for_each in Terraform — what is the difference and why does it matter?',
    a: `<p><code>count</code> creates a list addressed by index (<code>aws_subnet.this[0]</code>); <code>for_each</code> creates a map addressed by key (<code>aws_subnet.this["eu-west-1a"]</code>).</p>
<p><b>The problem with count</b>: remove the first element of a list and every subsequent resource shifts index → Terraform plans to destroy and recreate them. For_each keys are stable.</p>
<pre>variable "subnets" {
  default = {
    a = { cidr = "10.0.1.0/24", az = "eu-west-1a" }
    b = { cidr = "10.0.2.0/24", az = "eu-west-1b" }
  }
}
resource "aws_subnet" "this" {
  for_each          = var.subnets
  vpc_id            = aws_vpc.main.id
  cidr_block        = each.value.cidr
  availability_zone = each.value.az
  tags = { Name = "app-\${each.key}" }
}</pre>
<ul><li>Use <code>count</code> for conditional creation: <code>count = var.enable_nat ? 1 : 0</code>, or truly identical N copies.</li>
<li>for_each keys must be known at plan time — can't key on attributes of resources not yet created (e.g. generated IDs). Use static keys.</li>
<li>for_each accepts a map or set of strings: <code>for_each = toset(var.names)</code>.</li>
<li>Migrating count → for_each without recreation: <code>moved</code> blocks per element.</li></ul>`,
    tips: ['Give the index-shift example; it is the reason interviewers ask.'],
    tags: ['terraform', 'for_each', 'count']
  },
  {
    id: 'iac-005',
    cat: 'iac',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you refactor Terraform code without destroying resources? Explain moved blocks, state mv/rm and import blocks.',
    a: `<h4>moved block (Terraform 1.1+) — declarative, reviewable, preferred</h4>
<pre>moved {
  from = aws_instance.web
  to   = module.web.aws_instance.this
}
moved {
  from = aws_subnet.this[0]
  to   = aws_subnet.this["a"]
}</pre>
<p>Works in plan for everyone (all workspaces/envs) — no manual state surgery. Keep until all states are migrated, then remove.</p>
<h4>CLI state surgery — imperative</h4>
<pre>terraform state list
terraform state mv 'aws_s3_bucket.logs' 'module.logging.aws_s3_bucket.this'
terraform state rm 'aws_iam_role.legacy'      # stop managing, does NOT delete resource
terraform state pull &gt; backup.tfstate         # always back up first</pre>
<h4>removed block (1.7+)</h4>
<pre>removed {
  from = aws_iam_role.legacy
  lifecycle { destroy = false }
}</pre>
<h4>import block (1.5+)</h4>
<pre>import {
  to = aws_s3_bucket.assets
  id = "acme-assets-prod"
}
# generate HCL for it:
terraform plan -generate-config-out=generated.tf</pre>
<p>Rule: after any refactor, <code>terraform plan</code> must show <b>0 to destroy</b> before merging. Prefer moved/import/removed blocks because they go through code review and CI rather than someone's laptop.</p>`,
    diagram: { title: 'Safe refactor', flow: ['Backup state', 'Add moved/import', 'terraform plan', 'Verify 0 destroy', 'apply', 'Remove blocks later'] },
    tips: ['Prefer declarative moved/import/removed blocks over CLI surgery; mention backup and "0 to destroy".'],
    tags: ['terraform', 'refactoring', 'state', 'import']
  },
  {
    id: 'iac-006',
    cat: 'iac',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Workspaces vs directory-per-environment for Terraform — which do you prefer and why?',
    a: `<table><tr><th></th><th>CLI workspaces</th><th>Directory per env</th></tr>
<tr><td>Code</td><td>Same code, separate state per workspace</td><td>Separate root modules calling shared modules</td></tr>
<tr><td>Visibility</td><td>Current env is hidden state (<code>terraform workspace show</code>) — easy to apply to prod by accident</td><td>Path is explicit (<code>envs/prod</code>)</td></tr>
<tr><td>Divergence</td><td>Differences via <code>terraform.workspace</code> conditionals — gets messy</td><td>Each env can pin different module versions → promote module v1.4 to prod after staging</td></tr>
<tr><td>Backend/creds</td><td>Same backend, same credentials for all envs</td><td>Different backend bucket/account and IAM role per env — strong isolation</td></tr></table>
<p><b>Preference for enterprise</b>: directory (or Terragrunt) per env + per component, separate cloud accounts/projects/subscriptions per env, state in that env's account. Workspaces are fine for <i>ephemeral identical copies</i> (feature-branch envs, per-developer sandboxes).</p>
<pre>live/
  prod/eu-west-1/network/main.tf     -&gt; module "vpc" { source = "git::...//vpc?ref=v1.4.0" }
  prod/eu-west-1/eks/main.tf
  staging/eu-west-1/network/main.tf  -&gt; ?ref=v1.5.0</pre>
<p>Note: HCP Terraform "workspaces" are a different concept (a state + variables + runs unit) and map well to directory-per-env.</p>`,
    tips: ['Mention the accidental-prod risk and per-env credentials isolation.', 'Clarify CLI workspaces vs HCP Terraform workspaces.'],
    tags: ['terraform', 'workspaces', 'environments', 'structure']
  },
  {
    id: 'iac-007',
    cat: 'iac',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you design reusable Terraform modules for an enterprise?',
    a: `<ul><li><b>Layers</b>: low-level resource modules (vpc, gke-cluster) → opinionated composition modules ("service-platform" = cluster + IAM + monitoring) → live root modules per env.</li>
<li><b>Interface</b>: minimal required variables, secure defaults (encryption on, public access off), <code>validation</code> blocks, typed objects with <code>optional()</code> defaults, meaningful outputs.</li>
<li><b>Versioning</b>: semver git tags or private registry; consumers pin (<code>?ref=v2.3.1</code> / <code>version = "~&gt; 2.3"</code>). Breaking changes → major version + upgrade notes incl. moved blocks.</li>
<li><b>No provider blocks inside modules</b> (pass via <code>providers = {}</code>) — otherwise you can't remove the module cleanly or use aliases.</li>
<li>Declare <code>required_providers</code> with minimum versions in the module.</li>
<li><b>Testing</b>: <code>terraform validate</code>, tflint, Checkov/Trivy, <code>terraform test</code> (native, 1.6+) or Terratest creating real resources in a sandbox account; examples/ directory doubles as test fixtures.</li>
<li>Docs via terraform-docs in CI; CHANGELOG.</li>
<li>Don't over-abstract: a module that just wraps one resource 1:1 with every argument passed through adds no value.</li></ul>
<pre>variable "env" {
  type = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.env)
    error_message = "env must be dev, staging or prod."
  }
}</pre>`,
    tips: ['Mention no provider blocks in child modules, versioning, and native terraform test.'],
    tags: ['terraform', 'modules', 'design']
  },
  {
    id: 'iac-008',
    cat: 'iac',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain Terraform lifecycle meta-arguments and when you would use each.',
    a: `<ul><li><code>create_before_destroy</code>: build replacement first, then destroy old — for resources that would cause downtime if replaced (launch templates, certificates, LB target groups). Requires unique names (use <code>name_prefix</code>).</li>
<li><code>prevent_destroy</code>: plan errors if the resource would be destroyed — protect databases, state buckets, KMS keys. (Doesn't help if the block itself is deleted from code — combine with cloud-side deletion protection.)</li>
<li><code>ignore_changes</code>: ignore attributes changed outside Terraform (ASG desired_capacity managed by autoscaling, tags added by policy, image tag updated by CD).</li>
<li><code>replace_triggered_by</code> (1.2+): force replacement when another resource/attribute changes.</li>
<li><code>precondition</code> / <code>postcondition</code>: assertions with custom error messages.</li></ul>
<pre>resource "aws_db_instance" "main" {
  # ...
  deletion_protection = true
  lifecycle {
    prevent_destroy = true
    ignore_changes  = [password]
  }
}</pre>
<p>Ad-hoc replacement: <code>terraform apply -replace=aws_instance.web</code> (replaces deprecated <code>taint</code>).</p>`,
    tags: ['terraform', 'lifecycle']
  },
  {
    id: 'iac-009',
    cat: 'iac',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How do you run Terraform in CI/CD safely?',
    a: `<ol><li><b>On PR</b>: <code>fmt -check</code>, <code>validate</code>, tflint, policy scan (Checkov/Trivy/OPA), <code>plan -out=tfplan</code>; post plan summary as PR comment (Atlantis, tfcmt, HCP Terraform).</li>
<li><b>On merge</b>: apply the <b>saved plan</b> (<code>terraform apply tfplan</code>) — guarantees you apply what was reviewed; if state changed meanwhile the plan is stale and apply fails safely.</li>
<li>Manual approval for prod; serialize per state (GitLab <code>resource_group</code>, GitHub <code>concurrency</code>).</li>
<li><b>Credentials</b>: OIDC to cloud; separate plan role (read-only) and apply role (write) — PR pipelines from untrusted branches only get plan role.</li>
<li>Pin Terraform version (<code>required_version</code>, tfenv/.terraform-version) and commit <code>.terraform.lock.hcl</code>.</li>
<li>Policy on plan JSON: <code>terraform show -json tfplan | conftest test -</code> (e.g. deny public S3, deny destroying &gt; N resources).</li></ol>
<pre>plan:
  script:
    - terraform init -input=false
    - terraform plan -input=false -lock-timeout=5m -out=tfplan
    - terraform show -json tfplan &gt; plan.json
    - conftest test plan.json -p policy/
  artifacts: { paths: [tfplan, plan.json] }
apply:
  needs: [plan]
  resource_group: tf-prod-network
  when: manual
  script: terraform apply -input=false tfplan</pre>
<p>Careful: plan output and the plan file can contain secrets — restrict artifact access and expiry. A malicious PR can exfiltrate creds during plan (external data source, provider code) — that's why PR plans get read-only roles.</p>`,
    diagram: { title: 'Terraform in CI', flow: ['PR: fmt/validate', 'plan -out', 'Policy check', 'Review + approve', 'apply tfplan', 'Drift job nightly'] },
    tips: ['Apply the saved plan file; separate plan/apply roles; mention plan-time code execution risk.'],
    tags: ['terraform', 'ci', 'atlantis', 'security']
  },
  {
    id: 'iac-010',
    cat: 'iac',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'What is policy as code for infrastructure? Compare OPA/Conftest, Sentinel and Checkov.',
    a: `<table><tr><th>Tool</th><th>Type</th><th>Where</th><th>Notes</th></tr>
<tr><td>Checkov / Trivy (ex-tfsec) / KICS</td><td>Static scanners with 1000+ built-in rules</td><td>PR, pre-commit, on HCL or plan JSON</td><td>Fast wins: unencrypted disks, public buckets, open SGs; custom rules in Python/YAML</td></tr>
<tr><td>OPA + Conftest (Rego)</td><td>General policy engine</td><td>Plan JSON in CI; also K8s (Gatekeeper)</td><td>One language across Terraform, K8s, Dockerfiles</td></tr>
<tr><td>Sentinel</td><td>HashiCorp proprietary</td><td>HCP Terraform / Enterprise between plan and apply</td><td>Enforcement levels: advisory, soft-mandatory (override), hard-mandatory; cost policies</td></tr>
<tr><td>Cloud guardrails</td><td>AWS SCP, Azure Policy, GCP Org Policy</td><td>API level</td><td>Applies to everything, even console — last line of defence</td></tr></table>
<pre>package terraform
deny[msg] {
  r := input.resource_changes[_]
  r.type == "aws_s3_bucket_public_access_block"
  r.change.after.block_public_acls == false
  msg := sprintf("%s must block public ACLs", [r.address])
}</pre>
<p>Evaluate the <b>plan</b> (resolved values) rather than raw HCL when policies depend on computed/variable values. Layer: scanner in PR (shift-left) + plan policy in pipeline + cloud org guardrails (preventive).</p>`,
    tips: ['Show defence in depth: shift-left scanning plus org-level guardrails.'],
    tags: ['policy-as-code', 'opa', 'sentinel', 'checkov']
  },
  {
    id: 'iac-011',
    cat: 'iac',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you manage provider and Terraform versions? What is the dependency lock file?',
    a: `<pre>terraform {
  required_version = "&gt;= 1.9, &lt; 2.0"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~&gt; 5.80" }
    google = { source = "hashicorp/google", version = "~&gt; 6.10" }
  }
}</pre>
<ul><li><code>~&gt; 5.80</code> allows 5.80.x to 5.x (not 6.0). In modules use broad minimums (<code>&gt;= 5.0</code>); in root modules be stricter.</li>
<li><code>.terraform.lock.hcl</code> records exact provider versions + hashes chosen by <code>init</code>. <b>Commit it</b> — guarantees CI and laptops use the same provider build and protects against tampered binaries.</li>
<li>Upgrade intentionally: <code>terraform init -upgrade</code> in a PR, review plan diff. Renovate/Dependabot can automate PRs.</li>
<li>Multi-platform hashes: <code>terraform providers lock -platform=linux_amd64 -platform=darwin_arm64</code> so Mac devs and Linux CI agree.</li>
<li>Major provider upgrades (AWS v4→v5, v5→v6) often have breaking resource changes — read upgrade guides, test in non-prod states first.</li>
<li>Air-gapped: provider mirror (<code>terraform providers mirror</code>) or private registry; network mirror in <code>.terraformrc</code>.</li></ul>`,
    tags: ['terraform', 'providers', 'versioning']
  },
  {
    id: 'iac-012',
    cat: 'iac',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What problems does Terragrunt solve, and what are alternatives?',
    a: `<ul><li><b>DRY backend config</b>: Terraform backend blocks can't use variables; Terragrunt generates them per directory from <code>path_relative_to_include()</code>.</li>
<li><b>DRY provider/version blocks</b> via <code>generate</code>.</li>
<li><b>Dependencies between stacks</b>: <code>dependency</code> blocks read outputs of other states (network → eks) and <code>run --all</code> applies in DAG order.</li>
<li>Keeps live config thin: each env dir is just inputs + module version.</li></ul>
<pre># live/terragrunt.hcl (root)
remote_state {
  backend = "s3"
  generate = { path = "backend.tf", if_exists = "overwrite" }
  config = {
    bucket       = "acme-tfstate-\${get_aws_account_id()}"
    key          = "\${path_relative_to_include()}/terraform.tfstate"
    region       = "eu-west-1"
    encrypt      = true
    use_lockfile = true
  }
}
# live/prod/eks/terragrunt.hcl
include "root" { path = find_in_parent_folders("root.hcl") }
terraform { source = "git::https://git.acme.com/tf-modules.git//eks?ref=v3.1.0" }
dependency "vpc" { config_path = "../vpc" }
inputs = { subnet_ids = dependency.vpc.outputs.private_subnet_ids }</pre>
<p><b>Alternatives</b>: HCP Terraform/Spacelift/env0 stacks with run triggers; Terraform Stacks (HCP); plain Terraform + CI matrix; OpenTofu (which added variables in backend config / early evaluation, reducing one Terragrunt need). Trade-off: Terragrunt adds a tool and abstraction layer; <code>run --all apply</code> across many stacks is a big-blast-radius operation.</p>`,
    tips: ['Name concrete pain points: backend block cannot use variables, cross-stack dependencies.'],
    tags: ['terragrunt', 'terraform', 'dry']
  },
  {
    id: 'iac-013',
    cat: 'iac',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Your Terraform state has grown to 3,000 resources; plans take 15 minutes and every change is scary. How do you split it?',
    a: `<h4>Target structure</h4>
<p>Split by <b>lifecycle and ownership</b> (rate of change, blast radius, team): org/accounts → network → shared data (DBs) → clusters → per-service resources. Each stack typically &lt; 200–300 resources.</p>
<h4>Migration steps (no recreation)</h4>
<ol><li>Freeze changes to the monolith state; back up: <code>terraform state pull &gt; monolith-backup.tfstate</code>.</li>
<li>Create new root module (e.g. <code>network/</code>) with the moved code and a new backend.</li>
<li>Move resources between states. Modern approach: in the new stack, use <code>import</code> blocks for each resource; in the old stack, <code>removed { from = ... lifecycle { destroy = false } }</code>. Both changes reviewed via plan: new stack plans "N to import, 0 to add", old plans "N to forget, 0 to destroy".</li>
<li>Older alternative: <code>terraform state mv -state=old.tfstate -state-out=new.tfstate aws_vpc.main aws_vpc.main</code> on local copies, then push — error-prone, use only with backups.</li>
<li>Replace direct references with data sources or <code>terraform_remote_state</code> / SSM parameters / outputs exposed via a contract.</li>
<li>Verify every stack plans clean (no changes).</li></ol>
<h4>Also speed up</h4>
<ul><li><code>-parallelism=20</code> (default 10), provider-level rate limits.</li>
<li>Avoid <code>-target</code> as a routine practice — it's a symptom of oversized state.</li>
<li>Prefer passing values via SSM/Parameter Manager over <code>terraform_remote_state</code> (which needs read access to the whole state, including secrets).</li></ul>`,
    diagram: { title: 'Split monolithic state', flow: ['Backup state', 'New root module', 'import blocks (new)', 'removed blocks (old)', 'Wire via outputs', 'Both plan clean'] },
    tips: ['Split by lifecycle/ownership/blast radius, not arbitrarily.', 'Use import + removed blocks so the migration is reviewable.', 'Call out that -target as a habit is a smell.'],
    tags: ['terraform', 'state', 'refactoring', 'scale']
  },
  {
    id: 'iac-014',
    cat: 'iac',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'How does Ansible work and how do you ensure idempotency? How does it compare to Terraform?',
    a: `<p><b>Ansible</b>: agentless, <b>push</b> model over SSH/WinRM from a control node. Inventory (static INI/YAML or dynamic plugins like <code>aws_ec2</code>, <code>gcp_compute</code>, <code>azure_rm</code>) defines hosts/groups; playbooks map groups to roles; modules do the work.</p>
<h4>Idempotency</h4>
<ul><li>Use declarative modules (<code>apt</code>, <code>template</code>, <code>systemd</code>, <code>lineinfile</code>) that check state before changing — they report <code>changed</code> only when they act.</li>
<li><code>shell</code>/<code>command</code> are not idempotent by default — add <code>creates:</code>, <code>removes:</code>, or <code>changed_when</code>/<code>failed_when</code>.</li>
<li>Handlers restart services only when notified by a changed task.</li>
<li>Verify: run twice; second run must report <code>changed=0</code>. Test with Molecule; <code>--check --diff</code> for dry runs.</li></ul>
<pre>- name: Configure nginx
  hosts: web
  become: true
  roles: [common]
  tasks:
    - ansible.builtin.template:
        src: nginx.conf.j2
        dest: /etc/nginx/nginx.conf
        validate: nginx -t -c %s
      notify: reload nginx
  handlers:
    - name: reload nginx
      ansible.builtin.systemd: { name: nginx, state: reloaded }</pre>
<table><tr><th></th><th>Terraform</th><th>Ansible</th></tr>
<tr><td>Focus</td><td>Provisioning cloud resources</td><td>Configuration management, app deploy, orchestration</td></tr>
<tr><td>State</td><td>State file, plan diff</td><td>Stateless; checks live system each run</td></tr>
<tr><td>Style</td><td>Declarative graph</td><td>Procedural ordered tasks (declarative modules)</td></tr>
<tr><td>Deletion</td><td>Removing code destroys resource</td><td>Removing a task does nothing — must write <code>state: absent</code></td></tr></table>
<p>Common combo: Terraform provisions VMs, Packer + Ansible bakes golden images (immutable) or Ansible configures post-boot. Secrets: ansible-vault or lookup from Vault/cloud SM.</p>`,
    tips: ['Point out that removing an Ansible task does not undo it — key difference from Terraform.'],
    tags: ['ansible', 'idempotency', 'configuration-management']
  },
  {
    id: 'iac-015',
    cat: 'iac',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Compare Terraform/OpenTofu with CloudFormation, Bicep, Pulumi and Crossplane.',
    a: `<table><tr><th>Tool</th><th>Language</th><th>State</th><th>Strengths</th><th>Weaknesses</th></tr>
<tr><td>Terraform / OpenTofu</td><td>HCL</td><td>Self-managed state file</td><td>Multi-cloud + SaaS providers (Datadog, GitHub, Cloudflare), huge ecosystem</td><td>State management burden; BSL licence change (2023) → OpenTofu fork (MPL, Linux Foundation)</td></tr>
<tr><td>CloudFormation</td><td>YAML/JSON (CDK: TS/Python)</td><td>Managed by AWS</td><td>No state to manage, automatic rollback on failure, StackSets for multi-account, drift detection</td><td>AWS only; new features sometimes lag; slow; rollback can get stuck (UPDATE_ROLLBACK_FAILED)</td></tr>
<tr><td>Bicep / ARM</td><td>Bicep DSL → ARM JSON</td><td>Azure (deployment history)</td><td>Day-0 support for new Azure resources, what-if, deployment stacks</td><td>Azure only</td></tr>
<tr><td>Pulumi</td><td>TS, Python, Go, C#, Java</td><td>Pulumi Cloud or self-managed backend</td><td>Real languages: loops, tests, abstractions; can use Terraform providers</td><td>Too much freedom → hard-to-read infra code; smaller talent pool</td></tr>
<tr><td>Crossplane</td><td>K8s CRDs / Compositions</td><td>Kubernetes etcd</td><td>Continuous reconciliation, self-service APIs for platform teams, GitOps-native</td><td>Requires K8s control plane; debugging compositions is hard</td></tr>
<tr><td>GCP</td><td colspan="4">Deployment Manager is deprecated (EOL 2026) → Google recommends Terraform / Infrastructure Manager (managed Terraform)</td></tr></table>
<p>Enterprise default: Terraform/OpenTofu for multi-cloud consistency; CloudFormation/Bicep acceptable for single-cloud teams; Crossplane for platform self-service on K8s.</p>`,
    tips: ['Mention licence change/OpenTofu and Deployment Manager deprecation to show up-to-date knowledge.'],
    tags: ['terraform', 'cloudformation', 'bicep', 'pulumi', 'crossplane']
  },
  {
    id: 'iac-016',
    cat: 'iac',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'A terraform plan in prod unexpectedly shows that it will destroy and recreate the production database. What do you do?',
    a: `<ol><li><b>Stop</b>. Do not apply. Block the pipeline (and make sure no auto-apply exists).</li>
<li><b>Read the plan reason</b>: Terraform marks the attribute with <code># forces replacement</code>. Common causes:
<ul><li>Immutable attribute changed (engine version major, subnet group, <code>identifier</code>, storage encryption, AZ).</li>
<li>Resource address changed (renamed resource, wrapped into module, count→for_each) → Terraform sees delete + create. Fix with a <code>moved</code> block.</li>
<li>Provider major upgrade changed default/schema behaviour.</li>
<li>Value now unknown at plan time (depends on a resource being replaced) — cascading replacement.</li>
<li>Drift: someone changed it manually and the code now "wins" with a replace.</li></ul></li>
<li><pre>terraform plan -out=p &amp;&amp; terraform show -json p | jq '.resource_changes[] | select(.change.actions | index("delete")) | {address, actions: .change.actions, replace_paths: .change.replace_paths}'</pre></li>
<li>Fix in code (moved block, revert attribute, <code>ignore_changes</code> for the attribute if managed elsewhere), plan again until <b>0 to destroy</b>.</li>
<li>If a replacement is genuinely needed (e.g. enabling encryption), plan a migration: snapshot → restore to new instance → cutover with downtime window or DMS replication — outside of a blind apply.</li>
<li><b>Guardrails</b>: <code>prevent_destroy</code> on stateful resources, cloud deletion protection, CI policy that fails on any delete of tagged critical resources, required human review of plan summary.</li></ol>`,
    tips: ['Look for "forces replacement" and replace_paths in plan JSON.', 'List guardrails: prevent_destroy, deletion protection, policy on destroy actions.'],
    tags: ['terraform', 'incident', 'database', 'safety']
  }
);
window.QB.push(
  {
    id: 'observability-001',
    cat: 'observability',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain metrics, logs and traces. When do you use each?',
    a: `<table><tr><th>Signal</th><th>What</th><th>Best for</th><th>Cost driver</th></tr>
<tr><td>Metrics</td><td>Numeric time series with labels (counter, gauge, histogram)</td><td>Alerting, dashboards, trends, SLOs — "is something wrong?"</td><td>Cardinality (unique label combos)</td></tr>
<tr><td>Logs</td><td>Discrete timestamped events, ideally structured JSON</td><td>Detail on a specific error — "what exactly happened?"</td><td>Volume (GB/day ingested and retained)</td></tr>
<tr><td>Traces</td><td>Spans of one request across services with timing and parent/child relations</td><td>Latency breakdown, dependency failures in microservices — "where?"</td><td>Span volume → sampling</td></tr></table>
<p>Workflow: alert fires on a metric (error rate SLO burn) → dashboard narrows to a service → <b>exemplar</b> links the metric spike to a trace → trace shows the slow span → logs correlated by <code>trace_id</code> show the exception.</p>
<p>Also: <b>profiles</b> (continuous profiling: Pyroscope, Parca) as the 4th signal; <b>events</b> (deploys, flag changes) as annotations on dashboards.</p>`,
    diagram: { title: 'Debugging flow', flow: ['Metric alert', 'Dashboard', 'Exemplar', 'Trace span', 'Correlated logs', 'Root cause'] },
    tips: ['Show how the signals connect via exemplars and trace_id correlation.'],
    tags: ['observability', 'metrics', 'logs', 'traces']
  },
  {
    id: 'observability-002',
    cat: 'observability',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Describe Prometheus architecture and its pull model. How do you scale it?',
    a: `<ul><li><b>Prometheus server</b>: service discovery (Kubernetes, EC2, Consul, file) → <b>scrapes</b> HTTP <code>/metrics</code> endpoints every 15–60 s → local TSDB (2 h blocks, WAL) → evaluates recording/alerting rules → PromQL API.</li>
<li><b>Exporters</b>: node_exporter, kube-state-metrics, blackbox_exporter (probes), DB exporters; apps instrumented with client libraries.</li>
<li><b>Pushgateway</b>: only for short-lived batch jobs (it never forgets metrics; not a general push path).</li>
<li><b>Alertmanager</b>: dedup, grouping, inhibition, silences, routing to PagerDuty/Slack. Run as HA cluster (gossip).</li>
<li>On K8s: Prometheus Operator / kube-prometheus-stack with <code>ServiceMonitor</code>/<code>PodMonitor</code> CRDs.</li></ul>
<h4>Pull vs push</h4>
<p>Pull: Prometheus controls rate, <code>up</code> metric gives free health check, easy to run a second Prometheus for debugging. Downsides: targets must be reachable (NAT/firewalls), short-lived jobs missed. Push (OTLP, StatsD, remote-write from agents) suits serverless/edge.</p>
<h4>Scaling</h4>
<ul><li>Single Prometheus is not clustered; vertical limits ~ few million active series.</li>
<li>Shard by function/team or <code>hashmod</code>; federation for aggregates (limited).</li>
<li>Long-term + global view: <b>Thanos</b> (sidecar uploads blocks to object storage, querier dedups HA pairs), <b>Mimir/Cortex</b> (remote-write, horizontally scalable), VictoriaMetrics; managed: Amazon Managed Prometheus, GCP Managed Service for Prometheus, Azure Monitor managed Prometheus.</li>
<li>HA: two identical replicas + dedup in Thanos/Mimir via external labels.</li></ul>`,
    diagram: { title: 'Prometheus architecture', flow: ['Service discovery', 'Scrape /metrics', 'TSDB + rules', ['Alertmanager', 'Grafana'], 'Thanos / Mimir'] },
    tips: ['Mention Pushgateway is only for batch jobs, and Thanos/Mimir for HA and long-term storage.'],
    followups: ['How do you monitor Prometheus itself?'],
    tags: ['prometheus', 'architecture', 'thanos', 'mimir']
  },
  {
    id: 'observability-003',
    cat: 'observability',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Write PromQL for request rate, error ratio and p99 latency. What are common PromQL pitfalls?',
    a: `<pre># Requests per second per service
sum by (service) (rate(http_requests_total[5m]))

# Error ratio (5xx)
sum by (service) (rate(http_requests_total{code=~"5.."}[5m]))
  /
sum by (service) (rate(http_requests_total[5m]))

# p99 latency from histogram
histogram_quantile(0.99,
  sum by (le, service) (rate(http_request_duration_seconds_bucket[5m])))

# Pods restarting
increase(kube_pod_container_status_restarts_total[1h]) &gt; 3

# Disk full in 4 hours (linear prediction)
predict_linear(node_filesystem_avail_bytes{mountpoint="/"}[6h], 4*3600) &lt; 0</pre>
<h4>Pitfalls</h4>
<ul><li><code>rate()</code> only on counters, and <b>rate before sum</b> (<code>sum(rate(x))</code>, never <code>rate(sum(x))</code>) — otherwise counter resets break.</li>
<li>Range window must be &ge; 4x scrape interval (with 30 s scrape, use <code>[2m]</code>+).</li>
<li><code>histogram_quantile</code> needs the <code>le</code> label kept in aggregation; accuracy limited by bucket boundaries — choose buckets around your SLO threshold (or use native histograms).</li>
<li>Averaging percentiles across instances is mathematically wrong — aggregate buckets, then compute the quantile.</li>
<li>Summaries can't be aggregated across instances; prefer histograms.</li>
<li>Expensive queries in dashboards → <b>recording rules</b> (<code>job:http_requests:rate5m</code>).</li></ul>`,
    tips: ['Rate-then-sum and not averaging percentiles are the classic checks.'],
    tags: ['promql', 'prometheus', 'histograms']
  },
  {
    id: 'observability-004',
    cat: 'observability',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain the RED method, the USE method and Google\'s four golden signals.',
    a: `<table><tr><th>Framework</th><th>Applies to</th><th>Signals</th></tr>
<tr><td><b>RED</b> (Tom Wilkie)</td><td>Request-driven services</td><td><b>R</b>ate, <b>E</b>rrors, <b>D</b>uration</td></tr>
<tr><td><b>USE</b> (Brendan Gregg)</td><td>Resources: CPU, memory, disk, network, connection pools</td><td><b>U</b>tilization, <b>S</b>aturation (queue length, throttling), <b>E</b>rrors</td></tr>
<tr><td><b>Four golden signals</b> (Google SRE book)</td><td>User-facing systems</td><td>Latency, Traffic, Errors, Saturation</td></tr></table>
<ul><li>Golden signals ≈ RED + saturation.</li>
<li>Latency: separate successful vs failed request latency (fast 500s skew averages); use percentiles (p50/p95/p99), not averages.</li>
<li>Saturation examples: CPU throttling (<code>container_cpu_cfs_throttled_periods_total</code>), thread pool queue depth, DB connection pool wait, memory near limit (OOMKill risk).</li>
<li>Standardize dashboards: every service gets the same RED dashboard automatically (from templates / OTel semantic conventions); infra gets USE dashboards.</li></ul>`,
    diagram: { title: 'Service health signals', flow: ['Rate / Traffic', 'Errors', 'Duration / Latency', 'Saturation'] },
    tags: ['red', 'use', 'golden-signals', 'monitoring']
  },
  {
    id: 'observability-005',
    cat: 'observability',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'The on-call team receives 200+ alerts per week and ignores most of them. How do you fix alert fatigue?',
    a: `<h4>Principles</h4>
<ul><li><b>Page only on symptoms that hurt users</b> and need human action <i>now</i> (SLO burn, availability). Causes (CPU 85%, pod restart) go to dashboards or low-priority tickets.</li>
<li>Every page must be actionable, with a runbook link; if the response is "ignore", delete the alert.</li></ul>
<h4>Process</h4>
<ol><li>Export the last 30 days of alerts: count per rule, % acknowledged without action, time-to-resolve, auto-resolved within 5 min (flapping).</li>
<li>Delete or demote the noisy top 20% (usually 80% of volume).</li>
<li>Replace threshold alerts with <b>multi-window multi-burn-rate SLO alerts</b>:
<pre># page: 2% of 30-day budget burned in 1h (burn rate 14.4)
(job:slo_errors:ratio_rate1h &gt; 14.4 * 0.001)
and (job:slo_errors:ratio_rate5m &gt; 14.4 * 0.001)</pre></li>
<li>Tune: <code>for: 5m</code> to avoid flapping, Alertmanager <code>group_by</code>, <b>inhibition</b> (cluster down suppresses 300 pod alerts), routing by team/severity.</li>
<li>Weekly on-call review of every page; track pages per shift (Google target: &le; 2 incidents per 12 h shift).</li></ol>
<pre>inhibit_rules:
  - source_matchers: [alertname="ClusterUnreachable"]
    target_matchers: [severity="warning"]
    equal: [cluster]</pre>`,
    diagram: { title: 'Alert hygiene loop', flow: ['Export alert stats', 'Delete noisy rules', 'SLO burn-rate alerts', 'Group + inhibit', 'Runbooks', 'Weekly review'] },
    tips: ['"Alert on symptoms, not causes" and burn-rate alerts are what they want to hear.', 'Use data: measure actionability of each alert.'],
    tags: ['alerting', 'alert-fatigue', 'slo', 'alertmanager']
  },
  {
    id: 'observability-006',
    cat: 'observability',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'What is OpenTelemetry and how would you roll it out across a microservices estate?',
    a: `<p><b>OpenTelemetry</b> (CNCF) = vendor-neutral APIs, SDKs, semantic conventions and the <b>OTLP</b> protocol for traces, metrics, logs (and profiles). Instrument once, send anywhere (Tempo, Jaeger, Datadog, Cloud Trace, X-Ray, Azure Monitor).</p>
<h4>Components</h4>
<ul><li><b>SDK / auto-instrumentation</b>: Java agent, Python/Node/.NET auto-instrumentation; on K8s the OTel Operator injects it via annotation.</li>
<li><b>Context propagation</b>: W3C <code>traceparent</code> header carried across HTTP/gRPC/messaging.</li>
<li><b>Collector</b>: receivers → processors (batch, memory_limiter, k8sattributes, tail_sampling, attribute redaction) → exporters. Deployed as DaemonSet agent + gateway Deployment.</li></ul>
<pre>receivers:  { otlp: { protocols: { grpc: {}, http: {} } } }
processors:
  memory_limiter: { check_interval: 1s, limit_percentage: 80 }
  k8sattributes: {}
  tail_sampling:
    policies:
      - { name: errors, type: status_code, status_code: { status_codes: [ERROR] } }
      - { name: slow, type: latency, latency: { threshold_ms: 500 } }
      - { name: rest, type: probabilistic, probabilistic: { sampling_percentage: 5 } }
  batch: {}
exporters: { otlp: { endpoint: tempo:4317, tls: { insecure: true } } }
service:
  pipelines:
    traces: { receivers: [otlp], processors: [memory_limiter, k8sattributes, tail_sampling, batch], exporters: [otlp] }</pre>
<h4>Rollout</h4>
<ol><li>Collector platform first (gateway with tail sampling), then auto-instrumentation for top services on the critical path.</li>
<li>Enforce propagation at ingress/API gateway; logs include <code>trace_id</code>.</li>
<li>Sampling strategy: head sampling 5–10% plus tail sampling keeping 100% of errors/slow traces (tail sampling requires all spans of a trace at the same collector → loadbalancing exporter by trace ID).</li></ol>`,
    diagram: { title: 'OTel pipeline', flow: ['App SDK / agent', 'OTLP', 'Collector agent', 'Gateway (tail sample)', ['Traces backend', 'Metrics backend']] },
    tips: ['Explain head vs tail sampling and the collector gateway pattern.'],
    tags: ['opentelemetry', 'tracing', 'otel-collector']
  },
  {
    id: 'observability-007',
    cat: 'observability',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Compare ELK/EFK with Grafana Loki for log aggregation on Kubernetes.',
    a: `<table><tr><th></th><th>ELK / EFK</th><th>Loki</th></tr>
<tr><td>Indexing</td><td>Full-text inverted index of every field</td><td>Indexes only labels; log lines stored compressed in chunks on object storage</td></tr>
<tr><td>Query</td><td>Fast arbitrary search, aggregations (KQL/Lucene)</td><td>LogQL: select by labels then grep/parse; slower for needle-in-haystack across huge ranges</td></tr>
<tr><td>Cost</td><td>High: index ≈ size of data, hot nodes with SSDs, cluster ops (shards, JVM heap)</td><td>Much cheaper storage (S3/GCS), simpler ops</td></tr>
<tr><td>Fit</td><td>Security analytics, complex search, business log analytics</td><td>Ops troubleshooting correlated with Prometheus labels in Grafana</td></tr></table>
<h4>Pipeline on K8s</h4>
<ul><li>App logs JSON to stdout → node agent DaemonSet (Fluent Bit, Vector, Grafana Alloy, OTel Collector filelog) tails <code>/var/log/containers</code> → enriches with K8s metadata → buffers → ships.</li>
<li>Elasticsearch: ILM hot-warm-cold-delete, index templates, avoid mapping explosion (dynamic fields).</li>
<li>Loki: keep labels low-cardinality (<code>namespace, app, level</code>); never <code>user_id</code> or <code>trace_id</code> as label — use structured metadata / line filters.</li></ul>
<pre>sum by (app) (rate({namespace="payments"} | json | level="error" [5m]))</pre>
<p>Cost controls for any system: drop debug logs at the agent, sample high-volume access logs, retention tiers (7 d hot, 30–90 d cheap, archive for compliance).</p>`,
    tips: ['Explain the index-everything vs index-labels trade-off and its cost impact.'],
    tags: ['logging', 'elk', 'loki', 'fluent-bit']
  },
  {
    id: 'observability-008',
    cat: 'observability',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Prometheus memory usage exploded and it keeps OOM-crashing after a new service was deployed. What happened and how do you fix it?',
    a: `<p>Almost certainly a <b>cardinality explosion</b>: the new service added a label with unbounded values (user_id, request path with IDs, session, pod IP, error message). Each unique label combination is a new series; memory ≈ active series × ~3–4 KB.</p>
<h4>Diagnose</h4>
<pre># top metrics by series count
topk(10, count by (__name__) ({__name__=~".+"}))
# which label explodes
count(count by (path) (http_requests_total{job="new-svc"}))
# TSDB status page
curl -s localhost:9090/api/v1/status/tsdb | jq '.data.seriesCountByMetricName[:10]'
# head series
prometheus_tsdb_head_series</pre>
<p>If Prometheus can't stay up: start it with the offending job's scrape disabled, or with more memory temporarily.</p>
<h4>Fix</h4>
<ul><li>Immediately drop at scrape time:
<pre>metric_relabel_configs:
  - source_labels: [__name__]
    regex: http_requests_by_user_total
    action: drop
  - regex: user_id
    action: labeldrop</pre></li>
<li>Fix instrumentation: use route templates (<code>/users/:id</code>), bounded enums; IDs belong in logs/traces (exemplars), not metric labels.</li>
<li>Guardrails: <code>sample_limit</code> and <code>label_limit</code> per scrape job (scrape fails instead of killing Prometheus), Mimir per-tenant series limits, CI lint of metrics (promtool), alert on <code>prometheus_tsdb_head_series</code> growth.</li></ul>`,
    diagram: { title: 'Cardinality incident', flow: ['OOM crash', 'TSDB status', 'Find exploding label', 'metric_relabel drop', 'Fix instrumentation', 'sample_limit guard'] },
    tips: ['Name it: cardinality explosion; give the TSDB status API and relabel drop fix.', 'Add guardrails (sample_limit) so one team cannot take down monitoring.'],
    tags: ['prometheus', 'cardinality', 'troubleshooting']
  },
  {
    id: 'observability-009',
    cat: 'observability',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you design Grafana dashboards and an observability stack that scales across many teams?',
    a: `<ul><li><b>Dashboard hierarchy</b>: executive/SLO overview → service RED dashboard → infra USE dashboard → debug drill-downs. Top-left = most important (is the SLO OK?).</li>
<li><b>Dashboards as code</b>: Grafonnet/Jsonnet, Grafana Terraform provider, or provisioning YAML from git; templated with variables (<code>$cluster</code>, <code>$namespace</code>, <code>$service</code>) so one dashboard serves 50 services.</li>
<li>Annotations for deploys and feature flag changes — most incidents correlate with change.</li>
<li>Link panels: metric → Tempo trace (exemplars) → Loki logs with the same labels.</li>
<li>Multi-tenancy: Grafana orgs/folders + team RBAC; Mimir/Loki tenants per team with limits and chargeback.</li>
<li>Avoid: 40-panel walls, averages instead of percentiles, panels without units/thresholds, querying raw high-cardinality series instead of recording rules.</li>
<li>Platform SLOs for the observability stack itself (query latency, ingestion lag); meta-monitoring from outside (a separate small Prometheus or managed service watches the main one — "who watches the watchers"), plus a dead-man's-switch alert (always-firing Watchdog to an external heartbeat).</li></ul>`,
    tips: ['Dashboards as code, templating, and dead-man switch for monitoring the monitoring.'],
    tags: ['grafana', 'dashboards', 'platform']
  },
  {
    id: 'observability-010',
    cat: 'observability',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Users report the app is slow, but all dashboards are green (CPU fine, average latency fine, no errors). How do you investigate?',
    a: `<ol><li><b>Question the dashboards</b>: averages hide tails. Check p99/p99.9 and per-endpoint, per-region, per-customer latency. A 2% of users with 10 s latency doesn't move the mean.</li>
<li><b>Where is it measured?</b> Server-side latency excludes DNS, TLS, CDN, LB queueing, client rendering. Check LB metrics (ALB <code>TargetResponseTime</code> vs request count, surge queue), CDN, and <b>RUM</b> (real user monitoring / Core Web Vitals) and synthetic probes from user regions.</li>
<li><b>Hidden saturation</b>: CPU 40% average but <b>CFS throttling</b> due to low CPU limits; thread pool / DB connection pool exhaustion (requests waiting before the timer starts); GC pauses; noisy neighbours.</li>
<li><b>Traces</b>: pick slow traces (tail sampling keeps them) — which span dominates? Often a downstream call, N+1 queries, retries with backoff, or a lock.</li>
<li><b>Dependencies</b>: DB slow query log, cache hit ratio drop, third-party API latency, DNS resolution timeouts (ndots:5 on K8s causing multiple lookups).</li>
<li><b>Changes</b>: recent deploys, config, traffic pattern shift.</li></ol>
<p>Fix observability gaps afterwards: percentile and per-tenant dashboards, saturation metrics, SLO measured as close to the user as possible.</p>`,
    diagram: { title: 'Hidden latency hunt', flow: ['Check p99 not avg', 'Edge / RUM view', 'Saturation / throttle', 'Slow traces', 'Dependencies', 'Fix the gap'] },
    tips: ['Averages lie — talk about percentiles and where latency is measured.', 'CPU throttling and pool exhaustion as hidden saturation.'],
    tags: ['latency', 'troubleshooting', 'percentiles', 'rum']
  },
  {
    id: 'observability-011',
    cat: 'observability',
    level: 'senior',
    cloud: 'gcp',
    scenario: false,
    q: 'How does observability work natively on GCP (Cloud Operations suite) and how does it integrate with open-source tooling?',
    a: `<ul><li><b>Cloud Monitoring</b>: system metrics for GCE/GKE/Cloud SQL etc. automatically; custom metrics; uptime checks; alerting policies with notification channels; <b>SLO monitoring</b> built in for services (burn-rate alerts).</li>
<li><b>Managed Service for Prometheus (GMP)</b>: on GKE, <code>PodMonitoring</code> CRDs scrape with managed collectors; data stored in Monarch; query with PromQL from Grafana or Cloud Monitoring. No Prometheus servers to scale.</li>
<li><b>Cloud Logging</b>: log router with sinks (to BigQuery for analytics, Cloud Storage for archive, Pub/Sub for SIEM), exclusion filters to cut cost, log buckets with custom retention, Log Analytics (SQL); log-based metrics.</li>
<li><b>Cloud Trace / Profiler</b>: OTLP ingestion via OTel Collector or Google exporters.</li>
<li><b>Audit logs</b>: Admin Activity (always on, free), Data Access (opt-in, can be costly).</li></ul>
<pre>gcloud logging sinks create audit-to-bq \\
  bigquery.googleapis.com/projects/sec/datasets/audit \\
  --log-filter='logName:"cloudaudit.googleapis.com"' --organization=123 --include-children</pre>
<p>Equivalents: AWS CloudWatch + AMP + X-Ray + CloudTrail; Azure Monitor + Log Analytics (KQL) + Application Insights + managed Prometheus.</p>`,
    tags: ['gcp', 'cloud-monitoring', 'cloud-logging', 'gmp']
  },
  {
    id: 'sre-001',
    cat: 'sre',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What is the difference between SLI, SLO and SLA? Give concrete examples.',
    a: `<ul><li><b>SLI</b> (indicator): a measured ratio of good events / valid events. E.g. "proportion of HTTP requests to /checkout returning non-5xx in &lt; 300 ms, measured at the load balancer".</li>
<li><b>SLO</b> (objective): internal target for the SLI over a window. E.g. "99.9% over rolling 28 days".</li>
<li><b>SLA</b> (agreement): contractual promise with consequences (credits). Always looser than the SLO (e.g. SLA 99.5% when SLO is 99.9%) so you have a buffer.</li></ul>
<table><tr><th>Availability</th><th>Downtime / 30 days</th><th>Downtime / year</th></tr>
<tr><td>99%</td><td>7.2 h</td><td>3.65 days</td></tr>
<tr><td>99.9%</td><td>43.2 min</td><td>8.76 h</td></tr>
<tr><td>99.95%</td><td>21.6 min</td><td>4.38 h</td></tr>
<tr><td>99.99%</td><td>4.3 min</td><td>52.6 min</td></tr></table>
<p>Good SLIs reflect <b>user experience</b>: availability, latency, freshness (data pipelines), correctness, durability. 100% is the wrong target — users can't tell 99.99% from 100% through their own unreliable networks, and it freezes change. Each extra 9 costs roughly 10x.</p>`,
    diagram: { title: 'SLI -> SLO -> SLA', flow: ['SLI: measure', 'SLO: internal target', 'Error budget', 'SLA: contract'] },
    tips: ['Know the downtime numbers for 99.9 and 99.99 by heart.', 'SLA is looser than SLO; SLI measured close to the user.'],
    tags: ['sli', 'slo', 'sla', 'fundamentals']
  },
  {
    id: 'sre-002',
    cat: 'sre',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'What is an error budget and how does an error budget policy work in practice?',
    a: `<p><b>Error budget = 1 − SLO</b>. For 99.9% over 28 days with 100M requests: 100,000 failed requests (≈ 40 min full outage) are "allowed". It converts reliability into a shared currency between product (velocity) and SRE (stability).</p>
<h4>Error budget policy (agreed in advance, signed by product + eng leadership)</h4>
<ul><li>Budget healthy: ship freely, experiment, do risky migrations, chaos tests.</li>
<li>Budget &gt; 50% burned early in window: extra review for risky changes.</li>
<li>Budget exhausted: feature freeze except fixes/security; team prioritises reliability work until back within SLO; postmortem required for any single incident consuming &gt; 20% of budget.</li>
<li>Escalation path if teams disagree (CTO decides).</li></ul>
<h4>Burn-rate alerting</h4>
<p>Burn rate 1 = budget exactly used by end of window. Google's recommendation:</p>
<table><tr><th>Burn rate</th><th>Long / short window</th><th>Budget consumed</th><th>Action</th></tr>
<tr><td>14.4</td><td>1 h / 5 min</td><td>2%</td><td>Page</td></tr>
<tr><td>6</td><td>6 h / 30 min</td><td>5%</td><td>Page</td></tr>
<tr><td>1</td><td>3 d / 6 h</td><td>10%</td><td>Ticket</td></tr></table>
<p>Tools: Sloth / Pyrra generate Prometheus rules from SLO specs; OpenSLO spec; Cloud Monitoring / Datadog / Nobl9 SLOs.</p>`,
    diagram: { title: 'Error budget policy', flow: ['Define SLO', 'Measure SLI', 'Track burn rate', ['Budget left: ship', 'Exhausted: freeze'], 'Review per window'] },
    tips: ['The policy must be agreed in advance with product — otherwise it is just a dashboard.', 'Know burn-rate math (14.4x over 1h = 2% budget).'],
    tags: ['error-budget', 'slo', 'burn-rate']
  },
  {
    id: 'sre-003',
    cat: 'sre',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'You are the incident commander for a major outage: checkout is failing for all users. Walk through how you run the incident.',
    a: `<h4>Roles (ICS-style)</h4>
<ul><li><b>Incident Commander</b>: coordinates, decides, does <i>not</i> debug.</li>
<li><b>Ops/tech lead(s)</b>: investigate and mitigate.</li>
<li><b>Communications lead</b>: status page, stakeholders, customer support, every 15–30 min.</li>
<li><b>Scribe</b>: timeline of actions and observations (timestamps).</li></ul>
<h4>Flow</h4>
<ol><li>Declare SEV1, open dedicated channel + bridge, page needed owners.</li>
<li>Establish impact: who/what/since when; check recent changes (deploys, config, flags, infra, third parties). ~70% of outages are change-induced.</li>
<li><b>Mitigate first</b>: rollback, failover region, disable feature flag, scale up, shed load, block bad traffic. Restore service before finding root cause.</li>
<li>Regular checkpoints: "current status, hypothesis, next action, owner, ETA for next update".</li>
<li>Avoid hero debugging in parallel without coordination; IC assigns workstreams.</li>
<li>Declare resolved after metrics confirm recovery + monitoring period; hand over if longer than a shift (fatigue).</li>
<li>Postmortem scheduled within 2–5 business days.</li></ol>
<p>Metrics: MTTD, MTTA, MTTR (time to mitigate matters most to users).</p>`,
    diagram: { title: 'Incident lifecycle', flow: ['Detect', 'Declare + roles', 'Assess impact', 'Mitigate', 'Resolve + monitor', 'Postmortem'] },
    tips: ['IC coordinates and does not debug; separate comms role.', 'Mitigation before root cause; regular structured updates.'],
    tags: ['incident-management', 'incident-commander', 'on-call']
  },
  {
    id: 'sre-004',
    cat: 'sre',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What makes a good blameless postmortem?',
    a: `<p><b>Blameless</b> = assume people acted reasonably given the information and tools they had; focus on <b>systems and processes</b> that allowed the failure. Blame makes people hide information, and you lose the learning.</p>
<h4>Structure</h4>
<ul><li>Summary, impact (users affected, duration, SLO/error budget consumed, revenue).</li>
<li>Detailed timeline (detection, escalation, mitigation — with timestamps).</li>
<li>Root cause and <b>contributing factors</b> (rarely a single root cause; use 5 Whys carefully or causal analysis).</li>
<li>What went well / what went badly / where we got lucky.</li>
<li>Action items: specific, owned, prioritised, with due dates and tickets — classified as prevent / detect / mitigate.</li></ul>
<h4>Good vs bad action items</h4>
<ul><li>Bad: "Be more careful when deploying." "Improve monitoring."</li>
<li>Good: "Add Argo Rollouts canary with 5xx analysis to checkout (JIRA-123, owner X, by 15 Jan)". "Add alert on DB connection pool saturation &gt; 90% for 5 m".</li></ul>
<p>Follow-through: track completion rate of action items; review postmortems in a wider forum to share learning; build a searchable library to spot recurring themes.</p>`,
    tips: ['Contrast weak vs strong action items; emphasise follow-through tracking.'],
    tags: ['postmortem', 'blameless', 'incident-management']
  },
  {
    id: 'sre-005',
    cat: 'sre',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What is toil and how do you measure and reduce it?',
    a: `<p>Google definition: work that is <b>manual, repetitive, automatable, tactical, without enduring value, and scales linearly</b> with service growth. Examples: manual cert renewals, handling disk-full tickets, provisioning access by hand, restarting a leaky pod, manual release steps.</p>
<p>Target: SRE time &le; 50% toil (Google cap); the rest on engineering that reduces future toil.</p>
<h4>Measure</h4>
<ul><li>Tag tickets/pages as toil, time-tracking surveys per sprint, count of repetitive on-call actions.</li></ul>
<h4>Reduce (prioritise by frequency × time × risk)</h4>
<ul><li>Eliminate root cause (fix the memory leak instead of auto-restarting).</li>
<li>Automate: cert-manager, cluster autoscaling, auto-remediation runbooks (e.g. StackStorm, Rundeck, Lambda on alarm), self-service portals (Backstage templates for new services, access requests via PR).</li>
<li>Standardise: golden paths reduce snowflakes.</li></ul>
<p>Watch out: automation itself needs maintenance; automating a bad process just makes it fail faster. Quick ROI check: xkcd 1205-style time saved vs time spent.</p>`,
    tips: ['Quote the 50% cap and prefer eliminating root cause over automating symptoms.'],
    tags: ['toil', 'automation', 'sre-practices']
  },
  {
    id: 'sre-006',
    cat: 'sre',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Explain RTO and RPO and map DR strategies to them, with costs.',
    a: `<ul><li><b>RPO</b> (Recovery Point Objective): max acceptable data loss, measured in time — "we can lose at most 5 minutes of writes". Driven by backup/replication frequency.</li>
<li><b>RTO</b> (Recovery Time Objective): max time to restore service.</li></ul>
<table><tr><th>Strategy</th><th>RPO</th><th>RTO</th><th>Cost</th><th>How</th></tr>
<tr><td>Backup &amp; restore</td><td>Hours (last backup)</td><td>Hours–days</td><td>$</td><td>Snapshots copied cross-region; IaC to rebuild</td></tr>
<tr><td>Pilot light</td><td>Minutes</td><td>~1 h</td><td>$$</td><td>DB replicated continuously; compute off / minimal; scale up on failover</td></tr>
<tr><td>Warm standby</td><td>Seconds–minutes</td><td>Minutes</td><td>$$$</td><td>Scaled-down full stack running in DR region</td></tr>
<tr><td>Multi-site active-active</td><td>~0 (near-zero)</td><td>~0 (seconds)</td><td>$$$$</td><td>Traffic in both regions; global DB (Spanner, Aurora Global, Cosmos DB); conflict handling</td></tr></table>
<ul><li>Define RTO/RPO <b>per service tier</b> with the business (BIA) — not everything needs active-active.</li>
<li>Async replication means RPO &gt; 0 (replication lag); sync replication across regions adds latency.</li>
<li>DR is untested until you've failed over: scheduled DR drills, game days, measure actual RTO.</li>
<li>Dependencies: DNS/global LB failover (Route 53 health checks, Cloud DNS routing policies, Front Door), secrets and IAM available in DR region, container images replicated, capacity reservations in DR region.</li></ul>`,
    diagram: { title: 'DR spectrum', flow: ['Backup & restore', 'Pilot light', 'Warm standby', 'Active-active'] },
    tips: ['Tie RTO/RPO to business tiers and cost; insist on regular DR drills.'],
    tags: ['dr', 'rto', 'rpo', 'resilience']
  },
  {
    id: 'sre-007',
    cat: 'sre',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What is a solid backup strategy, and how do you protect backups against ransomware?',
    a: `<ul><li><b>3-2-1(-1-0)</b>: 3 copies, 2 different media/services, 1 off-site (another region/account), 1 immutable/offline, 0 errors on restore verification.</li>
<li><b>Immutable backups</b>: S3 Object Lock (compliance mode), AWS Backup Vault Lock, GCS bucket retention lock / Backup and DR vault, Azure immutable blob / Backup vault immutability + soft delete.</li>
<li><b>Separate blast radius</b>: backups in a dedicated backup account/project with different credentials; production admins cannot delete them (SCP/org policy). Ransomware often deletes backups first.</li>
<li>DB: PITR (point-in-time recovery) via WAL/binlog shipping for low RPO, plus daily snapshots; logical dumps for portability.</li>
<li>Kubernetes: Velero for resources + volume snapshots; but GitOps repo is the primary source of desired state — back up stateful data, not just manifests.</li>
<li>Encrypt with KMS keys whose deletion is protected; remember key loss = backup loss.</li>
<li><b>Test restores</b> automatically (monthly restore to an isolated env + data integrity check); measure restore time against RTO. "A backup you haven't restored is a hope, not a backup."</li></ul>
<pre>aws backup create-backup-vault --backup-vault-name prod-locked
aws backup put-backup-vault-lock-configuration \\
  --backup-vault-name prod-locked --min-retention-days 35 --changeable-for-days 3</pre>`,
    tips: ['Mention immutability, separate account, and automated restore testing.'],
    tags: ['backup', 'ransomware', 'dr']
  },
  {
    id: 'sre-008',
    cat: 'sre',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Leadership wants to start chaos engineering in production. How do you introduce it safely?',
    a: `<h4>Prerequisites</h4>
<ul><li>Good observability and SLOs (you must see the impact), on-call coverage, rollback/abort ability, known steady-state metrics.</li></ul>
<h4>Method</h4>
<ol><li>Define <b>steady state</b> (e.g. checkout success rate &ge; 99.5%, p99 &lt; 400 ms).</li>
<li><b>Hypothesis</b>: "if one AZ loses all pods of the cart service, the service continues within SLO because of multi-AZ replicas and PDBs".</li>
<li>Start in staging, then prod with <b>minimal blast radius</b>: one pod, one instance, 1% traffic, during business hours with team present.</li>
<li>Automatic <b>abort conditions</b> tied to SLO metrics (stop conditions in AWS FIS via CloudWatch alarms; Chaos Mesh/Litmus probes).</li>
<li>Run, observe, document findings, fix weaknesses, expand scope (AZ failure, dependency latency injection, DNS failure, region evacuation).</li>
<li>Automate recurring experiments in CI/CD and game days.</li></ol>
<p>Tools: AWS Fault Injection Service, Azure Chaos Studio, Chaos Mesh, LitmusChaos, Gremlin, Toxiproxy for latency injection.</p>
<pre>apiVersion: chaos-mesh.org/v1alpha1
kind: PodChaos
metadata: { name: kill-one-cart-pod, namespace: payments }
spec:
  action: pod-kill
  mode: one
  selector: { labelSelectors: { app: cart } }</pre>
<p>Common first findings: missing retries/timeouts, no PDBs, single-AZ dependencies, clients caching DNS forever, alerts that never fired.</p>`,
    diagram: { title: 'Chaos experiment loop', flow: ['Define steady state', 'Hypothesis', 'Small blast radius', 'Inject fault', 'Observe / abort', 'Fix + expand'] },
    tips: ['Stress prerequisites (observability, SLOs) and abort conditions.', 'Start small, business hours, team present; it is an experiment, not random breakage.'],
    tags: ['chaos-engineering', 'resilience', 'game-days']
  },
  {
    id: 'sre-009',
    cat: 'sre',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you approach capacity planning for a service expecting 3x traffic for a major event?',
    a: `<ol><li><b>Baseline</b>: current peak RPS, resource usage per request, and the saturating resource (CPU, DB connections, IOPS, third-party rate limits).</li>
<li><b>Load test</b> to find the breaking point per instance and of the whole system (k6, Gatling, Locust) with realistic traffic mix; identify the first bottleneck — usually the database or a downstream, not stateless pods.</li>
<li><b>Model</b>: needed capacity = forecast peak × safety headroom (e.g. 1.3–1.5x) + N+1 zone failure (lose one of three AZs → each must handle 50% more).</li>
<li><b>Scale ahead</b>: autoscaling reacts in minutes — pre-scale (min replicas, HPA scheduled, KEDA cron), warm up LBs (AWS pre-warming for sudden spikes), raise cloud quotas weeks ahead, reserve capacity (ODCR / GCP reservations), scale DB read replicas, CDN caching.</li>
<li><b>Protect</b>: rate limiting, load shedding, graceful degradation (disable recommendations), queue-based buffering, circuit breakers.</li>
<li>Change freeze around the event, war room, dashboards, runbooks rehearsed.</li></ol>
<p>Ongoing capacity planning: trend usage vs organic growth monthly, track utilization efficiency (cost) vs headroom (reliability).</p>`,
    tips: ['Mention quotas, pre-scaling (autoscaling lag), N+1 zone headroom and the database as the usual bottleneck.'],
    tags: ['capacity-planning', 'load-testing', 'scaling']
  },
  {
    id: 'sre-010',
    cat: 'sre',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What makes a healthy on-call rotation?',
    a: `<ul><li><b>Rotation size</b>: at least 6–8 engineers for a single-site 24/7 rotation (or follow-the-sun across 2 sites with 12 h shifts) so each person is on call ≤ 1 week in 6–8.</li>
<li><b>Load</b>: Google targets ≤ 2 incidents per 12-hour shift; measure pages per shift and off-hours pages.</li>
<li>Primary + secondary escalation; clear escalation policies in PagerDuty/Opsgenie; MTTA expectations (e.g. ack in 5 min).</li>
<li><b>Runbooks</b> for every alert; access and tooling tested before the shift; handover notes at shift change.</li>
<li>Compensation / time off in lieu after night pages; no feature work expected while on call — use the time for toil reduction.</li>
<li>"You build it, you run it" — developers share on-call with SRE so incentives align.</li>
<li>Weekly on-call review: every page discussed, noisy alerts fixed.</li>
<li>Training: shadowing, game days, wheel of misfortune exercises.</li></ul>`,
    tips: ['Give numbers: rotation size and pages-per-shift targets.'],
    tags: ['on-call', 'sre-practices', 'culture']
  }
);
