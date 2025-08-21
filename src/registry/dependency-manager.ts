/**
 * Dependency Manager for plugin dependency resolution and management
 */

import { Plugin } from './plugin-manager.js';
import { PluginSystem } from './plugin-system.js';
import { SystemError, ValidationError } from '../types/errors.js';

/**
 * Dependency relationship types
 */
export enum DependencyType {
  REQUIRED = 'required',
  OPTIONAL = 'optional',
  PEER = 'peer'
}

/**
 * Dependency specification
 */
export interface DependencySpec {
  name: string;
  version?: string;
  type: DependencyType;
  source?: string;
  loaderType?: string;
}

/**
 * Dependency resolution result
 */
export interface DependencyResolution {
  satisfied: boolean;
  missing: DependencySpec[];
  conflicts: Array<{
    dependency: string;
    required: string;
    installed: string;
  }>;
  installOrder: string[];
}

/**
 * Dependency graph node
 */
interface DependencyNode {
  name: string;
  plugin?: Plugin;
  dependencies: Set<string>;
  dependents: Set<string>;
  visited: boolean;
  inStack: boolean;
}

/**
 * Dependency Manager for handling plugin dependencies
 */
export class DependencyManager {
  private pluginSystem: PluginSystem;
  private dependencyGraph: Map<string, DependencyNode>;
  private dependencySpecs: Map<string, DependencySpec[]>;

  constructor(pluginSystem: PluginSystem) {
    this.pluginSystem = pluginSystem;
    this.dependencyGraph = new Map();
    this.dependencySpecs = new Map();
  }

  /**
   * Register plugin dependencies
   */
  registerDependencies(pluginName: string, dependencies: DependencySpec[]): void {
    this.dependencySpecs.set(pluginName, dependencies);
    
    // Update dependency graph
    this.updateDependencyGraph(pluginName, dependencies);
  }

  /**
   * Resolve dependencies for a plugin
   */
  async resolveDependencies(pluginName: string): Promise<DependencyResolution> {
    const dependencies = this.dependencySpecs.get(pluginName) || [];
    const missing: DependencySpec[] = [];
    const conflicts: Array<{ dependency: string; required: string; installed: string }> = [];

    // Check each dependency
    for (const dep of dependencies) {
      const installedPlugin = this.pluginSystem.getPlugin(dep.name);
      
      if (!installedPlugin) {
        if (dep.type === DependencyType.REQUIRED) {
          missing.push(dep);
        }
      } else {
        // Check version compatibility if specified
        if (dep.version && !this.isVersionCompatible(installedPlugin.plugin.version, dep.version)) {
          conflicts.push({
            dependency: dep.name,
            required: dep.version,
            installed: installedPlugin.plugin.version
          });
        }
      }
    }

    // Calculate installation order
    const installOrder = this.calculateInstallOrder(pluginName);

    return {
      satisfied: missing.length === 0 && conflicts.length === 0,
      missing,
      conflicts,
      installOrder
    };
  }

  /**
   * Install missing dependencies
   */
  async installMissingDependencies(pluginName: string): Promise<void> {
    const resolution = await this.resolveDependencies(pluginName);
    
    if (resolution.conflicts.length > 0) {
      throw new SystemError(
        `Dependency conflicts found for plugin '${pluginName}': ${
          resolution.conflicts.map(c => `${c.dependency} requires ${c.required} but ${c.installed} is installed`).join(', ')
        }`
      );
    }

    // Install missing dependencies in order
    for (const dep of resolution.missing) {
      if (dep.source) {
        await this.pluginSystem.installPlugin(dep.source, {
          type: dep.loaderType || 'module',
          autoActivate: true
        });
      } else {
        throw new SystemError(`No source specified for missing dependency: ${dep.name}`);
      }
    }
  }

  /**
   * Check for circular dependencies
   */
  checkCircularDependencies(): string[] {
    const cycles: string[] = [];
    
    // Reset visit state
    for (const node of this.dependencyGraph.values()) {
      node.visited = false;
      node.inStack = false;
    }

    // DFS to detect cycles
    for (const [name, node] of this.dependencyGraph) {
      if (!node.visited) {
        const cycle = this.detectCycleDFS(name, []);
        if (cycle.length > 0) {
          cycles.push(cycle.join(' -> '));
        }
      }
    }

    return cycles;
  }

