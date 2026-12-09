export const handleMarkRead = async ({ room }) => {
    try {
        const username = socket.user.username;
        const result = await Message.updateMany(
            { room, sender: { $ne: username }, readBy: { $ne: username } },
            { $addToSet: { readBy: username } }
        );
        if (result.modifiedCount > 0) {
            io.to(room).emit("messages_read", { room, username });
        }
    } catch (error) {
        console.log(error.message);
    }
}

export const handleLoadMoreMessages = async ({ room, before }) => {
    try {
        const olderMessages = await Message.find({
            room,
            createdAt: { $lt: new Date(before) }
        }).sort({ createdAt: -1 })
            .limit(50);
        socket.emit("more_messages", olderMessages.reverse());
    } catch (error) {
        console.log(error.message);
    }
}

export const handleEditMessage = async ({ messageId, room, text }) => {
    try {
        const updated = await Message.findOneAndUpdate({
            _id: messageId,
            sender: socket.user.username
        }, { text: text, isEdited: true })
        if (updated) {
            io.to(room).emit("message_updated", { messageId, text });
        }
    } catch (error) {
        console.log(error.message);
    }
}

export const handleDeleteMessage = async ({ messageId, room }) => {
    try {
        const deleted = await Message.findOneAndUpdate(
            { _id: messageId, sender: socket.user.username },
            { text: "This message was deleted", isDeleted: true }
        );
        if (deleted) {
            io.to(room).emit("message_deleted", { messageId });
        }
    } catch (error) {
        console.log(error.message);
    }
}

export const handleSendMessage = async ({ room, text }) => {
    try {
        const sender = socket.user.username
        if (room.startsWith("dm_")) {
            const parts = room.split("_");
            const recipient = parts[1] === sender ? parts[2] : parts[1];
            io.to(recipient).emit("dm_notification", {
                room: room,
                from: sender,
            });
        }
        else {
            socket.broadcast.emit("room_notification", { room })
        }

        const message = await Message.create({ room, sender, text })
        io.to(room).emit("receive_message", message);
    } catch (error) {
        console.log(error.message)
    }
}

export const handleJoinRoom = async ({ room }) => {
    try {
        if (socket.currentRoom) {
            leaveCurrentRoom(socket)
        }
        socket.currentRoom = room
        const username = socket.user.username
        socket.join(room);
        if (!roomUsers.has(room)) {
            roomUsers.set(room, new Set());
        }
        roomUsers.get(room).add(username)
        console.log(`${username} joined ${room}`);

        // Notify everyone else in the room
        socket.to(room).emit("system_message", {
            text: `${username} joined the room`,
            timestamp: new Date().toISOString(),
        });
        // get previous messages
        const messages = await Message.find({ room }).sort({ createdAt: -1 }).limit(50)
        socket.emit("room_history", messages.reverse())
        io.to(room).emit("room_users", Array.from(roomUsers.get(room)))
    } catch (error) {
        console.log(error.message)
    }
}

const leaveCurrentRoom = (socket) => {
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