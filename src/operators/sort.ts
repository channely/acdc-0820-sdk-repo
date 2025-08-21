/**
 * Sort operator implementation
 */

// JSONSchema7 import removed as it's not used
import { Dataset } from '../types/core.js';
import { SortParams } from '../types/operators.js';
import { SyncBaseOperator, ExecutionContext } from './base-operator.js';
import { datasetSchema } from '../schemas/dataset.js';
import { ValidationError } from '../types/errors.js';

/**
 * Sort operator for sorting dataset rows based on column values
 */
export class SortOperator extends SyncBaseOperator<Dataset, Dataset> {
  readonly name = 'sort';
  readonly description = 'Sorts a dataset based on column values with support for single and multi-column sorting';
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
      
      // Always validate parameters for Sort operator (required)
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
        'Sort operator requires parameters',
        'params',
        'SortParams object',
        params
      );
    }

    if (!params.by) {
      throw new ValidationError(
        'Sort operator requires a "by" parameter',
        'params.by',
        'string or array of sort specifications',
        params.by
      );
    }

    // Validate single column sort (string)
    if (typeof params.by === 'string') {
      if (params.by.trim() === '') {
        throw new ValidationError(
          'Sort column name cannot be empty',
          'params.by',
          'non-empty string',
          params.by
        );
      }
      return;
    }

    // Validate multi-column sort (array)
    if (Array.isArray(params.by)) {
      if (params.by.length === 0) {
        throw new ValidationError(
          'Sort by array cannot be empty',
          'params.by',
          'non-empty array',
          params.by
        );
      }

      params.by.forEach((sortSpec: any, index: number) => {
        if (!sortSpec || typeof sortSpec !== 'object') {
          throw new ValidationError(
            `Sort specification at index ${index} must be an object`,
            `params.by[${index}]`,
            'object with column and direction properties',
            sortSpec
          );
        }

        if (!sortSpec.column || typeof sortSpec.column !== 'string') {
          throw new ValidationError(
            `Sort specification at index ${index} requires a valid column name`,
            `params.by[${index}].column`,
            'string',
            sortSpec.column
          );
        }

        if (sortSpec.column.trim() === '') {
          throw new ValidationError(
            `Sort column name at index ${index} cannot be empty`,
            `params.by[${index}].column`,
            'non-empty string',
            sortSpec.column
          );
        }

        if (!sortSpec.direction || !['asc', 'desc'].includes(sortSpec.direction)) {
          throw new ValidationError(
            `Sort specification at index ${index} requires a valid direction`,
            `params.by[${index}].direction`,
            'asc or desc',
            sortSpec.direction
          );
        }
      });
      return;
    }

    throw new ValidationError(
      'Sort "by" parameter must be a string or array',
      'params.by',
      'string or array',
      params.by
    );
  }

  protected executeInternal(input: Dataset, params: SortParams, _context: ExecutionContext): Dataset {
    // Normalize sort parameters to array format
    const sortSpecs = this.normalizeSortParams(params.by);

    // Validate that all columns exist in the dataset
    for (const spec of sortSpecs) {
      if (!input.columns.includes(spec.column)) {
        throw new ValidationError(
          `Column '${spec.column}' does not exist in dataset`,
          'params.by',
          `one of: ${input.columns.join(', ')}`,
          spec.column
        );
      }
    }

    // Sort the rows
    const sortedRows = [...input.rows].sort((a, b) => {
      return this.compareRows(a, b, sortSpecs);
    });

    // Create the result dataset
    const result: Dataset = {
      columns: [...input.columns], // Create a copy of columns
      rows: sortedRows,
      metadata: {
        totalRows: sortedRows.length,
        schema: input.metadata?.schema || {}
      }
    };

    return result;
  }

  /**
   * Normalize sort parameters to consistent array format
   */
  private normalizeSortParams(by: string | Array<{ column: string; direction: 'asc' | 'desc' }>): Array<{ column: string; direction: 'asc' | 'desc' }> {
    if (typeof by === 'string') {
      return [{ column: by, direction: 'asc' }];
    }
    return by;
  }

  /**
   * Compare two rows based on sort specifications
   */
  private compareRows(
    a: Record<string, any>, 
    b: Record<string, any>, 
    sortSpecs: Array<{ column: string; direction: 'asc' | 'desc' }>
  ): number {
    for (const spec of sortSpecs) {
      const aValue = a[spec.column];
      const bValue = b[spec.column];
      
      const comparison = this.compareValues(aValue, bValue);
      
      if (comparison !== 0) {
        return spec.direction === 'asc' ? comparison : -comparison;
      }
    }
    
    return 0; // All values are equal
  }

  /**
   * Compare two values for sorting
   */
  private compareValues(a: any, b: any): number {
    // Handle null/undefined cases - nulls sort to the end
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

    // Handle boolean comparison
    if (typeof a === 'boolean' && typeof b === 'boolean') {
      return a === b ? 0 : (a ? 1 : -1);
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
}