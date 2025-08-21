/**
 * Demo script for Merge operator
 * 
 * This script demonstrates the various join types and capabilities
 * of the Merge operator with realistic data scenarios.
 */

import { MergeOperator } from './dist/operators/merge.js';

// Create operator instance
const mergeOperator = new MergeOperator();

console.log('🔗 JSON Data Processor SDK - Merge Operator Demo\n');

// Demo 1: Basic Inner Join - Customer and Orders
console.log('📊 Demo 1: Inner Join - Customers with Orders');
console.log('=' .repeat(50));

const customers = {
  columns: ['customer_id', 'name', 'email', 'city'],
  rows: [
    { customer_id: 1, name: 'John Doe', email: 'john@example.com', city: 'New York' },
    { customer_id: 2, name: 'Jane Smith', email: 'jane@example.com', city: 'Los Angeles' },
    { customer_id: 3, name: 'Bob Johnson', email: 'bob@example.com', city: 'Chicago' },
    { customer_id: 4, name: 'Alice Brown', email: 'alice@example.com', city: 'Houston' }
  ]
};

const orders = {
  columns: ['order_id', 'customer_id', 'amount', 'status', 'date'],
  rows: [
    { order_id: 101, customer_id: 1, amount: 150.00, status: 'completed', date: '2024-01-15' },
    { order_id: 102, customer_id: 1, amount: 75.50, status: 'pending', date: '2024-01-20' },
    { order_id: 103, customer_id: 2, amount: 200.00, status: 'completed', date: '2024-01-18' },
    { order_id: 104, customer_id: 3, amount: 120.75, status: 'shipped', date: '2024-01-22' }
  ]
};

try {
  const innerJoinResult = mergeOperator.execute([customers, orders], {
    leftKey: 'customer_id',
    rightKey: 'customer_id',
    type: 'inner'
  });

  console.log('Input - Customers:');
  console.table(customers.rows);
  console.log('\nInput - Orders:');
  console.table(orders.rows);
  console.log('\nResult - Inner Join (only customers with orders):');
  console.table(innerJoinResult.rows);
  console.log(`Total rows: ${innerJoinResult.metadata.totalRows}`);
} catch (error) {
  console.error('Error in inner join demo:', error.message);
}

// Demo 2: Left Join - All Customers with Optional Orders
console.log('\n📊 Demo 2: Left Join - All Customers with Optional Orders');
console.log('=' .repeat(55));

try {
  const leftJoinResult = mergeOperator.execute([customers, orders], {
    leftKey: 'customer_id',
    rightKey: 'customer_id',
    type: 'left'
  });

  console.log('Result - Left Join (all customers, with/without orders):');
  console.table(leftJoinResult.rows);
  console.log(`Total rows: ${leftJoinResult.metadata.totalRows}`);
} catch (error) {
  console.error('Error in left join demo:', error.message);
}

// Demo 3: Different Key Names - Products and Categories
console.log('\n📊 Demo 3: Different Key Names - Products and Categories');
console.log('=' .repeat(55));

const products = {
  columns: ['product_id', 'name', 'price', 'category_code'],
  rows: [
    { product_id: 1, name: 'MacBook Pro', price: 1999.99, category_code: 'LAPTOP' },
    { product_id: 2, name: 'iPhone 15', price: 999.99, category_code: 'PHONE' },
    { product_id: 3, name: 'iPad Air', price: 599.99, category_code: 'TABLET' },
    { product_id: 4, name: 'Dell XPS', price: 1299.99, category_code: 'LAPTOP' },
    { product_id: 5, name: 'Samsung Galaxy', price: 899.99, category_code: 'PHONE' }
  ]
};

const categories = {
  columns: ['code', 'category_name', 'description', 'tax_rate'],
  rows: [
    { code: 'LAPTOP', category_name: 'Laptops', description: 'Portable computers', tax_rate: 0.08 },
    { code: 'PHONE', category_name: 'Smartphones', description: 'Mobile phones', tax_rate: 0.10 },
    { code: 'TABLET', category_name: 'Tablets', description: 'Tablet computers', tax_rate: 0.08 },
    { code: 'WATCH', category_name: 'Smart Watches', description: 'Wearable devices', tax_rate: 0.12 }
  ]
};

try {
  const productCategoryResult = mergeOperator.execute([products, categories], {
    leftKey: 'category_code',
    rightKey: 'code',
    type: 'inner'
  });

  console.log('Input - Products:');
  console.table(products.rows);
  console.log('\nInput - Categories:');
  console.table(categories.rows);
  console.log('\nResult - Products with Category Info:');
  console.table(productCategoryResult.rows);
} catch (error) {
  console.error('Error in different key names demo:', error.message);
}

// Demo 4: Right Join - All Categories with Optional Products
console.log('\n📊 Demo 4: Right Join - All Categories with Optional Products');
console.log('=' .repeat(55));

try {
  const rightJoinResult = mergeOperator.execute([products, categories], {
    leftKey: 'category_code',
    rightKey: 'code',
    type: 'right'
  });

  console.log('Result - Right Join (all categories, with/without products):');
  console.table(rightJoinResult.rows);
  console.log(`Total rows: ${rightJoinResult.metadata.totalRows}`);
} catch (error) {
  console.error('Error in right join demo:', error.message);
}

