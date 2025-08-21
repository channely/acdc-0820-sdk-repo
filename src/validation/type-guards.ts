/**
 * Type guard utilities for runtime type checking
 */

import { Dataset, WorkflowNode, WorkflowEdge, Workflow } from '../types/core.js';

/**
 * Type guard for Dataset
 */
export function isDataset(value: any): value is Dataset {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray(value.columns) &&
    value.columns.every((col: any) => typeof col === 'string') &&
    Array.isArray(value.rows) &&
    value.rows.every((row: any) => typeof row === 'object' && row !== null) &&
    (value.metadata === undefined || (
      typeof value.metadata === 'object' &&
      value.metadata !== null &&
      (value.metadata.totalRows === undefined || typeof value.metadata.totalRows === 'number') &&
      (value.metadata.schema === undefined || (
        typeof value.metadata.schema === 'object' &&
        value.metadata.schema !== null
      ))
    ))
  );
}

/**
 * Type guard for WorkflowNode
 */
export function isWorkflowNode(value: any): value is WorkflowNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof value.id === 'string' &&
    typeof value.type === 'string' &&
    typeof value.operator === 'string' &&
    typeof value.params === 'object' &&
    value.params !== null &&
    Array.isArray(value.inputs) &&
    value.inputs.every((input: any) => typeof input === 'string') &&
    Array.isArray(value.outputs) &&
    value.outputs.every((output: any) => typeof output === 'string')
  );
}

/**
 * Type guard for WorkflowEdge
 */
export function isWorkflowEdge(value: any): value is WorkflowEdge {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof value.from === 'string' &&
    typeof value.to === 'string' &&
    typeof value.fromPort === 'string' &&
    typeof value.toPort === 'string'
  );
}

/**
 * Type guard for Workflow
 */
export function isWorkflow(value: any): value is Workflow {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray(value.nodes) &&
    value.nodes.every(isWorkflowNode) &&
    Array.isArray(value.edges) &&
    value.edges.every(isWorkflowEdge)
  );
}

/**
 * Type guard for primitive types
 */
export function isPrimitive(value: any): value is string | number | boolean | null {
  const type = typeof value;
  return type === 'string' || type === 'number' || type === 'boolean' || value === null;
}

/**
 * Type guard for arrays
 */
export function isArray(value: any): value is any[] {
  return Array.isArray(value);
}

/**
 * Type guard for objects (excluding arrays and null)
 */
export function isObject(value: any): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Type guard for functions
 */
export function isFunction(value: any): value is Function {
  return typeof value === 'function';
}

/**
 * Check if value is a valid column name (non-empty string)
 */
export function isValidColumnName(value: any): value is string {
  return typeof value === 'string' && value.length > 0;
}

/**
 * Check if value is a valid row object
 */
export function isValidRow(value: any): value is Record<string, any> {
  return isObject(value);
}

/**
 * Check if dataset has valid structure (columns match row keys)
 */
export function hasValidDatasetStructure(dataset: Dataset): boolean {
  if (!isDataset(dataset)) {
    return false;
  }

  // Check if all rows have the same structure as columns
  for (const row of dataset.rows) {
    // Check if all columns exist in the row
    for (const column of dataset.columns) {
      if (!(column in row)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Utility to get the type of a value as a string
 */
export function getValueType(value: any): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

/**
 * Check if two datasets have compatible schemas
 */
export function areDatasetSchemasCompatible(dataset1: Dataset, dataset2: Dataset): boolean {
  if (!isDataset(dataset1) || !isDataset(dataset2)) {
    return false;
  }

  // Check if they have the same columns
  if (dataset1.columns.length !== dataset2.columns.length) {
    return false;
  }

  // Check if all columns match
  for (let i = 0; i < dataset1.columns.length; i++) {
    if (dataset1.columns[i] !== dataset2.columns[i]) {
      return false;
    }
  }

  return true;
}