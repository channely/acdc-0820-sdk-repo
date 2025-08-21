# Custom Operators Guide

Learn how to create, register, and manage custom operators to extend the JSON Data Processor SDK functionality.

## Overview

Custom operators allow you to extend the SDK with domain-specific data processing logic. They follow the same interface as built-in operators and can be seamlessly integrated into workflows.

## Creating Custom Operators

### 1. Basic Operator Structure

```typescript
import { Operator, Dataset } from 'json-data-processor-sdk';

const customOperator: Operator<Dataset, Dataset> = {
  name: 'customTransform',
  description: 'Custom data transformation operator',
  inputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  outputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  execute: (input: Dataset, params?: any) => {
    // Your transformation logic here
    return {
      columns: input.columns,
      rows: input.rows.map(row => ({
        ...row,
        processed: true,
        timestamp: new Date().toISOString()
      }))
    };
  }
};
```

### 2. Parameterized Operators

```typescript
interface TextProcessingParams {
  operation: 'uppercase' | 'lowercase' | 'capitalize' | 'trim';
  columns: string[];
  preserveOriginal?: boolean;
}

const textProcessor: Operator<Dataset, Dataset> = {
  name: 'textProcessor',
  description: 'Process text data in specified columns',
  inputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  outputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  execute: (input: Dataset, params: TextProcessingParams) => {
    const { operation, columns, preserveOriginal = false } = params;
    
    const processText = (text: string): string => {
      switch (operation) {
        case 'uppercase':
          return text.toUpperCase();
        case 'lowercase':
          return text.toLowerCase();
        case 'capitalize':
          return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
        case 'trim':
          return text.trim();
        default:
          return text;
      }
    };
    
    const newColumns = preserveOriginal 
      ? [...input.columns, ...columns.map(col => `${col}_processed`)]
      : input.columns;
    
    const processedRows = input.rows.map(row => {
      const newRow = { ...row };
      
      columns.forEach(column => {
        if (row[column] && typeof row[column] === 'string') {
          if (preserveOriginal) {
            newRow[`${column}_processed`] = processText(row[column]);
          } else {
            newRow[column] = processText(row[column]);
          }
        }
      });
      
      return newRow;
    });
    
    return {
      columns: newColumns,
      rows: processedRows
    };
  }
};
```

### 3. Multi-Input Operators

```typescript
interface DataComparisonParams {
  compareColumns: string[];
  outputColumn: string;
  comparisonType: 'difference' | 'ratio' | 'percentage';
}

const dataComparison: Operator<[Dataset, Dataset], Dataset> = {
  name: 'dataComparison',
  description: 'Compare data between two datasets',
  inputSchema: {
    type: 'array',
    items: [
      {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array' }
        },
        required: ['columns', 'rows']
      },
      {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array' }
        },
        required: ['columns', 'rows']
      }
    ]
  },
  outputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  execute: ([dataset1, dataset2]: [Dataset, Dataset], params: DataComparisonParams) => {
    const { compareColumns, outputColumn, comparisonType } = params;
    
    // Create a map for quick lookup of dataset2 rows
    const dataset2Map = new Map();
    dataset2.rows.forEach(row => {
      const key = compareColumns.map(col => row[col]).join('|');
      dataset2Map.set(key, row);
    });
    
    const resultColumns = [...dataset1.columns, outputColumn];
    const resultRows = dataset1.rows.map(row1 => {
      const key = compareColumns.map(col => row1[col]).join('|');
      const row2 = dataset2Map.get(key);
      
      let comparisonValue = null;
      
      if (row2) {
        const value1 = parseFloat(row1[compareColumns[0]]) || 0;
        const value2 = parseFloat(row2[compareColumns[0]]) || 0;
        
        switch (comparisonType) {
          case 'difference':
            comparisonValue = value1 - value2;
            break;
          case 'ratio':
            comparisonValue = value2 !== 0 ? value1 / value2 : null;
            break;
          case 'percentage':
            comparisonValue = value2 !== 0 ? ((value1 - value2) / value2) * 100 : null;
            break;
        }
      }
      
      return {
        ...row1,
        [outputColumn]: comparisonValue
      };
    });
    
    return {
      columns: resultColumns,
      rows: resultRows
    };
  }
};
```

