# Advanced Usage Guide

Explore advanced features and patterns for complex data processing scenarios with the JSON Data Processor SDK.

## Overview

This guide covers advanced usage patterns, optimization techniques, and complex workflow scenarios that go beyond basic operator usage.

## Complex Workflow Patterns

### 1. Conditional Execution

Execute different processing paths based on data characteristics:

```typescript
import { 
  ExecutionEngine, 
  OperatorRegistry, 
  javascript 
} from 'json-data-processor-sdk';

const conditionalWorkflow = {
  nodes: [
    {
      id: 'input1',
      type: 'input',
      operator: 'input',
      params: {},
      inputs: [],
      outputs: ['data']
    },
    {
      id: 'condition1',
      type: 'javascript',
      operator: 'javascript',
      params: {
        code: `
          // Check if dataset is large
          const isLarge = input1.rows.length > 1000;
          return { isLarge, rowCount: input1.rows.length };
        `,
        inputNames: ['input1'],
        outputType: 'object'
      },
      inputs: ['data'],
      outputs: ['condition']
    },
    {
      id: 'fastProcess',
      type: 'filter',
      operator: 'filter',
      params: {
        column: 'status',
        operator: 'eq',
        value: 'active'
      },
      inputs: ['data'],
      outputs: ['result'],
      condition: { nodeId: 'condition1', path: 'isLarge', value: false }
    },
    {
      id: 'batchProcess',
      type: 'javascript',
      operator: 'javascript',
      params: {
        code: `
          // Process in batches for large datasets
          const batchSize = 100;
          const batches = [];
          
          for (let i = 0; i < input1.rows.length; i += batchSize) {
            const batch = input1.rows.slice(i, i + batchSize);
            const filtered = batch.filter(row => row.status === 'active');
            batches.push(...filtered);
          }
          
          return {
            columns: input1.columns,
            rows: batches
          };
        `,
        inputNames: ['input1'],
        outputType: 'dataset'
      },
      inputs: ['data'],
      outputs: ['result'],
      condition: { nodeId: 'condition1', path: 'isLarge', value: true }
    }
  ],
  edges: [
    { from: 'input1', to: 'condition1', fromPort: 'data', toPort: 'data' },
    { from: 'input1', to: 'fastProcess', fromPort: 'data', toPort: 'data' },
    { from: 'input1', to: 'batchProcess', fromPort: 'data', toPort: 'data' }
  ]
};
```

### 2. Parallel Processing Branches

Process data through multiple parallel paths and merge results:

```typescript
const parallelWorkflow = {
  nodes: [
    {
      id: 'input1',
      type: 'input',
      operator: 'input',
      params: {},
      inputs: [],
      outputs: ['data']
    },
    // Branch 1: Statistical analysis
    {
      id: 'stats1',
      type: 'javascript',
      operator: 'javascript',
      params: {
        code: `
          const numericColumns = input1.columns.filter(col => 
            input1.rows.every(row => typeof row[col] === 'number')
          );
          
          const stats = numericColumns.map(col => {
            const values = input1.rows.map(row => row[col]);
            const sum = values.reduce((a, b) => a + b, 0);
            const avg = sum / values.length;
            const min = Math.min(...values);
            const max = Math.max(...values);
            
            return {
              column: col,
              sum,
              average: avg,
              min,
              max,
              count: values.length
            };
          });
          
          return {
            columns: ['column', 'sum', 'average', 'min', 'max', 'count'],
            rows: stats
          };
        `,
        inputNames: ['input1'],
        outputType: 'dataset'
      },
      inputs: ['data'],
      outputs: ['statistics']
    },
    // Branch 2: Data quality analysis
    {
      id: 'quality1',
      type: 'javascript',
      operator: 'javascript',
      params: {
        code: `
          const qualityReport = input1.columns.map(col => {
            const values = input1.rows.map(row => row[col]);
            const nullCount = values.filter(v => v == null).length;
            const emptyCount = values.filter(v => v === '').length;
            const uniqueCount = new Set(values).size;
            
            return {
              column: col,
              total_rows: values.length,
              null_count: nullCount,
              empty_count: emptyCount,
              unique_count: uniqueCount,
              completeness: ((values.length - nullCount - emptyCount) / values.length * 100).toFixed(2)
            };
          });
          
          return {
            columns: ['column', 'total_rows', 'null_count', 'empty_count', 'unique_count', 'completeness'],
            rows: qualityReport
          };
        `,
        inputNames: ['input1'],
        outputType: 'dataset'
      },
      inputs: ['data'],
      outputs: ['quality']
    },
    // Merge results
    {
      id: 'merge1',
      type: 'javascript',
      operator: 'javascript',
      params: {
        code: `
          return {
            statistics: input1,
            quality: input2,
            summary: {
              total_columns: input1.rows.length,
              analysis_timestamp: new Date().toISOString()
            }
          };
        `,
        inputNames: ['input1', 'input2'],
        outputType: 'object'
      },
      inputs: ['statistics', 'quality'],
      outputs: ['report']
    }
  ],
  edges: [
    { from: 'input1', to: 'stats1', fromPort: 'data', toPort: 'data' },
    { from: 'input1', to: 'quality1', fromPort: 'data', toPort: 'data' },
    { from: 'stats1', to: 'merge1', fromPort: 'statistics', toPort: 'statistics' },
    { from: 'quality1', to: 'merge1', fromPort: 'quality', toPort: 'quality' }
  ]
};
```

