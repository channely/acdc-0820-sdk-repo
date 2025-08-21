/**
 * Express middleware for backend API
 */

import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { ResponseFormatter } from './response-formatter.js';
import { RequestContext } from './types.js';

/**
 * Add request ID and timing to all requests
 */
export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const context: RequestContext = {
    requestId: uuidv4(),
    startTime: Date.now()
  };

  // Attach context to request
  (req as any).requestId = context.requestId;
  (req as any).startTime = context.startTime;

  // Add request ID to response headers
  res.setHeader('X-Request-ID', context.requestId);

  next();
}

/**
 * Log requests and responses
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startTime = Date.now();
  const requestId = (req as any).requestId;

  // Log request
  console.log(`[${new Date().toISOString()}] ${requestId} ${req.method} ${req.path}`, {
    method: req.method,
    path: req.path,
    query: req.query,
    userAgent: req.get('User-Agent'),
    ip: req.ip
  });

  // Override res.json to log response
  const originalJson = res.json;
  res.json = function(body: any) {
    const duration = Date.now() - startTime;
    
    console.log(`[${new Date().toISOString()}] ${requestId} ${res.statusCode} ${duration}ms`, {
      statusCode: res.statusCode,
      duration,
      responseSize: JSON.stringify(body).length
    });

    return originalJson.call(this, body);
  };

  next();
}

/**
 * Handle async errors in route handlers
 */
export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Global error handler
 */
export function errorHandler(error: Error, req: Request, res: Response, next: NextFunction): void {
  console.error(`[${new Date().toISOString()}] ${(req as any).requestId} ERROR:`, {
    error: error.message,
    stack: error.stack,
    method: req.method,
    path: req.path,
    body: req.body
  });

  // Don't send error response if headers already sent
  if (res.headersSent) {
    return next(error);
  }

  ResponseFormatter.error(res, error);
}

/**
 * Handle 404 errors
 */
export function notFoundHandler(req: Request, res: Response): void {
  ResponseFormatter.notFound(res, `Endpoint ${req.method} ${req.path}`);
}

/**
 * Validate content type for POST/PUT requests
 */
export function validateContentType(req: Request, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    if (!req.is('application/json')) {
      return ResponseFormatter.validationError(
        res,
        'Content-Type must be application/json',
        'Content-Type',
        'application/json',
        req.get('Content-Type')
      );
    }
  }
  next();
}

/**
 * Add security headers
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  // Remove X-Powered-By header
  res.removeHeader('X-Powered-By');
  
  // Add security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  next();
}

/**
 * Request timeout middleware
 */
export function requestTimeout(timeoutMs: number = 30000) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const timeout = setTimeout(() => {
      if (!res.headersSent) {
        ResponseFormatter.error(res, 'Request timeout', 408);
      }
    }, timeoutMs);

    // Clear timeout when response is finished
    res.on('finish', () => {
      clearTimeout(timeout);
    });

    next();
  };
}

/**
 * Body size limit middleware
 */
export function bodySizeLimit(limit: string = '10mb') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const contentLength = req.get('Content-Length');
    if (contentLength) {
      const sizeInBytes = parseInt(contentLength, 10);
      const limitInBytes = parseSize(limit);
      
      if (sizeInBytes > limitInBytes) {
        return ResponseFormatter.error(
          res,
          `Request body too large. Maximum size is ${limit}`,
          413
        );
      }
    }
    next();
  };
}

/**
 * Parse size string to bytes
 */
function parseSize(size: string): number {
  const units: Record<string, number> = {
    b: 1,
    kb: 1024,
    mb: 1024 * 1024,
    gb: 1024 * 1024 * 1024
  };

  const match = size.toLowerCase().match(/^(\d+(?:\.\d+)?)\s*([a-z]+)?$/);
  if (!match) {
    throw new Error(`Invalid size format: ${size}`);
  }

  const value = parseFloat(match[1]!);
  const unit = match[2] || 'b';
  const multiplier = units[unit];

  if (!multiplier) {
    throw new Error(`Unknown size unit: ${unit}`);
  }

  return Math.floor(value * multiplier);
}

/**
 * Health check middleware
 */
export function healthCheck(_req: Request, res: Response): void {
  const uptime = process.uptime();
  const memoryUsage = process.memoryUsage();
  
  ResponseFormatter.success(res, {
    status: 'healthy',
    uptime: Math.floor(uptime),
    memory: {
      rss: Math.floor(memoryUsage.rss / 1024 / 1024),
      heapTotal: Math.floor(memoryUsage.heapTotal / 1024 / 1024),
      heapUsed: Math.floor(memoryUsage.heapUsed / 1024 / 1024),
      external: Math.floor(memoryUsage.external / 1024 / 1024)
    },
    timestamp: new Date().toISOString()
  });
}