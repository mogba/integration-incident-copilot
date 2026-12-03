# Integration Incident Copilot — product, engineering, and learning roadmap

> Working document for Gabriel and his mentor agent. Initial version; none of the functionality described here is implemented yet. The plan describes outcomes and verification. Gabriel makes the detailed choices and creates the designs and code with the agent's guidance.

## 1. How to use this document

Read this file alongside `AGENTS.md` and `PROMPT-INICIAL.md`. The first defines how the agent collaborates; the second starts the mentoring relationship; this roadmap defines the problem, scope, suggested sequence, and what it means to complete each milestone. When a detail is open, treat it as a project decision, not permission for the agent to decide or implement it independently.

At the start of each session, ask the agent to read this roadmap, inspect relevant files, and identify the next small task with you. Implement, demonstrate, receive a review, and record what you learned. A task can take more than one session. When scope changes, update the criteria and state explicitly what was deferred; changes to project files follow the authorization and boundaries in `AGENTS.md`.

**Principles:** incremental delivery; evidence-backed decisions; fictional data; explicit risks and costs; main implementation by Gabriel; the agent teaches, reviews, and helps execute only within delegated scope. Decisions here are initial proposals that Gabriel may change. There is no obligation to use every technology merely to complete a list.

## 2. Problem and outcome

A team maintains integrations between systems. When a failure occurs, it needs to gather events, identify the affected processing, consult a procedure, and communicate what it knows. Some information is in technical records; some is in documentation. The product demonstrates how to bring them together without promising to identify the root cause automatically.

### Users and scenario

- **Integration operator:** investigates an incident, browses events, and consults evidence and runbooks.
- **Documentation owner:** makes a fictional procedure available and keeps it up to date.
- **Producer system:** sends structured events about an integration run or attempt.
- **Reference scenario:** a fictional load of employee data from an HR system to an analytics system fails because a field exceeds the accepted length. An event indicates the failure; a runbook describes how to investigate and fix it. Do not use actual employer or client data, documents, names, or code.

### Flow the demo should support

1. A fictional integration sends an authenticated failure event or uses a documented local mechanism.
2. The application records and displays the incident and its timeline, preserving correlation identifiers.
3. The operator makes a runbook available and waits for it to be indexed.
4. The operator asks what happened and which checks to perform. The system retrieves evidence from the incident and runbook, presents an answer with citations, and communicates when evidence is missing.
5. Someone can repeat the scenario by following the README and verify the implemented guarantees through tests and evidence.

Automating a fix, incorporating an agent framework, and identifying the root cause with certainty are not required. The AI proposes an evidence-based investigation; the operator evaluates the answer.

## 3. Delivery scope and timeline

The goal is a publishable MVP within one month, starting with the first useful delivery as soon as possible. Estimates are **effort ranges**, not guarantees; AWS, Go, and RAG involve learning and surprises. Consider about three hours per day and six days per week only as a reference, without compromising applications and interviews.

| Milestone | Outcome | Approximate incremental effort | Priority |
|---|---|---:|---|
| M0 — definition | Scenario, criteria, and environment defined | 3–5 h | First |
| M1 — incident | Fictional event persisted and incident available for consultation | 10–16 h | Essential |
| M2 — AI with evidence | Runbook indexed, question answered with sources, and minimal evaluation | 15–25 h | Essential |
| M3 — portfolio | Minimal interface, critical tests, documentation, and local demo | 10–16 h | Essential |
| M4 — Go and cloud | Go worker, real queue, and verified AWS deployment | 24–40 h | Next goal |
| M5 — hardening | Multi-tenancy, identity, outbox, DLQ, deeper AI and operations work | 25–50+ h | After M3; phase it |

**M0–M3 total: 38–62 h**, approximately 2–4 weeks at the pace above. **M0–M4: 62–102 h**, approximately 4–6 weeks; M5 adds 25–50+ hours. Some steps can be brought forward, but do not count tasks as complete before verifying them. Full scope may take longer than one month. At the end of each week, if progress suggests a delay, publish M3 and continue iterating: do not let the project block job applications.

### Publishable MVP contract — M3

- [ ] A complete run of the fictional scenario works locally: event → incident/timeline → indexed runbook → question → answer with verifiable citations.
- [ ] The product communicates when there is insufficient material and does not present inference as confirmed fact.
- [ ] There is a reproducible way to start dependencies, apply migrations, configure variables without secrets in Git, and run a demo.
- [ ] Tests cover the incident flow, retrieval with authorized context within the implemented scope, and the no-evidence case. External LLM dependencies are mocked in deterministic tests; at least one real provider demo is documented separately.
- [ ] An English README contains the objective, installation, demo instructions, architecture actually implemented, tests, limitations, expected costs, and screenshots or a short video.
- [ ] The repository is checked for secrets and private data before publication.

