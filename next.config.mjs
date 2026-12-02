import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // Pin the Turbopack root to this project (avoids accidental detection
  // of an outer lockfile when the repo is nested under another node project).
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
