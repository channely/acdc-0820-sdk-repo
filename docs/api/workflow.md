# Workflow API Reference

Workflow execution engine and related utilities for the JSON Data Processor SDK.

## Overview

The workflow system allows you to define and execute complex data processing pipelines by connecting operators in a directed acyclic graph (DAG). The execution engine handles dependency resolution, data flow, and error management.

## Core Classes

### ExecutionEngine

Main class for executing workflows.

```typescript
class ExecutionEngine {
  constructor(
    private registry: OperatorRegistry,
    private validator?: DataValidator,
    private options?: ExecutionOptions
  );
  
  async execute(
    workflow: Workflow, 
    inputs: Record<string, any>
  ): Promise<any>;
  
  async executeNode(
    nodeId: string,
    workflow: Workflow,
    inputs: Record<string, any>
  ): Promise<any>;
  
  validateWorkflow(workflow: Workflow): ValidationResult;
  
  getExecutionPlan(workflow: Workflow): ExecutionPlan;
}
```

**Constructor Parameters:**
- `registry` - OperatorRegistry instance containing available operators
- `validator` - Optional DataValidator for input/output validation
- `options` - Optional execution configuration

**Example:**
```typescript
import { 
  ExecutionEngine, 
  OperatorRegistry, 
  DataValidator 
} from 'json-data-processor-sdk';

const registry = new OperatorRegistry();
const validator = new DataValidator();
const engine = new ExecutionEngine(registry, validator, {
  enableCaching: true,
  maxConcurrency: 4
});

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
      id: 'filter1',
      type: 'filter',
      operator: 'filter',
      params: {
        column: 'status',
        operator: 'eq',
        value: 'active'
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

const result = await engine.execute(workflow, {
  input1: myDataset
});
```

### WorkflowParser

Parses and validates workflow definitions.

```typescript
class WorkflowParser {
  static parse(definition: any): Workflow;
  static validate(workflow: Workflow): ValidationResult;
  static buildExecutionGraph(workflow: Workflow): ExecutionGraph;
  static topologicalSort(workflow: Workflow): string[];
}
```

**Example:**
```typescript
import { WorkflowParser } from 'json-data-processor-sdk';

const workflowJson = {
  nodes: [/* ... */],
  edges: [/* ... */]
};

const workflow = WorkflowParser.parse(workflowJson);
const validation = WorkflowParser.validate(workflow);

if (validation.isValid) {
  const executionOrder = WorkflowParser.topologicalSort(workflow);
  console.log('Execution order:', executionOrder);
}
```

### ExecutionGraph

Internal representation of workflow execution dependencies.

```typescript
class ExecutionGraph {
  constructor(workflow: Workflow);
  
  getNode(id: string): WorkflowNode | undefined;
  getDependencies(nodeId: string): string[];
  getDependents(nodeId: string): string[];
  getExecutionOrder(): string[];
  hasCycles(): boolean;
}
```

## Execution Options

Configure workflow execution behavior:

```typescript
interface ExecutionOptions {
  enableCaching?: boolean;
  maxConcurrency?: number;
  timeout?: number;
  enableStreaming?: boolean;
  onNodeStart?: (nodeId: string) => void;
  onNodeComplete?: (nodeId: string, result: any) => void;
  onNodeError?: (nodeId: string, error: Error) => void;
}
```

**Properties:**
- `enableCaching` - Cache intermediate results (default: false)
- `maxConcurrency` - Maximum parallel node execution (default: 1)
- `timeout` - Execution timeout in milliseconds (default: 30000)
- `enableStreaming` - Enable streaming for large datasets (default: false)
- `onNodeStart` - Callback when node execution starts
- `onNodeComplete` - Callback when node execution completes
- `onNodeError` - Callback when node execution fails

## Streaming Support

For large datasets, the workflow engine supports streaming execution:

```typescript
import { StreamingProcessor } from 'json-data-processor-sdk';

const processor = new StreamingProcessor(engine);

const stream = processor.executeStream(workflow, inputs, {
  chunkSize: 1000,
  onChunk: (chunk, nodeId) => {
    console.log(`Processed chunk for node ${nodeId}`);
  }
});

for await (const result of stream) {
  // Process streaming results
  console.log('Chunk result:', result);
}
```

## Performance Monitoring

Monitor workflow execution performance:

```typescript
import { PerformanceMonitor } from 'json-data-processor-sdk';

const monitor = new PerformanceMonitor();
const engine = new ExecutionEngine(registry, validator, {
  onNodeStart: (nodeId) => monitor.startTimer(nodeId),
  onNodeComplete: (nodeId, result) => {
    const duration = monitor.endTimer(nodeId);
    console.log(`Node ${nodeId} took ${duration}ms`);
  }
});

const result = await engine.execute(workflow, inputs);
const stats = monitor.getStats();
console.log('Execution statistics:', stats);
```

## Error Handling

The workflow engine provides comprehensive error handling:

```typescript
try {
  const result = await engine.execute(workflow, inputs);
} catch (error) {
  if (error instanceof ExecutionError) {
    console.log(`Execution failed at node: ${error.nodeId}`);
    console.log(`Operator: ${error.operatorName}`);
    console.log(`Cause: ${error.cause?.message}`);
  } else if (error instanceof ValidationError) {
    console.log(`Validation failed: ${error.message}`);
    console.log(`Field: ${error.field}`);
  }
}
```

## Advanced Usage

### Conditional Execution

Execute nodes based on runtime conditions:

```typescript
const conditionalWorkflow = {
  nodes: [
    {
      id: 'condition1',
      type: 'javascript',
      operator: 'javascript',
      params: {
        code: 'return input1.rows.length > 100;',
        inputNames: ['input1'],
        outputType: 'primitive'
      },
      inputs: ['data'],
      outputs: ['shouldProcess']
    },
    {
      id: 'process1',
      type: 'filter',
      operator: 'filter',
      params: { /* ... */ },
      inputs: ['data'],
      outputs: ['result'],
      condition: 'shouldProcess' // Execute only if condition is true
    }
  ],
  edges: [/* ... */]
};
```

### Parallel Branches

Execute multiple processing branches in parallel:

```typescript
const parallelWorkflow = {
  nodes: [
    { id: 'input1', /* ... */ },
    { id: 'branch1', /* ... */ },
    { id: 'branch2', /* ... */ },
    { id: 'merge1', /* ... */ }
  ],
  edges: [
    { from: 'input1', to: 'branch1', /* ... */ },
    { from: 'input1', to: 'branch2', /* ... */ },
    { from: 'branch1', to: 'merge1', /* ... */ },
    { from: 'branch2', to: 'merge1', /* ... */ }
  ]
};

const result = await engine.execute(parallelWorkflow, inputs);
```

### Dynamic Workflows

Build workflows programmatically:

```typescript
import { WorkflowBuilder } from 'json-data-processor-sdk';

const builder = new WorkflowBuilder();

const workflow = builder
  .addInput('data')
  .addOperator('filter', 'filter1', {
    column: 'status',
    operator: 'eq',
    value: 'active'
  })
  .addOperator('sort', 'sort1', {
    by: 'created_at'
  })
  .connect('data', 'filter1')
  .connect('filter1', 'sort1')
  .build();

const result = await engine.execute(workflow, { data: myDataset });
```