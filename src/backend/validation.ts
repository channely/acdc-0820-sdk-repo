/**
 * Request validation utilities for backend API
 */

import { Request, Response, NextFunction } from 'express';
import { DataValidator } from '../validation/validator.js';
import { ValidationError } from '../types/errors.js';
import { JSONSchema7 } from 'json-schema';
import { ApiErrorResponse } from './types.js';

/**
 * Request validator class for API endpoints
 */
export class RequestValidator {
  private validator: DataValidator;

  constructor() {
    this.validator = new DataValidator();
  }

  /**
   * Create middleware to validate request body against schema
   */
  validateBody(schema: JSONSchema7) {
    return (req: Request, res: Response, next: NextFunction) => {
      try {
        this.validator.validateOrThrow(req.body, schema, 'request body');
        next();
      } catch (error) {
        const errorResponse: ApiErrorResponse = {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: error instanceof Error ? error.message : 'Invalid request body',
            details: error instanceof ValidationError ? {
              field: error.field,
              expectedType: error.expectedType,
              actualValue: error.actualValue
            } : undefined,
            timestamp: new Date().toISOString(),
            requestId: (req as any).requestId
          }
        };
        res.status(400).json(errorResponse);
      }
    };
  }

  /**
   * Create middleware to validate query parameters against schema
   */
  validateQuery(schema: JSONSchema7) {
    return (req: Request, res: Response, next: NextFunction) => {
      try {
        this.validator.validateOrThrow(req.query, schema, 'query parameters');
        next();
      } catch (error) {
        const errorResponse: ApiErrorResponse = {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: error instanceof Error ? error.message : 'Invalid query parameters',
            details: error instanceof ValidationError ? {
              field: error.field,
              expectedType: error.expectedType,
              actualValue: error.actualValue
            } : undefined,
            timestamp: new Date().toISOString(),
            requestId: (req as any).requestId
          }
        };
        res.status(400).json(errorResponse);
      }
    };
  }

  /**
   * Create middleware to validate path parameters against schema
   */
  validateParams(schema: JSONSchema7) {
    return (req: Request, res: Response, next: NextFunction) => {
      try {
        this.validator.validateOrThrow(req.params, schema, 'path parameters');
        next();
      } catch (error) {
        const errorResponse: ApiErrorResponse = {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: error instanceof Error ? error.message : 'Invalid path parameters',
            details: error instanceof ValidationError ? {
              field: error.field,
              expectedType: error.expectedType,
              actualValue: error.actualValue
            } : undefined,
            timestamp: new Date().toISOString(),
            requestId: (req as any).requestId
          }
        };
        res.status(400).json(errorResponse);
      }
    };
  }
}

/**
 * Schema definitions for API validation
 */
export const schemas = {
  /**
   * Schema for workflow execution request
   */
  executeWorkflow: {
    type: 'object',
    required: ['workflow', 'inputs'],
    properties: {
      workflow: {
        type: 'object',
        required: ['nodes', 'edges'],
        properties: {
          nodes: {
            type: 'array',
            items: {
              type: 'object',
              required: ['id', 'type', 'operator', 'params', 'inputs', 'outputs'],
              properties: {
                id: { type: 'string' },
                type: { type: 'string' },
                operator: { type: 'string' },
                params: { type: 'object' },
                inputs: { type: 'array', items: { type: 'string' } },
                outputs: { type: 'array', items: { type: 'string' } }
              }
            }
          },
          edges: {
            type: 'array',
            items: {
              type: 'object',
              required: ['from', 'to', 'fromPort', 'toPort'],
              properties: {
                from: { type: 'string' },
                to: { type: 'string' },
                fromPort: { type: 'string' },
                toPort: { type: 'string' }
              }
            }
          }
        }
      },
      inputs: { type: 'object' },
      options: {
        type: 'object',
        properties: {
          enableCaching: { type: 'boolean' },
          enablePerformanceMonitoring: { type: 'boolean' },
          enableStreaming: { type: 'boolean' },
          maxCacheSize: { type: 'number', minimum: 1 },
          cacheTTL: { type: 'number', minimum: 1000 },
          streamingChunkSize: { type: 'number', minimum: 1 },
          maxMemoryUsage: { type: 'number', minimum: 1024 }
        }
      }
    }
  } as JSONSchema7,

  /**
   * Schema for workflow validation request
   */
  validateWorkflow: {
    type: 'object',
    required: ['workflow'],
    properties: {
      workflow: {
        type: 'object',
        required: ['nodes', 'edges'],
        properties: {
          nodes: {
            type: 'array',
            items: {
              type: 'object',
              required: ['id', 'type', 'operator', 'params', 'inputs', 'outputs'],
              properties: {
                id: { type: 'string' },
                type: { type: 'string' },
                operator: { type: 'string' },
                params: { type: 'object' },
                inputs: { type: 'array', items: { type: 'string' } },
                outputs: { type: 'array', items: { type: 'string' } }
              }
            }
          },
          edges: {
            type: 'array',
            items: {
              type: 'object',
              required: ['from', 'to', 'fromPort', 'toPort'],
              properties: {
                from: { type: 'string' },
                to: { type: 'string' },
                fromPort: { type: 'string' },
                toPort: { type: 'string' }
              }
            }
          }
        }
      }
    }
  } as JSONSchema7,

  /**
   * Schema for list operators request
   */
  listOperators: {
    type: 'object',
    properties: {
      category: { type: 'string' },
      search: { type: 'string' }
    }
  } as JSONSchema7
};

/**
 * Create a new request validator instance
 */
export function createRequestValidator(): RequestValidator {
  return new RequestValidator();
}