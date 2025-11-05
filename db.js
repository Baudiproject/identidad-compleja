const sqlite3 = require("sqlite3").verbose();
const db = new sqlite3.Database("./db-data/database.sqlite");

// Crear tablas si no existen
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password TEXT,
      role TEXT DEFAULT 'user'
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS uploads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      filename TEXT,
      responses TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // (Esto añade la columna 'brightness' si no existe. Es seguro correrlo)
  db.run("ALTER TABLE uploads ADD COLUMN brightness REAL", (err) => {
    if (err && !err.message.includes("duplicate column name")) {
      console.error("Error al añadir columna brightness:", err);
    }
  });
  // -------------------------
  
  // Crear admin por defecto
  db.get("SELECT * FROM users WHERE username = 'admin'", (err, row) => {
    if (!row) {
      const bcrypt = require("bcrypt");
      const hash = bcrypt.hashSync("admin", 10);
      db.run("INSERT INTO users (username, password, role) VALUES (?, ?, ?)", [
        "admin",
        hash,
        "admin",
      ]);
    }
  });
});

module.exports = db;