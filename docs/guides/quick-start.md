# Quick Start Guide

Get up and running with the JSON Data Processor SDK in just a few minutes.

## Installation

```bash
npm install json-data-processor-sdk
```

## Basic Usage

### 1. Import the SDK

```typescript
import { 
  Dataset, 
  filter, 
  sort, 
  group,
  ExecutionEngine,
  OperatorRegistry 
} from 'json-data-processor-sdk';
```

### 2. Prepare Your Data

The SDK works with the `Dataset` format:

```typescript
const salesData: Dataset = {
  columns: ['date', 'product', 'category', 'amount', 'region'],
  rows: [
    { date: '2024-01-01', product: 'Laptop', category: 'Electronics', amount: 1200, region: 'North' },
    { date: '2024-01-02', product: 'Phone', category: 'Electronics', amount: 800, region: 'South' },
    { date: '2024-01-03', product: 'Desk', category: 'Furniture', amount: 300, region: 'North' },
    { date: '2024-01-04', product: 'Chair', category: 'Furniture', amount: 150, region: 'South' },
    { date: '2024-01-05', product: 'Tablet', category: 'Electronics', amount: 500, region: 'North' }
  ]
};
```

### 3. Use Individual Operators

```typescript
// Filter electronics products
const electronics = filter.execute(salesData, {
  column: 'category',
  operator: 'eq',
  value: 'Electronics'
});

// Sort by amount (descending)
const sorted = sort.execute(electronics, {
  by: [{ column: 'amount', direction: 'desc' }]
});

// Group by region and sum amounts
const grouped = group.execute(sorted, {
  by: 'region',
  aggregations: [
    { column: 'amount', function: 'sum', alias: 'total_amount' },
    { column: 'product', function: 'count', alias: 'product_count' }
  ]
});

console.log('Result:', grouped);
```

### 4. Create a Workflow

For more complex processing, create a workflow:

```typescript
// Set up the execution engine
const registry = new OperatorRegistry();
registry.register('filter', filter);
registry.register('sort', sort);
registry.register('group', group);

const engine = new ExecutionEngine(registry);

// Define the workflow
const workflow = {
  nodes: [
    {
      id: 'input',
      type: 'input',
      operator: 'input',
      params: {},
      inputs: [],
      outputs: ['data']
    },
    {
      id: 'filterElectronics',
      type: 'filter',
      operator: 'filter',
      params: {
        column: 'category',
        operator: 'eq',
        value: 'Electronics'
      },
      inputs: ['data'],
      outputs: ['filtered']
    },
    {
      id: 'sortByAmount',
      type: 'sort',
      operator: 'sort',
      params: {
        by: [{ column: 'amount', direction: 'desc' }]
      },
      inputs: ['filtered'],
      outputs: ['sorted']
    },
    {
      id: 'groupByRegion',
      type: 'group',
      operator: 'group',
      params: {
        by: 'region',
        aggregations: [
          { column: 'amount', function: 'sum', alias: 'total_amount' }
        ]
      },
      inputs: ['sorted'],
      outputs: ['result']
    }
  ],
  edges: [
    { from: 'input', to: 'filterElectronics', fromPort: 'data', toPort: 'data' },
    { from: 'filterElectronics', to: 'sortByAmount', fromPort: 'filtered', toPort: 'filtered' },
    { from: 'sortByAmount', to: 'groupByRegion', fromPort: 'sorted', toPort: 'sorted' }
  ]
};

// Execute the workflow
const result = await engine.execute(workflow, {
  input: salesData
});

console.log('Workflow result:', result);
```

## Common Patterns

### Data Filtering and Aggregation

```typescript
// Filter high-value transactions and group by category
const highValueSales = filter.execute(salesData, {
  column: 'amount',
  operator: 'gt',
  value: 500
});

const categoryTotals = group.execute(highValueSales, {
  by: 'category',
  aggregations: [
    { column: 'amount', function: 'sum', alias: 'total' },
    { column: 'amount', function: 'avg', alias: 'average' },
    { column: 'product', function: 'count', alias: 'count' }
  ]
});
```

### Data Transformation with JavaScript

```typescript
import { javascript } from 'json-data-processor-sdk';

// Add calculated fields
const enhanced = javascript.execute([salesData], {
  code: `
    const enhanced = input1.rows.map(row => ({
      ...row,
      quarter: Math.ceil(new Date(row.date).getMonth() / 3),
      isHighValue: row.amount > 500,
      amountCategory: row.amount > 1000 ? 'High' : row.amount > 500 ? 'Medium' : 'Low'
    }));
    
    return {
      columns: [...input1.columns, 'quarter', 'isHighValue', 'amountCategory'],
      rows: enhanced
    };
  `,
  inputNames: ['input1'],
  outputType: 'dataset'
});
```

### Joining Datasets

```typescript
import { merge } from 'json-data-processor-sdk';

const products: Dataset = {
  columns: ['product', 'cost', 'supplier'],
  rows: [
    { product: 'Laptop', cost: 800, supplier: 'TechCorp' },
    { product: 'Phone', cost: 400, supplier: 'MobileCorp' }
  ]
};

// Join sales data with product information
const enriched = merge.execute([salesData, products], {
  leftKey: 'product',
  rightKey: 'product',
  type: 'left'
});
```

## Next Steps

- Read the [Basic Concepts](./basic-concepts.md) guide to understand core principles
- Explore [Frontend Integration](./frontend-integration.md) for workflow editors
- Learn about [Backend Integration](./backend-integration.md) for API services
- Check out [Custom Operators](./custom-operators.md) to extend functionality
- Browse [Advanced Usage](./advanced-usage.md) for complex scenarios
- See [Performance Optimization](./performance-optimization.md) for large datasets

## Common Issues

### TypeScript Errors

Make sure you have the correct types installed:

```bash
npm install --save-dev @types/node
```

### Data Format Issues

Ensure your data follows the Dataset format:

```typescript
// ✅ Correct format
const dataset: Dataset = {
  columns: ['name', 'age'],
  rows: [
    { name: 'Alice', age: 25 },
    { name: 'Bob', age: 30 }
  ]
};

// ❌ Incorrect format
const wrongFormat = [
  { name: 'Alice', age: 25 },
  { name: 'Bob', age: 30 }
]; // Missing columns array
```

### Performance with Large Datasets

For large datasets, consider using streaming:

```typescript
const engine = new ExecutionEngine(registry, undefined, {
  enableStreaming: true,
  maxConcurrency: 4
});
```

## Getting Help

- Check the [API Reference](../api/README.md) for detailed documentation
- Browse [Examples](../examples/README.md) for more use cases
- Report issues on GitHub
- Join our community discussions