# AzureShop Architecture on Azure

## Objective and Scope

This document describes the reference architecture for **AzureShop**, a Node.js application with product catalog, shopping cart, checkout, and persistence in Azure SQL Database. The focus is on application, data, identity, observability, and cost flows without exposing sensitive information.

**Documentation principles:**

- Never record secrets, keys, tokens, connection strings, customer data, real private IPs, or sensitive IDs.
- Use `[tbd]` for any model, deployment, region, quota, capacity, name, or value that is not confirmed.
- Keep infrastructure declared in Terraform. Do not generate or introduce Bicep.
- Treat the Azure Well-Architected Framework (WAF) as a design review, not an audit, certification, or compliance guarantee.
- Submit every recommendation for human review before changing infrastructure, code, permissions, or costs.

## Reference Topology

![Sanitized visual topology of AzureShop](architecture-assets/azure-shop-topology.png)

> The exported image complements the Mermaid diagram below. The [editable vector source](architecture-assets/azure-shop-topology.svg) accompanies the PNG. Keep Mermaid as the editable source and update both after human review of any architectural change.

```mermaid
flowchart TB
    USER["User"]
    CODE["Source code and Dockerfile"]
    ACR["Azure Container Registry"]

    subgraph APPVNET["Application VNet: vnet-imersao"]
        APPINT["Dedicated VNet Integration Subnet"]
        DATA["snet-dados"]
        PE["Azure SQL Private Endpoint"]
        NSG["NSG with restricted TCP 1433 rule"]
        DNS["Private DNS Zone: privatelink.database.windows.net"]
        DATA --> PE
        NSG --> DATA
    end

    APP["Azure App Service"]

    subgraph AKSVNET["AKS Managed VNet: tbd"]
        AKS["AKS"]
        PODS["AzureShop Pods"]
        AKS --> PODS
    end

    SQL["Azure SQL Database"]
    KV["Azure Key Vault"]
    AI["Azure AI Foundry and Azure OpenAI"]
    MON["Azure Monitor"]
    AIINS["Application Insights"]
    LAW["Log Analytics"]

    USER --> APP
    APP --> APPINT --> PE --> SQL
    CODE --> ACR --> AKS
    PODS --> DATA
    DNS -.-> APPINT
    DNS -.-> AKS
    APP --> KV
    PODS --> KV
    APP --> AI
    PODS --> AI
    APP --> AIINS --> MON
    PODS --> AIINS
    MON --> LAW
```

### Network, Identity, and Data Boundaries

| Boundary | Responsibility |
|---|---|
| Internet to App Service | Receives PaaS application traffic through the approved public endpoint. |
| `vnet-imersao` | Hosts the application VNet, the App Service integration subnet, and `snet-dados`. |
| `snet-dados` | Exclusively hosts the Azure SQL Private Endpoint. |
| AKS Managed VNet | Runs AKS nodes and AzureShop pods; name and address prefixes are `[tbd]`. |
| VNet Peering | Provides bidirectional IP connectivity between the AKS VNet and `vnet-imersao`; does not replace private DNS. |
| Private DNS Zone | Resolves `[server].database.windows.net` to the Private Endpoint private IP across both linked VNets. |
| Identity | App Service and AKS workloads should prefer Managed Identity with least privilege to access Azure services. |
| Data and secrets | Azure SQL stores application state; Key Vault stores secrets only when passwordless authentication is not feasible. |

## Architecture Flows

### 1. PaaS Application to Private Data

```mermaid
sequenceDiagram
    participant U as "User"
    participant A as "Azure App Service"
    participant V as "VNet Integration"
    participant D as "Private DNS Zone"
    participant P as "Private Endpoint in snet-dados"
    participant S as "Azure SQL Database"

    U->>A: HTTPS to AzureShop
    A->>V: Private outbound application traffic
    V->>D: Resolves server.database.windows.net
    D-->>V: Private Endpoint private IP
    V->>P: TCP 1433
    P->>S: Connection to Azure SQL
```

App Service uses the standard SQL hostname. The Private Endpoint and Private DNS Zone replace the public path inside the linked network; the private IP must not be hardcoded in application configuration.

### 2. Code to AKS Execution

