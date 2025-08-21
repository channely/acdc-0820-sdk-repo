/**
 * Backend API Service Example
 * 
 * This example demonstrates how to create a REST API service using the
 * JSON Data Processor SDK for backend data processing workflows.
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');

// Import SDK components (in a real implementation)
// const { 
//   ExecutionEngine, 
//   OperatorRegistry, 
//   DataValidator,
//   filter, sort, group, merge, slice, renameColumns, javascript
// } = require('json-data-processor-sdk');

// Mock SDK for demonstration purposes
const mockSDK = {
  ExecutionEngine: class {
    constructor(registry, validator, options = {}) {
      this.registry = registry;
      this.validator = validator;
      this.options = options;
    }
    
    async execute(workflow, inputs) {
      // Simulate workflow execution
      console.log('Executing workflow:', workflow.nodes.length, 'nodes');
      
      // Simple simulation - in reality this would execute the actual workflow
      let result = inputs.input || inputs[Object.keys(inputs)[0]];
      
      for (const node of workflow.nodes) {
        if (node.operator === 'filter' && node.params.column) {
          result = {
            ...result,
            rows: result.rows.filter(row => {
              const value = row[node.params.column];
              const filterValue = node.params.value;
              
              switch (node.params.operator) {
                case 'eq': return value == filterValue;
                case 'gt': return value > filterValue;
                case 'lt': return value < filterValue;
                case 'contains': return String(value).includes(filterValue);
                default: return true;
              }
            })
          };
        } else if (node.operator === 'sort' && node.params.by) {
          const column = typeof node.params.by === 'string' ? node.params.by : node.params.by[0].column;
          const direction = typeof node.params.by === 'string' ? 'asc' : node.params.by[0].direction;
          
          result = {
            ...result,
            rows: [...result.rows].sort((a, b) => {
              const aVal = a[column];
              const bVal = b[column];
              const dir = direction === 'desc' ? -1 : 1;
              
              if (aVal < bVal) return -1 * dir;
              if (aVal > bVal) return 1 * dir;
              return 0;
            })
          };
        }
      }
      
      return result;
    }
    
    validateWorkflow(workflow) {
      return {
        isValid: true,
        errors: []
      };
    }
  },
  
  OperatorRegistry: class {
    constructor() {
      this.operators = new Map();
    }
    
    register(name, operator) {
      this.operators.set(name, operator);
    }
    
    get(name) {
      return this.operators.get(name);
    }
    
    list() {
      return Array.from(this.operators.keys());
    }
  },
  
  DataValidator: class {
    validate(data, schema) {
      return { isValid: true, errors: [] };
    }
  }
};

class DataProcessingAPI {
  constructor() {
    this.app = express();
    this.setupMiddleware();
    this.setupSDK();
    this.setupRoutes();
    this.setupErrorHandling();
  }
  
  setupMiddleware() {
    // Security middleware
    this.app.use(helmet());
    this.app.use(cors({
      origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
      credentials: true
    }));
    
    // Rate limiting
    const limiter = rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100, // limit each IP to 100 requests per windowMs
      message: 'Too many requests from this IP, please try again later.'
    });
    this.app.use('/api/', limiter);
    
    // Compression and parsing
    this.app.use(compression());
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true }));
    
    // Request logging
    this.app.use((req, res, next) => {
      console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
      next();
    });
  }
  
  setupSDK() {
    // Initialize SDK components
    this.registry = new mockSDK.OperatorRegistry();
    this.validator = new mockSDK.DataValidator();
    this.engine = new mockSDK.ExecutionEngine(this.registry, this.validator, {
      enableCaching: true,
      maxConcurrency: 4,
      timeout: 30000
    });
    
    // Register built-in operators (mock)
    const operators = ['filter', 'sort', 'group', 'merge', 'slice', 'renameColumns', 'javascript'];
    operators.forEach(op => {
      this.registry.register(op, { name: op, execute: () => {} });
    });
  }
  
  setupRoutes() {
    // Health check
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        version: '1.0.0'
      });
    });
    
    // API documentation
    this.app.get('/api', (req, res) => {
      res.json({
        name: 'JSON Data Processor API',
        version: '1.0.0',
        endpoints: {
          'GET /api/operators': 'List available operators',
          'POST /api/execute': 'Execute a workflow',
          'POST /api/validate': 'Validate workflow or data',
          'GET /api/examples': 'Get example workflows'
        }
      });
    });
    
    // List available operators
    this.app.get('/api/operators', (req, res) => {
      try {
        const operators = this.registry.list().map(name => ({
          name,
          description: this.getOperatorDescription(name),
          inputSchema: this.getOperatorInputSchema(name),
          outputSchema: this.getOperatorOutputSchema(name),
          parameters: this.getOperatorParameters(name)
        }));
        
        res.json({
          success: true,
          data: operators
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error.message
        });
      }
    });
    
    // Execute workflow
    this.app.post('/api/execute', async (req, res) => {
      try {
        const { workflow, inputs, options = {} } = req.body;
        
        // Validate request
        if (!workflow || !inputs) {
          return res.status(400).json({
            success: false,
            error: 'Missing required fields: workflow and inputs'
          });
        }
        
        // Validate workflow
        const validation = this.engine.validateWorkflow(workflow);
        if (!validation.isValid) {
          return res.status(400).json({
            success: false,
            error: 'Invalid workflow',
            details: validation.errors
          });
        }
        
        // Execute workflow
        const startTime = Date.now();
        const result = await this.engine.execute(workflow, inputs);
        const executionTime = Date.now() - startTime;
        
        res.json({
          success: true,
          data: result,
          metadata: {
            executionTime,
            nodeCount: workflow.nodes.length,
            edgeCount: workflow.edges.length
          }
        });
        
      } catch (error) {
        console.error('Execution error:', error);
        res.status(500).json({
          success: false,
          error: error.message,
          stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
      }
    });
    
    // Validate workflow or data
    this.app.post('/api/validate', (req, res) => {
      try {
        const { type, data } = req.body;
        
        let validation;
        if (type === 'workflow') {
          validation = this.engine.validateWorkflow(data);
        } else if (type === 'dataset') {
          validation = this.validator.validate(data, this.getDatasetSchema());
        } else {
          return res.status(400).json({
            success: false,
            error: 'Invalid validation type. Use "workflow" or "dataset"'
          });
        }
        
        res.json({
          success: true,
          data: validation
        });
        
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error.message
        });
      }
    });
    
    // Get example workflows
    this.app.get('/api/examples', (req, res) => {
      const examples = this.getExampleWorkflows();
      res.json({
        success: true,
        data: examples
      });
    });
    
    // Execute single operator (for testing)
    this.app.post('/api/operators/:operatorName/execute', async (req, res) => {
      try {
        const { operatorName } = req.params;
        const { input, parameters } = req.body;
        
        const operator = this.registry.get(operatorName);
        if (!operator) {
          return res.status(404).json({
            success: false,
            error: `Operator '${operatorName}' not found`
          });
        }
        
        // In a real implementation, this would execute the actual operator
        const result = { message: `Simulated execution of ${operatorName}`, input, parameters };
        
        res.json({
          success: true,
          data: result
        });
        
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error.message
        });
      }
    });
    
    // Serve static files (like the frontend example)
    this.app.use('/examples', express.static('examples'));
  }
  
  setupErrorHandling() {
    // 404 handler
    this.app.use((req, res) => {
      res.status(404).json({
        success: false,
        error: 'Endpoint not found',
        path: req.path
      });
    });
    
    // Global error handler
    this.app.use((error, req, res, next) => {
      console.error('Unhandled error:', error);
      
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
      });
    });
  }
  
  // Helper methods
  getOperatorDescription(name) {
    const descriptions = {
      filter: 'Filter dataset rows based on conditions',
      sort: 'Sort dataset rows by columns',
      group: 'Group data and apply aggregations',
      merge: 'Join two datasets based on key columns',
      slice: 'Extract subset of data by indices',
      renameColumns: 'Rename dataset columns',
      javascript: 'Execute custom JavaScript transformations'
    };
    return descriptions[name] || 'Data processing operator';
  }
  
  getOperatorInputSchema(name) {
    return {
      type: 'object',
      properties: {
        columns: { type: 'array', items: { type: 'string' } },
        rows: { type: 'array' }
      },
      required: ['columns', 'rows']
    };
  }
  
  getOperatorOutputSchema(name) {
    return this.getOperatorInputSchema(name);
  }
  
  getOperatorParameters(name) {
    const parameters = {
      filter: {
        column: { type: 'string', required: true, description: 'Column to filter by' },
        operator: { type: 'string', required: true, enum: ['eq', 'ne', 'gt', 'lt', 'gte', 'lte', 'contains'] },
        value: { type: 'any', required: true, description: 'Value to compare against' }
      },
      sort: {
        by: { type: 'string|array', required: true, description: 'Column(s) to sort by' }
      },
      group: {
        by: { type: 'string|array', required: true, description: 'Column(s) to group by' },
        aggregations: { type: 'array', required: true, description: 'Aggregation functions to apply' }
      },
      merge: {
        leftKey: { type: 'string', required: true, description: 'Left dataset key column' },
        rightKey: { type: 'string', required: true, description: 'Right dataset key column' },
        type: { type: 'string', required: true, enum: ['inner', 'left', 'right', 'outer'] }
      },
      slice: {
        start: { type: 'number', required: false, description: 'Start index' },
        end: { type: 'number', required: false, description: 'End index' },
        step: { type: 'number', required: false, description: 'Step size' }
      },
      renameColumns: {
        mapping: { type: 'object', required: true, description: 'Column name mapping' }
      },
      javascript: {
        code: { type: 'string', required: true, description: 'JavaScript code to execute' },
        inputNames: { type: 'array', required: true, description: 'Input parameter names' }
      }
    };
    return parameters[name] || {};
  }
  
  getDatasetSchema() {
    return {
      type: 'object',
      properties: {
        columns: { type: 'array', items: { type: 'string' } },
        rows: { type: 'array', items: { type: 'object' } },
        metadata: { type: 'object' }
      },
      required: ['columns', 'rows']
    };
  }
  
  getExampleWorkflows() {
    return [
      {
        name: 'Sales Data Analysis',
        description: 'Filter, sort, and group sales data',
        workflow: {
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
                column: 'amount',
                operator: 'gt',
                value: 100
              },
              inputs: ['data'],
              outputs: ['filtered']
            },
            {
              id: 'sort1',
              type: 'sort',
              operator: 'sort',
              params: {
                by: [{ column: 'amount', direction: 'desc' }]
              },
              inputs: ['filtered'],
              outputs: ['sorted']
            },
            {
              id: 'group1',
              type: 'group',
              operator: 'group',
              params: {
                by: 'category',
                aggregations: [
                  { column: 'amount', function: 'sum', alias: 'total_amount' }
                ]
              },
              inputs: ['sorted'],
              outputs: ['result']
            }
          ],
          edges: [
            { from: 'input1', to: 'filter1', fromPort: 'data', toPort: 'data' },
            { from: 'filter1', to: 'sort1', fromPort: 'filtered', toPort: 'filtered' },
            { from: 'sort1', to: 'group1', fromPort: 'sorted', toPort: 'sorted' }
          ]
        },
        sampleInput: {
          columns: ['id', 'product', 'category', 'amount'],
          rows: [
            { id: 1, product: 'Laptop', category: 'Electronics', amount: 1200 },
            { id: 2, product: 'Mouse', category: 'Electronics', amount: 25 },
            { id: 3, product: 'Chair', category: 'Furniture', amount: 150 }
          ]
        }
      },
      {
        name: 'Data Cleaning',
        description: 'Clean and transform raw data',
        workflow: {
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
              id: 'rename1',
              type: 'renameColumns',
              operator: 'renameColumns',
              params: {
                mapping: {
                  'first_name': 'firstName',
                  'last_name': 'lastName'
                }
              },
              inputs: ['data'],
              outputs: ['renamed']
            },
            {
              id: 'filter1',
              type: 'filter',
              operator: 'filter',
              params: {
                column: 'age',
                operator: 'gte',
                value: 18
              },
              inputs: ['renamed'],
              outputs: ['result']
            }
          ],
          edges: [
            { from: 'input1', to: 'rename1', fromPort: 'data', toPort: 'data' },
            { from: 'rename1', to: 'filter1', fromPort: 'renamed', toPort: 'renamed' }
          ]
        },
        sampleInput: {
          columns: ['first_name', 'last_name', 'age'],
          rows: [
            { first_name: 'John', last_name: 'Doe', age: 25 },
            { first_name: 'Jane', last_name: 'Smith', age: 17 },
            { first_name: 'Bob', last_name: 'Johnson', age: 30 }
          ]
        }
      }
    ];
  }
  
  start(port = 3000) {
    this.app.listen(port, () => {
      console.log(`🚀 Data Processing API Server running on port ${port}`);
      console.log(`📖 API Documentation: http://localhost:${port}/api`);
      console.log(`🏥 Health Check: http://localhost:${port}/health`);
      console.log(`📋 Frontend Example: http://localhost:${port}/examples/frontend-workflow-editor.html`);
    });
  }
}

// Example usage and testing
if (require.main === module) {
  const api = new DataProcessingAPI();
  const port = process.env.PORT || 3000;
  api.start(port);
  
  // Example client code for testing
  setTimeout(async () => {
    console.log('\n🧪 Running example API calls...\n');
    
    try {
      const fetch = require('node-fetch');
      const baseUrl = `http://localhost:${port}`;
      
      // Test health endpoint
      console.log('1. Testing health endpoint...');
      const healthResponse = await fetch(`${baseUrl}/health`);
      const healthData = await healthResponse.json();
      console.log('Health:', healthData.status);
      
      // Test operators list
      console.log('\n2. Testing operators list...');
      const operatorsResponse = await fetch(`${baseUrl}/api/operators`);
      const operatorsData = await operatorsResponse.json();
      console.log('Available operators:', operatorsData.data.map(op => op.name));
      
      // Test workflow execution
      console.log('\n3. Testing workflow execution...');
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
              column: 'age',
              operator: 'gt',
              value: 25
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input1', to: 'filter1', fromPort: 'data', toPort: 'data' }
        ]
      };
      
      const inputs = {
        input1: {
          columns: ['name', 'age'],
          rows: [
            { name: 'Alice', age: 30 },
            { name: 'Bob', age: 20 },
            { name: 'Charlie', age: 35 }
          ]
        }
      };
      
      const executeResponse = await fetch(`${baseUrl}/api/execute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workflow, inputs })
      });
      
      const executeData = await executeResponse.json();
      console.log('Execution result:', executeData.success ? 'Success' : 'Failed');
      if (executeData.success) {
        console.log('Filtered rows:', executeData.data.rows.length);
      }
      
    } catch (error) {
      console.error('Test error:', error.message);
    }
  }, 2000);
}

module.exports = DataProcessingAPI;