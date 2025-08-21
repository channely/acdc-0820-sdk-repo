/**
 * Data validation utilities for the JSON Data Processor SDK
 */

import Ajv, { ValidateFunction } from 'ajv';
import { JSONSchema7 } from 'json-schema';
import { Dataset } from '../types/core.js';
import { ValidationError } from '../types/errors.js';
import { datasetSchema } from '../schemas/dataset.js';

/**
 * Validation result interface
 */
export interface ValidationResult {
  valid: boolean;
  errors?: string[];
  data?: any;
}

/**
 * DataValidator class for input/output data validation
 */
export class DataValidator {
  private ajv: Ajv;
  private compiledSchemas: Map<string, ValidateFunction>;

  constructor() {
    this.ajv = new Ajv({ 
      allErrors: true,
      verbose: true,
      strict: false 
    });
    this.compiledSchemas = new Map();
    
    // Pre-compile common schemas
    this.compileSchema('dataset', datasetSchema);
  }

  /**
   * Compile and cache a JSON schema
   */
  private compileSchema(name: string, schema: JSONSchema7): ValidateFunction {
    const validate = this.ajv.compile(schema as any);
    this.compiledSchemas.set(name, validate);
    return validate;
  }

  /**
   * Validate data against a JSON schema
   */
  validate(data: any, schema: JSONSchema7 | string): ValidationResult {
    let validateFn: ValidateFunction;

    if (typeof schema === 'string') {
      // Use pre-compiled schema
      const cachedValidateFn = this.compiledSchemas.get(schema);
      if (!cachedValidateFn) {
        throw new ValidationError(
          `Schema '${schema}' not found`,
          'schema',
          'compiled schema',
          schema
        );
      }
      validateFn = cachedValidateFn;
    } else {
      // Compile schema on-the-fly
      validateFn = this.ajv.compile(schema as any);
    }

    const valid = validateFn(data);
    
    if (valid) {
      return { valid: true, data };
    }

    const errors = validateFn.errors?.map(error => {
      const path = error.instancePath || 'root';
      return `${path}: ${error.message}`;
    }) || ['Unknown validation error'];

    return { valid: false, errors };
  }

  /**
   * Validate Dataset specifically
   */
  validateDataset(data: any): ValidationResult {
    return this.validate(data, 'dataset');
  }

  /**
   * Validate and throw error if invalid
   */
  validateOrThrow(data: any, schema: JSONSchema7 | string, context?: string): any {
    const result = this.validate(data, schema);
    
    if (!result.valid) {
      const contextMsg = context ? ` in ${context}` : '';
      const errorMsg = `Validation failed${contextMsg}: ${result.errors?.join(', ')}`;
      
      throw new ValidationError(
        errorMsg,
        'data',
        'valid data',
        data
      );
    }
    
    return result.data;
  }

  /**
   * Validate Dataset and throw error if invalid
   */
  validateDatasetOrThrow(data: any, context?: string): Dataset {
    return this.validateOrThrow(data, 'dataset', context) as Dataset;
  }

  /**
   * Add a custom schema to the validator
   */
  addSchema(name: string, schema: JSONSchema7): void {
    this.compileSchema(name, schema);
  }

  /**
   * Check if a schema exists
   */
  hasSchema(name: string): boolean {
    return this.compiledSchemas.has(name);
  }
}

/**
 * Global validator instance
 */
export const validator = new DataValidator();