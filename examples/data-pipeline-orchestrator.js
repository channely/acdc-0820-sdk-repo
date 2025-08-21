/**
 * Data Pipeline Orchestrator Example
 * 
 * This example demonstrates how to build a comprehensive data pipeline orchestration
 * system using the JSON Data Processor SDK with scheduling, monitoring, and error recovery.
 */

const cron = require('node-cron');
const EventEmitter = require('events');
const fs = require('fs').promises;
const path = require('path');

// Mock SDK for demonstration
const mockSDK = {
  ExecutionEngine: class {
    constructor(registry, validator, options = {}) {
      this.registry = registry;
      this.validator = validator;
      this.options = options;
    }
    
    async execute(workflow, inputs) {
      // Simulate processing with variable delay
      const delay = Math.random() * 2000 + 500;
      await new Promise(resolve => setTimeout(resolve, delay));
      
      // Simulate occasional failures
      if (Math.random() < 0.1) {
        throw new Error('Simulated processing error');
      }
      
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
            total: rows.reduce((sum, row) => sum + (parseFloat(row.amount) || 0), 0)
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
  }
};

class DataPipelineOrchestrator extends EventEmitter {
  constructor(options = {}) {
    super();
    
    this.options = {
      dataDir: options.dataDir || './pipeline-data',
      logsDir: options.logsDir || './pipeline-logs',
      maxRetries: options.maxRetries || 3,
      retryDelay: options.retryDelay || 5000,
      ...options
    };
    
    this.pipelines = new Map();
    this.schedules = new Map();
    this.executionHistory = [];
    this.activeExecutions = new Map();
    
    this.setupSDK();
    this.setupDirectories();
    this.loadPipelines();
  }
  
  setupSDK() {
    this.registry = new mockSDK.OperatorRegistry();
    this.engine = new mockSDK.ExecutionEngine(this.registry);
    
    // Register operators
    ['filter', 'sort', 'group', 'merge', 'javascript'].forEach(op => {
      this.registry.register(op, { name: op, execute: () => {} });
    });
  }
  
  async setupDirectories() {
    try {
      await fs.mkdir(this.options.dataDir, { recursive: true });
      await fs.mkdir(this.options.logsDir, { recursive: true });
      await fs.mkdir(path.join(this.options.dataDir, 'input'), { recursive: true });
      await fs.mkdir(path.join(this.options.dataDir, 'output'), { recursive: true });
      await fs.mkdir(path.join(this.options.dataDir, 'archive'), { recursive: true });
    } catch (error) {
      console.error('Error setting up directories:', error);
    }
  }
  
  async loadPipelines() {
    try {
      const pipelinesFile = path.join(this.options.dataDir, 'pipelines.json');
      const data = await fs.readFile(pipelinesFile, 'utf8');
      const pipelines = JSON.parse(data);
      
      for (const [id, pipeline] of Object.entries(pipelines)) {
        this.registerPipeline(id, pipeline);
      }
      
      console.log(`Loaded ${Object.keys(pipelines).length} pipelines`);
    } catch (error) {
      console.log('No existing pipelines found, starting fresh');
      await this.createExamplePipelines();
    }
  }
  
  async savePipelines() {
    try {
      const pipelinesFile = path.join(this.options.dataDir, 'pipelines.json');
      const pipelines = Object.fromEntries(this.pipelines);
      await fs.writeFile(pipelinesFile, JSON.stringify(pipelines, null, 2));
    } catch (error) {
      console.error('Error saving pipelines:', error);
    }
  }
  
  registerPipeline(id, pipeline) {
    this.pipelines.set(id, {
      ...pipeline,
      id,
      createdAt: pipeline.createdAt || new Date().toISOString(),
      lastModified: new Date().toISOString(),
      status: 'registered'
    });
    
    // Schedule if cron expression is provided
    if (pipeline.schedule) {
      this.schedulePipeline(id, pipeline.schedule);
    }
    
    this.emit('pipeline_registered', { id, pipeline });
    console.log(`📋 Registered pipeline: ${id}`);
  }
  
  schedulePipeline(pipelineId, cronExpression) {
    // Remove existing schedule if any
    if (this.schedules.has(pipelineId)) {
      this.schedules.get(pipelineId).destroy();
    }
    
    const task = cron.schedule(cronExpression, async () => {
      console.log(`⏰ Scheduled execution of pipeline: ${pipelineId}`);
      await this.executePipeline(pipelineId);
    }, {
      scheduled: false
    });
    
    this.schedules.set(pipelineId, task);
    task.start();
    
    console.log(`📅 Scheduled pipeline ${pipelineId} with cron: ${cronExpression}`);
  }
  
  async executePipeline(pipelineId, options = {}) {
    const pipeline = this.pipelines.get(pipelineId);
    if (!pipeline) {
      throw new Error(`Pipeline ${pipelineId} not found`);
    }
    
    const executionId = `${pipelineId}_${Date.now()}`;
    const execution = {
      id: executionId,
      pipelineId,
      startTime: new Date(),
      status: 'running',
      retryCount: 0,
      maxRetries: options.maxRetries || this.options.maxRetries,
      logs: []
    };
    
    this.activeExecutions.set(executionId, execution);
    this.emit('execution_started', execution);
    
    try {
      await this.runPipelineExecution(execution, pipeline);
    } catch (error) {
      await this.handleExecutionError(execution, error);
    }
    
    return execution;
  }
  
  async runPipelineExecution(execution, pipeline) {
    this.log(execution, 'info', `Starting pipeline execution: ${pipeline.name}`);
    
    // Load input data
    const inputData = await this.loadInputData(execution, pipeline);
    this.log(execution, 'info', `Loaded ${inputData.rows.length} input records`);
    
    // Execute workflow
    this.log(execution, 'info', 'Executing workflow...');
    const startTime = Date.now();
    
    const result = await this.engine.execute(pipeline.workflow, { input: inputData });
    
    const processingTime = Date.now() - startTime;
    this.log(execution, 'info', `Workflow completed in ${processingTime}ms`);
    this.log(execution, 'info', `Produced ${result.rows.length} output records`);
    
    // Save output data
    await this.saveOutputData(execution, pipeline, result);
    
    // Archive input data if configured
    if (pipeline.archiveInput) {
      await this.archiveInputData(execution, pipeline);
    }
    
    // Send notifications if configured
    if (pipeline.notifications) {
      await this.sendNotifications(execution, pipeline, result);
    }
    
    // Complete execution
    execution.status = 'completed';
    execution.endTime = new Date();
    execution.duration = execution.endTime - execution.startTime;
    execution.result = {
      inputRecords: inputData.rows.length,
      outputRecords: result.rows.length,
      processingTime
    };
    
    this.log(execution, 'info', 'Pipeline execution completed successfully');
    this.completeExecution(execution);
  }
  
  async loadInputData(execution, pipeline) {
    const inputPath = path.join(this.options.dataDir, 'input', pipeline.inputFile || 'data.json');
    
    try {
      const data = await fs.readFile(inputPath, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      if (pipeline.generateSampleData) {
        this.log(execution, 'warn', 'Input file not found, generating sample data');
        return this.generateSampleData(pipeline.dataType || 'sales');
      }
      throw new Error(`Failed to load input data: ${error.message}`);
    }
  }
  
  generateSampleData(dataType) {
    const generators = {
      sales: () => ({
        columns: ['id', 'date', 'product', 'category', 'amount', 'region'],
        rows: Array.from({ length: 100 }, (_, i) => ({
          id: i + 1,
          date: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          product: ['Laptop', 'Mouse', 'Keyboard', 'Monitor', 'Phone'][Math.floor(Math.random() * 5)],
          category: ['Electronics', 'Accessories'][Math.floor(Math.random() * 2)],
          amount: Math.floor(Math.random() * 1000) + 50,
          region: ['North', 'South', 'East', 'West'][Math.floor(Math.random() * 4)]
        }))
      }),
      
      users: () => ({
        columns: ['id', 'name', 'email', 'age', 'city', 'signup_date'],
        rows: Array.from({ length: 50 }, (_, i) => ({
          id: i + 1,
          name: `User ${i + 1}`,
          email: `user${i + 1}@example.com`,
          age: Math.floor(Math.random() * 50) + 18,
          city: ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix'][Math.floor(Math.random() * 5)],
          signup_date: new Date(Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        }))
      })
    };
    
    return generators[dataType] ? generators[dataType]() : generators.sales();
  }
  
  async saveOutputData(execution, pipeline, result) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const outputFile = `${pipeline.id}_${timestamp}.json`;
    const outputPath = path.join(this.options.dataDir, 'output', outputFile);
    
    await fs.writeFile(outputPath, JSON.stringify(result, null, 2));
    
    execution.outputFile = outputFile;
    this.log(execution, 'info', `Output saved to: ${outputFile}`);
  }
  
  async archiveInputData(execution, pipeline) {
    const inputPath = path.join(this.options.dataDir, 'input', pipeline.inputFile || 'data.json');
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const archivePath = path.join(this.options.dataDir, 'archive', `${pipeline.inputFile || 'data'}_${timestamp}.json`);
    
    try {
      await fs.rename(inputPath, archivePath);
      this.log(execution, 'info', `Input data archived to: ${path.basename(archivePath)}`);
    } catch (error) {
      this.log(execution, 'warn', `Failed to archive input data: ${error.message}`);
    }
  }
  
  async sendNotifications(execution, pipeline, result) {
    for (const notification of pipeline.notifications) {
      try {
        await this.sendNotification(execution, notification, result);
      } catch (error) {
        this.log(execution, 'warn', `Failed to send ${notification.type} notification: ${error.message}`);
      }
    }
  }
  
  async sendNotification(execution, notification, result) {
    switch (notification.type) {
      case 'email':
        this.log(execution, 'info', `📧 Email notification sent to: ${notification.recipients.join(', ')}`);
        break;
        
      case 'webhook':
        this.log(execution, 'info', `🔗 Webhook notification sent to: ${notification.url}`);
        break;
        
      case 'slack':
        this.log(execution, 'info', `💬 Slack notification sent to: ${notification.channel}`);
        break;
        
      default:
        this.log(execution, 'warn', `Unknown notification type: ${notification.type}`);
    }
  }
  
  async handleExecutionError(execution, error) {
    this.log(execution, 'error', `Execution failed: ${error.message}`);
    
    if (execution.retryCount < execution.maxRetries) {
      execution.retryCount++;
      execution.status = 'retrying';
      
      this.log(execution, 'info', `Retrying execution (attempt ${execution.retryCount}/${execution.maxRetries})`);
      
      // Wait before retry
      await new Promise(resolve => setTimeout(resolve, this.options.retryDelay));
      
      try {
        const pipeline = this.pipelines.get(execution.pipelineId);
        await this.runPipelineExecution(execution, pipeline);
      } catch (retryError) {
        await this.handleExecutionError(execution, retryError);
      }
    } else {
      execution.status = 'failed';
      execution.endTime = new Date();
      execution.duration = execution.endTime - execution.startTime;
      execution.error = error.message;
      
      this.log(execution, 'error', 'Maximum retries exceeded, execution failed');
      this.completeExecution(execution);
    }
  }
  
  completeExecution(execution) {
    this.activeExecutions.delete(execution.id);
    this.executionHistory.push(execution);
    
    // Keep only last 100 executions in memory
    if (this.executionHistory.length > 100) {
      this.executionHistory = this.executionHistory.slice(-100);
    }
    
    this.emit('execution_completed', execution);
    this.saveExecutionLog(execution);
  }
  
  async saveExecutionLog(execution) {
    try {
      const logFile = path.join(this.options.logsDir, `${execution.id}.json`);
      await fs.writeFile(logFile, JSON.stringify(execution, null, 2));
    } catch (error) {
      console.error('Error saving execution log:', error);
    }
  }
  
  log(execution, level, message) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      level,
      message
    };
    
    execution.logs.push(logEntry);
    console.log(`[${execution.id}] ${level.toUpperCase()}: ${message}`);
  }
  
  // Management methods
  async createExamplePipelines() {
    const salesPipeline = {
      name: 'Daily Sales Analysis',
      description: 'Process daily sales data and generate regional summaries',
      schedule: '0 9 * * *', // Daily at 9 AM
      inputFile: 'sales-data.json',
      generateSampleData: true,
      dataType: 'sales',
      archiveInput: true,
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
            id: 'group1',
            type: 'group',
            operator: 'group',
            params: {
              by: 'region'
            },
            inputs: ['filtered'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input1', to: 'filter1', fromPort: 'data', toPort: 'data' },
          { from: 'filter1', to: 'group1', fromPort: 'filtered', toPort: 'filtered' }
        ]
      },
      notifications: [
        {
          type: 'email',
          recipients: ['admin@company.com'],
          subject: 'Daily Sales Analysis Complete'
        }
      ]
    };
    
    const userPipeline = {
      name: 'Weekly User Analytics',
      description: 'Analyze user signup and activity patterns',
      schedule: '0 10 * * 1', // Weekly on Monday at 10 AM
      inputFile: 'user-data.json',
      generateSampleData: true,
      dataType: 'users',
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
              column: 'age',
              operator: 'gt',
              value: 21
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input1', to: 'filter1', fromPort: 'data', toPort: 'data' }
        ]
      }
    };
    
    this.registerPipeline('daily-sales', salesPipeline);
    this.registerPipeline('weekly-users', userPipeline);
    
    await this.savePipelines();
  }
  
  getPipelineStatus(pipelineId) {
    const pipeline = this.pipelines.get(pipelineId);
    if (!pipeline) return null;
    
    const recentExecutions = this.executionHistory
      .filter(exec => exec.pipelineId === pipelineId)
      .slice(-5);
    
    const activeExecution = Array.from(this.activeExecutions.values())
      .find(exec => exec.pipelineId === pipelineId);
    
    return {
      pipeline,
      isScheduled: this.schedules.has(pipelineId),
      activeExecution,
      recentExecutions,
      nextScheduledRun: this.schedules.has(pipelineId) ? 
        this.schedules.get(pipelineId).nextDate() : null
    };
  }
  
  getAllPipelineStatuses() {
    return Array.from(this.pipelines.keys()).map(id => ({
      id,
      ...this.getPipelineStatus(id)
    }));
  }
  
  async deletePipeline(pipelineId) {
    // Stop schedule if exists
    if (this.schedules.has(pipelineId)) {
      this.schedules.get(pipelineId).destroy();
      this.schedules.delete(pipelineId);
    }
    
    // Remove pipeline
    this.pipelines.delete(pipelineId);
    
    // Save updated pipelines
    await this.savePipelines();
    
    this.emit('pipeline_deleted', { id: pipelineId });
    console.log(`🗑️ Deleted pipeline: ${pipelineId}`);
  }
  
  startScheduler() {
    console.log('📅 Pipeline scheduler started');
    this.emit('scheduler_started');
  }
  
  stopScheduler() {
    this.schedules.forEach(task => task.destroy());
    this.schedules.clear();
    console.log('⏹️ Pipeline scheduler stopped');
    this.emit('scheduler_stopped');
  }
  
  getMetrics() {
    const totalExecutions = this.executionHistory.length;
    const successfulExecutions = this.executionHistory.filter(e => e.status === 'completed').length;
    const failedExecutions = this.executionHistory.filter(e => e.status === 'failed').length;
    
    const avgDuration = this.executionHistory
      .filter(e => e.duration)
      .reduce((sum, e) => sum + e.duration, 0) / Math.max(totalExecutions, 1);
    
    return {
      totalPipelines: this.pipelines.size,
      scheduledPipelines: this.schedules.size,
      activeExecutions: this.activeExecutions.size,
      totalExecutions,
      successfulExecutions,
      failedExecutions,
      successRate: totalExecutions > 0 ? (successfulExecutions / totalExecutions * 100).toFixed(1) : 0,
      averageDuration: Math.round(avgDuration)
    };
  }
}

