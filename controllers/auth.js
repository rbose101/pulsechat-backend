import { logger } from "../config/logger.js";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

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