import { rateLimit, ipKeyGenerator } from "express-rate-limit";

export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10,                  // max 10 requests per IP per window
    keyGenerator: (req) => {
        const ip = ipKeyGenerator(req.ip);
        const username = req.body?.username?.trim().toLowerCase() || "unknown";
        return `${ip}:${username}`;
    },
    message: { error: "Too many attempts, please try again later." },
});

export const registerLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5,                   // max 5 signups per IP
    message: { error: "Too many accounts created from this IP, please try again later." },
});

