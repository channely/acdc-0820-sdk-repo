/**
 * Integration tests for RenameColumns operator
 */

import { describe, it, expect } from 'vitest';
import { OperatorRegistry } from '../src/registry/operator-registry.js';
import { RenameColumnsOperator } from '../src/operators/rename-columns.js';
import { Dataset } from '../src/types/core.js';
import { RenameParams } from '../src/types/operators.js';

describe('RenameColumns Integration Tests', () => {
  let registry: OperatorRegistry;
  let testDataset: Dataset;

  beforeEach(() => {
    registry = new OperatorRegistry();
    const renameOperator = new RenameColumnsOperator();
    registry.register('renameColumns', renameOperator, {
      version: '1.0.0',
      author: 'Test',
      tags: ['test'],
      category: 'test'
    });

    testDataset = {
      columns: ['user_id', 'first_name', 'last_name', 'email_address', 'phone_number'],
      rows: [
        { 
          user_id: 1, 
          first_name: 'John', 
          last_name: 'Doe', 
          email_address: 'john.doe@example.com',
          phone_number: '+1-555-0123'
        },
        { 
          user_id: 2, 
          first_name: 'Jane', 
          last_name: 'Smith', 
          email_address: 'jane.smith@example.com',
          phone_number: '+1-555-0456'
        },
        { 
          user_id: 3, 
          first_name: 'Bob', 
          last_name: 'Johnson', 
          email_address: 'bob.johnson@example.com',
          phone_number: '+1-555-0789'
        }
      ],
      metadata: {
        totalRows: 3,
        schema: {
          user_id: 'number',
          first_name: 'string',
          last_name: 'string',
          email_address: 'string',
          phone_number: 'string'
        }
      }
    };
  });

  describe('Registry integration', () => {
    it('should be registered and retrievable from registry', () => {
      const operator = registry.get('renameColumns');
      expect(operator).toBeDefined();
      expect(operator.name).toBe('renameColumns');
    });

    it('should execute through registry', () => {
      const operator = registry.get('renameColumns');
      const params: RenameParams = {
        mapping: { 
          user_id: 'id',
          first_name: 'firstName',
          last_name: 'lastName',
          email_address: 'email',
          phone_number: 'phone'
        }
      };

      const result = operator.execute(testDataset, params);

      expect(result.columns).toEqual(['id', 'firstName', 'lastName', 'email', 'phone']);
      expect(result.rows[0]).toEqual({
        id: 1,
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        phone: '+1-555-0123'
      });
    });
  });

  describe('Real-world scenarios', () => {
    it('should handle database column naming to API naming conversion', () => {
      const operator = registry.get('renameColumns');
      const params: RenameParams = {
        mapping: { 
          user_id: 'userId',
          first_name: 'firstName',
          last_name: 'lastName',
          email_address: 'email'
        }
      };

      const result = operator.execute(testDataset, params);

      expect(result.columns).toEqual(['userId', 'firstName', 'lastName', 'email', 'phone_number']);
      expect(result.rows).toEqual([
        { 
          userId: 1, 
          firstName: 'John', 
          lastName: 'Doe', 
          email: 'john.doe@example.com',
          phone_number: '+1-555-0123'
        },
        { 
          userId: 2, 
          firstName: 'Jane', 
          lastName: 'Smith', 
          email: 'jane.smith@example.com',
          phone_number: '+1-555-0456'
        },
        { 
          userId: 3, 
          firstName: 'Bob', 
          lastName: 'Johnson', 
          email: 'bob.johnson@example.com',
          phone_number: '+1-555-0789'
        }
      ]);
    });

    it('should handle localization column renaming', () => {
      const multilangDataset: Dataset = {
        columns: ['id', 'name_en', 'name_fr', 'name_es', 'description_en'],
        rows: [
          { 
            id: 1, 
            name_en: 'Product A', 
            name_fr: 'Produit A', 
            name_es: 'Producto A',
            description_en: 'A great product'
          },
          { 
            id: 2, 
            name_en: 'Product B', 
            name_fr: 'Produit B', 
            name_es: 'Producto B',
            description_en: 'Another great product'
          }
        ]
      };

      const operator = registry.get('renameColumns');
      const params: RenameParams = {
        mapping: { 
          name_en: 'nameEnglish',
          name_fr: 'nameFrench',
          name_es: 'nameSpanish',
          description_en: 'descriptionEnglish'
        }
      };

      const result = operator.execute(multilangDataset, params);

      expect(result.columns).toEqual(['id', 'nameEnglish', 'nameFrench', 'nameSpanish', 'descriptionEnglish']);
      expect(result.rows[0]).toEqual({
        id: 1,
        nameEnglish: 'Product A',
        nameFrench: 'Produit A',
        nameSpanish: 'Producto A',
        descriptionEnglish: 'A great product'
      });
    });

    it('should handle large dataset efficiently', () => {
      // Create a large dataset
      const largeDataset: Dataset = {
        columns: ['col_1', 'col_2', 'col_3', 'col_4', 'col_5'],
        rows: Array.from({ length: 10000 }, (_, i) => ({
          col_1: i,
          col_2: `value_${i}`,
          col_3: i * 2,
          col_4: `data_${i}`,
          col_5: i % 2 === 0
        }))
      };

      const operator = registry.get('renameColumns');
      const params: RenameParams = {
        mapping: { 
          col_1: 'id',
          col_2: 'name',
          col_3: 'doubleValue',
          col_4: 'data',
          col_5: 'isEven'
        }
      };

      const startTime = performance.now();
      const result = operator.execute(largeDataset, params);
      const endTime = performance.now();

      expect(result.columns).toEqual(['id', 'name', 'doubleValue', 'data', 'isEven']);
      expect(result.rows).toHaveLength(10000);
      expect(result.rows[0]).toEqual({
        id: 0,
        name: 'value_0',
        doubleValue: 0,
        data: 'data_0',
        isEven: true
      });

      // Should complete within reasonable time (less than 1 second)
      expect(endTime - startTime).toBeLessThan(1000);
    });

    it('should work with complex nested data structures', () => {
      const complexDataset: Dataset = {
        columns: ['record_id', 'user_profile', 'activity_log', 'metadata_info'],
        rows: [
          {
            record_id: 1,
            user_profile: {
              name: 'John Doe',
              preferences: { theme: 'dark', language: 'en' }
            },
            activity_log: [
              { action: 'login', timestamp: '2023-01-01T10:00:00Z' },
              { action: 'view_page', timestamp: '2023-01-01T10:05:00Z' }
            ],
            metadata_info: {
              created: new Date('2023-01-01'),
              tags: ['user', 'active']
            }
          }
        ]
      };

      const operator = registry.get('renameColumns');
      const params: RenameParams = {
        mapping: { 
          record_id: 'id',
          user_profile: 'profile',
          activity_log: 'activities',
          metadata_info: 'metadata'
        }
      };

      const result = operator.execute(complexDataset, params);

      expect(result.columns).toEqual(['id', 'profile', 'activities', 'metadata']);
      expect(result.rows[0].profile).toEqual({
        name: 'John Doe',
        preferences: { theme: 'dark', language: 'en' }
      });
      expect(result.rows[0].activities).toHaveLength(2);
      expect(result.rows[0].metadata.created).toBeInstanceOf(Date);
    });
  });

  describe('Error handling in integration context', () => {
    it('should provide meaningful error messages through registry', () => {
      const operator = registry.get('renameColumns');
      
      expect(() => {
        operator.execute(testDataset, { mapping: { nonexistent: 'newName' } });
      }).toThrow('Columns to rename do not exist in dataset: nonexistent');
    });

    it('should handle validation errors gracefully', () => {
      const operator = registry.get('renameColumns');
      
      expect(() => {
        operator.execute(testDataset, { mapping: {} });
      }).toThrow('RenameColumns operator requires at least one column mapping');
    });
  });

  describe('Performance characteristics', () => {
    it('should maintain performance with wide datasets', () => {
      // Create a dataset with many columns
      const wideDataset: Dataset = {
        columns: Array.from({ length: 100 }, (_, i) => `col_${i}`),
        rows: [
          Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`col_${i}`, `value_${i}`]))
        ]
      };

      const operator = registry.get('renameColumns');
      const params: RenameParams = {
        mapping: Object.fromEntries(
          Array.from({ length: 50 }, (_, i) => [`col_${i}`, `renamed_col_${i}`])
        )
      };

      const startTime = performance.now();
      const result = operator.execute(wideDataset, params);
      const endTime = performance.now();

      expect(result.columns).toHaveLength(100);
      expect(result.columns.slice(0, 50)).toEqual(
        Array.from({ length: 50 }, (_, i) => `renamed_col_${i}`)
      );
      expect(result.columns.slice(50)).toEqual(
        Array.from({ length: 50 }, (_, i) => `col_${i + 50}`)
      );

      // Should complete quickly even with many columns
      expect(endTime - startTime).toBeLessThan(100);
    });
  });
});