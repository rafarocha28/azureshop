# Imersão Arquiteto Azure — Cloud & AI

**Realização:** High Expert  
**Instrutor:** Guilherme Maia — MVP Microsoft — Founder & CEO  
**Portal da Imersão:** [imersaoarquitetoazure-ed7-app.highexpert.com.br](https://imersaoarquitetoazure-ed7-app.highexpert.com.br/)

Este guia é o roteiro Hands-on Lab completo para reproduzir a arquitetura da aplicação **AzureShop** do início ao fim — da VM (IaaS) ao App Service (PaaS), banco privado com Private Endpoint/DNS, containers no AKS via Terraform e recomendações de IA com Azure OpenAI + Workload Identity (sem API keys).

## Índice

1. [Antes de começar](#antes-de-começar)
2. [Mapa de onde cada atividade acontece](#mapa-de-onde-cada-atividade-acontece)
3. [Modo de validação (opcional)](#modo-de-validação-opcional)
4. [Checklist pré-imersão](#checklist-pré-imersão)
5. [Dia 1 — Portal, VM, App Service e dados](#dia-1--portal-vm-app-service-e-dados)
   1. [Lab 1 — Preparação](#lab-1--preparação)
   2. [Lab 2 — Rede fundamental (VNet, Subnets e NSG)](#lab-2--rede-fundamental-vnet-subnets-e-nsg)
   3. [Lab 3 — Máquina Virtual (VM) no Portal](#lab-3--máquina-virtual-vm-no-portal)
   4. [Lab 4 — Análise e modernização para PaaS com Copilot](#lab-4--análise-e-modernização-para-paas-com-copilot)
   5. [Lab 5 — Azure App Service e publicação por ZIP](#lab-5--azure-app-service-e-publicação-por-zip)
   6. [Lab 6 — Azure SQL Database](#lab-6--azure-sql-database)
   7. [Lab 7 — Private Endpoint e Private DNS](#lab-7--private-endpoint-e-private-dns)
   8. [Lab 8 — VNet Integration do App Service](#lab-8--vnet-integration-do-app-service)
6. [Dia 2 — Cloud Shell, Terraform, ACR, AKS e IA](#dia-2--cloud-shell-terraform-acr-aks-e-ia)
   1. [Lab 9 — Preparação e plano Terraform](#lab-9--preparação-e-plano-terraform)
   2. [Lab 10 — ACR e AKS: fase 1](#lab-10--acr-e-aks-fase-1)
   3. [Lab 11 — Peering, DNS e NSG: fase 2](#lab-11--peering-dns-e-nsg-fase-2)
   4. [Lab 12 — Build e publicação no AKS](#lab-12--build-e-publicação-no-aks)
   5. [Lab 13 — Azure AI Foundry com configuração segura](#lab-13--azure-ai-foundry-com-configuração-segura)
7. [Matriz de aceite por Lab](#matriz-de-aceite-por-lab)
8. [Troubleshooting e cleanup](#troubleshooting-e-cleanup)
9. [Referências oficiais](#referências-oficiais)

---

## Antes de começar

### Obrigatório

1. Navegador moderno (Edge ou Chrome) e assinatura Azure ativa (Trial ou Pay-As-You-Go). Confirme [assinatura e cobrança](https://learn.microsoft.com/azure/cost-management-billing/manage/create-subscription) antes de começar.
2. [VS Code](https://code.visualstudio.com/Download), [Git](https://git-scm.com/downloads) e conta [GitHub](https://github.com/signup).
3. [GitHub Copilot para VS Code](https://marketplace.visualstudio.com/items?itemName=GitHub.copilot) (versão Free atende) autenticado.
4. Cliente SSH: `ssh` nativo (Windows 11 / macOS / Linux) ou [PuTTY](https://www.chiark.greenend.org.uk/~sgtatham/putty/latest.html).
5. Faça um **fork** do repositório para sua conta GitHub (necessário para publicar a branch do Lab 4 e fazer build/deploy a partir do seu repo) e clone localmente:

   ```bash
   git clone https://github.com/<SEU-USUARIO>/azureshop.git
   cd azureshop
   ```

> **Atenção sobre o Azure Cloud Shell:**
> - Use **Bash** nos comandos deste guia (se abrir em PowerShell, clique no seletor no topo do terminal e mude para **Bash**).
> - Se o Cloud Shell iniciar em modo **efêmero** (*"no files or system changes will persist beyond your current session"*), fechar a aba apaga `~/azureshop`, `terraform.tfstate` e `~/.kube/config`. Prefira montar o Storage Account persistente quando solicitado, ou faça backup/reclone e rode `az aks get-credentials` novamente se a sessão reiniciar.

### Arquivos reais que você usará

| Arquivo | Papel |
|---|---|
| `package.json` | Scripts `dev`, `start` e `test`; Node.js `>=22`. |
| `src/server.js` | Entrada da aplicação e shutdown gracioso. |
| `src/app.js` | API Express (`/api/health`, `/api/products`, `/api/orders`, `/api/ai/recommendations`). |
| `src/config.js` | Leitura e validação das variáveis de ambiente (`WEBSITES_PORT`/`PORT`, SQL, IA). |
| `.env.example` | Modelo local seguro; padrão `DB_PROVIDER=sqlite`. |
| `infra/sql/schema.sql` | Esquema idempotente para Azure SQL (obrigatório antes de ligar `DB_PROVIDER=sqlserver`). |
| `Dockerfile` | Imagem Node 22 multi-stage, porta 3000 e `HEALTHCHECK`. |
| `infra/terraform/` | Modelo A do Dia 2 (data sources do Dia 1 + ACR/AKS + conectividade privada). |
| `infra/k8s/` | Namespace, ConfigMap, ServiceAccount, Deployment, Service e modelos de segredo. |

---

## Mapa de onde cada atividade acontece

| Ambiente | O que fazer | O que não fazer |
|---|---|---|
| **Portal Azure** | Dia 1: RG, VNet, VM, App Service, SQL, Private Endpoint, DNS e VNet Integration. | Colar segredos em campos compartilhados ou criar recursos sem revisar SKU/custo. |
| **VS Code + Copilot** | Ler código, pedir análise, revisar diffs, editar e executar `npm test` local. | Esperar que o Copilot provisione Azure ou aprove mudanças sem revisão humana. |
| **Cloud Shell (Bash)** | Preflight, ZipDeploy, Azure CLI, Terraform, ACR/Kaniko Build e `kubectl`. | Salvar senha em histórico, state, `terraform.tfvars` ou arquivo versionado. |
| **GitHub** | Versionar alterações revisadas do código e documentação no seu fork. | Versionar `.env`, `*.tfstate*`, `terraform.tfvars` ou `infra/k8s/secret.yaml`. |

---

## Modo de validação (opcional)

Use antes de começar ou quando quiser apenas inspecionar quotas/providers em modo somente leitura:

```bash
bash scripts/preflight-workshop-readonly.sh
```

O script apenas consulta conta, providers, SKUs de VM, uso de compute, App Service, versões AKS e provider de IA. Ele não cria nem altera recursos.

---

## Checklist pré-imersão

- [ ] GitHub e Copilot autenticados no VS Code; fork criado e clonado.
- [ ] Portal aberto; assinatura, região-alvo (recomendado: **East US**), RBAC e budget conferidos.
- [ ] Cloud Shell aberto em **Bash** (de preferência com armazenamento persistente).
- [ ] Preflight read-only executado (opcional).
- [ ] Senhas digitadas apenas no Portal ou via prompt interativo (`read -rsp`), nunca em arquivos ou chat.

---

# Dia 1 — Portal, VM, App Service e dados

> **Regra de ouro de região no Dia 1:** tente criar **todos** os recursos do Dia 1 na **mesma região** (ex.: `East US`). Se o App Service (Lab 5) precisar ficar em outra região por falta de quota de SKU `B1`, o Lab 8 exigirá VNet local + Global VNet Peering (documentado na seção de contingência do Lab 8).

## Lab 1 — Preparação

**Objetivo:** confirmar contexto da assinatura e criar o Resource Group base do workshop.

### Passos no Portal

1. Acesse [portal.azure.com](https://portal.azure.com/) e abra **Subscriptions**. Confirme nome, status e cobrança.
2. Pesquise **Resource groups** na barra superior > clique em **+ Create**.
3. Na aba **Basics**, preencha:
   - **Subscription:** sua assinatura ativa;
   - **Resource group:** `rg-imersao-arquitetoazure`;
   - **Region:** `East US` (ou outra região única escolhida para todo o Dia 1).
4. Na aba **Tags**, adicione:
   - `project` = `azureshop`
   - `company` = `highexpert`
   - `costcenter` = `010`
5. Clique em **Review + create** > **Create**.
6. Abra o RG criado e localize no menu lateral: **Activity log**, **Cost analysis** (em Cost Management) e **Resource visualizer**.

**Validação:** RG criado na região escolhida, com as 3 tags visíveis e evento registrado no Activity log.

---

## Lab 2 — Rede fundamental (VNet, Subnets e NSG)

**Objetivo:** criar a VNet, 3 subnets segregadas (aplicação, dados e integração do App Service) e o NSG sem portas de entrada abertas.

### Passos no Portal

1. Pesquise **Virtual networks** > clique em **+ Create**.
2. Em **Basics**:
   - **Resource group:** `rg-imersao-arquitetoazure`;
   - **Virtual network name:** `vnet-imersao`;
   - **Region:** mesma região do Lab 1 (`East US`).
3. Na aba **IP addresses**:
   - Edite ou confirme o espaço de endereço `10.10.0.0/16` (remova a subnet `default` se existir).
   - Clique em **+ Add a subnet** para criar exatamente estas 3 subnets:
     1. `snet-aplicacao` — `10.10.1.0/24` (sem delegação)
     2. `snet-dados` — `10.10.2.0/24` (sem delegação)
     3. `snet-appservice-integration` — `10.10.3.0/24` — em **Subnet delegation**, selecione **`Microsoft.Web/serverFarms`**
4. Clique em **Review + create** > **Create**. Depois abra `vnet-imersao` > **Settings > Subnets** e confira os 3 prefixos e a delegação.
5. Pesquise **Network security groups** > clique em **+ Create**:
   - **Resource group:** `rg-imersao-arquitetoazure`;
   - **Name:** `nsg-snet-aplicacao`;
   - **Region:** mesma região (`East US`).
6. Não crie nenhuma regra Inbound agora (o SSH restrito será adicionado no Lab 3).
7. Abra `nsg-snet-aplicacao` > **Settings > Subnets** > **+ Associate** e associe este NSG a:
   - `vnet-imersao` / `snet-aplicacao`
   - `vnet-imersao` / `snet-dados`
   *(Nota: o nome `nsg-snet-aplicacao` é reutilizado nas duas subnets por convenção do workshop; o Terraform do Dia 2 espera exatamente esse nome em `portal_data_nsg_name`.)*
8. **Não** associe NSG à `snet-appservice-integration`.

**Validação:** 3 subnets sem sobreposição, `snet-appservice-integration` delegada a `Microsoft.Web/serverFarms`, `nsg-snet-aplicacao` associado a `snet-aplicacao` e `snet-dados`, sem regras Inbound customizadas.

---

## Lab 3 — Máquina Virtual (VM) no Portal

**Objetivo:** subir uma VM Ubuntu (ponto de partida IaaS), liberar SSH apenas para o seu IP (`/32`) e validar a AzureShop rodando localmente na VM.

### 1. Confirmar SKU disponível

Antes de criar, descubra seu IP público atual (ex.: [ifconfig.me](https://ifconfig.me)) e, opcionalmente, confirme no Cloud Shell se a SKU desejada está disponível na região:

```bash
az vm list-skus --location eastus --resource-type virtualMachines --size "Standard_B2s" -o table
```

Se aparecer `SkuNotAvailable` ou restrição de assinatura, escolha outra SKU permitida no seletor **See all sizes** do Portal (ex.: `Standard_D2as_v4` ou `Standard_B1s`).

### 2. Criar a VM e a regra de SSH restrita

1. No Portal, pesquise **Virtual machines** > **+ Create** > **Azure virtual machine**.
2. Em **Basics**:
   - **Resource group:** `rg-imersao-arquitetoazure`;
   - **Virtual machine name:** `vm-imersao`;
   - **Region:** `East US`;
   - **Image:** `Ubuntu Server 22.04 LTS - x64 Gen2`;
   - **Size:** SKU validada acima;
   - **Authentication type:** `Password` (digite usuário e senha apenas nesta tela);
   - **Public inbound ports:** **`None`**.
3. Em **Networking**:
   - **Virtual network:** `vnet-imersao`;
   - **Subnet:** `snet-aplicacao`;
   - **Public IP:** `(new)` — SKU `Standard`, Assignment `Static`, IPv4;
   - **NIC network security group:** **`Advanced`** > selecione **`nsg-snet-aplicacao`**;
   - **Public inbound ports:** **`None`**.
4. Em **Review + create** > **Create**. Ao concluir, abra o recurso **vm-imersao** > **Overview** e copie o **Public IP address**.
5. Abra `nsg-snet-aplicacao` > **Settings > Inbound security rules** > **+ Add**:
   - **Source:** `IP Addresses`
   - **Source IP addresses/CIDR ranges:** `<SEU-IP-PUBLICO>/32` (nunca use `*` ou `Any`)
   - **Source port ranges:** `*`
   - **Destination:** `Any`
   - **Service:** `SSH` (porta `22`, protocolo `TCP`)
   - **Action:** `Allow`
   - **Priority:** `1000`
   - **Name:** `Allow-SSH-From-Student-IP`

### 3. Conectar e rodar a aplicação na VM

1. Conecte via terminal local (`ssh <usuario>@<IP-PUBLICO>`) ou PuTTY (porta `22`, SSH).
2. Instale Node.js 22, clone o projeto e rode os testes + servidor:

   ```bash
   sudo apt-get update
   sudo apt-get install -y git curl
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt-get install -y nodejs
   git clone https://github.com/<SEU-USUARIO>/azureshop.git ~/azureshop
   cd ~/azureshop
   npm ci
   npm test
   mkdir -p data
   APP_ENV=azure DB_PROVIDER=sqlite SQLITE_PATH="$PWD/data/loja.db" npm start
   ```

3. Em uma **segunda sessão SSH** (sem abrir porta 3000 na Internet), valide:

   ```bash
   curl -fsS http://127.0.0.1:3000/api/health
   curl -fsS http://127.0.0.1:3000/api/products
   ```

4. Encerre o servidor com `Ctrl+C`.

> **Economia de custo:** concluído o Lab 3, você pode desalocar ou remover a `vm-imersao` (junto com NIC, disco e Public IP) depois do Lab 4 para não acumular cobrança.

---

## Lab 4 — Análise e modernização para PaaS com Copilot

**Objetivo:** revisar a aplicação localmente no VS Code (com GitHub Copilot), aplicar ajustes mínimos para PaaS e publicar na sua branch/fork antes do Lab 5.

> **Nota:** o código deste repositório já contém os ajustes essenciais de PaaS (lazy-load do SQLite em `src/db/index.js`, suporte a `WEBSITES_PORT` e `PORT` em `src/config.js`, `trust proxy` em `src/app.js`, shutdown gracioso em `src/server.js` e `HEALTHCHECK` flexível no `Dockerfile`). Execute os passos abaixo para revisar e confirmar os testes locais.

1. Abra a pasta `azureshop` no VS Code (clone **local**, sem Remote-SSH).
2. No Chat do GitHub Copilot, execute os 3 prompts em sequência (sem anexar `.env` ou segredos):
   - **Prompt 1 (Análise):** peça para ler `package.json`, `src/server.js`, `src/app.js`, `src/config.js`, `Dockerfile` e `.env.example`, conferindo runtime (`Node >=22`), comando de início (`npm start`), porta (`WEBSITES_PORT` / `PORT`), `/api/health`, banco (`sqlite` vs `sqlserver`) e riscos de PaaS.
   - **Prompt 2 (Plano):** peça um plano mínimo por arquivo preservando rotas e contratos, sem adicionar segredos.
   - **Prompt 3 (Implementação):** aplique apenas o que você aprovar e revise o diff em **Source Control**.
3. Valide no terminal integrado do VS Code:

   ```bash
   npm ci
   npm test
   ```

4. Publique as alterações aprovadas no seu fork (confira `git diff --cached` antes do commit):

   ```bash
   git status
   git add <arquivos-revisados>
   git commit -m "chore: prepare app service migration"
   git push -u origin main
   ```

---

## Lab 5 — Azure App Service e publicação por ZIP

**Objetivo:** criar um App Service Linux e publicar o código revisado via Cloud Shell.

### 1. Criar o App Service no Portal

1. Pesquise **App Services** > **+ Create** > **Web App**.
2. Em **Basics**:
   - **Resource group:** `rg-imersao-arquitetoazure`;
   - **Name:** nome globalmente único (ex.: `webapp-azureshop-<sufixo>`);
   - **Publish:** `Code`;
   - **Runtime stack:** `Node 22 LTS` (ou `Node 24 LTS`, desde que atenda `>=22`);
   - **Operating System:** `Linux`;
   - **Region:** prefira a **mesma região da `vnet-imersao`** (`East US`).
     > **Falta de quota B1 em East US?** Se o Portal bloquear a SKU `B1` em `East US` e você criar o App Service em outra região (ex.: `West US 3`), anote a região escolhida — no Lab 8 você usará o procedimento de **Global VNet Peering**.
   - **Pricing plan:** `Basic B1` (necessário para VNet Integration no Lab 8; o plano Free `F1` não suporta VNet Integration).
3. Clique em **Review + create** > **Create**. Ao finalizar, copie o **Default domain** em **Overview**.
4. Abra o Web App > **Settings > Environment variables** > aba **App settings** e adicione:

   | Name | Value |
   |---|---|
   | `APP_ENV` | `azure` |
   | `DB_PROVIDER` | `sqlite` |
   | `SQLITE_PATH` | `/home/data/loja.db` |

   *(Se preferir pular direto para Azure SQL no Lab 6 para evitar compilar/rodar `better-sqlite3` no App Service Linux B1, crie o App Service agora e faça o deploy abaixo já com `DB_PROVIDER=sqlserver` após concluir o Lab 6.)*

### 2. Publicar por ZIP via Cloud Shell (fluxo confiável)

> **Por que não enviar ZIP sem `node_modules`?**  
> O `az webapp deploy --type zip` não executa `npm install` remoto quando `SCM_DO_BUILD_DURING_DEPLOYMENT=false`, causando crash imediato (`Cannot find module 'dotenv'`). Por outro lado, ativar o Oryx remote build em um plano `B1` (1,75 GB RAM) frequentemente retorna **`HTTP 502`** ao compilar o addon C++ nativo `better-sqlite3` via `node-gyp`.  
> O método confiável é **pré-empacotar `node_modules` no Cloud Shell** e usar **`WEBSITE_RUN_FROM_PACKAGE=1`**.

1. No Cloud Shell (**Bash**), confirme a conta e clone o seu fork:

   ```bash
   az account show
   git clone --branch main "https://github.com/<SEU-USUARIO>/azureshop.git" ~/azureshop
   cd ~/azureshop
   ```

2. Instale as dependências de produção:
   - **Se vai rodar com Azure SQL (recomendado — evita compilar `better-sqlite3`):**

     ```bash
     npm ci --omit=dev --ignore-scripts
     ```

   - **Se vai testar com SQLite no App Service primeiro:**

     ```bash
     npm ci --omit=dev
     ```

3. Gere o ZIP incluindo `node_modules/` e excluindo `.git/`, `.env`, dados locais e arquivos de infra sensíveis:

   ```bash
   rm -f ../azureshop.zip
   zip -rq ../azureshop.zip . \
     -x '.git/*' '.env' '.env.*' 'data/*' '*.tfstate*' '*.tfvars' 'infra/k8s/secret.yaml'
   ```

4. Configure o App Service para executar diretamente do pacote (desabilitando o Oryx) e publique em modo assíncrono (`--async true` evita que a CLI fique presa em `Starting the site...` mesmo com a app já saudável):

   ```bash
   WEBAPP_NAME="<nome-do-seu-webapp>"

   az webapp config appsettings set \
     --resource-group rg-imersao-arquitetoazure \
     --name "$WEBAPP_NAME" \
     --settings \
       WEBSITE_RUN_FROM_PACKAGE=1 \
       SCM_DO_BUILD_DURING_DEPLOYMENT=false \
       ENABLE_ORYX_BUILD=false \
     -o none

   az webapp deploy \
     --resource-group rg-imersao-arquitetoazure \
     --name "$WEBAPP_NAME" \
     --type zip \
     --src-path ../azureshop.zip \
     --async true
   ```

5. Aguarde ~20–30 segundos e valide (acompanhe em **Monitoring > Log stream** no Portal se precisar):

   ```bash
   curl -fsS "https://<seu-default-domain>/api/health"
   curl -fsS "https://<seu-default-domain>/api/products"
   ```

**Validação:** `/api/health` retorna `200 OK` com `status: "ok"` e a loja abre no navegador com catálogo, carrinho e checkout funcionando.

---

## Lab 6 — Azure SQL Database

**Objetivo:** provisionar o Azure SQL Database, aplicar o esquema inicial e migrar o App Service de SQLite para SQL Server.

### 1. Criar o SQL Server e o banco no Portal

1. Pesquise **SQL databases** > **+ Create**.
2. Em **Basics**:
   - **Resource group:** `rg-imersao-arquitetoazure`;
   - **Database name:** `imersao`;
   - **Server:** clique em **Create new**:
     - **Server name:** nome globalmente único (ex.: `imersao-azureshop-<sufixo>`) — anote o **nome curto** (sem `.database.windows.net`) para o Terraform do Dia 2;
     - **Location:** mesma região da `vnet-imersao` (`East US`);
     - **Authentication method:** `Use SQL authentication` (defina login e senha apenas nesta tela);
   - **Compute + storage:** escolha a SKU aprovada (ex.: Basic ou Serverless de menor custo).
3. Em **Networking**:
   - **Connectivity method:** `Public endpoint` (temporário até validar o caminho privado no Lab 8);
   - **Allow Azure services and resources to access this server:** `Yes` (temporário — será desmarcado no Lab 8);
   - **Add current client IP address:** `Yes` (permite usar o Query editor do Portal).
4. Clique em **Review + create** > **Create**.

### 2. Aplicar o schema **ANTES** de ligar a aplicação no SQL

> **Obrigatório:** a aplicação assume que as tabelas-base já existem ao iniciar com `DB_PROVIDER=sqlserver`. Aplique `infra/sql/schema.sql` antes de alterar as variáveis do App Service.

1. Abra o banco **`imersao`** (recurso SQL database) > **Query editor (preview)**.
2. Faça login com o usuário/senha SQL criados acima.
3. Copie todo o conteúdo de `infra/sql/schema.sql` do repositório, cole no Query editor e clique em **Run**.
4. Confirme que as tabelas (`Products`, `Orders`, `OrderItems`, etc.) foram criadas e populadas com os 8 produtos do catálogo.

### 3. Conectar o App Service ao Azure SQL

1. Abra o **App Service** > **Settings > Environment variables** > **App settings**.
2. Adicione ou atualize exatamente estas variáveis (clique em **Apply** e **Confirm**):

   | Name | Value |
   |---|---|
   | `DB_PROVIDER` | `sqlserver` |
   | `AZURE_SQL_SERVER` | `<nome-curto-do-servidor>.database.windows.net` |
   | `AZURE_SQL_DATABASE` | `imersao` |
   | `AZURE_SQL_USER` | `<seu-usuario-sql>` |
   | `AZURE_SQL_PASSWORD` | `<sua-senha-sql-real>` *(digite direto nesta tela; **não deixe vazio**, senão a app falha ao iniciar)* |

3. Reinicie o App Service se o Portal não reiniciar automaticamente.
4. Valide:

   ```bash
   curl -fsS "https://<seu-default-domain>/api/health"
   ```

**Validação:** `/api/health` retorna `"database": "sqlserver"`. Crie um pedido de teste na UI e confirme o registro no Query editor (`SELECT TOP 5 * FROM Orders ORDER BY Id DESC;`).

---

## Lab 7 — Private Endpoint e Private DNS

**Objetivo:** criar um Private Endpoint para o Azure SQL dentro de `snet-dados` e integrá-lo à Private DNS Zone `privatelink.database.windows.net`.

### Passos no Portal

1. Abra o **SQL server** (o recurso *SQL server*, **não** o *SQL database*) > **Security > Networking** > aba **Private access** > **+ Create a private endpoint**.
2. Em **Basics**:
   - **Resource group:** `rg-imersao-arquitetoazure`;
   - **Name:** `pe-sql-imersao`;
   - **Region:** mesma região da `vnet-imersao` (`East US`).
3. Em **Resource**:
   - Confirme **Resource type** = `Microsoft.Sql/servers` e **Target sub-resource** = `sqlServer`.
4. Em **Virtual Network**:
   - **Virtual network:** `vnet-imersao`;
   - **Subnet:** `snet-dados` (`10.10.2.0/24`).
5. Em **DNS**:
   - **Integrate with private DNS zone:** `Yes`;
   - **Private DNS zone:** `(New) privatelink.database.windows.net` no RG `rg-imersao-arquitetoazure`.
6. Clique em **Review + create** > **Create**. Aguarde o status **Approved** em **Private access**.
7. **Onde conferir o link de DNS privado (recurso separado da VNet):**
   - Volte ao Resource Group `rg-imersao-arquitetoazure` e abra o recurso **Private DNS zone** chamado **`privatelink.database.windows.net`** (ele fica listado no RG — **não** dentro da aba da `vnet-imersao`).
   - No menu lateral da zona DNS, abra **DNS Management > Virtual network links** (ou **Settings > Virtual network links**).
   - Confirme o link para `vnet-imersao` com **Auto-registration = Disabled** e status **Completed**.

### Coletar identificadores do Dia 1 para o Dia 2 (Cloud Shell)

Rode este bloco read-only no Cloud Shell para anotar os nomes exatos que irão no `terraform.tfvars` (Lab 9):

```bash
RG="rg-imersao-arquitetoazure"
echo "=== VNet ==="
az network vnet list -g "$RG" --query "[].{name:name,location:location,prefixes:addressSpace.addressPrefixes}" -o json
echo "=== SQL Server (use apenas 'name', sem .database.windows.net) ==="
az sql server list -g "$RG" --query "[].{name:name,fqdn:fullyQualifiedDomainName,location:location}" -o table
echo "=== SQL Database ==="
SQL_SRV=$(az sql server list -g "$RG" --query "[0].name" -o tsv)
az sql db list -g "$RG" -s "$SQL_SRV" --query "[?name!='master'].name" -o tsv
echo "=== Private DNS Zone ==="
az network private-dns zone list -g "$RG" --query "[].name" -o tsv
```

---

## Lab 8 — VNet Integration do App Service

**Objetivo:** rotear o tráfego de saída do App Service para dentro da rede privada, alcançando o Azure SQL pelo Private Endpoint (IP `10.10.2.x`) na porta TCP `1433`.

### Caminho A — App Service e `vnet-imersao` na mesma região (padrão)

1. Abra o **App Service** > **Settings > Networking** > em **Outbound traffic configuration**, clique em **Virtual network integration** > **+ Add virtual network integration**.
2. Selecione **`vnet-imersao`** e a subnet **`snet-appservice-integration`** (`10.10.3.0/24`). Nunca escolha `snet-dados`.
3. Abra o NSG **`nsg-snet-aplicacao`** > **Settings > Inbound security rules** > **+ Add**:
   - **Source:** `IP Addresses` → `10.10.3.0/24`
   - **Source port ranges:** `*`
   - **Destination:** `IP Addresses` → `10.10.2.0/24`
   - **Service:** `Custom` | **Destination port ranges:** `1433` | **Protocol:** `TCP`
   - **Action:** `Allow` | **Priority:** `1003` | **Name:** `Allow-AppService-To-SQL-1433`

### Caminho B — Contingência: App Service em outra região (Global VNet Peering)

Se o seu App Service foi criado em outra região (ex.: `westus3`) por falta de quota B1 em `eastus`, o Portal mostrará **"None found"** em VNet Integration (pois a integração exige mesma região). Resolva pelo Cloud Shell (**Bash**) criando uma VNet local na região do App Service + Global Peering:

```bash
RG="rg-imersao-arquitetoazure"
WEBAPP_NAME="<nome-do-seu-webapp>"
APP_REGION="westus3" # ajuste para a regiao real do seu App Service

# 1. Criar VNet local (10.30.0.0/16 nao conflita com 10.10.0.0/16 nem com 10.224.0.0/12 do AKS)
az network vnet create -g "$RG" -n vnet-appservice -l "$APP_REGION" \
  --address-prefixes 10.30.0.0/16 \
  --subnet-name snet-appservice-integration \
  --subnet-prefixes 10.30.1.0/24

# 2. Delegar a subnet para o App Service e conectar a VNet Integration
az network vnet subnet update -g "$RG" --vnet-name vnet-appservice \
  -n snet-appservice-integration --delegations Microsoft.Web/serverFarms

az webapp vnet-integration add -g "$RG" -n "$WEBAPP_NAME" \
  --vnet vnet-appservice --subnet snet-appservice-integration

# 3. Criar Global VNet Peering bidirecional
VNET_IMERSAO_ID=$(az network vnet show -g "$RG" -n vnet-imersao --query id -o tsv)
VNET_APP_ID=$(az network vnet show -g "$RG" -n vnet-appservice --query id -o tsv)

az network vnet peering create -g "$RG" --vnet-name vnet-appservice \
  -n peer-app-to-imersao --remote-vnet "$VNET_IMERSAO_ID" --allow-vnet-access

az network vnet peering create -g "$RG" --vnet-name vnet-imersao \
  -n peer-imersao-to-app --remote-vnet "$VNET_APP_ID" --allow-vnet-access

# 4. Vincular vnet-appservice a Private DNS Zone (sem isso, SQL resolve IP publico!)
az network private-dns link vnet create -g "$RG" \
  -z privatelink.database.windows.net -n link-vnet-appservice \
  -v "$VNET_APP_ID" -e false

# 5. Liberar TCP 1433 no NSG da snet-dados a partir de 10.30.1.0/24
az network nsg rule create -g "$RG" --nsg-name nsg-snet-aplicacao \
  -n Allow-AppService-To-SQL-1433 --priority 1003 \
  --direction Inbound --access Allow --protocol Tcp \
  --source-address-prefixes 10.30.1.0/24 --source-port-ranges '*' \
  --destination-address-prefixes 10.10.2.0/24 --destination-port-ranges 1433

# 6. Reiniciar o Web App (causa alguns segundos de cold start)
az webapp restart -g "$RG" -n "$WEBAPP_NAME"
```

### Validação real do caminho privado (prova de fogo)

1. No Portal, abra o **App Service** > **Development Tools > SSH** > **Go**.
2. Execute:

   ```bash
   nslookup <nome-curto-do-servidor>.database.windows.net
   ```

   Deve aparecer o CNAME `privatelink.database.windows.net` resolvendo para um IP privado **`10.10.2.x`** (ex.: `10.10.2.4`).
3. **Fechar a exceção de serviços Azure no SQL Server (altamente recomendado):**
   - Abra o **SQL server** (não o banco) > **Security > Networking** > aba **Public access**.
   - Em **Exceptions**, **desmarque** *"Allow Azure services and resources to access this server"* (manter marcado libera porta 1433 para qualquer assinatura Azure!).
   - Mantenha **Selected networks** apenas com o seu IP pessoal (para continuar usando o Query editor) e clique em **Save**.
4. Volte ao site do App Service, verifique `/api/health` e crie um novo pedido. Se funcionar com a exceção desmarcada, o tráfego está 100% privado via Private Endpoint.

---

# Dia 2 — Cloud Shell, Terraform, ACR, AKS e IA

O Dia 2 segue o **Modelo A**:
- Os recursos do Dia 1 (RG, VNet, NSG, SQL, PE e Private DNS) são lidos via **`data` sources** — o Terraform **não** os recria nem os importa.
- **Fase 1 (Lab 10):** cria apenas ACR, AKS e a permissão `AcrPull`.
- **Fase 2 (Lab 11):** cria os 2 peerings de VNet, o link DNS da VNet do AKS e a regra NSG `Allow-AKS-To-SQL-1433`.

## Lab 9 — Preparação e plano Terraform

**Objetivo:** configurar `terraform.tfvars` sem segredos, validar o handoff com o Dia 1 e revisar o plano inicial (zero recursos criados).

### Passos no Cloud Shell (Bash)

1. Confirme a assinatura e acesse a pasta do Terraform:

   ```bash
   az account show
   cd ~/azureshop/infra/terraform
   cp terraform.tfvars.example terraform.tfvars
   ```

2. Edite `terraform.tfvars` usando o editor visual do Cloud Shell (`code terraform.tfvars`) ou `nano terraform.tfvars`:
   - `suffix`: 3 a 10 caracteres **minúsculos alfanuméricos** (ex.: `"rsr28"` — sem hífen, espaço ou `#`);
   - `portal_sql_server_name`: nome curto do SQL Server do Lab 6 (**sem** `.database.windows.net`);
   - `portal_sql_database_name`: nome real do banco (ex.: `"imersao"`);
   - Mantenha as flags da Fase 1 e Fase 2 desabilitadas e vazias:

     ```hcl
     deploy_acr                      = false
     deploy_aks                      = false
     enable_aks_private_connectivity = false
     aks_node_resource_group         = ""
     aks_vnet_name                   = ""
     aks_vnet_address_prefixes       = []
     ```

   *(Nunca coloque senhas em `terraform.tfvars`.)*

3. Inicialize, valide formatação/sintaxe e gere o plano inicial:

   ```bash
   terraform init -backend=false
   terraform fmt -check
   terraform validate
   terraform plan -out=tfplan-inicial
   terraform show -no-color tfplan-inicial
   ```

**Validação:** todos os `data` sources do Dia 1 resolvem sem erro e o plano termina com **`No changes. Your infrastructure matches the configuration.`**

> **Dica:** se `data.azurerm_mssql_database.portal` falhar com *"Database was not found"*, confira o nome exato do banco com `az sql db list -g rg-imersao-arquitetoazure -s <servidor> --query "[].name" -o tsv`.

---

## Lab 10 — ACR e AKS: fase 1

**Objetivo:** provisionar o Azure Container Registry (ACR), o cluster AKS (com OIDC Issuer e Workload Identity habilitados) e a role `AcrPull`.

### Passos no Cloud Shell (Bash)

1. Em `infra/terraform/terraform.tfvars`, habilite a Fase 1:

   ```hcl
   deploy_acr = true
   deploy_aks = true
   enable_aks_private_connectivity = false
   ```

2. Gere e revise o plano:

   ```bash
   terraform plan -out=tfplan-fase1
   terraform show -no-color tfplan-fase1
   ```

   Confirme que o plano mostra **exatamente 3 recursos a adicionar** (`ACR`, `AKS` e `azurerm_role_assignment.aks_acr_pull`) e nenhum recurso do Dia 1.

3. Aplique o plano:

   ```bash
   terraform apply tfplan-fase1
   ```

   > **Bloqueio comum (`Standard_B4ms is not allowed in your subscription in location 'eastus'`):**  
   > Se o ACR for criado mas o AKS falhar por restrição de SKU na sua assinatura, troque `aks_node_size` no `terraform.tfvars` por uma SKU permitida (ex.: `"Standard_D2as_v4"` ou `"Standard_D2s_v4"`), gere novamente `terraform plan -out=tfplan-fase1` (mostrará `2 to add`, pois o ACR já existe no state) e rode `terraform apply tfplan-fase1`.

4. Configure o `kubectl` usando o próprio output do Terraform e valide os nós:

   ```bash
   terraform output
   $(terraform output -raw aks_get_credentials) --overwrite-existing
   kubectl get nodes
   ```

**Validação:** ACR e AKS provisionados com sucesso, `kubectl get nodes` exibindo nó em status `Ready`.

---

## Lab 11 — Peering, DNS e NSG: fase 2

**Objetivo:** conectar a VNet gerenciada do AKS à `vnet-imersao` via peering, vincular o Private DNS e liberar TCP `1433` no NSG.

### Passos no Cloud Shell (Bash)

1. Colete o Resource Group gerenciado (`MC_...`), o nome e o **CIDR real** da VNet do AKS (use `-o json`, pois `-o table` omite arrays como `addressPrefixes`):

   ```bash
   cd ~/azureshop/infra/terraform
   AKS_NODE_RG=$(terraform output -raw aks_node_resource_group)
   echo "aks_node_resource_group = $AKS_NODE_RG"

   az network vnet list \
     --resource-group "$AKS_NODE_RG" \
     --query '[].{name:name,prefixes:addressSpace.addressPrefixes}' \
     -o json
   ```

2. Confira também quais prioridades já estão ocupadas no `nsg-snet-aplicacao` (para garantir que `1004` está livre):

   ```bash
   az network nsg rule list \
     --resource-group rg-imersao-arquitetoazure \
     --nsg-name nsg-snet-aplicacao \
     --query '[].{name:name,priority:priority,direction:direction}' \
     -o table
   ```

3. Preencha a Fase 2 no `terraform.tfvars` com os valores reais retornados acima (ex.: `10.224.0.0/12`):

   ```hcl
   enable_aks_private_connectivity = true
   aks_node_resource_group         = "<MC_...>"
   aks_vnet_name                   = "<aks-vnet-...>"
   aks_vnet_address_prefixes       = ["<CIDR-real-da-VNet-AKS>"]
   ```

4. Gere, revise e aplique o plano:

   ```bash
   terraform plan -out=tfplan-fase2
   terraform show -no-color tfplan-fase2
   ```

   O plano deve adicionar exatamente **4 recursos**:
   - `peer-imersao-to-aks-<sufixo>`
   - `peer-aks-to-imersao-<sufixo>`
   - `link-aks-vnet-<sufixo>` na Private DNS Zone
   - regra NSG `Allow-AKS-To-SQL-1433`

   ```bash
   terraform apply tfplan-fase2
   ```

### Validação de rede a partir de dentro do AKS (recomendado)

Garanta que o namespace `azure-shop` exista antes de subir o pod de teste `netcheck`:

```bash
kubectl apply -f ../../infra/k8s/namespace.yaml

SQL_FQDN="<nome-curto-do-servidor>.database.windows.net"

kubectl -n azure-shop run netcheck --image=busybox:1.36 --restart=Never -- sleep 300
kubectl -n azure-shop wait --for=condition=Ready pod/netcheck --timeout=90s
kubectl -n azure-shop exec netcheck -- nslookup "$SQL_FQDN"
kubectl -n azure-shop exec netcheck -- nc -zvw5 "$SQL_FQDN" 1433
kubectl -n azure-shop delete pod netcheck --ignore-not-found
```

**Validação:** `nslookup` resolve para `10.10.2.x` e `nc` confirma porta `1433` aberta (`open`).

---

## Lab 12 — Build e publicação no AKS

**Objetivo:** construir a imagem Docker no ACR, criar os segredos SQL com segurança no cluster e publicar a AzureShop no AKS com 2 réplicas e LoadBalancer.

### 1. Aplicar Namespace, ConfigMap e ServiceAccount

No Cloud Shell (**Bash**), na raiz do repositório (`cd ~/azureshop`):

```bash
kubectl apply -f infra/k8s/namespace.yaml
kubectl apply -f infra/k8s/configmap.yaml
kubectl apply -f infra/k8s/serviceaccount.yaml
```

### 2. Criar o Secret do Azure SQL (sem salvar senha em arquivo)

Digite a senha SQL de forma interativa (sem aspas — os caracteres não aparecem enquanto você digita):

```bash
SQL_SERVER="<nome-curto-do-servidor>.database.windows.net"
SQL_DATABASE="imersao"
SQL_USER="<seu-usuario-sql>"

read -rsp "Digite a senha do Azure SQL e pressione Enter: " SQL_PASS; echo

kubectl -n azure-shop create secret generic azure-shop-secrets \
  --from-literal=sql-server="$SQL_SERVER" \
  --from-literal=sql-database="$SQL_DATABASE" \
  --from-literal=sql-user="$SQL_USER" \
  --from-literal=sql-password="$SQL_PASS" \
  --dry-run=client -o yaml | kubectl apply -f -

unset SQL_PASS
```

### 3. Build e push da imagem para o ACR

Defina o nome do ACR (sem `.azurecr.io`) e uma tag imutável:

```bash
ACR_NAME="acrimersao<seu-sufixo>"
IMAGE_TAG="v1"
```

#### Caminho padrão — ACR Tasks (`az acr build`)

```bash
az acr build \
  --registry "$ACR_NAME" \
  --image "azure-shop:$IMAGE_TAG" \
  --file Dockerfile \
  .
```

#### Contingência — `TasksOperationsNotAllowed` (Build in-cluster com Kaniko no AKS)

Assinaturas **Free/Trial/Student/Sponsorship** bloqueiam ACR Tasks (`TasksOperationsNotAllowed`). Como o Cloud Shell não tem daemon Docker, você pode construir e enviar a imagem diretamente de dentro do AKS usando um pod temporário **Kaniko**:

```bash
GIT_REPO_URL="github.com/<SEU-USUARIO>/azureshop.git"

# 1. Obter token de push do ACR e criar secret temporario
ACR_TOKEN=$(az acr login --name "$ACR_NAME" --expose-token --query accessToken -o tsv)

kubectl -n azure-shop create secret docker-registry acr-push-secret \
  --docker-server="${ACR_NAME}.azurecr.io" \
  --docker-username="00000000-0000-0000-0000-000000000000" \
  --docker-password="$ACR_TOKEN" \
  --dry-run=client -o yaml | kubectl apply -f -

unset ACR_TOKEN

# 2. Executar o pod Kaniko lendo o repositorio do seu fork e enviando para o ACR
cat <<EOF | kubectl apply -f -
apiVersion: v1
kind: Pod
metadata:
  name: kaniko-build
  namespace: azure-shop
spec:
  restartPolicy: Never
  containers:
    - name: kaniko
      image: gcr.io/kaniko-project/executor:v1.23.2
      args:
        - "--dockerfile=Dockerfile"
        - "--context=git://${GIT_REPO_URL}#refs/heads/main"
        - "--destination=${ACR_NAME}.azurecr.io/azure-shop:${IMAGE_TAG}"
      volumeMounts:
        - name: docker-config
          mountPath: /kaniko/.docker
  volumes:
    - name: docker-config
      secret:
        secretName: acr-push-secret
        items:
          - key: .dockerconfigjson
            path: config.json
EOF

# 3. Acompanhar o build ate finalizar (Succeeded)
kubectl -n azure-shop logs -f pod/kaniko-build

# 4. Limpar o pod e o secret temporario
kubectl -n azure-shop delete pod kaniko-build --ignore-not-found
kubectl -n azure-shop delete secret acr-push-secret --ignore-not-found
```

### 4. Substituir placeholders e publicar o Deployment e o Service

Nunca aplique `infra/k8s/deployment.yaml` direto (ele contém os placeholders `ACR_NAME` e `IMAGE_TAG`). Gere o manifesto em `/tmp`:

```bash
mkdir -p /tmp/azure-shop-manifests
sed \
  -e "s|ACR_NAME|$ACR_NAME|g" \
  -e "s|IMAGE_TAG|$IMAGE_TAG|g" \
  infra/k8s/deployment.yaml \
  > /tmp/azure-shop-manifests/deployment.yaml

kubectl apply -f /tmp/azure-shop-manifests/deployment.yaml
kubectl apply -f infra/k8s/service.yaml
kubectl -n azure-shop rollout status deployment/azure-shop --timeout=5m
kubectl -n azure-shop get pods,service
```

### 5. Validar a aplicação no AKS

Pegue o `EXTERNAL-IP` retornado pelo `kubectl -n azure-shop get service`:

```bash
EXTERNAL_IP=$(kubectl -n azure-shop get service azure-shop -o jsonpath='{.status.loadBalancer.ingress[0].ip}')
curl -fsS "http://$EXTERNAL_IP/api/health"
curl -fsS "http://$EXTERNAL_IP/api/products"
```

> **Atenção:** o Service LoadBalancer expõe **HTTP na porta 80** (`http://<EXTERNAL-IP>`). Se o navegador tentar redirecionar automaticamente para `https://`, corrija manualmente para `http://`.

*(Opcional — URL amigável gratuita)*: você pode dar um DNS público ao LoadBalancer sem custo extra:

```bash
kubectl -n azure-shop annotate service azure-shop \
  service.beta.kubernetes.io/azure-dns-label-name="azureshop-<seu-sufixo>" \
  --overwrite
# Acesso: http://azureshop-<seu-sufixo>.eastus.cloudapp.azure.com
```

**Validação:** 2 réplicas `Running` (`1/1`), `/api/health` retornando `{"status":"ok","database":"sqlserver","ai":false}` e checkout funcionando pela URL do AKS.

---

## Lab 13 — Azure AI Foundry com configuração segura

**Objetivo:** provisionar o recurso Azure OpenAI com um modelo que possua quota real na assinatura e integrá-lo ao AKS usando **Workload Identity (Entra ID)** — sem nenhuma API key.

> **Importante:** o código em `src/ai/client.js` faz chamadas reais ao Azure OpenAI usando `DefaultAzureCredential` (não há modo `demo-local` neste repositório). Além disso, `src/ai/client.js` envia `max_tokens` e `temperature: 0.5`, que são aceitos pela família `gpt-4.1-*` / `gpt-4o-*`, mas rejeitados por modelos de raciocínio `gpt-5*`.

### 1. Verificar provider e quotas disponíveis na região

No Cloud Shell (**Bash**):

```bash
RG="rg-imersao-arquitetoazure"
LOCATION="eastus"

# Confirmar se o provider esta registrado
az provider show --namespace Microsoft.CognitiveServices --query registrationState -o tsv
# Se retornar NotRegistered: az provider register --namespace Microsoft.CognitiveServices

# Listar apenas modelos com quota > 0 na sua assinatura/regiao
az cognitiveservices usage list --location "$LOCATION" \
  --query "[?limit > \`0\`].{name:name.value,current:currentValue,limit:limit}" \
  -o table
```

Escolha um modelo com **quota > 0** e ativo (por exemplo, `OpenAI.GlobalStandard.gpt4.1-mini`).
> **Armadilhas conhecidas:** `gpt-4o-mini` (`2024-07-18`) falha com `ServiceModelDeprecating`, e `gpt-4.1-nano` frequentemente vem com quota `0/0` em `eastus`. Sempre confira o comando de `usage list` acima antes de criar o deployment.

### 2. Criar recurso Azure OpenAI e o Deployment do modelo

> `--custom-domain` é **obrigatório** para autenticação via Microsoft Entra ID / Workload Identity.

```bash
OPENAI_NAME="oai-azureshop-<seu-sufixo>"
DEPLOYMENT_NAME="gpt-4.1-mini"

az cognitiveservices account create \
  --resource-group "$RG" \
  --name "$OPENAI_NAME" \
  --location "$LOCATION" \
  --kind OpenAI \
  --sku S0 \
  --custom-domain "$OPENAI_NAME"

az cognitiveservices account deployment create \
  --resource-group "$RG" \
  --name "$OPENAI_NAME" \
  --deployment-name "$DEPLOYMENT_NAME" \
  --model-name "gpt-4.1-mini" \
  --model-version "2025-04-14" \
  --model-format OpenAI \
  --sku-name "GlobalStandard" \
  --sku-capacity 10

# Confirmar estado Succeeded e capturar o endpoint
az cognitiveservices account deployment show \
  --resource-group "$RG" --name "$OPENAI_NAME" --deployment-name "$DEPLOYMENT_NAME" \
  --query properties.provisioningState -o tsv

OPENAI_ENDPOINT=$(az cognitiveservices account show \
  --resource-group "$RG" --name "$OPENAI_NAME" --query properties.endpoint -o tsv)
echo "Endpoint: $OPENAI_ENDPOINT"
```

### 3. Configurar Workload Identity + RBAC (sem API key)

```bash
IDENTITY_NAME="id-azureshop-ai-<seu-sufixo>"
AKS_NAME="aks-imersao-<seu-sufixo>"

# 1. Criar User-Assigned Managed Identity
az identity create --resource-group "$RG" --name "$IDENTITY_NAME" --location "$LOCATION"

IDENTITY_PRINCIPAL_ID=$(az identity show -g "$RG" -n "$IDENTITY_NAME" --query principalId -o tsv)
IDENTITY_CLIENT_ID=$(az identity show -g "$RG" -n "$IDENTITY_NAME" --query clientId -o tsv)
AKS_OIDC_ISSUER=$(az aks show -g "$RG" -n "$AKS_NAME" --query oidcIssuerProfile.issuerUrl -o tsv)

# 2. Criar Federated Credential vinculada a ServiceAccount azure-shop-ai
az identity federated-credential create \
  --resource-group "$RG" \
  --identity-name "$IDENTITY_NAME" \
  --name azure-shop-ai \
  --issuer "$AKS_OIDC_ISSUER" \
  --subject system:serviceaccount:azure-shop:azure-shop-ai \
  --audiences api://AzureADTokenExchange

# 3. Atribuir o papel Cognitive Services OpenAI User no escopo do recurso OpenAI
OPENAI_RESOURCE_ID=$(az cognitiveservices account show -g "$RG" -n "$OPENAI_NAME" --query id -o tsv)

az role assignment create \
  --assignee-object-id "$IDENTITY_PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal \
  --role "Cognitive Services OpenAI User" \
  --scope "$OPENAI_RESOURCE_ID"
```

### 4. Anotar a ServiceAccount e habilitar a IA no Deployment

```bash
kubectl -n azure-shop annotate serviceaccount azure-shop-ai \
  azure.workload.identity/client-id="$IDENTITY_CLIENT_ID" \
  --overwrite

kubectl -n azure-shop set env deployment/azure-shop \
  AI_ENABLED=true \
  AI_MODE=azure-openai \
  AZURE_OPENAI_ENDPOINT="$OPENAI_ENDPOINT" \
  AZURE_OPENAI_DEPLOYMENT="$DEPLOYMENT_NAME" \
  AZURE_OPENAI_API_VERSION="2024-10-21"

kubectl -n azure-shop rollout status deployment/azure-shop --timeout=5m
```

### 5. Validar recomendações, identidade e métricas

```bash
EXTERNAL_IP=$(kubectl -n azure-shop get service azure-shop -o jsonpath='{.status.loadBalancer.ingress[0].ip}')

# 1. Confirmar ai: true no health check
curl -fsS "http://$EXTERNAL_IP/api/health"

# 2. Testar recomendacao real sem dados pessoais
curl -fsS -X POST "http://$EXTERNAL_IP/api/ai/recommendations" \
  -H "Content-Type: application/json" \
  -d '{"interest":"quero estudar arquitetura Azure e certificacao"}'

# 3. Confirmar que o pod usa Workload Identity (sem AZURE_OPENAI_API_KEY)
POD=$(kubectl -n azure-shop get pods -l app=azure-shop -o jsonpath='{.items[0].metadata.name}')
kubectl -n azure-shop exec "$POD" -- env | grep -E 'AZURE_CLIENT_ID|AZURE_FEDERATED_TOKEN_FILE|AZURE_OPENAI'
```

**Validação:** `/api/health` retorna `"ai": true`, `POST /api/ai/recommendations` recomenda produtos reais do catálogo SQL, o pod exibe `AZURE_CLIENT_ID` e `AZURE_FEDERATED_TOKEN_FILE` sem `AZURE_OPENAI_API_KEY`, e as métricas (`TotalCalls`, `ProcessedPromptTokens`, `GeneratedTokens`, `Latency`) aparecem no recurso OpenAI em **Monitoring > Metrics**.

---

## Matriz de aceite por Lab

| Lab | Pré-requisito | Ação principal | Evidência de sucesso | Falha comum |
|---|---|---|---|---|
| 1 | Assinatura/RBAC | Portal: RG e 3 tags | RG na região escolhida + Activity Log | RBAC/Policy |
| 2 | Lab 1 | Portal: VNet, 3 subnets, delegação, NSG | Prefixos sem sobreposição + NSG sem Inbound | Subnet sem delegação |
| 3 | Labs 1–2 | Portal: VM Ubuntu, SSH `/32`, Node 22 | `npm test` + `curl` local OK | `SkuNotAvailable` / IP errado |
| 4 | Fork + VS Code | Revisão PaaS + `npm test` + `git push` | Diff revisado, 16/16 testes OK | Push sem permissão (falta fork) |
| 5 | Lab 4 | Portal: App Service B1 + ZipDeploy | `/api/health` 200 OK + catálogo/checkout | `dotenv` ausente / Kudu 502 (Oryx) |
| 6 | Lab 5 | Portal: SQL + `schema.sql` + App Settings | `/api/health` com `database: "sqlserver"` | Schema não aplicado / senha vazia |
| 7 | Labs 2 e 6 | Portal: Private Endpoint + Private DNS | PE Approved + link na zona `privatelink` | Olhar na VNet em vez da DNS Zone |
| 8 | Lab 7 | VNet Integration (ou Global Peering) + NSG | `nslookup` → `10.10.2.x` + pedido sem exceção Azure | Regiões diferentes ("None found") |
| 9 | Dia 1 completo | Cloud Shell: `terraform plan` inicial | Data sources OK, `No changes` | `suffix` inválido / nome do DB errado |
| 10 | Lab 9 | Terraform Fase 1: ACR + AKS + `AcrPull` | `kubectl get nodes` → `Ready` | `Standard_B4ms` bloqueada |
| 11 | Lab 10 | Terraform Fase 2: Peering + DNS + NSG | `netcheck`: `nslookup` privado + TCP 1433 `open` | `-o table` omitindo CIDRs |
| 12 | Lab 11 | Build (ACR ou Kaniko) + Secrets + Rollout | 2/2 pods `Running` + LoadBalancer HTTP 80 | `TasksOperationsNotAllowed` no ACR |
| 13 | Lab 12 | OpenAI + Workload Identity + RBAC | `/api/health` `ai: true` + recomendação sem API key | Modelo depreciado / quota zero |

---

## Troubleshooting e cleanup

### Problemas comuns e soluções testadas

| Sintoma | Causa provável | Correção |
|---|---|---|
| `Cannot find module 'dotenv'` no App Service | ZIP enviado sem `node_modules` e `SCM_DO_BUILD_DURING_DEPLOYMENT=false` | Instale `node_modules` no Cloud Shell, inclua no ZIP e use `WEBSITE_RUN_FROM_PACKAGE=1` (Lab 5). |
| Kudu `HTTP 502` durante `Running oryx build...` | `node-gyp` compilando `better-sqlite3` estoura memória do plano `B1` | Use `npm ci --omit=dev --ignore-scripts`, `WEBSITE_RUN_FROM_PACKAGE=1` e `ENABLE_ORYX_BUILD=false`. |
| `az webapp deploy` trava em `Starting the site...` | Polling síncrono da CLI mesmo com o site já no ar | Use `--async true` e valide diretamente com `curl /api/health`. |
| VNet Integration mostra `"None found"` | App Service e `vnet-imersao` estão em regiões diferentes | Siga o **Caminho B (Global VNet Peering)** no Lab 8. |
| `terraform plan` falha em `suffix` | Sufixo com caractere inválido (`#`, `-`) ou tamanho fora de 3–10 | Use apenas `a-z` e `0-9` (ex.: `"rsr28"`). |
| `Standard_B4ms is not allowed in your subscription` | Restrição regional de SKU no AKS | Troque `aks_node_size` para `"Standard_D2as_v4"` ou `"Standard_D2s_v4"`. |
| `az network vnet list -o table` não mostra o CIDR | `-o table` omite campos do tipo array | Use `-o json` conforme o Lab 11. |
| `TasksOperationsNotAllowed` no `az acr build` | ACR Tasks bloqueado em assinaturas Free/Trial/Student | Use o build in-cluster com **Kaniko** no AKS (Lab 12). |
| `ServiceModelDeprecating` ou `InsufficientQuota` no OpenAI | Modelo aposentado (`gpt-4o-mini` 2024-07-18) ou quota `0/0` | Consulte `az cognitiveservices usage list --location eastus` e use um modelo ativo com quota (ex.: `gpt-4.1-mini` `GlobalStandard`). |
| `OpenAI.S0.AccountCount` esgotado ao recriar | Recurso OpenAI apagado fica em soft-delete ocupando a quota `1/1` | Execute `az cognitiveservices account purge` antes de recriar (ver Cleanup abaixo). |

### Cleanup completo (evitar cobrança após o workshop)

Execute no Cloud Shell (**Bash**) somente quando terminar todos os labs e tiver certeza de que não precisa mais do ambiente:

```bash
RG="rg-imersao-arquitetoazure"
OPENAI_NAME="oai-azureshop-<seu-sufixo>"
LOCATION="eastus"

# 1. OBRIGATORIO antes de apagar o RG: deletar e dar PURGE no Azure OpenAI
#    (evita ficar preso no limite 1/1 de OpenAI.S0.AccountCount por soft-delete)
az cognitiveservices account delete -g "$RG" -n "$OPENAI_NAME"
az cognitiveservices account purge -g "$RG" -n "$OPENAI_NAME" -l "$LOCATION"

# 2. Remover manifestos temporarios locais
rm -rf /tmp/azure-shop-manifests ../azureshop.zip

# 3. Apagar o Resource Group inteiro (remove VM, VNet, vnet-appservice, App Service, SQL, PE, DNS, ACR e AKS)
az group delete --name "$RG" --yes --no-wait
```

Acompanhe a remoção no Portal em **Resource groups** até `rg-imersao-arquitetoazure` desaparecer (e confirme que o RG gerenciado `MC_rg-imersao-arquitetoazure_...` do AKS também foi removido automaticamente).

---

## Referências oficiais

- [Portal da Imersão Arquiteto Azure (High Expert)](https://imersaoarquitetoazure-ed7-app.highexpert.com.br/)
- [Portal do Azure](https://portal.azure.com/)
- [Azure Cloud Shell](https://learn.microsoft.com/azure/cloud-shell/overview)
- [App Service no Linux (Node.js)](https://learn.microsoft.com/azure/app-service/quickstart-nodejs)
- [VNet Integration do App Service](https://learn.microsoft.com/azure/app-service/overview-vnet-integration)
- [Azure SQL com Private Endpoint](https://learn.microsoft.com/azure/azure-sql/database/private-endpoint-overview)
- [DNS para Private Endpoint](https://learn.microsoft.com/azure/private-link/private-endpoint-dns)
- [Azure Kubernetes Service (AKS)](https://learn.microsoft.com/azure/aks/)
- [AKS Workload Identity](https://learn.microsoft.com/azure/aks/workload-identity-overview)
- [Terraform AzureRM Provider](https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs)