// CLI Interface
class PipelineCLI {
  constructor(orchestrator) {
    this.orchestrator = orchestrator;
  }
  
  async handleCommand(command, args) {
    switch (command) {
      case 'list':
        this.listPipelines();
        break;
        
      case 'status':
        this.showStatus(args[0]);
        break;
        
      case 'run':
        await this.runPipeline(args[0]);
        break;
        
      case 'metrics':
        this.showMetrics();
        break;
        
      case 'logs':
        await this.showLogs(args[0]);
        break;
        
      default:
        this.showHelp();
    }
  }
  
  listPipelines() {
    console.log('\n📋 Registered Pipelines:');
    console.log('========================');
    
    const statuses = this.orchestrator.getAllPipelineStatuses();
    
    if (statuses.length === 0) {
      console.log('No pipelines registered');
      return;
    }
    
    statuses.forEach(({ id, pipeline, isScheduled, activeExecution }) => {
      const status = activeExecution ? '🔄 Running' : 
                    isScheduled ? '⏰ Scheduled' : '⏸️ Inactive';
      
      console.log(`\n${id}:`);
      console.log(`  Name: ${pipeline.name}`);
      console.log(`  Status: ${status}`);
      console.log(`  Schedule: ${pipeline.schedule || 'None'}`);
      console.log(`  Description: ${pipeline.description}`);
    });
  }
  
