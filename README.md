# Financial Intelligence Agent

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Microsoft%20Azure-0078D4)](https://lively-glacier-0cecee500.3.azurestaticapps.net)

**Live application:** [Financial Intelligence Agent](https://lively-glacier-0cecee500.3.azurestaticapps.net)

The frontend is hosted on Azure Static Web Apps; the backend runs on Azure Container Apps. The backend scales to zero when idle, so the first request after inactivity may take longer. Public research requests are subject to usage limits.

An evidence-grounded financial research system that answers questions about SEC 10-K filings using agentic retrieval-augmented generation, structured XBRL facts, deterministic financial calculations, and the Model Context Protocol (MCP). A FastAPI backend exposes this workflow through JSON and server-sent event (SSE) endpoints, consumed by a Next.js financial research dashboard.

The system combines document retrieval with period-specific financial data to support research into company performance, operating segments, business risks, and financial metrics. Its retrieval configuration is selected through offline ablation experiments and end-to-end evaluation.

## Application Preview

![Financial Intelligence Agent Dashboard](docs/screenshots/dashboard.webp)

The research dashboard provides company-specific financial
research, suggested questions, conversation memory,
evidence citations, answer verification, and execution
metrics through an integrated Next.js interface.

## Highlights

- **Five-company financial corpus:** 4,879 indexed document chunks and 6,210 structured XBRL facts.
- **Configurable retrieval:** dense search, BM25, hybrid retrieval with reciprocal rank fusion, cross-encoder reranking, and company filtering.
- **Tool-calling agent:** selects research, comparison, fact lookup, and calculation tools dynamically.
- **Evidence verification:** checks numerical claims against retrieved observations and supports strict verification.
- **MCP integration:** exposes the same five research tools through a standardized protocol.
- **Application API:** verified answers, source citations, streaming delivery, conversation memory, and direct-agent fallback.
- **Request observability:** latency, token usage, estimated cost, tool activity, and trace identifiers.
- **Research dashboard:** company selection, suggested questions, conversational research, citations, verification status, and expandable execution details.
- **Automated testing:** 255 passing backend tests and 33 passing frontend tests in recorded local runs.
- **Azure deployment:** static Next.js frontend and containerized FastAPI and MCP services.
- **Request protection:** rate limits, concurrency limits, request body limits, body-read timeouts, restricted CORS, and HTTPS ingress.
- **Cost-aware infrastructure:** Consumption hosting, scale-to-zero, and event-driven frontend health checks.
- **Measured performance:** evaluated two end-to-end configurations on 71 benchmark questions, with 100% scoring coverage.

## Architecture

```mermaid
flowchart TD
    SEC["SEC EDGAR 10-K filings"] --> CLEAN["Parse, clean and chunk"]
    SEC --> XBRL["Extract inline XBRL"]
    CLEAN --> EMB["Local sentence embeddings"]
    EMB --> VDB[("Chroma")]
    CLEAN --> BM25[("BM25 index")]
    XBRL --> SQL[("SQLite fact store")]

    Q["Research question"] --> RAG["Traditional RAG"]
    Q --> WEB["Next.js research dashboard"]
    WEB --> API["FastAPI /query or /query/stream"]
    API --> MEM["Thread context"]
    MEM --> AGENT["LangGraph financial agent"]
    RAG --> VDB
    AGENT --> MCP["MCP client and server"]
    MCP --> TOOLS["Financial tools"]
    AGENT -. "Direct fallback" .-> TOOLS
    TOOLS --> RET["Configurable retrieval"]
    RET --> VDB
    RET --> BM25
    RET --> RERANK["Cross-encoder reranking"]
    TOOLS --> SQL
    TOOLS --> CALC["Deterministic calculator"]
    TOOLS --> OBS["Evidence and tool observations"]
    RERANK --> OBS
    OBS --> AGENT
    AGENT --> DRAFT["Draft answer"]
    DRAFT --> VERIFY["Evidence verification"]
    VERIFY --> ANSWER["Verified answer or refusal"]
    ANSWER --> RESP["JSON or SSE response"]
    RESP --> WEB
    API -.-> METER["Request metering"]
    AGENT -.-> METER
    VERIFY -.-> METER
    METER --> RESP
    RAG --> BASIC["Answer with sources"]
```

Traditional RAG provides a non-agent baseline for question answering. The agentic path chooses tools dynamically, and the evaluated agent workflow verifies answers before they are served. The API integrates conversation memory and query metering on both the MCP and direct-agent paths. Streaming delivers the served answer after verification rather than exposing an unverified draft.

## Cloud deployment architecture

```mermaid
flowchart TD
    USER["Browser / researcher"] --> SWA["Azure Static Web Apps - East Asia"]
    SWA -->|"HTTPS / JSON / SSE"| API
    subgraph ACA["Azure Container Apps - Korea Central"]
        API["FastAPI container - port 8001"] --> GUARD["Request protection"]
        GUARD --> AGENT["LangGraph agent"]
        AGENT -->|"Streamable HTTP over localhost"| MCP["FastMCP container - port 8000"]
        MCP --> TOOLS["Financial tools"]
        AGENT -. "Direct fallback" .-> TOOLS
        TOOLS --> DATA["Packaged financial indexes and facts"]
        DATA --- CHROMA[("ChromaDB")]
        DATA --- BM25[("BM25 index")]
        DATA --- FACTS[("SQLite XBRL facts")]
    end
    AGENT --> GEMINI["Gemini API"]
    GHCR["Private GitHub Container Registry"] -. "Image deployment" .-> ACA
```

FastAPI and FastMCP run as two containers within one Container App replica,
using the same versioned image. Each container has its own copy of the
packaged model weights and financial indexes; the MCP server is not
separately exposed to the public internet. The direct-agent path can use the
local data in the API container when MCP is unavailable.

| Deployment component | Configuration |
|---|---|
| Frontend | Azure Static Web Apps, Free SKU, East Asia |
| Backend | Azure Container Apps, Korea Central, Consumption profile |
| Image registry | Private GHCR package |
| Compute per replica | 2 vCPUs, 4 GiB total across both containers |
| Scaling | 0–1 replicas, HTTP-based scaling |
| Public ingress | HTTPS to FastAPI port 8001 |
| Frontend connection checks | On initial load, window focus, or network reconnect |

The deployed backend was observed scaling to zero when idle and returning to
one replica after access. This reduces idle compute usage but does not
guarantee zero hosting costs. The connection badge reflects the last health
check rather than continuously measured availability.

## Technology stack

| Component | Technology |
|---|---|
| Language | Python 3.11 |
| Financial data | SEC EDGAR, Form 10-K, inline XBRL |
| Document processing | Beautiful Soup, lxml |
| Embeddings | sentence-transformers/all-MiniLM-L6-v2 (384 dimensions) |
| Vector store | ChromaDB |
| Sparse retrieval | BM25 |
| Hybrid fusion | Reciprocal Rank Fusion (RRF) |
| Reranker | cross-encoder/ms-marco-MiniLM-L-6-v2 |
| Financial fact store | SQLite |
| LLM | Gemini 3.1 Flash Lite |
| Agent orchestration | LangChain, LangGraph |
| Tool protocol | FastMCP, LangChain MCP Adapters |
| Backend API | FastAPI, Uvicorn, Pydantic |
| Streaming | Server-Sent Events (SSE) |
| Evaluation | RAGAS, deterministic retrieval, figure and tool metrics |
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Markdown rendering | react-markdown, remark-gfm |
| Automated testing | pytest, Vitest, React Testing Library |
| Containerization | Docker, Docker Compose |
| Container registry | GitHub Container Registry (GHCR) |
| Backend hosting | Azure Container Apps |
| Frontend hosting | Azure Static Web Apps |
| Cloud deployment | Azure CLI, declarative YAML, Static Web Apps CLI |

Embeddings, retrieval indexes, reranking, financial fact lookup, and calculations run within the Python process or its container, without a remote embedding API. LLM inference and RAGAS judging require API access.

## Financial dataset

The evaluated local corpus was built from five annual filings available through [SEC EDGAR](https://www.sec.gov/edgar/search/).

| Ticker | Company | Filing fiscal year | XBRL facts |
|---|---|---:|---:|
| AAPL | Apple | 2026 | 961 |
| AMZN | Amazon | 2025 | 1,249 |
| GOOGL | Alphabet | 2025 | 1,505 |
| META | Meta Platforms | 2025 | 1,032 |
| MSFT | Microsoft | 2026 | 1,463 |
| **Total** | **5 companies** | | **6,210** |

**Indexed document chunks:** 4,879.

The ingestion pipeline generates local indexes from downloaded filings. Refreshing filings may change fiscal years, chunk identifiers, fact identifiers, and benchmark ground truths. The snapshot above describes the evaluated corpus, not necessarily the latest available filings.

## Research tools

| Tool | Capability |
|---|---|
| `search_filings` | Retrieve relevant textual evidence from 10-K filings |
| `list_available_companies` | Discover companies represented in the corpus |
| `compare_companies` | Retrieve company-specific evidence for comparison |
| `lookup_financial_fact` | Look up XBRL facts by ticker, concept, fiscal year, and optional segment |
| `compute_metric` | Calculate ratios, growth rates, margins, and other supported metrics |

Numerical questions can use structured lookup and deterministic arithmetic instead of relying on an LLM to extract or compute figures from prose.

## Evaluation and results

The adapted benchmark contains 71 questions covering numerical, single-hop, list, temporal, comparative, negative, and multi-hop tasks. Eight retrieval configurations were evaluated before selecting the optimized agent configuration.

The end-to-end experiments use the same benchmark, agent model, judge model, and verification settings. Both runs have 100% metric coverage; the baseline includes two terminal agent failures. Scores were consolidated from quota-limited judging batches without regenerating their cached answers.

### Answer quality and evidence retrieval

| Metric | Baseline (dense) | Optimized |
|---|---:|---:|
| RAGAS faithfulness | 94.84% | **98.31%** |
| RAGAS answer relevancy | 87.10% | **92.15%** |
| RAGAS context recall | 80.99% | **83.80%** |
| Primary figure match | 97.83% | **100%** |
| Exact figure match | 84.78% | **86.96%** |
| Conditional agent retrieval hit rate | 71.79% | **82.05%** |
| Verified answers | 69/71 | **71/71** |
| Terminal agent failures | 2 | **0** |

Primary and exact figure matching apply to 46 questions with a non-year financial or numerical figure in the reference answer. Conditional retrieval hit rate applies to the 39 questions per run that invoked document search. Verification confirms numerical evidence support, not universal answer correctness.

### Efficiency

| Metric | Baseline | Optimized |
|---|---:|---:|
| Total tool calls | 146 | **119** |
| Redundant tool calls | 3 | **0** |
| Mean latency | 8.53 s | **7.13 s** |
| P95 latency | 35.81 s | **22.80 s** |
| Median latency | **3.02 s** | 3.87 s |
| Estimated agent cost/query | $0.002436 | **$0.002046** |

In these recorded runs, optimization reduced tool calls by 18.49% and estimated agent cost by approximately 16.07%, while median latency increased. Costs use a dated local pricing table and exclude RAGAS judging; they are not actual billing records.

### Selected retrieval configuration

```dotenv
RETRIEVAL_MODE=dense
RETRIEVAL_K=5
RETRIEVAL_FETCH_K=25
RETRIEVAL_RERANK=true
RETRIEVAL_RERANK_MODEL=cross-encoder/ms-marco-MiniLM-L-6-v2
RETRIEVAL_TICKER_FILTER=inferred
```

The selected configuration increased retrieval-only Hit@5 from 50.70% to 64.79% and Recall@5 from 48.87% to 60.89%. Reranking adds local computation; observed end-to-end improvements should not be interpreted as guaranteed production performance.

See [the evaluation report](eval/results/EVALUATION.md) for the full experiment table, results, and limitations. Final machine-readable outputs:

- [Baseline results](eval/results/baseline-dense-e075d3a10255.json)
- [Optimized results](eval/results/optimized-dense-4da93763188b.json)
- [Baseline tool metrics](eval/tool_metrics/baseline-dense-e075d3a10255.json)
- [Optimized tool metrics](eval/tool_metrics/optimized-dense-4da93763188b.json)
- [Experiment leaderboard](eval/results/LEADERBOARD.md)

## Research dashboard

The web application provides a dedicated research workspace with a navy-and-teal sidebar, company scope selection and an interactive conversation area.

- Query all five companies or restrict research to a selected ticker.
- Start with suggested questions or submit a custom question.
- Receive the verified answer through the FastAPI SSE endpoint.
- Render Markdown headings, lists, tables and financial figures; block raw scripts, unsafe links and model-generated remote images.
- Display verification outcomes and distinguish cited evidence from retrieved observations.
- Show source identifiers such as `AAPL_10K_fact_271` for structured XBRL facts or `AAPL_10K_chunk_370` for document passages.
- Inspect latency, token counts, estimated cost, model and tool call counts, backend type and trace ID.
- Reuse a conversation thread for follow-up questions, or begin a fresh thread using **New Research**.
- Display backend and MCP availability, request errors and interrupted-stream errors.

Sources are displayed as evidence identifiers rather than navigable SEC filing links. The dashboard's coverage totals describe the evaluated corpus snapshot, including the copy packaged in the deployed image.

### Production-mode integration example

The following observations were recorded locally using the production frontend build and MCP backend.

| Metric | Initial question | Follow-up question |
|---|---:|---:|
| Fiscal year | 2026 | 2025 |
| iPhone revenue | $254,098 million | $209,586 million |
| Verification | Verified | Verified |
| Supported figures | 1/1 | 1/1 |
| Cited fact | AAPL_10K_fact_271 | AAPL_10K_fact_272 |
| Previous conversation turns | 0 | 1 |
| Latency | 9.29 s | 7.63 s |
| Total tokens | 3,765 | 4,025 |
| LLM calls | 3 | 3 |
| Estimated cost | $0.001115 | $0.001180 |

The second question, "And in fiscal year 2025?", uses earlier conversation context but retrieves and verifies a different financial fact. These are individual local integration observations, not representative production latency or billing measurements.

### Cloud integration observations

The deployed frontend was tested against the Azure-hosted MCP backend.
The following individual results were observed in live browser tests:

| Research task | Result | Reported latency |
|---|---|---:|
| Apple iPhone revenue, FY2026 | $254,098 million; verified | — |
| Follow-up, FY2025 | $209,586 million; verified | 12.79 s |
| FY2025–FY2026 iPhone revenue growth | 21.24%; both input facts cited | 10.02 s |
| Amazon AWS net sales, FY2025 | $128,725 million; verified | — |

The follow-up observation used one previous conversation turn and the
MCP backend. The growth calculation cited the FY2025 and FY2026 XBRL facts.
These observations demonstrate integration with the indexed corpus; they
are not independent source audits, load tests, or representative latency
benchmarks.

## Repository structure

```text
financial-intelligence-agent/
├── agent/           # Agent orchestration, verification, memory and metering
├── ingestion/       # SEC download, parsing, chunking and XBRL extraction
├── retrieval/       # Retrieval, ranking and structured fact lookup
├── mcp_server/      # MCP financial tools
├── api/             # FastAPI routes, streaming, fallback and request protection
├── web/             # Next.js research dashboard
│   ├── app/         # Page, application layout and styles
│   ├── components/  # Research UI components
│   ├── lib/         # API streaming client, configuration and thread IDs
│   ├── __tests__/   # Frontend unit and integration tests
│   ├── package.json
│   └── package-lock.json
├── eval/            # Benchmarks, metric implementations and results
├── tests/           # Automated component and contract tests
├── data/            # Locally generated corpus and indexes
├── azure/           # Declarative Azure Container App template
│   └── containerapp.yaml
├── docs/
│   └── screenshots/dashboard.webp
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .env.example
├── .gitignore
├── conftest.py      # Offline test configuration
├── requirements.txt
└── README.md
```

Keep raw filings, generated databases, intermediate evaluation caches, and real environment credentials out of version control. Preserve benchmark definitions and final experiment results needed for reproducibility.

## Getting started

### 1. Install dependencies

From the project root in PowerShell:

```powershell
conda create -n fra python=3.11 -y
conda activate fra
python -m pip install -r requirements.txt
```

If the environment already exists, activate it instead of recreating it.

### 2. Configure credentials

```powershell
Copy-Item .env.example .env
```

Set your own valid SEC contact email and authorized Gemini credentials in the local `.env`:

```dotenv
SEC_USER_AGENT_EMAIL=your_email@example.com
GEMINI_API_KEY=your_private_api_key
LLM_MODEL=gemini-3.1-flash-lite
RAGAS_LLM_MODEL=gemini-3.1-flash-lite
MCP_SERVER_URL=http://127.0.0.1:8000/mcp
VERIFY_MODE=strict
THREAD_MEMORY=on
RETRIEVAL_MODE=dense
RETRIEVAL_K=5
RETRIEVAL_FETCH_K=25
RETRIEVAL_RERANK=true
RETRIEVAL_RERANK_MODEL=cross-encoder/ms-marco-MiniLM-L-6-v2
RETRIEVAL_TICKER_FILTER=inferred
```

Never commit the real `.env`. Local retrieval does not require a paid embedding API.

### 3. Build the local financial indexes

For a fresh installation:

```powershell
python -m ingestion.downloader
python -m ingestion.pipeline
python -c "from retrieval.sparse import load_or_build; print('BM25 chunks:', len(load_or_build()))"
```

The downloader fetches the filings. The pipeline then processes them, builds the vector index, and attempts to build the XBRL database. If the structured database build fails, run:

```powershell
python -m ingestion.xbrl
```

First-time initialization may download model weights. Check the ingestion logs and avoid blindly rebuilding an existing index. Reconcile benchmark references and chunk labels whenever the source corpus changes.

### 4. Run traditional RAG

```powershell
python -c "from retrieval.query_engine import ask; r=ask('Why did Apple iPhone net sales increase in fiscal year 2026?'); print(r.answer); print([d.metadata for d in r.sources])"
```

### 5. Run the direct agent

```powershell
python -c "from agent.financial_agent import run_agent; print(run_agent('What was Apple iPhone revenue in fiscal year 2026?'))"
```

### 6. Run the MCP-enabled agent

Start the MCP server on the local loopback interface in one terminal:

```powershell
python -c "from mcp_server.server import mcp; mcp.settings.host='127.0.0.1'; mcp.run(transport='streamable-http')"
```

In a second terminal:

```powershell
conda activate fra
python -c "from agent.mcp_agent import run_agent; print(run_agent('By what percentage did Apple iPhone revenue grow from FY2025 to FY2026?'))"
```

The MCP client connects to `http://127.0.0.1:8000/mcp`.

### 7. Start the application API

Keep the MCP server running on port 8000 (Step 6). In another terminal, from the repository root:

```powershell
conda activate fra
python -m uvicorn api.main:app --host 127.0.0.1 --port 8001
```

The local API is available at http://127.0.0.1:8001. Interactive Swagger documentation is available at http://127.0.0.1:8001/docs.

### 8. Start the research dashboard

Keep the MCP server and FastAPI API running in their own terminals.

From the project root, open a third terminal:

```powershell
cd web
npm ci
npm run dev
```

Use Node.js 20.19 or newer (the local build was tested with Node.js 24.12.0 and npm 11.6.2).

Open http://localhost:3000. Configure the browser-facing API base URL using the environment setting read by `web/lib/config.ts` in `web/.env.local`, pointing to `http://127.0.0.1:8001` for local development. Confirm that the backend permits requests from the frontend origin. Keep the frontend's local environment file out of version control; never put private LLM credentials in browser-facing settings.

To serve the static production export locally instead, stop the development
server and run these commands from `web/` (with the local API URL set in
`.env.local`):

```powershell
npm run build
python -m http.server 3000 --bind 127.0.0.1 --directory out
```

Next.js static export produces the deployable files in `web/out/`.
The browser-facing API base URL is embedded at build time through
`NEXT_PUBLIC_API_BASE_URL`. Rebuild if that URL changes.

| Service | Local address |
|---|---|
| Research dashboard | http://localhost:3000 |
| FastAPI | http://127.0.0.1:8001 |
| Swagger UI | http://127.0.0.1:8001/docs |
| MCP server | http://127.0.0.1:8000/mcp |

#### Example questions

- What was Apple's iPhone revenue in fiscal year 2026?
- What were Amazon's AWS net sales in 2025?
- Compare the major business risks of Apple and Microsoft.
- And in fiscal year 2025? (after an appropriate preceding question)

## Docker-based local setup

After the credentials and local indexes have been prepared (Getting started,
steps 1–3), Docker Compose can be used instead of launching the two Python
services manually. Docker requires a Linux container runtime.

From the repository root, check that the required snapshot files exist:

```powershell
Test-Path data/chroma_db/chroma.sqlite3
Test-Path data/facts.sqlite
Test-Path data/bm25_index.pkl
```

All three checks should return `True`. With Docker running:

```powershell
docker compose config --quiet
docker compose build mcp-server
docker compose up -d --no-build
docker compose ps
Invoke-RestMethod http://127.0.0.1:8001/health
```

The image contains CPU inference dependencies, the embedding and reranking
models, and the local financial snapshot. Initial builds may take several
minutes and require several gigabytes of disk space. Supply credentials
through the configured environment at runtime; do not bake secrets into the
image.

Start the frontend separately as described in step 8. Stop the containers
when finished:

```powershell
docker compose down
```

For detailed infrastructure configuration, deployment commands, and operational guidance, see the [Azure deployment guide](docs/DEPLOYMENT.md).

## Cloud deployment and operation

The public demo uses the deployment template at
[`azure/containerapp.yaml`](azure/containerapp.yaml), the versioned backend
image in GHCR, and the static export of the Next.js frontend.

Deployment sequence:

1. Prepare the financial indexes and validate the backend with Docker Compose.
2. Build and push a versioned image to the private container registry.
3. Create an Azure Container Apps environment that supports multiple containers
   per replica and deploy the API and MCP containers using the template.
4. Supply registry credentials and the Gemini API key as deployment secrets.
   Keep secret values out of Git, image layers and frontend configuration.
5. Enable public HTTPS ingress for the FastAPI service and configure
   `FRONTEND_ORIGINS` for the deployed frontend origin.
6. Build the static frontend with the HTTPS API URL as
   `NEXT_PUBLIC_API_BASE_URL`, then deploy `web/out/` to Azure Static Web Apps.
7. Verify API health, CORS, JSON and SSE requests, evidence verification,
   follow-ups, request protection and automatic replica restart.

The live configuration enables the API guard and uses a three-request
per-minute limit, a 50-request per-day limit, one concurrent research query,
a 32 KiB maximum request body and a 15-second body-read timeout. These are
application-level limits, not a persistent provider quota or a guarantee
against abuse. Rate-limit counters can reset when a replica restarts.

The public API uses HTTPS and restricts allowed browser origins, but CORS is
not authentication. The health endpoint does not consume the research quota.
Avoid continuous external health polling, which can prevent the backend from
scaling to zero. Monitor Azure usage and credit availability separately
from the estimated LLM costs reported by the application.

## Backend API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Reports application health and MCP availability |
| POST | `/query` | Returns the answer, evidence, verification verdict, and usage metadata |
| POST | `/query/stream` | Delivers the served answer and metadata as SSE events |
| GET | `/docs` | Interactive OpenAPI documentation |

### Health check

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:8001/health"
```

A healthy application may report `mcp_server: false` if MCP is unavailable. The direct-agent path provides a fallback; both execution paths were exercised locally.

### Submit a question

```powershell
$body = @{
    question = "What was Apple iPhone revenue in fiscal year 2026?"
    ticker = "AAPL"
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://127.0.0.1:8001/query" -Method Post -ContentType "application/json" -Body $body |
    ConvertTo-Json -Depth 10
```

Example response fields from the locally verified query (abridged):

```json
{
  "answer": "Apple's iPhone revenue for fiscal year 2026 was $254,098 million.",
  "sources": [
    {
      "ticker": "AAPL",
      "source_file": "AAPL_10K_fact_271",
      "cited": true
    }
  ],
  "tokens_used": 3756,
  "meta": {
    "backend": "mcp",
    "llm_calls": 3,
    "input_tokens": 3617,
    "output_tokens": 139,
    "cost_usd": 0.001113
  },
  "verification": {
    "status": "verified",
    "mode": "strict",
    "n_figures": 1,
    "n_supported": 1
  }
}
```

The full response also includes source text, latency, trace ID, tool usage, and verification details. Token counts, latency, and estimated costs vary across requests.

### Stream an answer

```powershell
@'
import httpx

with httpx.stream(
    "POST",
    "http://127.0.0.1:8001/query/stream",
    json={
        "question": "Why did Apple's iPhone net sales increase in fiscal year 2026?",
        "ticker": "AAPL"
    },
    timeout=180.0
) as response:
    response.raise_for_status()
    for line in response.iter_lines():
        if line:
            print(line, flush=True)
'@ | python -
```

A successful stream emits `token`, `sources`, `verification`, `meta`, and `done` events. Keepalive comments may occur while processing. Failures can be reported as error events. Tokens represent streamed pieces of the served answer, not necessarily raw real-time model generation.

### Conversation memory

The optional `thread_id` identifies a conversation. Reuse the same ID for follow-up questions:

```powershell
$thread = [guid]::NewGuid().ToString()

foreach ($question in @(
    "What was Apple's iPhone revenue in fiscal year 2026?",
    "And in fiscal year 2025?"
)) {
    $body = @{
        question = $question
        thread_id = $thread
    } | ConvertTo-Json
    Invoke-RestMethod -Uri "http://127.0.0.1:8001/query" -Method Post -ContentType "application/json" -Body $body
}
```

The local integration check returned $254,098 million for FY2026 and $209,586 million for FY2025, with both answers verified. History provides context for follow-up questions; numerical claims must be grounded in fresh evidence for the current turn.

Memory defaults to six recent turns per thread, a 30-minute idle timeout, and a maximum of 500 threads. It is in-process and does not survive a restart. A thread ID is a conversation identifier, not an authentication credential.

## Example research query

**Question:** By what percentage did Apple's iPhone revenue grow from FY2025 to FY2026?

| Evidence from local filings | Value |
|---|---:|
| FY2025 iPhone revenue | $209,586 million |
| FY2026 iPhone revenue | $254,098 million |
| Calculated year-over-year growth | 21.24% |

The direct and MCP-enabled agents both returned 21.24% in local executions. The calculation was performed by the deterministic calculator:

`(254098 - 209586) / 209586 * 100`

## Testing and reproducibility

```powershell
python -m pytest tests -v
```

Latest full-suite local result (Python 3.11.18, Windows):

```text
255 passed, 1 warning in 231.24s
```

The full backend suite covers retrieval, financial calculations, agent
orchestration, evidence verification, API boundaries, shared deadlines,
streaming, disconnect cancellation, usage metadata, thread isolation,
terminal failures, fact citations, rate limiting, concurrent requests,
request body limits, and slow-body timeouts. One LangGraph deprecation
warning remains.

The root `conftest.py` disables live verification calls and external tracing during ordinary pytest runs. Dedicated verification tests explicitly exercise the relevant modes with fake models. Runtime strict verification is configured independently of pytest.

Live local integration checks also passed for MCP discovery, JSON queries,
SSE delivery, cited XBRL facts, multi-turn memory, and direct fallback when
the MCP server is stopped. Cloud integration and request-protection smoke
tests supplement the automated suite; they do not establish load capacity
or comprehensive security.

To inspect the evaluation benchmark without calling an LLM:

```powershell
python -m eval.run_eval --dry-run --benchmark eval/benchmark.csv
```

To run a local retrieval-only experiment with the selected configuration:

```powershell
python -m eval.run_retrieval_eval --mode dense --fetch-k 25 --rerank --ticker-filter inferred
```

Full agent judging requires sufficient authorized API quota. Preserve generated answers and use distinct cache files for different retrieval configurations.

### Frontend validation

From the repository's `web/` directory:

```powershell
npx tsc --noEmit
npm run lint
npm test
npm audit
npm run build
```

Recorded local outcomes:

| Check | Result |
|---|---|
| TypeScript | Passed |
| ESLint | Passed |
| Thread utilities and request contract | 7 passed |
| Research dashboard | 7 passed |
| Markdown rendering and security | 8 passed |
| SSE reliability | 5 passed |
| Verification UI | 6 passed |
| **Frontend test total** | **33 passed across 5 test files** |
| Next.js static production build | Passed |

The frontend suite includes a regression test confirming that the dashboard
does not continuously poll backend health and refreshes on focus or network
reconnection. Static export and cloud deployment succeeded; the cloud UI
also returned verified answers with citations and execution metadata.
These checks do not establish mobile compatibility, comprehensive security,
or load capacity. A fresh dependency audit should be run before release.

## Deployment and validation status

- Financial ingestion, retrieval, tools, evidence verification, MCP integration,
  and the 71-question evaluation are implemented and validated locally.
- The FastAPI backend, MCP service, and Next.js dashboard are integrated and
  deployed on Azure.
- Docker Compose integration checks passed for JSON queries, streaming,
  conversation memory, and direct-agent fallback.
- Cloud functional and request-protection smoke tests passed, including
  rejected oversized bodies, rate limits, and health checks during limiting.
- Live browser testing exercised structured fact lookup, follow-up questions,
  semantic retrieval, company comparison and financial calculations.
- Automatic scale-to-zero and replica restart were observed.
- Latest recorded local automated suites: **288 passing tests**
  (255 backend and 33 frontend).

The application is a cloud-deployed financial research prototype with
production-oriented safeguards, not a certified enterprise or
high-concurrency service.

## Limitations

- The system covers the indexed filings only and does not provide real-time market data.
- The benchmark is small and contains few multi-hop, comparative, and negative examples.
- Temporal and negative-question context recall remain limited.
- Figure matching and evidence verification cannot establish semantic correctness for every claim.
- The same model family generated and judged responses; an independent judge would provide a useful additional check.
- Retrieval configuration selection used the same benchmark as the reported agent evaluation. A held-out benchmark and repeated runs are needed for stronger generalization claims.
- Conversation memory is bounded and in-process, not persistent; thread identifiers alone do not provide authentication.
- Source cards display internal identifiers, not full source passages or clickable SEC filing URLs.
- Coverage counters reflect the evaluated snapshot and must be updated when the indexed corpus changes.
- Mobile responsiveness and accessibility have not been comprehensively audited.
- Public deployment includes HTTPS, restricted CORS, rate limiting,
  concurrency control, and request body protection, but does not include
  application authentication or durable, distributed rate limiting.
  Comprehensive security, abuse-resistance and load testing remain outstanding.
- Scale-to-zero introduces cold-start delays and can reset conversation memory
  and process-local rate-limit counters. A long idle period may interrupt
  follow-up context.
- The deployed corpus is a packaged snapshot. Refreshing it requires rebuilding
  and redeploying the image.
- Public availability depends on Azure credits, service availability, and
  external LLM quotas. Estimated LLM request costs are not actual Azure
  billing records.

The system is intended for financial research and information retrieval, not investment recommendations.
