/**
 * End-to-end tests for complex workflows
 * Tests complete data processing pipelines with multiple operators
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ExecutionEngine } from '../../src/workflow/execution-engine';
import { OperatorRegistry } from '../../src/registry/operator-registry';
import { DataValidator } from '../../src/validation/validator';
import { WorkflowParser } from '../../src/workflow/workflow-parser';
import { registerBuiltInOperators } from '../../src/operators/built-in';
import { Workflow, Dataset } from '../../src/types/core';

describe('Complex Workflow End-to-End Tests', () => {
  let registry: OperatorRegistry;
  let engine: ExecutionEngine;
  let validator: DataValidator;
  let parser: WorkflowParser;

  beforeEach(() => {
    validator = new DataValidator();
    parser = new WorkflowParser(validator);
    registry = new OperatorRegistry(validator);
    engine = new ExecutionEngine(registry, parser, validator);

    // Register all built-in operators
    registerBuiltInOperators(registry);

    // Register input operator for testing
    registry.register('input', {
      name: 'input',
      description: 'Input operator for testing',
      inputSchema: {},
      outputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'object' } }
        }
      },
      execute: (input: any, params: any) => {
        return params.data || input;
      }
    });
  });

  describe('Data Processing Pipeline', () => {
    const salesData: Dataset = {
      columns: ['id', 'product', 'category', 'price', 'quantity', 'date', 'region'],
      rows: [
        { id: 1, product: 'Laptop', category: 'Electronics', price: 1200, quantity: 2, date: '2024-01-15', region: 'North' },
        { id: 2, product: 'Mouse', category: 'Electronics', price: 25, quantity: 10, date: '2024-01-16', region: 'South' },
        { id: 3, product: 'Keyboard', category: 'Electronics', price: 75, quantity: 5, date: '2024-01-17', region: 'North' },
        { id: 4, product: 'Chair', category: 'Furniture', price: 300, quantity: 1, date: '2024-01-18', region: 'East' },
        { id: 5, product: 'Desk', category: 'Furniture', price: 500, quantity: 2, date: '2024-01-19', region: 'West' },
        { id: 6, product: 'Monitor', category: 'Electronics', price: 400, quantity: 3, date: '2024-01-20', region: 'South' },
        { id: 7, product: 'Tablet', category: 'Electronics', price: 600, quantity: 1, date: '2024-01-21', region: 'North' },
        { id: 8, product: 'Bookshelf', category: 'Furniture', price: 200, quantity: 1, date: '2024-01-22', region: 'East' }
      ]
    };

    it('should execute complex analytics workflow', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: salesData },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter-electronics',
            type: 'filter',
            operator: 'filter',
            params: { column: 'category', operator: 'eq', value: 'Electronics' },
            inputs: ['data'],
            outputs: ['electronics']
          },
          {
            id: 'filter-high-value',
            type: 'filter',
            operator: 'filter',
            params: { column: 'price', operator: 'gt', value: 100 },
            inputs: ['electronics'],
            outputs: ['high-value-electronics']
          },
          {
            id: 'add-total-column',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                const result = {
                  columns: [...input.columns, 'total'],
                  rows: input.rows.map(row => ({
                    ...row,
                    total: row.price * row.quantity
                  }))
                };
                return result;
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['high-value-electronics'],
            outputs: ['with-totals']
          },
          {
            id: 'sort-by-total',
            type: 'sort',
            operator: 'sort',
            params: { by: 'total', direction: 'desc' },
            inputs: ['with-totals'],
            outputs: ['sorted']
          },
          {
            id: 'group-by-region',
            type: 'group',
            operator: 'group',
            params: {
              by: 'region',
              aggregations: [
                { column: 'total', function: 'sum', alias: 'total_sales' },
                { column: 'quantity', function: 'sum', alias: 'total_quantity' },
                { column: 'id', function: 'count', alias: 'order_count' }
              ]
            },
            inputs: ['sorted'],
            outputs: ['regional-summary']
          }
        ],
        edges: [
          { from: 'input', to: 'filter-electronics', fromPort: 'data', toPort: 'data' },
          { from: 'filter-electronics', to: 'filter-high-value', fromPort: 'electronics', toPort: 'electronics' },
          { from: 'filter-high-value', to: 'add-total-column', fromPort: 'high-value-electronics', toPort: 'high-value-electronics' },
          { from: 'add-total-column', to: 'sort-by-total', fromPort: 'with-totals', toPort: 'with-totals' },
          { from: 'sort-by-total', to: 'group-by-region', fromPort: 'sorted', toPort: 'sorted' }
        ]
      };

      const result = await engine.execute(workflow, {});

      expect(result).toBeDefined();
      expect(result.columns).toContain('region');
      expect(result.columns).toContain('total_sales');
      expect(result.columns).toContain('total_quantity');
      expect(result.columns).toContain('order_count');
      
      // Should have grouped by region
      expect(result.rows.length).toBeGreaterThan(0);
      expect(result.rows.length).toBeLessThanOrEqual(4); // Max 4 regions
      
      // Verify aggregations
      const northRegion = result.rows.find((row: any) => row.region === 'North');
      expect(northRegion).toBeDefined();
      expect(northRegion.total_sales).toBeGreaterThan(0);
      expect(northRegion.order_count).toBeGreaterThan(0);
    });

    it('should handle parallel processing branches', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: salesData },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'electronics-branch',
            type: 'filter',
            operator: 'filter',
            params: { column: 'category', operator: 'eq', value: 'Electronics' },
            inputs: ['data'],
            outputs: ['electronics']
          },
          {
            id: 'furniture-branch',
            type: 'filter',
            operator: 'filter',
            params: { column: 'category', operator: 'eq', value: 'Furniture' },
            inputs: ['data'],
            outputs: ['furniture']
          },
          {
            id: 'electronics-stats',
            type: 'group',
            operator: 'group',
            params: {
              by: 'region',
              aggregations: [
                { column: 'price', function: 'avg', alias: 'avg_price' },
                { column: 'quantity', function: 'sum', alias: 'total_qty' }
              ]
            },
            inputs: ['electronics'],
            outputs: ['electronics-summary']
          },
          {
            id: 'furniture-stats',
            type: 'group',
            operator: 'group',
            params: {
              by: 'region',
              aggregations: [
                { column: 'price', function: 'max', alias: 'max_price' },
                { column: 'id', function: 'count', alias: 'item_count' }
              ]
            },
            inputs: ['furniture'],
            outputs: ['furniture-summary']
          },
          {
            id: 'merge-results',
            type: 'merge',
            operator: 'merge',
            params: { leftKey: 'region', rightKey: 'region', type: 'outer' },
            inputs: ['electronics-summary', 'furniture-summary'],
            outputs: ['combined-summary']
          }
        ],
        edges: [
          { from: 'input', to: 'electronics-branch', fromPort: 'data', toPort: 'data' },
          { from: 'input', to: 'furniture-branch', fromPort: 'data', toPort: 'data' },
          { from: 'electronics-branch', to: 'electronics-stats', fromPort: 'electronics', toPort: 'electronics' },
          { from: 'furniture-branch', to: 'furniture-stats', fromPort: 'furniture', toPort: 'furniture' },
          { from: 'electronics-stats', to: 'merge-results', fromPort: 'electronics-summary', toPort: 'electronics-summary' },
          { from: 'furniture-stats', to: 'merge-results', fromPort: 'furniture-summary', toPort: 'furniture-summary' }
        ]
      };

      const result = await engine.execute(workflow, {});

      expect(result).toBeDefined();
      expect(result.columns).toContain('region');
      expect(result.columns).toContain('avg_price');
      expect(result.columns).toContain('max_price');
      
      // Should have merged data from both branches
      const regionWithBothData = result.rows.find((row: any) => 
        row.avg_price !== null && row.max_price !== null
      );
      expect(regionWithBothData).toBeDefined();
    });

    it('should handle data transformation pipeline', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: salesData },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'rename-columns',
            type: 'renameColumns',
            operator: 'renameColumns',
            params: {
              mapping: {
                'product': 'product_name',
                'category': 'product_category',
                'price': 'unit_price'
              }
            },
            inputs: ['data'],
            outputs: ['renamed']
          },
          {
            id: 'slice-recent',
            type: 'slice',
            operator: 'slice',
            params: { start: 0, end: 5 },
            inputs: ['renamed'],
            outputs: ['recent-orders']
          },
          {
            id: 'calculate-metrics',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                const result = {
                  columns: [...input.columns, 'revenue', 'profit_margin'],
                  rows: input.rows.map(row => ({
                    ...row,
                    revenue: row.unit_price * row.quantity,
                    profit_margin: row.unit_price > 100 ? 0.3 : 0.2
                  }))
                };
                return result;
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['recent-orders'],
            outputs: ['with-metrics']
          },
          {
            id: 'sort-by-revenue',
            type: 'sort',
            operator: 'sort',
            params: { by: 'revenue', direction: 'desc' },
            inputs: ['with-metrics'],
            outputs: ['final-result']
          }
        ],
        edges: [
          { from: 'input', to: 'rename-columns', fromPort: 'data', toPort: 'data' },
          { from: 'rename-columns', to: 'slice-recent', fromPort: 'renamed', toPort: 'renamed' },
          { from: 'slice-recent', to: 'calculate-metrics', fromPort: 'recent-orders', toPort: 'recent-orders' },
          { from: 'calculate-metrics', to: 'sort-by-revenue', fromPort: 'with-metrics', toPort: 'with-metrics' }
        ]
      };

      const result = await engine.execute(workflow, {});

      expect(result).toBeDefined();
      expect(result.columns).toContain('product_name');
      expect(result.columns).toContain('product_category');
      expect(result.columns).toContain('unit_price');
      expect(result.columns).toContain('revenue');
      expect(result.columns).toContain('profit_margin');
      
      // Should be limited to 5 rows (sliced)
      expect(result.rows).toHaveLength(5);
      
      // Should be sorted by revenue descending
      for (let i = 0; i < result.rows.length - 1; i++) {
        expect(result.rows[i].revenue).toBeGreaterThanOrEqual(result.rows[i + 1].revenue);
      }
    });
  });

  describe('Multi-Dataset Workflows', () => {
    const customersData: Dataset = {
      columns: ['customer_id', 'name', 'email', 'region', 'tier'],
      rows: [
        { customer_id: 101, name: 'Alice Johnson', email: 'alice@example.com', region: 'North', tier: 'Gold' },
        { customer_id: 102, name: 'Bob Smith', email: 'bob@example.com', region: 'South', tier: 'Silver' },
        { customer_id: 103, name: 'Charlie Brown', email: 'charlie@example.com', region: 'East', tier: 'Bronze' },
        { customer_id: 104, name: 'Diana Prince', email: 'diana@example.com', region: 'West', tier: 'Gold' }
      ]
    };

    const ordersData: Dataset = {
      columns: ['order_id', 'customer_id', 'product', 'amount', 'order_date'],
      rows: [
        { order_id: 1001, customer_id: 101, product: 'Laptop', amount: 1200, order_date: '2024-01-15' },
        { order_id: 1002, customer_id: 102, product: 'Mouse', amount: 25, order_date: '2024-01-16' },
        { order_id: 1003, customer_id: 101, product: 'Monitor', amount: 400, order_date: '2024-01-17' },
        { order_id: 1004, customer_id: 103, product: 'Keyboard', amount: 75, order_date: '2024-01-18' },
        { order_id: 1005, customer_id: 104, product: 'Tablet', amount: 600, order_date: '2024-01-19' }
      ]
    };

    it('should join and analyze customer order data', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'customers-input',
            type: 'input',
            operator: 'input',
            params: { data: customersData },
            inputs: [],
            outputs: ['customers']
          },
          {
            id: 'orders-input',
            type: 'input',
            operator: 'input',
            params: { data: ordersData },
            inputs: [],
            outputs: ['orders']
          },
          {
            id: 'join-customer-orders',
            type: 'merge',
            operator: 'merge',
            params: { leftKey: 'customer_id', rightKey: 'customer_id', type: 'inner' },
            inputs: ['customers', 'orders'],
            outputs: ['customer-orders']
          },
          {
            id: 'filter-gold-customers',
            type: 'filter',
            operator: 'filter',
            params: { column: 'tier', operator: 'eq', value: 'Gold' },
            inputs: ['customer-orders'],
            outputs: ['gold-customer-orders']
          },
          {
            id: 'calculate-customer-value',
            type: 'group',
            operator: 'group',
            params: {
              by: ['customer_id', 'name', 'tier'],
              aggregations: [
                { column: 'amount', function: 'sum', alias: 'total_spent' },
                { column: 'order_id', function: 'count', alias: 'order_count' },
                { column: 'amount', function: 'avg', alias: 'avg_order_value' }
              ]
            },
            inputs: ['gold-customer-orders'],
            outputs: ['customer-value']
          },
          {
            id: 'sort-by-value',
            type: 'sort',
            operator: 'sort',
            params: { by: 'total_spent', direction: 'desc' },
            inputs: ['customer-value'],
            outputs: ['top-customers']
          }
        ],
        edges: [
          { from: 'customers-input', to: 'join-customer-orders', fromPort: 'customers', toPort: 'customers' },
          { from: 'orders-input', to: 'join-customer-orders', fromPort: 'orders', toPort: 'orders' },
          { from: 'join-customer-orders', to: 'filter-gold-customers', fromPort: 'customer-orders', toPort: 'customer-orders' },
          { from: 'filter-gold-customers', to: 'calculate-customer-value', fromPort: 'gold-customer-orders', toPort: 'gold-customer-orders' },
          { from: 'calculate-customer-value', to: 'sort-by-value', fromPort: 'customer-value', toPort: 'customer-value' }
        ]
      };

      const result = await engine.execute(workflow, {});

      expect(result).toBeDefined();
      expect(result.columns).toContain('customer_id');
      expect(result.columns).toContain('name');
      expect(result.columns).toContain('total_spent');
      expect(result.columns).toContain('order_count');
      expect(result.columns).toContain('avg_order_value');
      
      // Should only have Gold tier customers
      result.rows.forEach((row: any) => {
        expect(row.tier).toBe('Gold');
      });
      
      // Should be sorted by total_spent descending
      for (let i = 0; i < result.rows.length - 1; i++) {
        expect(result.rows[i].total_spent).toBeGreaterThanOrEqual(result.rows[i + 1].total_spent);
      }
    });
  });

  describe('Performance with Large Datasets', () => {
    it('should handle large dataset efficiently', async () => {
      // Generate large dataset
      const largeDataset: Dataset = {
        columns: ['id', 'value', 'category', 'timestamp'],
        rows: Array.from({ length: 10000 }, (_, i) => ({
          id: i,
          value: Math.random() * 1000,
          category: ['A', 'B', 'C', 'D'][i % 4],
          timestamp: new Date(2024, 0, 1 + (i % 365)).toISOString()
        }))
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: largeDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter-category',
            type: 'filter',
            operator: 'filter',
            params: { column: 'category', operator: 'eq', value: 'A' },
            inputs: ['data'],
            outputs: ['filtered']
          },
          {
            id: 'sort-by-value',
            type: 'sort',
            operator: 'sort',
            params: { by: 'value', direction: 'desc' },
            inputs: ['filtered'],
            outputs: ['sorted']
          },
          {
            id: 'slice-top-100',
            type: 'slice',
            operator: 'slice',
            params: { start: 0, end: 100 },
            inputs: ['sorted'],
            outputs: ['top-100']
          }
        ],
        edges: [
          { from: 'input', to: 'filter-category', fromPort: 'data', toPort: 'data' },
          { from: 'filter-category', to: 'sort-by-value', fromPort: 'filtered', toPort: 'filtered' },
          { from: 'sort-by-value', to: 'slice-top-100', fromPort: 'sorted', toPort: 'sorted' }
        ]
      };

      const startTime = performance.now();
      const result = await engine.execute(workflow, {});
      const endTime = performance.now();

      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(100);
      
      // Should complete within reasonable time (less than 5 seconds)
      expect(endTime - startTime).toBeLessThan(5000);
      
      // All results should be category 'A'
      result.rows.forEach((row: any) => {
        expect(row.category).toBe('A');
      });
      
      // Should be sorted by value descending
      for (let i = 0; i < result.rows.length - 1; i++) {
        expect(result.rows[i].value).toBeGreaterThanOrEqual(result.rows[i + 1].value);
      }
    });
  });
});