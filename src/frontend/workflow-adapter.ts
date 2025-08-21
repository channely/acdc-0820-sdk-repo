import { OperatorRegistry } from '../registry/operator-registry';
import { ExecutionEngine } from '../workflow/execution-engine';
import { OperatorMetadataExporter } from './operator-metadata';
import { NodeConfigGenerator } from './node-config';
import { WorkflowEditorConfig, FrontendOperatorMetadata } from './types';
import { Workflow } from '../types/core';

/**
 * Main adapter class for frontend workflow editor integration
 */
export class WorkflowEditorAdapter {
  private metadataExporter: OperatorMetadataExporter;
  private configGenerator: NodeConfigGenerator;

  constructor(
    private registry: OperatorRegistry,
    private executionEngine: ExecutionEngine
  ) {
    this.metadataExporter = new OperatorMetadataExporter(registry);
    this.configGenerator = new NodeConfigGenerator();
  }

  /**
   * Initialize the workflow editor with configuration
   */
  initialize(config?: Partial<WorkflowEditorConfig>): WorkflowEditorConfig {
    const operators = this.metadataExporter.exportAll();
    
    return {
      operators,
      theme: {
        primaryColor: '#2196F3',
        backgroundColor: '#f5f5f5',
        nodeColors: this.generateNodeColors(operators),
        ...config?.theme
      },
      features: {
        enableValidation: true,
        enablePreview: true,
        enableExport: true,
        ...config?.features
      }
    };
  }

  /**
   * Get all available operators for the editor palette
   */
  getOperatorPalette(): Record<string, FrontendOperatorMetadata[]> {
    return this.metadataExporter.exportByCategory();
  }

  /**
   * Get specific operator metadata
   */
  getOperatorMetadata(operatorName: string): FrontendOperatorMetadata {
    return this.metadataExporter.exportOperator(operatorName);
  }

  /**
   * Get node configuration schema for an operator
   */
  getNodeConfigSchema(operatorName: string) {
    const operator = this.registry.get(operatorName);
    const jsonSchema = this.metadataExporter.exportOperator(operatorName).configSchema;
    
    return {
      jsonSchema,
      uiSchema: this.configGenerator.generateConfigSchema(jsonSchema),
      operatorSchema: this.configGenerator.generateOperatorConfig(operatorName)
    };
  }

  /**
   * Validate node configuration
   */
  validateNodeConfig(operatorName: string, config: Record<string, any>) {
    const { operatorSchema } = this.getNodeConfigSchema(operatorName);
    return this.configGenerator.validateConfig(config, operatorSchema);
  }

