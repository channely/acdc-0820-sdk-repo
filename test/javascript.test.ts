/**
 * Unit tests for Javascript operator
 */

import { describe, it, expect } from 'vitest';
import { JavascriptOperator } from '../src/operators/javascript.js';
import { Dataset } from '../src/types/core.js';
import { JavascriptParams } from '../src/types/operators.js';
import { ValidationError, ExecutionError } from '../src/types/errors.js';

describe('JavascriptOperator', () => {
  let operator: JavascriptOperator;
  let testDataset: Dataset;

  beforeEach(() => {
    operator = new JavascriptOperator();
    testDataset = {
      columns: ['id', 'name', 'age', 'city'],
      rows: [
        { id: 1, name: 'Alice', age: 25, city: 'New York' },
        { id: 2, name: 'Bob', age: 30, city: 'London' },
        { id: 3, name: 'Charlie', age: 35, city: 'Tokyo' }
      ]
    };
  });

  describe('Basic functionality', () => {
    it('should execute simple JavaScript code with dataset input', () => {
      const params: JavascriptParams = {
        code: 'return data.rows.length;',
        inputNames: ['data'],
        outputType: 'primitive'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toBe(3);
    });

    it('should execute code with multiple inputs', () => {
      const params: JavascriptParams = {
        code: 'return dataset.rows.length + number;',
        inputNames: ['dataset', 'number'],
        outputType: 'primitive'
      };

      const result = operator.execute([testDataset, 10], params);

      expect(result).toBe(13);
    });

    it('should return array output', () => {
      const params: JavascriptParams = {
        code: 'return data.rows.map(row => row.name);',
        inputNames: ['data'],
        outputType: 'array'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toEqual(['Alice', 'Bob', 'Charlie']);
    });

    it('should return object output', () => {
      const params: JavascriptParams = {
        code: 'return { totalRows: data.rows.length, columns: data.columns.length };',
        inputNames: ['data'],
        outputType: 'object'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toEqual({ totalRows: 3, columns: 4 });
    });

    it('should return dataset output', () => {
      const params: JavascriptParams = {
        code: `
          return {
            columns: ['name', 'age'],
            rows: data.rows.map(row => ({ name: row.name, age: row.age }))
          };
        `,
        inputNames: ['data'],
        outputType: 'dataset'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toEqual({
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 25 },
          { name: 'Bob', age: 30 },
          { name: 'Charlie', age: 35 }
        ]
      });
    });
  });

  describe('Built-in functions and objects', () => {
    it('should have access to Math object', () => {
      const params: JavascriptParams = {
        code: 'return Math.max(...data.rows.map(row => row.age));',
        inputNames: ['data'],
        outputType: 'primitive'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toBe(35);
    });

    it('should have access to Array methods', () => {
      const params: JavascriptParams = {
        code: 'return Array.from(new Set(data.rows.map(row => row.city)));',
        inputNames: ['data'],
        outputType: 'array'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toEqual(['New York', 'London', 'Tokyo']);
    });

    it('should have access to Object methods', () => {
      const params: JavascriptParams = {
        code: 'return Object.keys(data.rows[0]);',
        inputNames: ['data'],
        outputType: 'array'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toEqual(['id', 'name', 'age', 'city']);
    });

    it('should have access to String methods', () => {
      const params: JavascriptParams = {
        code: 'return data.rows.map(row => row.name.toUpperCase());',
        inputNames: ['data'],
        outputType: 'array'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toEqual(['ALICE', 'BOB', 'CHARLIE']);
    });

    it('should have access to Date constructor', () => {
      const params: JavascriptParams = {
        code: 'return new Date("2023-01-01").getFullYear();',
        inputNames: [],
        outputType: 'primitive'
      };

      const result = operator.execute([], params);

      expect(result).toBe(2023);
    });

    it('should have access to JSON methods', () => {
      const params: JavascriptParams = {
        code: 'return JSON.parse(JSON.stringify(data.rows[0]));',
        inputNames: ['data'],
        outputType: 'object'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toEqual({ id: 1, name: 'Alice', age: 25, city: 'New York' });
    });
  });

  describe('Parameter validation', () => {
    it('should throw error when params is undefined', () => {
      expect(() => {
        operator.execute([testDataset], undefined);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute([testDataset], undefined);
      }).toThrow('Javascript operator requires parameters');
    });

    it('should throw error when code is missing', () => {
      expect(() => {
        operator.execute([testDataset], { inputNames: ['data'], outputType: 'primitive' });
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute([testDataset], { inputNames: ['data'], outputType: 'primitive' });
      }).toThrow('Javascript operator requires non-empty code');
    });

    it('should throw error when code is empty', () => {
      expect(() => {
        operator.execute([testDataset], { code: '', inputNames: ['data'], outputType: 'primitive' });
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute([testDataset], { code: '   ', inputNames: ['data'], outputType: 'primitive' });
      }).toThrow(ValidationError);
    });

    it('should throw error when inputNames is not an array', () => {
      expect(() => {
        operator.execute([testDataset], { code: 'return 1;', inputNames: 'data', outputType: 'primitive' });
      }).toThrow(ValidationError);
    });

    it('should throw error when inputNames contains non-string', () => {
      expect(() => {
        operator.execute([testDataset], { code: 'return 1;', inputNames: ['data', 123], outputType: 'primitive' });
      }).toThrow(ValidationError);
    });

    it('should throw error when outputType is invalid', () => {
      expect(() => {
        operator.execute([testDataset], { code: 'return 1;', inputNames: ['data'], outputType: 'invalid' });
      }).toThrow(ValidationError);
    });

    it('should throw error when input length does not match inputNames length', () => {
      const params: JavascriptParams = {
        code: 'return 1;',
        inputNames: ['data1', 'data2'],
        outputType: 'primitive'
      };

      expect(() => {
        operator.execute([testDataset], params);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute([testDataset], params);
      }).toThrow('Input array length (1) does not match inputNames length (2)');
    });
  });

  describe('Security validation', () => {
    it('should block dangerous globals - process', () => {
      expect(() => {
        operator.execute([], { code: 'return process.env;', inputNames: [], outputType: 'object' });
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute([], { code: 'return process.env;', inputNames: [], outputType: 'object' });
      }).toThrow('Code contains blocked global: process');
    });

    it('should block dangerous globals - require', () => {
      expect(() => {
        operator.execute([], { code: 'return require("fs");', inputNames: [], outputType: 'object' });
      }).toThrow(ValidationError);
    });

    it('should block dangerous globals - eval', () => {
      expect(() => {
        operator.execute([], { code: 'return eval("1+1");', inputNames: [], outputType: 'primitive' });
      }).toThrow(ValidationError);
    });

    it('should block Function constructor', () => {
      expect(() => {
        operator.execute([], { code: 'return new Function("return 1")();', inputNames: [], outputType: 'primitive' });
      }).toThrow(ValidationError);
    });

    it('should block constructor access', () => {
      expect(() => {
        operator.execute([], { code: 'return "".constructor;', inputNames: [], outputType: 'object' });
      }).toThrow(ValidationError);
    });

    it('should block import statements', () => {
      expect(() => {
        operator.execute([], { code: 'import fs from "fs";', inputNames: [], outputType: 'object' });
      }).toThrow(ValidationError);
    });
  });

  describe('Output type validation', () => {
    it('should validate dataset output type', () => {
      const params: JavascriptParams = {
        code: 'return "not a dataset";',
        inputNames: [],
        outputType: 'dataset'
      };

      expect(() => {
        operator.execute([], params);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute([], params);
      }).toThrow('Output does not match expected dataset type');
    });

    it('should validate array output type', () => {
      const params: JavascriptParams = {
        code: 'return "not an array";',
        inputNames: [],
        outputType: 'array'
      };

      expect(() => {
        operator.execute([], params);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute([], params);
      }).toThrow('Output does not match expected array type');
    });

    it('should validate object output type', () => {
      const params: JavascriptParams = {
        code: 'return "not an object";',
        inputNames: [],
        outputType: 'object'
      };

      expect(() => {
        operator.execute([], params);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute([], params);
      }).toThrow('Output does not match expected object type');
    });

    it('should validate primitive output type', () => {
      const params: JavascriptParams = {
        code: 'return { not: "primitive" };',
        inputNames: [],
        outputType: 'primitive'
      };

      expect(() => {
        operator.execute([], params);
      }).toThrow(ValidationError);
      expect(() => {
        operator.execute([], params);
      }).toThrow('Output does not match expected primitive type');
    });

    it('should accept null as primitive', () => {
      const params: JavascriptParams = {
        code: 'return null;',
        inputNames: [],
        outputType: 'primitive'
      };

      const result = operator.execute([], params);
      expect(result).toBeNull();
    });

    it('should accept undefined as primitive', () => {
      const params: JavascriptParams = {
        code: 'return undefined;',
        inputNames: [],
        outputType: 'primitive'
      };

      const result = operator.execute([], params);
      expect(result).toBeUndefined();
    });
  });

  describe('Complex data processing', () => {
    it('should handle complex data transformations', () => {
      const params: JavascriptParams = {
        code: `
          const adults = data.rows.filter(row => row.age >= 30);
          const summary = adults.reduce((acc, row) => {
            acc.totalAge += row.age;
            acc.cities.add(row.city);
            return acc;
          }, { totalAge: 0, cities: new Set() });
          
          return {
            count: adults.length,
            averageAge: summary.totalAge / adults.length,
            uniqueCities: Array.from(summary.cities)
          };
        `,
        inputNames: ['data'],
        outputType: 'object'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toEqual({
        count: 2,
        averageAge: 32.5,
        uniqueCities: ['London', 'Tokyo']
      });
    });

    it('should handle dataset creation', () => {
      const params: JavascriptParams = {
        code: `
          const processedRows = data.rows.map(row => ({
            fullName: row.name.toUpperCase(),
            ageGroup: row.age < 30 ? 'young' : 'adult',
            location: row.city
          }));
          
          return {
            columns: ['fullName', 'ageGroup', 'location'],
            rows: processedRows,
            metadata: {
              totalRows: processedRows.length,
              schema: {
                fullName: 'string',
                ageGroup: 'string',
                location: 'string'
              }
            }
          };
        `,
        inputNames: ['data'],
        outputType: 'dataset'
      };

      const result = operator.execute([testDataset], params);

      expect(result).toEqual({
        columns: ['fullName', 'ageGroup', 'location'],
        rows: [
          { fullName: 'ALICE', ageGroup: 'young', location: 'New York' },
          { fullName: 'BOB', ageGroup: 'adult', location: 'London' },
          { fullName: 'CHARLIE', ageGroup: 'adult', location: 'Tokyo' }
        ],
        metadata: {
          totalRows: 3,
          schema: {
            fullName: 'string',
            ageGroup: 'string',
            location: 'string'
          }
        }
      });
    });

    it('should handle multiple input datasets', () => {
      const dataset2: Dataset = {
        columns: ['id', 'salary'],
        rows: [
          { id: 1, salary: 50000 },
          { id: 2, salary: 60000 },
          { id: 3, salary: 70000 }
        ]
      };

      const params: JavascriptParams = {
        code: `
          const merged = users.rows.map(user => {
            const salary = salaries.rows.find(s => s.id === user.id);
            return {
              name: user.name,
              age: user.age,
              salary: salary ? salary.salary : 0
            };
          });
          
          return {
            columns: ['name', 'age', 'salary'],
            rows: merged
          };
        `,
        inputNames: ['users', 'salaries'],
        outputType: 'dataset'
      };

      const result = operator.execute([testDataset, dataset2], params);

      expect(result).toEqual({
        columns: ['name', 'age', 'salary'],
        rows: [
          { name: 'Alice', age: 25, salary: 50000 },
          { name: 'Bob', age: 30, salary: 60000 },
          { name: 'Charlie', age: 35, salary: 70000 }
        ]
      });
    });
  });

  describe('Error handling', () => {
    it('should handle JavaScript runtime errors', () => {
      const params: JavascriptParams = {
        code: 'return data.nonexistent.property;',
        inputNames: ['data'],
        outputType: 'primitive'
      };

      expect(() => {
        operator.execute([testDataset], params);
      }).toThrow(ExecutionError);
    });

    it('should handle syntax errors', () => {
      const params: JavascriptParams = {
        code: 'return data.rows.map(row => { invalid syntax',
        inputNames: ['data'],
        outputType: 'array'
      };

      expect(() => {
        operator.execute([testDataset], params);
      }).toThrow(ExecutionError);
    });

    it('should handle type errors', () => {
      const params: JavascriptParams = {
        code: 'return data.rows.nonexistentMethod();',
        inputNames: ['data'],
        outputType: 'array'
      };

      expect(() => {
        operator.execute([testDataset], params);
      }).toThrow(ExecutionError);
    });
  });

  describe('Edge cases', () => {
    it('should handle empty input array', () => {
      const params: JavascriptParams = {
        code: 'return "no inputs";',
        inputNames: [],
        outputType: 'primitive'
      };

      const result = operator.execute([], params);
      expect(result).toBe('no inputs');
    });

    it('should handle null/undefined inputs', () => {
      const params: JavascriptParams = {
        code: 'return nullValue === null && undefinedValue === undefined;',
        inputNames: ['nullValue', 'undefinedValue'],
        outputType: 'primitive'
      };

      const result = operator.execute([null, undefined], params);
      expect(result).toBe(true);
    });

    it('should handle complex nested objects', () => {
      const complexData = {
        level1: {
          level2: {
            level3: {
              value: 'deep value'
            }
          }
        }
      };

      const params: JavascriptParams = {
        code: 'return data.level1.level2.level3.value;',
        inputNames: ['data'],
        outputType: 'primitive'
      };

      const result = operator.execute([complexData], params);
      expect(result).toBe('deep value');
    });
  });
});