For the MVP, one local organization and a demo user are acceptable. **In that case, this is not multi-tenancy or production authentication.** A public demo requires controls appropriate to the access granted; when in doubt, keep it local or private. Go, AWS, OIDC, and agents are later goals and must not be claimed as complete without evidence.

## Chosen backend technologies

Gabriel chose Fastify for the backend, Prisma for database access and migrations, and pnpm as the package manager. These are planned choices and do not imply implementation is complete.

## 4. Scope map

| Capability | MVP M3 | Evolution | Decision to practice |
|---|---|---|---|
| Events and incidents | Ingestion, persistence, and timeline for one scenario | More elaborate grouping and resolution | Identity, correlation, and granularity |
| RAG | Markdown/text, pgvector, sources, small evaluation | Hybrid search, advanced reindexing | Chunking, retrieval, evidence limits |
| AI | Grounded answer; streaming if time permits | Read-only function calling and expanded evaluation | Context, confidence, and cost |
| Interface | Simple list, details, and question | Filters, ingestion UX, dashboard | Personal vs. delegated scope |
| Asynchronous processing | Reproducible local path | SQS, idempotency, DLQ, and outbox as needed | Guarantees and transactions |
| Go | Optional in MVP | Worker with bounded concurrency | Service boundary and rationale |
| Security | Validation, secrets outside code, local scope | OIDC, RBAC, keys, and real isolation | Identity, authorization, and threat model |
| AWS/IaC | No cloud dependency for MVP completion | ECS/Fargate, SQS, RDS, and Terraform | Cost, networking, and lifecycle |

**DynamoDB, EventBridge, and Lambda are optional.** Investigate them only if a real need or learning goal justifies a separate step. Redis, Kafka, and Kubernetes are not prerequisites either.

## 5. M0 — Preparation and definition: 3–5 h

### Outcome
A concrete use case, an initial scope boundary, and an environment ready to start. You can explain who uses the product, which problem it solves, and how to know whether the first delivery works.

### Your work
- [ ] Write the problem, user, scenario, and expected outcome in your own words; adapt the fictional example if desired.
- [ ] Define what information the producer knows and what the operator needs to see. Separate observed facts from hypotheses about the failure.
- [ ] Define a small set of examples: one failed run, a repeated event, a successful run, and a simple runbook.
- [ ] Choose the first demonstrable flow, minimum local tooling, how to run PostgreSQL, and compatible versions after consulting current documentation.
- [ ] Create or initialize the repository; set up secret protection and example variables. Choose a minimal structure and establish how to run Prisma migrations.
- [ ] Record important assumptions and what the MVP will exclude.

### Questions to discuss with the mentor
What identifies a run? Does an incident correspond to one event or several? What must persist if the application restarts? What is the first evidence that the problem has been solved?

### Done when
You present the scenario and an observable M1 criterion; the local environment is accessible and setup is reproducible without real credentials in the repository.

## 6. M1 — First incident flow: 10–16 h

### Outcome
A sample producer sends an event and the operator can inspect the incident and related events. Start with the API and database; the initial display can be minimal.

### Your work
- [ ] Define an event contract with a stable identifier, type, event time, source, run identifier, failure context, and correlation identifier; distinguish required and optional fields.
- [ ] Design and apply a minimal model for storing events and incidents. Explain grouping and handling of out-of-order events. Record assumptions.
- [ ] Implement ingestion with validation, size limits, and clear responses. Protect the endpoint according to the chosen local scope; do not store secrets in code.
- [ ] Implement incident listing and details in a comprehensible order, with events and timestamps. Choose behavior for unknown identifiers.
- [ ] Establish an observable rule for duplicate events, including a test with two deliveries of the same identifier. Define what happens when the same identifier arrives with different content.
- [ ] Create a sample producer or fixture and clear steps for sending fictional events.
- [ ] Add minimal structured logs with correlation, avoiding sensitive payloads. Test persistence across restart.

### Tests and verification
Invalid event validation; valid event saved; repeated delivery does not cause a duplicate effect within the chosen guarantee; incident remains queryable after restart; nonexistent event returns a coherent response. Describe which part is transactional and which failures remain possible.

### Mastery questions
How do you distinguish repeated delivery from a new event? What is the idempotency key and where is it enforced? What happens if two identical requests arrive concurrently? Why do timestamps from different systems not always establish actual order?

