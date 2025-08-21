import { describe, it, expect, beforeEach } from 'vitest';
import { OperatorRegistry } from '../src/registry/operator-registry';
import { ExecutionEngine } from '../src/workflow/execution-engine';
import { WorkflowEditorAdapter } from '../src/frontend/workflow-adapter';
import { OperatorMetadataExporter } from '../src/frontend/operator-metadata';
import { NodeConfigGenerator } from '../src/frontend/node-config';
import { DataValidator } from '../src/validation/validator';
import { WorkflowParser } from '../src/workflow/workflow-parser';
import { registerBuiltInOperators } from '../src/operators/built-in';
import { Workflow } from '../src/types/core';

describe('Frontend Integration', () => {
  let registry: OperatorRegistry;
  let executionEngine: ExecutionEngine;
  let adapter: WorkflowEditorAdapter;
  let metadataExporter: OperatorMetadataExporter;
  let configGenerator: NodeConfigGenerator;

  beforeEach(() => {
    const validator = new DataValidator();
    const parser = new WorkflowParser(validator);
    
    registry = new OperatorRegistry(validator);
    executionEngine = new ExecutionEngine(registry, parser, validator);
    adapter = new WorkflowEditorAdapter(registry, executionEngine);
    metadataExporter = new OperatorMetadataExporter(registry);
    configGenerator = new NodeConfigGenerator();

    // Register built-in operators
    registerBuiltInOperators(registry);
  });

  describe('WorkflowEditorAdapter', () => {
    it('should initialize with default configuration', () => {
      const config = adapter.initialize();
      
      expect(config).toHaveProperty('operators');
      expect(config).toHaveProperty('theme');
      expect(config).toHaveProperty('features');
      expect(config.operators).toBeInstanceOf(Array);
      expect(config.operators.length).toBeGreaterThan(0);
    });

    it('should get operator palette organized by category', () => {
      const palette = adapter.getOperatorPalette();
      
      expect(palette).toBeInstanceOf(Object);
      expect(Object.keys(palette).length).toBeGreaterThan(0);
      
      // Check that each category contains operators
      Object.values(palette).forEach(operators => {
        expect(operators).toBeInstanceOf(Array);
        expect(operators.length).toBeGreaterThan(0);
      });
    });

    it('should get specific operator metadata', () => {
      const metadata = adapter.getOperatorMetadata('filter');
      
      expect(metadata).toHaveProperty('name', 'filter');
      expect(metadata).toHaveProperty('displayName', 'Filter');
      expect(metadata).toHaveProperty('description');
      expect(metadata).toHaveProperty('category');
      expect(metadata).toHaveProperty('inputPorts');
      expect(metadata).toHaveProperty('outputPorts');
      expect(metadata).toHaveProperty('configSchema');
    });

    it('should get node configuration schema', () => {
      const schema = adapter.getNodeConfigSchema('filter');
      
      expect(schema).toHaveProperty('jsonSchema');
      expect(schema).toHaveProperty('uiSchema');
      expect(schema).toHaveProperty('operatorSchema');
      expect(schema.uiSchema).toHaveProperty('fields');
    });

    it('should validate node configuration', () => {
      const validConfig = {
        column: 'age',
        operator: 'gt',
        value: '25'
      };
      
      const invalidConfig = {
        column: '',
        operator: 'invalid_op',
        value: ''
      };
      
      const validResult = adapter.validateNodeConfig('filter', validConfig);
      const invalidResult = adapter.validateNodeConfig('filter', invalidConfig);
      
      expect(validResult.valid).toBe(true);
      expect(validResult.errors).toHaveLength(0);
      
      expect(invalidResult.valid).toBe(false);
      expect(invalidResult.errors.length).toBeGreaterThan(0);
    });

    it('should validate workflow structure', () => {
      const validWorkflow: Workflow = {
        nodes: [
          {
            id: '1',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: '25' },
            inputs: [],
            outputs: ['filtered']
          }
        ],
        edges: []
      };

      const invalidWorkflow: Workflow = {
        nodes: [
          {
            id: '1',
            type: 'filter',
            operator: 'nonexistent',
            params: {},
            inputs: [],
            outputs: ['data']
          }
        ],
        edges: []
      };

      const validResult = adapter.validateWorkflow(validWorkflow);
      const invalidResult = adapter.validateWorkflow(invalidWorkflow);

      expect(validResult.valid).toBe(true);
      expect(invalidResult.valid).toBe(false);
      expect(invalidResult.errors.length).toBeGreaterThan(0);
    });

    it('should export workflow to JSON', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: '1',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: [],
            outputs: ['data']
          }
        ],
        edges: []
      };

      const exported = adapter.exportWorkflow(workflow, 'json');
      const parsed = JSON.parse(exported);
      
      expect(parsed).toEqual(workflow);
    });

    it('should export workflow to YAML', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: '1',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: [],
            outputs: ['data']
          }
        ],
        edges: []
      };

      const exported = adapter.exportWorkflow(workflow, 'yaml');
      
      expect(exported).toContain('nodes:');
      expect(exported).toContain('id: 1');
      expect(exported).toContain('operator: filter');
    });

    it('should export workflow to JavaScript', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: '1',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: [],
            outputs: ['data']
          }
        ],
        edges: []
      };

      const exported = adapter.exportWorkflow(workflow, 'javascript');
      
      expect(exported).toContain('import');
      expect(exported).toContain('const workflow =');
      expect(exported).toContain('export async function executeWorkflow');
    });
  });

  describe('OperatorMetadataExporter', () => {
    it('should export all operators', () => {
      const operators = metadataExporter.exportAll();
      
      expect(operators).toBeInstanceOf(Array);
      expect(operators.length).toBeGreaterThan(0);
      
      operators.forEach(op => {
        expect(op).toHaveProperty('name');
        expect(op).toHaveProperty('displayName');
        expect(op).toHaveProperty('description');
        expect(op).toHaveProperty('category');
        expect(op).toHaveProperty('inputPorts');
        expect(op).toHaveProperty('outputPorts');
        expect(op).toHaveProperty('configSchema');
      });
    });

    it('should export operators by category', () => {
      const byCategory = metadataExporter.exportByCategory();
      
      expect(byCategory).toBeInstanceOf(Object);
      expect(Object.keys(byCategory).length).toBeGreaterThan(0);
      
      // Check specific categories exist
      expect(byCategory).toHaveProperty('Data Processing');
      expect(byCategory['Data Processing']).toBeInstanceOf(Array);
    });

    it('should export specific operator with correct metadata', () => {
      const filterMeta = metadataExporter.exportOperator('filter');
      
      expect(filterMeta.name).toBe('filter');
      expect(filterMeta.displayName).toBe('Filter');
      expect(filterMeta.category).toBe('Data Processing');
      expect(filterMeta.inputPorts).toHaveLength(1);
      expect(filterMeta.outputPorts).toHaveLength(1);
      expect(filterMeta.configSchema).toHaveProperty('properties');
    });

    it('should handle merge operator with multiple inputs', () => {
      const mergeMeta = metadataExporter.exportOperator('merge');
      
      expect(mergeMeta.inputPorts).toHaveLength(2);
      expect(mergeMeta.inputPorts[0].name).toBe('left');
      expect(mergeMeta.inputPorts[1].name).toBe('right');
    });

    it('should handle javascript operator with flexible inputs', () => {
      const jsMeta = metadataExporter.exportOperator('javascript');
      
      expect(jsMeta.inputPorts).toHaveLength(2);
      expect(jsMeta.inputPorts[0].type).toBe('any');
      expect(jsMeta.inputPorts[1].type).toBe('any');
      expect(jsMeta.outputPorts[0].type).toBe('any');
    });
  });

  describe('NodeConfigGenerator', () => {
    it('should generate config schema from JSON schema', () => {
      const jsonSchema = {
        type: 'object',
        properties: {
          column: { type: 'string', title: 'Column Name' },
          operator: { 
            type: 'string', 
            enum: ['eq', 'ne', 'gt', 'lt'],
            title: 'Operator'
          },
          value: { title: 'Value' }
        },
        required: ['column', 'operator', 'value']
      };

      const config = configGenerator.generateConfigSchema(jsonSchema);
      
      expect(config).toHaveProperty('fields');
      expect(config.fields).toBeInstanceOf(Array);
      expect(config.fields.length).toBeGreaterThan(0);
      
      const columnField = config.fields.find(f => f.key === 'column');
      expect(columnField).toBeDefined();
      expect(columnField?.type).toBe('string');
      expect(columnField?.required).toBe(true);
      
      const operatorField = config.fields.find(f => f.key === 'operator');
      expect(operatorField).toBeDefined();
      expect(operatorField?.type).toBe('select');
      expect(operatorField?.options).toHaveLength(4);
    });

    it('should generate operator-specific config', () => {
      const filterConfig = configGenerator.generateOperatorConfig('filter');
      
      expect(filterConfig.fields).toBeInstanceOf(Array);
      expect(filterConfig.fields.length).toBeGreaterThan(0);
      
      const columnField = filterConfig.fields.find(f => f.key === 'column');
      expect(columnField).toBeDefined();
      expect(columnField?.required).toBe(true);
    });

    it('should validate configuration values', () => {
      const schema = configGenerator.generateOperatorConfig('filter');
      
      const validConfig = {
        column: 'age',
        operator: 'gt',
        value: '25'
      };
      
      const invalidConfig = {
        column: '',
        operator: 'invalid_op',
        value: ''
      };
      
      const validResult = configGenerator.validateConfig(validConfig, schema);
      const invalidResult = configGenerator.validateConfig(invalidConfig, schema);
      
      expect(validResult.valid).toBe(true);
      expect(invalidResult.valid).toBe(false);
      expect(invalidResult.errors.length).toBeGreaterThan(0);
    });

    it('should handle nested object fields', () => {
      const jsonSchema = {
        type: 'object',
        properties: {
          basic: { type: 'string' },
          advanced: {
            type: 'object',
            properties: {
              nested: { type: 'number' }
            }
          }
        }
      };

      const config = configGenerator.generateConfigSchema(jsonSchema);
      
      expect(config.fields.some(f => f.key === 'basic')).toBe(true);
      expect(config.fields.some(f => f.key === 'advanced.nested')).toBe(true);
    });

    it('should generate groups for field organization', () => {
      const jsonSchema = {
        type: 'object',
        properties: {
          column: { type: 'string' },
          operator: { type: 'string' },
          advanced: {
            type: 'object',
            properties: {
              timeout: { type: 'number' }
            }
          }
        }
      };

      const config = configGenerator.generateConfigSchema(jsonSchema);
      
      expect(config.groups).toBeDefined();
      expect(config.groups?.length).toBeGreaterThan(0);
    });
  });
});