### 3. Iterative Processing

Implement loops and iterative refinement:

```typescript
class IterativeProcessor {
  private maxIterations = 10;
  private convergenceThreshold = 0.001;
  
  async processUntilConvergence(
    engine: ExecutionEngine,
    workflow: Workflow,
    initialData: any
  ) {
    let currentData = initialData;
    let iteration = 0;
    let converged = false;
    
    while (iteration < this.maxIterations && !converged) {
      const result = await engine.execute(workflow, {
        input: currentData,
        iteration: iteration
      });
      
      // Check convergence
      const convergenceCheck = this.checkConvergence(currentData, result);
      converged = convergenceCheck.converged;
      
      console.log(`Iteration ${iteration + 1}: ${convergenceCheck.metric}`);
      
      currentData = result;
      iteration++;
    }
    
    return {
      result: currentData,
      iterations: iteration,
      converged
    };
  }
  
  private checkConvergence(previous: any, current: any) {
    // Implement your convergence logic
    const previousSum = previous.rows?.reduce((sum: number, row: any) => 
      sum + (row.value || 0), 0) || 0;
    const currentSum = current.rows?.reduce((sum: number, row: any) => 
      sum + (row.value || 0), 0) || 0;
    
    const difference = Math.abs(currentSum - previousSum);
    const metric = difference / Math.max(previousSum, 1);
    
    return {
      converged: metric < this.convergenceThreshold,
      metric: metric.toFixed(6)
    };
  }
}

// Usage
const processor = new IterativeProcessor();
const result = await processor.processUntilConvergence(
  engine, 
  iterativeWorkflow, 
  initialDataset
);
```

## Advanced Data Transformations

### 1. Time Series Processing