```mermaid
flowchart LR
    CODE["Source code and Dockerfile"] --> BUILD["Approved image build"]
    BUILD --> ACR["Azure Container Registry"]
    ACR --> AKS["Azure Kubernetes Service with AcrPull"]
    AKS --> POD["AzureShop Pods"]
```

ACR stores images with traceable immutable tags. AKS pulls images using the `AcrPull` role assigned to the appropriate identity, without enabling admin credentials just to bypass permissions.

### 3. AKS Pods to Azure SQL over Private Network

```mermaid
flowchart LR
    POD["AzureShop Pod"] --> VAKS["AKS VNet"]
    VAKS --> PEER["Bidirectional VNet Peering"]
    PEER --> VAPP["vnet-imersao"]
    VAPP --> DATA["snet-dados"]
    DATA --> PEND["Private Endpoint"]
    PEND --> SQL["Azure SQL Database on port 1433"]
    DNS["privatelink.database.windows.net"] -.-> POD
```

The NSG attached to the data path must allow only the actual AKS VNet prefixes to `snet-dados` on TCP `1433`. Peering provides IP routing; Private DNS Zone links to **both** VNets provide private name resolution.

### 4. Application to AI, Secrets, and Telemetry

```mermaid
flowchart LR
    APP["App Service or AKS Pod"] --> ENTRA["Microsoft Entra ID"]
    ENTRA --> AI["Azure AI Foundry and Azure OpenAI"]
    APP --> KV["Azure Key Vault when required"]
    APP --> INS["Application Insights"]
    INS --> MON["Azure Monitor"]
    MON --> LAW["Log Analytics"]
```

Azure AI Foundry / Azure OpenAI model, deployment, region, quota, and capacity are `[tbd]`. Endpoint and deployment name can be configured as non-secret values; the application should prefer Microsoft Entra ID authentication. If an integration requires an API key, it must be retrieved through an approved Key Vault mechanism—never placed in code, images, manifests, logs, or chat.

## Component Blueprint

| Component | Responsibility | Main Dependencies | Expected Control |
|---|---|---|---|
| Azure App Service | Runs AzureShop as PaaS | Compatible plan, config, VNet Integration, Azure SQL | `/api/health` check, Managed Identity, secret-free config |
| `vnet-imersao` | Segments application and data resources | Subnets, NSG, Private DNS Zone, peering | Non-overlapping address spaces, least privilege |
| VNet Integration | Enables private outbound traffic from App Service | Dedicated subnet delegated to `Microsoft.Web/serverFarms` | Never share with Private Endpoint |
| `snet-dados` | Isolates the SQL Private Endpoint | NSG, Private Endpoint | Never host VMs, AKS, or VNet Integration |
| Azure SQL Database | Persists orders and catalog | Private Endpoint, DNS, `infra/sql/schema.sql` | TLS, private access, protected credentials |
| Private Endpoint | Exposes `sqlServer` sub-resource via private IP | `snet-dados`, zone group, Private DNS Zone | `Approved` state, public access reviewed |
| Private DNS Zone | Resolves standard SQL FQDN to private IP | Links to `vnet-imersao` and AKS VNet | Auto-registration disabled for this scenario |
| VNet Peering | Connects AKS VNet and application VNet | Both directions, non-overlapping address spaces | Validate routing, DNS, and allowed traffic |
| NSG | Restricts traffic to `snet-dados` | Real AKS VNet and VNet Integration prefixes | TCP `1433` only from required sources |
| ACR | Stores AzureShop container images | Build pipeline/task, AKS identity | Traceable tags and `AcrPull` |
| AKS | Runs AzureShop pods and rollouts | ACR, VNet, peering, DNS, Azure SQL | Probes, identity, logs, reviewed capacity |
| Azure AI Foundry / Azure OpenAI | AI inference when approved | Model/deployment `[tbd]`, identity, quota | Limits, metrics, retry with backoff, cost review |
| Azure Key Vault | Stores secrets when required | Managed Identity and RBAC | Least privilege, rotation, no secret exposure |
| Azure Monitor, Application Insights, and Log Analytics | Collects telemetry and supports diagnostics | Approved instrumentation | No sensitive prompts, responses, or secrets in logs |

