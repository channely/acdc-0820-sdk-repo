/**
 * Basic type validation tests
 */

import { describe, it, expect } from 'vitest';
import { Dataset, Workflow, ValidationError, ExecutionError } from '../src';

describe('Core Types', () => {
  it('should create a valid Dataset', () => {
    const dataset: Dataset = {
      columns: ['name', 'age'],
      rows: [
        { name: 'Alice', age: 25 },
        { name: 'Bob', age: 30 },
      ],
    };

    expect(dataset.columns).toHaveLength(2);
    expect(dataset.rows).toHaveLength(2);
    expect(dataset.columns).toEqual(['name', 'age']);
  });

  it('should create a Dataset with metadata', () => {
    const dataset: Dataset = {
      columns: ['id', 'value'],
      rows: [{ id: 1, value: 'test' }],
      metadata: {
        totalRows: 1,
        schema: {
          id: 'number',
          value: 'string',
        },
      },
    };

    expect(dataset.metadata?.totalRows).toBe(1);
    expect(dataset.metadata?.schema.id).toBe('number');
  });

  it('should create a valid Workflow', () => {
    const workflow: Workflow = {
      nodes: [
        {
          id: '1',
          type: 'filter',
          operator: 'filter',
          params: { column: 'age', operator: 'gt', value: 25 },
          inputs: ['data'],
          outputs: ['filtered'],
        },
      ],
      edges: [],
    };

    expect(workflow.nodes).toHaveLength(1);
    expect(workflow.nodes[0].id).toBe('1');
    expect(workflow.edges).toHaveLength(0);
  });
});

describe('Error Types', () => {
  it('should create ValidationError', () => {
    const error = new ValidationError(
      'Invalid field',
      'age',
      'number',
      'invalid'
    );

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.category).toBe('validation');
    expect(error.field).toBe('age');
  });

  it('should create ExecutionError', () => {
    const error = new ExecutionError(
      'Execution failed',
      'filter',
      'node-1'
    );

    expect(error).toBeInstanceOf(ExecutionError);
    expect(error.code).toBe('EXECUTION_ERROR');
    expect(error.category).toBe('execution');
    expect(error.operatorName).toBe('filter');
  });
});