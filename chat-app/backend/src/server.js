const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

const users = [];
const messages = [];

app.get('/', (req, res) => {
  res.send('Chat backend is running');
});

app.get('/api/users', (req, res) => {
  const activeUsers = users.map(({ userId, username, online, lastSeen }) => ({
    userId,
    username,
    online,
    lastSeen
  }));
  res.json({ users: activeUsers });
});

const io = new Server(server, {
  cors: {
    origin: 'http://localhost:5173',
    methods: ['GET', 'POST']
  }
});

io.on('connection', (socket) => {
  socket.on('user_connected', ({ userId, username }) => {
    const existing = users.find((user) => user.userId === userId);

    if (existing) {
      existing.socketId = socket.id;
      existing.online = true;
      existing.lastSeen = null;
    } else {
      users.push({
        userId,
        username,
        socketId: socket.id,
        online: true,
        lastSeen: null
      });
    }

    const activeUsers = users.map(({ userId, username, online, lastSeen }) => ({
      userId,
      username,
      online,
      lastSeen
    }));

    socket.emit('user_connected', { users: activeUsers });
    socket.broadcast.emit('user_connected', { users: activeUsers });
  });

  socket.on('typing', ({ from, to }) => {
    const recipient = users.find((user) => user.userId === to);
    if (recipient) {
      socket.to(recipient.socketId).emit('typing', { from, to });
    }
  });

  socket.on('stop_typing', ({ from, to }) => {
    const recipient = users.find((user) => user.userId === to);
    if (recipient) {
      socket.to(recipient.socketId).emit('stop_typing', { from, to });
    }
  });

  socket.on('send_message', ({ tempId, from, to, text, timestamp }) => {
    const message = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 10)}`,
      tempId,
      from,
      to,
      text,
      timestamp,
      status: 'sent'
    };

    messages.push(message);

    socket.emit('message_sent', { tempId, message });

    const recipient = users.find((user) => user.userId === to);
    if (recipient) {
      socket.to(recipient.socketId).emit('receive_message', { message });
    }
  });

  socket.on('message_delivered', ({ messageId, to }) => {
    const sender = users.find((user) => user.userId === to);
    if (sender) {
      socket.to(sender.socketId).emit('message_delivered', { messageId });
    }
  });

  socket.on('message_seen', ({ messageId, to }) => {
    const sender = users.find((user) => user.userId === to);
    if (sender) {
      socket.to(sender.socketId).emit('message_seen', { messageId });
    }
  });

  socket.on('disconnect', () => {
    const user = users.find((item) => item.socketId === socket.id);
    if (user) {
      user.online = false;
      user.lastSeen = new Date().toISOString();
    }

    const activeUsers = users.map(({ userId, username, online, lastSeen }) => ({
      userId,
      username,
      online,
      lastSeen
    }));

    socket.broadcast.emit('user_disconnected', { users: activeUsers });
  });
});

const PORT = 5000;
server.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
