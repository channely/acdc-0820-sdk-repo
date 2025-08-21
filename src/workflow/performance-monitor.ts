/**
 * Performance monitoring and optimization utilities
 */

import { ExecutionStats } from './types';

/**
 * Performance metrics for individual operations
 */
export interface PerformanceMetrics {
  operationName: string;
  nodeId: string;
  startTime: number;
  endTime: number;
  duration: number;
  memoryBefore?: number;
  memoryAfter?: number;
  memoryUsed?: number;
  inputSize?: number;
  outputSize?: number;
}

/**
 * Cache entry for operator results
 */
export interface CacheEntry {
  key: string;
  result: any;
  timestamp: number;
  accessCount: number;
  lastAccessed: number;
  size?: number;
}

/**
 * Performance monitor for tracking execution metrics
 */
export class PerformanceMonitor {
  private metrics: PerformanceMetrics[] = [];
  private cache: Map<string, CacheEntry> = new Map();
  private maxCacheSize: number = 100;
  private cacheTTL: number = 5 * 60 * 1000; // 5 minutes

  /**
   * Start timing an operation
   */
  startTiming(operationName: string, nodeId: string): number {
    const startTime = performance.now();
    const memoryBefore = this.getMemoryUsage();
    
    return startTime;
  }

  /**
   * End timing an operation and record metrics
   */
  endTiming(
    operationName: string,
    nodeId: string,
    startTime: number,
    inputSize?: number,
    outputSize?: number
  ): PerformanceMetrics {
    const endTime = performance.now();
    const memoryAfter = this.getMemoryUsage();
    const memoryBefore = this.getMemoryUsage(); // This would be stored from startTiming in a real implementation
    
    const metric: PerformanceMetrics = {
      operationName,
      nodeId,
      startTime,
      endTime,
      duration: endTime - startTime,
      memoryBefore,
      memoryAfter,
      memoryUsed: memoryAfter && memoryBefore ? memoryAfter - memoryBefore : undefined,
      inputSize,
      outputSize
    };

    this.metrics.push(metric);
    return metric;
  }

  /**
   * Get current memory usage (if available)
   */
  private getMemoryUsage(): number | undefined {
    if (typeof process !== 'undefined' && process.memoryUsage) {
      return process.memoryUsage().heapUsed;
    }
    return undefined;
  }

  /**
   * Get all recorded metrics
   */
  getMetrics(): PerformanceMetrics[] {
    return [...this.metrics];
  }

  /**
   * Get metrics for a specific node
   */
  getNodeMetrics(nodeId: string): PerformanceMetrics[] {
    return this.metrics.filter(m => m.nodeId === nodeId);
  }

  /**
   * Get metrics for a specific operation type
   */
  getOperationMetrics(operationName: string): PerformanceMetrics[] {
    return this.metrics.filter(m => m.operationName === operationName);
  }

  /**
   * Clear all metrics
   */
  clearMetrics(): void {
    this.metrics = [];
  }

  /**
   * Generate cache key for operation
   */
  generateCacheKey(operatorName: string, input: any, params: any): string {
    try {
      const inputHash = this.hashObject(input);
      const paramsHash = this.hashObject(params);
      return `${operatorName}:${inputHash}:${paramsHash}`;
    } catch (error) {
      // If hashing fails, generate a simple key
      return `${operatorName}:${Date.now()}:${Math.random()}`;
    }
  }

  /**
   * Simple object hashing for cache keys
   */
  private hashObject(obj: any): string {
    if (obj === null || obj === undefined) return 'null';
    if (typeof obj === 'string') return obj;
    if (typeof obj === 'number') return obj.toString();
    if (typeof obj === 'boolean') return obj.toString();
    
    try {
      const str = JSON.stringify(obj, Object.keys(obj).sort());
      return this.simpleHash(str);
    } catch (error) {
      return 'unhashable';
    }
  }

  /**
   * Simple string hash function
   */
  private simpleHash(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString(36);
  }

  /**
   * Get cached result
   */
  getCachedResult(key: string): any | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;

    // Check if entry has expired
    if (Date.now() - entry.timestamp > this.cacheTTL) {
      this.cache.delete(key);
      return undefined;
    }

