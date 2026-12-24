import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const entries = [
  { in: 'src/server/vercel/help.ts', out: 'api/assistant/help.js' },
  { in: 'src/server/vercel/upload.ts', out: 'api/assistant/upload.js' },
  { in: 'src/server/vercel/chat.ts', out: 'api/assistant/chat.js' },
  { in: 'src/server/vercel/confirm-delete.ts', out: 'api/assistant/confirm-delete.js' },
  { in: 'src/server/vercel/chat.ts', out: 'api/shop-assistant/chat.js' },
  { in: 'src/server/vercel/confirm-delete.ts', out: 'api/shop-assistant/confirm-delete.js' },
];

for (const entry of entries) {
  await mkdir(path.dirname(entry.out), { recursive: true });
  await build({
    entryPoints: [entry.in],
    outfile: entry.out,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    packages: 'external',
    sourcemap: false,
    logLevel: 'info',
  });
}

console.log(`Built ${entries.length} self-contained Vercel API functions.`);
