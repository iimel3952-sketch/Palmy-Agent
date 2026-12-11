import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core';
export const messages = sqliteTable('messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  mode: text('mode').notNull().default('Palmy'),
  // Groups messages into one chat thread for the history drawer.
  // Messages saved before this column existed keep the 'legacy' thread.
  conversationId: text('conversation_id').notNull().default('legacy'),
  role: text('role').notNull(),
  body: text('body').notNull(),
  // Attachment metadata for photo/file attach (the file stays on device;
  // only name/uri/mime/size/kind are saved here).
  attachmentName: text('attachment_name'),
  attachmentUri: text('attachment_uri'),
  attachmentMime: text('attachment_mime'),
  attachmentSize: integer('attachment_size'),
  attachmentKind: text('attachment_kind'),
  createdAt: integer('created_at').notNull(),
});
export const codingDrafts = sqliteTable('coding_drafts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  updatedAt: integer('updated_at').notNull(),
});
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
