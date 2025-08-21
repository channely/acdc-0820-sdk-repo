/**
 * Integration tests for Merge operator
 */

import { describe, it, expect } from 'vitest';
import { OperatorRegistry } from '../src/registry/operator-registry.js';
import { MergeOperator } from '../src/operators/merge.js';
import { Dataset } from '../src/types/core.js';
import { MergeParams } from '../src/types/operators.js';

describe('Merge Operator Integration', () => {
  let registry: OperatorRegistry;
  let mergeOperator: MergeOperator;

  beforeEach(() => {
    registry = new OperatorRegistry();
    mergeOperator = new MergeOperator();
    registry.register('merge', mergeOperator, {
      version: '1.0.0',
      author: 'Test',
      tags: ['test'],
      category: 'test'
    });
  });

  describe('Registry Integration', () => {
    it('should be registered and retrievable from registry', () => {
      const retrievedOperator = registry.get('merge');
      expect(retrievedOperator).toBe(mergeOperator);
    });

    it('should validate input through registry', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [{ id: 1, name: 'Alice' }]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [{ id: 1, age: 25 }]
      };

      const isValid = registry.validateInput('merge', [leftDataset, rightDataset]);
      expect(isValid).toBe(true);
    });

    it('should reject invalid input through registry', () => {
      const isValid = registry.validateInput('merge', 'invalid input');
      expect(isValid).toBe(false);
    });
  });

  describe('Real-world Data Scenarios', () => {
    it('should merge customer and order data', () => {
      const customers: Dataset = {
        columns: ['customer_id', 'name', 'email'],
        rows: [
          { customer_id: 1, name: 'John Doe', email: 'john@example.com' },
          { customer_id: 2, name: 'Jane Smith', email: 'jane@example.com' },
          { customer_id: 3, name: 'Bob Johnson', email: 'bob@example.com' }
        ]
      };

      const orders: Dataset = {
        columns: ['order_id', 'customer_id', 'amount', 'status'],
        rows: [
          { order_id: 101, customer_id: 1, amount: 150.00, status: 'completed' },
          { order_id: 102, customer_id: 1, amount: 75.50, status: 'pending' },
          { order_id: 103, customer_id: 2, amount: 200.00, status: 'completed' }
        ]
      };

      const params: MergeParams = {
        leftKey: 'customer_id',
        rightKey: 'customer_id',
        type: 'left'
      };

      const result = mergeOperator.execute([customers, orders], params);

      expect(result.rows).toHaveLength(4); // 3 customers, 2 orders for customer 1
      expect(result.columns).toEqual(['customer_id', 'name', 'email', 'order_id', 'amount', 'status']);
      
      // Check that customer 3 has null order data
      const customer3Row = result.rows.find(row => row.name === 'Bob Johnson');
      expect(customer3Row).toEqual({
        customer_id: 3,
        name: 'Bob Johnson',
        email: 'bob@example.com',
        order_id: null,
        amount: null,
        status: null
      });
    });

    it('should merge product and category data with different key names', () => {
      const products: Dataset = {
        columns: ['product_id', 'name', 'price', 'category_id'],
        rows: [
          { product_id: 1, name: 'Laptop', price: 999.99, category_id: 'ELEC' },
          { product_id: 2, name: 'Book', price: 19.99, category_id: 'BOOK' },
          { product_id: 3, name: 'Phone', price: 599.99, category_id: 'ELEC' }
        ]
      };

      const categories: Dataset = {
        columns: ['code', 'category_name', 'description'],
        rows: [
          { code: 'ELEC', category_name: 'Electronics', description: 'Electronic devices' },
          { code: 'BOOK', category_name: 'Books', description: 'Books and literature' },
          { code: 'CLTH', category_name: 'Clothing', description: 'Apparel and accessories' }
        ]
      };

      const params: MergeParams = {
        leftKey: 'category_id',
        rightKey: 'code',
        type: 'inner'
      };

      const result = mergeOperator.execute([products, categories], params);

      expect(result.rows).toHaveLength(3);
      expect(result.columns).toEqual(['product_id', 'name', 'price', 'category_id', 'code', 'category_name', 'description']);
      
      const laptopRow = result.rows.find(row => row.name === 'Laptop');
      expect(laptopRow).toEqual({
        product_id: 1,
        name: 'Laptop',
        price: 999.99,
        category_id: 'ELEC',
        code: 'ELEC',
        category_name: 'Electronics',
        description: 'Electronic devices'
      });
    });

    it('should handle many-to-many relationships', () => {
      const students: Dataset = {
        columns: ['student_id', 'name'],
        rows: [
          { student_id: 1, name: 'Alice' },
          { student_id: 2, name: 'Bob' }
        ]
      };

      const enrollments: Dataset = {
        columns: ['student_id', 'course_code', 'grade'],
        rows: [
          { student_id: 1, course_code: 'CS101', grade: 'A' },
          { student_id: 1, course_code: 'MATH201', grade: 'B+' },
          { student_id: 2, course_code: 'CS101', grade: 'B' },
          { student_id: 2, course_code: 'PHYS101', grade: 'A-' }
        ]
      };

      const params: MergeParams = {
        leftKey: 'student_id',
        rightKey: 'student_id',
        type: 'inner'
      };

      const result = mergeOperator.execute([students, enrollments], params);

      expect(result.rows).toHaveLength(4);
      expect(result.columns).toEqual(['student_id', 'name', 'course_code', 'grade']);
      
      const aliceRows = result.rows.filter(row => row.name === 'Alice');
      expect(aliceRows).toHaveLength(2);
      expect(aliceRows.map(row => row.course_code)).toEqual(['CS101', 'MATH201']);
    });
  });

  describe('Performance with Large Datasets', () => {
    it('should handle moderately large datasets efficiently', () => {
      // Create datasets with 1000 rows each
      const leftRows = Array.from({ length: 1000 }, (_, i) => ({
        id: i,
        name: `User${i}`,
        email: `user${i}@example.com`
      }));

      const rightRows = Array.from({ length: 1000 }, (_, i) => ({
        user_id: i,
        score: Math.floor(Math.random() * 100),
        level: Math.floor(i / 100) + 1
      }));

      const leftDataset: Dataset = {
        columns: ['id', 'name', 'email'],
        rows: leftRows
      };

      const rightDataset: Dataset = {
        columns: ['user_id', 'score', 'level'],
        rows: rightRows
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'user_id',
        type: 'inner'
      };

      const startTime = performance.now();
      const result = mergeOperator.execute([leftDataset, rightDataset], params);
      const endTime = performance.now();

      expect(result.rows).toHaveLength(1000);
      expect(endTime - startTime).toBeLessThan(100); // Should complete within 100ms
    });

    it('should handle datasets with many duplicate keys', () => {
      const leftDataset: Dataset = {
        columns: ['category', 'product'],
        rows: Array.from({ length: 100 }, (_, i) => ({
          category: Math.floor(i / 10), // 10 products per category
          product: `Product${i}`
        }))
      };

      const rightDataset: Dataset = {
        columns: ['category', 'discount'],
        rows: Array.from({ length: 10 }, (_, i) => ({
          category: i,
          discount: (i + 1) * 5 // 5%, 10%, 15%, etc.
        }))
      };

      const params: MergeParams = {
        leftKey: 'category',
        rightKey: 'category',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.rows).toHaveLength(100); // Each product should have a discount
      expect(result.columns).toEqual(['category', 'product', 'discount']);
      
      // Verify that all products in category 0 have 5% discount
      const category0Products = result.rows.filter(row => row.category === 0);
      expect(category0Products).toHaveLength(10);
      expect(category0Products.every(row => row.discount === 5)).toBe(true);
    });
  });

  describe('Error Handling in Integration Context', () => {
    it('should provide meaningful error messages for missing columns', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [{ id: 1, name: 'Alice' }]
      };

      const rightDataset: Dataset = {
        columns: ['user_id', 'age'],
        rows: [{ user_id: 1, age: 25 }]
      };

      const params: MergeParams = {
        leftKey: 'nonexistent',
        rightKey: 'user_id',
        type: 'inner'
      };

      expect(() => {
        mergeOperator.execute([leftDataset, rightDataset], params);
      }).toThrow(/Left key column 'nonexistent' does not exist/);
    });

    it('should handle mixed data types in join keys', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: '2', name: 'Bob' }, // String ID
          { id: 3.0, name: 'Charlie' } // Float ID
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 1, age: 25 },
          { id: '2', age: 30 }, // String ID
          { id: 3, age: 35 } // Integer ID
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.rows).toHaveLength(3);
      expect(result.rows.map(row => row.name)).toEqual(['Alice', 'Bob', 'Charlie']);
    });
  });
});