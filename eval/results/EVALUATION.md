
# Financial Intelligence Agent — Evaluation Report

## 1. Objective

Evaluate the effectiveness, numerical reliability, retrieval quality,
tool-selection behavior, and computational efficiency of an agentic
financial research system grounded in SEC 10-K filings.

The evaluation compares a standard dense retrieval configuration
against an optimized retrieval configuration.

## 2. Evaluation Dataset

The benchmark contains 71 questions covering five companies:

- Apple (AAPL)
- Amazon (AMZN)
- Alphabet (GOOGL)
- Meta (META)
- Microsoft (MSFT)

The indexed corpus contains:

- 5 annual SEC 10-K filings
- 4,879 document chunks
- 6,210 structured XBRL financial facts

Apple and Microsoft filings cover FY2026, while the remaining
companies' filings cover FY2025.

| Question Category | Count |
|---|---:|
| Numerical | 34 |
| Single-hop | 17 |
| List | 8 |
| Temporal | 5 |
| Comparative | 4 |
| Negative | 2 |
| Multi-hop | 1 |
| Total | 71 |

The benchmark was adapted from Shubham Kale's Financial Research
Agent to match the locally indexed filings.

## 3. Experimental Configuration

| Parameter | Baseline | Optimized |
|---|---|---|
| Agent LLM | Gemini 3.1 Flash Lite | Gemini 3.1 Flash Lite |
| Evaluation LLM | Gemini 3.1 Flash Lite | Gemini 3.1 Flash Lite |
| Embedding Model | all-MiniLM-L6-v2 | all-MiniLM-L6-v2 |
| Retrieval Mode | Dense | Dense |
| Top K | 5 | 5 |
| Reranking | Disabled | Enabled |
| Candidate Pool | 25 | 25 |
| Ticker Filtering | None | Inferred |
| XBRL Fact Lookup | Enabled | Enabled |
| Financial Calculator | Enabled | Enabled |
| Answer Verification | Enabled | Enabled |
| Benchmark Size | 71 | 71 |

Both experiments achieved 100% RAGAS metric coverage.

## 4. Retrieval Ablation Study

Eight configurations were evaluated against the same labelled
benchmark.

| Configuration | Hit@5 | Recall@5 | MRR | nDCG@5 |
|---|---:|---:|---:|---:|
| Dense | 0.5070 | 0.4887 | 0.3435 | 0.3599 |
| BM25 | 0.3944 | 0.3850 | 0.3113 | 0.3024 |
| Hybrid | 0.5493 | 0.5216 | 0.3649 | 0.3848 |
| Dense + Reranking | 0.6338 | 0.5948 | 0.4857 | 0.4927 |
| Hybrid + Reranking | 0.6197 | 0.6085 | 0.4979 | 0.5087 |
| Dense + Ticker Filtering | 0.5352 | 0.5169 | 0.3841 | 0.3948 |
| Dense + Reranking + Ticker Filtering | 0.6479 | 0.6089 | 0.5126 | 0.5138 |
| Hybrid + Reranking + Ticker Filtering | 0.6197 | 0.6085 | 0.5122 | 0.5146 |

Dense retrieval with reranking and inferred ticker filtering was
selected because it achieved the highest Hit@5, Recall@5 and MRR
among the evaluated configurations.

## 5. End-to-End RAGAS Results

| Metric | Baseline | Optimized |
|---|---:|---:|
| Faithfulness | 0.9484 | 0.9831 |
| Answer Relevancy | 0.8710 | 0.9215 |
| Context Recall | 0.8099 | 0.8380 |

The optimized system improved all three measured RAGAS metrics.

## 6. Deterministic Evaluation

| Metric | Baseline | Optimized |
|---|---:|---:|
| Figure Recall | 91.30% | 93.48% |
| Figure Exact Match | 84.78% | 86.96% |
| Primary Figure Accuracy | 97.83% | 100% |
| Agent Retrieval Hit Rate | 39.44% | 45.07% |
| Agent Retrieval Recall | 38.45% | 44.08% |
| Agent MRR | 0.2336 | 0.3826 |
| Conditional Retrieval Hit Rate | 71.79% | 82.05% |

Primary figure accuracy was measured on 46 applicable questions.

Conditional retrieval hit rate considers only those questions
that invoked document retrieval, rather than structured fact lookup.

## 7. Tool Selection and Reliability

| Metric | Baseline | Optimized |
|---|---:|---:|
| Valid Tool Calls | 100% | 100% |
| First Tool Correctness | 97.2% | 97.2% |
| Tool Set Correctness | 95.8% | 95.8% |
| Total Tool Calls | 146 | 119 |
| Document Search Calls | 81 | 57 |
| Redundant Tool Calls | 3 | 0 |
| Verified Answers | 69/71 | 71/71 |
| Recursion Limit Failures | 2 | 0 |

## 8. Computational Efficiency

| Metric | Baseline | Optimized |
|---|---:|---:|
| Median Latency | 3.021 s | 3.871 s |
| Mean Latency | 8.526 s | 7.135 s |
| P95 Latency | 35.805 s | 22.798 s |
| Average LLM Calls | 3.82 | 3.49 |
| Estimated Agent Cost per Question | $0.002436 | $0.002046 |
| Estimated Total Agent Cost | $0.1730 | $0.1452 |

Cost estimates use the repository's dated pricing table and exclude
RAGAS judge costs. They do not represent actual billed amounts.

## 9. Key Findings

- Faithfulness improved by 3.47 percentage points.
- Answer relevancy improved by 5.05 percentage points.
- Context recall improved by 2.81 percentage points.
- Primary figure accuracy reached 100% on applicable questions.
- Total tool calls decreased by approximately 18.49%.
- Estimated agent cost decreased by approximately 16.07%.
- Two baseline recursion-limit failures were absent in the optimized run.
- Median latency increased, while mean and P95 latency decreased.

These are observed differences between the evaluated configurations,
not proof that retrieval changes alone caused every improvement.

## 10. Limitations

- The benchmark consists of only 71 questions across five companies.
- Some question categories contain very few examples.
- Temporal context recall remains limited.
- Negative-question context recall remains low.
- Some benchmark labels require further independent review.
- The same model family was used for generation and evaluation.
- Configuration selection and evaluation used the same benchmark.
- Only one full agent run per configuration was evaluated.
- Judging was completed across multiple batches due to API quotas.
- The result files record no Git commit identifier.

Further work should include an independent held-out benchmark,
cross-family judging and repeated experiments.

## 11. Final Configuration

The selected candidate for deployment is dense retrieval with
cross-encoder reranking and inferred ticker filtering.

## 12. Result Files

- results/baseline-dense-e075d3a10255.json
- results/optimized-dense-4da93763188b.json
- tool_metrics/baseline-dense-e075d3a10255.json
- tool_metrics/optimized-dense-4da93763188b.json

## 13. Attribution

This project adapts the architecture and evaluation framework of
Shubham Kale's Financial Research Agent:

https://github.com/shubham8kale/financial-research-agent

The corpus, benchmark adaptations and reported experimental
results correspond to this implementation.
