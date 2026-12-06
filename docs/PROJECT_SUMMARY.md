# AzureShop — Project & Labs Summary

Consolidated technical overview of the **Azure Cloud & AI Architect Immersion (High Expert)**, covering the **AzureShop** architecture, all 13 hands-on labs executed end-to-end, and the real-world code and infrastructure fixes applied during execution.

---

## 1. Project Overview

**AzureShop** is a **Node.js 22** e-commerce application (Express 5, Helmet, SQLite / Azure SQL via `mssql`, and `@azure/identity`) used to implement a progressive cloud architecture evolution on Microsoft Azure:

1. **IaaS Baseline (Linux VM):** running the app on an Ubuntu 22.04 VM in an isolated subnet with a deny-by-default NSG, SSH restricted to the operator's `/32` IP, and local SQLite.
2. **PaaS Modernization with Private Data:** migrating to **Azure App Service (Linux)** and **Azure SQL Database** over a fully private network path (**Private Endpoint + Private DNS Zone + VNet Integration** / Global VNet Peering).
3. **Containers, Two-Phase IaC, and Passwordless AI:** provisioning the container layer with modular **Terraform** reading Day 1 resources via `data` sources, building images via **ACR** (or in-cluster **Kaniko**), deploying hardened workloads to **AKS**, establishing bidirectional VNet peering to the private database, and integrating **Azure AI Foundry / Azure OpenAI** via **Entra ID (Workload Identity)** without API keys.

### Core Architectural Pillars

- **Application (`src/`):** REST API with product catalog, cart, transactional checkout (inventory locking via `UPDLOCK`), order history, live database health check (`/api/health`), `trust proxy` support for PaaS/LoadBalancer reverse proxies, **graceful shutdown** (`SIGTERM`/`SIGINT` draining connections and closing the DB pool), and AI product recommendations (`POST /api/ai/recommendations`).
- **Private Networking & Zero Trust:**
  - Three non-overlapping subnets (`snet-aplicacao`, `snet-dados`, `snet-appservice-integration` delegated to `Microsoft.Web/serverFarms`).
  - Deny-by-default NSG; SSH limited to `/32`; SQL traffic restricted to TCP `1433` strictly from authorized origins (App Service integration subnet and actual AKS VNet CIDRs).
  - Private name resolution through `Private DNS Zone` (`privatelink.database.windows.net`) linked to the VNets, keeping the standard SQL FQDN in app config and disabling the *"Allow Azure services"* SQL firewall exception.
- **Passwordless Authentication (Managed Identity / Entra ID):**
  - ACR with `admin_enabled = false` and image pulls authorized via RBAC (`AcrPull`) on the AKS kubelet identity.
  - AKS with OIDC Issuer, Workload Identity, and Key Vault Secrets Provider (CSI Driver with secret rotation) enabled.
  - Azure OpenAI authenticated via `DefaultAzureCredential` + User-Assigned Managed Identity federated to the `azure-shop-ai` ServiceAccount (`Cognitive Services OpenAI User`), with no `AZURE_OPENAI_API_KEY`.
  - Native support for `azure-active-directory-default` (Managed Identity) in the Azure SQL repository.
- **Container & Kubernetes Hardening:**
  - Multi-stage `Dockerfile` (Node 22 slim), non-root execution (`node`), and `HEALTHCHECK` honoring `WEBSITES_PORT` / `PORT`.
  - AKS Deployment with 2 replicas, `runAsNonRoot`, `readOnlyRootFilesystem`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, `seccompProfile: RuntimeDefault`, readiness/liveness probes on `/api/health`, and `RollingUpdate` with `maxUnavailable: 0`.
- **Governance, CI, and FinOps:**
  - Governance tags (`project`, `company`, `costcenter`), read-only preflight checks for quotas/SKUs, design review against the five pillars of the **Azure Well-Architected Framework (WAF)**, GitHub Actions CI (`npm test`, `npm audit`, `docker build`), **Azure Cost Management via MCP**, and full cleanup including soft-delete `purge` for Azure OpenAI.

