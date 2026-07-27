const express = require('express');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const chatHistory = [];
const users = [];
const HISTORY_LIMIT = 100;

app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('joinChat', ({ name }) => {
    const existing = users.find((user) => user.id === socket.id);
    if (existing) {
      existing.name = name;
    } else {
      users.push({ id: socket.id, name });
    }

    socket.emit('chatHistory', chatHistory);
    io.emit('activeUsers', users);
  });

  socket.on('sendMessage', (message) => {
    const chatMessage = {
      id: socket.id,
      name: message.name || 'Anonymous',
      text: message.text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    chatHistory.push(chatMessage);
    if (chatHistory.length > HISTORY_LIMIT) {
      chatHistory.shift();
    }

    io.emit('newMessage', chatMessage);
  });

  socket.on('typing', (payload) => {
    const user = users.find((u) => u.id === socket.id);
    if (!user) return;

    socket.broadcast.emit('typing', {
      name: user.name,
      isTyping: payload.isTyping
    });
  });

  socket.on('disconnect', () => {
    const index = users.findIndex((user) => user.id === socket.id);
    if (index !== -1) {
      users.splice(index, 1);
      io.emit('activeUsers', users);
    }
    console.log('User disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
