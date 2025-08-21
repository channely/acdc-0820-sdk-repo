/**
 * Operators module exports
 */

export { BaseOperator, SyncBaseOperator } from './base-operator.js';
export type { ExecutionContext, OperatorResult } from './base-operator.js';

export { 
  ParameterValidator, 
  TypeConverter, 
  DataUtils, 
  SchemaUtils 
} from './operator-utils.js';

// Built-in operators
export { FilterOperator } from './filter.js';
export { SortOperator } from './sort.js';
export { GroupOperator } from './group.js';
export { SliceOperator } from './slice.js';
export { MergeOperator } from './merge.js';
export { RenameColumnsOperator } from './rename-columns.js';
export { JavascriptOperator } from './javascript.js';

// Built-in operators registration
export { registerBuiltInOperators, createRegistryWithBuiltIns } from './built-in.js';