  showStatus(pipelineId) {
    if (!pipelineId) {
      console.log('Usage: status <pipeline-id>');
      return;
    }
    
    const status = this.orchestrator.getPipelineStatus(pipelineId);
    if (!status) {
      console.log(`Pipeline ${pipelineId} not found`);
      return;
    }
    
    console.log(`\n📊 Pipeline Status: ${pipelineId}`);
    console.log('================================');
    console.log(`Name: ${status.pipeline.name}`);
    console.log(`Scheduled: ${status.isScheduled ? 'Yes' : 'No'}`);
    
    if (status.activeExecution) {
      console.log(`\n🔄 Currently Running:`);
      console.log(`  Execution ID: ${status.activeExecution.id}`);
      console.log(`  Started: ${status.activeExecution.startTime}`);
      console.log(`  Status: ${status.activeExecution.status}`);
    }
    
    if (status.recentExecutions.length > 0) {
      console.log(`\n📈 Recent Executions:`);
      status.recentExecutions.forEach(exec => {
        const duration = exec.duration ? `${Math.round(exec.duration / 1000)}s` : 'N/A';
        console.log(`  ${exec.id}: ${exec.status} (${duration})`);
      });
    }
  }
  
  async runPipeline(pipelineId) {
    if (!pipelineId) {
      console.log('Usage: run <pipeline-id>');
      return;
    }
    
    try {
      console.log(`🚀 Starting pipeline: ${pipelineId}`);
      const execution = await this.orchestrator.executePipeline(pipelineId);
      
      // Wait for completion
      return new Promise((resolve) => {
        const checkStatus = () => {
          if (execution.status === 'completed' || execution.status === 'failed') {
            console.log(`\n✅ Pipeline ${pipelineId} ${execution.status}`);
            if (execution.result) {
              console.log(`   Input records: ${execution.result.inputRecords}`);
              console.log(`   Output records: ${execution.result.outputRecords}`);
              console.log(`   Processing time: ${execution.result.processingTime}ms`);
            }
            resolve();
          } else {
            setTimeout(checkStatus, 1000);
          }
        };
        checkStatus();
      });
    } catch (error) {
      console.error(`❌ Failed to run pipeline: ${error.message}`);
    }
  }
  
