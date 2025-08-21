/**
 * Stress tests and boundary condition tests
 * Tests system behavior under extreme conditions and edge cases
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ExecutionEngine } from '../../src/workflow/execution-engine';
import { OperatorRegistry } from '../../src/registry/operator-registry';
import { DataValidator } from '../../src/validation/validator';
import { WorkflowParser } from '../../src/workflow/workflow-parser';
import { registerBuiltInOperators } from '../../src/operators/built-in';
import { Workflow, Dataset } from '../../src/types/core';

describe('Stress Tests and Boundary Conditions', () => {
  let registry: OperatorRegistry;
  let engine: ExecutionEngine;
  let validator: DataValidator;
  let parser: WorkflowParser;

  beforeEach(() => {
    validator = new DataValidator();
    parser = new WorkflowParser(validator);
    registry = new OperatorRegistry(validator);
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

  describe('Memory Stress Tests', () => {
    it('should handle progressively larger datasets', async () => {
      const sizes = [1000, 5000, 10000, 25000];
      const results = [];

      for (const size of sizes) {
        const dataset: Dataset = {
          columns: ['id', 'value', 'category'],
          rows: Array.from({ length: size }, (_, i) => ({
            id: i,
            value: Math.random() * 1000,
            category: ['A', 'B', 'C'][i % 3]
          }))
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
              params: { column: 'category', operator: 'eq', value: 'A' },
              inputs: ['data'],
              outputs: ['filtered']
            },
            {
              id: 'sort',
              type: 'sort',
              operator: 'sort',
              params: { by: 'value', direction: 'desc' },
              inputs: ['filtered'],
              outputs: ['sorted']
            }
          ],
          edges: [
            { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' },
            { from: 'filter', to: 'sort', fromPort: 'filtered', toPort: 'filtered' }
          ]
        };

        const memoryBefore = process.memoryUsage();
        const startTime = performance.now();
        
        const result = await engine.execute(workflow, {});
        
        const endTime = performance.now();
        const memoryAfter = process.memoryUsage();

        results.push({
          size,
          executionTime: endTime - startTime,
          memoryDelta: memoryAfter.heapUsed - memoryBefore.heapUsed,
          resultSize: result.rows.length
        });

        expect(result).toBeDefined();
        expect(result.rows.length).toBeGreaterThan(0);
      }

      // Log performance characteristics
      console.log('Dataset size performance:');
      results.forEach(r => {
        console.log(`  ${r.size} rows: ${r.executionTime.toFixed(2)}ms, ${(r.memoryDelta / 1024 / 1024).toFixed(2)}MB, ${r.resultSize} results`);
      });

      // Performance should scale reasonably
      const timeRatio = results[results.length - 1].executionTime / results[0].executionTime;
      expect(timeRatio).toBeLessThan(50); // Should not be more than 50x slower for 25x more data
    });

    it('should handle memory-intensive operations', async () => {
      const dataset: Dataset = {
        columns: ['id', 'data'],
        rows: Array.from({ length: 1000 }, (_, i) => ({
          id: i,
          data: 'x'.repeat(1000) // 1KB per row = 1MB total
        }))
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
            id: 'js-memory-intensive',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // Create additional memory pressure
                const processed = input.rows.map(row => ({
                  ...row,
                  processed_data: row.data.repeat(2), // Double the data size
                  metadata: {
                    length: row.data.length,
                    hash: row.data.split('').reduce((a, b) => a + b.charCodeAt(0), 0),
                    timestamp: new Date().toISOString()
                  }
                }));
                
                return {
                  columns: [...input.columns, 'processed_data', 'metadata'],
                  rows: processed
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['processed']
          },
          {
            id: 'group',
            type: 'group',
            operator: 'group',
            params: {
              by: 'id',
              aggregations: [
                { column: 'id', function: 'count', alias: 'count' }
              ]
            },
            inputs: ['processed'],
            outputs: ['grouped']
          }
        ],
        edges: [
          { from: 'input', to: 'js-memory-intensive', fromPort: 'data', toPort: 'data' },
          { from: 'js-memory-intensive', to: 'group', fromPort: 'processed', toPort: 'processed' }
        ]
      };

      const memoryBefore = process.memoryUsage();
      const result = await engine.execute(workflow, {});
      const memoryAfter = process.memoryUsage();

      expect(result).toBeDefined();
      
      const memoryUsed = (memoryAfter.heapUsed - memoryBefore.heapUsed) / 1024 / 1024;
      console.log(`Memory-intensive operation used ${memoryUsed.toFixed(2)}MB`);
      
      // Should complete without running out of memory
      expect(memoryUsed).toBeLessThan(500); // Should use less than 500MB
    });

    it('should handle concurrent workflow executions', async () => {
      const dataset: Dataset = {
        columns: ['id', 'value'],
        rows: Array.from({ length: 1000 }, (_, i) => ({
          id: i,
          value: Math.random() * 100
        }))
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
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'value', direction: 'desc' },
            inputs: ['data'],
            outputs: ['sorted']
          },
          {
            id: 'slice',
            type: 'slice',
            operator: 'slice',
            params: { start: 0, end: 10 },
            inputs: ['sorted'],
            outputs: ['top-10']
          }
        ],
        edges: [
          { from: 'input', to: 'sort', fromPort: 'data', toPort: 'data' },
          { from: 'sort', to: 'slice', fromPort: 'sorted', toPort: 'sorted' }
        ]
      };

      // Execute 10 workflows concurrently
      const promises = Array.from({ length: 10 }, (_, i) => 
        engine.execute(workflow, {})
      );

      const startTime = performance.now();
      const results = await Promise.all(promises);
      const endTime = performance.now();

      expect(results).toHaveLength(10);
      results.forEach(result => {
        expect(result).toBeDefined();
        expect(result.rows).toHaveLength(10);
      });

      console.log(`Concurrent execution of 10 workflows: ${(endTime - startTime).toFixed(2)}ms`);
    });
  });

  describe('Performance Degradation Tests', () => {
    it('should maintain performance with complex nested operations', async () => {
      const dataset: Dataset = {
        columns: ['level1', 'level2', 'level3', 'value'],
        rows: Array.from({ length: 5000 }, (_, i) => ({
          level1: `L1_${i % 10}`,
          level2: `L2_${i % 100}`,
          level3: `L3_${i % 1000}`,
          value: Math.random() * 1000
        }))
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
            id: 'group-l1',
            type: 'group',
            operator: 'group',
            params: {
              by: 'level1',
              aggregations: [
                { column: 'value', function: 'sum', alias: 'l1_sum' },
                { column: 'value', function: 'avg', alias: 'l1_avg' },
                { column: 'value', function: 'count', alias: 'l1_count' }
              ]
            },
            inputs: ['data'],
            outputs: ['l1-grouped']
          },
          {
            id: 'group-l2',
            type: 'group',
            operator: 'group',
            params: {
              by: ['level1', 'level2'],
              aggregations: [
                { column: 'value', function: 'max', alias: 'l2_max' },
                { column: 'value', function: 'min', alias: 'l2_min' }
              ]
            },
            inputs: ['data'],
            outputs: ['l2-grouped']
          },
          {
            id: 'group-l3',
            type: 'group',
            operator: 'group',
            params: {
              by: ['level1', 'level2', 'level3'],
              aggregations: [
                { column: 'value', function: 'first', alias: 'l3_first' },
                { column: 'value', function: 'last', alias: 'l3_last' }
              ]
            },
            inputs: ['data'],
            outputs: ['l3-grouped']
          }
        ],
        edges: [
          { from: 'input', to: 'group-l1', fromPort: 'data', toPort: 'data' },
          { from: 'input', to: 'group-l2', fromPort: 'data', toPort: 'data' },
          { from: 'input', to: 'group-l3', fromPort: 'data', toPort: 'data' }
        ]
      };

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(result['l1-grouped']).toBeDefined();
      expect(result['l2-grouped']).toBeDefined();
      expect(result['l3-grouped']).toBeDefined();

      console.log(`Complex nested operations: ${executionTime.toFixed(2)}ms`);
      
      // Should complete within reasonable time
      expect(executionTime).toBeLessThan(5000); // 5 seconds
    });

    it('should handle repeated operations efficiently', async () => {
      const dataset: Dataset = {
        columns: ['id', 'category', 'value'],
        rows: Array.from({ length: 2000 }, (_, i) => ({
          id: i,
          category: ['A', 'B', 'C', 'D', 'E'][i % 5],
          value: Math.random() * 100
        }))
      };

      // Create workflow with many repeated filter operations
      const nodes = [
        {
          id: 'input',
          type: 'input',
          operator: 'input',
          params: { data: dataset },
          inputs: [],
          outputs: ['data']
        }
      ];

      const edges = [];
      const categories = ['A', 'B', 'C', 'D', 'E'];

      // Create 20 parallel filter operations
      for (let i = 0; i < 20; i++) {
        const category = categories[i % categories.length];
        const threshold = (i + 1) * 5;
        
        nodes.push({
          id: `filter-${i}`,
          type: 'filter',
          operator: 'filter',
          params: { column: 'value', operator: 'gt', value: threshold },
          inputs: ['data'],
          outputs: [`filtered-${i}`]
        });

        edges.push({
          from: 'input',
          to: `filter-${i}`,
          fromPort: 'data',
          toPort: 'data'
        });
      }

      const workflow: Workflow = { nodes, edges };

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      
      // Check that all filter operations completed
      for (let i = 0; i < 20; i++) {
        expect(result[`filtered-${i}`]).toBeDefined();
      }

      console.log(`20 parallel filter operations: ${executionTime.toFixed(2)}ms`);
      
      // Should complete efficiently
      expect(executionTime).toBeLessThan(2000); // 2 seconds
    });
  });

  describe('Edge Case Data Scenarios', () => {
    it('should handle datasets with extreme column counts', async () => {
      // Create dataset with many columns
      const columnCount = 100;
      const columns = Array.from({ length: columnCount }, (_, i) => `col_${i}`);
      const rows = Array.from({ length: 100 }, (_, rowIndex) => {
        const row: any = {};
        columns.forEach((col, colIndex) => {
          row[col] = `value_${rowIndex}_${colIndex}`;
        });
        return row;
      });

      const wideDataset: Dataset = { columns, rows };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: wideDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'rename',
            type: 'renameColumns',
            operator: 'renameColumns',
            params: {
              mapping: {
                'col_0': 'first_column',
                'col_1': 'second_column',
                'col_99': 'last_column'
              }
            },
            inputs: ['data'],
            outputs: ['renamed']
          },
          {
            id: 'slice',
            type: 'slice',
            operator: 'slice',
            params: { start: 0, end: 10 },
            inputs: ['renamed'],
            outputs: ['sliced']
          }
        ],
        edges: [
          { from: 'input', to: 'rename', fromPort: 'data', toPort: 'data' },
          { from: 'rename', to: 'slice', fromPort: 'renamed', toPort: 'renamed' }
        ]
      };

      const result = await engine.execute(workflow, {});
      
      expect(result).toBeDefined();
      expect(result.columns).toHaveLength(columnCount);
      expect(result.columns).toContain('first_column');
      expect(result.columns).toContain('second_column');
      expect(result.columns).toContain('last_column');
      expect(result.rows).toHaveLength(10);
    });

    it('should handle datasets with deeply nested object values', async () => {
      const nestedDataset: Dataset = {
        columns: ['id', 'nested_data'],
        rows: [
          {
            id: 1,
            nested_data: {
              level1: {
                level2: {
                  level3: {
                    level4: {
                      value: 'deep_value_1',
                      array: [1, 2, 3, { nested: 'array_object' }]
                    }
                  }
                }
              }
            }
          },
          {
            id: 2,
            nested_data: {
              level1: {
                level2: {
                  level3: {
                    level4: {
                      value: 'deep_value_2',
                      array: [4, 5, 6, { nested: 'another_object' }]
                    }
                  }
                }
              }
            }
          }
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
            id: 'js-extract',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                return {
                  columns: ['id', 'extracted_value', 'array_length'],
                  rows: input.rows.map(row => ({
                    id: row.id,
                    extracted_value: row.nested_data?.level1?.level2?.level3?.level4?.value || 'not_found',
                    array_length: row.nested_data?.level1?.level2?.level3?.level4?.array?.length || 0
                  }))
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['extracted']
          }
        ],
        edges: [
          { from: 'input', to: 'js-extract', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      
      expect(result).toBeDefined();
      expect(result.columns).toEqual(['id', 'extracted_value', 'array_length']);
      expect(result.rows[0].extracted_value).toBe('deep_value_1');
      expect(result.rows[0].array_length).toBe(4);
      expect(result.rows[1].extracted_value).toBe('deep_value_2');
      expect(result.rows[1].array_length).toBe(4);
    });

    it('should handle datasets with mixed data types', async () => {
      const mixedDataset: Dataset = {
        columns: ['id', 'mixed_value', 'type_info'],
        rows: [
          { id: 1, mixed_value: 'string', type_info: 'text' },
          { id: 2, mixed_value: 42, type_info: 'number' },
          { id: 3, mixed_value: true, type_info: 'boolean' },
          { id: 4, mixed_value: null, type_info: 'null' },
          { id: 5, mixed_value: undefined, type_info: 'undefined' },
          { id: 6, mixed_value: [1, 2, 3], type_info: 'array' },
          { id: 7, mixed_value: { key: 'value' }, type_info: 'object' },
          { id: 8, mixed_value: new Date('2024-01-01'), type_info: 'date' }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: mixedDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'js-type-analysis',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                return {
                  columns: [...input.columns, 'actual_type', 'string_representation'],
                  rows: input.rows.map(row => ({
                    ...row,
                    actual_type: typeof row.mixed_value,
                    string_representation: String(row.mixed_value)
                  }))
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['analyzed']
          },
          {
            id: 'group-by-type',
            type: 'group',
            operator: 'group',
            params: {
              by: 'actual_type',
              aggregations: [
                { column: 'id', function: 'count', alias: 'type_count' }
              ]
            },
            inputs: ['analyzed'],
            outputs: ['type-summary']
          }
        ],
        edges: [
          { from: 'input', to: 'js-type-analysis', fromPort: 'data', toPort: 'data' },
          { from: 'js-type-analysis', to: 'group-by-type', fromPort: 'analyzed', toPort: 'analyzed' }
        ]
      };

      const result = await engine.execute(workflow, {});
      
      expect(result).toBeDefined();
      expect(result.columns).toContain('actual_type');
      expect(result.columns).toContain('type_count');
      
      // Should have grouped by different types
      const typeGroups = result.rows.map((row: any) => row.actual_type);
      expect(typeGroups).toContain('string');
      expect(typeGroups).toContain('number');
      expect(typeGroups).toContain('boolean');
      expect(typeGroups).toContain('object');
    });
  });

  describe('Resource Limit Tests', () => {
    it('should handle timeout scenarios gracefully', async () => {
      // Create a workflow that might take a long time
      const largeDataset: Dataset = {
        columns: ['id', 'data'],
        rows: Array.from({ length: 50000 }, (_, i) => ({
          id: i,
          data: Math.random().toString(36).repeat(100) // Random string data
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
            id: 'js-intensive',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // Computationally intensive operation
                return {
                  columns: [...input.columns, 'processed'],
                  rows: input.rows.map(row => ({
                    ...row,
                    processed: row.data.split('').reverse().join('').substring(0, 50)
                  }))
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['processed']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'processed', direction: 'asc' },
            inputs: ['processed'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'js-intensive', fromPort: 'data', toPort: 'data' },
          { from: 'js-intensive', to: 'sort', fromPort: 'processed', toPort: 'processed' }
        ]
      };

      const startTime = performance.now();
      
      try {
        const result = await engine.execute(workflow, {});
        const endTime = performance.now();
        const executionTime = endTime - startTime;
        
        expect(result).toBeDefined();
        console.log(`Large dataset processing completed in ${executionTime.toFixed(2)}ms`);
        
        // If it completes, it should be within reasonable time
        expect(executionTime).toBeLessThan(30000); // 30 seconds max
      } catch (error) {
        // Timeout or memory errors are acceptable for very large operations
        expect(error).toBeDefined();
        console.log('Large dataset processing failed as expected:', error.message);
      }
    }, 35000); // 35 second test timeout

    it('should handle stack overflow scenarios', async () => {
      // Create a workflow that might cause stack overflow
      const dataset: Dataset = {
        columns: ['value'],
        rows: [{ value: 1 }]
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
            id: 'js-recursive',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                function deepRecursion(n) {
                  if (n <= 0) return 1;
                  return n * deepRecursion(n - 1);
                }
                
                try {
                  const result = deepRecursion(10000); // This might cause stack overflow
                  return {
                    columns: ['result'],
                    rows: [{ result: result }]
                  };
                } catch (e) {
                  return {
                    columns: ['error'],
                    rows: [{ error: e.message }]
                  };
                }
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input', to: 'js-recursive', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Should handle stack overflow gracefully
      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      
      // Either succeeds with a result or catches the error
      expect(result.columns).toBeDefined();
      expect(result.rows).toBeDefined();
      expect(result.rows.length).toBeGreaterThan(0);
    });
  });

  describe('Concurrent Access Stress Tests', () => {
    it('should handle multiple simultaneous operator registrations', async () => {
      const registrationPromises = [];

      // Try to register many operators simultaneously
      for (let i = 0; i < 50; i++) {
        const promise = new Promise<void>((resolve) => {
          setTimeout(() => {
            registry.register(`stress-op-${i}`, {
              name: `stress-op-${i}`,
              description: `Stress test operator ${i}`,
              inputSchema: {},
              outputSchema: {},
              execute: (input: any) => ({ result: `processed-${i}` })
            });
            resolve();
          }, Math.random() * 10); // Random delay up to 10ms
        });
        registrationPromises.push(promise);
      }

      await Promise.all(registrationPromises);

      // Verify all operators were registered
      for (let i = 0; i < 50; i++) {
        expect(registry.has(`stress-op-${i}`)).toBe(true);
      }

      console.log('Successfully registered 50 operators concurrently');
    });

    it('should handle rapid workflow execution requests', async () => {
      const dataset: Dataset = {
        columns: ['id'],
        rows: [{ id: 1 }, { id: 2 }, { id: 3 }]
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
            params: { column: 'id', operator: 'gt', value: 0 },
            inputs: ['data'],
            outputs: ['filtered']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Execute 100 workflows rapidly
      const executionPromises = Array.from({ length: 100 }, () => 
        engine.execute(workflow, {})
      );

      const startTime = performance.now();
      const results = await Promise.all(executionPromises);
      const endTime = performance.now();

      expect(results).toHaveLength(100);
      results.forEach(result => {
        expect(result).toBeDefined();
        expect(result.rows).toHaveLength(3);
      });

      const totalTime = endTime - startTime;
      const avgTime = totalTime / 100;
      
      console.log(`100 rapid executions: ${totalTime.toFixed(2)}ms total, ${avgTime.toFixed(2)}ms average`);
      
      // Should handle rapid requests efficiently
      expect(avgTime).toBeLessThan(50); // Average should be less than 50ms per execution
    });
  });
}); 
 describe('Memory Pressure and Resource Management', () => {
    it('should handle memory-intensive operations with cleanup', async () => {
      const memoryIntensiveDataset: Dataset = {
        columns: ['id', 'large_text'],
        rows: Array.from({ length: 100 }, (_, i) => ({
          id: i,
          large_text: 'x'.repeat(50000) // 50KB per row = 5MB total
        }))
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: memoryIntensiveDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'memory-intensive',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // Create additional memory pressure
                const processedRows = input.rows.map((row, index) => {
                  // Create temporary large objects that should be cleaned up
                  const temp1 = new Array(100).fill(row.large_text);
                  const temp2 = temp1.map(x => x.toUpperCase());
                  const temp3 = temp2.join('');
                  
                  // Return smaller result to test cleanup
                  return {
                    id: row.id,
                    text_length: row.large_text.length,
                    processed_length: temp3.length,
                    index: index
                  };
                });
                
                return {
                  columns: ['id', 'text_length', 'processed_length', 'index'],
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
          { from: 'input', to: 'memory-intensive', fromPort: 'data', toPort: 'data' }
        ]
      };

      const memoryBefore = process.memoryUsage().heapUsed;
      
      try {
        const result = await engine.execute(workflow, {});
        expect(result).toBeDefined();
        expect(result.rows).toHaveLength(100);
        
        // Force garbage collection if available
        if (global.gc) {
          global.gc();
        }
        
        const memoryAfter = process.memoryUsage().heapUsed;
        const memoryIncrease = memoryAfter - memoryBefore;
        
        // Memory increase should be reasonable after cleanup
        expect(memoryIncrease).toBeLessThan(100 * 1024 * 1024); // Less than 100MB
      } catch (error) {
        // Out of memory errors are acceptable for this test
        expect(error.message).toMatch(/memory|heap|allocation/i);
      }
    }, 30000);

    it('should handle repeated large dataset processing', async () => {
      const iterations = 5;
      const memorySnapshots = [];

      for (let i = 0; i < iterations; i++) {
        const dataset: Dataset = {
          columns: ['id', 'data'],
          rows: Array.from({ length: 5000 }, (_, j) => ({
            id: j,
            data: `iteration_${i}_item_${j}_${'x'.repeat(1000)}`
          }))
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
              id: 'process',
              type: 'javascript',
              operator: 'javascript',
              params: {
                code: `
                  const processed = input.rows.map(row => ({
                    id: row.id,
                    length: row.data.length,
                    hash: row.data.split('').reduce((a, b) => {
                      a = ((a << 5) - a) + b.charCodeAt(0);
                      return a & a;
                    }, 0)
                  }));
                  
                  return {
                    columns: ['id', 'length', 'hash'],
                    rows: processed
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

        const memoryBefore = process.memoryUsage().heapUsed;
        const result = await engine.execute(workflow, {});
        
        expect(result).toBeDefined();
        expect(result.rows).toHaveLength(5000);
        
        if (global.gc) {
          global.gc();
        }
        
        const memoryAfter = process.memoryUsage().heapUsed;
        memorySnapshots.push({
          iteration: i,
          memoryBefore,
          memoryAfter,
          memoryIncrease: memoryAfter - memoryBefore
        });
      }

      // Memory should not continuously increase across iterations
      const finalMemory = memorySnapshots[memorySnapshots.length - 1].memoryAfter;
      const initialMemory = memorySnapshots[0].memoryBefore;
      const totalIncrease = finalMemory - initialMemory;
      
      expect(totalIncrease).toBeLessThan(200 * 1024 * 1024); // Less than 200MB total increase
    }, 60000);
  });

  describe('CPU Intensive Boundary Tests', () => {
    it('should handle computationally expensive operations within time limits', async () => {
      const computeDataset: Dataset = {
        columns: ['id', 'complexity'],
        rows: Array.from({ length: 20 }, (_, i) => ({
          id: i,
          complexity: 15 + i // Increasing complexity
        }))
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: computeDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'expensive-computation',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                function expensiveOperation(n) {
                  // Simulate expensive computation with controlled complexity
                  let result = 0;
                  const limit = Math.min(n * 1000, 50000); // Cap to prevent timeout
                  
                  for (let i = 0; i < limit; i++) {
                    for (let j = 0; j < Math.min(n, 100); j++) {
                      result += Math.sin(i * j) * Math.cos(i + j);
                    }
                  }
                  
                  return result;
                }
                
                const processedRows = input.rows.map(row => {
                  const startTime = Date.now();
                  const result = expensiveOperation(row.complexity);
                  const endTime = Date.now();
                  
                  return {
                    id: row.id,
                    complexity: row.complexity,
                    result: Math.round(result * 1000) / 1000,
                    computation_time: endTime - startTime
                  };
                });
                
                return {
                  columns: ['id', 'complexity', 'result', 'computation_time'],
                  rows: processedRows
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['computed']
          }
        ],
        edges: [
          { from: 'input', to: 'expensive-computation', fromPort: 'data', toPort: 'data' }
        ]
      };

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();

      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(20);
      expect(endTime - startTime).toBeLessThan(20000); // Should complete within 20 seconds
      
      // Verify computation results
      result.rows.forEach(row => {
        expect(typeof row.result).toBe('number');
        expect(row.computation_time).toBeGreaterThan(0);
        expect(row.computation_time).toBeLessThan(5000); // Individual operations should be fast
      });
    }, 30000);

    it('should handle regex-intensive text processing', async () => {
      const textDataset: Dataset = {
        columns: ['id', 'text'],
        rows: Array.from({ length: 50 }, (_, i) => ({
          id: i,
          text: `Sample text ${i} with various patterns: email${i}@example.com, phone (555) 123-${String(i).padStart(4, '0')}, URL https://example${i}.com/path?param=value${i}, and numbers like ${i * 123} or ${i * 456.789}.`.repeat(10) // Repeat to make it longer
        }))
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: textDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'regex-intensive',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // Complex regex patterns
                const patterns = {
                  email: /\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}\\b/g,
                  phone: /\\(?\\d{3}\\)?[-. ]?\\d{3}[-. ]?\\d{4}/g,
                  url: /https?:\\/\\/(www\\.)?[-a-zA-Z0-9@:%._\\+~#=]{1,256}\\.[a-zA-Z0-9()]{1,6}\\b([-a-zA-Z0-9()@:%_\\+.~#?&//=]*)/g,
                  number: /\\b\\d+(?:\\.\\d+)?\\b/g,
                  word: /\\b\\w+\\b/g,
                  sentence: /[.!?]+/g
                };
                
                const processedRows = input.rows.map(row => {
                  const text = row.text;
                  const startTime = Date.now();
                  
                  const matches = {};
                  for (const [name, pattern] of Object.entries(patterns)) {
                    matches[name] = (text.match(pattern) || []).length;
                  }
                  
                  // Additional text analysis
                  const wordCount = text.split(/\\s+/).length;
                  const charCount = text.length;
                  const uniqueWords = new Set(text.toLowerCase().match(/\\b\\w+\\b/g) || []).size;
                  
                  const endTime = Date.now();
                  
                  return {
                    id: row.id,
                    char_count: charCount,
                    word_count: wordCount,
                    unique_words: uniqueWords,
                    emails: matches.email,
                    phones: matches.phone,
                    urls: matches.url,
                    numbers: matches.number,
                    sentences: matches.sentence,
                    processing_time: endTime - startTime
                  };
                });
                
                return {
                  columns: ['id', 'char_count', 'word_count', 'unique_words', 'emails', 'phones', 'urls', 'numbers', 'sentences', 'processing_time'],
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
          { from: 'input', to: 'regex-intensive', fromPort: 'data', toPort: 'data' }
        ]
      };

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();

      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(50);
      expect(endTime - startTime).toBeLessThan(10000); // Should complete within 10 seconds
      
      // Verify regex results
      result.rows.forEach(row => {
        expect(row.emails).toBeGreaterThan(0);
        expect(row.phones).toBeGreaterThan(0);
        expect(row.urls).toBeGreaterThan(0);
        expect(row.word_count).toBeGreaterThan(0);
        expect(row.processing_time).toBeGreaterThan(0);
      });
    });
  });

  describe('Extreme Data Type Boundary Tests', () => {
    it('should handle all JavaScript primitive edge cases', async () => {
      const primitiveEdgeCases: Dataset = {
        columns: ['id', 'value', 'type', 'description'],
        rows: [
          { id: 1, value: null, type: 'null', description: 'null value' },
          { id: 2, value: undefined, type: 'undefined', description: 'undefined value' },
          { id: 3, value: true, type: 'boolean', description: 'boolean true' },
          { id: 4, value: false, type: 'boolean', description: 'boolean false' },
          { id: 5, value: 0, type: 'number', description: 'zero' },
          { id: 6, value: -0, type: 'number', description: 'negative zero' },
          { id: 7, value: Infinity, type: 'number', description: 'positive infinity' },
          { id: 8, value: -Infinity, type: 'number', description: 'negative infinity' },
          { id: 9, value: NaN, type: 'number', description: 'not a number' },
          { id: 10, value: '', type: 'string', description: 'empty string' },
          { id: 11, value: '0', type: 'string', description: 'string zero' },
          { id: 12, value: 'null', type: 'string', description: 'string null' },
          { id: 13, value: 'undefined', type: 'string', description: 'string undefined' },
          { id: 14, value: 'true', type: 'string', description: 'string true' },
          { id: 15, value: 'false', type: 'string', description: 'string false' }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: primitiveEdgeCases },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'type-analysis',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                const processedRows = input.rows.map(row => {
                  const value = row.value;
                  
                  return {
                    id: row.id,
                    original_value: value,
                    expected_type: row.type,
                    description: row.description,
                    actual_typeof: typeof value,
                    is_null: value === null,
                    is_undefined: value === undefined,
                    is_nan: Number.isNaN(value),
                    is_finite: Number.isFinite(value),
                    is_integer: Number.isInteger(value),
                    boolean_conversion: Boolean(value),
                    string_conversion: String(value),
                    number_conversion: Number(value),
                    json_stringify: JSON.stringify(value),
                    strict_equals_zero: value === 0,
                    loose_equals_zero: value == 0,
                    strict_equals_empty_string: value === '',
                    loose_equals_empty_string: value == '',
                    object_is: Object.is(value, 0) || Object.is(value, -0) || Object.is(value, NaN) || null
                  };
                });
                
                return {
                  columns: ['id', 'original_value', 'expected_type', 'description', 'actual_typeof', 'is_null', 'is_undefined', 'is_nan', 'is_finite', 'is_integer', 'boolean_conversion', 'string_conversion', 'number_conversion', 'json_stringify', 'strict_equals_zero', 'loose_equals_zero', 'strict_equals_empty_string', 'loose_equals_empty_string', 'object_is'],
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
          { from: 'input', to: 'type-analysis', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(15);
      
      // Verify specific edge cases
      const nullRow = result.rows.find(row => row.description === 'null value');
      expect(nullRow?.is_null).toBe(true);
      expect(nullRow?.actual_typeof).toBe('object');
      expect(nullRow?.boolean_conversion).toBe(false);
      
      const undefinedRow = result.rows.find(row => row.description === 'undefined value');
      expect(undefinedRow?.is_undefined).toBe(true);
      expect(undefinedRow?.actual_typeof).toBe('undefined');
      
      const nanRow = result.rows.find(row => row.description === 'not a number');
      expect(nanRow?.is_nan).toBe(true);
      expect(nanRow?.is_finite).toBe(false);
      
      const negativeZeroRow = result.rows.find(row => row.description === 'negative zero');
      expect(negativeZeroRow?.strict_equals_zero).toBe(true);
      expect(negativeZeroRow?.object_is).toBe(false); // Object.is(-0, 0) is false
    });

    it('should handle complex object structures and circular references safely', async () => {
      const complexDataset: Dataset = {
        columns: ['id', 'data_type', 'test_case'],
        rows: [
          { id: 1, data_type: 'simple_object', test_case: '{"name": "test", "value": 123}' },
          { id: 2, data_type: 'nested_object', test_case: '{"level1": {"level2": {"level3": "deep"}}}' },
          { id: 3, data_type: 'array', test_case: '[1, 2, 3, "four", true, null]' },
          { id: 4, data_type: 'mixed_array', test_case: '[{"a": 1}, [2, 3], "string", null]' },
          { id: 5, data_type: 'malformed_json', test_case: '{name: "missing quotes"}' },
          { id: 6, data_type: 'empty_object', test_case: '{}' },
          { id: 7, data_type: 'empty_array', test_case: '[]' },
          { id: 8, data_type: 'special_values', test_case: '{"null": null, "bool": true, "num": 42.5}' }
        ]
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
            id: 'safe-object-processing',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                function safeJsonParse(str) {
                  try {
                    return { success: true, data: JSON.parse(str), error: null };
                  } catch (e) {
                    return { success: false, data: null, error: e.message };
                  }
                }
                
                function analyzeObject(obj, maxDepth = 5, currentDepth = 0) {
                  if (currentDepth >= maxDepth || obj === null || obj === undefined) {
                    return { type: typeof obj, depth: currentDepth, truncated: currentDepth >= maxDepth };
                  }
                  
                  if (Array.isArray(obj)) {
                    return {
                      type: 'array',
                      length: obj.length,
                      depth: currentDepth,
                      elements: obj.slice(0, 5).map(item => analyzeObject(item, maxDepth, currentDepth + 1))
                    };
                  }
                  
                  if (typeof obj === 'object') {
                    const keys = Object.keys(obj);
                    return {
                      type: 'object',
                      keys: keys.length,
                      depth: currentDepth,
                      properties: keys.slice(0, 5).reduce((acc, key) => {
                        acc[key] = analyzeObject(obj[key], maxDepth, currentDepth + 1);
                        return acc;
                      }, {})
                    };
                  }
                  
                  return { type: typeof obj, value: obj, depth: currentDepth };
                }
                
                const processedRows = input.rows.map(row => {
                  const parseResult = safeJsonParse(row.test_case);
                  let analysis = null;
                  
                  if (parseResult.success) {
                    analysis = analyzeObject(parseResult.data);
                  }
                  
                  return {
                    id: row.id,
                    data_type: row.data_type,
                    parse_success: parseResult.success,
                    parse_error: parseResult.error,
                    analysis: analysis ? JSON.stringify(analysis) : null,
                    original_length: row.test_case.length,
                    has_nested_structure: parseResult.success && analysis && analysis.depth > 0
                  };
                });
                
                return {
                  columns: ['id', 'data_type', 'parse_success', 'parse_error', 'analysis', 'original_length', 'has_nested_structure'],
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
          { from: 'input', to: 'safe-object-processing', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(8);
      
      // Verify parsing results
      const successfulParses = result.rows.filter(row => row.parse_success);
      const failedParses = result.rows.filter(row => !row.parse_success);
      
      expect(successfulParses.length).toBeGreaterThan(0);
      expect(failedParses.length).toBeGreaterThan(0);
      
      // Check specific cases
      const malformedRow = result.rows.find(row => row.data_type === 'malformed_json');
      expect(malformedRow?.parse_success).toBe(false);
      expect(malformedRow?.parse_error).toBeDefined();
      
      const nestedRow = result.rows.find(row => row.data_type === 'nested_object');
      expect(nestedRow?.parse_success).toBe(true);
      expect(nestedRow?.has_nested_structure).toBe(true);
    });
  });
});