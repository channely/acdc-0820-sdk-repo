/**
 * Tests for ExecutionEngine
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ExecutionEngine } from '../src/workflow/execution-engine';
import { OperatorRegistry } from '../src/registry/operator-registry';
import { Workflow, Dataset } from '../src/types/core';
import { ExecutionError } from '../src/types/errors';

describe('ExecutionEngine', () => {
  let engine: ExecutionEngine;
  let registry: OperatorRegistry;

  beforeEach(() => {
    registry = new OperatorRegistry();
    engine = new ExecutionEngine(registry);

    // Register test operators
    registry.register('input', {
      name: 'input',
      description: 'Input operator',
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

    registry.register('filter', {
      name: 'filter',
      description: 'Filter operator',
      inputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'object' } }
        }
      },
      outputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'object' } }
        }
      },
      execute: (dataset: Dataset, params: any) => {
        const { column, operator, value } = params;
        const filteredRows = dataset.rows.filter(row => {
          switch (operator) {
            case 'eq': return row[column] === value;
            case 'gt': return row[column] > value;
            case 'lt': return row[column] < value;
            default: return true;
          }
        });
        return {
          columns: dataset.columns,
          rows: filteredRows
        };
      }
    });

    registry.register('sort', {
      name: 'sort',
      description: 'Sort operator',
      inputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'object' } }
        }
      },
      outputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'object' } }
        }
      },
      execute: (dataset: Dataset, params: any) => {
        const { by, direction = 'asc' } = params;
        const sortedRows = [...dataset.rows].sort((a, b) => {
          const aVal = a[by];
          const bVal = b[by];
          if (direction === 'asc') {
            return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
          } else {
            return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
          }
        });
        return {
          columns: dataset.columns,
          rows: sortedRows
        };
      }
    });

    registry.register('output', {
      name: 'output',
      description: 'Output operator',
      inputSchema: {},
      outputSchema: {},
      execute: (input: any) => input
    });
  });

  describe('execute', () => {
    it('should execute a simple linear workflow', async () => {
      const testData: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 25 },
          { name: 'Bob', age: 30 },
          { name: 'Charlie', age: 20 }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: testData },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: ['data'],
            outputs: ['filtered']
          },
          {
            id: 'output',
            type: 'output',
            operator: 'output',
            params: {},
            inputs: ['filtered'],
            outputs: []
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' },
          { from: 'filter', to: 'output', fromPort: 'filtered', toPort: 'filtered' }
        ]
      };

      const result = await engine.execute(workflow, {});

      expect(result).toBeDefined();
      expect(result.columns).toEqual(['name', 'age']);
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].name).toBe('Bob');
    });

    it('should execute workflow with parallel branches', async () => {
      const testData: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 25 },
          { name: 'Bob', age: 30 },
          { name: 'Charlie', age: 20 }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: testData },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter1',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 20 },
            inputs: ['data'],
            outputs: ['filtered1']
          },
          {
            id: 'filter2',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'lt', value: 30 },
            inputs: ['data'],
            outputs: ['filtered2']
          }
        ],
        edges: [
          { from: 'input', to: 'filter1', fromPort: 'data', toPort: 'data' },
          { from: 'input', to: 'filter2', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});

      expect(result).toBeDefined();
      expect(result.filter1).toBeDefined();
      expect(result.filter2).toBeDefined();
      expect(result.filter1.rows).toHaveLength(2); // Alice and Bob
      expect(result.filter2.rows).toHaveLength(2); // Alice and Charlie
    });

    it('should execute workflow with chained operations', async () => {
      const testData: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Charlie', age: 20 },
          { name: 'Alice', age: 25 },
          { name: 'Bob', age: 30 }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: testData },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 20 },
            inputs: ['data'],
            outputs: ['filtered']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'name', direction: 'asc' },
            inputs: ['filtered'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' },
          { from: 'filter', to: 'sort', fromPort: 'filtered', toPort: 'filtered' }
        ]
      };

      const result = await engine.execute(workflow, {});

      expect(result).toBeDefined();
      expect(result.columns).toEqual(['name', 'age']);
      expect(result.rows).toHaveLength(2);
      expect(result.rows[0].name).toBe('Alice');
      expect(result.rows[1].name).toBe('Bob');
    });

    it('should handle workflow with external inputs', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: ['data'],
            outputs: ['filtered']
          }
        ],
        edges: []
      };

      const testData: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 25 },
          { name: 'Bob', age: 30 }
        ]
      };

      const result = await engine.execute(workflow, { data: testData });

      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].name).toBe('Bob');
    });

    it('should throw error for unknown operator', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'unknown',
            type: 'unknown',
            operator: 'nonexistent',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow(ExecutionError);
    });

    it('should handle operator execution errors', async () => {
      // Register a failing operator
      registry.register('failing', {
        name: 'failing',
        description: 'Always fails',
        inputSchema: {},
        outputSchema: {},
        execute: () => {
          throw new Error('Operator failed');
        }
      });

      const workflow: Workflow = {
        nodes: [
          {
            id: 'fail',
            type: 'failing',
            operator: 'failing',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow(ExecutionError);
    });

    it('should handle async operators', async () => {
      // Register an async operator
      registry.register('async', {
        name: 'async',
        description: 'Async operator',
        inputSchema: {},
        outputSchema: { type: 'string' },
        execute: async (input: any, params: any) => {
          await new Promise(resolve => setTimeout(resolve, 10));
          return 'async result';
        }
      });

      const workflow: Workflow = {
        nodes: [
          {
            id: 'async',
            type: 'async',
            operator: 'async',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBe('async result');
    });
  });

  describe('error handling', () => {
    it('should provide detailed error information', async () => {
      registry.register('failing', {
        name: 'failing',
        description: 'Always fails',
        inputSchema: {},
        outputSchema: {},
        execute: () => {
          throw new Error('Test error');
        }
      });

      const workflow: Workflow = {
        nodes: [
          {
            id: 'fail',
            type: 'failing',
            operator: 'failing',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      try {
        await engine.execute(workflow, {});
        expect.fail('Should have thrown an error');
      } catch (error) {
        expect(error).toBeInstanceOf(ExecutionError);
        expect(error.message).toContain('Workflow execution failed');
      }
    });

    it('should stop execution on node failure', async () => {
      registry.register('failing', {
        name: 'failing',
        description: 'Always fails',
        inputSchema: {},
        outputSchema: {},
        execute: () => {
          throw new Error('Test error');
        }
      });

      const workflow: Workflow = {
        nodes: [
          {
            id: 'fail',
            type: 'failing',
            operator: 'failing',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'after',
            type: 'output',
            operator: 'output',
            params: {},
            inputs: ['data'],
            outputs: []
          }
        ],
        edges: [
          { from: 'fail', to: 'after', fromPort: 'data', toPort: 'data' }
        ]
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow(ExecutionError);
    });
  });
});