const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const db = require('../db');

// GET /api/chat/messages — last 50 messages
router.get('/messages', auth, (req, res) => {
    try {
        const messages = db.prepare(
            'SELECT id, senderEmail, text, timestamp FROM messages ORDER BY timestamp ASC LIMIT 50'
        ).all();
        res.json(messages);
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ msg: 'Server error' });
    }
});

module.exports = router;
