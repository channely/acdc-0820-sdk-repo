/**
 * Integration tests for Slice operator
 */

import { describe, it, expect } from 'vitest';
import { OperatorRegistry } from '../src/registry/operator-registry.js';
import { SliceOperator } from '../src/operators/slice.js';
import { Dataset } from '../src/types/core.js';

describe('Slice Operator Integration', () => {
  let registry: OperatorRegistry;
  let testDataset: Dataset;

  beforeEach(() => {
    registry = new OperatorRegistry();
    
    // Register the Slice operator
    const sliceOperator = new SliceOperator();
    registry.register('slice', sliceOperator, {
      version: '1.0.0',
      author: 'Test',
      tags: ['data', 'slicing'],
      category: 'data-processing'
    });

    // Create test dataset
    testDataset = {
      columns: ['product', 'category', 'price', 'quantity'],
      rows: [
        { product: 'Laptop', category: 'Electronics', price: 999, quantity: 10 },
        { product: 'Mouse', category: 'Electronics', price: 25, quantity: 50 },
        { product: 'Keyboard', category: 'Electronics', price: 75, quantity: 30 },
        { product: 'Chair', category: 'Furniture', price: 150, quantity: 20 },
        { product: 'Desk', category: 'Furniture', price: 300, quantity: 15 },
        { product: 'Monitor', category: 'Electronics', price: 250, quantity: 25 },
        { product: 'Lamp', category: 'Furniture', price: 45, quantity: 40 },
        { product: 'Phone', category: 'Electronics', price: 599, quantity: 35 }
      ],
      metadata: {
        totalRows: 8,
        schema: {
          product: 'string',
          category: 'string',
          price: 'number',
          quantity: 'number'
        }
      }
    };
  });

  describe('Registry Integration', () => {
    it('should be registered and retrievable from registry', () => {
      const operator = registry.get('slice');
      expect(operator).toBeDefined();
      expect(operator.name).toBe('slice');
    });

    it('should be listed in available operators', () => {
      const operators = registry.list();
      expect(operators).toContain('slice');
    });

    it('should have correct metadata in registry', () => {
      const metadata = registry.getMetadata('slice');
      expect(metadata).toBeDefined();
      expect(metadata?.version).toBe('1.0.0');
      expect(metadata?.tags).toContain('slicing');
    });
  });

  describe('Real-world Scenarios', () => {
    it('should extract first N records for preview', () => {
      const operator = registry.get('slice');
      const result = operator.execute([testDataset, []], { end: 3 });

      expect(result.rows).toHaveLength(3);
      expect(result.rows[0].product).toBe('Laptop');
      expect(result.rows[1].product).toBe('Mouse');
      expect(result.rows[2].product).toBe('Keyboard');
    });

    it('should extract last N records', () => {
      const operator = registry.get('slice');
      const result = operator.execute([testDataset, []], { start: -3 });

      expect(result.rows).toHaveLength(3);
      expect(result.rows[0].product).toBe('Monitor');
      expect(result.rows[1].product).toBe('Lamp');
      expect(result.rows[2].product).toBe('Phone');
    });

    it('should implement pagination (skip and take)', () => {
      const operator = registry.get('slice');
      
      // Page 1: first 3 items
      const page1 = operator.execute([testDataset, []], { start: 0, end: 3 });
      expect(page1.rows).toHaveLength(3);
      expect(page1.rows[0].product).toBe('Laptop');
      
      // Page 2: next 3 items
      const page2 = operator.execute([testDataset, []], { start: 3, end: 6 });
      expect(page2.rows).toHaveLength(3);
      expect(page2.rows[0].product).toBe('Chair');
      
      // Page 3: remaining items
      const page3 = operator.execute([testDataset, []], { start: 6 });
      expect(page3.rows).toHaveLength(2);
      expect(page3.rows[0].product).toBe('Lamp');
    });

    it('should extract every nth record for sampling', () => {
      const operator = registry.get('slice');
      const result = operator.execute([testDataset, []], { step: 3 });

      expect(result.rows).toHaveLength(3);
      expect(result.rows[0].product).toBe('Laptop');   // index 0
      expect(result.rows[1].product).toBe('Chair');    // index 3
      expect(result.rows[2].product).toBe('Lamp');     // index 6
    });

    it('should extract specific records by indices', () => {
      const operator = registry.get('slice');
      
      // Extract high-value items (indices of expensive products)
      const highValueIndices = [0, 4, 5, 7]; // Laptop, Desk, Monitor, Phone
      const result = operator.execute([testDataset, highValueIndices]);

      expect(result.rows).toHaveLength(4);
      expect(result.rows[0].product).toBe('Laptop');
      expect(result.rows[1].product).toBe('Desk');
      expect(result.rows[2].product).toBe('Monitor');
      expect(result.rows[3].product).toBe('Phone');
    });

    it('should reverse dataset order', () => {
      const operator = registry.get('slice');
      const result = operator.execute([testDataset, []], { 
        start: testDataset.rows.length - 1, 
        end: -testDataset.rows.length - 1, 
        step: -1 
      });

      expect(result.rows).toHaveLength(testDataset.rows.length);
      expect(result.rows[0].product).toBe('Phone');    // Last item first
      expect(result.rows[7].product).toBe('Laptop');   // First item last
    });

    it('should handle complex slicing patterns', () => {
      const operator = registry.get('slice');
      
      // Get every other item starting from index 1
      const result = operator.execute([testDataset, []], { start: 1, step: 2 });

      expect(result.rows).toHaveLength(4);
      expect(result.rows[0].product).toBe('Mouse');     // index 1
      expect(result.rows[1].product).toBe('Chair');     // index 3
      expect(result.rows[2].product).toBe('Monitor');   // index 5
      expect(result.rows[3].product).toBe('Phone');     // index 7
    });
  });

  describe('Data Integrity', () => {
    it('should preserve all column data types', () => {
      const operator = registry.get('slice');
      const result = operator.execute([testDataset, [0, 3, 6]]);

      // Check that data types are preserved
      expect(typeof result.rows[0].product).toBe('string');
      expect(typeof result.rows[0].price).toBe('number');
      expect(typeof result.rows[0].quantity).toBe('number');
      
      // Check specific values
      expect(result.rows[0].price).toBe(999);
      expect(result.rows[1].price).toBe(150);
      expect(result.rows[2].price).toBe(45);
    });

    it('should maintain column order', () => {
      const operator = registry.get('slice');
      const result = operator.execute([testDataset, [2, 5]]);

      expect(result.columns).toEqual(['product', 'category', 'price', 'quantity']);
      
      // Verify data is in correct columns
      const firstRow = result.rows[0];
      expect(firstRow.product).toBe('Keyboard');
      expect(firstRow.category).toBe('Electronics');
      expect(firstRow.price).toBe(75);
      expect(firstRow.quantity).toBe(30);
    });

    it('should update metadata correctly', () => {
      const operator = registry.get('slice');
      const result = operator.execute([testDataset, [1, 3, 5, 7]]);

      expect(result.metadata?.totalRows).toBe(4);
      expect(result.metadata?.schema).toEqual(testDataset.metadata?.schema);
    });
  });

  describe('Error Handling in Integration Context', () => {
    it('should handle validation errors gracefully', () => {
      const operator = registry.get('slice');

      expect(() => {
        operator.execute([testDataset, 'invalid'] as any);
      }).toThrow();
    });

    it('should handle empty results gracefully', () => {
      const operator = registry.get('slice');
      const result = operator.execute([testDataset, []], { start: 100, end: 200 });

      expect(result.rows).toHaveLength(0);
      expect(result.columns).toEqual(testDataset.columns);
      expect(result.metadata?.totalRows).toBe(0);
    });
  });

  describe('Performance with Large Datasets', () => {
    it('should handle moderately large datasets efficiently', () => {
      // Create a larger test dataset
      const largeDataset: Dataset = {
        columns: ['id', 'value', 'category'],
        rows: Array.from({ length: 1000 }, (_, i) => ({
          id: i,
          value: Math.random() * 100,
          category: `Category${i % 10}`
        })),
        metadata: {
          totalRows: 1000,
          schema: { id: 'number', value: 'number', category: 'string' }
        }
      };

      const operator = registry.get('slice');
      const startTime = performance.now();
      
      // Extract every 10th record
      const result = operator.execute([largeDataset, []], { step: 10 });
      
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result.rows).toHaveLength(100);
      expect(executionTime).toBeLessThan(100); // Should complete in less than 100ms
    });

    it('should handle index-based slicing efficiently', () => {
      // Create indices for every 5th element
      const indices = Array.from({ length: 200 }, (_, i) => i * 5);
      
      const largeDataset: Dataset = {
        columns: ['id', 'data'],
        rows: Array.from({ length: 1000 }, (_, i) => ({
          id: i,
          data: `data_${i}`
        })),
        metadata: { totalRows: 1000, schema: {} }
      };

      const operator = registry.get('slice');
      const startTime = performance.now();
      
      const result = operator.execute([largeDataset, indices]);
      
      const endTime = performance.now();
      const executionTime = endTime - startTime;

      expect(result.rows).toHaveLength(200);
      expect(executionTime).toBeLessThan(50); // Should be very fast for index-based access
    });
  });
});