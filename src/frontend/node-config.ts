import { NodeConfigField, NodeConfigSchema } from './types';
import { JSONSchema } from '../types/core';

/**
 * Generates visual node configuration schemas for frontend editors
 */
export class NodeConfigGenerator {
  /**
   * Convert JSON Schema to frontend node configuration fields
   */
  generateConfigSchema(jsonSchema: JSONSchema): NodeConfigSchema {
    const fields = this.extractFields(jsonSchema, '');
    const groups = this.generateGroups(fields);
    
    return {
      fields,
      groups
    };
  }

  private extractFields(schema: JSONSchema, prefix: string): NodeConfigField[] {
    const fields: NodeConfigField[] = [];
    
    if (schema.type === 'object' && schema.properties) {
      Object.entries(schema.properties).forEach(([key, propSchema]) => {
        const fieldKey = prefix ? `${prefix}.${key}` : key;
        const field = this.createField(fieldKey, key, propSchema, schema.required?.includes(key) || false);
        
        if (field) {
          fields.push(field);
          
          // Handle nested objects
          if (propSchema.type === 'object' && propSchema.properties) {
            const nestedFields = this.extractFields(propSchema, fieldKey);
            fields.push(...nestedFields);
          }
        }
      });
    }
    
    return fields;
  }

  private createField(key: string, label: string, schema: JSONSchema, required: boolean): NodeConfigField | null {
    const baseField = {
      key,
      label: this.formatLabel(label),
      required,
      description: schema.description
    };

    // Handle different schema types
    switch (schema.type) {
      case 'string':
        return {
          ...baseField,
          type: schema.enum ? 'select' : 'string',
          defaultValue: schema.default || '',
          options: schema.enum?.map(value => ({ label: String(value), value })),
          validation: {
            pattern: schema.pattern,
            min: schema.minLength,
            max: schema.maxLength
          }
        };

      case 'number':
      case 'integer':
        return {
          ...baseField,
          type: 'number',
          defaultValue: schema.default || 0,
          validation: {
            min: schema.minimum,
            max: schema.maximum
          }
        };

      case 'boolean':
        return {
          ...baseField,
          type: 'boolean',
          defaultValue: schema.default || false
        };

      case 'array':
        if (schema.items && typeof schema.items === 'object') {
          if (schema.items.type === 'string' && schema.items.enum) {
            return {
              ...baseField,
              type: 'multiselect',
              defaultValue: schema.default || [],
              options: schema.items.enum.map(value => ({ label: String(value), value }))
            };
          }
          
          return {
            ...baseField,
            type: 'array',
            defaultValue: schema.default || []
          };
        }
        break;

      case 'object':
        return {
          ...baseField,
          type: 'object',
          defaultValue: schema.default || {}
        };

      default:
        // Handle oneOf schemas (union types)
        if (schema.oneOf) {
          const stringOption = schema.oneOf.find(s => s.type === 'string');
          if (stringOption) {
            return {
              ...baseField,
              type: 'string',
              defaultValue: stringOption.default || ''
            };
          }
        }
        break;
    }

    return null;
  }

