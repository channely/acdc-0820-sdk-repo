/**
 * Error recovery mechanisms and retry utilities
 */

import { ContextualError, ErrorHandler } from './error-handler.js';

/**
 * Retry configuration options
 */
export interface RetryOptions {
  maxAttempts: number;
  delayMs: number;
  backoffMultiplier: number;
  maxDelayMs: number;
  retryableErrors: string[]; // Error codes that should trigger retry
}

/**
 * Default retry options
 */
export const DEFAULT_RETRY_OPTIONS: RetryOptions = {
  maxAttempts: 3,
  delayMs: 100,
  backoffMultiplier: 2,
  maxDelayMs: 5000,
  retryableErrors: ['SYSTEM_ERROR', 'EXECUTION_ERROR']
};

/**
 * Recovery strategy interface
 */
export interface RecoveryStrategy<T> {
  name: string;
  canRecover: (error: ContextualError) => boolean;
  recover: (error: ContextualError, originalInput: any) => T | Promise<T>;
}

/**
 * Error recovery manager
 */
export class ErrorRecoveryManager {
  private strategies: Map<string, RecoveryStrategy<any>> = new Map();
  private errorHandler: ErrorHandler;

  constructor(errorHandler: ErrorHandler) {
    this.errorHandler = errorHandler;
    this.registerDefaultStrategies();
  }

  /**
   * Register a recovery strategy
   */
  registerStrategy<T>(strategy: RecoveryStrategy<T>): void {
    this.strategies.set(strategy.name, strategy);
  }

  /**
   * Remove a recovery strategy
   */
  removeStrategy(name: string): void {
    this.strategies.delete(name);
  }

  /**
   * Attempt to recover from an error
   */
  async attemptRecovery<T>(
    error: ContextualError,
    originalInput: any
  ): Promise<T | null> {
    for (const strategy of this.strategies.values()) {
      if (strategy.canRecover(error)) {
        try {
          const result = await strategy.recover(error, originalInput);
          return result;
        } catch (recoveryError) {
          // Recovery failed, try next strategy
          continue;
        }
      }
    }
    
    return null; // No recovery possible
  }

  /**
   * Execute operation with retry logic
   */
  async executeWithRetry<T>(
    operation: () => T | Promise<T>,
    options: Partial<RetryOptions> = {},
    context: Record<string, any> = {}
  ): Promise<T> {
    const config = { ...DEFAULT_RETRY_OPTIONS, ...options };
    let lastError: ContextualError | null = null;
    let delay = config.delayMs;

    for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
      try {
        return await operation();
      } catch (error) {
        const contextualError = this.errorHandler.wrapError(error as Error, {
          additionalInfo: {
            attempt,
            maxAttempts: config.maxAttempts,
            ...context
          }
        });

        lastError = contextualError;

        // Check if error is retryable
        if (!this.isRetryableError(contextualError, config.retryableErrors)) {
          throw contextualError;
        }

        // Don't retry on last attempt
        if (attempt === config.maxAttempts) {
          break;
        }

        // Wait before retry
        await this.delay(delay);
        delay = Math.min(delay * config.backoffMultiplier, config.maxDelayMs);
      }
    }

    // All retries failed, throw the last error
    throw lastError!;
  }

  /**
   * Execute operation with recovery
   */
  async executeWithRecovery<T>(
    operation: () => T | Promise<T>,
    originalInput: any,
    context: Record<string, any> = {}
  ): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      const contextualError = this.errorHandler.wrapError(error as Error, {
        additionalInfo: context
      });

      // Attempt recovery
      const recoveredResult = await this.attemptRecovery<T>(contextualError, originalInput);
      
      if (recoveredResult !== null) {
        return recoveredResult;
      }

      // No recovery possible, throw original error
      throw contextualError;
    }
  }

  /**
   * Execute operation with both retry and recovery
   */
  async executeWithRetryAndRecovery<T>(
    operation: () => T | Promise<T>,
    originalInput: any,
    retryOptions: Partial<RetryOptions> = {},
    context: Record<string, any> = {}
  ): Promise<T> {
    return this.executeWithRetry(
      () => this.executeWithRecovery(operation, originalInput, context),
      retryOptions,
      context
    );
  }

  /**
   * Check if error is retryable
   */
  private isRetryableError(error: ContextualError, retryableErrors: string[]): boolean {
    return retryableErrors.includes(error.code);
  }

  /**
   * Delay utility
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Register default recovery strategies
   */
  private registerDefaultStrategies(): void {
    // Strategy for handling validation errors by providing default values
    this.registerStrategy({
      name: 'defaultValueRecovery',
      canRecover: (error) => error.category === 'validation',
      recover: (error, originalInput) => {
        // This is a basic strategy - in practice, you'd implement more sophisticated logic
        if (error.code === 'VALIDATION_ERROR') {
          // Return a sanitized version of the input or default values
          return this.sanitizeInput(originalInput);
        }
        throw error;
      }
    });

    // Strategy for handling execution errors by simplifying operations
    this.registerStrategy({
      name: 'simplifiedExecutionRecovery',
      canRecover: (error) => error.category === 'execution',
      recover: (error, _originalInput) => {
        // This could implement fallback logic for specific operators
        throw error; // For now, just re-throw
      }
    });
  }

  /**
   * Sanitize input data (basic implementation)
   */
  private sanitizeInput(input: any): any {
    if (input === null || input === undefined) {
      return {};
    }

    if (Array.isArray(input)) {
      return input.filter(item => item !== null && item !== undefined);
    }

    if (typeof input === 'object') {
      const sanitized: Record<string, any> = {};
      for (const [key, value] of Object.entries(input)) {
        if (value !== null && value !== undefined) {
          sanitized[key] = value;
        }
      }
      return sanitized;
    }

    return input;
  }
}

/**
 * Utility function to create a recovery manager
 */
export function createRecoveryManager(errorHandler: ErrorHandler): ErrorRecoveryManager {
  return new ErrorRecoveryManager(errorHandler);
}