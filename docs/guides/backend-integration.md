# Backend Integration Guide

Learn how to integrate the JSON Data Processor SDK with backend Node.js applications and create robust API services.

## Overview

The SDK provides comprehensive backend integration capabilities, including Express.js middleware, streaming support, caching, performance monitoring, and production-ready API endpoints.

## Installation

```bash
npm install json-data-processor-sdk
```

For production environments, also install optional dependencies:

```bash
npm install redis ioredis compression helmet cors
```

## Basic Backend Setup

### 1. Express.js Integration

```typescript
import express from 'express';
import { 
  createWorkflowMiddleware,
  createAPIRoutes,
  OperatorRegistry,
  ExecutionEngine,
  CacheManager,
  PerformanceMonitor
} from 'json-data-processor-sdk/backend';

const app = express();

// Set up the registry and engine
const registry = new OperatorRegistry();
registry.registerBuiltInOperators();

const engine = new ExecutionEngine(registry);

// Add middleware
app.use(express.json({ limit: '50mb' }));
app.use(createWorkflowMiddleware(engine));

// Add API routes
app.use('/api/workflow', createAPIRoutes(engine));

// Start server
app.listen(3000, () => {
  console.log('Workflow API server running on port 3000');
});
```

### 2. Basic Workflow Execution Endpoint

```typescript
import { Request, Response } from 'express';
import { ExecutionEngine, ValidationError, ExecutionError } from 'json-data-processor-sdk';

app.post('/api/execute', async (req: Request, res: Response) => {
  try {
    const { workflow, inputs } = req.body;
    
    // Validate request
    if (!workflow || !inputs) {
      return res.status(400).json({
        error: 'Missing workflow or inputs'
      });
    }
    
    // Execute workflow
    const result = await engine.execute(workflow, inputs);
    
    res.json({
      success: true,
      data: result,
      executionTime: Date.now() - startTime
    });
    
  } catch (error) {
    if (error instanceof ValidationError) {
      res.status(400).json({
        error: 'Validation failed',
        details: error.message,
        field: error.field
      });
    } else if (error instanceof ExecutionError) {
      res.status(500).json({
        error: 'Execution failed',
        details: error.message,
        nodeId: error.nodeId,
        operator: error.operatorName
      });
    } else {
      res.status(500).json({
        error: 'Internal server error',
        details: error.message
      });
    }
  }
});
```

## Advanced API Features

### 1. Streaming Support for Large Datasets

```typescript
import { StreamingHandler } from 'json-data-processor-sdk/backend';

app.post('/api/execute/stream', async (req: Request, res: Response) => {
  try {
    const { workflow, inputs } = req.body;
    
    // Set up streaming response
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Transfer-Encoding': 'chunked'
    });
    
    const streamingHandler = new StreamingHandler(engine);
    
    const stream = streamingHandler.executeStream(workflow, inputs, {
      chunkSize: 1000,
      onChunk: (chunk, nodeId) => {
        res.write(JSON.stringify({
          type: 'chunk',
          nodeId,
          data: chunk,
          timestamp: Date.now()
        }) + '\n');
      },
      onProgress: (progress) => {
        res.write(JSON.stringify({
          type: 'progress',
          progress: progress.percentage,
          currentNode: progress.currentNode
        }) + '\n');
      }
    });
    
    // Handle completion
    stream.on('end', (result) => {
      res.write(JSON.stringify({
        type: 'complete',
        data: result
      }) + '\n');
      res.end();
    });
    
    stream.on('error', (error) => {
      res.write(JSON.stringify({
        type: 'error',
        error: error.message
      }) + '\n');
      res.end();
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

### 2. Caching and Performance Optimization

```typescript
import { CacheManager, PerformanceMonitor } from 'json-data-processor-sdk/backend';
import Redis from 'ioredis';

// Set up Redis cache
const redis = new Redis(process.env.REDIS_URL);
const cacheManager = new CacheManager(redis);

// Set up performance monitoring
const perfMonitor = new PerformanceMonitor();

