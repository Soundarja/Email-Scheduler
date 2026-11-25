import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { pool } from "../db/pool";
import { emailQueue } from "../queue/emailqueue";
import { env } from "../config/env";
import { syncEmails, searchEmails, removeFromIndex } from "../services/search";
import { requireAuth } from "../middleware/auth";

export const emailsRouter = Router();
emailsRouter.use(requireAuth);

const HOUR = 3600 * 1000;

const scheduleSchema = z.object({
  senderId: z.number().int(),
  recipients: z.array(z.string().email()).min(1),
  subject: z.string().min(1),
  bodyHtml: z.string().min(1),
  startAt: z.coerce.date().optional(),
  delaySeconds: z.number().min(0).default(2),
  hourlyLimit: z.number().int().min(1).optional(),
});

function planTimes(count: number, startMs: number, delayMs: number, limit: number) {
  const perHour = new Map<number, number>();
  const times: number[] = [];
  let t = startMs;
  for (let i = 0; i < count; i++) {
    let bucket = Math.floor(t / HOUR);
    while ((perHour.get(bucket) ?? 0) >= limit) {
      t = (bucket + 1) * HOUR; // jump to the next hour
      bucket = Math.floor(t / HOUR);
    }
    perHour.set(bucket, (perHour.get(bucket) ?? 0) + 1);
    times.push(t);
    t += delayMs;
  }
  return times;
}

emailsRouter.post("/schedule", async (req, res) => {
  const parsed = scheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const d = parsed.data;
  const userId = (req as any).userId as number;

  const senderRes = await pool.query("SELECT * FROM senders WHERE id = $1", [d.senderId]);
  if (senderRes.rowCount === 0) return res.status(404).json({ error: "Sender not found" });

  const limit = d.hourlyLimit ?? senderRes.rows[0].hourly_limit ?? env.maxEmailsPerHour;
  const startMs = (d.startAt ?? new Date()).getTime();
  const times = planTimes(d.recipients.length, startMs, d.delaySeconds * 1000, limit);

  const items = d.recipients.map((to, i) => ({
    id: randomUUID(),
    to,
    at: times[i],
  }));

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const it of items) {
      await client.query(
        `INSERT INTO emails (id, user_id, sender_id, to_email, subject, body_html, scheduled_at, hourly_limit)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [it.id, userId , d.senderId, it.to, d.subject, d.bodyHtml, new Date(it.at), limit]
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  const now = Date.now();
  await emailQueue.addBulk(
    items.map((it) => ({
      name: "send-email",
      data: { emailId: it.id },
      opts: { jobId: it.id, delay: Math.max(0, it.at - now) },
    }))
  );

  await syncEmails(items.map((it) => it.id));

  res.status(201).json({
    scheduled: items.length,
    firstAt: new Date(items[0].at),
    lastAt: new Date(items[items.length - 1].at),
  });
});

emailsRouter.get("/counts", async (req, res) => {
  const userId = (req as any).userId;
  const { rows } = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE status IN ('scheduled','processing'))::int AS scheduled,
       COUNT(*) FILTER (WHERE status IN ('sent','failed'))::int AS sent
     FROM emails WHERE user_id = $1`,
    [userId]
  );
  res.json(rows[0]);
});

emailsRouter.get("/", async (req, res) => {
  const userId = (req as any).userId;
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

  if (q) return res.json(await searchEmails(q, userId, status));

  const statusClause =
    status === "scheduled" ? "AND status IN ('scheduled','processing')"
    : status === "sent" ? "AND status IN ('sent','failed')"
    : "";
  const order = status === "sent" ? "sent_at DESC NULLS LAST" : "scheduled_at ASC";
  const { rows } = await pool.query(
    `SELECT * FROM emails WHERE user_id = $1 ${statusClause} ORDER BY ${order} LIMIT 500`,
    [userId]
  );
  res.json(rows);
});

const uuidSchema = z.string().uuid();

emailsRouter.get("/:id", async (req, res) => {
  const id = String(req.params.id);
  if (!uuidSchema.safeParse(id).success) return res.status(404).json({ error: "Email not found" });
  const { rows } = await pool.query(
    `SELECT e.*, s.email AS sender_email
     FROM emails e JOIN senders s ON s.id = e.sender_id
     WHERE e.id = $1 AND e.user_id = $2`,
    [id, (req as any).userId]
  );
  if (rows.length === 0) return res.status(404).json({ error: "Email not found" });
  res.json(rows[0]);
});

emailsRouter.patch("/:id/star", async (req, res) => {
  const id = String(req.params.id);
  const parsed = z.object({ starred: z.boolean() }).safeParse(req.body);
  if (!uuidSchema.safeParse(id).success || !parsed.success) {
    return res.status(400).json({ error: "Invalid request" });
  }
  const { rowCount } = await pool.query(
    "UPDATE emails SET starred = $3 WHERE id = $1 AND user_id = $2",
    [id, (req as any).userId, parsed.data.starred]
  );
  if (!rowCount) return res.status(404).json({ error: "Email not found" });
  await syncEmails([id]);
  res.json({ ok: true });
});

emailsRouter.delete("/:id", async (req, res) => {
  const id = String(req.params.id);
  if (!uuidSchema.safeParse(id).success) return res.status(404).json({ error: "Email not found" });
  const { rowCount } = await pool.query(
    "DELETE FROM emails WHERE id = $1 AND user_id = $2 AND status <> 'processing'",
    [id, (req as any).userId]
  );
  if (!rowCount) return res.status(404).json({ error: "Email not found or is being sent right now" });
  try {
    const job = await emailQueue.getJob(id);
    await job?.remove(); // cancel the delayed job so it never fires
  } catch {}
  await removeFromIndex(id);
  res.json({ ok: true });
});