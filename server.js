import "dotenv/config";
import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import mongoose from "./config/mongoose.js";
import { redis } from "./config/redis.js"
import { logger } from "./config/logger.js"
import pinoHttp from "pino-http";
import multer from "multer";
import helmet from "helmet";
import { handleCORS } from "./middleware/errorHandler.js";
import { authLimiter, registerLimiter } from "./middleware/rateLimiters.js";
import corsOptions from "./config/cors.js";
import { handleHealth } from "./controllers/health.js";
import { authMiddleware } from "./middleware/auth.js";
import { handleMessagesSearch } from "./controllers/messages.js";
import { handleDelete, handleLogin, handleRegister } from "./controllers/auth.js";
import { handleUpload } from "./controllers/upload.js";
import { setupChatSockets } from "./sockets/chatSockets.js";


export const app = express();

app.use(helmet())
app.use(cors(corsOptions));
app.use(express.json());
app.use(pinoHttp({ logger }));



export const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
});


export const server = http.createServer(app, { cors: corsOptions });

export const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"],
    },
});

setupChatSockets(io);

app.get("/", (req, res) => {
    res.send("PulseChat server is running");
});

app.post("/login", authLimiter, handleLogin)

app.post("/register", registerLimiter, handleRegister)

app.delete("/account", authMiddleware, handleDelete);

app.post("/upload", authMiddleware, upload.single("image"), handleUpload);

app.get("/messages/search", authMiddleware, handleMessagesSearch);

app.get("/health", handleHealth);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    logger.info(`Server listening on http://localhost:${PORT}`);
});

let isShuttingDown = false;

const gracefulShutdown = async (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info(`${signal} received. Starting graceful shutdown...`);

    // ⏱️ Hard deadline: force exit after 10 seconds
    setTimeout(() => {
        logger.error("Could not close connections in time, forcing shutdown");
        process.exit(1);
    }, 10000).unref();

    // 1. Stop new traffic & drain active requests
    await new Promise((resolve) => io.close(resolve));
    logger.info("Socket.io and HTTP server closed.");

    // 2. Close external connections
    try {
        await mongoose.connection.close();
        if (typeof redis.quit === "function") await redis.quit();
        logger.info("Database connections closed.");
        process.exit(0);
    } catch (err) {
        logger.error({ err }, "Error during shutdown");
        process.exit(1);
    }
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

app.use(handleCORS);