import type { Config } from 'drizzle-kit';

// SQLite (local/dev). Regenerate after schema changes:
//   npm run backend:db:generate
export default {
  schema: './backend/src/db/schema.ts',
  out: './backend/drizzle',
  dialect: 'sqlite',
} satisfies Config;
