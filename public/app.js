// KhushiesApp - Stitch-themed Chat 💙
const API_URL = '/api';

// DOM Elements
const authScreen = document.getElementById('auth-screen');
const chatScreen = document.getElementById('chat-screen');
const authForm = document.getElementById('auth-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const btnLogin = document.getElementById('btn-login');
const btnRegister = document.getElementById('btn-register');
const authErrorMsg = document.getElementById('auth-error-msg');
const btnLogout = document.getElementById('btn-logout');
const btnToggleUsers = document.getElementById('btn-toggle-users');
const usersDrawer = document.getElementById('users-drawer');

const onlineStatus = document.getElementById('online-status');
const messagesContainer = document.getElementById('messages-container');
const chatForm = document.getElementById('chat-form');
const msgInput = document.getElementById('msg-input');
const typingIndicator = document.getElementById('typing-indicator');
const typingText = document.getElementById('typing-text');
const onlineUsersList = document.getElementById('online-users-list');
const onlineCount = document.getElementById('online-count');

let socket = null;
let currentEmail = null;
let typingTimeout = null;
let lastSender = null;

// Initialize
function init() {
    const token = localStorage.getItem('token');
    const email = localStorage.getItem('email');

    if (token && email) {
        currentEmail = email;
        showChat();
        connectSocket(token);
        fetchMessages(token);
    } else {
        showAuth();
    }
}

// Screen toggles
function showAuth() {
    authScreen.classList.remove('hidden');
    chatScreen.classList.add('hidden');
}

function showChat() {
    authScreen.classList.add('hidden');
    chatScreen.classList.remove('hidden');
    lastSender = null;
}

function showError(msg) {
    authErrorMsg.textContent = msg;
    setTimeout(() => { authErrorMsg.textContent = ''; }, 3000);
}

// Auth
async function handleAuth(endpoint) {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
        showError('Enter email and password');
        return;
    }

    // Disable buttons during request
    btnLogin.disabled = true;
    btnRegister.disabled = true;

    try {
        const res = await fetch(`${API_URL}/auth/${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await res.json();

        if (!res.ok) throw new Error(data.msg || 'Auth failed');

        localStorage.setItem('token', data.token);
        localStorage.setItem('email', data.email);
        currentEmail = data.email;

        emailInput.value = '';
        passwordInput.value = '';

        showChat();
        connectSocket(data.token);
        fetchMessages(data.token);

    } catch (err) {
        showError(err.message);
    } finally {
        btnLogin.disabled = false;
        btnRegister.disabled = false;
    }
}

authForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleAuth('login');
});

btnRegister.addEventListener('click', (e) => {
    e.preventDefault();
    handleAuth('register');
});

btnLogout.addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('email');
    currentEmail = null;
    if (socket) { socket.disconnect(); socket = null; }
    showAuth();
});

// Toggle online users drawer
btnToggleUsers.addEventListener('click', () => {
    usersDrawer.classList.toggle('hidden');
});

// Close drawer when tapping messages area
messagesContainer.addEventListener('click', () => {
    if (!usersDrawer.classList.contains('hidden')) {
        usersDrawer.classList.add('hidden');
    }
});

// Fetch message history
async function fetchMessages(token) {
    try {
        const res = await fetch(`${API_URL}/chat/messages`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const messages = await res.json();
        // Clear the container but keep the ephemeral notice
        const notice = messagesContainer.querySelector('.messages-start');
        messagesContainer.innerHTML = '';
        if (notice) messagesContainer.appendChild(notice);

        lastSender = null;
        messages.forEach(msg => {
            appendMessage(msg.senderEmail, msg.text, msg.timestamp);
        });
        scrollToBottom();
    } catch (err) {
        console.error('Error fetching messages', err);
    }
}

// Socket
function connectSocket(token) {
    socket = io({ auth: { token } });

    socket.on('connect', () => {
        onlineStatus.textContent = 'Connected';
        onlineStatus.style.color = '#00d46a';
    });

    socket.on('connect_error', () => {
        onlineStatus.textContent = 'Connection failed';
        onlineStatus.style.color = '#ed4956';
        btnLogout.click();
    });

    socket.on('message', (msg) => {
        appendMessage(msg.senderEmail, msg.text, msg.timestamp);
        scrollToBottom();
    });

    socket.on('typing', (data) => {
        if (data.isTyping && data.user !== currentEmail) {
            typingText.textContent = `${data.user.split('@')[0]}`;
            typingIndicator.classList.remove('hidden');
        } else {
            typingIndicator.classList.add('hidden');
        }
    });

    socket.on('onlineUsers', (users) => {
        onlineCount.textContent = users.length;
        onlineStatus.textContent = `${users.length} online`;
        onlineStatus.style.color = '#00d46a';

        onlineUsersList.innerHTML = '';
        users.forEach(u => {
            const li = document.createElement('li');
            const name = u.split('@')[0];
            li.innerHTML = u === currentEmail
                ? `${name} <span class="user-you">(you)</span>`
                : name;
            onlineUsersList.appendChild(li);
        });
    });
}

// Append message to UI
function appendMessage(sender, text, time) {
    const isSent = sender === currentEmail;
    const isGrouped = lastSender === sender;

    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${isSent ? 'sent' : 'received'}`;

    let html = '';

    // Show sender name for received messages (only first in group)
    if (!isSent && !isGrouped) {
        html += `<div class="msg-sender">${escapeHTML(sender.split('@')[0])}</div>`;
    }

    html += `<div class="msg-bubble">${escapeHTML(text)}</div>`;

    // Show time
    const t = new Date(time);
    const timeStr = `${t.getHours().toString().padStart(2, '0')}:${t.getMinutes().toString().padStart(2, '0')}`;
    html += `<div class="msg-time">${timeStr}</div>`;

    msgDiv.innerHTML = html;
    messagesContainer.appendChild(msgDiv);

    lastSender = sender;
}

function scrollToBottom() {
    requestAnimationFrame(() => {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    });
}

function escapeHTML(str) {
    return str.replace(/[&<>'"]/g,
        tag => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;',
            "'": '&#39;', '"': '&quot;'
        }[tag] || tag)
    );
}

// Send message
chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = msgInput.value.trim();
    if (!msg || !socket) return;

    socket.emit('chatMessage', msg);
    msgInput.value = '';
    socket.emit('typing', false);
    if (typingTimeout) clearTimeout(typingTimeout);
});

// Typing indicator
msgInput.addEventListener('input', () => {
    if (!socket) return;
    socket.emit('typing', true);
    if (typingTimeout) clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
        socket.emit('typing', false);
    }, 2000);
});

// Prevent zoom on double-tap (mobile)
document.addEventListener('dblclick', (e) => {
    e.preventDefault();
}, { passive: false });

// Boot
init();
