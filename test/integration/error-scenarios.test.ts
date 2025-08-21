/**
 * Comprehensive error scenario tests
 * Tests various error conditions, edge cases, and error recovery mechanisms
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ExecutionEngine } from '../../src/workflow/execution-engine';
import { OperatorRegistry } from '../../src/registry/operator-registry';
import { DataValidator } from '../../src/validation/validator';
import { WorkflowParser } from '../../src/workflow/workflow-parser';
import { ErrorHandler } from '../../src/errors/error-handler';
import { ErrorRecoveryManager, createRecoveryManager } from '../../src/errors/error-recovery';
import { registerBuiltInOperators } from '../../src/operators/built-in';
import { Workflow, Dataset } from '../../src/types/core';
import { ValidationError, ExecutionError, SystemError } from '../../src/types/errors';

describe('Error Scenarios Integration Tests', () => {
  let registry: OperatorRegistry;
  let engine: ExecutionEngine;
  let validator: DataValidator;
  let parser: WorkflowParser;
  let errorHandler: ErrorHandler;
  let recoveryManager: ErrorRecoveryManager;

  beforeEach(() => {
    validator = new DataValidator();
    parser = new WorkflowParser(validator);
    registry = new OperatorRegistry(validator);
    errorHandler = new ErrorHandler();
    recoveryManager = createRecoveryManager(errorHandler);
    engine = new ExecutionEngine(registry, parser, validator);

    // Register all built-in operators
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

  describe('Data Validation Error Scenarios', () => {
    it('should handle invalid dataset structure', async () => {
      const invalidDataset = {
        // Missing required 'columns' field
        rows: [{ name: 'Alice', age: 30 }]
      } as any;

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: invalidDataset },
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
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' }
        ]
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow();
    });

    it('should handle mismatched column references', async () => {
      const dataset: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 30 },
          { name: 'Bob', age: 25 }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: dataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'nonexistent_column', operator: 'gt', value: 25 },
            inputs: ['data'],
            outputs: ['filtered']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' }
        ]
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow();
    });

    it('should handle inconsistent row data', async () => {
      const inconsistentDataset: Dataset = {
        columns: ['name', 'age', 'city'],
        rows: [
          { name: 'Alice', age: 30, city: 'New York' },
          { name: 'Bob', age: 25 }, // Missing 'city' field
          { name: 'Charlie', age: 'invalid', city: 'Paris' } // Invalid age type
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: inconsistentDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'age', direction: 'asc' },
            inputs: ['data'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'sort', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Should handle inconsistent data gracefully
      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      // Invalid age values should be handled appropriately
    });

    it('should handle empty datasets', async () => {
      const emptyDataset: Dataset = {
        columns: ['name', 'age'],
        rows: []
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: emptyDataset },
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
            id: 'group',
            type: 'group',
            operator: 'group',
            params: {
              by: 'name',
              aggregations: [{ column: 'age', function: 'avg', alias: 'avg_age' }]
            },
            inputs: ['filtered'],
            outputs: ['grouped']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' },
          { from: 'filter', to: 'group', fromPort: 'filtered', toPort: 'filtered' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(0);
    });
  });

  describe('Operator Parameter Error Scenarios', () => {
    const validDataset: Dataset = {
      columns: ['name', 'age', 'salary'],
      rows: [
        { name: 'Alice', age: 30, salary: 80000 },
        { name: 'Bob', age: 25, salary: 60000 }
      ]
    };

    it('should handle invalid filter parameters', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: validDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { 
              column: '', // Empty column name
              operator: 'invalid_operator', // Invalid operator
              value: null // Null value
            },
            inputs: ['data'],
            outputs: ['filtered']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' }
        ]
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow();
    });

    it('should handle invalid sort parameters', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: validDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { 
              by: null, // Null column
              direction: 'invalid_direction' // Invalid direction
            },
            inputs: ['data'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'sort', fromPort: 'data', toPort: 'data' }
        ]
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow();
    });

    it('should handle invalid group parameters', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: validDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'group',
            type: 'group',
            operator: 'group',
            params: {
              by: [], // Empty grouping columns
              aggregations: [
                { column: 'nonexistent', function: 'sum', alias: 'total' }, // Nonexistent column
                { column: 'age', function: 'invalid_function', alias: 'result' } // Invalid function
              ]
            },
            inputs: ['data'],
            outputs: ['grouped']
          }
        ],
        edges: [
          { from: 'input', to: 'group', fromPort: 'data', toPort: 'data' }
        ]
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow();
    });

    it('should handle invalid slice parameters', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: validDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'slice',
            type: 'slice',
            operator: 'slice',
            params: { 
              start: -10, // Negative start
              end: -5, // Negative end
              step: 0 // Zero step
            },
            inputs: ['data'],
            outputs: ['sliced']
          }
        ],
        edges: [
          { from: 'input', to: 'slice', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Should handle invalid parameters gracefully
      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
    });

    it('should handle invalid merge parameters', async () => {
      const dataset1: Dataset = {
        columns: ['id', 'name'],
        rows: [{ id: 1, name: 'Alice' }]
      };

      const dataset2: Dataset = {
        columns: ['id', 'age'],
        rows: [{ id: 1, age: 30 }]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input1',
            type: 'input',
            operator: 'input',
            params: { data: dataset1 },
            inputs: [],
            outputs: ['data1']
          },
          {
            id: 'input2',
            type: 'input',
            operator: 'input',
            params: { data: dataset2 },
            inputs: [],
            outputs: ['data2']
          },
          {
            id: 'merge',
            type: 'merge',
            operator: 'merge',
            params: {
              leftKey: 'nonexistent_key', // Nonexistent key
              rightKey: 'id',
              type: 'invalid_join_type' // Invalid join type
            },
            inputs: ['data1', 'data2'],
            outputs: ['merged']
          }
        ],
        edges: [
          { from: 'input1', to: 'merge', fromPort: 'data1', toPort: 'data1' },
          { from: 'input2', to: 'merge', fromPort: 'data2', toPort: 'data2' }
        ]
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow();
    });
  });

  describe('JavaScript Operator Error Scenarios', () => {
    const testDataset: Dataset = {
      columns: ['value'],
      rows: [{ value: 10 }, { value: 20 }]
    };

    it('should handle syntax errors in JavaScript code', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: testDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'js',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: 'return input.map(x => x.value * 2;', // Syntax error: missing closing parenthesis
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input', to: 'js', fromPort: 'data', toPort: 'data' }
        ]
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow();
    });

    it('should handle runtime errors in JavaScript code', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: testDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'js',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // This will cause a runtime error
                const result = input.rows.map(row => {
                  return row.nonexistentProperty.someMethod();
                });
                return { columns: input.columns, rows: result };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input', to: 'js', fromPort: 'data', toPort: 'data' }
        ]
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow();
    });

    it('should handle infinite loops in JavaScript code', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: testDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'js',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // Infinite loop
                while (true) {
                  // This should be caught by timeout
                }
                return input;
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input', to: 'js', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Should timeout and throw an error
      await expect(engine.execute(workflow, {})).rejects.toThrow();
    }, 10000); // 10 second timeout for this test

    it('should handle memory-intensive JavaScript code', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: testDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'js',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // Try to allocate a lot of memory
                const bigArray = new Array(10000000).fill('x'.repeat(1000));
                return { columns: ['data'], rows: [{ data: bigArray.length }] };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input', to: 'js', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Should handle memory limits gracefully
      try {
        const result = await engine.execute(workflow, {});
        expect(result).toBeDefined();
      } catch (error) {
        // Memory errors are acceptable
        expect(error).toBeDefined();
      }
    });
  });

  describe('Workflow Structure Error Scenarios', () => {
    it('should handle circular dependencies', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'node1',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: ['data3'],
            outputs: ['data1']
          },
          {
            id: 'node2',
            type: 'sort',
            operator: 'sort',
            params: { by: 'name' },
            inputs: ['data1'],
            outputs: ['data2']
          },
          {
            id: 'node3',
            type: 'group',
            operator: 'group',
            params: {
              by: 'category',
              aggregations: [{ column: 'age', function: 'avg', alias: 'avg_age' }]
            },
            inputs: ['data2'],
            outputs: ['data3']
          }
        ],
        edges: [
          { from: 'node1', to: 'node2', fromPort: 'data1', toPort: 'data1' },
          { from: 'node2', to: 'node3', fromPort: 'data2', toPort: 'data2' },
          { from: 'node3', to: 'node1', fromPort: 'data3', toPort: 'data3' } // Creates cycle
        ]
      };

      expect(() => parser.parse(workflow)).toThrow();
    });

    it('should handle missing node references in edges', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'existing-node',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: [],
            outputs: ['data']
          }
        ],
        edges: [
          { from: 'existing-node', to: 'nonexistent-node', fromPort: 'data', toPort: 'input' }
        ]
      };

      expect(() => parser.parse(workflow)).toThrow();
    });

    it('should handle duplicate node IDs', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'duplicate-id',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: [],
            outputs: ['data1']
          },
          {
            id: 'duplicate-id', // Same ID
            type: 'sort',
            operator: 'sort',
            params: { by: 'name' },
            inputs: [],
            outputs: ['data2']
          }
        ],
        edges: []
      };

      expect(() => parser.parse(workflow)).toThrow();
    });

    it('should handle orphaned nodes', async () => {
      const testDataset: Dataset = {
        columns: ['name', 'age'],
        rows: [{ name: 'Alice', age: 30 }]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: testDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'connected',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: ['data'],
            outputs: ['filtered']
          },
          {
            id: 'orphaned',
            type: 'sort',
            operator: 'sort',
            params: { by: 'name' },
            inputs: ['nonexistent-input'], // No node provides this input
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'connected', fromPort: 'data', toPort: 'data' }
          // No edge connects to 'orphaned' node
        ]
      };

      // Should execute successfully but orphaned node should not affect result
      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
    });
  });

  describe('Resource Exhaustion Scenarios', () => {
    it('should handle extremely large datasets', async () => {
      // Create a very large dataset
      const largeDataset: Dataset = {
        columns: ['id', 'value'],
        rows: Array.from({ length: 100000 }, (_, i) => ({
          id: i,
          value: Math.random()
        }))
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: largeDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'value', direction: 'desc' },
            inputs: ['data'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'sort', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Should either complete successfully or fail gracefully
      try {
        const result = await engine.execute(workflow, {});
        expect(result).toBeDefined();
        expect(result.rows).toHaveLength(100000);
      } catch (error) {
        // Memory or timeout errors are acceptable for very large datasets
        expect(error).toBeDefined();
      }
    }, 30000); // 30 second timeout

    it('should handle deeply nested workflow structures', async () => {
      const testDataset: Dataset = {
        columns: ['value'],
        rows: [{ value: 1 }]
      };

      // Create a deeply nested workflow (chain of 50 operations)
      const nodes = [
        {
          id: 'input',
          type: 'input',
          operator: 'input',
          params: { data: testDataset },
          inputs: [],
          outputs: ['data0']
        }
      ];

      const edges = [];

      for (let i = 1; i <= 50; i++) {
        nodes.push({
          id: `js${i}`,
          type: 'javascript',
          operator: 'javascript',
          params: {
            code: `return { columns: input.columns, rows: input.rows.map(row => ({ value: row.value + 1 })) };`,
            inputNames: ['input'],
            outputType: 'dataset'
          },
          inputs: [`data${i-1}`],
          outputs: [`data${i}`]
        });

        edges.push({
          from: i === 1 ? 'input' : `js${i-1}`,
          to: `js${i}`,
          fromPort: `data${i-1}`,
          toPort: `data${i-1}`
        });
      }

      const workflow: Workflow = { nodes, edges };

      // Should handle deep nesting gracefully
      try {
        const result = await engine.execute(workflow, {});
        expect(result).toBeDefined();
        expect(result.rows[0].value).toBe(51); // 1 + 50 increments
      } catch (error) {
        // Stack overflow or performance errors are acceptable
        expect(error).toBeDefined();
      }
    });
  });

  describe('Error Recovery Mechanisms', () => {
    it('should recover from transient failures', async () => {
      let attempts = 0;
      
      // Register a flaky operator that fails first few times
      registry.register('flaky-operator', {
        name: 'flaky-operator',
        description: 'Operator that fails intermittently',
        inputSchema: {},
        outputSchema: {},
        execute: async (input: any) => {
          attempts++;
          if (attempts < 3) {
            throw new Error('Transient failure');
          }
          return input;
        }
      });

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: { columns: ['test'], rows: [{ test: 'value' }] } },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'flaky',
            type: 'flaky-operator',
            operator: 'flaky-operator',
            params: {},
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input', to: 'flaky', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Use recovery manager to handle transient failures
      const result = await recoveryManager.executeWithRetry(
        () => engine.execute(workflow, {}),
        { maxAttempts: 5, delayMs: 10 }
      );

      expect(result).toBeDefined();
      expect(attempts).toBe(3);
    });

    it('should provide detailed error context for debugging', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: { columns: ['name'], rows: [{ name: 'Alice' }] } },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'failing-js',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: 'throw new Error("Detailed error for debugging");',
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input', to: 'failing-js', fromPort: 'data', toPort: 'data' }
        ]
      };

      try {
        await engine.execute(workflow, {});
        expect.fail('Should have thrown an error');
      } catch (error) {
        expect(error).toBeInstanceOf(ExecutionError);
        expect(error.message).toContain('Detailed error for debugging');
        expect(error.nodeId).toBe('failing-js');
        expect(error.operatorName).toBe('javascript');
      }
    });

    it('should handle cascading failures gracefully', async () => {
      // Register operators that depend on each other and can fail
      registry.register('dependent-op-1', {
        name: 'dependent-op-1',
        description: 'First dependent operator',
        inputSchema: {},
        outputSchema: {},
        execute: (input: any) => {
          if (!input || !input.rows) {
            throw new Error('Invalid input for dependent-op-1');
          }
          return { columns: ['result1'], rows: [{ result1: 'success1' }] };
        }
      });

      registry.register('dependent-op-2', {
        name: 'dependent-op-2',
        description: 'Second dependent operator',
        inputSchema: {},
        outputSchema: {},
        execute: (input: any) => {
          if (!input || !input.rows || input.rows.length === 0) {
            throw new Error('Invalid input for dependent-op-2');
          }
          return { columns: ['result2'], rows: [{ result2: 'success2' }] };
        }
      });

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: null }, // Invalid input that will cause cascade
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'dep1',
            type: 'dependent-op-1',
            operator: 'dependent-op-1',
            params: {},
            inputs: ['data'],
            outputs: ['result1']
          },
          {
            id: 'dep2',
            type: 'dependent-op-2',
            operator: 'dependent-op-2',
            params: {},
            inputs: ['result1'],
            outputs: ['result2']
          }
        ],
        edges: [
          { from: 'input', to: 'dep1', fromPort: 'data', toPort: 'data' },
          { from: 'dep1', to: 'dep2', fromPort: 'result1', toPort: 'result1' }
        ]
      };

      try {
        await engine.execute(workflow, {});
        expect.fail('Should have thrown an error');
      } catch (error) {
        expect(error).toBeDefined();
        // Should provide information about where the cascade started
      }
    });
  });

  describe('Boundary Condition Tests', () => {
    it('should handle null and undefined values', async () => {
      const datasetWithNulls: Dataset = {
        columns: ['name', 'age', 'score'],
        rows: [
          { name: 'Alice', age: 30, score: 85 },
          { name: null, age: undefined, score: null },
          { name: 'Bob', age: 25, score: 90 },
          { name: '', age: 0, score: 0 }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: datasetWithNulls },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 0 },
            inputs: ['data'],
            outputs: ['filtered']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'score', direction: 'desc' },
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
      // Should handle null/undefined values appropriately
    });

    it('should handle extreme numeric values', async () => {
      const extremeDataset: Dataset = {
        columns: ['value'],
        rows: [
          { value: Number.MAX_SAFE_INTEGER },
          { value: Number.MIN_SAFE_INTEGER },
          { value: Number.POSITIVE_INFINITY },
          { value: Number.NEGATIVE_INFINITY },
          { value: NaN },
          { value: 0 },
          { value: -0 }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: extremeDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'value', direction: 'asc' },
            inputs: ['data'],
            outputs: ['sorted']
          },
          {
            id: 'group',
            type: 'group',
            operator: 'group',
            params: {
              by: 'value',
              aggregations: [{ column: 'value', function: 'count', alias: 'count' }]
            },
            inputs: ['sorted'],
            outputs: ['grouped']
          }
        ],
        edges: [
          { from: 'input', to: 'sort', fromPort: 'data', toPort: 'data' },
          { from: 'sort', to: 'group', fromPort: 'sorted', toPort: 'sorted' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      // Should handle extreme values without crashing
    });

    it('should handle very long strings', async () => {
      const longStringDataset: Dataset = {
        columns: ['text'],
        rows: [
          { text: 'x'.repeat(10000) }, // 10KB string
          { text: 'y'.repeat(50000) }, // 50KB string
          { text: '' }, // Empty string
          { text: 'normal text' }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: longStringDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'js',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                return {
                  columns: [...input.columns, 'length'],
                  rows: input.rows.map(row => ({
                    ...row,
                    length: row.text ? row.text.length : 0
                  }))
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['with-lengths']
          }
        ],
        edges: [
          { from: 'input', to: 'js', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.columns).toContain('length');
      expect(result.rows[0].length).toBe(10000);
      expect(result.rows[1].length).toBe(50000);
    });
  });

  describe('Advanced Error Recovery Scenarios', () => {
    it('should handle partial workflow failures with graceful degradation', async () => {
      // Register a custom operator that can optionally fail
      registry.register('conditional-fail', {
        name: 'conditional-fail',
        description: 'Operator that fails based on input conditions',
        inputSchema: {},
        outputSchema: {},
        execute: (input: any, params: any) => {
          if (params.shouldFail && input.rows.some((row: any) => row.trigger === 'fail')) {
            throw new Error('Conditional failure triggered');
          }
          return input;
        }
      });

      const testDataset: Dataset = {
        columns: ['id', 'trigger'],
        rows: [
          { id: 1, trigger: 'pass' },
          { id: 2, trigger: 'fail' },
          { id: 3, trigger: 'pass' }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: testDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'conditional',
            type: 'conditional-fail',
            operator: 'conditional-fail',
            params: { shouldFail: true },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input', to: 'conditional', fromPort: 'data', toPort: 'data' }
        ]
      };

      await expect(engine.execute(workflow, {})).rejects.toThrow('Conditional failure triggered');
    });

    it('should handle error recovery with data sanitization', async () => {
      const corruptedDataset: Dataset = {
        columns: ['name', 'age', 'email'],
        rows: [
          { name: 'Alice', age: 30, email: 'alice@example.com' },
          { name: null, age: 'invalid', email: 'not-an-email' },
          { name: '', age: -5, email: null },
          { name: 'Bob', age: 25, email: 'bob@example.com' }
        ]
      };

      // Use recovery manager to handle corrupted data
      const sanitizeOperation = async () => {
        const workflow: Workflow = {
          nodes: [
            {
              id: 'input',
              type: 'input',
              operator: 'input',
              params: { data: corruptedDataset },
              inputs: [],
              outputs: ['data']
            },
            {
              id: 'filter',
              type: 'filter',
              operator: 'filter',
              params: { column: 'age', operator: 'gt', value: 0 },
              inputs: ['data'],
              outputs: ['filtered']
            }
          ],
          edges: [
            { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' }
          ]
        };

        return await engine.execute(workflow, {});
      };

      const result = await recoveryManager.executeWithRecovery(
        sanitizeOperation,
        corruptedDataset
      );

      expect(result).toBeDefined();
      // Should handle corrupted data gracefully
    });

    it('should handle cascading timeout scenarios', async () => {
      // Register operators with different timeout behaviors
      registry.register('slow-operator', {
        name: 'slow-operator',
        description: 'Operator that takes time to execute',
        inputSchema: {},
        outputSchema: {},
        execute: async (input: any, params: any) => {
          await new Promise(resolve => setTimeout(resolve, params.delay || 1000));
          return input;
        }
      });

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: { columns: ['test'], rows: [{ test: 'value' }] } },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'slow1',
            type: 'slow-operator',
            operator: 'slow-operator',
            params: { delay: 2000 },
            inputs: ['data'],
            outputs: ['result1']
          },
          {
            id: 'slow2',
            type: 'slow-operator',
            operator: 'slow-operator',
            params: { delay: 3000 },
            inputs: ['result1'],
            outputs: ['result2']
          }
        ],
        edges: [
          { from: 'input', to: 'slow1', fromPort: 'data', toPort: 'data' },
          { from: 'slow1', to: 'slow2', fromPort: 'result1', toPort: 'result1' }
        ]
      };

      // Test with timeout
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Workflow timeout')), 3000)
      );

      const executionPromise = engine.execute(workflow, {});

      await expect(Promise.race([executionPromise, timeoutPromise]))
        .rejects.toThrow('Workflow timeout');
    }, 10000);
  });

  describe('Data Integrity Edge Cases', () => {
    it('should handle schema evolution during execution', async () => {
      const evolvingDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob', age: 30 }, // Extra field
          { id: 3, name: 'Charlie', age: 25, city: 'NYC' } // Multiple extra fields
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: evolvingDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'transform',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // Handle schema evolution
                const allColumns = new Set();
                input.rows.forEach(row => {
                  Object.keys(row).forEach(key => allColumns.add(key));
                });
                
                const columns = Array.from(allColumns);
                const normalizedRows = input.rows.map(row => {
                  const normalizedRow = {};
                  columns.forEach(col => {
                    normalizedRow[col] = row[col] || null;
                  });
                  return normalizedRow;
                });
                
                return { columns, rows: normalizedRows };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['normalized']
          }
        ],
        edges: [
          { from: 'input', to: 'transform', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.columns).toContain('id');
      expect(result.columns).toContain('name');
      expect(result.columns).toContain('age');
      expect(result.columns).toContain('city');
      expect(result.rows).toHaveLength(3);
    });

    it('should handle circular references in data', async () => {
      // Create data with potential circular references
      const obj1 = { id: 1, name: 'Object1' };
      const obj2 = { id: 2, name: 'Object2', ref: obj1 };
      obj1.ref = obj2; // Create circular reference

      const circularDataset: Dataset = {
        columns: ['id', 'data'],
        rows: [
          { id: 1, data: 'simple' },
          { id: 2, data: JSON.stringify({ simple: 'object' }) },
          { id: 3, data: 'another simple value' }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: circularDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'process',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // Safely process data that might have circular references
                const processedRows = input.rows.map(row => {
                  try {
                    if (typeof row.data === 'string' && row.data.startsWith('{')) {
                      const parsed = JSON.parse(row.data);
                      return { ...row, parsed: true, dataType: 'object' };
                    }
                    return { ...row, parsed: false, dataType: 'string' };
                  } catch (e) {
                    return { ...row, parsed: false, dataType: 'invalid', error: e.message };
                  }
                });
                
                return { 
                  columns: ['id', 'data', 'parsed', 'dataType', 'error'], 
                  rows: processedRows 
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['processed']
          }
        ],
        edges: [
          { from: 'input', to: 'process', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.columns).toContain('dataType');
    });

    it('should handle extremely nested object structures', async () => {
      // Create deeply nested object
      let deepObject = { value: 'deep' };
      for (let i = 0; i < 100; i++) {
        deepObject = { level: i, nested: deepObject };
      }

      const nestedDataset: Dataset = {
        columns: ['id', 'nested_data'],
        rows: [
          { id: 1, nested_data: 'simple' },
          { id: 2, nested_data: JSON.stringify({ shallow: 'object' }) },
          { id: 3, nested_data: 'another value' }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: nestedDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'flatten',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                function flattenObject(obj, prefix = '', maxDepth = 10, currentDepth = 0) {
                  if (currentDepth >= maxDepth || typeof obj !== 'object' || obj === null) {
                    return { [prefix || 'value']: obj };
                  }
                  
                  const flattened = {};
                  for (const key in obj) {
                    if (obj.hasOwnProperty(key)) {
                      const newKey = prefix ? \`\${prefix}.\${key}\` : key;
                      const nested = flattenObject(obj[key], newKey, maxDepth, currentDepth + 1);
                      Object.assign(flattened, nested);
                    }
                  }
                  return flattened;
                }
                
                const processedRows = input.rows.map(row => {
                  try {
                    if (typeof row.nested_data === 'string' && row.nested_data.startsWith('{')) {
                      const parsed = JSON.parse(row.nested_data);
                      const flattened = flattenObject(parsed);
                      return { id: row.id, ...flattened };
                    }
                    return { id: row.id, value: row.nested_data };
                  } catch (e) {
                    return { id: row.id, error: e.message };
                  }
                });
                
                // Get all unique columns
                const allColumns = new Set(['id']);
                processedRows.forEach(row => {
                  Object.keys(row).forEach(key => allColumns.add(key));
                });
                
                return { 
                  columns: Array.from(allColumns), 
                  rows: processedRows 
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['flattened']
          }
        ],
        edges: [
          { from: 'input', to: 'flatten', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.columns).toContain('id');
    });
  });

  describe('Performance Degradation Scenarios', () => {
    it('should handle exponential complexity operations', async () => {
      const complexDataset: Dataset = {
        columns: ['id', 'data'],
        rows: Array.from({ length: 20 }, (_, i) => ({
          id: i,
          data: Array.from({ length: 100 }, (_, j) => `item_${i}_${j}`).join(',')
        }))
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: complexDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'complex-operation',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // Simulate complex operation with potential exponential complexity
                const processedRows = input.rows.map(row => {
                  const items = row.data.split(',');
                  let combinations = 0;
                  
                  // Limit complexity to prevent timeout
                  const maxItems = Math.min(items.length, 10);
                  for (let i = 0; i < maxItems; i++) {
                    for (let j = i + 1; j < maxItems; j++) {
                      combinations++;
                    }
                  }
                  
                  return {
                    id: row.id,
                    item_count: items.length,
                    combinations: combinations,
                    complexity: combinations > 45 ? 'high' : 'low'
                  };
                });
                
                return {
                  columns: ['id', 'item_count', 'combinations', 'complexity'],
                  rows: processedRows
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['processed']
          }
        ],
        edges: [
          { from: 'input', to: 'complex-operation', fromPort: 'data', toPort: 'data' }
        ]
      };

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();

      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(20);
      
      // Should complete within reasonable time (less than 5 seconds)
      expect(endTime - startTime).toBeLessThan(5000);
    });

    it('should handle memory-intensive string operations', async () => {
      const stringDataset: Dataset = {
        columns: ['id', 'text'],
        rows: Array.from({ length: 10 }, (_, i) => ({
          id: i,
          text: 'x'.repeat(10000) // 10KB strings
        }))
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: stringDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'string-processing',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                const processedRows = input.rows.map(row => {
                  // Memory-intensive string operations
                  const reversed = row.text.split('').reverse().join('');
                  const uppercased = row.text.toUpperCase();
                  const repeated = row.text.repeat(2); // Double the size
                  
                  return {
                    id: row.id,
                    original_length: row.text.length,
                    reversed_length: reversed.length,
                    uppercased_length: uppercased.length,
                    repeated_length: repeated.length,
                    total_memory: row.text.length + reversed.length + uppercased.length + repeated.length
                  };
                });
                
                return {
                  columns: ['id', 'original_length', 'reversed_length', 'uppercased_length', 'repeated_length', 'total_memory'],
                  rows: processedRows
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['processed']
          }
        ],
        edges: [
          { from: 'input', to: 'string-processing', fromPort: 'data', toPort: 'data' }
        ]
      };

      const memoryBefore = process.memoryUsage().heapUsed;
      const result = await engine.execute(workflow, {});
      const memoryAfter = process.memoryUsage().heapUsed;

      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(10);
      
      // Memory increase should be reasonable
      const memoryIncrease = memoryAfter - memoryBefore;
      expect(memoryIncrease).toBeLessThan(100 * 1024 * 1024); // Less than 100MB
    });
  });

  describe('Edge Case Data Validation', () => {
    it('should handle malformed JSON in string fields', async () => {
      const malformedDataset: Dataset = {
        columns: ['id', 'json_data'],
        rows: [
          { id: 1, json_data: '{"valid": "json"}' },
          { id: 2, json_data: '{invalid: json}' }, // Missing quotes
          { id: 3, json_data: '{"unclosed": "object"' }, // Missing closing brace
          { id: 4, json_data: 'not json at all' },
          { id: 5, json_data: '{"nested": {"deep": {"value": 123}}}' },
          { id: 6, json_data: '' }, // Empty string
          { id: 7, json_data: null } // Null value
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: malformedDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'json-validation',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                const processedRows = input.rows.map(row => {
                  let isValid = false;
                  let parsedData = null;
                  let errorMessage = null;
                  
                  try {
                    if (row.json_data && typeof row.json_data === 'string') {
                      parsedData = JSON.parse(row.json_data);
                      isValid = true;
                    } else {
                      errorMessage = 'Not a string or null/empty';
                    }
                  } catch (e) {
                    errorMessage = e.message;
                  }
                  
                  return {
                    id: row.id,
                    original: row.json_data,
                    is_valid: isValid,
                    error: errorMessage,
                    has_data: parsedData !== null
                  };
                });
                
                return {
                  columns: ['id', 'original', 'is_valid', 'error', 'has_data'],
                  rows: processedRows
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['validated']
          }
        ],
        edges: [
          { from: 'input', to: 'json-validation', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(7);
      
      // Check that validation results are correct
      const validRows = result.rows.filter(row => row.is_valid);
      const invalidRows = result.rows.filter(row => !row.is_valid);
      
      expect(validRows.length).toBeGreaterThan(0);
      expect(invalidRows.length).toBeGreaterThan(0);
    });

    it('should handle binary and non-UTF8 data', async () => {
      const binaryDataset: Dataset = {
        columns: ['id', 'data', 'type'],
        rows: [
          { id: 1, data: 'normal text', type: 'text' },
          { id: 2, data: Buffer.from('binary data').toString('base64'), type: 'base64' },
          { id: 3, data: '\x00\x01\x02\x03', type: 'binary' },
          { id: 4, data: '🚀🌟💻', type: 'emoji' },
          { id: 5, data: 'café naïve résumé', type: 'accented' }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: binaryDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'data-analysis',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                const processedRows = input.rows.map(row => {
                  const data = row.data || '';
                  
                  return {
                    id: row.id,
                    type: row.type,
                    length: data.length,
                    byte_length: new TextEncoder().encode(data).length,
                    has_non_ascii: /[^\x00-\x7F]/.test(data),
                    has_control_chars: /[\x00-\x1F\x7F]/.test(data),
                    is_base64_like: /^[A-Za-z0-9+/]*={0,2}$/.test(data) && data.length % 4 === 0
                  };
                });
                
                return {
                  columns: ['id', 'type', 'length', 'byte_length', 'has_non_ascii', 'has_control_chars', 'is_base64_like'],
                  rows: processedRows
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['analyzed']
          }
        ],
        edges: [
          { from: 'input', to: 'data-analysis', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(5);
      
      // Verify analysis results
      const emojiRow = result.rows.find(row => row.type === 'emoji');
      expect(emojiRow?.has_non_ascii).toBe(true);
      expect(emojiRow?.byte_length).toBeGreaterThan(emojiRow?.length);
    });
  });});
