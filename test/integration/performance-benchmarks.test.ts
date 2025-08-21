/**
 * Performance benchmark tests
 * Tests performance characteristics and establishes performance baselines
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ExecutionEngine, ExecutionEngineOptions } from '../../src/workflow/execution-engine';
import { OperatorRegistry } from '../../src/registry/operator-registry';
import { DataValidator } from '../../src/validation/validator';
import { WorkflowParser } from '../../src/workflow/workflow-parser';
import { registerBuiltInOperators } from '../../src/operators/built-in';
import { Workflow, Dataset } from '../../src/types/core';

describe('Performance Benchmarks', () => {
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
  });

  describe('Dataset Size Performance', () => {
    const generateDataset = (size: number): Dataset => ({
      columns: ['id', 'name', 'category', 'value', 'timestamp'],
      rows: Array.from({ length: size }, (_, i) => ({
        id: i,
        name: `Item ${i}`,
        category: ['A', 'B', 'C', 'D'][i % 4],
        value: Math.random() * 1000,
        timestamp: new Date(2024, 0, 1 + (i % 365)).toISOString()
      }))
    });

    it('should handle small datasets (< 1K rows) efficiently', async () => {
      const dataset = generateDataset(500);
      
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

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(executionTime).toBeLessThan(100); // Should complete in < 100ms
      
      console.log(`Small dataset (500 rows): ${executionTime.toFixed(2)}ms`);
    });

    it('should handle medium datasets (1K-10K rows) within acceptable time', async () => {
      const dataset = generateDataset(5000);
      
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
            params: { column: 'category', operator: 'eq', value: 'B' },
            inputs: ['data'],
            outputs: ['filtered']
          },
          {
            id: 'group',
            type: 'group',
            operator: 'group',
            params: {
              by: 'category',
              aggregations: [
                { column: 'value', function: 'avg', alias: 'avg_value' },
                { column: 'id', function: 'count', alias: 'count' }
              ]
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

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(executionTime).toBeLessThan(500); // Should complete in < 500ms
      
      console.log(`Medium dataset (5K rows): ${executionTime.toFixed(2)}ms`);
    });

    it('should handle large datasets (10K+ rows) with streaming', async () => {
      const dataset = generateDataset(25000);
      
      const options: ExecutionEngineOptions = {
        enableStreaming: true,
        streamingThreshold: 10000
      };
      
      const streamingEngine = new ExecutionEngine(registry, parser, validator, options);
      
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
            params: { column: 'value', operator: 'gt', value: 500 },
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
          },
          {
            id: 'slice',
            type: 'slice',
            operator: 'slice',
            params: { start: 0, end: 100 },
            inputs: ['sorted'],
            outputs: ['top-100']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' },
          { from: 'filter', to: 'sort', fromPort: 'filtered', toPort: 'filtered' },
          { from: 'sort', to: 'slice', fromPort: 'sorted', toPort: 'sorted' }
        ]
      };

      const startTime = performance.now();
      const result = await streamingEngine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(100);
      expect(executionTime).toBeLessThan(2000); // Should complete in < 2s
      
      console.log(`Large dataset (25K rows) with streaming: ${executionTime.toFixed(2)}ms`);
    });
  });

  describe('Workflow Complexity Performance', () => {
    const baseDataset: Dataset = {
      columns: ['id', 'value', 'category', 'subcategory', 'region'],
      rows: Array.from({ length: 1000 }, (_, i) => ({
        id: i,
        value: Math.random() * 1000,
        category: ['Electronics', 'Furniture', 'Clothing'][i % 3],
        subcategory: ['A', 'B', 'C', 'D'][i % 4],
        region: ['North', 'South', 'East', 'West'][i % 4]
      }))
    };

    it('should handle simple linear workflows efficiently', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: baseDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'category', operator: 'eq', value: 'Electronics' },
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

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(executionTime).toBeLessThan(50); // Should be very fast
      
      console.log(`Simple linear workflow: ${executionTime.toFixed(2)}ms`);
    });

    it('should handle parallel branch workflows efficiently', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: baseDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'branch1',
            type: 'filter',
            operator: 'filter',
            params: { column: 'category', operator: 'eq', value: 'Electronics' },
            inputs: ['data'],
            outputs: ['electronics']
          },
          {
            id: 'branch2',
            type: 'filter',
            operator: 'filter',
            params: { column: 'category', operator: 'eq', value: 'Furniture' },
            inputs: ['data'],
            outputs: ['furniture']
          },
          {
            id: 'branch3',
            type: 'filter',
            operator: 'filter',
            params: { column: 'category', operator: 'eq', value: 'Clothing' },
            inputs: ['data'],
            outputs: ['clothing']
          },
          {
            id: 'group1',
            type: 'group',
            operator: 'group',
            params: {
              by: 'region',
              aggregations: [{ column: 'value', function: 'avg', alias: 'avg_value' }]
            },
            inputs: ['electronics'],
            outputs: ['electronics-summary']
          },
          {
            id: 'group2',
            type: 'group',
            operator: 'group',
            params: {
              by: 'region',
              aggregations: [{ column: 'value', function: 'sum', alias: 'total_value' }]
            },
            inputs: ['furniture'],
            outputs: ['furniture-summary']
          },
          {
            id: 'group3',
            type: 'group',
            operator: 'group',
            params: {
              by: 'region',
              aggregations: [{ column: 'id', function: 'count', alias: 'item_count' }]
            },
            inputs: ['clothing'],
            outputs: ['clothing-summary']
          }
        ],
        edges: [
          { from: 'input', to: 'branch1', fromPort: 'data', toPort: 'data' },
          { from: 'input', to: 'branch2', fromPort: 'data', toPort: 'data' },
          { from: 'input', to: 'branch3', fromPort: 'data', toPort: 'data' },
          { from: 'branch1', to: 'group1', fromPort: 'electronics', toPort: 'electronics' },
          { from: 'branch2', to: 'group2', fromPort: 'furniture', toPort: 'furniture' },
          { from: 'branch3', to: 'group3', fromPort: 'clothing', toPort: 'clothing' }
        ]
      };

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(result['electronics-summary']).toBeDefined();
      expect(result['furniture-summary']).toBeDefined();
      expect(result['clothing-summary']).toBeDefined();
      expect(executionTime).toBeLessThan(200); // Should handle parallel branches efficiently
      
      console.log(`Parallel branch workflow: ${executionTime.toFixed(2)}ms`);
    });

    it('should handle complex multi-stage workflows', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: baseDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'rename',
            type: 'renameColumns',
            operator: 'renameColumns',
            params: {
              mapping: {
                'category': 'product_category',
                'subcategory': 'product_subcategory'
              }
            },
            inputs: ['data'],
            outputs: ['renamed']
          },
          {
            id: 'js-transform',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                const result = {
                  columns: [...input.columns, 'value_tier', 'region_code'],
                  rows: input.rows.map(row => ({
                    ...row,
                    value_tier: row.value > 500 ? 'High' : 'Low',
                    region_code: row.region.substring(0, 1).toUpperCase()
                  }))
                };
                return result;
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['renamed'],
            outputs: ['transformed']
          },
          {
            id: 'filter-high-value',
            type: 'filter',
            operator: 'filter',
            params: { column: 'value_tier', operator: 'eq', value: 'High' },
            inputs: ['transformed'],
            outputs: ['high-value']
          },
          {
            id: 'group-by-category',
            type: 'group',
            operator: 'group',
            params: {
              by: ['product_category', 'region_code'],
              aggregations: [
                { column: 'value', function: 'avg', alias: 'avg_value' },
                { column: 'value', function: 'max', alias: 'max_value' },
                { column: 'id', function: 'count', alias: 'count' }
              ]
            },
            inputs: ['high-value'],
            outputs: ['grouped']
          },
          {
            id: 'sort-final',
            type: 'sort',
            operator: 'sort',
            params: { by: 'avg_value', direction: 'desc' },
            inputs: ['grouped'],
            outputs: ['final']
          },
          {
            id: 'slice-top',
            type: 'slice',
            operator: 'slice',
            params: { start: 0, end: 10 },
            inputs: ['final'],
            outputs: ['top-10']
          }
        ],
        edges: [
          { from: 'input', to: 'rename', fromPort: 'data', toPort: 'data' },
          { from: 'rename', to: 'js-transform', fromPort: 'renamed', toPort: 'renamed' },
          { from: 'js-transform', to: 'filter-high-value', fromPort: 'transformed', toPort: 'transformed' },
          { from: 'filter-high-value', to: 'group-by-category', fromPort: 'high-value', toPort: 'high-value' },
          { from: 'group-by-category', to: 'sort-final', fromPort: 'grouped', toPort: 'grouped' },
          { from: 'sort-final', to: 'slice-top', fromPort: 'final', toPort: 'final' }
        ]
      };

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(10);
      expect(result.columns).toContain('product_category');
      expect(result.columns).toContain('avg_value');
      expect(executionTime).toBeLessThan(300); // Complex workflow should still be reasonable
      
      console.log(`Complex multi-stage workflow: ${executionTime.toFixed(2)}ms`);
    });
  });

  describe('Caching Performance', () => {
    const testDataset: Dataset = {
      columns: ['id', 'value'],
      rows: Array.from({ length: 1000 }, (_, i) => ({
        id: i,
        value: Math.random() * 100
      }))
    };

    it('should show performance improvement with caching enabled', async () => {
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
            params: { start: 0, end: 100 },
            inputs: ['sorted'],
            outputs: ['top-100']
          }
        ],
        edges: [
          { from: 'input', to: 'sort', fromPort: 'data', toPort: 'data' },
          { from: 'sort', to: 'slice', fromPort: 'sorted', toPort: 'sorted' }
        ]
      };

      const cachedEngine = new ExecutionEngine(registry, parser, validator, {
        enableCaching: true,
        enablePerformanceMonitoring: true
      });

      // First execution (cold cache)
      const startTime1 = performance.now();
      const result1 = await cachedEngine.execute(workflow, {});
      const endTime1 = performance.now();
      const executionTime1 = endTime1 - startTime1;

      // Second execution (warm cache)
      const startTime2 = performance.now();
      const result2 = await cachedEngine.execute(workflow, {});
      const endTime2 = performance.now();
      const executionTime2 = endTime2 - startTime2;

      expect(result1).toEqual(result2);
      expect(executionTime2).toBeLessThanOrEqual(executionTime1);
      
      const improvement = ((executionTime1 - executionTime2) / executionTime1) * 100;
      console.log(`Cache performance improvement: ${improvement.toFixed(1)}%`);
      console.log(`First execution: ${executionTime1.toFixed(2)}ms, Second: ${executionTime2.toFixed(2)}ms`);
    });

    it('should measure cache hit rates', async () => {
      const cachedEngine = new ExecutionEngine(registry, parser, validator, {
        enableCaching: true,
        enablePerformanceMonitoring: true
      });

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
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'value', operator: 'gt', value: 50 },
            inputs: ['data'],
            outputs: ['filtered']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Execute multiple times
      for (let i = 0; i < 5; i++) {
        await cachedEngine.execute(workflow, {});
      }

      const cacheStats = cachedEngine.getCacheStats();
      expect(cacheStats.size).toBeGreaterThan(0);
      
      console.log(`Cache stats: ${cacheStats.size} entries, max size: ${cacheStats.maxSize}`);
    });
  });

  describe('Memory Usage Benchmarks', () => {
    it('should monitor memory usage during large dataset processing', async () => {
      const largeDataset: Dataset = {
        columns: ['id', 'data', 'category'],
        rows: Array.from({ length: 50000 }, (_, i) => ({
          id: i,
          data: 'x'.repeat(100), // 100 chars per row
          category: ['A', 'B', 'C'][i % 3]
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
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'category', operator: 'eq', value: 'A' },
            inputs: ['data'],
            outputs: ['filtered']
          },
          {
            id: 'group',
            type: 'group',
            operator: 'group',
            params: {
              by: 'category',
              aggregations: [{ column: 'id', function: 'count', alias: 'count' }]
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

      const memoryBefore = process.memoryUsage();
      
      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      
      const memoryAfter = process.memoryUsage();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(executionTime).toBeLessThan(5000); // Should complete within 5 seconds
      
      const memoryDelta = {
        rss: memoryAfter.rss - memoryBefore.rss,
        heapUsed: memoryAfter.heapUsed - memoryBefore.heapUsed,
        heapTotal: memoryAfter.heapTotal - memoryBefore.heapTotal
      };

      console.log(`Large dataset processing:`);
      console.log(`  Execution time: ${executionTime.toFixed(2)}ms`);
      console.log(`  Memory delta - RSS: ${(memoryDelta.rss / 1024 / 1024).toFixed(2)}MB`);
      console.log(`  Memory delta - Heap Used: ${(memoryDelta.heapUsed / 1024 / 1024).toFixed(2)}MB`);
    });
  });

  describe('Operator-Specific Performance', () => {
    const testDataset: Dataset = {
      columns: ['id', 'value', 'category'],
      rows: Array.from({ length: 10000 }, (_, i) => ({
        id: i,
        value: Math.random() * 1000,
        category: ['A', 'B', 'C', 'D'][i % 4]
      }))
    };

    it('should benchmark filter operator performance', async () => {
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
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'value', operator: 'gt', value: 500 },
            inputs: ['data'],
            outputs: ['filtered']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' }
        ]
      };

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(executionTime).toBeLessThan(100); // Filter should be very fast
      
      console.log(`Filter operator (10K rows): ${executionTime.toFixed(2)}ms`);
    });

    it('should benchmark sort operator performance', async () => {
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

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(executionTime).toBeLessThan(200); // Sort should be reasonable
      
      console.log(`Sort operator (10K rows): ${executionTime.toFixed(2)}ms`);
    });

    it('should benchmark group operator performance', async () => {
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
            id: 'group',
            type: 'group',
            operator: 'group',
            params: {
              by: 'category',
              aggregations: [
                { column: 'value', function: 'avg', alias: 'avg_value' },
                { column: 'value', function: 'sum', alias: 'total_value' },
                { column: 'id', function: 'count', alias: 'count' }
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

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(4); // 4 categories
      expect(executionTime).toBeLessThan(150); // Group should be efficient
      
      console.log(`Group operator (10K rows): ${executionTime.toFixed(2)}ms`);
    });

    it('should benchmark javascript operator performance', async () => {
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
                const result = {
                  columns: [...input.columns, 'computed'],
                  rows: input.rows.map(row => ({
                    ...row,
                    computed: row.value * 2 + (row.id % 10)
                  }))
                };
                return result;
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['computed']
          }
        ],
        edges: [
          { from: 'input', to: 'js', fromPort: 'data', toPort: 'data' }
        ]
      };

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result).toBeDefined();
      expect(result.columns).toContain('computed');
      expect(executionTime).toBeLessThan(300); // JS operator should be reasonable
      
      console.log(`JavaScript operator (10K rows): ${executionTime.toFixed(2)}ms`);
    });
  });
});