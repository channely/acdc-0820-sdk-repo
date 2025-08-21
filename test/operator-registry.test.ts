/**
 * Tests for OperatorRegistry
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { OperatorRegistry } from '../src/registry/operator-registry.js';
import { Operator, Dataset } from '../src/types/core.js';
import { ValidationError } from '../src/types/errors.js';
import { DataValidator } from '../src/validation/validator.js';

describe('OperatorRegistry', () => {
  let registry: OperatorRegistry;
  let mockOperator: Operator<Dataset, Dataset>;

  beforeEach(() => {
    registry = new OperatorRegistry();
    
    mockOperator = {
      name: 'testOperator',
      description: 'A test operator',
      inputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'object' } }
        },
        required: ['columns', 'rows']
      },
      outputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'object' } }
        },
        required: ['columns', 'rows']
      },
      execute: (input: Dataset) => input
    };
  });

  describe('register', () => {
    it('should register a valid operator', () => {
      expect(() => {
        registry.register('test', mockOperator);
      }).not.toThrow();

      expect(registry.has('test')).toBe(true);
      expect(registry.list()).toContain('test');
    });

    it('should register operator with metadata', () => {
      const metadata = {
        version: '2.0.0',
        author: 'Test Author',
        tags: ['test', 'mock'],
        category: 'testing'
      };

      registry.register('test', mockOperator, metadata);
      
      const operatorMetadata = registry.getMetadata('test');
      expect(operatorMetadata.version).toBe('2.0.0');
      expect(operatorMetadata.author).toBe('Test Author');
      expect(operatorMetadata.tags).toEqual(['test', 'mock']);
      expect(operatorMetadata.category).toBe('testing');
    });

    it('should throw error for invalid operator name', () => {
      expect(() => {
        registry.register('', mockOperator);
      }).toThrow(ValidationError);

      expect(() => {
        registry.register('   ', mockOperator);
      }).toThrow(ValidationError);
    });

    it('should throw error for duplicate operator name', () => {
      registry.register('test', mockOperator);
      
      expect(() => {
        registry.register('test', mockOperator);
      }).toThrow(ValidationError);
    });

    it('should throw error for invalid operator interface', () => {
      expect(() => {
        registry.register('test', null as any);
      }).toThrow(ValidationError);

      expect(() => {
        registry.register('test', {} as any);
      }).toThrow(ValidationError);

      expect(() => {
        registry.register('test', {
          name: 'test',
          description: 'test',
          inputSchema: {},
          outputSchema: {},
          // missing execute function
        } as any);
      }).toThrow(ValidationError);
    });

    it('should throw error for invalid schemas', () => {
      const invalidOperator = {
        ...mockOperator,
        inputSchema: 'invalid schema' as any
      };

      expect(() => {
        registry.register('test', invalidOperator);
      }).toThrow(ValidationError);
    });
  });

  describe('get', () => {
    beforeEach(() => {
      registry.register('test', mockOperator);
    });

    it('should return registered operator', () => {
      const operator = registry.get('test');
      expect(operator).toBe(mockOperator);
    });

    it('should update usage statistics', () => {
      const initialMetadata = registry.getMetadata('test');
      expect(initialMetadata.usageCount).toBe(0);
      expect(initialMetadata.lastUsed).toBeUndefined();

      registry.get('test');
      
      const updatedMetadata = registry.getMetadata('test');
      expect(updatedMetadata.usageCount).toBe(1);
      expect(updatedMetadata.lastUsed).toBeInstanceOf(Date);
    });

    it('should throw error for non-existent operator', () => {
      expect(() => {
        registry.get('nonexistent');
      }).toThrow(ValidationError);
    });
  });

  describe('getMetadata', () => {
    beforeEach(() => {
      registry.register('test', mockOperator, {
        version: '1.5.0',
        author: 'Test Author'
      });
    });

    it('should return operator metadata', () => {
      const metadata = registry.getMetadata('test');
      
      expect(metadata.name).toBe('test');
      expect(metadata.description).toBe('A test operator');
      expect(metadata.version).toBe('1.5.0');
      expect(metadata.author).toBe('Test Author');
      expect(metadata.registeredAt).toBeInstanceOf(Date);
    });

    it('should return a copy of metadata', () => {
      const metadata1 = registry.getMetadata('test');
      const metadata2 = registry.getMetadata('test');
      
      expect(metadata1).not.toBe(metadata2);
      expect(metadata1).toEqual(metadata2);
    });

    it('should throw error for non-existent operator', () => {
      expect(() => {
        registry.getMetadata('nonexistent');
      }).toThrow(ValidationError);
    });
  });

  describe('list operations', () => {
    beforeEach(() => {
      registry.register('op1', mockOperator, { category: 'math' });
      registry.register('op2', mockOperator, { category: 'string', tags: ['text'] });
      registry.register('op3', mockOperator, { category: 'math', tags: ['text', 'number'] });
    });

    it('should list all operator names', () => {
      const names = registry.list();
      expect(names).toHaveLength(3);
      expect(names).toContain('op1');
      expect(names).toContain('op2');
      expect(names).toContain('op3');
    });

    it('should list operators with metadata', () => {
      const operators = registry.listWithMetadata();
      expect(operators).toHaveLength(3);
      expect(operators[0]).toHaveProperty('name');
      expect(operators[0]).toHaveProperty('description');
      expect(operators[0]).toHaveProperty('category');
    });

    it('should get operators by category', () => {
      const mathOps = registry.getByCategory('math');
      expect(mathOps).toHaveLength(2);
      expect(mathOps.map(op => op.name)).toEqual(expect.arrayContaining(['op1', 'op3']));
    });

    it('should get operators by tag', () => {
      const textOps = registry.getByTag('text');
      expect(textOps).toHaveLength(2);
      expect(textOps.map(op => op.name)).toEqual(expect.arrayContaining(['op2', 'op3']));
    });
  });

  describe('validation', () => {
    beforeEach(() => {
      registry.register('test', mockOperator);
    });

    it('should validate valid input', () => {
      const validInput: Dataset = {
        columns: ['name', 'age'],
        rows: [{ name: 'Alice', age: 25 }]
      };

      expect(registry.validateInput('test', validInput)).toBe(true);
    });

    it('should reject invalid input', () => {
      const invalidInput = { invalid: 'data' };
      expect(registry.validateInput('test', invalidInput)).toBe(false);
    });

    it('should validate valid output', () => {
      const validOutput: Dataset = {
        columns: ['name', 'age'],
        rows: [{ name: 'Alice', age: 25 }]
      };

      expect(registry.validateOutput('test', validOutput)).toBe(true);
    });

    it('should reject invalid output', () => {
      const invalidOutput = { invalid: 'data' };
      expect(registry.validateOutput('test', invalidOutput)).toBe(false);
    });
  });

  describe('management operations', () => {
    beforeEach(() => {
      registry.register('test1', mockOperator);
      registry.register('test2', mockOperator);
    });

    it('should check if operator exists', () => {
      expect(registry.has('test1')).toBe(true);
      expect(registry.has('nonexistent')).toBe(false);
    });

    it('should unregister operator', () => {
      expect(registry.has('test1')).toBe(true);
      
      const result = registry.unregister('test1');
      expect(result).toBe(true);
      expect(registry.has('test1')).toBe(false);
    });

    it('should return false when unregistering non-existent operator', () => {
      const result = registry.unregister('nonexistent');
      expect(result).toBe(false);
    });

    it('should clear all operators', () => {
      expect(registry.list()).toHaveLength(2);
      
      registry.clear();
      expect(registry.list()).toHaveLength(0);
    });
  });

  describe('statistics', () => {
    beforeEach(() => {
      registry.register('op1', mockOperator, { category: 'math' });
      registry.register('op2', mockOperator, { category: 'string' });
      registry.register('op3', mockOperator, { category: 'math' });
      
      // Simulate usage
      registry.get('op1');
      registry.get('op1');
      registry.get('op2');
    });

    it('should return registry statistics', () => {
      const stats = registry.getStatistics();
      
      expect(stats.totalOperators).toBe(3);
      expect(stats.categories).toEqual({
        math: 2,
        string: 1
      });
      expect(stats.mostUsed).toHaveLength(3);
      expect(stats.mostUsed[0]).toEqual({ name: 'op1', count: 2 });
      expect(stats.recentlyUsed).toHaveLength(2);
    });
  });
});