import nodemailer from "nodemailer";
import { pool } from "../db/pool";

export async function ensureSenders(count = 2) {
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM senders");
  for (let i = rows[0].n; i < count; i++) {
    const acc = await nodemailer.createTestAccount();
    await pool.query(
      `INSERT INTO senders (email, smtp_host, smtp_port, smtp_user, smtp_pass)
       VALUES ($1, $2, $3, $4, $5)`,
      [acc.user, acc.smtp.host, acc.smtp.port, acc.user, acc.pass]
    );
    console.log("Created Ethereal sender:", acc.user);
  }
}