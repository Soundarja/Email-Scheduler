import { Router } from "express";
import jwt from "jsonwebtoken";
import { pool } from "../db/pool";
import { env } from "../config/env";
import { requireAuth } from "../middleware/auth";

export const slackRouter = Router();

slackRouter.get("/connect", requireAuth, (req, res) => {
  const state = jwt.sign({ uid: (req as any).userId, purpose: "slack" }, env.jwtSecret, {
    expiresIn: "10m",
  });
  const params = new URLSearchParams({
    client_id: env.slackClientId,
    scope: "incoming-webhook",
    redirect_uri: env.slackRedirectUri,
    state,
  });
  res.redirect(`https://slack.com/oauth/v2/authorize?${params}`);
});

slackRouter.get("/callback", async (req, res) => {
  const { code, state } = req.query;
  const back = (s: string) => res.redirect(`${env.frontendUrl}/dashboard?slack=${s}`);
  if (typeof code !== "string" || typeof state !== "string") return back("error");

  try {
    const payload = jwt.verify(state, env.jwtSecret) as { uid: number; purpose: string };
    if (payload.purpose !== "slack") throw new Error("Bad state");

    const tokenRes = await fetch("https://slack.com/api/oauth.v2.access", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.slackClientId,
        client_secret: env.slackClientSecret,
        redirect_uri: env.slackRedirectUri,
      }),
    });
    const data = (await tokenRes.json()) as any;
    if (!data.ok || !data.incoming_webhook?.url) throw new Error(data.error ?? "No webhook returned");

    await pool.query(
      `INSERT INTO slack_connections (user_id, team_name, channel_name, webhook_url)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id)
       DO UPDATE SET team_name = $2, channel_name = $3, webhook_url = $4`,
      [payload.uid, data.team?.name, data.incoming_webhook.channel, data.incoming_webhook.url]
    );
    back("connected");
  } catch (err: any) {
    console.error("Slack connect failed:", err.message);
    back("error");
  }
});

slackRouter.get("/status", requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    "SELECT team_name, channel_name FROM slack_connections WHERE user_id = $1",
    [(req as any).userId]
  );
  res.json(rows.length ? { connected: true, ...rows[0] } : { connected: false });
});

slackRouter.delete("/", requireAuth, async (req, res) => {
  await pool.query("DELETE FROM slack_connections WHERE user_id = $1", [(req as any).userId]);
  res.json({ ok: true });
});