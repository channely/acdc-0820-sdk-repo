/**
 * Execution engine for running workflows
 */

import { Workflow } from '../types/core';
import { OperatorRegistry } from '../registry/operator-registry';
import { WorkflowParser } from './workflow-parser';
import { ExecutionGraph, ExecutionContext, ExecutionStats } from './types';
import { ExecutionError, ValidationError } from '../types/errors';
import { DataValidator } from '../validation/validator';
import { PerformanceMonitor } from './performance-monitor';
import { StreamingProcessor } from './streaming-processor';

/**
 * Execution engine options
 */
export interface ExecutionEngineOptions {
  enableCaching?: boolean;
  enablePerformanceMonitoring?: boolean;
  enableStreaming?: boolean;
  maxCacheSize?: number;
  cacheTTL?: number;
  streamingChunkSize?: number;
  maxMemoryUsage?: number;
}

/**
 * Execution engine for processing workflows
 */
export class ExecutionEngine {
  private parser: WorkflowParser;
  private validator: DataValidator;
  private performanceMonitor: PerformanceMonitor;
  private streamingProcessor: StreamingProcessor;
  private options: ExecutionEngineOptions;

  constructor(
    private registry: OperatorRegistry,
    validator?: DataValidator,
    options: ExecutionEngineOptions = {}
  ) {
    this.parser = new WorkflowParser();
    this.validator = validator || new DataValidator();
    this.performanceMonitor = new PerformanceMonitor();
    this.streamingProcessor = new StreamingProcessor();
    
    this.options = {
      enableCaching: true,
      enablePerformanceMonitoring: true,
      enableStreaming: true,
      maxCacheSize: 100,
      cacheTTL: 5 * 60 * 1000, // 5 minutes
      streamingChunkSize: 1000,
      maxMemoryUsage: 100 * 1024 * 1024, // 100MB
      ...options
    };

    if (this.options.maxCacheSize && this.options.cacheTTL) {
      this.performanceMonitor.setCacheConfig(this.options.maxCacheSize, this.options.cacheTTL);
    }
  }

