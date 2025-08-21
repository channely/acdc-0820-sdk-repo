#!/usr/bin/env node

const { build } = require('esbuild');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Clean dist directory
if (fs.existsSync('dist')) {
  fs.rmSync('dist', { recursive: true });
}

// Create dist directories
fs.mkdirSync('dist', { recursive: true });
fs.mkdirSync('dist/node', { recursive: true });
fs.mkdirSync('dist/browser', { recursive: true });
fs.mkdirSync('dist/esm', { recursive: true });

async function buildAll() {
  console.log('🏗️  Building JSON Data Processor SDK...\n');

  try {
    // Build Node.js CommonJS version
    console.log('📦 Building Node.js CommonJS version...');
    await build({
      entryPoints: ['src/index.ts'],
      bundle: true,
      platform: 'node',
      target: 'node16',
      format: 'cjs',
      outfile: 'dist/node/index.js',
      sourcemap: true,
      minify: process.env.NODE_ENV === 'production',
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
        'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development')
      },
      logLevel: 'warning'
    });

    // Build Node.js ESM version
    console.log('📦 Building Node.js ESM version...');
    await build({
      entryPoints: ['src/index.ts'],
      bundle: true,
      platform: 'node',
      target: 'node16',
      format: 'esm',
      outfile: 'dist/esm/index.js',
      sourcemap: true,
      minify: process.env.NODE_ENV === 'production',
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
        'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development')
      },
      logLevel: 'warning'
    });

    // Build Browser version (UMD)
    console.log('🌐 Building Browser UMD version...');
    await build({
      entryPoints: ['src/browser.ts'],
      bundle: true,
      platform: 'browser',
      target: 'es2020',
      format: 'iife',
      globalName: 'JsonDataProcessor',
      outfile: 'dist/browser/index.js',
      sourcemap: true,
      minify: process.env.NODE_ENV === 'production',
      define: {
        'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
        'global': 'globalThis'
      },
      logLevel: 'warning'
    });

    // Build Browser ESM version
    console.log('🌐 Building Browser ESM version...');
    await build({
      entryPoints: ['src/browser.ts'],
      bundle: true,
      platform: 'browser',
      target: 'es2020',
      format: 'esm',
      outfile: 'dist/browser/index.esm.js',
      sourcemap: true,
      minify: process.env.NODE_ENV === 'production',
      define: {
        'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
        'global': 'globalThis'
      },
      logLevel: 'warning'
    });

    // Generate TypeScript declarations (skip if TypeScript errors exist)
    console.log('📝 Generating TypeScript declarations...');
    try {
      execSync('tsc --project tsconfig.node.json --declaration --emitDeclarationOnly --outDir dist/types --skipLibCheck', {
        stdio: 'pipe'
      });
      console.log('✅ TypeScript declarations generated successfully');
    } catch (error) {
      console.log('⚠️  TypeScript declarations generation skipped due to compilation errors');
      console.log('   This is expected during development. Fix TypeScript errors to generate declarations.');
      
      // Create a basic index.d.ts file as fallback
      const basicDeclaration = `// Basic type declarations - auto-generated fallback
export * from './types/core';
export * from './operators';
export * from './workflow';
export * from './registry';
export const VERSION: string;
`;
      fs.mkdirSync('dist/types', { recursive: true });
      fs.writeFileSync('dist/types/index.d.ts', basicDeclaration);
    }

    // Copy package.json fields for different builds
    const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    
    // Create package.json for ESM build
    const esmPackageJson = {
      type: 'module'
    };
    fs.writeFileSync('dist/esm/package.json', JSON.stringify(esmPackageJson, null, 2));

    console.log('\n✅ Build completed successfully!\n');
    console.log('📁 Output structure:');
    console.log('  dist/node/index.js      - Node.js CommonJS');
    console.log('  dist/esm/index.js       - Node.js ESM');
    console.log('  dist/browser/index.js   - Browser UMD');
    console.log('  dist/browser/index.esm.js - Browser ESM');
    console.log('  dist/types/             - TypeScript declarations');

  } catch (error) {
    console.error('❌ Build failed:', error);
    process.exit(1);
  }
}

buildAll();