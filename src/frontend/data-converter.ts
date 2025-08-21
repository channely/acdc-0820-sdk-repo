import { Dataset } from '../types/core';
import { ValidationError } from '../types/errors';
import { DataValidator } from '../validation/validator';

/**
 * Frontend data formats that can be converted to internal Dataset format
 */
export type FrontendDataFormat = 
  | 'csv-string'
  | 'json-array'
  | 'json-object'
  | 'table-data'
  | 'excel-data';

/**
 * Configuration for data conversion
 */
export interface ConversionConfig {
  format: FrontendDataFormat;
  options?: {
    delimiter?: string;
    hasHeader?: boolean;
    encoding?: string;
    dateFormat?: string;
    nullValues?: string[];
    skipEmptyLines?: boolean;
  };
}

/**
 * Result of data conversion with validation info
 */
export interface ConversionResult {
  success: boolean;
  dataset?: Dataset;
  errors: string[];
  warnings: string[];
  preview?: {
    sampleRows: Record<string, any>[];
    totalRows: number;
    columns: Array<{
      name: string;
      type: string;
      sampleValues: any[];
      nullCount: number;
    }>;
  };
}

/**
 * Data preview configuration
 */
export interface PreviewConfig {
  maxRows?: number;
  maxSampleValues?: number;
  inferTypes?: boolean;
  detectNulls?: boolean;
}

/**
 * Converts frontend data formats to internal Dataset format
 */
export class DataConverter {
  private validator: DataValidator;

  constructor(validator?: DataValidator) {
    this.validator = validator || new DataValidator();
  }

  /**
   * Convert frontend data to Dataset format
   */
  convert(data: any, config: ConversionConfig): ConversionResult {
    const result: ConversionResult = {
      success: false,
      errors: [],
      warnings: []
    };

    try {
      let dataset: Dataset;

      switch (config.format) {
        case 'csv-string':
          dataset = this.convertCsvString(data, config.options);
          break;
        
        case 'json-array':
          dataset = this.convertJsonArray(data, config.options);
          break;
        
        case 'json-object':
          dataset = this.convertJsonObject(data, config.options);
          break;
        
        case 'table-data':
          dataset = this.convertTableData(data, config.options);
          break;
        
        case 'excel-data':
          dataset = this.convertExcelData(data, config.options);
          break;
        
        default:
          throw new Error(`Unsupported format: ${config.format}`);
      }

      // Validate the converted dataset
      const validation = this.validateDataset(dataset);
      if (!validation.valid) {
        result.errors.push(...validation.errors);
        return result;
      }

      result.success = true;
      result.dataset = dataset;
      result.warnings = validation.warnings;

    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : 'Unknown conversion error');
    }

