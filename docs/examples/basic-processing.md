# Basic Data Processing Examples

Simple examples demonstrating core operator usage.

## Sample Data

Throughout these examples, we'll use this sample dataset:

```typescript
import { Dataset } from 'json-data-processor-sdk';

const salesData: Dataset = {
  columns: ['id', 'date', 'product', 'category', 'amount', 'region', 'salesperson'],
  rows: [
    { id: 1, date: '2024-01-15', product: 'Laptop Pro', category: 'Electronics', amount: 1299, region: 'North', salesperson: 'Alice' },
    { id: 2, date: '2024-01-16', product: 'Wireless Mouse', category: 'Electronics', amount: 29, region: 'South', salesperson: 'Bob' },
    { id: 3, date: '2024-01-17', product: 'Office Chair', category: 'Furniture', amount: 199, region: 'North', salesperson: 'Alice' },
    { id: 4, date: '2024-01-18', product: 'Standing Desk', category: 'Furniture', amount: 399, region: 'East', salesperson: 'Charlie' },
    { id: 5, date: '2024-01-19', product: 'Smartphone', category: 'Electronics', amount: 699, region: 'South', salesperson: 'Bob' },
    { id: 6, date: '2024-01-20', product: 'Tablet', category: 'Electronics', amount: 449, region: 'West', salesperson: 'Diana' },
    { id: 7, date: '2024-01-21', product: 'Bookshelf', category: 'Furniture', amount: 149, region: 'North', salesperson: 'Alice' },
    { id: 8, date: '2024-01-22', product: 'Monitor', category: 'Electronics', amount: 299, region: 'East', salesperson: 'Charlie' }
  ]
};
```

## Filtering Data

### Basic Filtering

```typescript
import { filter } from 'json-data-processor-sdk';

// Filter electronics products
const electronics = filter.execute(salesData, {
  column: 'category',
  operator: 'eq',
  value: 'Electronics'
});

console.log(`Found ${electronics.rows.length} electronics products`);
// Output: Found 5 electronics products
```

### Numeric Filtering

```typescript
// Filter high-value sales (> $500)
const highValueSales = filter.execute(salesData, {
  column: 'amount',
  operator: 'gt',
  value: 500
});

console.log('High-value sales:', highValueSales.rows.map(r => r.product));
// Output: ['Laptop Pro', 'Smartphone']
```

### String Filtering

```typescript
// Filter products containing "Pro"
const proProducts = filter.execute(salesData, {
  column: 'product',
  operator: 'contains',
  value: 'Pro'
});

// Filter products starting with "Office"
const officeProducts = filter.execute(salesData, {
  column: 'product',
  operator: 'startsWith',
  value: 'Office'
});
```

### Complex Filtering

```typescript
// Filter electronics over $200 in North region
const complexFilter = filter.execute(salesData, {
  column: 'category',
  operator: 'eq',
  value: 'Electronics',
  conditions: [
    { column: 'amount', operator: 'gt', value: 200 },
    { column: 'region', operator: 'eq', value: 'North' }
  ],
  logic: 'and'
});
```

## Sorting Data

### Simple Sorting

```typescript
import { sort } from 'json-data-processor-sdk';

// Sort by amount (ascending)
const sortedByAmount = sort.execute(salesData, {
  by: 'amount'
});

// Sort by amount (descending)
const sortedByAmountDesc = sort.execute(salesData, {
  by: [{ column: 'amount', direction: 'desc' }]
});

console.log('Top sale:', sortedByAmountDesc.rows[0]);
// Output: { id: 1, product: 'Laptop Pro', amount: 1299, ... }
```

### Multi-column Sorting

```typescript
// Sort by region, then by amount (descending)
const multiSort = sort.execute(salesData, {
  by: [
    { column: 'region', direction: 'asc' },
    { column: 'amount', direction: 'desc' }
  ]
});

console.log('Sorted data:', multiSort.rows.map(r => `${r.region}: $${r.amount}`));
```

