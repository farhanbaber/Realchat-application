import { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { BellIcon, ChatBubbleLeftEllipsisIcon, PencilSquareIcon, SparklesIcon } from '@heroicons/react/24/outline';

const BACKEND_URL = 'http://localhost:4000';

function formatTime(date) {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

function TypingIndicator({ username }) {
  return (
    <div className="rounded-full bg-slate-900/75 px-4 py-2 text-sm text-sky-300 shadow-chat">
      {username} is typing...
    </div>
  );
}

function UserItem({ user, active, onSelect }) {
  return (
    <button
      onClick={() => onSelect(user)}
      className={`flex w-full items-center gap-4 rounded-3xl border px-4 py-3 text-left transition ${
        active ? 'border-sky-400/60 bg-sky-500/10' : 'border-slate-800 bg-slate-900/60 hover:border-slate-600'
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
        <p className="mt-1 text-xs text-slate-500">{user.lastSeen ? `Last seen ${new Date(user.lastSeen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Available for chat'}</p>
      </div>
    </button>
  );
}

function MessageBubble({ message, isOwn }) {
  return (
    <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
      <div className={`${isOwn ? 'rounded-br-none bg-sky-500 text-white' : 'rounded-bl-none bg-slate-800 text-slate-200'} max-w-[76%] rounded-3xl p-4 shadow-chat`}>
        <div className="flex items-end justify-between gap-3">
          <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p>
          <span className="text-[11px] text-slate-300">{message.timestamp}</span>
        </div>
        <div className="mt-2 text-xs text-slate-300">
          {message.status === 'sending' && 'Sending...'}
          {message.status === 'sent' && 'Sent ✓'}
          {message.status === 'delivered' && 'Delivered ✓✓'}
          {message.status === 'seen' && 'Seen 👁'}
        </div>
      </div>
    </div>
  );
}

function App() {
  const [username, setUsername] = useState('');
  const [connectedUsers, setConnectedUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [typingUsers, setTypingUsers] = useState([]);
  const [socketConnected, setSocketConnected] = useState(false);
  const [error, setError] = useState('');

  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    if (!username) return;

    const socket = io(BACKEND_URL, {
      transports: ['websocket']
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('user_connected', { username, userId: username });
    });

    socket.on('user_connected', ({ users }) => {
      setConnectedUsers(users.filter((user) => user.username !== username));
    });

    socket.on('user_disconnected', ({ users }) => {
      setConnectedUsers(users.filter((user) => user.username !== username));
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
      setTypingUsers((prev) => prev.filter((item) => item !== from));
    });

    return () => {
      socket.disconnect();
      setSocketConnected(false);
    };
  }, [username]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleLogin = () => {
    if (!username.trim()) {
      setError('Please enter a username to continue.');
      return;
    }
    setError('');
  };

  const sendMessage = () => {
    if (!messageText.trim() || !selectedUser || !socketRef.current) return;

    const tempId = `temp_${Date.now()}`;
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
    if (!socketRef.current || !selectedUser) return;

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
    if (!socketRef.current || !selectedUser) return;
    const unseenMessages = messages.filter((msg) => msg.from === selectedUser.userId && msg.status !== 'seen');
    unseenMessages.forEach((message) => {
      socketRef.current.emit('message_seen', { messageId: message.id, to: message.from });
      setMessages((prev) => prev.map((msg) => (msg.id === message.id ? { ...msg, status: 'seen' } : msg)));
    });
  };

  if (!username.trim()) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-950/90 p-10 shadow-chat">
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-semibold text-white">Welcome to Local Chat</h1>
            <p className="mt-3 text-sm text-slate-400">Enter a username to join the secure chat experience.</p>
          </div>
          <label className="block text-sm font-semibold text-slate-300">Username</label>
          <input
            className="mt-3 w-full rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-sky-400"
            placeholder="Your username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && handleLogin()}
          />
          {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}
          <button
            onClick={handleLogin}
            className="mt-6 w-full rounded-2xl bg-sky-500 px-4 py-3 font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            Join Chat
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto grid w-full max-w-[1400px] gap-6 xl:grid-cols-[340px_1fr]">
        <div className="space-y-6">
          <div className="rounded-[32px] border border-slate-800 bg-slate-950/95 p-5 shadow-chat">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-slate-400">Logged in as</p>
                <h2 className="text-2xl font-semibold text-white">{username}</h2>
              </div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-slate-900 text-sky-300">
                {username[0].toUpperCase()}
              </div>
            </div>
            <div className="mt-6 rounded-3xl bg-slate-900/80 p-4 text-sm text-slate-400">
              {socketConnected ? 'Connected to server' : 'Connecting...'}
            </div>
          </div>

          <div className="rounded-[32px] border border-slate-800 bg-slate-950/95 p-5 shadow-chat">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm text-slate-400">People online</p>
                <h3 className="text-xl font-semibold text-white">Connected users</h3>
              </div>
              <div className="inline-flex items-center gap-2 rounded-full bg-sky-500/10 px-3 py-2 text-sm text-sky-300">
                <SparklesIcon className="h-4 w-4" /> Live
              </div>
            </div>
            <div className="space-y-3">
              {connectedUsers.length === 0 && (
                <p className="text-sm text-slate-500">No other users online yet.</p>
              )}
              {connectedUsers.map((user) => (
                <UserItem key={user.userId} user={user} active={selectedUser?.userId === user.userId} onSelect={setSelectedUser} />
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-[32px] border border-slate-800 bg-slate-950/95 p-5 shadow-chat">
          <div className="mb-5 flex flex-col gap-4 rounded-3xl border border-slate-800 bg-slate-900/80 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-slate-400">Chat partner</p>
              <h3 className="text-2xl font-semibold text-white">{selectedUser ? selectedUser.username : 'Select a user'}</h3>
            </div>
            <div className="flex items-center gap-3">
              <BellIcon className="h-6 w-6 text-slate-400" />
              <ChatBubbleLeftEllipsisIcon className="h-6 w-6 text-slate-400" />
            </div>
          </div>

          <div className="flex h-[650px] flex-col overflow-hidden rounded-[32px] border border-slate-800 bg-slate-900/80">
            <div className="flex-1 overflow-y-auto px-6 py-5" onMouseEnter={handleFocus} onFocus={handleFocus}>
              {selectedUser ? (
                <div className="space-y-4">
                  {messages.map((message) => (
                    <MessageBubble key={message.id} message={message} isOwn={message.from === username} />
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              ) : (
                <div className="flex h-full items-center justify-center px-10">
                  <div className="rounded-3xl border border-dashed border-slate-700 bg-slate-950/70 px-8 py-10 text-center">
                    <PencilSquareIcon className="mx-auto h-12 w-12 text-sky-400" />
                    <p className="mt-5 text-lg font-semibold text-white">Choose a user to start chatting</p>
                    <p className="mt-3 text-sm text-slate-500">Your messages will appear in real time with WhatsApp-style status.</p>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-slate-800 bg-slate-950/95 px-6 py-4">
              {typingUsers.length > 0 && <TypingIndicator username={typingUsers[0]} />}
              <div className="mt-4 flex gap-3">
                <input
                  type="text"
                  value={messageText}
                  onChange={(event) => setMessageText(event.target.value)}
                  disabled={!selectedUser}
                  placeholder={selectedUser ? 'Type your message...' : 'Select a user to chat'}
                  className="flex-1 rounded-3xl border border-slate-800 bg-slate-900 px-5 py-4 text-sm text-white outline-none transition focus:border-sky-400"
                />
                <button
                  onClick={sendMessage}
                  disabled={!selectedUser || !messageText.trim()}
                  className="rounded-3xl bg-sky-500 px-6 py-4 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-slate-700"
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
