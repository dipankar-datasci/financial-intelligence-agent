# Leaderboard

Regenerated 2027-01-01T14:01:23+00:00 by `python -m eval.leaderboard` from every results file in this directory. Do not edit by hand.

Rows are comparable only within a table and only at the same benchmark version. Judge-scored means count a terminal failure (empty answer, recursion limit) as 0.

## Generation runs (schema 3: per-chunk contexts)

| run | date | benchmark | agent | judge | contexts | n | faithfulness | answer_rel | context_recall | figure_exact | figure_primary | agent_hit (searched, n) | cost/query | p50 latency | config | file |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| baseline-dense-nogit | 2027-01-01 | a191190643d1 | gemini-3.1-flash-lite | google/gemini-3.1-flash-lite | chunk+provenance | 71 | 0.9484 | 0.8710 | 0.8099 | 0.8478 | 0.9783 | 0.7179 (39) | $0.0024 | 3.0 s | `e075d3a10255` | [baseline-dense-e075d3a10255.json](baseline-dense-e075d3a10255.json) |
| optimized-dense-nogit | 2027-01-01 | a191190643d1 | gemini-3.1-flash-lite | google/gemini-3.1-flash-lite | chunk+provenance | 71 | 0.9831 | 0.9215 | 0.8380 | 0.8696 | 1.0000 | 0.8205 (39) | $0.0020 | 3.9 s | `4da93763188b` | [optimized-dense-4da93763188b.json](optimized-dense-4da93763188b.json) |
| smoke-dense-nogit | 2027-01-01 | 71a40688bdff | gemini-3.1-flash-lite | google/gemini-3.1-flash-lite | chunk+provenance | 5 | 1.0000 | 0.9278 | 0.8000 | 1.0000 | 1.0000 | 0.0000 (1) | $0.0022 | 3.7 s | `6fbbfadd8356` | [smoke-dense-6fbbfadd8356.json](smoke-dense-6fbbfadd8356.json) |

`figure_exact`: share of items whose answer contains every ground-truth figure, context figures included (deterministic, no judge). `figure_primary`: share whose answer contains the figure the question asked for (the first non-year figure in the ground truth). `agent_hit`: share of labelled items where any relevant index chunk appeared in the agent's tool observations, over the items that searched the index at all (an item answered from the fact table cannot have seen a chunk). `cost/query` and `p50 latency` are measured by the harness's own meter on runs generated after it existed (agent calls only; the judge is separate).

## Retrieval runs (retriever alone, no LLM)

| run | date | benchmark | mode | k | ticker_filter | n | hit@5 | recall@5 | mrr | ndcg@5 | recall@25 | p50 ms | config | file |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| retrieval-bm25-baseline-25be0af845f0 | 2027-01-01 | a191190643d1 | bm25 | 25 | none | 71 | 0.3944 | 0.3850 | 0.3113 | 0.3024 | 0.6737 | 28.6 | `25be0af845f0` | [retrieval-bm25-baseline-25be0af845f0.json](retrieval-bm25-baseline-25be0af845f0.json) |
| retrieval-dense-baseline-fa677da7bb14 | 2027-01-01 | a191190643d1 | dense | 25 | none | 71 | 0.5070 | 0.4887 | 0.3435 | 0.3599 | 0.7052 | 31.0 | `fa677da7bb14` | [retrieval-dense-baseline-fa677da7bb14.json](retrieval-dense-baseline-fa677da7bb14.json) |
| retrieval-dense-inferred-fd1448774c9d | 2027-01-01 | a191190643d1 | dense | 25 | inferred | 71 | 0.5352 | 0.5169 | 0.3841 | 0.3948 | 0.7615 | 27.8 | `fd1448774c9d` | [retrieval-dense-inferred-fd1448774c9d.json](retrieval-dense-inferred-fd1448774c9d.json) |
| retrieval-dense-rerank-50b1caf06ed5 | 2027-01-01 | a191190643d1 | dense | 25 | none | 71 | 0.6338 | 0.5948 | 0.4857 | 0.4927 | 0.7052 | 1450.5 | `50b1caf06ed5` | [retrieval-dense-rerank-50b1caf06ed5.json](retrieval-dense-rerank-50b1caf06ed5.json) |
| retrieval-dense-rerank-inferred-12f6fe0bc635 | 2027-01-01 | a191190643d1 | dense | 25 | inferred | 71 | 0.6479 | 0.6089 | 0.5126 | 0.5138 | 0.7615 | 1458.9 | `12f6fe0bc635` | [retrieval-dense-rerank-inferred-12f6fe0bc635.json](retrieval-dense-rerank-inferred-12f6fe0bc635.json) |
| retrieval-hybrid-baseline-7eaa6da092bf | 2027-01-01 | a191190643d1 | hybrid | 25 | none | 71 | 0.5493 | 0.5216 | 0.3649 | 0.3848 | 0.7117 | 43.0 | `7eaa6da092bf` | [retrieval-hybrid-baseline-7eaa6da092bf.json](retrieval-hybrid-baseline-7eaa6da092bf.json) |
| retrieval-hybrid-rerank-f5428d6f527c | 2027-01-01 | a191190643d1 | hybrid | 25 | none | 71 | 0.6197 | 0.6085 | 0.4979 | 0.5087 | 0.7117 | 1374.5 | `f5428d6f527c` | [retrieval-hybrid-rerank-f5428d6f527c.json](retrieval-hybrid-rerank-f5428d6f527c.json) |
| retrieval-hybrid-rerank-inferred-4935913cdc68 | 2027-01-01 | a191190643d1 | hybrid | 25 | inferred | 71 | 0.6197 | 0.6085 | 0.5122 | 0.5146 | 0.7822 | 1485.2 | `4935913cdc68` | [retrieval-hybrid-rerank-inferred-4935913cdc68.json](retrieval-hybrid-rerank-inferred-4935913cdc68.json) |

## Legacy generation runs (schema 2: contexts scored as observation blobs)

Kept for the record. `context_recall` here scored each tool observation as one blob of k passages, so it is not comparable with the schema-3 table above.

| run | date | agent | judge | n | faithfulness | answer_rel | context_recall | file |
|---|---|---|---|---|---|---|---|---|
| _none_ | | | | | | | | |
