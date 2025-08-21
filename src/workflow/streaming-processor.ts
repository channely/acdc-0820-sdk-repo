/**
 * Streaming processor for handling large datasets efficiently
 */

import { Dataset } from '../types/core';

/**
 * Stream chunk for processing data in batches
 */
export interface StreamChunk<T = any> {
  data: T[];
  index: number;
  isLast: boolean;
  totalSize?: number;
}

/**
 * Streaming configuration options
 */
export interface StreamingOptions {
  chunkSize: number;
  maxMemoryUsage?: number;
  enableBackpressure?: boolean;
  parallelChunks?: number;
}

/**
 * Stream processor for handling large datasets
 */
export class StreamingProcessor {
  private defaultOptions: StreamingOptions = {
    chunkSize: 1000,
    maxMemoryUsage: 100 * 1024 * 1024, // 100MB
    enableBackpressure: true,
    parallelChunks: 1
  };

  /**
   * Process a dataset in streaming fashion
   */
  async *processDatasetStream(
    dataset: Dataset,
    processor: (chunk: Dataset) => Promise<Dataset> | Dataset,
    options: Partial<StreamingOptions> = {}
  ): AsyncGenerator<Dataset, void, unknown> {
    const opts = { ...this.defaultOptions, ...options };
    const chunks = this.chunkDataset(dataset, opts.chunkSize);

    for await (const chunk of chunks) {
      const chunkDataset: Dataset = {
        columns: dataset.columns,
        rows: chunk.data,
        metadata: {
          ...dataset.metadata,
          totalRows: chunk.data.length
        }
      };

      const result = await processor(chunkDataset);
      yield result;
    }
  }

  /**
   * Process multiple datasets in parallel streams
   */
  async *processParallelStreams<T>(
    datasets: Dataset[],
    processor: (dataset: Dataset) => Promise<T> | T,
    options: Partial<StreamingOptions> = {}
  ): AsyncGenerator<T[], void, unknown> {
    const opts = { ...this.defaultOptions, ...options };
    const streams = datasets.map(dataset => 
      this.processDatasetStream(dataset, async (chunk) => {
        const result = await processor(chunk);
        return chunk; // Return chunk for streaming, actual result is T
      }, opts)
    );

    // Process streams in parallel
    const results: T[] = [];
    let activeStreams = streams.length;

    while (activeStreams > 0) {
      const promises = streams.map(async (stream, index) => {
        const { value, done } = await stream.next();
        if (done) {
          activeStreams--;
          return null;
        }
        return { index, value };
      });

      const settled = await Promise.allSettled(promises);
      const batch: T[] = [];

      for (const result of settled) {
        if (result.status === 'fulfilled' && result.value) {
          const processed = await processor(datasets[result.value.index]);
          batch.push(processed);
        }
      }

      if (batch.length > 0) {
        yield batch;
      }
    }
  }

  /**
   * Chunk a dataset into smaller pieces
   */
  private async *chunkDataset(
    dataset: Dataset,
    chunkSize: number
  ): AsyncGenerator<StreamChunk<Record<string, any>>, void, unknown> {
    const totalRows = dataset.rows.length;
    let index = 0;

    for (let i = 0; i < totalRows; i += chunkSize) {
      const chunk = dataset.rows.slice(i, i + chunkSize);
      const isLast = i + chunkSize >= totalRows;

      yield {
        data: chunk,
        index: index++,
        isLast,
        totalSize: totalRows
      };
    }
  }

  /**
   * Merge streaming results back into a single dataset
   */
  async mergeStreamResults(
    streamResults: AsyncGenerator<Dataset, void, unknown>,
    originalColumns: string[]
  ): Promise<Dataset> {
    const allRows: Record<string, any>[] = [];
    let totalRows = 0;

    for await (const chunk of streamResults) {
      allRows.push(...chunk.rows);
      totalRows += chunk.rows.length;
    }

    return {
      columns: originalColumns,
      rows: allRows,
      metadata: {
        totalRows,
        schema: {} // Would be inferred from data
      }
    };
  }

  /**
   * Estimate memory usage of a dataset
   */
  estimateMemoryUsage(dataset: Dataset): number {
    try {
      // Rough estimation based on JSON serialization
      const sampleSize = Math.min(100, dataset.rows.length);
      const sample = dataset.rows.slice(0, sampleSize);
      const sampleJson = JSON.stringify({
        columns: dataset.columns,
        rows: sample
      });
      
      const bytesPerRow = sampleJson.length / sampleSize;
      return bytesPerRow * dataset.rows.length * 2; // UTF-16 factor
    } catch (error) {
      // Fallback estimation
      return dataset.rows.length * dataset.columns.length * 50; // 50 bytes per cell
    }
  }

  /**
   * Check if dataset should be processed in streaming mode
   */
  shouldUseStreaming(dataset: Dataset, maxMemoryUsage: number = 100 * 1024 * 1024): boolean {
    const estimatedSize = this.estimateMemoryUsage(dataset);
    return estimatedSize > maxMemoryUsage;
  }

  /**
   * Create a backpressure-aware processor
   */
  createBackpressureProcessor<T, R>(
    processor: (item: T) => Promise<R> | R,
    maxConcurrency: number = 10
  ): (items: T[]) => Promise<R[]> {
    return async (items: T[]): Promise<R[]> => {
      const results: R[] = [];
      const semaphore = new Semaphore(maxConcurrency);

      const promises = items.map(async (item, index) => {
        await semaphore.acquire();
        try {
          const result = await processor(item);
          results[index] = result;
        } finally {
          semaphore.release();
        }
      });

      await Promise.all(promises);
      return results;
    };
  }

  /**
   * Process dataset with automatic streaming decision
   */
  async processDatasetAuto(
    dataset: Dataset,
    processor: (chunk: Dataset) => Promise<Dataset> | Dataset,
    options: Partial<StreamingOptions> = {}
  ): Promise<Dataset> {
    const opts = { ...this.defaultOptions, ...options };
    
    if (this.shouldUseStreaming(dataset, opts.maxMemoryUsage)) {
      // Use streaming for large datasets
      const streamResults = this.processDatasetStream(dataset, processor, opts);
      return this.mergeStreamResults(streamResults, dataset.columns);
    } else {
      // Process directly for small datasets
      return await processor(dataset);
    }
  }
}

/**
 * Simple semaphore for controlling concurrency
 */
class Semaphore {
  private permits: number;
  private waitQueue: Array<() => void> = [];

  constructor(permits: number) {
    this.permits = permits;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      this.waitQueue.push(resolve);
    });
  }

  release(): void {
    this.permits++;
    if (this.waitQueue.length > 0) {
      const resolve = this.waitQueue.shift();
      if (resolve) {
        this.permits--;
        resolve();
      }
    }
  }
}