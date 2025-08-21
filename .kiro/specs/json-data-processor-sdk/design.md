# Design Document

## Overview

JSON数据处理算子SDK采用函数式编程设计理念，提供一套纯函数式的数据处理算子集合。SDK设计遵循Lisp的核心哲学：简单性、可组合性和数据即代码。通过提供统一的接口规范，SDK既可在前端workflow编辑器中作为可视化节点使用，也可在后端Node.js环境中高效执行。

核心设计原则：
- **纯函数性**: 所有算子都是纯函数，无副作用
- **不可变性**: 数据处理过程中保持输入数据不变
- **可组合性**: 算子可以自由组合形成复杂的数据处理流程
- **柯里化**: 支持部分应用和函数组合
- **惰性求值**: 优化性能，按需计算

## Architecture

### 核心架构图

```mermaid
graph TB
    A[Workflow Definition] --> B[Parser]
    B --> C[Execution Engine]
    C --> D[Operator Registry]
    D --> E[Built-in Operators]
    D --> F[Custom Operators]
    
    G[Data Input] --> H[Data Validator]
    H --> I[Type System]
    I --> C
    
    C --> J[Result Formatter]
    J --> K[Data Output]
    
    L[Frontend Editor] --> A
    M[Backend API] --> A
```

### 分层架构

1. **表示层 (Presentation Layer)**
   - Frontend Workflow Editor Integration
   - Backend API Integration

2. **应用层 (Application Layer)**
   - Workflow Parser
   - Execution Engine
   - Result Formatter

3. **领域层 (Domain Layer)**
   - Operator Registry
   - Built-in Operators
   - Type System

4. **基础设施层 (Infrastructure Layer)**
   - Data Validator
   - Performance Monitor
   - Error Handler

## Components and Interfaces

### 1. 核心类型定义

```typescript
// 基础数据类型
interface Dataset {
  columns: string[];
  rows: Record<string, any>[];
  metadata?: {
    totalRows: number;
    schema: Record<string, string>;
  };
}

// 算子接口
interface Operator<TInput, TOutput> {
  name: string;
  description: string;
  inputSchema: JSONSchema;
  outputSchema: JSONSchema;
  execute: (input: TInput, params?: any) => TOutput;
}

// Workflow定义
interface WorkflowNode {
  id: string;
  type: string;
  operator: string;
  params: Record<string, any>;
  inputs: string[];
  outputs: string[];
}

interface Workflow {
  nodes: WorkflowNode[];
  edges: Array<{
    from: string;
    to: string;
    fromPort: string;
    toPort: string;
  }>;
}
```

### 2. 算子注册系统

```typescript
class OperatorRegistry {
  private operators: Map<string, Operator<any, any>>;
  
  register<TInput, TOutput>(
    name: string, 
    operator: Operator<TInput, TOutput>
  ): void;
  
  get<TInput, TOutput>(name: string): Operator<TInput, TOutput>;
  
  list(): string[];
  
  validate(name: string, input: any): boolean;
}
```

### 3. 执行引擎

```typescript
class ExecutionEngine {
  constructor(
    private registry: OperatorRegistry,
    private validator: DataValidator
  ) {}
  
  async execute(workflow: Workflow, inputs: Record<string, any>): Promise<any>;
  
  private buildExecutionGraph(workflow: Workflow): ExecutionGraph;
  
  private executeNode(
    node: WorkflowNode, 
    inputs: Record<string, any>
  ): Promise<any>;
}
```

## Data Models

### Dataset Schema

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "columns": {
      "type": "array",
      "items": { "type": "string" }
    },
    "rows": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": true
      }
    },
    "metadata": {
      "type": "object",
      "properties": {
        "totalRows": { "type": "number" },
        "schema": {
          "type": "object",
          "additionalProperties": { "type": "string" }
        }
      }
    }
  },
  "required": ["columns", "rows"]
}
```

### 内置算子规范

#### 1. Filter算子
```typescript
interface FilterParams {
  column: string;
  operator: 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'contains' | 'startsWith' | 'endsWith';
  value: any;
  conditions?: FilterParams[];
  logic?: 'and' | 'or';
}

const filter: Operator<Dataset, Dataset> = {
  name: 'filter',
  description: 'Groups a data set based on a given column name.',
  inputSchema: datasetSchema,
  outputSchema: datasetSchema,
  execute: (dataset: Dataset, params: FilterParams) => {
    // 纯函数实现，返回新的Dataset
  }
};
```

#### 2. Merge算子
```typescript
interface MergeParams {
  leftKey: string;
  rightKey: string;
  type: 'inner' | 'left' | 'right' | 'outer';
}

const merge: Operator<[Dataset, Dataset], Dataset> = {
  name: 'merge',
  description: 'Merges two data sets based on the given column names.',
  inputSchema: {
    type: 'array',
    items: [datasetSchema, datasetSchema]
  },
  outputSchema: datasetSchema,
  execute: ([left, right]: [Dataset, Dataset], params: MergeParams) => {
    // 纯函数实现
  }
};
```

#### 3. Group算子
```typescript
interface GroupParams {
  by: string | string[];
  aggregations: Array<{
    column: string;
    function: 'sum' | 'avg' | 'count' | 'min' | 'max' | 'first' | 'last';
    alias?: string;
  }>;
}