  private formatLabel(key: string): string {
    return key
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, str => str.toUpperCase())
      .trim();
  }

  private generateGroups(fields: NodeConfigField[]): Array<{ name: string; label: string; fields: string[]; collapsible?: boolean }> {
    const groups: Array<{ name: string; label: string; fields: string[]; collapsible?: boolean }> = [];
    
    // Group fields by common prefixes or logical groupings
    const basicFields = fields.filter(f => !f.key.includes('.'));
    const advancedFields = fields.filter(f => f.key.includes('.'));
    
    if (basicFields.length > 0) {
      groups.push({
        name: 'basic',
        label: 'Basic Configuration',
        fields: basicFields.map(f => f.key)
      });
    }
    
    if (advancedFields.length > 0) {
      groups.push({
        name: 'advanced',
        label: 'Advanced Options',
        fields: advancedFields.map(f => f.key),
        collapsible: true
      });
    }
    
    return groups;
  }

  /**
   * Generate operator-specific configuration helpers
   */
  generateOperatorConfig(operatorName: string): NodeConfigSchema {
    const customConfigs: Record<string, NodeConfigSchema> = {
      'filter': {
        fields: [
          {
            key: 'column',
            label: 'Column Name',
            type: 'string',
            required: true,
            description: 'Name of the column to filter on'
          },
          {
            key: 'operator',
            label: 'Comparison Operator',
            type: 'select',
            required: true,
            options: [
              { label: 'Equals', value: 'eq' },
              { label: 'Not Equals', value: 'ne' },
              { label: 'Greater Than', value: 'gt' },
              { label: 'Less Than', value: 'lt' },
              { label: 'Greater Than or Equal', value: 'gte' },
              { label: 'Less Than or Equal', value: 'lte' },
              { label: 'Contains', value: 'contains' },
              { label: 'Starts With', value: 'startsWith' },
              { label: 'Ends With', value: 'endsWith' }
            ]
          },
          {
            key: 'value',
            label: 'Filter Value',
            type: 'string',
            required: true,
            description: 'Value to compare against'
          },
          {
            key: 'logic',
            label: 'Logic Operator',
            type: 'select',
            required: false,
            defaultValue: 'and',
            options: [
              { label: 'AND', value: 'and' },
              { label: 'OR', value: 'or' }
            ],
            conditional: {
              field: 'conditions',
              value: true
            }
          }
        ],
        groups: [
          {
            name: 'basic',
            label: 'Filter Condition',
            fields: ['column', 'operator', 'value']
          },
          {
            name: 'advanced',
            label: 'Multiple Conditions',
            fields: ['logic'],
            collapsible: true
          }
        ]
      },

      'javascript': {
        fields: [
          {
            key: 'code',
            label: 'JavaScript Code',
            type: 'string',
            required: true,
            description: 'JavaScript code to execute. Use input1, input2 variables for inputs.'
          },
          {
            key: 'inputNames',
            label: 'Input Variable Names',
            type: 'array',
            required: false,
            defaultValue: ['input1', 'input2'],
            description: 'Names of variables available in the code'
          },
          {
            key: 'outputType',
            label: 'Output Type',
            type: 'select',
            required: false,
            defaultValue: 'dataset',
            options: [
              { label: 'Dataset', value: 'dataset' },
              { label: 'Array', value: 'array' },
              { label: 'Object', value: 'object' },
              { label: 'Primitive', value: 'primitive' }
            ]
          }
        ]
      }
    };

    return customConfigs[operatorName] || { fields: [] };
  }

  /**
   * Validate configuration values against schema
   */
  validateConfig(config: Record<string, any>, schema: NodeConfigSchema): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    
    schema.fields.forEach(field => {
      const value = this.getNestedValue(config, field.key);
      
      // Check required fields
      if (field.required && (value === undefined || value === null || value === '')) {
        errors.push(`${field.label} is required`);
        return;
      }
      
      // Skip validation if field is not present and not required
      if (value === undefined || value === null) {
        return;
      }
      
      // Type validation
      if (!this.validateFieldType(value, field)) {
        errors.push(`${field.label} must be of type ${field.type}`);
      }
      
      // Custom validation
      if (field.validation?.custom) {
        const customError = field.validation.custom(value);
        if (customError) {
          errors.push(customError);
        }
      }
      
      // Range validation for numbers
      if (field.type === 'number' && field.validation) {
        if (field.validation.min !== undefined && value < field.validation.min) {
          errors.push(`${field.label} must be at least ${field.validation.min}`);
        }
        if (field.validation.max !== undefined && value > field.validation.max) {
          errors.push(`${field.label} must be at most ${field.validation.max}`);
        }
      }
      
      // Pattern validation for strings
      if (field.type === 'string' && field.validation?.pattern) {
        const regex = new RegExp(field.validation.pattern);
        if (!regex.test(String(value))) {
          errors.push(`${field.label} format is invalid`);
        }
      }
    });
    
    return {
      valid: errors.length === 0,
      errors
    };
  }

  private getNestedValue(obj: Record<string, any>, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private validateFieldType(value: any, field: NodeConfigField): boolean {
    switch (field.type) {
      case 'string':
        return typeof value === 'string';
      case 'number':
        return typeof value === 'number' && !isNaN(value);
      case 'boolean':
        return typeof value === 'boolean';
      case 'array':
        return Array.isArray(value);
      case 'object':
        return typeof value === 'object' && value !== null && !Array.isArray(value);
      case 'select':
      case 'multiselect':
        if (field.options) {
          const validValues = field.options.map(opt => opt.value);
          return field.type === 'multiselect' 
            ? Array.isArray(value) && value.every(v => validValues.includes(v))
            : validValues.includes(value);
        }
        return true;
      default:
        return true;
    }
  }
}