## Decisions, Trade-Offs, and Risks (Azure WAF)

| WAF Pillar | Decision / Benefit | Trade-Off / Risk | Human Review Required |
|---|---|---|---|
| Reliability | Health checks, probes, and telemetry provide operational visibility. | Depends on accurate probe, DNS, and network setup; misconfigurations can stall rollouts. | Define SLOs, rollback policy, and alert signals `[tbd]`. |
| Security | Private Endpoint, private DNS, scoped NSG, Key Vault, and Managed Identity reduce attack surface. | Misconfigured DNS, RBAC, or NSG rules can break legitimate traffic. | Review ports, scopes, roles, and SQL public access before blocking existing paths. |
| Cost Optimization | Tags, budgets, and usage/capacity reviews prevent idle spend. | Under-provisioning hurts performance; over-provisioning inflates cost. | Approve SKUs, log retention, AKS capacity, and Azure OpenAI limits. |
| Operational Excellence | Terraform, outputs, runbooks, Monitor, and Application Insights keep changes traceable. | Unreviewed automation can propagate misconfigurations rapidly. | Review `terraform plan`, docs, and incident response before `apply`. |
| Performance Efficiency | AKS allows replica scaling; ACR streamlines distribution; Azure OpenAI extends app capabilities. | Network latency, model limits, SQL load, and poorly sized pods impact response time. | Test load, connections, token limits, and retry patterns with non-sensitive data. |

## Reference Estimation and FinOps

