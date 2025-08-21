# Examples

This directory contains practical examples demonstrating how to use the JSON Data Processor SDK in various scenarios.

## Files Overview

### 1. Frontend Workflow Editor (`frontend-workflow-editor.html`)
A complete web-based workflow editor that demonstrates:
- Drag-and-drop operator interface
- Visual workflow building
- Node configuration dialogs
- Workflow execution simulation
- Real-time results display

**Features:**
- Interactive canvas for building workflows
- Operator palette with all built-in operators
- Node configuration with parameter forms
- Sample data input and execution
- Save/load workflow functionality

**Usage:**
```bash
# Serve the file with a local server
npx http-server examples/
# Then open http://localhost:8080/frontend-workflow-editor.html
```

### 2. Advanced Workflow Builder (`advanced-workflow-builder.html`)
An enhanced workflow editor with professional features:
- Modern, responsive UI design
- Advanced node styling and animations
- Zoom and pan controls
- Multiple sample data sets
- Real-time data preview
- Enhanced error handling and validation

**Features:**
- Professional dashboard-style interface
- Tabbed sample data management
- Live data preview with processing simulation
- Zoom controls and canvas navigation
- Enhanced operator categorization
- Modern CSS styling with gradients and animations

**Usage:**
```bash
npx http-server examples/
# Then open http://localhost:8080/advanced-workflow-builder.html
```

### 3. Backend API Service (`backend-api-service.js`)
A complete REST API server demonstrating:
- Express.js integration with the SDK
- RESTful endpoints for workflow execution
- Operator management and discovery
- Request validation and error handling
- Performance monitoring

**Features:**
- `/api/operators` - List available operators
- `/api/execute` - Execute workflows
- `/api/validate` - Validate workflows and data
- `/api/examples` - Get example workflows
- Health checks and monitoring

**Usage:**
```bash
cd examples/
npm install express cors helmet compression express-rate-limit
node backend-api-service.js
# Server runs on http://localhost:3000
```

### 4. Real-time Data Processor (`real-time-data-processor.js`)
Advanced real-time data processing system with WebSocket support:
- Live data streaming and processing
- WebSocket-based real-time dashboard
- Multiple data generators (sales, IoT, user activity)
- Real-time metrics and monitoring
- Interactive workflow management

**Features:**
- Real-time data generation and processing
- WebSocket communication for live updates
- Interactive dashboard with charts and metrics
- Multiple workflow support
- Live data visualization
- Performance monitoring and statistics

**Usage:**
```bash
cd examples/
npm install express ws node-fetch
node real-time-data-processor.js
# Server runs on http://localhost:3001
# Dashboard: http://localhost:3001/real-time-dashboard.html
```

### 5. Data Pipeline Orchestrator (`data-pipeline-orchestrator.js`)
Enterprise-grade pipeline orchestration system:
- Cron-based scheduling
- Pipeline management and monitoring
- Error handling and retry logic
- Execution history and logging
- CLI interface for management

**Features:**
- Scheduled pipeline execution with cron expressions
- Automatic retry logic with configurable attempts
- Comprehensive logging and execution history
- Input data archiving and output management
- Notification system (email, webhook, Slack)
- CLI interface for pipeline management

**Usage:**
```bash
cd examples/
npm install node-cron
node data-pipeline-orchestrator.js help
# Available commands: list, status, run, metrics, logs
```

### 6. Common Scenarios (`common-scenarios.js`)
Comprehensive examples of typical data processing scenarios:
- Sales performance analysis
- Regional market analysis
- Product category analysis
- Customer segmentation
- Data quality and cleaning
- Time series analysis

**Usage:**
```bash
node examples/common-scenarios.js
```

## Quick Start Examples

### Basic Operator Usage

```javascript
import { filter, sort, group } from 'json-data-processor-sdk';

const data = {
  columns: ['name', 'age', 'city', 'salary'],
  rows: [
    { name: 'Alice', age: 25, city: 'New York', salary: 50000 },
    { name: 'Bob', age: 30, city: 'London', salary: 60000 },
    { name: 'Charlie', age: 35, city: 'Tokyo', salary: 55000 }
  ]
};

// Filter adults
const adults = filter.execute(data, {
  column: 'age',
  operator: 'gte',
  value: 30
});

// Sort by salary
const sorted = sort.execute(adults, {
  by: [{ column: 'salary', direction: 'desc' }]
});

console.log('Top earners:', sorted.rows);
```

### Workflow Execution

```javascript
import { ExecutionEngine, OperatorRegistry } from 'json-data-processor-sdk';

const registry = new OperatorRegistry();
const engine = new ExecutionEngine(registry);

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
        column: 'salary',
        operator: 'gt',
        value: 50000
      },
      inputs: ['data'],
      outputs: ['result']
    }
  ],
  edges: [
    { from: 'input1', to: 'filter1', fromPort: 'data', toPort: 'data' }
  ]
};

const result = await engine.execute(workflow, { input1: data });
console.log('High earners:', result);
```

## Example Scenarios

