/**
 * API routes for backend server
 */

import { Router } from 'express';
import { ExecutionEngine } from '../workflow/execution-engine.js';
import { OperatorRegistry } from '../registry/operator-registry.js';
import { WorkflowParser } from '../workflow/workflow-parser.js';
import { DataValidator } from '../validation/validator.js';
import { ResponseFormatter } from './response-formatter.js';
import { RequestValidator, schemas } from './validation.js';
import { asyncHandler, healthCheck } from './middleware.js';
import {
  TypedRequest,
  TypedResponse,
  ExecuteWorkflowRequest,
  ExecuteWorkflowResponse,
  ValidateWorkflowRequest,
  ValidateWorkflowResponse,
  ListOperatorsRequest,
  ListOperatorsResponse
} from './types.js';

/**
 * Create API routes with dependencies
 */
export function createRoutes(
  registry: OperatorRegistry,
  executionEngine: ExecutionEngine,
  cacheManager?: any,
  streamingHandler?: any,
  performanceMonitor?: any
): Router {
  const router = Router();
  const validator = new RequestValidator();
  const workflowParser = new WorkflowParser();
  const dataValidator = new DataValidator();

  /**
   * Health check endpoint
   */
  router.get('/health', healthCheck);

  /**
   * Get API information
   */
  router.get('/info', (_req, res) => {
    ResponseFormatter.success(res, {
      name: 'JSON Data Processor SDK API',
      version: '1.0.0',
      description: 'RESTful API for executing data processing workflows',
      endpoints: {
        'GET /health': 'Health check',
        'GET /info': 'API information',
        'GET /operators': 'List available operators',
        'POST /workflows/execute': 'Execute a workflow',
        'POST /workflows/validate': 'Validate a workflow',
        'GET /performance/stats': 'Get performance statistics',
        'DELETE /performance/cache': 'Clear performance cache'
      }
    });
  });

  /**
   * List available operators
   */
  router.get('/operators', 
    validator.validateQuery(schemas.listOperators),
    asyncHandler(async (req: TypedRequest<ListOperatorsRequest>, res: TypedResponse<ListOperatorsResponse>) => {
      const { category, search } = req.query as any;
      
      try {
        const operatorNames = registry.list();
        const operators = [];

        for (const name of operatorNames) {
          try {
            const operator = registry.get(name);
            
            // Apply filters
            if (category && operator.category !== category) {
              continue;
            }
            
            if (search && !name.toLowerCase().includes(search.toLowerCase()) && 
                !operator.description.toLowerCase().includes(search.toLowerCase())) {
              continue;
            }

            operators.push({
              name: operator.name,
              description: operator.description,
              category: operator.category || 'general',
              inputSchema: operator.inputSchema,
              outputSchema: operator.outputSchema,
              parameters: operator.parameters
            });
          } catch (error) {
            // Skip operators that can't be loaded
            console.warn(`Failed to load operator ${name}:`, error);
          }
        }

        ResponseFormatter.success(res, { operators });
      } catch (error) {
        ResponseFormatter.error(res, error instanceof Error ? error : new Error(String(error)));
      }
    })
  );

  /**
   * Get specific operator details
   */
  router.get('/operators/:name', 
    asyncHandler(async (req, res) => {
      const { name } = req.params;
      
      try {
        const operator = registry.get(name!);
        
        ResponseFormatter.success(res, {
          name: operator.name,
          description: operator.description,
          category: operator.category || 'general',
          inputSchema: operator.inputSchema,
          outputSchema: operator.outputSchema,
          parameters: operator.parameters,
          examples: operator.examples
        });
      } catch (error) {
        if (error instanceof Error && error.message.includes('not found')) {
          ResponseFormatter.notFound(res, `Operator '${name}'`);
        } else {
          ResponseFormatter.error(res, error instanceof Error ? error : new Error(String(error)));
        }
      }
    })
  );

  /**
   * Execute a workflow
   */
  router.post('/workflows/execute',
    validator.validateBody(schemas.executeWorkflow),
    asyncHandler(async (req: TypedRequest<ExecuteWorkflowRequest>, res: TypedResponse<ExecuteWorkflowResponse>) => {
      const { workflow, inputs, options } = req.body;
      const startTime = Date.now();

      try {
        // Update execution engine options if provided
        if (options) {
          executionEngine.updateOptions(options);
        }

        // Execute workflow
        const result = await executionEngine.execute(workflow, inputs);
        const executionTime = Date.now() - startTime;

        // Get performance metrics
        const performanceMonitor = executionEngine.getPerformanceMonitor();
        const cacheStats = performanceMonitor.getCacheStats();

        ResponseFormatter.success(res, result, {
          executionTime,
          nodeCount: workflow.nodes.length,
          cacheHits: cacheStats.hitRate * 100,
          memoryUsage: process.memoryUsage().heapUsed
        });
      } catch (error) {
        ResponseFormatter.error(res, error instanceof Error ? error : new Error(String(error)));
      }
    })
  );

  /**
   * Validate a workflow
   */
  router.post('/workflows/validate',
    validator.validateBody(schemas.validateWorkflow),
    asyncHandler(async (req: TypedRequest<ValidateWorkflowRequest>, res: TypedResponse<ValidateWorkflowResponse>) => {
      const { workflow } = req.body;

      try {
        // Parse workflow to check structure
        const graph = workflowParser.parse(workflow);
        
        // Validate each node's operator exists and has valid configuration
        const errors = [];
        
        for (const node of workflow.nodes) {
          try {
            // Check if operator exists
            const operator = registry.get(node.operator);
            
            // Validate node parameters against operator schema
            if (operator.parameterSchema) {
              try {
                dataValidator.validateOrThrow(node.params, operator.parameterSchema, `${node.id} parameters`);
              } catch (validationError) {
                errors.push({
                  nodeId: node.id,
                  message: `Parameter validation failed: ${validationError instanceof Error ? validationError.message : String(validationError)}`,
                  type: 'validation' as const
                });
              }
            }
          } catch (error) {
            errors.push({
              nodeId: node.id,
              message: `Operator '${node.operator}' not found`,
              type: 'operator' as const
            });
          }
        }

        // Check for circular dependencies
        if (graph.hasCycles) {
          errors.push({
            nodeId: 'workflow',
            message: 'Workflow contains circular dependencies',
            type: 'dependency' as const
          });
        }

        const isValid = errors.length === 0;

        ResponseFormatter.success(res, {
          valid: isValid,
          errors: errors.length > 0 ? errors : undefined
        });
      } catch (error) {
        ResponseFormatter.error(res, error instanceof Error ? error : new Error(String(error)));
      }
    })
  );

  /**
   * Get performance statistics
   */
  router.get('/performance/stats',
    asyncHandler(async (_req, res) => {
      try {
        const performanceMonitor = executionEngine.getPerformanceMonitor();
        const report = performanceMonitor.generateReport();
        const cacheStats = performanceMonitor.getCacheStats();

        ResponseFormatter.success(res, {
          performance: report,
          cache: cacheStats,
          memory: {
            ...process.memoryUsage(),
            uptime: process.uptime()
          }
        });
      } catch (error) {
        ResponseFormatter.error(res, error instanceof Error ? error : new Error(String(error)));
      }
    })
  );

  /**
   * Clear performance cache
   */
  router.delete('/performance/cache',
    asyncHandler(async (_req, res) => {
      try {
        executionEngine.clearCaches();
        
        ResponseFormatter.success(res, {
          message: 'Performance cache cleared successfully'
        });
      } catch (error) {
        ResponseFormatter.error(res, error instanceof Error ? error : new Error(String(error)));
      }
    })
  );

  /**
   * Stream workflow execution (for large datasets)
   */
  router.post('/workflows/execute/stream',
    validator.validateBody(schemas.executeWorkflow),
    asyncHandler(async (req: TypedRequest<ExecuteWorkflowRequest>, res) => {
      const { workflow, inputs, options } = req.body;
      
      try {
        // Enable streaming in options
        const streamingOptions = {
          ...options,
          enableStreaming: true
        };
        
        executionEngine.updateOptions(streamingOptions);
        
        // Create streaming response handler
        const streamHandler = ResponseFormatter.createStreamHandler(res);
        
        // Send initial response
        streamHandler.write({
          type: 'start',
          timestamp: new Date().toISOString(),
          workflow: { nodeCount: workflow.nodes.length }
        });

        // Execute workflow with streaming
        const result = await executionEngine.execute(workflow, inputs);
        
        // Send final result
        streamHandler.write({
          type: 'result',
          timestamp: new Date().toISOString(),
          data: result
        });
        
        streamHandler.end();
      } catch (error) {
        const streamHandler = ResponseFormatter.createStreamHandler(res);
        streamHandler.error(error instanceof Error ? error : new Error(String(error)));
      }
    })
  );

  return router;
}