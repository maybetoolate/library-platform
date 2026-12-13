import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', migrate: 'src/scripts/migrate.ts' },
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  sourcemap: true,
  clean: true,
  splitting: false,
  // Workspace packages (and their third-party dependencies) are bundled so the
  // runtime image only needs the compiled entrypoint. The banner provides a
  // real CommonJS `require` for CJS-only transitive dependencies.
  banner: {
    js: "import { createRequire as __libraryCreateRequire } from 'node:module'; const require = __libraryCreateRequire(import.meta.url);",
  },
  noExternal: [/^@lib\//, 'bullmq', 'ioredis'],
});