const group: Operator<Dataset, Dataset> = {
  name: 'group',
  description: 'Groups a data set based on a given column name.',
  inputSchema: datasetSchema,
  outputSchema: datasetSchema,
  execute: (dataset: Dataset, params: GroupParams) => {
    // 纯函数实现
  }
};
```

#### 4. Slice算子
```typescript
interface SliceParams {
  start?: number;
  end?: number;
  step?: number;
}

const slice: Operator<[Dataset, number[]], Dataset> = {
  name: 'slice',
  description: 'Slices a data set based on indices.',
  inputSchema: {
    type: 'array',
    items: [datasetSchema, { type: 'array', items: { type: 'number' } }]
  },
  outputSchema: datasetSchema,
  execute: ([dataset, indices]: [Dataset, number[]], params?: SliceParams) => {
    // 纯函数实现
  }
};
```

#### 5. Sort算子
```typescript
interface SortParams {
  by: string | Array<{
    column: string;
    direction: 'asc' | 'desc';
  }>;
}

const sort: Operator<Dataset, Dataset> = {
  name: 'sort',
  description: 'Sorts data based on a given column.',
  inputSchema: datasetSchema,
  outputSchema: datasetSchema,
  execute: (dataset: Dataset, params: SortParams) => {
    // 纯函数实现
  }
};
```

#### 6. Rename Columns算子
```typescript
interface RenameParams {
  mapping: Record<string, string>;
}

const renameColumns: Operator<Dataset, Dataset> = {
  name: 'renameColumns',
  description: 'Renames multiple columns.',
  inputSchema: datasetSchema,
  outputSchema: datasetSchema,
  execute: (dataset: Dataset, params: RenameParams) => {
    // 纯函数实现
  }
};
```

#### 7. Javascript算子
```typescript
interface JavascriptParams {
  code: string;
  inputNames: string[];
  outputType: 'dataset' | 'array' | 'object' | 'primitive';
}

const javascript: Operator<any[], any> = {
  name: 'javascript',
  description: 'The most powerful node! Takes two inputs (can be everything) and lets you transform it with Javascript.',
  inputSchema: { type: 'array' },
  outputSchema: {},
  execute: (inputs: any[], params: JavascriptParams) => {
    // 安全的JavaScript执行环境
    const context = createSafeContext(inputs, params.inputNames);
    return executeInSandbox(params.code, context);
  }
};
```

## Error Handling

### 错误类型层次

```typescript
abstract class SDKError extends Error {
  abstract code: string;
  abstract category: 'validation' | 'execution' | 'system';
}

class ValidationError extends SDKError {
  code = 'VALIDATION_ERROR';
  category = 'validation' as const;
  
  constructor(
    message: string,
    public field: string,
    public expectedType: string,
    public actualValue: any
  ) {
    super(message);
  }
}

class ExecutionError extends SDKError {
  code = 'EXECUTION_ERROR';
  category = 'execution' as const;
  
  constructor(
    message: string,
    public operatorName: string,
    public nodeId: string,
    public cause?: Error
  ) {
    super(message);
  }
}
```

### 错误处理策略

1. **输入验证**: 在算子执行前验证输入数据格式
2. **类型检查**: 使用JSON Schema进行严格的类型检查
3. **异常捕获**: 捕获并包装所有运行时异常
4. **错误传播**: 提供详细的错误上下文信息
5. **恢复机制**: 支持部分失败时的数据恢复

## Testing Strategy

### 1. 单元测试

```typescript
describe('Filter Operator', () => {
  it('should filter dataset by column value', () => {
    const input: Dataset = {
      columns: ['name', 'age'],
      rows: [
        { name: 'Alice', age: 25 },
        { name: 'Bob', age: 30 }
      ]
    };
    
    const result = filter.execute(input, {
      column: 'age',
      operator: 'gt',
      value: 25
    });
    
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].name).toBe('Bob');
  });
});
```

### 2. 集成测试

```typescript
describe('Workflow Execution', () => {
  it('should execute complex workflow', async () => {
    const workflow: Workflow = {
      nodes: [
        { id: '1', type: 'input', operator: 'input', params: {}, inputs: [], outputs: ['data'] },
        { id: '2', type: 'filter', operator: 'filter', params: { column: 'age', operator: 'gt', value: 25 }, inputs: ['data'], outputs: ['filtered'] },
        { id: '3', type: 'sort', operator: 'sort', params: { by: 'name' }, inputs: ['filtered'], outputs: ['result'] }
      ],
      edges: [
        { from: '1', to: '2', fromPort: 'data', toPort: 'data' },
        { from: '2', to: '3', fromPort: 'filtered', toPort: 'filtered' }
      ]
    };
    
    const result = await engine.execute(workflow, { data: testDataset });
    expect(result).toBeDefined();
  });
});
```

### 3. 性能测试

```typescript
describe('Performance Tests', () => {
  it('should handle large datasets efficiently', () => {
    const largeDataset = generateLargeDataset(100000);
    const startTime = performance.now();
    
    const result = filter.execute(largeDataset, {
      column: 'category',
      operator: 'eq',
      value: 'A'
    });
    
    const endTime = performance.now();
    expect(endTime - startTime).toBeLessThan(1000); // 1秒内完成
  });
});
```

### 4. 端到端测试

- 前端编辑器集成测试
- 后端API集成测试
- 跨环境兼容性测试
- 错误场景测试

### 测试覆盖率目标

- 单元测试覆盖率: ≥ 95%
- 集成测试覆盖率: ≥ 85%
- 端到端测试覆盖率: ≥ 80%