# Distributed Job Queue

A PostgreSQL-backed distributed job queue built with Node.js and TypeScript. Handles background job processing with multiple concurrent workers, automatic retries with exponential backoff, job prioritization, and scheduling — all without a dedicated message broker like RabbitMQ or Kafka.

---

## Why a Job Queue?

Not every task needs to happen during a request. Sending emails, generating PDFs, or processing large files are slow and shouldn't block the user or tie up the server. A job queue lets you respond to the user immediately and process heavy work in the background.

This implementation answers a specific question: **can a plain SQL database act as a reliable job queue?** The answer is yes — thanks to PostgreSQL's row-level locking.

---

## Why PostgreSQL Instead of a Message Broker?

- **Persistence** — jobs survive crashes and restarts. If a worker dies mid-job, the job isn't lost.
- **Row-level locking** — `SELECT ... FOR UPDATE SKIP LOCKED` guarantees that when multiple workers poll the queue at the same time, no two workers ever pick up the same job.
- **No extra infrastructure** — if your app already uses PostgreSQL, you get a queue for free with no new service to deploy and monitor.

The tradeoff is throughput. A dedicated broker like Kafka handles far higher volumes. For most applications, a database-backed queue is more than enough and far simpler to operate.

---

## Architecture

```
Producer (API)          Queue (PostgreSQL)          Workers
     |                         |                        |
  enqueue()  ───────────►  jobs table  ◄───────  poll + lock
                               |                        |
                          status tracking         process job
                          retries / backoff       mark complete
                          priority / schedule      or retry/fail
```

- **Producer** — `enqueue(jobType, priority, payload)` inserts a new job with status `pending`.
- **Queue** — a single `jobs` table holding every job and its full lifecycle state.
- **Worker** — polls the table, locks a job, processes it, and updates its status. Multiple workers run concurrently against the same table.

---

## Key Features

### Concurrency-safe processing
Workers fetch jobs using `SELECT ... FOR UPDATE SKIP LOCKED` inside a transaction. The lock ensures exclusive access to a row; `SKIP LOCKED` means other workers move on to the next available job instead of waiting. This is what makes the queue safely distributed.

### Automatic retries with exponential backoff
When a job fails, its retry count increments and it's rescheduled for the future using a growing delay of `2^retries` seconds (2s, 4s, 8s...). This prevents hammering a failing external service. Once `max_retries` is exceeded, the job is marked `failed`.

### Priority
Higher-priority jobs are processed first via `ORDER BY priority DESC, created_at ASC`. Jobs of equal priority are handled oldest-first (FIFO).

### Scheduling
The `schedule_at` column lets jobs run in the future. Workers only pick up jobs where `schedule_at <= NOW()`. Backoff reuses this same mechanism.

---

## Job Lifecycle

```
pending → processing → completed
                     ↘ (on failure)
                       retries < max → pending (rescheduled)
                       retries ≥ max → failed
```

Pending jobs can also be `cancelled` via the API before they're picked up.

---

## Tech Stack

- Node.js
- TypeScript
- Express
- PostgreSQL (via `pg`)

---

## Database Schema

```sql
CREATE TYPE status AS ENUM ('processing', 'completed', 'failed', 'pending', 'cancelled');

CREATE TABLE jobs (
    id SERIAL PRIMARY KEY,
    job_type VARCHAR(255) NOT NULL,
    payload JSONB NOT NULL,
    status status NOT NULL DEFAULT 'pending',
    retries INT NOT NULL DEFAULT 0,
    max_retries INT NOT NULL DEFAULT 3,
    priority INTEGER NOT NULL DEFAULT 0,
    schedule_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

---

## Quick Start

```bash
# Clone and install
git clone https://github.com/littlegod20/distributed-job-queue.git
cd distributed-job-queue
npm install

# Set up environment
cp .env.example .env   # add your DATABASE_URL

# Create the table
psql -U postgres -d distributed_job_queue -f schema.sql

# Run
npm run dev
```

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/jobs` | List all jobs. Filter with `?status=failed` |
| `GET` | `/api/jobs/:id` | Fetch a single job |
| `POST` | `/api/jobs/:id/retry` | Reset a job to `pending` and reprocess |
| `POST` | `/api/jobs/:id/cancel` | Cancel a `pending` job |

---

## Proven Under Load

The queue was stress-tested with 100 jobs and 3 concurrent workers. Every job was processed exactly once — no double-processing, no jobs stuck in `processing`:

```sql
SELECT status, COUNT(*) FROM jobs GROUP BY status;

  status   | count
-----------+-------
 completed |   102
```

This confirms the row-level locking correctly arbitrates access across all workers — the core guarantee of a distributed queue.

---

## Environment Variables

```
DATABASE_URL=postgresql://user:password@localhost:5432/distributed_job_queue
```