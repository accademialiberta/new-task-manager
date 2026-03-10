const express = require("express");
const path = require("path");
const cors = require("cors");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 4000;

process.on("uncaughtException", (err) => {
  console.error("[ERRORE NON GESTITO]", err);
});
process.on("unhandledRejection", (reason) => {
  console.error("[PROMISE REJECTION]", reason);
});

const dbPath = path.join(__dirname, "taskflow.db");
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error("[DB] Errore apertura database:", err.message);
    process.exit(1);
  }
  console.log("[DB] Connesso a", dbPath);
});

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS lists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL
  )`, (err) => { if (err) console.error("[DB] lists:", err.message); });

  db.run(`CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    dueDate TEXT,
    priority TEXT NOT NULL,
    listId TEXT NOT NULL,
    columnState TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    FOREIGN KEY(listId) REFERENCES lists(id)
  )`, (err) => { if (err) console.error("[DB] tasks:", err.message); });

  db.run(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    passwordHash TEXT NOT NULL,
    createdAt TEXT NOT NULL
  )`, (err) => { if (err) console.error("[DB] users:", err.message); });

  db.run(`CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    FOREIGN KEY(userId) REFERENCES users(id)
  )`, (err) => { if (err) console.error("[DB] sessions:", err.message); });
});

app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json());

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ─── HELPERS ────────────────────────────────────────────────────────────────

function rowToTask(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description || "",
    dueDate: row.dueDate,
    priority: row.priority,
    listId: row.listId,
    column: row.columnState,
    createdAt: row.createdAt,
  };
}

function createSession(userId, cb) {
  const token = crypto.randomBytes(32).toString("hex");
  const createdAt = new Date().toISOString();
  db.run(
    `INSERT INTO sessions (token, userId, createdAt) VALUES (?, ?, ?)`,
    [token, userId, createdAt],
    (err) => {
      if (err) return cb(err);
      cb(null, token);
    }
  );
}

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization || "";
  const [, token] = auth.split(" ");
  if (!token) {
    return res.status(401).json({ error: "Non autenticato" });
  }
  db.get(
    `SELECT users.* FROM sessions
     JOIN users ON users.id = sessions.userId
     WHERE sessions.token = ?`,
    [token],
    (err, user) => {
      if (err) {
        console.error("[AUTH]", err);
        return res.status(500).json({ error: "Errore autenticazione" });
      }
      if (!user) {
        return res.status(401).json({ error: "Sessione non valida" });
      }
      req.user = { id: user.id, email: user.email, name: user.name };
      next();
    }
  );
}

// ─── AUTH ROUTES ─────────────────────────────────────────────────────────────

app.post("/api/auth/register", (req, res) => {
  const { email, name, password } = req.body;
  if (!email || !name || !password) {
    return res.status(400).json({ error: "Email, nome e password sono obbligatori" });
  }
  const id = `user_${Date.now().toString(36)}`;
  const createdAt = new Date().toISOString();
  const passwordHash = bcrypt.hashSync(password, 10);

  db.run(
    `INSERT INTO users (id, email, name, passwordHash, createdAt) VALUES (?, ?, ?, ?, ?)`,
    [id, email.toLowerCase(), name, passwordHash, createdAt],
    (err) => {
      if (err) {
        if (err.message.includes("UNIQUE")) {
          return res.status(400).json({ error: "Email già registrata" });
        }
        console.error("[REGISTER]", err);
        return res.status(500).json({ error: "Errore nella registrazione" });
      }
      createSession(id, (err2, token) => {
        if (err2) {
          console.error("[SESSION]", err2);
          return res.status(500).json({ error: "Errore nella creazione sessione" });
        }
        res.status(201).json({ token, user: { id, email: email.toLowerCase(), name } });
      });
    }
  );
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email e password obbligatorie" });
  }
  db.get(`SELECT * FROM users WHERE email = ?`, [email.toLowerCase()], (err, user) => {
    if (err) {
      console.error("[LOGIN]", err);
      return res.status(500).json({ error: "Errore durante il login" });
    }
    if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
      return res.status(400).json({ error: "Credenziali non valide" });
    }
    createSession(user.id, (err2, token) => {
      if (err2) {
        console.error("[SESSION]", err2);
        return res.status(500).json({ error: "Errore nella creazione sessione" });
      }
      res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
    });
  });
});

