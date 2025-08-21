/**
 * Hot Loading System Demo
 * 
 * This example demonstrates how to use the hot loading system for
 * runtime plugin updates and dependency management.
 */

import { 
  PluginSystem, 
  HotLoader, 
  DependencyManager,
  HotLoadEvent,
  DependencyType 
} from '../src/registry/index.js';

// Create plugin system and hot loader
const pluginSystem = new PluginSystem();
const hotLoader = new HotLoader(pluginSystem, {
  watchInterval: 5000, // Check for updates every 5 seconds
  autoReload: true,
  backupVersions: 3,
  rollbackOnError: true
});

const dependencyManager = new DependencyManager(pluginSystem);

// Set up event listeners
hotLoader.addEventListener(HotLoadEvent.UPDATE_AVAILABLE, (event, data) => {
  console.log(`🔄 Update available for ${data.pluginName}: ${data.currentVersion} -> ${data.availableVersion}`);
});

hotLoader.addEventListener(HotLoadEvent.UPDATE_STARTED, (event, data) => {
  console.log(`⏳ Starting update for ${data.pluginName}...`);
});

hotLoader.addEventListener(HotLoadEvent.UPDATE_COMPLETED, (event, data) => {
  console.log(`✅ Successfully updated ${data.pluginName} from ${data.oldVersion} to ${data.newVersion}`);
});

hotLoader.addEventListener(HotLoadEvent.UPDATE_FAILED, (event, data) => {
  console.log(`❌ Failed to update ${data.pluginName}: ${data.error.message}`);
});

hotLoader.addEventListener(HotLoadEvent.ROLLBACK_COMPLETED, (event, data) => {
  console.log(`🔙 Rolled back ${data.pluginName} to version ${data.rolledBackTo}`);
});

// Demo function to create sample plugins
function createSamplePlugin(name, version, dependencies = []) {
  return {
    name,
    version,
    description: `Sample plugin ${name} version ${version}`,
    dependencies,
    operators: [{
      name: `${name}-operator`,
      description: `Operator for ${name}`,
      inputSchema: { 
        type: 'object',
        properties: {
          data: { type: 'array' }
        }
      },
      outputSchema: { 
        type: 'object',
        properties: {
          result: { type: 'array' }
        }
      },
      execute: (input, params) => {
        console.log(`Executing ${name} v${version} with input:`, input);
        return {
          result: input.data || [],
          processedBy: `${name}-v${version}`,
          timestamp: new Date().toISOString()
        };
      }
    }]
  };
}

