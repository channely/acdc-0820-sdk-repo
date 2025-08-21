# Performance Optimization Guide

Learn how to optimize the JSON Data Processor SDK for high-performance data processing scenarios.

## Overview

This guide covers performance optimization strategies, memory management, and scalability techniques for processing large datasets efficiently with the SDK.

## Understanding Performance Characteristics

### 1. Performance Profiling

```typescript
import { PerformanceMonitor } from 'json-data-processor-sdk';

class DetailedPerformanceMonitor extends PerformanceMonitor {
  private memorySnapshots: Array<{ timestamp: number, usage: NodeJS.MemoryUsage }> = [];
  
  startProfiling(label: string) {
    const startTime = performance.now();
    const startMemory = process.memoryUsage();
    
    this.memorySnapshots.push({
      timestamp: Date.now(),
      usage: startMemory
    });
    
    return {
      end: () => {
        const endTime = performance.now();
        const endMemory = process.memoryUsage();
        
        this.memorySnapshots.push({
          timestamp: Date.now(),
          usage: endMemory
        });
        
        return {
          duration: endTime - startTime,
          memoryDelta: {
            heapUsed: endMemory.heapUsed - startMemory.heapUsed,
            heapTotal: endMemory.heapTotal - startMemory.heapTotal,
            external: endMemory.external - startMemory.external
          }
        };
      }
    };
  }
  
  getMemoryTrend() {
    return this.memorySnapshots.map(snapshot => ({
      timestamp: snapshot.timestamp,
      heapUsedMB: Math.round(snapshot.usage.heapUsed / 1024 / 1024),
      heapTotalMB: Math.round(snapshot.usage.heapTotal / 1024 / 1024)
    }));
  }
}

// Usage
const monitor = new DetailedPerformanceMonitor();

const profiler = monitor.startProfiling('large-dataset-processing');
const result = await engine.execute(workflow, largeInputs);
const stats = profiler.end();

console.log(`Processing took ${stats.duration}ms`);
console.log(`Memory delta: ${Math.round(stats.memoryDelta.heapUsed / 1024 / 1024)}MB`);
```

### 2. Benchmarking Framework

```typescript
class BenchmarkSuite {
  private results: Array<BenchmarkResult> = [];
  
  async benchmark(
    name: string,
    operation: () => Promise<any>,
    options: {
      iterations?: number;
      warmupIterations?: number;
      memoryTracking?: boolean;
    } = {}
  ) {
    const {
      iterations = 10,
      warmupIterations = 3,
      memoryTracking = true
    } = options;
    
    // Warmup
    for (let i = 0; i < warmupIterations; i++) {
      await operation();
    }
    
    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }
    
    const times: number[] = [];
    const memoryUsages: number[] = [];
    
    for (let i = 0; i < iterations; i++) {
      const startMemory = memoryTracking ? process.memoryUsage().heapUsed : 0;
      const startTime = performance.now();
      
      await operation();
      
      const endTime = performance.now();
      const endMemory = memoryTracking ? process.memoryUsage().heapUsed : 0;
      
      times.push(endTime - startTime);
      if (memoryTracking) {
        memoryUsages.push(endMemory - startMemory);
      }
      
      // Allow garbage collection between iterations
      await new Promise(resolve => setImmediate(resolve));
    }
    
    const result: BenchmarkResult = {
      name,
      iterations,
      times: {
        min: Math.min(...times),
        max: Math.max(...times),
        avg: times.reduce((a, b) => a + b, 0) / times.length,
        median: this.median(times),
        p95: this.percentile(times, 95),
        p99: this.percentile(times, 99)
      },
      memory: memoryTracking ? {
        avgDeltaMB: memoryUsages.reduce((a, b) => a + b, 0) / memoryUsages.length / 1024 / 1024,
        maxDeltaMB: Math.max(...memoryUsages) / 1024 / 1024
      } : undefined
    };
    
    this.results.push(result);
    return result;
  }
  
  private median(arr: number[]): number {
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 
      ? (sorted[mid - 1] + sorted[mid]) / 2 
      : sorted[mid];
  }
  
  private percentile(arr: number[], p: number): number {
    const sorted = [...arr].sort((a, b) => a - b);
    const index = Math.ceil((p / 100) * sorted.length) - 1;
    return sorted[index];
  }
  
  generateReport(): string {
    let report = 'Performance Benchmark Report\n';
    report += '================================\n\n';
    
    this.results.forEach(result => {
      report += `${result.name}:\n`;
      report += `  Iterations: ${result.iterations}\n`;
      report += `  Time (ms):\n`;
      report += `    Min: ${result.times.min.toFixed(2)}\n`;
      report += `    Max: ${result.times.max.toFixed(2)}\n`;
      report += `    Avg: ${result.times.avg.toFixed(2)}\n`;
      report += `    Median: ${result.times.median.toFixed(2)}\n`;
      report += `    P95: ${result.times.p95.toFixed(2)}\n`;
      report += `    P99: ${result.times.p99.toFixed(2)}\n`;
      
      if (result.memory) {
        report += `  Memory:\n`;
        report += `    Avg Delta: ${result.memory.avgDeltaMB.toFixed(2)} MB\n`;
        report += `    Max Delta: ${result.memory.maxDeltaMB.toFixed(2)} MB\n`;
      }
      
      report += '\n';
    });
    
    return report;
  }
}

interface BenchmarkResult {
  name: string;
  iterations: number;
  times: {
    min: number;
    max: number;
    avg: number;
    median: number;
    p95: number;
    p99: number;
  };
  memory?: {
    avgDeltaMB: number;
    maxDeltaMB: number;
  };
}
```

