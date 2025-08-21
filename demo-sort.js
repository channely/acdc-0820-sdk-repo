/**
 * Demo script to show Sort operator functionality
 */

import { createRegistryWithBuiltIns } from './dist/operators/built-in.js';

// Create registry with built-in operators
const registry = createRegistryWithBuiltIns();

// Sample dataset
const sampleData = {
  columns: ['name', 'age', 'department', 'salary'],
  rows: [
    { name: 'Alice', age: 25, department: 'Engineering', salary: 75000 },
    { name: 'Bob', age: 30, department: 'Marketing', salary: 65000 },
    { name: 'Charlie', age: 22, department: 'Engineering', salary: 70000 },
    { name: 'Diana', age: 28, department: 'Sales', salary: 80000 },
    { name: 'Eve', age: 35, department: 'Marketing', salary: 90000 }
  ],
  metadata: {
    totalRows: 5,
    schema: {
      name: 'string',
      age: 'number',
      department: 'string',
      salary: 'number'
    }
  }
};

console.log('=== Sort Operator Demo ===\n');

// Get the Sort operator
const sortOperator = registry.get('sort');

console.log('Original data:');
console.table(sampleData.rows);

// Demo 1: Simple sort by age
console.log('\n1. Sort by age (ascending):');
const sortedByAge = sortOperator.execute(sampleData, { by: 'age' });
console.table(sortedByAge.rows);

// Demo 2: Sort by salary descending
console.log('\n2. Sort by salary (descending):');
const sortedBySalary = sortOperator.execute(sampleData, { 
  by: [{ column: 'salary', direction: 'desc' }] 
});
console.table(sortedBySalary.rows);

// Demo 3: Multi-column sort
console.log('\n3. Sort by department (asc), then salary (desc):');
const multiSort = sortOperator.execute(sampleData, { 
  by: [
    { column: 'department', direction: 'asc' },
    { column: 'salary', direction: 'desc' }
  ]
});
console.table(multiSort.rows);

console.log('\n=== Demo Complete ===');