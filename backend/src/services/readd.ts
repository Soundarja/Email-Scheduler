import { pool } from "../db/pool";
import { emailQueue } from "../queue/emailqueue";

export async function reconcileQueue() {
  await pool.query("UPDATE emails SET status = 'scheduled' WHERE status = 'processing'");
  const { rows } = await pool.query(
    "SELECT id, scheduled_at FROM emails WHERE status = 'scheduled'"
  );
  let restored = 0;
  for (const r of rows) {
    const job = await emailQueue.getJob(r.id);
    if (!job) {
      await emailQueue.add(
        "send-email",
        { emailId: r.id },
        { jobId: r.id, delay: Math.max(0, new Date(r.scheduled_at).getTime() - Date.now()) }
      );
      restored++;
    }
  }
  console.log(`Mails Readded: ${restored}`);
}