## Advanced Operator Patterns

### 1. Async Operators

```typescript
interface APICallParams {
  endpoint: string;
  method: 'GET' | 'POST';
  headers?: Record<string, string>;
  bodyColumn?: string;
  responseColumn: string;
}

const apiCallOperator: Operator<Dataset, Dataset> = {
  name: 'apiCall',
  description: 'Make API calls for each row in the dataset',
  inputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  outputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  execute: async (input: Dataset, params: APICallParams) => {
    const { endpoint, method, headers = {}, bodyColumn, responseColumn } = params;
    
    const resultColumns = [...input.columns, responseColumn];
    
    // Process rows with concurrency limit
    const concurrencyLimit = 5;
    const results = [];
    
    for (let i = 0; i < input.rows.length; i += concurrencyLimit) {
      const batch = input.rows.slice(i, i + concurrencyLimit);
      
      const batchPromises = batch.map(async (row) => {
        try {
          const requestOptions: RequestInit = {
            method,
            headers: {
              'Content-Type': 'application/json',
              ...headers
            }
          };
          
          if (method === 'POST' && bodyColumn && row[bodyColumn]) {
            requestOptions.body = JSON.stringify(row[bodyColumn]);
          }
          
          const response = await fetch(endpoint, requestOptions);
          const responseData = await response.json();
          
          return {
            ...row,
            [responseColumn]: responseData
          };
        } catch (error) {
          return {
            ...row,
            [responseColumn]: { error: error.message }
          };
        }
      });
      
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
    }
    
    return {
      columns: resultColumns,
      rows: results
    };
  }
};
```

### 2. Stateful Operators

```typescript
interface RunningAverageParams {
  valueColumn: string;
  windowSize: number;
  outputColumn: string;
}

class RunningAverageOperator {
  private history: number[] = [];
  
  create(): Operator<Dataset, Dataset> {
    return {
      name: 'runningAverage',
      description: 'Calculate running average with specified window size',
      inputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array' }
        },
        required: ['columns', 'rows']
      },
      outputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array' }
        },
        required: ['columns', 'rows']
      },
      execute: (input: Dataset, params: RunningAverageParams) => {
        const { valueColumn, windowSize, outputColumn } = params;
        
        const resultColumns = [...input.columns, outputColumn];
        const resultRows = input.rows.map(row => {
          const value = parseFloat(row[valueColumn]) || 0;
          this.history.push(value);
          
          // Keep only the last windowSize values
          if (this.history.length > windowSize) {
            this.history.shift();
          }
          
          // Calculate average
          const average = this.history.reduce((sum, val) => sum + val, 0) / this.history.length;
          
          return {
            ...row,
            [outputColumn]: average
          };
        });
        
        return {
          columns: resultColumns,
          rows: resultRows
        };
      }
    };
  }
  
  reset() {
    this.history = [];
  }
}
```

### 3. Validation and Error Handling

```typescript
import { ValidationError } from 'json-data-processor-sdk';

const validatedOperator: Operator<Dataset, Dataset> = {
  name: 'validatedTransform',
  description: 'Transform data with comprehensive validation',
  inputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  outputSchema: {
    type: 'object',
    properties: {
      columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array' }
    },
    required: ['columns', 'rows']
  },
  execute: (input: Dataset, params: any) => {
    // Validate parameters
    if (!params.targetColumn) {
      throw new ValidationError(
        'Target column is required',
        'targetColumn',
        'string',
        params.targetColumn
      );
    }
    
    if (!input.columns.includes(params.targetColumn)) {
      throw new ValidationError(
        `Column '${params.targetColumn}' not found in dataset`,
        'targetColumn',
        'existing column name',
        params.targetColumn
      );
    }
    
    // Validate data types
    const invalidRows = input.rows.filter(row => 
      typeof row[params.targetColumn] !== 'number'
    );
    
    if (invalidRows.length > 0) {
      throw new ValidationError(
        `Column '${params.targetColumn}' contains non-numeric values`,
        'data',
        'numeric values',
        invalidRows.length
      );
    }
    
    try {
      // Perform transformation
      const resultRows = input.rows.map(row => ({
        ...row,
        [params.targetColumn]: row[params.targetColumn] * 2
      }));
      
      return {
        columns: input.columns,
        rows: resultRows
      };
    } catch (error) {
      throw new Error(`Transformation failed: ${error.message}`);
    }
  }
};
```

