/**
 * Filter operator implementation
 */

import { JSONSchema7 } from 'json-schema';
import { Dataset } from '../types/core.js';
import { FilterParams } from '../types/operators.js';
import { SyncBaseOperator, ExecutionContext } from './base-operator.js';
import { datasetSchema } from '../schemas/dataset.js';
import { ValidationError } from '../types/errors.js';

/**
 * JSON Schema for Filter operator parameters
 */
const filterParamsSchema: JSONSchema7 = {
  type: 'object',
  properties: {
    column: { type: 'string' },
    operator: {
      type: 'string',
      enum: ['eq', 'ne', 'gt', 'lt', 'gte', 'lte', 'contains', 'startsWith', 'endsWith']
    },
    value: {},
    conditions: {
      type: 'array',
      items: { $ref: '#' }
    },
    logic: {
      type: 'string',
      enum: ['and', 'or']
    }
  },
  required: ['column', 'operator', 'value'],
  additionalProperties: false
};

/**
 * Filter operator for filtering dataset rows based on conditions
 */
export class FilterOperator extends SyncBaseOperator<Dataset, Dataset> {
  readonly name = 'filter';
  readonly description = 'Filters a dataset based on column values and conditions';
  readonly inputSchema = datasetSchema;
  readonly outputSchema = datasetSchema;

