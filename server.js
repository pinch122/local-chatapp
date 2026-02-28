try { require('dotenv').config(); } catch (e) { }
const express = require('express');
const http = require('http');
const socketio = require('socket.io');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const os = require('os');

// Local SQLite database
const db = require('./db');

const app = express();
const server = http.createServer(app);
const io = socketio(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    },
    transports: ['websocket', 'polling']
});

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/chat', require('./routes/chat'));

// Serve static assets
app.use(express.static(path.join(__dirname, 'public')));

// Health check
app.get('/health', (req, res) => res.status(200).json({ status: 'ok' }));

// Global error handler
app.use((err, req, res, next) => {
    console.error('Error:', err.message);
    res.status(500).json({ msg: err.message || 'Server error' });
});

// Auto-delete messages older than 1 hour (runs every 10 minutes)
setInterval(() => {
    try {
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
        const result = db.prepare('DELETE FROM messages WHERE timestamp < ?').run(oneHourAgo);
        if (result.changes > 0) {
            console.log(`🗑️  Cleaned up ${result.changes} old messages`);
        }
    } catch (err) {
        console.error('Cleanup error:', err.message);
    }
}, 10 * 60 * 1000); // Every 10 minutes

// Socket.IO - Real-time Chat
const onlineUsers = new Map();

io.use((socket, next) => {
    if (socket.handshake.auth && socket.handshake.auth.token) {
        try {
            const decoded = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET || 'khushies-local-secret');
            socket.user = decoded;
            next();
        } catch (err) {
            return next(new Error('Authentication error'));
        }
    } else {
        return next(new Error('No token provided'));
    }
});

io.on('connection', (socket) => {
    const userEmail = socket.user.email;
    console.log(`✅ ${userEmail} connected`);

    onlineUsers.set(socket.id, userEmail);
    io.emit('onlineUsers', Array.from(new Set(onlineUsers.values())));

    socket.on('chatMessage', (msgStr) => {
        try {
            const text = String(msgStr).substring(0, 500);
            const timestamp = new Date().toISOString();

            const result = db.prepare(
                'INSERT INTO messages (senderEmail, text, timestamp) VALUES (?, ?, ?)'
            ).run(userEmail, text, timestamp);

            io.emit('message', {
                id: result.lastInsertRowid,
                senderEmail: userEmail,
                text,
                timestamp
            });
        } catch (err) {
            console.error('Message error:', err.message);
        }
    });

    socket.on('typing', (isTyping) => {
        socket.broadcast.emit('typing', { user: userEmail, isTyping });
    });

    socket.on('disconnect', () => {
        console.log(`❌ ${userEmail} disconnected`);
        onlineUsers.delete(socket.id);
        io.emit('onlineUsers', Array.from(new Set(onlineUsers.values())));
    });
});

// Get local IP address
function getLocalIP() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return '127.0.0.1';
}

const PORT = process.env.PORT || 3000;
const localIP = getLocalIP();

server.listen(PORT, '0.0.0.0', () => {
    console.log('');
    console.log('🧵 ═══════════════════════════════════════');
    console.log('   KhushiesApp is running! 💙');
    console.log('───────────────────────────────────────────');
    console.log(`   Local:   http://localhost:${PORT}`);
    console.log(`   Network: http://${localIP}:${PORT}`);
    console.log('───────────────────────────────────────────');
    console.log('   Share the Network URL with friends');
    console.log('   on the same WiFi to start chatting!');
    console.log('═══════════════════════════════════════════');
    console.log('');
});
