/**
 * Simple tests for backend API server functionality
 */

import { describe, it, expect } from 'vitest';
import { ResponseFormatter } from '../src/backend/response-formatter.js';
import { RequestValidator, schemas } from '../src/backend/validation.js';

describe('Backend API Components', () => {
  describe('Response Formatter', () => {
    it('should create success response structure', () => {
      const mockRes = {
        status: (code: number) => mockRes,
        json: (data: any) => {
          expect(data.success).toBe(true);
          expect(data.data).toBe('test data');
          expect(data.metadata).toHaveProperty('timestamp');
          return mockRes;
        },
        req: { requestId: 'test-123' }
      } as any;

      ResponseFormatter.success(mockRes, 'test data');
    });

    it('should create error response structure', () => {
      const mockRes = {
        status: (code: number) => mockRes,
        json: (data: any) => {
          expect(data.success).toBe(false);
          expect(data.error).toHaveProperty('code');
          expect(data.error).toHaveProperty('message');
          expect(data.error).toHaveProperty('timestamp');
          return mockRes;
        },
        req: { requestId: 'test-123' }
      } as any;

      ResponseFormatter.error(mockRes, new Error('Test error'));
    });
  });

  describe('Request Validator', () => {
    it('should create validator instance', () => {
      const validator = new RequestValidator();
      expect(validator).toBeDefined();
    });

    it('should have validation schemas', () => {
      expect(schemas.executeWorkflow).toBeDefined();
      expect(schemas.validateWorkflow).toBeDefined();
      expect(schemas.listOperators).toBeDefined();
    });

    it('should validate workflow execution schema structure', () => {
      const schema = schemas.executeWorkflow;
      expect(schema.type).toBe('object');
      expect(schema.required).toContain('workflow');
      expect(schema.required).toContain('inputs');
      expect(schema.properties).toHaveProperty('workflow');
      expect(schema.properties).toHaveProperty('inputs');
      expect(schema.properties).toHaveProperty('options');
    });
  });

  describe('API Types', () => {
    it('should have proper type definitions', async () => {
      // Import types to ensure they compile
      const { ExecuteWorkflowRequest, ExecuteWorkflowResponse } = await import('../src/backend/types.js');
      
      // Basic type structure test
      const request: Partial<ExecuteWorkflowRequest> = {
        workflow: {
          nodes: [],
          edges: []
        },
        inputs: {}
      };

      expect(request.workflow).toBeDefined();
      expect(request.inputs).toBeDefined();
    });
  });
});