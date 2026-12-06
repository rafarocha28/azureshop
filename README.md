# AzureShop — Azure Cloud & AI Architect Immersion

Reference application and hands-on infrastructure repository for the **Azure Cloud & AI Architect Immersion (High Expert)**.

## Getting Started

- Read the [complete workshop guide](docs/WORKSHOP.md) for prerequisites, lab sequence, security controls, and cost management.
- Read the [project & labs summary](docs/PROJECT_SUMMARY.md) for an executive overview of the architecture, all 13 labs, and real-world troubleshooting fixes applied during execution.
- Official immersion portal: [Imersão Arquiteto Azure (Edition 7)](https://imersaoarquitetoazure-ed7-app.highexpert.com.br/).

## Getting the Project

- **[Download ZIP (no Git required)](https://github.com/highexpert-tecnologia/azureshop/archive/refs/heads/main.zip):** download the project without installing Git.
- **Clone with Git:** `git clone https://github.com/highexpert-tecnologia/azureshop.git`

The standard workshop path uses the [Azure Portal](https://portal.azure.com/) and [Azure Cloud Shell](https://learn.microsoft.com/azure/cloud-shell/overview), minimizing local installations. You do not need to run the application locally to follow Day 1.

## Repository Contents

- `docs/`: workshop guide ([WORKSHOP.md](docs/WORKSHOP.md)), reference architecture ([ARCHITECTURE_en.md](docs/ARCHITECTURE_en.md) / [PT-BR](docs/ARCHITECTURE.md)), project and labs summary ([PROJECT_SUMMARY.md](docs/PROJECT_SUMMARY.md)), and sanitized architecture diagrams.
- `public/` and `src/`: AzureShop frontend and Node.js API.
- `infra/terraform/`: modular Terraform infrastructure and `terraform.tfvars.example`.
- `infra/k8s/`, `infra/sql/`, and `infra/vm/`: Kubernetes manifests, idempotent SQL schema, and VM lab assets.
- `test/`: automated application tests.

## Secure Configuration

Use `.env.example` and `infra/terraform/terraform.tfvars.example` as templates only. For Terraform, create a local copy of `terraform.tfvars.example` named `terraform.tfvars`, populate it only with approved non-secret values, and never commit it.

Never publish or share `.env`, `terraform.tfvars`, Terraform state files, keys, tokens, passwords, connection strings, local databases, or Kubernetes Secret files. Review costs, permissions, and target regions before provisioning Azure resources.

In the official workshop model, Day 1 creates the Resource Group, VNet, App Service, Azure SQL, Private Endpoint, and Private DNS through the Portal. Day 2 Terraform reads those resources via `data` sources and provisions only ACR, AKS, and the new private connectivity in two phases. Check [Troubleshooting e cleanup](docs/WORKSHOP.md#troubleshooting-e-cleanup) before running a plan.

See also the [reference architecture](docs/ARCHITECTURE_en.md) ([PT-BR version](docs/ARCHITECTURE.md)).

## Azure App Service (Linux)

- **Runtime:** Node.js 22 or later, as specified in `engines.node` in `package.json`.
- **Startup:** `npm start` (`node src/server.js`); inside the container, `CMD` runs the same entrypoint.
- **Port:** the application listens on `WEBSITES_PORT` or `PORT` (default `3000`). For code deployments, use the `PORT` provided by the platform. For container deployments, set `WEBSITES_PORT=3000` or the target port.
- **Health check:** configure `/api/health`; it returns `200` when the database is reachable and `503` on failure.
- **Configuration:** use App Settings with `APP_ENV=production`, `NODE_ENV=production`, `DB_PROVIDER=sqlserver`, `AZURE_SQL_AUTH=managedIdentity`, `AZURE_SQL_SERVER`, and `AZURE_SQL_DATABASE`. Invalid values for `DB_PROVIDER`, `AZURE_SQL_AUTH`, or `PORT` fail fast on startup without exposing the received value.
- **Identity and database:** enable Managed Identity and grant the required SQL permissions, including schema adjustments executed at startup. Create the base tables before the first boot.
- **Data:** switching `DB_PROVIDER` does not migrate existing data. Local SQLite is not suitable for durable persistence or scale-out.

## Azure OpenAI

- Enable with `AI_ENABLED=true`, `AI_MODE=azure-openai`, `AZURE_OPENAI_ENDPOINT`, and `AZURE_OPENAI_DEPLOYMENT`.
- **Passwordless (recommended):** without `AZURE_OPENAI_API_KEY`, the application acquires a Microsoft Entra ID token via `DefaultAzureCredential`. On AKS, use the `azure-shop-ai` ServiceAccount (`infra/k8s/serviceaccount.yaml`) annotated with the federated identity client ID; the identity requires the `Cognitive Services OpenAI User` role on the resource.
- **With API key:** if `AZURE_OPENAI_API_KEY` is set, it is used instead. Provide it only through an approved secret mechanism (protected App Settings, Key Vault, or Kubernetes Secret), never in versioned files.
