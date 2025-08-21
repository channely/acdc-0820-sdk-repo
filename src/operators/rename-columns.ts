/**
 * RenameColumns operator implementation
 */

import { JSONSchema7 } from 'json-schema';
import { Dataset } from '../types/core.js';
import { RenameParams } from '../types/operators.js';
import { SyncBaseOperator, ExecutionContext } from './base-operator.js';
import { datasetSchema } from '../schemas/dataset.js';
import { ValidationError } from '../types/errors.js';

/**
 * JSON Schema for RenameColumns operator parameters
 */
const renameParamsSchema: JSONSchema7 = {
  type: 'object',
  properties: {
    mapping: {
      type: 'object',
      additionalProperties: { type: 'string' },
      minProperties: 1
    }
  },
  required: ['mapping'],
  additionalProperties: false
};

/**
 * RenameColumns operator for renaming multiple columns in a dataset
 */
export class RenameColumnsOperator extends SyncBaseOperator<Dataset, Dataset> {
  readonly name = 'renameColumns';
  readonly description = 'Renames multiple columns in a dataset based on a mapping';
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
      
      // Always validate parameters for RenameColumns operator (required)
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
        'RenameColumns operator requires parameters',
        'params',
        'RenameParams object',
        params
      );
    }

    if (!params.mapping || typeof params.mapping !== 'object' || Array.isArray(params.mapping)) {
      throw new ValidationError(
        'RenameColumns operator requires a mapping object',
        'params.mapping',
        'object with string keys and values',
        params.mapping
      );
    }

    const mappingKeys = Object.keys(params.mapping);
    if (mappingKeys.length === 0) {
      throw new ValidationError(
        'RenameColumns operator requires at least one column mapping',
        'params.mapping',
        'non-empty object',
        params.mapping
      );
    }

    // Validate that all mapping values are strings
    for (const [oldName, newName] of Object.entries(params.mapping)) {
      if (typeof newName !== 'string' || newName.trim() === '') {
        throw new ValidationError(
          `Invalid new column name for '${oldName}': must be a non-empty string`,
          `params.mapping.${oldName}`,
          'non-empty string',
          newName
        );
      }
    }

    // Check for duplicate new column names
    const newNames = Object.values(params.mapping);
    const uniqueNewNames = new Set(newNames);
    if (newNames.length !== uniqueNewNames.size) {
      const duplicates = newNames.filter((name, index) => newNames.indexOf(name) !== index);
      throw new ValidationError(
        `Duplicate new column names found: ${duplicates.join(', ')}`,
        'params.mapping',
        'unique new column names',
        params.mapping
      );
    }
  }

  protected executeInternal(input: Dataset, params: RenameParams, context: ExecutionContext): Dataset {
    // Validate that all columns to rename exist in the dataset
    const missingColumns = Object.keys(params.mapping).filter(
      oldName => !input.columns.includes(oldName)
    );

    if (missingColumns.length > 0) {
      throw new ValidationError(
        `Columns to rename do not exist in dataset: ${missingColumns.join(', ')}`,
        'params.mapping',
        `columns that exist in dataset: ${input.columns.join(', ')}`,
        missingColumns
      );
    }

    // Check for conflicts with existing column names (new names that would conflict with non-renamed columns)
    const columnsNotBeingRenamed = input.columns.filter(col => !params.mapping[col]);
    const newNames = Object.values(params.mapping);
    const conflicts = newNames.filter(newName => columnsNotBeingRenamed.includes(newName));
    
    if (conflicts.length > 0) {
      throw new ValidationError(
        `New column names conflict with existing columns: ${conflicts.join(', ')}`,
        'params.mapping',
        'new column names that do not conflict with existing columns',
        conflicts
      );
    }

    // Create new column names array
    const newColumns = input.columns.map(oldName => 
      params.mapping[oldName] || oldName
    );

    // Create new rows with renamed column keys
    const newRows = input.rows.map(row => {
      const newRow: Record<string, any> = {};
      
      for (const [key, value] of Object.entries(row)) {
        const newKey = params.mapping[key] || key;
        newRow[newKey] = value;
      }
      
      return newRow;
    });

    // Update metadata schema if it exists
    let newMetadata = input.metadata;
    if (input.metadata?.schema) {
      const newSchema: Record<string, string> = {};
      
      for (const [oldName, type] of Object.entries(input.metadata.schema)) {
        const newName = params.mapping[oldName] || oldName;
        newSchema[newName] = type;
      }
      
      newMetadata = {
        ...input.metadata,
        schema: newSchema
      };
    }

    // Create the result dataset
    const result: Dataset = {
      columns: newColumns,
      rows: newRows,
      metadata: newMetadata
    };

    return result;
  }
}