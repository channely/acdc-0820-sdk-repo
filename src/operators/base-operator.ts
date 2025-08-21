/**
 * Base operator class and execution context management
 */

import { JSONSchema7 } from 'json-schema';
import { Operator } from '../types/core.js';
import { ValidationError, ExecutionError } from '../types/errors.js';
import { DataValidator } from '../validation/validator.js';

/**
 * Execution context for operator execution
 */
export interface ExecutionContext {
  nodeId?: string;
  workflowId?: string;
  timestamp: Date;
  metadata: Record<string, any>;
  performance: {
    startTime: number;
    endTime?: number;
    duration?: number;
    memoryUsage?: NodeJS.MemoryUsage;
  };
}

/**
 * Operator execution result with context
 */
export interface OperatorResult<TOutput> {
  data: TOutput;
  context: ExecutionContext;
  success: boolean;
  error?: Error;
}

/**
 * Base operator class providing common functionality
 */
export abstract class BaseOperator<TInput, TOutput> implements Operator<TInput, TOutput> {
  abstract readonly name: string;
  abstract readonly description: string;
  abstract readonly inputSchema: JSONSchema7;
  abstract readonly outputSchema: JSONSchema7;

  protected validator: DataValidator;

  constructor(validator?: DataValidator) {
    this.validator = validator || new DataValidator();
  }

  /**
   * Execute the operator with validation and context management
   */
  async execute(input: TInput, params?: any): Promise<TOutput> {
    const context = this.createExecutionContext();
    
    try {
      // Validate input
      this.validateInput(input, context);
      
      // Validate parameters
      if (params !== undefined) {
        this.validateParameters(params, context);
      }
      
      // Execute the operator logic
      const result = await this.executeInternal(input, params, context);
      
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

  /**
   * Execute the operator with full context and result information
   */
  async executeWithContext(
    input: TInput, 
    params?: any, 
    contextMetadata?: Record<string, any>
  ): Promise<OperatorResult<TOutput>> {
    const context = this.createExecutionContext(contextMetadata);
    
    try {
      // Validate input
      this.validateInput(input, context);
      
      // Validate parameters
      if (params !== undefined) {
        this.validateParameters(params, context);
      }
      
      // Execute the operator logic
      const result = await this.executeInternal(input, params, context);
      
      // Validate output
      this.validateOutput(result, context);
      
      // Update performance metrics
      this.updatePerformanceMetrics(context);
      
      return {
        data: result,
        context,
        success: true
      };
    } catch (error) {
      context.performance.endTime = performance.now();
      context.performance.duration = context.performance.endTime - context.performance.startTime;
      
      return {
        data: undefined as any,
        context,
        success: false,
        error: this.wrapExecutionError(error, context)
      };
    }
  }

  /**
   * Abstract method for operator-specific logic
   */
  protected abstract executeInternal(
    input: TInput, 
    params: any, 
    context: ExecutionContext
  ): Promise<TOutput> | TOutput;

  /**
   * Validate input data
   */
  protected validateInput(input: TInput, context: ExecutionContext): void {
    try {
      this.validator.validateOrThrow(input, this.inputSchema, `${this.name} input`);
    } catch (error) {
      throw new ValidationError(
        `Input validation failed for operator '${this.name}': ${error.message}`,
        'input',
        'valid input data',
        input
      );
    }
  }

  /**
   * Validate output data
   */
  protected validateOutput(output: TOutput, context: ExecutionContext): void {
    try {
      this.validator.validateOrThrow(output, this.outputSchema, `${this.name} output`);
    } catch (error) {
      throw new ValidationError(
        `Output validation failed for operator '${this.name}': ${error.message}`,
        'output',
        'valid output data',
        output
      );
    }
  }

  /**
   * Validate operator parameters (override in subclasses)
   */
  protected validateParameters(params: any, context: ExecutionContext): void {
    // Default implementation - no parameter validation
    // Subclasses should override this method to validate their specific parameters
  }

  /**
   * Create execution context
   */
  protected createExecutionContext(metadata?: Record<string, any>): ExecutionContext {
    return {
      timestamp: new Date(),
      metadata: metadata || {},
      performance: {
        startTime: performance.now(),
        memoryUsage: process.memoryUsage?.()
      }
    };
  }

  /**
   * Update performance metrics
   */
  protected updatePerformanceMetrics(context: ExecutionContext): void {
    context.performance.endTime = performance.now();
    context.performance.duration = context.performance.endTime - context.performance.startTime;
  }

  /**
   * Wrap execution errors with context
   */
  protected wrapExecutionError(error: any, context: ExecutionContext): Error {
    if (error instanceof ValidationError) {
      return error;
    }

    return new ExecutionError(
      `Execution failed for operator '${this.name}': ${error.message || error}`,
      this.name,
      context.nodeId || 'unknown',
      error instanceof Error ? error : new Error(String(error))
    );
  }

  /**
   * Get operator metadata
   */
  getMetadata(): {
    name: string;
    description: string;
    inputSchema: JSONSchema7;
    outputSchema: JSONSchema7;
  } {
    return {
      name: this.name,
      description: this.description,
      inputSchema: this.inputSchema,
      outputSchema: this.outputSchema
    };
  }
}

/**
 * Synchronous base operator for operators that don't need async execution
 */
export abstract class SyncBaseOperator<TInput, TOutput> extends BaseOperator<TInput, TOutput> {
  /**
   * Execute synchronously
   */
  execute(input: TInput, params?: any): TOutput {
    const context = this.createExecutionContext();
    
    try {
      // Validate input
      this.validateInput(input, context);
      
      // Validate parameters
      if (params !== undefined) {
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
      throw this.wrapExecutionError(error, context);
    }
  }

  /**
   * Execute the operator with full context and result information (sync version)
   */
  async executeWithContext(
    input: TInput, 
    params?: any, 
    contextMetadata?: Record<string, any>
  ): Promise<OperatorResult<TOutput>> {
    const context = this.createExecutionContext(contextMetadata);
    
    try {
      // Validate input
      this.validateInput(input, context);
      
      // Validate parameters
      if (params !== undefined) {
        this.validateParameters(params, context);
      }
      
      // Execute the operator logic
      const result = this.executeInternal(input, params, context);
      
      // Validate output
      this.validateOutput(result, context);
      
      // Update performance metrics
      this.updatePerformanceMetrics(context);
      
      return {
        data: result,
        context,
        success: true
      };
    } catch (error) {
      context.performance.endTime = performance.now();
      context.performance.duration = context.performance.endTime - context.performance.startTime;
      
      return {
        data: undefined as any,
        context,
        success: false,
        error: this.wrapExecutionError(error, context)
      };
    }
  }

  /**
   * Abstract method for synchronous operator-specific logic
   */
  protected abstract executeInternal(
    input: TInput, 
    params: any, 
    context: ExecutionContext
  ): TOutput;
}