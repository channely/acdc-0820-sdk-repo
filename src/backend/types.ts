/**
 * Backend API types and interfaces
 */

import { Request, Response } from 'express';
import { Workflow } from '../types/core.js';

/**
 * API request for workflow execution
 */
export interface ExecuteWorkflowRequest {
  workflow: Workflow;
  inputs: Record<string, any>;
  options?: {
    enableCaching?: boolean;
    enablePerformanceMonitoring?: boolean;
    enableStreaming?: boolean;
    maxCacheSize?: number;
    cacheTTL?: number;
    streamingChunkSize?: number;
    maxMemoryUsage?: number;
  };
}

/**
 * API response for workflow execution
 */
export interface ExecuteWorkflowResponse {
  success: boolean;
  data?: any;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  metadata?: {
    executionTime: number;
    nodeCount: number;
    cacheHits?: number;
    memoryUsage?: number;
  };
}

/**
 * API request for workflow validation
 */
export interface ValidateWorkflowRequest {
  workflow: Workflow;
}

/**
 * API response for workflow validation
 */
export interface ValidateWorkflowResponse {
  success: boolean;
  valid: boolean;
  errors?: Array<{
    nodeId: string;
    message: string;
    type: 'validation' | 'dependency' | 'operator';
  }>;
}

/**
 * API request for operator listing
 */
export interface ListOperatorsRequest {
  category?: string;
  search?: string;
}

/**
 * API response for operator listing
 */
export interface ListOperatorsResponse {
  success: boolean;
  operators: Array<{
    name: string;
    description: string;
    category: string;
    inputSchema: any;
    outputSchema: any;
    parameters?: any;
  }>;
}

/**
 * Extended Express Request with typed body
 */
export interface TypedRequest<T = any> extends Request {
  body: T;
}

/**
 * Extended Express Response with typed JSON method
 */
export interface TypedResponse<T = any> extends Response {
  json(body: T): this;
}

/**
 * API error response
 */
export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
    timestamp: string;
    requestId?: string;
  };
}

/**
 * API success response
 */
export interface ApiSuccessResponse<T = any> {
  success: true;
  data: T;
  metadata?: {
    timestamp: string;
    requestId?: string;
    executionTime?: number;
    [key: string]: any;
  };
}

/**
 * Generic API response
 */
export type ApiResponse<T = any> = ApiSuccessResponse<T> | ApiErrorResponse;

/**
 * Request context for middleware
 */
export interface RequestContext {
  requestId: string;
  startTime: number;
  userId?: string;
  sessionId?: string;
}

/**
 * Rate limiting configuration
 */
export interface RateLimitConfig {
  windowMs: number;
  max: number;
  message?: string;
  standardHeaders?: boolean;
  legacyHeaders?: boolean;
}

/**
 * Server configuration
 */
export interface ServerConfig {
  port: number;
  host?: string;
  cors?: {
    origin?: string | string[] | boolean;
    credentials?: boolean;
    methods?: string[];
    allowedHeaders?: string[];
  };
  rateLimit?: RateLimitConfig;
  compression?: boolean;
  helmet?: boolean;
  bodyLimit?: string;
  timeout?: number;
}