import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Builds ONE self-contained HTML file (JS + CSS inlined). The MCP server
 * serves it as `ui://customer-profile/app/<content hash>`; the host loads it into a
 * sandboxed iframe with no network access, so nothing may be external.
 */
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
  },
  server: { port: 5173 },
  test: {
    environment: 'jsdom',
  },
} as Parameters<typeof defineConfig>[0]);
