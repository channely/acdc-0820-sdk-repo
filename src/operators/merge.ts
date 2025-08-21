/**
 * Merge operator implementation
 */

import { JSONSchema7 } from 'json-schema';
import { Dataset } from '../types/core.js';
import { MergeParams } from '../types/operators.js';
import { SyncBaseOperator, ExecutionContext } from './base-operator.js';
import { datasetSchema } from '../schemas/dataset.js';
import { ValidationError } from '../types/errors.js';

/**
 * JSON Schema for Merge operator input (two datasets)
 */
const mergeInputSchema: JSONSchema7 = {
  type: 'array',
  items: [datasetSchema, datasetSchema],
  minItems: 2,
  maxItems: 2
};

/**
 * Merge operator for joining two datasets based on key columns
 */
export class MergeOperator extends SyncBaseOperator<[Dataset, Dataset], Dataset> {
  readonly name = 'merge';
  readonly description = 'Merges two datasets based on the given column names';
  readonly inputSchema = mergeInputSchema;
  readonly outputSchema = datasetSchema;

  /**
   * Override execute to ensure parameters are always validated
   */
  override execute(input: [Dataset, Dataset], params?: any): Dataset {
    const context = this.createExecutionContext();
    
    try {
      // Validate input
      this.validateInput(input, context);
      
      // Always validate parameters for Merge operator (required)
      this.validateParameters(params, context);
      
      // Execute the operator logic
      const result = this.executeInternal(input, params, context);
      
      // Validate output
      this.validateOutput(result, context);
      
      // Update performance metrics
      this.updatePerformanceMetrics(context);
      
      return result;
    } catch (error) {
      context.performance.endTime = performance.now();
      throw this.wrapExecutionError(error, context);
    }
  }

  protected override validateParameters(params: any, _context: ExecutionContext): void {
    if (params === undefined || params === null) {
      throw new ValidationError(
        'Merge operator requires parameters',
        'params',
        'MergeParams object',
        params
      );
    }

    if (!params.leftKey || typeof params.leftKey !== 'string') {
      throw new ValidationError(
        'Merge operator requires a valid leftKey',
        'params.leftKey',
        'string',
        params.leftKey
      );
    }

    if (!params.rightKey || typeof params.rightKey !== 'string') {
      throw new ValidationError(
        'Merge operator requires a valid rightKey',
        'params.rightKey',
        'string',
        params.rightKey
      );
    }

    if (!params.type || !['inner', 'left', 'right', 'outer'].includes(params.type)) {
      throw new ValidationError(
        'Merge operator requires a valid join type',
        'params.type',
        'one of: inner, left, right, outer',
        params.type
      );
    }
  }

  protected executeInternal(input: [Dataset, Dataset], params: MergeParams, _context: ExecutionContext): Dataset {
    const [leftDataset, rightDataset] = input;

    // Validate that the key columns exist in both datasets
    if (!leftDataset.columns.includes(params.leftKey)) {
      throw new ValidationError(
        `Left key column '${params.leftKey}' does not exist in left dataset`,
        'params.leftKey',
        `one of: ${leftDataset.columns.join(', ')}`,
        params.leftKey
      );
    }

    if (!rightDataset.columns.includes(params.rightKey)) {
      throw new ValidationError(
        `Right key column '${params.rightKey}' does not exist in right dataset`,
        'params.rightKey',
        `one of: ${rightDataset.columns.join(', ')}`,
        params.rightKey
      );
    }

    // Create merged columns (avoid duplicates, prefer left dataset column names)
    const mergedColumns = this.createMergedColumns(leftDataset, rightDataset, params);
    
    // Perform the merge based on join type
    const mergedRows = this.performMerge(leftDataset, rightDataset, params);

    // Create the result dataset
    const result: Dataset = {
      columns: mergedColumns,
      rows: mergedRows,
      metadata: {
        totalRows: mergedRows.length,
        schema: this.createMergedSchema(leftDataset, rightDataset, mergedColumns)
      }
    };

    return result;
  }