---

## 2. Breakdown of the 13 Hands-On Labs

### Day 1 — Portal, Networking, VM, PaaS Modernization, and Private Data

| Lab | Topic | What Was Implemented | Architectural Value |
|---|---|---|---|
| **Lab 1** | Setup & Governance | Verified subscription, RBAC, and region; created Resource Group (`rg-imersao-arquitetoazure`) with governance tags; reviewed Activity Log and Cost Management. | Governance and FinOps baseline before incurring spend. |
| **Lab 2** | Core Networking | Created `vnet-imersao` (`10.10.0.0/16`) with 3 subnets (`snet-aplicacao`, `snet-dados`, delegated `snet-appservice-integration`) and `nsg-snet-aplicacao` with no open inbound rules. | Network segmentation, subnet delegation, and deny-by-default posture. |
| **Lab 3** | Linux VM (IaaS) | Validated SKU/capacity, provisioned Ubuntu 22.04 VM in `snet-aplicacao` with Standard/Static Public IP, restricted SSH to `/32`, installed Node 22, ran `npm test`, and verified locally on `127.0.0.1:3000`. | Secure IaaS baseline without exposing the application port to the internet. |
| **Lab 4** | PaaS Readiness & Modernization | Audited PaaS readiness (port handling, `trust proxy`, health check, graceful shutdown), validated diffs with `npm test` (16/16 passing), and pushed to GitHub fork. | Controlled, test-verified modernization under human code review. |
| **Lab 5** | Azure App Service (PaaS) | Created Linux App Service Plan and Web App (Node 22), configured App Settings, and deployed via ZIP from Cloud Shell (`az webapp deploy`), handling `B1` build limits. | IaaS → PaaS migration with reproducible deploys and `/api/health` 200 OK. |
| **Lab 6** | Azure SQL Database | Provisioned Azure SQL (`imersao`), applied idempotent schema (`infra/sql/schema.sql`), and switched `DB_PROVIDER` from `sqlite` to `sqlserver`. | Replaced ephemeral local state with managed, transactional relational persistence. |
| **Lab 7** | Private Endpoint & Private DNS | Created a Private Endpoint (`sqlServer`) in `snet-dados` and linked `privatelink.database.windows.net` Private DNS Zone to `vnet-imersao` (auto-registration disabled). | Isolated database traffic onto private IP space while preserving the standard SQL FQDN. |
| **Lab 8** | App Service VNet Integration (and Global Peering) | Routed App Service outbound traffic to the Private Endpoint (or via local VNet + Global VNet Peering across regions), added TCP `1433` NSG rule, verified `nslookup` (`10.10.2.x`), and disabled *"Allow Azure services"* on SQL firewall. | End-to-end verified private path between PaaS compute and Azure SQL. |

### Day 2 — Cloud Shell, Terraform, ACR, AKS, and Azure AI Foundry

| Lab | Topic | What Was Implemented | Architectural Value |
|---|---|---|---|
| **Lab 9** | Terraform Handoff & Plan | Configured non-secret `terraform.tfvars`, read Day 1 resources through `data` sources, and validated with `init`, `fmt`, `validate`, and `plan` (`No changes`). | Safe hybrid Portal + IaC model without recreating pre-existing resources. |
| **Lab 10** | Terraform Phase 1 — ACR & AKS | Provisioned modular ACR (`admin_enabled = false`), AKS (Azure CNI, OIDC, Workload Identity, Key Vault CSI), and `AcrPull` role assignment for kubelet; verified with `kubectl get nodes`. | Modular IaC and credential-free ACR ↔ AKS integration. |
| **Lab 11** | Terraform Phase 2 — Peering, DNS & NSG | Discovered managed AKS RG (`MC_...`) and actual VNet CIDRs via JSON, created bidirectional VNet Peering, Private DNS link, and `Allow-AKS-To-SQL-1433` NSG rule via Terraform; validated DNS and TCP `1433` from inside the cluster (`netcheck`). | Private connectivity from Kubernetes pods to Azure SQL with zero public exposure. |
| **Lab 12** | Build & AKS Deployment | Created Kubernetes Secrets interactively (`read -rsp`), built immutable image in ACR (or in-cluster via **Kaniko** when ACR Tasks is blocked), rolled out 2 hardened replicas + LoadBalancer Service, and validated `/api/health`. | Resilient containerized delivery with zero downtime (`maxUnavailable: 0`) and traceable image tags. |
| **Lab 13** | Azure AI Foundry / OpenAI (Passwordless) | Audited real regional quotas (`usage list`), provisioned Azure OpenAI with `--custom-domain` and an active model (`gpt-4.1-mini` `GlobalStandard`), configured User-Assigned Managed Identity + Federated Credential + `Cognitive Services OpenAI User` RBAC, and validated `POST /api/ai/recommendations` without an API key. | Production-grade AI integration with quota/cost governance and federated Entra ID auth. |