## Operator Registration and Management

### 1. Basic Registration

```typescript
import { OperatorRegistry } from 'json-data-processor-sdk';

const registry = new OperatorRegistry();

// Register custom operators
registry.register('textProcessor', textProcessor);
registry.register('dataComparison', dataComparison);
registry.register('apiCall', apiCallOperator);

// Register stateful operator
const runningAvgOperator = new RunningAverageOperator();
registry.register('runningAverage', runningAvgOperator.create());
```

### 2. Plugin-based Registration

```typescript
// custom-operators-plugin.ts
export default {
  name: 'custom-operators',
  version: '1.0.0',
  operators: [
    textProcessor,
    dataComparison,
    apiCallOperator
  ],
  metadata: {
    author: 'Your Team',
    description: 'Custom operators for specific business logic',
    tags: ['text', 'api', 'comparison']
  }
};

// Load plugin
import { PluginManager } from 'json-data-processor-sdk';

const pluginManager = new PluginManager(registry);
await pluginManager.loadPlugin('./custom-operators-plugin');
```

### 3. Dynamic Registration

```typescript
// Register operators from configuration
const operatorConfigs = [
  {
    name: 'customFilter',
    module: './operators/custom-filter',
    enabled: true
  },
  {
    name: 'dataEnrichment',
    module: './operators/data-enrichment',
    enabled: process.env.NODE_ENV === 'production'
  }
];

for (const config of operatorConfigs) {
  if (config.enabled) {
    const operatorModule = await import(config.module);
    registry.register(config.name, operatorModule.default);
  }
}
```

## Testing Custom Operators

### 1. Unit Tests

```typescript
import { textProcessor } from './text-processor';

describe('TextProcessor Operator', () => {
  const sampleData = {
    columns: ['name', 'description'],
    rows: [
      { name: 'alice', description: '  Software Engineer  ' },
      { name: 'bob', description: 'product manager' }
    ]
  };

  it('should convert text to uppercase', () => {
    const result = textProcessor.execute(sampleData, {
      operation: 'uppercase',
      columns: ['name', 'description']
    });

    expect(result.rows[0].name).toBe('ALICE');
    expect(result.rows[0].description).toBe('  SOFTWARE ENGINEER  ');
  });

  it('should trim whitespace', () => {
    const result = textProcessor.execute(sampleData, {
      operation: 'trim',
      columns: ['description']
    });

    expect(result.rows[0].description).toBe('Software Engineer');
  });

  it('should preserve original columns when requested', () => {
    const result = textProcessor.execute(sampleData, {
      operation: 'uppercase',
      columns: ['name'],
      preserveOriginal: true
    });

    expect(result.columns).toContain('name');
    expect(result.columns).toContain('name_processed');
    expect(result.rows[0].name).toBe('alice');
    expect(result.rows[0].name_processed).toBe('ALICE');
  });
});
```

### 2. Integration Tests

