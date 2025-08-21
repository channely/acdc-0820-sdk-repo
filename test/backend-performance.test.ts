/**
 * Tests for backend performance optimization features
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { CacheManager } from '../src/backend/cache-manager.js';
import { StreamingHandler } from '../src/backend/streaming-handler.js';
import { ApiPerformanceMonitor } from '../src/backend/performance-monitor.js';
import { Dataset } from '../src/types/core.js';

describe('Backend Performance Optimization', () => {
  describe('Cache Manager', () => {
    let cacheManager: CacheManager;

    beforeEach(() => {
      cacheManager = new CacheManager({
        maxSize: 100,
        ttl: 5000, // 5 seconds
        updateAgeOnGet: true,
        allowStale: false
      });
    });

    it('should store and retrieve values', () => {
      const key = 'test-key';
      const value = { data: 'test-value' };

      cacheManager.set(key, value);
      const retrieved = cacheManager.get(key);

      expect(retrieved).toEqual(value);
    });

    it('should generate consistent cache keys', () => {
      const data1 = { workflow: 'test', inputs: { a: 1 } };
      const data2 = { workflow: 'test', inputs: { a: 1 } };
      const data3 = { workflow: 'test', inputs: { a: 2 } };

      const key1 = cacheManager.generateKey('workflow', data1);
      const key2 = cacheManager.generateKey('workflow', data2);
      const key3 = cacheManager.generateKey('workflow', data3);

      expect(key1).toBe(key2);
      expect(key1).not.toBe(key3);
    });

    it('should track cache statistics', () => {
      cacheManager.set('key1', 'value1');
      cacheManager.set('key2', 'value2');

      // Hit
      cacheManager.get('key1');
      // Miss
      cacheManager.get('nonexistent');

      const stats = cacheManager.getStats();

      expect(stats.hits).toBe(1);
      expect(stats.misses).toBe(1);
      expect(stats.hitRate).toBe(50);
      expect(stats.size).toBe(2);
    });

    it('should clear cache', () => {
      cacheManager.set('key1', 'value1');
      cacheManager.set('key2', 'value2');

      expect(cacheManager.getStats().size).toBe(2);

      cacheManager.clear();

      expect(cacheManager.getStats().size).toBe(0);
      expect(cacheManager.getStats().hits).toBe(0);
      expect(cacheManager.getStats().misses).toBe(0);
    });

    it('should handle pattern-based operations', () => {
      cacheManager.set('user:123:profile', { name: 'John' });
      cacheManager.set('user:456:profile', { name: 'Jane' });
      cacheManager.set('workflow:abc', { nodes: [] });

      const userProfiles = cacheManager.getByPattern(/^user:\d+:profile$/);
      expect(userProfiles).toHaveLength(2);

      const deletedCount = cacheManager.deleteByPattern(/^user:/);
      expect(deletedCount).toBe(2);
      expect(cacheManager.getStats().size).toBe(1);
    });
  });

  describe('Streaming Handler', () => {
    let streamingHandler: StreamingHandler;
    let testDataset: Dataset;

    beforeEach(() => {
      streamingHandler = new StreamingHandler({
        chunkSize: 2,
        maxMemoryUsage: 1024 * 1024, // 1MB
        enableBackpressure: true
      });

      testDataset = {
        columns: ['id', 'name', 'value'],
        rows: [
          { id: 1, name: 'A', value: 10 },
          { id: 2, name: 'B', value: 20 },
          { id: 3, name: 'C', value: 30 },
          { id: 4, name: 'D', value: 40 },
          { id: 5, name: 'E', value: 50 }
        ]
      };
    });

    it('should determine when to use streaming', () => {
      const smallDataset: Dataset = {
        columns: ['id'],
        rows: [{ id: 1 }]
      };

      const largeDataset: Dataset = {
        columns: ['id', 'data'],
        rows: Array.from({ length: 10000 }, (_, i) => ({
          id: i,
          data: 'x'.repeat(1000) // Large data per row
        }))
      };

      expect(streamingHandler.shouldUseStreaming(smallDataset)).toBe(false);
      expect(streamingHandler.shouldUseStreaming(largeDataset)).toBe(true);
    });

    it('should process dataset in streaming chunks', async () => {
      const processedChunks: Dataset[] = [];
      const chunkProcessor = async (chunk: Dataset): Promise<Dataset> => {
        // Simple processing: add processed flag to each row
        return {
          ...chunk,
          rows: chunk.rows.map(row => ({ ...row, processed: true }))
        };
      };

      const result = await streamingHandler.processDatasetStream(
        testDataset,
        chunkProcessor,
        (chunk, index) => {
          processedChunks.push(chunk);
        }
      );

      expect(result.totalChunks).toBe(3); // 5 rows with chunk size 2 = 3 chunks
      expect(result.totalRows).toBe(5);
      expect(result.errors).toHaveLength(0);
      expect(processedChunks).toHaveLength(3);
      
      // Check that all chunks have processed flag
      for (const chunk of processedChunks) {
        for (const row of chunk.rows) {
          expect(row.processed).toBe(true);
        }
      }
    });

    it('should handle processing errors gracefully', async () => {
      const errorProcessor = async (chunk: Dataset): Promise<Dataset> => {
        if (chunk.rows.some(row => row.id === 3)) {
          throw new Error('Processing error for chunk with id 3');
        }
        return chunk;
      };

      const result = await streamingHandler.processDatasetStream(
        testDataset,
        errorProcessor
      );

      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].message).toContain('Processing error for chunk with id 3');
    });

    it('should create readable stream from dataset', () => {
      const stream = streamingHandler.createDatasetStream(testDataset);
      const chunks: Dataset[] = [];

      return new Promise<void>((resolve) => {
        stream.on('data', (chunk: Dataset) => {
          chunks.push(chunk);
        });

        stream.on('end', () => {
          expect(chunks).toHaveLength(3); // 5 rows with chunk size 2 = 3 chunks
          expect(chunks[0].rows).toHaveLength(2);
          expect(chunks[1].rows).toHaveLength(2);
          expect(chunks[2].rows).toHaveLength(1);
          resolve();
        });
      });
    });

    it('should get streaming statistics', () => {
      const stats = streamingHandler.getStats();

      expect(stats).toHaveProperty('options');
      expect(stats).toHaveProperty('memoryUsage');
      expect(stats).toHaveProperty('uptime');
      expect(stats.options.chunkSize).toBe(2);
    });
  });

  describe('API Performance Monitor', () => {
    let performanceMonitor: ApiPerformanceMonitor;

    beforeEach(() => {
      performanceMonitor = new ApiPerformanceMonitor(1000);
    });

    it('should record performance metrics', () => {
      const startTime = performanceMonitor.startTiming(
        'test-operation',
        '/api/test',
        'GET',
        'req-123',
        1024
      );

      // Simulate some processing time
      const endTime = startTime + 100; // 100ms

      performanceMonitor.endTiming(
        'test-operation',
        '/api/test',
        'GET',
        'req-123',
        startTime,
        200,
        2048
      );

      const stats = performanceMonitor.getStats();

      expect(stats.totalRequests).toBe(1);
      expect(stats.averageResponseTime).toBeGreaterThan(0);
      expect(stats.errorRate).toBe(0);
    });

    it('should calculate performance statistics correctly', () => {
      // Record multiple metrics
      const metrics = [
        { duration: 100, statusCode: 200 },
        { duration: 200, statusCode: 200 },
        { duration: 300, statusCode: 500 },
        { duration: 400, statusCode: 200 },
        { duration: 500, statusCode: 404 }
      ];

      metrics.forEach((metric, index) => {
        const startTime = performance.now();
        performanceMonitor.endTiming(
          'test-op',
          '/api/test',
          'GET',
          `req-${index}`,
          startTime,
          metric.statusCode,
          1024
        );
      });

      const stats = performanceMonitor.getStats();

      expect(stats.totalRequests).toBe(5);
      expect(stats.errorRate).toBe(40); // 2 errors out of 5 = 40%
      expect(stats.slowestEndpoints).toHaveLength(1);
      expect(stats.slowestEndpoints[0].endpoint).toBe('/api/test');
    });

    it('should track real-time metrics', () => {
      const realTimeMetrics = performanceMonitor.getRealTimeMetrics();

      expect(realTimeMetrics).toHaveProperty('currentMemory');
      expect(realTimeMetrics).toHaveProperty('activeRequests');
      expect(realTimeMetrics).toHaveProperty('recentResponseTime');
      expect(realTimeMetrics).toHaveProperty('recentThroughput');
      expect(realTimeMetrics.currentMemory).toBeGreaterThan(0);
    });

    it('should get metrics by endpoint', () => {
      // Record metrics for different endpoints
      performanceMonitor.endTiming('op1', '/api/users', 'GET', 'req-1', 0, 200, 1024);
      performanceMonitor.endTiming('op2', '/api/orders', 'POST', 'req-2', 0, 201, 2048);
      performanceMonitor.endTiming('op3', '/api/users', 'GET', 'req-3', 0, 200, 1024);

      const userMetrics = performanceMonitor.getMetricsByEndpoint('/api/users');
      const orderMetrics = performanceMonitor.getMetricsByEndpoint('/api/orders');

      expect(userMetrics).toHaveLength(2);
      expect(orderMetrics).toHaveLength(1);
    });

    it('should identify slow requests', () => {
      // Record some fast and slow requests
      performanceMonitor.endTiming('fast', '/api/fast', 'GET', 'req-1', 0, 200, 1024);
      
      // Simulate slow request by manipulating the metric
      const slowStartTime = performance.now() - 6000; // 6 seconds ago
      performanceMonitor.endTiming('slow', '/api/slow', 'GET', 'req-2', slowStartTime, 200, 1024);

      const slowRequests = performanceMonitor.getSlowRequests(5000); // > 5 seconds

      expect(slowRequests).toHaveLength(1);
      expect(slowRequests[0].endpoint).toBe('/api/slow');
    });

    it('should export metrics', () => {
      performanceMonitor.endTiming('test', '/api/test', 'GET', 'req-1', 0, 200, 1024);

      const jsonExport = performanceMonitor.exportMetrics('json');
      const csvExport = performanceMonitor.exportMetrics('csv');

      expect(jsonExport).toContain('test');
      expect(csvExport).toContain('timestamp,operationName');
      expect(csvExport).toContain('/api/test');
    });

    it('should clear metrics', () => {
      performanceMonitor.endTiming('test', '/api/test', 'GET', 'req-1', 0, 200, 1024);

      expect(performanceMonitor.getStats().totalRequests).toBe(1);

      performanceMonitor.clearMetrics();

      expect(performanceMonitor.getStats().totalRequests).toBe(0);
    });
  });
});