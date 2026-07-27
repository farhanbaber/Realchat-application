import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';

const BACKEND_URL = 'http://localhost:5000';

function formatTime(date) {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

function UserTile({ user, selected, onClick }) {
  return (
    <button
      onClick={() => onClick(user)}
      className={`flex w-full items-center gap-3 rounded-3xl border px-4 py-4 text-left transition ${
        selected ? 'border-sky-400/70 bg-sky-500/10' : 'border-slate-800 bg-slate-900/80 hover:border-slate-600'
      }`}
    >
      <div className="relative">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-xl text-sky-300">
          {user.username[0].toUpperCase()}
        </span>
        <span className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full ${user.online ? 'bg-emerald-400' : 'bg-slate-600'} ring-2 ring-slate-950`} />
      </div>
      <div className="flex-1">
        <div className="flex items-center justify-between gap-2 text-sm text-slate-200">
          <span className="font-semibold">{user.username}</span>
          <span className="text-xs text-slate-400">{user.online ? 'Online' : 'Offline'}</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">{user.lastSeen ? `Last seen ${new Date(user.lastSeen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Available'}</p>
      </div>
    </button>
  );
}

function MessageBubble({ message, isOwn }) {
  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div className={`${isOwn ? 'rounded-br-none bg-sky-500 text-white' : 'rounded-bl-none bg-slate-800 text-slate-200'} max-w-[78%] rounded-3xl p-4 shadow-chat`}>
        <div className="flex items-end justify-between gap-3">
          <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p>
          <span className="text-[11px] text-slate-300">{message.timestamp}</span>
        </div>
        <div className="mt-2 text-xs text-slate-300">
          {message.status === 'sending' && 'Sending...'}
          {message.status === 'sent' && 'Sent ✓'}
          {message.status === 'delivered' && 'Delivered ✓✓'}
          {message.status === 'seen' && 'Seen ✓✓'}
        </div>
      </div>
    </div>
  );
}

function TypingIndicator({ username }) {
  return (
    <div className="rounded-full bg-slate-900/80 px-4 py-2 text-sm text-sky-300 shadow-chat">
      {username} is typing...
    </div>
  );
}

function App() {
  const [username, setUsername] = useState('');
  const [entered, setEntered] = useState(false);
  const [connectedUsers, setConnectedUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [typingUsers, setTypingUsers] = useState([]);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    if (!entered) return;

    const socket = io(BACKEND_URL, {
      transports: ['websocket']
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('user_connected', { userId: username, username });
    });

    socket.on('user_connected', ({ users }) => {
      setConnectedUsers(users.filter((user) => user.userId !== username));
    });

    socket.on('user_disconnected', ({ users }) => {
      setConnectedUsers(users.filter((user) => user.userId !== username));
      if (selectedUser && users.find((user) => user.userId === selectedUser.userId)?.online === false) {
        setSelectedUser((prev) => ({ ...prev, online: false }));
      }
    });

    socket.on('receive_message', ({ message }) => {
      setMessages((prev) => prev.map((item) => (item.id === message.tempId ? { ...item, status: 'delivered' } : item)));
      setMessages((prev) => [...prev, { ...message, status: 'delivered' }]);
      socket.emit('message_delivered', { messageId: message.id, to: message.from });
    });

    socket.on('message_delivered', ({ messageId }) => {
      setMessages((prev) => prev.map((msg) => (msg.id === messageId ? { ...msg, status: 'delivered' } : msg)));
    });

    socket.on('message_seen', ({ messageId }) => {
      setMessages((prev) => prev.map((msg) => (msg.id === messageId ? { ...msg, status: 'seen' } : msg)));
    });

    socket.on('typing', ({ from }) => {
      setTypingUsers((prev) => Array.from(new Set([...prev, from])));
    });

    socket.on('stop_typing', ({ from }) => {
      setTypingUsers((prev) => prev.filter((name) => name !== from));
    });

    return () => {
      socket.disconnect();
      setSocketConnected(false);
    };
  }, [entered, username, selectedUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleJoin = () => {
    if (!username.trim()) return;
    setEntered(true);
  };

  const handleSend = () => {
    if (!messageText.trim() || !selectedUser || !socketRef.current) return;

    const tempId = `temp-${Date.now()}`;
    const message = {
      id: tempId,
      tempId,
      from: username,
      to: selectedUser.userId,
      text: messageText.trim(),
      timestamp: formatTime(new Date()),
      status: 'sending'
    };

    setMessages((prev) => [...prev, message]);
    setMessageText('');

    socketRef.current.emit('send_message', message);
  };

  useEffect(() => {
    if (!selectedUser || !socketRef.current) return;
    if (!messageText.trim()) {
      socketRef.current.emit('stop_typing', { from: username, to: selectedUser.userId });
      return;
    }

    socketRef.current.emit('typing', { from: username, to: selectedUser.userId });

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current.emit('stop_typing', { from: username, to: selectedUser.userId });
    }, 800);
  }, [messageText, selectedUser, username]);

  const handleFocus = () => {
    if (!selectedUser || !socketRef.current) return;

    const unseen = messages.filter((msg) => msg.from === selectedUser.userId && msg.status !== 'seen');
    unseen.forEach((message) => {
      socketRef.current.emit('message_seen', { messageId: message.id, to: message.from });
      setMessages((prev) => prev.map((msg) => (msg.id === message.id ? { ...msg, status: 'seen' } : msg)));
    });
  };

  if (!entered) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-[32px] border border-slate-800 bg-slate-950/95 p-10 shadow-chat">
          <h1 className="text-3xl font-semibold text-white">Welcome to Local Chat</h1>
          <p className="mt-3 text-slate-400">Enter a username to connect with another user instantly.</p>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mt-8 w-full rounded-3xl border border-slate-800 bg-slate-900 px-4 py-4 text-white outline-none focus:border-sky-400"
            placeholder="Your username"
          />
          <button
            onClick={handleJoin}
            className="mt-6 w-full rounded-3xl bg-sky-500 px-4 py-4 font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            Join Chat
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto grid w-full max-w-[1400px] gap-6 xl:grid-cols-[360px_1fr]">
        <aside className="space-y-6">
          <div className="rounded-[32px] border border-slate-800 bg-slate-950/95 p-6 shadow-chat">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-slate-400">Signed in as</p>
                <h2 className="text-2xl font-semibold text-white">{username}</h2>
              </div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-slate-900 text-sky-300 text-xl">
                {username[0].toUpperCase()}
              </div>
            </div>
            <div className="mt-6 rounded-3xl bg-slate-900/80 p-4 text-sm text-slate-400">
              {socketConnected ? 'Connected to server' : 'Connecting...'}
            </div>
          </div>

          <div className="rounded-[32px] border border-slate-800 bg-slate-950/95 p-6 shadow-chat">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm text-slate-400">People online</p>
                <h3 className="text-xl font-semibold text-white">Connected users</h3>
              </div>
              <span className="rounded-full bg-sky-500/10 px-3 py-2 text-sm text-sky-300">Live</span>
            </div>
            <div className="space-y-3">
              {connectedUsers.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/80 p-6 text-sm text-slate-500">
                  No other users online yet.
                </div>
              ) : (
                connectedUsers.map((user) => (
                  <UserTile key={user.userId} user={user} selected={selectedUser?.userId === user.userId} onClick={setSelectedUser} />
                ))
              )}
            </div>
          </div>
        </aside>

        <section className="rounded-[32px] border border-slate-800 bg-slate-950/95 p-6 shadow-chat">
          <div className="mb-5 flex flex-col gap-4 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-slate-400">Chat with</p>
              <h3 className="text-2xl font-semibold text-white">{selectedUser ? selectedUser.username : 'Select a user'}</h3>
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-400">
              <span className={`inline-flex h-3.5 w-3.5 rounded-full ${selectedUser?.online ? 'bg-emerald-400' : 'bg-slate-600'}`} />
              <span>{selectedUser?.online ? 'Online' : 'Offline'}</span>
            </div>
          </div>

          <div className="flex h-[680px] flex-col overflow-hidden rounded-[32px] border border-slate-800 bg-slate-900/80">
            <div className="flex-1 overflow-y-auto px-6 py-5" onMouseEnter={handleFocus} onFocus={handleFocus}>
              {selectedUser ? (
                <div className="space-y-4">
                  {messages.map((message) => (
                    <MessageBubble key={message.id} message={message} isOwn={message.from === username} />
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              ) : (
                <div className="flex h-full items-center justify-center px-10 text-center">
                  <div className="rounded-3xl border border-dashed border-slate-700 bg-slate-950/70 px-10 py-12">
                    <p className="text-lg font-semibold text-white">Choose a user to start chatting</p>
                    <p className="mt-3 text-sm text-slate-500">Messages will update instantly with real status indicators.</p>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-slate-800 bg-slate-950/95 px-6 py-5">
              {typingUsers.length > 0 && <TypingIndicator username={typingUsers[0]} />}
              <div className="mt-4 flex gap-3">
                <input
                  type="text"
                  value={messageText}
                  onChange={(event) => setMessageText(event.target.value)}
                  disabled={!selectedUser}
                  placeholder={selectedUser ? 'Type a message...' : 'Select a user to chat'}
                  className="flex-1 rounded-3xl border border-slate-800 bg-slate-900 px-5 py-4 text-sm text-white outline-none transition focus:border-sky-400"
                />
                <button
                  onClick={handleSend}
                  disabled={!selectedUser || !messageText.trim()}
                  className="rounded-3xl bg-sky-500 px-6 py-4 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-700"
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default App;
