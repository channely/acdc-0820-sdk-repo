/**
 * Unit tests for Merge operator
 */

import { describe, it, expect } from 'vitest';
import { MergeOperator } from '../src/operators/merge.js';
import { Dataset } from '../src/types/core.js';
import { MergeParams } from '../src/types/operators.js';
import { ValidationError, ExecutionError } from '../src/types/errors.js';

describe('MergeOperator', () => {
  let mergeOperator: MergeOperator;

  beforeEach(() => {
    mergeOperator = new MergeOperator();
  });

  describe('Basic Properties', () => {
    it('should have correct name and description', () => {
      expect(mergeOperator.name).toBe('merge');
      expect(mergeOperator.description).toBe('Merges two datasets based on the given column names');
    });

    it('should have correct input and output schemas', () => {
      expect(mergeOperator.inputSchema).toBeDefined();
      expect(mergeOperator.outputSchema).toBeDefined();
    });
  });

  describe('Parameter Validation', () => {
    const leftDataset: Dataset = {
      columns: ['id', 'name'],
      rows: [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' }
      ]
    };

    const rightDataset: Dataset = {
      columns: ['id', 'age'],
      rows: [
        { id: 1, age: 25 },
        { id: 2, age: 30 }
      ]
    };

    it('should throw error when parameters are missing', () => {
      expect(() => {
        mergeOperator.execute([leftDataset, rightDataset]);
      }).toThrow(ValidationError);
    });

    it('should throw error when leftKey is missing', () => {
      expect(() => {
        mergeOperator.execute([leftDataset, rightDataset], {
          rightKey: 'id',
          type: 'inner'
        });
      }).toThrow(ValidationError);
    });

    it('should throw error when rightKey is missing', () => {
      expect(() => {
        mergeOperator.execute([leftDataset, rightDataset], {
          leftKey: 'id',
          type: 'inner'
        });
      }).toThrow(ValidationError);
    });

    it('should throw error when type is missing', () => {
      expect(() => {
        mergeOperator.execute([leftDataset, rightDataset], {
          leftKey: 'id',
          rightKey: 'id'
        });
      }).toThrow(ValidationError);
    });

    it('should throw error when type is invalid', () => {
      expect(() => {
        mergeOperator.execute([leftDataset, rightDataset], {
          leftKey: 'id',
          rightKey: 'id',
          type: 'invalid'
        });
      }).toThrow(ValidationError);
    });

    it('should throw error when leftKey column does not exist', () => {
      expect(() => {
        mergeOperator.execute([leftDataset, rightDataset], {
          leftKey: 'nonexistent',
          rightKey: 'id',
          type: 'inner'
        });
      }).toThrow(ValidationError);
    });

    it('should throw error when rightKey column does not exist', () => {
      expect(() => {
        mergeOperator.execute([leftDataset, rightDataset], {
          leftKey: 'id',
          rightKey: 'nonexistent',
          type: 'inner'
        });
      }).toThrow(ValidationError);
    });
  });

  describe('Inner Join', () => {
    it('should perform basic inner join', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' },
          { id: 3, name: 'Charlie' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 1, age: 25 },
          { id: 2, age: 30 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.columns).toEqual(['id', 'name', 'age']);
      expect(result.rows).toHaveLength(2);
      expect(result.rows).toEqual([
        { id: 1, name: 'Alice', age: 25 },
        { id: 2, name: 'Bob', age: 30 }
      ]);
      expect(result.metadata?.totalRows).toBe(2);
    });

    it('should handle different key column names', () => {
      const leftDataset: Dataset = {
        columns: ['user_id', 'name'],
        rows: [
          { user_id: 1, name: 'Alice' },
          { user_id: 2, name: 'Bob' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 1, age: 25 },
          { id: 2, age: 30 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'user_id',
        rightKey: 'id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.columns).toEqual(['user_id', 'name', 'id', 'age']);
      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]).toEqual({ user_id: 1, name: 'Alice', id: 1, age: 25 });
    });

    it('should handle multiple matches', () => {
      const leftDataset: Dataset = {
        columns: ['category', 'product'],
        rows: [
          { category: 'A', product: 'Product1' },
          { category: 'B', product: 'Product2' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['category', 'price'],
        rows: [
          { category: 'A', price: 10 },
          { category: 'A', price: 15 },
          { category: 'B', price: 20 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'category',
        rightKey: 'category',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.rows).toHaveLength(3);
      expect(result.rows).toEqual([
        { category: 'A', product: 'Product1', price: 10 },
        { category: 'A', product: 'Product1', price: 15 },
        { category: 'B', product: 'Product2', price: 20 }
      ]);
    });

    it('should return empty result when no matches', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 3, age: 25 },
          { id: 4, age: 30 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.rows).toHaveLength(0);
      expect(result.metadata?.totalRows).toBe(0);
    });
  });

  describe('Left Join', () => {
    it('should perform basic left join', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' },
          { id: 3, name: 'Charlie' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 1, age: 25 },
          { id: 2, age: 30 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'left'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.columns).toEqual(['id', 'name', 'age']);
      expect(result.rows).toHaveLength(3);
      expect(result.rows).toEqual([
        { id: 1, name: 'Alice', age: 25 },
        { id: 2, name: 'Bob', age: 30 },
        { id: 3, name: 'Charlie', age: null }
      ]);
    });

    it('should preserve all left rows even with no matches', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 3, age: 25 },
          { id: 4, age: 30 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'left'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows).toEqual([
        { id: 1, name: 'Alice', age: null },
        { id: 2, name: 'Bob', age: null }
      ]);
    });
  });

  describe('Right Join', () => {
    it('should perform basic right join', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 1, age: 25 },
          { id: 2, age: 30 },
          { id: 3, age: 35 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'right'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.columns).toEqual(['id', 'name', 'age']);
      expect(result.rows).toHaveLength(3);
      expect(result.rows).toEqual([
        { id: 1, name: 'Alice', age: 25 },
        { id: 2, name: 'Bob', age: 30 },
        { id: 3, name: null, age: 35 }
      ]);
    });

    it('should preserve all right rows even with no matches', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 3, age: 25 },
          { id: 4, age: 30 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'right'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.rows).toHaveLength(2);
      expect(result.rows).toEqual([
        { id: 3, name: null, age: 25 },
        { id: 4, name: null, age: 30 }
      ]);
    });
  });

  describe('Outer Join', () => {
    it('should perform basic outer join', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' },
          { id: 3, name: 'Charlie' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 2, age: 30 },
          { id: 3, age: 35 },
          { id: 4, age: 40 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'outer'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.columns).toEqual(['id', 'name', 'age']);
      expect(result.rows).toHaveLength(4);
      expect(result.rows).toEqual([
        { id: 1, name: 'Alice', age: null },
        { id: 2, name: 'Bob', age: 30 },
        { id: 3, name: 'Charlie', age: 35 },
        { id: 4, name: null, age: 40 }
      ]);
    });

    it('should handle completely disjoint datasets', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 3, age: 25 },
          { id: 4, age: 30 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'outer'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.rows).toHaveLength(4);
      expect(result.rows).toEqual([
        { id: 1, name: 'Alice', age: null },
        { id: 2, name: 'Bob', age: null },
        { id: 3, name: null, age: 25 },
        { id: 4, name: null, age: 30 }
      ]);
    });
  });

  describe('Column Handling', () => {
    it('should handle overlapping column names correctly', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name', 'status'],
        rows: [
          { id: 1, name: 'Alice', status: 'active' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['user_id', 'name', 'age'],
        rows: [
          { user_id: 1, name: 'Alice Smith', age: 25 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'user_id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.columns).toEqual(['id', 'name', 'status', 'user_id', 'age']);
      expect(result.rows[0]).toEqual({
        id: 1,
        name: 'Alice', // Left dataset value takes precedence
        status: 'active',
        user_id: 1,
        age: 25
      });
    });

    it('should handle same key column names with suffix', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 1, age: 25 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      // When join keys have the same name, we don't duplicate the column
      expect(result.columns).toEqual(['id', 'name', 'age']);
      expect(result.rows[0]).toEqual({
        id: 1,
        name: 'Alice',
        age: 25
      });
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty left dataset', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: []
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 1, age: 25 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.rows).toHaveLength(0);
    });

    it('should handle empty right dataset', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: []
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.rows).toHaveLength(0);
    });

    it('should handle null and undefined key values', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [
          { id: 1, name: 'Alice' },
          { id: null, name: 'Bob' },
          { id: undefined, name: 'Charlie' }
        ]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [
          { id: 1, age: 25 },
          { id: null, age: 30 },
          { id: undefined, age: 35 }
        ]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.rows).toHaveLength(3);
      expect(result.rows).toEqual([
        { id: 1, name: 'Alice', age: 25 },
        { id: null, name: 'Bob', age: 30 },
        { id: undefined, name: 'Charlie', age: 35 }
      ]);
    });
  });

  describe('Metadata Handling', () => {
    it('should create merged schema from both datasets', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [{ id: 1, name: 'Alice' }],
        metadata: {
          totalRows: 1,
          schema: {
            id: 'number',
            name: 'string'
          }
        }
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [{ id: 1, age: 25 }],
        metadata: {
          totalRows: 1,
          schema: {
            id: 'number',
            age: 'number'
          }
        }
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.metadata?.schema).toEqual({
        id: 'number',
        name: 'string',
        age: 'number'
      });
      expect(result.metadata?.totalRows).toBe(1);
    });

    it('should handle missing metadata gracefully', () => {
      const leftDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [{ id: 1, name: 'Alice' }]
      };

      const rightDataset: Dataset = {
        columns: ['id', 'age'],
        rows: [{ id: 1, age: 25 }]
      };

      const params: MergeParams = {
        leftKey: 'id',
        rightKey: 'id',
        type: 'inner'
      };

      const result = mergeOperator.execute([leftDataset, rightDataset], params);

      expect(result.metadata?.totalRows).toBe(1);
      expect(result.metadata?.schema).toBeDefined();
    });
  });
});