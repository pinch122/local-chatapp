const API_URL = '/api';

// DOM Elements
const authContainer = document.getElementById('auth-container');
const chatContainer = document.getElementById('chat-container');
const authForm = document.getElementById('auth-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const btnLogin = document.getElementById('btn-login');
const btnRegister = document.getElementById('btn-register');
const authErrorMsg = document.getElementById('auth-error-msg');
const btnLogout = document.getElementById('btn-logout');

const currentUserEmailEl = document.getElementById('current-user-email');
const currentUserAvatarEl = document.getElementById('current-user-avatar');
const messagesContainer = document.getElementById('messages-container');
const chatForm = document.getElementById('chat-form');
const msgInput = document.getElementById('msg-input');
const typingIndicator = document.getElementById('typing-indicator');
const onlineUsersList = document.getElementById('online-users-list');
const onlineCount = document.getElementById('online-count');

let socket = null;
let currentEmail = null;
let typingTimeout = null;

// Initialize App
function init() {
    const token = localStorage.getItem('token');
    const email = localStorage.getItem('email');

    if (token && email) {
        currentEmail = email;
        showChatPanel();
        connectSocket(token);
        fetchMessages(token);
    } else {
        showAuthPanel();
    }
}

// UI Toggles
function showAuthPanel() {
    authContainer.classList.remove('hidden');
    chatContainer.classList.add('hidden');
}

function showChatPanel() {
    authContainer.classList.add('hidden');
    chatContainer.classList.remove('hidden');
    currentUserEmailEl.textContent = currentEmail;
    currentUserAvatarEl.textContent = currentEmail.charAt(0).toUpperCase();
    messagesContainer.innerHTML = '';
}

function showError(msg) {
    authErrorMsg.textContent = msg;
    setTimeout(() => {
        authErrorMsg.textContent = '';
    }, 4000);
}

// API Calls
async function handleAuth(url, isRegister) {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
        showError('Please enter email and password');
        return;
    }

    try {
        const response = await fetch(`${API_URL}/auth/${url}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.msg || 'Authentication failed');
        }

        // Success
        localStorage.setItem('token', data.token);
        localStorage.setItem('email', data.email);
        currentEmail = data.email;

        // Clear form
        emailInput.value = '';
        passwordInput.value = '';

        showChatPanel();
        connectSocket(data.token);
        fetchMessages(data.token);

    } catch (err) {
        showError(err.message);
    }
}

authForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleAuth('login', false);
});

btnRegister.addEventListener('click', (e) => {
    e.preventDefault();
    handleAuth('register', true);
});

btnLogout.addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('email');
    currentEmail = null;
    if (socket) {
        socket.disconnect();
        socket = null;
    }
    showAuthPanel();
});

async function fetchMessages(token) {
    try {
        const res = await fetch(`${API_URL}/chat/messages`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const messages = await res.json();
        messages.forEach(msg => {
            appendMessage(msg.senderEmail, msg.text, msg.timestamp);
        });
        scrollToBottom();
    } catch (err) {
        console.error('Error fetching previous messages', err);
    }
}

// Socket Communication
function connectSocket(token) {
    socket = io({
        auth: { token }
    });

    socket.on('connect', () => {
        console.log('Connected to socket server');
    });

    socket.on('connect_error', (err) => {
        console.error('Socket connection error', err);
        // Token might be expired
        btnLogout.click();
    });

    socket.on('message', (msg) => {
        appendMessage(msg.senderEmail, msg.text, msg.timestamp);
        scrollToBottom();
    });

    socket.on('typing', (data) => {
        if (data.isTyping && data.user !== currentEmail) {
            typingIndicator.textContent = `${data.user.split('@')[0]} is typing...`;
        } else {
            typingIndicator.textContent = '';
        }
    });

    socket.on('onlineUsers', (users) => {
        onlineCount.textContent = users.length;
        onlineUsersList.innerHTML = '';
        users.forEach(u => {
            const li = document.createElement('li');
            li.textContent = u;
            if (u === currentEmail) li.textContent += ' (You)';
            onlineUsersList.appendChild(li);
        });
    });
}

// Chat UI Functions
function appendMessage(sender, text, time) {
    const isSent = sender === currentEmail;
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${isSent ? 'sent' : 'received'}`;

    const timeObj = new Date(time);
    const timeString = `${timeObj.getHours().toString().padStart(2, '0')}:${timeObj.getMinutes().toString().padStart(2, '0')}`;

    msgDiv.innerHTML = `
    <div class="msg-info">
      <span>${sender.split('@')[0]}</span>
      <span>${timeString}</span>
    </div>
    <div class="msg-bubble">${escapeHTML(text)}</div>
  `;

    messagesContainer.appendChild(msgDiv);
}

function scrollToBottom() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Utility to escape HTML and prevent basic XSS
function escapeHTML(str) {
    return str.replace(/[&<>'"]/g,
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}

// Sending messages
chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = msgInput.value.trim();

    if (!msg || !socket) return;

    socket.emit('chatMessage', msg);

    msgInput.value = '';
    // Stop typing indicator immediately
    socket.emit('typing', false);
    if (typingTimeout) clearTimeout(typingTimeout);
});

// Typing indicator functionality
msgInput.addEventListener('input', () => {
    if (!socket) return;

    socket.emit('typing', true);

    if (typingTimeout) clearTimeout(typingTimeout);

    typingTimeout = setTimeout(() => {
        socket.emit('typing', false);
    }, 2000);
});

// Boot
init();