## Memory Optimization

### 1. Streaming Processing

```typescript
import { Readable, Transform, Writable } from 'stream';
import { pipeline } from 'stream/promises';

class StreamingDataProcessor {
  async processLargeDataset(
    inputStream: Readable,
    operators: Array<{ name: string, params: any }>,
    outputStream: Writable,
    options: {
      chunkSize?: number;
      highWaterMark?: number;
      objectMode?: boolean;
    } = {}
  ) {
    const {
      chunkSize = 1000,
      highWaterMark = 16,
      objectMode = true
    } = options;
    
    const transforms = operators.map(op => 
      this.createOperatorTransform(op.name, op.params, { 
        chunkSize, 
        highWaterMark, 
        objectMode 
      })
    );
    
    await pipeline(inputStream, ...transforms, outputStream);
  }
  
  private createOperatorTransform(
    operatorName: string,
    params: any,
    options: any
  ): Transform {
    const operator = registry.get(operatorName);
    let buffer: any[] = [];
    
    return new Transform({
      ...options,
      transform(chunk: any, encoding, callback) {
        try {
          buffer.push(chunk);
          
          if (buffer.length >= options.chunkSize) {
            const dataset = {
              columns: this.extractColumns(buffer),
              rows: buffer
            };
            
            const result = operator.execute(dataset, params);
            
            result.rows.forEach(row => this.push(row));
            buffer = [];
          }
          
          callback();
        } catch (error) {
          callback(error);
        }
      },
      
      flush(callback) {
        try {
          if (buffer.length > 0) {
            const dataset = {
              columns: this.extractColumns(buffer),
              rows: buffer
            };
            
            const result = operator.execute(dataset, params);
            result.rows.forEach(row => this.push(row));
          }
          
          callback();
        } catch (error) {
          callback(error);
        }
      }
    });
  }
  
  private extractColumns(rows: any[]): string[] {
    if (rows.length === 0) return [];
    return Object.keys(rows[0]);
  }
}

// Usage
const processor = new StreamingDataProcessor();

const inputStream = new Readable({
  objectMode: true,
  read() {
    // Generate or read data
    this.push({ id: 1, name: 'Alice', age: 25 });
    // ... more data
    this.push(null); // End stream
  }
});

const outputStream = new Writable({
  objectMode: true,
  write(chunk, encoding, callback) {
    console.log('Processed:', chunk);
    callback();
  }
});

await processor.processLargeDataset(
  inputStream,
  [
    { name: 'filter', params: { column: 'age', operator: 'gt', value: 18 } },
    { name: 'sort', params: { by: 'name' } }
  ],
  outputStream
);
```

### 2. Memory Pool Management