No prices, quotas, SKUs, regions, volumes, or capacities are confirmed in this document. Build estimates in the [Azure Pricing Calculator](https://azure.microsoft.com/en-us/pricing/calculator/) using only approved values: `[tbd]`.

| Category | Items to Evaluate | Example Decision to Record |
|---|---|---|
| Fixed / provisioned costs | App Service plan, AKS nodes, SQL SKU, Private Endpoint, AI deployment capacity | SKU, region, and owner: `[tbd]` |
| Usage-based costs | Network egress, ACR storage, log ingestion/queries, Key Vault operations, AI tokens and requests | Expected volume and cap: `[tbd]` |
| Idle costs | AKS nodes, App Service plan, SQL, old images, Private Endpoint, log retention, unreviewed quota | Approved scale-down, cleanup, or shutdown rule: `[tbd]` |

**Minimum controls:**

1. Apply project, environment, owner, and cost-center tags with approved values.
2. Create or review budgets and alerts in Cost Management with defined thresholds, recipients, and response procedures `[tbd]`.
3. Compare accrued spend, forecast, baseline estimate, and architectural changes.
4. Review Azure Advisor recommendations without treating them as automatic actions.
5. Monitor Azure OpenAI usage, quota, latency, and `429` throttling responses when enabled.
6. Remove or downsize lab resources only with authorization and without impacting shared environments.

## Validation Checklist

- [ ] `vnet-imersao` and the AKS VNet use non-overlapping address spaces.
- [ ] Both VNet peerings are connected with reviewed settings.
- [ ] `privatelink.database.windows.net` is linked to both `vnet-imersao` and the AKS VNet.
- [ ] The standard SQL hostname resolves to a private IP from both the integrated App Service and AKS pods.
- [ ] The NSG allows only required traffic to `snet-dados` on TCP `1433`.
- [ ] SQL public access has been reviewed and, when approved, restricted/disabled after proving the private route.
- [ ] The image is in ACR, AKS has `AcrPull`, and pods run the expected immutable tag.
- [ ] App Service and AKS use Managed Identity with least privilege.
- [ ] Required secrets live in Key Vault or an approved equivalent; no secret values appear in versioned configuration.
- [ ] Application Insights, Azure Monitor, and Log Analytics are configured without logging sensitive content.
- [ ] Azure OpenAI model, deployment, region, quota, and capacity are confirmed prior to use.
- [ ] Tags, budgets, alerts, and response owners are defined or recorded as `[tbd]`.

## Human Review Questions Before Changes

1. Which regions, SKUs, node sizes, network prefixes, and resource names are approved?
2. Which workloads still depend on public access to Azure SQL before disabling it?
3. Which identities need `AcrPull`, `Key Vault Secrets User`, and `Cognitive Services OpenAI User`, and at what scope?
4. Which model, deployment, quota, capacity, and spend cap are approved for Azure OpenAI?
5. What data may be sent to AI services, and what must be blocked or anonymized?
6. What log retention, telemetry level, and masking policy are acceptable?
7. What is the rollback procedure for container images, infrastructure, NSG rules, DNS, and app configuration?
8. Who approves changes, receives budget alerts, and acts on Advisor recommendations?

## Topology and Blueprint with Azure Architecture Diagram Builder

Use [Azure Architecture Diagram Builder](https://github.com/Arturo-Quiroga-MSFT/azure-architecture-diagram-builder) to generate and export a topology and design blueprint.

```bash
git clone https://github.com/Arturo-Quiroga-MSFT/azure-architecture-diagram-builder.git
cd azure-architecture-diagram-builder
```

Follow the repository `README` for supported execution modes. This tool is for **design and documentation**: it does not discover live environments, does not create resources, and does not replace human review. Do not use generated Bicep; this project's infrastructure remains in Terraform.

### Safe Prompt for the Tool

```text
Create an architecture topology and design blueprint for AzureShop on Azure.
Do not include secrets, keys, tokens, connection strings, customer data,
real private IPs, sensitive IDs, or unconfirmed values. Use [tbd]
for any unconfirmed name, region, SKU, quota, capacity, model, or deployment.

Include:
- AzureShop on App Service and on AKS with a managed VNet.
- ACR for image build and pull.
- vnet-imersao and AKS VNet connected via bidirectional VNet Peering.
- Azure SQL Database via Private Endpoint in snet-dados.
- Private DNS Zone privatelink.database.windows.net linked to both VNets.
- Restricted NSG for pods -> peering -> Private Endpoint -> Azure SQL TCP 1433.
- Azure AI Foundry / Azure OpenAI, Key Vault, Azure Monitor,
  Application Insights, and Log Analytics.

Show four flows:
1. User -> App Service -> VNet Integration -> Private Endpoint -> Azure SQL.
2. Code/image -> ACR -> AKS -> pods.
3. AKS Pod -> AKS VNet -> peering -> snet-dados -> Private Endpoint -> SQL:1433,
   with standard SQL DNS resolving to private IP.
4. App Service/AKS -> Managed Identity -> Foundry/OpenAI,
   Key Vault when needed, and telemetry.

Deliver topology, blueprint, components, dependencies, decisions,
trade-offs, risks across the five WAF pillars, fixed/usage/idle costs,
validation checklist, and human review questions.

Constraints:
- Do not create, modify, or delete resources.
- Do not generate Bicep; this project uses Terraform.
- Treat WAF as a design review, not an audit.
- Require human review for every recommendation.
```

## References

- [Azure SQL Database with Private Endpoint](https://learn.microsoft.com/azure/azure-sql/database/private-endpoint-overview)
- [DNS for Azure Private Endpoint](https://learn.microsoft.com/azure/private-link/private-endpoint-dns)
- [VNet Integration for Azure App Service](https://learn.microsoft.com/azure/app-service/overview-vnet-integration)
- [Virtual Network Peering](https://learn.microsoft.com/azure/virtual-network/virtual-network-peering-overview)
- [Azure Container Registry](https://learn.microsoft.com/azure/container-registry/container-registry-get-started-azure-cli)
- [Azure AI Foundry](https://learn.microsoft.com/azure/ai-foundry/)
- [Keyless Authentication with Microsoft Entra ID in Foundry](https://learn.microsoft.com/azure/foundry/foundry-models/how-to/configure-entra-id)
- [Azure OpenAI Quotas and Limits in Microsoft Foundry](https://learn.microsoft.com/azure/foundry/openai/quotas-limits)
- [Azure Well-Architected Framework](https://learn.microsoft.com/azure/well-architected/what-is-well-architected-framework)
- [Cost Model in the Azure Well-Architected Framework](https://learn.microsoft.com/azure/well-architected/cost-optimization/cost-model)
- [Azure Advisor](https://learn.microsoft.com/azure/advisor/advisor-overview)
- [Azure Architecture Diagram Builder](https://github.com/Arturo-Quiroga-MSFT/azure-architecture-diagram-builder)
