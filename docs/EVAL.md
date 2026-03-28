# RAG Evaluation Methodology

## Overview
NutriAI uses an offline RAG evaluation pipeline to verify retrieval 
quality before every deployment. This ensures the NutriCurator agent 
receives relevant, grounded context for nutrition analysis.

## Method: Generate → Critique → Refine

**Test set generation** (generate_eval_set.py):
A 120B cloud model generates synthetic QA pairs from ChromaDB corpus 
samples. Each pair is evaluated by a critic pass on four axes: 
NATURAL (sounds like a real user query), NAMED (food is explicitly named), 
GROUNDED (answer derivable from document only), DIFFICULTY (label correct).
Failed pairs are refined with critic feedback and retried up to 3 times.
Seed 42 ensures reproducibility.

**Evaluation** (eval_rag.py):
GPT-4o-mini judges each retrieved context for:
- context_relevance: does the retrieved context contain information 
  needed to answer the question?
- faithfulness: can the expected answer be derived solely from 
  the retrieved context?

## Results (March 2026)
- 51 QA pairs (23 easy, 2 medium, 26 hard)
- Avg attempts per pair: 1.90 (critic loop actively improved quality)
- Context relevance: 0.780 ✓ (target > 0.70)
- Faithfulness: 0.771 ✓ (target > 0.70)
- Verdict: PASSED

Full results: eval_results.json