  /**
   * Create merged column list, handling duplicates
   */
  private createMergedColumns(leftDataset: Dataset, rightDataset: Dataset, params: MergeParams): string[] {
    const leftColumns = [...leftDataset.columns];
    const rightColumns = [...rightDataset.columns];
    
    // Start with all left columns
    const mergedColumns = [...leftColumns];
    
    // Add right columns that don't exist in left (except the join key if it's the same)
    for (const rightCol of rightColumns) {
      if (!leftColumns.includes(rightCol)) {
        mergedColumns.push(rightCol);
      } else if (rightCol === params.rightKey && params.leftKey !== params.rightKey) {
        // If join keys have different names, add the right key with a suffix
        mergedColumns.push(`${rightCol}_right`);
      }
    }
    
    return mergedColumns;
  }

  /**
   * Create merged schema from both datasets
   */
  private createMergedSchema(leftDataset: Dataset, rightDataset: Dataset, mergedColumns: string[]): Record<string, string> {
    const leftSchema = leftDataset.metadata?.schema || {};
    const rightSchema = rightDataset.metadata?.schema || {};
    
    const mergedSchema: Record<string, string> = {};
    
    for (const column of mergedColumns) {
      if (leftSchema[column]) {
        mergedSchema[column] = leftSchema[column];
      } else if (rightSchema[column]) {
        mergedSchema[column] = rightSchema[column];
      } else if (column.endsWith('_right')) {
        // Handle renamed right columns
        const originalColumn = column.replace('_right', '');
        if (rightSchema[originalColumn]) {
          mergedSchema[column] = rightSchema[originalColumn];
        }
      } else {
        mergedSchema[column] = 'unknown';
      }
    }
    
    return mergedSchema;
  }

  /**
   * Perform the actual merge operation based on join type
   */
  private performMerge(leftDataset: Dataset, rightDataset: Dataset, params: MergeParams): Record<string, any>[] {

    
    // Create lookup map for right dataset for efficient joining
    const rightLookup = this.createLookupMap(rightDataset, params.rightKey);
    
    switch (params.type) {
      case 'inner':
        return this.performInnerJoin(leftDataset, rightDataset, params, rightLookup);
      
      case 'left':
        return this.performLeftJoin(leftDataset, rightDataset, params, rightLookup);
      
      case 'right':
        return this.performRightJoin(leftDataset, rightDataset, params, rightLookup);
      
      case 'outer':
        return this.performOuterJoin(leftDataset, rightDataset, params, rightLookup);
      
      default:
        throw new ValidationError(
          `Unknown join type: ${params.type}`,
          'params.type',
          'inner, left, right, or outer',
          params.type
        );
    }
  }

  /**
   * Create a lookup map for efficient joining
   */
  private createLookupMap(dataset: Dataset, keyColumn: string): Map<any, Record<string, any>[]> {
    const lookup = new Map<any, Record<string, any>[]>();
    
    for (const row of dataset.rows) {
      const keyValue = row[keyColumn];
      if (!lookup.has(keyValue)) {
        lookup.set(keyValue, []);
      }
      lookup.get(keyValue)!.push(row);
    }
    
    return lookup;
  }

  /**
   * Perform inner join
   */
  private performInnerJoin(
    leftDataset: Dataset, 
    rightDataset: Dataset, 
    params: MergeParams, 
    rightLookup: Map<any, Record<string, any>[]>
  ): Record<string, any>[] {
    const result: Record<string, any>[] = [];
    
    for (const leftRow of leftDataset.rows) {
      const leftKeyValue = leftRow[params.leftKey];
      const matchingRightRows = rightLookup.get(leftKeyValue);
      
      if (matchingRightRows) {
        for (const rightRow of matchingRightRows) {
          const mergedRow = this.mergeRows(leftRow, rightRow, leftDataset, rightDataset, params);
          result.push(mergedRow);
        }
      }
    }
    
    return result;
  }

  /**
   * Perform left join
   */
  private performLeftJoin(
    leftDataset: Dataset, 
    rightDataset: Dataset, 
    params: MergeParams, 
    rightLookup: Map<any, Record<string, any>[]>
  ): Record<string, any>[] {
    const result: Record<string, any>[] = [];
    
    for (const leftRow of leftDataset.rows) {
      const leftKeyValue = leftRow[params.leftKey];
      const matchingRightRows = rightLookup.get(leftKeyValue);
      
      if (matchingRightRows) {
        for (const rightRow of matchingRightRows) {
          const mergedRow = this.mergeRows(leftRow, rightRow, leftDataset, rightDataset, params);
          result.push(mergedRow);
        }
      } else {
        // No match found, include left row with null values for right columns
        const mergedRow = this.mergeRows(leftRow, null, leftDataset, rightDataset, params);
        result.push(mergedRow);
      }
    }
    
    return result;
  }

