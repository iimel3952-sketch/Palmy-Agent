// Postgres-ready mirror of schema.ts. Generate Postgres migrations with:
//   DATABASE_URL=postgres://... npm run backend:db:generate:pg
// Local/dev runs on SQLite (schema.ts); switch the client in db/client.ts
// to drizzle-orm/node-postgres with this schema when deploying to Postgres.
import { integer, pgTable, serial, text } from 'drizzle-orm/pg-core';

export const chatEvents = pgTable('chat_events', {
  id: serial('id').primaryKey(),
  kind: text('kind').notNull(),
  status: text('status').notNull(),
  detail: text('detail'),
  createdAt: integer('created_at').notNull(),
});

export const attachmentMetadata = pgTable('attachment_metadata', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes'),
  createdAt: integer('created_at').notNull(),
});

export const githubSessions = pgTable('github_sessions', {
  id: serial('id').primaryKey(),
  login: text('login').notNull(),
  verifiedAt: integer('verified_at').notNull(),
});
