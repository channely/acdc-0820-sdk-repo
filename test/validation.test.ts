/**
 * Tests for validation system
 */

import { describe, it, expect } from 'vitest';
import { DataValidator, validator } from '../src/validation/validator.js';
import { 
  isDataset, 
  isWorkflowNode, 
  isWorkflowEdge, 
  isWorkflow,
  hasValidDatasetStructure,
  areDatasetSchemasCompatible,
  getValueType
} from '../src/validation/type-guards.js';
import { Dataset, WorkflowNode, WorkflowEdge, Workflow } from '../src/types/core.js';
import { ValidationError } from '../src/types/errors.js';

describe('DataValidator', () => {
  describe('Dataset validation', () => {
    it('should validate a correct dataset', () => {
      const validDataset: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 25 },
          { name: 'Bob', age: 30 }
        ]
      };

      const result = validator.validateDataset(validDataset);
      expect(result.valid).toBe(true);
      expect(result.errors).toBeUndefined();
    });

    it('should validate a dataset with metadata', () => {
      const validDataset: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 25 },
          { name: 'Bob', age: 30 }
        ],
        metadata: {
          totalRows: 2,
          schema: {
            name: 'string',
            age: 'number'
          }
        }
      };

      const result = validator.validateDataset(validDataset);
      expect(result.valid).toBe(true);
    });

    it('should reject dataset without columns', () => {
      const invalidDataset = {
        rows: [{ name: 'Alice', age: 25 }]
      };

      const result = validator.validateDataset(invalidDataset);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain("root: must have required property 'columns'");
    });

    it('should reject dataset with empty columns array', () => {
      const invalidDataset = {
        columns: [],
        rows: [{ name: 'Alice', age: 25 }]
      };

      const result = validator.validateDataset(invalidDataset);
      expect(result.valid).toBe(false);
      expect(result.errors?.some(error => error.includes('must NOT have fewer than 1 items'))).toBe(true);
    });

    it('should reject dataset with non-string columns', () => {
      const invalidDataset = {
        columns: ['name', 123],
        rows: [{ name: 'Alice', age: 25 }]
      };

      const result = validator.validateDataset(invalidDataset);
      expect(result.valid).toBe(false);
    });

    it('should reject dataset with non-array rows', () => {
      const invalidDataset = {
        columns: ['name', 'age'],
        rows: 'not an array'
      };

      const result = validator.validateDataset(invalidDataset);
      expect(result.valid).toBe(false);
    });
  });

  describe('validateOrThrow', () => {
    it('should return data when valid', () => {
      const validDataset: Dataset = {
        columns: ['name'],
        rows: [{ name: 'Alice' }]
      };

      const result = validator.validateDatasetOrThrow(validDataset);
      expect(result).toEqual(validDataset);
    });

    it('should throw ValidationError when invalid', () => {
      const invalidDataset = {
        columns: [],
        rows: []
      };

      expect(() => {
        validator.validateDatasetOrThrow(invalidDataset);
      }).toThrow(ValidationError);
    });

    it('should include context in error message', () => {
      const invalidDataset = {
        rows: []
      };

      expect(() => {
        validator.validateDatasetOrThrow(invalidDataset, 'filter operation');
      }).toThrow('Validation failed in filter operation');
    });
  });

  describe('custom schemas', () => {
    it('should allow adding custom schemas', () => {
      const customValidator = new DataValidator();
      const customSchema = {
        type: 'object',
        properties: {
          id: { type: 'string' },
          value: { type: 'number' }
        },
        required: ['id', 'value']
      } as const;

      customValidator.addSchema('custom', customSchema);
      expect(customValidator.hasSchema('custom')).toBe(true);

      const validData = { id: 'test', value: 42 };
      const result = customValidator.validate(validData, 'custom');
      expect(result.valid).toBe(true);
    });
  });
});

describe('Type Guards', () => {
  describe('isDataset', () => {
    it('should return true for valid dataset', () => {
      const dataset: Dataset = {
        columns: ['name', 'age'],
        rows: [{ name: 'Alice', age: 25 }]
      };

      expect(isDataset(dataset)).toBe(true);
    });

    it('should return false for invalid dataset', () => {
      expect(isDataset(null)).toBe(false);
      expect(isDataset(undefined)).toBe(false);
      expect(isDataset({})).toBe(false);
      expect(isDataset({ columns: 'not array' })).toBe(false);
      expect(isDataset({ columns: [], rows: 'not array' })).toBe(false);
    });

    it('should validate metadata when present', () => {
      const datasetWithMetadata: Dataset = {
        columns: ['name'],
        rows: [{ name: 'Alice' }],
        metadata: {
          totalRows: 1,
          schema: { name: 'string' }
        }
      };

      expect(isDataset(datasetWithMetadata)).toBe(true);
    });
  });

  describe('isWorkflowNode', () => {
    it('should return true for valid workflow node', () => {
      const node: WorkflowNode = {
        id: '1',
        type: 'filter',
        operator: 'filter',
        params: { column: 'age', operator: 'gt', value: 25 },
        inputs: ['data'],
        outputs: ['filtered']
      };

      expect(isWorkflowNode(node)).toBe(true);
    });

    it('should return false for invalid workflow node', () => {
      expect(isWorkflowNode({})).toBe(false);
      expect(isWorkflowNode({ id: 123 })).toBe(false);
      expect(isWorkflowNode({ id: '1', type: 'filter', inputs: 'not array' })).toBe(false);
    });
  });

  describe('hasValidDatasetStructure', () => {
    it('should return true for dataset with consistent structure', () => {
      const dataset: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice', age: 25 },
          { name: 'Bob', age: 30 }
        ]
      };

      expect(hasValidDatasetStructure(dataset)).toBe(true);
    });

    it('should return false for dataset with missing columns in rows', () => {
      const dataset: Dataset = {
        columns: ['name', 'age'],
        rows: [
          { name: 'Alice' }, // missing age
          { name: 'Bob', age: 30 }
        ]
      };

      expect(hasValidDatasetStructure(dataset)).toBe(false);
    });
  });

  describe('areDatasetSchemasCompatible', () => {
    it('should return true for datasets with same columns', () => {
      const dataset1: Dataset = {
        columns: ['name', 'age'],
        rows: [{ name: 'Alice', age: 25 }]
      };

      const dataset2: Dataset = {
        columns: ['name', 'age'],
        rows: [{ name: 'Bob', age: 30 }]
      };

      expect(areDatasetSchemasCompatible(dataset1, dataset2)).toBe(true);
    });

    it('should return false for datasets with different columns', () => {
      const dataset1: Dataset = {
        columns: ['name', 'age'],
        rows: [{ name: 'Alice', age: 25 }]
      };

      const dataset2: Dataset = {
        columns: ['name', 'city'],
        rows: [{ name: 'Bob', city: 'NYC' }]
      };

      expect(areDatasetSchemasCompatible(dataset1, dataset2)).toBe(false);
    });
  });

  describe('getValueType', () => {
    it('should return correct types', () => {
      expect(getValueType(null)).toBe('null');
      expect(getValueType([])).toBe('array');
      expect(getValueType('string')).toBe('string');
      expect(getValueType(123)).toBe('number');
      expect(getValueType(true)).toBe('boolean');
      expect(getValueType({})).toBe('object');
      expect(getValueType(() => {})).toBe('function');
    });
  });
});