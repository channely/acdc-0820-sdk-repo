/**
 * Group operator implementation
 */

import { Dataset } from '../types/core.js';
import { GroupParams } from '../types/operators.js';
import { SyncBaseOperator, ExecutionContext } from './base-operator.js';
import { datasetSchema } from '../schemas/dataset.js';
import { ValidationError } from '../types/errors.js';

/**
 * Group operator for grouping dataset rows and applying aggregation functions
 */
export class GroupOperator extends SyncBaseOperator<Dataset, Dataset> {
  readonly name = 'group';
  readonly description = 'Groups a dataset based on column values and applies aggregation functions';
  readonly inputSchema = datasetSchema;
  readonly outputSchema = datasetSchema;

  /**
   * Override execute to ensure parameters are always validated
   */
  override execute(input: Dataset, params?: any): Dataset {
    const context = this.createExecutionContext();
    
    try {
      // Validate input
      this.validateInput(input, context);
      
      // Always validate parameters for Group operator (required)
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
      throw this.wrapExecutionError(error as Error, context);
    }
  }

  protected override validateParameters(params: any, _context: ExecutionContext): void {
    if (params === undefined || params === null) {
      throw new ValidationError(
        'Group operator requires parameters',
        'params',
        'GroupParams object',
        params
      );
    }

    // Validate 'by' parameter
    if (!params.by) {
      throw new ValidationError(
        'Group operator requires a "by" parameter',
        'params.by',
        'string or array of strings',
        params.by
      );
    }

    // Validate single column grouping (string)
    if (typeof params.by === 'string') {
      if (params.by.trim() === '') {
        throw new ValidationError(
          'Group by column name cannot be empty',
          'params.by',
          'non-empty string',
          params.by
        );
      }
    } else if (Array.isArray(params.by)) {
      // Validate multi-column grouping (array)
      if (params.by.length === 0) {
        throw new ValidationError(
          'Group by array cannot be empty',
          'params.by',
          'non-empty array',
          params.by
        );
      }

      params.by.forEach((column: any, index: number) => {
        if (typeof column !== 'string') {
          throw new ValidationError(
            `Group by column at index ${index} must be a string`,
            `params.by[${index}]`,
            'string',
            column
          );
        }

        if (column.trim() === '') {
          throw new ValidationError(
            `Group by column name at index ${index} cannot be empty`,
            `params.by[${index}]`,
            'non-empty string',
            column
          );
        }
      });
    } else {
      throw new ValidationError(
        'Group "by" parameter must be a string or array of strings',
        'params.by',
        'string or array of strings',
        params.by
      );
    }

    // Validate aggregations parameter
    if (!params.aggregations || !Array.isArray(params.aggregations)) {
      throw new ValidationError(
        'Group operator requires an "aggregations" array',
        'params.aggregations',
        'array of aggregation specifications',
        params.aggregations
      );
    }

    if (params.aggregations.length === 0) {
      throw new ValidationError(
        'Group operator requires at least one aggregation',
        'params.aggregations',
        'non-empty array',
        params.aggregations
      );
    }

    // Validate each aggregation specification
    params.aggregations.forEach((agg: any, index: number) => {
      if (!agg || typeof agg !== 'object') {
        throw new ValidationError(
          `Aggregation at index ${index} must be an object`,
          `params.aggregations[${index}]`,
          'object with column and function properties',
          agg
        );
      }

      if (!agg.column || typeof agg.column !== 'string') {
        throw new ValidationError(
          `Aggregation at index ${index} requires a valid column name`,
          `params.aggregations[${index}].column`,
          'string',
          agg.column
        );
      }

      if (agg.column.trim() === '') {
        throw new ValidationError(
          `Aggregation column name at index ${index} cannot be empty`,
          `params.aggregations[${index}].column`,
          'non-empty string',
          agg.column
        );
      }

      const validFunctions = ['sum', 'avg', 'count', 'min', 'max', 'first', 'last'];
      if (!agg.function || !validFunctions.includes(agg.function)) {
        throw new ValidationError(
          `Aggregation at index ${index} requires a valid function`,
          `params.aggregations[${index}].function`,
          `one of: ${validFunctions.join(', ')}`,
          agg.function
        );
      }

      // Validate alias if provided
      if (agg.alias !== undefined) {
        if (typeof agg.alias !== 'string') {
          throw new ValidationError(
            `Aggregation alias at index ${index} must be a string`,
            `params.aggregations[${index}].alias`,
            'string',
            agg.alias
          );
        }

        if (agg.alias.trim() === '') {
          throw new ValidationError(
            `Aggregation alias at index ${index} cannot be empty`,
            `params.aggregations[${index}].alias`,
            'non-empty string',
            agg.alias
          );
        }
      }
    });
  }

