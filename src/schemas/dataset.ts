/**
 * JSON Schema definitions for core data types
 */

import { JSONSchema7 } from 'json-schema';

/**
 * JSON Schema for Dataset type
 */
export const datasetSchema: JSONSchema7 = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  type: 'object',
  properties: {
    columns: {
      type: 'array',
      items: { type: 'string' },
      minItems: 1,
    },
    rows: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: true,
      },
    },
    metadata: {
      type: 'object',
      properties: {
        totalRows: { type: 'number', minimum: 0 },
        schema: {
          type: 'object',
          additionalProperties: { type: 'string' },
        },
      },
      additionalProperties: false,
    },
  },
  required: ['columns', 'rows'],
  additionalProperties: false,
};

/**
 * JSON Schema for Workflow type
 */
export const workflowSchema: JSONSchema7 = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  type: 'object',
  properties: {
    nodes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          type: { type: 'string' },
          operator: { type: 'string' },
          params: { type: 'object' },
          inputs: {
            type: 'array',
            items: { type: 'string' },
          },
          outputs: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['id', 'type', 'operator', 'params', 'inputs', 'outputs'],
        additionalProperties: false,
      },
    },
    edges: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
          fromPort: { type: 'string' },
          toPort: { type: 'string' },
        },
        required: ['from', 'to', 'fromPort', 'toPort'],
        additionalProperties: false,
      },
    },
  },
  required: ['nodes', 'edges'],
  additionalProperties: false,
};
