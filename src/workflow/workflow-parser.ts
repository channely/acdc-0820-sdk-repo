/**
 * Workflow parser for validating and analyzing workflow definitions
 */

import { Workflow, WorkflowNode, WorkflowEdge } from '../types/core';
import { ExecutionGraph, ExecutionNode } from './types';
import { ValidationError } from '../types/errors';

/**
 * Parses and validates workflow definitions
 */
export class WorkflowParser {
  /**
   * Parse and validate a workflow definition
   */
  parse(workflow: Workflow): ExecutionGraph {
    this.validateWorkflow(workflow);
    return this.buildExecutionGraph(workflow);
  }

  /**
   * Validate workflow structure and dependencies
   */
  private validateWorkflow(workflow: Workflow): void {
    if (!workflow.nodes || workflow.nodes.length === 0) {
      throw new ValidationError('Workflow must contain at least one node', 'nodes', 'array', workflow.nodes);
    }

    // Validate node IDs are unique
    const nodeIds = new Set<string>();
    for (const node of workflow.nodes) {
      if (nodeIds.has(node.id)) {
        throw new ValidationError(`Duplicate node ID: ${node.id}`, 'id', 'unique string', node.id);
      }
      nodeIds.add(node.id);
      this.validateNode(node);
    }

    // Validate edges reference existing nodes
    for (const edge of workflow.edges || []) {
      this.validateEdge(edge, nodeIds);
    }

    // Check for cycles
    this.detectCycles(workflow);
  }

  /**
   * Validate individual workflow node
   */
  private validateNode(node: WorkflowNode): void {
    if (!node.id || typeof node.id !== 'string') {
      throw new ValidationError('Node ID must be a non-empty string', 'id', 'string', node.id);
    }

    if (!node.operator || typeof node.operator !== 'string') {
      throw new ValidationError('Node operator must be a non-empty string', 'operator', 'string', node.operator);
    }

    if (!Array.isArray(node.inputs)) {
      throw new ValidationError('Node inputs must be an array', 'inputs', 'array', node.inputs);
    }

    if (!Array.isArray(node.outputs)) {
      throw new ValidationError('Node outputs must be an array', 'outputs', 'array', node.outputs);
    }

    if (!node.params || typeof node.params !== 'object') {
      throw new ValidationError('Node params must be an object', 'params', 'object', node.params);
    }
  }

  /**
   * Validate workflow edge
   */
  private validateEdge(edge: WorkflowEdge, nodeIds: Set<string>): void {
    if (!nodeIds.has(edge.from)) {
      throw new ValidationError(`Edge references non-existent source node: ${edge.from}`, 'from', 'existing node ID', edge.from);
    }

    if (!nodeIds.has(edge.to)) {
      throw new ValidationError(`Edge references non-existent target node: ${edge.to}`, 'to', 'existing node ID', edge.to);
    }

    if (!edge.fromPort || typeof edge.fromPort !== 'string') {
      throw new ValidationError('Edge fromPort must be a non-empty string', 'fromPort', 'string', edge.fromPort);
    }

    if (!edge.toPort || typeof edge.toPort !== 'string') {
      throw new ValidationError('Edge toPort must be a non-empty string', 'toPort', 'string', edge.toPort);
    }
  }

  /**
   * Detect cycles in workflow using DFS
   */
  private detectCycles(workflow: Workflow): void {
    const adjacencyList = this.buildAdjacencyList(workflow);
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    for (const nodeId of adjacencyList.keys()) {
      if (!visited.has(nodeId)) {
        if (this.hasCycleDFS(nodeId, adjacencyList, visited, recursionStack)) {
          throw new ValidationError(`Workflow contains a cycle involving node: ${nodeId}`, 'workflow', 'acyclic graph', 'cyclic graph');
        }
      }
    }
  }

  /**
   * DFS helper for cycle detection
   */
  private hasCycleDFS(
    nodeId: string,
    adjacencyList: Map<string, string[]>,
    visited: Set<string>,
    recursionStack: Set<string>
  ): boolean {
    visited.add(nodeId);
    recursionStack.add(nodeId);

    const neighbors = adjacencyList.get(nodeId) || [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        if (this.hasCycleDFS(neighbor, adjacencyList, visited, recursionStack)) {
          return true;
        }
      } else if (recursionStack.has(neighbor)) {
        return true;
      }
    }

