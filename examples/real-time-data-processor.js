/**
 * Real-time Data Processor Example
 * 
 * This example demonstrates real-time data processing using the JSON Data Processor SDK
 * with streaming capabilities, WebSocket connections, and live dashboard updates.
 */

const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const EventEmitter = require('events');

// Mock SDK for demonstration
const mockSDK = {
  ExecutionEngine: class {
    constructor(registry, validator, options = {}) {
      this.registry = registry;
      this.validator = validator;
      this.options = options;
    }
    
    async execute(workflow, inputs) {
      // Simulate processing delay
      await new Promise(resolve => setTimeout(resolve, 100));
      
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
        } else if (node.operator === 'group' && node.params.by) {
          const groups = {};
          result.rows.forEach(row => {
            const key = row[node.params.by];
            if (!groups[key]) groups[key] = [];
            groups[key].push(row);
          });
          
          const aggregated = Object.entries(groups).map(([key, rows]) => ({
            [node.params.by]: key,
            count: rows.length,
            total: rows.reduce((sum, row) => sum + (parseFloat(row[node.params.aggregateColumn]) || 0), 0)
          }));
          
          result = {
            columns: [node.params.by, 'count', 'total'],
            rows: aggregated
          };
        }
      }
      
      return result;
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
  }
};

class RealTimeDataProcessor extends EventEmitter {
  constructor() {
    super();
    this.app = express();
    this.server = http.createServer(this.app);
    this.wss = new WebSocket.Server({ server: this.server });
    
    this.setupSDK();
    this.setupExpress();
    this.setupWebSocket();
    this.setupDataGenerators();
    
    this.clients = new Set();
    this.workflows = new Map();
    this.dataStreams = new Map();
    this.metrics = {
      processedRecords: 0,
      activeWorkflows: 0,
      connectedClients: 0,
      averageProcessingTime: 0
    };
  }
  
  setupSDK() {
    this.registry = new mockSDK.OperatorRegistry();
    this.engine = new mockSDK.ExecutionEngine(this.registry);
    
    // Register operators
    ['filter', 'sort', 'group', 'merge'].forEach(op => {
      this.registry.register(op, { name: op, execute: () => {} });
    });
  }
  
