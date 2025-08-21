/**
 * Built-in operators registration
 */

import { OperatorRegistry } from '../registry/operator-registry.js';
import { FilterOperator } from './filter.js';
import { SortOperator } from './sort.js';
import { GroupOperator } from './group.js';
import { SliceOperator } from './slice.js';
import { MergeOperator } from './merge.js';
import { RenameColumnsOperator } from './rename-columns.js';
import { JavascriptOperator } from './javascript.js';

/**
 * Register all built-in operators with the registry
 */
export function registerBuiltInOperators(registry: OperatorRegistry): void {
  // Register Filter operator
  const filterOperator = new FilterOperator();
  registry.register('filter', filterOperator, {
    version: '1.0.0',
    author: 'JSON Data Processor SDK',
    tags: ['data', 'filtering', 'condition'],
    category: 'data-processing'
  });

  // Register Sort operator
  const sortOperator = new SortOperator();
  registry.register('sort', sortOperator, {
    version: '1.0.0',
    author: 'JSON Data Processor SDK',
    tags: ['data', 'sorting', 'ordering'],
    category: 'data-processing'
  });

  // Register Group operator
  const groupOperator = new GroupOperator();
  registry.register('group', groupOperator, {
    version: '1.0.0',
    author: 'JSON Data Processor SDK',
    tags: ['data', 'grouping', 'aggregation'],
    category: 'data-processing'
  });

  // Register Slice operator
  const sliceOperator = new SliceOperator();
  registry.register('slice', sliceOperator, {
    version: '1.0.0',
    author: 'JSON Data Processor SDK',
    tags: ['data', 'slicing', 'indexing'],
    category: 'data-processing'
  });

  // Register Merge operator
  const mergeOperator = new MergeOperator();
  registry.register('merge', mergeOperator, {
    version: '1.0.0',
    author: 'JSON Data Processor SDK',
    tags: ['data', 'merging', 'joining'],
    category: 'data-processing'
  });

  // Register RenameColumns operator
  const renameColumnsOperator = new RenameColumnsOperator();
  registry.register('renameColumns', renameColumnsOperator, {
    version: '1.0.0',
    author: 'JSON Data Processor SDK',
    tags: ['data', 'columns', 'renaming'],
    category: 'data-processing'
  });

  // Register Javascript operator
  const javascriptOperator = new JavascriptOperator();
  registry.register('javascript', javascriptOperator, {
    version: '1.0.0',
    author: 'JSON Data Processor SDK',
    tags: ['data', 'javascript', 'custom', 'transformation'],
    category: 'data-processing'
  });
}

/**
 * Create a registry with all built-in operators pre-registered
 */
export function createRegistryWithBuiltIns(): OperatorRegistry {
  const registry = new OperatorRegistry();
  registerBuiltInOperators(registry);
  return registry;
}