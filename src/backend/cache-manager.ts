/**
 * Cache manager for backend API performance optimization
 */

import { LRUCache } from 'lru-cache';
import { createHash } from 'crypto';

/**
 * Cache configuration options
 */
export interface CacheOptions {
  maxSize: number;
  ttl: number; // Time to live in milliseconds
  updateAgeOnGet?: boolean;
  allowStale?: boolean;
}

/**
 * Cache entry metadata
 */
export interface CacheEntry<T> {
  value: T;
  timestamp: number;
  accessCount: number;
  size: number;
}

/**
 * Cache statistics
 */
export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
  size: number;
  maxSize: number;
  totalSize: number;
  entries: Array<{
    key: string;
    accessCount: number;
    size: number;
    age: number;
  }>;
}

/**
 * Advanced cache manager with LRU eviction and performance monitoring
 */
export class CacheManager<T = any> {
  private cache: LRUCache<string, CacheEntry<T>>;
  private hits: number = 0;
  private misses: number = 0;
  private options: CacheOptions;

  constructor(options: CacheOptions) {
    this.options = options;
    this.cache = new LRUCache({
      max: options.maxSize,
      ttl: options.ttl,
      updateAgeOnGet: options.updateAgeOnGet ?? true,
      allowStale: options.allowStale ?? false,
      dispose: (value, key) => {
        // Cleanup when entry is evicted
        console.debug(`Cache entry evicted: ${key}`);
      }
    });
  }

  /**
   * Generate cache key from object
   */
  generateKey(prefix: string, data: any): string {
    const hash = createHash('sha256');
    hash.update(JSON.stringify({ prefix, data }));
    return hash.digest('hex');
  }

  /**
   * Get value from cache
   */
  get(key: string): T | undefined {
    const entry = this.cache.get(key);
    
    if (entry) {
      entry.accessCount++;
      this.hits++;
      return entry.value;
    }
    
    this.misses++;
    return undefined;
  }

  /**
   * Set value in cache
   */
  set(key: string, value: T, customTtl?: number): void {
    const size = this.estimateSize(value);
    const entry: CacheEntry<T> = {
      value,
      timestamp: Date.now(),
      accessCount: 0,
      size
    };

    if (customTtl) {
      this.cache.set(key, entry, { ttl: customTtl });
    } else {
      this.cache.set(key, entry);
    }
  }

  /**
   * Check if key exists in cache
   */
  has(key: string): boolean {
    return this.cache.has(key);
  }

  /**
   * Delete entry from cache
   */
  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear();
    this.hits = 0;
    this.misses = 0;
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    const entries: Array<{
      key: string;
      accessCount: number;
      size: number;
      age: number;
    }> = [];

    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      entries.push({
        key,
        accessCount: entry.accessCount,
        size: entry.size,
        age: now - entry.timestamp
      });
    }

    const totalRequests = this.hits + this.misses;
    const hitRate = totalRequests > 0 ? (this.hits / totalRequests) * 100 : 0;

    return {
      hits: this.hits,
      misses: this.misses,
      hitRate,
      size: this.cache.size,
      maxSize: this.options.maxSize,
      totalSize: entries.reduce((sum, entry) => sum + entry.size, 0),
      entries: entries.sort((a, b) => b.accessCount - a.accessCount)
    };
  }

  /**
   * Get cache configuration
   */
  getOptions(): CacheOptions {
    return { ...this.options };
  }

  /**
   * Update cache configuration
   */
  updateOptions(newOptions: Partial<CacheOptions>): void {
    this.options = { ...this.options, ...newOptions };
    
    // Recreate cache with new options if necessary
    if (newOptions.maxSize !== undefined || newOptions.ttl !== undefined) {
      const oldEntries = Array.from(this.cache.entries());
      
      this.cache = new LRUCache({
        max: this.options.maxSize,
        ttl: this.options.ttl,
        updateAgeOnGet: this.options.updateAgeOnGet ?? true,
        allowStale: this.options.allowStale ?? false
      });

      // Restore entries
      for (const [key, entry] of oldEntries) {
        this.cache.set(key, entry);
      }
    }
  }

  /**
   * Estimate memory size of value
   */
  private estimateSize(value: T): number {
    try {
      return JSON.stringify(value).length * 2; // UTF-16 estimation
    } catch (error) {
      return 1024; // Default size if serialization fails
    }
  }

  /**
   * Get cache entries by pattern
   */
  getByPattern(pattern: RegExp): Array<{ key: string; value: T }> {
    const results: Array<{ key: string; value: T }> = [];
    
    for (const [key, entry] of this.cache.entries()) {
      if (pattern.test(key)) {
        results.push({ key, value: entry.value });
      }
    }
    
    return results;
  }

  /**
   * Delete cache entries by pattern
   */
  deleteByPattern(pattern: RegExp): number {
    let deletedCount = 0;
    
    for (const key of this.cache.keys()) {
      if (pattern.test(key)) {
        this.cache.delete(key);
        deletedCount++;
      }
    }
    
    return deletedCount;
  }

  /**
   * Warm up cache with predefined entries
   */
  warmUp(entries: Array<{ key: string; value: T; ttl?: number }>): void {
    for (const entry of entries) {
      this.set(entry.key, entry.value, entry.ttl);
    }
  }

  /**
   * Export cache data for persistence
   */
  export(): Array<{ key: string; entry: CacheEntry<T> }> {
    return Array.from(this.cache.entries()).map(([key, entry]) => ({
      key,
      entry
    }));
  }

  /**
   * Import cache data from persistence
   */
  import(data: Array<{ key: string; entry: CacheEntry<T> }>): void {
    this.clear();
    
    for (const { key, entry } of data) {
      // Check if entry is still valid
      const age = Date.now() - entry.timestamp;
      if (age < this.options.ttl) {
        this.cache.set(key, entry);
      }
    }
  }
}