import { Database } from "bun:sqlite";

const db = new Database("chat.sqlite", { create: true });
db.exec("PRAGMA journal_mode = WAL");

// Initialize tables immediately so prepared statements work
db.exec(`
  CREATE TABLE IF NOT EXISTS rooms (
    name TEXT PRIMARY KEY,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room TEXT NOT NULL,
    sender TEXT NOT NULL,
    content TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'chat',
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_messages_room ON messages(room, created_at DESC);
  INSERT OR IGNORE INTO rooms (name) VALUES ('General');
`);

const insertMessageStmt = db.prepare(
  "INSERT INTO messages (room, sender, content, kind) VALUES (?, ?, ?, ?) RETURNING id, created_at"
);

export function insertMessage(room: string, sender: string, content: string, kind = "chat") {
  return insertMessageStmt.get(room, sender, content, kind) as {
    id: number;
    created_at: string;
  };
}

const getRecentMessagesStmt = db.prepare(
  "SELECT id, sender, content, kind, created_at FROM messages WHERE room = ? ORDER BY created_at DESC LIMIT ?"
);

export function getRecentMessages(room: string, limit = 50) {
  const rows = getRecentMessagesStmt.all(room, limit) as {
    id: number;
    sender: string;
    content: string;
    kind: string;
    created_at: string;
  }[];
  return rows.reverse();
}

const createRoomStmt = db.prepare("INSERT OR IGNORE INTO rooms (name) VALUES (?)");

export function createRoom(name: string) {
  createRoomStmt.run(name);
}

const listRoomsStmt = db.prepare("SELECT name FROM rooms ORDER BY created_at");

export function listRooms() {
  return listRoomsStmt.all() as { name: string }[];
}
