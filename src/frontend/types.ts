import { JSONSchema } from '../types/core';

/**
 * Frontend-specific types for workflow editor integration
 */

export interface FrontendOperatorMetadata {
  name: string;
  displayName: string;
  description: string;
  category: string;
  icon?: string;
  color?: string;
  inputPorts: PortMetadata[];
  outputPorts: PortMetadata[];
  configSchema: JSONSchema;
  examples?: OperatorExample[];
}

export interface PortMetadata {
  name: string;
  displayName: string;
  type: string;
  required: boolean;
  description?: string;
  schema: JSONSchema;
}

export interface OperatorExample {
  name: string;
  description: string;
  config: Record<string, any>;
  sampleInput?: any;
  expectedOutput?: any;
}

export interface NodeConfigField {
  key: string;
  label: string;
  type: 'string' | 'number' | 'boolean' | 'select' | 'multiselect' | 'object' | 'array';
  required: boolean;
  defaultValue?: any;
  options?: Array<{ label: string; value: any }>;
  description?: string;
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
    custom?: (value: any) => string | null;
  };
  conditional?: {
    field: string;
    value: any;
  };
}

export interface NodeConfigSchema {
  fields: NodeConfigField[];
  groups?: Array<{
    name: string;
    label: string;
    fields: string[];
    collapsible?: boolean;
  }>;
}

export interface WorkflowEditorConfig {
  operators: FrontendOperatorMetadata[];
  theme?: {
    primaryColor?: string;
    backgroundColor?: string;
    nodeColors?: Record<string, string>;
  };
  features?: {
    enableValidation?: boolean;
    enablePreview?: boolean;
    enableExport?: boolean;
  };
}