# Integration Incident Copilot

Integration Incident Copilot is a learning and portfolio project for investigating failures in asynchronous integrations. Its planned outcome is a tool that helps an operator connect an incident to its events, integration configuration, and documentation, then ask questions grounded in that evidence.

The current implementation focuses on the data-producing side of the scenario. A fictional bookstore imports public book metadata from Open Library into a local catalog. The importer records each run and its errors in PostgreSQL, providing a starting point for a future investigation flow.

## Current capabilities

- A Fastify server exposes a `GET /health` endpoint.
- An Open Library worker discovers editions through paginated requests and imports editions, authors, works, and their relationships.
- Each run records its state, timestamps, counters, and individual errors. Valid records can be processed when others fail.
- PostgreSQL advisory locks and a fencing generation coordinate concurrent executions for the same operation.
- The worker can run on demand or on a daily schedule.

The incident investigation interface, document indexing, AI-generated answers, citations, and AWS deployment are planned. The application is intended for local development and does not yet implement production authentication or multi-tenant isolation.

## Requirements

- Node.js 26 and pnpm. Development has been verified with Node.js 26.1.0 and pnpm 10.33.4.
- Docker and Docker Compose for the local PostgreSQL 17 database.
- Internet access for the Open Library import.

## Local setup

1. Copy the example configuration if you do not already have a `.env` file.

   ```bash
   cp .env.example .env
   ```

2. In `.env`, choose a local `POSTGRES_PASSWORD` and use the same password in `DATABASE_URL`. URL-encode special characters in the connection string. Keep `.env` out of version control. `WORKER_TIMEZONE` is used by the scheduled worker.

3. Install dependencies and start PostgreSQL.

   ```bash
   pnpm install
   docker compose up -d
   ```

   Installation generates the Prisma Client. The database is bound to `127.0.0.1:5432`, and the named Docker volume preserves data when the container is recreated.

4. Apply the existing migrations.

   ```bash
   pnpm prisma:deploy
   ```

   To check migration status, run `pnpm prisma:status`.

5. Start the API.

   ```bash
   pnpm dev
   ```

   In another terminal, verify the endpoint.

   ```bash
   curl http://127.0.0.1:3000/health
   ```

   The response is `{"status":"ok"}`. To run compiled JavaScript, use `pnpm build` followed by `pnpm start`.

## Run the importer

Run a single import with:

```bash
pnpm worker:import_open_library:run
```

To keep a worker running and schedule an import at noon in the configured `WORKER_TIMEZONE`, use:

```bash
pnpm worker:import_open_library:schedule
```

The scheduled process must be running at the scheduled time. A stopped process does not backfill a missed run.

The `ingestion_props` object in `src/workers/import_open_library.ts` sets `page_size` and `max_records`. The initial values are 10 records per page and at most 20 records per run. Each run starts at offset zero. Open Library requests that full bulk imports use its monthly data dumps, rather than repeated API requests. [Open Library API guidelines](https://openlibrary.org/developers/api)

The current demonstration limits edition titles to 32 characters. Longer titles are recorded as failures, so a real import may report partial success or failure. A missing work or author can also leave an edition partially processed and produce an error entry.

To inspect recent runs and errors through the local database:

```bash
docker compose exec db psql -U copilot -d integration_incident_copilot \
  -c 'SELECT id, state, success_count, failure_count FROM ingestion_inbox ORDER BY id DESC LIMIT 10' \
  -c 'SELECT ingestion_id, record, errors FROM ingestion_inbox_errors ORDER BY id DESC LIMIT 10'
```

## Tests and database tools

```bash
pnpm test
pnpm prisma:validate
pnpm prisma:status
```

The tests require the configured PostgreSQL database with migrations applied. They create and remove temporary records with unique test identifiers. Lock tests also terminate their own test database sessions to exercise recovery.

Other Prisma scripts in `package.json` include `prisma:generate`, `prisma:migrate`, `prisma:format`, and `prisma:studio`.

## Current boundaries

- Import processing is sequential within each page. The separation of page retrieval from worker orchestration and batch database writes is under discussion.
- Counts and collected errors are saved at the end of a run. An interruption before finalization can leave partial catalog changes while losing in-memory error details.
- The lock protection applies to PostgreSQL writes executed through the guarded worker API. External effects require their own coordination.
- The current source pagination does not provide a persisted checkpoint or a guaranteed snapshot of the changing Open Library catalog.
- The Open Library integration uses public metadata. The bookstore and incident scenario are fictional. See [Open Library licensing](https://openlibrary.org/developers/licensing) for the source data's terms.

## Stop the local database

```bash
docker compose down
```

This stops and removes the Compose container and network. The named database volume remains available for a later start.

The [roadmap](ROADMAP.md) describes the broader goals, and [scenario decisions](docs/m0-scenario-decisions.md) record the current design choices and verification notes.
