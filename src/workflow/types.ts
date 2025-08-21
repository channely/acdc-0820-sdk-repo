/**
 * Workflow execution engine types
 */

import { WorkflowNode } from '../types/core';

/**
 * Execution node with dependency information
 */
export interface ExecutionNode {
  node: WorkflowNode;
  dependencies: string[];
  dependents: string[];
  level: number;
}

/**
 * Execution graph for workflow processing
 */
export interface ExecutionGraph {
  nodes: Map<string, ExecutionNode>;
  levels: string[][];
  inputNodes: string[];
  outputNodes: string[];
  hasCycles?: boolean;
}

/**
 * Execution context for tracking workflow state
 */
export interface ExecutionContext {
  nodeResults: Map<string, any>;
  nodeStatus: Map<string, 'pending' | 'running' | 'completed' | 'failed'>;
  errors: Map<string, Error>;
  startTime: number;
  endTime?: number;
}

/**
 * Execution statistics
 */
export interface ExecutionStats {
  totalNodes: number;
  completedNodes: number;
  failedNodes: number;
  executionTime: number;
  memoryUsage?: number;
}