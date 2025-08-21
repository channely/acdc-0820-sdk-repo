/**
 * Unit tests for Filter operator
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { FilterOperator } from '../src/operators/filter.js';
import { Dataset } from '../src/types/core.js';
import { FilterParams } from '../src/types/operators.js';
import { ValidationError } from '../src/types/errors.js';

describe('FilterOperator', () => {
  let filterOperator: FilterOperator;
  let testDataset: Dataset;

  beforeEach(() => {
    filterOperator = new FilterOperator();
    testDataset = {
      columns: ['name', 'age', 'city', 'salary', 'active'],
      rows: [
        { name: 'Alice', age: 25, city: 'New York', salary: 50000, active: true },
        { name: 'Bob', age: 30, city: 'San Francisco', salary: 75000, active: true },
        { name: 'Charlie', age: 35, city: 'New York', salary: 60000, active: false },
        { name: 'Diana', age: 28, city: 'Boston', salary: 55000, active: true },
        { name: 'Eve', age: 32, city: 'San Francisco', salary: 80000, active: false }
      ]
    };
  });

  describe('Basic filtering operations', () => {
    it('should filter by equality (eq)', () => {
      const params: FilterParams = {
        column: 'city',
        operator: 'eq',
        value: 'New York'
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows[0].name).toBe('Alice');
      expect(result.rows[1].name).toBe('Charlie');
      expect(result.metadata?.totalRows).toBe(2);
    });

    it('should filter by inequality (ne)', () => {
      const params: FilterParams = {
        column: 'active',
        operator: 'ne',
        value: true
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows[0].name).toBe('Charlie');
      expect(result.rows[1].name).toBe('Eve');
    });

    it('should filter by greater than (gt)', () => {
      const params: FilterParams = {
        column: 'age',
        operator: 'gt',
        value: 30
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows[0].name).toBe('Charlie');
      expect(result.rows[1].name).toBe('Eve');
    });

    it('should filter by less than (lt)', () => {
      const params: FilterParams = {
        column: 'salary',
        operator: 'lt',
        value: 60000
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows[0].name).toBe('Alice');
      expect(result.rows[1].name).toBe('Diana');
    });

    it('should filter by greater than or equal (gte)', () => {
      const params: FilterParams = {
        column: 'age',
        operator: 'gte',
        value: 30
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(3);
      expect(result.rows.map(r => r.name)).toEqual(['Bob', 'Charlie', 'Eve']);
    });

    it('should filter by less than or equal (lte)', () => {
      const params: FilterParams = {
        column: 'age',
        operator: 'lte',
        value: 28
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows.map(r => r.name)).toEqual(['Alice', 'Diana']);
    });
  });

  describe('String operations', () => {
    it('should filter by contains (case-insensitive)', () => {
      const params: FilterParams = {
        column: 'city',
        operator: 'contains',
        value: 'san'
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows.map(r => r.name)).toEqual(['Bob', 'Eve']);
    });

    it('should filter by startsWith (case-insensitive)', () => {
      const params: FilterParams = {
        column: 'name',
        operator: 'startsWith',
        value: 'a'
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].name).toBe('Alice');
    });

    it('should filter by endsWith (case-insensitive)', () => {
      const params: FilterParams = {
        column: 'name',
        operator: 'endsWith',
        value: 'e'
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(3);
      expect(result.rows.map(r => r.name)).toEqual(['Alice', 'Charlie', 'Eve']);
    });
  });

  describe('Complex conditions with AND logic', () => {
    it('should filter with AND conditions', () => {
      const params: FilterParams = {
        column: 'age',
        operator: 'gt',
        value: 25,
        conditions: [
          {
            column: 'salary',
            operator: 'gte',
            value: 60000
          },
          {
            column: 'active',
            operator: 'eq',
            value: true
          }
        ],
        logic: 'and'
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].name).toBe('Bob');
    });

    it('should return empty result when AND conditions are not met', () => {
      const params: FilterParams = {
        column: 'age',
        operator: 'lt',
        value: 30,
        conditions: [
          {
            column: 'salary',
            operator: 'gt',
            value: 70000
          }
        ],
        logic: 'and'
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(0);
    });
  });

  describe('Complex conditions with OR logic', () => {
    it('should filter with OR conditions', () => {
      const params: FilterParams = {
        column: 'city',
        operator: 'eq',
        value: 'Boston',
        conditions: [
          {
            column: 'salary',
            operator: 'gt',
            value: 70000
          }
        ],
        logic: 'or'
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(3);
      expect(result.rows.map(r => r.name)).toEqual(['Bob', 'Diana', 'Eve']);
    });

    it('should handle multiple OR conditions', () => {
      const params: FilterParams = {
        column: 'age',
        operator: 'lt',
        value: 26,
        conditions: [
          {
            column: 'age',
            operator: 'gt',
            value: 33
          },
          {
            column: 'city',
            operator: 'eq',
            value: 'Boston'
          }
        ],
        logic: 'or'
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(3);
      expect(result.rows.map(r => r.name)).toEqual(['Alice', 'Charlie', 'Diana']);
    });
  });

  describe('Edge cases and error handling', () => {
    it('should handle null and undefined values', () => {
      const datasetWithNulls: Dataset = {
        columns: ['name', 'value'],
        rows: [
          { name: 'Alice', value: null },
          { name: 'Bob', value: undefined },
          { name: 'Charlie', value: 10 }
        ]
      };

      const params: FilterParams = {
        column: 'value',
        operator: 'eq',
        value: null
      };

      const result = filterOperator.execute(datasetWithNulls, params);

      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].name).toBe('Alice');
    });

    it('should handle empty dataset', () => {
      const emptyDataset: Dataset = {
        columns: ['name', 'age'],
        rows: []
      };

      const params: FilterParams = {
        column: 'age',
        operator: 'gt',
        value: 25
      };

      const result = filterOperator.execute(emptyDataset, params);

      expect(result.rows).toHaveLength(0);
      expect(result.metadata?.totalRows).toBe(0);
    });

    it('should preserve original dataset structure', () => {
      const params: FilterParams = {
        column: 'age',
        operator: 'gt',
        value: 100
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.columns).toEqual(testDataset.columns);
      expect(result.columns).not.toBe(testDataset.columns); // Should be a copy
      expect(result.rows).toHaveLength(0);
    });
  });

  describe('Parameter validation', () => {
    it('should throw error for missing parameters', () => {
      expect(() => {
        filterOperator.execute(testDataset, undefined);
      }).toThrow(ValidationError);
    });

    it('should throw error for missing column', () => {
      const params = {
        operator: 'eq',
        value: 'test'
      };

      expect(() => {
        filterOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for invalid operator', () => {
      const params = {
        column: 'name',
        operator: 'invalid',
        value: 'test'
      };

      expect(() => {
        filterOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for missing value', () => {
      const params = {
        column: 'name',
        operator: 'eq'
      };

      expect(() => {
        filterOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for non-existent column', () => {
      const params: FilterParams = {
        column: 'nonexistent',
        operator: 'eq',
        value: 'test'
      };

      expect(() => {
        filterOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for conditions without logic', () => {
      const params = {
        column: 'age',
        operator: 'gt',
        value: 25,
        conditions: [
          {
            column: 'salary',
            operator: 'gte',
            value: 60000
          }
        ]
        // Missing logic property
      };

      expect(() => {
        filterOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });

    it('should throw error for invalid conditions array', () => {
      const params = {
        column: 'age',
        operator: 'gt',
        value: 25,
        conditions: 'not an array',
        logic: 'and'
      };

      expect(() => {
        filterOperator.execute(testDataset, params);
      }).toThrow(ValidationError);
    });
  });

  describe('Data type handling', () => {
    it('should handle string comparisons correctly', () => {
      const params: FilterParams = {
        column: 'name',
        operator: 'gt',
        value: 'Bob'
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(3);
      expect(result.rows.map(r => r.name)).toEqual(['Charlie', 'Diana', 'Eve']);
    });

    it('should handle boolean comparisons', () => {
      const params: FilterParams = {
        column: 'active',
        operator: 'eq',
        value: false
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows.map(r => r.name)).toEqual(['Charlie', 'Eve']);
    });

    it('should handle mixed type comparisons gracefully', () => {
      const mixedDataset: Dataset = {
        columns: ['id', 'value'],
        rows: [
          { id: 1, value: '10' },
          { id: 2, value: 20 },
          { id: 3, value: '5' }
        ]
      };

      const params: FilterParams = {
        column: 'value',
        operator: 'gt',
        value: '15'
      };

      const result = filterOperator.execute(mixedDataset, params);

      // Numeric comparison: 20 > 15 is true, 10 > 15 is false, 5 > 15 is false
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].id).toBe(2);
    });
  });

  describe('Metadata preservation', () => {
    it('should update totalRows in metadata', () => {
      const datasetWithMetadata: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 25 },
          { name: 'Bob', age: 30 }
        ],
        metadata: {
          totalRows: 2,
          schema: { name: 'string', age: 'number' }
        }
      };

      const params: FilterParams = {
        column: 'age',
        operator: 'gt',
        value: 25
      };

      const result = filterOperator.execute(datasetWithMetadata, params);

      expect(result.metadata?.totalRows).toBe(1);
      expect(result.metadata?.schema).toEqual({ name: 'string', age: 'number' });
    });

    it('should handle dataset without metadata', () => {
      const params: FilterParams = {
        column: 'age',
        operator: 'gt',
        value: 30
      };

      const result = filterOperator.execute(testDataset, params);

      expect(result.metadata?.totalRows).toBe(2);
    });
  });
});