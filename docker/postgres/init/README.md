# docker/postgres/init/

Any `.sql` or `.sh` file placed here runs automatically, once, the first
time the `postgres` container initializes an empty data directory (this is
a built-in behavior of the official `postgres` Docker image, not custom
tooling).

Empty in Sprint 0 by design — nothing needs bootstrapping before the first
Prisma migration exists. This is where the `pgvector` extension will be
enabled (`CREATE EXTENSION IF NOT EXISTS vector;`) once RAG moves from
future scope to implemented — see `docs/02_DATABASE.md §8` and
`docs/08_RAG.md`.
