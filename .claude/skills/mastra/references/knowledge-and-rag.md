# Documents versus inventory

Separate unstructured local guides from structured rental/event/restaurant inventory. Search canonical rows using hard filters and verified IDs; optional semantic ranking must not bypass authorization, price or date filters. Keep structured fallback on embedding failure, never on access denial. Do not create parallel vector truth.

For travel articles, evaluate chunking, source citations, freshness and scope; verify embedding model/version/dimension and source hash before reuse. New Knowledge importers in 1.86 are experimental; use only after measured need and isolated testing. Do not ingest private customer records into a shared index.

Official: [knowledge](https://mastra.ai/docs/knowledge/overview), [Supabase vectors reference](../../supabase/references/vectors-and-search.md).
