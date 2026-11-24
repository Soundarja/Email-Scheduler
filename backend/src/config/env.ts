import "dotenv/config";

export const env = {
  port: Number(process.env.PORT) || 4000,
  databaseUrl: process.env.DATABASE_URL as string,
  redisUrl: process.env.REDIS_URL as string,
  workerConcurrency: Number(process.env.WORKER_CONCURRENCY) || 5,
  minDelayMs: Number(process.env.MIN_DELAY_MS) || 2000,
  maxEmailsPerHour: Number(process.env.MAX_EMAILS_PER_HOUR_PER_SENDER) || 200,
  elasticsearchUrl: process.env.ELASTICSEARCH_URL || "http://localhost:9200",
  googleClientId: process.env.GOOGLE_CLIENT_ID as string,
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI as string,
  jwtSecret: (process.env.JWT_SECRET as string) || "dev-secret",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
  slackClientId: process.env.SLACK_CLIENT_ID as string,
  slackClientSecret: process.env.SLACK_CLIENT_SECRET as string,
  slackRedirectUri: process.env.SLACK_REDIRECT_URI as string,
};