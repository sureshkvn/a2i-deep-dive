import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Builds the dev-only local host page (served by the MCP server at /dev-host). */
export default defineConfig({
  root: resolve(__dirname, 'dev-host'),
  plugins: [viteSingleFile()],
  build: {
    outDir: resolve(__dirname, 'dist-devhost'),
    emptyOutDir: true,
    target: 'es2022',
  },
});
