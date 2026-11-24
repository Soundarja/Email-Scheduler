import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.token;
  if (!token) return res.status(401).json({ error: "Not logged in" });
  try {
    const payload = jwt.verify(token, env.jwtSecret) as { uid: number };
    (req as any).userId = payload.uid;
    next();
  } catch {
    res.status(401).json({ error: "Invalid session" });
  }
}