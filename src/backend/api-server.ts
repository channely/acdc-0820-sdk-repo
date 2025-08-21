/**
 * Express API server for backend integration
 */

import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { ExecutionEngine } from '../workflow/execution-engine.js';
import { OperatorRegistry } from '../registry/operator-registry.js';
import { registerBuiltInOperators } from '../operators/built-in.js';
import { createRoutes } from './routes.js';
import {
  requestContext,
  requestLogger,
  errorHandler,
  notFoundHandler,
  validateContentType,
  securityHeaders,
  requestTimeout,
  bodySizeLimit
} from './middleware.js';
import { ServerConfig } from './types.js';
import { CacheManager } from './cache-manager.js';
import { StreamingHandler } from './streaming-handler.js';
import { ApiPerformanceMonitor } from './performance-monitor.js';

/**
 * API Server class for backend integration
 */
export class ApiServer {
  private app: Application;
  private server: any;
  private registry: OperatorRegistry;
  private executionEngine: ExecutionEngine;
  private config: ServerConfig;
  private cacheManager: CacheManager;
  private streamingHandler: StreamingHandler;
  private performanceMonitor: ApiPerformanceMonitor;

  constructor(config: Partial<ServerConfig> = {}) {
    this.config = {
      port: 3000,
      host: '0.0.0.0',
      cors: {
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID']
      },
      rateLimit: {
        windowMs: 15 * 60 * 1000, // 15 minutes
        max: 100, // limit each IP to 100 requests per windowMs
        standardHeaders: true,
        legacyHeaders: false
      },
      compression: true,
      helmet: true,
      bodyLimit: '10mb',
      timeout: 30000,
      ...config
    };

    this.app = express();
    this.registry = new OperatorRegistry();
    this.executionEngine = new ExecutionEngine(this.registry);
    
    // Initialize performance optimization components
    this.cacheManager = new CacheManager({
      maxSize: 1000,
      ttl: 5 * 60 * 1000, // 5 minutes
      updateAgeOnGet: true,
      allowStale: false
    });
    
    this.streamingHandler = new StreamingHandler({
      chunkSize: 1000,
      maxMemoryUsage: 100 * 1024 * 1024, // 100MB
      enableBackpressure: true,
      timeout: 300000 // 5 minutes
    });
    
    this.performanceMonitor = new ApiPerformanceMonitor(10000);

    this.setupMiddleware();
    this.setupRoutes();
    this.registerBuiltInOperators();
    this.setupPerformanceMonitoring();
  }

