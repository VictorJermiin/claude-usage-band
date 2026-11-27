# Jev-style decision models (for later use)

Notes on local, open-weight alternatives to TypeSafe's **Jev**: a model that
picks between predefined answer options for a piece of text and returns a probability
for each option, without generating text. Jev itself is closed and hosted, so these
are candidates for running a Jev-like model locally in this mod.

Researched 2026-11-27. Benchmarks are mostly self-reported and small; verify on
our own examples before relying on either.

## Shortlist

Both are ~4B parameters, which fits a laptop with 14 GB RAM and no dedicated GPU
(4-bit quantized ≈ 3 GB RAM).

### decider-4b (Mapika)
- Larger sibling of `Mapika/decider-2b` (Hugging Face), the most-used open Jev reproduction.
- Qwen3.5-based fine-tune, Apache-2.0.
- JevBench: **88.6% accuracy**, coherence 78.4 (decider-2b: 84.9%, 71.7).
- Source: [JevBench paper](https://arxiv.org/pdf/2611.31533)

### kev-4b (Kev family)
- Repo: <https://github.com/jaredpalmer/kev>. A family of Jev-like models built on Qwen3.5/3.8;
  you can train and run them yourself.
- Out-of-domain score **0.79 vs Jev 0.86**. kev-8b only reaches 0.80, so the 4B is
  the better trade-off.
- Source: [Latent Space roundup](https://latent.space/p/ainews-here-are-6-clones-of-jev-in/)

## Expectations
- No open model under ~5B matches Jev. Expect roughly 5–10 points worse than Jev on
  typical tasks, and more on hard ones.
- Rejected for quality: Laya (0.4B, inconsistent across benchmarks and sensitive to the
  order of the options) and JevK5 v0.3 (68% on decidebench).

## Other references
- [decidebench](https://github.com/choyiny/decidebench): accuracy, cost and latency benchmark
- [Open Jev collection (HF)](https://huggingface.co/collections/Ferr0/open-jev-typed-decision-models)
- [Jev Decision Index](https://aisocratic.org/news/community-jev-decision-index-tracks-open-reproductions-of-typesafes-decision-model-r2gcx9)
