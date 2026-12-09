import mongoose from "../config/mongoose.js";
import { redis } from "../config/redis.js";


export const handleHealth = async (req, res) => {
    const mongoOk = mongoose.connection.readyState === 1;

    let redisOk = false;
    try {
        const pong = await redis.ping();
        redisOk = pong === "PONG";
    } catch {
        redisOk = false;
    }

    const status = mongoOk ? (redisOk ? "ok" : "degraded") : "error";
    const httpCode = mongoOk ? 200 : 503;

    return res.status(httpCode).json({
        status,
        mongo: mongoOk ? "up" : "down",
        redis: redisOk ? "up" : "down",
    });

}