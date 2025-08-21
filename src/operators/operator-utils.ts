/**
 * Utility functions for operator parameter validation and type conversion
 */

import { JSONSchema7 } from 'json-schema';
import { ValidationError } from '../types/errors.js';
import { Dataset } from '../types/core.js';

/**
 * Parameter validation utilities
 */
export class ParameterValidator {
  /**
   * Validate that a parameter is a non-empty string
   */
  static validateString(value: any, paramName: string, allowEmpty = false): string {
    if (typeof value !== 'string') {
      throw new ValidationError(
        `Parameter '${paramName}' must be a string`,
        paramName,
        'string',
        value
      );
    }

    if (!allowEmpty && value.trim().length === 0) {
      throw new ValidationError(
        `Parameter '${paramName}' cannot be empty`,
        paramName,
        'non-empty string',
        value
      );
    }

    return value;
  }

  /**
   * Validate that a parameter is a number
   */
  static validateNumber(value: any, paramName: string, options?: {
    min?: number;
    max?: number;
    integer?: boolean;
  }): number {
    if (typeof value !== 'number' || isNaN(value)) {
      throw new ValidationError(
        `Parameter '${paramName}' must be a valid number`,
        paramName,
        'number',
        value
      );
    }

    if (options?.integer && !Number.isInteger(value)) {
      throw new ValidationError(
        `Parameter '${paramName}' must be an integer`,
        paramName,
        'integer',
        value
      );
    }

    if (options?.min !== undefined && value < options.min) {
      throw new ValidationError(
        `Parameter '${paramName}' must be >= ${options.min}`,
        paramName,
        `number >= ${options.min}`,
        value
      );
    }

    if (options?.max !== undefined && value > options.max) {
      throw new ValidationError(
        `Parameter '${paramName}' must be <= ${options.max}`,
        paramName,
        `number <= ${options.max}`,
        value
      );
    }

    return value;
  }

  /**
   * Validate that a parameter is a boolean
   */
  static validateBoolean(value: any, paramName: string): boolean {
    if (typeof value !== 'boolean') {
      throw new ValidationError(
        `Parameter '${paramName}' must be a boolean`,
        paramName,
        'boolean',
        value
      );
    }

    return value;
  }

  /**
   * Validate that a parameter is an array
   */
  static validateArray<T>(
    value: any, 
    paramName: string, 
    itemValidator?: (item: any, index: number) => T
  ): T[] {
    if (!Array.isArray(value)) {
      throw new ValidationError(
        `Parameter '${paramName}' must be an array`,
        paramName,
        'array',
        value
      );
    }

    if (itemValidator) {
      return value.map((item, index) => {
        try {
          return itemValidator(item, index);
        } catch (error) {
          throw new ValidationError(
            `Parameter '${paramName}[${index}]' validation failed: ${error.message}`,
            `${paramName}[${index}]`,
            'valid item',
            item
          );
        }
      });
    }

    return value;
  }

  /**
   * Validate that a parameter is an object
   */
  static validateObject(value: any, paramName: string): Record<string, any> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new ValidationError(
        `Parameter '${paramName}' must be an object`,
        paramName,
        'object',
        value
      );
    }

    return value;
  }

  /**
   * Validate that a parameter is one of the allowed values
   */
  static validateEnum<T>(value: any, paramName: string, allowedValues: T[]): T {
    if (!allowedValues.includes(value)) {
      throw new ValidationError(
        `Parameter '${paramName}' must be one of: ${allowedValues.join(', ')}`,
        paramName,
        `one of [${allowedValues.join(', ')}]`,
        value
      );
    }

    return value;
  }

  /**
   * Validate that a parameter is a valid column name in the dataset
   */
  static validateColumnName(value: any, paramName: string, dataset: Dataset): string {
    const columnName = this.validateString(value, paramName);
    
    if (!dataset.columns.includes(columnName)) {
      throw new ValidationError(
        `Parameter '${paramName}' references non-existent column '${columnName}'. Available columns: ${dataset.columns.join(', ')}`,
        paramName,
        'existing column name',
        value
      );
    }

    return columnName;
  }

  /**
   * Validate multiple column names
   */
  static validateColumnNames(value: any, paramName: string, dataset: Dataset): string[] {
    const columnNames = this.validateArray(value, paramName, (item, index) => 
      this.validateString(item, `${paramName}[${index}]`)
    );

    for (const columnName of columnNames) {
      if (!dataset.columns.includes(columnName)) {
        throw new ValidationError(
          `Parameter '${paramName}' contains non-existent column '${columnName}'. Available columns: ${dataset.columns.join(', ')}`,
          paramName,
          'existing column names',
          value
        );
      }
    }

    return columnNames;
  }

  /**
   * Validate optional parameter with default value
   */
  static validateOptional<T>(
    value: any, 
    paramName: string, 
    validator: (val: any, name: string) => T, 
    defaultValue: T
  ): T {
    if (value === undefined || value === null) {
      return defaultValue;
    }

    return validator(value, paramName);
  }
}

/**
 * Type conversion utilities
 */
export class TypeConverter {
  /**
   * Convert value to string
   */
  static toString(value: any): string {
    if (value === null || value === undefined) {
      return '';
    }

    if (typeof value === 'string') {
      return value;
    }

    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }

    if (typeof value === 'object') {
      return JSON.stringify(value);
    }

