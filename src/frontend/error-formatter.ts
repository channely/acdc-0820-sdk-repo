import { ValidationError, ExecutionError, SystemError } from '../types/errors';

/**
 * Frontend-friendly error information
 */
export interface FrontendError {
  id: string;
  type: 'validation' | 'execution' | 'system' | 'warning' | 'info';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  message: string;
  details?: string;
  field?: string;
  nodeId?: string;
  operatorName?: string;
  suggestions?: string[];
  timestamp: Date;
  dismissible: boolean;
}

/**
 * Error context for better error reporting
 */
export interface ErrorContext {
  nodeId?: string;
  operatorName?: string;
  stepName?: string;
  inputData?: any;
  userAction?: string;
}

/**
 * Formats errors for frontend display
 */
export class ErrorFormatter {
  private errorCounter = 0;

  /**
   * Format any error for frontend display
   */
  formatError(error: Error, context?: ErrorContext): FrontendError {
    this.errorCounter++;
    
    const baseError: FrontendError = {
      id: `error_${this.errorCounter}_${Date.now()}`,
      type: 'system',
      severity: 'medium',
      title: 'Error',
      message: error.message,
      timestamp: new Date(),
      dismissible: true
    };

    if (error instanceof ValidationError) {
      return this.formatValidationError(error, context, baseError);
    } else if (error instanceof ExecutionError) {
      return this.formatExecutionError(error, context, baseError);
    } else if (error instanceof SystemError) {
      return this.formatSystemError(error, context, baseError);
    } else {
      return this.formatGenericError(error, context, baseError);
    }
  }

  /**
   * Format multiple errors as a group
   */
  formatErrors(errors: Error[], context?: ErrorContext): FrontendError[] {
    return errors.map(error => this.formatError(error, context));
  }

  /**
   * Create a warning message
   */
  createWarning(message: string, context?: ErrorContext): FrontendError {
    this.errorCounter++;
    
    return {
      id: `warning_${this.errorCounter}_${Date.now()}`,
      type: 'warning',
      severity: 'low',
      title: 'Warning',
      message,
      nodeId: context?.nodeId,
      operatorName: context?.operatorName,
      timestamp: new Date(),
      dismissible: true
    };
  }

  /**
   * Create an info message
   */
  createInfo(message: string, context?: ErrorContext): FrontendError {
    this.errorCounter++;
    
    return {
      id: `info_${this.errorCounter}_${Date.now()}`,
      type: 'info',
      severity: 'low',
      title: 'Information',
      message,
      nodeId: context?.nodeId,
      operatorName: context?.operatorName,
      timestamp: new Date(),
      dismissible: true
    };
  }

  /**
   * Format validation errors
   */
  private formatValidationError(error: ValidationError, context?: ErrorContext, base?: FrontendError): FrontendError {
    const suggestions = this.getValidationSuggestions(error);
    
    return {
      ...base!,
      type: 'validation',
      severity: 'high',
      title: 'Validation Error',
      message: this.humanizeValidationMessage(error.message),
      details: `Expected: ${error.expectedType}, Got: ${typeof error.actualValue}`,
      field: error.field,
      nodeId: context?.nodeId,
      operatorName: context?.operatorName,
      suggestions,
      dismissible: false
    };
  }

  /**
   * Format execution errors
   */
  private formatExecutionError(error: ExecutionError, context?: ErrorContext, base?: FrontendError): FrontendError {
    const suggestions = this.getExecutionSuggestions(error);
    
    return {
      ...base!,
      type: 'execution',
      severity: 'critical',
      title: 'Execution Error',
      message: this.humanizeExecutionMessage(error.message),
      details: error.cause?.message,
      nodeId: error.nodeId || context?.nodeId,
      operatorName: error.operatorName || context?.operatorName,
      suggestions,
      dismissible: false
    };
  }

  /**
   * Format system errors
   */
  private formatSystemError(error: SystemError, context?: ErrorContext, base?: FrontendError): FrontendError {
    return {
      ...base!,
      type: 'system',
      severity: 'critical',
      title: 'System Error',
      message: 'An unexpected system error occurred',
      details: error.message,
      nodeId: context?.nodeId,
      operatorName: context?.operatorName,
      suggestions: ['Please try again', 'Contact support if the problem persists'],
      dismissible: true
    };
  }

  /**
   * Format generic errors
   */
  private formatGenericError(error: Error, context?: ErrorContext, base?: FrontendError): FrontendError {
    return {
      ...base!,
      type: 'system',
      severity: 'medium',
      title: 'Error',
      message: error.message || 'An unknown error occurred',
      nodeId: context?.nodeId,
      operatorName: context?.operatorName,
      suggestions: ['Please check your input and try again'],
      dismissible: true
    };
  }

