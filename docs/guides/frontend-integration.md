# Frontend Integration Guide

Learn how to integrate the JSON Data Processor SDK with frontend workflow editors and applications.

## Overview

The SDK provides specialized utilities for frontend integration, enabling seamless workflow editing experiences with visual node-based editors. It handles data format conversion, operator metadata, and real-time validation.

## Installation

```bash
npm install json-data-processor-sdk
```

For browser environments, you can also use the UMD build:

```html
<script src="https://unpkg.com/json-data-processor-sdk/dist/index.umd.js"></script>
```

## Basic Frontend Setup

### 1. Initialize the SDK

```typescript
import { 
  OperatorRegistry,
  WorkflowAdapter,
  OperatorMetadata,
  DataConverter,
  ErrorFormatter
} from 'json-data-processor-sdk/frontend';

// Set up the registry with built-in operators
const registry = new OperatorRegistry();
registry.registerBuiltInOperators();

// Create frontend adapter
const adapter = new WorkflowAdapter(registry);
```

### 2. Get Operator Metadata for UI

```typescript
// Get all available operators for the palette
const operators = adapter.getOperatorMetadata();

operators.forEach(op => {
  console.log({
    name: op.name,
    description: op.description,
    category: op.category,
    inputs: op.inputs,
    outputs: op.outputs,
    parameters: op.parameters
  });
});
```

### 3. Convert Data Formats

```typescript
import { DataConverter } from 'json-data-processor-sdk/frontend';

// Convert from various formats to Dataset
const csvData = `name,age,city
Alice,25,New York
Bob,30,London`;

const dataset = DataConverter.fromCSV(csvData);

// Convert from JSON array
const jsonArray = [
  { name: 'Alice', age: 25, city: 'New York' },
  { name: 'Bob', age: 30, city: 'London' }
];

const datasetFromJson = DataConverter.fromArray(jsonArray);

// Convert back to various formats
const backToCsv = DataConverter.toCSV(dataset);
const backToJson = DataConverter.toArray(dataset);
```

## Workflow Editor Integration

### React Integration Example

```tsx
import React, { useState, useCallback } from 'react';
import { 
  WorkflowAdapter, 
  OperatorRegistry,
  DataPreview 
} from 'json-data-processor-sdk/frontend';

const WorkflowEditor: React.FC = () => {
  const [registry] = useState(() => {
    const reg = new OperatorRegistry();
    reg.registerBuiltInOperators();
    return reg;
  });
  
  const [adapter] = useState(() => new WorkflowAdapter(registry));
  const [workflow, setWorkflow] = useState(null);
  const [previewData, setPreviewData] = useState(null);

  // Get operator palette
  const operators = adapter.getOperatorMetadata();

  // Handle node configuration
  const handleNodeConfig = useCallback((nodeId: string, config: any) => {
    const updatedWorkflow = adapter.updateNodeConfig(workflow, nodeId, config);
    setWorkflow(updatedWorkflow);
    
    // Generate preview data
    const preview = adapter.generatePreview(updatedWorkflow, nodeId);
    setPreviewData(preview);
  }, [workflow, adapter]);

  // Validate workflow
  const validation = workflow ? adapter.validateWorkflow(workflow) : null;

  return (
    <div className="workflow-editor">
      <div className="operator-palette">
        {operators.map(op => (
          <div key={op.name} className="operator-item">
            <h4>{op.displayName}</h4>
            <p>{op.description}</p>
            <div className="operator-ports">
              <div>Inputs: {op.inputs.join(', ')}</div>
              <div>Outputs: {op.outputs.join(', ')}</div>
            </div>
          </div>
        ))}
      </div>
      
      <div className="workflow-canvas">
        {/* Your workflow canvas implementation */}
        {workflow && (
          <WorkflowCanvas 
            workflow={workflow}
            onNodeConfig={handleNodeConfig}
            validation={validation}
          />
        )}
      </div>
      
      <div className="data-preview">
        {previewData && (
          <DataPreview 
            data={previewData}
            maxRows={100}
            showTypes={true}
          />
        )}
      </div>
    </div>
  );
};
```

