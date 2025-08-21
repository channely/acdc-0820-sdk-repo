# Basic Concepts

Understanding the core concepts and design principles of the JSON Data Processor SDK.

## Design Philosophy

The SDK is built on functional programming principles inspired by Lisp and modern functional languages:

### 1. Pure Functions
All operators are pure functions - they produce the same output for the same input and have no side effects.

```typescript
// Pure function - always returns the same result
const result1 = filter.execute(data, { column: 'age', operator: 'gt', value: 25 });
const result2 = filter.execute(data, { column: 'age', operator: 'gt', value: 25 });
// result1 === result2 (deep equality)
```

### 2. Immutability
Data is never modified in place. All operations return new data structures.

```typescript
const originalData = { columns: ['name'], rows: [{ name: 'Alice' }] };
const filtered = filter.execute(originalData, params);

// originalData is unchanged
console.log(originalData); // Still { columns: ['name'], rows: [{ name: 'Alice' }] }
```

### 3. Composability
Operators can be freely combined to create complex data processing pipelines.

```typescript
// Function composition
const processData = (data: Dataset) => 
  group.execute(
    sort.execute(
      filter.execute(data, filterParams),
      sortParams
    ),
    groupParams
  );
```

## Core Data Structures

### Dataset

The primary data structure representing tabular data:

```typescript
interface Dataset {
  columns: string[];           // Column names
  rows: Record<string, any>[]; // Data rows
  metadata?: {                 // Optional metadata
    totalRows: number;
    schema: Record<string, string>;
  };
}
```

**Key characteristics:**
- **Columns**: Array of column names defining the schema
- **Rows**: Array of objects where keys match column names
- **Metadata**: Optional information about the dataset

```typescript
const dataset: Dataset = {
  columns: ['id', 'name', 'age', 'city'],
  rows: [
    { id: 1, name: 'Alice', age: 25, city: 'New York' },
    { id: 2, name: 'Bob', age: 30, city: 'London' },
    { id: 3, name: 'Charlie', age: 35, city: 'Tokyo' }
  ],
  metadata: {
    totalRows: 3,
    schema: {
      id: 'number',
      name: 'string',
      age: 'number',
      city: 'string'
    }
  }
};
```

### Operator

Interface defining data transformation functions:

```typescript
interface Operator<TInput, TOutput> {
  name: string;                    // Unique identifier
  description: string;             // Human-readable description
  inputSchema: JSONSchema;         // Input validation schema
  outputSchema: JSONSchema;        // Output validation schema
  execute: (input: TInput, params?: any) => TOutput; // Pure transformation function
}
```

### Workflow

Defines a directed acyclic graph (DAG) of connected operators:

```typescript
interface Workflow {
  nodes: WorkflowNode[];  // Processing nodes
  edges: WorkflowEdge[];  // Connections between nodes
}

interface WorkflowNode {
  id: string;                    // Unique node identifier
  type: string;                  // Node type (for UI)
  operator: string;              // Operator name
  params: Record<string, any>;   // Operator parameters
  inputs: string[];              // Input port names
  outputs: string[];             // Output port names
}

interface WorkflowEdge {
  from: string;      // Source node ID
  to: string;        // Target node ID
  fromPort: string;  // Source output port
  toPort: string;    // Target input port
}
```

## Operator Types

### 1. Transform Operators
Modify data structure or content:

```typescript
// Filter: Remove rows based on conditions
const filtered = filter.execute(data, {
  column: 'status',
  operator: 'eq',
  value: 'active'
});

// Sort: Reorder rows
const sorted = sort.execute(data, {
  by: 'created_at'
});
```

### 2. Aggregation Operators
Combine multiple rows into summary data:

```typescript
// Group: Aggregate data by categories
const grouped = group.execute(data, {
  by: 'category',
  aggregations: [
    { column: 'amount', function: 'sum' },
    { column: 'count', function: 'count' }
  ]
});
```

### 3. Join Operators
Combine multiple datasets:

```typescript
// Merge: Join two datasets
const merged = merge.execute([leftData, rightData], {
  leftKey: 'id',
  rightKey: 'user_id',
  type: 'inner'
});
```

