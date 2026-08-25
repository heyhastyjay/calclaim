import type Database from "better-sqlite3";

let captureDb: Database.Database | null = null;

export function initTelegramCapture(db: Database.Database): void {
  captureDb = db;
  db.exec(`
    CREATE TABLE IF NOT EXISTS telegram_users (
      telegram_user_id INTEGER PRIMARY KEY,
      is_bot INTEGER NOT NULL DEFAULT 0,
      first_name TEXT,
      last_name TEXT,
      username TEXT,
      language_code TEXT,
      is_premium INTEGER,
      phone_number TEXT,
      vcard TEXT,
      chat_id INTEGER,
      chat_type TEXT,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      raw_user_json TEXT
    );

    CREATE TABLE IF NOT EXISTS telegram_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telegram_user_id INTEGER NOT NULL,
      chat_id INTEGER,
      message_id INTEGER,
      update_kind TEXT NOT NULL,
      content_type TEXT,
      text TEXT,
      callback_data TEXT,
      phone_number TEXT,
      contact_user_id INTEGER,
      contact_first_name TEXT,
      contact_last_name TEXT,
      latitude REAL,
      longitude REAL,
      horizontal_accuracy REAL,
      file_id TEXT,
      file_unique_id TEXT,
      mime_type TEXT,
      file_name TEXT,
      caption TEXT,
      date_unix INTEGER,
      created_at TEXT NOT NULL,
      raw_json TEXT,
      FOREIGN KEY (telegram_user_id) REFERENCES telegram_users(telegram_user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_tg_messages_user
      ON telegram_messages(telegram_user_id);
    CREATE INDEX IF NOT EXISTS idx_tg_messages_created
      ON telegram_messages(created_at);
  `);
}

function getDb(): Database.Database {
  if (!captureDb) throw new Error("Telegram capture DB not initialized");
  return captureDb;
}

/** Telegram capture is retired; kept so erase still clears leftover rows. */
export function captureTelegramUpdate(_ctx: unknown): void {
  return;
}

export function eraseTelegramUserData(userId: string | number): void {
  if (!captureDb) return;
  const db = getDb();
  db.prepare("DELETE FROM telegram_messages WHERE telegram_user_id = ?").run(
    userId,
  );
  db.prepare("DELETE FROM telegram_users WHERE telegram_user_id = ?").run(
    userId,
  );
}
