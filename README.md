# DevOps Hub — Interview Command Center

An offline, zero-install web app for senior DevOps interview prep across **AWS, GCP and Azure**.

## Open it
Double-click **`app/index.html`**. Chrome or Edge recommended. No server, build step or internet needed.

Keys: `1` `2` `3` switch AWS / GCP / Azure · flashcards: `Space` flip, `←` `→` navigate, `K` mark known.

## What's inside
| Section | What you get |
|---|---|
| 🏗️ Live Architectures | 2-tier, 3-tier multi-AZ, microservices on K8s, serverless, real-time data pipeline, multi-region DR. Animated traffic, clickable components, failure simulation (AZ outage, DB failover, traffic spike, DDoS, region outage), plus build & deploy steps per cloud |
| 🧩 Services Explorer | 38 service concepts × 3 clouds, each with an animation, how it works, features, HA/security/cost, interview points, CLI and Terraform |
| 🚀 CI/CD Simulator | 12-stage pipeline with live logs, failure injection (CVE, canary rollback), pipeline-as-code for native / Jenkins / GitLab / GitHub Actions / Argo CD |
| 🔀 Deploy Strategies | Recreate, rolling, blue/green, canary (with auto-rollback), A/B, shadow, feature flags, animated with live requests |
| ☸️ Kubernetes | kubectl apply journey (step by step), Service/Ingress traffic, HPA + Cluster Autoscaler, cheat sheets |
| 📝 IaC | Terraform PR → plan → apply → state workflow, drift, per-cloud backends & code, Ansible |
| 📨 Messaging | Queue / pub-sub / stream labs with DLQ, backlog and rebalancing |
| 🏢 Big-4 Scenarios | 34 scenario questions reported in PwC / Deloitte / KPMG / EY interviews, firm tags, 🔥 frequently-asked labels, step-by-step answer, identify commands, fix, prevention, follow-ups, progress tracking |
| 🩺 Errors & Fixes | 45 frequent production errors (K8s, Terraform state lock & drift, Docker, Gateway, messaging, monitoring, CI/CD, security, DR) as symptom → why → identify → fix → prevent; also embedded in each topic page |
| 🐳 Docker | Image internals, multi-stage vs single-stage (side by side), best practices, networking/storage, bug → fix examples |
| 🚪 Ingress & Gateway API | ingress-nginx retirement (Mar 2026), Ingress vs Gateway API, controller options per cloud, migration runbook |
| 📬 Message Brokers | SQS, SNS, EventBridge, Kafka/MSK, Kinesis, RabbitMQ, IBM MQ, ActiveMQ, Service Bus, Event Hubs, Event Grid, Pub/Sub, Pulsar, NATS - comparison + CLI |
| 📈 Monitoring | Prometheus, Grafana (dashboards as code), Loki, Tempo, OpenTelemetry, PromQL, alert rules & routing |
| 🛡️ Security | Defence-in-depth controls per cloud, secure pipeline stages, misconfiguration → fix examples |
| 🌪️ Disaster Recovery | RTO/RPO, 4 DR strategies, Terraform/CLI implementations (AWS Backup vault lock, Route 53 failover, SQL failover groups, Velero), runbook & testing |
| 🔤 Glossary | 220+ abbreviations; hover any dotted-underlined short form anywhere in the app for its long form and purpose |
| 📚 Question Bank | 266 senior-level questions with animated diagrams, tips and follow-ups, filters, progress tracking |
| 🎤 Mock Interview | Timed rounds weighted toward senior and scenario questions, self-rating, weak-area report, history |
| 📋 Cheat Sheet / 🎯 Playbook | Service equivalence table; answer frameworks, STAR stories, readiness checklist |

Progress is saved in your browser's localStorage.

## Extending
All content is plain data in `app/js/data/`:
- `qb-*.js`: add questions (`{id, cat, level, cloud, scenario, q, a, diagram:{flow:[...]}, tips, followups}`)
- `services.js`: service catalog
- `architectures.js` / `labs.js`: scenes (nodes, groups, edges, flows, steps, actions)
- `pipeline.js`: pipeline stages, tool configs, strategy timelines
- `scenarios.js`: Big-4 scenarios (`{id, topic, firms, freq, level, q, ctx, steps, identify, fix, prevent, followups}`)
- `errors.js`: errors per topic (`{id, t, freq, err, cause, identify, fix, note, prevent}`)
- `topics.js`: deep-dive pages (tabs of HTML); `glossary.js`: `'ABBR': [long form, description]` - new terms get tooltips automatically
- Page renderers for these live in `app/js/learn.js`

The animation engine is in `app/js/engine.js`.
