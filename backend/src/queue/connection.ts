import { Redis } from "ioredis";
import { env } from "../config/env";

export const connection = new Redis(env.redisUrl, {
  maxRetriesPerRequest: null, // BullMQ needs this
});