  showMetrics() {
    const metrics = this.orchestrator.getMetrics();
    
    console.log('\n📊 Pipeline Metrics:');
    console.log('====================');
    console.log(`Total Pipelines: ${metrics.totalPipelines}`);
    console.log(`Scheduled Pipelines: ${metrics.scheduledPipelines}`);
    console.log(`Active Executions: ${metrics.activeExecutions}`);
    console.log(`Total Executions: ${metrics.totalExecutions}`);
    console.log(`Success Rate: ${metrics.successRate}%`);
    console.log(`Average Duration: ${metrics.averageDuration}ms`);
  }
  
  async showLogs(executionId) {
    if (!executionId) {
      console.log('Usage: logs <execution-id>');
      return;
    }
    
    try {
      const logFile = path.join(this.orchestrator.options.logsDir, `${executionId}.json`);
      const data = await fs.readFile(logFile, 'utf8');
      const execution = JSON.parse(data);
      
      console.log(`\n📋 Execution Logs: ${executionId}`);
      console.log('================================');
      console.log(`Pipeline: ${execution.pipelineId}`);
      console.log(`Status: ${execution.status}`);
      console.log(`Duration: ${execution.duration ? Math.round(execution.duration / 1000) + 's' : 'N/A'}`);
      
      console.log('\nLogs:');
      execution.logs.forEach(log => {
        console.log(`[${log.timestamp}] ${log.level.toUpperCase()}: ${log.message}`);
      });
    } catch (error) {
      console.log(`❌ Failed to load logs: ${error.message}`);
    }
  }
  
