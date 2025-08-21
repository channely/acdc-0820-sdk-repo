/**
 * Tests for error handling system
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { 
  SDKError, 
  ValidationError, 
  ExecutionError, 
  SystemError 
} from '../src/types/errors.js';
import { 
  ErrorHandler, 
  ContextualError, 
  errorHandler,
  isSDKError,
  isContextualError,
  extractErrorInfo
} from '../src/errors/error-handler.js';
import { 
  ErrorRecoveryManager,
  createRecoveryManager,
  DEFAULT_RETRY_OPTIONS
} from '../src/errors/error-recovery.js';

describe('Error Types', () => {
  describe('ValidationError', () => {
    it('should create validation error with correct properties', () => {
      const error = new ValidationError(
        'Invalid data type',
        'age',
        'number',
        'not a number'
      );

      expect(error.name).toBe('ValidationError');
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.category).toBe('validation');
      expect(error.field).toBe('age');
      expect(error.expectedType).toBe('number');
      expect(error.actualValue).toBe('not a number');
      expect(error.message).toBe('Invalid data type');
    });
  });

  describe('ExecutionError', () => {
    it('should create execution error with correct properties', () => {
      const cause = new Error('Original error');
      const error = new ExecutionError(
        'Operator failed',
        'filter',
        'node-1',
        cause
      );

      expect(error.name).toBe('ExecutionError');
      expect(error.code).toBe('EXECUTION_ERROR');
      expect(error.category).toBe('execution');
      expect(error.operatorName).toBe('filter');
      expect(error.nodeId).toBe('node-1');
      expect(error.cause).toBe(cause);
    });
  });

  describe('SystemError', () => {
    it('should create system error with correct properties', () => {
      const cause = new Error('System failure');
      const error = new SystemError('Internal error', cause);

      expect(error.name).toBe('SystemError');
      expect(error.code).toBe('SYSTEM_ERROR');
      expect(error.category).toBe('system');
      expect(error.cause).toBe(cause);
    });
  });
});

describe('ErrorHandler', () => {
  let handler: ErrorHandler;

  beforeEach(() => {
    handler = new ErrorHandler();
  });

  describe('wrapError', () => {
    it('should wrap SDK error with context', () => {
      const originalError = new ValidationError('Test error', 'field', 'string', 123);
      const context = {
        operatorName: 'filter',
        nodeId: 'node-1',
        additionalInfo: { test: 'data' }
      };

      const wrappedError = handler.wrapError(originalError, context);

      expect(wrappedError).toBeInstanceOf(ContextualError);
      expect(wrappedError.code).toBe('VALIDATION_ERROR');
      expect(wrappedError.category).toBe('validation');
      expect(wrappedError.context.operatorName).toBe('filter');
      expect(wrappedError.context.nodeId).toBe('node-1');
      expect(wrappedError.context.additionalInfo).toEqual({ test: 'data' });
      expect(wrappedError.context.timestamp).toBeInstanceOf(Date);
    });

    it('should wrap generic error as SystemError', () => {
      const genericError = new Error('Generic error');
      const wrappedError = handler.wrapError(genericError);

      expect(wrappedError).toBeInstanceOf(ContextualError);
      expect(wrappedError.code).toBe('SYSTEM_ERROR');
      expect(wrappedError.category).toBe('system');
    });
  });

  describe('createValidationError', () => {
    it('should create contextual validation error', () => {
      const error = handler.createValidationError(
        'Invalid input',
        'data',
        'Dataset',
        null,
        { operatorName: 'filter' }
      );

      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.category).toBe('validation');
      expect(error.context.operatorName).toBe('filter');
    });
  });

  describe('createExecutionError', () => {
    it('should create contextual execution error', () => {
      const cause = new Error('Cause');
      const error = handler.createExecutionError(
        'Execution failed',
        'sort',
        'node-2',
        cause
      );

      expect(error.code).toBe('EXECUTION_ERROR');
      expect(error.category).toBe('execution');
      expect(error.context.operatorName).toBe('sort');
      expect(error.context.nodeId).toBe('node-2');
    });
  });

  describe('error history', () => {
    it('should record errors in history', () => {
      const error1 = handler.createValidationError('Error 1', 'field1', 'string', 123);
      const error2 = handler.createExecutionError('Error 2', 'filter', 'node-1');

      const history = handler.getErrorHistory();
      expect(history).toHaveLength(2);
      expect(history[0].message).toBe('Error 1');
      expect(history[1].message).toBe('Error 2');
    });

    it('should get recent errors', () => {
      for (let i = 0; i < 15; i++) {
        handler.createValidationError(`Error ${i}`, 'field', 'string', i);
      }

      const recent = handler.getRecentErrors(5);
      expect(recent).toHaveLength(5);
      expect(recent[4].message).toBe('Error 14');
    });

    it('should filter errors by category', () => {
      handler.createValidationError('Validation error', 'field', 'string', 123);
      handler.createExecutionError('Execution error', 'filter', 'node-1');
      handler.createSystemError('System error');

      const validationErrors = handler.getErrorsByCategory('validation');
      const executionErrors = handler.getErrorsByCategory('execution');
      const systemErrors = handler.getErrorsByCategory('system');

      expect(validationErrors).toHaveLength(1);
      expect(executionErrors).toHaveLength(1);
      expect(systemErrors).toHaveLength(1);
    });

    it('should filter errors by operator', () => {
      handler.createExecutionError('Error 1', 'filter', 'node-1');
      handler.createExecutionError('Error 2', 'filter', 'node-2');
      handler.createExecutionError('Error 3', 'sort', 'node-3');

      const filterErrors = handler.getErrorsByOperator('filter');
      const sortErrors = handler.getErrorsByOperator('sort');

      expect(filterErrors).toHaveLength(2);
      expect(sortErrors).toHaveLength(1);
    });

    it('should clear error history', () => {
      handler.createValidationError('Error', 'field', 'string', 123);
      expect(handler.getErrorHistory()).toHaveLength(1);

      handler.clearErrorHistory();
      expect(handler.getErrorHistory()).toHaveLength(0);
    });
  });

  describe('safe execution', () => {
    it('should execute successfully without wrapping', async () => {
      const result = await handler.safeExecute(() => 'success');
      expect(result).toBe('success');
    });

    it('should wrap errors during execution', async () => {
      const context = { operatorName: 'test' };

      await expect(
        handler.safeExecute(() => {
          throw new Error('Test error');
        }, context)
      ).rejects.toThrow(ContextualError);
    });

    it('should handle sync operations', () => {
      expect(() => {
        handler.safeExecuteSync(() => {
          throw new Error('Sync error');
        });
      }).toThrow(ContextualError);
    });
  });
});

describe('ContextualError', () => {
  it('should format message with context', () => {
    const originalError = new ValidationError('Test error', 'field', 'string', 123);
    const contextualError = new ContextualError(originalError, {
      operatorName: 'filter',
      nodeId: 'node-1'
    });

    const formatted = contextualError.getFormattedMessage();
    expect(formatted).toContain('Test error');
    expect(formatted).toContain('Operator: filter');
    expect(formatted).toContain('Node: node-1');
  });

  it('should serialize to JSON', () => {
    const originalError = new ValidationError('Test error', 'field', 'string', 123);
    const contextualError = new ContextualError(originalError, {
      operatorName: 'filter'
    });

    const json = contextualError.toJSON();
    expect(json.name).toBe('ContextualError');
    expect(json.message).toBe('Test error');
    expect(json.code).toBe('VALIDATION_ERROR');
    expect(json.category).toBe('validation');
    expect(json.context.operatorName).toBe('filter');
  });
});

describe('Error Recovery', () => {
  let recoveryManager: ErrorRecoveryManager;
  let handler: ErrorHandler;

  beforeEach(() => {
    handler = new ErrorHandler();
    recoveryManager = createRecoveryManager(handler);
  });

  describe('retry mechanism', () => {
    it('should retry failed operations', async () => {
      let attempts = 0;
      const operation = () => {
        attempts++;
        if (attempts < 3) {
          throw new Error('Temporary failure');
        }
        return 'success';
      };

      const result = await recoveryManager.executeWithRetry(operation, {
        maxAttempts: 3,
        delayMs: 1
      });

      expect(result).toBe('success');
      expect(attempts).toBe(3);
    });

    it('should fail after max attempts', async () => {
      const operation = () => {
        throw new Error('Persistent failure');
      };

      await expect(
        recoveryManager.executeWithRetry(operation, {
          maxAttempts: 2,
          delayMs: 1
        })
      ).rejects.toThrow('Persistent failure');
    });

    it('should not retry non-retryable errors', async () => {
      let attempts = 0;
      const operation = () => {
        attempts++;
        throw new ValidationError('Validation failed', 'field', 'string', 123);
      };

      await expect(
        recoveryManager.executeWithRetry(operation, {
          maxAttempts: 3,
          delayMs: 1,
          retryableErrors: ['EXECUTION_ERROR'] // Only retry execution errors
        })
      ).rejects.toThrow('Validation failed');

      expect(attempts).toBe(1); // Should not retry
    });
  });

  describe('recovery strategies', () => {
    it('should register and use custom recovery strategy', async () => {
      recoveryManager.registerStrategy({
        name: 'testRecovery',
        canRecover: (error) => error.message.includes('recoverable'),
        recover: (error, originalInput) => 'recovered'
      });

      const operation = () => {
        throw new Error('This is recoverable');
      };

      const result = await recoveryManager.executeWithRecovery(
        operation,
        'original input'
      );

      expect(result).toBe('recovered');
    });

    it('should throw if no recovery strategy applies', async () => {
      const operation = () => {
        throw new Error('Unrecoverable error');
      };

      await expect(
        recoveryManager.executeWithRecovery(operation, 'input')
      ).rejects.toThrow('Unrecoverable error');
    });
  });
});

describe('Utility Functions', () => {
  describe('isSDKError', () => {
    it('should identify SDK errors', () => {
      const sdkError = new ValidationError('Test', 'field', 'string', 123);
      const genericError = new Error('Generic');

      expect(isSDKError(sdkError)).toBe(true);
      expect(isSDKError(genericError)).toBe(false);
    });
  });

  describe('isContextualError', () => {
    it('should identify contextual errors', () => {
      const handler = new ErrorHandler();
      const originalError = new ValidationError('Test', 'field', 'string', 123);
      const contextualError = handler.wrapError(originalError);
      const genericError = new Error('Generic');

      expect(isContextualError(contextualError)).toBe(true);
      expect(isContextualError(genericError)).toBe(false);
    });
  });

  describe('extractErrorInfo', () => {
    it('should extract basic error info', () => {
      const error = new Error('Test error');
      const info = extractErrorInfo(error);

      expect(info.name).toBe('Error');
      expect(info.message).toBe('Test error');
      expect(info.stack).toBeDefined();
    });

    it('should extract SDK error info', () => {
      const error = new ValidationError('Test', 'field', 'string', 123);
      const info = extractErrorInfo(error);

      expect(info.code).toBe('VALIDATION_ERROR');
      expect(info.category).toBe('validation');
    });

    it('should extract contextual error info', () => {
      const handler = new ErrorHandler();
      const originalError = new ValidationError('Test', 'field', 'string', 123);
      const contextualError = handler.wrapError(originalError, {
        operatorName: 'filter'
      });
      
      const info = extractErrorInfo(contextualError);

      expect(info.code).toBe('VALIDATION_ERROR');
      expect(info.category).toBe('validation');
      expect(info.context.operatorName).toBe('filter');
      expect(info.formattedMessage).toContain('filter');
    });
  });
});