---

## 3. Real-World Issues & Fixes Applied During the Labs

Live execution surfaced real subscription, networking, runtime, and provider constraints. Each was diagnosed, fixed in code/Terraform, and documented in the repository:

- **App Service Reverse Proxy & Graceful Shutdown (`src/app.js`, `src/server.js`, `src/config.js`, `Dockerfile`):**
  - Added `app.set('trust proxy', 1)` in Express and enforced `WEBSITES_PORT || PORT || 3000` precedence in both app config and container `HEALTHCHECK`.
  - Implemented graceful shutdown (`SIGTERM`/`SIGINT`) with `server.closeIdleConnections()`, clean DB pool closure, and a 10-second safety timeout to avoid dropped requests during AKS rollouts and App Service restarts.
- **Oryx/Kudu Out-of-Memory on `B1` Plan (Lab 5):**
  - Compiling `better-sqlite3` with `node-gyp` during deployment triggered `HTTP 502` on Kudu. Resolved by installing dependencies in Cloud Shell (`npm ci --omit=dev --ignore-scripts`), setting `WEBSITE_RUN_FROM_PACKAGE=1` and `ENABLE_ORYX_BUILD=false`, and deploying with `--async true`.
- **Cross-Region App Service Quota → Global VNet Peering (Lab 8):**
  - When regional `B1` quota required placing the App Service in another region, direct VNet Integration could not see `vnet-imersao`. Resolved by provisioning a local delegated VNet + **bidirectional Global VNet Peering** + `Private DNS Zone` link + scoped TCP `1433` NSG rule.
- **Terraform Provider & Drift Fixes (`providers.tf`, `modules/aks`, `modules/app-service`, `modules/ai-foundry`):**
  - Set `resource_provider_registrations = "core"` on `azurerm` v4 to prevent registering dozens of unused resource providers on new subscriptions.
  - Explicitly declared `upgrade_settings { max_surge = "10%" }` on the AKS node pool to eliminate cosmetic drift during Phase 2 plans.
  - Updated `app-service` module to `node_version = "22-lts"` and updated `ai-foundry` module from deprecated `gpt-4o-mini` to `gpt-4.1-mini` (`2025-04-14`, `GlobalStandard` SKU).
- **ACR Tasks Blocked (`TasksOperationsNotAllowed`) → In-Cluster Kaniko Build (Lab 12):**
  - On subscriptions blocking ACR Tasks without a local Docker daemon in Cloud Shell, built and pushed the image directly inside AKS using an ephemeral **Kaniko** pod (`gcr.io/kaniko-project/executor`) pulling from the GitHub fork with a short-lived ACR token.
- **Azure OpenAI Quotas, Deprecation & Soft-Delete Cleanup (Lab 13 & Cleanup):**
  - Diagnosed `ServiceModelDeprecating` (`gpt-4o-mini`) and zero-quota models (`gpt-4.1-nano`) via `az cognitiveservices usage list`, selected a parameter-compatible active model (`gpt-4.1-mini`), enforced `--custom-domain` for Entra ID auth, and added `az cognitiveservices account purge` before RG deletion to avoid exhausting the `1/1` account quota via soft-delete.
