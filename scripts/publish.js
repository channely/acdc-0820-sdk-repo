#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function execCommand(command, options = {}) {
  try {
    return execSync(command, { 
      stdio: 'inherit', 
      encoding: 'utf8',
      ...options 
    });
  } catch (error) {
    console.error(`❌ Command failed: ${command}`);
    process.exit(1);
  }
}

function checkPrerequisites() {
  console.log('🔍 Checking prerequisites...\n');

  // Check if we're in a git repository
  try {
    execCommand('git status', { stdio: 'pipe' });
  } catch (error) {
    console.error('❌ Not in a git repository');
    process.exit(1);
  }

  // Check if working directory is clean
  try {
    const status = execSync('git status --porcelain', { encoding: 'utf8' });
    if (status.trim()) {
      console.error('❌ Working directory is not clean. Please commit or stash changes.');
      console.log('Uncommitted changes:');
      console.log(status);
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ Failed to check git status');
    process.exit(1);
  }

  // Check if npm is logged in
  try {
    execCommand('npm whoami', { stdio: 'pipe' });
    console.log('✅ NPM authentication verified');
  } catch (error) {
    console.error('❌ Not logged in to NPM. Run: npm login');
    process.exit(1);
  }

  // Check if required files exist
  const requiredFiles = ['README.md', 'package.json'];
  for (const file of requiredFiles) {
    if (!fs.existsSync(file)) {
      console.error(`❌ Required file missing: ${file}`);
      process.exit(1);
    }
  }

  console.log('✅ All prerequisites met\n');
}

function runTests() {
  console.log('🧪 Running tests...\n');
  execCommand('npm run test:run');
  console.log('✅ All tests passed\n');
}

function runLinting() {
  console.log('🔍 Running linting...\n');
  execCommand('npm run lint');
  console.log('✅ Linting passed\n');
}

function buildPackage() {
  console.log('🏗️  Building package...\n');
  execCommand('npm run build:prod');
  console.log('✅ Build completed\n');
}

function validatePackage() {
  console.log('📦 Validating package...\n');
  
  // Check if dist directory exists and has required files
  if (!fs.existsSync('dist')) {
    console.error('❌ dist directory not found');
    process.exit(1);
  }

  const requiredDistFiles = [
    'dist/node/index.js',
    'dist/esm/index.js',
    'dist/browser/index.js',
    'dist/browser/index.esm.js',
    'dist/types/index.d.ts'
  ];

  for (const file of requiredDistFiles) {
    if (!fs.existsSync(file)) {
      console.error(`❌ Required build file missing: ${file}`);
      process.exit(1);
    }
  }

  // Run npm pack to validate package contents
  try {
    execCommand('npm pack --dry-run', { stdio: 'pipe' });
    console.log('✅ Package validation passed');
  } catch (error) {
    console.error('❌ Package validation failed');
    process.exit(1);
  }

  console.log('✅ Package validated\n');
}

function publishPackage(tag = 'latest') {
  console.log(`🚀 Publishing package with tag: ${tag}...\n`);
  
  const publishCommand = tag === 'latest' 
    ? 'npm publish' 
    : `npm publish --tag ${tag}`;
    
  execCommand(publishCommand);
  
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  console.log(`✅ Successfully published ${packageJson.name}@${packageJson.version}\n`);
}

function createGitTag() {
  console.log('🏷️  Creating git tag...\n');
  
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const version = packageJson.version;
  const tagName = `v${version}`;
  
  execCommand(`git tag ${tagName}`);
  execCommand(`git push origin ${tagName}`);
  
  console.log(`✅ Created and pushed git tag: ${tagName}\n`);
}

function main() {
  const args = process.argv.slice(2);
  const releaseType = args[0] || 'patch';
  const tag = args[1] || 'latest';
  
  console.log('🚀 JSON Data Processor SDK - Publishing Script\n');
  console.log(`📋 Release Type: ${releaseType}`);
  console.log(`🏷️  NPM Tag: ${tag}\n`);

  // Validate release type
  const validReleaseTypes = ['patch', 'minor', 'major', 'prerelease'];
  if (!validReleaseTypes.includes(releaseType)) {
    console.error(`❌ Invalid release type: ${releaseType}`);
    console.error(`Valid types: ${validReleaseTypes.join(', ')}`);
    process.exit(1);
  }

  try {
    checkPrerequisites();
    runLinting();
    runTests();
    
    // Bump version
    console.log(`📈 Bumping version (${releaseType})...\n`);
    if (releaseType === 'prerelease') {
      execCommand(`npm version prerelease --preid=beta`);
    } else {
      execCommand(`npm version ${releaseType}`);
    }
    
    buildPackage();
    validatePackage();
    publishPackage(tag);
    createGitTag();
    
    console.log('🎉 Publishing completed successfully!');
    console.log('\n📋 Next steps:');
    console.log('  • Update CHANGELOG.md with release notes');
    console.log('  • Create a GitHub release');
    console.log('  • Announce the release');
    
  } catch (error) {
    console.error('\n❌ Publishing failed:', error.message);
    process.exit(1);
  }
}

// Show usage if --help is passed
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
Usage: node scripts/publish.js [release-type] [npm-tag]

Release Types:
  patch     - Bug fixes (1.0.0 -> 1.0.1)
  minor     - New features (1.0.0 -> 1.1.0)
  major     - Breaking changes (1.0.0 -> 2.0.0)
  prerelease - Pre-release version (1.0.0 -> 1.0.1-beta.0)

NPM Tags:
  latest    - Latest stable release (default)
  beta      - Beta release
  alpha     - Alpha release
  next      - Next release

Examples:
  node scripts/publish.js patch
  node scripts/publish.js minor
  node scripts/publish.js prerelease beta
  node scripts/publish.js major latest
`);
  process.exit(0);
}

main();