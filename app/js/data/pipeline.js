/* CI/CD pipeline simulator + deployment strategies */
(function () {
  const CL = {
    aws: { reg: '123456789012.dkr.ecr.us-east-1.amazonaws.com/shop/orders', regLogin: 'aws ecr get-login-password | docker login --username AWS --password-stdin 123456789012.dkr.ecr.us-east-1.amazonaws.com', creds: 'aws eks update-kubeconfig --name prod-eks --region us-east-1', cluster: 'EKS', regName: 'ECR', auth: 'OIDC → IAM role (sts:AssumeRoleWithWebIdentity)', mon: 'CloudWatch', native: 'CodePipeline + CodeBuild' },
    gcp: { reg: 'us-central1-docker.pkg.dev/acme-prod/shop/orders', regLogin: 'gcloud auth configure-docker us-central1-docker.pkg.dev', creds: 'gcloud container clusters get-credentials prod-gke --region us-central1', cluster: 'GKE', regName: 'Artifact Registry', auth: 'Workload Identity Federation → service account', mon: 'Cloud Monitoring', native: 'Cloud Build + Cloud Deploy' },
    azure: { reg: 'acmeprod.azurecr.io/shop/orders', regLogin: 'az acr login --name acmeprod', creds: 'az aks get-credentials --resource-group rg-prod --name aks-prod', cluster: 'AKS', regName: 'ACR', auth: 'Federated credential → Entra managed identity', mon: 'Azure Monitor', native: 'Azure Pipelines' }
  };

  const STAGES = [
    { id: 'source', name: 'Source', icon: '🌿', dur: 900, tl: 'webhook',
      desc: 'A merge to <code>main</code> (or a PR) fires a webhook. The pipeline checks out the exact commit SHA - everything downstream is traceable to it.',
      tools: { aws: 'CodeConnections (GitHub/GitLab/Bitbucket) or CodeCommit', gcp: 'Cloud Build triggers (GitHub App / Cloud Source / GitLab)', azure: 'Azure Repos / GitHub service connection' },
      best: ['Trunk-based development with short-lived branches', 'Branch protection: required reviews + status checks', 'Signed commits for supply-chain integrity'],
      logs: c => [['cmd', '$ git clone --depth 50 https://git.example.com/shop/orders.git'], ['', 'Cloning into \'orders\'...'], ['', 'HEAD is now at 7f3c2ab feat(orders): add idempotency key'], ['ok', '✔ Source ready @ 7f3c2ab (branch main)']] },
    { id: 'build', name: 'Build & Unit test', icon: '🏗️', dur: 1800, tl: 'compile · test',
      desc: 'Compile and run fast unit tests with dependency caching. Fail fast: this stage should finish in a few minutes.',
      tools: { aws: 'CodeBuild (buildspec.yml), S3/local cache', gcp: 'Cloud Build steps, Kaniko cache', azure: 'Azure Pipelines Microsoft-hosted / self-hosted agents, Cache@2 task' },
      best: ['Cache dependencies (~/.m2, node_modules) keyed on lockfile hash', 'Parallelize test shards', 'Publish JUnit reports and coverage as artifacts'],
      logs: c => [['cmd', '$ ./mvnw -B -T 1C verify'], ['dim', '[INFO] Downloading from cache: 412 artifacts restored'], ['', '[INFO] Tests run: 486, Failures: 0, Errors: 0, Skipped: 2'], ['', '[INFO] Coverage: 84.2% lines (JaCoCo)'], ['ok', '✔ BUILD SUCCESS in 1m 48s']] },
    { id: 'quality', name: 'Quality gate', icon: '📏', dur: 1100, tl: 'SonarQube',
      desc: 'Static analysis (bugs, code smells, duplication) and coverage thresholds on <b>new code</b>. The pipeline waits for the gate result and fails if it is red.',
      tools: { aws: 'SonarQube / SonarCloud, CodeGuru Reviewer', gcp: 'SonarQube / SonarCloud', azure: 'SonarQube extension for Azure DevOps' },
      best: ['Gate on new code, not legacy totals', 'Coverage ≥ 80% on new code', 'Block on new critical bugs / vulnerabilities'],
      logs: c => [['cmd', '$ mvn sonar:sonar -Dsonar.qualitygate.wait=true'], ['', 'Quality Gate: Coverage on New Code 87.1% (≥ 80%) ✓'], ['', 'New Bugs: 0 · New Vulnerabilities: 0 · Duplications 1.2%'], ['ok', '✔ Quality Gate PASSED']] },
    { id: 'sast', name: 'SAST · SCA · Secrets', icon: '🛡️', dur: 1300, tl: 'shift-left security',
      desc: 'Shift-left security: <b>SAST</b> scans source code, <b>SCA</b> checks open-source dependencies against CVE databases, <b>secret scanning</b> stops leaked credentials, <b>IaC scanning</b> catches misconfigurations.',
      tools: { aws: 'CodeGuru Security / Semgrep, Inspector SBOM, Snyk, gitleaks', gcp: 'Semgrep, Snyk, OSV-Scanner, gitleaks', azure: 'GitHub Advanced Security for Azure DevOps (CodeQL, dependency & secret scanning)' },
      best: ['Fail on high/critical with an exception workflow', 'Run secret scanning as a pre-commit hook too', 'Track SBOMs for every build'],
      logs: c => [['cmd', '$ semgrep ci --config p/owasp-top-ten'], ['', 'Ran 1,184 rules on 342 files: 0 blocking findings'], ['cmd', '$ snyk test --severity-threshold=high'], ['', '✓ Tested 213 dependencies for known issues, no high/critical vulnerable paths'], ['cmd', '$ gitleaks detect --redact'], ['ok', '✔ no leaks found']] },
    { id: 'image', name: 'Container build', icon: '🐳', dur: 1600, tl: 'multi-stage',
      desc: 'Build an OCI image with a <b>multi-stage Dockerfile</b> (build in JDK image, run on distroless JRE as non-root). Tag with the immutable git SHA - never rely on <code>latest</code>.',
      tools: { aws: 'Docker BuildKit in CodeBuild (privileged) or Kaniko', gcp: 'Cloud Build docker / Kaniko / Buildpacks', azure: 'Docker@2 task or ACR Tasks (az acr build)' },
      best: ['Order layers for cache hits (deps before source)', 'Distroless/minimal base, non-root USER', 'Pin base image by digest; rebuild regularly for patches'],
      logs: c => [['cmd', `$ docker buildx build -t ${c.reg}:7f3c2ab --cache-from type=registry,ref=${c.reg}:cache .`], ['dim', ' => CACHED [build 2/5] COPY pom.xml .'], ['dim', ' => CACHED [build 3/5] RUN mvn dependency:go-offline'], ['', ' => [build 4/5] COPY src ./src  &&  RUN mvn package -DskipTests'], ['', ' => [runtime 2/2] COPY --from=build /app/target/app.jar /app.jar'], ['ok', '✔ image built: 87.4MB (distroless/java21, USER nonroot)']] },
    { id: 'scan', name: 'Image scan · SBOM · sign', icon: '🔍', dur: 1300, tl: 'Trivy · cosign',
      desc: 'Scan the image for OS/library CVEs, generate an <b>SBOM</b>, and <b>sign</b> it (cosign / Notation). The cluster admission policy later verifies the signature, so only pipeline-built images can run.',
      tools: { aws: 'Trivy / Amazon Inspector, AWS Signer (Notation)', gcp: 'Artifact Analysis + Binary Authorization attestations', azure: 'Defender for Containers, Notation with Key Vault' },
      best: ['Fail on fixable CRITICAL CVEs', 'Store SBOM (Syft, CycloneDX/SPDX) as an attestation', 'Enforce signatures with Kyverno / Gatekeeper / Binary Authorization'],
      fail: 'cve',
      logs: (c, f) => f === 'cve'
        ? [['cmd', `$ trivy image --exit-code 1 --severity CRITICAL ${c.reg}:7f3c2ab`], ['', 'Total: 1 (CRITICAL: 1)'], ['err', '│ libssl3 │ CVE-2026-0042 │ CRITICAL │ 3.0.13-1 │ fixed in 3.0.15-1 │'], ['err', '✖ Critical vulnerability with available fix - failing the build'], ['warn', '→ Fix: bump base image digest, rebuild. Pipeline stopped; nothing was deployed.']]
        : [['cmd', `$ trivy image --exit-code 1 --severity CRITICAL ${c.reg}:7f3c2ab`], ['', 'Total: 0 (CRITICAL: 0)  HIGH: 2 (no fix available, accepted in .trivyignore with expiry)'], ['cmd', '$ syft packages . -o cyclonedx-json > sbom.json'], ['cmd', '$ cosign sign --yes --key kms://... image@sha256:9be1…'], ['ok', '✔ image signed, SBOM attested']] },
    { id: 'push', name: 'Push to registry', icon: '📦', dur: 900, tl: 'immutable tag',
      desc: 'Push to the private registry with <b>immutable tags</b> and scan-on-push. Promotion across environments re-uses the same digest - build once, deploy many.',
      tools: { aws: 'Amazon ECR (immutable tags, replication, lifecycle policies)', gcp: 'Artifact Registry (vulnerability scanning, cleanup policies)', azure: 'Azure Container Registry (geo-replication, ACR tasks)' },
      best: ['Build once, promote the same digest dev → prod', 'Lifecycle/cleanup policies to control cost', 'Pull-through cache for Docker Hub rate limits'],
      logs: c => [['cmd', `$ ${c.regLogin}`], ['', 'Login Succeeded'], ['cmd', `$ docker push ${c.reg}:7f3c2ab`], ['ok', `✔ pushed digest sha256:9be1c0… to ${c.regName}`]] },
    { id: 'dev', name: 'Deploy to dev', icon: '🧪', dur: 1400, tl: 'GitOps / Helm',
      desc: 'Deploy automatically to dev. With GitOps the pipeline only commits the new image tag to the config repo; Argo CD/Flux pulls and applies it. With push-based CD the pipeline runs <code>helm upgrade</code>.',
      tools: { aws: 'Argo CD on EKS / CodeDeploy / helm', gcp: 'Cloud Deploy (Skaffold) / Config Sync / Argo CD', azure: 'Flux (AKS GitOps extension) / Argo CD / KubernetesManifest task' },
      best: ['Pull-based GitOps: no cluster credentials in CI', '`helm upgrade --install --atomic --wait` for push model', 'Ephemeral preview environments per PR'],
      logs: c => [['cmd', '$ yq -i \'.image.tag = "7f3c2ab"\' envs/dev/orders/values.yaml && git commit -am "orders: 7f3c2ab" && git push'], ['', 'argocd: app orders-dev OutOfSync → Syncing'], ['', 'deployment.apps/orders configured · rollout 3/3 replicas updated'], ['ok', '✔ orders-dev Synced & Healthy']] },
    { id: 'test', name: 'Integration · E2E · DAST', icon: '🧬', dur: 1700, tl: 'test env',
      desc: 'Run API integration tests, contract tests (Pact), smoke/E2E (Playwright), performance smoke (k6) and <b>DAST</b> (OWASP ZAP) against the deployed dev/staging environment.',
      tools: { aws: 'CodeBuild test projects, Device Farm', gcp: 'Cloud Build test steps', azure: 'Azure Test Plans, Azure Load Testing' },
      best: ['Keep E2E suites small and stable; quarantine flaky tests', 'Contract tests catch breaking API changes between services', 'k6 thresholds as a gate (p95 < 300ms)'],
      logs: c => [['cmd', '$ npx playwright test --project=api-smoke'], ['', '  42 passed (38.2s)'], ['cmd', '$ k6 run --vus 50 --duration 1m perf/smoke.js'], ['', '  http_req_duration p(95)=184ms ✓  http_req_failed 0.02% ✓'], ['cmd', '$ zap-baseline.py -t https://orders.dev.example.com'], ['ok', '✔ PASS: 0 high alerts']] },
    { id: 'approval', name: 'Approval gate', icon: '✋', dur: 1500, tl: 'change mgmt', gate: true,
      desc: 'Production requires an approval / change record (or automated change-risk scoring). In mature setups this is automated using test + SLO signals; regulated industries keep a manual gate with audit trail.',
      tools: { aws: 'CodePipeline manual approval action (SNS notification)', gcp: 'Cloud Deploy approval (roles/clouddeploy.approver)', azure: 'Environment approvals & checks (ServiceNow change, business hours)' },
      best: ['Approvals by someone other than the author (4-eyes)', 'Deployment freeze windows encoded as checks', 'Record who approved what (audit)'],
      logs: c => [['warn', '⏸ Waiting for approval: deploy orders@7f3c2ab to production'], ['', 'Change CHG0042183 linked · risk: low'], ['ok', '✔ Approved by release-manager (4-eyes rule satisfied)']] },
    { id: 'prod', name: 'Prod canary', icon: '🐤', dur: 2600, tl: '10% → 50% → 100%',
      desc: 'Progressive delivery: shift 10% of traffic to the new version, run automated analysis on error rate / latency, then 50%, then 100%. Abort = instant shift back to stable.',
      tools: { aws: 'Argo Rollouts / CodeDeploy canary (ECS, Lambda) / App Mesh', gcp: 'Cloud Deploy canary (GKE, Cloud Run) / Argo Rollouts', azure: 'Flagger / Argo Rollouts / App Service slot traffic routing' },
      best: ['Analysis on SLIs, not just pod health', 'Bake time between steps', 'Region-by-region waves for global services'],
      fail: 'canary',
      logs: (c, f) => f === 'canary'
        ? [['', 'rollout orders: setWeight 10 → canary pods 1/1 Ready'], ['', `analysis (${c.mon}/Prometheus): error-rate = 4.7% (threshold < 1%) ✖`], ['err', '✖ AnalysisRun failed 3/3 measurements → aborting rollout'], ['warn', '↩ Traffic shifted back 100% to stable (v7f3a1e) in 4s · canary scaled to 0'], ['err', '✖ Deployment aborted - automatic rollback complete. Users impacted: ~10% for 2 min']]
        : [['', 'rollout orders: setWeight 10 · pause 5m'], ['', `analysis (${c.mon}/Prometheus): error-rate 0.08% ✓  p99 212ms ✓`], ['', 'setWeight 50 · pause 10m · analysis ✓'], ['', 'setWeight 100 · stable ReplicaSet scaled down'], ['ok', '✔ Rollout complete: orders@7f3c2ab is 100% live']] },
    { id: 'verify', name: 'Verify & observe', icon: '🔭', dur: 1200, tl: 'SLO · DORA',
      desc: 'Post-deploy verification: SLO burn-rate alerts, synthetic checks, deployment markers on dashboards. DORA metrics (deploy frequency, lead time, change failure rate, MTTR) are computed from pipeline events.',
      tools: { aws: 'CloudWatch Synthetics, X-Ray, DevOps Guru', gcp: 'Cloud Monitoring uptime checks, Cloud Trace, SLO monitoring', azure: 'Application Insights availability tests, Azure Monitor alerts' },
      best: ['Deployment annotations on Grafana dashboards', 'Error budget policy decides when to freeze releases', 'Notify Slack/Teams with change summary'],
      logs: (c, f) => f === 'canary'
        ? [['warn', 'Incident auto-created: INC-1042 (canary failure)'], ['', 'Post-incident: add regression test, fix null handling in v7f3c2ab'], ['dim', 'DORA: change failure recorded · MTTR 4m (auto rollback)']]
        : [['', 'Synthetic checks: 12/12 passing from 3 regions'], ['', 'SLO availability 99.95% · error budget remaining 78%'], ['ok', '✔ Release 7f3c2ab verified · lead time for change: 41 min']] }
  ];

  const ENGINES = {
    native: { name: c => CL[c].native, file: c => ({ aws: 'buildspec.yml', gcp: 'cloudbuild.yaml', azure: 'azure-pipelines.yml' })[c] },
    jenkins: { name: () => 'Jenkins', file: () => 'Jenkinsfile' },
    gitlab: { name: () => 'GitLab CI', file: () => '.gitlab-ci.yml' },
    github: { name: () => 'GitHub Actions', file: () => '.github/workflows/deploy.yml' },
    argocd: { name: () => 'Argo CD + Rollouts (GitOps)', file: () => 'argocd-app.yaml + rollout.yaml' }
  };

  function config(engine, c) {
    const k = CL[c];
    if (engine === 'native') {
      if (c === 'aws') return `# buildspec.yml - executed by CodeBuild inside CodePipeline
version: 0.2
env:
  variables:
    REPO: ${k.reg}
phases:
  install:
    runtime-versions: { java: corretto21 }
  pre_build:
    commands:
      - ${k.regLogin}
      - TAG=$CODEBUILD_RESOLVED_SOURCE_VERSION
  build:
    commands:
      - ./mvnw -B verify sonar:sonar -Dsonar.qualitygate.wait=true
      - docker build -t $REPO:$TAG .
      - trivy image --exit-code 1 --severity CRITICAL $REPO:$TAG
  post_build:
    commands:
      - docker push $REPO:$TAG
      - printf '[{"name":"orders","imageUri":"%s"}]' $REPO:$TAG > imagedefinitions.json
reports:
  junit: { files: ['target/surefire-reports/*.xml'], file-format: JUNITXML }
cache:
  paths: ['/root/.m2/**/*']
artifacts:
  files: [imagedefinitions.json, k8s/**/*]

# CodePipeline stages: Source (CodeConnections) → Build (this file)
#   → Deploy-dev (EKS via CodeBuild 'kubectl/helm' or ECS deploy action)
#   → Manual approval (SNS) → Deploy-prod (CodeDeploy blue/green for ECS, canary for Lambda)`;
      if (c === 'gcp') return `# cloudbuild.yaml - Cloud Build trigger on push to main
steps:
  - id: test
    name: maven:3.9-eclipse-temurin-21
    entrypoint: mvn
    args: ['-B', 'verify']
  - id: build
    name: gcr.io/cloud-builders/docker
    args: ['build', '-t', '${k.reg}:$SHORT_SHA', '.']
  - id: scan
    name: aquasec/trivy
    args: ['image', '--exit-code', '1', '--severity', 'CRITICAL', '${k.reg}:$SHORT_SHA']
  - id: push
    name: gcr.io/cloud-builders/docker
    args: ['push', '${k.reg}:$SHORT_SHA']
  - id: release
    name: gcr.io/google.com/cloudsdktool/cloud-sdk
    entrypoint: gcloud
    args: ['deploy', 'releases', 'create', 'rel-$SHORT_SHA',
           '--delivery-pipeline=orders', '--region=us-central1',
           '--images=orders=${k.reg}:$SHORT_SHA']
options:
  logging: CLOUD_LOGGING_ONLY
serviceAccount: projects/acme-prod/serviceAccounts/cloudbuild-deployer@acme-prod.iam.gserviceaccount.com

---
# clouddeploy.yaml - promotion dev → staging → prod (canary + approval)
apiVersion: deploy.cloud.google.com/v1
kind: DeliveryPipeline
metadata: { name: orders }
serialPipeline:
  stages:
    - targetId: dev
    - targetId: staging
    - targetId: prod
      strategy:
        canary:
          runtimeConfig: { kubernetes: { serviceNetworking: { service: orders, deployment: orders } } }
          canaryDeployment: { percentages: [10, 50], verify: true }
---
apiVersion: deploy.cloud.google.com/v1
kind: Target
metadata: { name: prod }
requireApproval: true
gke: { cluster: projects/acme-prod/locations/us-central1/clusters/prod-gke }`;
      return `# azure-pipelines.yml - multi-stage YAML pipeline
trigger: { branches: { include: [main] } }
variables:
  image: ${k.reg}
  tag: $(Build.SourceVersion)
stages:
- stage: Build
  jobs:
  - job: build
    pool: { vmImage: ubuntu-latest }
    steps:
    - task: Maven@4
      inputs: { goals: 'verify', publishJUnitResults: true }
    - task: Docker@2
      inputs:
        containerRegistry: acr-connection
        repository: shop/orders
        command: buildAndPush
        tags: $(tag)
    - script: trivy image --exit-code 1 --severity CRITICAL $(image):$(tag)
- stage: Dev
  dependsOn: Build
  jobs:
  - deployment: deploy_dev
    environment: orders-dev
    strategy:
      runOnce:
        deploy:
          steps:
          - task: KubernetesManifest@1
            inputs:
              action: deploy
              connectionType: azureResourceManager
              azureSubscriptionConnection: prod-wif     # workload identity federation
              azureResourceGroup: rg-dev
              kubernetesCluster: aks-dev
              manifests: k8s/*.yaml
              containers: $(image):$(tag)
- stage: Prod
  dependsOn: Dev
  jobs:
  - deployment: deploy_prod
    environment: orders-prod        # approvals & checks configured on the environment
    strategy:
      canary:
        increments: [10, 50]
        deploy:
          steps:
          - task: KubernetesManifest@1
            inputs: { action: $(strategy.action), strategy: canary, percentage: $(strategy.increment), manifests: k8s/*.yaml, containers: $(image):$(tag) }
        on:
          failure:
            steps:
            - task: KubernetesManifest@1
              inputs: { action: reject, strategy: canary, manifests: k8s/*.yaml }`;
    }
    if (engine === 'jenkins') return `// Jenkinsfile - declarative pipeline, agents as Kubernetes pods
@Library('platform-shared-lib@v3') _          // shared library: reusable steps
pipeline {
  agent {
    kubernetes { yamlFile 'ci/build-pod.yaml' }   // maven + kaniko + trivy containers
  }
  options { timeout(time: 30, unit: 'MINUTES'); buildDiscarder(logRotator(numToKeepStr: '30')); disableConcurrentBuilds() }
  environment {
    IMAGE = '${k.reg}'
    TAG   = "\${env.GIT_COMMIT.take(7)}"
  }
  stages {
    stage('Build & Test') {
      steps { container('maven') { sh './mvnw -B verify' } }
      post  { always { junit 'target/surefire-reports/*.xml' } }
    }
    stage('Quality Gate') {
      steps {
        withSonarQubeEnv('sonar') { container('maven') { sh './mvnw sonar:sonar' } }
        timeout(time: 5, unit: 'MINUTES') { waitForQualityGate abortPipeline: true }
      }
    }
    stage('Security scans') {
      parallel {
        stage('SCA')     { steps { sh 'snyk test --severity-threshold=high' } }
        stage('Secrets') { steps { sh 'gitleaks detect --redact' } }
      }
    }
    stage('Image') {
      steps {
        container('kaniko') { sh '/kaniko/executor --destination=$IMAGE:$TAG --cache=true' }
        container('trivy')  { sh 'trivy image --exit-code 1 --severity CRITICAL $IMAGE:$TAG' }
      }
    }
    stage('Deploy dev') {
      steps { sh '${k.creds} && helm upgrade --install orders charts/orders -n dev --set image.tag=$TAG --atomic --wait' }
    }
    stage('Approve prod') {
      when { branch 'main' }
      steps { input message: 'Deploy to production?', submitter: 'release-managers' }
    }
    stage('Deploy prod') {
      when { branch 'main' }
      steps { sh 'kubectl argo rollouts set image orders orders=$IMAGE:$TAG -n prod' }
    }
  }
  post {
    failure { slackSend channel: '#deploys', color: 'danger', message: "FAILED \${env.JOB_NAME} #\${env.BUILD_NUMBER}" }
  }
}
// Credentials: ${k.auth} via the pod's workload identity - no static keys in Jenkins.`;
    if (engine === 'gitlab') return `# .gitlab-ci.yml
stages: [build, test, security, package, deploy-dev, deploy-prod]
variables:
  IMAGE: ${k.reg}
  TAG: $CI_COMMIT_SHORT_SHA
default:
  cache: { key: { files: [pom.xml] }, paths: [.m2/repository] }

include:
  - template: Jobs/SAST.gitlab-ci.yml
  - template: Jobs/Secret-Detection.gitlab-ci.yml
  - template: Jobs/Dependency-Scanning.gitlab-ci.yml

build:
  stage: build
  image: maven:3.9-eclipse-temurin-21
  script: ./mvnw -B -Dmaven.repo.local=.m2/repository verify
  artifacts: { reports: { junit: target/surefire-reports/*.xml }, paths: [target/*.jar] }

package:
  stage: package
  image: { name: gcr.io/kaniko-project/executor:debug, entrypoint: [""] }
  needs: [build]                       # DAG - starts as soon as build finishes
  id_tokens:
    CLOUD_OIDC_TOKEN: { aud: https://gitlab.example.com }   # ${k.auth}
  script:
    - /kaniko/executor --context $CI_PROJECT_DIR --destination $IMAGE:$TAG
    - trivy image --exit-code 1 --severity CRITICAL $IMAGE:$TAG

deploy-dev:
  stage: deploy-dev
  image: alpine/k8s:1.30.2
  environment: { name: dev, url: https://orders.dev.example.com }
  script:
    - ${k.creds}
    - helm upgrade --install orders charts/orders -n dev --set image.tag=$TAG --atomic --wait
  rules: [{ if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH }]

deploy-prod:
  stage: deploy-prod
  image: alpine/k8s:1.30.2
  environment: { name: production, url: https://orders.example.com }
  script:
    - ${k.creds}
    - kubectl argo rollouts set image orders orders=$IMAGE:$TAG -n prod
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
      when: manual                     # + protected environment approvals
  resource_group: production           # serialize prod deploys`;
    if (engine === 'github') {
      const auth = {
        aws: `      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789012:role/gha-deployer
          aws-region: us-east-1
      - uses: aws-actions/amazon-ecr-login@v2`,
        gcp: `      - uses: google-github-actions/auth@v2
        with:
          workload_identity_provider: projects/123/locations/global/workloadIdentityPools/github/providers/gh
          service_account: deployer@acme-prod.iam.gserviceaccount.com
      - uses: google-github-actions/setup-gcloud@v2
      - run: gcloud auth configure-docker us-central1-docker.pkg.dev --quiet`,
        azure: `      - uses: azure/login@v2
        with:
          client-id: \${{ secrets.AZURE_CLIENT_ID }}        # federated credential, no secret
          tenant-id: \${{ secrets.AZURE_TENANT_ID }}
          subscription-id: \${{ secrets.AZURE_SUBSCRIPTION_ID }}
      - run: az acr login --name acmeprod`
      }[c];
      return `# .github/workflows/deploy.yml
name: build-and-deploy
on:
  push: { branches: [main] }
permissions:
  id-token: write      # OIDC token for keyless cloud auth
  contents: read
concurrency: { group: deploy-\${{ github.ref }}, cancel-in-progress: false }
env:
  IMAGE: ${k.reg}
jobs:
  build:
    runs-on: ubuntu-latest
    outputs: { tag: \${{ steps.meta.outputs.tag }} }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with: { distribution: temurin, java-version: '21', cache: maven }
      - run: ./mvnw -B verify
      - id: meta
        run: echo "tag=\${GITHUB_SHA::7}" >> "$GITHUB_OUTPUT"
${auth}
      - uses: docker/build-push-action@v6
        with:
          push: true
          tags: \${{ env.IMAGE }}:\${{ steps.meta.outputs.tag }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
      - uses: aquasecurity/trivy-action@0.28.0
        with: { image-ref: '\${{ env.IMAGE }}:\${{ steps.meta.outputs.tag }}', severity: CRITICAL, exit-code: '1' }

  deploy-prod:
    needs: build
    runs-on: ubuntu-latest
    environment: production          # required reviewers + wait timer
    steps:
      - uses: actions/checkout@v4
        with: { repository: acme/gitops-config, token: \${{ secrets.GITOPS_TOKEN }} }
      - run: |
          yq -i '.image.tag = "\${{ needs.build.outputs.tag }}"' envs/prod/orders/values.yaml
          git commit -am "orders: \${{ needs.build.outputs.tag }}" && git push
      # Argo CD picks up the change (pull-based GitOps)`;
    }
    return `# argocd-app.yaml - Argo CD watches the config repo and syncs ${k.cluster}
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata: { name: orders-prod, namespace: argocd }
spec:
  project: shop
  source:
    repoURL: https://git.example.com/acme/gitops-config.git
    targetRevision: main
    path: envs/prod/orders
    helm: { valueFiles: [values.yaml] }
  destination: { server: https://kubernetes.default.svc, namespace: prod }
  syncPolicy:
    automated: { prune: true, selfHeal: true }   # drift is auto-corrected
    syncOptions: [CreateNamespace=true]
---
# rollout.yaml - Argo Rollouts progressive canary with automated analysis
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata: { name: orders }
spec:
  replicas: 6
  selector: { matchLabels: { app: orders } }
  template:
    metadata: { labels: { app: orders } }
    spec:
      containers:
        - name: orders
          image: ${k.reg}:7f3c2ab
          readinessProbe: { httpGet: { path: /ready, port: 8080 } }
  strategy:
    canary:
      canaryService: orders-canary
      stableService: orders-stable
      trafficRouting: { nginx: { stableIngress: orders } }
      steps:
        - setWeight: 10
        - pause: { duration: 5m }
        - analysis: { templates: [{ templateName: error-rate }] }
        - setWeight: 50
        - pause: { duration: 10m }
---
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata: { name: error-rate }
spec:
  metrics:
    - name: error-rate
      interval: 1m
      failureLimit: 2
      successCondition: result[0] < 0.01
      provider:
        prometheus:
          address: http://prometheus.monitoring:9090
          query: |
            sum(rate(http_requests_total{app="orders",code=~"5.."}[2m]))
            / sum(rate(http_requests_total{app="orders"}[2m]))`;
  }

  /* ---------------- Deployment strategies ---------------- */
  const P = (s) => s.split(' ').map(x => x === '_' ? null : x); // tokens: 1, 2, 1s(start) 2s, 1t(terminating) 2t
  const STRATEGIES = [
    { id: 'recreate', name: 'Recreate', icon: '♻️', downtime: 'Yes', rollback: 'Slow (redeploy)', cost: '1x', risk: 'High',
      summary: 'Kill all old pods, then start new ones. Simple, but causes downtime. Use only when two versions cannot run at the same time (e.g. exclusive DB schema lock) or for dev.',
      tools: { aws: 'ECS/EKS strategy Recreate, CodeDeploy AllAtOnce in-place', gcp: 'GKE Deployment strategy: Recreate', azure: 'AKS Deployment strategy: Recreate' },
      frames: [
        { pods: P('1 1 1 1'), w2: 0, t: 'v1 is live on 4 pods.' },
        { pods: P('1t 1t 1t 1t'), w2: 0, t: 'All v1 pods terminate at once…' },
        { pods: P('_ _ _ _'), w2: 0, t: '⚠ DOWNTIME - no pods available. Users get 503s.' },
        { pods: P('2s 2s 2s 2s'), w2: 100, t: 'v2 pods starting (still unavailable until Ready).' },
        { pods: P('2 2 2 2'), w2: 100, t: 'v2 is live. Rollback means another full redeploy with downtime.' }
      ] },
    { id: 'rolling', name: 'Rolling update', icon: '🔄', downtime: 'No', rollback: 'Medium (roll back again)', cost: '~1x (+surge)', risk: 'Medium',
      summary: 'Replace pods gradually: <code>maxSurge</code> extra new pods are created, old ones removed once new ones are Ready (<code>maxUnavailable</code>). The Kubernetes default. Both versions serve traffic during the rollout - they must be compatible.',
      tools: { aws: 'EKS Deployment, ECS rolling (minimumHealthyPercent/maximumPercent), ASG Instance Refresh', gcp: 'GKE Deployment, MIG rolling update (maxSurge/maxUnavailable)', azure: 'AKS Deployment, VMSS rolling upgrade, App Service' },
      frames: [
        { pods: P('1 1 1 1'), w2: 0, t: 'v1 on 4 pods. Strategy: maxSurge=1, maxUnavailable=0.' },
        { pods: P('1 1 1 1 2s'), w2: 0, t: 'Surge: one v2 pod starts (5 pods total).' },
        { pods: P('1t 1 1 1 2'), w2: 25, t: 'v2 pod Ready → receives traffic; one v1 pod terminates (graceful drain).' },
        { pods: P('2s 1 1 1 2'), w2: 25, t: 'Next v2 pod starting…' },
        { pods: P('2 1t 1 1 2'), w2: 50, t: '50/50 - both versions serve users simultaneously.' },
        { pods: P('2 2 1t 1 2'), w2: 75, t: 'Continuing batch by batch…' },
        { pods: P('2 2 2 1t 2'), w2: 90, t: 'Last v1 pod draining.' },
        { pods: P('2 2 2 2'), w2: 100, t: '✔ Done. kubectl rollout undo would roll back the same gradual way.' }
      ] },
    { id: 'bluegreen', name: 'Blue / Green', icon: '🔵', downtime: 'No', rollback: 'Instant (switch back)', cost: '2x during release', risk: 'Low', envs: true,
      summary: 'Run a full parallel <b>green</b> environment with the new version, test it with zero user traffic, then flip the router / LB / Service selector all at once. Keep blue for instant rollback.',
      tools: { aws: 'CodeDeploy blue/green (ECS, EC2 ASG), ALB target group swap, Route 53 weighted', gcp: 'Two MIGs/Deployments + LB backend switch, Cloud Run revisions, Cloud Deploy', azure: 'App Service deployment slots (swap), Front Door / App Gateway backend switch, Container Apps revisions' },
      frames: [
        { pods: P('1 1 1 1 _ _ _ _'), w2: 0, t: 'BLUE (v1) serves 100%. Green environment is empty.' },
        { pods: P('1 1 1 1 2s 2s 2s 2s'), w2: 0, t: 'Provision GREEN with v2 - full capacity, receiving no user traffic.' },
        { pods: P('1 1 1 1 2 2 2 2'), w2: 0, t: 'Green is Ready. Run smoke tests against the test listener / staging slot.' },
        { pods: P('1 1 1 1 2 2 2 2'), w2: 100, t: '🔀 SWITCH: router points 100% to green in one step.' },
        { pods: P('1 1 1 1 2 2 2 2'), w2: 100, t: 'Blue kept idle for fast rollback (switch back = seconds) during the bake period.' },
        { pods: P('1t 1t 1t 1t 2 2 2 2'), w2: 100, t: 'Bake period passed → blue torn down (or becomes next release\'s green).' }
      ] },
    { id: 'canary', name: 'Canary', icon: '🐤', downtime: 'No', rollback: 'Fast (shift weight to 0)', cost: '~1x + canary', risk: 'Lowest', canFail: true,
      summary: 'Send a small percentage of real traffic to the new version, measure SLIs (errors, latency), and increase step by step: 5% → 25% → 50% → 100%. Automated analysis aborts on regression. The gold standard at big tech.',
      tools: { aws: 'Argo Rollouts / Flagger on EKS, CodeDeploy canary (Lambda/ECS), ALB weighted target groups, App Mesh', gcp: 'Cloud Deploy canary, Cloud Run traffic split, Argo Rollouts, Istio', azure: 'Flagger / Argo Rollouts on AKS, Container Apps traffic split, Azure Pipelines canary strategy' },
      frames: [
        { pods: P('1 1 1 1'), w2: 0, t: 'v1 stable on 4 pods.' },
        { pods: P('1 1 1 1 2s'), w2: 0, t: 'Deploy one canary pod (v2).' },
        { pods: P('1 1 1 1 2'), w2: 10, t: 'Shift 10% traffic → analysis: error rate & p99 latency vs baseline…', check: true },
        { pods: P('1 1 1 1 2 2s'), w2: 10, t: 'Analysis passed ✓ - scaling canary.' },
        { pods: P('1 1 1 1 2 2'), w2: 30, t: '30% → analysis…', check: true },
        { pods: P('1 1 2 2 2 2'), w2: 60, t: '60% - stable shrinking, canary growing.' },
        { pods: P('2 2 2 2'), w2: 100, t: '✔ 100% - promoted. Stable ReplicaSet scaled down.' }
      ],
      failFrames: [
        { pods: P('1 1 1 1'), w2: 0, t: 'v1 stable on 4 pods.' },
        { pods: P('1 1 1 1 2s'), w2: 0, t: 'Deploy one canary pod (v2 - contains a bug).' },
        { pods: P('1 1 1 1 2'), w2: 10, t: 'Shift 10% → analysis… error rate 4.7% (threshold 1%) ✖', bad: true },
        { pods: P('1 1 1 1 2t'), w2: 0, t: '↩ ABORT: weight back to 0% in seconds, canary scaled down. Only 10% of users saw errors for ~2 min.' },
        { pods: P('1 1 1 1'), w2: 0, t: 'Stable untouched. Incident ticket + fix forward.' }
      ] },
    { id: 'ab', name: 'A/B testing', icon: '🧪', downtime: 'No', rollback: 'Fast (routing rule)', cost: '~1x', risk: 'Low',
      summary: 'Route by <b>user attributes</b> (cookie, header, geo, user segment) rather than random percentage, to compare business metrics (conversion) between versions. A product experiment, not primarily a deployment safety mechanism.',
      tools: { aws: 'CloudFront Functions / Lambda@Edge routing, ALB header rules, CloudWatch Evidently (retired → AppConfig feature flags)', gcp: 'Istio / Gateway API header matching, Firebase A/B Testing', azure: 'Front Door rules engine, App Configuration feature flags with targeting' },
      frames: [
        { pods: P('1 1 2 2'), w2: 0, t: 'v1 (A) and v2 (B) deployed side by side.' },
        { pods: P('1 1 2 2'), w2: 50, seg: true, t: 'Header/cookie rule: segment "beta" → B, everyone else → A. Product team measures conversion.' },
        { pods: P('2 2 2 2'), w2: 100, t: 'B wins the experiment → rolled out to everyone.' }
      ] },
    { id: 'shadow', name: 'Shadow (dark launch)', icon: '👥', downtime: 'No', rollback: 'N/A (no user impact)', cost: '~2x', risk: 'None for users',
      summary: 'Mirror a copy of real production traffic to the new version; its responses are <b>discarded</b>. Validates performance and correctness under real load with zero user impact. Beware side effects (writes, emails, payments) - must be stubbed.',
      tools: { aws: 'App Mesh/Envoy or Istio mirroring on EKS, VPC Traffic Mirroring', gcp: 'Istio / Cloud Service Mesh traffic mirroring', azure: 'Istio-based service mesh add-on for AKS mirroring' },
      frames: [
        { pods: P('1 1 1 1 2s 2s'), w2: 0, t: 'v2 deployed alongside, no user traffic.' },
        { pods: P('1 1 1 1 2 2'), w2: 0, mirror: true, t: 'Mirror 100% of requests to v2 (ghost packets). Responses from v2 are thrown away; compare latency / errors / response diffs.' },
        { pods: P('1 1 1 1 2 2'), w2: 0, mirror: true, t: 'Confidence gained under real load → proceed with a canary.' }
      ] },
    { id: 'flags', name: 'Feature flags', icon: '🚩', downtime: 'No', rollback: 'Instant (flip flag)', cost: '1x', risk: 'Low',
      summary: '<b>Decouple deploy from release</b>: ship code dark behind a flag, then turn the feature on for internal users → 5% → everyone without redeploying. Kill-switch = instant rollback. Manage flag debt!',
      tools: { aws: 'AWS AppConfig feature flags', gcp: 'Firebase Remote Config / OpenFeature + LaunchDarkly / Unleash', azure: 'Azure App Configuration feature manager' },
      frames: [
        { pods: P('2 2 2 2'), w2: 0, t: 'v2 binary deployed everywhere with flag new-checkout = OFF (behaves like v1).' },
        { pods: P('2 2 2 2'), w2: 10, seg: true, t: 'Flag ON for 10% of users (targeting rule) - no deployment needed.' },
        { pods: P('2 2 2 2'), w2: 100, seg: true, t: 'Flag ON for 100%. Later: remove the flag from code (avoid flag debt).' }
      ] }
  ];

  window.PIPELINE = { CL, STAGES, ENGINES, config, STRATEGIES };
})();
