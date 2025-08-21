// ESBuild configuration for different build targets

const baseConfig = {
  bundle: true,
  sourcemap: true,
  target: 'es2020',
  logLevel: 'info',
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development')
  }
};

const nodeExternals = [
  'express',
  'cors',
  'helmet',
  'compression',
  'express-rate-limit',
  'uuid',
  'lru-cache',
  'ajv',
  'json-schema'
];

const configs = {
  // Node.js CommonJS build
  node: {
    ...baseConfig,
    entryPoints: ['src/index.ts'],
    platform: 'node',
    target: 'node16',
    format: 'cjs',
    outfile: 'dist/node/index.js',
    external: nodeExternals
  },

  // Node.js ESM build
  nodeEsm: {
    ...baseConfig,
    entryPoints: ['src/index.ts'],
    platform: 'node',
    target: 'node16',
    format: 'esm',
    outfile: 'dist/esm/index.js',
    external: nodeExternals
  },

  // Browser UMD build
  browserUmd: {
    ...baseConfig,
    entryPoints: ['src/browser.ts'],
    platform: 'browser',
    format: 'iife',
    globalName: 'JsonDataProcessor',
    outfile: 'dist/browser/index.js',
    define: {
      ...baseConfig.define,
      'global': 'globalThis'
    }
  },

  // Browser ESM build
  browserEsm: {
    ...baseConfig,
    entryPoints: ['src/browser.ts'],
    platform: 'browser',
    format: 'esm',
    outfile: 'dist/browser/index.esm.js',
    define: {
      ...baseConfig.define,
      'global': 'globalThis'
    }
  }
};

// Apply production optimizations
if (process.env.NODE_ENV === 'production') {
  Object.values(configs).forEach(config => {
    config.minify = true;
    config.treeShaking = true;
    config.sourcemap = 'external';
  });
}

module.exports = configs;