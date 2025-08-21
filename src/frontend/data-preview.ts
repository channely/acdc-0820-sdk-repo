import { Dataset } from '../types/core';
import { DataConverter, ConversionResult, PreviewConfig } from './data-converter';
import { ErrorFormatter, FrontendError } from './error-formatter';

/**
 * Data preview and validation functionality for frontend
 */

export interface DataPreviewOptions {
  maxRows?: number;
  maxColumns?: number;
  showTypes?: boolean;
  showStatistics?: boolean;
  highlightIssues?: boolean;
}

export interface ColumnStatistics {
  name: string;
  type: string;
  totalValues: number;
  nullValues: number;
  uniqueValues: number;
  sampleValues: any[];
  min?: number;
  max?: number;
  mean?: number;
  mode?: any;
  issues: string[];
}

export interface DataPreviewResult {
  success: boolean;
  preview: {
    columns: string[];
    rows: Record<string, any>[];
    statistics?: ColumnStatistics[];
    totalRows: number;
    totalColumns: number;
  };
  errors: FrontendError[];
  warnings: FrontendError[];
}

/**
 * Provides data preview and validation for frontend components
 */
export class DataPreview {
  private converter: DataConverter;
  private errorFormatter: ErrorFormatter;

  constructor(converter?: DataConverter, errorFormatter?: ErrorFormatter) {
    this.converter = converter || new DataConverter();
    this.errorFormatter = errorFormatter || new ErrorFormatter();
  }

  /**
   * Generate preview from raw data
   */
  async previewFromRaw(
    data: any, 
    format: string, 
    options: DataPreviewOptions = {}
  ): Promise<DataPreviewResult> {
    const {
      maxRows = 100,
      maxColumns = 50,
      showTypes = true,
      showStatistics = true,
      highlightIssues = true
    } = options;

    try {
      // Convert data to dataset format
      const conversionResult = this.converter.preview(data, { 
        format: format as any,
        options: {}
      }, {
        maxRows,
        inferTypes: showTypes,
        detectNulls: true
      });

      if (!conversionResult.success || !conversionResult.dataset) {
        return {
          success: false,
          preview: {
            columns: [],
            rows: [],
            totalRows: 0,
            totalColumns: 0
          },
          errors: conversionResult.errors.map(err => 
            this.errorFormatter.formatError(new Error(err))
          ),
          warnings: conversionResult.warnings.map(warn => 
            this.errorFormatter.createWarning(warn)
          )
        };
      }

      return this.previewFromDataset(conversionResult.dataset, options);

    } catch (error) {
      return {
        success: false,
        preview: {
          columns: [],
          rows: [],
          totalRows: 0,
          totalColumns: 0
        },
        errors: [this.errorFormatter.formatError(error as Error)],
        warnings: []
      };
    }
  }

  /**
   * Generate preview from Dataset
   */
  previewFromDataset(
    dataset: Dataset, 
    options: DataPreviewOptions = {}
  ): DataPreviewResult {
    const {
      maxRows = 100,
      maxColumns = 50,
      showStatistics = true,
      highlightIssues = true
    } = options;

    const errors: FrontendError[] = [];
    const warnings: FrontendError[] = [];

    // Limit columns and rows for preview
    const previewColumns = dataset.columns.slice(0, maxColumns);
    const previewRows = dataset.rows.slice(0, maxRows).map(row => {
      const previewRow: Record<string, any> = {};
      previewColumns.forEach(col => {
        previewRow[col] = row[col];
      });
      return previewRow;
    });

    // Generate statistics if requested
    let statistics: ColumnStatistics[] | undefined;
    if (showStatistics) {
      statistics = this.generateColumnStatistics(dataset, previewColumns, highlightIssues);
      
      // Add warnings for issues found
      if (highlightIssues) {
        statistics.forEach(stat => {
          stat.issues.forEach(issue => {
            warnings.push(this.errorFormatter.createWarning(
              `Column "${stat.name}": ${issue}`
            ));
          });
        });
      }
    }

    // Add warnings for truncated data
    if (dataset.columns.length > maxColumns) {
      warnings.push(this.errorFormatter.createWarning(
        `Preview shows only ${maxColumns} of ${dataset.columns.length} columns`
      ));
    }

    if (dataset.rows.length > maxRows) {
      warnings.push(this.errorFormatter.createWarning(
        `Preview shows only ${maxRows} of ${dataset.rows.length} rows`
      ));
    }

    return {
      success: true,
      preview: {
        columns: previewColumns,
        rows: previewRows,
        statistics,
        totalRows: dataset.rows.length,
        totalColumns: dataset.columns.length
      },
      errors,
      warnings
    };
  }