  /**
   * Validate entire workflow structure
   */
  validateWorkflow(workflow: Workflow): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Validate nodes
    workflow.nodes.forEach(node => {
      try {
        // Check if operator exists
        if (!this.registry.has(node.operator)) {
          errors.push(`Unknown operator: ${node.operator} in node ${node.id}`);
          return;
        }

        // Validate node configuration
        const configValidation = this.validateNodeConfig(node.operator, node.params);
        if (!configValidation.valid) {
          errors.push(`Node ${node.id}: ${configValidation.errors.join(', ')}`);
        }
      } catch (error) {
        errors.push(`Node ${node.id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    });

    // Validate edges
    workflow.edges.forEach(edge => {
      const fromNode = workflow.nodes.find(n => n.id === edge.from);
      const toNode = workflow.nodes.find(n => n.id === edge.to);

      if (!fromNode) {
        errors.push(`Edge references unknown source node: ${edge.from}`);
      }
      if (!toNode) {
        errors.push(`Edge references unknown target node: ${edge.to}`);
      }

      // Validate port compatibility
      if (fromNode && toNode) {
        const fromMeta = this.getOperatorMetadata(fromNode.operator);
        const toMeta = this.getOperatorMetadata(toNode.operator);

        const fromPort = fromMeta.outputPorts.find(p => p.name === edge.fromPort);
        const toPort = toMeta.inputPorts.find(p => p.name === edge.toPort);

        if (!fromPort) {
          errors.push(`Unknown output port ${edge.fromPort} on node ${edge.from}`);
        }
        if (!toPort) {
          errors.push(`Unknown input port ${edge.toPort} on node ${edge.to}`);
        }

        // Type compatibility check
        if (fromPort && toPort && fromPort.type !== 'any' && toPort.type !== 'any' && fromPort.type !== toPort.type) {
          errors.push(`Type mismatch: ${fromPort.type} -> ${toPort.type} between ${edge.from} and ${edge.to}`);
        }
      }
    });

    // Check for cycles
    if (this.hasCycles(workflow)) {
      errors.push('Workflow contains cycles');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Execute workflow with preview mode
   */
  async previewWorkflow(workflow: Workflow, inputs: Record<string, any>, nodeId?: string) {
    // Validate workflow first
    const validation = this.validateWorkflow(workflow);
    if (!validation.valid) {
      throw new Error(`Workflow validation failed: ${validation.errors.join(', ')}`);
    }

    // If nodeId is specified, execute only up to that node
    if (nodeId) {
      const partialWorkflow = this.createPartialWorkflow(workflow, nodeId);
      return await this.executionEngine.execute(partialWorkflow, inputs);
    }

    return await this.executionEngine.execute(workflow, inputs);
  }

  /**
   * Export workflow to different formats
   */
  exportWorkflow(workflow: Workflow, format: 'json' | 'yaml' | 'javascript'): string {
    switch (format) {
      case 'json':
        return JSON.stringify(workflow, null, 2);
      
      case 'yaml':
        return this.convertToYaml(workflow);
      
      case 'javascript':
        return this.generateJavaScriptCode(workflow);
      
      default:
        throw new Error(`Unsupported export format: ${format}`);
    }
  }

  /**
   * Import workflow from different formats
   */
  importWorkflow(content: string, format: 'json' | 'yaml'): Workflow {
    switch (format) {
      case 'json':
        return JSON.parse(content);
      
      case 'yaml':
        return this.parseYaml(content);
      
      default:
        throw new Error(`Unsupported import format: ${format}`);
    }
  }

  private generateNodeColors(operators: FrontendOperatorMetadata[]): Record<string, string> {
    const colors: Record<string, string> = {};
    operators.forEach(op => {
      colors[op.name] = op.color || '#757575';
    });
    return colors;
  }

  private hasCycles(workflow: Workflow): boolean {
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    const hasCycleDFS = (nodeId: string): boolean => {
      visited.add(nodeId);
      recursionStack.add(nodeId);

      const outgoingEdges = workflow.edges.filter(edge => edge.from === nodeId);
      for (const edge of outgoingEdges) {
        if (!visited.has(edge.to)) {
          if (hasCycleDFS(edge.to)) {
            return true;
          }
        } else if (recursionStack.has(edge.to)) {
          return true;
        }
      }

      recursionStack.delete(nodeId);
      return false;
    };

    for (const node of workflow.nodes) {
      if (!visited.has(node.id)) {
        if (hasCycleDFS(node.id)) {
          return true;
        }
      }
    }

    return false;
  }

  private createPartialWorkflow(workflow: Workflow, targetNodeId: string): Workflow {
    const reachableNodes = new Set<string>();
    const queue = [targetNodeId];

    // Find all nodes that can reach the target node
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      if (reachableNodes.has(currentId)) continue;

      reachableNodes.add(currentId);
      
      // Add predecessor nodes
      const incomingEdges = workflow.edges.filter(edge => edge.to === currentId);
      incomingEdges.forEach(edge => {
        if (!reachableNodes.has(edge.from)) {
          queue.push(edge.from);
        }
      });
    }

    return {
      nodes: workflow.nodes.filter(node => reachableNodes.has(node.id)),
      edges: workflow.edges.filter(edge => 
        reachableNodes.has(edge.from) && reachableNodes.has(edge.to)
      )
    };
  }

  private convertToYaml(workflow: Workflow): string {
    // Simple YAML conversion - in a real implementation, use a proper YAML library
    const yamlLines: string[] = [];
    yamlLines.push('nodes:');
    
    workflow.nodes.forEach(node => {
      yamlLines.push(`  - id: ${node.id}`);
      yamlLines.push(`    type: ${node.type}`);
      yamlLines.push(`    operator: ${node.operator}`);
      yamlLines.push(`    params:`);
      Object.entries(node.params).forEach(([key, value]) => {
        yamlLines.push(`      ${key}: ${JSON.stringify(value)}`);
      });
    });
    
    yamlLines.push('edges:');
    workflow.edges.forEach(edge => {
      yamlLines.push(`  - from: ${edge.from}`);
      yamlLines.push(`    to: ${edge.to}`);
      yamlLines.push(`    fromPort: ${edge.fromPort}`);
      yamlLines.push(`    toPort: ${edge.toPort}`);
    });
    
    return yamlLines.join('\n');
  }

  private parseYaml(content: string): Workflow {
    // Simple YAML parsing - in a real implementation, use a proper YAML library
    throw new Error('YAML parsing not implemented - use a proper YAML library');
  }

  private generateJavaScriptCode(workflow: Workflow): string {
    const lines: string[] = [];
    lines.push('// Generated workflow execution code');
    lines.push('import { createWorkflowEngine } from "json-data-processor-sdk";');
    lines.push('');
    lines.push('const workflow = ' + JSON.stringify(workflow, null, 2) + ';');
    lines.push('');
    lines.push('export async function executeWorkflow(inputs) {');
    lines.push('  const engine = createWorkflowEngine();');
    lines.push('  return await engine.execute(workflow, inputs);');
    lines.push('}');
    
    return lines.join('\n');
  }
}