```typescript
class MemoryPool<T> {
  private pool: T[] = [];
  private createFn: () => T;
  private resetFn: (item: T) => void;
  private maxSize: number;
  
  constructor(
    createFn: () => T,
    resetFn: (item: T) => void,
    maxSize = 100
  ) {
    this.createFn = createFn;
    this.resetFn = resetFn;
    this.maxSize = maxSize;
  }
  
  acquire(): T {
    if (this.pool.length > 0) {
      return this.pool.pop()!;
    }
    return this.createFn();
  }
  
  release(item: T): void {
    if (this.pool.length < this.maxSize) {
      this.resetFn(item);
      this.pool.push(item);
    }
  }
  
  clear(): void {
    this.pool = [];
  }
  
  size(): number {
    return this.pool.length;
  }
}

// Usage for dataset processing
const datasetPool = new MemoryPool<Dataset>(
  () => ({ columns: [], rows: [] }),
  (dataset) => {
    dataset.columns = [];
    dataset.rows = [];
  },
  50
);

class OptimizedOperator {
  execute(input: Dataset, params: any): Dataset {
    const result = datasetPool.acquire();
    
    try {
      // Process data into the pooled dataset
      result.columns = [...input.columns];
      result.rows = input.rows.filter(row => this.matchesFilter(row, params));
      
      // Return a copy, not the pooled object
      return {
        columns: [...result.columns],
        rows: [...result.rows]
      };
    } finally {
      datasetPool.release(result);
    }
  }
  
  private matchesFilter(row: any, params: any): boolean {
    // Filter logic
    return true;
  }
}
```

### 3. Garbage Collection Optimization

```typescript
class GCOptimizedProcessor {
  private gcThreshold = 100 * 1024 * 1024; // 100MB
  private lastGCTime = 0;
  private gcInterval = 30000; // 30 seconds
  
  async processWithGCManagement<T>(
    operation: () => Promise<T>,
    options: {
      forceGC?: boolean;
      memoryThreshold?: number;
    } = {}
  ): Promise<T> {
    const startMemory = process.memoryUsage().heapUsed;
    
    try {
      const result = await operation();
      
      const endMemory = process.memoryUsage().heapUsed;
      const memoryDelta = endMemory - startMemory;
      
      // Trigger GC if memory usage is high
      if (this.shouldTriggerGC(memoryDelta, options)) {
        this.triggerGC();
      }
      
      return result;
    } catch (error) {
      // Force GC on error to clean up partial results
      this.triggerGC();
      throw error;
    }
  }
  
  private shouldTriggerGC(
    memoryDelta: number,
    options: { forceGC?: boolean; memoryThreshold?: number }
  ): boolean {
    if (options.forceGC) return true;
    
    const threshold = options.memoryThreshold || this.gcThreshold;
    const timeSinceLastGC = Date.now() - this.lastGCTime;
    
    return memoryDelta > threshold || timeSinceLastGC > this.gcInterval;
  }
  
  private triggerGC(): void {
    if (global.gc) {
      global.gc();
      this.lastGCTime = Date.now();
    }
  }
  
  getMemoryStats() {
    const usage = process.memoryUsage();
    return {
      heapUsedMB: Math.round(usage.heapUsed / 1024 / 1024),
      heapTotalMB: Math.round(usage.heapTotal / 1024 / 1024),
      externalMB: Math.round(usage.external / 1024 / 1024),
      rss: Math.round(usage.rss / 1024 / 1024)
    };
  }
}

// Usage
const gcProcessor = new GCOptimizedProcessor();

const result = await gcProcessor.processWithGCManagement(
  async () => {
    return await engine.execute(largeWorkflow, largeInputs);
  },
  { memoryThreshold: 200 * 1024 * 1024 } // 200MB
);
```

## CPU Optimization

### 1. Worker Thread Pool

