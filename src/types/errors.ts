/**
 * Error type definitions for the SDK
 */

/**
 * Base SDK error class
 */
export abstract class SDKError extends Error {
  abstract code: string;
  abstract category: 'validation' | 'execution' | 'system';

  constructor(message: string) {
    super(message);
    this.name = this.constructor.name;
  }
}

/**
 * Validation error for input/output validation failures
 */
export class ValidationError extends SDKError {
  code = 'VALIDATION_ERROR';
  category = 'validation' as const;

  constructor(
    message: string,
    public field: string,
    public expectedType: string,
    public actualValue: any
  ) {
    super(message);
  }
}

/**
 * Execution error for operator execution failures
 */
export class ExecutionError extends SDKError {
  code = 'EXECUTION_ERROR';
  category = 'execution' as const;

  constructor(
    message: string,
    public operatorName: string,
    public nodeId: string,
    public cause?: Error
  ) {
    super(message);
  }
}

/**
 * System error for internal SDK failures
 */
export class SystemError extends SDKError {
  code = 'SYSTEM_ERROR';
  category = 'system' as const;

  constructor(
    message: string,
    public cause?: Error
  ) {
    super(message);
  }
}
