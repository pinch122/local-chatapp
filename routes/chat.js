const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Message = require('../models/Message');

// GET /api/chat/messages
// Get all messages
router.get('/messages', auth, async (req, res) => {
    try {
        // Fetch last 100 messages mostly, handle big queries
        const messages = await Message.find().sort({ timestamp: 1 }).limit(200);
        res.json(messages);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
