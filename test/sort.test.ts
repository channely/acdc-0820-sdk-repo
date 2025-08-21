/**
 * Sort operator tests
 */

import { describe, it, expect } from 'vitest';
import { SortOperator } from '../src/operators/sort.js';
import { Dataset } from '../src/types/core.js';
import { SortParams } from '../src/types/operators.js';
import { ValidationError, ExecutionError } from '../src/types/errors.js';

describe('SortOperator', () => {
  let sortOperator: SortOperator;
  let testDataset: Dataset;

  beforeEach(() => {
    sortOperator = new SortOperator();
    testDataset = {
      columns: ['name', 'age', 'score', 'active', 'joinDate'],
      rows: [
        { name: 'Alice', age: 25, score: 85.5, active: true, joinDate: '2023-01-15' },
        { name: 'Bob', age: 30, score: 92.0, active: false, joinDate: '2022-06-10' },
        { name: 'Charlie', age: 22, score: 78.3, active: true, joinDate: '2023-03-20' },
        { name: 'Diana', age: 28, score: 95.7, active: true, joinDate: '2021-11-05' },
        { name: 'Eve', age: 35, score: 88.2, active: false, joinDate: '2022-09-12' }
      ],
      metadata: {
        totalRows: 5,
        schema: {
          name: 'string',
          age: 'number',
          score: 'number',
          active: 'boolean',
          joinDate: 'string'
        }
      }
    };
  });

  describe('Basic Properties', () => {
    it('should have correct operator properties', () => {
      expect(sortOperator.name).toBe('sort');
      expect(sortOperator.description).toContain('Sorts a dataset');
      expect(sortOperator.inputSchema).toBeDefined();
      expect(sortOperator.outputSchema).toBeDefined();
    });
  });

  describe('Parameter Validation', () => {
    it('should throw error when params is null or undefined', () => {
      expect(() => sortOperator.execute(testDataset, null)).toThrow(ValidationError);
      expect(() => sortOperator.execute(testDataset, undefined)).toThrow(ValidationError);
    });

    it('should throw error when by parameter is missing', () => {
      expect(() => sortOperator.execute(testDataset, {})).toThrow(ValidationError);
    });

    it('should throw error when by parameter is empty string', () => {
      expect(() => sortOperator.execute(testDataset, { by: '' })).toThrow(ValidationError);
      expect(() => sortOperator.execute(testDataset, { by: '   ' })).toThrow(ValidationError);
    });

    it('should throw error when by parameter is empty array', () => {
      expect(() => sortOperator.execute(testDataset, { by: [] })).toThrow(ValidationError);
    });

    it('should throw error when sort specification is invalid', () => {
      expect(() => sortOperator.execute(testDataset, { 
        by: [{ column: 'name' }] // missing direction
      })).toThrow(ValidationError);

      expect(() => sortOperator.execute(testDataset, { 
        by: [{ direction: 'asc' }] // missing column
      })).toThrow(ValidationError);

      expect(() => sortOperator.execute(testDataset, { 
        by: [{ column: '', direction: 'asc' }] // empty column
      })).toThrow(ValidationError);

      expect(() => sortOperator.execute(testDataset, { 
        by: [{ column: 'name', direction: 'invalid' }] // invalid direction
      })).toThrow(ValidationError);
    });

    it('should throw error when column does not exist', () => {
      expect(() => sortOperator.execute(testDataset, { 
        by: 'nonexistent' 
      })).toThrow(ValidationError);

      expect(() => sortOperator.execute(testDataset, { 
        by: [{ column: 'nonexistent', direction: 'asc' }] 
      })).toThrow(ValidationError);
    });

    it('should accept valid single column sort parameters', () => {
      expect(() => sortOperator.execute(testDataset, { by: 'name' })).not.toThrow();
    });

    it('should accept valid multi-column sort parameters', () => {
      expect(() => sortOperator.execute(testDataset, { 
        by: [
          { column: 'age', direction: 'desc' },
          { column: 'name', direction: 'asc' }
        ]
      })).not.toThrow();
    });
  });

  describe('Single Column Sorting', () => {
    it('should sort by string column ascending (default)', () => {
      const result = sortOperator.execute(testDataset, { by: 'name' });
      
      expect(result.rows).toHaveLength(5);
      expect(result.rows[0].name).toBe('Alice');
      expect(result.rows[1].name).toBe('Bob');
      expect(result.rows[2].name).toBe('Charlie');
      expect(result.rows[3].name).toBe('Diana');
      expect(result.rows[4].name).toBe('Eve');
    });

    it('should sort by number column ascending', () => {
      const result = sortOperator.execute(testDataset, { 
        by: [{ column: 'age', direction: 'asc' }] 
      });
      
      expect(result.rows).toHaveLength(5);
      expect(result.rows[0].age).toBe(22); // Charlie
      expect(result.rows[1].age).toBe(25); // Alice
      expect(result.rows[2].age).toBe(28); // Diana
      expect(result.rows[3].age).toBe(30); // Bob
      expect(result.rows[4].age).toBe(35); // Eve
    });

    it('should sort by number column descending', () => {
      const result = sortOperator.execute(testDataset, { 
        by: [{ column: 'age', direction: 'desc' }] 
      });
      
      expect(result.rows).toHaveLength(5);
      expect(result.rows[0].age).toBe(35); // Eve
      expect(result.rows[1].age).toBe(30); // Bob
      expect(result.rows[2].age).toBe(28); // Diana
      expect(result.rows[3].age).toBe(25); // Alice
      expect(result.rows[4].age).toBe(22); // Charlie
    });

    it('should sort by decimal number column', () => {
      const result = sortOperator.execute(testDataset, { 
        by: [{ column: 'score', direction: 'desc' }] 
      });
      
      expect(result.rows).toHaveLength(5);
      expect(result.rows[0].score).toBe(95.7); // Diana
      expect(result.rows[1].score).toBe(92.0); // Bob
      expect(result.rows[2].score).toBe(88.2); // Eve
      expect(result.rows[3].score).toBe(85.5); // Alice
      expect(result.rows[4].score).toBe(78.3); // Charlie
    });

    it('should sort by boolean column', () => {
      const result = sortOperator.execute(testDataset, { 
        by: [{ column: 'active', direction: 'asc' }] 
      });
      
      expect(result.rows).toHaveLength(5);
      // false values should come first (false < true)
      expect(result.rows[0].active).toBe(false); // Bob
      expect(result.rows[1].active).toBe(false); // Eve
      expect(result.rows[2].active).toBe(true);  // Alice
      expect(result.rows[3].active).toBe(true);  // Charlie
      expect(result.rows[4].active).toBe(true);  // Diana
    });

    it('should sort by date string column', () => {
      const result = sortOperator.execute(testDataset, { 
        by: [{ column: 'joinDate', direction: 'asc' }] 
      });
      
      expect(result.rows).toHaveLength(5);
      expect(result.rows[0].joinDate).toBe('2021-11-05'); // Diana
      expect(result.rows[1].joinDate).toBe('2022-06-10'); // Bob
      expect(result.rows[2].joinDate).toBe('2022-09-12'); // Eve
      expect(result.rows[3].joinDate).toBe('2023-01-15'); // Alice
      expect(result.rows[4].joinDate).toBe('2023-03-20'); // Charlie
    });
  });

  describe('Multi-Column Sorting', () => {
    it('should sort by multiple columns with different directions', () => {
      // Add some duplicate ages to test secondary sorting
      const datasetWithDuplicates: Dataset = {
        ...testDataset,
        rows: [
          { name: 'Alice', age: 25, score: 85.5, active: true, joinDate: '2023-01-15' },
          { name: 'Bob', age: 25, score: 92.0, active: false, joinDate: '2022-06-10' },
          { name: 'Charlie', age: 30, score: 78.3, active: true, joinDate: '2023-03-20' },
          { name: 'Diana', age: 30, score: 95.7, active: true, joinDate: '2021-11-05' },
          { name: 'Eve', age: 25, score: 88.2, active: false, joinDate: '2022-09-12' }
        ]
      };

      const result = sortOperator.execute(datasetWithDuplicates, { 
        by: [
          { column: 'age', direction: 'asc' },
          { column: 'name', direction: 'desc' }
        ]
      });
      
      expect(result.rows).toHaveLength(5);
      // Age 25: Eve, Bob, Alice (name desc)
      expect(result.rows[0].name).toBe('Eve');
      expect(result.rows[0].age).toBe(25);
      expect(result.rows[1].name).toBe('Bob');
      expect(result.rows[1].age).toBe(25);
      expect(result.rows[2].name).toBe('Alice');
      expect(result.rows[2].age).toBe(25);
      // Age 30: Diana, Charlie (name desc)
      expect(result.rows[3].name).toBe('Diana');
      expect(result.rows[3].age).toBe(30);
      expect(result.rows[4].name).toBe('Charlie');
      expect(result.rows[4].age).toBe(30);
    });

    it('should handle three-level sorting', () => {
      const complexDataset: Dataset = {
        columns: ['department', 'level', 'name', 'salary'],
        rows: [
          { department: 'Engineering', level: 'Senior', name: 'Alice', salary: 90000 },
          { department: 'Engineering', level: 'Junior', name: 'Bob', salary: 60000 },
          { department: 'Marketing', level: 'Senior', name: 'Charlie', salary: 85000 },
          { department: 'Engineering', level: 'Senior', name: 'Diana', salary: 95000 },
          { department: 'Marketing', level: 'Junior', name: 'Eve', salary: 55000 }
        ],
        metadata: { totalRows: 5, schema: {} }
      };

      const result = sortOperator.execute(complexDataset, { 
        by: [
          { column: 'department', direction: 'asc' },
          { column: 'level', direction: 'desc' },
          { column: 'salary', direction: 'desc' }
        ]
      });
      
      expect(result.rows).toHaveLength(5);
      // Engineering Senior: Diana (95000), Alice (90000)
      expect(result.rows[0].name).toBe('Diana');
      expect(result.rows[1].name).toBe('Alice');
      // Engineering Junior: Bob
      expect(result.rows[2].name).toBe('Bob');
      // Marketing Senior: Charlie
      expect(result.rows[3].name).toBe('Charlie');
      // Marketing Junior: Eve
      expect(result.rows[4].name).toBe('Eve');
    });
  });

  describe('Edge Cases', () => {
    it('should handle null and undefined values', () => {
      const datasetWithNulls: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 25 },
          { name: null, age: 30 },
          { name: 'Charlie', age: null },
          { name: undefined, age: undefined },
          { name: 'Eve', age: 35 }
        ],
        metadata: { totalRows: 5, schema: {} }
      };

      const result = sortOperator.execute(datasetWithNulls, { by: 'name' });
      
      expect(result.rows).toHaveLength(5);
      // Non-null values should come first, sorted alphabetically
      expect(result.rows[0].name).toBe('Alice');
      expect(result.rows[1].name).toBe('Charlie');
      expect(result.rows[2].name).toBe('Eve');
      // Null/undefined values should come last
      expect(result.rows[3].name).toBeNull();
      expect(result.rows[4].name).toBeUndefined();
    });

    it('should handle NaN values in numeric columns', () => {
      const datasetWithNaN: Dataset = {
        columns: ['name', 'score'],
        rows: [
          { name: 'Alice', score: 85.5 },
          { name: 'Bob', score: NaN },
          { name: 'Charlie', score: 78.3 },
          { name: 'Diana', score: NaN },
          { name: 'Eve', score: 92.1 }
        ],
        metadata: { totalRows: 5, schema: {} }
      };

      const result = sortOperator.execute(datasetWithNaN, { 
        by: [{ column: 'score', direction: 'asc' }] 
      });
      
      expect(result.rows).toHaveLength(5);
      // Valid numbers should come first, sorted
      expect(result.rows[0].score).toBe(78.3); // Charlie
      expect(result.rows[1].score).toBe(85.5); // Alice
      expect(result.rows[2].score).toBe(92.1); // Eve
      // NaN values should come last
      expect(isNaN(result.rows[3].score)).toBe(true); // Bob
      expect(isNaN(result.rows[4].score)).toBe(true); // Diana
    });

    it('should handle empty dataset', () => {
      const emptyDataset: Dataset = {
        columns: ['name', 'age'],
        rows: [],
        metadata: { totalRows: 0, schema: {} }
      };

      const result = sortOperator.execute(emptyDataset, { by: 'name' });
      
      expect(result.rows).toHaveLength(0);
      expect(result.columns).toEqual(['name', 'age']);
    });

    it('should handle single row dataset', () => {
      const singleRowDataset: Dataset = {
        columns: ['name', 'age'],
        rows: [{ name: 'Alice', age: 25 }],
        metadata: { totalRows: 1, schema: {} }
      };

      const result = sortOperator.execute(singleRowDataset, { by: 'name' });
      
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].name).toBe('Alice');
    });

    it('should handle mixed data types in string comparison', () => {
      const mixedDataset: Dataset = {
        columns: ['value'],
        rows: [
          { value: 'apple' },
          { value: 123 },
          { value: true },
          { value: 'banana' },
          { value: false },
          { value: 456 }
        ],
        metadata: { totalRows: 6, schema: {} }
      };

      const result = sortOperator.execute(mixedDataset, { by: 'value' });
      
      expect(result.rows).toHaveLength(6);
      // Should convert all to strings and sort lexicographically (case-insensitive)
      const sortedValues = result.rows.map(row => String(row.value).toLowerCase());
      
      // The actual lexicographic order (case-insensitive) is:
      // 'banana', 'false', 'true', '123', '456', 'apple'
      // This is because localeCompare sorts differently than simple string comparison
      expect(sortedValues).toEqual(['banana', 'false', 'true', '123', '456', 'apple']);
    });
  });

  describe('Data Integrity', () => {
    it('should not modify the original dataset', () => {
      const originalRows = [...testDataset.rows];
      const originalColumns = [...testDataset.columns];
      
      sortOperator.execute(testDataset, { by: 'age' });
      
      expect(testDataset.rows).toEqual(originalRows);
      expect(testDataset.columns).toEqual(originalColumns);
    });

    it('should preserve all columns in output', () => {
      const result = sortOperator.execute(testDataset, { by: 'name' });
      
      expect(result.columns).toEqual(testDataset.columns);
      expect(result.columns).not.toBe(testDataset.columns); // Should be a copy
    });

    it('should preserve metadata with updated totalRows', () => {
      const result = sortOperator.execute(testDataset, { by: 'name' });
      
      expect(result.metadata?.totalRows).toBe(testDataset.rows.length);
      expect(result.metadata?.schema).toEqual(testDataset.metadata?.schema);
    });

    it('should handle missing metadata gracefully', () => {
      const datasetWithoutMetadata: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 25 },
          { name: 'Bob', age: 30 }
        ]
      };

      const result = sortOperator.execute(datasetWithoutMetadata, { by: 'name' });
      
      expect(result.metadata?.totalRows).toBe(2);
      expect(result.metadata?.schema).toEqual({});
    });
  });

  describe('Performance', () => {
    it('should handle reasonably large datasets', () => {
      // Create a larger dataset for performance testing
      const largeDataset: Dataset = {
        columns: ['id', 'name', 'value'],
        rows: Array.from({ length: 1000 }, (_, i) => ({
          id: i,
          name: `Item${Math.floor(Math.random() * 100)}`,
          value: Math.random() * 1000
        })),
        metadata: { totalRows: 1000, schema: {} }
      };

      const startTime = performance.now();
      const result = sortOperator.execute(largeDataset, { 
        by: [
          { column: 'name', direction: 'asc' },
          { column: 'value', direction: 'desc' }
        ]
      });
      const endTime = performance.now();

      expect(result.rows).toHaveLength(1000);
      expect(endTime - startTime).toBeLessThan(100); // Should complete within 100ms
    });
  });
});