    recursionStack.delete(nodeId);
    return false;
  }

  /**
   * Build adjacency list from workflow edges
   */
  private buildAdjacencyList(workflow: Workflow): Map<string, string[]> {
    const adjacencyList = new Map<string, string[]>();

    // Initialize with all nodes
    for (const node of workflow.nodes) {
      adjacencyList.set(node.id, []);
    }

    // Add edges
    for (const edge of workflow.edges || []) {
      const neighbors = adjacencyList.get(edge.from) || [];
      neighbors.push(edge.to);
      adjacencyList.set(edge.from, neighbors);
    }

    return adjacencyList;
  }

  /**
   * Build execution graph with topological sorting
   */
  private buildExecutionGraph(workflow: Workflow): ExecutionGraph {
    const nodes = new Map<string, ExecutionNode>();
    const adjacencyList = this.buildAdjacencyList(workflow);
    
    // Initialize execution nodes
    for (const node of workflow.nodes) {
      const dependencies = this.getNodeDependencies(node.id, workflow);
      const dependents = this.getNodeDependents(node.id, workflow);
      
      nodes.set(node.id, {
        node,
        dependencies,
        dependents,
        level: 0
      });
    }

    // Perform topological sort and assign levels
    const levels = this.topologicalSort(adjacencyList, nodes);
    
    // Identify input and output nodes
    const inputNodes = workflow.nodes
      .filter(node => this.getNodeDependencies(node.id, workflow).length === 0)
      .map(node => node.id);
    
    const outputNodes = workflow.nodes
      .filter(node => this.getNodeDependents(node.id, workflow).length === 0)
      .map(node => node.id);

    return {
      nodes,
      levels,
      inputNodes,
      outputNodes
    };
  }

  /**
   * Get dependencies for a node
   */
  private getNodeDependencies(nodeId: string, workflow: Workflow): string[] {
    return workflow.edges
      ?.filter(edge => edge.to === nodeId)
      .map(edge => edge.from) || [];
  }

  /**
   * Get dependents for a node
   */
  private getNodeDependents(nodeId: string, workflow: Workflow): string[] {
    return workflow.edges
      ?.filter(edge => edge.from === nodeId)
      .map(edge => edge.to) || [];
  }

  /**
   * Topological sort using Kahn's algorithm
   */
  private topologicalSort(
    adjacencyList: Map<string, string[]>,
    nodes: Map<string, ExecutionNode>
  ): string[][] {
    const inDegree = new Map<string, number>();
    const levels: string[][] = [];
    
    // Calculate in-degrees
    for (const nodeId of adjacencyList.keys()) {
      inDegree.set(nodeId, 0);
    }
    
    for (const [nodeId, neighbors] of adjacencyList.entries()) {
      for (const neighbor of neighbors) {
        inDegree.set(neighbor, (inDegree.get(neighbor) || 0) + 1);
      }
    }

    // Process nodes level by level
    let currentLevel = 0;
    let queue = Array.from(inDegree.entries())
      .filter(([_, degree]) => degree === 0)
      .map(([nodeId, _]) => nodeId);

    while (queue.length > 0) {
      levels[currentLevel] = [...queue];
      
      // Update levels in execution nodes
      for (const nodeId of queue) {
        const executionNode = nodes.get(nodeId);
        if (executionNode) {
          executionNode.level = currentLevel;
        }
      }

      const nextQueue: string[] = [];
      
      for (const nodeId of queue) {
        const neighbors = adjacencyList.get(nodeId) || [];
        for (const neighbor of neighbors) {
          const newDegree = (inDegree.get(neighbor) || 0) - 1;
          inDegree.set(neighbor, newDegree);
          
          if (newDegree === 0) {
            nextQueue.push(neighbor);
          }
        }
      }
      
      queue = nextQueue;
      currentLevel++;
    }

    return levels;
  }
}