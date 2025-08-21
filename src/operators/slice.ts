/**
 * Slice operator implementation
 */

import { Dataset } from '../types/core.js';
import { SliceParams } from '../types/operators.js';
import { SyncBaseOperator, ExecutionContext } from './base-operator.js';
import { datasetSchema } from '../schemas/dataset.js';
import { ValidationError } from '../types/errors.js';

/**
 * Slice operator for extracting subsets of data based on indices or slice parameters
 */
export class SliceOperator extends SyncBaseOperator<[Dataset, number[]], Dataset> {
  readonly name = 'slice';
  readonly description = 'Slices a dataset based on indices or slice parameters (start, end, step)';
  readonly inputSchema = {
    type: 'array',
    items: [
      datasetSchema,
      { type: 'array', items: { type: 'number' } }
    ]
  };
  readonly outputSchema = datasetSchema;

  /**
   * Override execute to handle dual input validation
   */
  override execute(input: [Dataset, number[]], params?: any): Dataset {
    const context = this.createExecutionContext();
    
    try {
      // Validate input
      this.validateInput(input, context);
      
      // Validate parameters (optional for Slice operator)
      if (params !== undefined && params !== null) {
        this.validateParameters(params, context);
      }
      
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

  protected override validateInput(input: any, _context: ExecutionContext): void {
    if (!Array.isArray(input)) {
      throw new ValidationError(
        'Slice operator requires an array input with [Dataset, number[]]',
        'input',
        'array with two elements',
        input
      );
    }

    if (input.length !== 2) {
      throw new ValidationError(
        'Slice operator requires exactly two inputs: [Dataset, number[]]',
        'input',
        'array with two elements',
        input
      );
    }

    const [dataset, indices] = input;

    // Validate dataset
    if (!dataset || typeof dataset !== 'object') {
      throw new ValidationError(
        'First input must be a valid Dataset',
        'input[0]',
        'Dataset object',
        dataset
      );
    }

    if (!Array.isArray(dataset.columns)) {
      throw new ValidationError(
        'Dataset must have a columns array',
        'input[0].columns',
        'array of strings',
        dataset.columns
      );
    }

    if (!Array.isArray(dataset.rows)) {
      throw new ValidationError(
        'Dataset must have a rows array',
        'input[0].rows',
        'array of objects',
        dataset.rows
      );
    }

    // Validate indices array
    if (!Array.isArray(indices)) {
      throw new ValidationError(
        'Second input must be an array of numbers (indices)',
        'input[1]',
        'array of numbers',
        indices
      );
    }

    // Validate that all indices are numbers
    indices.forEach((index, i) => {
      if (typeof index !== 'number' || !Number.isInteger(index)) {
        throw new ValidationError(
          `Index at position ${i} must be an integer`,
          `input[1][${i}]`,
          'integer',
          index
        );
      }
    });
  }

  protected override validateParameters(params: any, _context: ExecutionContext): void {
    if (typeof params !== 'object') {
      throw new ValidationError(
        'Slice parameters must be an object',
        'params',
        'SliceParams object',
        params
      );
    }

    // Validate start parameter
    if (params.start !== undefined) {
      if (typeof params.start !== 'number' || !Number.isInteger(params.start)) {
        throw new ValidationError(
          'Slice start parameter must be an integer',
          'params.start',
          'integer',
          params.start
        );
      }
    }

    // Validate end parameter
    if (params.end !== undefined) {
      if (typeof params.end !== 'number' || !Number.isInteger(params.end)) {
        throw new ValidationError(
          'Slice end parameter must be an integer',
          'params.end',
          'integer',
          params.end
        );
      }
    }

    // Validate step parameter
    if (params.step !== undefined) {
      if (typeof params.step !== 'number' || !Number.isInteger(params.step) || params.step === 0) {
        throw new ValidationError(
          'Slice step parameter must be a non-zero integer',
          'params.step',
          'non-zero integer',
          params.step
        );
      }
    }

    // Validate logical constraints
    if (params.start !== undefined && params.end !== undefined && params.start > params.end && (!params.step || params.step > 0)) {
      throw new ValidationError(
        'Slice start cannot be greater than end when step is positive',
        'params',
        'start <= end when step > 0',
        { start: params.start, end: params.end, step: params.step }
      );
    }
  }

  protected executeInternal(input: [Dataset, number[]], params: SliceParams | undefined, _context: ExecutionContext): Dataset {
    const [dataset, indices] = input;

    let resultRows: Record<string, any>[];

    if (params && (params.start !== undefined || params.end !== undefined || params.step !== undefined)) {
      // Use slice parameters (start, end, step)
      resultRows = this.sliceByParameters(dataset.rows, params);
    } else {
      // Use explicit indices
      resultRows = this.sliceByIndices(dataset.rows, indices);
    }

    // Create the result dataset
    const result: Dataset = {
      columns: [...dataset.columns], // Create a copy of columns
      rows: resultRows,
      metadata: {
        totalRows: resultRows.length,
        schema: dataset.metadata?.schema || {}
      }
    };

    return result;
  }

  /**
   * Slice dataset rows using explicit indices
   */
  private sliceByIndices(rows: Record<string, any>[], indices: number[]): Record<string, any>[] {
    const result: Record<string, any>[] = [];
    const totalRows = rows.length;

    for (const index of indices) {
      // Handle negative indices (count from end)
      const normalizedIndex = index < 0 ? totalRows + index : index;

      // Check if index is within bounds
      if (normalizedIndex >= 0 && normalizedIndex < totalRows) {
        result.push(rows[normalizedIndex]);
      }
      // Silently skip out-of-bounds indices (consistent with array behavior)
    }

    return result;
  }

  /**
   * Slice dataset rows using start, end, and step parameters
   */
  private sliceByParameters(rows: Record<string, any>[], params: SliceParams): Record<string, any>[] {
    const totalRows = rows.length;
    
    // Default values
    const step = params.step || 1;
    let start = params.start;
    let end = params.end;

    // Handle default start value
    if (start === undefined) {
      start = step > 0 ? 0 : totalRows - 1;
    }

    // Handle default end value
    if (end === undefined) {
      end = step > 0 ? totalRows : -1;
    }

    // Normalize negative indices
    if (start < 0) {
      start = totalRows + start;
    }
    if (end < 0) {
      end = totalRows + end;
    }

    const result: Record<string, any>[] = [];

    if (step > 0) {
      // Forward iteration
      // Clamp start and end to valid range for forward iteration
      start = Math.max(0, Math.min(start, totalRows));
      end = Math.max(0, Math.min(end, totalRows));
      
      for (let i = start; i < end; i += step) {
        if (i >= 0 && i < totalRows) {
          result.push(rows[i]);
        }
      }
    } else {
      // Backward iteration
      // Clamp start and end to valid range for backward iteration
      start = Math.max(-1, Math.min(start, totalRows - 1));
      end = Math.max(-1, Math.min(end, totalRows - 1));
      
      for (let i = start; i > end; i += step) {
        if (i >= 0 && i < totalRows) {
          result.push(rows[i]);
        }
      }
    }

    return result;
  }
}