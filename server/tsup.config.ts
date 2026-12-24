import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node22',
  sourcemap: true,
  clean: true,
  // The shared package is TypeScript source, so it is bundled in.
  noExternal: ['@milbaant/shared'],
});
