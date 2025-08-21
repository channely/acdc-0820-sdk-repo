/**
 * Error handling utilities and context management
 */

import { SDKError, ValidationError, ExecutionError, SystemError } from '../types/errors.js';

/**
 * Error context information
 */
export interface ErrorContext {
  operatorName?: string;
  nodeId?: string;
  inputData?: any;
  params?: any;
  timestamp: Date;
  stackTrace?: string;
  additionalInfo?: Record<string, any>;
}

/**
 * Enhanced error with context information
 */
export class ContextualError extends SDKError {
  code: string;
  category: 'validation' | 'execution' | 'system';
  context: ErrorContext;

  constructor(
    originalError: SDKError,
    context: Partial<ErrorContext> = {}
  ) {
    super(originalError.message);
    this.code = originalError.code;
    this.category = originalError.category;
    this.context = {
      timestamp: new Date(),
      stackTrace: originalError.stack || '',
      ...context
    };
    
    // Preserve original error properties
    if (originalError instanceof ValidationError) {
      (this as any).field = originalError.field;
      (this as any).expectedType = originalError.expectedType;
      (this as any).actualValue = originalError.actualValue;
    } else if (originalError instanceof ExecutionError) {
      (this as any).operatorName = originalError.operatorName;
      (this as any).nodeId = originalError.nodeId;
      (this as any).cause = originalError.cause;
    } else if (originalError instanceof SystemError) {
      (this as any).cause = originalError.cause;
    }
  }

  /**
   * Get formatted error message with context
   */
  getFormattedMessage(): string {
    let message = this.message;
    
    if (this.context.operatorName) {
      message += ` (Operator: ${this.context.operatorName})`;
    }
    
    if (this.context.nodeId) {
      message += ` (Node: ${this.context.nodeId})`;
    }
    
    return message;
  }

  /**
   * Get error details as object
   */
  toJSON(): Record<string, any> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      category: this.category,
      context: this.context,
      stack: this.stack
    };
  }
}

/**
 * Error handler class for capturing and wrapping errors
 */
export class ErrorHandler {
  private errorHistory: ContextualError[] = [];
  private maxHistorySize: number = 100;

  /**
   * Wrap any error with context information
   */
  wrapError(
    error: Error | SDKError,
    context: Partial<ErrorContext> = {}
  ): ContextualError {
    let sdkError: SDKError;

    if (error instanceof SDKError) {
      sdkError = error;
    } else {
      // Convert generic Error to SystemError
      sdkError = new SystemError(
        error.message || 'Unknown error occurred',
        error
      );
    }

    const contextualError = new ContextualError(sdkError, context);
    this.recordError(contextualError);
    
    return contextualError;
  }

  /**
   * Create a validation error with context
   */
  createValidationError(
    message: string,
    field: string,
    expectedType: string,
    actualValue: any,
    context: Partial<ErrorContext> = {}
  ): ContextualError {
    const validationError = new ValidationError(message, field, expectedType, actualValue);
    return this.wrapError(validationError, context);
  }

  /**
   * Create an execution error with context
   */
  createExecutionError(
    message: string,
    operatorName: string,
    nodeId: string,
    cause?: Error,
    context: Partial<ErrorContext> = {}
  ): ContextualError {
    const executionError = new ExecutionError(message, operatorName, nodeId, cause);
    return this.wrapError(executionError, {
      operatorName,
      nodeId,
      ...context
    });
  }

  /**
   * Create a system error with context
   */
  createSystemError(
    message: string,
    cause?: Error,
    context: Partial<ErrorContext> = {}
  ): ContextualError {
    const systemError = new SystemError(message, cause);
    return this.wrapError(systemError, context);
  }

  /**
   * Record error in history
   */
  private recordError(error: ContextualError): void {
    this.errorHistory.push(error);
    
    // Maintain history size limit
    if (this.errorHistory.length > this.maxHistorySize) {
      this.errorHistory.shift();
    }
  }

  /**
   * Get error history
   */
  getErrorHistory(): ContextualError[] {
    return [...this.errorHistory];
  }

  /**
   * Clear error history
   */
  clearErrorHistory(): void {
    this.errorHistory = [];
  }

  /**
   * Get recent errors (last N errors)
   */
  getRecentErrors(count: number = 10): ContextualError[] {
    return this.errorHistory.slice(-count);
  }

  /**
   * Get errors by category
   */
  getErrorsByCategory(category: 'validation' | 'execution' | 'system'): ContextualError[] {
    return this.errorHistory.filter(error => error.category === category);
  }

  /**
   * Get errors by operator
   */
  getErrorsByOperator(operatorName: string): ContextualError[] {
    return this.errorHistory.filter(error => 
      error.context.operatorName === operatorName
    );
  }

  /**
   * Safe execution wrapper that catches and wraps errors
   */
  async safeExecute<T>(
    operation: () => T | Promise<T>,
    context: Partial<ErrorContext> = {}
  ): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      throw this.wrapError(error as Error, context);
    }
  }

  /**
   * Safe execution wrapper for synchronous operations
   */
  safeExecuteSync<T>(
    operation: () => T,
    context: Partial<ErrorContext> = {}
  ): T {
    try {
      return operation();
    } catch (error) {
      throw this.wrapError(error as Error, context);
    }
  }
}

/**
 * Global error handler instance
 */
export const errorHandler = new ErrorHandler();

/**
 * Utility function to check if error is SDK error
 */
export function isSDKError(error: any): error is SDKError {
  return error instanceof SDKError;
}

/**
 * Utility function to check if error is contextual error
 */
export function isContextualError(error: any): error is ContextualError {
  return error instanceof ContextualError;
}

/**
 * Extract error information for logging/debugging
 */
export function extractErrorInfo(error: Error): Record<string, any> {
  const info: Record<string, any> = {
    name: error.name,
    message: error.message,
    stack: error.stack
  };

  if (isContextualError(error)) {
    info['code'] = error.code;
    info['category'] = error.category;
    info['context'] = error.context;
    info['formattedMessage'] = error.getFormattedMessage();
  } else if (isSDKError(error)) {
    info['code'] = error.code;
    info['category'] = error.category;
  }

  return info;
}