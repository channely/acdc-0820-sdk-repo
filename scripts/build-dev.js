#!/usr/bin/env node

const { build } = require('esbuild');
const fs = require('fs');

// Clean and create dist directory
if (fs.existsSync('dist')) {
  fs.rmSync('dist', { recursive: true });
}
fs.mkdirSync('dist', { recursive: true });

async function buildDev() {
  console.log('🚀 Building for development...\n');

  try {
    // Build Node.js version with watch mode
    const ctx = await build({
      entryPoints: ['src/index.ts'],
      bundle: true,
      platform: 'node',
      target: 'node16',
      format: 'cjs',
      outfile: 'dist/index.js',
      sourcemap: true,
      minify: false,
      external: [
        'express',
        'cors',
        'helmet',
        'compression',
        'express-rate-limit',
        'uuid',
        'lru-cache',
        'ajv'
      ],
      define: {
        'process.env.NODE_ENV': '"development"'
      }
    });

    console.log('✅ Development build completed!');
    console.log('📁 Output: dist/index.js');

  } catch (error) {
    console.error('❌ Development build failed:', error);
    process.exit(1);
  }
}

buildDev();