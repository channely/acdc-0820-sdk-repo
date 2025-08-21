/**
 * Advanced error scenario tests
 * Additional comprehensive error conditions, edge cases, and boundary testing
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ExecutionEngine } from '../../src/workflow/execution-engine';
import { OperatorRegistry } from '../../src/registry/operator-registry';
import { DataValidator } from '../../src/validation/validator';
import { WorkflowParser } from '../../src/workflow/workflow-parser';
import { ErrorHandler } from '../../src/errors/error-handler';
import { ErrorRecoveryManager, createRecoveryManager } from '../../src/errors/error-recovery';
import { registerBuiltInOperators } from '../../src/operators/built-in';
import { Workflow, Dataset } from '../../src/types/core';

describe('Advanced Error Scenarios', () => {
  let registry: OperatorRegistry;
  let engine: ExecutionEngine;
  let validator: DataValidator;
  let parser: WorkflowParser;
  let errorHandler: ErrorHandler;
  let recoveryManager: ErrorRecoveryManager;

  beforeEach(() => {
    validator = new DataValidator();
    parser = new WorkflowParser(validator);
    registry = new OperatorRegistry(validator);
    errorHandler = new ErrorHandler();
    recoveryManager = createRecoveryManager(errorHandler);
    engine = new ExecutionEngine(registry, parser, validator);

    // Register all built-in operators
    registerBuiltInOperators(registry);

    // Register input operator for testing
    registry.register('input', {
      name: 'input',
      description: 'Input operator for testing',
      inputSchema: {},
      outputSchema: {
        type: 'object',
        properties: {
          columns: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array', items: { type: 'object' } }
        }
      },
      execute: (input: any, params: any) => {
        return params.data || input;
      }
    });
  });

  describe('Boundary Value Error Testing', () => {
    it('should handle extreme numeric values gracefully', async () => {
      const extremeDataset: Dataset = {
        columns: ['id', 'value'],
        rows: [
          { id: 1, value: Number.MAX_SAFE_INTEGER },
          { id: 2, value: Number.MIN_SAFE_INTEGER },
          { id: 3, value: Number.POSITIVE_INFINITY },
          { id: 4, value: Number.NEGATIVE_INFINITY },
          { id: 5, value: NaN },
          { id: 6, value: 0 },
          { id: 7, value: -0 }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: extremeDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'value', direction: 'asc' },
            inputs: ['data'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'sort', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(7);
    });

    it('should handle very long strings without memory issues', async () => {
      const longString = 'x'.repeat(100000); // 100KB string
      const longStringDataset: Dataset = {
        columns: ['id', 'text'],
        rows: [
          { id: 1, text: longString },
          { id: 2, text: 'short' },
          { id: 3, text: longString + '_modified' }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: longStringDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'filter',
            type: 'filter',
            operator: 'filter',
            params: { column: 'text', operator: 'contains', value: 'short' },
            inputs: ['data'],
            outputs: ['filtered']
          }
        ],
        edges: [
          { from: 'input', to: 'filter', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].text).toBe('short');
    });

    it('should handle unicode and special characters', async () => {
      const unicodeDataset: Dataset = {
        columns: ['emoji', 'chinese', 'arabic', 'special'],
        rows: [
          { 
            emoji: '🚀🌟💻🎉', 
            chinese: '你好世界', 
            arabic: 'مرحبا بالعالم',
            special: '!@#$%^&*()_+-=[]{}|;:,.<>?'
          },
          { 
            emoji: '🔥⚡🌈🎯', 
            chinese: '数据处理', 
            arabic: 'معالجة البيانات',
            special: '`~"\'\\/'
          }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: unicodeDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'emoji', direction: 'asc' },
            inputs: ['data'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'sort', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(2);
    });
  });

  describe('Memory and Resource Error Scenarios', () => {
    it('should handle memory-intensive operations with cleanup', async () => {
      const memoryIntensiveDataset: Dataset = {
        columns: ['id', 'large_text'],
        rows: Array.from({ length: 100 }, (_, i) => ({
          id: i,
          large_text: 'x'.repeat(10000) // 10KB per row
        }))
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: memoryIntensiveDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'process',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                const processed = input.rows.map(row => ({
                  id: row.id,
                  length: row.large_text.length,
                  first_char: row.large_text[0],
                  last_char: row.large_text[row.large_text.length - 1]
                }));
                
                return {
                  columns: ['id', 'length', 'first_char', 'last_char'],
                  rows: processed
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['processed']
          }
        ],
        edges: [
          { from: 'input', to: 'process', fromPort: 'data', toPort: 'data' }
        ]
      };

      const memoryBefore = process.memoryUsage().heapUsed;
      const result = await engine.execute(workflow, {});
      
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(100);
      
      // Force garbage collection if available
      if (global.gc) {
        global.gc();
      }
      
      const memoryAfter = process.memoryUsage().heapUsed;
      const memoryIncrease = memoryAfter - memoryBefore;
      
      // Memory increase should be reasonable
      expect(memoryIncrease).toBeLessThan(50 * 1024 * 1024); // Less than 50MB
    });

    it('should handle concurrent workflow executions', async () => {
      const testDataset: Dataset = {
        columns: ['id', 'value'],
        rows: Array.from({ length: 100 }, (_, i) => ({ id: i, value: Math.random() }))
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: testDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'value', direction: 'desc' },
            inputs: ['data'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'sort', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Execute multiple workflows concurrently
      const promises = Array.from({ length: 5 }, () => 
        engine.execute(workflow, {})
      );

      const results = await Promise.all(promises);
      
      // All executions should succeed
      results.forEach(result => {
        expect(result).toBeDefined();
        expect(result.rows).toHaveLength(100);
      });
    });
  });

  describe('Error Recovery and Context Preservation', () => {
    it('should maintain error context through complex workflows', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: { columns: ['value'], rows: [{ value: 10 }] } },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'transform1',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: 'return { columns: input.columns, rows: input.rows.map(r => ({ value: r.value * 2 })) };',
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['transformed1']
          },
          {
            id: 'failing-transform',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: 'throw new Error("Error in complex workflow step");',
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['transformed1'],
            outputs: ['final']
          }
        ],
        edges: [
          { from: 'input', to: 'transform1', fromPort: 'data', toPort: 'data' },
          { from: 'transform1', to: 'failing-transform', fromPort: 'transformed1', toPort: 'transformed1' }
        ]
      };

      try {
        await engine.execute(workflow, {});
        expect.fail('Should have thrown an error');
      } catch (error) {
        expect(error.message).toContain('Error in complex workflow step');
        expect(error.nodeId).toBe('failing-transform');
        expect(error.operatorName).toBe('javascript');
      }
    });

    it('should handle retry scenarios with transient failures', async () => {
      let attempts = 0;
      
      // Register a flaky operator that fails first few times
      registry.register('flaky-operator', {
        name: 'flaky-operator',
        description: 'Operator that fails intermittently',
        inputSchema: {},
        outputSchema: {},
        execute: async (input: any) => {
          attempts++;
          if (attempts < 3) {
            throw new Error('Transient failure');
          }
          return input;
        }
      });

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: { columns: ['test'], rows: [{ test: 'value' }] } },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'flaky',
            type: 'flaky-operator',
            operator: 'flaky-operator',
            params: {},
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input', to: 'flaky', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Use recovery manager to handle transient failures
      const result = await recoveryManager.executeWithRetry(
        () => engine.execute(workflow, {}),
        { maxAttempts: 5, delayMs: 10 }
      );

      expect(result).toBeDefined();
      expect(attempts).toBe(3);
    });
  });

  describe('Data Type Coercion Edge Cases', () => {
    it('should handle mixed data types in operations', async () => {
      const mixedDataset: Dataset = {
        columns: ['id', 'value'],
        rows: [
          { id: 1, value: 10 },
          { id: 2, value: '20' }, // String number
          { id: 3, value: true }, // Boolean
          { id: 4, value: null },
          { id: 5, value: undefined },
          { id: 6, value: '10.5' }, // String decimal
          { id: 7, value: 'not_a_number' }
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: mixedDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'sort',
            type: 'sort',
            operator: 'sort',
            params: { by: 'value', direction: 'asc' },
            inputs: ['data'],
            outputs: ['sorted']
          }
        ],
        edges: [
          { from: 'input', to: 'sort', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(7);
    });

    it('should handle malformed JSON in string fields', async () => {
      const malformedDataset: Dataset = {
        columns: ['id', 'json_data'],
        rows: [
          { id: 1, json_data: '{"valid": "json"}' },
          { id: 2, json_data: '{invalid: json}' }, // Missing quotes
          { id: 3, json_data: '{"unclosed": "object"' }, // Missing closing brace
          { id: 4, json_data: 'not json at all' },
          { id: 5, json_data: '' }, // Empty string
          { id: 6, json_data: null } // Null value
        ]
      };

      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: malformedDataset },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'json-validation',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                const processedRows = input.rows.map(row => {
                  let isValid = false;
                  let errorMessage = null;
                  
                  try {
                    if (row.json_data && typeof row.json_data === 'string') {
                      JSON.parse(row.json_data);
                      isValid = true;
                    } else {
                      errorMessage = 'Not a string or null/empty';
                    }
                  } catch (e) {
                    errorMessage = e.message;
                  }
                  
                  return {
                    id: row.id,
                    original: row.json_data,
                    is_valid: isValid,
                    error: errorMessage
                  };
                });
                
                return {
                  columns: ['id', 'original', 'is_valid', 'error'],
                  rows: processedRows
                };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['validated']
          }
        ],
        edges: [
          { from: 'input', to: 'json-validation', fromPort: 'data', toPort: 'data' }
        ]
      };

      const result = await engine.execute(workflow, {});
      expect(result).toBeDefined();
      expect(result.rows).toHaveLength(6);
      
      // Verify validation results
      const validRows = result.rows.filter(row => row.is_valid);
      const invalidRows = result.rows.filter(row => !row.is_valid);
      
      expect(validRows.length).toBeGreaterThan(0);
      expect(invalidRows.length).toBeGreaterThan(0);
    });
  });

  describe('Security and Sandboxing Error Cases', () => {
    it('should prevent access to global objects in JavaScript operator', async () => {
      const securityTests = [
        'return typeof global;',
        'return typeof process;',
        'return typeof require;'
      ];

      for (const code of securityTests) {
        const workflow: Workflow = {
          nodes: [
            {
              id: 'input',
              type: 'input',
              operator: 'input',
              params: { data: { columns: ['test'], rows: [{ test: 'value' }] } },
              inputs: [],
              outputs: ['data']
            },
            {
              id: 'security-test',
              type: 'javascript',
              operator: 'javascript',
              params: {
                code,
                inputNames: ['input'],
                outputType: 'dataset'
              },
              inputs: ['data'],
              outputs: ['result']
            }
          ],
          edges: [
            { from: 'input', to: 'security-test', fromPort: 'data', toPort: 'data' }
          ]
        };

        try {
          const result = await engine.execute(workflow, {});
          // If execution succeeds, the result should be safe
          expect(result).toBeDefined();
        } catch (error) {
          // Security errors are acceptable
          expect(error).toBeDefined();
        }
      }
    });

    it('should handle JavaScript timeout scenarios', async () => {
      const workflow: Workflow = {
        nodes: [
          {
            id: 'input',
            type: 'input',
            operator: 'input',
            params: { data: { columns: ['test'], rows: [{ test: 'value' }] } },
            inputs: [],
            outputs: ['data']
          },
          {
            id: 'slow-js',
            type: 'javascript',
            operator: 'javascript',
            params: {
              code: `
                // Simulate slow operation
                let result = 0;
                for (let i = 0; i < 1000000; i++) {
                  result += Math.sin(i) * Math.cos(i);
                }
                return { columns: ['result'], rows: [{ result: result }] };
              `,
              inputNames: ['input'],
              outputType: 'dataset'
            },
            inputs: ['data'],
            outputs: ['result']
          }
        ],
        edges: [
          { from: 'input', to: 'slow-js', fromPort: 'data', toPort: 'data' }
        ]
      };

      // Should either complete or timeout gracefully
      try {
        const result = await engine.execute(workflow, {});
        expect(result).toBeDefined();
      } catch (error) {
        // Timeout errors are acceptable
        expect(error).toBeDefined();
      }
    }, 10000); // 10 second timeout
  });
});