/**
 * Registry module exports
 */

export { OperatorRegistry, operatorRegistry } from './operator-registry.js';
export type { OperatorMetadata, RegisteredOperator } from './operator-registry.js';

export { PluginManager, PluginState } from './plugin-manager.js';
export type { Plugin, PluginInstance, PluginLoader } from './plugin-manager.js';

export { 
  ModulePluginLoader, 
  JsonPluginLoader, 
  FunctionPluginLoader, 
  UrlPluginLoader,
  PluginLoaderRegistry 
} from './plugin-loaders.js';

export { PluginSystem, PluginSystemEvent, pluginSystem } from './plugin-system.js';
export type { PluginInstallOptions, PluginEventListener } from './plugin-system.js';

export { HotLoader, HotLoadEvent, VersionComparison } from './hot-loader.js';
export type { PluginVersion, HotLoadConfig, HotLoadEventListener } from './hot-loader.js';

export { DependencyManager, DependencyType } from './dependency-manager.js';
export type { DependencySpec, DependencyResolution } from './dependency-manager.js';