async function runHotLoadingDemo() {
  console.log('🚀 Starting Hot Loading Demo\n');

  try {
    // 1. Install initial plugins with dependencies
    console.log('📦 Installing initial plugins...');
    
    const basePlugin = createSamplePlugin('base-plugin', '1.0.0');
    const dataPlugin = createSamplePlugin('data-plugin', '1.0.0', ['base-plugin']);
    const analyticsPlugin = createSamplePlugin('analytics-plugin', '1.0.0', ['data-plugin', 'base-plugin']);

    await pluginSystem.installPluginFromDefinition(basePlugin);
    await pluginSystem.installPluginFromDefinition(dataPlugin);
    await pluginSystem.installPluginFromDefinition(analyticsPlugin);

    // Register dependencies
    dependencyManager.registerDependencies('data-plugin', [
      { name: 'base-plugin', version: '^1.0.0', type: DependencyType.REQUIRED }
    ]);

    dependencyManager.registerDependencies('analytics-plugin', [
      { name: 'data-plugin', version: '^1.0.0', type: DependencyType.REQUIRED },
      { name: 'base-plugin', version: '^1.0.0', type: DependencyType.REQUIRED }
    ]);

    console.log('✅ Initial plugins installed\n');

    // 2. Show dependency tree
    console.log('🌳 Dependency Tree:');
    const tree = dependencyManager.getDependencyTree('analytics-plugin');
    console.log(JSON.stringify(tree, null, 2));
    console.log();

    // 3. Check for circular dependencies
    console.log('🔍 Checking for circular dependencies...');
    const cycles = dependencyManager.checkCircularDependencies();
    if (cycles.length > 0) {
      console.log('⚠️  Circular dependencies found:', cycles);
    } else {
      console.log('✅ No circular dependencies detected');
    }
    console.log();

    // 4. Test plugin execution
    console.log('🔧 Testing plugin execution...');
    const registry = pluginSystem.getOperatorRegistry();
    const analyticsOperator = registry.get('analytics-plugin-operator');
    
    const testData = { data: [1, 2, 3, 4, 5] };
    const result = analyticsOperator.execute(testData);
    console.log('Result:', result);
    console.log();

    // 5. Simulate plugin update
    console.log('🔄 Simulating plugin update...');
    
    // Create mock loader for updated plugin
    const updatedDataPlugin = createSamplePlugin('data-plugin', '1.1.0', ['base-plugin']);
    updatedDataPlugin.operators[0].execute = (input, params) => {
      console.log(`Executing enhanced data-plugin v1.1.0 with input:`, input);
      return {
        result: input.data ? input.data.map(x => x * 2) : [], // Enhanced functionality
        processedBy: 'data-plugin-v1.1.0',
        enhancement: 'doubled values',
        timestamp: new Date().toISOString()
      };
    };

    const mockLoader = {
      async load() {
        return updatedDataPlugin;
      },
      validate() {
        return true;
      }
    };

    pluginSystem.registerLoader('mock', mockLoader);

    // Perform update
    await hotLoader.updatePlugin('data-plugin', 'mock-source', 'mock', {
      version: '1.1.0',
      timestamp: new Date()
    });

    // Test updated functionality
    console.log('🧪 Testing updated plugin...');
    const updatedOperator = registry.get('data-plugin-operator');
    const updatedResult = updatedOperator.execute(testData);
    console.log('Updated result:', updatedResult);
    console.log();

    // 6. Show version history
    console.log('📚 Version History for data-plugin:');
    const history = hotLoader.getVersionHistory('data-plugin');
    history.forEach((entry, index) => {
      console.log(`  ${index + 1}. v${entry.version.version} - ${entry.active ? 'ACTIVE' : 'INACTIVE'} - ${entry.installedAt.toISOString()}`);
    });
    console.log();

    // 7. Test rollback
    console.log('🔙 Testing rollback...');
    await hotLoader.rollbackPlugin('data-plugin');
    
    const rolledBackOperator = registry.get('data-plugin-operator');
    const rolledBackResult = rolledBackOperator.execute(testData);
    console.log('Rolled back result:', rolledBackResult);
    console.log();

    // 8. Show statistics
    console.log('📊 System Statistics:');
    const pluginStats = pluginSystem.getStatistics();
    const hotLoadStats = hotLoader.getStatistics();
    const depStats = dependencyManager.getStatistics();

    console.log('Plugin System:', {
      totalPlugins: pluginStats.plugins.totalPlugins,
      activePlugins: pluginStats.plugins.activePlugins,
      totalOperators: pluginStats.operators.totalOperators
    });

    console.log('Hot Loading:', {
      watchedPlugins: hotLoadStats.watchedPlugins,
      totalUpdates: hotLoadStats.totalUpdates,
      totalRollbacks: hotLoadStats.totalRollbacks
    });

    console.log('Dependencies:', {
      totalPlugins: depStats.totalPlugins,
      totalDependencies: depStats.totalDependencies,
      averageDependenciesPerPlugin: depStats.averageDependenciesPerPlugin.toFixed(2),
      mostDependedOn: depStats.mostDependedOn.slice(0, 3)
    });

    // 9. Test uninstall safety
    console.log('\n🗑️  Testing uninstall safety...');
    const canUninstallBase = dependencyManager.canUninstall('base-plugin');
    console.log('Can uninstall base-plugin?', canUninstallBase.canUninstall);
    if (!canUninstallBase.canUninstall) {
      console.log('Blocked by:', canUninstallBase.blockedBy);
      
      const uninstallOrder = dependencyManager.getUninstallOrder('base-plugin');
      console.log('Required uninstall order:', uninstallOrder);
    }

    console.log('\n✅ Hot Loading Demo completed successfully!');

  } catch (error) {
    console.error('❌ Demo failed:', error);
  } finally {
    // Cleanup
    hotLoader.stopAllWatchers();
  }
}

// Run the demo
runHotLoadingDemo().catch(console.error);