/**
 * Shared tsup configuration for the subgraphs.
 *
 * Workspace packages are bundled so the runtime image only needs the compiled
 * entrypoint. The banner provides a real CommonJS `require` for CJS-only
 * transitive dependencies.
 */
import { defineConfig } from 'tsup';

export interface ServiceTsupOptions {
  /** Extra runtime dependencies the service must bundle. */
  bundle?: string[];
}

export function serviceTsupConfig(options: ServiceTsupOptions = {}) {
  return defineConfig({
    entry: { index: 'src/index.ts', migrate: 'src/scripts/migrate.ts' },
    format: ['esm'],
    target: 'node22',
    platform: 'node',
    sourcemap: true,
    clean: true,
    splitting: false,
    banner: {
      js: "import { createRequire as __libraryCreateRequire } from 'node:module'; const require = __libraryCreateRequire(import.meta.url);",
    },
    noExternal: [/^@lib\//, ...(options.bundle ?? [])],
  });
}
