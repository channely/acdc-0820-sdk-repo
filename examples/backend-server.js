/**
 * Example backend server using the JSON Data Processor SDK
 */

const { createDefaultApiServer } = require('../dist/backend/api-server.js');

async function main() {
  try {
    // Create server with default configuration
    const server = createDefaultApiServer();
    
    // Start the server
    await server.start();
    
    console.log('🎉 Backend API server is ready!');
    console.log('');
    console.log('Try these endpoints:');
    console.log('  GET  http://localhost:3000/api/v1/health');
    console.log('  GET  http://localhost:3000/api/v1/info');
    console.log('  GET  http://localhost:3000/api/v1/operators');
    console.log('  POST http://localhost:3000/api/v1/workflows/execute');
    console.log('');
    console.log('Example workflow execution:');
    console.log('curl -X POST http://localhost:3000/api/v1/workflows/execute \\');
    console.log('  -H "Content-Type: application/json" \\');
    console.log('  -d \'{"workflow":{"nodes":[{"id":"1","type":"input","operator":"input","params":{},"inputs":[],"outputs":["data"]},{"id":"2","type":"filter","operator":"filter","params":{"column":"age","operator":"gt","value":25},"inputs":["data"],"outputs":["result"]}],"edges":[{"from":"1","to":"2","fromPort":"data","toPort":"data"}]},"inputs":{"1":{"columns":["name","age"],"rows":[{"name":"Alice","age":30},{"name":"Bob","age":20}]}}}\'');
    
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully');
  process.exit(0);
});

main();