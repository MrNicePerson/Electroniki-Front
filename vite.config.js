import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const backendDirectory = fileURLToPath(new URL('../backend', import.meta.url));

// Read backend/.env directly. loadEnv also merges a PORT exported by the
// surrounding shell, which can point the proxy at this dev server itself.
function readBackendPort() {
  for (const file of ['.env.local', '.env']) {
    try {
      const contents = readFileSync(path.join(backendDirectory, file), 'utf8');
      const match = contents.match(/^\s*PORT\s*=\s*"?(\d+)"?/m);

      if (match) return Number(match[1]);
    } catch {
      // Fall through to the next candidate file.
    }
  }

  return 3000;
}

const backendPort = readBackendPort();

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api': {
        // Always follow the sibling backend's local PORT setting. This avoids
        // stale shell-level API_PROXY values silently sending requests to an
        // old or unused backend port.
        target: `http://127.0.0.1:${backendPort}`,
        // Preserve the browser's host so the backend can validate its Origin.
        changeOrigin: false,
      },
    },
  },
});