  protected executeInternal(input: Dataset, params: GroupParams, _context: ExecutionContext): Dataset {
    // Normalize grouping columns to array format
    const groupByColumns = Array.isArray(params.by) ? params.by : [params.by];

    // Validate that all group by columns exist in the dataset
    for (const column of groupByColumns) {
      if (!input.columns.includes(column)) {
        throw new ValidationError(
          `Group by column '${column}' does not exist in dataset`,
          'params.by',
          `one of: ${input.columns.join(', ')}`,
          column
        );
      }
    }

    // Validate that all aggregation columns exist in the dataset
    for (const agg of params.aggregations) {
      if (!input.columns.includes(agg.column)) {
        throw new ValidationError(
          `Aggregation column '${agg.column}' does not exist in dataset`,
          'params.aggregations',
          `one of: ${input.columns.join(', ')}`,
          agg.column
        );
      }
    }

    // Group the rows
    const groups = this.groupRows(input.rows, groupByColumns);

    // Apply aggregations to each group
    const resultRows = this.applyAggregations(groups, groupByColumns, params.aggregations);

    // Build result columns
    const resultColumns = [
      ...groupByColumns,
      ...params.aggregations.map(agg => agg.alias || `${agg.function}_${agg.column}`)
    ];

    // Create the result dataset
    const result: Dataset = {
      columns: resultColumns,
      rows: resultRows,
      metadata: {
        totalRows: resultRows.length,
        schema: this.buildResultSchema(groupByColumns, params.aggregations, input.metadata?.schema || {})
      }
    };

    return result;
  }

  /**
   * Group rows by the specified columns
   */
  private groupRows(rows: Record<string, any>[], groupByColumns: string[]): Map<string, Record<string, any>[]> {
    const groups = new Map<string, Record<string, any>[]>();

    for (const row of rows) {
      // Create a group key from the group by columns
      const groupKey = groupByColumns
        .map(column => this.serializeValue(row[column]))
        .join('|');

      if (!groups.has(groupKey)) {
        groups.set(groupKey, []);
      }

      groups.get(groupKey)!.push(row);
    }

    return groups;
  }

  /**
   * Apply aggregation functions to each group
   */
  private applyAggregations(
    groups: Map<string, Record<string, any>[]>,
    groupByColumns: string[],
    aggregations: Array<{ column: string; function: string; alias?: string }>
  ): Record<string, any>[] {
    const resultRows: Record<string, any>[] = [];

    for (const [groupKey, groupRows] of groups) {
      const resultRow: Record<string, any> = {};

      // Add group by column values
      const groupKeyParts = groupKey.split('|');
      groupByColumns.forEach((column, index) => {
        resultRow[column] = this.deserializeValue(groupKeyParts[index] || '');
      });

      // Apply each aggregation
      for (const agg of aggregations) {
        const columnName = agg.alias || `${agg.function}_${agg.column}`;
        const columnValues = groupRows.map(row => row[agg.column]);
        
        resultRow[columnName] = this.applyAggregationFunction(agg.function, columnValues);
      }

      resultRows.push(resultRow);
    }

    return resultRows;
  }