app.get("/api/auth/me", authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

app.post("/api/auth/logout", (req, res) => {
  const [, token] = (req.headers.authorization || "").split(" ");
  if (!token) return res.json({ ok: true });
  db.run(`DELETE FROM sessions WHERE token = ?`, [token], () => res.json({ ok: true }));
});

// ─── LISTS ROUTES ────────────────────────────────────────────────────────────

app.get("/api/lists", authMiddleware, (req, res) => {
  db.all(`SELECT * FROM lists ORDER BY name ASC`, (err, rows) => {
    if (err) {
      console.error("[LISTS GET]", err);
      return res.status(500).json({ error: "Errore nel recupero delle liste" });
    }
    res.json(rows);
  });
});

app.post("/api/lists", authMiddleware, (req, res) => {
  const { name, color } = req.body;
  if (!name) return res.status(400).json({ error: "Nome lista obbligatorio" });
  const id = `list_${Date.now().toString(36)}`;
  const finalColor = color || `hsl(${Math.floor(Math.random() * 360)},80%,60%)`;
  db.run(`INSERT INTO lists (id, name, color) VALUES (?, ?, ?)`, [id, name, finalColor], (err) => {
    if (err) {
      console.error("[LISTS POST]", err);
      return res.status(500).json({ error: "Errore nel creare la lista" });
    }
    res.status(201).json({ id, name, color: finalColor });
  });
});

app.delete("/api/lists/:id", authMiddleware, (req, res) => {
  const { id } = req.params;
  if (id === "inbox") return res.status(400).json({ error: "Non puoi eliminare Inbox" });
  db.serialize(() => {
    db.run(`UPDATE tasks SET listId = 'inbox' WHERE listId = ?`, [id], (err) => {
      if (err) {
        console.error("[LISTS DELETE update]", err);
        return res.status(500).json({ error: "Errore aggiornamento task" });
      }
      db.run(`DELETE FROM lists WHERE id = ?`, [id], (err2) => {
        if (err2) {
          console.error("[LISTS DELETE]", err2);
          return res.status(500).json({ error: "Errore eliminazione lista" });
        }
        res.json({ ok: true });
      });
    });
  });
});

// ─── TASKS ROUTES ────────────────────────────────────────────────────────────

app.get("/api/tasks", authMiddleware, (req, res) => {
  db.all(`SELECT * FROM tasks ORDER BY createdAt DESC`, (err, rows) => {
    if (err) {
      console.error("[TASKS GET]", err);
      return res.status(500).json({ error: "Errore nel recupero dei task" });
    }
    res.json(rows.map(rowToTask));
  });
});

app.post("/api/tasks", authMiddleware, (req, res) => {
  const { title, description, dueDate, priority, listId, column } = req.body;
  if (!title) return res.status(400).json({ error: "Titolo obbligatorio" });
  const id = Date.now().toString(36);
  const createdAt = new Date().toISOString();
  const col = column || "todo";
  const prio = priority || "medium";
  const lId = listId || "inbox";
  db.run(
    `INSERT INTO tasks (id, title, description, dueDate, priority, listId, columnState, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, title, description || "", dueDate || null, prio, lId, col, createdAt],
    (err) => {
      if (err) {
        console.error("[TASKS POST]", err);
        return res.status(500).json({ error: "Errore nel creare il task" });
      }
      res.status(201).json(rowToTask({ id, title, description, dueDate, priority: prio, listId: lId, columnState: col, createdAt }));
    }
  );
});

app.put("/api/tasks/:id", authMiddleware, (req, res) => {
  const { id } = req.params;
  const { title, description, dueDate, priority, listId, column } = req.body;
  db.get(`SELECT * FROM tasks WHERE id = ?`, [id], (err, row) => {
    if (err) {
      console.error("[TASKS PUT get]", err);
      return res.status(500).json({ error: "Errore nel recuperare il task" });
    }
    if (!row) return res.status(404).json({ error: "Task non trovato" });
    const updated = {
      ...row,
      title: title ?? row.title,
      description: description ?? row.description,
      dueDate: dueDate ?? row.dueDate,
      priority: priority ?? row.priority,
      listId: listId ?? row.listId,
      columnState: column ?? row.columnState,
    };
    db.run(
      `UPDATE tasks SET title=?, description=?, dueDate=?, priority=?, listId=?, columnState=? WHERE id=?`,
      [updated.title, updated.description, updated.dueDate, updated.priority, updated.listId, updated.columnState, id],
      (err2) => {
        if (err2) {
          console.error("[TASKS PUT]", err2);
          return res.status(500).json({ error: "Errore aggiornamento task" });
        }
        res.json(rowToTask(updated));
      }
    );
  });
});

app.delete("/api/tasks/:id", authMiddleware, (req, res) => {
  const { id } = req.params;
  db.run(`DELETE FROM tasks WHERE id = ?`, [id], function (err) {
    if (err) {
      console.error("[TASKS DELETE]", err);
      return res.status(500).json({ error: "Errore eliminazione task" });
    }
    if (this.changes === 0) return res.status(404).json({ error: "Task non trovato" });
    res.json({ ok: true });
  });
});

app.delete("/api/tasks", authMiddleware, (req, res) => {
  db.run(`DELETE FROM tasks WHERE columnState = 'done'`, function (err) {
    if (err) {
      console.error("[TASKS DELETE DONE]", err);
      return res.status(500).json({ error: "Errore rimozione task completati" });
    }
    res.json({ removed: this.changes });
  });
});

// ─── STATIC FRONTEND (dopo le API) ──────────────────────────────────────────

app.use(express.static(path.join(__dirname)));

// ─── START ────────────────────────────────────────────────────────────────────

const server = app.listen(PORT, () => {
  console.log(`[SERVER] TaskFlow in ascolto su http://localhost:${PORT}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`[SERVER] Porta ${PORT} già occupata. Chiudi altri processi node e riprova.`);
  } else {
    console.error("[SERVER]", err);
  }
  process.exit(1);
});
