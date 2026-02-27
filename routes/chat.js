const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Message = require('../models/Message');

// GET /api/chat/messages
// Get last 50 messages only (saves bandwidth + memory)
router.get('/messages', auth, async (req, res) => {
    try {
        const messages = await Message.find()
            .sort({ timestamp: 1 })
            .limit(50)
            .select('senderEmail text timestamp'); // Only fetch needed fields
        res.json(messages);
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ msg: 'Server error' });
    }
});

module.exports = router;
