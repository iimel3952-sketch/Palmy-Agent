// Backend database schema (SQLite for local/dev) via Drizzle ORM.
// The phone keeps its own SQLite cache; this server DB records only
// operational metadata — never message bodies, tokens, or secrets.
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const chatEvents = sqliteTable('chat_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind').notNull(), // chat | transcribe | whatsapp | github-verify
  status: text('status').notNull(), // ok | error | not_connected
  detail: text('detail'),
  createdAt: integer('created_at').notNull(),
});

export const attachmentMetadata = sqliteTable('attachment_metadata', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes'),
  createdAt: integer('created_at').notNull(),
});

// GitHub session verification records: login only, never the token.
export const githubSessions = sqliteTable('github_sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  login: text('login').notNull(),
  verifiedAt: integer('verified_at').notNull(),
});
