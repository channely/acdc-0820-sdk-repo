/**
 * Tests for BaseOperator
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { BaseOperator, SyncBaseOperator, ExecutionContext } from '../src/operators/base-operator.js';
import { Dataset } from '../src/types/core.js';
import { ValidationError, ExecutionError } from '../src/types/errors.js';
import { JSONSchema7 } from 'json-schema';

// Test implementation of BaseOperator
class TestAsyncOperator extends BaseOperator<Dataset, Dataset> {
  readonly name = 'testAsync';
  readonly description = 'Test async operator';
  readonly inputSchema: JSONSchema7 = {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array', items: { type: 'object' } }
    },
    required: ['columns', 'rows']
  };
  readonly outputSchema: JSONSchema7 = this.inputSchema;

  protected async executeInternal(
    input: Dataset, 
    params: any, 
    context: ExecutionContext
  ): Promise<Dataset> {
    // Simulate async operation
    await new Promise(resolve => setTimeout(resolve, 10));
    
    if (params?.shouldFail) {
      throw new Error('Simulated failure');
    }
    
    return {
      ...input,
      rows: input.rows.map(row => ({ ...row, processed: true }))
    };
  }

  protected validateParameters(params: any, context: ExecutionContext): void {
    if (params && typeof params.shouldFail !== 'undefined' && typeof params.shouldFail !== 'boolean') {
      throw new ValidationError(
        'shouldFail must be boolean',
        'shouldFail',
        'boolean',
        params.shouldFail
      );
    }
  }
}

// Test implementation of SyncBaseOperator
class TestSyncOperator extends SyncBaseOperator<Dataset, Dataset> {
  readonly name = 'testSync';
  readonly description = 'Test sync operator';
  readonly inputSchema: JSONSchema7 = {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array', items: { type: 'object' } }
    },
    required: ['columns', 'rows']
  };
  readonly outputSchema: JSONSchema7 = this.inputSchema;

  protected executeInternal(
    input: Dataset, 
    params: any, 
    context: ExecutionContext
  ): Dataset {
    if (params?.shouldFail) {
      throw new Error('Simulated failure');
    }
    
    return {
      ...input,
      rows: input.rows.map(row => ({ ...row, processed: true }))
    };
  }
}

describe('BaseOperator', () => {
  let operator: TestAsyncOperator;
  let validInput: Dataset;

  beforeEach(() => {
    operator = new TestAsyncOperator();
    validInput = {
      columns: ['name', 'age'],
      rows: [
        { name: 'Alice', age: 25 },
        { name: 'Bob', age: 30 }
      ]
    };
  });

  describe('execute', () => {
    it('should execute successfully with valid input', async () => {
      const result = await operator.execute(validInput);
      
      expect(result.columns).toEqual(['name', 'age']);
      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]).toHaveProperty('processed', true);
    });

    it('should execute with parameters', async () => {
      const result = await operator.execute(validInput, { shouldFail: false });
      expect(result.rows[0]).toHaveProperty('processed', true);
    });

    it('should validate input data', async () => {
      const invalidInput = { invalid: 'data' };
      
      await expect(operator.execute(invalidInput as any)).rejects.toThrow(ValidationError);
    });

    it('should validate parameters', async () => {
      await expect(
        operator.execute(validInput, { shouldFail: 'not boolean' })
      ).rejects.toThrow(ValidationError);
    });

    it('should validate output data', async () => {
      // Create operator that produces invalid output
      class InvalidOutputOperator extends TestAsyncOperator {
        protected async executeInternal(): Promise<any> {
          return { invalid: 'output' };
        }
      }

      const invalidOperator = new InvalidOutputOperator();
      await expect(invalidOperator.execute(validInput)).rejects.toThrow(ValidationError);
    });

    it('should wrap execution errors', async () => {
      await expect(
        operator.execute(validInput, { shouldFail: true })
      ).rejects.toThrow(ExecutionError);
    });
  });

  describe('executeWithContext', () => {
    it('should return successful result with context', async () => {
      const result = await operator.executeWithContext(validInput, undefined, { test: 'metadata' });
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.context).toBeDefined();
      expect(result.context.metadata.test).toBe('metadata');
      expect(result.context.performance.startTime).toBeDefined();
      expect(result.context.performance.endTime).toBeDefined();
      expect(result.context.performance.duration).toBeGreaterThan(0);
    });

    it('should return failed result with error', async () => {
      const result = await operator.executeWithContext(validInput, { shouldFail: true });
      
      expect(result.success).toBe(false);
      expect(result.error).toBeInstanceOf(ExecutionError);
      expect(result.context).toBeDefined();
    });
  });

  describe('getMetadata', () => {
    it('should return operator metadata', () => {
      const metadata = operator.getMetadata();
      
      expect(metadata.name).toBe('testAsync');
      expect(metadata.description).toBe('Test async operator');
      expect(metadata.inputSchema).toBeDefined();
      expect(metadata.outputSchema).toBeDefined();
    });
  });
});

describe('SyncBaseOperator', () => {
  let operator: TestSyncOperator;
  let validInput: Dataset;

  beforeEach(() => {
    operator = new TestSyncOperator();
    validInput = {
      columns: ['name', 'age'],
      rows: [
        { name: 'Alice', age: 25 },
        { name: 'Bob', age: 30 }
      ]
    };
  });

  describe('execute', () => {
    it('should execute successfully with valid input', () => {
      const result = operator.execute(validInput);
      
      expect(result.columns).toEqual(['name', 'age']);
      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]).toHaveProperty('processed', true);
    });

    it('should validate input data', () => {
      const invalidInput = { invalid: 'data' };
      
      expect(() => operator.execute(invalidInput as any)).toThrow(ValidationError);
    });

    it('should wrap execution errors', () => {
      expect(() => operator.execute(validInput, { shouldFail: true })).toThrow(ExecutionError);
    });
  });

  describe('executeWithContext', () => {
    it('should return successful result with context', async () => {
      const result = await operator.executeWithContext(validInput);
      
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.context).toBeDefined();
      expect(result.context.performance.duration).toBeGreaterThanOrEqual(0);
    });

    it('should return failed result with error', async () => {
      const result = await operator.executeWithContext(validInput, { shouldFail: true });
      
      expect(result.success).toBe(false);
      expect(result.error).toBeInstanceOf(ExecutionError);
    });
  });
});