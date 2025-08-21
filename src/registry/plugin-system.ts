/**
 * Comprehensive Plugin System for dynamic operator management
 */

import { OperatorRegistry } from './operator-registry.js';
import { PluginManager, Plugin, PluginState, PluginInstance } from './plugin-manager.js';
import { PluginLoaderRegistry } from './plugin-loaders.js';
import { SystemError, ValidationError } from '../types/errors.js';

/**
 * Plugin installation options
 */
export interface PluginInstallOptions {
  type?: string;
  autoActivate?: boolean;
  force?: boolean;
  dependencies?: boolean;
}

/**
 * Plugin system events
 */
export enum PluginSystemEvent {
  PLUGIN_LOADING = 'plugin:loading',
  PLUGIN_LOADED = 'plugin:loaded',
  PLUGIN_ACTIVATED = 'plugin:activated',
  PLUGIN_DEACTIVATED = 'plugin:deactivated',
  PLUGIN_UNLOADED = 'plugin:unloaded',
  PLUGIN_ERROR = 'plugin:error'
}

/**
 * Event listener interface
 */
export interface PluginEventListener {
  (event: PluginSystemEvent, data: any): void;
}

/**
 * Comprehensive Plugin System
 */
export class PluginSystem {
  private registry: OperatorRegistry;
  private pluginManager: PluginManager;
  private loaderRegistry: PluginLoaderRegistry;
  private eventListeners: Map<PluginSystemEvent, PluginEventListener[]>;

  constructor(registry?: OperatorRegistry) {
    this.registry = registry || new OperatorRegistry();
    this.pluginManager = new PluginManager(this.registry);
    this.loaderRegistry = new PluginLoaderRegistry();
    this.eventListeners = new Map();

    // Register default loaders with plugin manager
    for (const type of this.loaderRegistry.list()) {
      const loader = this.loaderRegistry.get(type)!;
      this.pluginManager.registerLoader(type, loader);
    }
  }

  /**
   * Install a plugin from source
   */
  async installPlugin(
    source: string, 
    options: PluginInstallOptions = {}
  ): Promise<void> {
    const {
      type = this.loaderRegistry.detectType(source),
      autoActivate = true,
      force = false,
      dependencies = true
    } = options;

    try {
      this.emit(PluginSystemEvent.PLUGIN_LOADING, { source, type });

      // Load the plugin
      await this.pluginManager.loadPlugin(source, type);

      // Get the loaded plugin
      const loader = this.loaderRegistry.get(type);
      if (!loader) {
        throw new SystemError(`No loader available for type: ${type}`);
      }

      const plugin = await loader.load(source);
      
      this.emit(PluginSystemEvent.PLUGIN_LOADED, { plugin });

      // Handle dependencies if requested
      if (dependencies && plugin.dependencies) {
        await this.installDependencies(plugin.dependencies, options);
      }

      // Auto-activate if requested
      if (autoActivate) {
        await this.activatePlugin(plugin.name);
      }

    } catch (error) {
      this.emit(PluginSystemEvent.PLUGIN_ERROR, { source, error });
      throw error;
    }
  }

  /**
   * Activate a plugin
   */
  async activatePlugin(pluginName: string): Promise<void> {
    try {
      await this.pluginManager.activatePlugin(pluginName);
      
      const instance = this.pluginManager.getPlugin(pluginName);
      this.emit(PluginSystemEvent.PLUGIN_ACTIVATED, { plugin: instance });
      
    } catch (error) {
      this.emit(PluginSystemEvent.PLUGIN_ERROR, { pluginName, error });
      throw error;
    }
  }

  /**
   * Deactivate a plugin
   */
  async deactivatePlugin(pluginName: string): Promise<void> {
    try {
      await this.pluginManager.deactivatePlugin(pluginName);
      
      const instance = this.pluginManager.getPlugin(pluginName);
      this.emit(PluginSystemEvent.PLUGIN_DEACTIVATED, { plugin: instance });
      
    } catch (error) {
      this.emit(PluginSystemEvent.PLUGIN_ERROR, { pluginName, error });
      throw error;
    }
  }

  /**
   * Uninstall a plugin
   */
  async uninstallPlugin(pluginName: string): Promise<void> {
    try {
      await this.pluginManager.unloadPlugin(pluginName);
      this.emit(PluginSystemEvent.PLUGIN_UNLOADED, { pluginName });
      
    } catch (error) {
      this.emit(PluginSystemEvent.PLUGIN_ERROR, { pluginName, error });
      throw error;
    }
  }

  /**
   * Get plugin information
   */
  getPlugin(pluginName: string): PluginInstance | undefined {
    return this.pluginManager.getPlugin(pluginName);
  }

  /**
   * List all plugins
   */
  listPlugins(): PluginInstance[] {
    return this.pluginManager.listPlugins();
  }

  /**
   * Get active plugins
   */
  getActivePlugins(): PluginInstance[] {
    return this.pluginManager.getPluginsByState(PluginState.ACTIVE);
  }

