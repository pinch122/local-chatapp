const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
    senderEmail: {
        type: String,
        required: true,
    },
    text: {
        type: String,
        required: true,
        maxlength: 500, // Limit message size to save storage
    },
    timestamp: {
        type: Date,
        default: Date.now,
    }
});

// Auto-delete messages after 1 hour (TTL index)
MessageSchema.index({ timestamp: 1 }, { expireAfterSeconds: 3600 });

module.exports = mongoose.model('Message', MessageSchema);