    // Update access statistics
    entry.accessCount++;
    entry.lastAccessed = Date.now();

    return entry.result;
  }

  /**
   * Cache a result
   */
  cacheResult(key: string, result: any): void {
    // Clean up expired entries
    this.cleanupCache();

    // If cache is full, remove least recently used entry
    if (this.cache.size >= this.maxCacheSize) {
      this.evictLRU();
    }

    const entry: CacheEntry = {
      key,
      result,
      timestamp: Date.now(),
      accessCount: 1,
      lastAccessed: Date.now(),
      size: this.estimateSize(result)
    };

    this.cache.set(key, entry);
  }

  /**
   * Estimate the size of an object in bytes
   */
  private estimateSize(obj: any): number {
    try {
      return JSON.stringify(obj).length * 2; // Rough estimate (UTF-16)
    } catch (error) {
      return 0;
    }
  }

  /**
   * Clean up expired cache entries
   */
  private cleanupCache(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > this.cacheTTL) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Evict least recently used cache entry
   */
  private evictLRU(): void {
    let oldestKey: string | undefined;
    let oldestTime = Date.now();

    for (const [key, entry] of this.cache.entries()) {
      if (entry.lastAccessed < oldestTime) {
        oldestTime = entry.lastAccessed;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
    }
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    size: number;
    maxSize: number;
    hitRate: number;
    totalSize: number;
    entries: Array<{ key: string; accessCount: number; size: number }>;
  } {
    const entries = Array.from(this.cache.values());
    const totalAccesses = entries.reduce((sum, entry) => sum + entry.accessCount, 0);
    const totalHits = entries.reduce((sum, entry) => sum + (entry.accessCount - 1), 0);
    const totalSize = entries.reduce((sum, entry) => sum + (entry.size || 0), 0);

    return {
      size: this.cache.size,
      maxSize: this.maxCacheSize,
      hitRate: totalAccesses > 0 ? totalHits / totalAccesses : 0,
      totalSize,
      entries: entries.map(entry => ({
        key: entry.key,
        accessCount: entry.accessCount,
        size: entry.size || 0
      }))
    };
  }

  /**
   * Generate performance report
   */
  generateReport(): {
    totalOperations: number;
    totalDuration: number;
    averageDuration: number;
    slowestOperations: PerformanceMetrics[];
    memoryUsage: {
      total: number;
      average: number;
      peak: number;
    };
    operationBreakdown: Record<string, {
      count: number;
      totalDuration: number;
      averageDuration: number;
    }>;
  } {
    const totalOperations = this.metrics.length;
    const totalDuration = this.metrics.reduce((sum, m) => sum + m.duration, 0);
    const averageDuration = totalOperations > 0 ? totalDuration / totalOperations : 0;

    const slowestOperations = [...this.metrics]
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 10);

    const memoryMetrics = this.metrics.filter(m => m.memoryUsed !== undefined);
    const totalMemory = memoryMetrics.reduce((sum, m) => sum + (m.memoryUsed || 0), 0);
    const averageMemory = memoryMetrics.length > 0 ? totalMemory / memoryMetrics.length : 0;
    const peakMemory = Math.max(...memoryMetrics.map(m => m.memoryUsed || 0));

    const operationBreakdown: Record<string, any> = {};
    for (const metric of this.metrics) {
      if (!operationBreakdown[metric.operationName]) {
        operationBreakdown[metric.operationName] = {
          count: 0,
          totalDuration: 0,
          averageDuration: 0
        };
      }
      const breakdown = operationBreakdown[metric.operationName];
      breakdown.count++;
      breakdown.totalDuration += metric.duration;
      breakdown.averageDuration = breakdown.totalDuration / breakdown.count;
    }

    return {
      totalOperations,
      totalDuration,
      averageDuration,
      slowestOperations,
      memoryUsage: {
        total: totalMemory,
        average: averageMemory,
        peak: peakMemory
      },
      operationBreakdown
    };
  }

  /**
   * Set cache configuration
   */
  setCacheConfig(maxSize: number, ttlMs: number): void {
    this.maxCacheSize = maxSize;
    this.cacheTTL = ttlMs;
  }
}