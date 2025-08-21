# API Reference

This section contains detailed API documentation for the JSON Data Processor SDK.

## Core Modules

- [Types](./types.md) - Core type definitions and interfaces
- [Operators](./operators.md) - Built-in data processing operators
- [Workflow](./workflow.md) - Workflow execution engine
- [Registry](./registry.md) - Operator registration and management
- [Validation](./validation.md) - Data validation utilities
- [Frontend](./frontend.md) - Frontend integration utilities
- [Backend](./backend.md) - Backend integration utilities
- [Errors](./errors.md) - Error handling and types

## Quick Navigation

### Core Types
- [`Dataset`](./types.md#dataset) - Primary data structure
- [`Operator`](./types.md#operator) - Operator interface
- [`Workflow`](./types.md#workflow) - Workflow definition

### Built-in Operators
- [`filter`](./operators.md#filter) - Filter data by conditions
- [`merge`](./operators.md#merge) - Join datasets
- [`group`](./operators.md#group) - Group and aggregate data
- [`slice`](./operators.md#slice) - Extract data subsets
- [`sort`](./operators.md#sort) - Sort data by columns
- [`renameColumns`](./operators.md#renamecolumns) - Rename columns
- [`javascript`](./operators.md#javascript) - Custom JavaScript transformations

### Execution
- [`ExecutionEngine`](./workflow.md#executionengine) - Execute workflows
- [`OperatorRegistry`](./registry.md#operatorregistry) - Manage operators

## Usage Patterns

### Basic Operator Usage
```typescript
import { filter, Dataset } from 'json-data-processor-sdk';

const data: Dataset = {
  columns: ['name', 'age'],
  rows: [
    { name: 'Alice', age: 25 },
    { name: 'Bob', age: 30 }
  ]
};

const result = filter.execute(data, {
  column: 'age',
  operator: 'gt',
  value: 25
});
```

### Workflow Execution
```typescript
import { ExecutionEngine, OperatorRegistry } from 'json-data-processor-sdk';

const registry = new OperatorRegistry();
const engine = new ExecutionEngine(registry);

const workflow = {
  nodes: [/* workflow definition */],
  edges: [/* connections */]
};

const result = await engine.execute(workflow, inputs);
```