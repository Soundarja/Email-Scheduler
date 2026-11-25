import { pool } from "./pool";

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS senders (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL,
      smtp_host TEXT NOT NULL,
      smtp_port INT NOT NULL,
      smtp_user TEXT NOT NULL,
      smtp_pass TEXT NOT NULL,
      hourly_limit INT
    );

    CREATE TABLE IF NOT EXISTS emails (
      id UUID PRIMARY KEY,
      sender_id INT NOT NULL REFERENCES senders(id),
      to_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_html TEXT NOT NULL,
      scheduled_at TIMESTAMPTZ NOT NULL,
      sent_at TIMESTAMPTZ,
      status TEXT NOT NULL DEFAULT 'scheduled',
      error TEXT,
      preview_url TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      google_id TEXT UNIQUE,
      email TEXT NOT NULL,
      name TEXT,
      avatar TEXT,
      password_hash TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_emails_status ON emails(status, scheduled_at);

    ALTER TABLE emails ADD COLUMN IF NOT EXISTS hourly_limit INT;
    ALTER TABLE emails ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id);
    ALTER TABLE emails ADD COLUMN IF NOT EXISTS starred BOOLEAN NOT NULL DEFAULT false;

    ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
    ALTER TABLE users ALTER COLUMN google_id DROP NOT NULL;

    CREATE TABLE IF NOT EXISTS slack_connections (
      user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      team_name TEXT,
      channel_name TEXT,
      webhook_url TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}