/**
 * Integration tests for Filter operator with OperatorRegistry
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { OperatorRegistry } from '../src/registry/operator-registry.js';
import { FilterOperator } from '../src/operators/filter.js';
import { registerBuiltInOperators, createRegistryWithBuiltIns } from '../src/operators/built-in.js';
import { Dataset } from '../src/types/core.js';
import { FilterParams } from '../src/types/operators.js';

describe('Filter Operator Integration', () => {
  let registry: OperatorRegistry;
  let testDataset: Dataset;

  beforeEach(() => {
    registry = new OperatorRegistry();
    testDataset = {
      columns: ['name', 'age', 'city'],
      rows: [
        { name: 'Alice', age: 25, city: 'New York' },
        { name: 'Bob', age: 30, city: 'San Francisco' },
        { name: 'Charlie', age: 35, city: 'New York' }
      ]
    };
  });

  describe('Manual registration', () => {
    it('should register Filter operator manually', () => {
      const filterOperator = new FilterOperator();
      
      registry.register('filter', filterOperator, {
        version: '1.0.0',
        category: 'data-processing'
      });

      expect(registry.has('filter')).toBe(true);
      expect(registry.list()).toContain('filter');
    });

    it('should execute Filter operator through registry', () => {
      const filterOperator = new FilterOperator();
      registry.register('filter', filterOperator);

      const operator = registry.get('filter');
      const params: FilterParams = {
        column: 'city',
        operator: 'eq',
        value: 'New York'
      };

      const result = operator.execute(testDataset, params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows.map(r => r.name)).toEqual(['Alice', 'Charlie']);
    });
  });

  describe('Built-in registration', () => {
    it('should register all built-in operators', () => {
      registerBuiltInOperators(registry);

      expect(registry.has('filter')).toBe(true);
      
      const metadata = registry.getMetadata('filter');
      expect(metadata.name).toBe('filter');
      expect(metadata.category).toBe('data-processing');
      expect(metadata.tags).toContain('filtering');
    });

    it('should create registry with built-ins pre-registered', () => {
      const registryWithBuiltIns = createRegistryWithBuiltIns();

      expect(registryWithBuiltIns.has('filter')).toBe(true);
      expect(registryWithBuiltIns.list()).toContain('filter');
    });

    it('should execute Filter through built-in registry', () => {
      const registryWithBuiltIns = createRegistryWithBuiltIns();
      const operator = registryWithBuiltIns.get('filter');

      const params: FilterParams = {
        column: 'age',
        operator: 'gt',
        value: 25
      };

      const result = operator.execute(testDataset, params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows.map(r => r.name)).toEqual(['Bob', 'Charlie']);
    });
  });

  describe('Registry validation', () => {
    beforeEach(() => {
      registerBuiltInOperators(registry);
    });

    it('should validate input data', () => {
      const validInput = testDataset;
      const invalidInput = { invalid: 'data' };

      expect(registry.validateInput('filter', validInput)).toBe(true);
      expect(registry.validateInput('filter', invalidInput)).toBe(false);
    });

    it('should validate output data', () => {
      const validOutput = testDataset;
      const invalidOutput = { invalid: 'data' };

      expect(registry.validateOutput('filter', validOutput)).toBe(true);
      expect(registry.validateOutput('filter', invalidOutput)).toBe(false);
    });
  });

  describe('Usage statistics', () => {
    beforeEach(() => {
      registerBuiltInOperators(registry);
    });

    it('should track operator usage', () => {
      const initialStats = registry.getStatistics();
      expect(initialStats.totalOperators).toBe(5); // Filter, Sort, Group, Slice, and Merge operators

      // Use the operator
      const operator = registry.get('filter');
      const params: FilterParams = {
        column: 'name',
        operator: 'eq',
        value: 'Alice'
      };
      operator.execute(testDataset, params);

      // Check updated statistics
      const metadata = registry.getMetadata('filter');
      expect(metadata.usageCount).toBe(1);
      expect(metadata.lastUsed).toBeDefined();

      const updatedStats = registry.getStatistics();
      expect(updatedStats.mostUsed[0].name).toBe('filter');
      expect(updatedStats.mostUsed[0].count).toBe(1);
    });

    it('should categorize operators correctly', () => {
      const stats = registry.getStatistics();
      
      expect(stats.categories['data-processing']).toBe(5); // Filter, Sort, Group, Slice, and Merge operators
    });
  });

  describe('Error handling', () => {
    beforeEach(() => {
      registerBuiltInOperators(registry);
    });

    it('should handle operator execution errors through registry', () => {
      const operator = registry.get('filter');
      const invalidParams = {
        column: 'nonexistent',
        operator: 'eq',
        value: 'test'
      };

      expect(() => {
        operator.execute(testDataset, invalidParams);
      }).toThrow();
    });

    it('should handle missing operator', () => {
      expect(() => {
        registry.get('nonexistent');
      }).toThrow('Operator \'nonexistent\' not found');
    });
  });
});