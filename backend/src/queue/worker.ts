import { Worker, Job, DelayedError } from "bullmq";
import nodemailer from "nodemailer";
import { connection } from "./connection";
import { EMAIL_QUEUE } from "./emailqueue";
import { pool } from "../db/pool";
import { env } from "../config/env";
import { syncEmails } from "../services/search";
import { notifySlack } from "../services/slack"

const HOUR = 3600 * 1000;

export function startWorker() {
  const worker = new Worker(
    EMAIL_QUEUE,
    async (job: Job, token?: string) => {
      const { emailId } = job.data as { emailId: string };

      const found = await pool.query(
        `SELECT e.*, s.email AS sender_email, s.smtp_host, s.smtp_port,
            s.smtp_user, s.smtp_pass, s.hourly_limit AS sender_limit
         FROM emails e JOIN senders s ON s.id = e.sender_id
         WHERE e.id = $1`,
        [emailId]
      );
      const row = found.rows[0];

      if (!row || row.status !== "scheduled") return;

      const limit = row.hourly_limit ?? row.sender_limit ?? env.maxEmailsPerHour;
      const bucket = Math.floor(Date.now() / HOUR);
      const key = `rate:${row.sender_id}:${bucket}`;
      const count = await connection.incr(key);
      if (count === 1) await connection.expire(key, 2 * 3600);

      if (count > limit) {
        await connection.decr(key);
        const nextHour = (bucket + 1) * HOUR;
        await pool.query("UPDATE emails SET scheduled_at = $2 WHERE id = $1", [
          emailId,
          new Date(nextHour),
        ]);
        await syncEmails([emailId]);
        console.log(`Rate limit hit for sender ${row.sender_id}; moved ${emailId} to next hour`);
        // Notify once per sender per hour window (not once per delayed email)
        const first = await connection.set(`slack:notified:${row.sender_id}:${bucket}`, "1", "EX", 2 * 3600, "NX");
        if (first && row.user_id) {
          await notifySlack(
            row.user_id,
            `Hourly limit (${limit}) reached for sender ${row.sender_email}. Remaining emails were moved to the next hour.`
          );
        }
        await job.moveToDelayed(nextHour, token);
        throw new DelayedError(); 
      }

      const claim = await pool.query(
        `UPDATE emails SET status = 'processing'
         WHERE id = $1 AND status = 'scheduled' RETURNING id`,
        [emailId]
      );
      if (claim.rowCount === 0) {
        await connection.decr(key); 
        return;
      }

      try {
        const transporter = nodemailer.createTransport({
          host: row.smtp_host,
          port: row.smtp_port,
          secure: false,
          auth: { user: row.smtp_user, pass: row.smtp_pass },
        });
        const info = await transporter.sendMail({
          from: row.sender_email,
          to: row.to_email,
          subject: row.subject,
          html: row.body_html,
        });
        const preview = nodemailer.getTestMessageUrl(info) || null;

        await pool.query(
          `UPDATE emails SET status = 'sent', sent_at = now(), preview_url = $2 WHERE id = $1`,
          [emailId, preview]
        );

        await syncEmails([emailId]);

        console.log(`Sent ${emailId} to ${row.to_email}`, preview ?? "");
      } catch (err: any) {
        const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
        await pool.query(
          `UPDATE emails SET status = $2, error = $3 WHERE id = $1`,
          [emailId, lastAttempt ? "failed" : "scheduled", String(err?.message ?? err)]
        );
        await syncEmails([emailId]);
        throw err; 
      }
    },
    {
      connection,
      concurrency: env.workerConcurrency,
      limiter: { max: 1, duration: env.minDelayMs }, 
    }
  );

  worker.on("failed", (job, err) => console.error("Job failed:", job?.id, err.message));
  return worker;
}