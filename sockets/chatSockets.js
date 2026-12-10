import jwt from "jsonwebtoken";
import Message from "../models/Message.js";
import { redis } from "../config/redis.js";
import { logger } from "../config/logger.js";
import cloudinary from "../config/cloudinary.js"

const roomUsers = new Map();

async function invalidateRoomCache(room) {
    try {
        await redis.del(`room:${room}:messages`);
    } catch (err) {
        logger.error({ err, room }, "Redis delete failed");
    }
}
const leaveCurrentRoom = (io, socket) => {
    const room = socket.currentRoom
    const username = socket.user.username
    if (!room) return;
    socket.leave(room)
    roomUsers.get(room).delete(username)
    if (roomUsers.get(room).size == 0) {
        roomUsers.delete(room)
    }
    else {
        io.to(room).emit("room_users", Array.from(roomUsers.get(room)))
        socket.to(room).emit("system_message", {
            text: `${username} left the room`,
            timestamp: new Date().toISOString(),
        });
    }
}

function getPublicIdFromUrl(url) {
    const afterUpload = url.split("/upload/")[1];
    if (!afterUpload) return null;

    const withoutVersion = afterUpload.split("/").slice(1).join("/");
    return withoutVersion.split(".").slice(0, -1).join(".");
}

export default function setupChatSockets(io) {
    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth.token
            if (!token) return next(new Error("No Token Provided"))
            const tokenVerify = jwt.verify(token, process.env.JWT_SECRET)
            socket.user = tokenVerify;
            return next();
        } catch (error) {
            return next(new Error("Authentication Error"))
        }
    });

    io.on("connection", async (socket) => {
        const username = socket.user.username;
        logger.info({ username }, "User Connected");
        socket.join(socket.user.username); // Personal inbox room

        // 1. Join a room
        socket.on("join_room", async ({ room }) => {
            try {
                if (socket.currentRoom) {
                    leaveCurrentRoom(io, socket)
                }
                socket.currentRoom = room
                const username = socket.user.username
                socket.join(room);
                if (!roomUsers.has(room)) {
                    roomUsers.set(room, new Set());
                }
                roomUsers.get(room).add(username)
                logger.info({ user: username, room }, "User joined room");

                // Notify everyone else in the room
                socket.to(room).emit("system_message", {
                    text: `${username} joined the room`,
                    timestamp: new Date().toISOString(),
                });
                // get previous messages
                const key = `room:${room}:messages`;
                let cached = null;

                try {
                    cached = await redis.get(key);
                } catch (err) {
                    logger.warn({ err, room }, "Redis read failed, falling back to MongoDB");
                }

                if (cached) {
                    socket.emit("room_history", JSON.parse(cached));
                    console.log("catch");

                } else {
                    const messages = await Message.find({ room }).sort({ createdAt: -1 }).limit(50);
                    messages.reverse();
                    socket.emit("room_history", messages);
                    console.log("miss");


                    try {
                        await redis.set(key, JSON.stringify(messages), "EX", 300);
                    } catch (err) {
                        logger.warn({ err, room }, "Redis write failed:");
                    }
                }
                io.to(room).emit("room_users", Array.from(roomUsers.get(room)))
            } catch (err) {
                logger.error({ err, room }, "Failed to join room")
            }
        });

        // 2. Send a message to everyone in the room
        socket.on("send_message", async ({ room, text, imageUrl }) => {
            try {
                if (!text?.trim() && !imageUrl) return;
                const sender = socket.user.username
                //---------Rate Limiting--------------

                try {
                    const key = `ratelimit:msg:${sender}`;
                    const count = await redis.incr(key);

                    if (count === 1) {
                        await redis.expire(key, 10);
                    }

                    if (count > 5) {
                        socket.emit("system_message", {
                            text: "You are sending messages too fast. Please wait a moment.",
                            timestamp: new Date().toISOString(),
                        });
                        return;
                    }
                } catch (err) {
                    logger.warn({ err, sender }, "Rate limit check failed, allowing message");
                }

                //-------Notification----- 
                if (room.startsWith("dm:")) {
                    const parts = room.split(":");
                    const recipient = parts[1] === sender ? parts[2] : parts[1];
                    io.to(recipient).emit("dm_notification", {
                        room: room,
                        from: sender,
                    });
                }
                else {
                    socket.broadcast.emit("room_notification", { room })
                }


                const newMessage = await Message.create({
                    room,
                    sender: socket.user.username,
                    text: text?.trim() || "",
                    imageUrl: imageUrl || null,
                });
                await invalidateRoomCache(room)
                io.to(room).emit("receive_message", newMessage);
            } catch (err) {
                logger.error({ err, room }, "Unable to send message");
            }
        });


        // 3. Typing indicators (only broadcast to others in the room)
        socket.on("typing", ({ room }) => {
            const username = socket.user.username
            socket.to(room).emit("user_typing", { username });
        });

        socket.on("stop_typing", ({ room }) => {
            socket.to(room).emit("user_stop_typing");
        });

        socket.on("disconnect", () => {
            leaveCurrentRoom(io, socket)

            logger.info({ username }, "User Disconnected");
        });

        socket.on("delete_message", async ({ messageId, room }) => {
            try {
                const deleted = await Message.findOneAndUpdate(
                    { _id: messageId, sender: socket.user.username },
                    { text: "This message was deleted", isDeleted: true, imageUrl: null }
                );
                if (deleted) {
                    io.to(room).emit("message_deleted", { messageId });
                    await invalidateRoomCache(room)

                    if (deleted.imageUrl) {
                        const publicId = getPublicIdFromUrl(deleted.imageUrl);
                        if (publicId) {
                            try {
                                await cloudinary.uploader.destroy(publicId);
                            } catch (cloudErr) {
                                logger.error({ err: cloudErr, publicId }, "Failed to delete image from Cloudinary");
                            }
                        }
                    }
                }
            } catch (err) {
                logger.error({ err, room }, "Unable to delete message");
            }

        });

        socket.on("edit_message", async ({ messageId, room, text }) => {
            try {
                const updated = await Message.findOneAndUpdate({
                    _id: messageId,
                    sender: socket.user.username
                }, { text: text, isEdited: true })
                if (updated) {
                    io.to(room).emit("message_updated", { messageId, text });
                    await invalidateRoomCache(room)
                }
            } catch (err) {
                logger.error({ err, room }, "Unable to edit message");
            }

        })

        socket.on("load_more_messages", async ({ room, before }) => {
            try {
                console.log("load messages")
                const olderMessages = await Message.find({
                    room,
                    createdAt: { $lt: new Date(before) }
                }).sort({ createdAt: -1 })
                    .limit(50);
                socket.emit("more_messages", olderMessages.reverse());
            } catch (err) {
                logger.error({ err, room }, "Unable to retrive older message");
            }
        })

        socket.on("mark_as_read", async ({ room }) => {
            try {
                const username = socket.user.username;
                const result = await Message.updateMany(
                    { room, sender: { $ne: username }, readBy: { $ne: username } },
                    { $addToSet: { readBy: username } }
                );
                if (result.modifiedCount > 0) {
                    io.to(room).emit("messages_read", { room, username });
                    await invalidateRoomCache(room)
                }
            } catch (err) {
                logger.error({ err, room }, "Unable to mark read");
            }

        });

        try {
            const dmRooms = await Message.distinct("room", {
                room: new RegExp(`^dm:(${username}:[^:]+|[^:]+:${username})$`),
            });
            socket.emit("dm_rooms", dmRooms);
        } catch (err) {
            logger.error({ err, username }, "Unable to provide room list")
        }

    });
}