import { Router, type Response } from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../db/pool";
import { env } from "../config/env";
import { requireAuth } from "../middleware/auth";

export const authRouter = Router();

function startSession(res: Response, userId: number) {
  const token = jwt.sign({ uid: userId }, env.jwtSecret, { expiresIn: "7d" });
  res.cookie("token", token, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 7 * 24 * 3600 * 1000,
  });
}

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});


authRouter.post("/register", async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: "Enter a valid email and a password of at least 8 characters" });
  }
  const email = parsed.data.email.trim().toLowerCase();

  try {
    const exists = await pool.query("SELECT 1 FROM users WHERE lower(email) = $1", [email]);
    if (exists.rowCount) {
      return res
        .status(409)
        .json({ error: "An account with this email already exists. Try logging in." });
    }

    const hash = await bcrypt.hash(parsed.data.password, 10);
    const { rows } = await pool.query(
      "INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id",
      [email, email.split("@")[0], hash]
    );
    startSession(res, rows[0].id);
    res.status(201).json({ ok: true });
  } catch (err: any) {
    console.error("Register failed:", err.message);
    res.status(500).json({ error: "Could not create the account" });
  }
});

authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Enter your email and password" });
  }
  const email = parsed.data.email.trim().toLowerCase();

  try {
    const { rows } = await pool.query(
      "SELECT id, password_hash FROM users WHERE lower(email) = $1",
      [email]
    );
    const user = rows[0];
    const ok = user?.password_hash
      ? await bcrypt.compare(parsed.data.password, user.password_hash)
      : false;

      if (!ok) return res.status(401).json({ error: "Invalid email or password" });

    startSession(res, user.id);
    res.json({ ok: true });
  } catch (err: any) {
    console.error("Login failed:", err.message);
    res.status(500).json({ error: "Could not log in" });
  }
});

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
    if (!tokens.access_token) throw new Error("No access token from Google");

    const infoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const info = (await infoRes.json()) as any;
    if (!info.email_verified) throw new Error("Google email is not verified");

    let userId: number;
    const byGoogle = await pool.query("SELECT id FROM users WHERE google_id = $1", [info.sub]);

    if (byGoogle.rows[0]) {
      userId = byGoogle.rows[0].id;
      await pool.query("UPDATE users SET email = $2, name = $3, avatar = $4 WHERE id = $1", [
        userId, info.email, info.name, info.picture,
      ]);
    } else {
      const byEmail = await pool.query("SELECT id FROM users WHERE lower(email) = lower($1)", [
        info.email,
      ]);
      if (byEmail.rows[0]) {
        // Same email already signed up with a password. Google has verified this email,
        // so attach Google to that account and remove the password.
        userId = byEmail.rows[0].id;
        await pool.query(
          "UPDATE users SET google_id = $2, name = $3, avatar = $4, password_hash = NULL WHERE id = $1",
          [userId, info.sub, info.name, info.picture]
        );
      } else {
        const created = await pool.query(
          "INSERT INTO users (google_id, email, name, avatar) VALUES ($1, $2, $3, $4) RETURNING id",
          [info.sub, info.email, info.name, info.picture]
        );
        userId = created.rows[0].id;
      }
    }

    startSession(res, userId);
    res.redirect(`${env.frontendUrl}/dashboard`);
  } catch (err: any) {
    console.error("Google login failed:", err.message);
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