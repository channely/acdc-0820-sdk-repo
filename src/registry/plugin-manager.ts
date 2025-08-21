/**
 * Plugin Manager for dynamic operator loading and lifecycle management
 */

import { Operator } from '../types/core.js';
import { ValidationError, SystemError } from '../types/errors.js';
import { OperatorRegistry, OperatorMetadata } from './operator-registry.js';

/**
 * Plugin definition interface
 */
export interface Plugin {
  name: string;
  version: string;
  description: string;
  author?: string;
  dependencies?: string[];
  operators: Operator<any, any>[];
  initialize?: () => Promise<void> | void;
  cleanup?: () => Promise<void> | void;
}

/**
 * Plugin lifecycle states
 */
export enum PluginState {
  UNLOADED = 'unloaded',
  LOADING = 'loading',
  LOADED = 'loaded',
  INITIALIZING = 'initializing',
  ACTIVE = 'active',
  ERROR = 'error',
  UNLOADING = 'unloading'
}

/**
 * Plugin instance with state management
 */
export interface PluginInstance {
  plugin: Plugin;
  state: PluginState;
  loadedAt?: Date;
  activatedAt?: Date;
  error?: Error;
  operatorNames: string[];
}

/**
 * Plugin loader interface for different loading strategies
 */
export interface PluginLoader {
  load(source: string): Promise<Plugin>;
  validate(plugin: Plugin): boolean;
}

/**
 * Plugin Manager for handling dynamic operator loading and lifecycle
 */
export class PluginManager {
  private plugins: Map<string, PluginInstance>;
  private registry: OperatorRegistry;
  private loaders: Map<string, PluginLoader>;

  constructor(registry: OperatorRegistry) {
    this.plugins = new Map();
    this.registry = registry;
    this.loaders = new Map();
  }

  /**
   * Register a plugin loader for a specific type
   */
  registerLoader(type: string, loader: PluginLoader): void {
    this.loaders.set(type, loader);
  }

  /**
   * Load a plugin from source
   */
  async loadPlugin(source: string, type: string = 'module'): Promise<void> {
    const loader = this.loaders.get(type);
    if (!loader) {
      throw new SystemError(`No loader registered for type: ${type}`);
    }

    try {
      // Load the plugin
      const plugin = await loader.load(source);
      
      // Validate plugin structure
      this.validatePlugin(plugin);
      
      // Check for conflicts
      this.checkPluginConflicts(plugin);
      
      // Create plugin instance
      const instance: PluginInstance = {
        plugin,
        state: PluginState.LOADED,
        loadedAt: new Date(),
        operatorNames: plugin.operators.map(op => op.name)
      };
      
      this.plugins.set(plugin.name, instance);
      
      // Initialize plugin if it has an initialize method
      if (plugin.initialize) {
        await this.initializePlugin(plugin.name);
      } else {
        // Directly activate if no initialization needed
        await this.activatePlugin(plugin.name);
      }
      
    } catch (error) {
      throw new SystemError(`Failed to load plugin: ${error.message}`, error);
    }
  }

  /**
   * Initialize a loaded plugin
   */
  async initializePlugin(pluginName: string): Promise<void> {
    const instance = this.plugins.get(pluginName);
    if (!instance) {
      throw new ValidationError(
        `Plugin '${pluginName}' not found`,
        'pluginName',
        'loaded plugin name',
        pluginName
      );
    }

    if (instance.state !== PluginState.LOADED) {
      throw new SystemError(`Plugin '${pluginName}' is not in loaded state`);
    }

    try {
      instance.state = PluginState.INITIALIZING;
      
      if (instance.plugin.initialize) {
        await instance.plugin.initialize();
      }
      
      await this.activatePlugin(pluginName);
      
    } catch (error) {
      instance.state = PluginState.ERROR;
      instance.error = error;
      throw new SystemError(`Failed to initialize plugin '${pluginName}': ${error.message}`, error);
    }
  }

