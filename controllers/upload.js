import cloudinary from "../config/cloudinary.js";
import { logger } from "../config/logger.js";

export const handleUpload = (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: "No image provided" });
    }

    const stream = cloudinary.uploader.upload_stream(
        { folder: "pulsechat" },
        (error, result) => {
            if (error) {
                return res.status(500).json({ message: "Upload failed" });
            }
            res.json({ imageUrl: result.secure_url });
        }
    );

    stream.end(req.file.buffer);
}