### 4. Utility Operators
Perform structural modifications:

```typescript
// Rename columns
const renamed = renameColumns.execute(data, {
  mapping: {
    'old_name': 'new_name',
    'user_id': 'userId'
  }
});

// Slice: Extract subset of rows
const subset = slice.execute([data, [0, 2, 4]], {});
```

### 5. Custom Operators
Execute arbitrary JavaScript code:

```typescript
// JavaScript: Custom transformations
const custom = javascript.execute([data], {
  code: `
    return {
      columns: ['name', 'age_group'],
      rows: input1.rows.map(row => ({
        name: row.name,
        age_group: row.age < 30 ? 'Young' : 'Adult'
      }))
    };
  `,
  inputNames: ['input1'],
  outputType: 'dataset'
});
```

## Execution Models

### 1. Direct Execution
Execute operators directly:

```typescript
const result = operator.execute(input, parameters);
```

### 2. Workflow Execution
Execute complex pipelines:

```typescript
const engine = new ExecutionEngine(registry);
const result = await engine.execute(workflow, inputs);
```

### 3. Streaming Execution
Process large datasets in chunks:

```typescript
const processor = new StreamingProcessor(engine);
const stream = processor.executeStream(workflow, inputs);

for await (const chunk of stream) {
  // Process each chunk
}
```

## Data Flow Patterns

### 1. Linear Pipeline
Sequential data transformations:

```
Input → Filter → Sort → Group → Output
```

### 2. Branching Pipeline
Split processing into multiple paths:

```
Input → Filter → ┬→ Sort → Group → Output1
                 └→ Aggregate → Output2
```

### 3. Merging Pipeline
Combine multiple data sources:

```
Input1 → Filter1 ┐
                 ├→ Merge → Sort → Output
Input2 → Filter2 ┘
```

## Error Handling

### Error Types

1. **ValidationError**: Input/output validation failures
2. **ExecutionError**: Runtime execution failures
3. **SystemError**: Infrastructure or system failures

### Error Propagation

Errors bubble up through the execution chain:

```typescript
try {
  const result = await engine.execute(workflow, inputs);
} catch (error) {
  if (error instanceof ExecutionError) {
    console.log(`Failed at node: ${error.nodeId}`);
    console.log(`Operator: ${error.operatorName}`);
  }
}
```

## Performance Considerations

### 1. Memory Management
- Immutable data structures may increase memory usage
- Use streaming for large datasets
- Enable garbage collection optimizations

### 2. Execution Optimization
- Parallel execution for independent branches
- Caching for repeated operations
- Lazy evaluation where possible

### 3. Data Size Limits
- Consider chunking for very large datasets
- Monitor memory usage in production
- Use appropriate data types

## Type Safety

The SDK provides full TypeScript support:

```typescript
// Type-safe operator usage
const result: Dataset = filter.execute(input, params);

// Type-safe workflow definition
const workflow: Workflow = {
  nodes: [/* ... */],
  edges: [/* ... */]
};

// Type-safe custom operators
const customOp: Operator<Dataset, Dataset> = {
  // Implementation with full type checking
};
```

## Best Practices

### 1. Data Validation
Always validate input data:

```typescript
import { isDataset } from 'json-data-processor-sdk';

if (!isDataset(input)) {
  throw new ValidationError('Invalid dataset format');
}
```

### 2. Error Handling
Implement comprehensive error handling:

```typescript
try {
  const result = operator.execute(input, params);
  return result;
} catch (error) {
  // Log error details
  // Provide fallback behavior
  // Re-throw if necessary
}
```

### 3. Performance Monitoring
Monitor execution performance:

```typescript
const startTime = performance.now();
const result = await engine.execute(workflow, inputs);
const duration = performance.now() - startTime;
console.log(`Execution took ${duration}ms`);
```

### 4. Testing
Test operators and workflows thoroughly:

```typescript
describe('Data Processing', () => {
  it('should filter data correctly', () => {
    const result = filter.execute(testData, testParams);
    expect(result.rows).toHaveLength(expectedLength);
  });
});
```