  /**
   * Setup Express middleware
   */
  private setupMiddleware(): void {
    // Security middleware
    if (this.config.helmet) {
      this.app.use(helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'"],
            imgSrc: ["'self'", "data:", "https:"],
            connectSrc: ["'self'"],
            fontSrc: ["'self'"],
            objectSrc: ["'none'"],
            mediaSrc: ["'self'"],
            frameSrc: ["'none'"]
          }
        },
        crossOriginEmbedderPolicy: false
      }));
    }

    // CORS
    if (this.config.cors) {
      this.app.use(cors(this.config.cors));
    }

    // Compression
    if (this.config.compression) {
      this.app.use(compression());
    }

    // Rate limiting
    if (this.config.rateLimit) {
      this.app.use(rateLimit(this.config.rateLimit));
    }

    // Request parsing
    this.app.use(express.json({ limit: this.config.bodyLimit }));
    this.app.use(express.urlencoded({ extended: true, limit: this.config.bodyLimit }));

    // Custom middleware
    this.app.use(requestContext);
    this.app.use(requestLogger);
    this.app.use(securityHeaders);
    this.app.use(validateContentType);
    
    if (this.config.timeout) {
      this.app.use(requestTimeout(this.config.timeout));
    }
    
    if (this.config.bodyLimit) {
      this.app.use(bodySizeLimit(this.config.bodyLimit));
    }
  }

  /**
   * Setup API routes
   */
  private setupRoutes(): void {
    // API routes with performance optimization components
    this.app.use('/api/v1', createRoutes(
      this.registry, 
      this.executionEngine,
      this.cacheManager,
      this.streamingHandler,
      this.performanceMonitor
    ));

    // Root endpoint
    this.app.get('/', (_req, res) => {
      res.json({
        name: 'JSON Data Processor SDK API',
        version: '1.0.0',
        status: 'running',
        features: {
          caching: 'enabled',
          streaming: 'enabled',
          monitoring: 'enabled'
        },
        endpoints: {
          health: '/api/v1/health',
          info: '/api/v1/info',
          operators: '/api/v1/operators',
          execute: '/api/v1/workflows/execute',
          validate: '/api/v1/workflows/validate',
          performance: '/api/v1/performance/stats',
          cache: '/api/v1/cache/stats'
        }
      });
    });

    // 404 handler
    this.app.use(notFoundHandler);

    // Error handler (must be last)
    this.app.use(errorHandler);
  }

  /**
   * Register built-in operators
   */
  private registerBuiltInOperators(): void {
    registerBuiltInOperators(this.registry);
    console.log(`Registered built-in operators`);
  }

  /**
   * Setup performance monitoring
   */
  private setupPerformanceMonitoring(): void {
    // Listen for performance alerts
    this.performanceMonitor.on('alert', (alert) => {
      console.warn(`Performance Alert [${alert.type}]:`, alert.message);
    });

    // Log performance metrics periodically
    setInterval(() => {
      const stats = this.performanceMonitor.getStats(60000); // Last minute
      if (stats.totalRequests > 0) {
        console.log(`Performance Stats: ${stats.totalRequests} requests, ` +
          `${stats.averageResponseTime.toFixed(2)}ms avg response, ` +
          `${stats.errorRate.toFixed(2)}% error rate`);
      }
    }, 60000); // Every minute

    // Monitor memory usage
    setInterval(() => {
      const memoryUsage = process.memoryUsage();
      const memoryMB = Math.round(memoryUsage.heapUsed / 1024 / 1024);
      
      if (memoryMB > 200) { // Alert if over 200MB
        console.warn(`High memory usage: ${memoryMB}MB`);
      }
    }, 30000); // Every 30 seconds
  }

  /**
   * Start the server
   */
  async start(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.server = this.app.listen(this.config.port, this.config.host || '0.0.0.0', () => {
          console.log(`🚀 API Server running on http://${this.config.host}:${this.config.port}`);
          console.log(`📚 API Documentation: http://${this.config.host}:${this.config.port}/api/v1/info`);
          console.log(`❤️  Health Check: http://${this.config.host}:${this.config.port}/api/v1/health`);
          resolve();
        });

        this.server.on('error', (error: Error) => {
          console.error('Server error:', error);
          reject(error);
        });

        // Graceful shutdown handling
        process.on('SIGTERM', () => this.stop());
        process.on('SIGINT', () => this.stop());
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Stop the server
   */
  async stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        console.log('🛑 Shutting down server...');
        
        this.server.close(() => {
          console.log('✅ Server stopped');
          resolve();
        });

        // Force close after 10 seconds
        setTimeout(() => {
          console.log('⚠️  Forcing server shutdown');
          process.exit(0);
        }, 10000);
      } else {
        resolve();
      }
    });
  }

  /**
   * Get Express app instance
   */
  getApp(): Application {
    return this.app;
  }

  /**
   * Get operator registry
   */
  getRegistry(): OperatorRegistry {
    return this.registry;
  }

  /**
   * Get execution engine
   */
  getExecutionEngine(): ExecutionEngine {
    return this.executionEngine;
  }

  /**
   * Get server configuration
   */
  getConfig(): ServerConfig {
    return { ...this.config };
  }

  /**
   * Update server configuration
   */
  updateConfig(config: Partial<ServerConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Register a custom operator
   */
  registerOperator(name: string, operator: any): void {
    this.registry.register(name, operator);
  }

  /**
   * Unregister an operator
   */
  unregisterOperator(name: string): void {
    this.registry.unregister(name);
  }

  /**
   * Get cache manager
   */
  getCacheManager(): CacheManager {
    return this.cacheManager;
  }

  /**
   * Get streaming handler
   */
  getStreamingHandler(): StreamingHandler {
    return this.streamingHandler;
  }

  /**
   * Get performance monitor
   */
  getPerformanceMonitor(): ApiPerformanceMonitor {
    return this.performanceMonitor;
  }

  /**
   * Get server health status
   */
  getHealthStatus(): any {
    const uptime = process.uptime();
    const memoryUsage = process.memoryUsage();
    const cacheStats = this.cacheManager.getStats();
    const performanceStats = this.performanceMonitor.getRealTimeMetrics();
    
    return {
      status: 'healthy',
      uptime: Math.floor(uptime),
      memory: {
        rss: Math.floor(memoryUsage.rss / 1024 / 1024),
        heapTotal: Math.floor(memoryUsage.heapTotal / 1024 / 1024),
        heapUsed: Math.floor(memoryUsage.heapUsed / 1024 / 1024),
        external: Math.floor(memoryUsage.external / 1024 / 1024)
      },
      cache: {
        size: cacheStats.size,
        hitRate: cacheStats.hitRate,
        totalSize: Math.floor(cacheStats.totalSize / 1024) // KB
      },
      performance: {
        recentResponseTime: performanceStats.recentResponseTime,
        recentThroughput: performanceStats.recentThroughput
      },
      operators: this.registry.list().length,
      timestamp: new Date().toISOString()
    };
  }
}

/**
 * Create and configure API server
 */
export function createApiServer(config?: Partial<ServerConfig>): ApiServer {
  return new ApiServer(config);
}

/**
 * Create API server with default configuration
 */
export function createDefaultApiServer(): ApiServer {
  return new ApiServer({
    port: parseInt(process.env['PORT'] || '3000', 10),
    host: process.env['HOST'] || '0.0.0.0',
    cors: {
      origin: process.env['CORS_ORIGIN'] ? process.env['CORS_ORIGIN'].split(',') : true,
      credentials: true
    },
    rateLimit: {
      windowMs: parseInt(process.env['RATE_LIMIT_WINDOW_MS'] || '900000', 10), // 15 minutes
      max: parseInt(process.env['RATE_LIMIT_MAX'] || '100', 10)
    }
  });
}