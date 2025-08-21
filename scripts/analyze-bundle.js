#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function analyzeBundle() {
  console.log('📊 Bundle Size Analysis\n');

  const distPath = 'dist';
  if (!fs.existsSync(distPath)) {
    console.error('❌ No dist directory found. Run npm run build first.');
    process.exit(1);
  }

  const files = [
    { path: 'dist/node/index.js', name: 'Node.js CommonJS' },
    { path: 'dist/esm/index.js', name: 'Node.js ESM' },
    { path: 'dist/browser/index.js', name: 'Browser UMD' },
    { path: 'dist/browser/index.esm.js', name: 'Browser ESM' }
  ];

  let totalSize = 0;
  const results = [];

  files.forEach(file => {
    if (fs.existsSync(file.path)) {
      const stats = fs.statSync(file.path);
      const size = stats.size;
      totalSize += size;
      
      results.push({
        name: file.name,
        size: size,
        formatted: formatBytes(size)
      });
    }
  });

  // Sort by size (largest first)
  results.sort((a, b) => b.size - a.size);

  console.log('📦 Bundle Sizes:');
  console.log('─'.repeat(50));
  results.forEach(result => {
    const percentage = ((result.size / totalSize) * 100).toFixed(1);
    console.log(`${result.name.padEnd(20)} ${result.formatted.padStart(10)} (${percentage}%)`);
  });
  console.log('─'.repeat(50));
  console.log(`Total Size:          ${formatBytes(totalSize)}`);

  // Check for source maps
  console.log('\n🗺️  Source Maps:');
  console.log('─'.repeat(50));
  files.forEach(file => {
    const mapPath = file.path + '.map';
    if (fs.existsSync(mapPath)) {
      const stats = fs.statSync(mapPath);
      console.log(`${file.name.padEnd(20)} ${formatBytes(stats.size).padStart(10)}`);
    }
  });

  // Recommendations
  console.log('\n💡 Optimization Recommendations:');
  console.log('─'.repeat(50));
  
  const largestBundle = results[0];
  if (largestBundle.size > 1024 * 1024) { // > 1MB
    console.log('• Consider code splitting for bundles larger than 1MB');
  }
  
  if (results.length > 0) {
    console.log('• Enable minification for production builds');
    console.log('• Consider tree-shaking unused exports');
    console.log('• Use external dependencies to reduce bundle size');
  }
}

analyzeBundle();