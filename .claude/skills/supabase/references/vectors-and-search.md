# Vectors and search

SAN-1762 owns shared search contracts and SAN-1765 owns incremental embeddings. Reuse canonical SQL, actual listing IDs, typed hard filters, deterministic ranking and existing worker semantics. Search current business inventory first; external sources do not establish internal availability or successful booking.

- Structured SQL must work independently of embeddings. Apply actor scope, neighborhood, currency, budget, furnishing and other known hard filters before LIMIT/ranking. Unknown amenities are not matches. Results use stable IDs and truthful provenance; no invented coordinates, price or availability.
- Preserve exact model/version/dimension/document hash and namespace cache/index. Legacy gemini-embedding-001:768:v1 is a source contract to verify, not proof every stored vector matches. Only reuse compatible verified vectors; regenerate incrementally per module. Never mix models even if dimensions match.
- Verify actual pgvector extension/schema/operator grants and distance metric. For small corpus compare exact search first; use HNSW/other index only if benchmark demonstrates benefit. ANN can return too few rows after filtering; test filtered distractors and actual recall, do not promise exact results from approximate rank alone.
- Reuse existing lease/claim worker, versioned unique key and source hash. Stale job cannot overwrite new version or deleted record. One scheduler, bounded retry, idempotent processing and versioned rollout/rollback.
- On provider/retrieval failure use deterministic structured search with same hard constraints and scope; never fallback on explicit denial or leak private results.

Proof: representative English/Spanish golden queries, hard-filter boundaries, exact vs approximate recall and latency, current model metadata/hash coverage, incompatible model rejection, deleted/changed records, concurrent retries, outage and cross-user denial. Record actual result IDs and measured tradeoffs. No vector backfill blocks first Rentals.

References: [pgvector](https://github.com/pgvector/pgvector), [hybrid search](https://supabase.com/docs/guides/ai/hybrid-search), [automatic embeddings](https://supabase.com/docs/guides/ai/automatic-embeddings).
