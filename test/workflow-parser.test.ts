/**
 * Tests for WorkflowParser
 */

import { describe, it, expect } from 'vitest';
import { WorkflowParser } from '../src/workflow/workflow-parser';
import { Workflow } from '../src/types/core';
import { ValidationError } from '../src/types/errors';

describe('WorkflowParser', () => {
  let parser: WorkflowParser;

  beforeEach(() => {
    parser = new WorkflowParser();
  });

  describe('parse', () => {
    it('should parse a simple linear workflow', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: ['data'],
            outputs: ['filtered']
          },
          {
            id: 'output',
            type: 'output',
            operator: 'output',
            params: {},
            inputs: ['filtered'],
            outputs: []
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' },
          { from: 'filter', to: 'output', fromPort: 'filtered', toPort: 'filtered' }
        ]
      };

      const graph = parser.parse(workflow);

      expect(graph.nodes.size).toBe(3);
      expect(graph.levels).toHaveLength(3);
      expect(graph.levels[0]).toEqual(['input']);
      expect(graph.levels[1]).toEqual(['filter']);
      expect(graph.levels[2]).toEqual(['output']);
      expect(graph.inputNodes).toEqual(['input']);
      expect(graph.outputNodes).toEqual(['output']);
    });

    it('should parse a workflow with parallel branches', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter1',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: ['data'],
            outputs: ['filtered1']
          },
          {
            id: 'filter2',
            type: 'filter',
            operator: 'filter',
            params: { column: 'name', operator: 'contains', value: 'A' },
            inputs: ['data'],
            outputs: ['filtered2']
          },
          {
            id: 'merge',
            type: 'merge',
            operator: 'merge',
            params: { leftKey: 'id', rightKey: 'id', type: 'inner' },
            inputs: ['filtered1', 'filtered2'],
            outputs: ['merged']
          }
        ],
        edges: [
          { from: 'input', to: 'filter1', fromPort: 'data', toPort: 'data' },
          { from: 'input', to: 'filter2', fromPort: 'data', toPort: 'data' },
          { from: 'filter1', to: 'merge', fromPort: 'filtered1', toPort: 'filtered1' },
          { from: 'filter2', to: 'merge', fromPort: 'filtered2', toPort: 'filtered2' }
        ]
      };

      const graph = parser.parse(workflow);

      expect(graph.nodes.size).toBe(4);
      expect(graph.levels).toHaveLength(3);
      expect(graph.levels[0]).toEqual(['input']);
      expect(graph.levels[1]).toContain('filter1');
      expect(graph.levels[1]).toContain('filter2');
      expect(graph.levels[2]).toEqual(['merge']);
    });

    it('should handle workflow with no edges', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'standalone',
            type: 'filter',
            operator: 'filter',
            params: { column: 'age', operator: 'gt', value: 25 },
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      const graph = parser.parse(workflow);

      expect(graph.nodes.size).toBe(1);
      expect(graph.levels).toHaveLength(1);
      expect(graph.levels[0]).toEqual(['standalone']);
      expect(graph.inputNodes).toEqual(['standalone']);
      expect(graph.outputNodes).toEqual(['standalone']);
    });
  });

  describe('validation', () => {
    it('should throw error for empty workflow', () => {
      const workflow: Workflow = {
        nodes: [],
        edges: []
      };

      expect(() => parser.parse(workflow)).toThrow(ValidationError);
      expect(() => parser.parse(workflow)).toThrow('Workflow must contain at least one node');
    });

    it('should throw error for duplicate node IDs', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'duplicate',
            type: 'filter',
            operator: 'filter',
            params: {},
            inputs: [],
            outputs: []
          },
          {
            id: 'duplicate',
            type: 'sort',
            operator: 'sort',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      expect(() => parser.parse(workflow)).toThrow(ValidationError);
      expect(() => parser.parse(workflow)).toThrow('Duplicate node ID: duplicate');
    });

    it('should throw error for invalid node structure', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: '',
            type: 'filter',
            operator: 'filter',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: []
      };

      expect(() => parser.parse(workflow)).toThrow(ValidationError);
      expect(() => parser.parse(workflow)).toThrow('Node ID must be a non-empty string');
    });

    it('should throw error for edge referencing non-existent node', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'node1',
            type: 'filter',
            operator: 'filter',
            params: {},
            inputs: [],
            outputs: []
          }
        ],
        edges: [
          { from: 'node1', to: 'nonexistent', fromPort: 'out', toPort: 'in' }
        ]
      };

      expect(() => parser.parse(workflow)).toThrow(ValidationError);
      expect(() => parser.parse(workflow)).toThrow('Edge references non-existent target node: nonexistent');
    });

    it('should throw error for cyclic workflow', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'node1',
            type: 'filter',
            operator: 'filter',
            params: {},
            inputs: ['data'],
            outputs: ['filtered']
          },
          {
            id: 'node2',
            type: 'sort',
            operator: 'sort',
            params: {},
            inputs: ['filtered'],
            outputs: ['sorted']
          },
          {
            id: 'node3',
            type: 'group',
            operator: 'group',
            params: {},
            inputs: ['sorted'],
            outputs: ['data']
          }
        ],
        edges: [
          { from: 'node1', to: 'node2', fromPort: 'filtered', toPort: 'filtered' },
          { from: 'node2', to: 'node3', fromPort: 'sorted', toPort: 'sorted' },
          { from: 'node3', to: 'node1', fromPort: 'data', toPort: 'data' }
        ]
      };

      expect(() => parser.parse(workflow)).toThrow(ValidationError);
      expect(() => parser.parse(workflow)).toThrow('Workflow contains a cycle');
    });
  });

  describe('dependency analysis', () => {
    it('should correctly identify node dependencies', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: {},
            inputs: ['data'],
            outputs: ['filtered']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' }
        ]
      };

      const graph = parser.parse(workflow);
      const filterNode = graph.nodes.get('filter');
      const inputNode = graph.nodes.get('input');

      expect(filterNode?.dependencies).toEqual(['input']);
      expect(filterNode?.dependents).toEqual([]);
      expect(inputNode?.dependencies).toEqual([]);
      expect(inputNode?.dependents).toEqual(['filter']);
    });

    it('should assign correct execution levels', () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: {},
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: {},
            inputs: ['data'],
            outputs: ['filtered']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: {},
            inputs: ['filtered'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' },
          { from: 'filter', to: 'sort', fromPort: 'filtered', toPort: 'filtered' }
        ]
      };

      const graph = parser.parse(workflow);

      expect(graph.nodes.get('input')?.level).toBe(0);
      expect(graph.nodes.get('filter')?.level).toBe(1);
      expect(graph.nodes.get('sort')?.level).toBe(2);
    });
  });
});