```typescript
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import os from 'os';

class WorkerThreadPool {
  private workers: Worker[] = [];
  private queue: Array<{
    task: any;
    resolve: (value: any) => void;
    reject: (error: Error) => void;
  }> = [];
  private busyWorkers = new Set<Worker>();
  
  constructor(private poolSize = os.cpus().length) {
    this.initializeWorkers();
  }
  
  private initializeWorkers() {
    for (let i = 0; i < this.poolSize; i++) {
      const worker = new Worker(__filename, {
        workerData: { isWorker: true }
      });
      
      worker.on('message', (result) => {
        this.busyWorkers.delete(worker);
        this.processQueue();
        
        // Handle result
        if (result.error) {
          // Find and reject the corresponding promise
        } else {
          // Find and resolve the corresponding promise
        }
      });
      
      worker.on('error', (error) => {
        console.error('Worker error:', error);
        this.busyWorkers.delete(worker);
        this.processQueue();
      });
      
      this.workers.push(worker);
    }
  }
  
  async execute(task: {
    operatorName: string;
    input: any;
    params: any;
  }): Promise<any> {
    return new Promise((resolve, reject) => {
      this.queue.push({ task, resolve, reject });
      this.processQueue();
    });
  }
  
  private processQueue() {
    if (this.queue.length === 0) return;
    
    const availableWorker = this.workers.find(w => !this.busyWorkers.has(w));
    if (!availableWorker) return;
    
    const { task, resolve, reject } = this.queue.shift()!;
    this.busyWorkers.add(availableWorker);
    
    availableWorker.postMessage({
      task,
      resolve: resolve.toString(),
      reject: reject.toString()
    });
  }
  
  async terminate() {
    await Promise.all(this.workers.map(worker => worker.terminate()));
  }
  
  getStats() {
    return {
      totalWorkers: this.workers.length,
      busyWorkers: this.busyWorkers.size,
      queueLength: this.queue.length
    };
  }
}

// Worker thread code
if (!isMainThread && workerData?.isWorker) {
  const registry = new OperatorRegistry();
  registry.registerBuiltInOperators();
  
  parentPort?.on('message', async ({ task }) => {
    try {
      const operator = registry.get(task.operatorName);
      const result = await operator.execute(task.input, task.params);
      
      parentPort?.postMessage({ result });
    } catch (error) {
      parentPort?.postMessage({ 
        error: {
          message: error.message,
          stack: error.stack
        }
      });
    }
  });
}

// Usage
const workerPool = new WorkerThreadPool(4);

const results = await Promise.all([
  workerPool.execute({
    operatorName: 'filter',
    input: dataset1,
    params: filterParams
  }),
  workerPool.execute({
    operatorName: 'sort',
    input: dataset2,
    params: sortParams
  })
]);
```

### 2. Vectorized Operations