```typescript
const timeSeriesProcessor = {
  name: 'timeSeriesProcessor',
  description: 'Advanced time series data processing',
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
    timestampColumn: string;
    valueColumn: string;
    operations: Array<{
      type: 'moving_average' | 'exponential_smoothing' | 'seasonal_decomposition';
      window?: number;
      alpha?: number;
    }>;
  }) => {
    const { timestampColumn, valueColumn, operations } = params;
    
    // Sort by timestamp
    const sortedRows = [...input.rows].sort((a, b) => 
      new Date(a[timestampColumn]).getTime() - new Date(b[timestampColumn]).getTime()
    );
    
    let processedRows = sortedRows.map(row => ({ ...row }));
    
    operations.forEach(operation => {
      switch (operation.type) {
        case 'moving_average':
          processedRows = addMovingAverage(
            processedRows, 
            valueColumn, 
            operation.window || 5
          );
          break;
          
        case 'exponential_smoothing':
          processedRows = addExponentialSmoothing(
            processedRows, 
            valueColumn, 
            operation.alpha || 0.3
          );
          break;
          
        case 'seasonal_decomposition':
          processedRows = addSeasonalDecomposition(
            processedRows, 
            timestampColumn,
            valueColumn
          );
          break;
      }
    });
    
    return {
      columns: Object.keys(processedRows[0] || {}),
      rows: processedRows
    };
  }
};

function addMovingAverage(rows: any[], valueColumn: string, window: number) {
  return rows.map((row, index) => {
    const start = Math.max(0, index - window + 1);
    const windowData = rows.slice(start, index + 1);
    const average = windowData.reduce((sum, r) => sum + (r[valueColumn] || 0), 0) / windowData.length;
    
    return {
      ...row,
      [`${valueColumn}_ma_${window}`]: average
    };
  });
}

function addExponentialSmoothing(rows: any[], valueColumn: string, alpha: number) {
  let smoothed = rows[0]?.[valueColumn] || 0;
  
  return rows.map((row, index) => {
    if (index > 0) {
      smoothed = alpha * (row[valueColumn] || 0) + (1 - alpha) * smoothed;
    }
    
    return {
      ...row,
      [`${valueColumn}_ema`]: smoothed
    };
  });
}
```

### 2. Machine Learning Integration

```typescript
import * as tf from '@tensorflow/tfjs-node';

const mlProcessor = {
  name: 'mlProcessor',
  description: 'Machine learning data processing',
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
  execute: async (input: Dataset, params: {
    operation: 'clustering' | 'anomaly_detection' | 'prediction';
    features: string[];
    modelPath?: string;
    clusterCount?: number;
  }) => {
    const { operation, features, modelPath, clusterCount = 3 } = params;
    
    // Extract feature data
    const featureData = input.rows.map(row => 
      features.map(feature => parseFloat(row[feature]) || 0)
    );
    
    const tensor = tf.tensor2d(featureData);
    
    switch (operation) {
      case 'clustering':
        return await performClustering(input, tensor, clusterCount);
        
      case 'anomaly_detection':
        return await detectAnomalies(input, tensor);
        
      case 'prediction':
        if (!modelPath) throw new Error('Model path required for prediction');
        return await makePredictions(input, tensor, modelPath);
        
      default:
        throw new Error(`Unknown ML operation: ${operation}`);
    }
  }
};

async function performClustering(input: Dataset, tensor: tf.Tensor2D, k: number) {
  // Simple K-means clustering implementation
  const centroids = tf.randomNormal([k, tensor.shape[1]]);
  
  // Simplified clustering logic
  const distances = tf.norm(
    tf.sub(
      tf.expandDims(tensor, 1),
      tf.expandDims(centroids, 0)
    ),
    2,
    2
  );
  
  const assignments = tf.argMin(distances, 1);
  const clusterLabels = await assignments.data();
  
  const resultRows = input.rows.map((row, index) => ({
    ...row,
    cluster: clusterLabels[index]
  }));
  
  tensor.dispose();
  centroids.dispose();
  distances.dispose();
  assignments.dispose();
  
  return {
    columns: [...input.columns, 'cluster'],
    rows: resultRows
  };
}
```

### 3. Graph Processing

