/**
 * Plugin System Tests
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { 
  PluginSystem, 
  PluginManager, 
  PluginState, 
  ModulePluginLoader,
  JsonPluginLoader,
  FunctionPluginLoader,
  PluginSystemEvent
} from '../src/registry/index.js';
import { OperatorRegistry } from '../src/registry/operator-registry.js';
import { Dataset } from '../src/types/core.js';

describe('PluginManager', () => {
  let pluginManager: PluginManager;
  let registry: OperatorRegistry;

  beforeEach(() => {
    registry = new OperatorRegistry();
    pluginManager = new PluginManager(registry);
  });

  describe('Plugin Loading', () => {
    it('should load a valid plugin', async () => {
      const mockPlugin = {
        name: 'test-plugin',
        version: '1.0.0',
        description: 'Test plugin',
        operators: [{
          name: 'test-operator',
          description: 'Test operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      const mockLoader = {
        async load(): Promise<any> {
          return mockPlugin;
        },
        validate(): boolean {
          return true;
        }
      };

      pluginManager.registerLoader('test', mockLoader);
      await pluginManager.loadPlugin('test-source', 'test');

      const instance = pluginManager.getPlugin('test-plugin');
      expect(instance).toBeDefined();
      expect(instance!.state).toBe(PluginState.ACTIVE);
      expect(instance!.plugin.name).toBe('test-plugin');
    });

    it('should reject invalid plugin', async () => {
      const invalidPlugin = {
        name: 'invalid-plugin'
        // Missing required properties
      };

      const mockLoader = {
        async load(): Promise<any> {
          return invalidPlugin;
        },
        validate(): boolean {
          return true;
        }
      };

      pluginManager.registerLoader('test', mockLoader);

      await expect(pluginManager.loadPlugin('test-source', 'test'))
        .rejects.toThrow('Plugin missing required property');
    });

    it('should handle plugin name conflicts', async () => {
      const plugin1 = {
        name: 'conflict-plugin',
        version: '1.0.0',
        description: 'First plugin',
        operators: [{
          name: 'op1',
          description: 'Operator 1',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      const plugin2 = {
        name: 'conflict-plugin',
        version: '2.0.0',
        description: 'Second plugin',
        operators: [{
          name: 'op2',
          description: 'Operator 2',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      const mockLoader = {
        async load(source: string): Promise<any> {
          return source === 'plugin1' ? plugin1 : plugin2;
        },
        validate(): boolean {
          return true;
        }
      };

      pluginManager.registerLoader('test', mockLoader);
      
      await pluginManager.loadPlugin('plugin1', 'test');
      
      await expect(pluginManager.loadPlugin('plugin2', 'test'))
        .rejects.toThrow('Plugin \'conflict-plugin\' is already loaded');
    });
  });

  describe('Plugin Lifecycle', () => {
    let testPlugin: any;

    beforeEach(() => {
      testPlugin = {
        name: 'lifecycle-plugin',
        version: '1.0.0',
        description: 'Lifecycle test plugin',
        operators: [{
          name: 'lifecycle-operator',
          description: 'Lifecycle operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }],
        initialize: vi.fn(),
        cleanup: vi.fn()
      };

      const mockLoader = {
        async load(): Promise<any> {
          return testPlugin;
        },
        validate(): boolean {
          return true;
        }
      };

      pluginManager.registerLoader('test', mockLoader);
    });

    it('should call initialize during activation', async () => {
      await pluginManager.loadPlugin('test-source', 'test');
      
      expect(testPlugin.initialize).toHaveBeenCalled();
      
      const instance = pluginManager.getPlugin('lifecycle-plugin');
      expect(instance!.state).toBe(PluginState.ACTIVE);
    });

    it('should call cleanup during deactivation', async () => {
      await pluginManager.loadPlugin('test-source', 'test');
      await pluginManager.deactivatePlugin('lifecycle-plugin');
      
      expect(testPlugin.cleanup).toHaveBeenCalled();
      
      const instance = pluginManager.getPlugin('lifecycle-plugin');
      expect(instance!.state).toBe(PluginState.LOADED);
    });

    it('should unregister operators on deactivation', async () => {
      await pluginManager.loadPlugin('test-source', 'test');
      
      expect(registry.has('lifecycle-operator')).toBe(true);
      
      await pluginManager.deactivatePlugin('lifecycle-plugin');
      
      expect(registry.has('lifecycle-operator')).toBe(false);
    });
  });

  describe('Plugin Health Check', () => {
    it('should report healthy plugin', async () => {
      const testPlugin = {
        name: 'healthy-plugin',
        version: '1.0.0',
        description: 'Healthy plugin',
        operators: [{
          name: 'healthy-operator',
          description: 'Healthy operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      const mockLoader = {
        async load(): Promise<any> {
          return testPlugin;
        },
        validate(): boolean {
          return true;
        }
      };

      pluginManager.registerLoader('test', mockLoader);
      await pluginManager.loadPlugin('test-source', 'test');

      const health = pluginManager.checkPluginHealth('healthy-plugin');
      expect(health.healthy).toBe(true);
      expect(health.issues).toHaveLength(0);
    });

    it('should report unhealthy plugin with missing operators', async () => {
      const testPlugin = {
        name: 'unhealthy-plugin',
        version: '1.0.0',
        description: 'Unhealthy plugin',
        operators: [{
          name: 'missing-operator',
          description: 'Missing operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      const mockLoader = {
        async load(): Promise<any> {
          return testPlugin;
        },
        validate(): boolean {
          return true;
        }
      };

      pluginManager.registerLoader('test', mockLoader);
      await pluginManager.loadPlugin('test-source', 'test');
      
      // Manually unregister the operator to simulate an issue
      registry.unregister('missing-operator');

      const health = pluginManager.checkPluginHealth('unhealthy-plugin');
      expect(health.healthy).toBe(false);
      expect(health.issues).toContain('Operator \'missing-operator\' is not registered');
    });
  });
});

describe('Plugin Loaders', () => {
  describe('ModulePluginLoader', () => {
    it('should validate plugin structure', () => {
      const loader = new ModulePluginLoader();
      
      const validPlugin = {
        name: 'valid-plugin',
        operators: []
      };
      
      const invalidPlugin = {
        name: 'invalid-plugin'
        // Missing operators
      };
      
      expect(loader.validate(validPlugin)).toBe(true);
      expect(loader.validate(invalidPlugin)).toBe(false);
    });
  });

  describe('JsonPluginLoader', () => {
    it('should validate plugin structure', () => {
      const loader = new JsonPluginLoader();
      
      const validPlugin = {
        name: 'valid-plugin',
        operators: []
      };
      
      const invalidPlugin = {
        operators: []
        // Missing name
      };
      
      expect(loader.validate(validPlugin)).toBe(true);
      expect(loader.validate(invalidPlugin)).toBe(false);
    });
  });

  describe('FunctionPluginLoader', () => {
    it('should validate plugin structure', () => {
      const loader = new FunctionPluginLoader();
      
      const validPlugin = {
        name: 'valid-plugin',
        operators: []
      };
      
      const invalidPlugin = null;
      
      expect(loader.validate(validPlugin)).toBe(true);
      expect(loader.validate(invalidPlugin as any)).toBe(false);
    });
  });
});

describe('PluginSystem', () => {
  let pluginSystem: PluginSystem;

  beforeEach(() => {
    pluginSystem = new PluginSystem();
    // Clear the registry and plugin manager to avoid conflicts between tests
    pluginSystem.getOperatorRegistry().clear();
    pluginSystem.getPluginManager()['plugins'].clear();
  });

  describe('Plugin Installation', () => {
    it('should install plugin from definition', async () => {
      const pluginDefinition = {
        name: 'definition-plugin',
        version: '1.0.0',
        description: 'Plugin from definition',
        operators: [{
          name: 'definition-operator',
          description: 'Operator from definition',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(pluginDefinition);

      const plugin = pluginSystem.getPlugin('definition-plugin');
      expect(plugin).toBeDefined();
      expect(plugin!.state).toBe(PluginState.ACTIVE);
    });

    it('should handle plugin activation and deactivation', async () => {
      const pluginDefinition = {
        name: 'activation-plugin',
        version: '1.0.0',
        description: 'Plugin for activation test',
        operators: [{
          name: 'activation-operator',
          description: 'Operator for activation test',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(pluginDefinition);
      
      let plugin = pluginSystem.getPlugin('activation-plugin');
      expect(plugin!.state).toBe(PluginState.ACTIVE);

      await pluginSystem.deactivatePlugin('activation-plugin');
      plugin = pluginSystem.getPlugin('activation-plugin');
      expect(plugin!.state).toBe(PluginState.LOADED);

      await pluginSystem.activatePlugin('activation-plugin');
      plugin = pluginSystem.getPlugin('activation-plugin');
      expect(plugin!.state).toBe(PluginState.ACTIVE);
    });
  });

  describe('Event System', () => {
    it('should emit events during plugin lifecycle', async () => {
      const events: Array<{ event: PluginSystemEvent; data: any }> = [];
      
      const listener = (event: PluginSystemEvent, data: any) => {
        events.push({ event, data });
      };

      pluginSystem.addEventListener(PluginSystemEvent.PLUGIN_LOADED, listener);
      pluginSystem.addEventListener(PluginSystemEvent.PLUGIN_ACTIVATED, listener);

      const pluginDefinition = {
        name: 'event-plugin',
        version: '1.0.0',
        description: 'Plugin for event test',
        operators: [{
          name: 'event-operator',
          description: 'Operator for event test',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(pluginDefinition);

      expect(events).toHaveLength(2);
      expect(events[0].event).toBe(PluginSystemEvent.PLUGIN_LOADED);
      expect(events[1].event).toBe(PluginSystemEvent.PLUGIN_ACTIVATED);
    });
  });

  describe('Health Monitoring', () => {
    it('should run health check on all plugins', async () => {
      const plugin1 = {
        name: 'health-plugin-1',
        version: '1.0.0',
        description: 'First health plugin',
        operators: [{
          name: 'health-operator-1',
          description: 'First health operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      const plugin2 = {
        name: 'health-plugin-2',
        version: '1.0.0',
        description: 'Second health plugin',
        operators: [{
          name: 'health-operator-2',
          description: 'Second health operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(plugin1);
      await pluginSystem.installPluginFromDefinition(plugin2);

      const healthReport = pluginSystem.runHealthCheck();
      
      expect(healthReport.healthy).toBe(2);
      expect(healthReport.unhealthy).toBe(0);
      expect(healthReport.issues).toHaveLength(0);
    });
  });

  describe('Statistics', () => {
    it('should provide system statistics', async () => {
      const pluginDefinition = {
        name: 'stats-plugin',
        version: '1.0.0',
        description: 'Plugin for statistics test',
        operators: [{
          name: 'stats-operator',
          description: 'Operator for statistics test',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(pluginDefinition);

      const stats = pluginSystem.getStatistics();
      
      expect(stats.plugins.totalPlugins).toBe(1);
      expect(stats.plugins.activePlugins).toBe(1);
      expect(stats.plugins.errorPlugins).toBe(0);
      expect(stats.plugins.totalOperators).toBe(1);
      
      expect(stats.operators.totalOperators).toBeGreaterThan(0);
    });
  });
});