```typescript
class VectorizedOperations {
  // Use typed arrays for better performance
  static filterNumeric(
    values: Float64Array,
    operator: 'gt' | 'lt' | 'gte' | 'lte' | 'eq' | 'ne',
    threshold: number
  ): Uint8Array {
    const result = new Uint8Array(values.length);
    
    switch (operator) {
      case 'gt':
        for (let i = 0; i < values.length; i++) {
          result[i] = values[i] > threshold ? 1 : 0;
        }
        break;
      case 'lt':
        for (let i = 0; i < values.length; i++) {
          result[i] = values[i] < threshold ? 1 : 0;
        }
        break;
      case 'gte':
        for (let i = 0; i < values.length; i++) {
          result[i] = values[i] >= threshold ? 1 : 0;
        }
        break;
      case 'lte':
        for (let i = 0; i < values.length; i++) {
          result[i] = values[i] <= threshold ? 1 : 0;
        }
        break;
      case 'eq':
        for (let i = 0; i < values.length; i++) {
          result[i] = values[i] === threshold ? 1 : 0;
        }
        break;
      case 'ne':
        for (let i = 0; i < values.length; i++) {
          result[i] = values[i] !== threshold ? 1 : 0;
        }
        break;
    }
    
    return result;
  }
  
  static aggregateNumeric(
    values: Float64Array,
    operation: 'sum' | 'avg' | 'min' | 'max' | 'count'
  ): number {
    switch (operation) {
      case 'sum':
        let sum = 0;
        for (let i = 0; i < values.length; i++) {
          sum += values[i];
        }
        return sum;
        
      case 'avg':
        let total = 0;
        for (let i = 0; i < values.length; i++) {
          total += values[i];
        }
        return total / values.length;
        
      case 'min':
        let min = values[0];
        for (let i = 1; i < values.length; i++) {
          if (values[i] < min) min = values[i];
        }
        return min;
        
      case 'max':
        let max = values[0];
        for (let i = 1; i < values.length; i++) {
          if (values[i] > max) max = values[i];
        }
        return max;
        
      case 'count':
        return values.length;
        
      default:
        throw new Error(`Unknown operation: ${operation}`);
    }
  }
  
  static sortIndices(values: Float64Array, ascending = true): Uint32Array {
    const indices = new Uint32Array(values.length);
    for (let i = 0; i < indices.length; i++) {
      indices[i] = i;
    }
    
    // Use efficient sorting algorithm
    this.quickSortIndices(values, indices, 0, indices.length - 1, ascending);
    
    return indices;
  }
  
  private static quickSortIndices(
    values: Float64Array,
    indices: Uint32Array,
    low: number,
    high: number,
    ascending: boolean
  ) {
    if (low < high) {
      const pi = this.partitionIndices(values, indices, low, high, ascending);
      this.quickSortIndices(values, indices, low, pi - 1, ascending);
      this.quickSortIndices(values, indices, pi + 1, high, ascending);
    }
  }
  
  private static partitionIndices(
    values: Float64Array,
    indices: Uint32Array,
    low: number,
    high: number,
    ascending: boolean
  ): number {
    const pivot = values[indices[high]];
    let i = low - 1;
    
    for (let j = low; j < high; j++) {
      const shouldSwap = ascending 
        ? values[indices[j]] <= pivot
        : values[indices[j]] >= pivot;
        
      if (shouldSwap) {
        i++;
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
    }
    
    [indices[i + 1], indices[high]] = [indices[high], indices[i + 1]];
    return i + 1;
  }
}

// Optimized filter operator using vectorized operations
const optimizedFilter: Operator<Dataset, Dataset> = {
  name: 'optimizedFilter',
  description: 'High-performance filter using vectorized operations',
  inputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  outputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  execute: (input: Dataset, params: {
    column: string;
    operator: 'gt' | 'lt' | 'gte' | 'lte' | 'eq' | 'ne';
    value: number;
  }) => {
    const { column, operator, value } = params;
    
    // Extract numeric values into typed array
    const values = new Float64Array(input.rows.length);
    for (let i = 0; i < input.rows.length; i++) {
      values[i] = parseFloat(input.rows[i][column]) || 0;
    }
    
    // Perform vectorized filtering
    const mask = VectorizedOperations.filterNumeric(values, operator, value);
    
    // Apply mask to get filtered rows
    const filteredRows = [];
    for (let i = 0; i < input.rows.length; i++) {
      if (mask[i] === 1) {
        filteredRows.push(input.rows[i]);
      }
    }
    
    return {
      columns: input.columns,
      rows: filteredRows
    };
  }
};
```

## I/O Optimization

### 1. Batch Processing

```typescript
class BatchProcessor {
  async processBatches<T, R>(
    items: T[],
    processor: (batch: T[]) => Promise<R[]>,
    options: {
      batchSize?: number;
      concurrency?: number;
      onProgress?: (processed: number, total: number) => void;
    } = {}
  ): Promise<R[]> {
    const {
      batchSize = 100,
      concurrency = 3,
      onProgress
    } = options;
    
    const batches: T[][] = [];
    for (let i = 0; i < items.length; i += batchSize) {
      batches.push(items.slice(i, i + batchSize));
    }
    
    const results: R[] = [];
    let processed = 0;
    
    // Process batches with limited concurrency
    for (let i = 0; i < batches.length; i += concurrency) {
      const concurrentBatches = batches.slice(i, i + concurrency);
      
      const batchPromises = concurrentBatches.map(async (batch) => {
        const batchResult = await processor(batch);
        processed += batch.length;
        
        if (onProgress) {
          onProgress(processed, items.length);
        }
        
        return batchResult;
      });
      
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults.flat());
    }
    
    return results;
  }
}

// Usage for database operations
const batchProcessor = new BatchProcessor();

const processedData = await batchProcessor.processBatches(
  largeDataset.rows,
  async (batch) => {
    // Process batch with database
    const query = 'INSERT INTO processed_data (data) VALUES ($1)';
    const promises = batch.map(row => db.query(query, [JSON.stringify(row)]));
    await Promise.all(promises);
    return batch;
  },
  {
    batchSize: 50,
    concurrency: 5,
    onProgress: (processed, total) => {
      console.log(`Processed ${processed}/${total} rows`);
    }
  }
);
```

