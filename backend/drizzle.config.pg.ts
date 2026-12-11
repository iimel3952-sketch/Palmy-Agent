import type { Config } from 'drizzle-kit';

// Postgres-ready config. DATABASE_URL is read from the server environment
// only — never commit a real connection string.
export default {
  schema: './backend/src/db/schema.pg.ts',
  out: './backend/drizzle-pg',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL || 'postgres://placeholder' },
} satisfies Config;
