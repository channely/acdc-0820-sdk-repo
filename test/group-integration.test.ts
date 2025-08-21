/**
 * Integration tests for Group operator
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { OperatorRegistry } from '../src/registry/operator-registry.js';
import { GroupOperator } from '../src/operators/group.js';
import { Dataset } from '../src/types/core.js';
import { GroupParams } from '../src/types/operators.js';

describe('Group Operator Integration', () => {
  let registry: OperatorRegistry;
  let testDataset: Dataset;

  beforeEach(() => {
    registry = new OperatorRegistry();
    
    // Register the Group operator
    const groupOperator = new GroupOperator();
    registry.register('group', groupOperator, {
      version: '1.0.0',
      author: 'JSON Data Processor SDK',
      tags: ['data', 'grouping', 'aggregation'],
      category: 'data-processing'
    });

    // Create test dataset with sales data
    testDataset = {
      columns: ['region', 'product', 'salesperson', 'amount', 'date', 'quarter'],
      rows: [
        { region: 'North', product: 'Laptop', salesperson: 'Alice', amount: 1200, date: '2023-01-15', quarter: 'Q1' },
        { region: 'North', product: 'Mouse', salesperson: 'Alice', amount: 25, date: '2023-01-20', quarter: 'Q1' },
        { region: 'North', product: 'Laptop', salesperson: 'Bob', amount: 1200, date: '2023-02-10', quarter: 'Q1' },
        { region: 'South', product: 'Laptop', salesperson: 'Charlie', amount: 1200, date: '2023-01-25', quarter: 'Q1' },
        { region: 'South', product: 'Keyboard', salesperson: 'Charlie', amount: 75, date: '2023-02-05', quarter: 'Q1' },
        { region: 'North', product: 'Monitor', salesperson: 'Alice', amount: 300, date: '2023-04-10', quarter: 'Q2' },
        { region: 'South', product: 'Monitor', salesperson: 'Diana', amount: 300, date: '2023-04-15', quarter: 'Q2' },
        { region: 'East', product: 'Laptop', salesperson: 'Eve', amount: 1200, date: '2023-05-01', quarter: 'Q2' }
      ]
    };
  });

  describe('Registry integration', () => {
    it('should register and retrieve Group operator from registry', () => {
      const operator = registry.get('group');
      expect(operator).toBeDefined();
      expect(operator.name).toBe('group');
      expect(operator.description).toContain('Groups a dataset');
    });

    it('should validate Group operator is in registry list', () => {
      const operatorNames = registry.list();
      expect(operatorNames).toContain('group');
    });

    it('should validate input using registry', () => {
      const isValid = registry.validateInput('group', testDataset);
      expect(isValid).toBe(true);
    });
  });

  describe('Real-world grouping scenarios', () => {
    it('should perform sales analysis by region', () => {
      const operator = registry.get('group');
      const params: GroupParams = {
        by: 'region',
        aggregations: [
          { column: 'amount', function: 'sum', alias: 'total_sales' },
          { column: 'amount', function: 'count', alias: 'transaction_count' },
          { column: 'amount', function: 'avg', alias: 'avg_transaction' }
        ]
      };

      const result = operator.execute(testDataset, params);

      expect(result.columns).toEqual(['region', 'total_sales', 'transaction_count', 'avg_transaction']);
      expect(result.rows).toHaveLength(3); // North, South, East

      // Verify North region calculations
      const north = result.rows.find(r => r.region === 'North');
      expect(north?.total_sales).toBe(2725); // 1200 + 25 + 1200 + 300
      expect(north?.transaction_count).toBe(4);
      expect(north?.avg_transaction).toBeCloseTo(681.25);

      // Verify South region calculations
      const south = result.rows.find(r => r.region === 'South');
      expect(south?.total_sales).toBe(1575); // 1200 + 75 + 300
      expect(south?.transaction_count).toBe(3);
      expect(south?.avg_transaction).toBe(525);

      // Verify East region calculations
      const east = result.rows.find(r => r.region === 'East');
      expect(east?.total_sales).toBe(1200);
      expect(east?.transaction_count).toBe(1);
      expect(east?.avg_transaction).toBe(1200);
    });

    it('should perform product performance analysis', () => {
      const operator = registry.get('group');
      const params: GroupParams = {
        by: 'product',
        aggregations: [
          { column: 'amount', function: 'sum', alias: 'total_revenue' },
          { column: 'salesperson', function: 'count', alias: 'sales_count' },
          { column: 'amount', function: 'max', alias: 'highest_sale' },
          { column: 'amount', function: 'min', alias: 'lowest_sale' }
        ]
      };

      const result = operator.execute(testDataset, params);

      expect(result.columns).toEqual(['product', 'total_revenue', 'sales_count', 'highest_sale', 'lowest_sale']);

      // Verify Laptop performance (most popular product)
      const laptop = result.rows.find(r => r.product === 'Laptop');
      expect(laptop?.total_revenue).toBe(4800); // 4 laptops × 1200 each
      expect(laptop?.sales_count).toBe(4);
      expect(laptop?.highest_sale).toBe(1200);
      expect(laptop?.lowest_sale).toBe(1200);

      // Verify Monitor performance
      const monitor = result.rows.find(r => r.product === 'Monitor');
      expect(monitor?.total_revenue).toBe(600); // 2 monitors × 300 each
      expect(monitor?.sales_count).toBe(2);
      expect(monitor?.highest_sale).toBe(300);
      expect(monitor?.lowest_sale).toBe(300);
    });

    it('should perform multi-dimensional analysis (region + quarter)', () => {
      const operator = registry.get('group');
      const params: GroupParams = {
        by: ['region', 'quarter'],
        aggregations: [
          { column: 'amount', function: 'sum', alias: 'quarterly_sales' },
          { column: 'salesperson', function: 'count', alias: 'transactions' }
        ]
      };

      const result = operator.execute(testDataset, params);

      expect(result.columns).toEqual(['region', 'quarter', 'quarterly_sales', 'transactions']);
      expect(result.rows).toHaveLength(5); // North-Q1, North-Q2, South-Q1, South-Q2, East-Q2

      // Verify North Q1 performance
      const northQ1 = result.rows.find(r => r.region === 'North' && r.quarter === 'Q1');
      expect(northQ1?.quarterly_sales).toBe(2425); // 1200 + 25 + 1200
      expect(northQ1?.transactions).toBe(3);

      // Verify South Q1 performance
      const southQ1 = result.rows.find(r => r.region === 'South' && r.quarter === 'Q1');
      expect(southQ1?.quarterly_sales).toBe(1275); // 1200 + 75
      expect(southQ1?.transactions).toBe(2);

      // Verify Q2 regions
      const northQ2 = result.rows.find(r => r.region === 'North' && r.quarter === 'Q2');
      const southQ2 = result.rows.find(r => r.region === 'South' && r.quarter === 'Q2');
      const eastQ2 = result.rows.find(r => r.region === 'East' && r.quarter === 'Q2');

      expect(northQ2?.quarterly_sales).toBe(300);
      expect(southQ2?.quarterly_sales).toBe(300);
      expect(eastQ2?.quarterly_sales).toBe(1200);
    });

    it('should perform salesperson performance ranking', () => {
      const operator = registry.get('group');
      const params: GroupParams = {
        by: 'salesperson',
        aggregations: [
          { column: 'amount', function: 'sum', alias: 'total_sales' },
          { column: 'amount', function: 'count', alias: 'deals_closed' },
          { column: 'amount', function: 'avg', alias: 'avg_deal_size' },
          { column: 'product', function: 'first', alias: 'first_product_sold' }
        ]
      };

      const result = operator.execute(testDataset, params);

      expect(result.columns).toEqual(['salesperson', 'total_sales', 'deals_closed', 'avg_deal_size', 'first_product_sold']);

      // Verify Alice's performance (most active)
      const alice = result.rows.find(r => r.salesperson === 'Alice');
      expect(alice?.total_sales).toBe(1525); // 1200 + 25 + 300
      expect(alice?.deals_closed).toBe(3);
      expect(alice?.avg_deal_size).toBeCloseTo(508.33);
      expect(alice?.first_product_sold).toBe('Laptop');

      // Verify Charlie's performance
      const charlie = result.rows.find(r => r.salesperson === 'Charlie');
      expect(charlie?.total_sales).toBe(1275); // 1200 + 75
      expect(charlie?.deals_closed).toBe(2);
      expect(charlie?.avg_deal_size).toBe(637.5);
      expect(charlie?.first_product_sold).toBe('Laptop');
    });
  });

  describe('Performance and edge cases', () => {
    it('should handle large datasets efficiently', () => {
      // Create a larger dataset
      const largeDataset: Dataset = {
        columns: ['category', 'value', 'id'],
        rows: []
      };

      // Generate 10,000 rows
      for (let i = 0; i < 10000; i++) {
        largeDataset.rows.push({
          category: `Category${i % 100}`, // 100 different categories
          value: Math.floor(Math.random() * 1000),
          id: i
        });
      }

      const operator = registry.get('group');
      const params: GroupParams = {
        by: 'category',
        aggregations: [
          { column: 'value', function: 'sum' },
          { column: 'value', function: 'count' },
          { column: 'value', function: 'avg' }
        ]
      };

      const startTime = performance.now();
      const result = operator.execute(largeDataset, params);
      const endTime = performance.now();

      expect(result.rows).toHaveLength(100); // 100 categories
      expect(endTime - startTime).toBeLessThan(1000); // Should complete within 1 second

      // Verify each category has 100 items
      result.rows.forEach(row => {
        expect(row.count_value).toBe(100);
      });
    });

    it('should handle datasets with duplicate group keys correctly', () => {
      const duplicateDataset: Dataset = {
        columns: ['key', 'value'],
        rows: [
          { key: 'A', value: 10 },
          { key: 'A', value: 20 },
          { key: 'A', value: 30 },
          { key: 'B', value: 40 },
          { key: 'B', value: 50 }
        ]
      };

      const operator = registry.get('group');
      const params: GroupParams = {
        by: 'key',
        aggregations: [
          { column: 'value', function: 'sum' },
          { column: 'value', function: 'count' }
        ]
      };

      const result = operator.execute(duplicateDataset, params);

      expect(result.rows).toHaveLength(2);
      
      const groupA = result.rows.find(r => r.key === 'A');
      const groupB = result.rows.find(r => r.key === 'B');

      expect(groupA?.sum_value).toBe(60);
      expect(groupA?.count_value).toBe(3);
      expect(groupB?.sum_value).toBe(90);
      expect(groupB?.count_value).toBe(2);
    });

    it('should maintain data immutability during grouping', () => {
      const originalDataset = JSON.parse(JSON.stringify(testDataset));
      
      const operator = registry.get('group');
      const params: GroupParams = {
        by: 'region',
        aggregations: [
          { column: 'amount', function: 'sum' }
        ]
      };

      const result = operator.execute(testDataset, params);

      // Original dataset should remain unchanged
      expect(testDataset).toEqual(originalDataset);
      
      // Result should be completely different structure
      expect(result.columns).not.toEqual(testDataset.columns);
      expect(result.rows.length).not.toBe(testDataset.rows.length);
    });
  });

  describe('Error handling in integration context', () => {
    it('should handle validation errors gracefully through registry', () => {
      const operator = registry.get('group');
      
      // Test with invalid parameters
      expect(() => {
        operator.execute(testDataset, {
          by: 'nonexistent_column',
          aggregations: [
            { column: 'amount', function: 'sum' }
          ]
        });
      }).toThrow();

      // Test with invalid aggregation function
      expect(() => {
        operator.execute(testDataset, {
          by: 'region',
          aggregations: [
            { column: 'amount', function: 'invalid_function' }
          ]
        });
      }).toThrow();
    });

    it('should provide meaningful error messages', () => {
      const operator = registry.get('group');
      
      try {
        operator.execute(testDataset, {
          by: 'region',
          aggregations: [
            { column: 'nonexistent', function: 'sum' }
          ]
        });
        expect.fail('Should have thrown an error');
      } catch (error: any) {
        expect(error.message).toContain('nonexistent');
        expect(error.message).toContain('does not exist');
      }
    });
  });
});