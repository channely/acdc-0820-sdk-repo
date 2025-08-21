/**
 * Plugin loaders for different loading strategies
 */

import { Plugin, PluginLoader } from './plugin-manager.js';
import { SystemError, ValidationError } from '../types/errors.js';

/**
 * Module-based plugin loader for ES modules and CommonJS
 */
export class ModulePluginLoader implements PluginLoader {
  async load(source: string): Promise<Plugin> {
    try {
      // Dynamic import for ES modules
      const module = await import(source);
      
      // Handle both default export and named export
      const plugin = module.default || module.plugin || module;
      
      if (!plugin) {
        throw new ValidationError(
          'Module does not export a plugin',
          'plugin',
          'Plugin object',
          plugin
        );
      }
      
      return plugin;
    } catch (error) {
      if (error instanceof ValidationError) {
        throw error;
      }
      throw new SystemError(`Failed to load module plugin from '${source}': ${error.message}`, error);
    }
  }

  validate(plugin: Plugin): boolean {
    return plugin && typeof plugin === 'object' && 
           typeof plugin.name === 'string' && 
           Array.isArray(plugin.operators);
  }
}

/**
 * JSON-based plugin loader for configuration-based plugins
 */
export class JsonPluginLoader implements PluginLoader {
  async load(source: string): Promise<Plugin> {
    try {
      let pluginData: any;
      
      if (source.startsWith('http://') || source.startsWith('https://')) {
        // Load from URL
        const response = await fetch(source);
        if (!response.ok) {
          throw new SystemError(`HTTP ${response.status}: ${response.statusText}`);
        }
        pluginData = await response.json();
      } else {
        // Load from file system (Node.js environment)
        if (typeof require !== 'undefined') {
          const fs = require('fs');
          const path = require('path');
          
          const fullPath = path.resolve(source);
          const content = fs.readFileSync(fullPath, 'utf-8');
          pluginData = JSON.parse(content);
        } else {
          throw new SystemError('File system access not available in this environment');
        }
      }
      
      // Convert JSON configuration to Plugin
      return this.jsonToPlugin(pluginData);
      
    } catch (error) {
      if (error instanceof SystemError || error instanceof ValidationError) {
        throw error;
      }
      throw new SystemError(`Failed to load JSON plugin from '${source}': ${error.message}`, error);
    }
  }

  validate(plugin: Plugin): boolean {
    return plugin && typeof plugin === 'object' && 
           typeof plugin.name === 'string' && 
           Array.isArray(plugin.operators);
  }

  /**
   * Convert JSON configuration to Plugin object
   */
  private jsonToPlugin(data: any): Plugin {
    if (!data || typeof data !== 'object') {
      throw new ValidationError(
        'Plugin data must be an object',
        'plugin',
        'object',
        data
      );
    }

    // For JSON plugins, operators are defined as configurations
    // that need to be converted to executable operators
    const operators = data.operators?.map((opConfig: any) => {
      return this.createOperatorFromConfig(opConfig);
    }) || [];

    return {
      name: data.name,
      version: data.version,
      description: data.description,
      author: data.author,
      dependencies: data.dependencies,
      operators
    };
  }

  /**
   * Create an executable operator from JSON configuration
   */
  private createOperatorFromConfig(config: any): any {
    if (!config.name || !config.type) {
      throw new ValidationError(
        'Operator configuration must have name and type',
        'operator',
        'valid configuration',
        config
      );
    }

    // Create a basic operator based on configuration
    // This is a simplified implementation - in practice, you might want
    // to support more sophisticated operator creation from JSON
    return {
      name: config.name,
      description: config.description || '',
      inputSchema: config.inputSchema || { type: 'object' },
      outputSchema: config.outputSchema || { type: 'object' },
      category: config.category,
      execute: this.createExecuteFunction(config)
    };
  }