```typescript
import { ExecutionEngine, OperatorRegistry } from 'json-data-processor-sdk';

describe('Custom Operator Integration', () => {
  let registry: OperatorRegistry;
  let engine: ExecutionEngine;

  beforeEach(() => {
    registry = new OperatorRegistry();
    registry.register('textProcessor', textProcessor);
    engine = new ExecutionEngine(registry);
  });

  it('should work in workflow', async () => {
    const workflow = {
      nodes: [
        {
          id: 'input1',
          type: 'input',
          operator: 'input',
          params: {},
          inputs: [],
          outputs: ['data']
        },
        {
          id: 'process1',
          type: 'textProcessor',
          operator: 'textProcessor',
          params: {
            operation: 'capitalize',
            columns: ['name']
          },
          inputs: ['data'],
          outputs: ['processed']
        }
      ],
      edges: [
        { from: 'input1', to: 'process1', fromPort: 'data', toPort: 'data' }
      ]
    };

    const result = await engine.execute(workflow, {
      input1: sampleData
    });

    expect(result.rows[0].name).toBe('Alice');
  });
});
```

### 3. Performance Tests

```typescript
describe('Custom Operator Performance', () => {
  it('should handle large datasets efficiently', () => {
    const largeDataset = {
      columns: ['text'],
      rows: Array(10000).fill(null).map((_, i) => ({
        text: `sample text ${i}`
      }))
    };

    const startTime = performance.now();
    
    const result = textProcessor.execute(largeDataset, {
      operation: 'uppercase',
      columns: ['text']
    });
    
    const endTime = performance.now();
    const duration = endTime - startTime;

    expect(result.rows).toHaveLength(10000);
    expect(duration).toBeLessThan(1000); // Should complete within 1 second
  });
});
```

## Best Practices

### 1. Operator Design Principles

```typescript
// ✅ Good: Pure function, immutable data
const goodOperator: Operator<Dataset, Dataset> = {
  name: 'goodExample',
  description: 'Well-designed operator',
  // ... schemas
  execute: (input: Dataset, params: any) => {
    // Don't modify input
    return {
      columns: [...input.columns, 'new_column'],
      rows: input.rows.map(row => ({
        ...row,
        new_column: processValue(row.value)
      }))
    };
  }
};

// ❌ Bad: Mutates input data
const badOperator: Operator<Dataset, Dataset> = {
  name: 'badExample',
  description: 'Poorly designed operator',
  // ... schemas
  execute: (input: Dataset, params: any) => {
    // Don't do this - mutates input
    input.rows.forEach(row => {
      row.new_column = processValue(row.value);
    });
    input.columns.push('new_column');
    return input;
  }
};
```

### 2. Error Handling

```typescript
const robustOperator: Operator<Dataset, Dataset> = {
  name: 'robustOperator',
  description: 'Operator with proper error handling',
  // ... schemas
  execute: (input: Dataset, params: any) => {
    try {
      // Validate inputs
      if (!params.column || !input.columns.includes(params.column)) {
        throw new ValidationError(
          'Invalid column specified',
          'column',
          'existing column name',
          params.column
        );
      }

      // Process data with error recovery
      const processedRows = input.rows.map((row, index) => {
        try {
          return {
            ...row,
            processed: processValue(row[params.column])
          };
        } catch (error) {
          // Log error but continue processing
          console.warn(`Error processing row ${index}:`, error.message);
          return {
            ...row,
            processed: null,
            error: error.message
          };
        }
      });

      return {
        columns: [...input.columns, 'processed', 'error'],
        rows: processedRows
      };
    } catch (error) {
      // Re-throw validation errors
      if (error instanceof ValidationError) {
        throw error;
      }
      
      // Wrap other errors
      throw new Error(`Operator execution failed: ${error.message}`);
    }
  }
};
```

### 3. Performance Optimization

```typescript
const optimizedOperator: Operator<Dataset, Dataset> = {
  name: 'optimizedOperator',
  description: 'Performance-optimized operator',
  // ... schemas
  execute: (input: Dataset, params: any) => {
    // Pre-compute expensive operations
    const columnIndex = input.columns.indexOf(params.column);
    const processor = createProcessor(params.operation);
    
    // Use efficient array methods
    const processedRows = input.rows.map(row => {
      // Direct property access is faster than dynamic lookup
      const value = row[input.columns[columnIndex]];
      return {
        ...row,
        processed: processor(value)
      };
    });
    
    return {
      columns: [...input.columns, 'processed'],
      rows: processedRows
    };
  }
};
```

