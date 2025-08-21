/**
 * Tests for backend API server
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { ApiServer, createApiServer } from '../src/backend/api-server.js';
import { Dataset } from '../src/types/core.js';

describe('Backend API Server', () => {
  let server: ApiServer;
  let baseUrl: string;

  beforeAll(async () => {
    // Create server with test configuration
    server = createApiServer({
      port: 0, // Use random available port
      host: 'localhost'
    });

    await server.start();
    
    // Get the actual port assigned
    const address = (server as any).server.address();
    baseUrl = `http://localhost:${address.port}/api/v1`;
  });

  afterAll(async () => {
    if (server) {
      await server.stop();
    }
  });

  describe('Health and Info Endpoints', () => {
    it('should return health status', async () => {
      const response = await fetch(`${baseUrl}/health`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.status).toBe('healthy');
      expect(data.data).toHaveProperty('uptime');
      expect(data.data).toHaveProperty('memory');
    });

    it('should return API info', async () => {
      const response = await fetch(`${baseUrl}/info`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.name).toBe('JSON Data Processor SDK API');
      expect(data.data).toHaveProperty('endpoints');
    });
  });

  describe('Operators Endpoints', () => {
    it('should list all operators', async () => {
      const response = await fetch(`${baseUrl}/operators`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(Array.isArray(data.data.operators)).toBe(true);
      expect(data.data.operators.length).toBeGreaterThan(0);

      // Check operator structure
      const operator = data.data.operators[0];
      expect(operator).toHaveProperty('name');
      expect(operator).toHaveProperty('description');
      expect(operator).toHaveProperty('inputSchema');
      expect(operator).toHaveProperty('outputSchema');
    });

    it('should filter operators by search term', async () => {
      const response = await fetch(`${baseUrl}/operators?search=filter`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(Array.isArray(data.data.operators)).toBe(true);
      
      // Should contain filter operator
      const hasFilter = data.data.operators.some((op: any) => 
        op.name.toLowerCase().includes('filter') || 
        op.description.toLowerCase().includes('filter')
      );
      expect(hasFilter).toBe(true);
    });

    it('should get specific operator details', async () => {
      const response = await fetch(`${baseUrl}/operators/filter`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.name).toBe('filter');
      expect(data.data).toHaveProperty('description');
      expect(data.data).toHaveProperty('inputSchema');
      expect(data.data).toHaveProperty('outputSchema');
    });

    it('should return 404 for non-existent operator', async () => {
      const response = await fetch(`${baseUrl}/operators/nonexistent`);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.success).toBe(false);
      expect(data.error.code).toBe('NOT_FOUND');
    });
  });

  describe('Workflow Execution', () => {
    const testDataset: Dataset = {
      columns: ['name', 'age', 'city'],
      rows: [
        { name: 'Alice', age: 30, city: 'New York' },
        { name: 'Bob', age: 25, city: 'London' },
        { name: 'Charlie', age: 35, city: 'Paris' }
      ]
    };

    it('should execute a simple workflow', async () => {
      const workflow = {
        nodes: [
          {
            id: '1',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: '2',
            type: 'filter',
            operator: 'filter',
            params: {
              column: 'age',
              operator: 'gt',
              value: 25
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          {
            from: '1',
            to: '2',
            fromPort: 'data',
            toPort: 'data'
          }
        ]
      };

      const response = await fetch(`${baseUrl}/workflows/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          workflow,
          inputs: { '1': testDataset }
        })
      });

      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data).toHaveProperty('columns');
      expect(data.data).toHaveProperty('rows');
      expect(data.data.rows.length).toBe(2); // Alice and Charlie (age > 25)
      expect(data.metadata).toHaveProperty('executionTime');
      expect(data.metadata).toHaveProperty('nodeCount');
    });

    it('should execute workflow with options', async () => {
      const workflow = {
        nodes: [
          {
            id: '1',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: '2',
            type: 'sort',
            operator: 'sort',
            params: {
              by: 'age'
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          {
            from: '1',
            to: '2',
            fromPort: 'data',
            toPort: 'data'
          }
        ]
      };

      const response = await fetch(`${baseUrl}/workflows/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          workflow,
          inputs: { '1': testDataset },
          options: {
            enableCaching: true,
            enablePerformanceMonitoring: true
          }
        })
      });

      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.rows[0].age).toBe(25); // Bob should be first (youngest)
      expect(data.data.rows[2].age).toBe(35); // Charlie should be last (oldest)
    });

    it('should return error for invalid workflow', async () => {
      const invalidWorkflow = {
        nodes: [
          {
            id: '1',
            type: 'invalid',
            operator: 'nonexistent',
            params: {},
            inputs: [],
            outputs: ['data']
          }
        ],
        edges: []
      };

      const response = await fetch(`${baseUrl}/workflows/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          workflow: invalidWorkflow,
          inputs: {}
        })
      });

      const data = await response.json();

      expect(response.status).toBe(500);
      expect(data.success).toBe(false);
      expect(data.error).toHaveProperty('code');
      expect(data.error).toHaveProperty('message');
    });
  });

  describe('Workflow Validation', () => {
    it('should validate a correct workflow', async () => {
      const workflow = {
        nodes: [
          {
            id: '1',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: '2',
            type: 'filter',
            operator: 'filter',
            params: {
              column: 'age',
              operator: 'gt',
              value: 25
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          {
            from: '1',
            to: '2',
            fromPort: 'data',
            toPort: 'data'
          }
        ]
      };

      const response = await fetch(`${baseUrl}/workflows/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ workflow })
      });

      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.valid).toBe(true);
      expect(data.data.errors).toBeUndefined();
    });

    it('should detect invalid operators in workflow', async () => {
      const workflow = {
        nodes: [
          {
            id: '1',
            type: 'invalid',
            operator: 'nonexistent',
            params: {},
            inputs: [],
            outputs: ['data']
          }
        ],
        edges: []
      };

      const response = await fetch(`${baseUrl}/workflows/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ workflow })
      });

      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.valid).toBe(false);
      expect(Array.isArray(data.data.errors)).toBe(true);
      expect(data.data.errors.length).toBeGreaterThan(0);
      expect(data.data.errors[0].type).toBe('operator');
    });
  });

  describe('Performance Endpoints', () => {
    it('should return performance statistics', async () => {
      const response = await fetch(`${baseUrl}/performance/stats`);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data).toHaveProperty('performance');
      expect(data.data).toHaveProperty('cache');
      expect(data.data).toHaveProperty('memory');
    });

    it('should clear performance cache', async () => {
      const response = await fetch(`${baseUrl}/performance/cache`, {
        method: 'DELETE'
      });
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.data.message).toContain('cache cleared');
    });
  });

  describe('Error Handling', () => {
    it('should return 400 for invalid JSON', async () => {
      const response = await fetch(`${baseUrl}/workflows/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: 'invalid json'
      });

      expect(response.status).toBe(400);
    });

    it('should return 400 for missing required fields', async () => {
      const response = await fetch(`${baseUrl}/workflows/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          // Missing workflow and inputs
        })
      });

      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.success).toBe(false);
      expect(data.error.code).toBe('VALIDATION_ERROR');
    });

    it('should return 404 for non-existent endpoints', async () => {
      const response = await fetch(`${baseUrl}/nonexistent`);
      const data = await response.json();

      expect(response.status).toBe(404);
      expect(data.success).toBe(false);
      expect(data.error.code).toBe('NOT_FOUND');
    });

    it('should include request ID in error responses', async () => {
      const response = await fetch(`${baseUrl}/nonexistent`);
      const data = await response.json();

      expect(data.error).toHaveProperty('requestId');
      expect(typeof data.error.requestId).toBe('string');
      expect(data.error.requestId.length).toBeGreaterThan(0);
    });
  });
});