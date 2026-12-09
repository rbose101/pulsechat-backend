import mongoose from "mongoose"

const messageSchema = new mongoose.Schema({
    room: {
        type: String,
        required: true,
    },
    sender: {
        type: String,
        required: true,
    },
    text: {
        type: String,
        default: ""
    },
    isEdited: {
        type: Boolean,
        default: false
    },
    isDeleted: {
        type: Boolean,
        default: false
    },
    readBy: {
        type: [String],
        default: []
    },
    imageUrl: { type: String, default: null },
},
    { timestamps: true, }
)
messageSchema.index({ room: 1, createdAt: -1 });

const Message = mongoose.model("Message", messageSchema)

export default Message