    return result;
  }

  /**
   * Generate data preview without full conversion
   */
  preview(data: any, config: ConversionConfig, previewConfig: PreviewConfig = {}): ConversionResult {
    const result = this.convert(data, config);
    
    if (result.success && result.dataset) {
      result.preview = this.generatePreview(result.dataset, previewConfig);
    }

    return result;
  }

  /**
   * Convert CSV string to Dataset
   */
  private convertCsvString(csvString: string, options: any = {}): Dataset {
    const {
      delimiter = ',',
      hasHeader = true,
      skipEmptyLines = true,
      nullValues = ['', 'null', 'NULL', 'N/A', 'n/a']
    } = options;

    const lines = csvString.split('\n').filter(line => 
      !skipEmptyLines || line.trim().length > 0
    );

    if (lines.length === 0) {
      throw new Error('CSV data is empty');
    }

    // Parse CSV lines
    const rows = lines.map(line => this.parseCsvLine(line, delimiter));
    
    let columns: string[];
    let dataRows: string[][];

    if (hasHeader) {
      columns = rows[0];
      dataRows = rows.slice(1);
    } else {
      // Generate column names
      const columnCount = Math.max(...rows.map(row => row.length));
      columns = Array.from({ length: columnCount }, (_, i) => `column_${i + 1}`);
      dataRows = rows;
    }

    // Convert to objects and handle null values
    const processedRows = dataRows.map(row => {
      const obj: Record<string, any> = {};
      columns.forEach((col, index) => {
        const value = row[index] || '';
        obj[col] = nullValues.includes(value) ? null : this.inferValue(value);
      });
      return obj;
    });

    return {
      columns,
      rows: processedRows,
      metadata: {
        totalRows: processedRows.length,
        schema: this.inferSchema(processedRows, columns)
      }
    };
  }

  /**
   * Convert JSON array to Dataset
   */
  private convertJsonArray(jsonArray: any[], options: any = {}): Dataset {
    if (!Array.isArray(jsonArray)) {
      throw new Error('Data must be an array');
    }

    if (jsonArray.length === 0) {
      return {
        columns: [],
        rows: [],
        metadata: { totalRows: 0, schema: {} }
      };
    }

    // Extract all unique columns
    const columnSet = new Set<string>();
    jsonArray.forEach(item => {
      if (typeof item === 'object' && item !== null) {
        Object.keys(item).forEach(key => columnSet.add(key));
      }
    });

    const columns = Array.from(columnSet);
    
    // Normalize rows to ensure all have the same columns
    const rows = jsonArray.map(item => {
      const row: Record<string, any> = {};
      columns.forEach(col => {
        row[col] = item && typeof item === 'object' ? (item[col] ?? null) : null;
      });
      return row;
    });

    return {
      columns,
      rows,
      metadata: {
        totalRows: rows.length,
        schema: this.inferSchema(rows, columns)
      }
    };
  }

  /**
   * Convert JSON object to Dataset
   */
  private convertJsonObject(jsonObject: Record<string, any>, options: any = {}): Dataset {
    if (typeof jsonObject !== 'object' || jsonObject === null) {
      throw new Error('Data must be an object');
    }

    // Convert object to array format
    const columns = Object.keys(jsonObject);
    const maxLength = Math.max(...columns.map(col => 
      Array.isArray(jsonObject[col]) ? jsonObject[col].length : 1
    ));

    const rows: Record<string, any>[] = [];
    for (let i = 0; i < maxLength; i++) {
      const row: Record<string, any> = {};
      columns.forEach(col => {
        const value = jsonObject[col];
        row[col] = Array.isArray(value) ? value[i] : value;
      });
      rows.push(row);
    }

    return {
      columns,
      rows,
      metadata: {
        totalRows: rows.length,
        schema: this.inferSchema(rows, columns)
      }
    };
  }

  /**
   * Convert table data (headers + rows) to Dataset
   */
  private convertTableData(tableData: { headers: string[]; rows: any[][] }, options: any = {}): Dataset {
    if (!tableData.headers || !Array.isArray(tableData.headers)) {
      throw new Error('Table data must have headers array');
    }

    if (!tableData.rows || !Array.isArray(tableData.rows)) {
      throw new Error('Table data must have rows array');
    }

    const columns = tableData.headers;
    const rows = tableData.rows.map(row => {
      const obj: Record<string, any> = {};
      columns.forEach((col, index) => {
        obj[col] = row[index];
      });
      return obj;
    });

    return {
      columns,
      rows,
      metadata: {
        totalRows: rows.length,
        schema: this.inferSchema(rows, columns)
      }
    };
  }

  /**
   * Convert Excel-like data to Dataset
   */
  private convertExcelData(excelData: any, options: any = {}): Dataset {
    // This is a placeholder for Excel data conversion
    // In a real implementation, you would use a library like xlsx
    throw new Error('Excel data conversion not implemented - use a library like xlsx');
  }

  /**
   * Parse a single CSV line handling quoted values
   */
  private parseCsvLine(line: string, delimiter: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          // Escaped quote
          current += '"';
          i++; // Skip next quote
        } else {
          // Toggle quote state
          inQuotes = !inQuotes;
        }
      } else if (char === delimiter && !inQuotes) {
        // End of field
        result.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    
    // Add the last field
    result.push(current);
    
    return result;
  }

  /**
   * Infer value type and convert
   */
  private inferValue(value: string): any {
    if (value === '') return null;
    
    // Try number
    const num = Number(value);
    if (!isNaN(num) && isFinite(num)) {
      return num;
    }
    
    // Try boolean
    const lower = value.toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;
    
    // Try date
    const date = new Date(value);
    if (!isNaN(date.getTime()) && value.match(/\d{4}-\d{2}-\d{2}/)) {
      return date.toISOString();
    }
    
    // Return as string
    return value;
  }

  /**
   * Infer schema from data rows
   */
  private inferSchema(rows: Record<string, any>[], columns: string[]): Record<string, string> {
    const schema: Record<string, string> = {};
    
    columns.forEach(col => {
      const values = rows.map(row => row[col]).filter(v => v !== null && v !== undefined);
      
      if (values.length === 0) {
        schema[col] = 'unknown';
        return;
      }
      
      // Check if all values are of the same type
      const types = [...new Set(values.map(v => typeof v))];
      
      if (types.length === 1) {
        schema[col] = types[0];
      } else if (types.every(t => t === 'number' || t === 'string')) {
        // Mixed numbers and strings, treat as string
        schema[col] = 'string';
      } else {
        schema[col] = 'mixed';
      }
    });
    
    return schema;
  }

  /**
   * Validate converted dataset
   */
  private validateDataset(dataset: Dataset): { valid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      // Use the validator to check dataset structure
      this.validator.validateOrThrow(dataset, {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array' },
          metadata: { type: 'object' }
        },
        required: ['columns', 'rows']
      }, 'dataset');

      // Additional validations
      if (dataset.columns.length === 0 && dataset.rows.length > 0) {
        warnings.push('Dataset has rows but no columns defined');
      }

      if (dataset.rows.length === 0) {
        warnings.push('Dataset is empty');
      }

      // Check for column consistency
      if (dataset.rows.length > 0) {
        const firstRowKeys = Object.keys(dataset.rows[0]);
        const missingColumns = dataset.columns.filter(col => !firstRowKeys.includes(col));
        const extraColumns = firstRowKeys.filter(col => !dataset.columns.includes(col));

        if (missingColumns.length > 0) {
          warnings.push(`Some rows missing columns: ${missingColumns.join(', ')}`);
        }

        if (extraColumns.length > 0) {
          warnings.push(`Some rows have extra columns: ${extraColumns.join(', ')}`);
        }
      }

    } catch (error) {
      if (error instanceof ValidationError) {
        errors.push(error.message);
      } else {
        errors.push('Dataset validation failed');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings
    };
  }

  /**
   * Generate data preview
   */
  private generatePreview(dataset: Dataset, config: PreviewConfig): ConversionResult['preview'] {
    const {
      maxRows = 10,
      maxSampleValues = 5,
      inferTypes = true,
      detectNulls = true
    } = config;

    const sampleRows = dataset.rows.slice(0, maxRows);
    
    const columns = dataset.columns.map(colName => {
      const columnValues = dataset.rows.map(row => row[colName]);
      const nonNullValues = columnValues.filter(v => v !== null && v !== undefined);
      
      let type = 'unknown';
      if (inferTypes && nonNullValues.length > 0) {
        const types = [...new Set(nonNullValues.map(v => typeof v))];
        type = types.length === 1 ? types[0] : 'mixed';
      }

      const sampleValues = nonNullValues.slice(0, maxSampleValues);
      const nullCount = detectNulls ? columnValues.length - nonNullValues.length : 0;

      return {
        name: colName,
        type,
        sampleValues,
        nullCount
      };
    });

    return {
      sampleRows,
      totalRows: dataset.rows.length,
      columns
    };
  }
}