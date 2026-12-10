import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core';
export const messages = sqliteTable('messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  mode: text('mode').notNull().default('Palmy'),
  role: text('role').notNull(),
  body: text('body').notNull(),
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
