# 📬 Email Scheduler

A full-stack email scheduler. Users schedule emails for a specific time from a dashboard, and a persistent BullMQ + Redis queue sends them through Ethereal (fake SMTP) with concurrency, delay, and per-sender hourly rate limits. Jobs survive restarts and are never sent twice.

**Stack:** TypeScript, Express, BullMQ, Redis, PostgreSQL, Elasticsearch, Nodemailer (Ethereal), Next.js, Tailwind CSS

***Demo video:*** <https://www.loom.com/share/09976b8026a64124b772519f6765a74e>

# How to run

**1. Infrastructure (Postgres, Redis, Elasticsearch) from the project root:**

```bash
docker compose up -d
```

**2. Backend (Express API + BullMQ worker + Bull Board):**

```bash
cd backend
npm install
cp .env.example .env      # Windows: copy .env.example .env
npm run dev               # http://localhost:4000
```
***Live queue dashboard:*** http://localhost:4000/admin/queues

**3. Frontend:**

```bash
cd frontend
npm install
echo NEXT_PUBLIC_API_URL=http://localhost:4000 > .env.local
npm run dev               # http://localhost:3000
Ethereal Email and env variables
```
Ethereal needs no manual setup. On first start the backend creates two Ethereal sender accounts and stores them in the database. Each sent email gets a preview link ("View on Ethereal" in the dashboard).

Env Variables

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL`, `REDIS_URL`, `ELASTICSEARCH_URL` | Service connections (defaults match `docker-compose.yml`) |
| `WORKER_CONCURRENCY` | Parallel jobs (default `5`) |
| `MIN_DELAY_MS` | Minimum gap between sends (default `2000` = 2 s) |
| `MAX_EMAILS_PER_HOUR_PER_SENDER` | Default hourly limit (default `200`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google login (redirect: `http://localhost:4000/auth/google/callback`) |
| `JWT_SECRET` | Session signing key (`openssl rand -hex 32`) |
| `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_REDIRECT_URI` | Slack alerts (redirect: `http://localhost:4000/api/slack/callback`; enable Incoming Webhooks in the Slack app) |
| `FRONTEND_URL`, `PORT` | CORS/redirects and API port |


# Architecture

- **Scheduling:** The API saves each email in PostgreSQL and adds one BullMQ delayed job (jobId = email id) timed to its send time. No cron is used.

- **Persistence on restart:** Jobs live in Redis (AOF on), so they still fire on time after a restart. On startup, reconcileQueue() re-adds any scheduled email missing from Redis. A status check plus an atomic scheduled → processing update prevents duplicate sends.

- **Concurrency and delay:** The worker runs with WORKER_CONCURRENCY, and a BullMQ limiter enforces MIN_DELAY_MS (2 seconds) between sends.

- **Hourly rate limit:** A Redis counter per sender per hour, safe across workers. Over the limit, the job is delayed to the next hour (never dropped), and a Slack message is sent once per sender per hour (skipped if Slack isn't connected).

- **Under load (1000+ emails):** Send times are pre-spread across hours, throttled by concurrency and the limiter, and any overflow moves to the next hour.

# Features implemented

***Backend***

- Scheduler: schedule API, PostgreSQL storage, BullMQ delayed jobs (no cron)
- Persistence: survives restarts, startup reconciliation, no duplicates (idempotent)
- Concurrency: configurable worker concurrency
- Rate limiting: per-sender hourly limit (Redis), configurable delay, overflow delayed to next hour
- Multiple Ethereal senders
- Slack OAuth with live rate-limit alerts, connect/disconnect anytime
- Elasticsearch search over scheduled and sent emails
- Live Bull Board dashboard
- Auth: Google OAuth and email/password, JWT cookie, per-user data

***Frontend***

- Login page (Google and email/password)
- Dashboard with user name, email, avatar, logout, and live Scheduled / Sent counts
- Scheduled and Sent lists with loading, empty, and error states
- Search, filter, star, delete, refresh
- Email detail page
- Compose page: sender, recipients, CSV/text upload with detected count, subject, delay, hourly limit, rich-text editor, Send and Send Later
- Toasts and Slack connect/disconnect

# Assumptions and trade-offs

- Emails are sent from Ethereal accounts, so "From" lists those senders (not the user's own address).
- No attachments.
- If the server crashes mid-send, that one email may be retried after restart.
- The send-delay limiter is queue-wide; the hourly limit is per sender, using UTC clock hours.
