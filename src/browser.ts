/**
 * Browser-specific entry point
 * Excludes Node.js-specific modules like backend components
 */

// Export all types
export * from './types/index.js';

// Export schemas
export * from './schemas/index.js';

// Export validation utilities
export * from './validation/index.js';

// Export error handling
export * from './errors/index.js';

// Export registry
export * from './registry/index.js';

// Export operators
export * from './operators/index.js';

// Export workflow engine
export * from './workflow/index.js';

// Export frontend integration
export * from './frontend/index.js';

// Version info
export const VERSION = '1.0.0';