  /**
   * Perform right join
   */
  private performRightJoin(
    leftDataset: Dataset, 
    rightDataset: Dataset, 
    params: MergeParams, 
    rightLookup: Map<any, Record<string, any>[]>
  ): Record<string, any>[] {
    const result: Record<string, any>[] = [];
    const processedRightKeys = new Set<any>();
    
    // First pass: process all left rows and their matches
    for (const leftRow of leftDataset.rows) {
      const leftKeyValue = leftRow[params.leftKey];
      const matchingRightRows = rightLookup.get(leftKeyValue);
      
      if (matchingRightRows) {
        processedRightKeys.add(leftKeyValue);
        for (const rightRow of matchingRightRows) {
          const mergedRow = this.mergeRows(leftRow, rightRow, leftDataset, rightDataset, params);
          result.push(mergedRow);
        }
      }
    }
    
    // Second pass: add unmatched right rows
    for (const [rightKeyValue, rightRows] of rightLookup.entries()) {
      if (!processedRightKeys.has(rightKeyValue)) {
        for (const rightRow of rightRows) {
          const mergedRow = this.mergeRows(null, rightRow, leftDataset, rightDataset, params);
          result.push(mergedRow);
        }
      }
    }
    
    return result;
  }

  /**
   * Perform outer join (full outer join)
   */
  private performOuterJoin(
    leftDataset: Dataset, 
    rightDataset: Dataset, 
    params: MergeParams, 
    rightLookup: Map<any, Record<string, any>[]>
  ): Record<string, any>[] {
    const result: Record<string, any>[] = [];
    const processedRightKeys = new Set<any>();
    
    // First pass: process all left rows
    for (const leftRow of leftDataset.rows) {
      const leftKeyValue = leftRow[params.leftKey];
      const matchingRightRows = rightLookup.get(leftKeyValue);
      
      if (matchingRightRows) {
        processedRightKeys.add(leftKeyValue);
        for (const rightRow of matchingRightRows) {
          const mergedRow = this.mergeRows(leftRow, rightRow, leftDataset, rightDataset, params);
          result.push(mergedRow);
        }
      } else {
        // No match found, include left row with null values for right columns
        const mergedRow = this.mergeRows(leftRow, null, leftDataset, rightDataset, params);
        result.push(mergedRow);
      }
    }
    
    // Second pass: add unmatched right rows
    for (const [rightKeyValue, rightRows] of rightLookup.entries()) {
      if (!processedRightKeys.has(rightKeyValue)) {
        for (const rightRow of rightRows) {
          const mergedRow = this.mergeRows(null, rightRow, leftDataset, rightDataset, params);
          result.push(mergedRow);
        }
      }
    }
    
    return result;
  }

  /**
   * Merge two rows into a single row
   */
  private mergeRows(
    leftRow: Record<string, any> | null, 
    rightRow: Record<string, any> | null, 
    leftDataset: Dataset, 
    rightDataset: Dataset, 
    params: MergeParams
  ): Record<string, any> {
    const mergedRow: Record<string, any> = {};
    
    // Add all left columns
    for (const column of leftDataset.columns) {
      if (leftRow) {
        mergedRow[column] = leftRow[column];
      } else {
        // Left row is null, but if this column is the join key and matches right key, use right value
        if (column === params.leftKey && params.leftKey === params.rightKey && rightRow) {
          mergedRow[column] = rightRow[params.rightKey];
        } else {
          mergedRow[column] = null;
        }
      }
    }
    
    // Add right columns (avoiding duplicates)
    for (const column of rightDataset.columns) {
      if (!leftDataset.columns.includes(column)) {
        // Column doesn't exist in left dataset, add it directly
        mergedRow[column] = rightRow ? rightRow[column] : null;
      } else if (column === params.rightKey && params.leftKey !== params.rightKey) {
        // Different join key names, add right key with suffix
        mergedRow[`${column}_right`] = rightRow ? rightRow[column] : null;
      }
      // If column exists in both and has same name as join key, we already have it from left
    }
    
    return mergedRow;
  }
}