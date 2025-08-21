#!/usr/bin/env node

const { context } = require('esbuild');
const fs = require('fs');

// Clean and create dist directory
if (fs.existsSync('dist')) {
  fs.rmSync('dist', { recursive: true });
}
fs.mkdirSync('dist', { recursive: true });

async function buildWatch() {
  console.log('🔄 Starting watch mode build...\n');

  try {
    // Create build context for Node.js version
    const ctx = await context({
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
      },
      logLevel: 'info'
    });

    // Start watching
    await ctx.watch();
    console.log('👀 Watching for changes...');
    console.log('📁 Output: dist/index.js');
    console.log('Press Ctrl+C to stop');

    // Keep the process running
    process.on('SIGINT', async () => {
      console.log('\n🛑 Stopping watch mode...');
      await ctx.dispose();
      process.exit(0);
    });

  } catch (error) {
    console.error('❌ Watch mode failed:', error);
    process.exit(1);
  }
}

buildWatch();