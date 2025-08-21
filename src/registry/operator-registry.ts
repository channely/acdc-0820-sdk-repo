/**
 * Operator Registry for managing and validating data processing operators
 */

import { JSONSchema7 } from 'json-schema';
import { Operator } from '../types/core.js';
import { ValidationError, SystemError } from '../types/errors.js';
import { DataValidator } from '../validation/validator.js';

/**
 * Operator metadata for registry management
 */
export interface OperatorMetadata {
  name: string;
  description: string;
  version: string;
  author?: string;
  tags?: string[];
  category?: string;
  registeredAt: Date;
  lastUsed?: Date;
  usageCount: number;
}

/**
 * Registered operator wrapper
 */
export interface RegisteredOperator<TInput = any, TOutput = any> {
  operator: Operator<TInput, TOutput>;
  metadata: OperatorMetadata;
}

/**
 * Operator registry for managing data processing operators
 */
export class OperatorRegistry {
  private operators: Map<string, RegisteredOperator>;
  private validator: DataValidator;

  constructor(validator?: DataValidator) {
    this.operators = new Map();
    this.validator = validator || new DataValidator();
  }

  /**
   * Register a new operator
   */
  register<TInput, TOutput>(
    name: string,
    operator: Operator<TInput, TOutput>,
    metadata?: Partial<OperatorMetadata>
  ): void {
    // Validate operator name
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      throw new ValidationError(
        'Operator name must be a non-empty string',
        'name',
        'string',
        name
      );
    }

    // Check if operator already exists
    if (this.operators.has(name)) {
      throw new ValidationError(
        `Operator '${name}' is already registered`,
        'name',
        'unique name',
        name
      );
    }

    // Validate operator interface
    this.validateOperatorInterface(operator);

    // Create metadata
    const operatorMetadata: OperatorMetadata = {
      name,
      description: operator.description,
      version: metadata?.version || '1.0.0',
      author: metadata?.author,
      tags: metadata?.tags || [],
      category: metadata?.category || 'general',
      registeredAt: new Date(),
      usageCount: 0,
      ...metadata
    };