```typescript
interface GraphNode {
  id: string;
  properties: Record<string, any>;
}

interface GraphEdge {
  from: string;
  to: string;
  weight?: number;
  properties?: Record<string, any>;
}

const graphProcessor = {
  name: 'graphProcessor',
  description: 'Process graph data structures',
  inputSchema: {
    type: 'object',
    properties: {
      nodes: { type: 'array' },
      edges: { type: 'array' }
    },
    required: ['nodes', 'edges']
  },
  outputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  execute: (input: { nodes: GraphNode[], edges: GraphEdge[] }, params: {
    operation: 'pagerank' | 'shortest_path' | 'community_detection' | 'centrality';
    sourceNode?: string;
    targetNode?: string;
    iterations?: number;
    dampingFactor?: number;
  }) => {
    const { operation, sourceNode, targetNode, iterations = 10, dampingFactor = 0.85 } = params;
    
    switch (operation) {
      case 'pagerank':
        return calculatePageRank(input, iterations, dampingFactor);
        
      case 'shortest_path':
        if (!sourceNode || !targetNode) {
          throw new Error('Source and target nodes required for shortest path');
        }
        return findShortestPath(input, sourceNode, targetNode);
        
      case 'community_detection':
        return detectCommunities(input);
        
      case 'centrality':
        return calculateCentrality(input);
        
      default:
        throw new Error(`Unknown graph operation: ${operation}`);
    }
  }
};

function calculatePageRank(
  graph: { nodes: GraphNode[], edges: GraphEdge[] },
  iterations: number,
  dampingFactor: number
) {
  const nodeCount = graph.nodes.length;
  const nodeIndex = new Map(graph.nodes.map((node, index) => [node.id, index]));
  
  // Initialize PageRank values
  let pageRank = new Array(nodeCount).fill(1 / nodeCount);
  
  // Build adjacency matrix
  const adjacency = Array(nodeCount).fill(null).map(() => Array(nodeCount).fill(0));
  const outDegree = new Array(nodeCount).fill(0);
  
  graph.edges.forEach(edge => {
    const fromIndex = nodeIndex.get(edge.from);
    const toIndex = nodeIndex.get(edge.to);
    
    if (fromIndex !== undefined && toIndex !== undefined) {
      adjacency[fromIndex][toIndex] = 1;
      outDegree[fromIndex]++;
    }
  });
  
  // PageRank iterations
  for (let iter = 0; iter < iterations; iter++) {
    const newPageRank = new Array(nodeCount).fill((1 - dampingFactor) / nodeCount);
    
    for (let i = 0; i < nodeCount; i++) {
      for (let j = 0; j < nodeCount; j++) {
        if (adjacency[j][i] === 1 && outDegree[j] > 0) {
          newPageRank[i] += dampingFactor * pageRank[j] / outDegree[j];
        }
      }
    }
    
    pageRank = newPageRank;
  }
  
  // Convert to dataset format
  const resultRows = graph.nodes.map((node, index) => ({
    node_id: node.id,
    pagerank: pageRank[index],
    ...node.properties
  }));
  
  return {
    columns: ['node_id', 'pagerank', ...Object.keys(graph.nodes[0]?.properties || {})],
    rows: resultRows
  };
}
```

## Performance Optimization Strategies

### 1. Memory-Efficient Processing

```typescript
class StreamingDataProcessor {
  private chunkSize: number;
  
  constructor(chunkSize = 1000) {
    this.chunkSize = chunkSize;
  }
  
  async processLargeDataset(
    dataset: Dataset,
    processor: (chunk: Dataset) => Dataset
  ): Promise<Dataset> {
    const resultChunks: any[][] = [];
    let resultColumns: string[] = [];
    
    // Process in chunks
    for (let i = 0; i < dataset.rows.length; i += this.chunkSize) {
      const chunk: Dataset = {
        columns: dataset.columns,
        rows: dataset.rows.slice(i, i + this.chunkSize)
      };
      
      const processedChunk = processor(chunk);
      
      if (i === 0) {
        resultColumns = processedChunk.columns;
      }
      
      resultChunks.push(processedChunk.rows);
      
      // Allow garbage collection
      if (i % (this.chunkSize * 10) === 0) {
        await new Promise(resolve => setImmediate(resolve));
      }
    }
    
    return {
      columns: resultColumns,
      rows: resultChunks.flat()
    };
  }
}

// Usage
const streamProcessor = new StreamingDataProcessor(500);
const result = await streamProcessor.processLargeDataset(
  largeDataset,
  (chunk) => filter.execute(chunk, filterParams)
);
```

### 2. Parallel Processing

