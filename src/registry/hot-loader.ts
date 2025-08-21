/**
 * Hot Loading System for runtime operator updates
 */

import { PluginSystem, PluginSystemEvent } from './plugin-system.js';
import { Plugin, PluginState } from './plugin-manager.js';
import { SystemError, ValidationError } from '../types/errors.js';

/**
 * Plugin version information
 */
export interface PluginVersion {
  version: string;
  timestamp: Date;
  checksum?: string;
  dependencies?: string[];
}

/**
 * Hot loading configuration
 */
export interface HotLoadConfig {
  watchInterval?: number; // milliseconds
  autoReload?: boolean;
  backupVersions?: number;
  rollbackOnError?: boolean;
}

/**
 * Version comparison result
 */
export enum VersionComparison {
  OLDER = -1,
  SAME = 0,
  NEWER = 1
}

/**
 * Hot loading events
 */
export enum HotLoadEvent {
  VERSION_CHECK = 'hotload:version-check',
  UPDATE_AVAILABLE = 'hotload:update-available',
  UPDATE_STARTED = 'hotload:update-started',
  UPDATE_COMPLETED = 'hotload:update-completed',
  UPDATE_FAILED = 'hotload:update-failed',
  ROLLBACK_STARTED = 'hotload:rollback-started',
  ROLLBACK_COMPLETED = 'hotload:rollback-completed'
}

/**
 * Hot loading event listener
 */
export interface HotLoadEventListener {
  (event: HotLoadEvent, data: any): void;
}

/**
 * Plugin version history entry
 */
interface VersionHistoryEntry {
  version: PluginVersion;
  plugin: Plugin;
  installedAt: Date;
  active: boolean;
}

/**
 * Hot Loader for runtime plugin updates
 */
export class HotLoader {
  private pluginSystem: PluginSystem;
  private config: HotLoadConfig;
  private versionHistory: Map<string, VersionHistoryEntry[]>;
  private watchTimers: Map<string, NodeJS.Timeout>;
  private eventListeners: Map<HotLoadEvent, HotLoadEventListener[]>;

  constructor(pluginSystem: PluginSystem, config: HotLoadConfig = {}) {
    this.pluginSystem = pluginSystem;
    this.config = {
      watchInterval: 5000, // 5 seconds
      autoReload: true,
      backupVersions: 3,
      rollbackOnError: true,
      ...config
    };
    this.versionHistory = new Map();
    this.watchTimers = new Map();
    this.eventListeners = new Map();
  }

  /**
   * Register a plugin for hot loading
   */
  registerForHotLoading(
    pluginName: string, 
    source: string, 
    type: string = 'module'
  ): void {
    // Initialize version history for the plugin
    if (!this.versionHistory.has(pluginName)) {
      this.versionHistory.set(pluginName, []);
    }

    // Start watching for updates if auto-reload is enabled
    if (this.config.autoReload) {
      this.startWatching(pluginName, source, type);
    }
  }

  /**
   * Update a plugin to a new version
   */
  async updatePlugin(
    pluginName: string,
    source: string,
    type: string = 'module',
    newVersion?: PluginVersion
  ): Promise<void> {
    try {
      this.emit(HotLoadEvent.UPDATE_STARTED, { pluginName, source });

      // Get current plugin instance
      const currentInstance = this.pluginSystem.getPlugin(pluginName);
      if (!currentInstance) {
        throw new ValidationError(
          `Plugin '${pluginName}' not found`,
          'pluginName',
          'registered plugin name',
          pluginName
        );
      }

      // Load the new plugin version
      const loader = this.pluginSystem['loaderRegistry'].get(type);
      if (!loader) {
        throw new SystemError(`No loader available for type: ${type}`);
      }

      const newPlugin = await loader.load(source);
      
      // Validate version if provided
      if (newVersion) {
        const comparison = this.compareVersions(
          { version: currentInstance.plugin.version, timestamp: new Date() },
          newVersion
        );
        
        if (comparison >= 0) {
          throw new ValidationError(
            `New version ${newVersion.version} is not newer than current version ${currentInstance.plugin.version}`,
            'version',
            'newer version',
            newVersion.version
          );
        }
      }

      // Create backup of current version
      await this.backupCurrentVersion(pluginName, currentInstance.plugin);

      // Deactivate current plugin
      if (currentInstance.state === PluginState.ACTIVE) {
        await this.pluginSystem.deactivatePlugin(pluginName);
      }

      // Uninstall current plugin
      await this.pluginSystem.uninstallPlugin(pluginName);

      try {
        // Install new version
        await this.pluginSystem.installPluginFromDefinition(newPlugin);

        // Record successful update
        this.recordVersionUpdate(pluginName, newPlugin, newVersion);

        this.emit(HotLoadEvent.UPDATE_COMPLETED, { 
          pluginName, 
          oldVersion: currentInstance.plugin.version,
          newVersion: newPlugin.version 
        });

      } catch (error) {
        // Rollback on error if configured
        if (this.config.rollbackOnError) {
          await this.rollbackPlugin(pluginName);
        }
        
        this.emit(HotLoadEvent.UPDATE_FAILED, { pluginName, error });
        throw error;
      }

    } catch (error) {
      this.emit(HotLoadEvent.UPDATE_FAILED, { pluginName, error });
      throw new SystemError(`Failed to update plugin '${pluginName}': ${error.message}`, error);
    }
  }

