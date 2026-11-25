import express from "express";
import cors from "cors";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { env } from "./config/env";
import { initDb } from "./db/init";
import { pool } from "./db/pool";
import { ensureSenders } from "./services/sender";
import { emailQueue } from "./queue/emailqueue";
import { emailsRouter } from "./routes/emails";
import { startWorker } from "./queue/worker";
import { initSearch } from "./services/search";
import { reconcileQueue } from "./services/readd";
import cookieParser from "cookie-parser";
import { authRouter } from "./routes/auth";
import { requireAuth } from "./middleware/auth";
import { slackRouter } from "./routes/slack";


async function main() {
  await initDb();
  await ensureSenders(2);
  startWorker();
  await initSearch();
  await reconcileQueue();

  const app = express();
  app.use(cors({ origin: env.frontendUrl, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: "5mb" }));
  app.use("/api/slack", slackRouter);

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  app.get("/api/senders", requireAuth, async (_req, res) => {
    const { rows } = await pool.query("SELECT id, email, hourly_limit FROM senders ORDER BY id");
    res.json(rows);
  });

  app.use("/auth", authRouter);
  app.use("/api/emails", emailsRouter);

  // Live queue dashboard
  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath("/admin/queues");
  createBullBoard({ queues: [new BullMQAdapter(emailQueue)], serverAdapter });
  app.use("/admin/queues", serverAdapter.getRouter());

  app.listen(env.port, () => {
    console.log(`Backend running on http://localhost:${env.port}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});