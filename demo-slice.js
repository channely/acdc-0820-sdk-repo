/**
 * Demo script for Slice operator
 */

import { SliceOperator } from './src/operators/slice.js';

// Create test data
const testDataset = {
  columns: ['id', 'name', 'age', 'city', 'salary'],
  rows: [
    { id: 1, name: 'Alice', age: 25, city: 'New York', salary: 75000 },
    { id: 2, name: 'Bob', age: 30, city: 'London', salary: 80000 },
    { id: 3, name: 'Charlie', age: 35, city: 'Paris', salary: 85000 },
    { id: 4, name: 'Diana', age: 28, city: 'Tokyo', salary: 90000 },
    { id: 5, name: 'Eve', age: 32, city: 'Sydney', salary: 95000 },
    { id: 6, name: 'Frank', age: 29, city: 'Berlin', salary: 78000 },
    { id: 7, name: 'Grace', age: 31, city: 'Toronto', salary: 82000 },
    { id: 8, name: 'Henry', age: 27, city: 'Mumbai', salary: 70000 }
  ],
  metadata: {
    totalRows: 8,
    schema: {
      id: 'number',
      name: 'string',
      age: 'number',
      city: 'string',
      salary: 'number'
    }
  }
};

const sliceOperator = new SliceOperator();

console.log('=== Slice Operator Demo ===\n');

console.log('Original dataset:');
console.table(testDataset.rows);

// Demo 1: Slice by explicit indices
console.log('\n1. Slice by explicit indices [0, 2, 4, 6]:');
const result1 = sliceOperator.execute([testDataset, [0, 2, 4, 6]]);
console.table(result1.rows);

// Demo 2: Slice using start and end parameters
console.log('\n2. Slice using start=2, end=6:');
const result2 = sliceOperator.execute([testDataset, []], { start: 2, end: 6 });
console.table(result2.rows);

// Demo 3: Slice using step parameter (every 2nd element)
console.log('\n3. Slice using step=2 (every 2nd element):');
const result3 = sliceOperator.execute([testDataset, []], { step: 2 });
console.table(result3.rows);

// Demo 4: Slice last 3 elements
console.log('\n4. Slice last 3 elements (start=-3):');
const result4 = sliceOperator.execute([testDataset, []], { start: -3 });
console.table(result4.rows);

// Demo 5: Reverse slice (negative step)
console.log('\n5. Reverse slice (start=7, end=-1, step=-1):');
const result5 = sliceOperator.execute([testDataset, []], { start: 7, end: -testDataset.rows.length - 1, step: -1 });
console.table(result5.rows);

// Demo 6: Pagination example (page 2, size 3)
console.log('\n6. Pagination example - Page 2, Size 3 (start=3, end=6):');
const result6 = sliceOperator.execute([testDataset, []], { start: 3, end: 6 });
console.table(result6.rows);

// Demo 7: Sample every 3rd element starting from index 1
console.log('\n7. Sample every 3rd element starting from index 1:');
const result7 = sliceOperator.execute([testDataset, []], { start: 1, step: 3 });
console.table(result7.rows);

console.log('\n=== Demo Complete ===');