// Cached execution endpoint
app.post('/api/execute/cached', async (req: Request, res: Response) => {
  const startTime = Date.now();
  
  try {
    const { workflow, inputs } = req.body;
    
    // Generate cache key
    const cacheKey = cacheManager.generateKey(workflow, inputs);
    
    // Check cache first
    const cached = await cacheManager.get(cacheKey);
    if (cached) {
      return res.json({
        success: true,
        data: cached,
        cached: true,
        executionTime: Date.now() - startTime
      });
    }
    
    // Execute workflow with monitoring
    const executionId = perfMonitor.startExecution();
    const result = await engine.execute(workflow, inputs);
    const stats = perfMonitor.endExecution(executionId);
    
    // Cache result
    await cacheManager.set(cacheKey, result, {
      ttl: 3600, // 1 hour
      tags: ['workflow', 'execution']
    });
    
    res.json({
      success: true,
      data: result,
      cached: false,
      executionTime: Date.now() - startTime,
      performance: stats
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

### 3. Batch Processing

```typescript
app.post('/api/execute/batch', async (req: Request, res: Response) => {
  try {
    const { workflow, inputBatches } = req.body;
    
    if (!Array.isArray(inputBatches)) {
      return res.status(400).json({
        error: 'inputBatches must be an array'
      });
    }
    
    // Process batches in parallel with concurrency limit
    const concurrency = 5;
    const results = [];
    
    for (let i = 0; i < inputBatches.length; i += concurrency) {
      const batch = inputBatches.slice(i, i + concurrency);
      
      const batchPromises = batch.map(async (inputs, index) => {
        try {
          const result = await engine.execute(workflow, inputs);
          return {
            index: i + index,
            success: true,
            data: result
          };
        } catch (error) {
          return {
            index: i + index,
            success: false,
            error: error.message
          };
        }
      });
      
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
      
      // Send progress update
      if (req.headers.accept === 'text/event-stream') {
        res.write(`data: ${JSON.stringify({
          type: 'progress',
          completed: results.length,
          total: inputBatches.length
        })}\n\n`);
      }
    }
    
    res.json({
      success: true,
      results,
      summary: {
        total: results.length,
        successful: results.filter(r => r.success).length,
        failed: results.filter(r => !r.success).length
      }
    });
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

## Database Integration

### 1. PostgreSQL Integration

```typescript
import { Pool } from 'pg';
import { DatabaseOperator } from 'json-data-processor-sdk/backend';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

// Register database operators
const dbOperator = new DatabaseOperator(pool);
registry.register('db-query', dbOperator.createQueryOperator());
registry.register('db-insert', dbOperator.createInsertOperator());
registry.register('db-update', dbOperator.createUpdateOperator());

// Example workflow with database operations
const dbWorkflow = {
  nodes: [
    {
      id: 'query1',
      type: 'db-query',
      operator: 'db-query',
      params: {
        query: 'SELECT * FROM users WHERE active = $1',
        parameters: [true]
      },
      inputs: [],
      outputs: ['users']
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
      inputs: ['users'],
      outputs: ['adults']
    },
    {
      id: 'insert1',
      type: 'db-insert',
      operator: 'db-insert',
      params: {
        table: 'processed_users',
        columns: ['id', 'name', 'age', 'processed_at']
      },
      inputs: ['adults'],
      outputs: ['result']
    }
  ],
  edges: [
    { from: 'query1', to: 'filter1', fromPort: 'users', toPort: 'users' },
    { from: 'filter1', to: 'insert1', fromPort: 'adults', toPort: 'adults' }
  ]
};
```

### 2. MongoDB Integration

```typescript
import { MongoClient } from 'mongodb';
import { MongoOperator } from 'json-data-processor-sdk/backend';

const client = new MongoClient(process.env.MONGODB_URL);
await client.connect();

const mongoOperator = new MongoOperator(client);
registry.register('mongo-find', mongoOperator.createFindOperator());
registry.register('mongo-aggregate', mongoOperator.createAggregateOperator());
registry.register('mongo-insert', mongoOperator.createInsertOperator());
```

## Authentication and Authorization

### 1. JWT Authentication

```typescript
import jwt from 'jsonwebtoken';
import { AuthMiddleware } from 'json-data-processor-sdk/backend';

const authMiddleware = AuthMiddleware.jwt({
  secret: process.env.JWT_SECRET,
  algorithms: ['HS256']
});

// Protect workflow execution endpoints
app.use('/api/execute', authMiddleware);

// Role-based access control
app.use('/api/execute/admin', AuthMiddleware.requireRole('admin'));
```

### 2. API Key Authentication

```typescript
const apiKeyAuth = AuthMiddleware.apiKey({
  header: 'X-API-Key',
  validate: async (key) => {
    // Validate API key against database
    const apiKey = await db.query('SELECT * FROM api_keys WHERE key = $1', [key]);
    return apiKey.rows[0];
  }
});

app.use('/api', apiKeyAuth);
```

## Monitoring and Logging

### 1. Performance Monitoring

```typescript
import { PerformanceMonitor, MetricsCollector } from 'json-data-processor-sdk/backend';

const perfMonitor = new PerformanceMonitor();
const metrics = new MetricsCollector();

// Monitor all executions
engine.on('execution:start', (executionId, workflow) => {
  perfMonitor.startExecution(executionId);
  metrics.increment('workflow.executions.started');
});

engine.on('execution:complete', (executionId, result) => {
  const stats = perfMonitor.endExecution(executionId);
  metrics.timing('workflow.execution.duration', stats.duration);
  metrics.increment('workflow.executions.completed');
});

engine.on('execution:error', (executionId, error) => {
  perfMonitor.endExecution(executionId);
  metrics.increment('workflow.executions.failed');
  metrics.increment(`workflow.errors.${error.constructor.name}`);
});

// Metrics endpoint
app.get('/api/metrics', (req, res) => {
  res.json(metrics.getMetrics());
});
```

### 2. Structured Logging

```typescript
import winston from 'winston';
import { Logger } from 'json-data-processor-sdk/backend';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'workflow.log' }),
    new winston.transports.Console()
  ]
});

