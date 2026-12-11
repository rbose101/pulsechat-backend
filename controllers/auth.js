import { logger } from "../config/logger.js";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import Message from "../models/Message.js";
import cloudinary from "../config/cloudinary.js";
import { getPublicIdFromUrl } from "../sockets/chatSockets.js";

export const handleLogin = async (req, res) => {
    try {
        if (typeof req.body?.username !== "string" || typeof req.body?.password !== "string") {
            return res.status(400).json({ error: "Invalid input format" });
        }
        const username = req.body.username.trim().toLowerCase();
        const password = req.body.password;

        if (!/^[a-z0-9_]{3,20}$/.test(username)) {
            return res.status(400).json({
                error: "Username must be 3-20 characters (letters, numbers, underscores only)",
            });
        }

        if (password.length < 8 || password.length > 72) {
            return res.status(400).json({
                error: "Password must be between 8 and 72 characters",
            });
        }

        const user = await User.findOne({ username })
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ error: "Invalid Credentials" })
        }
        const token = jwt.sign({ username }, process.env.JWT_SECRET, { expiresIn: "1d" })
        return res.json({ token })
    } catch (err) {
        logger.error({ err }, "Error during login");
        return res.status(500).json({ error: "Internal server error" });
    }
}

export const handleRegister = async (req, res) => {
    try {
        if (typeof req.body?.username !== "string" || typeof req.body?.password !== "string") {
            return res.status(400).json({ error: "Invalid input format" });
        }

        const username = req.body.username.trim().toLowerCase();
        const password = req.body.password;

        if (!/^[a-z0-9_]{3,20}$/.test(username)) {
            return res.status(400).json({
                error: "Username must be 3-20 characters (letters, numbers, underscores only)",
            });
        }

        if (password.length < 8 || password.length > 72) {
            return res.status(400).json({
                error: "Password must be between 8 and 72 characters",
            });
        }

        if (await User.findOne({ username })) {
            return res.status(409).json({ error: "username already taken" })
        }




        const hashPassword = await bcrypt.hash(password, 10)
        const user = await User.create({
            username,
            password: hashPassword
        })
        return res.status(201).json({ id: user.id, username: user.username })
    } catch (err) {
        logger.error({ err }, "Error during registration");
        return res.status(500).json({ error: "Internal server error" });
    }
}

export const handleDelete = async (req, res) => {
    try {
        const user = await User.findOne({ username: req.user.username });
        if (!user) return res.status(404).json({ message: "User not found" });

        const senderKey = user.username; // or user._id.toString() if sender stores ID

        // 1. Collect Cloudinary public_ids before deleting messages
        const imageMsgs = await Message.find({
            sender: senderKey,
            imageUrl: { $ne: null },
        }).select("imageUrl");

        const publicIds = imageMsgs
            .map((m) => getPublicIdFromUrl(m.imageUrl))
            .filter(Boolean);

        // 2. Delete Cloudinary assets in batches of 100
        for (let i = 0; i < publicIds.length; i += 100) {
            await cloudinary.api.delete_resources(publicIds.slice(i, i + 100));
        }

        // 3. Wipe messages, scrub readBy references, and remove the user
        await Message.deleteMany({ sender: senderKey });
        await Message.updateMany({ readBy: senderKey }, { $pull: { readBy: senderKey } });
        await User.findByIdAndDelete(user._id);

        return res.status(200).json({ message: "Account deleted successfully" });
    } catch (error) {
        logger.error("Delete account error:", error);
        return res.status(500).json({ message: "Failed to delete account" });
    }
}