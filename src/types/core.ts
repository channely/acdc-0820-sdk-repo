/**
 * Core type definitions for the JSON Data Processor SDK
 */

import { JSONSchema7 } from 'json-schema';

/**
 * Dataset represents a structured data collection with columns and rows
 */
export interface Dataset {
  columns: string[];
  rows: Record<string, any>[];
  metadata?: {
    totalRows: number;
    schema: Record<string, string>;
  };
}

/**
 * Generic operator interface for data processing
 */
export interface Operator<TInput, TOutput> {
  name: string;
  description: string;
  inputSchema: JSONSchema7;
  outputSchema: JSONSchema7;
  execute: (input: TInput, params?: any) => TOutput;
  category?: string;
  parameters?: JSONSchema7;
  parameterSchema?: JSONSchema7;
  examples?: any[];
}

/**
 * Workflow node definition
 */
export interface WorkflowNode {
  id: string;
  type: string;
  operator: string;
  params: Record<string, any>;
  inputs: string[];
  outputs: string[];
}

/**
 * Workflow edge definition
 */
export interface WorkflowEdge {
  from: string;
  to: string;
  fromPort: string;
  toPort: string;
}

/**
 * Complete workflow definition
 */
export interface Workflow {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}