### 2. Connection Pooling

```typescript
class ConnectionPool<T> {
  private pool: T[] = [];
  private busy = new Set<T>();
  private waiting: Array<{
    resolve: (connection: T) => void;
    reject: (error: Error) => void;
  }> = [];
  
  constructor(
    private createConnection: () => Promise<T>,
    private validateConnection: (conn: T) => Promise<boolean>,
    private destroyConnection: (conn: T) => Promise<void>,
    private maxSize = 10,
    private minSize = 2
  ) {
    this.initialize();
  }
  
  private async initialize() {
    for (let i = 0; i < this.minSize; i++) {
      try {
        const connection = await this.createConnection();
        this.pool.push(connection);
      } catch (error) {
        console.error('Failed to create initial connection:', error);
      }
    }
  }
  
  async acquire(): Promise<T> {
    // Try to get from pool
    if (this.pool.length > 0) {
      const connection = this.pool.pop()!;
      
      // Validate connection
      try {
        const isValid = await this.validateConnection(connection);
        if (isValid) {
          this.busy.add(connection);
          return connection;
        } else {
          await this.destroyConnection(connection);
        }
      } catch (error) {
        await this.destroyConnection(connection);
      }
    }
    
    // Create new connection if under limit
    if (this.busy.size + this.pool.length < this.maxSize) {
      try {
        const connection = await this.createConnection();
        this.busy.add(connection);
        return connection;
      } catch (error) {
        // Fall through to waiting
      }
    }
    
    // Wait for available connection
    return new Promise((resolve, reject) => {
      this.waiting.push({ resolve, reject });
    });
  }
  
  async release(connection: T) {
    this.busy.delete(connection);
    
    // Serve waiting requests first
    if (this.waiting.length > 0) {
      const { resolve } = this.waiting.shift()!;
      this.busy.add(connection);
      resolve(connection);
      return;
    }
    
    // Return to pool if under max size
    if (this.pool.length < this.maxSize) {
      this.pool.push(connection);
    } else {
      await this.destroyConnection(connection);
    }
  }
  
  async drain() {
    // Wait for all busy connections to be released
    while (this.busy.size > 0) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    // Destroy all pooled connections
    await Promise.all(
      this.pool.map(conn => this.destroyConnection(conn))
    );
    
    this.pool = [];
  }
  
  getStats() {
    return {
      poolSize: this.pool.length,
      busyConnections: this.busy.size,
      waitingRequests: this.waiting.length,
      totalConnections: this.pool.length + this.busy.size
    };
  }
}

// Usage with database connections
const dbPool = new ConnectionPool(
  async () => {
    const client = new Client(connectionConfig);
    await client.connect();
    return client;
  },
  async (client) => {
    try {
      await client.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  },
  async (client) => {
    await client.end();
  },
  20, // max connections
  5   // min connections
);

// Use in operators
const databaseOperator: Operator<Dataset, Dataset> = {
  name: 'databaseQuery',
  description: 'Query database with connection pooling',
  // ... schemas
  execute: async (input: Dataset, params: { query: string }) => {
    const client = await dbPool.acquire();
    
    try {
      const result = await client.query(params.query);
      return {
        columns: result.fields.map(f => f.name),
        rows: result.rows
      };
    } finally {
      await dbPool.release(client);
    }
  }
};
```

## Caching Strategies

### 1. Multi-Level Caching

