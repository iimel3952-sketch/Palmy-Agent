import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { backendRoot, config } from '../config.js';
import * as schema from './schema.js';

fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
const sqlite = new Database(config.databasePath);
sqlite.pragma('journal_mode = WAL');
export const db = drizzle(sqlite, { schema });

// Apply committed Drizzle migrations (backend/drizzle/*.sql) on startup.
migrate(db, { migrationsFolder: path.join(backendRoot, 'drizzle') });

export function logEvent(kind: string, status: string, detail?: string) {
  try {
    db.insert(schema.chatEvents)
      .values({ kind, status, detail: detail?.slice(0, 200) ?? null, createdAt: Date.now() })
      .run();
  } catch {
    // Logging must never break a request.
  }
}
