# Types API Reference

Core type definitions and interfaces for the JSON Data Processor SDK.

## Core Types

### Dataset

The primary data structure used throughout the SDK.

```typescript
interface Dataset {
  columns: string[];
  rows: Record<string, any>[];
  metadata?: {
    totalRows: number;
    schema: Record<string, string>;
  };
}
```

**Properties:**
- `columns` - Array of column names
- `rows` - Array of data rows as key-value objects
- `metadata` - Optional metadata including row count and schema information

**Example:**
```typescript
const dataset: Dataset = {
  columns: ['name', 'age', 'city'],
  rows: [
    { name: 'Alice', age: 25, city: 'New York' },
    { name: 'Bob', age: 30, city: 'London' },
    { name: 'Charlie', age: 35, city: 'Tokyo' }
  ],
  metadata: {
    totalRows: 3,
    schema: {
      name: 'string',
      age: 'number',
      city: 'string'
    }
  }
};
```

### Operator

Interface for all data processing operators.

```typescript
interface Operator<TInput, TOutput> {
  name: string;
  description: string;
  inputSchema: JSONSchema;
  outputSchema: JSONSchema;
  execute: (input: TInput, params?: any) => TOutput;
}
```

**Properties:**
- `name` - Unique operator identifier
- `description` - Human-readable description
- `inputSchema` - JSON Schema for input validation
- `outputSchema` - JSON Schema for output validation
- `execute` - Pure function that performs the transformation

### Workflow

Defines a complete data processing workflow.

```typescript
interface Workflow {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

interface WorkflowNode {
  id: string;
  type: string;
  operator: string;
  params: Record<string, any>;
  inputs: string[];
  outputs: string[];
}

interface WorkflowEdge {
  from: string;
  to: string;
  fromPort: string;
  toPort: string;
}
```

**Example:**
```typescript
const workflow: Workflow = {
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
      id: 'filter1',
      type: 'filter',
      operator: 'filter',
      params: {
        column: 'age',
        operator: 'gt',
        value: 25
      },
      inputs: ['data'],
      outputs: ['filtered']
    }
  ],
  edges: [
    {
      from: 'input1',
      to: 'filter1',
      fromPort: 'data',
      toPort: 'data'
    }
  ]
};
```

## Error Types

### SDKError

Base class for all SDK errors.

```typescript
abstract class SDKError extends Error {
  abstract code: string;
  abstract category: 'validation' | 'execution' | 'system';
}
```

### ValidationError

Thrown when data validation fails.

```typescript
class ValidationError extends SDKError {
  code = 'VALIDATION_ERROR';
  category = 'validation' as const;
  
  constructor(
    message: string,
    public field: string,
    public expectedType: string,
    public actualValue: any
  );
}
```

### ExecutionError

Thrown during operator execution.

```typescript
class ExecutionError extends SDKError {
  code = 'EXECUTION_ERROR';
  category = 'execution' as const;
  
  constructor(
    message: string,
    public operatorName: string,
    public nodeId: string,
    public cause?: Error
  );
}
```

## Utility Types

### OperatorParams

Type definitions for operator parameters.

```typescript
// Filter operator parameters
interface FilterParams {
  column: string;
  operator: 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'contains' | 'startsWith' | 'endsWith';
  value: any;
  conditions?: FilterParams[];
  logic?: 'and' | 'or';
}

// Merge operator parameters
interface MergeParams {
  leftKey: string;
  rightKey: string;
  type: 'inner' | 'left' | 'right' | 'outer';
}

// Group operator parameters
interface GroupParams {
  by: string | string[];
  aggregations: Array<{
    column: string;
    function: 'sum' | 'avg' | 'count' | 'min' | 'max' | 'first' | 'last';
    alias?: string;
  }>;
}

// Sort operator parameters
interface SortParams {
  by: string | Array<{
    column: string;
    direction: 'asc' | 'desc';
  }>;
}

// Slice operator parameters
interface SliceParams {
  start?: number;
  end?: number;
  step?: number;
}

// Rename columns parameters
interface RenameParams {
  mapping: Record<string, string>;
}

// JavaScript operator parameters
interface JavascriptParams {
  code: string;
  inputNames: string[];
  outputType: 'dataset' | 'array' | 'object' | 'primitive';
}
```

## Type Guards

Utility functions for runtime type checking.

```typescript
// Check if value is a valid Dataset
function isDataset(value: any): value is Dataset;

// Check if value is a valid Workflow
function isWorkflow(value: any): value is Workflow;

// Check if value is a valid Operator
function isOperator(value: any): value is Operator<any, any>;
```

**Example Usage:**
```typescript
import { isDataset } from 'json-data-processor-sdk';

function processData(input: unknown) {
  if (isDataset(input)) {
    // TypeScript now knows input is Dataset
    console.log(`Processing ${input.rows.length} rows`);
  } else {
    throw new Error('Invalid dataset format');
  }
}
```