```typescript
class MultiLevelCache {
  private l1Cache = new Map<string, any>(); // Memory cache
  private l2Cache: any; // Redis cache
  private l3Cache: any; // Disk cache
  
  constructor(
    private l1MaxSize = 1000,
    private l1TTL = 300000, // 5 minutes
    private l2TTL = 3600000, // 1 hour
    private l3TTL = 86400000 // 24 hours
  ) {}
  
  async get(key: string): Promise<any> {
    // Try L1 cache first
    const l1Result = this.l1Cache.get(key);
    if (l1Result && Date.now() - l1Result.timestamp < this.l1TTL) {
      return l1Result.value;
    }
    
    // Try L2 cache
    if (this.l2Cache) {
      const l2Result = await this.l2Cache.get(key);
      if (l2Result) {
        // Promote to L1
        this.setL1(key, l2Result);
        return l2Result;
      }
    }
    
    // Try L3 cache
    if (this.l3Cache) {
      const l3Result = await this.l3Cache.get(key);
      if (l3Result) {
        // Promote to L2 and L1
        if (this.l2Cache) {
          await this.l2Cache.set(key, l3Result, this.l2TTL);
        }
        this.setL1(key, l3Result);
        return l3Result;
      }
    }
    
    return null;
  }
  
  async set(key: string, value: any): Promise<void> {
    // Set in all levels
    this.setL1(key, value);
    
    if (this.l2Cache) {
      await this.l2Cache.set(key, value, this.l2TTL);
    }
    
    if (this.l3Cache) {
      await this.l3Cache.set(key, value, this.l3TTL);
    }
  }
  
  private setL1(key: string, value: any): void {
    // Implement LRU eviction
    if (this.l1Cache.size >= this.l1MaxSize) {
      const firstKey = this.l1Cache.keys().next().value;
      this.l1Cache.delete(firstKey);
    }
    
    this.l1Cache.set(key, {
      value,
      timestamp: Date.now()
    });
  }
  
  async invalidate(key: string): Promise<void> {
    this.l1Cache.delete(key);
    
    if (this.l2Cache) {
      await this.l2Cache.del(key);
    }
    
    if (this.l3Cache) {
      await this.l3Cache.del(key);
    }
  }
  
  getStats() {
    return {
      l1Size: this.l1Cache.size,
      l1MaxSize: this.l1MaxSize
    };
  }
}
```

### 2. Intelligent Cache Warming

```typescript
class CacheWarmer {
  constructor(
    private cache: MultiLevelCache,
    private engine: ExecutionEngine
  ) {}
  
  async warmCache(
    workflows: Array<{ workflow: Workflow, inputs: any }>,
    options: {
      concurrency?: number;
      priority?: 'high' | 'medium' | 'low';
    } = {}
  ) {
    const { concurrency = 3, priority = 'medium' } = options;
    
    // Sort by priority and estimated execution time
    const sortedWorkflows = workflows.sort((a, b) => {
      const aComplexity = this.calculateComplexity(a.workflow);
      const bComplexity = this.calculateComplexity(b.workflow);
      return aComplexity - bComplexity; // Warm simpler workflows first
    });
    
    // Process in batches
    for (let i = 0; i < sortedWorkflows.length; i += concurrency) {
      const batch = sortedWorkflows.slice(i, i + concurrency);
      
      const promises = batch.map(async ({ workflow, inputs }) => {
        try {
          const cacheKey = this.generateCacheKey(workflow, inputs);
          
          // Check if already cached
          const cached = await this.cache.get(cacheKey);
          if (cached) return;
          
          // Execute and cache
          const result = await this.engine.execute(workflow, inputs);
          await this.cache.set(cacheKey, result);
          
          console.log(`Warmed cache for workflow: ${workflow.id || 'unnamed'}`);
        } catch (error) {
          console.warn(`Failed to warm cache for workflow:`, error.message);
        }
      });
      
      await Promise.all(promises);
      
      // Add delay between batches to avoid overwhelming the system
      if (i + concurrency < sortedWorkflows.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
  }
  
  private calculateComplexity(workflow: Workflow): number {
    // Simple complexity calculation based on node count and types
    let complexity = workflow.nodes.length;
    
    workflow.nodes.forEach(node => {
      switch (node.operator) {
        case 'javascript':
          complexity += 5; // JavaScript nodes are more expensive
          break;
        case 'merge':
          complexity += 3; // Merge operations are moderately expensive
          break;
        case 'group':
          complexity += 2; // Group operations are somewhat expensive
          break;
        default:
          complexity += 1;
      }
    });
    
    return complexity;
  }
  
  private generateCacheKey(workflow: Workflow, inputs: any): string {
    const workflowHash = require('crypto')
      .createHash('md5')
      .update(JSON.stringify(workflow))
      .digest('hex');
    
    const inputsHash = require('crypto')
      .createHash('md5')
      .update(JSON.stringify(inputs))
      .digest('hex');
    
    return `workflow:${workflowHash}:${inputsHash}`;
  }
}
```