### 1. E-commerce Analytics
```javascript
// Analyze product sales, customer behavior, and revenue trends
const ecommerceAnalysis = () => {
  // Filter recent orders
  const recentOrders = filter.execute(ordersData, {
    column: 'date',
    operator: 'gte',
    value: '2024-01-01'
  });
  
  // Group by product category
  const categoryStats = group.execute(recentOrders, {
    by: 'category',
    aggregations: [
      { column: 'amount', function: 'sum', alias: 'total_revenue' },
      { column: 'quantity', function: 'sum', alias: 'units_sold' }
    ]
  });
  
  return categoryStats;
};
```

### 2. Financial Reporting
```javascript
// Generate financial reports with calculations
const financialReport = () => {
  // Add calculated fields
  const enhanced = javascript.execute([transactionData], {
    code: `
      return {
        columns: [...input1.columns, 'profit_margin', 'tax_amount'],
        rows: input1.rows.map(row => ({
          ...row,
          profit_margin: ((row.revenue - row.cost) / row.revenue * 100).toFixed(2),
          tax_amount: row.revenue * 0.08
        }))
      };
    `,
    inputNames: ['input1'],
    outputType: 'dataset'
  });
  
  return enhanced;
};
```

### 3. Data Cleaning Pipeline
```javascript
// Clean and standardize messy data
const cleanData = (rawData) => {
  // Remove invalid records
  const filtered = filter.execute(rawData, {
    column: 'email',
    operator: 'contains',
    value: '@'
  });
  
  // Standardize formats
  const cleaned = javascript.execute([filtered], {
    code: `
      return {
        columns: input1.columns,
        rows: input1.rows.map(row => ({
          ...row,
          name: row.name.trim().toLowerCase(),
          email: row.email.toLowerCase(),
          phone: row.phone.replace(/[^0-9]/g, '')
        }))
      };
    `,
    inputNames: ['input1'],
    outputType: 'dataset'
  });
  
  return cleaned;
};
```

## Integration Examples

### Frontend Integration
The workflow editor examples show how to:
- Build visual workflow interfaces with drag-and-drop
- Handle real-time data updates with WebSockets
- Create responsive, modern UI designs
- Configure operator parameters dynamically
- Execute workflows in the browser
- Display results with live previews
- Handle errors gracefully with user feedback

### Backend Integration
The API service examples demonstrate:
- Creating REST endpoints for workflow execution
- Real-time data processing with streaming
- Pipeline orchestration and scheduling
- Validating requests and responses
- Handling authentication and rate limiting
- Monitoring performance and logging
- Serving static assets and dashboards

### Real-time Processing
The real-time processor shows:
- WebSocket-based live data streaming
- Real-time dashboard with metrics
- Multiple concurrent workflow execution
- Live data visualization and charts
- Performance monitoring and alerting

### Enterprise Features
The pipeline orchestrator demonstrates:
- Cron-based scheduling and automation
- Error handling and retry mechanisms
- Comprehensive logging and auditing
- CLI-based management interface
- Notification systems integration

### Custom Operators
```javascript
// Create custom operators for specific business logic
const customOperator = {
  name: 'calculateCommission',
  description: 'Calculate sales commission',
  inputSchema: datasetSchema,
  outputSchema: datasetSchema,
  execute: (input, params) => {
    const enhanced = input.rows.map(row => ({
      ...row,
      commission: row.sales_amount * (params.rate || 0.05)
    }));
    
    return {
      columns: [...input.columns, 'commission'],
      rows: enhanced
    };
  }
};

registry.register('calculateCommission', customOperator);
```

## Testing Examples

### Unit Testing
```javascript
describe('Data Processing', () => {
  it('should filter data correctly', () => {
    const result = filter.execute(testData, {
      column: 'status',
      operator: 'eq',
      value: 'active'
    });
    
    expect(result.rows).toHaveLength(2);
    expect(result.rows.every(r => r.status === 'active')).toBe(true);
  });
});
```

### Integration Testing
```javascript
describe('Workflow Execution', () => {
  it('should execute complex workflow', async () => {
    const result = await engine.execute(complexWorkflow, testInputs);
    
    expect(result).toBeDefined();
    expect(result.rows).toHaveLength(expectedLength);
  });
});
```

## Performance Examples

### Large Dataset Processing
```javascript
// Process large datasets efficiently
const processLargeDataset = async (largeData) => {
  const engine = new ExecutionEngine(registry, validator, {
    enableStreaming: true,
    maxConcurrency: 4
  });
  
  const result = await engine.execute(workflow, { input: largeData });
  return result;
};
```

### Streaming Processing
```javascript
// Stream processing for real-time data
const streamProcessor = new StreamingProcessor(engine);
const stream = streamProcessor.executeStream(workflow, inputs);

for await (const chunk of stream) {
  console.log('Processed chunk:', chunk);
}
```

## Getting Started

1. **Choose an example** that matches your use case
2. **Install dependencies** if needed (Express.js for backend examples)
3. **Run the example** and examine the output
4. **Modify parameters** to see how they affect results
5. **Adapt the code** for your specific requirements

## Next Steps

- Read the [API Documentation](../docs/api/README.md) for detailed reference
- Check the [User Guides](../docs/guides/README.md) for comprehensive tutorials
- Explore the [Test Suite](../test/) for more usage examples
- Join our community for support and discussions

## Contributing

Found a bug or want to add an example? Please:
1. Fork the repository
2. Create a feature branch
3. Add your example with documentation
4. Submit a pull request

We welcome contributions that help others learn and use the SDK effectively!