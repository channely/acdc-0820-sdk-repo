import { OperatorRegistry } from '../registry/operator-registry';
import { FrontendOperatorMetadata, PortMetadata, OperatorExample } from './types';
import { JSONSchema } from '../types/core';

/**
 * Exports operator metadata for frontend workflow editors
 */
export class OperatorMetadataExporter {
  constructor(private registry: OperatorRegistry) {}

  /**
   * Export all registered operators as frontend metadata
   */
  exportAll(): FrontendOperatorMetadata[] {
    const operatorNames = this.registry.list();
    return operatorNames.map(name => this.exportOperator(name));
  }

  /**
   * Export specific operator metadata for frontend use
   */
  exportOperator(name: string): FrontendOperatorMetadata {
    const operator = this.registry.get(name);
    
    return {
      name: operator.name,
      displayName: this.getDisplayName(operator.name),
      description: operator.description,
      category: this.getCategory(operator.name),
      icon: this.getIcon(operator.name),
      color: this.getColor(operator.name),
      inputPorts: this.extractInputPorts(operator.inputSchema, operator.name),
      outputPorts: this.extractOutputPorts(operator.outputSchema, operator.name),
      configSchema: this.extractConfigSchema(operator.name),
      examples: this.getExamples(operator.name)
    };
  }

  /**
   * Get operators by category for organized display
   */
  exportByCategory(): Record<string, FrontendOperatorMetadata[]> {
    const operators = this.exportAll();
    const categories: Record<string, FrontendOperatorMetadata[]> = {};
    
    operators.forEach(op => {
      if (!categories[op.category]) {
        categories[op.category] = [];
      }
      categories[op.category].push(op);
    });
    
    return categories;
  }

  private getDisplayName(name: string): string {
    const displayNames: Record<string, string> = {
      'filter': 'Filter',
      'merge': 'Merge',
      'group': 'Group By',
      'slice': 'Slice',
      'sort': 'Sort',
      'renameColumns': 'Rename Columns',
      'javascript': 'JavaScript'
    };
    return displayNames[name] || name;
  }

  private getCategory(name: string): string {
    const categories: Record<string, string> = {
      'filter': 'Data Processing',
      'merge': 'Data Processing',
      'group': 'Aggregation',
      'slice': 'Data Processing',
      'sort': 'Data Processing',
      'renameColumns': 'Transformation',
      'javascript': 'Custom'
    };
    return categories[name] || 'General';
  }

  private getIcon(name: string): string {
    const icons: Record<string, string> = {
      'filter': 'filter',
      'merge': 'merge',
      'group': 'group',
      'slice': 'slice',
      'sort': 'sort',
      'renameColumns': 'edit',
      'javascript': 'code'
    };
    return icons[name] || 'function';
  }

  private getColor(name: string): string {
    const colors: Record<string, string> = {
      'filter': '#4CAF50',
      'merge': '#2196F3',
      'group': '#FF9800',
      'slice': '#9C27B0',
      'sort': '#607D8B',
      'renameColumns': '#795548',
      'javascript': '#F44336'
    };
    return colors[name] || '#757575';
  }

  private extractInputPorts(schema: JSONSchema, operatorName: string): PortMetadata[] {
    // Handle different input schemas based on operator type
    switch (operatorName) {
      case 'merge':
        return [
          {
            name: 'left',
            displayName: 'Left Dataset',
            type: 'dataset',
            required: true,
            description: 'Left dataset for merge operation',
            schema: { type: 'object' }
          },
          {
            name: 'right',
            displayName: 'Right Dataset',
            type: 'dataset',
            required: true,
            description: 'Right dataset for merge operation',
            schema: { type: 'object' }
          }
        ];
      
      case 'slice':
        return [
          {
            name: 'dataset',
            displayName: 'Dataset',
            type: 'dataset',
            required: true,
            description: 'Dataset to slice',
            schema: { type: 'object' }
          },
          {
            name: 'indices',
            displayName: 'Indices',
            type: 'array',
            required: false,
            description: 'Array of indices for slicing',
            schema: { type: 'array', items: { type: 'number' } }
          }
        ];
      
      case 'javascript':
        return [
          {
            name: 'input1',
            displayName: 'Input 1',
            type: 'any',
            required: false,
            description: 'First input (can be any type)',
            schema: {}
          },
          {
            name: 'input2',
            displayName: 'Input 2',
            type: 'any',
            required: false,
            description: 'Second input (can be any type)',
            schema: {}
          }
        ];
      
      default:
        return [
          {
            name: 'input',
            displayName: 'Dataset',
            type: 'dataset',
            required: true,
            description: 'Input dataset',
            schema: schema
          }
        ];
    }
  }