  /**
   * Activate a plugin by registering its operators
   */
  async activatePlugin(pluginName: string): Promise<void> {
    const instance = this.plugins.get(pluginName);
    if (!instance) {
      throw new ValidationError(
        `Plugin '${pluginName}' not found`,
        'pluginName',
        'loaded plugin name',
        pluginName
      );
    }

    try {
      // Register all operators from the plugin
      for (const operator of instance.plugin.operators) {
        const metadata: Partial<OperatorMetadata> = {
          version: instance.plugin.version,
          author: instance.plugin.author,
          category: operator.category || 'plugin',
          tags: ['plugin', pluginName]
        };
        
        this.registry.register(operator.name, operator, metadata);
      }
      
      instance.state = PluginState.ACTIVE;
      instance.activatedAt = new Date();
      
    } catch (error) {
      instance.state = PluginState.ERROR;
      instance.error = error;
      throw new SystemError(`Failed to activate plugin '${pluginName}': ${error.message}`, error);
    }
  }

  /**
   * Deactivate a plugin by unregistering its operators
   */
  async deactivatePlugin(pluginName: string): Promise<void> {
    const instance = this.plugins.get(pluginName);
    if (!instance) {
      throw new ValidationError(
        `Plugin '${pluginName}' not found`,
        'pluginName',
        'loaded plugin name',
        pluginName
      );
    }

    if (instance.state !== PluginState.ACTIVE) {
      throw new SystemError(`Plugin '${pluginName}' is not active`);
    }

    try {
      instance.state = PluginState.UNLOADING;
      
      // Unregister all operators from the plugin
      for (const operatorName of instance.operatorNames) {
        this.registry.unregister(operatorName);
      }
      
      // Call cleanup if available
      if (instance.plugin.cleanup) {
        await instance.plugin.cleanup();
      }
      
      instance.state = PluginState.LOADED;
      instance.activatedAt = undefined;
      
    } catch (error) {
      instance.state = PluginState.ERROR;
      instance.error = error;
      throw new SystemError(`Failed to deactivate plugin '${pluginName}': ${error.message}`, error);
    }
  }

  /**
   * Unload a plugin completely
   */
  async unloadPlugin(pluginName: string): Promise<void> {
    const instance = this.plugins.get(pluginName);
    if (!instance) {
      throw new ValidationError(
        `Plugin '${pluginName}' not found`,
        'pluginName',
        'loaded plugin name',
        pluginName
      );
    }

    // Deactivate if active
    if (instance.state === PluginState.ACTIVE) {
      await this.deactivatePlugin(pluginName);
    }

    // Remove from plugins map
    this.plugins.delete(pluginName);
  }

  /**
   * Get plugin instance
   */
  getPlugin(pluginName: string): PluginInstance | undefined {
    return this.plugins.get(pluginName);
  }

