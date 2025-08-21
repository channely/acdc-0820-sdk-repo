/**
 * Unit tests for Slice operator
 */

import { describe, it, expect } from 'vitest';
import { SliceOperator } from '../src/operators/slice.js';
import { Dataset } from '../src/types/core.js';
import { ValidationError, ExecutionError } from '../src/types/errors.js';

describe('SliceOperator', () => {
  let sliceOperator: SliceOperator;
  let testDataset: Dataset;

  beforeEach(() => {
    sliceOperator = new SliceOperator();
    testDataset = {
      columns: ['id', 'name', 'age', 'city'],
      rows: [
        { id: 1, name: 'Alice', age: 25, city: 'New York' },
        { id: 2, name: 'Bob', age: 30, city: 'London' },
        { id: 3, name: 'Charlie', age: 35, city: 'Paris' },
        { id: 4, name: 'Diana', age: 28, city: 'Tokyo' },
        { id: 5, name: 'Eve', age: 32, city: 'Sydney' }
      ],
      metadata: {
        totalRows: 5,
        schema: {
          id: 'number',
          name: 'string',
          age: 'number',
          city: 'string'
        }
      }
    };
  });

  describe('Basic Properties', () => {
    it('should have correct operator properties', () => {
      expect(sliceOperator.name).toBe('slice');
      expect(sliceOperator.description).toContain('Slices a dataset');
      expect(sliceOperator.inputSchema).toBeDefined();
      expect(sliceOperator.outputSchema).toBeDefined();
    });
  });

  describe('Input Validation', () => {
    it('should reject non-array input', () => {
      expect(() => {
        sliceOperator.execute('invalid' as any);
      }).toThrow(ValidationError);
    });

    it('should reject input with wrong number of elements', () => {
      expect(() => {
        sliceOperator.execute([testDataset] as any);
      }).toThrow(ValidationError);

      expect(() => {
        sliceOperator.execute([testDataset, [1, 2], 'extra'] as any);
      }).toThrow(ValidationError);
    });

    it('should reject invalid dataset', () => {
      expect(() => {
        sliceOperator.execute([null, [1, 2]] as any);
      }).toThrow(ValidationError);

      expect(() => {
        sliceOperator.execute([{ columns: 'invalid' }, [1, 2]] as any);
      }).toThrow(ValidationError);

      expect(() => {
        sliceOperator.execute([{ columns: ['id'], rows: 'invalid' }, [1, 2]] as any);
      }).toThrow(ValidationError);
    });

    it('should reject invalid indices array', () => {
      expect(() => {
        sliceOperator.execute([testDataset, 'invalid'] as any);
      }).toThrow(ValidationError);

      expect(() => {
        sliceOperator.execute([testDataset, [1, 'invalid', 3]] as any);
      }).toThrow(ValidationError);

      expect(() => {
        sliceOperator.execute([testDataset, [1, 2.5, 3]] as any);
      }).toThrow(ValidationError);
    });
  });

  describe('Parameter Validation', () => {
    it('should accept undefined parameters', () => {
      const result = sliceOperator.execute([testDataset, [0, 1]]);
      expect(result).toBeDefined();
    });

    it('should reject invalid parameter types', () => {
      expect(() => {
        sliceOperator.execute([testDataset, [0, 1]], 'invalid');
      }).toThrow(ValidationError);
    });

    it('should reject invalid start parameter', () => {
      expect(() => {
        sliceOperator.execute([testDataset, [0, 1]], { start: 'invalid' });
      }).toThrow(ValidationError);

      expect(() => {
        sliceOperator.execute([testDataset, [0, 1]], { start: 2.5 });
      }).toThrow(ValidationError);
    });

    it('should reject invalid end parameter', () => {
      expect(() => {
        sliceOperator.execute([testDataset, [0, 1]], { end: 'invalid' });
      }).toThrow(ValidationError);

      expect(() => {
        sliceOperator.execute([testDataset, [0, 1]], { end: 2.5 });
      }).toThrow(ValidationError);
    });

    it('should reject invalid step parameter', () => {
      expect(() => {
        sliceOperator.execute([testDataset, [0, 1]], { step: 'invalid' });
      }).toThrow(ValidationError);

      expect(() => {
        sliceOperator.execute([testDataset, [0, 1]], { step: 2.5 });
      }).toThrow(ValidationError);

      expect(() => {
        sliceOperator.execute([testDataset, [0, 1]], { step: 0 });
      }).toThrow(ValidationError);
    });

    it('should reject invalid start/end combination', () => {
      expect(() => {
        sliceOperator.execute([testDataset, [0, 1]], { start: 3, end: 1 });
      }).toThrow(ValidationError);

      expect(() => {
        sliceOperator.execute([testDataset, [0, 1]], { start: 3, end: 1, step: 1 });
      }).toThrow(ValidationError);
    });

    it('should accept valid start/end combination with negative step', () => {
      const result = sliceOperator.execute([testDataset, [0, 1]], { start: 3, end: 1, step: -1 });
      expect(result).toBeDefined();
    });
  });

  describe('Slice by Indices', () => {
    it('should slice dataset using explicit indices', () => {
      const result = sliceOperator.execute([testDataset, [0, 2, 4]]);

      expect(result.columns).toEqual(testDataset.columns);
      expect(result.rows).toHaveLength(3);
      expect(result.rows[0]).toEqual(testDataset.rows[0]);
      expect(result.rows[1]).toEqual(testDataset.rows[2]);
      expect(result.rows[2]).toEqual(testDataset.rows[4]);
      expect(result.metadata?.totalRows).toBe(3);
    });

    it('should handle negative indices', () => {
      const result = sliceOperator.execute([testDataset, [-1, -2]]);

      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]).toEqual(testDataset.rows[4]); // -1 = last element
      expect(result.rows[1]).toEqual(testDataset.rows[3]); // -2 = second to last
    });

    it('should handle out-of-bounds indices gracefully', () => {
      const result = sliceOperator.execute([testDataset, [0, 10, -10, 2]]);

      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]).toEqual(testDataset.rows[0]);
      expect(result.rows[1]).toEqual(testDataset.rows[2]);
    });

    it('should handle empty indices array', () => {
      const result = sliceOperator.execute([testDataset, []]);

      expect(result.columns).toEqual(testDataset.columns);
      expect(result.rows).toHaveLength(0);
      expect(result.metadata?.totalRows).toBe(0);
    });

    it('should handle duplicate indices', () => {
      const result = sliceOperator.execute([testDataset, [1, 1, 2, 1]]);

      expect(result.rows).toHaveLength(4);
      expect(result.rows[0]).toEqual(testDataset.rows[1]);
      expect(result.rows[1]).toEqual(testDataset.rows[1]);
      expect(result.rows[2]).toEqual(testDataset.rows[2]);
      expect(result.rows[3]).toEqual(testDataset.rows[1]);
    });
  });

  describe('Slice by Parameters', () => {
    it('should slice using start and end parameters', () => {
      const result = sliceOperator.execute([testDataset, []], { start: 1, end: 4 });

      expect(result.rows).toHaveLength(3);
      expect(result.rows[0]).toEqual(testDataset.rows[1]);
      expect(result.rows[1]).toEqual(testDataset.rows[2]);
      expect(result.rows[2]).toEqual(testDataset.rows[3]);
    });

    it('should slice using start parameter only', () => {
      const result = sliceOperator.execute([testDataset, []], { start: 2 });

      expect(result.rows).toHaveLength(3);
      expect(result.rows[0]).toEqual(testDataset.rows[2]);
      expect(result.rows[1]).toEqual(testDataset.rows[3]);
      expect(result.rows[2]).toEqual(testDataset.rows[4]);
    });

    it('should slice using end parameter only', () => {
      const result = sliceOperator.execute([testDataset, []], { end: 3 });

      expect(result.rows).toHaveLength(3);
      expect(result.rows[0]).toEqual(testDataset.rows[0]);
      expect(result.rows[1]).toEqual(testDataset.rows[1]);
      expect(result.rows[2]).toEqual(testDataset.rows[2]);
    });

    it('should slice using step parameter', () => {
      const result = sliceOperator.execute([testDataset, []], { step: 2 });

      expect(result.rows).toHaveLength(3);
      expect(result.rows[0]).toEqual(testDataset.rows[0]);
      expect(result.rows[1]).toEqual(testDataset.rows[2]);
      expect(result.rows[2]).toEqual(testDataset.rows[4]);
    });

    it('should slice using start, end, and step parameters', () => {
      const result = sliceOperator.execute([testDataset, []], { start: 1, end: 5, step: 2 });

      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]).toEqual(testDataset.rows[1]);
      expect(result.rows[1]).toEqual(testDataset.rows[3]);
    });

    it('should handle negative step (reverse iteration)', () => {
      const result = sliceOperator.execute([testDataset, []], { start: 4, end: 1, step: -1 });

      expect(result.rows).toHaveLength(3);
      expect(result.rows[0]).toEqual(testDataset.rows[4]);
      expect(result.rows[1]).toEqual(testDataset.rows[3]);
      expect(result.rows[2]).toEqual(testDataset.rows[2]);
    });

    it('should handle negative indices in parameters', () => {
      const result = sliceOperator.execute([testDataset, []], { start: -3, end: -1 });

      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]).toEqual(testDataset.rows[2]); // -3 = index 2
      expect(result.rows[1]).toEqual(testDataset.rows[3]); // -2 = index 3
    });

    it('should handle out-of-bounds parameters gracefully', () => {
      const result = sliceOperator.execute([testDataset, []], { start: -10, end: 10 });

      expect(result.rows).toHaveLength(5);
      expect(result.rows).toEqual(testDataset.rows);
    });

    it('should return empty result for invalid range', () => {
      const result = sliceOperator.execute([testDataset, []], { start: 10, end: 15 });

      expect(result.rows).toHaveLength(0);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty dataset', () => {
      const emptyDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [],
        metadata: { totalRows: 0, schema: {} }
      };

      const result = sliceOperator.execute([emptyDataset, [0, 1, 2]]);

      expect(result.columns).toEqual(emptyDataset.columns);
      expect(result.rows).toHaveLength(0);
      expect(result.metadata?.totalRows).toBe(0);
    });

    it('should handle single row dataset', () => {
      const singleRowDataset: Dataset = {
        columns: ['id', 'name'],
        rows: [{ id: 1, name: 'Alice' }],
        metadata: { totalRows: 1, schema: {} }
      };

      const result = sliceOperator.execute([singleRowDataset, [0, -1]]);

      expect(result.rows).toHaveLength(2);
      expect(result.rows[0]).toEqual(singleRowDataset.rows[0]);
      expect(result.rows[1]).toEqual(singleRowDataset.rows[0]);
    });

    it('should preserve dataset structure and metadata', () => {
      const result = sliceOperator.execute([testDataset, [1, 3]]);

      expect(result.columns).toEqual(testDataset.columns);
      expect(result.metadata?.schema).toEqual(testDataset.metadata?.schema);
      expect(result.metadata?.totalRows).toBe(2);
    });

    it('should handle dataset without metadata', () => {
      const datasetWithoutMetadata: Dataset = {
        columns: ['id', 'name'],
        rows: [{ id: 1, name: 'Alice' }]
      };

      const result = sliceOperator.execute([datasetWithoutMetadata, [0]]);

      expect(result.columns).toEqual(datasetWithoutMetadata.columns);
      expect(result.rows).toHaveLength(1);
      expect(result.metadata?.totalRows).toBe(1);
      expect(result.metadata?.schema).toEqual({});
    });
  });

  describe('Performance and Memory', () => {
    it('should not modify original dataset', () => {
      const originalRows = [...testDataset.rows];
      const originalColumns = [...testDataset.columns];

      sliceOperator.execute([testDataset, [0, 2, 4]]);

      expect(testDataset.rows).toEqual(originalRows);
      expect(testDataset.columns).toEqual(originalColumns);
    });

    it('should create new array references', () => {
      const result = sliceOperator.execute([testDataset, [0, 1]]);

      expect(result.rows).not.toBe(testDataset.rows);
      expect(result.columns).not.toBe(testDataset.columns);
    });
  });
});