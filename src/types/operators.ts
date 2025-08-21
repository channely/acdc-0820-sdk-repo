/**
 * Type definitions for built-in operators
 */

/**
 * Filter operator parameters
 */
export interface FilterParams {
  column: string;
  operator:
    | 'eq'
    | 'ne'
    | 'gt'
    | 'lt'
    | 'gte'
    | 'lte'
    | 'contains'
    | 'startsWith'
    | 'endsWith';
  value: any;
  conditions?: FilterParams[];
  logic?: 'and' | 'or';
}

/**
 * Merge operator parameters
 */
export interface MergeParams {
  leftKey: string;
  rightKey: string;
  type: 'inner' | 'left' | 'right' | 'outer';
}

/**
 * Group operator parameters
 */
export interface GroupParams {
  by: string | string[];
  aggregations: Array<{
    column: string;
    function: 'sum' | 'avg' | 'count' | 'min' | 'max' | 'first' | 'last';
    alias?: string;
  }>;
}

/**
 * Slice operator parameters
 */
export interface SliceParams {
  start?: number;
  end?: number;
  step?: number;
}

/**
 * Sort operator parameters
 */
export interface SortParams {
  by:
    | string
    | Array<{
        column: string;
        direction: 'asc' | 'desc';
      }>;
}

/**
 * Rename columns operator parameters
 */
export interface RenameParams {
  mapping: Record<string, string>;
}

/**
 * Javascript operator parameters
 */
export interface JavascriptParams {
  code: string;
  inputNames: string[];
  outputType: 'dataset' | 'array' | 'object' | 'primitive';
}
