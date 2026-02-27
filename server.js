try { require('dotenv').config(); } catch (e) { /* no .env file in production */ }
const express = require('express');
const http = require('http');
const socketio = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');

const Message = require('./models/Message');

const app = express();
const server = http.createServer(app);
const io = socketio(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    },
    // Allow WebSockets and long-polling for better compatibility
    transports: ['websocket', 'polling']
});

// Middleware
app.use(cors());
app.use(express.json());

// Log environment check (safe - no secrets printed)
console.log('ENV CHECK:', {
    MONGO_URI: process.env.MONGO_URI ? 'SET (' + process.env.MONGO_URI.substring(0, 20) + '...)' : 'MISSING!',
    JWT_SECRET: process.env.JWT_SECRET ? 'SET' : 'MISSING!',
    PORT: process.env.PORT || '3000 (default)'
});

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('MongoDB Connected'))
    .catch(err => console.log('MongoDB connection error:', err.message));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/chat', require('./routes/chat'));

// Serve static assets from public folder
app.use(express.static(path.join(__dirname, 'public')));

// Health check endpoint (used by hosting platforms)
app.get('/health', (req, res) => res.status(200).json({ status: 'ok' }));

// Global error handler — always return JSON
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err.message);
    res.status(500).json({ msg: err.message || 'Server error' });
});

// Real-time Chat Socket.IO
// Map socket ID to email
const onlineUsers = new Map();

// Middleware to authenticate socket connections
io.use((socket, next) => {
    if (socket.handshake.auth && socket.handshake.auth.token) {
        const token = socket.handshake.auth.token;
        try {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            socket.user = decoded; // { email }
            next();
        } catch (err) {
            return next(new Error('Authentication error: invalid token'));
        }
    } else {
        return next(new Error('Authentication error: no token provided'));
    }
});

io.on('connection', (socket) => {
    const userEmail = socket.user.email;
    console.log(`User connected: ${userEmail}`);

    onlineUsers.set(socket.id, userEmail);
    io.emit('onlineUsers', Array.from(new Set(onlineUsers.values())));

    // Listen for chatMessage event
    socket.on('chatMessage', async (msgStr) => {
        try {
            // Truncate to 500 chars to save storage
            const text = String(msgStr).substring(0, 500);

            // Save message to DB
            const newMessage = new Message({
                senderEmail: userEmail,
                text
            });
            const savedMessage = await newMessage.save();

            // Broadcast to everyone including sender
            io.emit('message', {
                id: savedMessage._id,
                senderEmail: savedMessage.senderEmail,
                text: savedMessage.text,
                timestamp: savedMessage.timestamp
            });
        } catch (err) {
            console.error('Error saving message from socket', err);
        }
    });

    // Listen for typing events
    socket.on('typing', (isTyping) => {
        socket.broadcast.emit('typing', {
            user: userEmail,
            isTyping
        });
    });

    // Disconnect
    socket.on('disconnect', () => {
        console.log(`User disconnected: ${userEmail}`);
        onlineUsers.delete(socket.id);
        io.emit('onlineUsers', Array.from(new Set(onlineUsers.values())));
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
