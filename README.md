# Financial Intelligence Agent

An evidence-grounded financial research system that answers questions about SEC 10-K filings using agentic retrieval-augmented generation, structured XBRL facts, deterministic financial calculations, and the Model Context Protocol (MCP). A FastAPI backend exposes this workflow through JSON and server-sent event (SSE) endpoints, consumed by a Next.js financial research dashboard.

The system combines document retrieval with period-specific financial data to support research into company performance, operating segments, business risks, and financial metrics. Its retrieval configuration is selected through offline ablation experiments and end-to-end evaluation.

## Highlights

- **Five-company financial corpus:** 4,879 indexed document chunks and 6,210 structured XBRL facts.
- **Configurable retrieval:** dense search, BM25, hybrid retrieval with reciprocal rank fusion, cross-encoder reranking, and company filtering.
- **Tool-calling agent:** selects research, comparison, fact lookup, and calculation tools dynamically.
- **Evidence verification:** checks numerical claims against retrieved observations and supports strict verification.
- **MCP integration:** exposes the same five research tools through a standardized protocol.
- **Application API:** verified answers, source citations, streaming delivery, conversation memory, and direct-agent fallback.
- **Request observability:** latency, token usage, estimated cost, tool activity, and trace identifiers.
- **Research dashboard:** company selection, suggested questions, conversational research, citations, verification status, and expandable execution details.
- **Automated testing:** 234 passing backend tests and 32 passing frontend tests in recorded local runs.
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

Embeddings, retrieval indexes, reranking, financial fact lookup, and calculations run locally. LLM inference and RAGAS judging require API access.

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

Sources are displayed as evidence identifiers rather than navigable SEC filing links. The dashboard's coverage totals describe the evaluated local corpus.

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

## Repository structure

```text
financial-intelligence-agent/
├── agent/           # Agent orchestration, verification, memory and metering
├── ingestion/       # SEC download, parsing, chunking and XBRL extraction
├── retrieval/       # Retrieval, ranking and structured fact lookup
├── mcp_server/      # MCP financial tools
├── api/             # FastAPI routes, streaming, citations and fallback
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

To run the optimized frontend locally instead, stop the development server and run these commands from `web/`:

```powershell
npm run build
npm run start
```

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
234 passed, 1 warning in 41.92s
```

The 110 additional API and integration-contract tests passed in 10.28 seconds, covering API boundaries, shared deadlines, streaming, disconnect cancellation, usage metadata, thread isolation, terminal failures, verification, and fact citations. The full suite includes the earlier component tests. One LangGraph deprecation warning remains.

The root `conftest.py` disables live verification calls and external tracing during ordinary pytest runs. Dedicated verification tests explicitly exercise the relevant modes with fake models. Runtime strict verification is configured independently of pytest.

Live local integration checks also passed for MCP discovery, JSON queries, SSE delivery, cited XBRL facts, multi-turn memory, and direct fallback when the MCP server is stopped. These checks supplement automated tests but do not establish deployment or load-test performance.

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
| Research dashboard | 6 passed |
| Markdown rendering and security | 8 passed |
| SSE reliability | 5 passed |
| Verification UI | 6 passed |
| **Frontend test total** | **32 passed across 5 test files** |
| npm audit | 0 reported vulnerabilities at the time of the check |
| Next.js production build | Passed |

The static frontend routes were generated successfully. Local production-mode testing also demonstrated a verified MCP query, cited evidence, execution metadata and a successful follow-up conversation. These checks do not establish mobile compatibility, public deployment security or load capacity.

## Development status

- Data ingestion, retrieval, agent tools, answer verification, MCP integration, and the 71-question evaluation are implemented and validated locally.
- The FastAPI backend, SSE streaming, citations, memory, request metering, and fallback are implemented and locally tested.
- The Next.js research dashboard is implemented, integrated with the local API and tested with a production build.
- Public deployment and deployment-specific security, configuration and reliability checks are pending.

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
- Local API tests do not establish public-service security, concurrency capacity, or production reliability. Authentication, rate limiting, deployment configuration, and load testing should be reviewed before exposing the service publicly.

The system is intended for financial research and information retrieval, not investment recommendations.

## License and provenance

This implementation adapts MIT-licensed source components from the [upstream financial research agent](https://github.com/shubham8kale/financial-research-agent). The research dashboard has a distinct visual design, and the filing snapshot, benchmark adaptations, and local experiments are documented separately. The local corpus, benchmark adaptations, and experimental results presented here correspond to this implementation. Preserve the original copyright and permission notices in `LICENSE` and any redistributed substantial portions of the software.