  /**
   * Get dependency tree for a plugin
   */
  getDependencyTree(pluginName: string): any {
    const node = this.dependencyGraph.get(pluginName);
    if (!node) {
      return null;
    }

    const buildTree = (nodeName: string, visited: Set<string> = new Set()): any => {
      if (visited.has(nodeName)) {
        return { name: nodeName, circular: true };
      }

      visited.add(nodeName);
      const currentNode = this.dependencyGraph.get(nodeName);
      
      if (!currentNode) {
        return { name: nodeName, dependencies: [] };
      }

      const dependencies = Array.from(currentNode.dependencies).map(depName => 
        buildTree(depName, new Set(visited))
      );

      return {
        name: nodeName,
        plugin: currentNode.plugin ? {
          version: currentNode.plugin.version,
          description: currentNode.plugin.description
        } : null,
        dependencies
      };
    };

    return buildTree(pluginName);
  }

  /**
   * Get plugins that depend on a given plugin
   */
  getDependents(pluginName: string): string[] {
    const node = this.dependencyGraph.get(pluginName);
    return node ? Array.from(node.dependents) : [];
  }

  /**
   * Check if a plugin can be safely uninstalled
   */
  canUninstall(pluginName: string): { canUninstall: boolean; blockedBy: string[] } {
    const dependents = this.getDependents(pluginName);
    const blockedBy: string[] = [];

    for (const dependent of dependents) {
      const deps = this.dependencySpecs.get(dependent) || [];
      const requiredDep = deps.find(d => d.name === pluginName && d.type === DependencyType.REQUIRED);
      
      if (requiredDep) {
        blockedBy.push(dependent);
      }
    }

    return {
      canUninstall: blockedBy.length === 0,
      blockedBy
    };
  }

  /**
   * Get uninstall order for a plugin and its dependents
   */
  getUninstallOrder(pluginName: string): string[] {
    const order: string[] = [];
    const visited = new Set<string>();

    const visit = (name: string) => {
      if (visited.has(name)) return;
      visited.add(name);

      const dependents = this.getDependents(name);
      for (const dependent of dependents) {
        visit(dependent);
      }

      order.push(name);
    };

    visit(pluginName);
    return order;
  }

  /**
   * Update dependency graph when plugin dependencies change
   */
  private updateDependencyGraph(pluginName: string, dependencies: DependencySpec[]): void {
    // Ensure plugin node exists
    if (!this.dependencyGraph.has(pluginName)) {
      this.dependencyGraph.set(pluginName, {
        name: pluginName,
        dependencies: new Set(),
        dependents: new Set(),
        visited: false,
        inStack: false
      });
    }

    const pluginNode = this.dependencyGraph.get(pluginName)!;
    
    // Clear existing dependencies
    for (const depName of pluginNode.dependencies) {
      const depNode = this.dependencyGraph.get(depName);
      if (depNode) {
        depNode.dependents.delete(pluginName);
      }
    }
    pluginNode.dependencies.clear();

    // Add new dependencies
    for (const dep of dependencies) {
      pluginNode.dependencies.add(dep.name);

      // Ensure dependency node exists
      if (!this.dependencyGraph.has(dep.name)) {
        this.dependencyGraph.set(dep.name, {
          name: dep.name,
          dependencies: new Set(),
          dependents: new Set(),
          visited: false,
          inStack: false
        });
      }

      const depNode = this.dependencyGraph.get(dep.name)!;
      depNode.dependents.add(pluginName);
    }
  }

  /**
   * Calculate installation order using topological sort
   */
  private calculateInstallOrder(pluginName: string): string[] {
    const order: string[] = [];
    const visited = new Set<string>();
    const temp = new Set<string>();

    const visit = (name: string) => {
      if (temp.has(name)) {
        throw new SystemError(`Circular dependency detected involving: ${name}`);
      }
      
      if (visited.has(name)) return;

      temp.add(name);
      
      const node = this.dependencyGraph.get(name);
      if (node) {
        for (const depName of node.dependencies) {
          visit(depName);
        }
      }

      temp.delete(name);
      visited.add(name);
      order.push(name);
    };

    visit(pluginName);
    return order.reverse(); // Reverse to get correct installation order
  }

