/**
 * Integration tests for frontend-backend communication
 * Tests the complete flow from frontend workflow editor to backend execution
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { ApiServer, createApiServer } from '../../src/backend/api-server';
import { WorkflowEditorAdapter } from '../../src/frontend/workflow-adapter';
import { OperatorRegistry } from '../../src/registry/operator-registry';
import { ExecutionEngine } from '../../src/workflow/execution-engine';
import { DataValidator } from '../../src/validation/validator';
import { WorkflowParser } from '../../src/workflow/workflow-parser';
import { registerBuiltInOperators } from '../../src/operators/built-in';
import { Workflow, Dataset } from '../../src/types/core';

describe('Frontend-Backend Integration Tests', () => {
  let server: ApiServer;
  let baseUrl: string;
  let frontendAdapter: WorkflowEditorAdapter;
  let registry: OperatorRegistry;
  let engine: ExecutionEngine;

  beforeAll(async () => {
    // Start backend server
    server = createApiServer({
      port: 0, // Use random available port
      host: 'localhost'
    });

    await server.start();
    
    // Get the actual port assigned
    const address = (server as any).server.address();
    baseUrl = `http://localhost:${address.port}/api/v1`;

    // Setup frontend components
    const validator = new DataValidator();
    const parser = new WorkflowParser(validator);
    registry = new OperatorRegistry(validator);
    engine = new ExecutionEngine(registry, parser, validator);
    frontendAdapter = new WorkflowEditorAdapter(registry, engine);

    // Register built-in operators
    registerBuiltInOperators(registry);

    // Register input operator for testing
    registry.register('input', {
      name: 'input',
      description: 'Input operator for testing',
      inputSchema: {},
      outputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'object' } }
        }
      },
      execute: (input: any, params: any) => {
        return params.data || input;
      }
    });
  });

  afterAll(async () => {
    if (server) {
      await server.stop();
    }
  });

  describe('Workflow Creation and Validation Flow', () => {
    it('should create workflow in frontend and validate via backend', async () => {
      // 1. Get operator metadata from frontend
      const operatorPalette = frontendAdapter.getOperatorPalette();
      expect(operatorPalette).toHaveProperty('Data Processing');
      expect(operatorPalette['Data Processing']).toContain('filter');

      // 2. Create workflow using frontend adapter
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input-1',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter-1',
            type: 'filter',
            operator: 'filter',
            params: {
              column: 'age',
              operator: 'gt',
              value: 25
            },
            inputs: ['data'],
            outputs: ['filtered']
          }
        ],
        edges: [
          {
            from: 'input-1',
            to: 'filter-1',
            fromPort: 'data',
            toPort: 'data'
          }
        ]
      };

      // 3. Validate workflow locally in frontend
      const frontendValidation = frontendAdapter.validateWorkflow(workflow);
      expect(frontendValidation.valid).toBe(true);

      // 4. Validate workflow via backend API
      const response = await fetch(`${baseUrl}/workflows/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ workflow })
      });

      const backendValidation = await response.json();
      expect(response.status).toBe(200);
      expect(backendValidation.success).toBe(true);
      expect(backendValidation.data.valid).toBe(true);

      // Both validations should agree
      expect(frontendValidation.valid).toBe(backendValidation.data.valid);
    });

    it('should detect validation errors consistently', async () => {
      // Create invalid workflow
      const invalidWorkflow: Workflow = {
        nodes: [
          {
            id: 'invalid-1',
            type: 'nonexistent',
            operator: 'nonexistent-operator',
            params: {},
            inputs: [],
            outputs: ['data']
          }
        ],
        edges: []
      };

      // Frontend validation
      const frontendValidation = frontendAdapter.validateWorkflow(invalidWorkflow);
      expect(frontendValidation.valid).toBe(false);
      expect(frontendValidation.errors.length).toBeGreaterThan(0);

      // Backend validation
      const response = await fetch(`${baseUrl}/workflows/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ workflow: invalidWorkflow })
      });

      const backendValidation = await response.json();
      expect(backendValidation.data.valid).toBe(false);
      expect(backendValidation.data.errors.length).toBeGreaterThan(0);

      // Both should detect the same type of error
      expect(frontendValidation.valid).toBe(backendValidation.data.valid);
    });
  });

  describe('Workflow Execution Flow', () => {
    const testDataset: Dataset = {
      columns: ['name', 'age', 'department', 'salary'],
      rows: [
        { name: 'Alice', age: 30, department: 'Engineering', salary: 80000 },
        { name: 'Bob', age: 25, department: 'Marketing', salary: 60000 },
        { name: 'Charlie', age: 35, department: 'Engineering', salary: 90000 },
        { name: 'Diana', age: 28, department: 'Sales', salary: 70000 },
        { name: 'Eve', age: 32, department: 'Engineering', salary: 85000 }
      ]
    };

    it('should execute workflow created in frontend via backend', async () => {
      // 1. Create workflow in frontend
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input-1',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter-1',
            type: 'filter',
            operator: 'filter',
            params: {
              column: 'department',
              operator: 'eq',
              value: 'Engineering'
            },
            inputs: ['data'],
            outputs: ['engineers']
          },
          {
            id: 'sort-1',
            type: 'sort',
            operator: 'sort',
            params: {
              by: 'salary',
              direction: 'desc'
            },
            inputs: ['engineers'],
            outputs: ['sorted-engineers']
          }
        ],
        edges: [
          { from: 'input-1', to: 'filter-1', fromPort: 'data', toPort: 'data' },
          { from: 'filter-1', to: 'sort-1', fromPort: 'engineers', toPort: 'engineers' }
        ]
      };

      // 2. Export workflow from frontend
      const exportedWorkflow = frontendAdapter.exportWorkflow(workflow, 'json');
      const parsedWorkflow = JSON.parse(exportedWorkflow);

      // 3. Execute via backend API
      const response = await fetch(`${baseUrl}/workflows/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          workflow: parsedWorkflow,
          inputs: { 'input-1': testDataset }
        })
      });

      const result = await response.json();

      expect(response.status).toBe(200);
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data.rows).toHaveLength(3); // 3 engineers
      
      // Should be sorted by salary descending
      expect(result.data.rows[0].salary).toBe(90000); // Charlie
      expect(result.data.rows[1].salary).toBe(85000); // Eve
      expect(result.data.rows[2].salary).toBe(80000); // Alice
    });

    it('should handle complex workflow with multiple data transformations', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input-1',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'rename-1',
            type: 'renameColumns',
            operator: 'renameColumns',
            params: {
              mapping: {
                'name': 'employee_name',
                'department': 'dept'
              }
            },
            inputs: ['data'],
            outputs: ['renamed']
          },
          {
            id: 'js-1',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                const result = {
                  columns: [...input.columns, 'salary_grade'],
                  rows: input.rows.map(row => ({
                    ...row,
                    salary_grade: row.salary >= 80000 ? 'Senior' : 'Junior'
                  }))
                };
                return result;
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['renamed'],
            outputs: ['with-grades']
          },
          {
            id: 'group-1',
            type: 'group',
            operator: 'group',
            params: {
              by: ['dept', 'salary_grade'],
              aggregations: [
                { column: 'salary', function: 'avg', alias: 'avg_salary' },
                { column: 'employee_name', function: 'count', alias: 'employee_count' }
              ]
            },
            inputs: ['with-grades'],
            outputs: ['summary']
          }
        ],
        edges: [
          { from: 'input-1', to: 'rename-1', fromPort: 'data', toPort: 'data' },
          { from: 'rename-1', to: 'js-1', fromPort: 'renamed', toPort: 'renamed' },
          { from: 'js-1', to: 'group-1', fromPort: 'with-grades', toPort: 'with-grades' }
        ]
      };

      const response = await fetch(`${baseUrl}/workflows/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          workflow,
          inputs: { 'input-1': testDataset }
        })
      });

      const result = await response.json();

      expect(response.status).toBe(200);
      expect(result.success).toBe(true);
      expect(result.data.columns).toContain('dept');
      expect(result.data.columns).toContain('salary_grade');
      expect(result.data.columns).toContain('avg_salary');
      expect(result.data.columns).toContain('employee_count');
      
      // Should have grouped by department and salary grade
      const engineeringSenior = result.data.rows.find((row: any) => 
        row.dept === 'Engineering' && row.salary_grade === 'Senior'
      );
      expect(engineeringSenior).toBeDefined();
      expect(engineeringSenior.employee_count).toBeGreaterThan(0);
    });
  });

  describe('Operator Metadata Synchronization', () => {
    it('should have consistent operator metadata between frontend and backend', async () => {
      // Get operators from frontend
      const frontendOperators = frontendAdapter.getOperatorPalette();
      const frontendOperatorNames = Object.values(frontendOperators)
        .flat()
        .sort();

      // Get operators from backend
      const response = await fetch(`${baseUrl}/operators`);
      const backendData = await response.json();
      const backendOperatorNames = backendData.data.operators
        .map((op: any) => op.name)
        .sort();

      // Should have the same operators
      expect(frontendOperatorNames).toEqual(backendOperatorNames);
    });

    it('should have consistent operator schemas', async () => {
      const operatorName = 'filter';

      // Get schema from frontend
      const frontendMetadata = frontendAdapter.getOperatorMetadata(operatorName);
      const frontendSchema = frontendAdapter.getNodeConfigSchema(operatorName);

      // Get schema from backend
      const response = await fetch(`${baseUrl}/operators/${operatorName}`);
      const backendData = await response.json();

      expect(response.status).toBe(200);
      expect(backendData.success).toBe(true);

      // Compare basic metadata
      expect(frontendMetadata.name).toBe(backendData.data.name);
      expect(frontendMetadata.description).toBe(backendData.data.description);

      // Input/output schemas should be consistent
      expect(frontendSchema.operatorSchema.inputSchema).toEqual(backendData.data.inputSchema);
      expect(frontendSchema.operatorSchema.outputSchema).toEqual(backendData.data.outputSchema);
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle network errors gracefully', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'test',
            type: 'filter',
            operator: 'filter',
            params: { column: 'test', operator: 'eq', value: 'test' },
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      // Try to connect to non-existent endpoint
      try {
        const response = await fetch('http://localhost:99999/api/v1/workflows/execute', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ workflow, inputs: {} })
        });
        
        // Should not reach here
        expect.fail('Should have thrown a network error');
      } catch (error) {
        expect(error).toBeDefined();
        // Frontend should handle network errors appropriately
      }
    });

    it('should handle backend validation errors', async () => {
      const invalidWorkflow = {
        nodes: [
          {
            id: 'invalid',
            type: 'filter',
            operator: 'filter',
            params: {
              column: '', // Invalid empty column
              operator: 'invalid_op', // Invalid operator
              value: null // Invalid value
            },
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      const response = await fetch(`${baseUrl}/workflows/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ workflow: invalidWorkflow })
      });

      const result = await response.json();

      expect(response.status).toBe(200);
      expect(result.success).toBe(true);
      expect(result.data.valid).toBe(false);
      expect(result.data.errors).toBeDefined();
      expect(result.data.errors.length).toBeGreaterThan(0);

      // Errors should be detailed and actionable
      result.data.errors.forEach((error: any) => {
        expect(error).toHaveProperty('type');
        expect(error).toHaveProperty('message');
        expect(error).toHaveProperty('nodeId');
      });
    });

    it('should handle execution errors with proper error reporting', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input-1',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'js-error',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: 'throw new Error("Intentional error for testing");',
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input-1', to: 'js-error', fromPort: 'data', toPort: 'data' }
        ]
      };

      const response = await fetch(`${baseUrl}/workflows/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          workflow,
          inputs: { 'input-1': { columns: ['test'], rows: [{ test: 'value' }] } }
        })
      });

      const result = await response.json();

      expect(response.status).toBe(500);
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error.message).toContain('Intentional error for testing');
      expect(result.error).toHaveProperty('code');
      expect(result.error).toHaveProperty('requestId');
    });
  });

  describe('Performance and Caching', () => {
    it('should utilize backend caching for repeated executions', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input-1',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'sort-1',
            type: 'sort',
            operator: 'sort',
            params: { by: 'name' },
            inputs: ['data'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input-1', to: 'sort-1', fromPort: 'data', toPort: 'data' }
        ]
      };

      const testData = {
        columns: ['name', 'value'],
        rows: [
          { name: 'Charlie', value: 3 },
          { name: 'Alice', value: 1 },
          { name: 'Bob', value: 2 }
        ]
      };

      // First execution
      const response1 = await fetch(`${baseUrl}/workflows/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          workflow,
          inputs: { 'input-1': testData },
          options: { enableCaching: true }
        })
      });

      const result1 = await response1.json();
      const executionTime1 = result1.metadata.executionTime;

      // Second execution (should use cache)
      const response2 = await fetch(`${baseUrl}/workflows/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          workflow,
          inputs: { 'input-1': testData },
          options: { enableCaching: true }
        })
      });

      const result2 = await response2.json();
      const executionTime2 = result2.metadata.executionTime;

      expect(response1.status).toBe(200);
      expect(response2.status).toBe(200);
      expect(result1.data).toEqual(result2.data);
      
      // Second execution should be faster due to caching
      expect(executionTime2).toBeLessThanOrEqual(executionTime1);
    });

    it('should provide performance statistics', async () => {
      const response = await fetch(`${baseUrl}/performance/stats`);
      const result = await response.json();

      expect(response.status).toBe(200);
      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('performance');
      expect(result.data).toHaveProperty('cache');
      expect(result.data).toHaveProperty('memory');
    });
  });
});