  /**
   * Validate dataset for common issues
   */
  validateDataset(dataset: Dataset): {
    valid: boolean;
    errors: FrontendError[];
    warnings: FrontendError[];
    suggestions: string[];
  } {
    const errors: FrontendError[] = [];
    const warnings: FrontendError[] = [];
    const suggestions: string[] = [];

    // Check for empty dataset
    if (dataset.rows.length === 0) {
      warnings.push(this.errorFormatter.createWarning('Dataset is empty'));
      suggestions.push('Ensure your data source contains records');
    }

    // Check for missing columns
    if (dataset.columns.length === 0) {
      errors.push(this.errorFormatter.formatError(
        new Error('Dataset has no columns defined')
      ));
      suggestions.push('Define column names for your data');
    }

    // Check for column consistency
    if (dataset.rows.length > 0) {
      const firstRowKeys = Object.keys(dataset.rows[0]);
      const missingColumns = dataset.columns.filter(col => !firstRowKeys.includes(col));
      const extraColumns = firstRowKeys.filter(col => !dataset.columns.includes(col));

      if (missingColumns.length > 0) {
        warnings.push(this.errorFormatter.createWarning(
          `Some rows are missing columns: ${missingColumns.join(', ')}`
        ));
        suggestions.push('Ensure all rows have the same column structure');
      }

      if (extraColumns.length > 0) {
        warnings.push(this.errorFormatter.createWarning(
          `Some rows have extra columns: ${extraColumns.join(', ')}`
        ));
        suggestions.push('Remove extra columns or add them to the column definition');
      }
    }

    // Check for duplicate column names
    const duplicateColumns = dataset.columns.filter((col, index) => 
      dataset.columns.indexOf(col) !== index
    );
    
    if (duplicateColumns.length > 0) {
      errors.push(this.errorFormatter.formatError(
        new Error(`Duplicate column names found: ${duplicateColumns.join(', ')}`)
      ));
      suggestions.push('Ensure all column names are unique');
    }

    // Check for very large datasets
    if (dataset.rows.length > 10000) {
      warnings.push(this.errorFormatter.createWarning(
        `Large dataset detected (${dataset.rows.length} rows). Consider using streaming processing.`
      ));
      suggestions.push('Use data sampling or streaming for better performance');
    }

    if (dataset.columns.length > 100) {
      warnings.push(this.errorFormatter.createWarning(
        `Wide dataset detected (${dataset.columns.length} columns). Consider selecting only needed columns.`
      ));
      suggestions.push('Select only the columns you need for processing');
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      suggestions
    };
  }

  /**
   * Generate column statistics
   */
  private generateColumnStatistics(
    dataset: Dataset, 
    columns: string[], 
    detectIssues: boolean
  ): ColumnStatistics[] {
    return columns.map(colName => {
      const values = dataset.rows.map(row => row[colName]);
      const nonNullValues = values.filter(v => v !== null && v !== undefined);
      const uniqueValues = [...new Set(nonNullValues)];
      
      const stat: ColumnStatistics = {
        name: colName,
        type: this.inferColumnType(nonNullValues),
        totalValues: values.length,
        nullValues: values.length - nonNullValues.length,
        uniqueValues: uniqueValues.length,
        sampleValues: uniqueValues.slice(0, 5),
        issues: []
      };

      // Calculate numeric statistics
      if (stat.type === 'number') {
        const numericValues = nonNullValues.filter(v => typeof v === 'number');
        if (numericValues.length > 0) {
          stat.min = Math.min(...numericValues);
          stat.max = Math.max(...numericValues);
          stat.mean = numericValues.reduce((sum, val) => sum + val, 0) / numericValues.length;
        }
      }

      // Find mode (most common value)
      if (nonNullValues.length > 0) {
        const frequency: Record<string, number> = {};
        nonNullValues.forEach(val => {
          const key = String(val);
          frequency[key] = (frequency[key] || 0) + 1;
        });
        
        const maxFreq = Math.max(...Object.values(frequency));
        const modes = Object.keys(frequency).filter(key => frequency[key] === maxFreq);
        stat.mode = modes.length === 1 ? modes[0] : modes;
      }

      // Detect issues
      if (detectIssues) {
        this.detectColumnIssues(stat, values);
      }

      return stat;
    });
  }