  /**
   * Get plugins with errors
   */
  getErrorPlugins(): PluginInstance[] {
    return this.pluginManager.getPluginsByState(PluginState.ERROR);
  }

  /**
   * Check plugin health
   */
  checkPluginHealth(pluginName: string): {
    healthy: boolean;
    issues: string[];
  } {
    return this.pluginManager.checkPluginHealth(pluginName);
  }

  /**
   * Run health check on all plugins
   */
  runHealthCheck(): {
    healthy: number;
    unhealthy: number;
    issues: Array<{ plugin: string; issues: string[] }>;
  } {
    const plugins = this.listPlugins();
    const results = plugins.map(instance => ({
      plugin: instance.plugin.name,
      health: this.checkPluginHealth(instance.plugin.name)
    }));

    const unhealthyPlugins = results.filter(r => !r.health.healthy);

    return {
      healthy: results.length - unhealthyPlugins.length,
      unhealthy: unhealthyPlugins.length,
      issues: unhealthyPlugins.map(r => ({
        plugin: r.plugin,
        issues: r.health.issues
      }))
    };
  }

  /**
   * Get system statistics
   */
  getStatistics(): {
    plugins: ReturnType<PluginManager['getStatistics']>;
    operators: ReturnType<OperatorRegistry['getStatistics']>;
  } {
    return {
      plugins: this.pluginManager.getStatistics(),
      operators: this.registry.getStatistics()
    };
  }

  /**
   * Register a custom plugin loader
   */
  registerLoader(type: string, loader: any): void {
    this.loaderRegistry.register(type, loader);
    this.pluginManager.registerLoader(type, loader);
  }

  /**
   * Create a plugin programmatically
   */
  createPlugin(definition: Plugin): Plugin {
    // Validate the plugin definition
    if (!definition.name || !definition.version || !definition.operators) {
      throw new ValidationError(
        'Plugin definition must have name, version, and operators',
        'definition',
        'complete plugin definition',
        definition
      );
    }

    return {
      name: definition.name,
      version: definition.version,
      description: definition.description,
      author: definition.author,
      dependencies: definition.dependencies,
      operators: definition.operators,
      initialize: definition.initialize,
      cleanup: definition.cleanup
    };
  }

  /**
   * Install plugin from definition
   */
  async installPluginFromDefinition(definition: Plugin): Promise<void> {
    try {
      const plugin = this.createPlugin(definition);
      
      this.emit(PluginSystemEvent.PLUGIN_LOADING, { source: 'definition', type: 'definition' });
      
      // Create a temporary loader for this plugin
      const tempLoader = {
        async load(): Promise<Plugin> {
          return plugin;
        },
        validate(p: Plugin): boolean {
          return p === plugin;
        }
      };

      // Register temporary loader
      const tempType = `temp_${Date.now()}`;
      this.pluginManager.registerLoader(tempType, tempLoader);

      // Load using the temporary loader
      await this.pluginManager.loadPlugin('', tempType);
      
      this.emit(PluginSystemEvent.PLUGIN_LOADED, { plugin });

      // Auto-activate the plugin
      await this.activatePlugin(plugin.name);

    } catch (error) {
      this.emit(PluginSystemEvent.PLUGIN_ERROR, { source: 'definition', error });
      throw new SystemError(`Failed to install plugin from definition: ${error.message}`, error);
    }
  }

  /**
   * Add event listener
   */
  addEventListener(event: PluginSystemEvent, listener: PluginEventListener): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(listener);
  }

  /**
   * Remove event listener
   */
  removeEventListener(event: PluginSystemEvent, listener: PluginEventListener): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      const index = listeners.indexOf(listener);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  /**
   * Emit event to listeners
   */
  private emit(event: PluginSystemEvent, data: any): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(event, data);
        } catch (error) {
          console.error(`Error in plugin event listener:`, error);
        }
      });
    }
  }

  /**
   * Install plugin dependencies
   */
  private async installDependencies(
    dependencies: string[], 
    options: PluginInstallOptions
  ): Promise<void> {
    for (const dependency of dependencies) {
      // Check if dependency is already installed
      const existing = this.getPlugin(dependency);
      if (existing && existing.state === PluginState.ACTIVE) {
        continue;
      }

      // Try to install dependency
      // This is a simplified implementation - in practice, you might want
      // to support dependency resolution from a registry
      try {
        await this.installPlugin(dependency, {
          ...options,
          dependencies: false // Avoid circular dependencies
        });
      } catch (error) {
        throw new SystemError(`Failed to install dependency '${dependency}': ${error.message}`, error);
      }
    }
  }

  /**
   * Get the operator registry
   */
  getOperatorRegistry(): OperatorRegistry {
    return this.registry;
  }

  /**
   * Get the plugin manager
   */
  getPluginManager(): PluginManager {
    return this.pluginManager;
  }
}

/**
 * Global plugin system instance
 */
export const pluginSystem = new PluginSystem();