  setupExpress() {
    this.app.use(express.json());
    this.app.use(express.static('examples'));
    
    // API endpoints
    this.app.get('/api/metrics', (req, res) => {
      res.json({
        success: true,
        data: {
          ...this.metrics,
          connectedClients: this.clients.size,
          activeWorkflows: this.workflows.size,
          uptime: process.uptime()
        }
      });
    });
    
    this.app.post('/api/workflows', (req, res) => {
      try {
        const { id, workflow } = req.body;
        this.workflows.set(id, workflow);
        
        res.json({
          success: true,
          message: `Workflow ${id} registered`
        });
        
        this.broadcast({
          type: 'workflow_registered',
          workflowId: id,
          workflow
        });
        
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error.message
        });
      }
    });
    
    this.app.delete('/api/workflows/:id', (req, res) => {
      const { id } = req.params;
      
      if (this.workflows.has(id)) {
        this.workflows.delete(id);
        this.stopDataStream(id);
        
        res.json({
          success: true,
          message: `Workflow ${id} removed`
        });
        
        this.broadcast({
          type: 'workflow_removed',
          workflowId: id
        });
      } else {
        res.status(404).json({
          success: false,
          error: 'Workflow not found'
        });
      }
    });
    
    this.app.get('/api/workflows', (req, res) => {
      const workflows = Array.from(this.workflows.entries()).map(([id, workflow]) => ({
        id,
        workflow,
        active: this.dataStreams.has(id)
      }));
      
      res.json({
        success: true,
        data: workflows
      });
    });
  }
  
  setupWebSocket() {
    this.wss.on('connection', (ws) => {
      console.log('Client connected');
      this.clients.add(ws);
      
      // Send current metrics
      ws.send(JSON.stringify({
        type: 'metrics',
        data: this.metrics
      }));
      
      // Send active workflows
      ws.send(JSON.stringify({
        type: 'workflows',
        data: Array.from(this.workflows.keys())
      }));
      
      ws.on('message', async (message) => {
        try {
          const data = JSON.parse(message);
          await this.handleWebSocketMessage(ws, data);
        } catch (error) {
          ws.send(JSON.stringify({
            type: 'error',
            error: error.message
          }));
        }
      });
      
      ws.on('close', () => {
        console.log('Client disconnected');
        this.clients.delete(ws);
      });
    });
  }
  
  async handleWebSocketMessage(ws, data) {
    switch (data.type) {
      case 'start_workflow':
        await this.startWorkflowProcessing(data.workflowId);
        break;
        
      case 'stop_workflow':
        this.stopDataStream(data.workflowId);
        break;
        
      case 'get_metrics':
        ws.send(JSON.stringify({
          type: 'metrics',
          data: this.metrics
        }));
        break;
        
      case 'process_data':
        const result = await this.processData(data.workflowId, data.data);
        ws.send(JSON.stringify({
          type: 'processing_result',
          workflowId: data.workflowId,
          result
        }));
        break;
    }
  }
  
  setupDataGenerators() {
    // Sales data generator
    this.salesDataGenerator = () => ({
      id: Math.floor(Math.random() * 10000),
      timestamp: new Date().toISOString(),
      product: ['Laptop', 'Mouse', 'Keyboard', 'Monitor', 'Phone'][Math.floor(Math.random() * 5)],
      category: ['Electronics', 'Accessories'][Math.floor(Math.random() * 2)],
      amount: Math.floor(Math.random() * 1000) + 50,
      region: ['North', 'South', 'East', 'West'][Math.floor(Math.random() * 4)],
      customer_id: Math.floor(Math.random() * 1000)
    });
    
    // IoT sensor data generator
    this.sensorDataGenerator = () => ({
      sensor_id: `sensor_${Math.floor(Math.random() * 10) + 1}`,
      timestamp: new Date().toISOString(),
      temperature: Math.round((Math.random() * 40 + 10) * 10) / 10,
      humidity: Math.round((Math.random() * 60 + 30) * 10) / 10,
      pressure: Math.round((Math.random() * 100 + 950) * 10) / 10,
      location: ['Building A', 'Building B', 'Building C'][Math.floor(Math.random() * 3)],
      status: Math.random() > 0.1 ? 'normal' : 'alert'
    });
    
    // User activity generator
    this.userActivityGenerator = () => ({
      user_id: Math.floor(Math.random() * 500),
      timestamp: new Date().toISOString(),
      action: ['login', 'logout', 'view_page', 'click_button', 'purchase'][Math.floor(Math.random() * 5)],
      page: ['home', 'products', 'cart', 'checkout', 'profile'][Math.floor(Math.random() * 5)],
      session_duration: Math.floor(Math.random() * 3600),
      device: ['desktop', 'mobile', 'tablet'][Math.floor(Math.random() * 3)],
      browser: ['Chrome', 'Firefox', 'Safari', 'Edge'][Math.floor(Math.random() * 4)]
    });
  }
  
  async startWorkflowProcessing(workflowId) {
    if (!this.workflows.has(workflowId)) {
      throw new Error(`Workflow ${workflowId} not found`);
    }
    
    if (this.dataStreams.has(workflowId)) {
      console.log(`Workflow ${workflowId} already running`);
      return;
    }
    
    console.log(`Starting workflow processing: ${workflowId}`);
    
    const workflow = this.workflows.get(workflowId);
    const dataGenerator = this.getDataGenerator(workflowId);
    
    const interval = setInterval(async () => {
      try {
        // Generate batch of data
        const batchSize = Math.floor(Math.random() * 5) + 1;
        const batch = [];
        
        for (let i = 0; i < batchSize; i++) {
          batch.push(dataGenerator());
        }
        
        const inputData = {
          columns: Object.keys(batch[0]),
          rows: batch
        };
        
        // Process data through workflow
        const startTime = Date.now();
        const result = await this.engine.execute(workflow, { input: inputData });
        const processingTime = Date.now() - startTime;
        
        // Update metrics
        this.metrics.processedRecords += batch.length;
        this.metrics.averageProcessingTime = 
          (this.metrics.averageProcessingTime + processingTime) / 2;
        
        // Broadcast results
        this.broadcast({
          type: 'data_processed',
          workflowId,
          input: inputData,
          result,
          processingTime,
          batchSize: batch.length
        });
        
      } catch (error) {
        console.error(`Error processing workflow ${workflowId}:`, error);
        this.broadcast({
          type: 'processing_error',
          workflowId,
          error: error.message
        });
      }
    }, 2000); // Process every 2 seconds
    
    this.dataStreams.set(workflowId, interval);
    
    this.broadcast({
      type: 'workflow_started',
      workflowId
    });
  }
  
  stopDataStream(workflowId) {
    if (this.dataStreams.has(workflowId)) {
      clearInterval(this.dataStreams.get(workflowId));
      this.dataStreams.delete(workflowId);
      
      console.log(`Stopped workflow processing: ${workflowId}`);
      
      this.broadcast({
        type: 'workflow_stopped',
        workflowId
      });
    }
  }
  
  getDataGenerator(workflowId) {
    // Return appropriate data generator based on workflow ID
    if (workflowId.includes('sales')) {
      return this.salesDataGenerator;
    } else if (workflowId.includes('sensor')) {
      return this.sensorDataGenerator;
    } else if (workflowId.includes('user')) {
      return this.userActivityGenerator;
    } else {
      return this.salesDataGenerator; // Default
    }
  }
  
  async processData(workflowId, data) {
    if (!this.workflows.has(workflowId)) {
      throw new Error(`Workflow ${workflowId} not found`);
    }
    
    const workflow = this.workflows.get(workflowId);
    const startTime = Date.now();
    
    const result = await this.engine.execute(workflow, { input: data });
    const processingTime = Date.now() - startTime;
    
    this.metrics.processedRecords += data.rows.length;
    
    return {
      result,
      processingTime,
      recordCount: data.rows.length
    };
  }
  
  broadcast(message) {
    const messageStr = JSON.stringify(message);
    this.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(messageStr);
      }
    });
  }
  
  start(port = 3001) {
    this.server.listen(port, () => {
      console.log(`🚀 Real-time Data Processor running on port ${port}`);
      console.log(`📊 Dashboard: http://localhost:${port}/real-time-dashboard.html`);
      console.log(`🔌 WebSocket: ws://localhost:${port}`);
    });
    
    // Start metrics broadcasting
    setInterval(() => {
      this.broadcast({
        type: 'metrics_update',
        data: {
          ...this.metrics,
          connectedClients: this.clients.size,
          activeWorkflows: this.dataStreams.size,
          timestamp: new Date().toISOString()
        }
      });
    }, 5000);
    
    // Example workflows setup
    this.setupExampleWorkflows();
  }
  
  setupExampleWorkflows() {
    // Sales analysis workflow
    const salesWorkflow = {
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
          id: 'group1',
          type: 'group',
          operator: 'group',
          params: {
            by: 'region',
            aggregateColumn: 'amount'
          },
          inputs: ['filtered'],
          outputs: ['result']
        }
      ],
      edges: [
        { from: 'input1', to: 'filter1', fromPort: 'data', toPort: 'data' },
        { from: 'filter1', to: 'group1', fromPort: 'filtered', toPort: 'filtered' }
      ]
    };
    
    // IoT monitoring workflow
    const sensorWorkflow = {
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
            column: 'status',
            operator: 'eq',
            value: 'alert'
          },
          inputs: ['data'],
          outputs: ['alerts']
        }
      ],
      edges: [
        { from: 'input1', to: 'filter1', fromPort: 'data', toPort: 'data' }
      ]
    };
    
    // Register example workflows
    this.workflows.set('sales-analysis', salesWorkflow);
    this.workflows.set('sensor-monitoring', sensorWorkflow);
    
    console.log('📋 Example workflows registered:');
    console.log('   - sales-analysis: Real-time sales data processing');
    console.log('   - sensor-monitoring: IoT sensor alert detection');
  }
}