### Vue.js Integration Example

```vue
<template>
  <div class="workflow-editor">
    <div class="operator-palette">
      <div 
        v-for="operator in operators" 
        :key="operator.name"
        class="operator-item"
        @dragstart="handleDragStart(operator)"
        draggable="true"
      >
        <h4>{{ operator.displayName }}</h4>
        <p>{{ operator.description }}</p>
      </div>
    </div>
    
    <div class="workflow-canvas" @drop="handleDrop" @dragover.prevent>
      <workflow-node
        v-for="node in workflow?.nodes"
        :key="node.id"
        :node="node"
        @config-change="handleNodeConfig"
      />
    </div>
    
    <div class="properties-panel" v-if="selectedNode">
      <node-properties
        :node="selectedNode"
        :operator="getOperatorMetadata(selectedNode.operator)"
        @update="handleNodeUpdate"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { 
  WorkflowAdapter, 
  OperatorRegistry 
} from 'json-data-processor-sdk/frontend';

const registry = new OperatorRegistry();
const adapter = new WorkflowAdapter(registry);

const workflow = ref(null);
const selectedNode = ref(null);

const operators = computed(() => adapter.getOperatorMetadata());

onMounted(() => {
  registry.registerBuiltInOperators();
});

const handleDragStart = (operator) => {
  // Handle drag start
};

const handleDrop = (event) => {
  // Handle drop to create new node
};

const handleNodeConfig = (nodeId, config) => {
  const updated = adapter.updateNodeConfig(workflow.value, nodeId, config);
  workflow.value = updated;
};

const getOperatorMetadata = (operatorName) => {
  return adapter.getOperatorMetadata().find(op => op.name === operatorName);
};
</script>
```

## Node Configuration UI

### Dynamic Parameter Forms

```typescript
import { NodeConfig } from 'json-data-processor-sdk/frontend';

const NodeConfigPanel: React.FC<{ node: WorkflowNode, operator: OperatorMetadata }> = ({ 
  node, 
  operator 
}) => {
  const [config, setConfig] = useState(node.params);

  const handleParameterChange = (paramName: string, value: any) => {
    setConfig(prev => ({ ...prev, [paramName]: value }));
  };

  return (
    <div className="node-config-panel">
      <h3>{operator.displayName} Configuration</h3>
      
      {operator.parameters.map(param => (
        <div key={param.name} className="parameter-field">
          <label>{param.displayName}</label>
          
          {param.type === 'string' && (
            <input
              type="text"
              value={config[param.name] || ''}
              onChange={e => handleParameterChange(param.name, e.target.value)}
              placeholder={param.description}
            />
          )}
          
          {param.type === 'number' && (
            <input
              type="number"
              value={config[param.name] || ''}
              onChange={e => handleParameterChange(param.name, Number(e.target.value))}
              min={param.min}
              max={param.max}
            />
          )}
          
          {param.type === 'select' && (
            <select
              value={config[param.name] || ''}
              onChange={e => handleParameterChange(param.name, e.target.value)}
            >
              {param.options.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
          
          {param.type === 'boolean' && (
            <input
              type="checkbox"
              checked={config[param.name] || false}
              onChange={e => handleParameterChange(param.name, e.target.checked)}
            />
          )}
          
          <div className="parameter-help">{param.description}</div>
        </div>
      ))}
      
      <button onClick={() => onConfigUpdate(config)}>
        Apply Configuration
      </button>
    </div>
  );
};
```

## Data Preview and Validation

### Real-time Data Preview

