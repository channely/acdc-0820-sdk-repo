# Operators API Reference

Built-in data processing operators for the JSON Data Processor SDK.

## Overview

All operators are pure functions that take input data and parameters, returning transformed data without side effects. They follow a consistent interface pattern and can be composed to build complex data processing workflows.

## Built-in Operators

### filter

Filters dataset rows based on specified conditions.

```typescript
const filter: Operator<Dataset, Dataset>
```

**Parameters:**
```typescript
interface FilterParams {
  column: string;
  operator: 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'contains' | 'startsWith' | 'endsWith';
  value: any;
  conditions?: FilterParams[];
  logic?: 'and' | 'or';
}
```

**Example:**
```typescript
import { filter, Dataset } from 'json-data-processor-sdk';

const data: Dataset = {
  columns: ['name', 'age', 'city'],
  rows: [
    { name: 'Alice', age: 25, city: 'New York' },
    { name: 'Bob', age: 30, city: 'London' },
    { name: 'Charlie', age: 35, city: 'Tokyo' }
  ]
};

// Simple filter
const adults = filter.execute(data, {
  column: 'age',
  operator: 'gte',
  value: 30
});

// Complex filter with multiple conditions
const complexFilter = filter.execute(data, {
  column: 'age',
  operator: 'gt',
  value: 20,
  conditions: [
    { column: 'city', operator: 'contains', value: 'New' }
  ],
  logic: 'and'
});
```

### merge

Joins two datasets based on key columns.

```typescript
const merge: Operator<[Dataset, Dataset], Dataset>
```

**Parameters:**
```typescript
interface MergeParams {
  leftKey: string;
  rightKey: string;
  type: 'inner' | 'left' | 'right' | 'outer';
}
```

**Example:**
```typescript
import { merge } from 'json-data-processor-sdk';

const users: Dataset = {
  columns: ['id', 'name'],
  rows: [
    { id: 1, name: 'Alice' },
    { id: 2, name: 'Bob' }
  ]
};

const orders: Dataset = {
  columns: ['userId', 'product'],
  rows: [
    { userId: 1, product: 'Laptop' },
    { userId: 2, product: 'Phone' }
  ]
};

const result = merge.execute([users, orders], {
  leftKey: 'id',
  rightKey: 'userId',
  type: 'inner'
});
```

### group

Groups data by specified columns and applies aggregation functions.

```typescript
const group: Operator<Dataset, Dataset>
```

**Parameters:**
```typescript
interface GroupParams {
  by: string | string[];
  aggregations: Array<{
    column: string;
    function: 'sum' | 'avg' | 'count' | 'min' | 'max' | 'first' | 'last';
    alias?: string;
  }>;
}
```

**Example:**
```typescript
import { group } from 'json-data-processor-sdk';

const sales: Dataset = {
  columns: ['region', 'product', 'amount'],
  rows: [
    { region: 'North', product: 'A', amount: 100 },
    { region: 'North', product: 'B', amount: 150 },
    { region: 'South', product: 'A', amount: 200 }
  ]
};

const result = group.execute(sales, {
  by: 'region',
  aggregations: [
    { column: 'amount', function: 'sum', alias: 'total_amount' },
    { column: 'product', function: 'count', alias: 'product_count' }
  ]
});
```

### slice

Extracts a subset of data based on row indices.

```typescript
const slice: Operator<[Dataset, number[]], Dataset>
```

**Parameters:**
```typescript
interface SliceParams {
  start?: number;
  end?: number;
  step?: number;
}
```

**Example:**
```typescript
import { slice } from 'json-data-processor-sdk';

const data: Dataset = {
  columns: ['name', 'value'],
  rows: [
    { name: 'A', value: 1 },
    { name: 'B', value: 2 },
    { name: 'C', value: 3 },
    { name: 'D', value: 4 },
    { name: 'E', value: 5 }
  ]
};

// Get first 3 rows
const first3 = slice.execute([data, []], { start: 0, end: 3 });

// Get every other row
const everyOther = slice.execute([data, []], { start: 0, step: 2 });

// Use specific indices
const specific = slice.execute([data, [0, 2, 4]], {});
```

### sort

Sorts dataset rows by specified columns.

```typescript
const sort: Operator<Dataset, Dataset>
```

**Parameters:**
```typescript
interface SortParams {
  by: string | Array<{
    column: string;
    direction: 'asc' | 'desc';
  }>;
}
```

**Example:**
```typescript
import { sort } from 'json-data-processor-sdk';

const data: Dataset = {
  columns: ['name', 'age', 'salary'],
  rows: [
    { name: 'Alice', age: 30, salary: 50000 },
    { name: 'Bob', age: 25, salary: 60000 },
    { name: 'Charlie', age: 35, salary: 55000 }
  ]
};

// Simple sort by single column
const byAge = sort.execute(data, { by: 'age' });

// Multi-column sort
const complex = sort.execute(data, {
  by: [
    { column: 'age', direction: 'desc' },
    { column: 'salary', direction: 'asc' }
  ]
});
```

### renameColumns

Renames dataset columns according to a mapping.

```typescript
const renameColumns: Operator<Dataset, Dataset>
```

**Parameters:**
```typescript
interface RenameParams {
  mapping: Record<string, string>;
}
```

**Example:**
```typescript
import { renameColumns } from 'json-data-processor-sdk';

const data: Dataset = {
  columns: ['first_name', 'last_name', 'email_addr'],
  rows: [
    { first_name: 'Alice', last_name: 'Smith', email_addr: 'alice@example.com' }
  ]
};

const result = renameColumns.execute(data, {
  mapping: {
    'first_name': 'firstName',
    'last_name': 'lastName',
    'email_addr': 'email'
  }
});
```

### javascript

Executes custom JavaScript code for data transformation.

```typescript
const javascript: Operator<any[], any>
```

**Parameters:**
```typescript
interface JavascriptParams {
  code: string;
  inputNames: string[];
  outputType: 'dataset' | 'array' | 'object' | 'primitive';
}
```

**Example:**
```typescript
import { javascript } from 'json-data-processor-sdk';

const data: Dataset = {
  columns: ['name', 'score'],
  rows: [
    { name: 'Alice', score: 85 },
    { name: 'Bob', score: 92 }
  ]
};

const result = javascript.execute([data], {
  code: `
    // Add grade based on score
    const graded = input1.rows.map(row => ({
      ...row,
      grade: row.score >= 90 ? 'A' : row.score >= 80 ? 'B' : 'C'
    }));
    
    return {
      columns: [...input1.columns, 'grade'],
      rows: graded
    };
  `,
  inputNames: ['input1'],
  outputType: 'dataset'
});
```

## Operator Composition

Operators can be composed to create complex data processing pipelines:

```typescript
import { filter, sort, group } from 'json-data-processor-sdk';

// Functional composition
const processData = (data: Dataset) => {
  const filtered = filter.execute(data, {
    column: 'status',
    operator: 'eq',
    value: 'active'
  });
  
  const sorted = sort.execute(filtered, {
    by: 'created_at'
  });
  
  return group.execute(sorted, {
    by: 'category',
    aggregations: [
      { column: 'amount', function: 'sum' }
    ]
  });
};
```

## Custom Operators

You can create custom operators by implementing the `Operator` interface:

```typescript
import { Operator, Dataset } from 'json-data-processor-sdk';

const customOperator: Operator<Dataset, Dataset> = {
  name: 'customTransform',
  description: 'Custom data transformation',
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
    // Your custom transformation logic
    return {
      columns: input.columns,
      rows: input.rows.map(row => {
        // Transform each row
        return { ...row, processed: true };
      })
    };
  }
};
```