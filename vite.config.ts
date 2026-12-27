import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Writes sw.js with the exact files of this build, so the app opens without internet. */
const offline = (): Plugin => ({
  name: 'offline', apply: 'build',
  generateBundle(_options, bundle) {
    const names = ['/', ...Object.keys(bundle).filter(f => f !== 'index.html').map(f => `/${f}`), ...readdirSync('public').map(f => `/${f}`)];
    const code = readFileSync('src/sw.js', 'utf8');
    const version = createHash('sha256').update(names.join() + code + readFileSync('index.html', 'utf8')).digest('hex').slice(0, 12);
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: code.replace('= __FILES__', () => `= ${JSON.stringify(names)}`).replace("shell-__VERSION__'", `shell-${version}'`) });
  }
});

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    offline()
  ],
  server: {
    port: 3000,
    open: false,
    proxy: { '/api': 'http://localhost:8787' }
  }
});
