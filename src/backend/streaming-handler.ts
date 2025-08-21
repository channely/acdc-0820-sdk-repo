/**
 * Streaming handler for large dataset processing in backend API
 */

import { Response } from 'express';
import { Transform, Readable, pipeline } from 'stream';
import { promisify } from 'util';
import { Dataset } from '../types/core.js';

const pipelineAsync = promisify(pipeline);

/**
 * Streaming options
 */
export interface StreamingOptions {
  chunkSize: number;
  maxMemoryUsage: number;
  compressionLevel?: number;
  enableBackpressure?: boolean;
  timeout?: number;
}

/**
 * Stream processing result
 */
export interface StreamResult {
  totalChunks: number;
  totalRows: number;
  processingTime: number;
  memoryPeak: number;
  errors: Error[];
}

/**
 * Streaming handler for processing large datasets
 */
export class StreamingHandler {
  private options: StreamingOptions;
  private defaultOptions: StreamingOptions = {
    chunkSize: 1000,
    maxMemoryUsage: 100 * 1024 * 1024, // 100MB
    compressionLevel: 6,
    enableBackpressure: true,
    timeout: 300000 // 5 minutes
  };

  constructor(options: Partial<StreamingOptions> = {}) {
    this.options = { ...this.defaultOptions, ...options };
  }

  /**
   * Check if dataset should be processed with streaming
   */
  shouldUseStreaming(dataset: Dataset): boolean {
    const estimatedSize = this.estimateDatasetSize(dataset);
    return estimatedSize > this.options.maxMemoryUsage * 0.5; // Use streaming if > 50% of memory limit
  }

  /**
   * Create a streaming response for workflow execution
   */
  createStreamingResponse(res: Response): {
    writeChunk: (chunk: any) => void;
    writeError: (error: Error) => void;
    end: (result?: any) => void;
  } {
    // Set streaming headers
    res.setHeader('Content-Type', 'application/x-ndjson'); // Newline Delimited JSON
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    let chunkCount = 0;
    const startTime = Date.now();

    return {
      writeChunk: (chunk: any) => {
        try {
          const data = {
            type: 'chunk',
            index: chunkCount++,
            timestamp: new Date().toISOString(),
            data: chunk
          };
          res.write(JSON.stringify(data) + '\n');
        } catch (error) {
          console.error('Error writing chunk:', error);
        }
      },

      writeError: (error: Error) => {
        try {
          const errorData = {
            type: 'error',
            timestamp: new Date().toISOString(),
            error: {
              message: error.message,
              stack: error.stack,
              name: error.name
            }
          };
          res.write(JSON.stringify(errorData) + '\n');
        } catch (writeError) {
          console.error('Error writing error chunk:', writeError);
        }
      },

      end: (result?: any) => {
        try {
          const endData = {
            type: 'end',
            timestamp: new Date().toISOString(),
            summary: {
              totalChunks: chunkCount,
              processingTime: Date.now() - startTime,
              result
            }
          };
          res.write(JSON.stringify(endData) + '\n');
          res.end();
        } catch (error) {
          console.error('Error ending stream:', error);
          res.end();
        }
      }
    };
  }

  /**
   * Process dataset in streaming chunks
   */
  async processDatasetStream<T>(
    dataset: Dataset,
    processor: (chunk: Dataset) => Promise<T>,
    onChunk?: (chunk: T, index: number) => void,
    onError?: (error: Error, chunkIndex: number) => void
  ): Promise<StreamResult> {
    const startTime = Date.now();
    const result: StreamResult = {
      totalChunks: 0,
      totalRows: dataset.rows.length,
      processingTime: 0,
      memoryPeak: 0,
      errors: []
    };

    try {
      const chunks = this.chunkDataset(dataset, this.options.chunkSize);
      
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        result.totalChunks++;

        try {
          // Monitor memory usage
          const memoryBefore = process.memoryUsage().heapUsed;
          
          // Process chunk
          const processed = await processor(chunk);
          
          // Update memory peak
          const memoryAfter = process.memoryUsage().heapUsed;
          result.memoryPeak = Math.max(result.memoryPeak, memoryAfter);

          // Call chunk callback
          if (onChunk) {
            onChunk(processed, i);
          }

          // Check memory pressure and apply backpressure if needed
          if (this.options.enableBackpressure && memoryAfter > this.options.maxMemoryUsage) {
            await this.applyBackpressure();
          }

        } catch (error) {
          const chunkError = error instanceof Error ? error : new Error(String(error));
          result.errors.push(chunkError);
          
          if (onError) {
            onError(chunkError, i);
          }
        }
      }

    } catch (error) {
      const streamError = error instanceof Error ? error : new Error(String(error));
      result.errors.push(streamError);
    }