    return String(value);
  }

  /**
   * Convert value to number
   */
  static toNumber(value: any): number {
    if (typeof value === 'number') {
      return value;
    }

    if (typeof value === 'string') {
      const num = Number(value);
      if (isNaN(num)) {
        throw new Error(`Cannot convert '${value}' to number`);
      }
      return num;
    }

    if (typeof value === 'boolean') {
      return value ? 1 : 0;
    }

    throw new Error(`Cannot convert ${typeof value} to number`);
  }

  /**
   * Convert value to boolean
   */
  static toBoolean(value: any): boolean {
    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'string') {
      const lower = value.toLowerCase().trim();
      if (lower === 'true' || lower === '1' || lower === 'yes') {
        return true;
      }
      if (lower === 'false' || lower === '0' || lower === 'no' || lower === '') {
        return false;
      }
      throw new Error(`Cannot convert '${value}' to boolean`);
    }

    if (typeof value === 'number') {
      return value !== 0;
    }

    return Boolean(value);
  }

  /**
   * Convert value to Date
   */
  static toDate(value: any): Date {
    if (value instanceof Date) {
      return value;
    }

    if (typeof value === 'string' || typeof value === 'number') {
      const date = new Date(value);
      if (isNaN(date.getTime())) {
        throw new Error(`Cannot convert '${value}' to Date`);
      }
      return date;
    }

    throw new Error(`Cannot convert ${typeof value} to Date`);
  }

  /**
   * Safely convert value to the target type
   */
  static convertTo(value: any, targetType: 'string' | 'number' | 'boolean' | 'date'): any {
    try {
      switch (targetType) {
        case 'string':
          return this.toString(value);
        case 'number':
          return this.toNumber(value);
        case 'boolean':
          return this.toBoolean(value);
        case 'date':
          return this.toDate(value);
        default:
          return value;
      }
    } catch (error) {
      throw new ValidationError(
        `Type conversion failed: ${error.message}`,
        'value',
        targetType,
        value
      );
    }
  }
}

/**
 * Data manipulation utilities
 */
export class DataUtils {
  /**
   * Deep clone an object
   */
  static deepClone<T>(obj: T): T {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }

    if (obj instanceof Date) {
      return new Date(obj.getTime()) as any;
    }

    if (Array.isArray(obj)) {
      return obj.map(item => this.deepClone(item)) as any;
    }

    const cloned = {} as T;
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        cloned[key] = this.deepClone(obj[key]);
      }
    }

    return cloned;
  }

  /**
   * Create a new dataset with cloned data
   */
  static cloneDataset(dataset: Dataset): Dataset {
    return {
      columns: [...dataset.columns],
      rows: dataset.rows.map(row => ({ ...row })),
      metadata: dataset.metadata ? { ...dataset.metadata } : undefined
    };
  }

  /**
   * Get unique values from an array
   */
  static getUniqueValues<T>(array: T[]): T[] {
    return Array.from(new Set(array));
  }

  /**
   * Group array items by a key function
   */
  static groupBy<T, K extends string | number>(
    array: T[], 
    keyFn: (item: T) => K
  ): Record<K, T[]> {
    const groups = {} as Record<K, T[]>;
    
    for (const item of array) {
      const key = keyFn(item);
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(item);
    }

    return groups;
  }

  /**
   * Sort array by multiple criteria
   */
  static sortBy<T>(
    array: T[], 
    criteria: Array<{
      key: (item: T) => any;
      direction: 'asc' | 'desc';
    }>
  ): T[] {
    return [...array].sort((a, b) => {
      for (const criterion of criteria) {
        const aVal = criterion.key(a);
        const bVal = criterion.key(b);
        
        let comparison = 0;
        if (aVal < bVal) comparison = -1;
        else if (aVal > bVal) comparison = 1;
        
        if (comparison !== 0) {
          return criterion.direction === 'asc' ? comparison : -comparison;
        }
      }
      return 0;
    });
  }

  /**
   * Check if two values are equal (deep comparison for objects)
   */
  static isEqual(a: any, b: any): boolean {
    if (a === b) return true;
    
    if (a === null || b === null || a === undefined || b === undefined) {
      return a === b;
    }
    
    if (typeof a !== typeof b) return false;
    
    if (typeof a === 'object') {
      if (Array.isArray(a) !== Array.isArray(b)) return false;
      
      if (Array.isArray(a)) {
        if (a.length !== b.length) return false;
        return a.every((item, index) => this.isEqual(item, b[index]));
      }
      
      const keysA = Object.keys(a);
      const keysB = Object.keys(b);
      
      if (keysA.length !== keysB.length) return false;
      
      return keysA.every(key => this.isEqual(a[key], b[key]));
    }
    
    return false;
  }
}

/**
 * Schema generation utilities
 */
export class SchemaUtils {
  /**
   * Create a basic dataset schema
   */
  static createDatasetSchema(): JSONSchema7 {
    return {
      type: 'object',
      properties: {
        columns: {
          type: 'array',
          items: { type: 'string' }
        },
        rows: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: true
          }
        },
        metadata: {
          type: 'object',
          properties: {
            totalRows: { type: 'number' },
            schema: {
              type: 'object',
              additionalProperties: { type: 'string' }
            }
          }
        }
      },
      required: ['columns', 'rows']
    };
  }

  /**
   * Create a schema for array input
   */
  static createArraySchema(itemSchema?: JSONSchema7): JSONSchema7 {
    return {
      type: 'array',
      items: itemSchema || {}
    };
  }

  /**
   * Create a schema for object input
   */
  static createObjectSchema(properties?: Record<string, JSONSchema7>): JSONSchema7 {
    return {
      type: 'object',
      properties: properties || {},
      additionalProperties: true
    };
  }

  /**
   * Create a union schema (anyOf)
   */
  static createUnionSchema(schemas: JSONSchema7[]): JSONSchema7 {
    return {
      anyOf: schemas
    };
  }
}