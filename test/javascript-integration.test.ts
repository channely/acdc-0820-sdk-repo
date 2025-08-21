/**
 * Integration tests for Javascript operator
 */

import { describe, it, expect } from 'vitest';
import { OperatorRegistry } from '../src/registry/operator-registry.js';
import { JavascriptOperator } from '../src/operators/javascript.js';
import { Dataset } from '../src/types/core.js';
import { JavascriptParams } from '../src/types/operators.js';

describe('Javascript Integration Tests', () => {
  let registry: OperatorRegistry;
  let testDataset: Dataset;

  beforeEach(() => {
    registry = new OperatorRegistry();
    const javascriptOperator = new JavascriptOperator();
    registry.register('javascript', javascriptOperator, {
      version: '1.0.0',
      author: 'Test',
      tags: ['test'],
      category: 'test'
    });

    testDataset = {
      columns: ['id', 'name', 'age', 'department', 'salary'],
      rows: [
        { id: 1, name: 'Alice Johnson', age: 28, department: 'Engineering', salary: 75000 },
        { id: 2, name: 'Bob Smith', age: 34, department: 'Marketing', salary: 65000 },
        { id: 3, name: 'Charlie Brown', age: 29, department: 'Engineering', salary: 80000 },
        { id: 4, name: 'Diana Prince', age: 31, department: 'Sales', salary: 70000 },
        { id: 5, name: 'Eve Wilson', age: 26, department: 'Marketing', salary: 60000 }
      ],
      metadata: {
        totalRows: 5,
        schema: {
          id: 'number',
          name: 'string',
          age: 'number',
          department: 'string',
          salary: 'number'
        }
      }
    };
  });

  describe('Registry integration', () => {
    it('should be registered and retrievable from registry', () => {
      const operator = registry.get('javascript');
      expect(operator).toBeDefined();
      expect(operator.name).toBe('javascript');
    });

    it('should execute through registry', () => {
      const operator = registry.get('javascript');
      const params: JavascriptParams = {
        code: 'return data.rows.length;',
        inputNames: ['data'],
        outputType: 'primitive'
      };

      const result = operator.execute([testDataset], params);
      expect(result).toBe(5);
    });
  });

  describe('Real-world data processing scenarios', () => {
    it('should perform data aggregation and analysis', () => {
      const operator = registry.get('javascript');
      const params: JavascriptParams = {
        code: `
          // Group by department and calculate statistics
          const departments = {};
          
          data.rows.forEach(row => {
            if (!departments[row.department]) {
              departments[row.department] = {
                count: 0,
                totalSalary: 0,
                totalAge: 0,
                employees: []
              };
            }
            
            const dept = departments[row.department];
            dept.count++;
            dept.totalSalary += row.salary;
            dept.totalAge += row.age;
            dept.employees.push(row.name);
          });
          
          // Calculate averages and create summary
          const summary = Object.keys(departments).map(deptName => ({
            department: deptName,
            employeeCount: departments[deptName].count,
            averageSalary: Math.round(departments[deptName].totalSalary / departments[deptName].count),
            averageAge: Math.round(departments[deptName].totalAge / departments[deptName].count * 10) / 10,
            employees: departments[deptName].employees
          }));
          
          return {
            columns: ['department', 'employeeCount', 'averageSalary', 'averageAge', 'employees'],
            rows: summary
          };
        `,
        inputNames: ['data'],
        outputType: 'dataset'
      };

      const result = operator.execute([testDataset], params);

      expect(result.columns).toEqual(['department', 'employeeCount', 'averageSalary', 'averageAge', 'employees']);
      expect(result.rows).toHaveLength(3);
      
      const engineering = result.rows.find(row => row.department === 'Engineering');
      expect(engineering).toEqual({
        department: 'Engineering',
        employeeCount: 2,
        averageSalary: 77500,
        averageAge: 28.5,
        employees: ['Alice Johnson', 'Charlie Brown']
      });
    });

    it('should perform data filtering and transformation', () => {
      const operator = registry.get('javascript');
      const params: JavascriptParams = {
        code: `
          // Filter high earners and transform data
          const highEarners = data.rows
            .filter(row => row.salary >= 70000)
            .map(row => ({
              fullName: row.name.toUpperCase(),
              yearsToRetirement: 65 - row.age,
              salaryTier: row.salary >= 80000 ? 'Senior' : 'Mid-level',
              department: row.department
            }))
            .sort((a, b) => b.yearsToRetirement - a.yearsToRetirement);
          
          return {
            columns: ['fullName', 'yearsToRetirement', 'salaryTier', 'department'],
            rows: highEarners,
            metadata: {
              totalRows: highEarners.length,
              filterCriteria: 'salary >= 70000'
            }
          };
        `,
        inputNames: ['data'],
        outputType: 'dataset'
      };

      const result = operator.execute([testDataset], params);

      expect(result.rows).toHaveLength(3);
      expect(result.rows[0]).toEqual({
        fullName: 'CHARLIE BROWN',
        yearsToRetirement: 36,
        salaryTier: 'Senior',
        department: 'Engineering'
      });
      expect(result.metadata?.filterCriteria).toBe('salary >= 70000');
    });

    it('should handle complex data joins and calculations', () => {
      const bonusData: Dataset = {
        columns: ['department', 'bonusPercentage'],
        rows: [
          { department: 'Engineering', bonusPercentage: 0.15 },
          { department: 'Marketing', bonusPercentage: 0.12 },
          { department: 'Sales', bonusPercentage: 0.18 }
        ]
      };

      const operator = registry.get('javascript');
      const params: JavascriptParams = {
        code: `
          // Join employee data with bonus data and calculate total compensation
          const bonusMap = {};
          bonuses.rows.forEach(row => {
            bonusMap[row.department] = row.bonusPercentage;
          });
          
          const enrichedData = employees.rows.map(emp => {
            const bonusPercentage = bonusMap[emp.department] || 0;
            const bonusAmount = Math.round(emp.salary * bonusPercentage);
            const totalCompensation = emp.salary + bonusAmount;
            
            return {
              id: emp.id,
              name: emp.name,
              department: emp.department,
              baseSalary: emp.salary,
              bonusPercentage: Math.round(bonusPercentage * 100),
              bonusAmount: bonusAmount,
              totalCompensation: totalCompensation,
              compensationRank: 0 // Will be calculated after sorting
            };
          });
          
          // Sort by total compensation and assign ranks
          enrichedData.sort((a, b) => b.totalCompensation - a.totalCompensation);
          enrichedData.forEach((emp, index) => {
            emp.compensationRank = index + 1;
          });
          
          return {
            columns: ['id', 'name', 'department', 'baseSalary', 'bonusPercentage', 'bonusAmount', 'totalCompensation', 'compensationRank'],
            rows: enrichedData
          };
        `,
        inputNames: ['employees', 'bonuses'],
        outputType: 'dataset'
      };

      const result = operator.execute([testDataset, bonusData], params);

      expect(result.rows).toHaveLength(5);
      expect(result.rows[0].compensationRank).toBe(1);
      expect(result.rows[0].totalCompensation).toBeGreaterThan(result.rows[1].totalCompensation);
      
      // Check that bonus calculations are correct
      const engineeringEmployee = result.rows.find(row => row.department === 'Engineering');
      expect(engineeringEmployee?.bonusPercentage).toBe(15);
    });

    it('should handle time series data processing', () => {
      const timeSeriesData: Dataset = {
        columns: ['date', 'value', 'category'],
        rows: [
          { date: '2023-01-01', value: 100, category: 'A' },
          { date: '2023-01-02', value: 110, category: 'A' },
          { date: '2023-01-03', value: 105, category: 'A' },
          { date: '2023-01-01', value: 200, category: 'B' },
          { date: '2023-01-02', value: 190, category: 'B' },
          { date: '2023-01-03', value: 210, category: 'B' }
        ]
      };

      const operator = registry.get('javascript');
      const params: JavascriptParams = {
        code: `
          // Calculate moving averages and trends
          const categories = {};
          
          // Group by category
          data.rows.forEach(row => {
            if (!categories[row.category]) {
              categories[row.category] = [];
            }
            categories[row.category].push({
              date: new Date(row.date),
              value: row.value
            });
          });
          
          // Sort by date and calculate metrics
          const results = [];
          Object.keys(categories).forEach(category => {
            const points = categories[category].sort((a, b) => a.date - b.date);
            
            points.forEach((point, index) => {
              let movingAvg = point.value;
              let trend = 0;
              
              if (index > 0) {
                // Calculate 2-period moving average
                const prevValue = points[index - 1].value;
                movingAvg = (point.value + prevValue) / 2;
                trend = point.value - prevValue;
              }
              
              results.push({
                date: point.date.toISOString().split('T')[0],
                category: category,
                value: point.value,
                movingAverage: Math.round(movingAvg * 100) / 100,
                trend: trend
              });
            });
          });
          
          return {
            columns: ['date', 'category', 'value', 'movingAverage', 'trend'],
            rows: results.sort((a, b) => a.date.localeCompare(b.date) || a.category.localeCompare(b.category))
          };
        `,
        inputNames: ['data'],
        outputType: 'dataset'
      };

      const result = operator.execute([timeSeriesData], params);

      expect(result.rows).toHaveLength(6);
      expect(result.columns).toEqual(['date', 'category', 'value', 'movingAverage', 'trend']);
      
      // Check trend calculations
      const categoryASecondDay = result.rows.find(row => row.date === '2023-01-02' && row.category === 'A');
      expect(categoryASecondDay?.trend).toBe(10); // 110 - 100
      expect(categoryASecondDay?.movingAverage).toBe(105); // (100 + 110) / 2
    });
  });

  describe('Performance and scalability', () => {
    it('should handle large datasets efficiently', () => {
      // Create a large dataset
      const largeDataset: Dataset = {
        columns: ['id', 'value', 'category'],
        rows: Array.from({ length: 10000 }, (_, i) => ({
          id: i + 1,
          value: Math.random() * 1000,
          category: `Category_${i % 10}`
        }))
      };

      const operator = registry.get('javascript');
      const params: JavascriptParams = {
        code: `
          // Perform aggregation on large dataset
          const categoryStats = {};
          
          data.rows.forEach(row => {
            if (!categoryStats[row.category]) {
              categoryStats[row.category] = {
                count: 0,
                sum: 0,
                min: Infinity,
                max: -Infinity
              };
            }
            
            const stats = categoryStats[row.category];
            stats.count++;
            stats.sum += row.value;
            stats.min = Math.min(stats.min, row.value);
            stats.max = Math.max(stats.max, row.value);
          });
          
          return Object.keys(categoryStats).map(category => ({
            category: category,
            count: categoryStats[category].count,
            average: Math.round(categoryStats[category].sum / categoryStats[category].count * 100) / 100,
            min: Math.round(categoryStats[category].min * 100) / 100,
            max: Math.round(categoryStats[category].max * 100) / 100
          }));
        `,
        inputNames: ['data'],
        outputType: 'array'
      };

      const startTime = performance.now();
      const result = operator.execute([largeDataset], params);
      const endTime = performance.now();

      expect(result).toHaveLength(10);
      expect(result[0]).toHaveProperty('category');
      expect(result[0]).toHaveProperty('count', 1000);
      expect(result[0]).toHaveProperty('average');
      expect(result[0]).toHaveProperty('min');
      expect(result[0]).toHaveProperty('max');

      // Should complete within reasonable time (less than 1 second)
      expect(endTime - startTime).toBeLessThan(1000);
    });

    it('should handle complex nested operations', () => {
      const operator = registry.get('javascript');
      const params: JavascriptParams = {
        code: `
          // Complex nested processing with multiple operations
          const processedData = data.rows
            .filter(row => row.age > 25)
            .map(row => ({
              ...row,
              nameLength: row.name.length,
              salaryTier: row.salary < 65000 ? 'Low' : row.salary < 75000 ? 'Medium' : 'High'
            }))
            .reduce((acc, row) => {
              const tier = row.salaryTier;
              if (!acc[tier]) {
                acc[tier] = {
                  employees: [],
                  totalSalary: 0,
                  avgNameLength: 0
                };
              }
              
              acc[tier].employees.push(row.name);
              acc[tier].totalSalary += row.salary;
              
              return acc;
            }, {});
          
          // Calculate final statistics
          const finalResults = Object.keys(processedData).map(tier => {
            const tierData = processedData[tier];
            const avgNameLength = tierData.employees.reduce((sum, name) => sum + name.length, 0) / tierData.employees.length;
            
            return {
              salaryTier: tier,
              employeeCount: tierData.employees.length,
              averageSalary: Math.round(tierData.totalSalary / tierData.employees.length),
              averageNameLength: Math.round(avgNameLength * 10) / 10,
              employees: tierData.employees.sort()
            };
          });
          
          return {
            columns: ['salaryTier', 'employeeCount', 'averageSalary', 'averageNameLength', 'employees'],
            rows: finalResults.sort((a, b) => b.averageSalary - a.averageSalary)
          };
        `,
        inputNames: ['data'],
        outputType: 'dataset'
      };

      const result = operator.execute([testDataset], params);

      expect(result.rows).toHaveLength(3); // Low, Medium, High tiers
      expect(result.rows[0].salaryTier).toBe('High'); // Highest salary tier first
      expect(result.rows[0]).toHaveProperty('employeeCount');
      expect(result.rows[0]).toHaveProperty('averageSalary');
      expect(result.rows[0]).toHaveProperty('averageNameLength');
      expect(Array.isArray(result.rows[0].employees)).toBe(true);
    });
  });

  describe('Error handling in integration context', () => {
    it('should provide meaningful error messages through registry', () => {
      const operator = registry.get('javascript');
      
      expect(() => {
        operator.execute([testDataset], { 
          code: 'return process.env;', 
          inputNames: ['data'], 
          outputType: 'object' 
        });
      }).toThrow('Code contains blocked global: process');
    });

    it('should handle runtime errors gracefully', () => {
      const operator = registry.get('javascript');
      
      expect(() => {
        operator.execute([testDataset], { 
          code: 'return data.nonexistent.property;', 
          inputNames: ['data'], 
          outputType: 'primitive' 
        });
      }).toThrow('JavaScript execution failed');
    });
  });
});