## Grouping and Aggregation

### Basic Grouping

```typescript
import { group } from 'json-data-processor-sdk';

// Group by category and sum amounts
const categoryTotals = group.execute(salesData, {
  by: 'category',
  aggregations: [
    { column: 'amount', function: 'sum', alias: 'total_amount' },
    { column: 'id', function: 'count', alias: 'product_count' }
  ]
});

console.log('Category totals:', categoryTotals.rows);
// Output: [
//   { category: 'Electronics', total_amount: 2775, product_count: 5 },
//   { category: 'Furniture', total_amount: 747, product_count: 3 }
// ]
```

### Multiple Aggregations

```typescript
// Group by region with multiple aggregations
const regionStats = group.execute(salesData, {
  by: 'region',
  aggregations: [
    { column: 'amount', function: 'sum', alias: 'total_sales' },
    { column: 'amount', function: 'avg', alias: 'avg_sale' },
    { column: 'amount', function: 'max', alias: 'max_sale' },
    { column: 'amount', function: 'min', alias: 'min_sale' },
    { column: 'id', function: 'count', alias: 'num_sales' }
  ]
});

console.log('Region statistics:', regionStats.rows);
```

### Multi-level Grouping

```typescript
// Group by region and category
const multiGroup = group.execute(salesData, {
  by: ['region', 'category'],
  aggregations: [
    { column: 'amount', function: 'sum', alias: 'total' },
    { column: 'id', function: 'count', alias: 'count' }
  ]
});
```

## Data Slicing

### Index-based Slicing

```typescript
import { slice } from 'json-data-processor-sdk';

// Get first 3 rows
const first3 = slice.execute([salesData, []], {
  start: 0,
  end: 3
});

// Get last 2 rows
const last2 = slice.execute([salesData, []], {
  start: -2
});

// Get every other row
const everyOther = slice.execute([salesData, []], {
  start: 0,
  step: 2
});

console.log('Every other row:', everyOther.rows.map(r => r.product));
```

### Specific Index Selection

```typescript
// Select specific rows by index
const specificRows = slice.execute([salesData, [0, 2, 4, 6]], {});

console.log('Selected products:', specificRows.rows.map(r => r.product));
// Output: ['Laptop Pro', 'Office Chair', 'Smartphone', 'Tablet']
```

## Column Operations

### Renaming Columns

```typescript
import { renameColumns } from 'json-data-processor-sdk';

// Rename columns for better readability
const renamed = renameColumns.execute(salesData, {
  mapping: {
    'id': 'sale_id',
    'amount': 'sale_amount',
    'salesperson': 'sales_rep'
  }
});

console.log('New columns:', renamed.columns);
// Output: ['sale_id', 'date', 'product', 'category', 'sale_amount', 'region', 'sales_rep']
```

## Custom Transformations

### Adding Calculated Fields

```typescript
import { javascript } from 'json-data-processor-sdk';

// Add calculated fields
const enhanced = javascript.execute([salesData], {
  code: `
    const enhanced = input1.rows.map(row => ({
      ...row,
      // Add commission (5% of amount)
      commission: Math.round(row.amount * 0.05 * 100) / 100,
      // Add quarter
      quarter: 'Q' + Math.ceil(new Date(row.date).getMonth() / 3),
      // Add price category
      price_category: row.amount > 500 ? 'Premium' : 
                     row.amount > 200 ? 'Standard' : 'Budget',
      // Add full description
      description: row.product + ' (' + row.category + ')'
    }));
    
    return {
      columns: [...input1.columns, 'commission', 'quarter', 'price_category', 'description'],
      rows: enhanced
    };
  `,
  inputNames: ['input1'],
  outputType: 'dataset'
});

console.log('Enhanced data sample:', enhanced.rows[0]);
```

### Data Validation

