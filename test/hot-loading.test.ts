/**
 * Hot Loading System Tests
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { 
  HotLoader, 
  HotLoadEvent, 
  VersionComparison,
  DependencyManager,
  DependencyType,
  PluginSystem 
} from '../src/registry/index.js';

describe('HotLoader', () => {
  let pluginSystem: PluginSystem;
  let hotLoader: HotLoader;

  beforeEach(() => {
    pluginSystem = new PluginSystem();
    hotLoader = new HotLoader(pluginSystem, {
      watchInterval: 100, // Fast interval for testing
      autoReload: false, // Disable auto-reload for controlled testing
      backupVersions: 2,
      rollbackOnError: true
    });
  });

  afterEach(() => {
    hotLoader.stopAllWatchers();
  });

  describe('Version Comparison', () => {
    it('should correctly compare semantic versions', () => {
      const v1 = { version: '1.0.0', timestamp: new Date() };
      const v2 = { version: '1.0.1', timestamp: new Date() };
      const v3 = { version: '2.0.0', timestamp: new Date() };

      expect(hotLoader.compareVersions(v1, v2)).toBe(VersionComparison.OLDER);
      expect(hotLoader.compareVersions(v2, v1)).toBe(VersionComparison.NEWER);
      expect(hotLoader.compareVersions(v1, v1)).toBe(VersionComparison.SAME);
      expect(hotLoader.compareVersions(v1, v3)).toBe(VersionComparison.OLDER);
    });

    it('should handle version strings with different lengths', () => {
      const v1 = { version: '1.0', timestamp: new Date() };
      const v2 = { version: '1.0.0', timestamp: new Date() };
      const v3 = { version: '1.0.1', timestamp: new Date() };

      expect(hotLoader.compareVersions(v1, v2)).toBe(VersionComparison.SAME);
      expect(hotLoader.compareVersions(v1, v3)).toBe(VersionComparison.OLDER);
    });
  });

  describe('Plugin Updates', () => {
    it('should update plugin to newer version', async () => {
      // Install initial plugin
      const initialPlugin = {
        name: 'test-plugin',
        version: '1.0.0',
        description: 'Initial version',
        operators: [{
          name: 'test-operator-v1',
          description: 'Test operator v1',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => ({ ...input, version: '1.0.0' })
        }]
      };

      await pluginSystem.installPluginFromDefinition(initialPlugin);

      // Create mock loader for updated plugin
      const updatedPlugin = {
        name: 'test-plugin',
        version: '1.1.0',
        description: 'Updated version',
        operators: [{
          name: 'test-operator-v1',
          description: 'Test operator v1.1',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => ({ ...input, version: '1.1.0' })
        }]
      };

      const mockLoader = {
        async load(): Promise<any> {
          return updatedPlugin;
        },
        validate(): boolean {
          return true;
        }
      };

      pluginSystem.registerLoader('test', mockLoader);

      // Update plugin
      await hotLoader.updatePlugin('test-plugin', 'test-source', 'test', {
        version: '1.1.0',
        timestamp: new Date()
      });

      // Verify update
      const instance = pluginSystem.getPlugin('test-plugin');
      expect(instance).toBeDefined();
      expect(instance!.plugin.version).toBe('1.1.0');

      // Verify version history
      const history = hotLoader.getVersionHistory('test-plugin');
      expect(history).toHaveLength(2);
      expect(history[0].version.version).toBe('1.0.0');
      expect(history[1].version.version).toBe('1.1.0');
      expect(history[1].active).toBe(true);
    });

    it('should rollback on update failure', async () => {
      // Install initial plugin
      const initialPlugin = {
        name: 'rollback-plugin',
        version: '1.0.0',
        description: 'Initial version',
        operators: [{
          name: 'rollback-operator',
          description: 'Rollback test operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(initialPlugin);

      // Create mock loader that fails
      const mockLoader = {
        async load(): Promise<any> {
          throw new Error('Failed to load updated plugin');
        },
        validate(): boolean {
          return true;
        }
      };

      pluginSystem.registerLoader('test', mockLoader);

      // Attempt update (should fail and rollback)
      await expect(hotLoader.updatePlugin('rollback-plugin', 'test-source', 'test'))
        .rejects.toThrow('Failed to update plugin');

      // Verify rollback - original plugin should still be active
      const instance = pluginSystem.getPlugin('rollback-plugin');
      expect(instance).toBeDefined();
      expect(instance!.plugin.version).toBe('1.0.0');
    });
  });

  describe('Event System', () => {
    it('should emit events during update lifecycle', async () => {
      const events: Array<{ event: HotLoadEvent; data: any }> = [];

      hotLoader.addEventListener(HotLoadEvent.UPDATE_STARTED, (event, data) => {
        events.push({ event, data });
      });

      hotLoader.addEventListener(HotLoadEvent.UPDATE_COMPLETED, (event, data) => {
        events.push({ event, data });
      });

      // Install initial plugin
      const initialPlugin = {
        name: 'event-plugin',
        version: '1.0.0',
        description: 'Event test plugin',
        operators: [{
          name: 'event-operator',
          description: 'Event test operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(initialPlugin);

      // Create mock loader for update
      const updatedPlugin = {
        ...initialPlugin,
        version: '1.1.0'
      };

      const mockLoader = {
        async load(): Promise<any> {
          return updatedPlugin;
        },
        validate(): boolean {
          return true;
        }
      };

      pluginSystem.registerLoader('test', mockLoader);

      // Update plugin
      await hotLoader.updatePlugin('event-plugin', 'test-source', 'test');

      // Verify events were emitted
      expect(events).toHaveLength(2);
      expect(events[0].event).toBe(HotLoadEvent.UPDATE_STARTED);
      expect(events[1].event).toBe(HotLoadEvent.UPDATE_COMPLETED);
    });
  });

  describe('Version History', () => {
    it('should maintain version history with limits', async () => {
      // Install initial plugin
      const basePlugin = {
        name: 'history-plugin',
        version: '1.0.0',
        description: 'History test plugin',
        operators: [{
          name: 'history-operator',
          description: 'History test operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(basePlugin);

      // Create mock loader for multiple updates
      let currentVersion = 1;
      const mockLoader = {
        async load(): Promise<any> {
          currentVersion++;
          return {
            ...basePlugin,
            version: `1.${currentVersion}.0`
          };
        },
        validate(): boolean {
          return true;
        }
      };

      pluginSystem.registerLoader('test', mockLoader);

      // Perform multiple updates (more than backup limit)
      for (let i = 0; i < 4; i++) {
        await hotLoader.updatePlugin('history-plugin', 'test-source', 'test');
      }

      // Verify history is limited to backup versions + current
      const history = hotLoader.getVersionHistory('history-plugin');
      expect(history.length).toBeLessThanOrEqual(3); // backupVersions (2) + current (1)
    });
  });

  describe('Statistics', () => {
    it('should provide hot loading statistics', async () => {
      // Register some plugins for watching
      hotLoader.registerForHotLoading('plugin1', 'source1', 'module');
      hotLoader.registerForHotLoading('plugin2', 'source2', 'module');

      const stats = hotLoader.getStatistics();
      
      expect(stats.watchedPlugins).toBe(0); // Auto-reload is disabled
      expect(stats.totalUpdates).toBe(0);
      expect(stats.totalRollbacks).toBe(0);
    });
  });
});

describe('DependencyManager', () => {
  let pluginSystem: PluginSystem;
  let dependencyManager: DependencyManager;

  beforeEach(() => {
    pluginSystem = new PluginSystem();
    dependencyManager = new DependencyManager(pluginSystem);
  });

  describe('Dependency Resolution', () => {
    it('should resolve simple dependencies', async () => {
      // Register dependencies
      dependencyManager.registerDependencies('plugin-a', [
        {
          name: 'plugin-b',
          version: '1.0.0',
          type: DependencyType.REQUIRED,
          source: 'plugin-b-source'
        }
      ]);

      // Install plugin-b first
      const pluginB = {
        name: 'plugin-b',
        version: '1.0.0',
        description: 'Plugin B',
        operators: [{
          name: 'operator-b',
          description: 'Operator B',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(pluginB);

      // Resolve dependencies for plugin-a
      const resolution = await dependencyManager.resolveDependencies('plugin-a');

      expect(resolution.satisfied).toBe(true);
      expect(resolution.missing).toHaveLength(0);
      expect(resolution.conflicts).toHaveLength(0);
    });

    it('should detect missing dependencies', async () => {
      dependencyManager.registerDependencies('plugin-a', [
        {
          name: 'missing-plugin',
          version: '1.0.0',
          type: DependencyType.REQUIRED,
          source: 'missing-source'
        }
      ]);

      const resolution = await dependencyManager.resolveDependencies('plugin-a');

      expect(resolution.satisfied).toBe(false);
      expect(resolution.missing).toHaveLength(1);
      expect(resolution.missing[0].name).toBe('missing-plugin');
    });

    it('should detect version conflicts', async () => {
      // Install plugin with version 1.0.0
      const plugin = {
        name: 'conflict-plugin',
        version: '1.0.0',
        description: 'Conflict test plugin',
        operators: [{
          name: 'conflict-operator',
          description: 'Conflict operator',
          inputSchema: { type: 'object' },
          outputSchema: { type: 'object' },
          execute: (input: any) => input
        }]
      };

      await pluginSystem.installPluginFromDefinition(plugin);

      // Register dependency requiring version 2.0.0
      dependencyManager.registerDependencies('plugin-a', [
        {
          name: 'conflict-plugin',
          version: '2.0.0',
          type: DependencyType.REQUIRED
        }
      ]);

      const resolution = await dependencyManager.resolveDependencies('plugin-a');

      expect(resolution.satisfied).toBe(false);
      expect(resolution.conflicts).toHaveLength(1);
      expect(resolution.conflicts[0].dependency).toBe('conflict-plugin');
      expect(resolution.conflicts[0].required).toBe('2.0.0');
      expect(resolution.conflicts[0].installed).toBe('1.0.0');
    });
  });

  describe('Circular Dependencies', () => {
    it('should detect circular dependencies', () => {
      // Create circular dependency: A -> B -> C -> A
      dependencyManager.registerDependencies('plugin-a', [
        { name: 'plugin-b', type: DependencyType.REQUIRED }
      ]);

      dependencyManager.registerDependencies('plugin-b', [
        { name: 'plugin-c', type: DependencyType.REQUIRED }
      ]);

      dependencyManager.registerDependencies('plugin-c', [
        { name: 'plugin-a', type: DependencyType.REQUIRED }
      ]);

      const cycles = dependencyManager.checkCircularDependencies();
      expect(cycles.length).toBeGreaterThan(0);
    });
  });

  describe('Dependency Tree', () => {
    it('should build dependency tree', () => {
      dependencyManager.registerDependencies('root-plugin', [
        { name: 'child-plugin-1', type: DependencyType.REQUIRED },
        { name: 'child-plugin-2', type: DependencyType.OPTIONAL }
      ]);

      dependencyManager.registerDependencies('child-plugin-1', [
        { name: 'grandchild-plugin', type: DependencyType.REQUIRED }
      ]);

      const tree = dependencyManager.getDependencyTree('root-plugin');

      expect(tree).toBeDefined();
      expect(tree.name).toBe('root-plugin');
      expect(tree.dependencies).toHaveLength(2);
      expect(tree.dependencies[0].name).toBe('child-plugin-1');
      expect(tree.dependencies[0].dependencies).toHaveLength(1);
      expect(tree.dependencies[0].dependencies[0].name).toBe('grandchild-plugin');
    });
  });

  describe('Uninstall Safety', () => {
    it('should check if plugin can be safely uninstalled', () => {
      dependencyManager.registerDependencies('dependent-plugin', [
        { name: 'required-plugin', type: DependencyType.REQUIRED }
      ]);

      const canUninstall = dependencyManager.canUninstall('required-plugin');
      
      expect(canUninstall.canUninstall).toBe(false);
      expect(canUninstall.blockedBy).toContain('dependent-plugin');
    });

    it('should provide uninstall order', () => {
      dependencyManager.registerDependencies('plugin-a', [
        { name: 'plugin-b', type: DependencyType.REQUIRED }
      ]);

      dependencyManager.registerDependencies('plugin-c', [
        { name: 'plugin-a', type: DependencyType.REQUIRED }
      ]);

      const uninstallOrder = dependencyManager.getUninstallOrder('plugin-b');
      
      // Should uninstall dependents first: plugin-c, then plugin-a, then plugin-b
      expect(uninstallOrder).toEqual(['plugin-c', 'plugin-a', 'plugin-b']);
    });
  });

  describe('Statistics', () => {
    it('should provide dependency statistics', () => {
      dependencyManager.registerDependencies('plugin-a', [
        { name: 'plugin-b', type: DependencyType.REQUIRED },
        { name: 'plugin-c', type: DependencyType.OPTIONAL }
      ]);

      dependencyManager.registerDependencies('plugin-d', [
        { name: 'plugin-b', type: DependencyType.REQUIRED }
      ]);

      const stats = dependencyManager.getStatistics();

      expect(stats.totalPlugins).toBe(4); // plugin-a, plugin-b, plugin-c, plugin-d
      expect(stats.totalDependencies).toBe(3); // 2 from plugin-a, 1 from plugin-d
      expect(stats.averageDependenciesPerPlugin).toBe(0.75); // 3 dependencies / 4 plugins
      expect(stats.mostDependedOn[0].plugin).toBe('plugin-b');
      expect(stats.mostDependedOn[0].dependents).toBe(2);
    });
  });
});