  /**
   * Create execute function from configuration
   */
  private createExecuteFunction(config: any): Function {
    // This is a basic implementation - you might want to support
    // more sophisticated execution logic based on configuration
    return (input: any, params?: any) => {
      // Simple passthrough for demonstration
      // In practice, you'd implement the actual logic based on config
      return input;
    };
  }
}

/**
 * Function-based plugin loader for programmatically created plugins
 */
export class FunctionPluginLoader implements PluginLoader {
  async load(source: string): Promise<Plugin> {
    try {
      // Source should be a function that returns a plugin
      const pluginFactory = new Function('return ' + source)();
      
      if (typeof pluginFactory !== 'function') {
        throw new ValidationError(
          'Source must be a function that returns a plugin',
          'source',
          'function',
          pluginFactory
        );
      }
      
      const plugin = await pluginFactory();
      
      if (!this.validate(plugin)) {
        throw new ValidationError(
          'Function did not return a valid plugin',
          'plugin',
          'Plugin object',
          plugin
        );
      }
      
      return plugin;
    } catch (error) {
      if (error instanceof ValidationError) {
        throw error;
      }
      throw new SystemError(`Failed to load function plugin: ${error.message}`, error);
    }
  }

  validate(plugin: Plugin): boolean {
    return !!(plugin && typeof plugin === 'object' && 
           typeof plugin.name === 'string' && 
           Array.isArray(plugin.operators));
  }
}

/**
 * URL-based plugin loader for remote plugins
 */
export class UrlPluginLoader implements PluginLoader {
  async load(source: string): Promise<Plugin> {
    try {
      if (!source.startsWith('http://') && !source.startsWith('https://')) {
        throw new ValidationError(
          'Source must be a valid HTTP/HTTPS URL',
          'source',
          'URL',
          source
        );
      }
      
      const response = await fetch(source);
      if (!response.ok) {
        throw new SystemError(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      const contentType = response.headers.get('content-type') || '';
      
      let plugin: Plugin;
      
      if (contentType.includes('application/json')) {
        // JSON plugin
        const data = await response.json();
        const jsonLoader = new JsonPluginLoader();
        plugin = await jsonLoader.load(source);
      } else if (contentType.includes('application/javascript') || contentType.includes('text/javascript')) {
        // JavaScript module
        const code = await response.text();
        // Create a data URL for dynamic import
        const dataUrl = `data:text/javascript;base64,${btoa(code)}`;
        const moduleLoader = new ModulePluginLoader();
        plugin = await moduleLoader.load(dataUrl);
      } else {
        throw new SystemError(`Unsupported content type: ${contentType}`);
      }
      
      return plugin;
    } catch (error) {
      if (error instanceof SystemError || error instanceof ValidationError) {
        throw error;
      }
      throw new SystemError(`Failed to load URL plugin from '${source}': ${error.message}`, error);
    }
  }

  validate(plugin: Plugin): boolean {
    return plugin && typeof plugin === 'object' && 
           typeof plugin.name === 'string' && 
           Array.isArray(plugin.operators);
  }
}

/**
 * Registry of available plugin loaders
 */
export class PluginLoaderRegistry {
  private loaders: Map<string, PluginLoader>;

  constructor() {
    this.loaders = new Map();
    
    // Register default loaders
    this.register('module', new ModulePluginLoader());
    this.register('json', new JsonPluginLoader());
    this.register('function', new FunctionPluginLoader());
    this.register('url', new UrlPluginLoader());
  }

  register(type: string, loader: PluginLoader): void {
    this.loaders.set(type, loader);
  }

  get(type: string): PluginLoader | undefined {
    return this.loaders.get(type);
  }

  list(): string[] {
    return Array.from(this.loaders.keys());
  }

  /**
   * Auto-detect loader type based on source
   */
  detectType(source: string): string {
    if (source.startsWith('http://') || source.startsWith('https://')) {
      return 'url';
    }
    
    if (source.endsWith('.json')) {
      return 'json';
    }
    
    if (source.includes('function') || source.includes('=>')) {
      return 'function';
    }
    
    // Default to module loader
    return 'module';
  }
}