    // Register the operator
    this.operators.set(name, {
      operator,
      metadata: operatorMetadata
    });
  }

  /**
   * Get a registered operator
   */
  get<TInput = any, TOutput = any>(name: string): Operator<TInput, TOutput> {
    const registered = this.operators.get(name);
    
    if (!registered) {
      throw new ValidationError(
        `Operator '${name}' not found`,
        'name',
        'registered operator name',
        name
      );
    }

    // Update usage statistics
    registered.metadata.lastUsed = new Date();
    registered.metadata.usageCount++;

    return registered.operator as Operator<TInput, TOutput>;
  }

  /**
   * Get operator metadata
   */
  getMetadata(name: string): OperatorMetadata {
    const registered = this.operators.get(name);
    
    if (!registered) {
      throw new ValidationError(
        `Operator '${name}' not found`,
        'name',
        'registered operator name',
        name
      );
    }

    return { ...registered.metadata };
  }

  /**
   * List all registered operator names
   */
  list(): string[] {
    return Array.from(this.operators.keys());
  }

  /**
   * List all registered operators with metadata
   */
  listWithMetadata(): OperatorMetadata[] {
    return Array.from(this.operators.values()).map(registered => ({
      ...registered.metadata
    }));
  }

  /**
   * Check if an operator is registered
   */
  has(name: string): boolean {
    return this.operators.has(name);
  }

  /**
   * Unregister an operator
   */
  unregister(name: string): boolean {
    return this.operators.delete(name);
  }

  /**
   * Clear all registered operators
   */
  clear(): void {
    this.operators.clear();
  }

  /**
   * Get operators by category
   */
  getByCategory(category: string): OperatorMetadata[] {
    return Array.from(this.operators.values())
      .filter(registered => registered.metadata.category === category)
      .map(registered => ({ ...registered.metadata }));
  }

  /**
   * Get operators by tag
   */
  getByTag(tag: string): OperatorMetadata[] {
    return Array.from(this.operators.values())
      .filter(registered => registered.metadata.tags?.includes(tag))
      .map(registered => ({ ...registered.metadata }));
  }

  /**
   * Validate input data against operator's input schema
   */
  validateInput(operatorName: string, input: any): boolean {
    const operator = this.get(operatorName);
    
    try {
      this.validator.validateOrThrow(input, operator.inputSchema, `${operatorName} input`);
      return true;
    } catch (error) {
      if (error instanceof ValidationError) {
        return false;
      }
      throw error;
    }
  }

  /**
   * Validate output data against operator's output schema
   */
  validateOutput(operatorName: string, output: any): boolean {
    const operator = this.get(operatorName);
    
    try {
      this.validator.validateOrThrow(output, operator.outputSchema, `${operatorName} output`);
      return true;
    } catch (error) {
      if (error instanceof ValidationError) {
        return false;
      }
      throw error;
    }
  }

  /**
   * Validate operator interface compliance
   */
  private validateOperatorInterface(operator: any): void {
    if (!operator || typeof operator !== 'object') {
      throw new ValidationError(
        'Operator must be an object',
        'operator',
        'object',
        operator
      );
    }

    // Check required properties
    const requiredProps = ['name', 'description', 'inputSchema', 'outputSchema', 'execute'];
    
    for (const prop of requiredProps) {
      if (!(prop in operator)) {
        throw new ValidationError(
          `Operator missing required property: ${prop}`,
          prop,
          'required property',
          undefined
        );
      }
    }

    // Validate property types
    if (typeof operator.name !== 'string' || operator.name.trim().length === 0) {
      throw new ValidationError(
        'Operator name must be a non-empty string',
        'name',
        'string',
        operator.name
      );
    }

    if (typeof operator.description !== 'string') {
      throw new ValidationError(
        'Operator description must be a string',
        'description',
        'string',
        operator.description
      );
    }

    if (typeof operator.execute !== 'function') {
      throw new ValidationError(
        'Operator execute must be a function',
        'execute',
        'function',
        operator.execute
      );
    }

    // Validate schemas
    this.validateSchema(operator.inputSchema, 'inputSchema');
    this.validateSchema(operator.outputSchema, 'outputSchema');
  }

  /**
   * Validate JSON schema
   */
  private validateSchema(schema: any, schemaName: string): void {
    if (!schema || typeof schema !== 'object') {
      throw new ValidationError(
        `${schemaName} must be a valid JSON schema object`,
        schemaName,
        'JSON schema object',
        schema
      );
    }

    // Basic JSON Schema validation
    try {
      // Try to compile the schema to validate it
      this.validator['ajv'].compile(schema);
    } catch (error) {
      throw new ValidationError(
        `Invalid JSON schema for ${schemaName}: ${error.message}`,
        schemaName,
        'valid JSON schema',
        schema
      );
    }
  }

  /**
   * Get registry statistics
   */
  getStatistics(): {
    totalOperators: number;
    categories: Record<string, number>;
    mostUsed: { name: string; count: number }[];
    recentlyUsed: { name: string; lastUsed: Date }[];
  } {
    const operators = Array.from(this.operators.values());
    
    // Count by category
    const categories: Record<string, number> = {};
    operators.forEach(registered => {
      const category = registered.metadata.category || 'general';
      categories[category] = (categories[category] || 0) + 1;
    });

    // Most used operators
    const mostUsed = operators
      .map(registered => ({
        name: registered.metadata.name,
        count: registered.metadata.usageCount
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Recently used operators
    const recentlyUsed = operators
      .filter(registered => registered.metadata.lastUsed)
      .map(registered => ({
        name: registered.metadata.name,
        lastUsed: registered.metadata.lastUsed!
      }))
      .sort((a, b) => b.lastUsed.getTime() - a.lastUsed.getTime())
      .slice(0, 10);

    return {
      totalOperators: operators.length,
      categories,
      mostUsed,
      recentlyUsed
    };
  }
}

/**
 * Global operator registry instance
 */
export const operatorRegistry = new OperatorRegistry();