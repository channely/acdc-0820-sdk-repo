import { describe, it, expect, beforeEach } from 'vitest';
import { DataConverter } from '../src/frontend/data-converter';
import { DataPreview } from '../src/frontend/data-preview';
import { ErrorFormatter } from '../src/frontend/error-formatter';
import { ValidationError, ExecutionError } from '../src/types/errors';
import { Dataset } from '../src/types/core';

describe('Frontend Data Conversion', () => {
  let converter: DataConverter;
  let preview: DataPreview;
  let errorFormatter: ErrorFormatter;

  beforeEach(() => {
    converter = new DataConverter();
    errorFormatter = new ErrorFormatter();
    preview = new DataPreview(converter, errorFormatter);
  });

  describe('DataConverter', () => {
    describe('CSV conversion', () => {
      it('should convert CSV string with headers', () => {
        const csvData = 'name,age,city\nJohn,25,NYC\nJane,30,LA';
        
        const result = converter.convert(csvData, {
          format: 'csv-string',
          options: { hasHeader: true }
        });

        expect(result.success).toBe(true);
        expect(result.dataset).toBeDefined();
        expect(result.dataset!.columns).toEqual(['name', 'age', 'city']);
        expect(result.dataset!.rows).toHaveLength(2);
        expect(result.dataset!.rows[0]).toEqual({ name: 'John', age: 25, city: 'NYC' });
        expect(result.dataset!.rows[1]).toEqual({ name: 'Jane', age: 30, city: 'LA' });
      });

      it('should convert CSV string without headers', () => {
        const csvData = 'John,25,NYC\nJane,30,LA';
        
        const result = converter.convert(csvData, {
          format: 'csv-string',
          options: { hasHeader: false }
        });

        expect(result.success).toBe(true);
        expect(result.dataset!.columns).toEqual(['column_1', 'column_2', 'column_3']);
        expect(result.dataset!.rows).toHaveLength(2);
      });

      it('should handle quoted CSV values', () => {
        const csvData = 'name,description\n"John Doe","A person with, comma"\n"Jane Smith","Another ""quoted"" value"';
        
        const result = converter.convert(csvData, {
          format: 'csv-string',
          options: { hasHeader: true }
        });

        expect(result.success).toBe(true);
        expect(result.dataset!.rows[0].description).toBe('A person with, comma');
        expect(result.dataset!.rows[1].description).toBe('Another "quoted" value');
      });

      it('should handle null values', () => {
        const csvData = 'name,age,city\nJohn,,NYC\nJane,30,\n,25,LA';
        
        const result = converter.convert(csvData, {
          format: 'csv-string',
          options: { hasHeader: true, nullValues: ['', 'null'] }
        });

        expect(result.success).toBe(true);
        expect(result.dataset!.rows[0].age).toBeNull();
        expect(result.dataset!.rows[1].city).toBeNull();
        expect(result.dataset!.rows[2].name).toBeNull();
      });

      it('should infer data types', () => {
        const csvData = 'name,age,active,date\nJohn,25,true,2023-01-01\nJane,30,false,2023-01-02';
        
        const result = converter.convert(csvData, {
          format: 'csv-string',
          options: { hasHeader: true }
        });

        expect(result.success).toBe(true);
        expect(result.dataset!.rows[0].age).toBe(25);
        expect(result.dataset!.rows[0].active).toBe(true);
        expect(typeof result.dataset!.rows[0].date).toBe('string');
      });
    });

    describe('JSON Array conversion', () => {
      it('should convert JSON array to dataset', () => {
        const jsonData = [
          { name: 'John', age: 25, city: 'NYC' },
          { name: 'Jane', age: 30, city: 'LA' }
        ];
        
        const result = converter.convert(jsonData, { format: 'json-array' });

        expect(result.success).toBe(true);
        expect(result.dataset!.columns).toEqual(['name', 'age', 'city']);
        expect(result.dataset!.rows).toEqual(jsonData);
      });

      it('should handle inconsistent object keys', () => {
        const jsonData = [
          { name: 'John', age: 25 },
          { name: 'Jane', city: 'LA' },
          { age: 30, city: 'NYC', country: 'USA' }
        ];
        
        const result = converter.convert(jsonData, { format: 'json-array' });

        expect(result.success).toBe(true);
        expect(result.dataset!.columns).toEqual(['name', 'age', 'city', 'country']);
        expect(result.dataset!.rows[0]).toEqual({ name: 'John', age: 25, city: null, country: null });
        expect(result.dataset!.rows[1]).toEqual({ name: 'Jane', age: null, city: 'LA', country: null });
      });

      it('should handle empty array', () => {
        const result = converter.convert([], { format: 'json-array' });

        expect(result.success).toBe(true);
        expect(result.dataset!.columns).toEqual([]);
        expect(result.dataset!.rows).toEqual([]);
      });
    });

    describe('JSON Object conversion', () => {
      it('should convert JSON object with arrays', () => {
        const jsonData = {
          names: ['John', 'Jane'],
          ages: [25, 30],
          cities: ['NYC', 'LA']
        };
        
        const result = converter.convert(jsonData, { format: 'json-object' });

        expect(result.success).toBe(true);
        expect(result.dataset!.columns).toEqual(['names', 'ages', 'cities']);
        expect(result.dataset!.rows).toHaveLength(2);
        expect(result.dataset!.rows[0]).toEqual({ names: 'John', ages: 25, cities: 'NYC' });
      });

      it('should handle mixed array lengths', () => {
        const jsonData = {
          names: ['John', 'Jane', 'Bob'],
          ages: [25, 30],
          active: true
        };
        
        const result = converter.convert(jsonData, { format: 'json-object' });

        expect(result.success).toBe(true);
        expect(result.dataset!.rows).toHaveLength(3);
        expect(result.dataset!.rows[2]).toEqual({ names: 'Bob', ages: undefined, active: true });
      });
    });

    describe('Table Data conversion', () => {
      it('should convert table data format', () => {
        const tableData = {
          headers: ['name', 'age', 'city'],
          rows: [
            ['John', 25, 'NYC'],
            ['Jane', 30, 'LA']
          ]
        };
        
        const result = converter.convert(tableData, { format: 'table-data' });

        expect(result.success).toBe(true);
        expect(result.dataset!.columns).toEqual(['name', 'age', 'city']);
        expect(result.dataset!.rows).toHaveLength(2);
        expect(result.dataset!.rows[0]).toEqual({ name: 'John', age: 25, city: 'NYC' });
      });

      it('should handle missing headers', () => {
        const tableData = { rows: [['John', 25]] };
        
        const result = converter.convert(tableData, { format: 'table-data' });

        expect(result.success).toBe(false);
        expect(result.errors).toContain('Table data must have headers array');
      });
    });

    describe('Preview functionality', () => {
      it('should generate preview with limited rows', () => {
        const csvData = 'name,age\n' + Array.from({ length: 100 }, (_, i) => `Person${i},${20 + i}`).join('\n');
        
        const result = converter.preview(csvData, { format: 'csv-string' }, { maxRows: 5 });

        expect(result.success).toBe(true);
        expect(result.preview).toBeDefined();
        expect(result.preview!.sampleRows).toHaveLength(5);
        expect(result.preview!.totalRows).toBe(100);
      });

      it('should include column analysis in preview', () => {
        const csvData = 'name,age,active\nJohn,25,true\nJane,30,false\n,35,true';
        
        const result = converter.preview(csvData, { format: 'csv-string' }, { 
          maxRows: 10,
          inferTypes: true,
          detectNulls: true
        });

        expect(result.success).toBe(true);
        expect(result.preview!.columns).toHaveLength(3);
        
        const ageColumn = result.preview!.columns.find(c => c.name === 'age');
        expect(ageColumn).toBeDefined();
        expect(ageColumn!.type).toBe('number');
        
        const nameColumn = result.preview!.columns.find(c => c.name === 'name');
        expect(nameColumn!.nullCount).toBe(1);
      });
    });

    describe('Error handling', () => {
      it('should handle invalid CSV data', () => {
        const result = converter.convert('', { format: 'csv-string' });

        expect(result.success).toBe(false);
        expect(result.errors).toContain('CSV data is empty');
      });

      it('should handle invalid JSON array', () => {
        const result = converter.convert('not an array', { format: 'json-array' });

        expect(result.success).toBe(false);
        expect(result.errors).toContain('Data must be an array');
      });

      it('should handle unsupported format', () => {
        const result = converter.convert({}, { format: 'unsupported' as any });

        expect(result.success).toBe(false);
        expect(result.errors.some(err => err.includes('Unsupported format'))).toBe(true);
      });
    });
  });

  describe('DataPreview', () => {
    const sampleDataset: Dataset = {
      columns: ['name', 'age', 'city', 'salary'],
      rows: [
        { name: 'John', age: 25, city: 'NYC', salary: 50000 },
        { name: 'Jane', age: 30, city: 'LA', salary: 60000 },
        { name: null, age: 35, city: 'Chicago', salary: 55000 },
        { name: 'Bob', age: 28, city: 'NYC', salary: 52000 },
        { name: 'Alice', age: 32, city: 'LA', salary: 58000 }
      ]
    };

    it('should generate basic preview', () => {
      const result = preview.previewFromDataset(sampleDataset);

      expect(result.success).toBe(true);
      expect(result.preview.columns).toEqual(['name', 'age', 'city', 'salary']);
      expect(result.preview.rows).toHaveLength(5);
      expect(result.preview.totalRows).toBe(5);
      expect(result.preview.totalColumns).toBe(4);
    });

    it('should limit preview rows and columns', () => {
      const result = preview.previewFromDataset(sampleDataset, {
        maxRows: 2,
        maxColumns: 2
      });

      expect(result.success).toBe(true);
      expect(result.preview.rows).toHaveLength(2);
      expect(result.preview.columns).toHaveLength(2);
      expect(result.warnings.some(w => w.message.includes('Preview shows only'))).toBe(true);
    });

    it('should generate column statistics', () => {
      const result = preview.previewFromDataset(sampleDataset, {
        showStatistics: true
      });

      expect(result.success).toBe(true);
      expect(result.preview.statistics).toBeDefined();
      expect(result.preview.statistics).toHaveLength(4);

      const nameStats = result.preview.statistics!.find(s => s.name === 'name');
      expect(nameStats).toBeDefined();
      expect(nameStats!.nullValues).toBe(1);
      expect(nameStats!.uniqueValues).toBe(4);

      const ageStats = result.preview.statistics!.find(s => s.name === 'age');
      expect(ageStats!.type).toBe('number');
      expect(ageStats!.min).toBe(25);
      expect(ageStats!.max).toBe(35);
    });

    it('should detect data quality issues', () => {
      const problematicDataset: Dataset = {
        columns: ['id', 'value'],
        rows: [
          { id: 1, value: 'A' },
          { id: 1, value: 'A' }, // Duplicate
          { id: 2, value: null },
          { id: 3, value: null },
          { id: 4, value: null } // High null percentage
        ]
      };

      const result = preview.previewFromDataset(problematicDataset, {
        showStatistics: true,
        highlightIssues: true
      });

      expect(result.success).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
      
      const valueStats = result.preview.statistics!.find(s => s.name === 'value');
      expect(valueStats!.issues.length).toBeGreaterThan(0);
    });

    it('should validate dataset structure', () => {
      const invalidDataset: Dataset = {
        columns: ['name', 'name'], // Duplicate columns
        rows: [
          { name: 'John', age: 25 }, // Extra column not in columns array
          { name: 'Jane' } // Missing column
        ]
      };

      const validation = preview.validateDataset(invalidDataset);

      expect(validation.valid).toBe(false);
      expect(validation.errors.length).toBeGreaterThan(0);
      expect(validation.warnings.length).toBeGreaterThan(0);
      expect(validation.suggestions.length).toBeGreaterThan(0);
    });

    it('should calculate data quality score', () => {
      const score = preview.getDataQualityScore(sampleDataset);

      expect(score.score).toBeGreaterThan(0);
      expect(score.score).toBeLessThanOrEqual(100);
      expect(score.breakdown).toHaveProperty('completeness');
      expect(score.breakdown).toHaveProperty('consistency');
      expect(score.breakdown).toHaveProperty('validity');
      expect(score.breakdown).toHaveProperty('uniqueness');
      expect(Array.isArray(score.recommendations)).toBe(true);
    });

    it('should handle empty dataset', () => {
      const emptyDataset: Dataset = {
        columns: [],
        rows: []
      };

      const result = preview.previewFromDataset(emptyDataset);

      expect(result.success).toBe(true);
      expect(result.preview.totalRows).toBe(0);
      expect(result.preview.totalColumns).toBe(0);
    });
  });

  describe('ErrorFormatter', () => {
    it('should format validation errors', () => {
      const error = new ValidationError('Invalid value', 'age', 'number', 'abc');
      const formatted = errorFormatter.formatError(error);

      expect(formatted.type).toBe('validation');
      expect(formatted.severity).toBe('high');
      expect(formatted.field).toBe('age');
      expect(formatted.suggestions.length).toBeGreaterThan(0);
      expect(formatted.dismissible).toBe(false);
    });

    it('should format execution errors', () => {
      const error = new ExecutionError('Execution failed', 'filter', 'node1');
      const formatted = errorFormatter.formatError(error);

      expect(formatted.type).toBe('execution');
      expect(formatted.severity).toBe('critical');
      expect(formatted.nodeId).toBe('node1');
      expect(formatted.operatorName).toBe('filter');
      expect(formatted.dismissible).toBe(false);
    });

    it('should create warnings and info messages', () => {
      const warning = errorFormatter.createWarning('This is a warning');
      const info = errorFormatter.createInfo('This is info');

      expect(warning.type).toBe('warning');
      expect(warning.severity).toBe('low');
      expect(warning.dismissible).toBe(true);

      expect(info.type).toBe('info');
      expect(info.severity).toBe('low');
      expect(info.dismissible).toBe(true);
    });

    it('should group errors by type', () => {
      const errors = [
        errorFormatter.formatError(new ValidationError('Error 1', 'field1', 'string', 123)),
        errorFormatter.createWarning('Warning 1'),
        errorFormatter.formatError(new Error('Generic error')),
        errorFormatter.createInfo('Info 1')
      ];

      const grouped = errorFormatter.groupErrors(errors);

      expect(grouped.validation).toHaveLength(1);
      expect(grouped.warning).toHaveLength(1);
      expect(grouped.system).toHaveLength(1);
      expect(grouped.info).toHaveLength(1);
    });

    it('should provide error summary', () => {
      const errors = [
        errorFormatter.formatError(new ValidationError('Error 1', 'field1', 'string', 123)),
        errorFormatter.formatError(new ExecutionError('Error 2', 'op1', 'node1')),
        errorFormatter.createWarning('Warning 1')
      ];

      const summary = errorFormatter.getErrorSummary(errors);

      expect(summary.total).toBe(3);
      expect(summary.critical).toBe(1);
      expect(summary.byType.validation).toBe(1);
      expect(summary.byType.execution).toBe(1);
      expect(summary.byType.warning).toBe(1);
    });

    it('should filter errors by criteria', () => {
      const errors = [
        errorFormatter.formatError(new ValidationError('Error 1', 'field1', 'string', 123)),
        errorFormatter.formatError(new ExecutionError('Error 2', 'op1', 'node1')),
        errorFormatter.createWarning('Warning 1')
      ];

      const validationErrors = errorFormatter.filterErrors(errors, { type: ['validation'] });
      const criticalErrors = errorFormatter.filterErrors(errors, { severity: ['critical'] });

      expect(validationErrors).toHaveLength(1);
      expect(criticalErrors).toHaveLength(1);
    });

    it('should humanize error messages', () => {
      const error = new ValidationError('field must be a string', 'name', 'string', 123);
      const formatted = errorFormatter.formatError(error);

      expect(formatted.message).toContain('Please provide a valid string');
    });
  });
});