```typescript
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import os from 'os';

class ParallelProcessor {
  private workerCount: number;
  
  constructor(workerCount = os.cpus().length) {
    this.workerCount = workerCount;
  }
  
  async processInParallel<T, R>(
    data: T[],
    processorFunction: (item: T) => R,
    chunkSize?: number
  ): Promise<R[]> {
    const actualChunkSize = chunkSize || Math.ceil(data.length / this.workerCount);
    const chunks = this.chunkArray(data, actualChunkSize);
    
    const workerPromises = chunks.map(chunk => 
      this.runWorker(chunk, processorFunction.toString())
    );
    
    const results = await Promise.all(workerPromises);
    return results.flat();
  }
  
  private chunkArray<T>(array: T[], chunkSize: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += chunkSize) {
      chunks.push(array.slice(i, i + chunkSize));
    }
    return chunks;
  }
  
  private runWorker<T, R>(data: T[], processorCode: string): Promise<R[]> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(__filename, {
        workerData: { data, processorCode }
      });
      
      worker.on('message', resolve);
      worker.on('error', reject);
      worker.on('exit', (code) => {
        if (code !== 0) {
          reject(new Error(`Worker stopped with exit code ${code}`));
        }
      });
    });
  }
}

// Worker thread code
if (!isMainThread) {
  const { data, processorCode } = workerData;
  
  // Recreate the processor function
  const processor = new Function('return ' + processorCode)();
  
  const results = data.map(processor);
  parentPort?.postMessage(results);
}

// Usage
const parallelProcessor = new ParallelProcessor();
const results = await parallelProcessor.processInParallel(
  largeDataArray,
  (item) => expensiveProcessing(item)
);
```

### 3. Caching and Memoization

```typescript
class CachedOperatorRegistry extends OperatorRegistry {
  private cache = new Map<string, any>();
  private cacheStats = { hits: 0, misses: 0 };
  
  async executeWithCache(
    operatorName: string,
    input: any,
    params: any,
    ttl = 3600000 // 1 hour
  ) {
    const cacheKey = this.generateCacheKey(operatorName, input, params);
    const cached = this.cache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < ttl) {
      this.cacheStats.hits++;
      return cached.result;
    }
    
    this.cacheStats.misses++;
    const operator = this.get(operatorName);
    const result = await operator.execute(input, params);
    
    this.cache.set(cacheKey, {
      result,
      timestamp: Date.now()
    });
    
    return result;
  }
  
  private generateCacheKey(operatorName: string, input: any, params: any): string {
    const inputHash = this.hashObject(input);
    const paramsHash = this.hashObject(params);
    return `${operatorName}:${inputHash}:${paramsHash}`;
  }
  
  private hashObject(obj: any): string {
    return require('crypto')
      .createHash('md5')
      .update(JSON.stringify(obj))
      .digest('hex');
  }
  
  getCacheStats() {
    return {
      ...this.cacheStats,
      hitRate: this.cacheStats.hits / (this.cacheStats.hits + this.cacheStats.misses)
    };
  }
  
  clearCache() {
    this.cache.clear();
    this.cacheStats = { hits: 0, misses: 0 };
  }
}
```

## Error Recovery and Resilience

### 1. Checkpoint and Resume

```typescript
class CheckpointManager {
  private checkpoints = new Map<string, any>();
  
  async executeWithCheckpoints(
    engine: ExecutionEngine,
    workflow: Workflow,
    inputs: any,
    checkpointInterval = 5
  ) {
    const executionId = this.generateExecutionId();
    let currentNodeIndex = 0;
    
    try {
      // Check for existing checkpoint
      const checkpoint = this.loadCheckpoint(executionId);
      if (checkpoint) {
        currentNodeIndex = checkpoint.nodeIndex;
        inputs = checkpoint.intermediateResults;
      }
      
      const sortedNodes = this.topologicalSort(workflow);
      
      for (let i = currentNodeIndex; i < sortedNodes.length; i++) {
        const node = sortedNodes[i];
        
        // Execute node
        const result = await engine.executeNode(node.id, workflow, inputs);
        inputs[node.id] = result;
        
        // Save checkpoint periodically
        if (i % checkpointInterval === 0) {
          this.saveCheckpoint(executionId, {
            nodeIndex: i + 1,
            intermediateResults: inputs,
            timestamp: Date.now()
          });
        }
      }
      
      // Clean up checkpoint on success
      this.removeCheckpoint(executionId);
      
      return inputs;
      
    } catch (error) {
      // Save checkpoint on error for resume
      this.saveCheckpoint(executionId, {
        nodeIndex: currentNodeIndex,
        intermediateResults: inputs,
        error: error.message,
        timestamp: Date.now()
      });
      
      throw error;
    }
  }
  
  private generateExecutionId(): string {
    return `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  
  private saveCheckpoint(id: string, data: any) {
    this.checkpoints.set(id, data);
    // In production, save to persistent storage
  }
  
  private loadCheckpoint(id: string) {
    return this.checkpoints.get(id);
  }
  
  private removeCheckpoint(id: string) {
    this.checkpoints.delete(id);
  }
  
  private topologicalSort(workflow: Workflow) {
    // Implement topological sort
    return workflow.nodes; // Simplified
  }
}
```

### 2. Circuit Breaker Pattern

```typescript
class CircuitBreaker {
  private failures = 0;
  private lastFailureTime = 0;
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  
  constructor(
    private threshold = 5,
    private timeout = 60000,
    private resetTimeout = 30000
  ) {}
  
