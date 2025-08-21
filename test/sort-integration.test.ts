/**
 * Sort operator integration tests
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { OperatorRegistry } from '../src/registry/operator-registry.js';
import { SortOperator } from '../src/operators/sort.js';
import { createRegistryWithBuiltIns } from '../src/operators/built-in.js';
import { Dataset } from '../src/types/core.js';
import { SortParams } from '../src/types/operators.js';

describe('Sort Operator Integration', () => {
  let registry: OperatorRegistry;
  let testDataset: Dataset;

  beforeEach(() => {
    registry = createRegistryWithBuiltIns();
    testDataset = {
      columns: ['name', 'age', 'department', 'salary'],
      rows: [
        { name: 'Alice', age: 25, department: 'Engineering', salary: 75000 },
        { name: 'Bob', age: 30, department: 'Marketing', salary: 65000 },
        { name: 'Charlie', age: 22, department: 'Engineering', salary: 70000 },
        { name: 'Diana', age: 28, department: 'Sales', salary: 80000 },
        { name: 'Eve', age: 35, department: 'Marketing', salary: 90000 }
      ],
      metadata: {
        totalRows: 5,
        schema: {
          name: 'string',
          age: 'number',
          department: 'string',
          salary: 'number'
        }
      }
    };
  });

  describe('Registry Integration', () => {
    it('should register Sort operator in built-ins', () => {
      expect(registry.has('sort')).toBe(true);
      
      const operator = registry.get('sort');
      expect(operator).toBeInstanceOf(SortOperator);
      expect(operator.name).toBe('sort');
    });

    it('should get operator metadata', () => {
      const metadata = registry.getMetadata('sort');
      expect(metadata).toBeDefined();
      expect(metadata?.version).toBe('1.0.0');
      expect(metadata?.author).toBe('JSON Data Processor SDK');
      expect(metadata?.tags).toContain('sorting');
      expect(metadata?.category).toBe('data-processing');
    });

    it('should list Sort operator in available operators', () => {
      const operators = registry.list();
      expect(operators).toContain('sort');
    });
  });

  describe('Execution through Registry', () => {
    it('should execute Sort operator through registry', () => {
      const operator = registry.get('sort');
      const params: SortParams = { by: 'age' };
      
      const result = operator.execute(testDataset, params);
      
      expect(result.rows).toHaveLength(5);
      expect(result.rows[0].age).toBe(22); // Charlie
      expect(result.rows[1].age).toBe(25); // Alice
      expect(result.rows[2].age).toBe(28); // Diana
      expect(result.rows[3].age).toBe(30); // Bob
      expect(result.rows[4].age).toBe(35); // Eve
    });

    it('should validate input through registry', () => {
      const operator = registry.get('sort');
      
      // Invalid input (not a Dataset)
      expect(() => operator.execute('invalid', { by: 'age' })).toThrow();
      
      // Invalid parameters
      expect(() => operator.execute(testDataset, null)).toThrow();
      expect(() => operator.execute(testDataset, { by: 'nonexistent' })).toThrow();
    });
  });

  describe('Complex Sorting Scenarios', () => {
    it('should handle workflow-like multi-step sorting', () => {
      const operator = registry.get('sort');
      
      // First sort by department
      const step1Result = operator.execute(testDataset, { 
        by: 'department' 
      });
      
      expect(step1Result.rows[0].department).toBe('Engineering');
      expect(step1Result.rows[1].department).toBe('Engineering');
      expect(step1Result.rows[2].department).toBe('Marketing');
      expect(step1Result.rows[3].department).toBe('Marketing');
      expect(step1Result.rows[4].department).toBe('Sales');
      
      // Then sort by salary within each department (using multi-column sort)
      const step2Result = operator.execute(testDataset, { 
        by: [
          { column: 'department', direction: 'asc' },
          { column: 'salary', direction: 'desc' }
        ]
      });
      
      // Engineering: Alice (75000), Charlie (70000)
      expect(step2Result.rows[0].name).toBe('Alice');
      expect(step2Result.rows[0].salary).toBe(75000);
      expect(step2Result.rows[1].name).toBe('Charlie');
      expect(step2Result.rows[1].salary).toBe(70000);
      
      // Marketing: Eve (90000), Bob (65000)
      expect(step2Result.rows[2].name).toBe('Eve');
      expect(step2Result.rows[2].salary).toBe(90000);
      expect(step2Result.rows[3].name).toBe('Bob');
      expect(step2Result.rows[3].salary).toBe(65000);
      
      // Sales: Diana (80000)
      expect(step2Result.rows[4].name).toBe('Diana');
      expect(step2Result.rows[4].salary).toBe(80000);
    });

    it('should work with filtered data from other operators', () => {
      // Simulate a dataset that has been filtered (e.g., only Engineering department)
      const filteredDataset: Dataset = {
        columns: testDataset.columns,
        rows: testDataset.rows.filter(row => row.department === 'Engineering'),
        metadata: {
          totalRows: 2,
          schema: testDataset.metadata?.schema || {}
        }
      };

      const operator = registry.get('sort');
      const result = operator.execute(filteredDataset, { 
        by: [{ column: 'salary', direction: 'desc' }] 
      });
      
      expect(result.rows).toHaveLength(2);
      expect(result.rows[0].name).toBe('Alice'); // Higher salary
      expect(result.rows[0].salary).toBe(75000);
      expect(result.rows[1].name).toBe('Charlie'); // Lower salary
      expect(result.rows[1].salary).toBe(70000);
    });
  });

  describe('Performance with Registry', () => {
    it('should handle large datasets efficiently through registry', () => {
      // Create a larger dataset
      const largeDataset: Dataset = {
        columns: ['id', 'category', 'value', 'timestamp'],
        rows: Array.from({ length: 5000 }, (_, i) => ({
          id: i,
          category: `Category${i % 10}`,
          value: Math.random() * 1000,
          timestamp: new Date(2023, 0, 1 + (i % 365)).toISOString()
        })),
        metadata: { totalRows: 5000, schema: {} }
      };

      const operator = registry.get('sort');
      const startTime = performance.now();
      
      const result = operator.execute(largeDataset, { 
        by: [
          { column: 'category', direction: 'asc' },
          { column: 'value', direction: 'desc' }
        ]
      });
      
      const endTime = performance.now();
      
      expect(result.rows).toHaveLength(5000);
      expect(endTime - startTime).toBeLessThan(200); // Should complete within 200ms
      
      // Verify sorting is correct for first few items in each category
      let currentCategory = result.rows[0].category;
      let previousValue = result.rows[0].value;
      
      for (let i = 1; i < Math.min(100, result.rows.length); i++) {
        const row = result.rows[i];
        
        if (row.category === currentCategory) {
          // Within same category, values should be descending
          expect(row.value).toBeLessThanOrEqual(previousValue);
        } else {
          // Category should be lexicographically greater or equal
          expect(row.category >= currentCategory).toBe(true);
          currentCategory = row.category;
        }
        
        previousValue = row.value;
      }
    });
  });

  describe('Error Handling through Registry', () => {
    it('should provide detailed error information', () => {
      const operator = registry.get('sort');
      
      try {
        operator.execute(testDataset, { by: 'nonexistent_column' });
        expect.fail('Should have thrown an error');
      } catch (error: any) {
        expect(error.message).toContain('nonexistent_column');
        expect(error.message).toContain('does not exist');
        // ValidationError is thrown directly, not wrapped in ExecutionError
        expect(error.field).toBe('params.by');
      }
    });

    it('should handle invalid parameter types gracefully', () => {
      const operator = registry.get('sort');
      
      expect(() => operator.execute(testDataset, { by: 123 })).toThrow();
      expect(() => operator.execute(testDataset, { by: null })).toThrow();
      expect(() => operator.execute(testDataset, { by: {} })).toThrow();
    });
  });
});