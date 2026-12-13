/* DevOps Hub - deep-dive topic pages: Docker, Ingress & Gateway API, Monitoring, Security, Disaster Recovery, Message Brokers.
   Each topic: { icon, title, eyebrow, intro, errors: <key in window.ERRORS>, tabs: [[key, label, html]] } */
(function () {
  const e = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const pre = (s, title) => (title ? `<div class="code-title">${title}</div>` : '') + `<pre>${e(s.replace(/^\n/, ''))}</pre>`;
  const bug = (title, symptom, identify, fix, why) => `<div class="bugfix">
      <div class="bf-h">🐞 ${title}</div>
      <div class="bf-grid">
        <div class="bf-col bf-bad"><b>Symptom / error</b>${pre(symptom)}</div>
        <div class="bf-col bf-id"><b>🔍 How to identify</b>${pre(identify)}</div>
        <div class="bf-col bf-ok"><b>✅ Fix</b>${pre(fix)}</div>
      </div>${why ? `<p class="small muted" style="margin:8px 0 0">💡 ${why}</p>` : ''}</div>`;
  const vs = (lt, lcode, lnote, rt, rcode, rnote) => `<div class="grid g2 vs">
      <div class="card vs-bad"><h4 style="margin-top:0">${lt}</h4>${pre(lcode)}<div class="small">${lnote}</div></div>
      <div class="card vs-good"><h4 style="margin-top:0">${rt}</h4>${pre(rcode)}<div class="small">${rnote}</div></div></div>`;

  window.TOPICS = {
    /* =================================================================== DOCKER */
    docker: {
      icon: '🐳', title: 'Docker & Container Images', eyebrow: 'Containers', errors: 'docker',
      intro: 'How images are built, why multi-stage builds matter, Dockerfile best practices, networking, volumes, and the errors you will actually hit - each with how to identify and fix it.',
      tabs: [
        ['basics', '📦 How it works', `
          <div class="grid g2">
            <div class="card"><h3 style="margin-top:0">Image vs container vs registry</h3>
              <ul class="ticks small">
                <li><b>Image</b> = read-only stack of <b>layers</b>; each Dockerfile instruction (RUN/COPY/ADD) creates one layer. Identified by tag (<code>orders:1.4.2</code>) or immutable digest (<code>@sha256:…</code>).</li>
                <li><b>Container</b> = running process from an image + a thin writable layer, isolated with Linux <b>namespaces</b> (pid, net, mnt, user) and limited with <b>cgroups</b> (CPU, memory).</li>
                <li><b>Registry</b> = image store (ECR, ACR, Artifact Registry, Docker Hub, Harbor).</li>
                <li><b>Runtime</b>: Docker Engine → containerd → runc. Kubernetes talks to containerd/CRI-O directly via CRI (dockershim removed in 1.24) - Docker-built images still work because they are OCI images.</li>
              </ul></div>
            <div class="card"><h3 style="margin-top:0">Layer caching - the #1 build-speed concept</h3>
              <p class="small">Docker reuses a cached layer if the instruction <i>and its inputs</i> are unchanged. As soon as one layer changes, <b>every layer below it is rebuilt</b>. So order instructions from least to most frequently changing:</p>
              ${pre(`FROM python:3.13-slim          # changes rarely
WORKDIR /app
COPY requirements.txt .         # changes sometimes
RUN pip install --no-cache-dir -r requirements.txt
COPY . .                        # changes every commit -> keep LAST
CMD ["gunicorn", "app:app", "-b", "0.0.0.0:8000"]`)}</div>
          </div>
          <div class="card mt"><h3 style="margin-top:0">Essential commands</h3><table>
            <tr><th>Command</th><th>What / when</th></tr>
            <tr><td><code>docker build -t app:1.0 .</code></td><td>Build an image from the Dockerfile in the current dir (context = <code>.</code>).</td></tr>
            <tr><td><code>docker buildx build --platform linux/amd64,linux/arm64 --push</code></td><td>Multi-architecture image (Mac M-series devs + x86 servers).</td></tr>
            <tr><td><code>docker run -d -p 8080:8000 --name app app:1.0</code></td><td>Run detached, map host port 8080 → container 8000.</td></tr>
            <tr><td><code>docker logs -f app</code> / <code>docker exec -it app sh</code></td><td>Follow logs / open shell inside a running container.</td></tr>
            <tr><td><code>docker inspect app</code></td><td>Full JSON: exit code, OOMKilled, mounts, network, env.</td></tr>
            <tr><td><code>docker history app:1.0</code> / <code>dive app:1.0</code></td><td>See layer sizes - find what bloats the image.</td></tr>
            <tr><td><code>docker system df</code> / <code>docker system prune</code></td><td>Disk usage / clean up unused data.</td></tr>
            <tr><td><code>docker compose up -d</code></td><td>Run a multi-container app locally from compose.yaml.</td></tr>
          </table></div>`],

        ['multistage', '🏗️ Multi-stage vs single-stage', `
          <p>A <b>single-stage</b> Dockerfile builds <i>and</i> runs in one image, so everything needed to compile (SDK, compilers, dev dependencies, source, caches) ships to production. A <b>multi-stage</b> Dockerfile uses several <code>FROM</code> statements: early stages build, the final stage copies <b>only the artifact</b> into a small runtime image. Only the last stage becomes the image you push.</p>
          ${vs('❌ Single-stage (Go) - 1.1 GB', `FROM golang:1.23
WORKDIR /src
COPY . .
RUN go build -o /app ./cmd/api
EXPOSE 8080
CMD ["/app"]`, 'Contains the full Go toolchain, source code, module cache, git, shell, hundreds of OS packages → <b>~1.1 GB</b>, 200+ CVEs in scans, slow pulls, source code leaked in image.',
          '✅ Multi-stage (Go) - 12 MB', `# ---- build stage ----
FROM golang:1.23 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download            # cached until deps change
COPY . .
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /app ./cmd/api

# ---- runtime stage ----
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /app /app
USER nonroot:nonroot
EXPOSE 8080
ENTRYPOINT ["/app"]`, 'Only the static binary + minimal base → <b>~12 MB</b>, no shell/package manager for attackers, near-zero CVEs, fast deploys and scale-out.')}
          <table class="mt"><tr><th>Aspect</th><th>Single-stage</th><th>Multi-stage</th></tr>
            <tr><td>Image size</td><td>Large (SDK + build deps)</td><td>Small (runtime + artifact only)</td></tr>
            <tr><td>Security / CVEs</td><td>Many packages, compilers, shells</td><td>Minimal surface, distroless possible</td></tr>
            <tr><td>Secrets / source leakage</td><td>Source & build args end up in layers</td><td>Build stage discarded</td></tr>
            <tr><td>Build caching</td><td>One long chain</td><td>Stages cached independently, can build in parallel (BuildKit)</td></tr>
            <tr><td>Pull / start time</td><td>Slow (esp. autoscaling)</td><td>Fast</td></tr>
            <tr><td>Debugging</td><td>Shell available</td><td>Use <code>kubectl debug</code> / a <code>:debug</code> image variant</td></tr>
            <tr><td>When to use</td><td>Quick local experiments, scripts</td><td><b>Always for production</b></td></tr></table>
          <h3 class="mt">More multi-stage examples</h3>
          <div class="grid g2">
            <div>${pre(`# Java / Spring Boot
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q dependency:go-offline
COPY src ./src
RUN mvn -q package -DskipTests

FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S app && adduser -S app -G app
WORKDIR /app
COPY --from=build /src/target/*.jar app.jar
USER app
ENTRYPOINT ["java","-XX:MaxRAMPercentage=75","-jar","app.jar"]`, 'Java: ~650 MB → ~190 MB')}</div>
            <div>${pre(`# React/Angular SPA served by a static web server
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080`, 'Frontend: ~1 GB node_modules → ~50 MB')}</div>
          </div>
          <p class="small muted">Tip: build a specific stage for tests with <code>docker build --target test .</code> - one Dockerfile serves CI tests and the production image.</p>
          ${bug('Multi-stage: "COPY --from=build: not found"', `ERROR: failed to compute cache key: "/src/target/app.jar": not found`, `docker build --target build -t dbg . && docker run --rm -it dbg ls -la /src/target
# artifact name/path differs from what COPY expects (e.g. app-1.4.2.jar)`, `COPY --from=build /src/target/*.jar /app/app.jar
# or set <finalName>app</finalName> in pom.xml`, 'Build the intermediate stage alone with --target to inspect its filesystem.')}
          ${bug('Distroless image: "exec: no such file or directory"', `exec /app: no such file or directory`, `file app   # "dynamically linked, interpreter /lib/ld-musl..." -> needs libc that the image lacks`, `RUN CGO_ENABLED=0 go build -o /app ./cmd/api     # fully static
# or use gcr.io/distroless/base (glibc) instead of static`, 'Binary built against glibc/musl but runtime image has no libc.')}`],

        ['best', '✅ Best practices', `
          <div class="grid g2">
            <div class="card"><h3 style="margin-top:0">Dockerfile checklist</h3><ul class="ticks small">
              <li>Pin base images by version (and digest for prod): <code>python:3.13.1-slim@sha256:…</code></li>
              <li>Multi-stage; minimal runtime (slim / alpine / distroless / chainguard).</li>
              <li><code>.dockerignore</code>: .git, node_modules, .env, tests, docs.</li>
              <li>Run as <b>non-root</b> (<code>USER 10001</code>); no <code>sudo</code>.</li>
              <li><b>Exec form</b> <code>CMD ["app"]</code> so the app is PID 1 and receives SIGTERM.</li>
              <li>One process per container; log to stdout/stderr.</li>
              <li>Never bake secrets in (<code>ARG</code>/<code>ENV</code> are visible in history) → use <code>RUN --mount=type=secret</code>.</li>
              <li><code>COPY</code> over <code>ADD</code> (ADD auto-extracts and fetches URLs).</li>
              <li><code>HEALTHCHECK</code> for compose/standalone (K8s uses probes instead).</li>
              <li>Scan (Trivy/Grype), generate SBOM (Syft), sign (cosign) in CI.</li>
            </ul></div>
            <div class="card"><h3 style="margin-top:0">Build secrets the right way</h3>
            ${pre(`# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json .npmrc.tmpl ./
# token available only during this RUN - not stored in any layer
RUN --mount=type=secret,id=npm_token \\
    NPM_TOKEN=$(cat /run/secrets/npm_token) npm ci

# build:
docker build --secret id=npm_token,env=NPM_TOKEN -t app .`)}
            <h4>CMD vs ENTRYPOINT</h4><p class="small"><code>ENTRYPOINT</code> = the executable (fixed); <code>CMD</code> = default arguments (overridable with <code>docker run img args</code>). Common pattern: <code>ENTRYPOINT ["/entrypoint.sh"]</code> + <code>CMD ["serve"]</code>, script ends with <code>exec "$@"</code>.</p></div>
          </div>
          ${bug('Secret visible in image history', `$ docker history --no-trunc app:1.0 | grep TOKEN
ARG NPM_TOKEN=npm_abc123...`, `docker history --no-trunc app:1.0
trivy image --scanners secret app:1.0`, `# remove ARG/ENV secrets, use BuildKit secret mounts (above),
# rotate the leaked token, rebuild & re-push, delete old tags`, 'Anyone who can pull the image can read build args and ENV values.')}
          ${bug('Container ignores SIGTERM - takes 30 s to stop', `kubectl delete pod ... hangs; then "Killed" after terminationGracePeriodSeconds`, `docker exec app ps -o pid,args   # PID 1 is "/bin/sh -c node server.js" (shell form)`, `CMD ["node", "server.js"]          # exec form
# or add an init:  ENTRYPOINT ["/sbin/tini", "--"]`, 'Shell form wraps the app in /bin/sh, which does not forward signals.')}`],

        ['net', '🌐 Networking & storage', `
          <div class="grid g2">
            <div class="card"><h3 style="margin-top:0">Network drivers</h3><table>
              <tr><td><b>bridge</b> (default)</td><td>Private network on the host; publish with <code>-p</code>. User-defined bridges give DNS by container name.</td></tr>
              <tr><td><b>host</b></td><td>Shares host network stack - no isolation, no port mapping.</td></tr>
              <tr><td><b>none</b></td><td>No network.</td></tr>
              <tr><td><b>overlay</b></td><td>Multi-host (Swarm).</td></tr>
              <tr><td><b>macvlan</b></td><td>Container gets its own MAC/IP on the LAN.</td></tr></table></div>
            <div class="card"><h3 style="margin-top:0">Storage</h3><table>
              <tr><td><b>Volumes</b></td><td>Managed by Docker (<code>-v data:/var/lib/postgresql/data</code>) - preferred for persistent data.</td></tr>
              <tr><td><b>Bind mounts</b></td><td>Host path into container - dev hot-reload; host-dependent.</td></tr>
              <tr><td><b>tmpfs</b></td><td>In-memory, for secrets/scratch.</td></tr></table>
              <p class="small muted">The container writable layer disappears with the container - never store data there.</p></div>
          </div>
          ${pre(`# compose.yaml - app + db with healthcheck, named volume, private network
services:
  api:
    build: .
    ports: ["8080:8000"]
    environment:
      DATABASE_URL: postgres://app:\${DB_PASSWORD}@db:5432/app
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:17
    environment: { POSTGRES_USER: app, POSTGRES_PASSWORD: \${DB_PASSWORD}, POSTGRES_DB: app }
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U app"], interval: 5s, retries: 10 }
volumes:
  pgdata:`, 'compose.yaml')}
          ${bug('Port is published but app unreachable', `curl localhost:8080 -> Connection reset by peer`, `docker exec api netstat -tlnp   # app listening on 127.0.0.1:8000`, `# bind to all interfaces inside the container
CMD ["gunicorn", "app:app", "-b", "0.0.0.0:8000"]`, '127.0.0.1 inside the container is not reachable through the port mapping.')}`]
      ]
    },

    /* =================================================================== INGRESS & GATEWAY */
    ingress: {
      icon: '🚪', title: 'Ingress & Gateway API (2026)', eyebrow: 'Kubernetes traffic', errors: 'ingress',
      intro: '<b>Status Dec 2026:</b> the community <code>ingress-nginx</code> controller was <b>retired by Kubernetes SIG Network in March 2026</b> (final release v1.15.1, repo archived). Existing installs still run, but there are no more releases, bug fixes or security patches - new CVEs stay unpatched. The Ingress <i>API</i> itself is still GA but frozen. The recommended path is <b>Gateway API</b>.',
      tabs: [
        ['why', '❓ Why not ingress-nginx?', `
          <div class="grid g2">
            <div class="card vs-bad"><h3 style="margin-top:0">⛔ What happened to ingress-nginx</h3><ul class="ticks small">
              <li>Announced Nov 2025 by SIG Network + Security Response Committee; best-effort maintenance until <b>March 2026</b>, then retired.</li>
              <li>Maintained by 1-2 volunteers while running in ~50% of clusters; repeated critical CVEs (e.g. the 2025 "IngressNightmare" RCE via annotation/snippet injection).</li>
              <li>The planned successor <b>InGate</b> was also abandoned.</li>
              <li>Using it now = <b>unpatched internet-facing component</b> → audit / compliance finding (very relevant for Big-4 clients).</li>
              <li>⚠️ Not the same as <b>F5 NGINX Ingress Controller</b> (nginxinc) - separate codebase, still maintained (OSS + commercial).</li>
            </ul></div>
            <div class="card vs-good"><h3 style="margin-top:0">✅ Gateway API - the successor</h3><ul class="ticks small">
              <li>GA since v1.0 (2023); current v1.4+ (v1.7 released Oct 2026). Standard CRDs: <code>GatewayClass</code>, <code>Gateway</code>, <code>HTTPRoute</code>, <code>GRPCRoute</code>, <code>TLSRoute</code>, <code>ReferenceGrant</code>.</li>
              <li><b>Role-oriented</b>: infra provider → GatewayClass, platform team → Gateway (listeners, TLS), app teams → Routes in their namespace.</li>
              <li><b>Portable</b>: header matching, weighted traffic splitting (canary), rewrites, redirects, header modification, timeouts are in the spec - no vendor annotations.</li>
              <li>Status conditions on every object make debugging much easier.</li>
              <li>Same API also used for service mesh (GAMMA).</li>
            </ul></div>
          </div>
          <div class="card mt"><h3 style="margin-top:0">What to use instead (by environment)</h3><table>
            <tr><th>Option</th><th>Type</th><th>Good for</th></tr>
            <tr><td><b>Envoy Gateway</b></td><td>Gateway API (CNCF Envoy)</td><td>Vendor-neutral default for any cluster; rich policies (rate limit, JWT, ext-auth).</td></tr>
            <tr><td><b>Istio Gateway</b></td><td>Gateway API + mesh</td><td>Already running Istio / need mTLS mesh.</td></tr>
            <tr><td><b>Cilium Gateway</b></td><td>Gateway API in the CNI (eBPF)</td><td>Cilium-based clusters (also AKS Azure CNI powered by Cilium).</td></tr>
            <tr><td><b>kgateway</b> (ex-Gloo), <b>Traefik</b>, <b>HAProxy</b>, <b>Kong</b></td><td>Gateway API and/or Ingress</td><td>Teams wanting API-gateway features; Traefik/HAProxy can serve old Ingress objects during migration.</td></tr>
            <tr><td><b>GKE Gateway controller</b></td><td>Cloud-managed Gateway API</td><td>GKE - provisions Google Cloud Load Balancers (global/regional, Cloud Armor, IAP).</td></tr>
            <tr><td><b>AWS Load Balancer Controller</b></td><td>Ingress → ALB, Service → NLB, Gateway API support</td><td>EKS - native ALB/NLB, WAF, ACM certs.</td></tr>
            <tr><td><b>Application Gateway for Containers</b></td><td>Azure-managed, Gateway API + Ingress</td><td>AKS - successor of AGIC, with WAF. (AKS app-routing add-on also moving to Gateway API.)</td></tr>
            <tr><td><b>OpenShift Routes / Ingress Operator</b></td><td>HAProxy-based, Gateway API support</td><td>OpenShift clusters - unaffected by ingress-nginx retirement.</td></tr>
          </table></div>`],

        ['compare', '⚖️ Ingress vs Gateway API', `
          ${vs('Old: Ingress + ingress-nginx annotations', `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /
    nginx.ingress.kubernetes.io/canary: "true"
    nginx.ingress.kubernetes.io/canary-weight: "10"
    nginx.ingress.kubernetes.io/proxy-body-size: 20m
spec:
  ingressClassName: nginx
  tls: [{ hosts: [shop.example.com], secretName: shop-tls }]
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /api
            pathType: Prefix
            backend: { service: { name: api, port: { number: 80 } } }`, 'Everything beyond host/path lives in <b>controller-specific annotations</b> → not portable, unvalidated strings, snippets allowed config injection (security risk), one object mixes infra (TLS) and app concerns.',
          'New: Gateway (platform) + HTTPRoute (app)', `# Owned by platform team - namespace "infra"
apiVersion: gateway.networking.k8s.io/v1
kind: Gateway
metadata: { name: public, namespace: infra }
spec:
  gatewayClassName: eg            # Envoy Gateway / gke-l7-global-external-managed / ...
  listeners:
    - name: https
      protocol: HTTPS
      port: 443
      hostname: "*.example.com"
      tls: { certificateRefs: [{ name: wildcard-tls }] }
      allowedRoutes: { namespaces: { from: All } }
---
# Owned by app team - namespace "shop"
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: shop, namespace: shop }
spec:
  parentRefs: [{ name: public, namespace: infra }]
  hostnames: [shop.example.com]
  rules:
    - matches: [{ path: { type: PathPrefix, value: /api } }]
      filters:
        - type: URLRewrite
          urlRewrite: { path: { type: ReplacePrefixMatch, replacePrefixMatch: / } }
      backendRefs:                 # built-in weighted canary
        - { name: api-v1, port: 80, weight: 90 }
        - { name: api-v2, port: 80, weight: 10 }`, 'Typed, validated fields; canary weights, rewrites, header matching built-in; <b>RBAC per role</b>; status conditions tell you if the route is Accepted and backends resolved.')}`],

        ['migrate', '🛠️ Migration runbook', `
          <ol class="steps">
            <li><b>Inventory</b>: count Ingresses, list every annotation in use, note snippets/auth/rewrite/affinity.${pre(`kubectl get ingress -A -o json | jq -r '.items[].metadata.annotations // {} | keys[]' | sort | uniq -c | sort -rn`)}</li>
            <li><b>Install Gateway API CRDs + a controller</b> side-by-side (new LoadBalancer IP).${pre(`kubectl apply --server-side -f https://github.com/kubernetes-sigs/gateway-api/releases/download/v1.4.0/standard-install.yaml
helm install eg oci://docker.io/envoyproxy/gateway-helm --version v1.6.0 -n envoy-gateway-system --create-namespace`)}</li>
            <li><b>Convert</b> with ingress2gateway, then hand-fix what it drops (snippets, auth-url, affinity, body-size → controller policies).${pre(`ingress2gateway print --providers=ingress-nginx --all-namespaces --emitter=envoy-gateway > gateway.yaml`)}</li>
            <li><b>Test</b> each host against the new IP without touching DNS: <code>curl --resolve shop.example.com:443:&lt;NEW_IP&gt; https://shop.example.com/api</code> - compare status, headers, redirects.</li>
            <li><b>Shift traffic</b> via weighted DNS (10% → 50% → 100%), watch 5xx/latency per route.</li>
            <li><b>Decommission</b> ingress-nginx, remove its IngressClass, ban the annotations via policy.</li>
          </ol>
          ${bug('413 Request Entity Too Large after migration', `HTTP/1.1 413 Payload Too Large   (file uploads > 1 MB fail)`, `# old Ingress had: nginx.ingress.kubernetes.io/proxy-body-size: "50m"
kubectl get ingress upload -o yaml | grep body-size`, `apiVersion: gateway.envoyproxy.io/v1alpha1
kind: ClientTrafficPolicy        # Envoy Gateway example
metadata: { name: big-uploads, namespace: infra }
spec:
  targetRefs: [{ group: gateway.networking.k8s.io, kind: Gateway, name: public }]
  connection: { bufferLimit: 50Mi }`, 'Body size is not part of the core spec - each implementation exposes it as a policy CRD.')}`]
      ]
    },

    /* =================================================================== MONITORING */
    monitoring: {
      icon: '📈', title: 'Monitoring & Observability (Prometheus · Grafana · Loki · OTel)', eyebrow: 'SRE', errors: 'monitoring',
      intro: 'Metrics tell you <b>something is wrong</b>, logs tell you <b>what</b>, traces tell you <b>where</b>. This page covers the open-source stack most clients run (Prometheus + Grafana + Loki + Tempo + OpenTelemetry), cloud-native equivalents, PromQL, dashboards and alerting that doesn\'t page you for nothing.',
      tabs: [
        ['arch', '🏛️ Architecture', `
          <div class="flowline">
            <span>Apps / nodes / K8s<br><small>/metrics, logs, spans</small></span><i>→</i>
            <span>Exporters & OTel Collector<br><small>node-exporter, kube-state-metrics</small></span><i>→</i>
            <span>Prometheus (pull)<br><small>scrape every 30 s, TSDB</small></span><i>→</i>
            <span>Mimir / Thanos / AMP<br><small>long-term, HA</small></span><i>→</i>
            <span>Grafana<br><small>dashboards, explore</small></span>
          </div>
          <div class="flowline">
            <span>Prometheus rules</span><i>→</i><span>Alertmanager<br><small>group, dedupe, silence, route</small></span><i>→</i><span>PagerDuty / Opsgenie / Teams / Slack</span>
          </div>
          <div class="grid g3 mt">
            <div class="card"><h4 style="margin-top:0">📊 Metrics - Prometheus</h4><p class="small">Pull-based scraping of <code>/metrics</code>, label-based time series, PromQL. Types: counter, gauge, histogram, summary. In K8s use <b>kube-prometheus-stack</b> (Prometheus Operator + ServiceMonitor/PodMonitor CRDs).</p></div>
            <div class="card"><h4 style="margin-top:0">📜 Logs - Loki / ELK</h4><p class="small">Fluent Bit / Promtail / Alloy as DaemonSet → Loki (indexes only labels - cheap) or Elasticsearch/OpenSearch (full-text index). Query with LogQL in Grafana.</p></div>
            <div class="card"><h4 style="margin-top:0">🧵 Traces - Tempo / Jaeger</h4><p class="small">Instrument with <b>OpenTelemetry</b> SDKs, send OTLP to the OTel Collector → Tempo/Jaeger/X-Ray/App Insights. Exemplars link a latency spike in Grafana straight to the trace.</p></div>
          </div>
          <div class="card mt"><h3 style="margin-top:0">☁️ Tool equivalents</h3><table>
            <tr><th>Need</th><th>Open source</th><th>AWS</th><th>GCP</th><th>Azure</th><th>SaaS</th></tr>
            <tr><td>Metrics</td><td>Prometheus, Mimir, Thanos, VictoriaMetrics</td><td>CloudWatch, Amazon Managed Prometheus</td><td>Cloud Monitoring, Managed Service for Prometheus</td><td>Azure Monitor, Managed Prometheus</td><td rowspan="4">Datadog, New Relic, Dynatrace, Splunk Observability, Grafana Cloud</td></tr>
            <tr><td>Dashboards</td><td>Grafana</td><td>Amazon Managed Grafana</td><td>Cloud Monitoring dashboards / Grafana</td><td>Azure Managed Grafana, Workbooks</td></tr>
            <tr><td>Logs</td><td>Loki, ELK/OpenSearch</td><td>CloudWatch Logs, OpenSearch</td><td>Cloud Logging</td><td>Log Analytics (KQL)</td></tr>
            <tr><td>Traces / APM</td><td>Tempo, Jaeger + OTel</td><td>X-Ray / Application Signals</td><td>Cloud Trace</td><td>Application Insights</td></tr>
          </table></div>`],

        ['grafana', '📊 Grafana in practice', `
          <div class="grid g2">
            <div class="card"><h3 style="margin-top:0">Install the stack (Helm)</h3>
            ${pre(`helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo add grafana https://grafana.github.io/helm-charts
helm upgrade --install kps prometheus-community/kube-prometheus-stack \\
  -n monitoring --create-namespace -f values-monitoring.yaml
helm upgrade --install loki grafana/loki -n monitoring -f values-loki.yaml

# values-monitoring.yaml (excerpt)
grafana:
  adminPassword: ""                  # use existingSecret instead
  admin: { existingSecret: grafana-admin }
  sidecar:
    dashboards: { enabled: true, label: grafana_dashboard }   # load dashboards from ConfigMaps
prometheus:
  prometheusSpec:
    retention: 15d
    serviceMonitorSelectorNilUsesHelmValues: false   # pick up ALL ServiceMonitors
    storageSpec:
      volumeClaimTemplate: { spec: { resources: { requests: { storage: 100Gi } } } }`)}</div>
            <div class="card"><h3 style="margin-top:0">Dashboards as code</h3>
            <p class="small">Never hand-edit production dashboards only in the UI - store JSON in Git and provision it (ConfigMap with label <code>grafana_dashboard: "1"</code>, Grafana provisioning files, Terraform <code>grafana_dashboard</code>, or Grafonnet/Grizzly).</p>
            ${pre(`apiVersion: v1
kind: ConfigMap
metadata:
  name: orders-dashboard
  namespace: monitoring
  labels: { grafana_dashboard: "1" }
data:
  orders.json: |
    { "title": "Orders - RED", "templating": { "list": [ { "name": "namespace", "type": "query",
      "query": "label_values(kube_pod_info, namespace)" } ] },
      "panels": [ { "type": "timeseries", "title": "Requests/s",
        "targets": [ { "expr": "sum(rate(http_requests_total{namespace=\\"$namespace\\"}[5m])) by (route)" } ] } ] }`)}
            <h4>Dashboard design rules</h4><ul class="ticks small">
              <li>Top row = user-facing SLIs (RED: rate, errors, duration p95/p99).</li>
              <li>Then saturation (CPU throttling, memory vs limit, queue lag, DB connections).</li>
              <li>Template variables (cluster, namespace, service) - one dashboard for all.</li>
              <li>Annotate deploys (so you can see "errors started at release 1.4.2").</li>
              <li>Useful community dashboards: Node Exporter Full (1860), Kubernetes views (15757-15762).</li>
            </ul></div>
          </div>
          ${bug('Grafana panel shows "No data"', `Panel: No data   (Explore with same query also empty)`, `# 1. Is the target scraped?   Prometheus UI -> Status -> Targets
# 2. Does the metric exist?    {__name__=~"http_requests.*"}
# 3. Is the dashboard variable empty / wrong datasource selected?
# 4. Time range / timezone / rate() window shorter than scrape interval`, `# Window must be >= 4x scrape interval
sum(rate(http_requests_total[2m]))      # scrape 30s -> use [2m], not [30s]`, 'Most "No data" issues are scrape config, label selectors or rate() windows - not Grafana itself.')}`],

        ['promql', '🔎 PromQL & alerts', `
          <table><tr><th>Question</th><th>PromQL</th></tr>
            <tr><td>Requests per second by service</td><td><code>sum(rate(http_requests_total[5m])) by (service)</code></td></tr>
            <tr><td>Error ratio (5xx)</td><td><code>sum(rate(http_requests_total{code=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))</code></td></tr>
            <tr><td>p99 latency</td><td><code>histogram_quantile(0.99, sum(rate(http_request_duration_seconds_bucket[5m])) by (le))</code></td></tr>
            <tr><td>Pod restarts in 1h</td><td><code>increase(kube_pod_container_status_restarts_total[1h]) &gt; 3</code></td></tr>
            <tr><td>Memory vs limit</td><td><code>container_memory_working_set_bytes / on(pod,container) kube_pod_container_resource_limits{resource="memory"}</code></td></tr>
            <tr><td>CPU throttling</td><td><code>rate(container_cpu_cfs_throttled_periods_total[5m]) / rate(container_cpu_cfs_periods_total[5m])</code></td></tr>
            <tr><td>Disk fills in 4h</td><td><code>predict_linear(node_filesystem_avail_bytes[6h], 4*3600) &lt; 0</code></td></tr>
            <tr><td>Target down</td><td><code>up == 0</code></td></tr>
            <tr><td>Cert expires &lt; 21 days</td><td><code>probe_ssl_earliest_cert_expiry - time() &lt; 21*86400</code></td></tr>
          </table>
          ${pre(`apiVersion: monitoring.coreos.com/v1
kind: PrometheusRule
metadata: { name: orders-alerts, namespace: shop, labels: { release: kps } }
spec:
  groups:
    - name: orders
      rules:
        - alert: OrdersHighErrorRate
          expr: |
            sum(rate(http_requests_total{service="orders",code=~"5.."}[5m]))
              / sum(rate(http_requests_total{service="orders"}[5m])) > 0.02
          for: 5m
          labels: { severity: critical, team: orders }
          annotations:
            summary: "Orders 5xx above 2% for 5m"
            runbook_url: https://runbooks.example.com/orders/5xx
---
# Alertmanager routing (excerpt)
route:
  group_by: [alertname, cluster, service]
  receiver: default
  routes:
    - matchers: [ 'severity="critical"' ]
      receiver: pagerduty
inhibit_rules:
  - source_matchers: [ 'severity="critical"' ]
    target_matchers: [ 'severity="warning"' ]
    equal: [alertname, service]`, 'PrometheusRule + Alertmanager')}
          <div class="card mt"><b>Golden rules:</b> <span class="small muted">page only on user impact (SLO burn rate), everything else is a ticket; every alert has an owner (team label) and a runbook; review alerts monthly and delete the ones nobody acts on.</span></div>`]
      ]
    },

    /* =================================================================== SECURITY */
    security: {
      icon: '🛡️', title: 'Security & DevSecOps - securing everything', eyebrow: 'Defence in depth', errors: 'security',
      intro: 'Security is layered: if one control fails, the next one stops the attacker. Below are the layers, the concrete controls per cloud, and bug → identify → fix examples. Big-4 clients (audits, regulated industries) expect you to map controls to evidence (ISO 27001, SOC 2, PCI DSS).',
      tabs: [
        ['layers', '🧅 Layers & controls', `
          <table><tr><th style="width:15%">Layer</th><th>Controls</th><th>AWS</th><th>GCP</th><th>Azure</th></tr>
            <tr><td><b>Identity</b></td><td>SSO + MFA, least privilege, JIT admin, no static keys, workload identity</td><td>IAM Identity Center, SCPs, IAM roles, Pod Identity</td><td>Cloud Identity, Org Policies, WIF</td><td>Entra ID, PIM, Managed Identity, Workload ID</td></tr>
            <tr><td><b>Network</b></td><td>Private subnets, private endpoints, default-deny, WAF, DDoS protection, egress control</td><td>SG/NACL, PrivateLink, WAF, Shield, Network Firewall</td><td>VPC firewall, PSC, Cloud Armor, VPC-SC</td><td>NSG, Private Link, Front Door WAF, Azure Firewall, DDoS Protection</td></tr>
            <tr><td><b>Data</b></td><td>Encryption at rest (CMK) & in transit (TLS 1.2+), backups immutable, classification, DLP</td><td>KMS, Macie, Backup Vault Lock</td><td>Cloud KMS, Sensitive Data Protection</td><td>Key Vault, Purview, immutable vaults</td></tr>
            <tr><td><b>Secrets</b></td><td>Central vault, rotation, never in Git/images/logs</td><td>Secrets Manager, Parameter Store</td><td>Secret Manager</td><td>Key Vault</td></tr>
            <tr><td><b>Workload</b></td><td>Non-root, read-only FS, PSA restricted, NetworkPolicy, runtime detection</td><td>GuardDuty EKS Runtime</td><td>GKE Security Posture</td><td>Defender for Containers</td></tr>
            <tr><td><b>Supply chain</b></td><td>SAST, SCA, image scan, SBOM, signing, provenance (SLSA), admission control</td><td>Inspector, Signer</td><td>Artifact Analysis, Binary Authorization</td><td>Defender, Notation/ACR signing</td></tr>
            <tr><td><b>Posture & detection</b></td><td>CSPM, audit logs centralised & immutable, SIEM alerts</td><td>Security Hub, CloudTrail, GuardDuty</td><td>Security Command Center, Audit Logs</td><td>Defender for Cloud, Sentinel</td></tr>
          </table>
          <div class="grid g2 mt">
            <div class="card"><h3 style="margin-top:0">🔐 Secure CI/CD pipeline stages</h3><ol class="steps">
              <li><b>Pre-commit</b>: gitleaks, linters, signed commits.</li>
              <li><b>PR</b>: SAST (Semgrep/CodeQL/SonarQube), SCA (Dependabot/Snyk), IaC scan (Checkov/tfsec/Trivy config), plan review.</li>
              <li><b>Build</b>: hermetic builds, SBOM (Syft), image scan (Trivy) fail on fixable CRITICAL.</li>
              <li><b>Sign</b>: cosign/Notation + provenance attestation.</li>
              <li><b>Deploy</b>: OIDC auth, admission policy verifies signature, PSA restricted.</li>
              <li><b>Run</b>: DAST (ZAP), runtime detection (Falco), continuous registry re-scan.</li>
            </ol></div>
            <div class="card"><h3 style="margin-top:0">⚡ Quick hardening wins</h3><ul class="ticks small">
              <li>Block public storage at org level.</li>
              <li>Disable SSH; use SSM Session Manager / IAP / Azure Bastion.</li>
              <li>Private Kubernetes API endpoint + authorised networks.</li>
              <li>Default-deny NetworkPolicy per namespace.</li>
              <li>Remove long-lived access keys; OIDC for CI.</li>
              <li>Enable audit logs everywhere, ship to a separate security account.</li>
              <li>Patch cadence: base images rebuilt weekly automatically.</li>
              <li>Retire EOL components (e.g. ingress-nginx after Mar 2026).</li>
            </ul></div>
          </div>`],

        ['examples', '🐞 Bug → fix examples', `
          ${bug('IAM policy too broad (wildcards)', `{ "Effect": "Allow", "Action": "s3:*", "Resource": "*" }`, `aws accessanalyzer validate-policy --policy-document file://policy.json --policy-type IDENTITY_POLICY
checkov -f main.tf   # CKV_AWS_355 / CKV_AWS_289 style findings`, `{ "Effect": "Allow",
  "Action": ["s3:GetObject", "s3:PutObject"],
  "Resource": "arn:aws:s3:::orders-uploads-prod/*" }`, 'Scope actions and resources; use Access Analyzer "unused access" to trim further.')}
          ${bug('Security group open to the world on SSH/RDP', `ingress { from_port = 22  to_port = 22  cidr_blocks = ["0.0.0.0/0"] }`, `aws ec2 describe-security-groups --filters Name=ip-permission.cidr,Values=0.0.0.0/0 Name=ip-permission.from-port,Values=22
tfsec . / trivy config .`, `# remove the rule and use Session Manager instead
aws ssm start-session --target i-0abc123
# Azure: az network bastion ssh ... ; GCP: gcloud compute ssh vm --tunnel-through-iap`, 'Exposed SSH is brute-forced within minutes of creation.')}
          ${bug('Static cloud keys stored in CI variables', `AWS_ACCESS_KEY_ID=AKIA... (created 2023, never rotated)`, `aws iam list-access-keys --user-name ci-bot
aws iam get-access-key-last-used --access-key-id AKIA...`, `# GitLab -> AWS OIDC (no secret stored)
deploy:
  id_tokens:
    AWS_TOKEN: { aud: https://gitlab.example.com }
  script:
    - >
      export $(printf "AWS_ACCESS_KEY_ID=%s AWS_SECRET_ACCESS_KEY=%s AWS_SESSION_TOKEN=%s"
      $(aws sts assume-role-with-web-identity --role-arn $ROLE_ARN --role-session-name ci
      --web-identity-token $AWS_TOKEN --query 'Credentials.[AccessKeyId,SecretAccessKey,SessionToken]' --output text))
    - terraform apply -auto-approve tfplan`, 'Short-lived credentials expire in an hour - a leak is far less damaging.')}
          ${bug('Unencrypted database / bucket', `Security Hub RDS.3: RDS DB instances should have encryption at-rest enabled - FAILED`, `aws rds describe-db-instances --query "DBInstances[?StorageEncrypted==\\\`false\\\`].DBInstanceIdentifier"`, `# Encryption can't be toggled on an existing RDS instance:
# snapshot -> copy snapshot with --kms-key-id -> restore -> switch endpoint (plan a window)
aws rds copy-db-snapshot --source-db-snapshot-identifier s1 --target-db-snapshot-identifier s1-enc --kms-key-id alias/rds-prod
# Prevent: storage_encrypted = true in modules + policy denying unencrypted creation`, 'Enforce encryption by default in IaC modules so it never happens again.')}
          ${bug('Kubernetes pod can reach cloud metadata / other namespaces', `curl http://169.254.169.254/latest/meta-data/iam/security-credentials/  -> returns node role creds!`, `kubectl exec -it test -- curl -s -m2 http://169.254.169.254/latest/meta-data/`, `# Require IMDSv2 with hop limit 1 (pods can't reach node creds) + use Pod Identity/IRSA
aws ec2 modify-instance-metadata-options --instance-id i-0abc --http-tokens required --http-put-response-hop-limit 1
# Default deny egress NetworkPolicy, allow only what is needed`, 'Node credentials leaking into pods is a classic privilege-escalation path.')}`]
      ]
    },

    /* =================================================================== DR */
    dr: {
      icon: '🌪️', title: 'Disaster Recovery (DR) & Business Continuity', eyebrow: 'Resilience', errors: 'dr',
      intro: 'DR answers: <i>"If the region / database / cluster is gone - or ransomware encrypts everything - how fast are we back (RTO) and how much data do we lose (RPO)?"</i> The strategy you pick is a cost vs RTO/RPO trade-off. Below: the 4 strategies, implementations with real commands/Terraform, a runbook, and how to test.',
      tabs: [
        ['strategies', '🎯 4 DR strategies', `
          <div class="dr-ladder">
            <div class="card"><div class="eyebrow">1 · cheapest</div><h3>💾 Backup & Restore</h3><p class="small">Backups copied to another region. Nothing running in DR. On disaster: deploy infra with IaC + restore data.</p><dl class="kv small"><dt>RTO</dt><dd>hours - day</dd><dt>RPO</dt><dd>hours (backup frequency)</dd><dt>Cost</dt><dd>$ (storage only)</dd><dt>Use for</dt><dd>internal tools, dev, low-tier apps</dd></dl></div>
            <div class="card"><div class="eyebrow">2</div><h3>🔥 Pilot Light</h3><p class="small">Core data continuously replicated (DB replica); app servers off / zero replicas. On disaster: scale up compute, switch DNS.</p><dl class="kv small"><dt>RTO</dt><dd>tens of minutes - hours</dd><dt>RPO</dt><dd>seconds - minutes</dd><dt>Cost</dt><dd>$$</dd><dt>Use for</dt><dd>business apps with moderate RTO</dd></dl></div>
            <div class="card"><div class="eyebrow">3</div><h3>🌤️ Warm Standby</h3><p class="small">Full but scaled-down copy running in DR, data replicated. On disaster: scale out + failover DNS (can be automatic).</p><dl class="kv small"><dt>RTO</dt><dd>minutes</dd><dt>RPO</dt><dd>seconds</dd><dt>Cost</dt><dd>$$$</dd><dt>Use for</dt><dd>customer-facing, revenue apps</dd></dl></div>
            <div class="card"><div class="eyebrow">4 · most expensive</div><h3>🌍 Multi-site Active/Active</h3><p class="small">Both regions serve traffic; global DB (Aurora Global, Spanner, Cosmos DB). Failure = remove a region from routing.</p><dl class="kv small"><dt>RTO</dt><dd>near zero</dd><dt>RPO</dt><dd>~zero to seconds</dd><dt>Cost</dt><dd>$$$$ (2x + complexity)</dd><dt>Use for</dt><dd>payments, trading, critical SaaS</dd></dl></div>
          </div>
          <div class="grid g2 mt">
            <div class="card"><h3 style="margin-top:0">RTO vs RPO in one picture</h3>
              <div class="rto-line"><span class="p">⬅ RPO: data lost<br><small>last good backup/replica → disaster</small></span><span class="x">💥 Disaster</span><span class="r">RTO: downtime ➡<br><small>disaster → service restored</small></span></div>
              <p class="small muted">Example: RPO 5 min means replication/backups at least every 5 min; RTO 1 h means everything (detect + decide + restore + DNS) done within an hour.</p></div>
            <div class="card"><h3 style="margin-top:0">Don't forget</h3><ul class="ticks small">
              <li><b>HA ≠ DR</b>: multi-AZ protects from a data-centre failure; DR protects from region loss, corruption, deletion, ransomware.</li>
              <li><b>Replication copies mistakes too</b> - a dropped table replicates instantly. You still need point-in-time backups.</li>
              <li><b>Immutable, isolated backups</b> (separate account + vault lock) against ransomware.</li>
              <li>Dependencies: DNS, identity (SSO), secrets/KMS keys, container images, CI/CD - all must be available in DR.</li>
              <li><b>Test it</b> - game days at least twice a year; measure real RTO/RPO.</li>
            </ul></div>
          </div>`],

        ['impl', '🧰 Implementation examples', `
          <h3>1) Backup & restore - AWS Backup with cross-region copy and vault lock (Terraform)</h3>
          ${pre(`resource "aws_backup_vault" "dr" {
  provider    = aws.dr                       # eu-central-1
  name        = "dr-vault"
  kms_key_arn = aws_kms_key.dr.arn
}
resource "aws_backup_vault_lock_configuration" "dr" {
  provider            = aws.dr
  backup_vault_name   = aws_backup_vault.dr.name
  min_retention_days  = 35                  # ransomware protection - nobody can delete earlier
  changeable_for_days = 3                   # after 3 days the lock becomes immutable (compliance mode)
}
resource "aws_backup_plan" "prod" {
  name = "prod-daily"
  rule {
    rule_name         = "daily"
    target_vault_name = aws_backup_vault.prod.name
    schedule          = "cron(0 2 * * ? *)"
    lifecycle { delete_after = 35 }
    copy_action {
      destination_vault_arn = aws_backup_vault.dr.arn     # cross-region copy
      lifecycle { delete_after = 35 }
    }
  }
}`)}
          <h3>2) Pilot light / warm standby - DB replica + DNS failover</h3>
          <div class="grid g2">
            <div>${pre(`# Route 53 failover routing with health check
resource "aws_route53_health_check" "primary" {
  fqdn              = "api-euw1.example.com"
  type              = "HTTPS"
  resource_path     = "/healthz"
  failure_threshold = 3
  request_interval  = 10
}
resource "aws_route53_record" "primary" {
  zone_id = var.zone_id
  name    = "api.example.com"
  type    = "A"
  set_identifier  = "primary"
  health_check_id = aws_route53_health_check.primary.id
  failover_routing_policy { type = "PRIMARY" }
  alias { name = aws_lb.euw1.dns_name, zone_id = aws_lb.euw1.zone_id, evaluate_target_health = true }
}
resource "aws_route53_record" "secondary" {
  zone_id = var.zone_id
  name    = "api.example.com"
  type    = "A"
  set_identifier = "secondary"
  failover_routing_policy { type = "SECONDARY" }
  alias { name = aws_lb.euc1.dns_name, zone_id = aws_lb.euc1.zone_id, evaluate_target_health = true }
}`, 'AWS: DNS failover')}</div>
            <div>${pre(`# Azure: SQL failover group (geo-replication + single listener)
az sql failover-group create -g rg-prod -s sql-weu -n fg-orders \\
  --partner-server sql-neu --add-db orders \\
  --failover-policy Automatic --grace-period 1
# App connects to: fg-orders.database.windows.net (follows the primary)

# Azure Front Door: priority-based origin group (WEU=1, NEU=2) + health probes

# GCP: Cloud SQL cross-region replica, promote on disaster
gcloud sql instances create orders-dr --master-instance-name=orders \\
  --region=europe-west3
gcloud sql instances promote-replica orders-dr

# AWS: Aurora Global Database managed failover (RPO ~1 s)
aws rds failover-global-cluster --global-cluster-identifier orders-global \\
  --target-db-cluster-identifier arn:aws:rds:eu-central-1:123:cluster:orders-euc1`, 'Azure / GCP / Aurora')}</div>
          </div>
          <h3>3) Kubernetes - Velero backups of objects + volumes</h3>
          ${pre(`velero install --provider aws --plugins velero/velero-plugin-for-aws:v1.11.0 \\
  --bucket velero-backups-dr --backup-location-config region=eu-central-1 \\
  --snapshot-location-config region=eu-west-1 --use-node-agent
velero schedule create nightly --schedule "0 1 * * *" --ttl 720h --include-namespaces shop,billing
# Disaster: new cluster in DR region (IaC) -> point Velero at same bucket -> restore
velero restore create --from-backup nightly-20261212010000 --include-namespaces shop
# GitOps clusters: Argo CD re-creates manifests; Velero/DB backups restore the DATA`)}
          ${bug('DR failover worked but app fails in the DR region', `Unable to decrypt secret: KMS key arn:aws:kms:eu-west-1:... not accessible
ImagePullBackOff: 123.dkr.ecr.eu-west-1.amazonaws.com/orders:1.4.2`, `# DR region still references PRIMARY region resources
grep -rn "eu-west-1" k8s/overlays/dr terraform/envs/dr`, `# Multi-region KMS keys + replicate images + region-parameterised config
aws kms replicate-key --key-id mrk-1234abcd --replica-region eu-central-1
aws ecr put-replication-configuration --replication-configuration file://ecr-replication.json`, 'Every dependency (keys, images, secrets, DNS, IdP) must exist in the DR region. Only a real test finds these.')}`],

        ['runbook', '📋 Runbook & testing', `
          <div class="grid g2">
            <div class="card"><h3 style="margin-top:0">Regional failover runbook (warm standby)</h3><ol class="steps">
              <li><b>Detect</b>: alerts + cloud health dashboard confirm regional outage (not just one service).</li>
              <li><b>Decide</b>: incident commander declares DR (pre-agreed criteria, e.g. &gt; 15 min outage).</li>
              <li><b>Freeze</b> deployments; inform stakeholders (status page).</li>
              <li><b>Data</b>: promote DR database replica / failover group; confirm replication lag at failure time (= actual RPO).</li>
              <li><b>Compute</b>: scale DR node pools / ASGs / replicas to production size.</li>
              <li><b>Traffic</b>: DNS / Front Door / Global LB switches to DR (automatic or manual); TTL already low (60 s).</li>
              <li><b>Verify</b>: synthetic checks, key business transactions, error rates.</li>
              <li><b>Communicate</b>: recovery time (= actual RTO).</li>
              <li><b>Failback</b> later: re-sync data to primary, planned switch in a maintenance window - avoid split-brain (only one writer!).</li>
              <li><b>Postmortem</b> and update runbook.</li>
            </ol></div>
            <div class="card"><h3 style="margin-top:0">How to test DR</h3><table>
              <tr><th>Test</th><th>What it proves</th></tr>
              <tr><td>Backup restore test (monthly, automated)</td><td>Backups are usable; measures restore time.</td></tr>
              <tr><td>Tabletop exercise</td><td>People know roles and runbook steps.</td></tr>
              <tr><td>Game day: fail over a non-prod env</td><td>Automation works end-to-end.</td></tr>
              <tr><td>Chaos engineering (AWS FIS, Azure Chaos Studio, Chaos Mesh)</td><td>AZ/node/dependency failures handled automatically.</td></tr>
              <tr><td>Planned production failover (yearly)</td><td>Real RTO/RPO numbers for auditors.</td></tr></table>
              <h4>Cloud DR services</h4><ul class="ticks small">
                <li><b>AWS</b>: Elastic Disaster Recovery (DRS), AWS Backup, Aurora Global DB, Route 53 ARC.</li>
                <li><b>Azure</b>: Azure Site Recovery (VM replication), Backup vaults, paired regions, Front Door.</li>
                <li><b>GCP</b>: Backup and DR Service, Cloud SQL cross-region replicas, Spanner multi-region.</li>
              </ul></div>
          </div>`]
      ]
    },

    /* =================================================================== MESSAGE BROKERS */
    brokers: {
      icon: '📬', title: 'Message Brokers compared - SQS, SNS, Kafka, IBM MQ, RabbitMQ, Service Bus, Pub/Sub…', eyebrow: 'Messaging', errors: 'messaging',
      intro: 'Which broker for which job, what enterprises really run, and how each one is used from the command line. Rule of thumb: <b>queue</b> = distribute work, <b>pub/sub</b> = fan-out events, <b>stream/log</b> = high-volume ordered events with replay.',
      tabs: [
        ['table', '📊 Comparison', `
          <table>
            <tr><th>Broker</th><th>Model</th><th>Ordering</th><th>Delivery</th><th>Replay</th><th>Typical use</th></tr>
            <tr><td><b>Amazon SQS</b></td><td>Queue (Standard / FIFO)</td><td>FIFO per message group</td><td>At-least-once (FIFO: exactly-once processing within 5-min dedupe)</td><td>No</td><td>Decoupling, work queues, buffering spikes on AWS</td></tr>
            <tr><td><b>Amazon SNS</b></td><td>Pub/Sub push</td><td>FIFO topics</td><td>At-least-once</td><td>No (archive with FIFO)</td><td>Fan-out to SQS/Lambda/HTTP/email</td></tr>
            <tr><td><b>Amazon EventBridge</b></td><td>Event bus with rules</td><td>No</td><td>At-least-once</td><td>Archive & replay</td><td>SaaS/AWS events routing, event-driven integration</td></tr>
            <tr><td><b>Apache Kafka</b> (MSK, Confluent, Event Hubs Kafka API)</td><td>Distributed log / stream</td><td>Per partition</td><td>At-least-once; exactly-once with transactions</td><td>Yes (retention days/forever)</td><td>Event backbone, CDC, analytics, high throughput (millions/s)</td></tr>
            <tr><td><b>Amazon Kinesis</b></td><td>Stream (shards)</td><td>Per shard</td><td>At-least-once</td><td>Yes (up to 365 d)</td><td>Clickstreams, logs, real-time analytics on AWS</td></tr>
            <tr><td><b>RabbitMQ</b> (Amazon MQ)</td><td>Queue + exchanges (direct/topic/fanout); streams</td><td>Per queue</td><td>At-least-once, acks</td><td>Streams only</td><td>Flexible routing, task queues, microservices</td></tr>
            <tr><td><b>IBM MQ</b></td><td>Queue + pub/sub, JMS</td><td>Per queue</td><td><b>Exactly-once, transactional (XA)</b>, persistent</td><td>No</td><td>Banking, insurance, mainframe/CICS integration, payments</td></tr>
            <tr><td><b>ActiveMQ Artemis</b> (Amazon MQ)</td><td>Queue/topic, JMS, AMQP, MQTT</td><td>Per queue</td><td>At-least-once, XA</td><td>No</td><td>Java/JMS apps migrating to cloud</td></tr>
            <tr><td><b>Azure Service Bus</b></td><td>Queues + topics/subscriptions (AMQP)</td><td>Sessions (FIFO)</td><td>At-least-once; duplicate detection; transactions</td><td>No</td><td>Enterprise messaging on Azure (IBM MQ / JMS replacement)</td></tr>
            <tr><td><b>Azure Event Hubs</b></td><td>Stream (partitions), Kafka-compatible</td><td>Per partition</td><td>At-least-once</td><td>Yes (retention)</td><td>Telemetry, logs, Kafka workloads without running Kafka</td></tr>
            <tr><td><b>Azure Event Grid</b></td><td>Event routing (push), MQTT</td><td>No</td><td>At-least-once</td><td>No</td><td>Reactive events (blob created, resource changed)</td></tr>
            <tr><td><b>Google Pub/Sub</b></td><td>Pub/Sub (pull/push), global</td><td>Ordering keys</td><td>At-least-once; exactly-once option</td><td>Seek to time/snapshot</td><td>Event ingestion, fan-out, streaming into Dataflow/BigQuery</td></tr>
            <tr><td><b>Apache Pulsar</b></td><td>Stream + queue, tiered storage</td><td>Per partition/key</td><td>Effectively-once</td><td>Yes</td><td>Multi-tenant, geo-replication</td></tr>
            <tr><td><b>NATS / JetStream</b></td><td>Lightweight pub/sub (+ persistence)</td><td>Per stream</td><td>At-most / at-least-once</td><td>JetStream</td><td>Low-latency microservices, edge/IoT</td></tr>
            <tr><td><b>Redis Streams</b></td><td>Stream in Redis</td><td>Per stream</td><td>At-least-once (consumer groups)</td><td>Yes (memory-bound)</td><td>Simple lightweight streams when Redis already exists</td></tr>
          </table>
          <div class="grid g3 mt">
            <div class="card"><h4 style="margin-top:0">Choose a QUEUE when…</h4><p class="small">each task must be processed once by one worker, you need retries/DLQ, and consumers scale with backlog. → SQS, Service Bus, RabbitMQ, IBM MQ.</p></div>
            <div class="card"><h4 style="margin-top:0">Choose PUB/SUB when…</h4><p class="small">one event must reach many independent services (billing, email, analytics). → SNS(+SQS), Pub/Sub, Service Bus topics, EventBridge.</p></div>
            <div class="card"><h4 style="margin-top:0">Choose a STREAM when…</h4><p class="small">high volume, ordering per key, multiple consumer groups reading at their own pace, replay/reprocessing, event sourcing, CDC. → Kafka, Event Hubs, Kinesis, Pulsar.</p></div>
          </div>
          <div class="card mt"><h3 style="margin-top:0">Cross-cloud equivalents</h3><table><tr><th>Need</th><th>AWS</th><th>Azure</th><th>GCP</th><th>Self-managed / any</th></tr>
            <tr><td>Queue</td><td>SQS</td><td>Service Bus queue / Storage Queue</td><td>Pub/Sub (pull) / Cloud Tasks</td><td>RabbitMQ, IBM MQ, ActiveMQ</td></tr>
            <tr><td>Fan-out</td><td>SNS, EventBridge</td><td>Service Bus topics, Event Grid</td><td>Pub/Sub, Eventarc</td><td>RabbitMQ fanout, NATS</td></tr>
            <tr><td>Stream</td><td>Kinesis, MSK</td><td>Event Hubs</td><td>Pub/Sub, Managed Kafka</td><td>Kafka, Pulsar, Redpanda</td></tr></table></div>`],

        ['examples', '⌨️ Hands-on examples', `
          <div class="grid g2">
            <div>${pre(`# Create queue + DLQ, send, receive, delete
aws sqs create-queue --queue-name orders-dlq
aws sqs create-queue --queue-name orders --attributes '{
  "VisibilityTimeout":"120",
  "RedrivePolicy":"{\\"deadLetterTargetArn\\":\\"arn:aws:sqs:eu-west-1:123:orders-dlq\\",\\"maxReceiveCount\\":\\"5\\"}"}'
aws sqs send-message --queue-url $Q --message-body '{"orderId":8812}'
aws sqs receive-message --queue-url $Q --wait-time-seconds 20   # long polling
aws sqs delete-message --queue-url $Q --receipt-handle "$RH"     # = ack`, 'Amazon SQS')}</div>
            <div>${pre(`# Topic with 12 partitions, RF 3
kafka-topics.sh --bootstrap-server $B --create --topic orders \\
  --partitions 12 --replication-factor 3 --config min.insync.replicas=2
# produce with key (same key -> same partition -> ordered)
kafka-console-producer.sh --bootstrap-server $B --topic orders \\
  --property parse.key=true --property key.separator=:
# consume as a group, check lag, replay from start
kafka-console-consumer.sh --bootstrap-server $B --topic orders --group billing
kafka-consumer-groups.sh --bootstrap-server $B --describe --group billing
kafka-consumer-groups.sh --bootstrap-server $B --group billing --topic orders \\
  --reset-offsets --to-datetime 2026-12-12T00:00:00.000 --execute`, 'Apache Kafka / MSK')}</div>
            <div>${pre(`* runmqsc QM1 - define queues with backout (poison) handling
DEFINE QLOCAL(ORDERS.IN) DEFPSIST(YES) MAXDEPTH(500000) +
       BOTHRESH(5) BOQNAME(ORDERS.BACKOUT)
DEFINE QLOCAL(ORDERS.BACKOUT)
DEFINE CHANNEL(APP.SVRCONN) CHLTYPE(SVRCONN) SSLCIPH(ANY_TLS13)
DISPLAY QSTATUS(ORDERS.IN) CURDEPTH IPPROCS OPPROCS
* put / get test messages
/opt/mqm/samp/bin/amqsput ORDERS.IN QM1
/opt/mqm/samp/bin/amqsget ORDERS.IN QM1
* On Kubernetes: IBM MQ Operator (QueueManager CR), native HA (3 replicas)`, 'IBM MQ')}</div>
            <div>${pre(`# Azure Service Bus queue with DLQ & duplicate detection
az servicebus queue create -g rg -n orders --namespace-name sb-prod \\
  --max-delivery-count 5 --enable-duplicate-detection true \\
  --duplicate-detection-history-time-window PT10M --enable-session true
# GCP Pub/Sub topic + subscription with DLQ and ordering
gcloud pubsub topics create orders
gcloud pubsub subscriptions create billing --topic orders \\
  --enable-message-ordering --ack-deadline 60 \\
  --dead-letter-topic orders-dlq --max-delivery-attempts 5
# RabbitMQ: quorum queue (replicated)
rabbitmqadmin declare queue name=orders durable=true arguments='{"x-queue-type":"quorum"}'`, 'Service Bus · Pub/Sub · RabbitMQ')}</div>
          </div>
          ${bug('Kafka: consumers keep rebalancing, nothing gets processed', `[Consumer clientId=billing-1] Member billing-1 sending LeaveGroup request ...
CommitFailedException: Commit cannot be completed since the group has already rebalanced`, `kafka-consumer-groups.sh --bootstrap-server $B --describe --group billing --members
# logs show processing a poll batch takes > max.poll.interval.ms (default 5 min)`, `max.poll.records=100            # smaller batches
max.poll.interval.ms=900000     # or more time per batch
partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor`, 'Slow batch → consumer considered dead → rebalance storm. Process faster, fetch less, or use cooperative rebalancing.')}
          ${bug('IBM MQ: application gets MQRC 2035 (NOT_AUTHORIZED)', `AMQ4036E / MQRC_NOT_AUTHORIZED (2035) connecting to QM1 via APP.SVRCONN`, `# queue manager error log
tail /var/mqm/qmgrs/QM1/errors/AMQERR01.LOG
DISPLAY CHLAUTH(APP.SVRCONN) MATCH(RUNCHECK) CLNTUSER('appuser') ADDRESS('10.0.4.21')`, `SET CHLAUTH(APP.SVRCONN) TYPE(ADDRESSMAP) ADDRESS('10.0.4.*') USERSRC(CHANNEL) CHCKCLNT(REQUIRED)
SET AUTHREC OBJTYPE(QMGR) PRINCIPAL('appuser') AUTHADD(CONNECT,INQ)
SET AUTHREC PROFILE(ORDERS.IN) OBJTYPE(QUEUE) PRINCIPAL('appuser') AUTHADD(PUT,GET,INQ,BROWSE)
REFRESH SECURITY TYPE(CONNAUTH)`, 'MQ security = channel auth rules (CHLAUTH) + connection auth + object authority records.')}`]
      ]
    }
  };
})();
