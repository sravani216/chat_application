// server.js
const express = require("express");
const fs = require("fs");
const path = require("path");
const http = require("http");
const WebSocket = require("ws");

const PORT = 3000;
const PUBLIC = path.join(__dirname, "public");
const USERS_FILE = path.join(__dirname, "users.json");

const app = express();
app.use(express.json());
app.use(express.static(PUBLIC));

// simple users storage helpers
function loadUsers() {
  try {
    const raw = fs.readFileSync(USERS_FILE, "utf8");
    return JSON.parse(raw || "[]");
  } catch {
    return [];
  }
}
function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}

// signup: { name, username, email, password }
app.post("/api/signup", (req, res) => {
  const { name, username, email, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: "username & password required" });

  const users = loadUsers();
  if (users.find(u => u.username === username)) return res.status(409).json({ error: "username_taken" });

  const user = { id: Date.now().toString(), name: name || "", username, email: email || "", password };
  users.push(user);
  saveUsers(users);
  res.json({ ok: true, user: { id: user.id, name: user.name, username: user.username } });
});

// login: { username, password }
app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};
  const users = loadUsers();
  const found = users.find(u => u.username === username && u.password === password);
  if (!found) return res.status(401).json({ error: "invalid_credentials" });
  // return safe profile
  res.json({ ok: true, user: { id: found.id, username: found.username, name: found.name } });
});

// list users (public, returns profiles without passwords)
app.get("/api/users", (req, res) => {
  const users = loadUsers().map(u => ({ id: u.id, username: u.username, name: u.name }));
  res.json(users);
});

// create http server and attach ws
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

/*
 WebSocket protocol:
 - clients must send an auth packet after connect:
   { type: "auth", user: "<username>" }
 - message types:
   chat:   {type:"chat", id, user, to, text, ts}
   typing: {type:"typing", user, to, start}
   seen:   {type:"seen", id, user, to}
 - server will forward messages to recipient if online
 - server also maintains `clients` map username->ws and broadcasts online list
*/

const clients = new Map(); // username -> ws

function broadcastOnline() {
  const online = Array.from(clients.keys());
  const payload = JSON.stringify({ type: "online", users: online });
  clients.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(payload);
  });
}

wss.on("connection", (ws) => {
  let user = null;

  ws.on("message", (raw) => {
    // raw may be Buffer or string; ensure it's string
    let data;
    try {
      data = typeof raw === "string" ? JSON.parse(raw) : JSON.parse(raw.toString());
    } catch (err) {
      console.warn("Server: failed to parse message", err);
      return;
    }
   if (data.type === "unsend") {
  server.clients.forEach(c => {
    if (c.readyState === 1) c.send(JSON.stringify(data));
  });
  return;
}

    if (!data || !data.type) return;

    // auth first
    if (data.type === "auth") {
      user = data.user;
      if (user) {
        clients.set(user, ws);
        console.log("WS: auth ->", user);
        // confirm auth success
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "auth_ok", user }));
        broadcastOnline();
      }
      return;
    }

    // route messages
    if (data.type === "chat") {
      // forward to recipient if online
      const target = clients.get(data.to);
      const payload = JSON.stringify(data);
      if (target && target.readyState === WebSocket.OPEN) target.send(payload);
      // optionally echo back to sender (server doesn't need to echo; client renders local immediately)
      return;
    }

    if (data.type === "typing" || data.type === "seen") {
      const target = clients.get(data.to);
      if (target && target.readyState === WebSocket.OPEN) {
        target.send(JSON.stringify(data));
      }
      return;
    }
if (data.type === "theme") {
  const target = clients.get(data.to);
  if (target && target.readyState === WebSocket.OPEN) {
    target.send(JSON.stringify(data));
  }
  return;
}

    // other types ignored
  });

  ws.on("close", () => {
    if (user && clients.get(user) === ws) {
      clients.delete(user);
      broadcastOnline();
      console.log("WS: disconnected ->", user);
    }
  });

  ws.on("error", (err) => {
    console.error("WS err:", err);
  });
});

server.listen(PORT, () => {
  console.log(`HTTP + WS server running on http://localhost:${PORT}`);
});