    result.processingTime = Date.now() - startTime;
    return result;
  }

  /**
   * Create a readable stream from dataset
   */
  createDatasetStream(dataset: Dataset): Readable {
    const chunks = this.chunkDataset(dataset, this.options.chunkSize);
    let currentIndex = 0;

    return new Readable({
      objectMode: true,
      read() {
        if (currentIndex < chunks.length) {
          this.push(chunks[currentIndex++]);
        } else {
          this.push(null); // End of stream
        }
      }
    });
  }

  /**
   * Create a transform stream for processing chunks
   */
  createProcessorStream<T>(
    processor: (chunk: Dataset) => Promise<T>
  ): Transform {
    return new Transform({
      objectMode: true,
      async transform(chunk: Dataset, encoding, callback) {
        try {
          const result = await processor(chunk);
          callback(null, result);
        } catch (error) {
          callback(error instanceof Error ? error : new Error(String(error)));
        }
      }
    });
  }

  /**
   * Create a JSON Lines output stream
   */
  createJsonLinesStream(res: Response): Transform {
    return new Transform({
      objectMode: true,
      transform(chunk, encoding, callback) {
        try {
          const jsonLine = JSON.stringify(chunk) + '\n';
          callback(null, jsonLine);
        } catch (error) {
          callback(error instanceof Error ? error : new Error(String(error)));
        }
      }
    });
  }

  /**
   * Process dataset using Node.js streams pipeline
   */
  async processWithPipeline<T>(
    dataset: Dataset,
    processor: (chunk: Dataset) => Promise<T>,
    res: Response
  ): Promise<void> {
    const datasetStream = this.createDatasetStream(dataset);
    const processorStream = this.createProcessorStream(processor);
    const jsonLinesStream = this.createJsonLinesStream(res);

    // Set response headers
    res.setHeader('Content-Type', 'application/x-ndjson');
    res.setHeader('Transfer-Encoding', 'chunked');

    try {
      await pipelineAsync(
        datasetStream,
        processorStream,
        jsonLinesStream,
        res
      );
    } catch (error) {
      console.error('Pipeline error:', error);
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          error: {
            code: 'STREAMING_ERROR',
            message: error instanceof Error ? error.message : 'Streaming pipeline failed'
          }
        });
      }
    }
  }

  /**
   * Split dataset into chunks
   */
  private chunkDataset(dataset: Dataset, chunkSize: number): Dataset[] {
    const chunks: Dataset[] = [];
    const totalRows = dataset.rows.length;

    for (let i = 0; i < totalRows; i += chunkSize) {
      const chunkRows = dataset.rows.slice(i, i + chunkSize);
      chunks.push({
        columns: dataset.columns,
        rows: chunkRows,
        metadata: {
          totalRows: chunkRows.length,
          schema: dataset.metadata?.schema || {}
        }
      });
    }

    return chunks;
  }

  /**
   * Estimate dataset memory size
   */
  private estimateDatasetSize(dataset: Dataset): number {
    try {
      // Estimate based on first few rows
      const sampleSize = Math.min(10, dataset.rows.length);
      const sampleRows = dataset.rows.slice(0, sampleSize);
      const sampleDataset = {
        columns: dataset.columns,
        rows: sampleRows,
        metadata: dataset.metadata
      };

      const sampleSizeBytes = JSON.stringify(sampleDataset).length * 2; // UTF-16
      const avgRowSize = sampleSizeBytes / sampleSize;
      
      return avgRowSize * dataset.rows.length;
    } catch (error) {
      // Fallback estimation
      return dataset.rows.length * 1024; // 1KB per row estimate
    }
  }

  /**
   * Apply backpressure by pausing execution
   */
  private async applyBackpressure(): Promise<void> {
    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }

    // Wait for memory to stabilize
    await new Promise(resolve => setTimeout(resolve, 100));

    // Check if memory is still high
    const currentMemory = process.memoryUsage().heapUsed;
    if (currentMemory > this.options.maxMemoryUsage) {
      console.warn(`Memory usage high: ${Math.round(currentMemory / 1024 / 1024)}MB`);
      // Additional pause for memory pressure
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  /**
   * Get streaming statistics
   */
  getStats(): {
    options: StreamingOptions;
    memoryUsage: NodeJS.MemoryUsage;
    uptime: number;
  } {
    return {
      options: { ...this.options },
      memoryUsage: process.memoryUsage(),
      uptime: process.uptime()
    };
  }

  /**
   * Update streaming options
   */
  updateOptions(newOptions: Partial<StreamingOptions>): void {
    this.options = { ...this.options, ...newOptions };
  }
}