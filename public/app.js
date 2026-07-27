const { useState, useEffect, useRef } = React;

function App() {
  const [serverUrl, setServerUrl] = useState(window.location.origin);
  const [name, setName] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftUrl, setDraftUrl] = useState(window.location.origin);
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [activeUsers, setActiveUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [error, setError] = useState('');
  const socketRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, []);

  const formatTypingText = () => {
    if (typingUsers.length === 0) return '';
    if (typingUsers.length === 1) return `${typingUsers[0]} is typing...`;
    if (typingUsers.length === 2) return `${typingUsers[0]} and ${typingUsers[1]} are typing...`;
    return `${typingUsers[0]}, ${typingUsers[1]} and ${typingUsers.length - 2} more are typing...`;
  };

  const updateTyping = (isTyping) => {
    const socket = socketRef.current;
    if (!socket || !name) return;

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    if (isTyping && !isTypingRef.current) {
      socket.emit('typing', { isTyping: true });
      isTypingRef.current = true;
    }

    if (isTyping) {
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('typing', { isTyping: false });
        isTypingRef.current = false;
      }, 900);
    } else {
      socket.emit('typing', { isTyping: false });
      isTypingRef.current = false;
    }
  };

  const joinChat = (event) => {
    event.preventDefault();
    const trimmedName = draftName.trim();
    const trimmedUrl = draftUrl.trim();
    if (!trimmedName) {
      setError('Please enter your name.');
      return;
    }
    if (!trimmedUrl) {
      setError('Please enter the server URL.');
      return;
    }

    setError('');
    const socket = io(trimmedUrl, {
      transports: ['websocket'],
      reconnectionAttempts: 3
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setName(trimmedName);
      setServerUrl(trimmedUrl);
      socket.emit('joinChat', { name: trimmedName });
    });

    socket.on('connect_error', () => {
      setError('Connection failed. Check the server URL and port.');
    });

    socket.on('chatHistory', (history) => {
      setMessages(history);
    });

    socket.on('newMessage', (incomingMessage) => {
      setMessages((prev) => [...prev, incomingMessage]);
    });

    socket.on('activeUsers', (users) => {
      setActiveUsers(users);
    });

    socket.on('typing', ({ name: typingName, isTyping }) => {
      setTypingUsers((prev) => {
        if (typingName === trimmedName) return prev;
        if (isTyping) {
          return prev.includes(typingName) ? prev : [...prev, typingName];
        }
        return prev.filter((user) => user !== typingName);
      });
    });
  };

  const sendMessage = (event) => {
    event.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || !name || !socketRef.current) return;

    socketRef.current.emit('sendMessage', {
      name,
      text: trimmed
    });

    setMessage('');
    updateTyping(false);
  };

  const handleInput = (event) => {
    setMessage(event.target.value);
    updateTyping(event.target.value.trim().length > 0);
  };

  return (
    <div className="app-shell">
      <header>
        <div className="brand">
          <div className="brand-logo">IN</div>
          <div>
            <h1>Insta Chat</h1>
            <p>A live chat with green active dots and typing animation.</p>
          </div>
        </div>
      </header>

      {!name ? (
        <main className="login-panel">
          <div className="login-badge">Connect to any backend URL</div>
          <form onSubmit={joinChat} className="login-form">
            <label>
              Server URL
              <input
                type="text"
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                placeholder="http://localhost:3000"
              />
            </label>
            <label>
              Your name
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Type your name"
              />
            </label>
            <button type="submit">Join Chat</button>
            {error && <div className="error-text">{error}</div>}
          </form>
        </main>
      ) : (
        <main className="chat-grid">
          <aside className="sidebar">
            <div className="sidebar-header">
              <strong>Active</strong>
              <span>{activeUsers.length} online</span>
            </div>
            <div className="user-list">
              {activeUsers.map((user) => (
                <div key={user.id} className="user-item">
                  <span className="active-dot" />
                  <span>{user.name}</span>
                </div>
              ))}
            </div>
            <div className="status-card">
              <p>Connected to</p>
              <strong>{serverUrl}</strong>
            </div>
          </aside>

          <section className="chat-card">
            <div className="chat-topbar">
              <div>
                <span className="profile-dot" />
                <div>
                  <strong>{name}</strong>
                  <span>Live conversation</span>
                </div>
              </div>
            </div>

            <div className="message-list">
              {messages.length === 0 ? (
                <div className="empty-state">No messages yet — say hello!</div>
              ) : (
                messages.map((msg, index) => (
                  <div
                    key={`${msg.id}-${index}`}
                    className={`message-row ${msg.name === name ? 'mine' : 'other'}`}
                  >
                    <div className="message-card">
                      <div className="message-meta">
                        <span>{msg.name}</span>
                        <span>{msg.time}</span>
                      </div>
                      <p>{msg.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="typing-indicator">{formatTypingText()}</div>

            <form className="message-form" onSubmit={sendMessage}>
              <input
                type="text"
                placeholder="Write a message..."
                value={message}
                onChange={handleInput}
              />
              <button type="submit">Send</button>
            </form>
          </section>
        </main>
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