  /**
   * Rollback a plugin to the previous version
   */
  async rollbackPlugin(pluginName: string): Promise<void> {
    try {
      this.emit(HotLoadEvent.ROLLBACK_STARTED, { pluginName });

      const history = this.versionHistory.get(pluginName);
      if (!history || history.length < 2) {
        throw new SystemError(`No previous version available for rollback of plugin '${pluginName}'`);
      }

      // Get the previous version (second to last)
      const previousVersion = history[history.length - 2];
      
      // Deactivate current plugin
      const currentInstance = this.pluginSystem.getPlugin(pluginName);
      if (currentInstance && currentInstance.state === PluginState.ACTIVE) {
        await this.pluginSystem.deactivatePlugin(pluginName);
      }

      // Uninstall current plugin
      if (currentInstance) {
        await this.pluginSystem.uninstallPlugin(pluginName);
      }

      // Install previous version
      await this.pluginSystem.installPluginFromDefinition(previousVersion.plugin);

      // Mark previous version as active
      previousVersion.active = true;
      
      // Remove the failed version from history
      history.pop();

      this.emit(HotLoadEvent.ROLLBACK_COMPLETED, { 
        pluginName, 
        rolledBackTo: previousVersion.version.version 
      });

    } catch (error) {
      throw new SystemError(`Failed to rollback plugin '${pluginName}': ${error.message}`, error);
    }
  }

  /**
   * Get version history for a plugin
   */
  getVersionHistory(pluginName: string): VersionHistoryEntry[] {
    return this.versionHistory.get(pluginName) || [];
  }

  /**
   * Check for available updates
   */
  async checkForUpdates(
    pluginName: string,
    source: string,
    type: string = 'module'
  ): Promise<{ hasUpdate: boolean; currentVersion: string; availableVersion?: string }> {
    try {
      this.emit(HotLoadEvent.VERSION_CHECK, { pluginName, source });

      const currentInstance = this.pluginSystem.getPlugin(pluginName);
      if (!currentInstance) {
        return { hasUpdate: false, currentVersion: 'unknown' };
      }

      // Load the plugin from source to check version
      const loader = this.pluginSystem['loaderRegistry'].get(type);
      if (!loader) {
        throw new SystemError(`No loader available for type: ${type}`);
      }

      const remotePlugin = await loader.load(source);
      
      const comparison = this.compareVersions(
        { version: currentInstance.plugin.version, timestamp: new Date() },
        { version: remotePlugin.version, timestamp: new Date() }
      );

      const hasUpdate = comparison < 0;
      
      if (hasUpdate) {
        this.emit(HotLoadEvent.UPDATE_AVAILABLE, { 
          pluginName, 
          currentVersion: currentInstance.plugin.version,
          availableVersion: remotePlugin.version 
        });
      }

      return {
        hasUpdate,
        currentVersion: currentInstance.plugin.version,
        availableVersion: hasUpdate ? remotePlugin.version : undefined
      };

    } catch (error) {
      throw new SystemError(`Failed to check for updates for plugin '${pluginName}': ${error.message}`, error);
    }
  }

  /**
   * Start watching for plugin updates
   */
  startWatching(pluginName: string, source: string, type: string = 'module'): void {
    // Clear existing timer if any
    this.stopWatching(pluginName);

    const timer = setInterval(async () => {
      try {
        const updateInfo = await this.checkForUpdates(pluginName, source, type);
        
        if (updateInfo.hasUpdate && this.config.autoReload) {
          await this.updatePlugin(pluginName, source, type);
        }
      } catch (error) {
        console.error(`Error checking for updates for plugin '${pluginName}':`, error);
      }
    }, this.config.watchInterval);

    this.watchTimers.set(pluginName, timer);
  }