  /**
   * Apply a specific aggregation function to a set of values
   */
  private applyAggregationFunction(func: string, values: any[]): any {
    // Filter out null/undefined values for most functions
    const validValues = func === 'count' ? values : values.filter(v => v != null);

    switch (func) {
      case 'count':
        return values.length;

      case 'sum':
        return validValues.reduce((sum, val) => {
          const num = Number(val);
          return isNaN(num) ? sum : sum + num;
        }, 0);

      case 'avg':
        if (validValues.length === 0) return null;
        const sum = validValues.reduce((sum, val) => {
          const num = Number(val);
          return isNaN(num) ? sum : sum + num;
        }, 0);
        const count = validValues.filter(val => !isNaN(Number(val))).length;
        return count === 0 ? null : sum / count;

      case 'min':
        if (validValues.length === 0) return null;
        return validValues.reduce((min, val) => {
          if (min === null) return val;
          return this.compareValues(val, min) < 0 ? val : min;
        }, null);

      case 'max':
        if (validValues.length === 0) return null;
        return validValues.reduce((max, val) => {
          if (max === null) return val;
          return this.compareValues(val, max) > 0 ? val : max;
        }, null);

      case 'first':
        return validValues.length > 0 ? validValues[0] : null;

      case 'last':
        return validValues.length > 0 ? validValues[validValues.length - 1] : null;

      default:
        throw new ValidationError(
          `Unknown aggregation function: ${func}`,
          'aggregation.function',
          'valid aggregation function',
          func
        );
    }
  }

  /**
   * Compare two values for min/max operations
   */
  private compareValues(a: any, b: any): number {
    // Handle null/undefined cases
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;

    // Handle numeric comparison
    if (typeof a === 'number' && typeof b === 'number') {
      if (isNaN(a) && isNaN(b)) return 0;
      if (isNaN(a)) return 1;
      if (isNaN(b)) return -1;
      return a - b;
    }

    // Handle date comparison
    if (a instanceof Date && b instanceof Date) {
      return a.getTime() - b.getTime();
    }

    // Try to parse as dates if they're strings that look like dates
    if (typeof a === 'string' && typeof b === 'string') {
      const aDate = new Date(a);
      const bDate = new Date(b);
      if (!isNaN(aDate.getTime()) && !isNaN(bDate.getTime())) {
        return aDate.getTime() - bDate.getTime();
      }
    }

    // Try numeric comparison if both can be converted to numbers
    const aNum = Number(a);
    const bNum = Number(b);
    if (!isNaN(aNum) && !isNaN(bNum)) {
      return aNum - bNum;
    }

    // Handle string comparison (case-insensitive)
    const aStr = String(a).toLowerCase();
    const bStr = String(b).toLowerCase();
    return aStr.localeCompare(bStr);
  }

  /**
   * Serialize a value for use as a group key
   */
  private serializeValue(value: any): string {
    if (value === null) return '__NULL__';
    if (value === undefined) return '__UNDEFINED__';
    if (typeof value === 'string') return value;
    return JSON.stringify(value);
  }

  /**
   * Deserialize a value from a group key
   */
  private deserializeValue(serialized: string): any {
    if (serialized === '__NULL__') return null;
    if (serialized === '__UNDEFINED__') return undefined;
    
    // Try to parse as JSON first
    try {
      return JSON.parse(serialized);
    } catch {
      // If parsing fails, return as string
      return serialized;
    }
  }

  /**
   * Build schema for the result dataset
   */
  private buildResultSchema(
    groupByColumns: string[],
    aggregations: Array<{ column: string; function: string; alias?: string }>,
    inputSchema: Record<string, string>
  ): Record<string, string> {
    const resultSchema: Record<string, string> = {};

    // Add group by columns (preserve original types)
    for (const column of groupByColumns) {
      resultSchema[column] = inputSchema[column] || 'string';
    }

    // Add aggregation columns
    for (const agg of aggregations) {
      const columnName = agg.alias || `${agg.function}_${agg.column}`;
      
      // Determine result type based on aggregation function
      switch (agg.function) {
        case 'count':
          resultSchema[columnName] = 'number';
          break;
        case 'sum':
        case 'avg':
          resultSchema[columnName] = 'number';
          break;
        case 'min':
        case 'max':
        case 'first':
        case 'last':
          // Preserve original column type
          resultSchema[columnName] = inputSchema[agg.column] || 'string';
          break;
        default:
          resultSchema[columnName] = 'string';
      }
    }

    return resultSchema;
  }
}