/**
 * Javascript operator implementation
 */

import { JSONSchema7 } from 'json-schema';
import { Dataset } from '../types/core.js';
import { JavascriptParams } from '../types/operators.js';
import { SyncBaseOperator, ExecutionContext } from './base-operator.js';
import { datasetSchema } from '../schemas/dataset.js';
import { ValidationError, ExecutionError } from '../types/errors.js';

/**
 * JSON Schema for Javascript operator parameters
 */
const javascriptParamsSchema: JSONSchema7 = {
  type: 'object',
  properties: {
    code: { type: 'string', minLength: 1 },
    inputNames: {
      type: 'array',
      items: { type: 'string' },
      minItems: 0
    },
    outputType: {
      type: 'string',
      enum: ['dataset', 'array', 'object', 'primitive']
    }
  },
  required: ['code', 'inputNames', 'outputType'],
  additionalProperties: false
};

/**
 * Safe execution context for JavaScript code
 */
interface SafeExecutionContext {
  [key: string]: any;
  // Built-in safe functions
  Math: typeof Math;
  Date: typeof Date;
  JSON: typeof JSON;
  Array: typeof Array;
  Object: typeof Object;
  String: typeof String;
  Number: typeof Number;
  Boolean: typeof Boolean;
  RegExp: typeof RegExp;
  // Utility functions
  console: {
    log: (...args: any[]) => void;
  };
}

/**
 * Javascript operator for executing custom JavaScript code on data
 */
export class JavascriptOperator extends SyncBaseOperator<any[], any> {
  readonly name = 'javascript';
  readonly description = 'Executes custom JavaScript code on input data with a safe execution environment';
  readonly inputSchema: JSONSchema7 = {
    type: 'array',
    items: {}
  };
  readonly outputSchema: JSONSchema7 = {};

  // List of dangerous globals to block
  private readonly blockedGlobals = [
    'process',
    'global',
    'globalThis',
    'require',
    'module',
    'exports',
    '__dirname',
    '__filename',
    'Buffer',
    'setTimeout',
    'setInterval',
    'setImmediate',
    'clearTimeout',
    'clearInterval',
    'clearImmediate',
    'eval',
    'Function',
    'constructor'
  ];

  /**
   * Override execute to ensure parameters are always validated
   */
  execute(input: any[], params?: any): any {
    const context = this.createExecutionContext();
    
    try {
      // Validate input
      this.validateInput(input, context);
      
      // Always validate parameters for Javascript operator (required)
      this.validateParameters(params, context);
      
      // Execute the operator logic
      const result = this.executeInternal(input, params, context);
      
      // Validate output based on expected type
      this.validateOutputType(result, params.outputType, context);
      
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
        'Javascript operator requires parameters',
        'params',
        'JavascriptParams object',
        params
      );
    }

    if (!params.code || typeof params.code !== 'string' || params.code.trim() === '') {
      throw new ValidationError(
        'Javascript operator requires non-empty code',
        'params.code',
        'non-empty string',
        params.code
      );
    }

    if (!Array.isArray(params.inputNames)) {
      throw new ValidationError(
        'Javascript operator requires inputNames array',
        'params.inputNames',
        'array of strings',
        params.inputNames
      );
    }

    // Validate input names are strings
    params.inputNames.forEach((name: any, index: number) => {
      if (typeof name !== 'string' || name.trim() === '') {
        throw new ValidationError(
          `Input name at index ${index} must be a non-empty string`,
          `params.inputNames[${index}]`,
          'non-empty string',
          name
        );
      }
    });

    if (!params.outputType || !['dataset', 'array', 'object', 'primitive'].includes(params.outputType)) {
      throw new ValidationError(
        'Javascript operator requires valid outputType',
        'params.outputType',
        'one of: dataset, array, object, primitive',
        params.outputType
      );
    }

