/**
 * Tests for performance optimization features
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ExecutionEngine, ExecutionEngineOptions } from '../src/workflow/execution-engine';
import { OperatorRegistry } from '../src/registry/operator-registry';
import { PerformanceMonitor } from '../src/workflow/performance-monitor';
import { StreamingProcessor } from '../src/workflow/streaming-processor';
import { Workflow, Dataset } from '../src/types/core';

describe('Performance Optimization', () => {
  let registry: OperatorRegistry;
  let performanceMonitor: PerformanceMonitor;
  let streamingProcessor: StreamingProcessor;

  beforeEach(() => {
    registry = new OperatorRegistry();
    performanceMonitor = new PerformanceMonitor();
    streamingProcessor = new StreamingProcessor();

    // Register test operators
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
            default: return true;
          }
        });
        return {
          columns: dataset.columns,
          rows: filteredRows
        };
      }
    });

    registry.register('slow-operator', {
      name: 'slow-operator',
      description: 'Slow operator for testing',
      inputSchema: {},
      outputSchema: {},
      execute: async (input: any) => {
        // Simulate slow operation
        await new Promise(resolve => setTimeout(resolve, 100));
        return input;
      }
    });
  });

  describe('PerformanceMonitor', () => {
    it('should track operation timing', () => {
      const startTime = performanceMonitor.startTiming('test-op', 'node1');
      
      // Simulate some work
      const endTime = performance.now();
      
      const metric = performanceMonitor.endTiming('test-op', 'node1', startTime, 100, 50);
      
      expect(metric.operationName).toBe('test-op');
      expect(metric.nodeId).toBe('node1');
      expect(metric.duration).toBeGreaterThan(0);
      expect(metric.inputSize).toBe(100);
      expect(metric.outputSize).toBe(50);
    });

    it('should cache and retrieve results', () => {
      const key = performanceMonitor.generateCacheKey('filter', { test: 'data' }, { column: 'age' });
      const result = { filtered: 'data' };
      
      // Cache result
      performanceMonitor.cacheResult(key, result);
      
      // Retrieve cached result
      const cached = performanceMonitor.getCachedResult(key);
      expect(cached).toEqual(result);
    });

    it('should generate cache keys consistently', () => {
      const input = { columns: ['name'], rows: [{ name: 'Alice' }] };
      const params = { column: 'name', operator: 'eq', value: 'Alice' };
      
      const key1 = performanceMonitor.generateCacheKey('filter', input, params);
      const key2 = performanceMonitor.generateCacheKey('filter', input, params);
      
      expect(key1).toBe(key2);
    });

    it('should evict expired cache entries', async () => {
      performanceMonitor.setCacheConfig(10, 50); // 50ms TTL
      
      const key = performanceMonitor.generateCacheKey('test', {}, {});
      performanceMonitor.cacheResult(key, 'test-result');
      
      // Should be cached
      expect(performanceMonitor.getCachedResult(key)).toBe('test-result');
      
      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 60));
      
      // Should be expired
      expect(performanceMonitor.getCachedResult(key)).toBeUndefined();
    });

    it('should generate performance report', () => {
      // Add some metrics
      performanceMonitor.endTiming('op1', 'node1', 0, 100, 50);
      performanceMonitor.endTiming('op2', 'node2', 0, 200, 100);
      performanceMonitor.endTiming('op1', 'node3', 0, 150, 75);
      
      const report = performanceMonitor.generateReport();
      
      expect(report.totalOperations).toBe(3);
      expect(report.operationBreakdown['op1'].count).toBe(2);
      expect(report.operationBreakdown['op2'].count).toBe(1);
      expect(report.slowestOperations).toHaveLength(3);
    });
  });

  describe('StreamingProcessor', () => {
    it('should chunk dataset correctly', async () => {
      const dataset: Dataset = {
        columns: ['id', 'name'],
        rows: Array.from({ length: 2500 }, (_, i) => ({ id: i, name: `User${i}` }))
      };

      const chunks: Dataset[] = [];
      const processor = async (chunk: Dataset) => {
        chunks.push(chunk);
        return chunk;
      };

      const streamResults = streamingProcessor.processDatasetStream(dataset, processor, { chunkSize: 1000 });
      
      for await (const result of streamResults) {
        // Results are yielded as they're processed
      }

      expect(chunks).toHaveLength(3); // 2500 rows / 1000 chunk size = 3 chunks
      expect(chunks[0].rows).toHaveLength(1000);
      expect(chunks[1].rows).toHaveLength(1000);
      expect(chunks[2].rows).toHaveLength(500);
    });

    it('should estimate memory usage', () => {
      const smallDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [{ id: 1, name: 'Alice' }]
      };

      const largeDataset: Dataset = {
        columns: ['id', 'name'],
        rows: Array.from({ length: 10000 }, (_, i) => ({ id: i, name: `User${i}` }))
      };

      const smallSize = streamingProcessor.estimateMemoryUsage(smallDataset);
      const largeSize = streamingProcessor.estimateMemoryUsage(largeDataset);

      expect(smallSize).toBeGreaterThan(0);
      expect(largeSize).toBeGreaterThan(smallSize);
    });

    it('should decide when to use streaming', () => {
      const smallDataset: Dataset = {
        columns: ['id'],
        rows: [{ id: 1 }]
      };

      const largeDataset: Dataset = {
        columns: ['id', 'data'],
        rows: Array.from({ length: 100000 }, (_, i) => ({ 
          id: i, 
          data: 'x'.repeat(1000) // Large data per row
        }))
      };

      expect(streamingProcessor.shouldUseStreaming(smallDataset, 1024 * 1024)).toBe(false);
      expect(streamingProcessor.shouldUseStreaming(largeDataset, 1024 * 1024)).toBe(true);
    });

    it('should process dataset automatically with streaming decision', async () => {
      const dataset: Dataset = {
        columns: ['value'],
        rows: [{ value: 1 }, { value: 2 }, { value: 3 }]
      };

      const processor = async (chunk: Dataset) => {
        return {
          columns: chunk.columns,
          rows: chunk.rows.map(row => ({ value: row.value * 2 }))
        };
      };

      const result = await streamingProcessor.processDatasetAuto(dataset, processor);

      expect(result.rows).toHaveLength(3);
      expect(result.rows[0].value).toBe(2);
      expect(result.rows[1].value).toBe(4);
      expect(result.rows[2].value).toBe(6);
    });
  });

  describe('ExecutionEngine with Performance Optimization', () => {
    it('should use caching when enabled', async () => {
      const options: ExecutionEngineOptions = {
        enableCaching: true,
        enablePerformanceMonitoring: true
      };
      
      const engine = new ExecutionEngine(registry, undefined, options);
      
      const workflow: Workflow = {
        nodes: [
          {
            id: 'slow',
            type: 'slow-operator',
            operator: 'slow-operator',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      // First execution - should populate cache
      const result1 = await engine.execute(workflow, {});

      // Check cache stats to verify caching is working
      const cacheStats = engine.getCacheStats();
      expect(cacheStats.size).toBeGreaterThan(0);

      // Second execution - should use cache and return same result
      const result2 = await engine.execute(workflow, {});
      
      // Results should be identical (cached)
      expect(result2).toEqual(result1);
    });

    it('should collect performance metrics', async () => {
      const options: ExecutionEngineOptions = {
        enablePerformanceMonitoring: true
      };
      
      const engine = new ExecutionEngine(registry, undefined, options);
      
      const workflow: Workflow = {
        nodes: [
          {
            id: 'slow',
            type: 'slow-operator',
            operator: 'slow-operator',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      await engine.execute(workflow, {});

      const report = engine.generatePerformanceReport();
      expect(report.totalOperations).toBeGreaterThan(0);
      expect(report.operationBreakdown['slow-operator']).toBeDefined();
    });

    it('should provide cache statistics', async () => {
      const options: ExecutionEngineOptions = {
        enableCaching: true,
        maxCacheSize: 5
      };
      
      const engine = new ExecutionEngine(registry, undefined, options);
      
      const workflow: Workflow = {
        nodes: [
          {
            id: 'slow',
            type: 'slow-operator',
            operator: 'slow-operator',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      // Execute multiple times to populate cache
      await engine.execute(workflow, {});
      await engine.execute(workflow, {});

      const cacheStats = engine.getCacheStats();
      expect(cacheStats.size).toBeGreaterThan(0);
      expect(cacheStats.maxSize).toBe(5);
    });

    it('should allow updating options', () => {
      const engine = new ExecutionEngine(registry);
      
      const initialOptions = engine.getOptions();
      expect(initialOptions.enableCaching).toBe(true);

      engine.updateOptions({ enableCaching: false, maxCacheSize: 200 });
      
      const updatedOptions = engine.getOptions();
      expect(updatedOptions.enableCaching).toBe(false);
      expect(updatedOptions.maxCacheSize).toBe(200);
    });

    it('should clear caches and metrics', async () => {
      const engine = new ExecutionEngine(registry);
      
      const workflow: Workflow = {
        nodes: [
          {
            id: 'slow',
            type: 'slow-operator',
            operator: 'slow-operator',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      await engine.execute(workflow, {});
      
      // Should have metrics and cache entries
      let report = engine.generatePerformanceReport();
      expect(report.totalOperations).toBeGreaterThan(0);

      engine.clearCaches();
      
      // Should be cleared
      report = engine.generatePerformanceReport();
      expect(report.totalOperations).toBe(0);
    });
  });
});