  showHelp() {
    console.log('\n🔧 Pipeline Orchestrator CLI');
    console.log('============================');
    console.log('Commands:');
    console.log('  list                 - List all pipelines');
    console.log('  status <pipeline-id> - Show pipeline status');
    console.log('  run <pipeline-id>    - Execute pipeline manually');
    console.log('  metrics              - Show system metrics');
    console.log('  logs <execution-id>  - Show execution logs');
    console.log('  help                 - Show this help');
  }
}

// Example usage
if (require.main === module) {
  const orchestrator = new DataPipelineOrchestrator();
  const cli = new PipelineCLI(orchestrator);
  
  // Start the orchestrator
  orchestrator.startScheduler();
  
  // Handle CLI commands
  const args = process.argv.slice(2);
  const command = args[0] || 'help';
  const commandArgs = args.slice(1);
  
  cli.handleCommand(command, commandArgs).then(() => {
    if (command !== 'help' && command !== 'list' && command !== 'metrics') {
      process.exit(0);
    }
  }).catch(error => {
    console.error('Error:', error.message);
    process.exit(1);
  });
  
  // Keep process alive for scheduled executions
  if (command === 'help' || command === 'list' || command === 'metrics') {
    console.log('\n🔄 Orchestrator is running. Press Ctrl+C to exit.');
    
    // Graceful shutdown
    process.on('SIGINT', () => {
      console.log('\n🛑 Shutting down orchestrator...');
      orchestrator.stopScheduler();
      process.exit(0);
    });
  }
}

module.exports = { DataPipelineOrchestrator, PipelineCLI };