# M0 scenario decisions

Status: in progress. These decisions describe the planned scenario; no functionality has been implemented or verified.

## Scenario

A fictional bookstore imports book editions from Open Library into its catalog. The Integration Incident Copilot investigates the integration from outside the loader. Start with a known evidence source and adapt to the loader's existing tables. The mechanism for configuring access remains open.

## Load behavior

- A load permits partial success. Valid editions can be processed when another edition fails.
- Reject a new load immediately when another load is running.
- For the initial local scenario, use one loader instance and reconcile executions left in `processing` at startup by marking them as failed.
- When an existing edition appears in another load, update its catalog record.
- If an edition update fails, keep its previous catalog record intact.
- Save an edition even if fetching one of its authors fails. Treat the edition as partially processed, count it only in `failure_count` rather than `success_count`, and record the error in `ingestion_inbox_errors`. A later load that successfully fetches the missing author completes the relationship with the saved edition.
- Apply the same partial-processing and recovery behavior when fetching the edition’s work fails.
- In the initial failure scenario, the destination title field accepts up to 32 characters. Simulate a later response for the same edition identifier with a changed title longer than 32 characters. The attempted update fails.

## Evidence

- Identify the failed edition using its source identifier and associate the error with the load execution.
- Record the complete source record and a content hash computed from all its fields. The representation, hash algorithm, and handling of schema versions remain to be decided.
- For the title-length failure, include the affected field, length of the attempted value, and destination column limit in the error message. The recorded content supports comparison with that message.
- A stack trace may be recorded for other errors. Its collection and exposure remain to be decided.
- Documentation and integration configuration are potential evidence sources for investigations.

## Proposed loader tables

`ingestion_inbox` represents a load execution and contains:

- `id`, an incremental numeric identifier.
- `date_start` and `date_end`.
- `source`, such as a CSV filename, and `source_link` when needed.
- `state`, with `processing`, `success`, `success_partial`, and `failure`.
- `success_count` and `failure_count` start at zero and are updated when processing finishes. Errors are also persisted at the end of the load. If processing stops before that point, the counts may remain zero and errors collected during the load may be lost.
- Persist the collected errors, final counts, and final execution state together in one database transaction.
- A `total_count` for tracking completion percentage is a possible future enhancement.

`ingestion_inbox_errors` groups the problems for a failed record in one row. It has an incremental numeric `id`, an `ingestion_id` referring to the execution, a nullable `record` JSON object, and an `errors` JSON array. Each error in the array contains a `message` and may contain a `stack_trace`. When present, `record` contains the source record's `id`, complete `content`, and `content_hash`. A nullable record allows an error affecting the whole execution. Count failed records per execution by distinct `record.id`; execution-level errors do not count as failed records.

The error table name and fields describe the proposed initial structure. The concurrency mechanism and the exact representation of errors remain open.

## First demonstration

After a partially successful load, an operator asks the Copilot which edition failed. The Copilot identifies the edition and points to the error record used as evidence. Verify that the previous catalog record remains intact after the failed update.

## Catalog data decisions

The catalog will store editions, authors, and works as separate entities. It will retain both edition-to-author and work-to-author relationships. The work-to-author relationship will also preserve the source fields `role` and `as` when provided. Simple lists and lists of objects will be stored as JSON.

Each entity will have an internal numeric `id` for database relationships and retain the original Open Library `key` unchanged in a separate column. The `key` identifies the source record for synchronization and should be unique within each entity table.

Date conversion will be chosen per field. For example, preserve `publish_date` as provided because it may be incomplete. Where conversion is appropriate, retain the original value and store the converted value in a separate native date or timestamp column. The handling of invalid and ambiguous values remains open.

## Backend technology decisions

pnpm is the chosen package manager. Fastify is the chosen backend framework. Prisma is the chosen tool for database access and migrations. These choices have not yet been implemented.

## Local PostgreSQL verification

PostgreSQL runs locally through Docker Compose using the `postgres:17` image and a named data volume. The database port is bound to localhost, and the password is supplied through a local `.env` file excluded by `.gitignore`.

The Docker client, server, and Compose were available. A SQL query reported PostgreSQL 17.12. A test row remained available after the container was recreated, and the test table was subsequently removed.

## Open decisions

- Define a concrete sample load and how the failure is reproduced.
- Refine the proposed loader tables and define how the Copilot reads them.
- Define hash inputs and versioning, and the duplicate rules appropriate to this integration.
- Complete and document the reproducible local setup required for M0, including remaining project dependencies.
