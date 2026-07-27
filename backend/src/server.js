const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.send('Chat backend is running');
});

const connectedUsers = [];
const messages = [];

const io = new Server(server, {
  cors: {
    origin: 'http://localhost:5173',
    methods: ['GET', 'POST']
  }
});

app.get('/api/users', (req, res) => {
  const users = connectedUsers.map((user) => ({
    id: user.id,
    username: user.username,
    online: true,
    lastSeen: user.lastSeen
  }));
  res.json({ users });
});

app.get('/api/chats/:userId', (req, res) => {
  const { userId } = req.params;
  const chatMessages = messages.filter(
    (msg) => msg.from === userId || msg.to === userId
  );
  res.json({ messages: chatMessages });
});

io.on('connection', (socket) => {
  socket.on('user_connected', ({ username, userId }) => {
    const existing = connectedUsers.find((user) => user.userId === userId);

    if (existing) {
      existing.socketId = socket.id;
      existing.online = true;
      existing.lastSeen = null;
    } else {
      connectedUsers.push({
        socketId: socket.id,
        userId,
        username,
        online: true,
        lastSeen: null
      });
    }

    const users = connectedUsers.map((user) => ({
      userId: user.userId,
      username: user.username,
      online: user.online,
      lastSeen: user.lastSeen
    }));

    socket.emit('user_connected', { users, userId });
    socket.broadcast.emit('user_connected', { users });
  });

  socket.on('typing', ({ from, to }) => {
    const recipient = connectedUsers.find((user) => user.userId === to);
    if (recipient) {
      socket.to(recipient.socketId).emit('typing', { from, to });
    }
  });

  socket.on('stop_typing', ({ from, to }) => {
    const recipient = connectedUsers.find((user) => user.userId === to);
    if (recipient) {
      socket.to(recipient.socketId).emit('stop_typing', { from, to });
    }
  });

  socket.on('send_message', ({ tempId, from, to, text, timestamp }) => {
    const message = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
      tempId,
      from,
      to,
      text,
      timestamp,
      status: 'sent'
    };

    messages.push(message);

    const recipient = connectedUsers.find((user) => user.userId === to);
    socket.emit('message_sent', { tempId, message });

    if (recipient) {
      socket.to(recipient.socketId).emit('receive_message', { message });
    }
  });

  socket.on('message_delivered', ({ messageId, to }) => {
    socket.to(connectedUsers.find((user) => user.userId === to)?.socketId).emit('message_delivered', { messageId });
  });

  socket.on('message_seen', ({ messageId, to }) => {
    socket.to(connectedUsers.find((user) => user.userId === to)?.socketId).emit('message_seen', { messageId });
  });

  socket.on('disconnect', () => {
    const user = connectedUsers.find((item) => item.socketId === socket.id);
    if (user) {
      user.online = false;
      user.lastSeen = new Date().toISOString();
    }

    const users = connectedUsers.map((userItem) => ({
      userId: userItem.userId,
      username: userItem.username,
      online: userItem.online,
      lastSeen: userItem.lastSeen
    }));

    socket.broadcast.emit('user_disconnected', { users });
  });
});

const PORT = 4000;
server.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