  /**
   * Detect circular dependencies using DFS
   */
  private detectCycleDFS(nodeName: string, path: string[]): string[] {
    const node = this.dependencyGraph.get(nodeName);
    if (!node) return [];

    if (node.inStack) {
      // Found a cycle
      const cycleStart = path.indexOf(nodeName);
      return path.slice(cycleStart).concat([nodeName]);
    }

    if (node.visited) return [];

    node.visited = true;
    node.inStack = true;
    path.push(nodeName);

    for (const depName of node.dependencies) {
      const cycle = this.detectCycleDFS(depName, [...path]);
      if (cycle.length > 0) {
        return cycle;
      }
    }

    node.inStack = false;
    path.pop();
    return [];
  }

  /**
   * Check if installed version is compatible with required version
   */
  private isVersionCompatible(installedVersion: string, requiredVersion: string): boolean {
    // Simple semantic version compatibility check
    // This is a basic implementation - in practice, you might want to use a library like semver
    
    if (requiredVersion.startsWith('^')) {
      // Caret range - compatible within same major version
      const required = requiredVersion.slice(1);
      const [reqMajor] = required.split('.').map(Number);
      const [instMajor] = installedVersion.split('.').map(Number);
      return instMajor === reqMajor && this.compareVersions(installedVersion, required) >= 0;
    }
    
    if (requiredVersion.startsWith('~')) {
      // Tilde range - compatible within same minor version
      const required = requiredVersion.slice(1);
      const [reqMajor, reqMinor] = required.split('.').map(Number);
      const [instMajor, instMinor] = installedVersion.split('.').map(Number);
      return instMajor === reqMajor && instMinor === reqMinor && 
             this.compareVersions(installedVersion, required) >= 0;
    }
    
    if (requiredVersion.startsWith('>=')) {
      // Greater than or equal
      const required = requiredVersion.slice(2);
      return this.compareVersions(installedVersion, required) >= 0;
    }
    
    if (requiredVersion.startsWith('>')) {
      // Greater than
      const required = requiredVersion.slice(1);
      return this.compareVersions(installedVersion, required) > 0;
    }
    
    // Exact match
    return installedVersion === requiredVersion;
  }

  /**
   * Compare two version strings
   */
  private compareVersions(version1: string, version2: string): number {
    const v1Parts = version1.split('.').map(Number);
    const v2Parts = version2.split('.').map(Number);
    
    const maxLength = Math.max(v1Parts.length, v2Parts.length);
    
    for (let i = 0; i < maxLength; i++) {
      const v1Part = v1Parts[i] || 0;
      const v2Part = v2Parts[i] || 0;
      
      if (v1Part < v2Part) return -1;
      if (v1Part > v2Part) return 1;
    }
    
    return 0;
  }

  /**
   * Get dependency statistics
   */
  getStatistics(): {
    totalPlugins: number;
    totalDependencies: number;
    circularDependencies: number;
    averageDependenciesPerPlugin: number;
    mostDependedOn: Array<{ plugin: string; dependents: number }>;
  } {
    const totalPlugins = this.dependencyGraph.size;
    let totalDependencies = 0;
    const circularDependencies = this.checkCircularDependencies().length;

    const dependentCounts: Array<{ plugin: string; dependents: number }> = [];

    for (const [name, node] of this.dependencyGraph) {
      totalDependencies += node.dependencies.size;
      dependentCounts.push({
        plugin: name,
        dependents: node.dependents.size
      });
    }

    const mostDependedOn = dependentCounts
      .sort((a, b) => b.dependents - a.dependents)
      .slice(0, 5);

    return {
      totalPlugins,
      totalDependencies,
      circularDependencies,
      averageDependenciesPerPlugin: totalPlugins > 0 ? totalDependencies / totalPlugins : 0,
      mostDependedOn
    };
  }
}