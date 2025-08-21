/**
 * Response formatting utilities for backend API
 */

import { Response } from 'express';
import { ApiSuccessResponse, ApiErrorResponse } from './types.js';
import { SDKError } from '../types/errors.js';

/**
 * Response formatter class for consistent API responses
 */
export class ResponseFormatter {
  /**
   * Send a success response
   */
  static success<T>(
    res: Response,
    data: T,
    metadata?: Record<string, any>,
    statusCode: number = 200
  ): void {
    const response: ApiSuccessResponse<T> = {
      success: true,
      data,
      metadata: {
        timestamp: new Date().toISOString(),
        requestId: (res.req as any).requestId,
        ...metadata
      }
    };

    res.status(statusCode).json(response);
  }

  /**
   * Send an error response
   */
  static error(
    res: Response,
    error: Error | SDKError | string,
    statusCode: number = 500,
    details?: any
  ): void {
    let code = 'INTERNAL_ERROR';
    let message = 'An internal error occurred';

    if (typeof error === 'string') {
      message = error;
    } else if (error instanceof SDKError) {
      code = error.code;
      message = error.message;
      statusCode = this.getStatusCodeForError(error);
    } else if (error instanceof Error) {
      message = error.message;
    }

    const response: ApiErrorResponse = {
      success: false,
      error: {
        code,
        message,
        details,
        timestamp: new Date().toISOString(),
        requestId: (res.req as any).requestId
      }
    };

    res.status(statusCode).json(response);
  }

  /**
   * Send a validation error response
   */
  static validationError(
    res: Response,
    message: string,
    field?: string,
    expectedType?: string,
    actualValue?: any
  ): void {
    const response: ApiErrorResponse = {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message,
        details: field ? {
          field,
          expectedType,
          actualValue
        } : undefined,
        timestamp: new Date().toISOString(),
        requestId: (res.req as any).requestId
      }
    };

    res.status(400).json(response);
  }

  /**
   * Send a not found error response
   */
  static notFound(res: Response, resource: string = 'Resource'): void {
    const response: ApiErrorResponse = {
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `${resource} not found`,
        timestamp: new Date().toISOString(),
        requestId: (res.req as any).requestId
      }
    };

    res.status(404).json(response);
  }

  /**
   * Send a rate limit error response
   */
  static rateLimitExceeded(res: Response): void {
    const response: ApiErrorResponse = {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests, please try again later',
        timestamp: new Date().toISOString(),
        requestId: (res.req as any).requestId
      }
    };

    res.status(429).json(response);
  }

  /**
   * Send a method not allowed error response
   */
  static methodNotAllowed(res: Response, allowedMethods: string[]): void {
    const response: ApiErrorResponse = {
      success: false,
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: `Method not allowed. Allowed methods: ${allowedMethods.join(', ')}`,
        timestamp: new Date().toISOString(),
        requestId: (res.req as any).requestId
      }
    };

    res.set('Allow', allowedMethods.join(', '));
    res.status(405).json(response);
  }

  /**
   * Get appropriate HTTP status code for SDK errors
   */
  private static getStatusCodeForError(error: SDKError): number {
    switch (error.category) {
      case 'validation':
        return 400;
      case 'execution':
        return 422;
      case 'system':
        return 500;
      default:
        return 500;
    }
  }

  /**
   * Create a paginated response
   */
  static paginated<T>(
    res: Response,
    data: T[],
    page: number,
    limit: number,
    total: number,
    metadata?: Record<string, any>
  ): void {
    const totalPages = Math.ceil(total / limit);
    const hasNext = page < totalPages;
    const hasPrev = page > 1;

    const response: ApiSuccessResponse<T[]> = {
      success: true,
      data,
      metadata: {
        timestamp: new Date().toISOString(),
        requestId: (res.req as any).requestId,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNext,
          hasPrev
        },
        ...metadata
      }
    };

    res.json(response);
  }

  /**
   * Create a streaming response handler
   */
  static createStreamHandler(res: Response) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Transfer-Encoding', 'chunked');

    return {
      write: (chunk: any) => {
        res.write(JSON.stringify(chunk) + '\n');
      },
      end: () => {
        res.end();
      },
      error: (error: Error) => {
        const errorResponse: ApiErrorResponse = {
          success: false,
          error: {
            code: 'STREAMING_ERROR',
            message: error.message,
            timestamp: new Date().toISOString(),
            requestId: (res.req as any).requestId
          }
        };
        res.write(JSON.stringify(errorResponse) + '\n');
        res.end();
      }
    };
  }
}