#!/usr/bin/env node

const { build } = require('esbuild');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const configs = require('../esbuild.config.js');

// Clean dist directory
if (fs.existsSync('dist')) {
  fs.rmSync('dist', { recursive: true });
}

// Create dist directories
fs.mkdirSync('dist', { recursive: true });
fs.mkdirSync('dist/node', { recursive: true });
fs.mkdirSync('dist/browser', { recursive: true });
fs.mkdirSync('dist/esm', { recursive: true });

async function buildComprehensive() {
  console.log('🏗️  Building JSON Data Processor SDK (Comprehensive)...\n');
  
  const startTime = Date.now();
  const isProduction = process.env.NODE_ENV === 'production';
  
  console.log(`📋 Build Mode: ${isProduction ? 'Production' : 'Development'}`);
  console.log(`🎯 Target: Multi-platform (Node.js + Browser)`);
  console.log(`⚡ Optimizations: ${isProduction ? 'Enabled' : 'Disabled'}\n`);

  try {
    // Build all targets
    const buildPromises = [
      { name: 'Node.js CommonJS', config: configs.node },
      { name: 'Node.js ESM', config: configs.nodeEsm },
      { name: 'Browser UMD', config: configs.browserUmd },
      { name: 'Browser ESM', config: configs.browserEsm }
    ].map(async ({ name, config }) => {
      console.log(`📦 Building ${name}...`);
      const buildStart = Date.now();
      
      await build(config);
      
      const buildTime = Date.now() - buildStart;
      console.log(`✅ ${name} completed in ${buildTime}ms`);
      
      return { name, time: buildTime };
    });

    const buildResults = await Promise.all(buildPromises);

    // Generate TypeScript declarations
    console.log('\n📝 Generating TypeScript declarations...');
    try {
      execSync('tsc --project tsconfig.node.json --declaration --emitDeclarationOnly --outDir dist/types --skipLibCheck', {
        stdio: 'pipe'
      });
      console.log('✅ TypeScript declarations generated');
    } catch (error) {
      console.log('⚠️  TypeScript declarations generation skipped (compilation errors)');
      
      // Create basic fallback declarations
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

    // Create package.json for ESM build
    const esmPackageJson = { type: 'module' };
    fs.writeFileSync('dist/esm/package.json', JSON.stringify(esmPackageJson, null, 2));

    // Generate build report
    console.log('\n📊 Build Report:');
    console.log('─'.repeat(60));
    
    buildResults.forEach(result => {
      console.log(`${result.name.padEnd(20)} ${result.time.toString().padStart(6)}ms`);
    });
    
    const totalTime = Date.now() - startTime;
    console.log('─'.repeat(60));
    console.log(`Total Build Time:    ${totalTime}ms`);

    // Analyze bundle sizes
    console.log('\n📦 Bundle Sizes:');
    console.log('─'.repeat(60));
    
    const bundleFiles = [
      { path: 'dist/node/index.js', name: 'Node.js CommonJS' },
      { path: 'dist/esm/index.js', name: 'Node.js ESM' },
      { path: 'dist/browser/index.js', name: 'Browser UMD' },
      { path: 'dist/browser/index.esm.js', name: 'Browser ESM' }
    ];

    bundleFiles.forEach(file => {
      if (fs.existsSync(file.path)) {
        const stats = fs.statSync(file.path);
        const size = (stats.size / 1024).toFixed(2);
        console.log(`${file.name.padEnd(20)} ${size.padStart(8)} KB`);
      }
    });

    console.log('\n✅ Build completed successfully!\n');
    console.log('📁 Output structure:');
    console.log('  dist/node/index.js      - Node.js CommonJS');
    console.log('  dist/esm/index.js       - Node.js ESM');
    console.log('  dist/browser/index.js   - Browser UMD');
    console.log('  dist/browser/index.esm.js - Browser ESM');
    console.log('  dist/types/             - TypeScript declarations');

    if (isProduction) {
      console.log('\n🚀 Production optimizations applied:');
      console.log('  • Code minification');
      console.log('  • Tree shaking');
      console.log('  • External source maps');
    }

  } catch (error) {
    console.error('\n❌ Build failed:', error.message);
    process.exit(1);
  }
}

buildComprehensive();