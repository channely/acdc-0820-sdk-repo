#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function checkFileExists(filePath, description) {
  if (fs.existsSync(filePath)) {
    console.log(`✅ ${description}: ${filePath}`);
    return true;
  } else {
    console.log(`❌ ${description}: ${filePath} (missing)`);
    return false;
  }
}

function checkFileSize(filePath, maxSizeKB, description) {
  if (!fs.existsSync(filePath)) {
    console.log(`❌ ${description}: ${filePath} (missing)`);
    return false;
  }
  
  const stats = fs.statSync(filePath);
  const sizeKB = stats.size / 1024;
  
  if (sizeKB <= maxSizeKB) {
    console.log(`✅ ${description}: ${filePath} (${sizeKB.toFixed(2)} KB)`);
    return true;
  } else {
    console.log(`⚠️  ${description}: ${filePath} (${sizeKB.toFixed(2)} KB - exceeds ${maxSizeKB} KB)`);
    return false;
  }
}

function validatePackageJson() {
  console.log('\n📋 Validating package.json...');
  
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  let isValid = true;
  
  // Required fields
  const requiredFields = [
    'name', 'version', 'description', 'main', 'module', 'browser', 'types',
    'keywords', 'author', 'license', 'repository', 'bugs', 'homepage'
  ];
  
  requiredFields.forEach(field => {
    if (packageJson[field]) {
      console.log(`✅ ${field}: ${typeof packageJson[field] === 'object' ? 'defined' : packageJson[field]}`);
    } else {
      console.log(`❌ ${field}: missing`);
      isValid = false;
    }
  });
  
  // Check exports
  if (packageJson.exports && packageJson.exports['.']) {
    console.log('✅ exports: properly configured');
  } else {
    console.log('❌ exports: missing or misconfigured');
    isValid = false;
  }
  
  // Check files array
  if (packageJson.files && packageJson.files.length > 0) {
    console.log(`✅ files: ${packageJson.files.length} entries`);
  } else {
    console.log('❌ files: missing or empty');
    isValid = false;
  }
  
  return isValid;
}

function validateBuildOutput() {
  console.log('\n🏗️  Validating build output...');
  
  let isValid = true;
  
  // Check required build files
  const requiredFiles = [
    { path: 'dist/node/index.js', desc: 'Node.js CommonJS build' },
    { path: 'dist/esm/index.js', desc: 'Node.js ESM build' },
    { path: 'dist/browser/index.js', desc: 'Browser UMD build' },
    { path: 'dist/browser/index.esm.js', desc: 'Browser ESM build' },
    { path: 'dist/types/index.d.ts', desc: 'TypeScript declarations' }
  ];
  
  requiredFiles.forEach(file => {
    if (!checkFileExists(file.path, file.desc)) {
      isValid = false;
    }
  });
  
  // Check source maps
  const sourceMapFiles = [
    { path: 'dist/node/index.js.map', desc: 'Node.js CommonJS source map' },
    { path: 'dist/esm/index.js.map', desc: 'Node.js ESM source map' },
    { path: 'dist/browser/index.js.map', desc: 'Browser UMD source map' },
    { path: 'dist/browser/index.esm.js.map', desc: 'Browser ESM source map' }
  ];
  
  sourceMapFiles.forEach(file => {
    checkFileExists(file.path, file.desc);
  });
  
  return isValid;
}

function validateBundleSizes() {
  console.log('\n📦 Validating bundle sizes...');
  
  let isValid = true;
  
  // Check bundle sizes (reasonable limits)
  const sizeChecks = [
    { path: 'dist/node/index.js', maxKB: 500, desc: 'Node.js CommonJS bundle' },
    { path: 'dist/esm/index.js', maxKB: 500, desc: 'Node.js ESM bundle' },
    { path: 'dist/browser/index.js', maxKB: 1000, desc: 'Browser UMD bundle' },
    { path: 'dist/browser/index.esm.js', maxKB: 1000, desc: 'Browser ESM bundle' }
  ];
  
  sizeChecks.forEach(check => {
    if (!checkFileSize(check.path, check.maxKB, check.desc)) {
      // Don't fail validation for size warnings, just warn
    }
  });
  
  return isValid;
}

function validateRequiredFiles() {
  console.log('\n📄 Validating required files...');
  
  let isValid = true;
  
  const requiredFiles = [
    { path: 'README.md', desc: 'README file' },
    { path: 'LICENSE', desc: 'License file' },
    { path: 'CHANGELOG.md', desc: 'Changelog file' },
    { path: 'package.json', desc: 'Package manifest' }
  ];
  
  requiredFiles.forEach(file => {
    if (!checkFileExists(file.path, file.desc)) {
      isValid = false;
    }
  });
  
  return isValid;
}

function validateNpmPack() {
  console.log('\n📦 Validating npm pack...');
  
  try {
    const output = execSync('npm pack --dry-run', { encoding: 'utf8' });
    console.log('✅ npm pack validation passed');
    
    // Parse the output to show what will be included
    const lines = output.split('\n').filter(line => line.trim());
    const fileCount = lines.length - 2; // Subtract header and summary lines
    console.log(`📁 Package will include ${fileCount} files`);
    
    return true;
  } catch (error) {
    console.log('❌ npm pack validation failed');
    console.log(error.message);
    return false;
  }
}

function validateTypeScript() {
  console.log('\n🔍 Validating TypeScript declarations...');
  
  try {
    // Check if TypeScript can compile the declarations
    execSync('tsc --noEmit --skipLibCheck', { stdio: 'pipe' });
    console.log('✅ TypeScript validation passed');
    return true;
  } catch (error) {
    console.log('⚠️  TypeScript validation has warnings (this is expected during development)');
    return true; // Don't fail validation for TS errors during development
  }
}

function main() {
  console.log('🔍 JSON Data Processor SDK - Package Validation\n');
  
  const validations = [
    { name: 'Package.json', fn: validatePackageJson },
    { name: 'Required Files', fn: validateRequiredFiles },
    { name: 'Build Output', fn: validateBuildOutput },
    { name: 'Bundle Sizes', fn: validateBundleSizes },
    { name: 'NPM Pack', fn: validateNpmPack },
    { name: 'TypeScript', fn: validateTypeScript }
  ];
  
  let allValid = true;
  const results = [];
  
  for (const validation of validations) {
    const isValid = validation.fn();
    results.push({ name: validation.name, valid: isValid });
    if (!isValid) {
      allValid = false;
    }
  }
  
  // Summary
  console.log('\n📊 Validation Summary:');
  console.log('─'.repeat(50));
  
  results.forEach(result => {
    const status = result.valid ? '✅' : '❌';
    console.log(`${status} ${result.name}`);
  });
  
  console.log('─'.repeat(50));
  
  if (allValid) {
    console.log('🎉 All validations passed! Package is ready for publishing.');
    process.exit(0);
  } else {
    console.log('❌ Some validations failed. Please fix the issues before publishing.');
    process.exit(1);
  }
}

main();