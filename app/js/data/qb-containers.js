window.QB = window.QB || [];
window.QB.push(
  {
    id: 'docker-001',
    cat: 'docker',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain the Docker architecture. What actually happens between "docker run" and a running process?',
    a: `<p>Docker is a client/server system. The thing that runs your process is a stack of components, and each one has a single job:</p>
<ol>
<li><b>docker CLI</b> sends REST calls over <code>/var/run/docker.sock</code> to <b>dockerd</b>.</li>
<li><b>dockerd</b> handles the high-level work: images, networks, volumes, the build API. It hands container lifecycle to <b>containerd</b> over gRPC.</li>
<li><b>containerd</b> pulls and unpacks layers into a snapshotter (overlayfs) and builds an OCI bundle (a <code>config.json</code> plus a rootfs).</li>
<li><b>containerd-shim</b> starts <b>runc</b> for each container. runc calls <code>clone()</code> with new namespaces (pid, net, mnt, uts, ipc, user, cgroup), sets up cgroups, pivot_roots into the rootfs, drops capabilities, applies seccomp/AppArmor, then <code>execve()</code>s your entrypoint and exits.</li>
<li>The <b>shim</b> stays up as the parent. It keeps STDIO open and reports the exit code, which is why you can restart dockerd without killing containers (<code>live-restore</code>).</li>
</ol>
<p>Kubernetes skips dockerd entirely. The kubelet talks CRI to containerd or CRI-O. That is why dockershim was removed in 1.24, and why images built with Docker still run unchanged: they are OCI images.</p>
<pre>docker info | grep -i -E 'runtime|storage driver|cgroup'
ps -ef --forest | grep -A2 containerd-shim</pre>`,
    diagram: { title: 'docker run path', flow: ['docker CLI', 'dockerd', 'containerd', 'containerd-shim', 'runc', 'Your process'] },
    tips: ['Name namespaces + cgroups as the kernel primitives; a container is just a process', 'Mention OCI and why dockershim removal did not break images'],
    followups: ['What is the difference between a VM and a container at the kernel level?', 'What does live-restore do?'],
    tags: ['architecture', 'runtime', 'oci']
  },
  {
    id: 'docker-002',
    cat: 'docker',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do image layers and build caching work, and how do you structure a Dockerfile to maximize cache hits?',
    a: `<p><code>RUN</code>, <code>COPY</code> and <code>ADD</code> each produce a read-only, content-addressed layer (a filesystem diff). Other instructions only change metadata. At runtime, overlayfs stacks these layers as <i>lowerdirs</i> and adds a thin writable <i>upperdir</i> per container (copy-on-write).</p>
<h4>Cache rules</h4>
<ul>
<li>Each instruction's cache key is the parent layer plus the instruction text. For <code>COPY</code>/<code>ADD</code>, a checksum of the copied files is part of the key too.</li>
<li>One cache miss invalidates <b>every layer after it</b>, so order instructions from least to most frequently changed.</li>
<li><code>RUN apt-get update</code> is cached on its text alone. It will not re-run on its own, so put update and install in the same RUN.</li>
</ul>
<pre>FROM node:20-slim
WORKDIR /app
COPY package.json package-lock.json ./      # deps change rarely
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev
COPY . .                                    # code changes often
CMD ["node","server.js"]</pre>
<h4>BuildKit extras</h4>
<ul>
<li><code>--mount=type=cache</code> keeps package caches between builds without baking them into a layer.</li>
<li><code>--mount=type=secret</code> passes a token to a build step without it ever landing in a layer.</li>
<li>CI runners are ephemeral, so use a remote cache: <code>docker buildx build --cache-from type=registry,ref=repo/app:cache --cache-to type=registry,ref=repo/app:cache,mode=max</code>.</li>
<li>Use <code>.dockerignore</code> to exclude <code>.git</code>, <code>node_modules</code> and test data. A smaller build context gives fewer spurious cache busts.</li>
</ul>
<p>Deleting a file in a later layer does <b>not</b> shrink the image. The bytes are still in the earlier layer, which is also how secrets leak.</p>`,
    diagram: { title: 'Layer cache invalidation', flow: ['FROM base', 'COPY lockfile', 'RUN install deps', 'COPY source', 'Cache miss here', 'Rebuild after only'] },
    tips: ['Say "one miss invalidates all subsequent layers"', 'Mention remote cache for ephemeral CI runners'],
    followups: ['Why does rm in a later layer not reduce size?', 'How does mode=max differ from mode=min?'],
    tags: ['layers', 'cache', 'buildkit']
  },
  {
    id: 'docker-003',
    cat: 'docker',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What are multi-stage builds and distroless images? How would you take a 1.2 GB Java/Go image down to under 100 MB?',
    a: `<p>A multi-stage build compiles in a fat builder stage and copies only the artifacts into a minimal final stage. Compilers, package managers and source never reach production.</p>
<pre>FROM golang:1.22 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /out/app ./cmd/app

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/app /app
USER nonroot
ENTRYPOINT ["/app"]</pre>
<p>Result: roughly 10-20 MB, down from about 900 MB.</p>
<h4>For Java</h4>
<ul>
<li>Use <code>jlink</code> to build a custom JRE with only the modules you need (<code>jdeps --print-module-deps</code>).</li>
<li>Or start from <code>eclipse-temurin:21-jre</code> or <code>gcr.io/distroless/java21</code>.</li>
<li>Use Spring Boot layered jars so the dependency layer stays cached while the app layer changes.</li>
</ul>
<h4>Distroless trade-offs</h4>
<table><tr><th></th><th>distroless/scratch</th><th>alpine</th><th>slim</th></tr>
<tr><td>Shell</td><td>No</td><td>Yes</td><td>Yes</td></tr>
<tr><td>libc</td><td>glibc (or none)</td><td>musl (DNS/perf quirks)</td><td>glibc</td></tr>
<tr><td>CVE surface</td><td>Minimal</td><td>Low</td><td>Medium</td></tr></table>
<p>There is no shell to debug with. Use <code>kubectl debug -it pod --image=busybox --target=app</code> (an ephemeral container), or the <code>:debug</code> distroless tag in non-prod.</p>
<h4>Other size wins</h4>
<ul>
<li>Combine RUNs and clean caches in the same layer.</li>
<li>Use <code>--no-install-recommends</code>.</li>
<li>Run <code>dive</code> to find wasted bytes.</li>
<li>Do not ship test fixtures.</li>
</ul>`,
    diagram: { title: 'Multi-stage build', flow: ['Builder stage (SDK)', 'Compile + test', 'COPY --from=build', 'Distroless runtime', 'Push ~15MB image'] },
    tips: ['Mention debugging distroless via ephemeral containers', 'Call out musl vs glibc gotchas with alpine'],
    followups: ['How do you debug a container with no shell?', 'Why might alpine be slower for Python?'],
    tags: ['multi-stage', 'distroless', 'image-size']
  },
  {
    id: 'docker-004',
    cat: 'docker',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'ENTRYPOINT vs CMD, shell form vs exec form. What are the differences and why does it matter?',
    a: `<ul>
<li><b>ENTRYPOINT</b> is the executable. <b>CMD</b> supplies default arguments, or the whole command if there is no ENTRYPOINT.</li>
<li><code>docker run img foo</code> replaces CMD. Replacing ENTRYPOINT needs <code>--entrypoint</code>.</li>
<li>In Kubernetes, <code>command:</code> overrides ENTRYPOINT and <code>args:</code> overrides CMD. People mix this up all the time.</li>
</ul>
<h4>Exec form vs shell form</h4>
<pre>ENTRYPOINT ["java","-jar","/app.jar"]   # exec form: java is PID 1
ENTRYPOINT java -jar /app.jar           # shell form: /bin/sh -c is PID 1</pre>
<p>In shell form, <code>sh</code> is PID 1 and does <b>not forward SIGTERM</b>. <code>docker stop</code> or a pod deletion then waits out the grace period (10s in Docker, 30s in Kubernetes) and SIGKILLs. The result is slow deploys and dropped in-flight requests.</p>
<h4>Common pattern: wrapper script plus CMD defaults</h4>
<pre>ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["server","--port=8080"]
# in the script: do setup, then
exec "$@"     # exec replaces the shell so the app becomes PID 1</pre>`,
    tips: ['Map command/args in K8s to ENTRYPOINT/CMD', 'Tie shell form to the signal-handling problem'],
    followups: ['How do you make a shell script entrypoint forward signals?'],
    tags: ['dockerfile', 'entrypoint', 'signals']
  },
  {
    id: 'docker-005',
    cat: 'docker',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Explain the PID 1 problem in containers. Why do zombies and ignored SIGTERMs happen, and how do you fix them?',
    a: `<p>The kernel treats PID 1 in a namespace specially in two ways:</p>
<ol>
<li><b>No default signal handlers.</b> SIGTERM and SIGINT are ignored unless the process explicitly installs a handler. Node, or Java without proper hooks, may just ignore <code>docker stop</code> and get SIGKILLed after the grace period.</li>
<li><b>Zombie reaping.</b> Orphaned children are re-parented to PID 1, which has to <code>wait()</code> on them. App processes do not do that, so zombies pile up until the PID table (or <code>pids.max</code>) is exhausted.</li>
</ol>
<h4>Fixes</h4>
<ul>
<li>Use exec-form ENTRYPOINT, and use <code>exec</code> in wrapper scripts.</li>
<li>Run a tiny init: <code>docker run --init</code> (tini), or <code>ENTRYPOINT ["/sbin/tini","--","app"]</code>, or dumb-init. These forward signals and reap zombies.</li>
<li>In Kubernetes, <code>shareProcessNamespace: true</code> makes the pause container PID 1, which reaps zombies.</li>
<li>Handle SIGTERM in the app: stop accepting connections, drain, then exit. Set <code>terminationGracePeriodSeconds</code> to something realistic.</li>
</ul>
<pre>docker exec app ps -o pid,ppid,stat,cmd   # Z state = zombie
docker inspect -f '{{.State.ExitCode}}' app  # 137 = SIGKILL, 143 = SIGTERM handled</pre>`,
    diagram: { title: 'Graceful stop', flow: ['docker stop / delete', 'SIGTERM to PID 1', 'tini forwards', 'App drains + exits', 'Else SIGKILL @ grace'] },
    tips: ['Know exit codes 137 vs 143', 'Mention tini / --init'],
    followups: ['What does exit code 139 mean?'],
    tags: ['pid1', 'signals', 'init']
  },
  {
    id: 'docker-006',
    cat: 'docker',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Compare Docker network modes: bridge, host, none, overlay, macvlan. How does container-to-container DNS work?',
    a: `<table><tr><th>Mode</th><th>How it works</th><th>Use case</th></tr>
<tr><td>bridge (default)</td><td>veth pair into the <code>docker0</code> Linux bridge, NAT via iptables MASQUERADE, <code>-p</code> adds DNAT rules</td><td>Single-host apps</td></tr>
<tr><td>user-defined bridge</td><td>Same as above plus <b>embedded DNS at 127.0.0.11</b> that resolves container names</td><td>Compose, multi-container on one host</td></tr>
<tr><td>host</td><td>Shares the host network namespace. No NAT, no isolation, port clashes possible</td><td>Perf-sensitive workloads, network agents</td></tr>
<tr><td>none</td><td>Loopback only</td><td>Batch jobs, security</td></tr>
<tr><td>overlay</td><td>VXLAN (UDP 4789) across hosts</td><td>Swarm</td></tr>
<tr><td>macvlan/ipvlan</td><td>Container gets its own MAC/IP on the physical LAN</td><td>Legacy apps that need L2 presence</td></tr></table>
<p>Gotcha: the <b>default</b> bridge has no name-based DNS (only legacy <code>--link</code>). Always create a user-defined network.</p>
<p>Gotcha 2: published ports bypass UFW/firewalld rules, because Docker inserts its rules into the DOCKER chain ahead of them. Bind to <code>127.0.0.1:8080:8080</code> if the port should not be public.</p>
<pre>docker network create app-net
docker run -d --network app-net --name db postgres
docker run --rm --network app-net busybox nslookup db
iptables -t nat -L DOCKER -n</pre>`,
    tips: ['Point out that the default bridge has no DNS', 'Mention that published ports bypass host firewalls'],
    followups: ['How do K8s pods network differently than Docker bridge?'],
    tags: ['networking', 'dns']
  },
  {
    id: 'docker-007',
    cat: 'docker',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Volumes vs bind mounts vs tmpfs. When would you use each?',
    a: `<ul>
<li><b>Named volumes</b> (<code>-v data:/var/lib/postgresql/data</code>): managed by Docker under <code>/var/lib/docker/volumes</code>. They can use drivers (NFS, EBS plugins). Docker pre-populates them from the image's contents the first time. Portable and the best choice for persistent app data.</li>
<li><b>Bind mounts</b> (<code>-v /host/path:/path</code> or <code>--mount type=bind</code>): map an exact host path. Good for dev hot-reload and for injecting config or certs. Downsides: depends on the host, UID/GID permission mismatches, and a security risk if you mount <code>/</code> or <code>docker.sock</code>.</li>
<li><b>tmpfs</b> (<code>--tmpfs /tmp:size=64m</code>): RAM-backed, never written to disk. Good for secrets and scratch space, and pairs well with <code>--read-only</code> root filesystems.</li>
</ul>
<p>The container's writable layer is <b>ephemeral</b> and slow (copy-on-write through overlayfs), so never write heavy I/O there.</p>
<p>Prefer <code>--mount</code> syntax. It is explicit and errors if the source is missing, whereas <code>-v</code> silently creates an empty directory.</p>
<p>Mounting <code>/var/run/docker.sock</code> into a container is effectively root on the host. Call this out in Jenkins-in-Docker setups and use rootless, Kaniko or BuildKit instead.</p>`,
    tips: ['Flag the docker.sock security risk', 'Mention read-only rootfs + tmpfs pattern'],
    tags: ['volumes', 'storage']
  },
  {
    id: 'docker-008',
    cat: 'docker',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How do you harden containers? Cover rootless mode, user namespaces, capabilities, seccomp and image scanning.',
    a: `<h4>Runtime hardening (defense in depth)</h4>
<ul>
<li><b>Non-root user</b>: <code>USER 10001</code> in the Dockerfile. In K8s set <code>runAsNonRoot: true</code>. Use a numeric UID so admission can verify it.</li>
<li><b>Rootless Docker/Podman</b>: the daemon itself runs unprivileged. Container root maps to an unprivileged host UID via user namespaces (<code>/etc/subuid</code>), so an escape lands you as a nobody user.</li>
<li><b>Capabilities</b>: Docker grants about 14 by default. Drop them all and add back only what you need:<pre>docker run --cap-drop=ALL --cap-add=NET_BIND_SERVICE ...</pre>Never use <code>--privileged</code>. It grants all caps and all devices, and disables seccomp/AppArmor.</li>
<li><b>seccomp</b>: the default profile blocks around 44 syscalls (<code>keyctl</code>, <code>mount</code>, <code>unshare</code>...). K8s: <code>seccompProfile: {type: RuntimeDefault}</code>.</li>
<li><code>--read-only</code> rootfs, <code>no-new-privileges</code>, and <code>--pids-limit</code>/memory limits against fork bombs.</li>
</ul>
<h4>Supply chain</h4>
<ul>
<li>Scan in CI with Trivy or Grype and fail on HIGH/CRITICAL with a fix available: <code>trivy image --exit-code 1 --severity HIGH,CRITICAL --ignore-unfixed app:1.2</code>.</li>
<li>Continuously re-scan the registry (ECR enhanced scanning / Inspector, GAR, Defender), because new CVEs are published against old images.</li>
<li>Pin base images by digest, generate an SBOM (syft), sign with cosign/Sigstore, and verify at admission (Kyverno, Connaisseur, Binary Authorization on GKE).</li>
<li>Do not put secrets in layers. Use BuildKit <code>--mount=type=secret</code>.</li>
</ul>
<pre>securityContext:
  runAsNonRoot: true
  runAsUser: 10001
  allowPrivilegeEscalation: false
  readOnlyRootFilesystem: true
  capabilities: { drop: ["ALL"] }
  seccompProfile: { type: RuntimeDefault }</pre>`,
    diagram: { title: 'Container supply chain', flow: ['Build (pinned base)', 'Scan + SBOM', 'Sign (cosign)', 'Registry re-scan', 'Admission verify', 'Hardened runtime'] },
    tips: ['Explain why --privileged is so dangerous', 'Cover both build-time scanning and runtime controls'],
    followups: ['How does a user namespace remap protect the host?', 'How do you handle a CVE with no fix available?'],
    tags: ['security', 'rootless', 'scanning', 'capabilities']
  },
  {
    id: 'docker-009',
    cat: 'docker',
    level: 'mid',
    cloud: 'all',
    scenario: true,
    q: 'A container exits immediately after "docker run -d". How do you troubleshoot it?',
    a: `<p>A container lives exactly as long as its PID 1. "Exits immediately" means the main process finished or crashed.</p>
<ol>
<li><b>Exit code and state</b><pre>docker ps -a --filter name=app
docker inspect app --format '{{.State.ExitCode}} {{.State.Error}} OOM={{.State.OOMKilled}}'</pre>
<ul><li>0 = the process completed (no foreground process)</li><li>1 = app error</li><li>126 = not executable</li><li>127 = command not found</li><li>137 = SIGKILL/OOM</li><li>139 = segfault</li></ul></li>
<li><b>Logs</b>: <code>docker logs app</code>. This shows stdout/stderr only. Some apps log to files, so check their config.</li>
<li><b>Common causes</b>
<ul>
<li>CMD starts a daemon that forks to the background (<code>nginx</code> without <code>daemon off;</code>, <code>service x start</code>).</li>
<li>Bad ENTRYPOINT path or CRLF line endings in the script (<code>exec format error</code> / <code>no such file</code>).</li>
<li>Arch mismatch: an arm64 image built on an M1 running on amd64 gives <code>exec format error</code>. Use <code>buildx --platform</code>.</li>
<li>A required env var or config is missing and the app exits 1.</li>
<li>A dependency is not reachable at startup and there is no retry.</li>
</ul></li>
<li><b>Get inside</b>: override the entrypoint to explore<pre>docker run -it --entrypoint sh app:tag
docker run -it app:tag sh -c 'ls -l /app; cat /app/start.sh | od -c | head'</pre></li>
<li><b>Events</b>: <code>docker events --since 10m</code> shows die/oom events.</li>
</ol>`,
    diagram: { title: 'Exit triage', flow: ['docker ps -a', 'inspect ExitCode', 'docker logs', 'Override entrypoint', 'Fix cause'] },
    tips: ['Lead with exit code interpretation', 'Mention foreground process requirement and CRLF/arch gotchas'],
    followups: ['What if docker logs is empty?'],
    tags: ['troubleshooting', 'exit-codes']
  },
  {
    id: 'docker-010',
    cat: 'docker',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do Docker resource limits map to cgroups? What happens when a container exceeds its memory or CPU limit?',
    a: `<ul>
<li><b>Memory</b> (<code>--memory=512m</code>) sets <code>memory.max</code> in cgroup v2. If the cgroup cannot reclaim page cache, the kernel OOM killer kills a process <b>inside that cgroup</b>. You see exit code 137 and <code>OOMKilled=true</code>. Memory is <i>incompressible</i>.</li>
<li><b>CPU</b> (<code>--cpus=1.5</code>) sets CFS quota/period (150ms per 100ms period). Going over means <b>throttling</b>, not killing, and that throttling shows up as latency spikes. CPU is <i>compressible</i>. <code>--cpu-shares</code> is a relative weight that only matters under contention.</li>
<li><b>PIDs</b> (<code>--pids-limit</code>) protects against fork bombs.</li>
</ul>
<h4>Runtime awareness gotchas</h4>
<ul>
<li>Old JVMs (before 8u191) read host memory and sized the heap too large. Modern ones are container-aware; use <code>-XX:MaxRAMPercentage=75</code>.</li>
<li>Go's <code>GOMAXPROCS</code> defaults to the host CPU count, which causes throttling. Use <code>automaxprocs</code>, or rely on Go 1.25+ which is cgroup-aware.</li>
<li>Node <code>--max-old-space-size</code> also needs to be set relative to the limit.</li>
</ul>
<pre>docker stats --no-stream
cat /sys/fs/cgroup/cpu.stat     # nr_throttled, throttled_usec
cat /sys/fs/cgroup/memory.events  # oom_kill count</pre>`,
    tips: ['Distinguish compressible vs incompressible resources', 'Mention CFS throttling causing tail latency'],
    followups: ['Why do some teams remove CPU limits in Kubernetes?'],
    tags: ['cgroups', 'resources', 'oom']
  },
  {
    id: 'docker-011',
    cat: 'docker',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What is Docker Compose good for and what are its limits? How do you handle startup ordering?',
    a: `<p>Compose declares a multi-container app (services, networks, volumes) in one YAML file. It is ideal for <b>local dev, integration tests in CI and demos</b>. It runs on a single host with no self-healing across nodes, no rolling updates and no autoscaling, so it is not a production orchestrator at scale.</p>
<pre>services:
  api:
    build: .
    ports: ["8080:8080"]
    environment:
      DB_URL: postgres://db:5432/app
    depends_on:
      db:
        condition: service_healthy
  db:
    image: postgres:16
    healthcheck:
      test: ["CMD-SHELL","pg_isready -U postgres"]
      interval: 5s
      retries: 10
    volumes: [pgdata:/var/lib/postgresql/data]
volumes:
  pgdata: {}</pre>
<ul>
<li>Plain <code>depends_on</code> only orders <i>container start</i>. Add <code>condition: service_healthy</code> with a healthcheck so the dependency is actually ready.</li>
<li>Better still: make apps retry their connections. You get that behaviour for free in Kubernetes, where there is no ordering.</li>
<li>Use profiles, override files (<code>compose.override.yaml</code>) and <code>.env</code> for per-environment tweaks.</li>
<li>CI pattern: <code>docker compose up -d --wait &amp;&amp; run tests &amp;&amp; docker compose down -v</code>.</li>
</ul>`,
    tips: ['Mention healthcheck-gated depends_on', 'Know where Compose stops and K8s begins'],
    tags: ['compose']
  },
  {
    id: 'docker-012',
    cat: 'docker',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Your CI Docker builds went from 3 minutes to 20 minutes and images ballooned to 2 GB. How do you investigate and fix it?',
    a: `<ol>
<li><b>Find where the time and bytes go</b>
<pre>docker history --no-trunc app:latest     # size per layer
dive app:latest                          # wasted space, efficiency score
DOCKER_BUILDKIT=1 docker build --progress=plain . 2&gt;&amp;1 | grep -E 'CACHED|DONE'</pre></li>
<li><b>Usual suspects</b>
<ul>
<li>A <code>COPY . .</code> moved above dependency install, so every code change busts the dependency cache.</li>
<li>A missing or broken <code>.dockerignore</code>, so <code>.git</code>, <code>node_modules</code> and build outputs land in the context. Check the "transferring context: 1.4GB" line.</li>
<li>Ephemeral runners with no cache. Add a registry/GHA cache (<code>--cache-to type=registry,mode=max</code>) or persistent BuildKit builders.</li>
<li>Someone switched the base from <code>-slim</code> to the full image, or added build tools to the final stage.</li>
<li><code>RUN apt-get install</code> without cleanup in the same layer, or <code>chown -R</code> in a separate layer, which duplicates every file. Use <code>COPY --chown</code>.</li>
<li>A large artifact downloaded then deleted in a later layer. It is still in the image.</li>
</ul></li>
<li><b>Fix</b>: reorder the layers, go multi-stage, add cache mounts for package managers, build in parallel stages (BuildKit runs independent stages concurrently), and pin the base by digest.</li>
<li><b>Guardrail</b>: fail CI if the image grows by more than X% (for example <code>container-structure-test</code> or a size check step).</li>
</ol>`,
    tips: ['Use docker history / dive for data, not guesses', 'Mention build context size and chown duplication'],
    followups: ['How would you share cache across 50 parallel CI runners?'],
    tags: ['troubleshooting', 'ci', 'image-size']
  },
  {
    id: 'docker-013',
    cat: 'docker',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How do you build container images inside Kubernetes-based CI without a privileged Docker daemon?',
    a: `<p>Docker-in-Docker needs <code>privileged: true</code>, and mounting the host <code>docker.sock</code> hands out node root and bypasses K8s scheduling and limits. Neither is acceptable on a shared cluster.</p>
<table><tr><th>Tool</th><th>How</th><th>Notes</th></tr>
<tr><td>Kaniko</td><td>Executes Dockerfile steps in userspace and snapshots the filesystem</td><td>No daemon, runs as root in the container but not privileged. Slower on large images. Project is now community-maintained.</td></tr>
<tr><td>BuildKit rootless</td><td><code>moby/buildkit:rootless</code> with <code>buildctl</code>, needs user namespaces</td><td>Fastest, best cache support. Can run as a shared buildkitd deployment.</td></tr>
<tr><td>Buildah</td><td>OCI builds, rootless with fuse-overlayfs</td><td>Good on OpenShift</td></tr>
<tr><td>ko / Jib</td><td>Build Go/Java images without a Dockerfile or daemon</td><td>Reproducible, very fast</td></tr>
<tr><td>Cloud builders</td><td>Cloud Build, CodeBuild, ACR Tasks</td><td>Offloads the risk entirely</td></tr></table>
<pre>buildctl-daemonless.sh build \
  --frontend dockerfile.v0 --local context=. --local dockerfile=. \
  --output type=image,name=registry/app:sha,push=true \
  --export-cache type=registry,ref=registry/app:cache,mode=max \
  --import-cache type=registry,ref=registry/app:cache</pre>
<p>Run build pods on a dedicated tainted node pool with no access to the cluster's service account tokens. Push credentials should come from workload identity (IRSA, GKE WI) rather than static secrets.</p>`,
    tips: ['Explain why docker.sock mount = root', 'Isolate build workloads on dedicated nodes'],
    tags: ['ci', 'kaniko', 'buildkit', 'security']
  },
  {
    id: 'docker-014',
    cat: 'docker',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you tag and promote images across environments? Why is ":latest" dangerous?',
    a: `<ul>
<li><code>:latest</code> is just a mutable default tag. Nodes cache it (<code>IfNotPresent</code>), so different nodes can run different code. Rollback is ambiguous and you have no audit trail.</li>
<li><b>Build once, promote the same digest.</b> Tag with the git SHA plus semver (<code>app:1.4.2</code>, <code>app:git-3f9c2ab</code>). Promote by retagging or copying the <b>same digest</b> to a prod registry (<code>crane copy</code>, <code>skopeo copy</code>). Never rebuild per environment.</li>
<li>Deploy by digest in production manifests (<code>image: repo/app@sha256:...</code>) or enforce immutable tags (ECR tag immutability, Artifact Registry immutable tags).</li>
<li>Multi-arch: <code>docker buildx build --platform linux/amd64,linux/arm64 --push</code> creates a manifest list. Useful for Graviton/Ampere cost savings.</li>
<li>Retention: lifecycle policies to expire untagged and old images. Keep N releases plus anything currently deployed.</li>
</ul>`,
    diagram: { title: 'Build once, promote', flow: ['CI build', 'Tag git-sha', 'Scan + sign', 'Dev (digest)', 'Staging (same digest)', 'Prod (same digest)'] },
    tips: ['Say "build once, promote by digest"', 'Mention immutable tags in the registry'],
    tags: ['tagging', 'registry', 'promotion']
  },
  {
    id: 'docker-015',
    cat: 'docker',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'A containerized Java service runs fine locally but gets OOMKilled in production with the same image, even though heap usage looks low. What is going on?',
    a: `<p>The container's memory limit applies to the <b>whole process RSS plus page cache charged to the cgroup</b>, not just the heap. Things that commonly push it over:</p>
<ul>
<li><b>Non-heap JVM memory</b>: metaspace, code cache, thread stacks (about 1 MB x 500 threads = 500 MB), direct buffers (Netty), GC overhead. With <code>-Xmx</code> = limit, the total will exceed the limit.</li>
<li>Heap sizing: use <code>-XX:MaxRAMPercentage=70-75</code> instead of a hard <code>-Xmx</code> that matches the limit.</li>
<li>glibc malloc arenas (64 MB per thread in native code). <code>MALLOC_ARENA_MAX=2</code> often fixes "mysterious" native growth.</li>
<li>Different load in prod means more threads and more connections.</li>
<li>Prod nodes running cgroup v2 with an older JDK that misreads limits (needs 11.0.16+/17+).</li>
</ul>
<h4>Diagnose</h4>
<pre>kubectl describe pod app | grep -A3 'Last State'   # Reason: OOMKilled, exit 137
kubectl top pod app --containers
# inside, with -XX:NativeMemoryTracking=summary
jcmd 1 VM.native_memory summary
cat /sys/fs/cgroup/memory.stat | egrep 'anon|file '</pre>
<p>Distinguish a <b>container OOM</b> (cgroup limit, Reason OOMKilled) from <b>node-pressure eviction</b> (Reason Evicted, the kubelet acted). The fixes are different.</p>`,
    tips: ['Name native memory components explicitly', 'Mention NMT and MaxRAMPercentage'],
    followups: ['How would you right-size the limit with data?'],
    tags: ['oom', 'jvm', 'troubleshooting']
  },
  {
    id: 'kubernetes-001',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Walk me through exactly what happens when you run kubectl apply -f deployment.yaml.',
    a: `<ol>
<li><b>kubectl, client side</b>: reads kubeconfig, validates the YAML, and computes the change. Classic apply does a 3-way merge of the last-applied annotation, the live object and the new manifest. With <code>--server-side</code>, the API server does it using field managers. kubectl then sends a PATCH (or a POST if the object does not exist).</li>
<li><b>API server</b>: authentication (certs, OIDC, cloud IAM tokens), then <b>authorization</b> (RBAC), then <b>mutating admission</b> (defaults, webhooks such as Istio sidecar injection), then schema validation, then <b>validating admission</b> (PodSecurity, Kyverno/Gatekeeper, ValidatingAdmissionPolicy), then a write to <b>etcd</b>, which is Raft-replicated and committed on quorum.</li>
<li><b>Deployment controller</b> (in kube-controller-manager) gets a watch event, creates or updates a <b>ReplicaSet</b> with a new pod-template-hash, and scales it according to the rolling update strategy.</li>
<li><b>ReplicaSet controller</b> creates Pod objects with <code>nodeName</code> empty.</li>
<li><b>Scheduler</b> watches for unscheduled pods. <i>Filter</i>: resources, taints, affinity, volume topology. <i>Score</i>: spread, image locality, least-allocated. It then writes a <b>Binding</b> that sets nodeName.</li>
<li><b>Kubelet</b> on that node sees the pod and, through CRI, asks containerd for a sandbox (pause container). <b>CNI</b> assigns an IP, <b>CSI</b> attaches and mounts volumes, images are pulled, then init containers and app containers start. Probes begin.</li>
<li>Once the readiness probe passes, the pod is marked Ready. The <b>EndpointSlice controller</b> adds its IP, and <b>kube-proxy</b> (or the eBPF dataplane) programs the service rules on every node.</li>
</ol>
<p>Everything is <b>level-triggered reconciliation via watches</b>. No component calls another directly; they all go through the API server.</p>
<pre>kubectl apply -f deploy.yaml --server-side --dry-run=server
kubectl get events --sort-by=.lastTimestamp -w
kubectl rollout status deploy/app</pre>`,
    diagram: { title: 'kubectl apply flow', flow: ['kubectl', 'API Server + admission', 'etcd', ['Deploy/RS controllers', 'Scheduler'], 'Kubelet', 'CRI / CNI / CSI'] },
    tips: ['Mention admission controllers (mutating then validating)', 'Emphasize watch-based reconciliation, components never talk directly', 'Bring up EndpointSlices and readiness at the end'],
    followups: ['What happens if the scheduler is down?', 'Client-side vs server-side apply?'],
    tags: ['control-plane', 'apply', 'reconciliation']
  },
  {
    id: 'kubernetes-002',
    cat: 'kubernetes',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Describe the Kubernetes control plane and node components and what happens if each one fails.',
    a: `<table><tr><th>Component</th><th>Role</th><th>If it fails</th></tr>
<tr><td>kube-apiserver</td><td>The only component that talks to etcd. Stateless and horizontally scalable. Handles authn, authz and admission.</td><td>No changes and no kubectl, but <b>running pods keep running</b></td></tr>
<tr><td>etcd</td><td>Consistent key-value store using Raft. Needs a quorum of (n/2)+1, so run 3 or 5 members.</td><td>Losing quorum makes the API read-only or down. Data loss without backups.</td></tr>
<tr><td>kube-scheduler</td><td>Assigns pods to nodes</td><td>New pods stay Pending, existing pods are fine</td></tr>
<tr><td>kube-controller-manager</td><td>Reconcile loops: Deployment, ReplicaSet, Node, Job, EndpointSlice, ServiceAccount...</td><td>No self-healing, scaling or endpoint updates</td></tr>
<tr><td>cloud-controller-manager</td><td>LoadBalancers, node lifecycle, routes on the cloud provider</td><td>New LB Services stay pending</td></tr>
<tr><td>kubelet</td><td>Node agent: runs pods through CRI, probes, reports status</td><td>Node goes NotReady and pods are evicted after a timeout (around 5 min by default)</td></tr>
<tr><td>kube-proxy</td><td>Programs Service VIP rules (iptables/IPVS). Can be replaced by eBPF (Cilium).</td><td>Service routing goes stale on that node</td></tr>
<tr><td>Container runtime</td><td>containerd / CRI-O</td><td>No containers can start</td></tr></table>
<p>The scheduler and controller-manager run active/passive with <b>leader election</b> (Lease objects in kube-system). On managed services (EKS, GKE, AKS) the provider runs the control plane, but you still own add-ons, nodes and upgrades.</p>`,
    diagram: { title: 'Control plane', flow: ['kubectl / clients', 'kube-apiserver', ['etcd', 'scheduler', 'controller-mgr'], 'kubelet', 'containerd'] },
    tips: ['Stress that the data plane survives control-plane outages', 'Mention etcd quorum math and leader election'],
    followups: ['Why an odd number of etcd members?'],
    tags: ['control-plane', 'architecture']
  },
  {
    id: 'kubernetes-003',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Explain node affinity, pod affinity/anti-affinity, taints and tolerations. When do you use which?',
    a: `<ul>
<li><b>nodeSelector / node affinity</b>: the pod <i>attracts</i> itself to nodes by label. <code>requiredDuringScheduling...</code> is a hard rule; <code>preferred...</code> is weighted.</li>
<li><b>Taints and tolerations</b>: the node <i>repels</i> pods. A toleration lets a pod in, but <b>does not pull it there</b>. For dedicated pools (GPU, batch, tenant X) you need both: a taint to keep others out and affinity to keep these pods in.</li>
<li><b>Pod anti-affinity</b>: spread replicas across hosts or zones (<code>topologyKey: kubernetes.io/hostname</code> or <code>topology.kubernetes.io/zone</code>). <b>Pod affinity</b>: co-locate, for example an app next to its cache.</li>
</ul>
<pre>tolerations:
- key: dedicated
  operator: Equal
  value: gpu
  effect: NoSchedule
affinity:
  nodeAffinity:
    requiredDuringSchedulingIgnoredDuringExecution:
      nodeSelectorTerms:
      - matchExpressions:
        - { key: nvidia.com/gpu.present, operator: In, values: ["true"] }
  podAntiAffinity:
    preferredDuringSchedulingIgnoredDuringExecution:
    - weight: 100
      podAffinityTerm:
        topologyKey: kubernetes.io/hostname
        labelSelector: { matchLabels: { app: trainer } }</pre>
<p>Taint effects:</p>
<ul>
<li><code>NoSchedule</code>: blocks new pods.</li>
<li><code>PreferNoSchedule</code>: soft version of NoSchedule.</li>
<li><code>NoExecute</code>: also evicts running pods. Nodes get <code>node.kubernetes.io/not-ready:NoExecute</code> automatically, and pods tolerate it for 300s by default (<code>tolerationSeconds</code>).</li>
</ul>
<p>Cost: required inter-pod anti-affinity is O(pods x nodes) for the scheduler and slows it down in large clusters. Prefer <b>topologySpreadConstraints</b>.</p>`,
    tips: ['Point out that tolerations allow but do not attract', 'Mention anti-affinity scheduler cost at scale'],
    followups: ['Hard anti-affinity with 5 replicas on 3 nodes: what happens?'],
    tags: ['scheduling', 'affinity', 'taints']
  },
  {
    id: 'kubernetes-004',
    cat: 'kubernetes',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How do topologySpreadConstraints work, and how do you guarantee zone-level HA for a critical service?',
    a: `<p>Spread constraints cap the <b>skew</b>: the difference in matching pod count between the most and least loaded topology domains.</p>
<pre>topologySpreadConstraints:
- maxSkew: 1
  topologyKey: topology.kubernetes.io/zone
  whenUnsatisfiable: DoNotSchedule
  labelSelector: { matchLabels: { app: checkout } }
  matchLabelKeys: ["pod-template-hash"]   # spread each rollout revision independently
  minDomains: 3                            # treat missing zones as 0
- maxSkew: 2
  topologyKey: kubernetes.io/hostname
  whenUnsatisfiable: ScheduleAnyway
  labelSelector: { matchLabels: { app: checkout } }</pre>
<h4>Gotchas</h4>
<ul>
<li>It is evaluated <b>only at scheduling time</b>. After scale-down or node loss, skew can drift. Use the <b>descheduler</b> (RemovePodsViolatingTopologySpreadConstraint) to rebalance.</li>
<li>Without <code>matchLabelKeys</code>, old and new ReplicaSet pods count together during a rollout and you get lopsided placement.</li>
<li><code>DoNotSchedule</code> with a full zone leaves pods Pending. Make sure the autoscaler can add capacity <b>per zone</b>: one ASG/node group per AZ for Cluster Autoscaler, while Karpenter handles this natively.</li>
<li>Zonal storage (EBS, PD) pins StatefulSet pods to a zone. Use <code>WaitForFirstConsumer</code>.</li>
</ul>
<h4>A complete zone-HA recipe</h4>
<ul>
<li>At least 3 replicas spread across 3 AZs.</li>
<li>A PDB (<code>maxUnavailable: 1</code>).</li>
<li>Over-provision so that losing one zone (33% of capacity) still meets peak. Either run at 66% utilization or rely on fast autoscaling.</li>
<li>Topology-aware routing (<code>trafficDistribution: PreferClose</code>) to cut cross-AZ data cost.</li>
</ul>`,
    diagram: { title: 'Zone spread (maxSkew 1)', flow: ['Pod created', 'Count per zone', 'Filter skew > 1', ['zone-a: 2', 'zone-b: 2', 'zone-c: 1'], 'Place in zone-c'] },
    tips: ['Mention matchLabelKeys for rollouts and the descheduler', 'Tie it to capacity planning for N-1 zone'],
    followups: ['How does Cluster Autoscaler handle multi-AZ node groups?'],
    tags: ['scheduling', 'ha', 'topology']
  },
  {
    id: 'kubernetes-005',
    cat: 'kubernetes',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Liveness vs readiness vs startup probes. What are the common mistakes?',
    a: `<ul>
<li><b>Readiness</b>: "can this pod receive traffic?" On failure the pod is removed from Service endpoints. It is <b>not</b> restarted.</li>
<li><b>Liveness</b>: "is it deadlocked?" On failure the kubelet <b>restarts the container</b>.</li>
<li><b>Startup</b>: gates the other two until the app has booted. Use it for slow starters (JVM warm-up) instead of a huge <code>initialDelaySeconds</code>.</li>
</ul>
<pre>startupProbe:
  httpGet: { path: /healthz, port: 8080 }
  failureThreshold: 30
  periodSeconds: 5          # allows up to 150s to boot
readinessProbe:
  httpGet: { path: /ready, port: 8080 }
  periodSeconds: 5
  failureThreshold: 3
livenessProbe:
  httpGet: { path: /healthz, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3
  timeoutSeconds: 2</pre>
<h4>Mistakes that cause outages</h4>
<ul>
<li><b>Liveness checks dependencies</b> (DB, downstream). When the DB blips, every pod restarts at once and you get a cascading failure. Liveness should check only the process itself.</li>
<li>Using the same endpoint and thresholds for liveness and readiness.</li>
<li>Timeouts too aggressive under GC pauses or CPU throttling, which leads to restart loops under load.</li>
<li>No readiness probe at all, so traffic is sent before the app is warmed up.</li>
<li>Readiness <i>can</i> check critical dependencies, but think about the case where all pods go unready together.</li>
</ul>`,
    tips: ['Never put dependency checks in liveness', 'Use startupProbe for slow boot'],
    followups: ['What happens to in-flight requests when readiness fails?'],
    tags: ['probes', 'health']
  },
  {
    id: 'kubernetes-006',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Explain resource requests vs limits and the three QoS classes. How do you set them in practice?',
    a: `<ul>
<li><b>Requests</b>: what the scheduler reserves. It decides placement and the CPU share under contention (cgroup weight).</li>
<li><b>Limits</b>: hard caps. Going over the CPU limit means CFS throttling. Going over the memory limit means an OOM kill.</li>
</ul>
<table><tr><th>QoS</th><th>Condition</th><th>Eviction order</th></tr>
<tr><td>Guaranteed</td><td>Every container has requests == limits for CPU and memory</td><td>Last</td></tr>
<tr><td>Burstable</td><td>At least one request or limit set, but not Guaranteed</td><td>Middle (by usage above request)</td></tr>
<tr><td>BestEffort</td><td>Nothing set</td><td>First</td></tr></table>
<h4>Practical guidance</h4>
<ul>
<li><b>Memory: set request = limit.</b> Memory cannot be compressed, and overcommit leads to node-pressure evictions and noisy-neighbour OOMs.</li>
<li><b>CPU: set requests from p95 usage. Many orgs omit CPU limits</b> to avoid throttling idle capacity. Keep limits for multi-tenant fairness or when the CPU manager needs Guaranteed pods (pinned cores).</li>
<li>Size from data: VPA in recommend mode, Goldilocks, or Prometheus <code>quantile_over_time(0.95, container_cpu_usage...)</code>.</li>
<li>Enforce defaults with <code>LimitRange</code> and cap namespaces with <code>ResourceQuota</code>.</li>
<li>Watch <code>container_cpu_cfs_throttled_periods_total / container_cpu_cfs_periods_total</code>. More than about 25% throttling hurts latency.</li>
</ul>
<pre>kubectl top pod -A --sort-by=memory
kubectl describe node NODE | sed -n '/Allocated resources/,/Events/p'</pre>`,
    tips: ['Explain compressible vs incompressible', 'Have an opinion on CPU limits, with nuance'],
    followups: ['Why might a pod be Pending even though nodes show low usage?'],
    tags: ['resources', 'qos', 'capacity']
  },
  {
    id: 'kubernetes-007',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Compare HPA, VPA and Cluster Autoscaler. How do they interact, and what are the pitfalls?',
    a: `<ul>
<li><b>HPA</b>: scales replica count. Default metric is CPU/memory utilization relative to <b>requests</b>; it can also use custom or external metrics (Prometheus Adapter, KEDA for queues). It runs every 15s with a 10% tolerance. <code>behavior</code> controls scale-up and scale-down rates; scale-down stabilization defaults to 5 min.</li>
<li><b>VPA</b>: adjusts requests. The Off/recommend mode is safest. Auto mode evicts pods to resize (in-place resize is coming with InPlacePodVerticalScaling).</li>
<li><b>Cluster Autoscaler</b>: adds nodes when pods are <b>Pending because they don't fit</b>, and removes nodes that stay under about 50% requested for 10 min if their pods can move elsewhere.</li>
</ul>
<pre>apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: api }
  minReplicas: 3
  maxReplicas: 50
  metrics:
  - type: Resource
    resource: { name: cpu, target: { type: Utilization, averageUtilization: 65 } }
  behavior:
    scaleDown: { stabilizationWindowSeconds: 300, policies: [{type: Percent, value: 20, periodSeconds: 60}] }</pre>
<h4>Pitfalls</h4>
<ul>
<li>Do not run HPA and VPA on the <b>same CPU/memory metric</b>; they fight. Either let VPA handle memory while HPA uses a custom metric, or keep VPA in recommend mode.</li>
<li>HPA needs requests set, otherwise utilization is undefined.</li>
<li>Chained latency: HPA reacts, the pod goes Pending, CA provisions a node (1-3 min), the image pulls, then the app warms up. Use overprovisioning placeholder pods (low PriorityClass) or Karpenter to absorb spikes.</li>
<li>CA will not scale down nodes that run pods with local storage, restrictive PDBs, or <code>cluster-autoscaler.kubernetes.io/safe-to-evict: "false"</code>.</li>
<li>Memory-based HPA works badly for runtimes that never release heap.</li>
</ul>`,
    diagram: { title: 'Autoscaling chain', flow: ['Load rises', 'HPA adds replicas', 'Pods Pending', 'CA / Karpenter', 'New node joins', 'Pods scheduled'] },
    tips: ['Point out that HPA utilization is relative to requests', 'Mention overprovisioning pods for headroom', 'Mention KEDA for event-driven scaling'],
    followups: ['How would you scale a queue consumer to zero?'],
    tags: ['autoscaling', 'hpa', 'vpa']
  },
  {
    id: 'kubernetes-008',
    cat: 'kubernetes',
    level: 'expert',
    cloud: 'aws',
    scenario: false,
    q: 'Karpenter vs Cluster Autoscaler on EKS. Why would you migrate, and what do you need to watch out for?',
    a: `<table><tr><th></th><th>Cluster Autoscaler</th><th>Karpenter</th></tr>
<tr><td>Model</td><td>Scales pre-defined ASGs / node groups</td><td>Provisions EC2 directly from pending pod requirements (groupless)</td></tr>
<tr><td>Instance choice</td><td>Fixed per node group</td><td>Picks from hundreds of types, bin-packs, mixes spot and on-demand</td></tr>
<tr><td>Speed</td><td>Minutes (ASG round-trip)</td><td>Usually under 60s</td></tr>
<tr><td>Consolidation</td><td>Basic scale-down</td><td>Actively replaces nodes with cheaper or fewer ones (<code>consolidationPolicy: WhenEmptyOrUnderutilized</code>)</td></tr>
<tr><td>Spot handling</td><td>Needs a separate termination handler</td><td>Native interruption queue (SQS/EventBridge)</td></tr></table>
<pre>apiVersion: karpenter.sh/v1
kind: NodePool
spec:
  template:
    spec:
      requirements:
      - { key: karpenter.sh/capacity-type, operator: In, values: ["spot","on-demand"] }
      - { key: karpenter.k8s.aws/instance-category, operator: In, values: ["c","m","r"] }
      - { key: kubernetes.io/arch, operator: In, values: ["amd64","arm64"] }
      nodeClassRef: { group: karpenter.k8s.aws, kind: EC2NodeClass, name: default }
      expireAfter: 720h
  limits: { cpu: "1000" }
  disruption:
    consolidationPolicy: WhenEmptyOrUnderutilized
    budgets: [{ nodes: "10%" }]</pre>
<h4>Watch-outs</h4>
<ul>
<li>Consolidation causes <b>constant churn</b>. You need accurate requests, PDBs on everything, and <code>karpenter.sh/do-not-disrupt</code> for long jobs.</li>
<li>Run Karpenter itself on a small managed node group or Fargate, not on the nodes it manages.</li>
<li>Set NodePool <code>limits</code> or a runaway deployment will burn money.</li>
<li>Multi-arch images are needed if you allow arm64 (Graviton saves about 20-40%).</li>
<li><code>expireAfter</code> forces AMI rotation, which is good for patching, but plan disruption budgets around business hours.</li>
</ul>`,
    tips: ['Talk cost: spot, Graviton, consolidation', 'Mention disruption budgets and PDB hygiene'],
    followups: ['How do you protect a 4-hour batch job from consolidation?'],
    tags: ['karpenter', 'autoscaling', 'eks', 'cost']
  },
  {
    id: 'kubernetes-009',
    cat: 'kubernetes',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'Explain Service types: ClusterIP, NodePort, LoadBalancer, ExternalName and headless.',
    a: `<ul>
<li><b>ClusterIP</b> (default): a virtual IP reachable only inside the cluster. kube-proxy DNATs the VIP to a pod IP from the EndpointSlices. DNS name: <code>svc.ns.svc.cluster.local</code>.</li>
<li><b>NodePort</b>: ClusterIP plus a port (30000-32767) on every node. Rarely used directly.</li>
<li><b>LoadBalancer</b>: NodePort plus a cloud LB provisioned by the cloud controller or the AWS LB Controller. With <b>IP target mode</b> (AWS NLB <code>target-type: ip</code>, GKE NEGs) the LB sends traffic straight to pod IPs and skips the extra node hop.</li>
<li><b>ExternalName</b>: a DNS CNAME to an external host, with no proxying. Useful for migrations.</li>
<li><b>Headless</b> (<code>clusterIP: None</code>): DNS returns the pod IPs directly. Required for StatefulSets (<code>pod-0.svc.ns...</code>) and client-side load balancing such as gRPC.</li>
</ul>
<p><code>externalTrafficPolicy: Local</code> preserves the client source IP and avoids a second hop, but traffic only goes to nodes that have a local pod. That can cause imbalance; the LB health-checks <code>healthCheckNodePort</code>.</p>
<p>gRPC/HTTP2 over ClusterIP does <b>not</b> balance per request, because the connection is long-lived and pinned to one pod. Use a headless Service with client-side LB, or a mesh/L7 proxy.</p>
<pre>kubectl get endpointslices -l kubernetes.io/service-name=api
kubectl run tmp --rm -it --image=nicolaka/netshoot -- dig api.default.svc.cluster.local</pre>`,
    tips: ['Mention gRPC long-lived connections not balancing', 'Know externalTrafficPolicy trade-off'],
    tags: ['services', 'networking']
  },
  {
    id: 'kubernetes-010',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Ingress vs Gateway API. Why is the industry moving to Gateway API?',
    a: `<p><b>Ingress</b> is a minimal L7 HTTP routing spec (host and path to service). Anything beyond that is <b>controller-specific annotations</b>: nginx, ALB and Traefik all differ, configs are not portable, and there is no role separation. ingress-nginx has also been retired by the community (end of maintenance in early 2026), which is forcing many migrations.</p>
<p><b>Gateway API</b> (GA since v1.0) splits responsibility by role:</p>
<ul>
<li><b>GatewayClass</b>: owned by the infrastructure provider. Which implementation.</li>
<li><b>Gateway</b>: owned by the platform team. Listeners, ports, TLS certs, and which namespaces may attach.</li>
<li><b>HTTPRoute / GRPCRoute / TLSRoute / TCPRoute</b>: owned by app teams in their own namespaces.</li>
</ul>
<pre>apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: checkout, namespace: shop }
spec:
  parentRefs: [{ name: public-gw, namespace: infra }]
  hostnames: ["shop.example.com"]
  rules:
  - matches: [{ path: { type: PathPrefix, value: /api } }]
    backendRefs:
    - { name: checkout-v1, port: 8080, weight: 90 }
    - { name: checkout-v2, port: 8080, weight: 10 }</pre>
<h4>Why it wins</h4>
<ul>
<li>Native traffic splitting, header matching, redirects and mirroring with no annotations.</li>
<li>Cross-namespace attachment controlled by <code>ReferenceGrant</code>.</li>
<li>Portable across Envoy Gateway, Istio, Cilium, GKE Gateway and the AWS Gateway controller.</li>
<li>Covers mesh east-west traffic too (the GAMMA initiative).</li>
</ul>`,
    diagram: { title: 'Gateway API roles', flow: ['GatewayClass (infra)', 'Gateway (platform)', 'HTTPRoute (app team)', 'Service', 'Pods'] },
    tips: ['Explain the role-oriented model', 'Mention annotation sprawl as Ingress pain', 'Know ingress-nginx retirement'],
    followups: ['How would you migrate 300 Ingress objects?'],
    tags: ['ingress', 'gateway-api', 'networking']
  },
  {
    id: 'kubernetes-011',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do NetworkPolicies work? Design a default-deny setup for a namespace.',
    a: `<p>By default all pods can talk to all pods. A NetworkPolicy selects pods, and once a pod is selected for a direction (Ingress/Egress), only allowed traffic gets through. Policies are <b>additive allow-lists</b> with no deny rules (Cilium/Calico CRDs add deny). Enforcement comes from the <b>CNI</b>. Flannel enforces nothing; Calico, Cilium and the AWS VPC CNI with network policy enabled do.</p>
<pre># 1. default deny all
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: default-deny, namespace: shop }
spec:
  podSelector: {}
  policyTypes: [Ingress, Egress]
---
# 2. allow DNS egress (forgetting this breaks everything)
spec:
  podSelector: {}
  policyTypes: [Egress]
  egress:
  - to:
    - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }
      podSelector: { matchLabels: { k8s-app: kube-dns } }
    ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]
---
# 3. allow ingress-gateway -&gt; api on 8080
spec:
  podSelector: { matchLabels: { app: api } }
  ingress:
  - from:
    - namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: ingress } }
    ports: [{ port: 8080 }]</pre>
<h4>Gotchas</h4>
<ul>
<li>A namespaceSelector and podSelector in the <b>same</b> <code>from</code> item means AND. In separate list items they mean OR. This is a classic source of over-permissive policies.</li>
<li>Policies are L3/L4 only. For L7 (HTTP method/path) or FQDN egress, use Cilium policies or a mesh AuthorizationPolicy.</li>
<li>Kubelet probes come from the node and are generally allowed.</li>
<li>Roll out with policy audit or visibility tooling (Cilium Hubble, Calico flow logs) before you enforce.</li>
</ul>`,
    tips: ['Always mention allowing DNS', 'Know the AND vs OR selector semantics', 'Note that enforcement depends on the CNI'],
    followups: ['How would you restrict egress to a specific external API by FQDN?'],
    tags: ['networkpolicy', 'security', 'networking']
  },
  {
    id: 'kubernetes-012',
    cat: 'kubernetes',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Explain the Kubernetes networking model and compare CNIs (AWS VPC CNI, Calico, Cilium). kube-proxy iptables vs IPVS vs eBPF?',
    a: `<p><b>Model</b>: every pod gets a unique IP, and pods talk to each other across nodes without NAT. How that happens is the CNI's job.</p>
<table><tr><th>CNI</th><th>Approach</th><th>Trade-offs</th></tr>
<tr><td>AWS VPC CNI</td><td>Pods get real VPC IPs from ENIs</td><td>Native routing, works with SGs-for-pods. <b>IP exhaustion</b> and per-instance ENI limits on pod count. Mitigate with prefix delegation (/28 per slot) or custom networking with a secondary CIDR (100.64/10).</td></tr>
<tr><td>Calico</td><td>BGP routing or VXLAN/IPIP overlay, iptables or eBPF dataplane</td><td>Mature network policy, works on-prem</td></tr>
<tr><td>Cilium</td><td>eBPF dataplane, can replace kube-proxy</td><td>Fastest at scale, L7 policy, Hubble observability, Cluster Mesh. More operational complexity and needs a newer kernel. Default on GKE Dataplane V2 and an AKS option.</td></tr></table>
<h4>Service implementation</h4>
<ul>
<li><b>iptables</b>: sequential rule chains, O(n) per packet path and O(n) to update. Rule syncs become slow at 10k+ services.</li>
<li><b>IPVS</b>: kernel hash tables, O(1), with more LB algorithms. Still uses conntrack.</li>
<li><b>eBPF (Cilium)</b>: socket-level load balancing with no per-packet DNAT, maglev hashing, and DSR. Lowest latency.</li>
</ul>
<p>Also mention conntrack table exhaustion (<code>nf_conntrack: table full</code>) under high connection churn, and the MTU issues overlays cause (VXLAN adds 50 bytes).</p>
<pre>kubectl -n kube-system get ds aws-node -o yaml | grep -A1 ENABLE_PREFIX_DELEGATION
cilium status; hubble observe --namespace shop --verdict DROPPED</pre>`,
    diagram: { title: 'Pod-to-Service packet', flow: ['Pod A', 'veth / eBPF hook', 'Service VIP DNAT', 'Node routing / VXLAN', 'Pod B'] },
    tips: ['Raise VPC CNI IP exhaustion and prefix delegation', 'Compare O(n) iptables vs eBPF'],
    followups: ['How do you fix pod IP exhaustion in a /24 subnet on EKS?'],
    tags: ['cni', 'networking', 'ebpf', 'kube-proxy']
  },
  {
    id: 'kubernetes-013',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'When do you use a StatefulSet instead of a Deployment? What guarantees does it give, and what does it not give?',
    a: `<h4>Guarantees</h4>
<ul>
<li><b>Stable identity</b>: <code>name-0, name-1</code> and stable DNS through a headless service (<code>db-0.db.ns.svc</code>).</li>
<li><b>Stable storage</b>: <code>volumeClaimTemplates</code> give each ordinal its own PVC, which <b>sticks across rescheduling</b>.</li>
<li><b>Ordering</b>: with <code>OrderedReady</code>, pods start 0 to N and terminate N to 0. Rolling updates go from highest ordinal to lowest. <code>partition</code> allows canarying ordinals at or above P.</li>
</ul>
<h4>What it does NOT give</h4>
<ul>
<li>No replication, failover, backups or leader election. The app or an <b>operator</b> must do that (CloudNativePG, Strimzi, the Vitess operator).</li>
<li>PVCs are <b>not deleted</b> on scale-down by default. <code>persistentVolumeClaimRetentionPolicy</code> controls this.</li>
<li>A node failure does not reschedule the pod automatically while the node is unreachable, because it guarantees at-most-one pod per identity. You have to force-delete or use non-graceful node shutdown (the <code>node.kubernetes.io/out-of-service</code> taint).</li>
<li>EBS/PD volumes are zonal, so the pod is stuck in its AZ.</li>
</ul>
<p>Use <code>podManagementPolicy: Parallel</code> when ordering doesn't matter (for example Kafka brokers with external coordination) to speed up scaling.</p>
<p>In the enterprise, a managed DB (RDS, Cloud SQL) is often the right answer over self-hosting state in K8s. Say so, unless latency, cost or portability justifies running it in-cluster.</p>`,
    tips: ['Mention that StatefulSets do not do replication; operators do', 'Bring up the managed DB trade-off'],
    followups: ['A StatefulSet pod is stuck Terminating on a dead node. What do you do?'],
    tags: ['statefulset', 'storage']
  },
  {
    id: 'kubernetes-014',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Explain PV, PVC, StorageClass and dynamic provisioning. What does volumeBindingMode: WaitForFirstConsumer solve?',
    a: `<ul>
<li><b>PVC</b>: the user's request (size, access mode, class).</li>
<li><b>PV</b>: the actual volume. <b>StorageClass</b>: the provisioner (CSI driver), parameters, reclaim policy and expansion settings.</li>
<li>With dynamic provisioning, a new PVC triggers the CSI external-provisioner to create a disk, a PV is created and bound, and then attacher and node plugins attach and mount it on the node.</li>
</ul>
<pre>apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata: { name: gp3 }
provisioner: ebs.csi.aws.com
parameters: { type: gp3, iops: "6000", throughput: "250", encrypted: "true" }
volumeBindingMode: WaitForFirstConsumer
allowVolumeExpansion: true
reclaimPolicy: Retain</pre>
<p><b>WaitForFirstConsumer</b> delays provisioning until a pod is scheduled. With <code>Immediate</code>, the disk might be created in us-east-1a while the scheduler can only place the pod in 1b, giving a <i>volume node affinity conflict</i> and a pod stuck Pending forever.</p>
<h4>Access modes</h4>
<ul>
<li><b>RWO</b>: one node. Block storage such as EBS or PD.</li>
<li><b>RWOP</b>: one pod.</li>
<li><b>RWX</b>: many nodes. Needs file storage: EFS, Filestore, Azure Files, NFS.</li>
</ul>
<h4>Reclaim policy</h4>
<p><code>Delete</code> (default for dynamic provisioning) destroys the disk when the PVC is deleted. Use <code>Retain</code> for production data. Back up with VolumeSnapshots or Velero.</p>`,
    diagram: { title: 'Dynamic provisioning', flow: ['PVC created', 'Pod scheduled (WFFC)', 'CSI provisioner', 'Cloud disk + PV', 'Attach + mount', 'Pod running'] },
    tips: ['Explain the zonal conflict that WaitForFirstConsumer fixes', 'Mention Retain for prod'],
    tags: ['storage', 'csi', 'pvc']
  },
  {
    id: 'kubernetes-015',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How should secrets be managed in Kubernetes? Why are native Secrets not enough?',
    a: `<p>Native Secrets are <b>base64, not encrypted</b>. Anyone with <code>get secrets</code> in a namespace, or anyone who can create a pod there (it can mount any secret), can read them. etcd stores them in plaintext unless you configure encryption at rest.</p>
<h4>Layered approach</h4>
<ol>
<li><b>Encryption at rest</b> with a KMS provider (EKS envelope encryption with KMS, GKE CMEK).</li>
<li><b>Tight RBAC</b>: no wildcard <code>secrets</code> access, and audit-log reads.</li>
<li><b>External source of truth</b>: Vault, AWS Secrets Manager, GCP Secret Manager or Azure Key Vault, synced by the <b>External Secrets Operator</b> or mounted by the <b>Secrets Store CSI driver</b>. That gives you rotation, audit and a single place to revoke.</li>
<li><b>GitOps-safe</b>: never commit plaintext. Commit <code>ExternalSecret</code> references, or use SOPS/age or Sealed Secrets.</li>
<li><b>Workload identity</b> (IRSA / EKS Pod Identity, GKE Workload Identity, Azure WI) so pods get short-lived cloud credentials and there are no static keys at all.</li>
</ol>
<pre>apiVersion: external-secrets.io/v1beta1
kind: ExternalSecret
spec:
  refreshInterval: 1h
  secretStoreRef: { name: aws-sm, kind: ClusterSecretStore }
  target: { name: db-creds }
  data:
  - secretKey: password
    remoteRef: { key: prod/checkout/db, property: password }</pre>
<p>Mounted Secret and ConfigMap files update in place (eventually, about 60s), but <b>env vars do not</b>, so the app needs a restart. Tools like Reloader, or a checksum annotation in Helm, trigger rollouts.</p>`,
    diagram: { title: 'External secrets sync', flow: ['Vault / Secrets Mgr', 'External Secrets Op', 'K8s Secret (KMS enc)', 'Pod volume / env'] },
    tips: ['Point out that base64 is not encryption', 'Mention workload identity to eliminate static creds', 'Mention that env vars do not refresh'],
    followups: ['How do you rotate a DB password with zero downtime?'],
    tags: ['secrets', 'security', 'configmap']
  },
  {
    id: 'kubernetes-016',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Explain Kubernetes RBAC. How do you give a team least-privilege access and audit it?',
    a: `<ul>
<li><b>Role</b> (namespaced) / <b>ClusterRole</b> (cluster-wide or reusable): verbs on resources.</li>
<li><b>RoleBinding</b> / <b>ClusterRoleBinding</b>: attach a role to subjects (User, Group, ServiceAccount). A RoleBinding that points at a ClusterRole scopes it to one namespace. Use this to reuse <code>edit</code>/<code>view</code>.</li>
<li>RBAC is additive and has no deny rules.</li>
</ul>
<pre>kind: RoleBinding
apiVersion: rbac.authorization.k8s.io/v1
metadata: { name: team-a-edit, namespace: team-a }
subjects:
- { kind: Group, name: "oidc:team-a-devs", apiGroup: rbac.authorization.k8s.io }
roleRef: { kind: ClusterRole, name: edit, apiGroup: rbac.authorization.k8s.io }</pre>
<h4>Best practices</h4>
<ul>
<li>Bind to <b>groups from the IdP</b> (OIDC, EKS access entries, Entra ID on AKS, Google Groups on GKE), never to individual users.</li>
<li>Watch for privilege-escalation verbs: <code>create pods</code> (can mount any SA or secret), <code>escalate</code>, <code>bind</code>, <code>impersonate</code>, <code>nodes/proxy</code>, and wildcard <code>*</code>.</li>
<li>Set <code>automountServiceAccountToken: false</code> unless the pod calls the API. Tokens are bound and time-limited by default since 1.24.</li>
<li>Prod changes go through GitOps, with break-glass access that is time-bound and audited.</li>
</ul>
<pre>kubectl auth can-i --list --as=system:serviceaccount:team-a:ci -n team-a
kubectl auth can-i delete deploy --as=jane --as-group=team-a-devs -n prod
kubectl rbac-tool who-can get secrets -n prod      # krew plugin</pre>
<p>Audit with API server audit logs (CloudWatch / Cloud Logging) and periodic tooling (rbac-lookup, KubiScan).</p>`,
    tips: ['Name the escalation verbs (create pods, bind, escalate, impersonate)', 'Bind to IdP groups'],
    followups: ['Why is "create pods" effectively equivalent to reading all secrets in the namespace?'],
    tags: ['rbac', 'security']
  },
  {
    id: 'kubernetes-017',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What is a PodDisruptionBudget, what does it protect against, and how can it block cluster operations?',
    a: `<p>A PDB limits <b>voluntary disruptions</b>: anything that goes through the Eviction API, such as <code>kubectl drain</code>, Cluster Autoscaler or Karpenter scale-down, and node upgrades. It does <b>not</b> protect against node crashes, OOM kills or a <code>kubectl delete pod</code>.</p>
<pre>apiVersion: policy/v1
kind: PodDisruptionBudget
spec:
  maxUnavailable: 1         # prefer over minAvailable for scalable apps
  selector: { matchLabels: { app: api } }
  unhealthyPodEvictionPolicy: AlwaysAllow</pre>
<h4>How PDBs block operations</h4>
<ul>
<li><code>minAvailable: 100%</code>, or <code>maxUnavailable: 0</code>, or <code>minAvailable: 1</code> with a single replica: <b>drains hang forever</b> and node upgrades stall (EKS managed node group upgrades fail after about 15 min).</li>
<li>Pods that are already unhealthy count against the budget. If 1 of 3 is CrashLooping, nothing else can be evicted. <code>unhealthyPodEvictionPolicy: AlwaysAllow</code> (1.31 GA) fixes this.</li>
<li>Several PDBs overlapping the same pods causes eviction errors.</li>
</ul>
<pre>kubectl get pdb -A    # look for ALLOWED DISRUPTIONS = 0
kubectl drain NODE --ignore-daemonsets --delete-emptydir-data --timeout=10m</pre>
<p>Platform guardrail: use Kyverno/Gatekeeper to reject PDBs that allow zero disruptions, and require a PDB for any Deployment with 2 or more replicas.</p>`,
    tips: ['Distinguish voluntary vs involuntary disruptions', 'Mention ALLOWED DISRUPTIONS = 0 blocking upgrades'],
    tags: ['pdb', 'availability', 'upgrades']
  },
  {
    id: 'kubernetes-018',
    cat: 'kubernetes',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'How do maxSurge and maxUnavailable control a rolling update? How do you roll back?',
    a: `<ul>
<li><b>maxSurge</b>: how many pods <i>above</i> desired can exist during the update (absolute or %, rounded <b>up</b>).</li>
<li><b>maxUnavailable</b>: how many pods <i>below</i> desired can be unavailable (rounded <b>down</b>). Both default to 25%.</li>
</ul>
<table><tr><th>Setting (10 replicas)</th><th>Behaviour</th></tr>
<tr><td>surge 25% / unavail 25%</td><td>Up to 13 pods, at least 8 ready. Balanced default.</td></tr>
<tr><td>surge 1 / unavail 0</td><td>Zero capacity loss, slow, needs spare cluster capacity. Best for prod APIs.</td></tr>
<tr><td>surge 0 / unavail 1</td><td>No extra resources. Good for quota-constrained or license-bound apps.</td></tr>
<tr><td>surge 100%</td><td>Blue/green-like: doubles capacity briefly, fastest.</td></tr></table>
<p>The rollout only progresses as new pods become <b>Ready</b>, so readiness probes are what make it safe. <code>minReadySeconds</code> adds soak time, and <code>progressDeadlineSeconds</code> (default 600) marks the rollout failed. It does <b>not</b> auto-rollback; Argo Rollouts or Flagger do.</p>
<pre>kubectl rollout status deploy/api --timeout=5m
kubectl rollout history deploy/api
kubectl rollout undo deploy/api --to-revision=3
kubectl rollout pause|resume deploy/api</pre>
<p>In GitOps, roll back by reverting the commit. Otherwise <code>kubectl rollout undo</code> leaves the cluster drifting from Git, and Argo CD will revert your rollback.</p>`,
    diagram: { title: 'Rolling update (surge 1, unavail 0)', flow: ['New RS +1 pod', 'Readiness passes', 'Old RS -1 pod', 'Repeat', 'Old RS = 0'] },
    tips: ['Point out that readiness gates progression', 'Mention GitOps rollback via git revert'],
    followups: ['How does a Recreate strategy differ and when is it needed?'],
    tags: ['deployments', 'rollout']
  },
  {
    id: 'kubernetes-019',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'A pod is in CrashLoopBackOff. Walk me through how you debug it.',
    a: `<p>CrashLoopBackOff means the container starts and then exits, and the kubelet keeps restarting it with exponential backoff (10s, 20s, 40s... capped at 5 min). It is a symptom, so find the exit reason.</p>
<ol>
<li><b>Describe</b>: check Last State, Reason, Exit Code and the Events.<pre>kubectl describe pod POD -n ns | sed -n '/Last State/,/Ready/p;/Events/,$p'</pre>
<ul><li>137 + OOMKilled: memory limit.</li><li>1: app error.</li><li>127: bad command.</li><li>143: killed by SIGTERM, often a <b>failing liveness probe</b>, so check events for "Liveness probe failed".</li></ul></li>
<li><b>Logs of the previous instance</b> (the current one may already be dead):<pre>kubectl logs POD -c app --previous</pre></li>
<li><b>Common root causes</b>
<ul>
<li>Missing ConfigMap or Secret key or env var. The app crashes at boot. If the key is missing from the referenced object the pod is stuck in <code>CreateContainerConfigError</code>, which is a different state.</li>
<li>A dependency (DB, Vault) is unreachable: NetworkPolicy, DNS, or credentials.</li>
<li>Liveness probe too aggressive for startup time. Add a startupProbe.</li>
<li>The read-only rootfs or non-root UID can't write where the app expects.</li>
<li>Wrong command/args override, or a wrong-architecture image.</li>
</ul></li>
<li><b>Get a shell into the broken environment</b>:<pre>kubectl debug POD -it --copy-to=dbg --container=app -- sh   # copy with shell
kubectl debug POD -it --image=busybox --target=app           # ephemeral container</pre>
Or temporarily override the command to <code>sleep infinity</code> and exec in.</li>
<li><b>What changed?</b> <code>kubectl rollout history</code>, diff the last manifest, and roll back first if prod is impacted. Mitigate, then find the root cause.</li>
</ol>`,
    diagram: { title: 'CrashLoop triage', flow: ['describe: exit code', 'logs --previous', 'Events: probes/OOM', 'kubectl debug', 'Fix or rollback'] },
    tips: ['Use --previous for logs', 'Interpret exit codes, and check for liveness-induced kills', 'Say mitigate (rollback) first in prod'],
    followups: ['The logs are empty. What next?', 'What does CreateContainerConfigError mean?'],
    tags: ['troubleshooting', 'crashloop']
  },
  {
    id: 'kubernetes-020',
    cat: 'kubernetes',
    level: 'mid',
    cloud: 'all',
    scenario: true,
    q: 'Pods show ImagePullBackOff / ErrImagePull after a deploy. How do you troubleshoot?',
    a: `<ol>
<li><code>kubectl describe pod POD</code>. The Events show the exact registry error:
<ul>
<li><code>manifest unknown</code> / <code>not found</code>: wrong tag or repo name, or CI never pushed the image. Verify with <code>crane manifest repo/app:tag</code>.</li>
<li><code>unauthorized</code> / <code>403</code>: missing <code>imagePullSecrets</code> or an expired token. On EKS, the node role lacks <code>ecr:GetAuthorizationToken</code>/<code>BatchGetImage</code>, or a cross-account ECR repo policy is missing. On GKE, the node SA lacks <code>artifactregistry.reader</code>.</li>
<li><code>i/o timeout</code> / <code>dial tcp</code>: no egress. Private nodes without NAT or VPC endpoints (ECR needs <code>ecr.api</code>, <code>ecr.dkr</code> and an <b>S3 gateway</b> endpoint), a proxy, or DNS.</li>
<li><code>toomanyrequests</code>: Docker Hub rate limit (100 pulls per 6h anonymous). Use a pull-through cache or mirror.</li>
<li><code>no match for platform</code>: an arm64-only image on amd64 nodes, or the reverse.</li>
</ul></li>
<li>Reproduce from the node: <code>crictl pull repo/app:tag</code> (via SSM or a debug node pod: <code>kubectl debug node/NODE -it --image=ubuntu</code>).</li>
<li>Check that the secret is in the <b>same namespace</b> and is of type <code>kubernetes.io/dockerconfigjson</code>, or attached to the ServiceAccount.</li>
</ol>
<p>Prevention: deploy by immutable digest, keep a registry mirror for public images, and add admission policy that only allows images from your registry.</p>`,
    tips: ['Read the exact event message, it tells you which class of problem', 'Mention VPC endpoints for private clusters and Docker Hub limits'],
    tags: ['troubleshooting', 'images', 'registry']
  },
  {
    id: 'kubernetes-021',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'After a deploy, new pods are stuck Pending. Walk me through it.',
    a: `<p>Pending means the pod is not scheduled yet, or it is scheduled but waiting on volumes. The scheduler tells you why:</p>
<pre>kubectl describe pod POD | tail -20
# e.g. "0/12 nodes are available: 4 Insufficient cpu, 3 node(s) had untolerated taint
#  {dedicated: gpu}, 5 node(s) didn't match pod topology spread constraints."
kubectl get events -n ns --field-selector reason=FailedScheduling</pre>
<h4>Causes, by message</h4>
<ul>
<li><b>Insufficient cpu/memory</b>: requests are summed against <i>allocatable</i>, not actual usage. A new version may have bumped requests (10 replicas at 4Gi). Check <code>kubectl describe nodes | grep -A5 Allocated</code>. Then ask why the autoscaler didn't add nodes: look at the CA logs or <code>cluster-autoscaler-status</code> ConfigMap, node group max size reached, Karpenter NodePool limits, or instance type unavailable or out of Spot capacity.</li>
<li><b>Untolerated taint / node affinity mismatch</b>: a label typo, or the node pool was renamed.</li>
<li><b>Topology spread / anti-affinity</b>: hard anti-affinity with more replicas than nodes or zones.</li>
<li><b>PVC</b>: "pod has unbound immediate PersistentVolumeClaims" means the StorageClass is missing or the CSI driver is broken. "volume node affinity conflict" means the disk is in another AZ.</li>
<li><b>ResourceQuota exceeded</b>: then the pod is never <i>created</i>. Check the ReplicaSet events (<code>kubectl describe rs</code>), not the pod.</li>
<li><b>Too many pods</b>: max-pods per node, or VPC CNI IP exhaustion (<code>failed to assign an IP address</code>; that one actually shows as ContainerCreating).</li>
<li>A scheduler or webhook outage. Rare, but check whether any pod is scheduling at all.</li>
</ul>
<p>Mitigate fast: roll back, temporarily raise node group max, or lower the new requests. Afterwards, add alerts on <code>kube_pod_status_phase{phase="Pending"}</code> lasting more than 5 min.</p>`,
    diagram: { title: 'Pending triage', flow: ['describe pod', 'FailedScheduling msg', ['Resources', 'Taints/affinity', 'PVC/zone'], 'Autoscaler logs', 'Fix / rollback'] },
    tips: ['Point out that requests vs allocatable is what matters, not usage', 'Check why the autoscaler did not react', 'Quota failures show on the ReplicaSet, not the pod'],
    followups: ['Nodes look 30% utilized but pods are Pending. Why?'],
    tags: ['troubleshooting', 'scheduling', 'pending']
  },
  {
    id: 'kubernetes-022',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'Pods are being OOMKilled and some are showing "Evicted". What is the difference, and how do you fix each?',
    a: `<table><tr><th></th><th>OOMKilled</th><th>Evicted</th></tr>
<tr><td>Who</td><td>Kernel OOM killer (cgroup limit hit)</td><td>Kubelet (node under pressure)</td></tr>
<tr><td>Trigger</td><td>Container usage &gt; its memory <b>limit</b></td><td>Node <code>memory.available</code> &lt; eviction threshold (default 100Mi), or disk/inode pressure</td></tr>
<tr><td>Signal</td><td>Container restarts, exit 137, <code>Reason: OOMKilled</code></td><td>Pod phase Failed, <code>Reason: Evicted</code>, rescheduled by its controller</td></tr>
<tr><td>Who goes first</td><td>The container that exceeded its limit</td><td>BestEffort, then Burstable pods furthest above their request, then Guaranteed</td></tr></table>
<h4>Fix OOMKilled</h4>
<ul>
<li>Is it a leak or under-sizing? Graph <code>container_memory_working_set_bytes</code> over time. A sawtooth climbing to the limit is a leak; a plateau above the limit is under-sizing.</li>
<li>Right-size from p99 plus headroom (VPA recommendations).</li>
<li>Tune the runtime (JVM MaxRAMPercentage, Node max-old-space-size).</li>
</ul>
<h4>Fix evictions</h4>
<ul>
<li>The cause is node overcommit: memory requests far below real usage. Set memory request = limit.</li>
<li>Reserve resources for system daemons (<code>kubeReserved</code>/<code>systemReserved</code>).</li>
<li>Disk pressure comes from container logs, emptyDir or image bloat. Set <code>ephemeral-storage</code> requests/limits, and check image GC thresholds.</li>
</ul>
<pre>kubectl get pods -A --field-selector=status.phase=Failed | grep Evicted
kubectl describe node NODE | grep -A8 Conditions
kubectl get pods -A -o json | jq -r '.items[] | select(.status.containerStatuses[]?.lastState.terminated.reason=="OOMKilled") | .metadata.namespace+"/"+.metadata.name'</pre>`,
    tips: ['Separate the kernel OOM from kubelet eviction clearly', 'Know the eviction order by QoS', 'Use working_set_bytes, not RSS or usage, for decisions'],
    tags: ['troubleshooting', 'oom', 'eviction']
  },
  {
    id: 'kubernetes-023',
    cat: 'kubernetes',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Several nodes flip to NotReady during peak traffic. How do you investigate and what are the likely causes?',
    a: `<p>NotReady means the kubelet has stopped renewing its <b>node Lease</b> / status (node-monitor-grace-period about 40s). After that the node controller taints it <code>not-ready:NoExecute</code>, and pods are evicted after 300s.</p>
<h4>Investigate</h4>
<pre>kubectl get nodes -o wide; kubectl describe node NODE | sed -n '/Conditions/,/Addresses/p'
kubectl get lease -n kube-node-lease NODE -o yaml
# on node (SSM / kubectl debug node/NODE -it --image=ubuntu, chroot /host)
journalctl -u kubelet --since "30 min ago" | tail -100
journalctl -u containerd; dmesg -T | grep -iE 'oom|killed process|nf_conntrack|hung'
top; df -h; df -i</pre>
<h4>Likely causes under load</h4>
<ul>
<li><b>Node memory exhaustion</b>: overcommitted Burstable pods. The kernel OOM killer hits the kubelet or containerd, or the system thrashes. Fix: <code>systemReserved</code>/<code>kubeReserved</code>, eviction thresholds, memory request = limit.</li>
<li><b>PID exhaustion</b>: a fork bomb or thread leak. Set <code>podPidsLimit</code>.</li>
<li><b>Disk full</b>: logs or images. The kubelet reports DiskPressure, and if the root filesystem fills, the runtime dies.</li>
<li><b>conntrack table full</b>: packets drop and the kubelet can't reach the API server.</li>
<li><b>CNI failure</b>: aws-node or cilium agent crashloop, so NetworkPluginNotReady.</li>
<li><b>API server throttling or network path issues</b>: many nodes at once points to a control-plane or network problem (NAT gateway, SG change, AZ issue).</li>
<li>Cloud-level: spot interruptions, an EC2 status check failure, or burstable T-instance CPU credits at zero.</li>
</ul>
<h4>Response</h4>
<ul>
<li>Is it one AZ or every node? That splits blast radius from root cause.</li>
<li>Cordon the bad nodes and let the autoscaler replace them.</li>
<li>Make sure PDBs and spare capacity absorb the evictions.</li>
<li>Afterwards: alert on node conditions and add node-problem-detector.</li>
</ul>`,
    diagram: { title: 'Node health signal', flow: ['kubelet', 'Lease renew (10s)', 'API server', 'Node controller', 'Taint NoExecute', 'Evict @ 300s'] },
    tips: ['Correlate: single node vs many nodes vs one AZ', 'Mention system/kube reserved and node-problem-detector'],
    followups: ['How would you make critical DaemonSets survive node pressure?'],
    tags: ['troubleshooting', 'nodes', 'kubelet']
  },
  {
    id: 'kubernetes-024',
    cat: 'kubernetes',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'How do you back up and restore etcd? What about managed clusters where you cannot access etcd?',
    a: `<h4>Self-managed (kubeadm)</h4>
<pre>ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  snapshot save /backup/etcd-$(date +%F-%H%M).db
etcdutl snapshot status /backup/etcd-...db -w table</pre>
<p>Restore:</p>
<ol>
<li>Stop the API servers (move the static pod manifests away).</li>
<li><code>etcdutl snapshot restore snap.db --data-dir /var/lib/etcd-restore</code> on each member, with the correct <code>--initial-cluster</code> flags.</li>
<li>Point etcd at the new data dir and restart.</li>
</ol>
<p>Take snapshots on a schedule (every 30-60 min), encrypt them, and copy them off-cluster. They contain <b>all Secrets</b>.</p>
<p>Also back up the PKI (<code>/etc/kubernetes/pki</code>), or you can't restore control-plane identity.</p>
<h4>Operational etcd health</h4>
<ul>
<li>DB size quota defaults to 2 GB (max 8 GB recommended). Hitting it gives <code>mvcc: database space exceeded</code>, and the cluster goes read-only. Fix with compaction plus <code>etcdctl defrag</code>.</li>
<li>Run etcd on fast SSDs. Watch <code>etcd_disk_wal_fsync_duration_seconds</code> p99, which should be under 10ms.</li>
</ul>
<h4>Managed (EKS/GKE/AKS)</h4>
<p>The provider backs up etcd for <i>their</i> recovery, and you can't restore it. Your DR is:</p>
<ul>
<li><b>GitOps</b>: the cluster state is reproducible from Git (Argo CD / Flux), and the cluster itself from Terraform.</li>
<li><b>Velero</b> (or GKE Backup, AKS Backup) for resources that live outside Git plus <b>PV snapshots</b>.</li>
<li>Test restores into a fresh cluster regularly, and measure RTO/RPO.</li>
</ul>`,
    tips: ['Mention encrypting snapshots (they contain Secrets)', 'For managed clusters, GitOps + Velero is the DR answer', 'Mention testing restores'],
    followups: ['What is etcd defrag and when is it needed?'],
    tags: ['etcd', 'backup', 'dr']
  },
  {
    id: 'kubernetes-025',
    cat: 'kubernetes',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'You own 40 production EKS/GKE clusters that are two minor versions behind. Plan the upgrade program.',
    a: `<h4>Constraints</h4>
<ul>
<li>The control plane upgrades <b>one minor version at a time</b> (1.29, then 1.30, then 1.31).</li>
<li>Kubelet may lag the API server by up to 3 minors (1.28+), but never lead it.</li>
<li>Extended support costs money (EKS: about 6x the control-plane fee).</li>
</ul>
<h4>Per-version prep</h4>
<ol>
<li><b>Removed APIs</b>: scan manifests and live usage with <code>pluto detect-helm</code>, <code>kubent</code>, and the API server metric <code>apiserver_requested_deprecated_apis</code>. Use the EKS upgrade insights and GKE deprecation insights.</li>
<li><b>Add-on compatibility matrix</b>: CNI, CoreDNS, kube-proxy, CSI drivers, ingress controller, cert-manager, Istio, Karpenter/CA, Prometheus operator. Upgrade these first if their new version supports both K8s versions.</li>
<li>Read the changelog for behaviour changes (for example cgroup v2 defaults, PSP removal in 1.25).</li>
</ol>
<h4>Execution, per cluster</h4>
<ol>
<li>Control plane (managed and in-place; the API is briefly unavailable on single-control-plane setups).</li>
<li>Add-ons.</li>
<li>Data plane: managed node groups surge-replace nodes; Karpenter drifts nodes to the new AMI; or go <b>blue/green node pools</b> (create the new pool, cordon the old one, drain it while respecting PDBs).</li>
<li>Validate: smoke tests, SLO dashboards, error budgets.</li>
</ol>
<h4>Fleet strategy</h4>
<ul>
<li>Rings: sandbox, then dev, then staging, then low-risk prod, then critical prod, with a soak time (for example a week) between rings.</li>
<li>Automate with Terraform plus a pipeline, and track progress on a dashboard.</li>
<li>Pre-flight checks to fix PDBs with 0 allowed disruptions and single-replica deployments.</li>
<li>For high-risk jumps, do a <b>blue/green cluster</b> migration with DNS/traffic weighting. That gives an easy rollback, because control-plane upgrades cannot be rolled back.</li>
<li>Communicate a change freeze calendar and app-team responsibilities.</li>
</ul>`,
    diagram: { title: 'Upgrade sequence', flow: ['Deprecated API scan', 'Upgrade add-ons', 'Control plane +1', 'Node pools (surge)', 'Validate SLOs', 'Next ring'] },
    tips: ['State that control planes cannot be rolled back, which is why blue/green clusters matter', 'Mention deprecated API detection and add-on matrix', 'Show fleet thinking: rings and automation'],
    followups: ['How would you handle a stateful workload during a blue/green cluster migration?'],
    tags: ['upgrades', 'operations', 'fleet']
  },
  {
    id: 'kubernetes-026',
    cat: 'kubernetes',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'What are CRDs and Operators? When would you build one, and what makes a good controller?',
    a: `<p>A <b>CRD</b> extends the API with a new resource type: a schema, versions, and validation through OpenAPI or CEL rules. An <b>operator</b> is a controller that reconciles those resources by encoding operational knowledge (provisioning, backup, failover, upgrades). Examples: cert-manager, Prometheus Operator, CloudNativePG, Crossplane, Karpenter.</p>
<h4>Good controller design</h4>
<ul>
<li><b>Level-triggered and idempotent</b>: <code>Reconcile(req)</code> reads the desired spec and the actual state and converges them. It must be safe to run any number of times, and it must not depend on event order.</li>
<li>Use <b>informers and caches</b> for watches (controller-runtime / Kubebuilder), not polling.</li>
<li>Write to the <code>status</code> subresource with <code>conditions</code> and <code>observedGeneration</code>.</li>
<li>Use <b>finalizers</b> to clean up external resources before deletion, and remove them reliably or objects hang in Terminating.</li>
<li>Set <b>owner references</b> for garbage collection of child objects.</li>
<li>Requeue with backoff on errors, use leader election for HA, and keep RBAC to the minimum.</li>
<li>Handle CRD versioning: storage version, conversion webhooks.</li>
</ul>
<h4>When to build vs buy</h4>
<ul>
<li>Build when the domain is stateful or complex and Helm hooks aren't enough: day-2 operations like backup, failover and resharding.</li>
<li>Don't build when a Helm chart, Crossplane composition or existing operator works. Every operator is code you own, on call, forever.</li>
</ul>`,
    diagram: { title: 'Reconcile loop', flow: ['Watch CR + children', 'Work queue', 'Reconcile()', 'Diff desired/actual', 'Apply changes', 'Update status'] },
    tips: ['Use the words idempotent, level-triggered, finalizers, status conditions', 'Show judgement on build vs buy'],
    followups: ['A namespace is stuck Terminating. How do finalizers relate?'],
    tags: ['operators', 'crd', 'controllers']
  },
  {
    id: 'kubernetes-027',
    cat: 'kubernetes',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Design multi-tenancy for 30 teams on shared Kubernetes. Namespace-per-team vs cluster-per-team?',
    a: `<table><tr><th></th><th>Soft (namespaces)</th><th>Virtual clusters (vcluster)</th><th>Cluster per tenant</th></tr>
<tr><td>Isolation</td><td>Logical. Shared kernel, shared control plane.</td><td>Separate API server, shared nodes</td><td>Strong</td></tr>
<tr><td>Cost / ops</td><td>Lowest</td><td>Medium</td><td>Highest (N upgrades)</td></tr>
<tr><td>Fits</td><td>Trusted internal teams</td><td>Teams that need CRDs or cluster-admin</td><td>Untrusted tenants, regulated or PCI workloads</td></tr></table>
<h4>Namespace-as-a-service guardrails</h4>
<ul>
<li><b>Identity</b>: IdP groups bound to <code>edit</code> in their own namespaces only.</li>
<li><b>Quotas</b>: <code>ResourceQuota</code> for CPU, memory, PVCs and LoadBalancers, plus a <code>LimitRange</code> for default requests.</li>
<li><b>Network</b>: a default-deny NetworkPolicy per namespace.</li>
<li><b>Pod Security Admission</b>: <code>restricted</code> level.</li>
<li><b>Policy engine</b>: Kyverno/Gatekeeper enforcing an allowed registry list, required labels (cost center), and no hostPath or hostNetwork.</li>
<li><b>Fairness</b>: PriorityClasses, and API Priority and Fairness so one team's controller can't starve the API server.</li>
<li><b>Node isolation</b> (optional): dedicated tainted node pools for sensitive tenants. Add gVisor or Kata (RuntimeClass) for untrusted code.</li>
<li><b>Cost</b>: Kubecost/OpenCost showback by namespace label.</li>
<li><b>Self-service</b>: namespaces provisioned through a template (Capsule, HNC, or an IDP like Backstage plus GitOps).</li>
</ul>
<p>The common enterprise answer is a hybrid: shared clusters per environment and region for most teams, with dedicated clusters for regulated or noisy workloads.</p>`,
    tips: ['Lay out a spectrum and justify the choice by trust level', 'List concrete guardrails: quota, netpol, PSA, policy, APF'],
    followups: ['How do you stop one tenant\'s CRDs from conflicting with another\'s?'],
    tags: ['multi-tenancy', 'platform', 'security']
  },
  {
    id: 'kubernetes-028',
    cat: 'kubernetes',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Your service has intermittent 502/503s behind the ingress, but only during rolling deploys. What is happening, and how do you fix it?',
    a: `<p>Classic cause: <b>pod termination races with endpoint removal</b>. When a pod is deleted, two things happen <i>in parallel</i>:</p>
<ol>
<li>The kubelet sends SIGTERM, and the app exits immediately.</li>
<li>The EndpointSlice controller removes the IP, kube-proxy, ingress controllers and cloud LBs update their target lists, and that takes time to propagate: seconds for nginx, and <b>10-30s+</b> for AWS ALB target deregistration.</li>
</ol>
<p>Traffic is still routed to a pod that has already closed its socket, and you get 502s.</p>
<h4>Fixes (combine them)</h4>
<pre>spec:
  terminationGracePeriodSeconds: 60
  containers:
  - name: app
    lifecycle:
      preStop:
        sleep: { seconds: 15 }   # 1.30+; or exec: ["sleep","15"]
    readinessProbe: {...}</pre>
<ul>
<li><b>preStop sleep</b> keeps serving while the endpoint removal propagates. Then the app gets SIGTERM and drains in-flight requests gracefully (stop accept, finish, exit).</li>
<li>Grace period must be greater than preStop plus the drain time.</li>
<li><b>AWS ALB</b>: set <code>deregistration_delay</code> lower than the preStop sleep plus drain. Use IP target mode with the <b>pod readiness gate</b> (<code>elbv2.k8s.aws/pod-readiness-gate-inject: enabled</code>) so a new pod only counts as Ready once the ALB sees it healthy. Otherwise the rollout outpaces target registration and every target can end up "initial" or "draining".</li>
<li><b>Upstream keep-alive mismatch</b>: if the app's idle timeout is shorter than the LB's (ALB 60s, nginx upstream keepalive), the LB reuses a connection the app just closed. Set the app's keep-alive above the LB's idle timeout.</li>
<li><code>maxUnavailable: 0</code> and <code>minReadySeconds</code> so capacity never dips.</li>
<li>Check for readiness probes that pass before the app has warmed up (JIT, caches, connection pools).</li>
</ul>
<pre>kubectl get events -w &amp; kubectl rollout restart deploy/api
# correlate ingress logs: upstream "connection refused" / "prematurely closed"</pre>`,
    diagram: { title: 'Termination race', flow: ['Pod deleted', ['SIGTERM to app', 'Endpoint removed'], 'LB/kube-proxy lag', 'preStop sleep 15s', 'Drain + exit'] },
    tips: ['Explain the parallel SIGTERM vs endpoint-removal race', 'Mention ALB readiness gates and deregistration delay', 'Mention keep-alive idle timeout mismatch'],
    followups: ['How would you verify zero-downtime deploys in CI?'],
    tags: ['troubleshooting', 'ingress', 'rollout', 'graceful-shutdown']
  },
  {
    id: 'kubernetes-029',
    cat: 'kubernetes',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'Applications report sporadic 5-second DNS delays and timeouts in the cluster. How do you diagnose and fix it?',
    a: `<h4>Known culprits</h4>
<ul>
<li><b>ndots:5</b>: the default pod <code>resolv.conf</code> makes a lookup of <code>api.stripe.com</code> try 4-5 search domains first (<code>.ns.svc.cluster.local</code>, <code>.svc...</code>, <code>.cluster.local</code>, the VPC domain), each with A and AAAA queries. That is roughly 10 queries per external lookup, and it amplifies load on CoreDNS.</li>
<li><b>conntrack race on UDP</b>: parallel A/AAAA queries from the same socket hit a SNAT/DNAT insertion race in the kernel. One packet is dropped and the client waits for the <b>5s timeout</b>. That is the tell-tale exact 5s.</li>
<li><b>CoreDNS under-scaled or throttled</b>: 2 replicas for 500 nodes, CPU limits, or upstream VPC resolver limits (AWS: 1024 packets/s per ENI).</li>
</ul>
<h4>Diagnose</h4>
<pre>kubectl run dnstest --rm -it --image=nicolaka/netshoot -- bash
  time dig api.stripe.com ; cat /etc/resolv.conf
kubectl -n kube-system top pod -l k8s-app=kube-dns
# CoreDNS metrics: coredns_dns_request_duration_seconds, coredns_forward_requests_total, SERVFAIL rate
conntrack -S | grep insert_failed    # on node</pre>
<h4>Fixes</h4>
<ul>
<li><b>NodeLocal DNSCache</b> (a DaemonSet on a link-local IP). It avoids conntrack (TCP to upstream), caches per node, and cuts latency. This is the biggest win.</li>
<li>Lower ndots for apps with heavy external lookups: <code>dnsConfig: {options: [{name: ndots, value: "2"}]}</code>, or use FQDNs with a trailing dot.</li>
<li>Scale CoreDNS with cluster-proportional-autoscaler, remove its CPU limits, and add anti-affinity across zones.</li>
<li>glibc option <code>single-request-reopen</code>. Alpine/musl ignores it, which is another musl gotcha.</li>
<li>Tune CoreDNS caching (<code>cache 30</code>, prefetch) and the <code>autopath</code> plugin.</li>
</ul>`,
    diagram: { title: 'DNS path w/ NodeLocal', flow: ['Pod resolver', 'NodeLocal DNSCache', 'CoreDNS (cluster)', 'VPC resolver', 'Upstream DNS'] },
    tips: ['Recognize that an exact 5s points to conntrack race / UDP drop', 'Explain ndots:5 amplification', 'Recommend NodeLocal DNSCache'],
    tags: ['troubleshooting', 'dns', 'coredns']
  },
  {
    id: 'kubernetes-030',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'A new Service returns "connection refused" or times out, but the pods are Running. How do you debug it?',
    a: `<p>Work through the path layer by layer:</p>
<ol>
<li><b>Endpoints exist?</b><pre>kubectl get endpointslices -l kubernetes.io/service-name=api -o wide</pre>
Empty usually means the <b>selector doesn't match the pod labels</b> (typo, or <code>version</code> label mismatch), or the pods are not <b>Ready</b>.<pre>kubectl get svc api -o jsonpath='{.spec.selector}'; kubectl get pods --show-labels</pre></li>
<li><b>Port mapping</b>: the Service <code>port</code> goes to <code>targetPort</code>, which must equal the port the container actually listens on. <code>containerPort</code> is informational only. A named targetPort must match the container's port name.</li>
<li><b>App binds to 127.0.0.1</b> instead of 0.0.0.0. It works with exec into the pod but refuses from outside.<pre>kubectl exec POD -- ss -lntp</pre></li>
<li><b>Bypass the Service</b>: curl the pod IP directly from a debug pod. If that works, suspect the Service, kube-proxy or DNS. If it fails, the problem is the app or a NetworkPolicy.<pre>kubectl run t --rm -it --image=nicolaka/netshoot -- curl -sv http://POD_IP:8080/health
kubectl run t --rm -it --image=nicolaka/netshoot -- curl -sv http://api.ns.svc.cluster.local</pre></li>
<li><b>NetworkPolicy</b> default-deny in the namespace, or missing an allow from the caller's namespace.</li>
<li><b>Mesh</b>: mTLS STRICT with a non-mesh caller, or a protocol detection issue (port name <code>http-</code>/<code>grpc-</code>, <code>appProtocol</code>).</li>
<li><b>kube-proxy / CNI</b> unhealthy on the node: <code>kubectl -n kube-system logs ds/kube-proxy</code>, <code>iptables-save | grep api</code>.</li>
</ol>`,
    diagram: { title: 'Service debug path', flow: ['DNS resolves?', 'Endpoints populated?', 'targetPort correct?', 'Pod IP curl', 'NetPol / mesh', 'kube-proxy'] },
    tips: ['Check EndpointSlices first; empty means a selector or readiness issue', 'Split the problem by curling the pod IP directly'],
    tags: ['troubleshooting', 'services', 'networking']
  },
  {
    id: 'kubernetes-031',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'aws',
    scenario: false,
    q: 'How do pods on EKS get AWS permissions securely? Compare IRSA and EKS Pod Identity.',
    a: `<p>Anti-pattern: a node instance role with broad permissions, which every pod inherits through IMDS. Block IMDS from pods by setting the hop limit to 1 with IMDSv2, and give each workload its own role.</p>
<table><tr><th></th><th>IRSA</th><th>EKS Pod Identity</th></tr>
<tr><td>Mechanism</td><td>The cluster OIDC provider is registered in IAM. A projected SA token is exchanged through <code>sts:AssumeRoleWithWebIdentity</code>.</td><td>The Pod Identity Agent DaemonSet. An association maps role, namespace and SA through the EKS API.</td></tr>
<tr><td>Trust policy</td><td>Per cluster (OIDC issuer URL in each role trust). Painful across many clusters.</td><td>A generic <code>pods.eks.amazonaws.com</code> principal, reusable across clusters</td></tr>
<tr><td>Session tags</td><td>No</td><td>Yes (ABAC by cluster, namespace, SA)</td></tr>
<tr><td>Works outside EKS</td><td>Yes (any OIDC cluster)</td><td>EKS only</td></tr></table>
<pre>apiVersion: v1
kind: ServiceAccount
metadata:
  name: orders
  annotations:
    eks.amazonaws.com/role-arn: arn:aws:iam::123456789012:role/orders-s3   # IRSA
---
aws eks create-pod-identity-association --cluster-name prod \
  --namespace shop --service-account orders --role-arn arn:aws:iam::123456789012:role/orders-s3</pre>
<p>The equivalents are <b>GKE Workload Identity Federation</b> (KSA mapped to a GSA or a direct principal) and <b>Azure Workload Identity</b> (federated credentials on an Entra app or managed identity).</p>`,
    tips: ['Mention blocking IMDS for pods', 'Know why Pod Identity scales better across clusters'],
    tags: ['eks', 'iam', 'security', 'irsa']
  },
  {
    id: 'kubernetes-032',
    cat: 'kubernetes',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'A namespace has been stuck in "Terminating" for hours and teams cannot recreate it. What do you do?',
    a: `<p>Namespace deletion waits until every object inside is gone <i>and</i> the namespace's own finalizers are cleared. It hangs because something can't finish.</p>
<ol>
<li><b>Read the status conditions</b>. They tell you exactly what is stuck:<pre>kubectl get ns team-x -o jsonpath='{.status.conditions}' | jq</pre>
Look for <code>NamespaceDeletionDiscoveryFailure</code>, <code>NamespaceContentRemaining</code> and <code>NamespaceFinalizersRemaining</code>.</li>
<li><b>Discovery failure</b>: an <b>unavailable aggregated APIService</b> (for example metrics-server down, or a removed custom API) blocks namespace cleanup across the whole cluster.<pre>kubectl get apiservice | grep False</pre>
Fix the service or delete the stale APIService.</li>
<li><b>Remaining content with finalizers</b>: list everything left in the namespace:<pre>kubectl api-resources --verbs=list --namespaced -o name \
  | xargs -n1 kubectl get -n team-x --ignore-not-found --show-kind</pre>
Typical culprits: PVCs with <code>kubernetes.io/pvc-protection</code> still in use, custom resources whose <b>operator was uninstalled first</b> (so nobody removes their finalizer), and LoadBalancer services waiting on cloud cleanup.</li>
<li><b>Fix the root cause</b>: reinstall the controller briefly so it can clean up external resources properly. Only as a last resort, remove the finalizer by hand, knowing it may <b>orphan cloud resources</b> (LBs, DNS records, buckets):<pre>kubectl patch crd-kind/name -n team-x --type=merge -p '{"metadata":{"finalizers":null}}'</pre></li>
</ol>
<p>Prevention: uninstall in order (custom resources first, then the operator) and manage it through GitOps sync waves.</p>`,
    tips: ['Read the namespace status conditions first', 'Mention unavailable APIServices blocking deletion', 'Warn that force-removing finalizers can orphan cloud resources'],
    tags: ['troubleshooting', 'finalizers', 'namespaces']
  },
  {
    id: 'helm-001',
    cat: 'helm',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What is a Helm chart, how is it structured, and what is a release?',
    a: `<p>Helm is a package manager and templating engine for Kubernetes. A <b>chart</b> is a versioned package of templated manifests. A <b>release</b> is one installed instance of a chart in a namespace; you can install the same chart several times under different release names.</p>
<pre>mychart/
  Chart.yaml          # name, version (chart), appVersion, dependencies
  values.yaml         # defaults
  values.schema.json  # optional JSON schema validation of values
  templates/
    deployment.yaml
    _helpers.tpl      # named templates (labels, fullname)
    NOTES.txt
  charts/             # vendored subcharts</pre>
<ul>
<li>Helm 3 has no Tiller. Release state is stored as <b>Secrets</b> in the release namespace (<code>sh.helm.release.v1.NAME.vN</code>), one per revision. That history is what powers rollback.</li>
<li>Templates are Go templates plus Sprig functions: <code>{{ .Values.image.tag | default .Chart.AppVersion }}</code>, <code>{{ include "app.labels" . | nindent 4 }}</code>, <code>toYaml</code>, <code>required</code>.</li>
<li>Distribute charts as OCI artifacts in the same registry as images: <code>helm push mychart-1.2.0.tgz oci://registry/charts</code>.</li>
</ul>
<pre>helm template app ./mychart -f values-prod.yaml | kubeconform -strict
helm upgrade --install app ./mychart -n shop -f values-prod.yaml --atomic --timeout 10m
helm list -n shop; helm history app -n shop</pre>`,
    tips: ['Mention release state stored as Secrets in Helm 3', 'Mention OCI registries for charts'],
    tags: ['helm', 'charts']
  },
  {
    id: 'helm-002',
    cat: 'helm',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How does Helm values precedence work, and how do you manage values across many environments without drift?',
    a: `<p>Precedence, from lowest to highest:</p>
<ol>
<li>The chart's <code>values.yaml</code>.</li>
<li>The parent chart's values for a subchart (<code>subchart:</code> key) and <code>global:</code>.</li>
<li><code>-f</code> files, in order. Later files win.</li>
<li><code>--set</code>, <code>--set-string</code>, <code>--set-file</code>.</li>
</ol>
<p>Maps are deep-merged. <b>Lists are replaced entirely</b>, which is a classic surprise with env vars or tolerations.</p>
<h4>Environment strategy</h4>
<pre>values.yaml            # sane defaults, no env specifics
values-dev.yaml        # small replicas, debug logging
values-prod.yaml       # HPA, PDB, anti-affinity, resources
helm upgrade --install api ./chart -f values.yaml -f values-prod.yaml -f values-prod-eu.yaml</pre>
<ul>
<li>Avoid <code>--set</code> in pipelines except for the image tag. Everything else lives in Git so it is reviewable and diffable.</li>
<li>Add <code>values.schema.json</code> so typos (for example <code>replicaCont</code>) fail fast instead of being silently ignored. Use <code>required</code> for mandatory values.</li>
<li>Use <code>helm diff upgrade</code> (plugin) in PR pipelines to show the rendered change.</li>
<li>At scale, use Argo CD ApplicationSets or helmfile to stamp out per-cluster and per-env values from a matrix, instead of copy-paste.</li>
<li>Upgrade gotcha: <code>--reuse-values</code> keeps old values and ignores new chart defaults, while <code>--reset-values</code> drops them. Prefer passing the full values set explicitly every time.</li>
</ul>`,
    diagram: { title: 'Values precedence', flow: ['chart values.yaml', 'parent / global', '-f base', '-f env override', '--set (highest)'] },
    tips: ['Mention that lists replace rather than merge', 'Mention schema validation and helm diff in CI'],
    followups: ['What is the risk of --reuse-values?'],
    tags: ['helm', 'values', 'environments']
  },
  {
    id: 'helm-003',
    cat: 'helm',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'What are Helm hooks? Give real use cases and the pitfalls.',
    a: `<p>Hooks are resources annotated to run at lifecycle points: <code>pre-install</code>, <code>post-install</code>, <code>pre-upgrade</code>, <code>post-upgrade</code>, <code>pre-delete</code>, <code>pre-rollback</code>, and <code>test</code>.</p>
<pre>apiVersion: batch/v1
kind: Job
metadata:
  name: {{ include "app.fullname" . }}-migrate
  annotations:
    "helm.sh/hook": pre-upgrade,pre-install
    "helm.sh/hook-weight": "-5"
    "helm.sh/hook-delete-policy": before-hook-creation,hook-succeeded
spec:
  backoffLimit: 1
  template:
    spec:
      restartPolicy: Never
      containers:
      - name: migrate
        image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
        args: ["migrate","up"]</pre>
<h4>Use cases</h4>
<ul>
<li>DB schema migrations before the new pods roll out.</li>
<li>Smoke tests with <code>helm test</code>.</li>
<li>Pre-delete backups and cache warm-up.</li>
</ul>
<h4>Pitfalls</h4>
<ul>
<li>Hook resources are <b>not managed as part of the release</b>. Without a delete policy they linger, and the next run fails with "already exists".</li>
<li>A failed pre-upgrade hook fails the upgrade, but <b>migrations are not rolled back</b>. Write backward-compatible, expand/contract migrations so the old code still works against the new schema.</li>
<li><b>Argo CD</b> maps Helm hooks to its own sync hooks, and some (for example <code>pre-rollback</code>) are unsupported. Prefer Argo <code>PreSync</code> hooks and sync waves in GitOps setups.</li>
<li>A long migration can exceed <code>--timeout</code>, so set it deliberately.</li>
</ul>`,
    diagram: { title: 'Upgrade with hooks', flow: ['helm upgrade', 'pre-upgrade Job', 'Apply manifests', 'Wait ready', 'post-upgrade / test'] },
    tips: ['Mention expand/contract migrations because hooks do not roll back data', 'Mention hook-delete-policy'],
    tags: ['helm', 'hooks', 'migrations']
  },
  {
    id: 'helm-004',
    cat: 'helm',
    level: 'senior',
    cloud: 'all',
    scenario: true,
    q: 'A helm upgrade failed halfway in production and now every retry says "another operation (install/upgrade/rollback) is in progress". How do you recover?',
    a: `<p>The release is stuck in <code>pending-upgrade</code> (or <code>pending-install</code>/<code>pending-rollback</code>). That usually happens because the CI job was killed or timed out while Helm held the lock (the release Secret status).</p>
<ol>
<li><b>Assess impact first</b>: what is actually running?<pre>helm history api -n shop       # see STATUS of last revisions
kubectl rollout status deploy/api -n shop
kubectl get pods -n shop -l app.kubernetes.io/instance=api</pre></li>
<li><b>Roll back to the last deployed revision</b>. This clears the pending state in modern Helm versions:<pre>helm rollback api 41 -n shop --wait --timeout 10m</pre></li>
<li>If rollback also refuses, mark the stuck revision failed. Either patch the release secret's <code>status</code> label, or delete that revision's secret <code>sh.helm.release.v1.api.v42</code>, and only after confirming that revision 41 is what's live:<pre>kubectl get secret -n shop -l owner=helm,name=api --show-labels
kubectl delete secret sh.helm.release.v1.api.v42 -n shop</pre></li>
<li>Then fix the root cause: failing readiness, a hook Job error, an immutable field change (for example a Deployment selector or a StatefulSet volumeClaimTemplates, which needs delete/recreate), or a too-short timeout.</li>
</ol>
<h4>Prevention</h4>
<ul>
<li>Use <code>--atomic</code> (rolls back automatically on failure; called <code>--rollback-on-failure</code> in Helm 4) with <code>--timeout</code>, plus <code>--history-max 10</code>.</li>
<li>Don't kill CI jobs mid-upgrade; set the CI timeout above the Helm timeout.</li>
<li>Or move to GitOps (Argo CD), which runs <code>helm template</code> and applies, so there are no Helm release locks at all.</li>
</ul>`,
    tips: ['Assess what is live before touching release state', 'Mention --atomic, and CI timeout > helm timeout', 'Mention immutable field errors'],
    followups: ['Why can\'t helm rollback undo a database migration?'],
    tags: ['helm', 'rollback', 'troubleshooting']
  },
  {
    id: 'helm-005',
    cat: 'helm',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'Helm vs Kustomize. When would you choose each, and can you combine them?',
    a: `<table><tr><th></th><th>Helm</th><th>Kustomize</th></tr>
<tr><td>Approach</td><td>Templating (Go templates) plus packaging and release management</td><td>Template-free overlays and patches on plain YAML (built into <code>kubectl -k</code>)</td></tr>
<tr><td>Strengths</td><td>Distributing reusable apps to many consumers, dependencies, versioning, hooks, rollback history</td><td>Readable, valid YAML everywhere. Great for per-environment deltas of your own apps.</td></tr>
<tr><td>Weaknesses</td><td>Template soup (<code>nindent</code> hell), hard to review, values become an untyped API</td><td>No packaging, versioning or lifecycle hooks. Complex logic is awkward.</td></tr></table>
<pre># kustomize overlay
overlays/prod/kustomization.yaml
resources: [../../base]
images: [{ name: api, newTag: "1.4.2" }]
patches:
- target: { kind: Deployment, name: api }
  patch: |-
    - op: replace
      path: /spec/replicas
      value: 6</pre>
<h4>Common enterprise pattern</h4>
<ul>
<li>Use <b>Helm for third-party software</b> (ingress controllers, cert-manager, Prometheus).</li>
<li>Use <b>Kustomize, or a thin internal Helm chart, for in-house apps</b>.</li>
<li>Combine them by post-rendering a vendor chart with Kustomize to patch something its values don't expose: Kustomize <code>helmCharts:</code>, <code>helm --post-renderer</code>, or Argo CD's native support for both.</li>
</ul>
<p>The key is to pick one standard per category so 200 services don't invent 200 conventions.</p>`,
    tips: ['Give a nuanced, use-case-driven answer rather than picking a side', 'Mention post-rendering to patch vendor charts'],
    tags: ['helm', 'kustomize', 'gitops']
  },
  {
    id: 'helm-006',
    cat: 'helm',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'You maintain a platform with 200 microservices. How do you design Helm charts and delivery so teams move fast without copy-pasted YAML?',
    a: `<h4>Golden-path chart design</h4>
<ul>
<li>One <b>library chart</b> (<code>type: library</code>) holds named templates for Deployment, Service, HPA, PDB, ServiceMonitor, NetworkPolicy and ExternalSecret. Alternatively, one versioned <b>umbrella "app" chart</b> that every service consumes as a dependency.</li>
<li>Bake in secure and reliable defaults: securityContext restricted, probes required, a PDB when replicas &gt; 1, topology spread, resource requests mandatory (enforced via <code>values.schema.json</code>), and standard labels (<code>app.kubernetes.io/*</code>, team, cost-center).</li>
<li>Services keep only a short <code>values.yaml</code> (image, port, resources, env). Platform improvements roll out by bumping the chart version, with Renovate opening PRs to every repo.</li>
<li>Version the chart with semver and a changelog. Breaking changes mean a major bump plus a migration note.</li>
</ul>
<h4>Delivery</h4>
<ul>
<li>Charts are published to an OCI registry. CI runs <code>helm lint</code>, <code>ct</code> (chart-testing), kubeconform, and policy checks (conftest/Kyverno CLI) on the rendered output.</li>
<li>GitOps: Argo CD <b>ApplicationSets</b> generate Applications per service, env and cluster from a git or cluster generator. CI only commits the image tag to the env repo (or Argo CD Image Updater does).</li>
<li>Progressive delivery with Argo Rollouts for critical services.</li>
<li>Config checksum annotation so ConfigMap changes roll pods: <code>checksum/config: {{ include (print $.Template.BasePath "/configmap.yaml") . | sha256sum }}</code>.</li>
</ul>
<p>Measure success with DORA metrics and how long it takes to onboard a new service (target: under 1 hour).</p>`,
    diagram: { title: 'Platform chart delivery', flow: ['Library chart (OCI)', 'Service values.yaml', 'CI: lint/test/policy', 'Env repo (tag bump)', 'Argo CD AppSet', 'Clusters'] },
    tips: ['Mention library charts and schema-enforced defaults', 'Tie it to GitOps ApplicationSets and Renovate'],
    tags: ['helm', 'platform', 'gitops']
  },
  {
    id: 'servicemesh-001',
    cat: 'servicemesh',
    level: 'mid',
    cloud: 'all',
    scenario: false,
    q: 'What is a service mesh, what problems does it solve, and when should you NOT adopt one?',
    a: `<p>A mesh moves cross-cutting network concerns out of application code and into infrastructure proxies (Envoy for Istio, linkerd2-proxy in Rust for Linkerd) controlled by a <b>control plane</b> (istiod, the Linkerd destination/identity services).</p>
<h4>What you get</h4>
<ul>
<li><b>Security</b>: automatic mTLS, workload identity (SPIFFE IDs), and L7 authorization policies.</li>
<li><b>Traffic management</b>: canary and weighted routing, retries, timeouts, circuit breaking, fault injection, mirroring.</li>
<li><b>Observability</b>: golden metrics (RPS, errors, latency) per service pair and distributed tracing headers, all with no code changes.</li>
</ul>
<h4>When not to</h4>
<ul>
<li>A handful of services, or a monolith.</li>
<li>The team lacks the capacity to operate it: upgrades, Envoy debugging, CRD sprawl.</li>
<li>Sidecar resource cost matters: about 0.1-0.5 vCPU and 50-100 MB per pod, multiplied by thousands of pods. Each hop also adds roughly 1-3 ms p99 latency.</li>
<li>Your needs are only mTLS, or only network policy. Cilium, cloud-native options or library-based approaches may be enough.</li>
</ul>
<p>Adopt incrementally: start with observability and permissive mTLS, then move to strict mTLS, then traffic policies.</p>`,
    diagram: { title: 'Mesh request path', flow: ['Service A', 'Proxy (client)', 'mTLS', 'Proxy (server)', 'Service B'] },
    tips: ['Quantify sidecar overhead', 'Show judgement on when NOT to use a mesh'],
    tags: ['servicemesh', 'istio', 'linkerd']
  },
  {
    id: 'servicemesh-002',
    cat: 'servicemesh',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Compare sidecar mode with Istio ambient mode. What are the architectural and operational trade-offs?',
    a: `<table><tr><th></th><th>Sidecar</th><th>Ambient</th></tr>
<tr><td>Data plane</td><td>An Envoy injected into every pod (L4 and L7)</td><td><b>ztunnel</b> per node (Rust, L4: mTLS, telemetry, L4 authz) plus optional <b>waypoint proxies</b> (Envoy) per namespace or service for L7</td></tr>
<tr><td>Resource cost</td><td>N proxies, one per pod</td><td>One ztunnel per node plus a few waypoints. Often 70%+ less memory and CPU.</td></tr>
<tr><td>Onboarding</td><td>Label, inject, and <b>restart every pod</b></td><td>Label the namespace. No restart.</td></tr>
<tr><td>Upgrades</td><td>Roll every workload to pick up the new proxy</td><td>Upgrade the ztunnel DaemonSet and waypoints independently of apps</td></tr>
<tr><td>Startup/Jobs</td><td>Race conditions (app starts before the proxy), Jobs never complete. Native sidecars (1.28+) fix this.</td><td>No race, Jobs just work</td></tr>
<tr><td>Isolation</td><td>Per-pod blast radius</td><td>ztunnel is a shared node component, so a bug affects every pod on the node</td></tr>
<tr><td>Maturity</td><td>Battle-tested</td><td>GA since Istio 1.24. Some features still catching up (multi-cluster, VMs).</td></tr></table>
<p>The HBONE protocol (HTTP/2 CONNECT over mTLS on port 15008) tunnels traffic between ztunnels and waypoints.</p>
<p>You only pay for L7 processing where you need it. Many services only need mTLS plus L4 policy, and they never pay the Envoy cost.</p>`,
    diagram: { title: 'Ambient data path', flow: ['Pod A', 'ztunnel (node A)', 'HBONE mTLS', ['Waypoint (L7, opt.)'], 'ztunnel (node B)', 'Pod B'] },
    tips: ['Explain the split between L4 ztunnel and L7 waypoints', 'Mention sidecar pains: restarts, Jobs, startup ordering'],
    followups: ['How do native sidecars (restartPolicy: Always init containers) help?'],
    tags: ['servicemesh', 'istio', 'ambient']
  },
  {
    id: 'servicemesh-003',
    cat: 'servicemesh',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How does mesh mTLS work, and how do you roll out STRICT mode without breaking traffic?',
    a: `<h4>How it works</h4>
<ul>
<li>istiod acts as a CA. Each proxy gets a short-lived X.509 cert (24h by default, auto-rotated) via SDS. The cert identity is a <b>SPIFFE ID</b> derived from the ServiceAccount: <code>spiffe://cluster.local/ns/shop/sa/checkout</code>.</li>
<li>The client proxy originates TLS, and the server proxy terminates it and verifies the peer. That gives encryption plus <b>identity-based authorization</b>, independent of IPs.</li>
<li>For production, plug in an enterprise root or intermediate (cert-manager istio-csr, Vault, AWS Private CA) instead of the self-signed root.</li>
</ul>
<h4>Rollout plan</h4>
<ol>
<li>Start <code>PeerAuthentication</code> in <b>PERMISSIVE</b> mode (accepts both plaintext and mTLS).</li>
<li>Inject or enroll all workloads. Use telemetry to confirm that all traffic is mTLS: <code>istio_requests_total{connection_security_policy="mutual_tls"}</code> and the Kiali security badges.</li>
<li>Find the plaintext callers: non-mesh namespaces, kubelet probes (Istio rewrites them), external callers through the ingress gateway, and Prometheus scraping.</li>
<li>Switch to STRICT namespace by namespace, then mesh-wide:</li>
</ol>
<pre>apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata: { name: default, namespace: istio-system }
spec:
  mtls: { mode: STRICT }
---
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata: { name: payments-allow, namespace: payments }
spec:
  selector: { matchLabels: { app: payments } }
  rules:
  - from: [{ source: { principals: ["cluster.local/ns/shop/sa/checkout"] } }]
    to: [{ operation: { methods: ["POST"], paths: ["/charge"] } }]</pre>`,
    diagram: { title: 'mTLS rollout', flow: ['PERMISSIVE', 'Enroll workloads', 'Verify mTLS metrics', 'STRICT per ns', 'AuthZ policies'] },
    tips: ['Mention SPIFFE identity from the ServiceAccount', 'Go permissive, then verify with telemetry, then strict', 'Bring up AuthorizationPolicy for zero trust'],
    tags: ['servicemesh', 'mtls', 'security', 'zero-trust']
  },
  {
    id: 'servicemesh-004',
    cat: 'servicemesh',
    level: 'senior',
    cloud: 'all',
    scenario: false,
    q: 'How do you implement a canary release with traffic splitting in Istio, and how do you automate the promotion?',
    a: `<pre>apiVersion: networking.istio.io/v1
kind: DestinationRule
metadata: { name: reviews }
spec:
  host: reviews
  subsets:
  - { name: stable, labels: { version: v1 } }
  - { name: canary, labels: { version: v2 } }
---
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata: { name: reviews }
spec:
  hosts: [reviews]
  http:
  - match: [{ headers: { x-canary: { exact: "true" } } }]   # internal testers
    route: [{ destination: { host: reviews, subset: canary } }]
  - route:
    - { destination: { host: reviews, subset: stable }, weight: 95 }
    - { destination: { host: reviews, subset: canary }, weight: 5 }</pre>
<ul>
<li>The split is <b>per request at L7</b>, independent of replica counts. 5% traffic can go to 1 pod while stable has 20. With plain K8s you can only approximate it by replica ratio.</li>
<li>Gateway API equivalent: <code>backendRefs</code> weights in HTTPRoute.</li>
<li><b>Automate</b> with <b>Argo Rollouts</b> or <b>Flagger</b>. They step the weights (5, 25, 50, 100), run analysis against Prometheus (error rate under 1%, p99 under a threshold) at each step, and <b>auto-abort and roll back</b> on failure.</li>
<li>Gotchas:
<ul>
<li>Session stickiness: users can flip between versions, so use consistent hashing on a user header if needed.</li>
<li>DB schema compatibility between versions.</li>
<li>Low-traffic services need longer windows to get statistically meaningful samples.</li>
</ul></li>
</ul>`,
    diagram: { title: 'Automated canary', flow: ['Deploy v2', '5% traffic', 'Prometheus analysis', '25% / 50%', '100% promote', 'or auto-rollback'] },
    tips: ['Point out that the traffic split is decoupled from replica count', 'Mention Argo Rollouts/Flagger with metric analysis'],
    followups: ['How would you canary a Kafka consumer, where there is no request traffic?'],
    tags: ['servicemesh', 'canary', 'progressive-delivery']
  },
  {
    id: 'servicemesh-005',
    cat: 'servicemesh',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Explain retries, timeouts, circuit breaking and outlier detection in a mesh. How can retries make an outage worse?',
    a: `<pre>apiVersion: networking.istio.io/v1
kind: DestinationRule
spec:
  host: inventory
  trafficPolicy:
    connectionPool:
      tcp: { maxConnections: 200, connectTimeout: 2s }
      http: { http2MaxRequests: 1000, http1MaxPendingRequests: 100, maxRetries: 3 }
    outlierDetection:
      consecutive5xxErrors: 5
      interval: 10s
      baseEjectionTime: 30s
      maxEjectionPercent: 50
---
kind: VirtualService
spec:
  http:
  - route: [{ destination: { host: inventory } }]
    timeout: 3s
    retries: { attempts: 2, perTryTimeout: 1s, retryOn: "connect-failure,refused-stream,503" }</pre>
<ul>
<li><b>Circuit breaking</b> (connectionPool) caps concurrency to an upstream. Excess requests fail fast with a 503 and the <code>UO</code> flag instead of queueing and exhausting threads.</li>
<li><b>Outlier detection</b> ejects individual bad hosts (passive health checking). <code>maxEjectionPercent</code> stops it from ejecting the entire pool.</li>
<li><b>Timeouts</b> must shrink down the call chain (edge 10s, then 3s, then 1s). Otherwise upstream callers time out while downstream work keeps running.</li>
</ul>
<h4>Retry storms</h4>
<p>3 retries at each of 4 layers gives 4^4 = <b>256x amplification</b> against an already struggling service.</p>
<p>Mitigations:</p>
<ul>
<li>Retry only at one layer, usually the edge or the closest caller.</li>
<li>Retry only idempotent requests and specific errors.</li>
<li>Add backoff with jitter.</li>
<li>Use retry budgets (Linkerd has them natively: retries capped at a percentage of traffic).</li>
<li>Combine with circuit breakers so retries stop when the upstream is down.</li>
</ul>`,
    diagram: { title: 'Resilience layers', flow: ['Request', 'Timeout budget', 'Retry (budgeted)', 'Circuit breaker', 'Outlier ejection', 'Healthy host'] },
    tips: ['Quantify the retry amplification math', 'Talk about decreasing timeout budgets and idempotency'],
    tags: ['servicemesh', 'resilience', 'circuit-breaking']
  },
  {
    id: 'servicemesh-006',
    cat: 'servicemesh',
    level: 'expert',
    cloud: 'all',
    scenario: true,
    q: 'After enabling Istio sidecar injection, some services return 503s with "upstream connect error" and a few Jobs never complete. How do you troubleshoot?',
    a: `<h4>Read the Envoy response flags first</h4>
<pre>kubectl logs POD -c istio-proxy | grep ' 503 '
# UF = upstream connection failure, UH = no healthy upstream, NR = no route,
# UO = circuit breaker overflow, URX = retries exhausted, UC = upstream conn closed
istioctl proxy-status                         # are proxies SYNCED with istiod?
istioctl analyze -n shop                      # config errors
istioctl proxy-config endpoints POD | grep inventory
istioctl proxy-config cluster/route/listener POD</pre>
<h4>Common causes</h4>
<ul>
<li><b>mTLS mismatch</b>: STRICT on the server while the caller is outside the mesh, or a DestinationRule with <code>tls.mode: DISABLE</code> conflicting with it. Shows as <code>UF</code> plus TLS errors.</li>
<li><b>Protocol detection</b>: the Service port isn't named (<code>http-</code>, <code>grpc-</code>, <code>tcp-</code>) and has no <code>appProtocol</code>, so server-first protocols (MySQL, SMTP) break.</li>
<li><b>App binds to localhost</b> or the pod IP only. Older Istio versions forwarded inbound traffic to 127.0.0.1, which changed behaviour.</li>
<li><b>Startup race</b>: the app calls out before Envoy is ready. Set <code>holdApplicationUntilProxyStarts: true</code> or use native sidecars.</li>
<li><b>Keep-alive / idle timeout mismatch</b> gives <code>UC</code> resets. Tune the idle timeout in a DestinationRule.</li>
<li><b>Jobs never complete</b> because the sidecar keeps running after the main container exits. Fix with native sidecars (K8s 1.28+, Istio <code>ENABLE_NATIVE_SIDECARS</code>), calling <code>curl -X POST localhost:15020/quitquitquit</code> at the end of the job, or by excluding Jobs from injection or using ambient mode.</li>
<li>An egress block: <code>outboundTrafficPolicy: REGISTRY_ONLY</code> without a ServiceEntry for the external API (shows <code>BlackHoleCluster</code> / 502).</li>
</ul>`,
    tips: ['Lead with Envoy response flags (UF/UH/NR/UO)', 'Use istioctl proxy-status/analyze/proxy-config', 'Know the Job sidecar lifecycle problem and native sidecars'],
    tags: ['servicemesh', 'istio', 'troubleshooting']
  },
  {
    id: 'servicemesh-007',
    cat: 'servicemesh',
    level: 'expert',
    cloud: 'all',
    scenario: false,
    q: 'Istio vs Linkerd vs Cilium service mesh. How would you choose one for a large enterprise?',
    a: `<table><tr><th></th><th>Istio</th><th>Linkerd</th><th>Cilium mesh</th></tr>
<tr><td>Proxy</td><td>Envoy (sidecar) or ztunnel + waypoint (ambient)</td><td>linkerd2-proxy (Rust micro-proxy)</td><td>eBPF in the kernel for L4, a per-node Envoy for L7</td></tr>
<tr><td>Features</td><td>Broadest: rich traffic management, multi-cluster, VMs, egress gateways, Wasm extensions</td><td>Focused: mTLS, retries with budgets, golden metrics, multi-cluster</td><td>Network policy plus mesh in one, Hubble observability</td></tr>
<tr><td>Complexity</td><td>Highest (many CRDs, Envoy debugging)</td><td>Lowest. "Just works", low latency overhead.</td><td>Medium. Tied to Cilium as the CNI.</td></tr>
<tr><td>Licensing</td><td>Apache, CNCF graduated</td><td>Stable releases now come from Buoyant (enterprise license for production at scale), edge releases are open</td><td>Apache, CNCF graduated</td></tr></table>
<h4>Decision drivers</h4>
<ul>
<li><b>Requirements</b>: do you need advanced L7 routing, egress control or VM integration (Istio), or mainly mTLS and metrics with minimal ops (Linkerd, Cilium, or Istio ambient)?</li>
<li><b>Team skills and operational budget</b>: a mesh is a tier-0 dependency, and an outage breaks all traffic.</li>
<li><b>Managed options</b>: GKE Cloud Service Mesh (managed Istio), the AKS Istio add-on, and AWS (App Mesh is retired, so EKS users self-run Istio or Cilium, or use VPC Lattice).</li>
<li>Gateway API support for portability.</li>
<li>Do a PoC measuring p99 latency overhead, memory per pod and upgrade experience, and run a failure drill (control plane down: does the data plane keep serving with its last known config?).</li>
</ul>`,
    tips: ['Tie the choice to requirements and team capacity, not hype', 'Mention managed offerings and licensing changes'],
    followups: ['What happens to traffic if istiod goes down?'],
    tags: ['servicemesh', 'istio', 'linkerd', 'cilium']
  }
);