  /**
   * List all loaded plugins
   */
  listPlugins(): PluginInstance[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Get plugins by state
   */
  getPluginsByState(state: PluginState): PluginInstance[] {
    return Array.from(this.plugins.values()).filter(instance => instance.state === state);
  }

  /**
   * Check plugin health
   */
  checkPluginHealth(pluginName: string): {
    healthy: boolean;
    issues: string[];
  } {
    const instance = this.plugins.get(pluginName);
    if (!instance) {
      return {
        healthy: false,
        issues: ['Plugin not found']
      };
    }

    const issues: string[] = [];

    // Check state
    if (instance.state === PluginState.ERROR) {
      issues.push(`Plugin in error state: ${instance.error?.message}`);
    }

    // Check if operators are still registered
    for (const operatorName of instance.operatorNames) {
      if (!this.registry.has(operatorName)) {
        issues.push(`Operator '${operatorName}' is not registered`);
      }
    }

    return {
      healthy: issues.length === 0,
      issues
    };
  }

  /**
   * Validate plugin structure and interface compliance
   */
  private validatePlugin(plugin: any): void {
    if (!plugin || typeof plugin !== 'object') {
      throw new ValidationError(
        'Plugin must be an object',
        'plugin',
        'object',
        plugin
      );
    }

    // Check required properties
    const requiredProps = ['name', 'version', 'description', 'operators'];
    
    for (const prop of requiredProps) {
      if (!(prop in plugin)) {
        throw new ValidationError(
          `Plugin missing required property: ${prop}`,
          prop,
          'required property',
          undefined
        );
      }
    }

    // Validate property types
    if (typeof plugin.name !== 'string' || plugin.name.trim().length === 0) {
      throw new ValidationError(
        'Plugin name must be a non-empty string',
        'name',
        'string',
        plugin.name
      );
    }

    if (typeof plugin.version !== 'string' || plugin.version.trim().length === 0) {
      throw new ValidationError(
        'Plugin version must be a non-empty string',
        'version',
        'string',
        plugin.version
      );
    }

    if (typeof plugin.description !== 'string') {
      throw new ValidationError(
        'Plugin description must be a string',
        'description',
        'string',
        plugin.description
      );
    }

    if (!Array.isArray(plugin.operators)) {
      throw new ValidationError(
        'Plugin operators must be an array',
        'operators',
        'array',
        plugin.operators
      );
    }

    if (plugin.operators.length === 0) {
      throw new ValidationError(
        'Plugin must provide at least one operator',
        'operators',
        'non-empty array',
        plugin.operators
      );
    }

    // Validate each operator
    plugin.operators.forEach((operator: any, index: number) => {
      try {
        this.validateOperatorInterface(operator);
      } catch (error) {
        throw new ValidationError(
          `Invalid operator at index ${index}: ${error.message}`,
          `operators[${index}]`,
          'valid operator',
          operator
        );
      }
    });

    // Validate optional lifecycle methods
    if (plugin.initialize && typeof plugin.initialize !== 'function') {
      throw new ValidationError(
        'Plugin initialize must be a function',
        'initialize',
        'function',
        plugin.initialize
      );
    }

    if (plugin.cleanup && typeof plugin.cleanup !== 'function') {
      throw new ValidationError(
        'Plugin cleanup must be a function',
        'cleanup',
        'function',
        plugin.cleanup
      );
    }

    // Validate dependencies if present
    if (plugin.dependencies && !Array.isArray(plugin.dependencies)) {
      throw new ValidationError(
        'Plugin dependencies must be an array',
        'dependencies',
        'array',
        plugin.dependencies
      );
    }
  }

  /**
   * Validate operator interface (reused from registry)
   */
  private validateOperatorInterface(operator: any): void {
    if (!operator || typeof operator !== 'object') {
      throw new ValidationError(
        'Operator must be an object',
        'operator',
        'object',
        operator
      );
    }

    // Check required properties
    const requiredProps = ['name', 'description', 'inputSchema', 'outputSchema', 'execute'];
    
    for (const prop of requiredProps) {
      if (!(prop in operator)) {
        throw new ValidationError(
          `Operator missing required property: ${prop}`,
          prop,
          'required property',
          undefined
        );
      }
    }

    // Validate property types
    if (typeof operator.name !== 'string' || operator.name.trim().length === 0) {
      throw new ValidationError(
        'Operator name must be a non-empty string',
        'name',
        'string',
        operator.name
      );
    }

    if (typeof operator.description !== 'string') {
      throw new ValidationError(
        'Operator description must be a string',
        'description',
        'string',
        operator.description
      );
    }

    if (typeof operator.execute !== 'function') {
      throw new ValidationError(
        'Operator execute must be a function',
        'execute',
        'function',
        operator.execute
      );
    }
  }

  /**
   * Check for plugin conflicts (name and operator name conflicts)
   */
  private checkPluginConflicts(plugin: Plugin): void {
    // Check plugin name conflict
    if (this.plugins.has(plugin.name)) {
      throw new ValidationError(
        `Plugin '${plugin.name}' is already loaded`,
        'name',
        'unique plugin name',
        plugin.name
      );
    }

    // Check operator name conflicts
    for (const operator of plugin.operators) {
      if (this.registry.has(operator.name)) {
        throw new ValidationError(
          `Operator '${operator.name}' is already registered`,
          'operators',
          'unique operator names',
          operator.name
        );
      }
    }
  }

  /**
   * Get plugin statistics
   */
  getStatistics(): {
    totalPlugins: number;
    activePlugins: number;
    errorPlugins: number;
    totalOperators: number;
    stateDistribution: Record<PluginState, number>;
  } {
    const plugins = Array.from(this.plugins.values());
    
    const stateDistribution: Record<PluginState, number> = {
      [PluginState.UNLOADED]: 0,
      [PluginState.LOADING]: 0,
      [PluginState.LOADED]: 0,
      [PluginState.INITIALIZING]: 0,
      [PluginState.ACTIVE]: 0,
      [PluginState.ERROR]: 0,
      [PluginState.UNLOADING]: 0
    };

    let totalOperators = 0;

    plugins.forEach(instance => {
      stateDistribution[instance.state]++;
      totalOperators += instance.operatorNames.length;
    });

    return {
      totalPlugins: plugins.length,
      activePlugins: stateDistribution[PluginState.ACTIVE],
      errorPlugins: stateDistribution[PluginState.ERROR],
      totalOperators,
      stateDistribution
    };
  }
}