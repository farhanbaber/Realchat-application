# Mini React Chat App

A minimal real-time chat application using React, Express, and Socket.io.

## Run locally

1. Open terminal in `d:\react project\proj 1`
2. Run `npm install`
3. Run `set PORT=3000` in PowerShell, then `& "C:\Program Files\nodejs\node.exe" server.js`
4. Open `http://localhost:3000`

## Use two browser tabs or two ports

- Open one browser tab at `http://localhost:3000`
- In another browser or tab, open `http://localhost:3000` again and join with a different name
- If you want a second frontend on another port, run a second app instance with `set PORT=3001` and open `http://localhost:3001`
- In the login form, set the Server URL to the backend port you want to connect to, for example `http://localhost:3000`

## How to connect from another port

1. Open a second PowerShell window
2. Run:
   - `cd "d:\react project\proj 1"`
   - `set PORT=3001`
   - `& "C:\Program Files\nodejs\node.exe" server.js`
3. Open `http://localhost:3001`
4. In the login form, use the server URL for the backend you want: `http://localhost:3000` or `http://localhost:3001`

## How it works

- `server.js` serves the chat app and stores message history and active users
- `public/index.html` loads React and `public/app.js` without a build step
- `public/app.js` supports:
  - active user list with green online dot
  - typing indicator animation
  - connection to any backend server URL
  - Instagram-style UI
- `public/styles.css` contains the updated chat theme and layout
