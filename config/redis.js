import Redis from "ioredis";
import { logger } from "./logger.js";
export const redis = new Redis(process.env.REDIS_URL, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
});

redis.on("connect", () => logger.info("Connected to Redis"));
redis.on("error", (err) => logger.error({ err }, "Redis error:"));

