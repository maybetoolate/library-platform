import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.FILES_DATABASE_URL ?? 'postgres://library:library@localhost:5432/library_files',
  },
  verbose: true,
  strict: true,
});