  /**
   * Execute a workflow with given inputs
   */
  async execute(workflow: Workflow, inputs: Record<string, any>): Promise<any> {
    const startTime = performance.now();
    
    try {
      // Parse and validate workflow
      const graph = this.parser.parse(workflow);
      
      // Initialize execution context
      const context: ExecutionContext = {
        nodeResults: new Map(),
        nodeStatus: new Map(),
        errors: new Map(),
        startTime
      };

      // Initialize all nodes as pending
      for (const nodeId of graph.nodes.keys()) {
        context.nodeStatus.set(nodeId, 'pending');
      }

      // Set initial inputs for input nodes
      this.setInitialInputs(workflow, graph, inputs, context);

      // Execute workflow level by level
      await this.executeWorkflow(workflow, graph, context);

      // Collect results from output nodes
      const results = this.collectResults(graph, context);

      context.endTime = performance.now();
      
      return results;
    } catch (error) {
      throw new ExecutionError(
        `Workflow execution failed: ${error.message}`,
        'workflow',
        'root',
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Execute workflow level by level
   */
  private async executeWorkflow(workflow: Workflow, graph: ExecutionGraph, context: ExecutionContext): Promise<void> {
    for (let level = 0; level < graph.levels.length; level++) {
      const levelNodes = graph.levels[level];
      
      // Execute all nodes in current level in parallel
      const promises = levelNodes.map(nodeId => this.executeNode(workflow, nodeId, graph, context));
      
      try {
        await Promise.all(promises);
      } catch (error) {
        // Mark remaining nodes as failed
        for (let i = level; i < graph.levels.length; i++) {
          for (const nodeId of graph.levels[i]) {
            if (context.nodeStatus.get(nodeId) === 'pending') {
              context.nodeStatus.set(nodeId, 'failed');
            }
          }
        }
        throw error;
      }
    }
  }

  /**
   * Execute a single node
   */
  private async executeNode(
    workflow: Workflow,
    nodeId: string,
    graph: ExecutionGraph,
    context: ExecutionContext
  ): Promise<void> {
    const executionNode = graph.nodes.get(nodeId);
    if (!executionNode) {
      throw new ExecutionError(`Node not found: ${nodeId}`, 'unknown', nodeId);
    }

    const { node } = executionNode;

    try {
      // Mark node as running
      context.nodeStatus.set(nodeId, 'running');

      // Get operator
      const operator = this.registry.get(node.operator);

      // Prepare inputs
      const nodeInputs = this.prepareNodeInputs(workflow, node, context);

      // Validate inputs
      if (operator.inputSchema && nodeInputs !== undefined) {
        try {
          this.validator.validateOrThrow(nodeInputs, operator.inputSchema, `${nodeId} input`);
        } catch (error) {
          throw new ValidationError(
            `Input validation failed for node ${nodeId}: ${error.message}`,
            'input',
            'valid input data',
            nodeInputs
          );
        }
      }

      // Execute operator
      const result = await this.executeOperator(operator, nodeInputs, node.params, nodeId);

      // Validate output
      if (operator.outputSchema) {
        try {
          this.validator.validateOrThrow(result, operator.outputSchema, `${nodeId} output`);
        } catch (error) {
          throw new ValidationError(
            `Output validation failed for node ${nodeId}: ${error.message}`,
            'output',
            'valid output data',
            result
          );
        }
      }

      // Store result
      context.nodeResults.set(nodeId, result);
      context.nodeStatus.set(nodeId, 'completed');

    } catch (error) {
      context.nodeStatus.set(nodeId, 'failed');
      context.errors.set(nodeId, error instanceof Error ? error : new Error(String(error)));
      
      throw new ExecutionError(
        `Node execution failed: ${error.message}`,
        node.operator,
        nodeId,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Execute operator with error handling, caching, and performance monitoring
   */
  private async executeOperator(operator: any, inputs: any, params: any, nodeId: string): Promise<any> {
    let startTime: number | undefined;
    
    try {
      // Check cache first if enabled
      if (this.options.enableCaching) {
        const cacheKey = this.performanceMonitor.generateCacheKey(operator.name, inputs, params);
        const cachedResult = this.performanceMonitor.getCachedResult(cacheKey);
        if (cachedResult !== undefined) {
          return cachedResult;
        }
      }

      // Start performance monitoring if enabled
      if (this.options.enablePerformanceMonitoring) {
        startTime = this.performanceMonitor.startTiming(operator.name, nodeId);
      }

      // Check if we should use streaming for large datasets
      let result: any;
      if (this.options.enableStreaming && this.isDataset(inputs) && 
          this.streamingProcessor.shouldUseStreaming(inputs, this.options.maxMemoryUsage)) {
        
        // Use streaming processor for large datasets
        result = await this.streamingProcessor.processDatasetAuto(
          inputs,
          (chunk) => operator.execute(chunk, params),
          {
            chunkSize: this.options.streamingChunkSize,
            maxMemoryUsage: this.options.maxMemoryUsage
          }
        );
      } else {
        // Handle both sync and async operators normally
        result = operator.execute(inputs, params);
        
        // If result is a promise, await it
        if (result && typeof result.then === 'function') {
          result = await result;
        }
      }

      // Cache the result if enabled
      if (this.options.enableCaching) {
        const cacheKey = this.performanceMonitor.generateCacheKey(operator.name, inputs, params);
        this.performanceMonitor.cacheResult(cacheKey, result);
      }

      // End performance monitoring if enabled
      if (this.options.enablePerformanceMonitoring && startTime !== undefined) {
        const inputSize = this.estimateDataSize(inputs);
        const outputSize = this.estimateDataSize(result);
        this.performanceMonitor.endTiming(operator.name, nodeId, startTime, inputSize, outputSize);
      }

      return result;
    } catch (error) {
      // End performance monitoring on error
      if (this.options.enablePerformanceMonitoring && startTime !== undefined) {
        this.performanceMonitor.endTiming(operator.name, nodeId, startTime);
      }

      throw new ExecutionError(
        `Operator execution failed: ${error.message}`,
        operator.name,
        nodeId,
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }

  /**
   * Prepare inputs for a node based on its input ports and dependencies
   */
  private prepareNodeInputs(workflow: Workflow, node: any, context: ExecutionContext): any {
    if (node.inputs.length === 0) {
      // Node has no inputs, return undefined or empty object
      return undefined;
    }

    // Find edges that connect to this node
    const incomingEdges = workflow.edges?.filter(edge => edge.to === node.id) || [];
    
    if (incomingEdges.length === 0) {
      // No incoming edges, check if we have external inputs
      if (node.inputs.length === 1) {
        const inputPort = node.inputs[0];
        return context.nodeResults.get(inputPort);
      }
      return undefined;
    }

    if (incomingEdges.length === 1) {
      // Single input - return the result from the source node
      const edge = incomingEdges[0];
      return context.nodeResults.get(edge.from);
    }

    // Multiple inputs - return as array in order of input ports
    const inputs = [];
    for (const inputPort of node.inputs) {
      // Find the edge that connects to this input port
      const edge = incomingEdges.find(e => e.toPort === inputPort);
      if (edge) {
        inputs.push(context.nodeResults.get(edge.from));
      } else {
        // No edge found, check for external input
        inputs.push(context.nodeResults.get(inputPort));
      }
    }
    return inputs;
  }

  /**
   * Set initial inputs for input nodes
   */
  private setInitialInputs(
    workflow: Workflow,
    graph: ExecutionGraph,
    inputs: Record<string, any>,
    context: ExecutionContext
  ): void {
    // Set external inputs first
    for (const [key, value] of Object.entries(inputs)) {
      context.nodeResults.set(key, value);
    }

    // Handle input nodes (nodes with no dependencies)
    for (const nodeId of graph.inputNodes) {
      const executionNode = graph.nodes.get(nodeId);
      if (!executionNode) continue;

      const { node } = executionNode;
      
      // For input nodes, use provided inputs or node params
      if (inputs[nodeId] !== undefined) {
        context.nodeResults.set(nodeId, inputs[nodeId]);
        context.nodeStatus.set(nodeId, 'completed');
      } else if (node.params.data !== undefined) {
        // For input operators that have data in params
        context.nodeResults.set(nodeId, node.params.data);
        context.nodeStatus.set(nodeId, 'completed');
      } else if (node.params.defaultValue !== undefined) {
        context.nodeResults.set(nodeId, node.params.defaultValue);
        context.nodeStatus.set(nodeId, 'completed');
      }
    }
  }

  /**
   * Collect results from output nodes
   */
  private collectResults(graph: ExecutionGraph, context: ExecutionContext): any {
    const results: Record<string, any> = {};
    
    for (const nodeId of graph.outputNodes) {
      const result = context.nodeResults.get(nodeId);
      if (result !== undefined) {
        results[nodeId] = result;
      }
    }

    // If there's only one output node, return its result directly
    if (graph.outputNodes.length === 1) {
      const singleNodeId = graph.outputNodes[0];
      return results[singleNodeId];
    }

    return results;
  }

  /**
   * Get execution statistics
   */
  getExecutionStats(context: ExecutionContext): ExecutionStats {
    const totalNodes = context.nodeStatus.size;
    let completedNodes = 0;
    let failedNodes = 0;

    for (const status of context.nodeStatus.values()) {
      if (status === 'completed') completedNodes++;
      if (status === 'failed') failedNodes++;
    }

    const executionTime = context.endTime ? context.endTime - context.startTime : 0;

    return {
      totalNodes,
      completedNodes,
      failedNodes,
      executionTime
    };
  }

  /**
   * Check if all dependencies of a node are completed
   */
  private areDependenciesCompleted(
    nodeId: string,
    graph: ExecutionGraph,
    context: ExecutionContext
  ): boolean {
    const executionNode = graph.nodes.get(nodeId);
    if (!executionNode) return false;

    return executionNode.dependencies.every(depId => 
      context.nodeStatus.get(depId) === 'completed'
    );
  }

  /**
   * Get node execution status
   */
  getNodeStatus(nodeId: string, context: ExecutionContext): string {
    return context.nodeStatus.get(nodeId) || 'unknown';
  }

  /**
   * Get node result
   */
  getNodeResult(nodeId: string, context: ExecutionContext): any {
    return context.nodeResults.get(nodeId);
  }

  /**
   * Get node error
   */
  getNodeError(nodeId: string, context: ExecutionContext): Error | undefined {
    return context.errors.get(nodeId);
  }

  /**
   * Check if input is a dataset
   */
  private isDataset(input: any): boolean {
    return input && 
           typeof input === 'object' && 
           Array.isArray(input.columns) && 
           Array.isArray(input.rows);
  }

  /**
   * Estimate data size for performance monitoring
   */
  private estimateDataSize(data: any): number {
    if (!data) return 0;
    
    try {
      if (this.isDataset(data)) {
        return this.streamingProcessor.estimateMemoryUsage(data);
      }
      return JSON.stringify(data).length * 2; // UTF-16 estimation
    } catch (error) {
      return 0;
    }
  }

  /**
   * Get performance monitor instance
   */
  getPerformanceMonitor(): PerformanceMonitor {
    return this.performanceMonitor;
  }

  /**
   * Get streaming processor instance
   */
  getStreamingProcessor(): StreamingProcessor {
    return this.streamingProcessor;
  }

  /**
   * Get execution engine options
   */
  getOptions(): ExecutionEngineOptions {
    return { ...this.options };
  }

  /**
   * Update execution engine options
   */
  updateOptions(options: Partial<ExecutionEngineOptions>): void {
    this.options = { ...this.options, ...options };
    
    if (options.maxCacheSize !== undefined || options.cacheTTL !== undefined) {
      this.performanceMonitor.setCacheConfig(
        this.options.maxCacheSize || 100,
        this.options.cacheTTL || 5 * 60 * 1000
      );
    }
  }

  /**
   * Clear all caches and metrics
   */
  clearCaches(): void {
    this.performanceMonitor.clearCache();
    this.performanceMonitor.clearMetrics();
  }

  /**
   * Generate performance report
   */
  generatePerformanceReport(): any {
    return this.performanceMonitor.generateReport();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): any {
    return this.performanceMonitor.getCacheStats();
  }
}