  /**
   * Infer column data type
   */
  private inferColumnType(values: any[]): string {
    if (values.length === 0) return 'unknown';
    
    const types = [...new Set(values.map(v => typeof v))];
    
    if (types.length === 1) {
      return types[0];
    } else if (types.every(t => t === 'number' || t === 'string')) {
      return 'mixed';
    } else {
      return 'mixed';
    }
  }

  /**
   * Detect common data quality issues
   */
  private detectColumnIssues(stat: ColumnStatistics, values: any[]): void {
    // High null percentage
    const nullPercentage = (stat.nullValues / stat.totalValues) * 100;
    if (nullPercentage > 50) {
      stat.issues.push(`High null percentage (${nullPercentage.toFixed(1)}%)`);
    }

    // Low cardinality (too few unique values)
    const cardinality = stat.uniqueValues / stat.totalValues;
    if (cardinality < 0.01 && stat.totalValues > 100) {
      stat.issues.push('Very low cardinality - mostly duplicate values');
    }

    // High cardinality (too many unique values)
    if (cardinality > 0.95 && stat.totalValues > 10) {
      stat.issues.push('Very high cardinality - mostly unique values');
    }

    // Inconsistent data types
    const nonNullValues = values.filter(v => v !== null && v !== undefined);
    const types = [...new Set(nonNullValues.map(v => typeof v))];
    if (types.length > 1) {
      stat.issues.push(`Mixed data types: ${types.join(', ')}`);
    }

    // Potential encoding issues
    if (stat.type === 'string') {
      const stringValues = nonNullValues.filter(v => typeof v === 'string');
      const hasEncodingIssues = stringValues.some(str => 
        str.includes('�') || str.includes('\ufffd')
      );
      
      if (hasEncodingIssues) {
        stat.issues.push('Potential character encoding issues detected');
      }
    }

    // Outliers for numeric columns
    if (stat.type === 'number' && stat.min !== undefined && stat.max !== undefined && stat.mean !== undefined) {
      const range = stat.max - stat.min;
      const numericValues = nonNullValues.filter(v => typeof v === 'number');
      
      if (range > 0) {
        const outliers = numericValues.filter(val => {
          const zScore = Math.abs((val - stat.mean!) / (range / 4)); // Rough std dev approximation
          return zScore > 3;
        });
        
        if (outliers.length > 0) {
          stat.issues.push(`${outliers.length} potential outliers detected`);
        }
      }
    }
  }

  /**
   * Get data quality score
   */
  getDataQualityScore(dataset: Dataset): {
    score: number;
    breakdown: {
      completeness: number;
      consistency: number;
      validity: number;
      uniqueness: number;
    };
    recommendations: string[];
  } {
    const stats = this.generateColumnStatistics(dataset, dataset.columns, true);
    const recommendations: string[] = [];
    
    // Completeness: percentage of non-null values
    const totalCells = dataset.rows.length * dataset.columns.length;
    const nullCells = stats.reduce((sum, stat) => sum + stat.nullValues, 0);
    const completeness = totalCells > 0 ? ((totalCells - nullCells) / totalCells) * 100 : 100;
    
    // Consistency: percentage of columns with consistent data types
    const consistentColumns = stats.filter(stat => stat.issues.length === 0).length;
    const consistency = dataset.columns.length > 0 ? (consistentColumns / dataset.columns.length) * 100 : 100;
    
    // Validity: based on detected issues
    const totalIssues = stats.reduce((sum, stat) => sum + stat.issues.length, 0);
    const validity = Math.max(0, 100 - (totalIssues * 10)); // Deduct 10 points per issue
    
    // Uniqueness: average cardinality across columns
    const avgCardinality = stats.length > 0 
      ? stats.reduce((sum, stat) => sum + (stat.uniqueValues / stat.totalValues), 0) / stats.length
      : 1;
    const uniqueness = Math.min(100, avgCardinality * 100);
    
    // Overall score
    const score = (completeness + consistency + validity + uniqueness) / 4;
    
    // Generate recommendations
    if (completeness < 90) {
      recommendations.push('Address missing data issues');
    }
    if (consistency < 80) {
      recommendations.push('Fix data type inconsistencies');
    }
    if (validity < 70) {
      recommendations.push('Resolve data quality issues');
    }
    if (uniqueness < 50) {
      recommendations.push('Review data for appropriate level of detail');
    }
    
    return {
      score: Math.round(score),
      breakdown: {
        completeness: Math.round(completeness),
        consistency: Math.round(consistency),
        validity: Math.round(validity),
        uniqueness: Math.round(uniqueness)
      },
      recommendations
    };
  }
}