```typescript
import { DataPreview, ErrorFormatter } from 'json-data-processor-sdk/frontend';

const DataPreviewPanel: React.FC<{ 
  workflow: Workflow, 
  nodeId: string,
  sampleData: any 
}> = ({ workflow, nodeId, sampleData }) => {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const generatePreview = async () => {
      try {
        const adapter = new WorkflowAdapter(registry);
        const result = await adapter.generatePreview(workflow, nodeId, sampleData);
        setPreview(result);
        setError(null);
      } catch (err) {
        setError(ErrorFormatter.formatError(err));
        setPreview(null);
      }
    };

    generatePreview();
  }, [workflow, nodeId, sampleData]);

  if (error) {
    return (
      <div className="preview-error">
        <h4>Preview Error</h4>
        <pre>{error.message}</pre>
        {error.suggestions && (
          <div className="error-suggestions">
            <h5>Suggestions:</h5>
            <ul>
              {error.suggestions.map((suggestion, i) => (
                <li key={i}>{suggestion}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="data-preview">
      <h4>Data Preview</h4>
      {preview && (
        <DataPreview
          data={preview}
          maxRows={50}
          showTypes={true}
          showStatistics={true}
        />
      )}
    </div>
  );
};
```

### Input Validation

```typescript
import { ValidationHelper } from 'json-data-processor-sdk/frontend';

const NodeValidator = {
  validateNode: (node: WorkflowNode, operator: OperatorMetadata) => {
    const errors = [];
    
    // Validate required parameters
    operator.parameters
      .filter(p => p.required)
      .forEach(param => {
        if (!node.params[param.name]) {
          errors.push({
            type: 'missing_parameter',
            parameter: param.name,
            message: `Required parameter '${param.displayName}' is missing`
          });
        }
      });
    
    // Validate parameter types and values
    Object.entries(node.params).forEach(([name, value]) => {
      const param = operator.parameters.find(p => p.name === name);
      if (param) {
        const validation = ValidationHelper.validateParameter(param, value);
        if (!validation.isValid) {
          errors.push(...validation.errors);
        }
      }
    });
    
    return {
      isValid: errors.length === 0,
      errors
    };
  }
};
```

## Performance Optimization

### Lazy Loading and Code Splitting

```typescript
// Lazy load operators
const LazyOperatorLoader = {
  async loadOperator(name: string) {
    switch (name) {
      case 'advanced-analytics':
        const { advancedAnalytics } = await import('./operators/advanced-analytics');
        return advancedAnalytics;
      case 'machine-learning':
        const { machineLearning } = await import('./operators/machine-learning');
        return machineLearning;
      default:
        throw new Error(`Unknown operator: ${name}`);
    }
  }
};

// Register operators on demand
const registry = new OperatorRegistry({
  lazyLoader: LazyOperatorLoader
});
```

### Virtual Scrolling for Large Datasets

```typescript
import { VirtualizedDataPreview } from 'json-data-processor-sdk/frontend';

const LargeDataPreview: React.FC<{ data: Dataset }> = ({ data }) => {
  return (
    <VirtualizedDataPreview
      data={data}
      rowHeight={30}
      visibleRows={20}
      onRowClick={(row, index) => {
        console.log('Clicked row:', row, 'at index:', index);
      }}
    />
  );
};
```

## Error Handling and User Feedback

### User-Friendly Error Messages

```typescript
import { ErrorFormatter } from 'json-data-processor-sdk/frontend';

const ErrorDisplay: React.FC<{ error: Error }> = ({ error }) => {
  const formattedError = ErrorFormatter.formatForUser(error);
  
  return (
    <div className={`error-display ${formattedError.severity}`}>
      <div className="error-icon">
        {formattedError.severity === 'error' ? '❌' : '⚠️'}
      </div>
      
      <div className="error-content">
        <h4>{formattedError.title}</h4>
        <p>{formattedError.message}</p>
        
        {formattedError.suggestions && (
          <div className="error-suggestions">
            <h5>How to fix:</h5>
            <ul>
              {formattedError.suggestions.map((suggestion, i) => (
                <li key={i}>{suggestion}</li>
              ))}
            </ul>
          </div>
        )}
        
        {formattedError.documentation && (
          <a 
            href={formattedError.documentation} 
            target="_blank" 
            rel="noopener noreferrer"
          >
            View Documentation
          </a>
        )}
      </div>
    </div>
  );
};
```

## Testing Frontend Integration