    // Check for dangerous code patterns
    this.validateCodeSafety(params.code);
  }

  /**
   * Validate that the code doesn't contain dangerous patterns
   */
  private validateCodeSafety(code: string): void {
    // Check for blocked globals
    for (const blocked of this.blockedGlobals) {
      const regex = new RegExp(`\\b${blocked}\\b`, 'i');
      if (regex.test(code)) {
        throw new ValidationError(
          `Code contains blocked global: ${blocked}`,
          'params.code',
          'code without dangerous globals',
          code
        );
      }
    }

    // Check for dangerous patterns
    const dangerousPatterns = [
      /import\s+/i,
      /require\s*\(/i,
      /eval\s*\(/i,
      /Function\s*\(/i,
      /new\s+Function/i,
      /\.constructor/i,
      /\[\s*['"`]constructor['"`]\s*\]/i,
      /this\s*\.\s*constructor/i,
      /prototype\s*\.\s*constructor/i
    ];

    for (const pattern of dangerousPatterns) {
      if (pattern.test(code)) {
        throw new ValidationError(
          `Code contains dangerous pattern: ${pattern.source}`,
          'params.code',
          'safe JavaScript code',
          code
        );
      }
    }
  }

  /**
   * Validate output matches expected type
   */
  private validateOutputType(result: any, expectedType: string, context: ExecutionContext): void {
    switch (expectedType) {
      case 'dataset':
        if (!this.isDataset(result)) {
          throw new ValidationError(
            'Output does not match expected dataset type',
            'output',
            'Dataset object with columns and rows',
            result
          );
        }
        break;
      
      case 'array':
        if (!Array.isArray(result)) {
          throw new ValidationError(
            'Output does not match expected array type',
            'output',
            'array',
            result
          );
        }
        break;
      
      case 'object':
        if (typeof result !== 'object' || result === null || Array.isArray(result)) {
          throw new ValidationError(
            'Output does not match expected object type',
            'output',
            'object (not null or array)',
            result
          );
        }
        break;
      
      case 'primitive':
        if (typeof result === 'object' && result !== null) {
          throw new ValidationError(
            'Output does not match expected primitive type',
            'output',
            'primitive value (string, number, boolean, null, undefined)',
            result
          );
        }
        break;
    }
  }

  /**
   * Check if a value is a valid Dataset
   */
  private isDataset(value: any): value is Dataset {
    return (
      value &&
      typeof value === 'object' &&
      Array.isArray(value.columns) &&
      Array.isArray(value.rows) &&
      value.columns.every((col: any) => typeof col === 'string')
    );
  }

  protected executeInternal(input: any[], params: JavascriptParams, context: ExecutionContext): any {
    // Validate input length matches inputNames length
    if (input.length !== params.inputNames.length) {
      throw new ValidationError(
        `Input array length (${input.length}) does not match inputNames length (${params.inputNames.length})`,
        'input',
        `array of length ${params.inputNames.length}`,
        input
      );
    }

    try {
      // Create safe execution context
      const safeContext = this.createSafeContext(input, params.inputNames);
      
      // Execute the code in the safe context
      const result = this.executeInSandbox(params.code, safeContext);
      
      return result;
    } catch (error) {
      throw new ExecutionError(
        `JavaScript execution failed: ${error.message || error}`,
        this.name,
        context.nodeId || 'unknown',
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Create a safe execution context with input data
   */
  private createSafeContext(inputs: any[], inputNames: string[]): SafeExecutionContext {
    const context: SafeExecutionContext = {
      // Built-in safe objects
      Math,
      Date,
      JSON,
      Array,
      Object,
      String,
      Number,
      Boolean,
      RegExp,
      
      // Safe console implementation
      console: {
        log: (...args: any[]) => {
          // In a real implementation, you might want to capture these logs
          // For now, we'll just ignore them for security
        }
      }
    };

    // Add input data with specified names
    inputNames.forEach((name, index) => {
      context[name] = inputs[index];
    });

    return context;
  }

  /**
   * Execute JavaScript code in a sandboxed environment
   */
  private executeInSandbox(code: string, context: SafeExecutionContext): any {
    // Create a function that executes the code with the given context
    // We'll create parameter names and values from the context
    
    const contextKeys = Object.keys(context);
    const contextValues = contextKeys.map(key => context[key]);
    
    // Wrap the user code in a function that takes context variables as parameters
    const wrappedCode = `
      (function(${contextKeys.join(', ')}) {
        ${code}
      })
    `;

    try {
      // Use Function constructor to create a function with our context
      // This is safer than eval as we control the scope
      const func = new Function('return ' + wrappedCode)();
      return func(...contextValues);
    } catch (error) {
      // Re-throw with more context
      throw new Error(`Code execution error: ${error.message || error}`);
    }
  }
}