### 4. Documentation and Metadata

```typescript
const wellDocumentedOperator: Operator<Dataset, Dataset> = {
  name: 'wellDocumented',
  description: 'A well-documented operator with comprehensive metadata',
  inputSchema: {
    type: 'object',
    properties: {
      columns: { 
        type: 'array', 
        items: { type: 'string' },
        description: 'Column names in the dataset'
      },
      rows: { 
        type: 'array',
        description: 'Data rows as objects'
      }
    },
    required: ['columns', 'rows']
  },
  outputSchema: {
    type: 'object',
    properties: {
      columns: { 
        type: 'array', 
        items: { type: 'string' },
        description: 'Column names including processed columns'
      },
      rows: { 
        type: 'array',
        description: 'Processed data rows'
      }
    },
    required: ['columns', 'rows']
  },
  execute: (input: Dataset, params: any) => {
    // Implementation with inline documentation
    // ...
  }
};

// Add metadata when registering
registry.register('wellDocumented', wellDocumentedOperator, {
  metadata: {
    version: '1.2.0',
    author: 'Data Team',
    tags: ['transformation', 'text', 'utility'],
    examples: [
      {
        title: 'Basic text transformation',
        description: 'Transform text data to uppercase',
        input: {
          columns: ['name'],
          rows: [{ name: 'alice' }]
        },
        parameters: {
          operation: 'uppercase',
          columns: ['name']
        },
        output: {
          columns: ['name'],
          rows: [{ name: 'ALICE' }]
        }
      }
    ],
    documentation: 'https://docs.example.com/operators/well-documented'
  }
});
```

## Troubleshooting

### Common Issues

1. **Schema Validation Errors**
   ```typescript
   // Ensure schemas match actual input/output structure
   const schema = {
     type: 'object',
     properties: {
       columns: { type: 'array', items: { type: 'string' } },
       rows: { type: 'array' }
     },
     required: ['columns', 'rows'],
     additionalProperties: false // Be explicit about additional properties
   };
   ```

2. **Memory Leaks in Stateful Operators**
   ```typescript
   // Implement cleanup methods
   class StatefulOperator {
     private cache = new Map();
     
     cleanup() {
       this.cache.clear();
     }
   }
   ```

3. **Async Operation Handling**
   ```typescript
   // Properly handle async operations
   execute: async (input: Dataset, params: any) => {
     try {
       const results = await Promise.all(
         input.rows.map(row => processRowAsync(row))
       );
       return { columns: input.columns, rows: results };
     } catch (error) {
       throw new Error(`Async operation failed: ${error.message}`);
     }
   }
   ```

### Debugging Tips

1. **Enable Debug Logging**
   ```typescript
   const debugOperator: Operator<Dataset, Dataset> = {
     // ... other properties
     execute: (input: Dataset, params: any) => {
       console.log('Input:', JSON.stringify(input, null, 2));
       console.log('Params:', JSON.stringify(params, null, 2));
       
       const result = processData(input, params);
       
       console.log('Output:', JSON.stringify(result, null, 2));
       return result;
     }
   };
   ```

2. **Validate Intermediate Results**
   ```typescript
   execute: (input: Dataset, params: any) => {
     const intermediate = processStep1(input, params);
     
     // Validate intermediate result
     if (!isValidDataset(intermediate)) {
       throw new Error('Invalid intermediate result');
     }
     
     return processStep2(intermediate, params);
   }
   ```

3. **Use Type Guards**
   ```typescript
   function isValidDataset(value: any): value is Dataset {
     return value && 
            Array.isArray(value.columns) &&
            Array.isArray(value.rows) &&
            value.columns.every((col: any) => typeof col === 'string');
   }
   ```