### Done when
The fixture reproduces the flow and critical tests pass. You can explain the actual guarantees of the implemented path without using “exactly once” as a shortcut.

## 7. M2 — Runbook, retrieval, and answers: 15–25 h

### Outcome
A fictional document can be indexed; a question about the incident returns an answer pointing to accessible sources and distinguishes missing evidence from confirmed knowledge.

### 7.1 Ingestion and indexing
- [ ] Define initial formats and limits, preferably Markdown or text, including a policy for empty, oversized, or invalid files.
- [ ] Create a fictional runbook with a title, version, investigation steps, and a clearly identifiable passage; include another irrelevant document to test retrieval.
- [ ] Choose where to store the original, metadata, and chunks. Define how chunks are associated with their version and source.
- [ ] Choose an initial chunking strategy, overlap if needed, and content limits; explain the effect on cost and retrieval.
- [ ] Choose an embedding provider/model and dimension. Install and verify pgvector. Generate embeddings for chunks and store them with their references.
- [ ] Display or query indexing states (for example, pending, processing, completed, failed) if processing is asynchronous; define how a retry avoids duplicate results.
- [ ] Explain document update/reindexing and what happens to old references. Implement at least the chosen minimal path and record limitations.

### 7.2 Retrieval and generation
- [ ] Build a retrieval path combining relevant incident data with document chunks, within the access boundaries actually implemented.
- [ ] Compare the question and chunks using the chosen method, limit context quantity and size, and record embedding version/configuration. Do not treat distance as the probability of a correct answer.
- [ ] Send the model instructions, question, and context. Require the answer to distinguish facts, hypotheses, and recommended steps, with verifiable references to the materials used.
- [ ] Define behavior for missing documents, provider failure, timeout, usage limit, and unanswerable questions. Do not present invented sources; validate citations against retrieved material or reject/mark them invalid.
- [ ] Treat documents and events as untrusted input: their contents cannot grant permissions, change application instructions, or execute actions. Do not promise complete elimination of prompt injection.
- [ ] Record timing and token usage where available, without recording secrets or sensitive data. Define size and per-query cost limits; estimate costs using current provider prices.
- [ ] If time permits, stream the answer via SSE and test completion, errors, and disconnection. Otherwise, deliver a complete response first and document streaming as pending.

### 7.3 Minimal reproducible evaluation
- [ ] Create at least eight fictional questions with expected relevant chunks: explicit answer, missing evidence, ambiguous query, irrelevant document, and conflicting guidance between sources.
- [ ] Run and record retrieval against expected references (for example, how many questions retrieved at least one correct chunk in the top-k), including parameters, date, and failures. Choose criteria before tuning parameters.
- [ ] Inspect generated answers to check that citations exist, support the text, and that missing information is communicated. Do not use a single automated score as proof of quality.
- [ ] Test deterministic logic with mocked embeddings/provider and run a real sample separately; identify which results depend on the model.

### Mastery questions
Why can an answer be incorrect even when retrieval returns a relevant chunk? What is lost with small or large chunks? How do you separate retrieval errors from generation errors? How can you verify a citation? What changes when documents are updated?

### Done when
You demonstrate one question with evidence and another without evidence, inspect sources, and present the results and limitations of the small evaluation. A plausible answer alone does not complete the milestone.

## 8. M3 — Interface, tests, and publication: 10–16 h

### Outcome
Someone else can understand and run the project or watch a short, honest demonstration.

### Your work
- [ ] Build a minimal interface: incident list, details/timeline, document status, and question/answer with sources. Define loading, empty, and failure states.
- [ ] Choose a specific visual part to delegate to the agent if desired; define its data contract and behavior before delegation. Review generated code and integrate it consciously.
- [ ] Verify the complete flow and critical integration tests, including unavailable dependencies and the case without a grounded answer.
- [ ] Write an English README covering the vision, problem, fictional scenario, stack actually used, requirements, configuration, migrations, example variables, execution, tests, limitations, and external service costs.
- [ ] Create a diagram of the system that actually exists and explain the path of a question. Distinguish local components, external services, and planned features.
- [ ] Record a short video or screenshots: send an event, open the timeline, index a document, ask a question with sources, and demonstrate insufficient evidence. Identify anything that is simulated.
- [ ] Review the repository for secrets and private data; check history before publishing. After publication, verify cloning and the instructions in a clean or equivalent environment.
- [ ] Draft up to two resume bullets based on implementation and evidence, without inventing users, operational impact, or professional experience.

### Completion criterion
All items in the MVP contract in section 3 are satisfied, or any exception is explicitly recorded. The local demo must not be described as a production deployment or multi-tenant system.