  /**
   * Humanize validation error messages
   */
  private humanizeValidationMessage(message: string): string {
    const patterns = [
      {
        pattern: /must be a (.+)/,
        replacement: 'Please provide a valid $1'
      },
      {
        pattern: /is required/,
        replacement: 'This field is required'
      },
      {
        pattern: /must be one of (.+)/,
        replacement: 'Please select one of: $1'
      },
      {
        pattern: /must be at least (\d+)/,
        replacement: 'Must be at least $1'
      },
      {
        pattern: /must be at most (\d+)/,
        replacement: 'Must be at most $1'
      }
    ];

    let humanized = message;
    patterns.forEach(({ pattern, replacement }) => {
      humanized = humanized.replace(pattern, replacement);
    });

    return humanized;
  }

  /**
   * Humanize execution error messages
   */
  private humanizeExecutionMessage(message: string): string {
    const patterns = [
      {
        pattern: /Operator '(.+)' not found/,
        replacement: 'The operator "$1" is not available'
      },
      {
        pattern: /Cannot read property '(.+)' of undefined/,
        replacement: 'Missing required data: $1'
      },
      {
        pattern: /Cannot read properties of undefined/,
        replacement: 'Missing required data'
      },
      {
        pattern: /is not a function/,
        replacement: 'Invalid operation attempted'
      }
    ];

    let humanized = message;
    patterns.forEach(({ pattern, replacement }) => {
      humanized = humanized.replace(pattern, replacement);
    });

    return humanized;
  }

  /**
   * Get suggestions for validation errors
   */
  private getValidationSuggestions(error: ValidationError): string[] {
    const suggestions: string[] = [];

    if (error.field) {
      suggestions.push(`Check the "${error.field}" field`);
    }

    if (error.expectedType) {
      switch (error.expectedType) {
        case 'string':
          suggestions.push('Enter text value');
          break;
        case 'number':
          suggestions.push('Enter a numeric value');
          break;
        case 'boolean':
          suggestions.push('Select true or false');
          break;
        case 'array':
          suggestions.push('Provide a list of values');
          break;
        case 'object':
          suggestions.push('Provide a valid object');
          break;
      }
    }

    if (suggestions.length === 0) {
      suggestions.push('Please check your input and try again');
    }

    return suggestions;
  }

  /**
   * Get suggestions for execution errors
   */
  private getExecutionSuggestions(error: ExecutionError): string[] {
    const suggestions: string[] = [];

    if (error.operatorName) {
      suggestions.push(`Check the configuration of the "${error.operatorName}" operator`);
    }

    if (error.nodeId) {
      suggestions.push(`Review the inputs to node "${error.nodeId}"`);
    }

    suggestions.push('Verify that all required inputs are connected');
    suggestions.push('Check that input data is in the correct format');

    return suggestions;
  }

  /**
   * Group related errors
   */
  groupErrors(errors: FrontendError[]): Record<string, FrontendError[]> {
    const groups: Record<string, FrontendError[]> = {
      validation: [],
      execution: [],
      system: [],
      warning: [],
      info: []
    };

    errors.forEach(error => {
      groups[error.type].push(error);
    });

    return groups;
  }

  /**
   * Get error summary statistics
   */
  getErrorSummary(errors: FrontendError[]): {
    total: number;
    byType: Record<string, number>;
    bySeverity: Record<string, number>;
    critical: number;
  } {
    const byType: Record<string, number> = {};
    const bySeverity: Record<string, number> = {};
    let critical = 0;

    errors.forEach(error => {
      byType[error.type] = (byType[error.type] || 0) + 1;
      bySeverity[error.severity] = (bySeverity[error.severity] || 0) + 1;
      
      if (error.severity === 'critical') {
        critical++;
      }
    });

    return {
      total: errors.length,
      byType,
      bySeverity,
      critical
    };
  }

  /**
   * Filter errors by criteria
   */
  filterErrors(errors: FrontendError[], criteria: {
    type?: string[];
    severity?: string[];
    nodeId?: string;
    operatorName?: string;
    dismissible?: boolean;
  }): FrontendError[] {
    return errors.filter(error => {
      if (criteria.type && !criteria.type.includes(error.type)) {
        return false;
      }
      
      if (criteria.severity && !criteria.severity.includes(error.severity)) {
        return false;
      }
      
      if (criteria.nodeId && error.nodeId !== criteria.nodeId) {
        return false;
      }
      
      if (criteria.operatorName && error.operatorName !== criteria.operatorName) {
        return false;
      }
      
      if (criteria.dismissible !== undefined && error.dismissible !== criteria.dismissible) {
        return false;
      }
      
      return true;
    });
  }
}