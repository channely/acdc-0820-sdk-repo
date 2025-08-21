/**
 * Unit tests for Group operator
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { GroupOperator } from '../src/operators/group.js';
import { Dataset } from '../src/types/core.js';
import { GroupParams } from '../src/types/operators.js';
import { ValidationError } from '../src/types/errors.js';

describe('GroupOperator', () => {
  let groupOperator: GroupOperator;
  let testDataset: Dataset;

  beforeEach(() => {
    groupOperator = new GroupOperator();
    testDataset = {
      columns: ['name', 'department', 'salary', 'age', 'active'],
      rows: [
        { name: 'Alice', department: 'Engineering', salary: 75000, age: 25, active: true },
        { name: 'Bob', department: 'Engineering', salary: 80000, age: 30, active: true },
        { name: 'Charlie', department: 'Sales', salary: 60000, age: 35, active: false },
        { name: 'Diana', department: 'Sales', salary: 65000, age: 28, active: true },
        { name: 'Eve', department: 'Engineering', salary: 85000, age: 32, active: false },
        { name: 'Frank', department: 'Marketing', salary: 55000, age: 26, active: true }
      ]
    };
  });

  describe('Single column grouping', () => {
    it('should group by single column with count aggregation', () => {
      const params: GroupParams = {
        by: 'department',
        aggregations: [
          { column: 'name', function: 'count' }
        ]
      };

      const result = groupOperator.execute(testDataset, params);

      expect(result.columns).toEqual(['department', 'count_name']);
      expect(result.rows).toHaveLength(3);
      
      // Find each department's count
      const engineering = result.rows.find(r => r.department === 'Engineering');
      const sales = result.rows.find(r => r.department === 'Sales');
      const marketing = result.rows.find(r => r.department === 'Marketing');

      expect(engineering?.count_name).toBe(3);
      expect(sales?.count_name).toBe(2);
      expect(marketing?.count_name).toBe(1);
    });

    it('should group by single column with sum aggregation', () => {
      const params: GroupParams = {
        by: 'department',
        aggregations: [
          { column: 'salary', function: 'sum' }
        ]
      };

      const result = groupOperator.execute(testDataset, params);

      expect(result.columns).toEqual(['department', 'sum_salary']);
      expect(result.rows).toHaveLength(3);

      const engineering = result.rows.find(r => r.department === 'Engineering');
      const sales = result.rows.find(r => r.department === 'Sales');
      const marketing = result.rows.find(r => r.department === 'Marketing');

      expect(engineering?.sum_salary).toBe(240000); // 75000 + 80000 + 85000
      expect(sales?.sum_salary).toBe(125000); // 60000 + 65000
      expect(marketing?.sum_salary).toBe(55000);
    });

    it('should group by single column with average aggregation', () => {
      const params: GroupParams = {
        by: 'department',
        aggregations: [
          { column: 'age', function: 'avg' }
        ]
      };

      const result = groupOperator.execute(testDataset, params);

      expect(result.columns).toEqual(['department', 'avg_age']);
      expect(result.rows).toHaveLength(3);

      const engineering = result.rows.find(r => r.department === 'Engineering');
      const sales = result.rows.find(r => r.department === 'Sales');
      const marketing = result.rows.find(r => r.department === 'Marketing');

      expect(engineering?.avg_age).toBeCloseTo(29); // (25 + 30 + 32) / 3
      expect(sales?.avg_age).toBeCloseTo(31.5); // (35 + 28) / 2
      expect(marketing?.avg_age).toBe(26);
    });

    it('should group by single column with min/max aggregations', () => {
      const params: GroupParams = {
        by: 'department',
        aggregations: [
          { column: 'salary', function: 'min' },
          { column: 'salary', function: 'max' }
        ]
      };

      const result = groupOperator.execute(testDataset, params);

      expect(result.columns).toEqual(['department', 'min_salary', 'max_salary']);
      expect(result.rows).toHaveLength(3);

      const engineering = result.rows.find(r => r.department === 'Engineering');
      const sales = result.rows.find(r => r.department === 'Sales');

      expect(engineering?.min_salary).toBe(75000);
      expect(engineering?.max_salary).toBe(85000);
      expect(sales?.min_salary).toBe(60000);
      expect(sales?.max_salary).toBe(65000);
    });

    it('should group by single column with first/last aggregations', () => {
      const params: GroupParams = {
        by: 'department',
        aggregations: [
          { column: 'name', function: 'first' },
          { column: 'name', function: 'last' }
        ]
      };

      const result = groupOperator.execute(testDataset, params);

      expect(result.columns).toEqual(['department', 'first_name', 'last_name']);
      expect(result.rows).toHaveLength(3);

      const engineering = result.rows.find(r => r.department === 'Engineering');
      expect(engineering?.first_name).toBe('Alice'); // First in the dataset
      expect(engineering?.last_name).toBe('Eve'); // Last in the dataset
    });
  });

  describe('Multiple column grouping', () => {
    it('should group by multiple columns', () => {
      const params: GroupParams = {
        by: ['department', 'active'],
        aggregations: [
          { column: 'name', function: 'count' },
          { column: 'salary', function: 'avg' }
        ]
      };

      const result = groupOperator.execute(testDataset, params);

      expect(result.columns).toEqual(['department', 'active', 'count_name', 'avg_salary']);
      expect(result.rows).toHaveLength(5); // Engineering-true, Engineering-false, Sales-true, Sales-false, Marketing-true

      // Find specific groups
      const engTrue = result.rows.find(r => r.department === 'Engineering' && r.active === true);
      const engFalse = result.rows.find(r => r.department === 'Engineering' && r.active === false);
      const salesTrue = result.rows.find(r => r.department === 'Sales' && r.active === true);
      const salesFalse = result.rows.find(r => r.department === 'Sales' && r.active === false);

      expect(engTrue?.count_name).toBe(2); // Alice, Bob
      expect(engFalse?.count_name).toBe(1); // Eve
      expect(salesTrue?.count_name).toBe(1); // Diana
      expect(salesFalse?.count_name).toBe(1); // Charlie

      expect(engTrue?.avg_salary).toBe(77500); // (75000 + 80000) / 2
      expect(engFalse?.avg_salary).toBe(85000); // Eve only
    });
  });

  describe('Custom aliases', () => {
    it('should use custom aliases for aggregations', () => {
      const params: GroupParams = {
        by: 'department',
        aggregations: [
          { column: 'name', function: 'count', alias: 'employee_count' },
          { column: 'salary', function: 'avg', alias: 'average_salary' }
        ]
      };

      const result = groupOperator.execute(testDataset, params);

      expect(result.columns).toEqual(['department', 'employee_count', 'average_salary']);
      expect(result.rows).toHaveLength(3);

      const engineering = result.rows.find(r => r.department === 'Engineering');
      expect(engineering?.employee_count).toBe(3);
      expect(engineering?.average_salary).toBeCloseTo(80000);
    });
  });

  describe('Edge cases and data types', () => {
    it('should handle null and undefined values in aggregations', () => {
      const datasetWithNulls: Dataset = {
        columns: ['category', 'value'],
        rows: [
          { category: 'A', value: 10 },
          { category: 'A', value: null },
          { category: 'A', value: undefined },
          { category: 'B', value: 20 },
          { category: 'B', value: 30 }
        ]
      };

      const params: GroupParams = {
        by: 'category',
        aggregations: [
          { column: 'value', function: 'count' },
          { column: 'value', function: 'sum' },
          { column: 'value', function: 'avg' }
        ]
      };

      const result = groupOperator.execute(datasetWithNulls, params);

      const categoryA = result.rows.find(r => r.category === 'A');
      const categoryB = result.rows.find(r => r.category === 'B');

      // Count includes all values (including null/undefined)
      expect(categoryA?.count_value).toBe(3);
      expect(categoryB?.count_value).toBe(2);

      // Sum and avg exclude null/undefined
      expect(categoryA?.sum_value).toBe(10);
      expect(categoryA?.avg_value).toBe(10);
      expect(categoryB?.sum_value).toBe(50);
      expect(categoryB?.avg_value).toBe(25);
    });

    it('should handle empty groups gracefully', () => {
      const emptyDataset: Dataset = {
        columns: ['category', 'value'],
        rows: []
      };

      const params: GroupParams = {
        by: 'category',
        aggregations: [
          { column: 'value', function: 'count' }
        ]
      };

      const result = groupOperator.execute(emptyDataset, params);

      expect(result.rows).toHaveLength(0);
      expect(result.columns).toEqual(['category', 'count_value']);
    });

    it('should handle string values in numeric aggregations', () => {
      const mixedDataset: Dataset = {
        columns: ['category', 'value'],
        rows: [
          { category: 'A', value: '10' },
          { category: 'A', value: 20 },
          { category: 'A', value: 'invalid' },
          { category: 'B', value: '30' },
          { category: 'B', value: 40 }
        ]
      };

      const params: GroupParams = {
        by: 'category',
        aggregations: [
          { column: 'value', function: 'sum' },
          { column: 'value', function: 'avg' }
        ]
      };

      const result = groupOperator.execute(mixedDataset, params);

      const categoryA = result.rows.find(r => r.category === 'A');
      const categoryB = result.rows.find(r => r.category === 'B');

      // Should convert valid strings to numbers, ignore invalid ones
      expect(categoryA?.sum_value).toBe(30); // 10 + 20, 'invalid' ignored
      expect(categoryA?.avg_value).toBe(15); // 30 / 2
      expect(categoryB?.sum_value).toBe(70); // 30 + 40
      expect(categoryB?.avg_value).toBe(35); // 70 / 2
    });

    it('should handle date values in min/max aggregations', () => {
      const dateDataset: Dataset = {
        columns: ['category', 'date'],
        rows: [
          { category: 'A', date: new Date('2023-01-01') },
          { category: 'A', date: new Date('2023-06-01') },
          { category: 'B', date: new Date('2023-03-01') },
          { category: 'B', date: new Date('2023-09-01') }
        ]
      };

      const params: GroupParams = {
        by: 'category',
        aggregations: [
          { column: 'date', function: 'min' },
          { column: 'date', function: 'max' }
        ]
      };

      const result = groupOperator.execute(dateDataset, params);

      const categoryA = result.rows.find(r => r.category === 'A');
      const categoryB = result.rows.find(r => r.category === 'B');

      expect(categoryA?.min_date).toEqual(new Date('2023-01-01'));
      expect(categoryA?.max_date).toEqual(new Date('2023-06-01'));
      expect(categoryB?.min_date).toEqual(new Date('2023-03-01'));
      expect(categoryB?.max_date).toEqual(new Date('2023-09-01'));
    });
  });

  describe('Parameter validation', () => {
    it('should throw error for missing parameters', () => {
      expect(() => {
        groupOperator.execute(testDataset, undefined);
      }).toThrow(ValidationError);
    });

    it('should throw error for missing "by" parameter', () => {
      const params = {
        aggregations: [
          { column: 'name', function: 'count' }
        ]
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for empty "by" parameter', () => {
      const params = {
        by: '',
        aggregations: [
          { column: 'name', function: 'count' }
        ]
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for empty "by" array', () => {
      const params = {
        by: [],
        aggregations: [
          { column: 'name', function: 'count' }
        ]
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for invalid "by" array elements', () => {
      const params = {
        by: ['department', 123],
        aggregations: [
          { column: 'name', function: 'count' }
        ]
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for missing aggregations', () => {
      const params = {
        by: 'department'
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for empty aggregations array', () => {
      const params = {
        by: 'department',
        aggregations: []
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for invalid aggregation object', () => {
      const params = {
        by: 'department',
        aggregations: [
          'invalid'
        ]
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for missing aggregation column', () => {
      const params = {
        by: 'department',
        aggregations: [
          { function: 'count' }
        ]
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for invalid aggregation function', () => {
      const params = {
        by: 'department',
        aggregations: [
          { column: 'name', function: 'invalid' }
        ]
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for empty aggregation alias', () => {
      const params = {
        by: 'department',
        aggregations: [
          { column: 'name', function: 'count', alias: '' }
        ]
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for non-existent group by column', () => {
      const params: GroupParams = {
        by: 'nonexistent',
        aggregations: [
          { column: 'name', function: 'count' }
        ]
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for non-existent aggregation column', () => {
      const params: GroupParams = {
        by: 'department',
        aggregations: [
          { column: 'nonexistent', function: 'count' }
        ]
      };

      expect(() => {
        groupOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });
  });

  describe('Metadata and schema handling', () => {
    it('should generate correct result schema', () => {
      const datasetWithSchema: Dataset = {
        columns: ['category', 'value', 'date'],
        rows: [
          { category: 'A', value: 10, date: '2023-01-01' }
        ],
        metadata: {
          totalRows: 1,
          schema: {
            category: 'string',
            value: 'number',
            date: 'string'
          }
        }
      };

      const params: GroupParams = {
        by: 'category',
        aggregations: [
          { column: 'value', function: 'count' },
          { column: 'value', function: 'sum' },
          { column: 'date', function: 'first' }
        ]
      };

      const result = groupOperator.execute(datasetWithSchema, params);

      expect(result.metadata?.schema).toEqual({
        category: 'string', // Preserved from group by column
        count_value: 'number', // Count always returns number
        sum_value: 'number', // Sum always returns number
        first_date: 'string' // First preserves original type
      });
    });

    it('should update totalRows in metadata', () => {
      const params: GroupParams = {
        by: 'department',
        aggregations: [
          { column: 'name', function: 'count' }
        ]
      };

      const result = groupOperator.execute(testDataset, params);

      expect(result.metadata?.totalRows).toBe(3); // 3 unique departments
    });
  });

  describe('Complex grouping scenarios', () => {
    it('should handle multiple aggregations on same column', () => {
      const params: GroupParams = {
        by: 'department',
        aggregations: [
          { column: 'salary', function: 'min', alias: 'min_salary' },
          { column: 'salary', function: 'max', alias: 'max_salary' },
          { column: 'salary', function: 'avg', alias: 'avg_salary' },
          { column: 'salary', function: 'sum', alias: 'total_salary' },
          { column: 'salary', function: 'count', alias: 'salary_count' }
        ]
      };

      const result = groupOperator.execute(testDataset, params);

      expect(result.columns).toEqual([
        'department',
        'min_salary',
        'max_salary',
        'avg_salary',
        'total_salary',
        'salary_count'
      ]);

      const engineering = result.rows.find(r => r.department === 'Engineering');
      expect(engineering?.min_salary).toBe(75000);
      expect(engineering?.max_salary).toBe(85000);
      expect(engineering?.avg_salary).toBeCloseTo(80000);
      expect(engineering?.total_salary).toBe(240000);
      expect(engineering?.salary_count).toBe(3);
    });

    it('should preserve data immutability', () => {
      const originalDataset = JSON.parse(JSON.stringify(testDataset));
      
      const params: GroupParams = {
        by: 'department',
        aggregations: [
          { column: 'name', function: 'count' }
        ]
      };

      const result = groupOperator.execute(testDataset, params);

      // Original dataset should be unchanged
      expect(testDataset).toEqual(originalDataset);
      
      // Result should be different
      expect(result.columns).not.toEqual(testDataset.columns);
      expect(result.rows).not.toEqual(testDataset.rows);
    });
  });
});