  private extractOutputPorts(schema: JSONSchema, operatorName: string): PortMetadata[] {
    const outputType = operatorName === 'javascript' ? 'any' : 'dataset';
    
    return [
      {
        name: 'output',
        displayName: 'Result',
        type: outputType,
        required: true,
        description: 'Operation result',
        schema: schema
      }
    ];
  }

  private extractConfigSchema(operatorName: string): JSONSchema {
    // Return configuration schemas for each operator
    const schemas: Record<string, JSONSchema> = {
      'filter': {
        type: 'object',
        properties: {
          column: { type: 'string', title: 'Column Name' },
          operator: { 
            type: 'string', 
            enum: ['eq', 'ne', 'gt', 'lt', 'gte', 'lte', 'contains', 'startsWith', 'endsWith'],
            title: 'Operator'
          },
          value: { title: 'Value' },
          conditions: {
            type: 'array',
            items: { $ref: '#' },
            title: 'Additional Conditions'
          },
          logic: { 
            type: 'string', 
            enum: ['and', 'or'], 
            default: 'and',
            title: 'Logic'
          }
        },
        required: ['column', 'operator', 'value']
      },
      
      'merge': {
        type: 'object',
        properties: {
          leftKey: { type: 'string', title: 'Left Key Column' },
          rightKey: { type: 'string', title: 'Right Key Column' },
          type: { 
            type: 'string', 
            enum: ['inner', 'left', 'right', 'outer'],
            default: 'inner',
            title: 'Join Type'
          }
        },
        required: ['leftKey', 'rightKey']
      },
      
      'group': {
        type: 'object',
        properties: {
          by: {
            oneOf: [
              { type: 'string' },
              { type: 'array', items: { type: 'string' } }
            ],
            title: 'Group By Columns'
          },
          aggregations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                column: { type: 'string', title: 'Column' },
                function: { 
                  type: 'string', 
                  enum: ['sum', 'avg', 'count', 'min', 'max', 'first', 'last'],
                  title: 'Function'
                },
                alias: { type: 'string', title: 'Alias' }
              },
              required: ['column', 'function']
            },
            title: 'Aggregations'
          }
        },
        required: ['by', 'aggregations']
      },
      
      'slice': {
        type: 'object',
        properties: {
          start: { type: 'number', title: 'Start Index' },
          end: { type: 'number', title: 'End Index' },
          step: { type: 'number', default: 1, title: 'Step' }
        }
      },
      
      'sort': {
        type: 'object',
        properties: {
          by: {
            oneOf: [
              { type: 'string' },
              {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    column: { type: 'string', title: 'Column' },
                    direction: { 
                      type: 'string', 
                      enum: ['asc', 'desc'],
                      default: 'asc',
                      title: 'Direction'
                    }
                  },
                  required: ['column']
                }
              }
            ],
            title: 'Sort By'
          }
        },
        required: ['by']
      },
      
      'renameColumns': {
        type: 'object',
        properties: {
          mapping: {
            type: 'object',
            additionalProperties: { type: 'string' },
            title: 'Column Mapping'
          }
        },
        required: ['mapping']
      },
      
      'javascript': {
        type: 'object',
        properties: {
          code: { 
            type: 'string', 
            title: 'JavaScript Code',
            description: 'JavaScript code to execute'
          },
          inputNames: {
            type: 'array',
            items: { type: 'string' },
            default: ['input1', 'input2'],
            title: 'Input Variable Names'
          },
          outputType: {
            type: 'string',
            enum: ['dataset', 'array', 'object', 'primitive'],
            default: 'dataset',
            title: 'Output Type'
          }
        },
        required: ['code']
      }
    };
    
    return schemas[operatorName] || { type: 'object' };
  }

  private getExamples(operatorName: string): OperatorExample[] {
    const examples: Record<string, OperatorExample[]> = {
      'filter': [
        {
          name: 'Filter by Age',
          description: 'Filter records where age is greater than 25',
          config: {
            column: 'age',
            operator: 'gt',
            value: 25
          }
        },
        {
          name: 'Filter by Name Contains',
          description: 'Filter records where name contains "John"',
          config: {
            column: 'name',
            operator: 'contains',
            value: 'John'
          }
        }
      ],
      
      'sort': [
        {
          name: 'Sort by Name',
          description: 'Sort records by name in ascending order',
          config: {
            by: 'name'
          }
        },
        {
          name: 'Multi-column Sort',
          description: 'Sort by age descending, then by name ascending',
          config: {
            by: [
              { column: 'age', direction: 'desc' },
              { column: 'name', direction: 'asc' }
            ]
          }
        }
      ],
      
      'group': [
        {
          name: 'Group by Department',
          description: 'Group employees by department and calculate average salary',
          config: {
            by: 'department',
            aggregations: [
              { column: 'salary', function: 'avg', alias: 'avg_salary' },
              { column: 'id', function: 'count', alias: 'employee_count' }
            ]
          }
        }
      ]
    };
    
    return examples[operatorName] || [];
  }
}