  /**
   * Stop watching for plugin updates
   */
  stopWatching(pluginName: string): void {
    const timer = this.watchTimers.get(pluginName);
    if (timer) {
      clearInterval(timer);
      this.watchTimers.delete(pluginName);
    }
  }

  /**
   * Stop all watchers
   */
  stopAllWatchers(): void {
    for (const [pluginName] of this.watchTimers) {
      this.stopWatching(pluginName);
    }
  }

  /**
   * Compare two plugin versions
   */
  compareVersions(version1: PluginVersion, version2: PluginVersion): VersionComparison {
    // Simple semantic version comparison
    const v1Parts = version1.version.split('.').map(Number);
    const v2Parts = version2.version.split('.').map(Number);
    
    const maxLength = Math.max(v1Parts.length, v2Parts.length);
    
    for (let i = 0; i < maxLength; i++) {
      const v1Part = v1Parts[i] || 0;
      const v2Part = v2Parts[i] || 0;
      
      if (v1Part < v2Part) return VersionComparison.OLDER;
      if (v1Part > v2Part) return VersionComparison.NEWER;
    }
    
    return VersionComparison.SAME;
  }

  /**
   * Add event listener
   */
  addEventListener(event: HotLoadEvent, listener: HotLoadEventListener): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, []);
    }
    this.eventListeners.get(event)!.push(listener);
  }

  /**
   * Remove event listener
   */
  removeEventListener(event: HotLoadEvent, listener: HotLoadEventListener): void {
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
  private emit(event: HotLoadEvent, data: any): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach(listener => {
        try {
          listener(event, data);
        } catch (error) {
          console.error(`Error in hot load event listener:`, error);
        }
      });
    }
  }

  /**
   * Backup current version before update
   */
  private async backupCurrentVersion(pluginName: string, plugin: Plugin): Promise<void> {
    const history = this.versionHistory.get(pluginName) || [];
    
    // Mark current version as inactive
    history.forEach(entry => entry.active = false);
    
    // Add current version to history
    const versionEntry: VersionHistoryEntry = {
      version: {
        version: plugin.version,
        timestamp: new Date()
      },
      plugin: { ...plugin }, // Deep copy
      installedAt: new Date(),
      active: false
    };
    
    history.push(versionEntry);
    
    // Limit history size
    if (history.length > this.config.backupVersions!) {
      history.shift(); // Remove oldest version
    }
    
    this.versionHistory.set(pluginName, history);
  }

  /**
   * Record successful version update
   */
  private recordVersionUpdate(
    pluginName: string, 
    plugin: Plugin, 
    version?: PluginVersion
  ): void {
    const history = this.versionHistory.get(pluginName) || [];
    
    const versionEntry: VersionHistoryEntry = {
      version: version || {
        version: plugin.version,
        timestamp: new Date()
      },
      plugin: { ...plugin },
      installedAt: new Date(),
      active: true
    };
    
    history.push(versionEntry);
    
    // Limit history size
    if (history.length > this.config.backupVersions!) {
      history.shift();
    }
    
    this.versionHistory.set(pluginName, history);
  }

  /**
   * Get hot loading statistics
   */
  getStatistics(): {
    watchedPlugins: number;
    totalUpdates: number;
    totalRollbacks: number;
    averageVersionsPerPlugin: number;
  } {
    const watchedPlugins = this.watchTimers.size;
    let totalUpdates = 0;
    let totalRollbacks = 0;
    let totalVersions = 0;

    for (const [, history] of this.versionHistory) {
      totalVersions += history.length;
      // Count updates (versions beyond the first)
      if (history.length > 1) {
        totalUpdates += history.length - 1;
      }
      // Count rollbacks (approximate based on version patterns)
      for (let i = 1; i < history.length; i++) {
        const current = history[i];
        const previous = history[i - 1];
        if (this.compareVersions(current.version, previous.version) === VersionComparison.OLDER) {
          totalRollbacks++;
        }
      }
    }

    return {
      watchedPlugins,
      totalUpdates,
      totalRollbacks,
      averageVersionsPerPlugin: this.versionHistory.size > 0 ? totalVersions / this.versionHistory.size : 0
    };
  }
}