```typescript
// Validate and clean data
const validated = javascript.execute([salesData], {
  code: `
    const cleaned = input1.rows
      .filter(row => row.amount > 0) // Remove invalid amounts
      .map(row => ({
        ...row,
        // Normalize region names
        region: row.region.charAt(0).toUpperCase() + row.region.slice(1).toLowerCase(),
        // Ensure product names are trimmed
        product: row.product.trim(),
        // Round amounts to 2 decimal places
        amount: Math.round(row.amount * 100) / 100
      }));
    
    return {
      columns: input1.columns,
      rows: cleaned
    };
  `,
  inputNames: ['input1'],
  outputType: 'dataset'
});
```

## Chaining Operations

### Sequential Processing

```typescript
// Chain multiple operations
const processedData = renameColumns.execute(
  sort.execute(
    filter.execute(salesData, {
      column: 'amount',
      operator: 'gt',
      value: 100
    }),
    { by: [{ column: 'amount', direction: 'desc' }] }
  ),
  {
    mapping: {
      'amount': 'sale_amount',
      'salesperson': 'sales_rep'
    }
  }
);

console.log('Processed data:', processedData.rows.slice(0, 3));
```

### Functional Composition

```typescript
// Create reusable processing functions
const filterHighValue = (data: Dataset) => filter.execute(data, {
  column: 'amount',
  operator: 'gt',
  value: 200
});

const sortByAmount = (data: Dataset) => sort.execute(data, {
  by: [{ column: 'amount', direction: 'desc' }]
});

const addCommission = (data: Dataset) => javascript.execute([data], {
  code: `
    return {
      columns: [...input1.columns, 'commission'],
      rows: input1.rows.map(row => ({
        ...row,
        commission: Math.round(row.amount * 0.05 * 100) / 100
      }))
    };
  `,
  inputNames: ['input1'],
  outputType: 'dataset'
});

// Compose the pipeline
const pipeline = (data: Dataset) => 
  addCommission(sortByAmount(filterHighValue(data)));

const result = pipeline(salesData);
console.log('Pipeline result:', result.rows.slice(0, 3));
```

## Error Handling

### Handling Invalid Data

```typescript
import { ValidationError } from 'json-data-processor-sdk';

try {
  const result = filter.execute(salesData, {
    column: 'nonexistent_column',
    operator: 'eq',
    value: 'test'
  });
} catch (error) {
  if (error instanceof ValidationError) {
    console.log('Validation error:', error.message);
    console.log('Field:', error.field);
  }
}
```

### Safe Operations

```typescript
// Safe filtering with error handling
function safeFilter(data: Dataset, params: any): Dataset {
  try {
    return filter.execute(data, params);
  } catch (error) {
    console.warn('Filter operation failed:', error.message);
    return data; // Return original data as fallback
  }
}

const result = safeFilter(salesData, {
  column: 'amount',
  operator: 'gt',
  value: 100
});
```

## Performance Tips

### Efficient Filtering

```typescript
// Filter early to reduce data size for subsequent operations
const efficientPipeline = (data: Dataset) => {
  // Filter first to reduce dataset size
  const filtered = filter.execute(data, {
    column: 'category',
    operator: 'eq',
    value: 'Electronics'
  });
  
  // Then perform expensive operations on smaller dataset
  return group.execute(filtered, {
    by: 'region',
    aggregations: [
      { column: 'amount', function: 'sum' }
    ]
  });
};
```

### Memory-conscious Processing

```typescript
// Process data in chunks for large datasets
function processInChunks(data: Dataset, chunkSize: number = 1000) {
  const results: Dataset[] = [];
  
  for (let i = 0; i < data.rows.length; i += chunkSize) {
    const chunk: Dataset = {
      columns: data.columns,
      rows: data.rows.slice(i, i + chunkSize)
    };
    
    const processed = filter.execute(chunk, {
      column: 'amount',
      operator: 'gt',
      value: 100
    });
    
    results.push(processed);
  }
  
  // Combine results
  return {
    columns: data.columns,
    rows: results.flatMap(r => r.rows)
  };
}
```