// Create dashboard HTML
const dashboardHTML = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Real-time Data Processing Dashboard</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: #1a1a1a;
            color: white;
            overflow-x: hidden;
        }
        
        .dashboard {
            display: grid;
            grid-template-columns: 300px 1fr;
            height: 100vh;
        }
        
        .sidebar {
            background: #2d2d2d;
            padding: 20px;
            border-right: 1px solid #444;
        }
        
        .main-content {
            padding: 20px;
            overflow-y: auto;
        }
        
        .metrics-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }
        
        .metric-card {
            background: #2d2d2d;
            padding: 20px;
            border-radius: 8px;
            border: 1px solid #444;
        }
        
        .metric-value {
            font-size: 2em;
            font-weight: bold;
            color: #4CAF50;
        }
        
        .metric-label {
            color: #ccc;
            margin-top: 5px;
        }
        
        .workflow-list {
            margin-bottom: 30px;
        }
        
        .workflow-item {
            background: #2d2d2d;
            padding: 15px;
            margin: 10px 0;
            border-radius: 8px;
            border: 1px solid #444;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        
        .workflow-item.active {
            border-color: #4CAF50;
        }
        
        .btn {
            padding: 8px 16px;
            border: none;
            border-radius: 4px;
            cursor: pointer;
            font-size: 14px;
        }
        
        .btn-start { background: #4CAF50; color: white; }
        .btn-stop { background: #f44336; color: white; }
        
        .data-stream {
            background: #2d2d2d;
            border: 1px solid #444;
            border-radius: 8px;
            margin: 20px 0;
            max-height: 400px;
            overflow-y: auto;
        }
        
        .stream-header {
            background: #3d3d3d;
            padding: 15px;
            border-bottom: 1px solid #444;
            font-weight: bold;
        }
        
        .stream-content {
            padding: 15px;
        }
        
        .data-entry {
            background: #1a1a1a;
            padding: 10px;
            margin: 5px 0;
            border-radius: 4px;
            border-left: 3px solid #4CAF50;
            font-family: monospace;
            font-size: 12px;
        }
        
        .timestamp {
            color: #888;
            font-size: 11px;
        }
        
        .status {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 12px;
            font-size: 11px;
            margin-left: 10px;
        }
        
        .status.connected { background: #4CAF50; }
        .status.disconnected { background: #f44336; }
        
        .chart-container {
            background: #2d2d2d;
            border: 1px solid #444;
            border-radius: 8px;
            padding: 20px;
            margin: 20px 0;
            height: 300px;
        }
    </style>
</head>
<body>
    <div class="dashboard">
        <div class="sidebar">
            <h2>🔧 Control Panel</h2>
            
            <div class="status">
                Connection: <span id="connectionStatus" class="status disconnected">Disconnected</span>
            </div>
            
            <div class="workflow-list">
                <h3>Active Workflows</h3>
                <div id="workflowList"></div>
            </div>
            
            <div class="metrics-summary">
                <h3>System Metrics</h3>
                <div id="metricsDisplay"></div>
            </div>
        </div>
        
        <div class="main-content">
            <h1>📊 Real-time Data Processing Dashboard</h1>
            
            <div class="metrics-grid">
                <div class="metric-card">
                    <div class="metric-value" id="processedRecords">0</div>
                    <div class="metric-label">Records Processed</div>
                </div>
                <div class="metric-card">
                    <div class="metric-value" id="activeWorkflows">0</div>
                    <div class="metric-label">Active Workflows</div>
                </div>
                <div class="metric-card">
                    <div class="metric-value" id="connectedClients">0</div>
                    <div class="metric-label">Connected Clients</div>
                </div>
                <div class="metric-card">
                    <div class="metric-value" id="avgProcessingTime">0ms</div>
                    <div class="metric-label">Avg Processing Time</div>
                </div>
            </div>
            
            <div class="chart-container">
                <h3>Processing Throughput</h3>
                <canvas id="throughputChart" width="800" height="200"></canvas>
            </div>
            
            <div class="data-stream">
                <div class="stream-header">
                    📡 Live Data Stream
                </div>
                <div class="stream-content" id="dataStream">
                    <div style="color: #888; text-align: center; padding: 20px;">
                        Waiting for data...
                    </div>
                </div>
            </div>
        </div>
    </div>

    <script>
        class Dashboard {
            constructor() {
                this.ws = null;
                this.workflows = new Map();
                this.throughputData = [];
                this.maxDataPoints = 50;
                
                this.connect();
                this.setupChart();
            }
            
            connect() {
                const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
                const wsUrl = \`\${protocol}//\${window.location.host}\`;
                
                this.ws = new WebSocket(wsUrl);
                
                this.ws.onopen = () => {
                    console.log('Connected to server');
                    document.getElementById('connectionStatus').textContent = 'Connected';
                    document.getElementById('connectionStatus').className = 'status connected';
                };
                
                this.ws.onmessage = (event) => {
                    const data = JSON.parse(event.data);
                    this.handleMessage(data);
                };
                
                this.ws.onclose = () => {
                    console.log('Disconnected from server');
                    document.getElementById('connectionStatus').textContent = 'Disconnected';
                    document.getElementById('connectionStatus').className = 'status disconnected';
                    
                    // Reconnect after 3 seconds
                    setTimeout(() => this.connect(), 3000);
                };
                
                this.ws.onerror = (error) => {
                    console.error('WebSocket error:', error);
                };
            }
            
            handleMessage(data) {
                switch (data.type) {
                    case 'metrics':
                    case 'metrics_update':
                        this.updateMetrics(data.data);
                        break;
                        
                    case 'workflows':
                        this.updateWorkflowList(data.data);
                        break;
                        
                    case 'data_processed':
                        this.addDataEntry(data);
                        this.updateThroughput(data.batchSize);
                        break;
                        
                    case 'workflow_started':
                        this.markWorkflowActive(data.workflowId, true);
                        break;
                        
                    case 'workflow_stopped':
                        this.markWorkflowActive(data.workflowId, false);
                        break;
                        
                    case 'processing_error':
                        this.addErrorEntry(data);
                        break;
                }
            }
            
            updateMetrics(metrics) {
                document.getElementById('processedRecords').textContent = metrics.processedRecords.toLocaleString();
                document.getElementById('activeWorkflows').textContent = metrics.activeWorkflows;
                document.getElementById('connectedClients').textContent = metrics.connectedClients;
                document.getElementById('avgProcessingTime').textContent = Math.round(metrics.averageProcessingTime) + 'ms';
            }
            
            updateWorkflowList(workflows) {
                const container = document.getElementById('workflowList');
                container.innerHTML = '';
                
                workflows.forEach(workflowId => {
                    const item = document.createElement('div');
                    item.className = 'workflow-item';
                    item.innerHTML = \`
                        <span>\${workflowId}</span>
                        <div>
                            <button class="btn btn-start" onclick="dashboard.startWorkflow('\${workflowId}')">Start</button>
                            <button class="btn btn-stop" onclick="dashboard.stopWorkflow('\${workflowId}')">Stop</button>
                        </div>
                    \`;
                    container.appendChild(item);
                });
            }
            
            addDataEntry(data) {
                const container = document.getElementById('dataStream');
                
                // Remove "waiting" message if present
                if (container.children.length === 1 && container.children[0].style.color === 'rgb(136, 136, 136)') {
                    container.innerHTML = '';
                }
                
                const entry = document.createElement('div');
                entry.className = 'data-entry';
                entry.innerHTML = \`
                    <div class="timestamp">\${new Date().toLocaleTimeString()}</div>
                    <div><strong>Workflow:</strong> \${data.workflowId}</div>
                    <div><strong>Batch Size:</strong> \${data.batchSize} records</div>
                    <div><strong>Processing Time:</strong> \${data.processingTime}ms</div>
                    <div><strong>Result:</strong> \${data.result.rows.length} rows</div>
                \`;
                
                container.insertBefore(entry, container.firstChild);
                
                // Keep only last 20 entries
                while (container.children.length > 20) {
                    container.removeChild(container.lastChild);
                }
            }
            
            addErrorEntry(data) {
                const container = document.getElementById('dataStream');
                
                const entry = document.createElement('div');
                entry.className = 'data-entry';
                entry.style.borderLeftColor = '#f44336';
                entry.innerHTML = \`
                    <div class="timestamp">\${new Date().toLocaleTimeString()}</div>
                    <div><strong>Error in Workflow:</strong> \${data.workflowId}</div>
                    <div style="color: #f44336;"><strong>Error:</strong> \${data.error}</div>
                \`;
                
                container.insertBefore(entry, container.firstChild);
            }
            
            updateThroughput(batchSize) {
                const now = Date.now();
                this.throughputData.push({ time: now, value: batchSize });
                
                // Keep only recent data points
                const cutoff = now - (this.maxDataPoints * 2000); // 2 seconds per point
                this.throughputData = this.throughputData.filter(point => point.time > cutoff);
                
                this.drawChart();
            }
            
            setupChart() {
                this.canvas = document.getElementById('throughputChart');
                this.ctx = this.canvas.getContext('2d');
            }
            
            drawChart() {
                if (!this.ctx || this.throughputData.length === 0) return;
                
                const { width, height } = this.canvas;
                this.ctx.clearRect(0, 0, width, height);
                
                // Draw grid
                this.ctx.strokeStyle = '#444';
                this.ctx.lineWidth = 1;
                
                for (let i = 0; i <= 10; i++) {
                    const y = (height / 10) * i;
                    this.ctx.beginPath();
                    this.ctx.moveTo(0, y);
                    this.ctx.lineTo(width, y);
                    this.ctx.stroke();
                }
                
                // Draw data line
                if (this.throughputData.length > 1) {
                    this.ctx.strokeStyle = '#4CAF50';
                    this.ctx.lineWidth = 2;
                    this.ctx.beginPath();
                    
                    const maxValue = Math.max(...this.throughputData.map(p => p.value), 1);
                    const timeRange = this.throughputData[this.throughputData.length - 1].time - this.throughputData[0].time;
                    
                    this.throughputData.forEach((point, index) => {
                        const x = (width * index) / (this.throughputData.length - 1);
                        const y = height - (height * point.value) / maxValue;
                        
                        if (index === 0) {
                            this.ctx.moveTo(x, y);
                        } else {
                            this.ctx.lineTo(x, y);
                        }
                    });
                    
                    this.ctx.stroke();
                }
            }
            
            markWorkflowActive(workflowId, active) {
                const items = document.querySelectorAll('.workflow-item');
                items.forEach(item => {
                    if (item.textContent.includes(workflowId)) {
                        item.classList.toggle('active', active);
                    }
                });
            }
            
            startWorkflow(workflowId) {
                if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                    this.ws.send(JSON.stringify({
                        type: 'start_workflow',
                        workflowId
                    }));
                }
            }
            
            stopWorkflow(workflowId) {
                if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                    this.ws.send(JSON.stringify({
                        type: 'stop_workflow',
                        workflowId
                    }));
                }
            }
        }
        
        // Initialize dashboard
        const dashboard = new Dashboard();
    </script>
</body>
</html>
`;

// Write dashboard HTML file
require('fs').writeFileSync('examples/real-time-dashboard.html', dashboardHTML);

// Example usage
if (require.main === module) {
  const processor = new RealTimeDataProcessor();
  const port = process.env.PORT || 3001;
  
  processor.start(port);
  
  // Graceful shutdown
  process.on('SIGTERM', () => {
    console.log('Shutting down gracefully...');
    processor.dataStreams.forEach((interval, workflowId) => {
      processor.stopDataStream(workflowId);
    });
    process.exit(0);
  });
}

module.exports = RealTimeDataProcessor;