// Configure SDK logger
Logger.configure({
  logger,
  logLevel: 'info',
  includeStackTrace: true
});

// Log workflow executions
engine.on('execution:start', (executionId, workflow) => {
  logger.info('Workflow execution started', {
    executionId,
    workflowId: workflow.id,
    nodeCount: workflow.nodes.length
  });
});
```

## Error Handling and Recovery

### 1. Circuit Breaker Pattern

```typescript
import { CircuitBreaker } from 'json-data-processor-sdk/backend';

const circuitBreaker = new CircuitBreaker({
  failureThreshold: 5,
  resetTimeout: 60000,
  monitoringPeriod: 10000
});

app.post('/api/execute/protected', async (req, res) => {
  try {
    const result = await circuitBreaker.execute(async () => {
      return await engine.execute(req.body.workflow, req.body.inputs);
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    if (error.name === 'CircuitBreakerOpenError') {
      res.status(503).json({
        error: 'Service temporarily unavailable',
        retryAfter: circuitBreaker.getResetTime()
      });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});
```

### 2. Retry Logic

```typescript
import { RetryHandler } from 'json-data-processor-sdk/backend';

const retryHandler = new RetryHandler({
  maxRetries: 3,
  backoffStrategy: 'exponential',
  baseDelay: 1000,
  maxDelay: 10000,
  retryableErrors: ['TimeoutError', 'NetworkError']
});

app.post('/api/execute/retry', async (req, res) => {
  try {
    const result = await retryHandler.execute(async () => {
      return await engine.execute(req.body.workflow, req.body.inputs);
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({
      error: error.message,
      attempts: retryHandler.getAttemptCount()
    });
  }
});
```

## Production Deployment

### 1. Docker Configuration

```dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm ci --only=production

# Copy application code
COPY . .

# Build TypeScript
RUN npm run build

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

# Start application
CMD ["npm", "start"]
```

### 2. Environment Configuration

```typescript
import { config } from 'dotenv';
import { ConfigManager } from 'json-data-processor-sdk/backend';

config();

const configManager = new ConfigManager({
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  database: {
    url: process.env.DATABASE_URL,
    maxConnections: parseInt(process.env.DB_MAX_CONNECTIONS) || 10
  },
  redis: {
    url: process.env.REDIS_URL,
    keyPrefix: process.env.REDIS_KEY_PREFIX || 'workflow:'
  },
  execution: {
    maxConcurrency: parseInt(process.env.MAX_CONCURRENCY) || 5,
    timeout: parseInt(process.env.EXECUTION_TIMEOUT) || 30000,
    enableCaching: process.env.ENABLE_CACHING === 'true'
  }
});

// Validate configuration
const validation = configManager.validate();
if (!validation.isValid) {
  console.error('Configuration validation failed:', validation.errors);
  process.exit(1);
}
```

### 3. Health Checks

```typescript
app.get('/health', async (req, res) => {
  const health = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version,
    checks: {}
  };

  try {
    // Check database connection
    await pool.query('SELECT 1');
    health.checks.database = 'ok';
  } catch (error) {
    health.checks.database = 'error';
    health.status = 'error';
  }

  try {
    // Check Redis connection
    await redis.ping();
    health.checks.redis = 'ok';
  } catch (error) {
    health.checks.redis = 'error';
    health.status = 'degraded';
  }

  // Check operator registry
  health.checks.operators = {
    count: registry.list().length,
    status: 'ok'
  };

  const statusCode = health.status === 'ok' ? 200 : 
                    health.status === 'degraded' ? 200 : 503;

  res.status(statusCode).json(health);
});
```

## Testing Backend Integration

### 1. Unit Tests

```typescript
import request from 'supertest';
import { app } from '../src/app';

describe('Workflow API', () => {
  it('should execute simple workflow', async () => {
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
          { name: 'Bob', age: 20 }
        ]
      }
    };

    const response = await request(app)
      .post('/api/execute')
      .send({ workflow, inputs })
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.rows).toHaveLength(1);
    expect(response.body.data.rows[0].name).toBe('Alice');
  });
});
```

### 2. Integration Tests

```typescript
import { TestServer } from 'json-data-processor-sdk/testing';

describe('Backend Integration', () => {
  let server: TestServer;

  beforeAll(async () => {
    server = new TestServer();
    await server.start();
  });

  afterAll(async () => {
    await server.stop();
  });

  it('should handle concurrent requests', async () => {
    const requests = Array(10).fill(null).map(() =>
      server.request('/api/execute', {
        method: 'POST',
        body: { workflow: testWorkflow, inputs: testInputs }
      })
    );

    const responses = await Promise.all(requests);
    
    responses.forEach(response => {
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });
});
```

## Best Practices

### 1. Security
```typescript
// Input validation
app.use('/api', (req, res, next) => {
  const { workflow } = req.body;
  
  // Validate workflow structure
  if (!isValidWorkflow(workflow)) {
    return res.status(400).json({ error: 'Invalid workflow format' });
  }
  
  // Check for malicious JavaScript code
  if (hasUnsafeJavaScript(workflow)) {
    return res.status(400).json({ error: 'Unsafe JavaScript detected' });
  }
  
  next();
});
```

### 2. Resource Management
```typescript
// Limit concurrent executions
const semaphore = new Semaphore(5);

app.post('/api/execute', async (req, res) => {
  const release = await semaphore.acquire();
  
  try {
    const result = await engine.execute(req.body.workflow, req.body.inputs);
    res.json({ success: true, data: result });
  } finally {
    release();
  }
});
```

### 3. Graceful Shutdown
```typescript
process.on('SIGTERM', async () => {
  console.log('Received SIGTERM, shutting down gracefully');
  
  // Stop accepting new requests
  server.close(() => {
    console.log('HTTP server closed');
  });
  
  // Wait for ongoing executions to complete
  await engine.waitForCompletion();
  
  // Close database connections
  await pool.end();
  await redis.disconnect();
  
  process.exit(0);
});
```