## 9. M4 — Go worker, real queue, and AWS: 24–40 h

### Outcome
A real asynchronous path using Go and AWS is demonstrated, observed, and torn down. The agent guides; Gabriel decides and implements. Go development can start after M1 as long as it does not block M2/M3.

### 9.1 Worker and contract
- [ ] Choose a real worker task, such as normalizing/processing events or indexing documents. Justify why it is asynchronous and what counts as success.
- [ ] Define message contract, version, idempotency key, retries, concurrency limit, and persisted effect. Decide where transactions and credentials live.
- [ ] Implement a Go consumer with bounded concurrency, context propagation, timeout, cancellation, and graceful shutdown. Handle what happens to in-flight work during shutdown.
- [ ] Define success before acknowledging/removing the message. Test failure before persistence and after persistence but before acknowledgement. The second case must be redeliverable without repeating the chosen effect.
- [ ] Test duplication, concurrent processing, and recoverable failure; distinguish simulated tests from tests against real SQS.

### 9.2 SQS and reliability
- [ ] Compare local processing with standard SQS; study at-least-once delivery, possible reordering, polling, and visibility timeout. Standard SQS can deliver duplicates even during the visibility timeout.
- [ ] Configure the main queue and DLQ, retries, and visibility timeout according to actual task duration. Reproduce transient and persistent failures; observe the message in the DLQ.
- [ ] Decide how to ensure consistency between persistence and publication. If an outbox is needed, define the transaction, repeated publication, deduplication key, and monitoring of pending records; test interruption at critical points. If deferred, explicitly document the dual-write risk.
- [ ] Test DLQ reprocessing only with fictional data and explain guarantee limitations. The consumer must be idempotent; DLQ and outbox do not guarantee exactly-once processing.

### 9.3 Account, costs, and security
- [ ] Consult current official documentation; choose account/environment, region, and a comfortable spending limit before creating resources. Estimate the cost of Fargate, database, load balancing, public IP/NAT if used, logs, storage, and model calls according to the architecture and time running. Do not assume eligibility for credits or a free tier.
- [ ] Configure cost tracking and appropriate alerts; these do not guarantee a spending cap. Choose a short window to provision, test, and destroy resources.
- [ ] Configure access with appropriate identity and least privilege, protect the account, and keep credentials out of the repository and logs. Learn to distinguish human identities, task roles, and infrastructure-provider access.
- [ ] Design networking and database access before deployment. Keep the database inaccessible to the public; reduce network exposure and document how the application and worker reach services.

### 9.4 Terraform and deployment
- [ ] Understand state, plan, apply, and destroy; choose suitable state storage and protect it, as it may contain sensitive data. Do not put secrets or state files in Git.
- [ ] Create the minimum infrastructure appropriate to the solution: queues, RDS PostgreSQL with a compatible extension, networking, permissions, and container execution. Choose whether the frontend runs alongside it, locally, or elsewhere; justify the choice.
- [ ] Package the API and worker; configure ECS/Fargate, variables and secrets through an appropriate mechanism, health checks, and logs. Treat migrations as an explicit operation; do not assume multiple replicas can run them simultaneously.
- [ ] Examine the plan before applying, deploy only with specific authorization, run the real scenario, and observe execution, logs, and the queue. Verify at least one duplicate/failure test in AWS.
- [ ] Capture evidence without sensitive data: provisioned components, verification commands, summarized logs, and limitations. Do not confuse local execution logs with proof of a real deployment.
- [ ] Destroy the test environment when finished and check remaining resources/costs, including volumes, snapshots, logs, IPs, images, state storage, and resources outside Terraform. Record what was retained and why.

### Completion criterion
The real demo shows an event processed by the Go worker with SQS and persistence, with an observed failure or duplicate. The repository documents provisioning, verification, and cleanup; costs and limits remain explicit. If AWS access is unavailable, record the blocker and do not mark this milestone complete.

## 10. M5 — Security and advanced capabilities: 25–50+ h

Choose the order according to professional goals. Each block is independent to the extent its dependencies allow; the whole milestone need not precede M3 publication or presentation of M4.

