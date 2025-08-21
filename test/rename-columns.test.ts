/**
 * Unit tests for RenameColumns operator
 */

import { describe, it, expect } from 'vitest';
import { RenameColumnsOperator } from '../src/operators/rename-columns.js';
import { Dataset } from '../src/types/core.js';
import { RenameParams } from '../src/types/operators.js';
import { ValidationError } from '../src/types/errors.js';

describe('RenameColumnsOperator', () => {
  let operator: RenameColumnsOperator;
  let testDataset: Dataset;

  beforeEach(() => {
    operator = new RenameColumnsOperator();
    testDataset = {
      columns: ['id', 'name', 'age', 'city'],
      rows: [
        { id: 1, name: 'Alice', age: 25, city: 'New York' },
        { id: 2, name: 'Bob', age: 30, city: 'London' },
        { id: 3, name: 'Charlie', age: 35, city: 'Tokyo' }
      ],
      metadata: {
        totalRows: 3,
        schema: {
          id: 'number',
          name: 'string',
          age: 'number',
          city: 'string'
        }
      }
    };
  });

  describe('Basic functionality', () => {
    it('should rename a single column', () => {
      const params: RenameParams = {
        mapping: { name: 'fullName' }
      };

      const result = operator.execute(testDataset, params);

      expect(result.columns).toEqual(['id', 'fullName', 'age', 'city']);
      expect(result.rows).toEqual([
        { id: 1, fullName: 'Alice', age: 25, city: 'New York' },
        { id: 2, fullName: 'Bob', age: 30, city: 'London' },
        { id: 3, fullName: 'Charlie', age: 35, city: 'Tokyo' }
      ]);
      expect(result.metadata?.schema).toEqual({
        id: 'number',
        fullName: 'string',
        age: 'number',
        city: 'string'
      });
    });

    it('should rename multiple columns', () => {
      const params: RenameParams = {
        mapping: { 
          name: 'fullName',
          age: 'years',
          city: 'location'
        }
      };

      const result = operator.execute(testDataset, params);

      expect(result.columns).toEqual(['id', 'fullName', 'years', 'location']);
      expect(result.rows).toEqual([
        { id: 1, fullName: 'Alice', years: 25, location: 'New York' },
        { id: 2, fullName: 'Bob', years: 30, location: 'London' },
        { id: 3, fullName: 'Charlie', years: 35, location: 'Tokyo' }
      ]);
      expect(result.metadata?.schema).toEqual({
        id: 'number',
        fullName: 'string',
        years: 'number',
        location: 'string'
      });
    });

    it('should preserve column order', () => {
      const params: RenameParams = {
        mapping: { 
          id: 'identifier',
          city: 'location'
        }
      };

      const result = operator.execute(testDataset, params);

      expect(result.columns).toEqual(['identifier', 'name', 'age', 'location']);
    });

    it('should handle dataset without metadata', () => {
      const datasetWithoutMetadata: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      };

      const params: RenameParams = {
        mapping: { name: 'fullName' }
      };

      const result = operator.execute(datasetWithoutMetadata, params);

      expect(result.columns).toEqual(['id', 'fullName']);
      expect(result.rows).toEqual([
        { id: 1, fullName: 'Alice' },
        { id: 2, fullName: 'Bob' }
      ]);
      expect(result.metadata).toBeUndefined();
    });

    it('should handle dataset with metadata but no schema', () => {
      const datasetWithPartialMetadata: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ],
        metadata: {
          totalRows: 2
        }
      };

      const params: RenameParams = {
        mapping: { name: 'fullName' }
      };

      const result = operator.execute(datasetWithPartialMetadata, params);

      expect(result.columns).toEqual(['id', 'fullName']);
      expect(result.metadata).toEqual({
        totalRows: 2
      });
    });
  });

  describe('Parameter validation', () => {
    it('should throw error when params is undefined', () => {
      expect(() => {
        operator.execute(testDataset, undefined);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, undefined);
      }).toThrow('RenameColumns operator requires parameters');
    });

    it('should throw error when params is null', () => {
      expect(() => {
        operator.execute(testDataset, null);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, null);
      }).toThrow('RenameColumns operator requires parameters');
    });

    it('should throw error when mapping is missing', () => {
      expect(() => {
        operator.execute(testDataset, {});
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, {});
      }).toThrow('RenameColumns operator requires a mapping object');
    });

    it('should throw error when mapping is not an object', () => {
      expect(() => {
        operator.execute(testDataset, { mapping: 'invalid' });
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, { mapping: [] });
      }).toThrow(ValidationError);
    });

    it('should throw error when mapping is empty', () => {
      expect(() => {
        operator.execute(testDataset, { mapping: {} });
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, { mapping: {} });
      }).toThrow('RenameColumns operator requires at least one column mapping');
    });

    it('should throw error when new column name is not a string', () => {
      expect(() => {
        operator.execute(testDataset, { mapping: { name: 123 } });
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, { mapping: { name: null } });
      }).toThrow(ValidationError);
    });

    it('should throw error when new column name is empty string', () => {
      expect(() => {
        operator.execute(testDataset, { mapping: { name: '' } });
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, { mapping: { name: '   ' } });
      }).toThrow(ValidationError);
    });

    it('should throw error when there are duplicate new column names', () => {
      expect(() => {
        operator.execute(testDataset, { 
          mapping: { 
            name: 'fullName',
            age: 'fullName'
          } 
        });
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, { 
          mapping: { 
            name: 'fullName',
            age: 'fullName'
          } 
        });
      }).toThrow('Duplicate new column names found: fullName');
    });
  });

  describe('Data validation', () => {
    it('should throw error when column to rename does not exist', () => {
      const params: RenameParams = {
        mapping: { nonexistent: 'newName' }
      };

      expect(() => {
        operator.execute(testDataset, params);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, params);
      }).toThrow('Columns to rename do not exist in dataset: nonexistent');
    });

    it('should throw error when multiple columns to rename do not exist', () => {
      const params: RenameParams = {
        mapping: { 
          nonexistent1: 'newName1',
          nonexistent2: 'newName2'
        }
      };

      expect(() => {
        operator.execute(testDataset, params);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, params);
      }).toThrow('Columns to rename do not exist in dataset: nonexistent1, nonexistent2');
    });

    it('should throw error when new column name conflicts with existing column', () => {
      const params: RenameParams = {
        mapping: { name: 'age' } // 'age' already exists
      };

      expect(() => {
        operator.execute(testDataset, params);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute(testDataset, params);
      }).toThrow('New column names conflict with existing columns: age');
    });

    it('should allow renaming when there are no conflicts', () => {
      const params: RenameParams = {
        mapping: { 
          name: 'fullName',
          age: 'name' // This is OK because 'name' is being renamed to 'fullName'
        }
      };

      const result = operator.execute(testDataset, params);

      expect(result.columns).toEqual(['id', 'fullName', 'name', 'city']);
      expect(result.rows[0]).toEqual({ id: 1, fullName: 'Alice', name: 25, city: 'New York' });
    });
  });

  describe('Edge cases', () => {
    it('should handle empty dataset', () => {
      const emptyDataset: Dataset = {
        columns: ['id', 'name'],
        rows: []
      };

      const params: RenameParams = {
        mapping: { name: 'fullName' }
      };

      const result = operator.execute(emptyDataset, params);

      expect(result.columns).toEqual(['id', 'fullName']);
      expect(result.rows).toEqual([]);
    });

    it('should handle dataset with null/undefined values', () => {
      const datasetWithNulls: Dataset = {
        columns: ['id', 'name', 'age'],
        rows: [
          { id: 1, name: null, age: undefined },
          { id: 2, name: 'Bob', age: 30 }
        ]
      };

      const params: RenameParams = {
        mapping: { name: 'fullName' }
      };

      const result = operator.execute(datasetWithNulls, params);

      expect(result.columns).toEqual(['id', 'fullName', 'age']);
      expect(result.rows).toEqual([
        { id: 1, fullName: null, age: undefined },
        { id: 2, fullName: 'Bob', age: 30 }
      ]);
    });

    it('should preserve data types and complex values', () => {
      const complexDataset: Dataset = {
        columns: ['id', 'data', 'timestamp'],
        rows: [
          { 
            id: 1, 
            data: { nested: { value: 42 } }, 
            timestamp: new Date('2023-01-01') 
          },
          { 
            id: 2, 
            data: [1, 2, 3], 
            timestamp: new Date('2023-01-02') 
          }
        ]
      };

      const params: RenameParams = {
        mapping: { 
          data: 'payload',
          timestamp: 'createdAt'
        }
      };

      const result = operator.execute(complexDataset, params);

      expect(result.columns).toEqual(['id', 'payload', 'createdAt']);
      expect(result.rows[0].payload).toEqual({ nested: { value: 42 } });
      expect(result.rows[1].payload).toEqual([1, 2, 3]);
      expect(result.rows[0].createdAt).toBeInstanceOf(Date);
    });
  });

  describe('Immutability', () => {
    it('should not modify the original dataset', () => {
      const originalDataset = JSON.parse(JSON.stringify(testDataset));
      const params: RenameParams = {
        mapping: { name: 'fullName' }
      };

      operator.execute(testDataset, params);

      expect(testDataset).toEqual(originalDataset);
    });

    it('should not modify the original parameters', () => {
      const params: RenameParams = {
        mapping: { name: 'fullName' }
      };
      const originalParams = JSON.parse(JSON.stringify(params));

      operator.execute(testDataset, params);

      expect(params).toEqual(originalParams);
    });
  });
});