// Demo 5: Outer Join - Complete Picture
console.log('\n📊 Demo 5: Outer Join - Complete Picture');
console.log('=' .repeat(40));

try {
  const outerJoinResult = mergeOperator.execute([products, categories], {
    leftKey: 'category_code',
    rightKey: 'code',
    type: 'outer'
  });

  console.log('Result - Outer Join (all products and categories):');
  console.table(outerJoinResult.rows);
  console.log(`Total rows: ${outerJoinResult.metadata.totalRows}`);
} catch (error) {
  console.error('Error in outer join demo:', error.message);
}

// Demo 6: Many-to-Many Relationship - Students and Courses
console.log('\n📊 Demo 6: Many-to-Many - Students and Course Enrollments');
console.log('=' .repeat(55));

const students = {
  columns: ['student_id', 'name', 'major', 'year'],
  rows: [
    { student_id: 1, name: 'Alice Johnson', major: 'Computer Science', year: 3 },
    { student_id: 2, name: 'Bob Smith', major: 'Mathematics', year: 2 },
    { student_id: 3, name: 'Carol Davis', major: 'Physics', year: 4 }
  ]
};

const enrollments = {
  columns: ['enrollment_id', 'student_id', 'course_code', 'grade', 'semester'],
  rows: [
    { enrollment_id: 1, student_id: 1, course_code: 'CS101', grade: 'A', semester: 'Fall 2023' },
    { enrollment_id: 2, student_id: 1, course_code: 'MATH201', grade: 'B+', semester: 'Fall 2023' },
    { enrollment_id: 3, student_id: 2, course_code: 'MATH201', grade: 'A-', semester: 'Fall 2023' },
    { enrollment_id: 4, student_id: 2, course_code: 'PHYS101', grade: 'B', semester: 'Fall 2023' },
    { enrollment_id: 5, student_id: 3, course_code: 'PHYS101', grade: 'A', semester: 'Fall 2023' },
    { enrollment_id: 6, student_id: 3, course_code: 'CS101', grade: 'A-', semester: 'Fall 2023' }
  ]
};

try {
  const studentEnrollmentResult = mergeOperator.execute([students, enrollments], {
    leftKey: 'student_id',
    rightKey: 'student_id',
    type: 'inner'
  });

  console.log('Input - Students:');
  console.table(students.rows);
  console.log('\nInput - Enrollments:');
  console.table(enrollments.rows);
  console.log('\nResult - Students with Their Enrollments:');
  console.table(studentEnrollmentResult.rows);
  console.log(`Total rows: ${studentEnrollmentResult.metadata.totalRows}`);
} catch (error) {
  console.error('Error in many-to-many demo:', error.message);
}

// Demo 7: Error Handling
console.log('\n📊 Demo 7: Error Handling Examples');
console.log('=' .repeat(35));

console.log('\n7.1 Missing Parameters:');
try {
  mergeOperator.execute([customers, orders]);
} catch (error) {
  console.log('✓ Caught expected error:', error.message);
}

console.log('\n7.2 Invalid Join Type:');
try {
  mergeOperator.execute([customers, orders], {
    leftKey: 'customer_id',
    rightKey: 'customer_id',
    type: 'invalid_type'
  });
} catch (error) {
  console.log('✓ Caught expected error:', error.message);
}

console.log('\n7.3 Non-existent Column:');
try {
  mergeOperator.execute([customers, orders], {
    leftKey: 'nonexistent_column',
    rightKey: 'customer_id',
    type: 'inner'
  });
} catch (error) {
  console.log('✓ Caught expected error:', error.message);
}

// Demo 8: Performance with Larger Dataset
console.log('\n📊 Demo 8: Performance Test with Larger Dataset');
console.log('=' .repeat(45));

const largeCustomers = {
  columns: ['id', 'name', 'email'],
  rows: Array.from({ length: 1000 }, (_, i) => ({
    id: i + 1,
    name: `Customer ${i + 1}`,
    email: `customer${i + 1}@example.com`
  }))
};

const largeOrders = {
  columns: ['order_id', 'customer_id', 'amount'],
  rows: Array.from({ length: 2000 }, (_, i) => ({
    order_id: i + 1,
    customer_id: Math.floor(Math.random() * 1000) + 1,
    amount: Math.round((Math.random() * 500 + 50) * 100) / 100
  }))
};

try {
  console.log(`Merging ${largeCustomers.rows.length} customers with ${largeOrders.rows.length} orders...`);
  
  const startTime = performance.now();
  const largeResult = mergeOperator.execute([largeCustomers, largeOrders], {
    leftKey: 'id',
    rightKey: 'customer_id',
    type: 'inner'
  });
  const endTime = performance.now();
  
  console.log(`✓ Completed in ${(endTime - startTime).toFixed(2)}ms`);
  console.log(`✓ Result contains ${largeResult.metadata.totalRows} rows`);
  console.log(`✓ Columns: ${largeResult.columns.join(', ')}`);
} catch (error) {
  console.error('Error in performance test:', error.message);
}

console.log('\n🎉 Merge Operator Demo Complete!');
console.log('\nThe Merge operator supports:');
console.log('• Inner, Left, Right, and Outer joins');
console.log('• Different key column names');
console.log('• Many-to-many relationships');
console.log('• Comprehensive error handling');
console.log('• Efficient performance with large datasets');
console.log('• Proper metadata and schema handling');