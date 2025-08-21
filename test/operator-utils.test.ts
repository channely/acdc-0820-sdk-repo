/**
 * Tests for operator utilities
 */

import { describe, it, expect } from 'vitest';
import { 
  ParameterValidator, 
  TypeConverter, 
  DataUtils, 
  SchemaUtils 
} from '../src/operators/operator-utils.js';
import { ValidationError } from '../src/types/errors.js';
import { Dataset } from '../src/types/core.js';

describe('ParameterValidator', () => {
  describe('validateString', () => {
    it('should validate valid strings', () => {
      expect(ParameterValidator.validateString('hello', 'test')).toBe('hello');
      expect(ParameterValidator.validateString('', 'test', true)).toBe('');
    });

    it('should throw error for non-strings', () => {
      expect(() => ParameterValidator.validateString(123, 'test')).toThrow(ValidationError);
      expect(() => ParameterValidator.validateString(null, 'test')).toThrow(ValidationError);
    });

    it('should throw error for empty strings when not allowed', () => {
      expect(() => ParameterValidator.validateString('', 'test')).toThrow(ValidationError);
      expect(() => ParameterValidator.validateString('   ', 'test')).toThrow(ValidationError);
    });
  });

  describe('validateNumber', () => {
    it('should validate valid numbers', () => {
      expect(ParameterValidator.validateNumber(42, 'test')).toBe(42);
      expect(ParameterValidator.validateNumber(3.14, 'test')).toBe(3.14);
    });

    it('should validate with constraints', () => {
      expect(ParameterValidator.validateNumber(5, 'test', { min: 0, max: 10 })).toBe(5);
      expect(ParameterValidator.validateNumber(7, 'test', { integer: true })).toBe(7);
    });

    it('should throw error for invalid numbers', () => {
      expect(() => ParameterValidator.validateNumber('not a number', 'test')).toThrow(ValidationError);
      expect(() => ParameterValidator.validateNumber(NaN, 'test')).toThrow(ValidationError);
    });

    it('should throw error for constraint violations', () => {
      expect(() => ParameterValidator.validateNumber(-1, 'test', { min: 0 })).toThrow(ValidationError);
      expect(() => ParameterValidator.validateNumber(11, 'test', { max: 10 })).toThrow(ValidationError);
      expect(() => ParameterValidator.validateNumber(3.14, 'test', { integer: true })).toThrow(ValidationError);
    });
  });

  describe('validateArray', () => {
    it('should validate arrays', () => {
      expect(ParameterValidator.validateArray([1, 2, 3], 'test')).toEqual([1, 2, 3]);
    });

    it('should validate array items', () => {
      const validator = (item: any) => ParameterValidator.validateString(item, 'item');
      expect(ParameterValidator.validateArray(['a', 'b'], 'test', validator)).toEqual(['a', 'b']);
    });

    it('should throw error for non-arrays', () => {
      expect(() => ParameterValidator.validateArray('not array', 'test')).toThrow(ValidationError);
    });
  });

  describe('validateColumnName', () => {
    const dataset: Dataset = {
      columns: ['name', 'age', 'city'],
      rows: []
    };

    it('should validate existing column names', () => {
      expect(ParameterValidator.validateColumnName('name', 'test', dataset)).toBe('name');
    });

    it('should throw error for non-existent columns', () => {
      expect(() => ParameterValidator.validateColumnName('invalid', 'test', dataset)).toThrow(ValidationError);
    });
  });
});

describe('TypeConverter', () => {
  describe('toString', () => {
    it('should convert values to strings', () => {
      expect(TypeConverter.toString('hello')).toBe('hello');
      expect(TypeConverter.toString(42)).toBe('42');
      expect(TypeConverter.toString(true)).toBe('true');
      expect(TypeConverter.toString(null)).toBe('');
      expect(TypeConverter.toString(undefined)).toBe('');
      expect(TypeConverter.toString({ a: 1 })).toBe('{"a":1}');
    });
  });

  describe('toNumber', () => {
    it('should convert values to numbers', () => {
      expect(TypeConverter.toNumber(42)).toBe(42);
      expect(TypeConverter.toNumber('42')).toBe(42);
      expect(TypeConverter.toNumber('3.14')).toBe(3.14);
      expect(TypeConverter.toNumber(true)).toBe(1);
      expect(TypeConverter.toNumber(false)).toBe(0);
    });

    it('should throw error for invalid conversions', () => {
      expect(() => TypeConverter.toNumber('not a number')).toThrow();
      expect(() => TypeConverter.toNumber({})).toThrow();
    });
  });

  describe('toBoolean', () => {
    it('should convert values to booleans', () => {
      expect(TypeConverter.toBoolean(true)).toBe(true);
      expect(TypeConverter.toBoolean(false)).toBe(false);
      expect(TypeConverter.toBoolean('true')).toBe(true);
      expect(TypeConverter.toBoolean('false')).toBe(false);
      expect(TypeConverter.toBoolean('1')).toBe(true);
      expect(TypeConverter.toBoolean('0')).toBe(false);
      expect(TypeConverter.toBoolean(1)).toBe(true);
      expect(TypeConverter.toBoolean(0)).toBe(false);
    });

    it('should throw error for ambiguous strings', () => {
      expect(() => TypeConverter.toBoolean('maybe')).toThrow();
    });
  });

  describe('convertTo', () => {
    it('should convert to target types', () => {
      expect(TypeConverter.convertTo(42, 'string')).toBe('42');
      expect(TypeConverter.convertTo('42', 'number')).toBe(42);
      expect(TypeConverter.convertTo('true', 'boolean')).toBe(true);
    });
  });
});

