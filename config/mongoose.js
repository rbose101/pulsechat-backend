import mongoose from "mongoose"
import { logger } from "./logger.js"

mongoose
    .connect(process.env.DB_URL)
    .then(() => logger.info("Connected to MongoDB"))
    .catch((err) => logger.error({ err }, "Database connection error"))

export default mongoose