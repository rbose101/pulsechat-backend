import { logger } from "../config/logger.js";

export const handleCORS = (err, req, res, next) => {
    if (err.message === "Not allowed by CORS") {
        return res.status(403).json({ error: "Not allowed by CORS" });
    }

    logger.error({ err }, "Unhandled server error");
    return res.status(500).json({ error: "Internal server error" });
}