## Monitoring and Alerting

### 1. Performance Metrics Collection

```typescript
class PerformanceMetrics {
  private metrics = new Map<string, any>();
  private alerts: Array<{
    condition: (metrics: any) => boolean;
    action: (metrics: any) => void;
    name: string;
  }> = [];
  
  recordExecution(
    operatorName: string,
    duration: number,
    memoryUsed: number,
    success: boolean
  ) {
    const key = `operator:${operatorName}`;
    const existing = this.metrics.get(key) || {
      executions: 0,
      totalDuration: 0,
      totalMemory: 0,
      successes: 0,
      failures: 0,
      maxDuration: 0,
      maxMemory: 0
    };
    
    existing.executions++;
    existing.totalDuration += duration;
    existing.totalMemory += memoryUsed;
    existing.maxDuration = Math.max(existing.maxDuration, duration);
    existing.maxMemory = Math.max(existing.maxMemory, memoryUsed);
    
    if (success) {
      existing.successes++;
    } else {
      existing.failures++;
    }
    
    this.metrics.set(key, existing);
    
    // Check alerts
    this.checkAlerts();
  }
  
  addAlert(
    name: string,
    condition: (metrics: any) => boolean,
    action: (metrics: any) => void
  ) {
    this.alerts.push({ name, condition, action });
  }
  
  private checkAlerts() {
    const allMetrics = Object.fromEntries(this.metrics);
    
    this.alerts.forEach(alert => {
      try {
        if (alert.condition(allMetrics)) {
          alert.action(allMetrics);
        }
      } catch (error) {
        console.error(`Alert ${alert.name} failed:`, error);
      }
    });
  }
  
  getMetrics() {
    const result = new Map();
    
    for (const [key, value] of this.metrics) {
      result.set(key, {
        ...value,
        avgDuration: value.totalDuration / value.executions,
        avgMemory: value.totalMemory / value.executions,
        successRate: value.successes / value.executions
      });
    }
    
    return result;
  }
  
  generateReport(): string {
    const metrics = this.getMetrics();
    let report = 'Performance Metrics Report\n';
    report += '==========================\n\n';
    
    for (const [key, value] of metrics) {
      report += `${key}:\n`;
      report += `  Executions: ${value.executions}\n`;
      report += `  Success Rate: ${(value.successRate * 100).toFixed(2)}%\n`;
      report += `  Avg Duration: ${value.avgDuration.toFixed(2)}ms\n`;
      report += `  Max Duration: ${value.maxDuration.toFixed(2)}ms\n`;
      report += `  Avg Memory: ${(value.avgMemory / 1024 / 1024).toFixed(2)}MB\n`;
      report += `  Max Memory: ${(value.maxMemory / 1024 / 1024).toFixed(2)}MB\n\n`;
    }
    
    return report;
  }
}

// Usage
const metrics = new PerformanceMetrics();

// Add performance alerts
metrics.addAlert(
  'High Memory Usage',
  (metrics) => {
    return Object.values(metrics).some((m: any) => 
      m.avgMemory > 100 * 1024 * 1024 // 100MB
    );
  },
  (metrics) => {
    console.warn('High memory usage detected:', metrics);
    // Send notification, scale resources, etc.
  }
);

metrics.addAlert(
  'Low Success Rate',
  (metrics) => {
    return Object.values(metrics).some((m: any) => 
      m.successRate < 0.95 && m.executions > 10
    );
  },
  (metrics) => {
    console.error('Low success rate detected:', metrics);
    // Alert operations team
  }
);
```

This performance optimization guide provides comprehensive strategies for maximizing the efficiency of the JSON Data Processor SDK across different dimensions including memory, CPU, I/O, and caching. These techniques can be selectively applied based on specific performance requirements and constraints.