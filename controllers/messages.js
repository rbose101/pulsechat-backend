import { logger } from "../config/logger.js";
import Message from "../models/Message.js";

export const handleMessagesSearch = async (req, res) => {
    try {
        const { room, q } = req.query;
        if (!room || !q?.trim()) {
            return res.status(400).json({ error: "Room and search query are required" });
        }

        const results = await Message.find({
            room,
            isDeleted: { $ne: true },
            text: { $regex: q.trim(), $options: "i" },
        })
            .sort({ createdAt: -1 })
            .limit(50);

        res.json(results.reverse());
    } catch (err) {
        logger.error({ err }, "Error during search");
        return res.status(500).json({ error: "Internal server error" });
    }
}