  /**
   * Override execute to ensure parameters are always validated
   */
  execute(input: Dataset, params?: any): Dataset {
    const context = this.createExecutionContext();
    
    try {
      // Validate input
      this.validateInput(input, context);
      
      // Always validate parameters for Filter operator (required)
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

  protected validateParameters(params: any, context: ExecutionContext): void {
    if (params === undefined || params === null) {
      throw new ValidationError(
        'Filter operator requires parameters',
        'params',
        'FilterParams object',
        params
      );
    }

    // Validate basic structure
    if (!params.column || typeof params.column !== 'string') {
      throw new ValidationError(
        'Filter operator requires a valid column name',
        'params.column',
        'string',
        params.column
      );
    }

    if (!params.operator || !['eq', 'ne', 'gt', 'lt', 'gte', 'lte', 'contains', 'startsWith', 'endsWith'].includes(params.operator)) {
      throw new ValidationError(
        'Filter operator requires a valid operator',
        'params.operator',
        'one of: eq, ne, gt, lt, gte, lte, contains, startsWith, endsWith',
        params.operator
      );
    }

    if (params.value === undefined) {
      throw new ValidationError(
        'Filter operator requires a value',
        'params.value',
        'any value',
        params.value
      );
    }

    // Validate complex conditions if present
    if (params.conditions) {
      if (!Array.isArray(params.conditions)) {
        throw new ValidationError(
          'Filter conditions must be an array',
          'params.conditions',
          'array',
          params.conditions
        );
      }

      if (params.conditions.length > 0 && !params.logic) {
        throw new ValidationError(
          'Filter operator requires logic (and/or) when using conditions',
          'params.logic',
          'and or or',
          params.logic
        );
      }

      // Recursively validate each condition
      params.conditions.forEach((condition: any, index: number) => {
        try {
          this.validateParameters(condition, context);
        } catch (error) {
          throw new ValidationError(
            `Invalid condition at index ${index}: ${error.message}`,
            `params.conditions[${index}]`,
            'valid FilterParams',
            condition
          );
        }
      });
    }
  }

  protected executeInternal(input: Dataset, params: FilterParams, context: ExecutionContext): Dataset {
    // Validate that the column exists in the dataset
    if (!input.columns.includes(params.column)) {
      throw new ValidationError(
        `Column '${params.column}' does not exist in dataset`,
        'params.column',
        `one of: ${input.columns.join(', ')}`,
        params.column
      );
    }

    // Filter the rows
    const filteredRows = input.rows.filter(row => this.evaluateCondition(row, params));

    // Create the result dataset
    const result: Dataset = {
      columns: [...input.columns], // Create a copy of columns
      rows: filteredRows,
      metadata: {
        ...input.metadata,
        totalRows: filteredRows.length
      }
    };

    return result;
  }

  /**
   * Evaluate a single condition against a row
   */
  private evaluateCondition(row: Record<string, any>, condition: FilterParams): boolean {
    const columnValue = row[condition.column];
    const targetValue = condition.value;

    // Handle the main condition
    let mainResult = this.evaluateSingleCondition(columnValue, condition.operator, targetValue);

    // Handle complex conditions with AND/OR logic
    if (condition.conditions && condition.conditions.length > 0) {
      const conditionResults = condition.conditions.map(subCondition => 
        this.evaluateCondition(row, subCondition)
      );

      if (condition.logic === 'and') {
        return mainResult && conditionResults.every(result => result);
      } else if (condition.logic === 'or') {
        return mainResult || conditionResults.some(result => result);
      }
    }

    return mainResult;
  }

  /**
   * Evaluate a single comparison operation
   */
  private evaluateSingleCondition(columnValue: any, operator: string, targetValue: any): boolean {
    switch (operator) {
      case 'eq':
        return columnValue === targetValue;
      
      case 'ne':
        return columnValue !== targetValue;
      
      case 'gt':
        return this.compareValues(columnValue, targetValue) > 0;
      
      case 'lt':
        return this.compareValues(columnValue, targetValue) < 0;
      
      case 'gte':
        return this.compareValues(columnValue, targetValue) >= 0;
      
      case 'lte':
        return this.compareValues(columnValue, targetValue) <= 0;
      
      case 'contains':
        return this.stringContains(columnValue, targetValue);
      
      case 'startsWith':
        return this.stringStartsWith(columnValue, targetValue);
      
      case 'endsWith':
        return this.stringEndsWith(columnValue, targetValue);
      
      default:
        throw new ValidationError(
          `Unknown operator: ${operator}`,
          'operator',
          'valid comparison operator',
          operator
        );
    }
  }

  /**
   * Compare two values for ordering operations (gt, lt, gte, lte)
   */
  private compareValues(a: any, b: any): number {
    // Handle null/undefined cases
    if (a == null && b == null) return 0;
    if (a == null) return -1;
    if (b == null) return 1;

    // Handle numeric comparison
    if (typeof a === 'number' && typeof b === 'number') {
      return a - b;
    }

    // Handle date comparison
    if (a instanceof Date && b instanceof Date) {
      return a.getTime() - b.getTime();
    }

    // Try numeric comparison if both can be converted to numbers
    const aNum = Number(a);
    const bNum = Number(b);
    if (!isNaN(aNum) && !isNaN(bNum)) {
      return aNum - bNum;
    }

    // Handle string comparison
    if (typeof a === 'string' && typeof b === 'string') {
      return a.localeCompare(b);
    }

    // Convert to strings for comparison
    const aStr = String(a);
    const bStr = String(b);
    return aStr.localeCompare(bStr);
  }

  /**
   * Check if column value contains target value (case-insensitive)
   */
  private stringContains(columnValue: any, targetValue: any): boolean {
    if (columnValue == null || targetValue == null) return false;
    
    const columnStr = String(columnValue).toLowerCase();
    const targetStr = String(targetValue).toLowerCase();
    
    return columnStr.includes(targetStr);
  }

  /**
   * Check if column value starts with target value (case-insensitive)
   */
  private stringStartsWith(columnValue: any, targetValue: any): boolean {
    if (columnValue == null || targetValue == null) return false;
    
    const columnStr = String(columnValue).toLowerCase();
    const targetStr = String(targetValue).toLowerCase();
    
    return columnStr.startsWith(targetStr);
  }

  /**
   * Check if column value ends with target value (case-insensitive)
   */
  private stringEndsWith(columnValue: any, targetValue: any): boolean {
    if (columnValue == null || targetValue == null) return false;
    
    const columnStr = String(columnValue).toLowerCase();
    const targetStr = String(targetValue).toLowerCase();
    
    return columnStr.endsWith(targetStr);
  }
}