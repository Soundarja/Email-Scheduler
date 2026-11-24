
import { Router } from "express";
import jwt from "jsonwebtoken";
import { pool } from "../db/pool";
import { env } from "../config/env";
import { requireAuth } from "../middleware/auth";

export const authRouter = Router();


authRouter.get("/google", (_req, res) => {
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: env.googleRedirectUri,
    response_type: "code",
    scope: "openid email profile",
    prompt: "select_account",
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

authRouter.get("/google/callback", async (req, res) => {
  const code = req.query.code;
  if (typeof code !== "string") return res.status(400).send("Missing code");
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: env.googleRedirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokens = (await tokenRes.json()) as any;
    console.log("Google token response:", tokens.error, tokens.error_description);
    if (!tokens.access_token) throw new Error("No access token from Google");

    const infoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const info = (await infoRes.json()) as any;

    const { rows } = await pool.query(
      `INSERT INTO users (google_id, email, name, avatar)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (google_id)
       DO UPDATE SET email = $2, name = $3, avatar = $4
       RETURNING id`,
      [info.sub, info.email, info.name, info.picture]
    );

    const token = jwt.sign({ uid: rows[0].id }, env.jwtSecret, { expiresIn: "7d" });
    res.cookie("token", token, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 7 * 24 * 3600 * 1000,
    });
    res.redirect(`${env.frontendUrl}/dashboard`);
  } catch (err: any) {
    console.error("Google login failed:", err);
    res.redirect(`${env.frontendUrl}/login?error=auth_failed`);
  }
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    "SELECT id, email, name, avatar FROM users WHERE id = $1",
    [(req as any).userId]
  );
  if (rows.length === 0) return res.status(401).json({ error: "User not found" });
  res.json(rows[0]);
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie("token");
  res.json({ ok: true });
});