### Unit Tests

```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import { WorkflowEditor } from './WorkflowEditor';

describe('WorkflowEditor', () => {
  it('should display operator palette', () => {
    render(<WorkflowEditor />);
    
    expect(screen.getByText('Filter')).toBeInTheDocument();
    expect(screen.getByText('Sort')).toBeInTheDocument();
    expect(screen.getByText('Group')).toBeInTheDocument();
  });
  
  it('should validate node configuration', async () => {
    render(<WorkflowEditor />);
    
    // Add a filter node
    const filterNode = screen.getByText('Filter');
    fireEvent.dragStart(filterNode);
    
    const canvas = screen.getByTestId('workflow-canvas');
    fireEvent.drop(canvas);
    
    // Configure the node with invalid parameters
    const configPanel = screen.getByTestId('node-config');
    const columnInput = screen.getByLabelText('Column');
    fireEvent.change(columnInput, { target: { value: '' } });
    
    // Should show validation error
    expect(screen.getByText('Column is required')).toBeInTheDocument();
  });
});
```

### Integration Tests

```typescript
import { WorkflowAdapter, OperatorRegistry } from 'json-data-processor-sdk/frontend';

describe('Frontend Integration', () => {
  let registry: OperatorRegistry;
  let adapter: WorkflowAdapter;
  
  beforeEach(() => {
    registry = new OperatorRegistry();
    registry.registerBuiltInOperators();
    adapter = new WorkflowAdapter(registry);
  });
  
  it('should generate correct workflow from UI interactions', () => {
    const workflow = adapter.createWorkflow();
    
    // Add nodes
    const inputNode = adapter.addNode(workflow, 'input', 'input');
    const filterNode = adapter.addNode(workflow, 'filter', 'filter', {
      column: 'age',
      operator: 'gt',
      value: 25
    });
    
    // Connect nodes
    adapter.connectNodes(workflow, inputNode.id, filterNode.id);
    
    // Validate workflow
    const validation = adapter.validateWorkflow(workflow);
    expect(validation.isValid).toBe(true);
  });
});
```

## Best Practices

### 1. State Management
```typescript
// Use proper state management for complex workflows
const useWorkflowState = () => {
  const [workflow, setWorkflow] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [validation, setValidation] = useState(null);
  
  const updateWorkflow = useCallback((updater) => {
    setWorkflow(prev => {
      const updated = updater(prev);
      setValidation(adapter.validateWorkflow(updated));
      return updated;
    });
  }, []);
  
  return { workflow, selectedNode, validation, updateWorkflow };
};
```

### 2. Performance Optimization
```typescript
// Debounce expensive operations
const useDebouncedPreview = (workflow, nodeId, delay = 300) => {
  const [preview, setPreview] = useState(null);
  
  useEffect(() => {
    const timer = setTimeout(async () => {
      if (workflow && nodeId) {
        const result = await adapter.generatePreview(workflow, nodeId);
        setPreview(result);
      }
    }, delay);
    
    return () => clearTimeout(timer);
  }, [workflow, nodeId, delay]);
  
  return preview;
};
```

### 3. Accessibility
```typescript
// Ensure keyboard navigation and screen reader support
const AccessibleWorkflowNode: React.FC<{ node: WorkflowNode }> = ({ node }) => {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${node.operator} node`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          onNodeSelect(node);
        }
      }}
    >
      {/* Node content */}
    </div>
  );
};
```

## Troubleshooting

### Common Issues

1. **Operator not found**: Ensure operators are registered before use
2. **Invalid workflow**: Check node connections and parameter validation
3. **Performance issues**: Use virtualization for large datasets
4. **Memory leaks**: Properly cleanup event listeners and subscriptions

### Debug Mode

```typescript
// Enable debug mode for detailed logging
const adapter = new WorkflowAdapter(registry, {
  debug: true,
  logLevel: 'verbose'
});

// Access debug information
const debugInfo = adapter.getDebugInfo();
console.log('Workflow execution trace:', debugInfo.trace);
```