  async execute<T>(operation: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() - this.lastFailureTime > this.resetTimeout) {
        this.state = 'HALF_OPEN';
      } else {
        throw new Error('Circuit breaker is OPEN');
      }
    }
    
    try {
      const result = await Promise.race([
        operation(),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Operation timeout')), this.timeout)
        )
      ]);
      
      this.onSuccess();
      return result;
      
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }
  
  private onSuccess() {
    this.failures = 0;
    this.state = 'CLOSED';
  }
  
  private onFailure() {
    this.failures++;
    this.lastFailureTime = Date.now();
    
    if (this.failures >= this.threshold) {
      this.state = 'OPEN';
    }
  }
  
  getState() {
    return {
      state: this.state,
      failures: this.failures,
      lastFailureTime: this.lastFailureTime
    };
  }
}

// Usage with operators
const circuitBreaker = new CircuitBreaker();

const resilientOperator = {
  name: 'resilientOperator',
  description: 'Operator with circuit breaker protection',
  // ... schemas
  execute: async (input: Dataset, params: any) => {
    return await circuitBreaker.execute(async () => {
      // Your potentially failing operation
      return await expensiveExternalAPICall(input, params);
    });
  }
};
```

## Testing Advanced Workflows

### 1. Property-Based Testing

```typescript
import fc from 'fast-check';

describe('Advanced Workflow Testing', () => {
  it('should handle arbitrary datasets correctly', () => {
    fc.assert(fc.property(
      fc.array(fc.string(), { minLength: 1, maxLength: 10 }), // columns
      fc.array(fc.record({}), { minLength: 0, maxLength: 100 }), // rows
      (columns, rows) => {
        const dataset: Dataset = {
          columns,
          rows: rows.map(row => {
            const filledRow: any = {};
            columns.forEach(col => {
              filledRow[col] = fc.sample(fc.oneof(
                fc.string(),
                fc.integer(),
                fc.float(),
                fc.boolean(),
                fc.constant(null)
              ), 1)[0];
            });
            return filledRow;
          })
        };
        
        // Test that filter operator doesn't crash
        try {
          const result = filter.execute(dataset, {
            column: columns[0],
            operator: 'eq',
            value: 'test'
          });
          
          // Basic invariants
          expect(result.columns).toEqual(dataset.columns);
          expect(result.rows.length).toBeLessThanOrEqual(dataset.rows.length);
          
          return true;
        } catch (error) {
          // Should only fail on validation errors
          return error instanceof ValidationError;
        }
      }
    ));
  });
});
```

### 2. Performance Benchmarking

```typescript
class PerformanceBenchmark {
  async benchmarkOperator(
    operator: Operator<any, any>,
    testCases: Array<{ input: any, params: any, expectedTime: number }>
  ) {
    const results = [];
    
    for (const testCase of testCases) {
      const iterations = 10;
      const times = [];
      
      for (let i = 0; i < iterations; i++) {
        const startTime = performance.now();
        await operator.execute(testCase.input, testCase.params);
        const endTime = performance.now();
        times.push(endTime - startTime);
      }
      
      const avgTime = times.reduce((a, b) => a + b, 0) / times.length;
      const minTime = Math.min(...times);
      const maxTime = Math.max(...times);
      
      results.push({
        testCase: testCase,
        avgTime,
        minTime,
        maxTime,
        withinExpected: avgTime <= testCase.expectedTime
      });
    }
    
    return results;
  }
}

