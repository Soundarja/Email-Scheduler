import { pool } from "../db/pool";

export async function notifySlack(userId: number, text: string): Promise<boolean> {
  try {
    const { rows } = await pool.query(
      "SELECT webhook_url FROM slack_connections WHERE user_id = $1",
      [userId]
    );
    if (rows.length === 0) return false; 

    const res = await fetch(rows[0].webhook_url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) console.error("Slack webhook returned", res.status);
    return res.ok;
  } catch (err: any) {
    console.error("Slack notify failed:", err.message);
    return false;
  }
}