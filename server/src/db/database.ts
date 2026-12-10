import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function ensureColumn(db: Database.Database, table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function createDatabase(dbPath?: string): Database.Database {
  const resolvedPath =
    dbPath ??
    process.env.DB_PATH ??
    path.resolve(__dirname, '../../data/reunify.db');

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new Database(resolvedPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
  db.exec(schemaSql);

  // Safe idempotent migrations for existing local DB files
  ensureColumn(db, 'items', 'is_flagged', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'items', 'flag_reason', 'TEXT');
  ensureColumn(db, 'verifications', 'is_suspicious', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'verifications', 'suspicious_reason', 'TEXT');

  return db;
}
