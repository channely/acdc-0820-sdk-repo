/**
 * Demo of backend API with performance optimizations
 */

const { createApiServer } = require('../dist/backend/api-server.js');

async function demonstratePerformanceFeatures() {
  console.log('🚀 Starting Backend API Performance Demo\n');

  // Create server with performance optimizations enabled
  const server = createApiServer({
    port: 3001,
    host: 'localhost',
    cors: {
      origin: true,
      credentials: true
    },
    rateLimit: {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 1000 // Higher limit for demo
    }
  });

  try {
    await server.start();
    
    console.log('✅ Server started with performance optimizations:');
    console.log('   - Request/Response Caching');
    console.log('   - Streaming for Large Datasets');
    console.log('   - Real-time Performance Monitoring');
    console.log('   - Memory Usage Optimization\n');

    // Get performance optimization components
    const cacheManager = server.getCacheManager();
    const streamingHandler = server.getStreamingHandler();
    const performanceMonitor = server.getPerformanceMonitor();

    // Demo cache functionality
    console.log('📦 Cache Manager Demo:');
    cacheManager.set('demo-key', { message: 'Hello from cache!' });
    const cachedValue = cacheManager.get('demo-key');
    console.log('   Cached value:', cachedValue);
    
    const cacheStats = cacheManager.getStats();
    console.log('   Cache stats:', {
      size: cacheStats.size,
      hitRate: cacheStats.hitRate,
      hits: cacheStats.hits,
      misses: cacheStats.misses
    });

    // Demo streaming functionality
    console.log('\n🌊 Streaming Handler Demo:');
    const testDataset = {
      columns: ['id', 'name', 'value'],
      rows: Array.from({ length: 1000 }, (_, i) => ({
        id: i + 1,
        name: `Item ${i + 1}`,
        value: Math.random() * 100
      }))
    };

    const shouldStream = streamingHandler.shouldUseStreaming(testDataset);
    console.log('   Should use streaming for 1000 rows:', shouldStream);
    
    const streamingStats = streamingHandler.getStats();
    console.log('   Streaming config:', {
      chunkSize: streamingStats.options.chunkSize,
      maxMemoryUsage: Math.round(streamingStats.options.maxMemoryUsage / 1024 / 1024) + 'MB'
    });

    // Demo performance monitoring
    console.log('\n📊 Performance Monitor Demo:');
    
    // Simulate some API calls
    for (let i = 0; i < 5; i++) {
      const startTime = performanceMonitor.startTiming(
        'demo-operation',
        '/api/demo',
        'GET',
        `req-${i}`,
        1024
      );
      
      // Simulate processing time
      await new Promise(resolve => setTimeout(resolve, Math.random() * 100));
      
      performanceMonitor.endTiming(
        'demo-operation',
        '/api/demo',
        'GET',
        `req-${i}`,
        startTime,
        200,
        2048
      );
    }

    const perfStats = performanceMonitor.getStats();
    console.log('   Performance stats:', {
      totalRequests: perfStats.totalRequests,
      averageResponseTime: Math.round(perfStats.averageResponseTime) + 'ms',
      errorRate: perfStats.errorRate + '%',
      throughput: perfStats.throughput.toFixed(2) + ' req/s'
    });

    const realTimeMetrics = performanceMonitor.getRealTimeMetrics();
    console.log('   Real-time metrics:', {
      currentMemory: Math.round(realTimeMetrics.currentMemory / 1024 / 1024) + 'MB',
      recentResponseTime: Math.round(realTimeMetrics.recentResponseTime) + 'ms',
      recentThroughput: realTimeMetrics.recentThroughput.toFixed(2) + ' req/s'
    });

    // Demo health status with performance info
    console.log('\n❤️  Enhanced Health Status:');
    const healthStatus = server.getHealthStatus();
    console.log('   Status:', healthStatus.status);
    console.log('   Memory usage:', healthStatus.memory.heapUsed + 'MB');
    console.log('   Cache hit rate:', healthStatus.cache.hitRate.toFixed(2) + '%');
    console.log('   Recent response time:', Math.round(healthStatus.performance.recentResponseTime) + 'ms');

    console.log('\n🎯 API Endpoints with Performance Features:');
    console.log('   GET  http://localhost:3001/api/v1/health - Enhanced health check');
    console.log('   GET  http://localhost:3001/api/v1/performance/stats - Performance statistics');
    console.log('   GET  http://localhost:3001/api/v1/cache/stats - Cache statistics');
    console.log('   POST http://localhost:3001/api/v1/workflows/execute - Cached workflow execution');
    console.log('   POST http://localhost:3001/api/v1/workflows/execute/stream - Streaming execution');

    console.log('\n📝 Example curl commands:');
    console.log('   # Get performance stats');
    console.log('   curl http://localhost:3001/api/v1/performance/stats');
    console.log('');
    console.log('   # Execute workflow with caching');
    console.log('   curl -X POST http://localhost:3001/api/v1/workflows/execute \\');
    console.log('     -H "Content-Type: application/json" \\');
    console.log('     -d \'{"workflow":{"nodes":[{"id":"1","type":"input","operator":"input","params":{},"inputs":[],"outputs":["data"]}],"edges":[]},"inputs":{"1":{"columns":["name"],"rows":[{"name":"test"}]}}}\'');

    console.log('\n✨ Performance optimizations are active and monitoring all requests!');
    console.log('   Press Ctrl+C to stop the server');

    // Keep the server running
    process.on('SIGINT', async () => {
      console.log('\n🛑 Shutting down server...');
      await server.stop();
      console.log('✅ Server stopped');
      process.exit(0);
    });

  } catch (error) {
    console.error('❌ Error starting server:', error);
    process.exit(1);
  }
}

// Run the demo
demonstratePerformanceFeatures();