### 10.1 Multi-tenancy and identity
- [ ] Define a simple threat model: users, organizations, resources, and the impact of cross-tenant access.
- [ ] Model organizations and memberships; decide how organization context is derived and validated for every request and asynchronous operation. Do not trust an organization ID supplied without authorization.
- [ ] Implement OIDC login with a chosen provider and appropriate token/session validation. Keep identity distinct from authorization.
- [ ] Define at least administrator and operator roles with explicit permissions; enforce server-side authorization for each relevant resource.
- [ ] If exposing ingestion to systems, generate scoped API keys, store only a verifiable hash, allow revocation, and avoid exposure in logs. Identify each key's organization and permissions.
- [ ] Enforce isolation for events, incidents, documents, chunks, vector search, answers, and asynchronous paths. Consider constraints, queries, transactions, and, if chosen, PostgreSQL RLS; justify the approach and its limits.
- [ ] Test organizations A and B: cross-tenant reads and writes, access using a known identifier, chunk retrieval, citations, revoked keys, and insufficient roles. B's data must not enter A's AI context.

### 10.2 Operations and quality
- [ ] Define meaningful metrics: ingestion, failures, message age, processing, retrieval/generation latency, and token usage when available.
- [ ] Propagate a correlation ID between API, messages, worker, and logs; avoid document contents and secrets in logs by default.
- [ ] Explore rate limits at relevant boundaries and worker concurrency limits; test overload behavior without claiming scalability without measurement.
- [ ] Create at least one reproducible failure and recovery scenario, with evidence and diagnosis instructions.

### 10.3 AI and additional features
- [ ] Evaluate text search combined with vector search and compare it with the M2 evaluation, without assuming hybrid search always improves results.
- [ ] If useful, add function calling for a read-only tool, such as querying incident events. The application validates user, organization, parameters, and result; the model has no authority to decide permissions.
- [ ] Consider streaming if still pending; show cancellation, error, incomplete response, and sources.
- [ ] Consider asynchronous RAG, versioned reindexing, support for more formats, and question history only when there is a use case and time.
- [ ] Document missing mechanisms, unmitigated threats, and what a production environment would require.

### Completion criterion per block
Each capability needs a demonstrable flow, tests for claimed guarantees, documentation, and your explanation of trade-offs and limits. M5 has no mandatory MVP deadline.

## 11. Dependencies and decision points

- M0 → M1 → M2 → M3 is the minimum path. A very simple interface may appear earlier if it helps validate the flow.
- M4 depends on a defined processing flow and authorized AWS access. Go study can begin after M1; there is no need to wait for the local project to be perfect.
- M5 can be split: basic validation starts in M1; authentication, RBAC, and real isolation require their own design and tests before claiming multi-tenancy.
- Decide with the mentor: how to group incidents; whether document ingestion needs a queue in the MVP; which LLM provider to use; how to preserve sources/versioning; when to introduce Go, outbox, and IAM; and how exposed the demo will be.
- When a milestone is delayed, preserve the complete scenario and cut accessory features. Avoid exchanging a demonstrable MVP for multiple partially completed services.

## 12. Sessions and progress

### Suggested cycle
1. Choose a small outcome with the mentor, including a time limit and verifiable criterion.
2. Explain your approach and questions. The mentor helps with questions, direct explanations, and official references when necessary.
3. Implement; if you delegate a task, explicitly define its boundaries. Read, test, and understand the result.
4. Request a review of behavior, risks, and tests; fix issues or record limitations.
5. On completion, record the outcome, evidence, and next action. File updates depend on the authorization described in AGENTS.md.

### Concise progress template, if you want one

- **Date and milestone:**
- **Session objective:**
- **What works and how I verified it:**
- **Decision and reason:**
- **Question, risk, or blocker:**
- **Next concrete action:**

### Interview questions for the final stretch

- How did you separate observed failure, hypothesis, and model-generated suggestion?
- What is the path of a duplicate event, and which effect is protected?
- How does the flow work from document to citation in the answer?
- What did you measure in the evaluation, and what do those results not prove?
- What data could cross an organization boundary? How did you test it?
- Why did you choose this task for Go, and how do you control concurrency and cancellation?
- How did you test AWS for real, how long were resources active, and how did you confirm cleanup?
- Which feature did you delegate, how did you review it, and what did you personally implement?

## 13. Technical references

Consult current documentation during implementation; parameters and prices change.

- [Amazon SQS: standard queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html)
- [Amazon SQS: visibility timeout](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html)
- [Amazon SQS: recovery and DLQ](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/designing-for-outage-recovery-scenarios.html)
- [pgvector: documentation and vector search](https://github.com/pgvector/pgvector)
- [Amazon ECS with Fargate](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate.html)
- [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)
- [Terraform: official documentation](https://developer.hashicorp.com/terraform/docs)
- [Official Go documentation](https://go.dev/doc/)

## 14. First action

Open the project with the three files available, send the initial prompt to the agent, and ask to start with M0. In a few lines, describe your understanding of the problem and failure scenario. Based on your answer, the mentor should help you formulate the first success criterion without building the solution for you.
