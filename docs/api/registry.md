# Registry API Reference

Operator registration and management system for the JSON Data Processor SDK.

## Overview

The registry system manages operator lifecycle, validation, and discovery. It provides a centralized way to register built-in and custom operators, validate their interfaces, and retrieve them for execution.

## Core Classes

### OperatorRegistry

Main registry class for managing operators.

```typescript
class OperatorRegistry {
  constructor(options?: RegistryOptions);
  
  register<TInput, TOutput>(
    name: string, 
    operator: Operator<TInput, TOutput>
  ): void;
  
  unregister(name: string): boolean;
  
  get<TInput, TOutput>(name: string): Operator<TInput, TOutput>;
  
  has(name: string): boolean;
  
  list(): string[];
  
  getMetadata(name: string): OperatorMetadata;
  
  validate(name: string, input: any): ValidationResult;
  
  clear(): void;
}
```

**Example:**
```typescript
import { 
  OperatorRegistry, 
  filter, 
  sort, 
  group 
} from 'json-data-processor-sdk';

const registry = new OperatorRegistry();

// Register built-in operators
registry.register('filter', filter);
registry.register('sort', sort);
registry.register('group', group);

// Check if operator exists
if (registry.has('filter')) {
  const filterOp = registry.get('filter');
  console.log('Filter operator:', filterOp.description);
}

// List all registered operators
const operators = registry.list();
console.log('Available operators:', operators);
```

### PluginManager

Manages dynamic loading and registration of operator plugins.

```typescript
class PluginManager {
  constructor(registry: OperatorRegistry);
  
  loadPlugin(pluginPath: string): Promise<void>;
  unloadPlugin(pluginName: string): Promise<void>;
  
  loadFromDirectory(directory: string): Promise<void>;
  
  getLoadedPlugins(): string[];
  
  enableHotReload(directory: string): void;
  disableHotReload(): void;
}
```

**Example:**
```typescript
import { PluginManager, OperatorRegistry } from 'json-data-processor-sdk';

const registry = new OperatorRegistry();
const pluginManager = new PluginManager(registry);

// Load a single plugin
await pluginManager.loadPlugin('./plugins/custom-operator.js');

// Load all plugins from directory
await pluginManager.loadFromDirectory('./plugins');

// Enable hot reloading for development
pluginManager.enableHotReload('./plugins');
```

## Registry Options

Configure registry behavior:

```typescript
interface RegistryOptions {
  validateOnRegister?: boolean;
  allowOverwrite?: boolean;
  enableMetrics?: boolean;
  maxOperators?: number;
}
```

**Properties:**
- `validateOnRegister` - Validate operator interface on registration (default: true)
- `allowOverwrite` - Allow overwriting existing operators (default: false)
- `enableMetrics` - Track operator usage metrics (default: false)
- `maxOperators` - Maximum number of registered operators (default: unlimited)

## Operator Metadata

Information about registered operators:

```typescript
interface OperatorMetadata {
  name: string;
  description: string;
  version?: string;
  author?: string;
  tags?: string[];
  inputSchema: JSONSchema;
  outputSchema: JSONSchema;
  parameters?: ParameterSchema[];
  examples?: OperatorExample[];
  registeredAt: Date;
  usageCount?: number;
}

interface ParameterSchema {
  name: string;
  type: string;
  description: string;
  required: boolean;
  default?: any;
  validation?: JSONSchema;
}

interface OperatorExample {
  title: string;
  description: string;
  input: any;
  parameters: any;
  output: any;
}
```

**Example:**
```typescript
const metadata = registry.getMetadata('filter');
console.log('Operator info:', {
  name: metadata.name,
  description: metadata.description,
  parameters: metadata.parameters,
  examples: metadata.examples
});
```

## Plugin Development

Create custom operators as plugins:

```typescript
// custom-operator.js
import { Operator } from 'json-data-processor-sdk';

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
  execute: (input, params) => {
    // Custom transformation logic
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

// Export for plugin system
export default {
  operators: [customOperator],
  metadata: {
    name: 'custom-transform-plugin',
    version: '1.0.0',
    author: 'Your Name'
  }
};
```

## Hot Reloading

Enable hot reloading for development:

```typescript
import { HotLoader } from 'json-data-processor-sdk';

const hotLoader = new HotLoader(registry);

// Watch directory for changes
hotLoader.watch('./plugins', {
  onReload: (operatorName) => {
    console.log(`Reloaded operator: ${operatorName}`);
  },
  onError: (error) => {
    console.error('Hot reload error:', error);
  }
});

// Manually trigger reload
await hotLoader.reload('custom-operator');
```

## Dependency Management

Handle operator dependencies:

```typescript
import { DependencyManager } from 'json-data-processor-sdk';

const depManager = new DependencyManager(registry);

// Register operator with dependencies
registry.register('complexOperator', complexOperator, {
  dependencies: ['filter', 'sort', 'group']
});

// Check dependencies
const missing = depManager.checkDependencies('complexOperator');
if (missing.length > 0) {
  console.log('Missing dependencies:', missing);
}

// Auto-resolve dependencies
await depManager.resolveDependencies('complexOperator');
```

## Registry Events

Listen to registry events:

```typescript
registry.on('register', (name, operator) => {
  console.log(`Registered operator: ${name}`);
});

registry.on('unregister', (name) => {
  console.log(`Unregistered operator: ${name}`);
});

registry.on('error', (error) => {
  console.error('Registry error:', error);
});
```

## Validation

Validate operators and inputs:

```typescript
// Validate operator interface
const validation = registry.validateOperator(customOperator);
if (!validation.isValid) {
  console.log('Validation errors:', validation.errors);
}

// Validate input data
const inputValidation = registry.validate('filter', inputData);
if (!inputValidation.isValid) {
  console.log('Input validation errors:', inputValidation.errors);
}
```

## Best Practices

### 1. Operator Naming
```typescript
// Good: descriptive, kebab-case
registry.register('filter-by-date', dateFilterOperator);
registry.register('aggregate-sales', salesAggregator);

// Avoid: generic names, camelCase
registry.register('op1', someOperator); // Too generic
registry.register('filterByDate', dateFilterOperator); // Use kebab-case
```

### 2. Error Handling
```typescript
try {
  registry.register('myOperator', operator);
} catch (error) {
  if (error instanceof RegistrationError) {
    console.log('Registration failed:', error.message);
  }
}
```

### 3. Metadata Documentation
```typescript
const wellDocumentedOperator: Operator<Dataset, Dataset> = {
  name: 'advanced-filter',
  description: 'Advanced filtering with multiple conditions and custom logic',
  // ... implementation
};

// Add rich metadata
registry.register('advanced-filter', wellDocumentedOperator, {
  metadata: {
    version: '2.1.0',
    author: 'Data Team',
    tags: ['filter', 'advanced', 'conditions'],
    examples: [
      {
        title: 'Filter by multiple conditions',
        description: 'Filter data using AND/OR logic',
        input: sampleDataset,
        parameters: { /* ... */ },
        output: expectedResult
      }
    ]
  }
});
```