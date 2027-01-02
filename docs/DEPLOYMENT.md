# Azure deployment

Financial Intelligence Agent is deployed as a static Next.js frontend and a
containerized Python backend on Microsoft Azure. This guide records the
validated configuration and the manual deployment workflow. It is not an
automated CI/CD pipeline or a guarantee of production capacity.

**Live demo:** [Financial Intelligence Agent](https://lively-glacier-0cecee500.3.azurestaticapps.net)

## 1. Architecture and resource inventory

| Resource | Deployed configuration |
|---|---|
| Resource group | `rg-financial-intelligence-agent` |
| Container Apps environment | `cae-financial-intelligence-korea`, Korea Central, WorkloadProfiles mode |
| Container App | `ca-financial-intelligence-agent`, Consumption profile |
| Backend image | `ghcr.io/dipankar-datasci/financial-intelligence-agent:v0.1.1` |
| API container | `api-server`, 1 vCPU, 2 GiB, port 8001 |
| MCP container | `mcp-server`, 1 vCPU, 2 GiB, port 8000 |
| Replica limits | Minimum 0, maximum 1 |
| HTTP scale target | 5 concurrent requests (not an admission-control limit) |
| Static Web App | `swa-financial-intelligence-agent`, East Asia, Free SKU |

The two backend containers share the replica's network namespace and can
communicate over localhost. Only FastAPI is publicly exposed through HTTPS.
The MCP server does not have its own public ingress. Each container has its
own packaged copy of the financial snapshot and model files.

The image uses Python 3.11, CPU inference, a non-root runtime user, preloaded
embedding and reranking models, and offline Hugging Face runtime settings.
The snapshot contains 4,879 document chunks and 6,210 XBRL facts from five
companies. ChromaDB, BM25 and SQLite are packaged with the image; a separate
managed database is not required for this read-oriented snapshot.

## 2. Prerequisites and secrets

- Docker with Linux containers, Python 3.11, Node.js and npm.
- A valid Gemini API credential and SEC contact email for ingestion.
- An Azure subscription with permission to create the resources.
- A private GHCR package and authorization to publish and pull its images.
- Azure CLI and the Container Apps extension, plus PyYAML for the deployment
  template rendering example.

Keep the local `.env`, registry tokens, Gemini key, SWA deployment token,
and any populated deployment template out of version control. The
repository's [template](../azure/containerapp.yaml) must contain placeholders
only for secrets. Use a package-write credential for publishing images
and a separate read-only package credential for Azure image pulls. Revoke
and replace any exposed credentials. Never embed the Gemini key in the
Next.js bundle.

Commands below use PowerShell locally and Bash in Azure Cloud Shell.
Adjust resource names, image owner, region and frontend origin when
deploying to another account. Do not recreate resources that already exist.

## 3. Build and validate the backend locally

Follow the [README](../README.md) to configure `.env` and build the local
financial indexes. Generated databases are excluded from Git, so they must
be prepared before building the Docker image.

From the project root in PowerShell:

```powershell
Test-Path data/chroma_db/chroma.sqlite3
Test-Path data/facts.sqlite
Test-Path data/bm25_index.pkl

docker compose config --quiet
docker compose build mcp-server
docker compose up -d --no-build
docker compose ps
Invoke-RestMethod http://127.0.0.1:8001/health
```

All file checks should be true. Wait for the services to initialize if the
first health request fails. Compose uses a private bridge network; the API
connects to `http://mcp-server:8000/mcp` and publishes only
`127.0.0.1:8001` on the host. Do not print the fully rendered Compose
configuration when it contains credentials.

Run the backend and frontend test suites as described in the README before
publishing a new release. Validate a representative JSON query, SSE stream,
follow-up, and direct fallback. A stopped MCP server may leave the Compose
API health check unhealthy even when direct fallback is working.

Stop the local containers when finished:

```powershell
docker compose down
```

## 4. Publish a versioned backend image

From PowerShell, after a successful build, choose a new release tag. The
initial deployed security-hardened image is `v0.1.1`; do not overwrite
existing release tags for unrelated builds.

```powershell
$image = "ghcr.io/YOUR_GITHUB_USERNAME/financial-intelligence-agent:YOUR_RELEASE_TAG"

docker login ghcr.io -u YOUR_GITHUB_USERNAME
docker tag financial-intelligence-agent:local $image
docker push $image
```

Enter the authorized package-write token at the password prompt. Verify the
push and record the image digest printed by the registry. The first image
upload can be large: the recorded backend image occupied about 3.75 GB
locally with approximately 896 MB of compressed content. Later uploads
can reuse unchanged layers.

Update both image references in `azure/containerapp.yaml` to the intended
release before deploying. For the existing deployment, both references
are `v0.1.1`. Keep the registry credentials separate from the image.

## 5. Azure infrastructure (first deployment only)

In Azure Cloud Shell (Bash), select your own subscription. The recorded
deployment used Azure for Students.

```bash
az account set --subscription "Azure for Students"

az provider register --namespace Microsoft.App --wait
az provider register --namespace Microsoft.Web --wait
az provider register --namespace Microsoft.Insights --wait
az extension add --name containerapp --upgrade
```

Check the subscription's region policy and service availability before
creating resources. The recorded student subscription allowed Korea Central
for Container Apps and East Asia for Static Web Apps. A resource group can
have a different metadata location from its resources.

```bash
RG=rg-financial-intelligence-agent
ENV=cae-financial-intelligence-korea
APP=ca-financial-intelligence-agent
SWA=swa-financial-intelligence-agent

az group create --name "$RG" --location centralindia

az containerapp env create \
  --name "$ENV" --resource-group "$RG" \
  --location koreacentral \
  --environment-mode WorkloadProfiles \
  --logs-destination none

az staticwebapp create \
  --name "$SWA" --resource-group "$RG" \
  --location eastasia --sku Free
```

The recorded CLI exposed `--environment-mode` as a preview option.
Review `az containerapp env create --help` on the installed version.
The environment must support two containers per replica: Express mode
rejected the multi-container template in the recorded deployment.
Use a Consumption workload profile within a WorkloadProfiles environment.

Check the environment and frontend hostname:

```bash
az containerapp env show -n "$ENV" -g "$RG" \
  --query '{State:properties.provisioningState,Mode:properties.environmentMode,Profiles:properties.workloadProfiles}' -o json

az staticwebapp show -n "$SWA" -g "$RG" \
  --query '{Hostname:defaultHostname,SKU:sku.name}' -o table
```

Set the exact HTTPS frontend origin in the template's `FRONTEND_ORIGINS`.
When reproducing the deployment, also update the image owner, image tag,
registry username, app name and region if they differ from the example.
Maintain HTTPS-only ingress on port 8001. Inside the replica the MCP URL
uses localhost rather than the Docker Compose service hostname.

## 6. Deploy the backend using the YAML template

Upload the **unpopulated** `azure/containerapp.yaml` to Azure Cloud Shell
as `~/containerapp.yaml`. Verify the image references, origin and region
before proceeding. Keep all secret values out of the source template.

The following is a reusable rendering example. Select `create` when there is
no existing Container App, or `update` when deliberately deploying a new
revision. This example reproduces the placeholder-substitution approach of
the manual deployment; it has not itself been executed as a single script
against the live subscription. Confirm that the installed CLI supports
`--yaml` for the chosen operation.

```bash
(
  set +x
  set -e
  umask 077

  RG=rg-financial-intelligence-agent
  ENV=cae-financial-intelligence-korea
  APP=ca-financial-intelligence-agent
  ACTION=update # Change to create for a first deployment only.

  python3 -c 'import yaml'
  export AZURE_ENVIRONMENT_ID
  AZURE_ENVIRONMENT_ID=$(az containerapp env show -n "$ENV" -g "$RG" --query id -o tsv)

  read -r -s -p "GitHub read-only package token: " GHCR_PULL_TOKEN
  echo
  read -r -s -p "Gemini API key: " GEMINI_API_KEY
  echo
  export GHCR_PULL_TOKEN GEMINI_API_KEY

  TMP=$(mktemp)
  trap 'rm -f -- "$TMP"' EXIT

  python3 - "$HOME/containerapp.yaml" "$TMP" <<'PY'
import os
import sys
import yaml

names = ("AZURE_ENVIRONMENT_ID", "GHCR_PULL_TOKEN", "GEMINI_API_KEY")
values = {"__" + name + "__": os.environ[name] for name in names}
if any(not value for value in values.values()):
    raise SystemExit("Missing deployment configuration.")

def replace(node):
    if isinstance(node, dict):
        return {key: replace(value) for key, value in node.items()}
    if isinstance(node, list):
        return [replace(value) for value in node]
    if isinstance(node, str):
        return values.get(node, node)
    return node

with open(sys.argv[1], encoding="utf-8") as f:
    config = yaml.safe_load(f)
config = replace(config)

with open(sys.argv[2], "w", encoding="utf-8") as f:
    yaml.safe_dump(config, f, sort_keys=False)
PY

  unset GHCR_PULL_TOKEN GEMINI_API_KEY

  az containerapp "$ACTION" \
    --name "$APP" --resource-group "$RG" \
    --yaml "$TMP" \
    --query '{Name:name,State:properties.provisioningState,Revision:properties.latestRevisionName}' \
    --output table
)
```

The temporary rendered file contains credentials and is removed on normal
subshell exit. Do not enable shell tracing, display the file, use debug
logging, or upload the rendered YAML to GitHub. Abrupt termination can
prevent cleanup; verify that no populated files remain in the shell.
Cloud Shell is ephemeral unless persistent storage was configured.

After deployment, verify that the latest revision and latest ready revision
match before testing the public endpoint. Set resource names again if the
first-deployment section was skipped or the Cloud Shell session was restarted:

```bash
RG=rg-financial-intelligence-agent
APP=ca-financial-intelligence-agent
SWA=swa-financial-intelligence-agent

az containerapp show -n "$APP" -g "$RG" \
  --query '{Latest:properties.latestRevisionName,Ready:properties.latestReadyRevisionName,FQDN:properties.configuration.ingress.fqdn}' -o table
```

Wait if the new revision is still activating. A previous revision may
continue serving requests during rollout in single-revision mode.
The recorded CORS check returned HTTP 400 during activation of the new
revision and returned HTTP 200 once the new revision became ready.

## 7. Deploy the static frontend

Retrieve the public HTTPS hostname from the Container App. On the local
computer, set the frontend API base URL during the build:

```powershell
cd web
npm ci

$env:NEXT_PUBLIC_API_BASE_URL = "https://YOUR_CONTAINER_APP_FQDN"
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
    if (-not (Test-Path out/index.html)) { throw "Static export missing." }

    $match = Get-ChildItem out -Recurse -File -Filter *.js |
        Select-String -SimpleMatch $env:NEXT_PUBLIC_API_BASE_URL -List |
        Select-Object -First 1

    if (-not $match) { throw "Expected API URL not found in build output." }
}
finally {
    Remove-Item Env:\NEXT_PUBLIC_API_BASE_URL -ErrorAction SilentlyContinue
}
```

The recorded backend hostname is
`ca-financial-intelligence-agent.lemonrock-c8427921.koreacentral.azurecontainerapps.io`.
Use your own hostname for another deployment.

The tested SWA CLI version was 2.1.0. Use an isolated npm cache if the
default cache reports a lock error on Windows:

```powershell
if (-not $SwaCache) {
    $SwaCache = Join-Path $env:LOCALAPPDATA ("swa-npm-cache-" + [guid]::NewGuid().ToString("N"))
}
npm exec --cache "$SwaCache" --yes --package "@azure/static-web-apps-cli@2.1.0" -- swa --version
```

Obtain the deployment token privately from the Static Web App's
**Overview > Manage deployment token** control in Azure Portal.
Run the following, enter the token at the masked prompt, and verify
successful deployment. The token is only needed by the CLI, not the app.

```powershell
$secure = Read-Host "Azure Static Web Apps deployment token" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $env:SWA_CLI_DEPLOYMENT_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    if (-not $env:SWA_CLI_DEPLOYMENT_TOKEN) { throw "Token missing." }
    npm exec --cache "$SwaCache" --yes --package "@azure/static-web-apps-cli@2.1.0" -- swa deploy ./out --env production
    if ($LASTEXITCODE -ne 0) { throw "Frontend deployment failed." }
}
finally {
    Remove-Item Env:\SWA_CLI_DEPLOYMENT_TOKEN -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $secure.Dispose()
}
```

Open the Static Web App URL and hard-refresh if the old site is cached.
No backend image rebuild is required for frontend-only changes.

## 8. Cloud validation and operational safeguards

Use the public backend hostname in Azure Cloud Shell:

```bash
BACKEND_URL="https://$(az containerapp show -n "$APP" -g "$RG" --query properties.configuration.ingress.fqdn -o tsv)"
FRONTEND_URL="https://$(az staticwebapp show -n "$SWA" -g "$RG" --query defaultHostname -o tsv)"

curl -sS --max-time 180 -w '\nHTTP status: %{http_code}\n' "$BACKEND_URL/health"

curl -i --max-time 180 -X OPTIONS "$BACKEND_URL/query/stream" \
  -H "Origin: $FRONTEND_URL" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: content-type"
```

Expect a healthy API, MCP availability and the exact allowed frontend
origin in the CORS response. Test the UI with structured fact lookup,
a follow-up, narrative retrieval, comparison and deterministic arithmetic.
The root API path returning 404 is not a health failure.

Recorded cloud protection settings:

| Setting | Value |
|---|---|
| API guard | Enabled |
| Research limit | 3 requests/minute and 50 requests/day |
| Concurrent research queries | 1 |
| Maximum request body | 32,768 bytes |
| Body-read timeout | 15 seconds |

Cloud smoke tests observed HTTP 200 for a valid query, 413 for an
oversized body, 422 for invalid input, 429 with Retry-After when the
shared research rate limit was reached, and HTTP 200 for health during
rate limiting. The guard and body protections are also covered by
automated tests. These are smoke tests, not a penetration or load test.
Counters are process-local; the daily limit is not a durable spending
cap. CORS is a browser policy, not authentication.

## 9. Cost management and scale-to-zero

The backend uses zero minimum replicas. After idle traffic subsides,
Azure can remove the active replica; the next request starts a new one.
Avoid periodic public health requests that prevent it from idling.
The frontend checks health on initial page load, window focus and network
reconnection; the badge is not continuous monitoring.

Wait several minutes with no public requests, then inspect the revision
through the management plane (this does not make a public API request):

```bash
az containerapp revision list -n "$APP" -g "$RG" \
  --query '[].{Name:name,Active:properties.active,Running:properties.runningState,Replicas:properties.replicas}' -o table
```

The recorded live deployment reached `ScaledToZero` with 0 replicas;
after being accessed, it returned to 1 replica. Cold-start delays and
memory/counter resets are expected. Avoid continuous external uptime
monitoring on a credit-limited account. Monitor actual usage in Azure
Cost Management and remaining student credit in the Education Hub.
Budgets generate notifications, not automatic spending cutoffs. Do not
assume zero cost from scale-to-zero or from a single billing snapshot.
LLM estimates in the UI are not Azure billing records.

If the public demo must be paused, explicitly stop or remove the appropriate
resources through Azure management tools after reviewing the consequences.
Do not delete the resource group casually: it contains the complete deployment.

## 10. Release checklist

- Verify tests and static build; review dependency audit results.
- Confirm the public demo and backend revision match the intended release.
- Confirm secret placeholders in the committed template.
- Keep generated indexes, credentials, populated YAML, build output and
  dependency directories out of Git.
- Preserve benchmark definitions and final evaluation artifacts.
- Verify data freshness and reconcile benchmark references before refreshing
  the packaged corpus.
- Document changes to image versions and deployment configuration.
- Review the pull request before merging.

This guide documents a manual deployment. Authentication, persistent
conversation storage, durable distributed quota enforcement, automated
release pipelines, and comprehensive security/load testing are future
work rather than features of the current deployment.

## References

- [Azure Container Apps scaling](https://learn.microsoft.com/en-us/azure/container-apps/scale-app)
- [Azure CLI Container Apps reference](https://learn.microsoft.com/en-us/cli/azure/containerapp)
- [Azure CLI Container Apps environments](https://learn.microsoft.com/en-us/cli/azure/containerapp/env)
- [Azure Static Web Apps CLI deployment](https://learn.microsoft.com/en-us/azure/static-web-apps/static-web-apps-cli-deploy)
- [Azure budgets](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets)