describe('DataUtils', () => {
  describe('deepClone', () => {
    it('should clone primitive values', () => {
      expect(DataUtils.deepClone(42)).toBe(42);
      expect(DataUtils.deepClone('hello')).toBe('hello');
      expect(DataUtils.deepClone(null)).toBe(null);
    });

    it('should clone objects', () => {
      const obj = { a: 1, b: { c: 2 } };
      const cloned = DataUtils.deepClone(obj);
      
      expect(cloned).toEqual(obj);
      expect(cloned).not.toBe(obj);
      expect(cloned.b).not.toBe(obj.b);
    });

    it('should clone arrays', () => {
      const arr = [1, { a: 2 }, [3, 4]];
      const cloned = DataUtils.deepClone(arr);
      
      expect(cloned).toEqual(arr);
      expect(cloned).not.toBe(arr);
      expect(cloned[1]).not.toBe(arr[1]);
    });

    it('should clone dates', () => {
      const date = new Date();
      const cloned = DataUtils.deepClone(date);
      
      expect(cloned).toEqual(date);
      expect(cloned).not.toBe(date);
    });
  });

  describe('cloneDataset', () => {
    it('should clone dataset', () => {
      const dataset: Dataset = {
        columns: ['name', 'age'],
        rows: [{ name: 'Alice', age: 25 }],
        metadata: { totalRows: 1, schema: {} }
      };

      const cloned = DataUtils.cloneDataset(dataset);
      
      expect(cloned).toEqual(dataset);
      expect(cloned).not.toBe(dataset);
      expect(cloned.columns).not.toBe(dataset.columns);
      expect(cloned.rows).not.toBe(dataset.rows);
      expect(cloned.rows[0]).not.toBe(dataset.rows[0]);
    });
  });

  describe('getUniqueValues', () => {
    it('should return unique values', () => {
      expect(DataUtils.getUniqueValues([1, 2, 2, 3, 1])).toEqual([1, 2, 3]);
      expect(DataUtils.getUniqueValues(['a', 'b', 'a'])).toEqual(['a', 'b']);
    });
  });

  describe('groupBy', () => {
    it('should group items by key', () => {
      const items = [
        { category: 'A', value: 1 },
        { category: 'B', value: 2 },
        { category: 'A', value: 3 }
      ];

      const grouped = DataUtils.groupBy(items, item => item.category);
      
      expect(grouped.A).toHaveLength(2);
      expect(grouped.B).toHaveLength(1);
    });
  });

  describe('sortBy', () => {
    it('should sort by multiple criteria', () => {
      const items = [
        { name: 'Bob', age: 25 },
        { name: 'Alice', age: 30 },
        { name: 'Alice', age: 25 }
      ];

      const sorted = DataUtils.sortBy(items, [
        { key: item => item.name, direction: 'asc' },
        { key: item => item.age, direction: 'desc' }
      ]);

      expect(sorted[0]).toEqual({ name: 'Alice', age: 30 });
      expect(sorted[1]).toEqual({ name: 'Alice', age: 25 });
      expect(sorted[2]).toEqual({ name: 'Bob', age: 25 });
    });
  });

  describe('isEqual', () => {
    it('should compare primitive values', () => {
      expect(DataUtils.isEqual(1, 1)).toBe(true);
      expect(DataUtils.isEqual(1, 2)).toBe(false);
      expect(DataUtils.isEqual('a', 'a')).toBe(true);
      expect(DataUtils.isEqual(null, null)).toBe(true);
      expect(DataUtils.isEqual(undefined, undefined)).toBe(true);
    });

    it('should compare objects', () => {
      expect(DataUtils.isEqual({ a: 1 }, { a: 1 })).toBe(true);
      expect(DataUtils.isEqual({ a: 1 }, { a: 2 })).toBe(false);
      expect(DataUtils.isEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    });

    it('should compare arrays', () => {
      expect(DataUtils.isEqual([1, 2], [1, 2])).toBe(true);
      expect(DataUtils.isEqual([1, 2], [2, 1])).toBe(false);
      expect(DataUtils.isEqual([{ a: 1 }], [{ a: 1 }])).toBe(true);
    });
  });
});

describe('SchemaUtils', () => {
  describe('createDatasetSchema', () => {
    it('should create valid dataset schema', () => {
      const schema = SchemaUtils.createDatasetSchema();
      
      expect(schema.type).toBe('object');
      expect(schema.properties).toHaveProperty('columns');
      expect(schema.properties).toHaveProperty('rows');
      expect(schema.required).toEqual(['columns', 'rows']);
    });
  });

  describe('createArraySchema', () => {
    it('should create array schema', () => {
      const schema = SchemaUtils.createArraySchema();
      expect(schema.type).toBe('array');
    });

    it('should create array schema with item schema', () => {
      const itemSchema = { type: 'string' as const };
      const schema = SchemaUtils.createArraySchema(itemSchema);
      
      expect(schema.type).toBe('array');
      expect(schema.items).toEqual(itemSchema);
    });
  });

  describe('createUnionSchema', () => {
    it('should create union schema', () => {
      const schemas = [
        { type: 'string' as const },
        { type: 'number' as const }
      ];
      const schema = SchemaUtils.createUnionSchema(schemas);
      
      expect(schema.anyOf).toEqual(schemas);
    });
  });
});