// Usage
const benchmark = new PerformanceBenchmark();
const results = await benchmark.benchmarkOperator(filter, [
  {
    input: generateLargeDataset(1000),
    params: { column: 'status', operator: 'eq', value: 'active' },
    expectedTime: 100 // ms
  },
  {
    input: generateLargeDataset(10000),
    params: { column: 'status', operator: 'eq', value: 'active' },
    expectedTime: 500 // ms
  }
]);
```

## Best Practices for Advanced Usage

### 1. Resource Management

```typescript
class ResourceManager {
  private resources = new Map<string, any>();
  private cleanup: Array<() => void> = [];
  
  register<T>(name: string, resource: T, cleanupFn?: () => void): T {
    this.resources.set(name, resource);
    if (cleanupFn) {
      this.cleanup.push(cleanupFn);
    }
    return resource;
  }
  
  get<T>(name: string): T | undefined {
    return this.resources.get(name);
  }
  
  async dispose() {
    for (const cleanupFn of this.cleanup) {
      try {
        await cleanupFn();
      } catch (error) {
        console.error('Error during cleanup:', error);
      }
    }
    
    this.resources.clear();
    this.cleanup = [];
  }
}

// Usage
const resourceManager = new ResourceManager();

// Register database connection
const db = resourceManager.register(
  'database',
  new DatabaseConnection(),
  () => db.close()
);

// Register cache
const cache = resourceManager.register(
  'cache',
  new RedisCache(),
  () => cache.disconnect()
);

// Cleanup on process exit
process.on('SIGTERM', async () => {
  await resourceManager.dispose();
  process.exit(0);
});
```

### 2. Monitoring and Observability

```typescript
class WorkflowObserver {
  private metrics = new Map<string, any>();
  private traces: Array<any> = [];
  
  startTrace(workflowId: string, metadata?: any) {
    const trace = {
      workflowId,
      startTime: Date.now(),
      metadata,
      nodes: []
    };
    
    this.traces.push(trace);
    return trace;
  }
  
  recordNodeExecution(
    traceId: string,
    nodeId: string,
    duration: number,
    success: boolean,
    error?: Error
  ) {
    const trace = this.traces.find(t => t.workflowId === traceId);
    if (trace) {
      trace.nodes.push({
        nodeId,
        duration,
        success,
        error: error?.message,
        timestamp: Date.now()
      });
    }
    
    // Update metrics
    this.updateMetrics(nodeId, duration, success);
  }
  
  private updateMetrics(nodeId: string, duration: number, success: boolean) {
    const key = `node:${nodeId}`;
    const existing = this.metrics.get(key) || {
      executions: 0,
      totalDuration: 0,
      successes: 0,
      failures: 0
    };
    
    existing.executions++;
    existing.totalDuration += duration;
    
    if (success) {
      existing.successes++;
    } else {
      existing.failures++;
    }
    
    this.metrics.set(key, existing);
  }
  
  getMetrics() {
    const result = new Map();
    
    for (const [key, value] of this.metrics) {
      result.set(key, {
        ...value,
        avgDuration: value.totalDuration / value.executions,
        successRate: value.successes / value.executions
      });
    }
    
    return result;
  }
  
  exportTraces() {
    return this.traces.map(trace => ({
      ...trace,
      duration: trace.nodes.reduce((sum: number, node: any) => sum + node.duration, 0),
      success: trace.nodes.every((node: any) => node.success)
    }));
  }
}
```

This advanced usage guide provides comprehensive patterns and techniques for building sophisticated data processing workflows with the JSON Data Processor SDK. These patterns can be combined and adapted to meet specific requirements in complex data processing scenarios.