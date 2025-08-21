/**
 * Plugin System Integration Tests
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { PluginSystem, PluginSystemEvent } from '../src/registry/index.js';
import { Dataset } from '../src/types/core.js';
import { ExecutionEngine } from '../src/workflow/execution-engine.js';

describe('Plugin System Integration', () => {
  let pluginSystem: PluginSystem;
  let executionEngine: ExecutionEngine;

  beforeEach(() => {
    pluginSystem = new PluginSystem();
    executionEngine = new ExecutionEngine(
      pluginSystem.getOperatorRegistry()
    );
  });

  describe('Custom Operator Plugin', () => {
    it('should create and use a custom operator plugin', async () => {
      // Define a custom operator plugin
      const customPlugin = {
        name: 'math-operations',
        version: '1.0.0',
        description: 'Mathematical operations plugin',
        author: 'Test Author',
        operators: [
          {
            name: 'multiply',
            description: 'Multiply all numeric values in a dataset by a factor',
            category: 'math',
            inputSchema: {
              type: 'object',
              properties: {
                columns: { type: 'array', items: { type: 'string' } },
                rows: { type: 'array', items: { type: 'object' } }
              },
              required: ['columns', 'rows']
            },
            outputSchema: {
              type: 'object',
              properties: {
                columns: { type: 'array', items: { type: 'string' } },
                rows: { type: 'array', items: { type: 'object' } }
              },
              required: ['columns', 'rows']
            },
            execute: (dataset: Dataset, params: { factor: number; columns?: string[] }) => {
              const { factor, columns } = params;
              const targetColumns = columns || dataset.columns.filter(col => 
                dataset.rows.some(row => typeof row[col] === 'number')
              );

              const newRows = dataset.rows.map(row => {
                const newRow = { ...row };
                targetColumns.forEach(col => {
                  if (typeof newRow[col] === 'number') {
                    newRow[col] = newRow[col] * factor;
                  }
                });
                return newRow;
              });

              return {
                columns: dataset.columns,
                rows: newRows,
                metadata: dataset.metadata
              };
            }
          },
          {
            name: 'sum-columns',
            description: 'Sum values across specified columns',
            category: 'math',
            inputSchema: {
              type: 'object',
              properties: {
                columns: { type: 'array', items: { type: 'string' } },
                rows: { type: 'array', items: { type: 'object' } }
              },
              required: ['columns', 'rows']
            },
            outputSchema: {
              type: 'object',
              properties: {
                columns: { type: 'array', items: { type: 'string' } },
                rows: { type: 'array', items: { type: 'object' } }
              },
              required: ['columns', 'rows']
            },
            execute: (dataset: Dataset, params: { columns: string[]; resultColumn: string }) => {
              const { columns, resultColumn } = params;

              const newRows = dataset.rows.map(row => {
                const sum = columns.reduce((acc, col) => {
                  const value = row[col];
                  return acc + (typeof value === 'number' ? value : 0);
                }, 0);

                return {
                  ...row,
                  [resultColumn]: sum
                };
              });

              const newColumns = dataset.columns.includes(resultColumn) 
                ? dataset.columns 
                : [...dataset.columns, resultColumn];

              return {
                columns: newColumns,
                rows: newRows,
                metadata: dataset.metadata
              };
            }
          }
        ]
      };

      // Install the plugin
      await pluginSystem.installPluginFromDefinition(customPlugin);

      // Verify plugin is installed and active
      const plugin = pluginSystem.getPlugin('math-operations');
      expect(plugin).toBeDefined();
      expect(plugin!.plugin.name).toBe('math-operations');

      // Verify operators are registered
      const registry = pluginSystem.getOperatorRegistry();
      expect(registry.has('multiply')).toBe(true);
      expect(registry.has('sum-columns')).toBe(true);

      // Test the multiply operator
      const testDataset: Dataset = {
        columns: ['name', 'value', 'score'],
        rows: [
          { name: 'Alice', value: 10, score: 85 },
          { name: 'Bob', value: 20, score: 92 },
          { name: 'Charlie', value: 15, score: 78 }
        ]
      };

      const multiplyOperator = registry.get('multiply');
      const multipliedResult = multiplyOperator.execute(testDataset, { factor: 2 });

      expect(multipliedResult.rows[0].value).toBe(20);
      expect(multipliedResult.rows[0].score).toBe(170);
      expect(multipliedResult.rows[1].value).toBe(40);
      expect(multipliedResult.rows[1].score).toBe(184);

      // Test the sum-columns operator
      const sumOperator = registry.get('sum-columns');
      const sumResult = sumOperator.execute(testDataset, { 
        columns: ['value', 'score'], 
        resultColumn: 'total' 
      });

      expect(sumResult.columns).toContain('total');
      expect(sumResult.rows[0].total).toBe(95); // 10 + 85
      expect(sumResult.rows[1].total).toBe(112); // 20 + 92
      expect(sumResult.rows[2].total).toBe(93); // 15 + 78
    });

    it('should handle plugin with initialization and cleanup', async () => {
      let initializeCalled = false;
      let cleanupCalled = false;

      const pluginWithLifecycle = {
        name: 'lifecycle-plugin',
        version: '1.0.0',
        description: 'Plugin with lifecycle methods',
        operators: [{
          name: 'lifecycle-operator',
          description: 'Simple passthrough operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }],
        initialize: async () => {
          initializeCalled = true;
        },
        cleanup: async () => {
          cleanupCalled = true;
        }
      };

      // Install plugin (should call initialize)
      await pluginSystem.installPluginFromDefinition(pluginWithLifecycle);
      expect(initializeCalled).toBe(true);

      // Deactivate plugin (should call cleanup)
      await pluginSystem.deactivatePlugin('lifecycle-plugin');
      expect(cleanupCalled).toBe(true);
    });
  });

  describe('Plugin Event System', () => {
    it('should emit events during plugin lifecycle', async () => {
      const events: Array<{ event: PluginSystemEvent; data: any }> = [];

      // Set up event listeners
      pluginSystem.addEventListener(PluginSystemEvent.PLUGIN_LOADED, (event, data) => {
        events.push({ event, data });
      });

      pluginSystem.addEventListener(PluginSystemEvent.PLUGIN_ACTIVATED, (event, data) => {
        events.push({ event, data });
      });

      pluginSystem.addEventListener(PluginSystemEvent.PLUGIN_DEACTIVATED, (event, data) => {
        events.push({ event, data });
      });

      // Create and install plugin
      const eventPlugin = {
        name: 'event-test-plugin',
        version: '1.0.0',
        description: 'Plugin for testing events',
        operators: [{
          name: 'event-operator',
          description: 'Event test operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(eventPlugin);
      await pluginSystem.deactivatePlugin('event-test-plugin');

      // Verify events were emitted
      expect(events).toHaveLength(3);
      expect(events[0].event).toBe(PluginSystemEvent.PLUGIN_LOADED);
      expect(events[1].event).toBe(PluginSystemEvent.PLUGIN_ACTIVATED);
      expect(events[2].event).toBe(PluginSystemEvent.PLUGIN_DEACTIVATED);
    });
  });

  describe('Plugin Health Monitoring', () => {
    it('should monitor plugin health and detect issues', async () => {
      // Install a plugin
      const healthPlugin = {
        name: 'health-test-plugin',
        version: '1.0.0',
        description: 'Plugin for health testing',
        operators: [{
          name: 'health-operator',
          description: 'Health test operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(healthPlugin);

      // Check initial health (should be healthy)
      let health = pluginSystem.checkPluginHealth('health-test-plugin');
      expect(health.healthy).toBe(true);
      expect(health.issues).toHaveLength(0);

      // Manually unregister the operator to simulate an issue
      const registry = pluginSystem.getOperatorRegistry();
      registry.unregister('health-operator');

      // Check health again (should be unhealthy)
      health = pluginSystem.checkPluginHealth('health-test-plugin');
      expect(health.healthy).toBe(false);
      expect(health.issues).toContain('Operator \'health-operator\' is not registered');

      // Run system-wide health check
      const systemHealth = pluginSystem.runHealthCheck();
      expect(systemHealth.unhealthy).toBe(1);
      expect(systemHealth.issues).toHaveLength(1);
      expect(systemHealth.issues[0].plugin).toBe('health-test-plugin');
    });
  });

  describe('Plugin Statistics', () => {
    it('should provide comprehensive statistics', async () => {
      // Install multiple plugins
      const plugin1 = {
        name: 'stats-plugin-1',
        version: '1.0.0',
        description: 'First stats plugin',
        operators: [{
          name: 'stats-operator-1',
          description: 'First stats operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      const plugin2 = {
        name: 'stats-plugin-2',
        version: '1.0.0',
        description: 'Second stats plugin',
        operators: [
          {
            name: 'stats-operator-2a',
            description: 'Second stats operator A',
            inputSchema: { type: 'object' },
            outputSchema: { type: 'object' },
            execute: (input: any) => input
          },
          {
            name: 'stats-operator-2b',
            description: 'Second stats operator B',
            inputSchema: { type: 'object' },
            outputSchema: { type: 'object' },
            execute: (input: any) => input
          }
        ]
      };

      await pluginSystem.installPluginFromDefinition(plugin1);
      await pluginSystem.installPluginFromDefinition(plugin2);

      // Get statistics
      const stats = pluginSystem.getStatistics();

      expect(stats.plugins.totalPlugins).toBe(2);
      expect(stats.plugins.activePlugins).toBe(2);
      expect(stats.plugins.totalOperators).toBe(3);

      // Check operator registry statistics
      expect(stats.operators.totalOperators).toBeGreaterThanOrEqual(3);
    });
  });

  describe('Plugin Workflow Integration', () => {
    it('should use custom plugin operators in workflows', async () => {
      // Install a custom plugin with a useful operator
      const workflowPlugin = {
        name: 'workflow-plugin',
        version: '1.0.0',
        description: 'Plugin for workflow integration',
        operators: [{
          name: 'add-constant',
          description: 'Add a constant value to a numeric column',
          inputSchema: {
            type: 'object',
            properties: {
              columns: { type: 'array', items: { type: 'string' } },
              rows: { type: 'array', items: { type: 'object' } }
            },
            required: ['columns', 'rows']
          },
          outputSchema: {
            type: 'object',
            properties: {
              columns: { type: 'array', items: { type: 'string' } },
              rows: { type: 'array', items: { type: 'object' } }
            },
            required: ['columns', 'rows']
          },
          execute: (dataset: Dataset, params: { column: string; value: number }) => {
            const { column, value } = params;
            
            const newRows = dataset.rows.map(row => ({
              ...row,
              [column]: (row[column] || 0) + value
            }));

            return {
              columns: dataset.columns,
              rows: newRows,
              metadata: dataset.metadata
            };
          }
        }]
      };

      await pluginSystem.installPluginFromDefinition(workflowPlugin);

      // Create a simple workflow using the custom operator
      const workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'add-constant',
            type: 'transform',
            operator: 'add-constant',
            params: { column: 'score', value: 10 },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          {
            from: 'input',
            to: 'add-constant',
            fromPort: 'data',
            toPort: 'data'
          }
        ]
      };

      const inputData: Dataset = {
        columns: ['name', 'score'],
        rows: [
          { name: 'Alice', score: 85 },
          { name: 'Bob', score: 92 }
        ]
      };

      // Execute the workflow
      const result = await executionEngine.execute(workflow, { data: inputData });

      expect(result.result.rows[0].score).toBe(95); // 85 + 10
      expect(result.result.rows[1].score).toBe(102); // 92 + 10
    });
  });
});