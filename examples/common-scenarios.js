/**
 * Common Data Processing Scenarios
 * 
 * This file demonstrates common data processing scenarios using the
 * JSON Data Processor SDK with practical examples.
 */

// Mock SDK imports (in real usage, import from 'json-data-processor-sdk')
const mockSDK = {
  filter: {
    execute: (data, params) => {
      const filtered = data.rows.filter(row => {
        const value = row[params.column];
        const filterValue = params.value;
        
        switch (params.operator) {
          case 'eq': return value == filterValue;
          case 'ne': return value != filterValue;
          case 'gt': return value > filterValue;
          case 'lt': return value < filterValue;
          case 'gte': return value >= filterValue;
          case 'lte': return value <= filterValue;
          case 'contains': return String(value).includes(filterValue);
          case 'startsWith': return String(value).startsWith(filterValue);
          case 'endsWith': return String(value).endsWith(filterValue);
          default: return true;
        }
      });
      
      return { ...data, rows: filtered };
    }
  },
  
  sort: {
    execute: (data, params) => {
      const sorted = [...data.rows].sort((a, b) => {
        if (typeof params.by === 'string') {
          const aVal = a[params.by];
          const bVal = b[params.by];
          return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
        } else {
          // Multi-column sort
          for (const sortSpec of params.by) {
            const aVal = a[sortSpec.column];
            const bVal = b[sortSpec.column];
            const direction = sortSpec.direction === 'desc' ? -1 : 1;
            
            if (aVal < bVal) return -1 * direction;
            if (aVal > bVal) return 1 * direction;
          }
          return 0;
        }
      });
      
      return { ...data, rows: sorted };
    }
  },
  
  group: {
    execute: (data, params) => {
      const groups = {};
      const groupBy = Array.isArray(params.by) ? params.by : [params.by];
      
      // Group rows
      data.rows.forEach(row => {
        const key = groupBy.map(col => row[col]).join('|');
        if (!groups[key]) {
          groups[key] = [];
        }
        groups[key].push(row);
      });
      
      // Apply aggregations
      const result = Object.entries(groups).map(([key, rows]) => {
        const keyValues = key.split('|');
        const groupRow = {};
        
        // Add group by columns
        groupBy.forEach((col, index) => {
          groupRow[col] = keyValues[index];
        });
        
        // Apply aggregations
        params.aggregations.forEach(agg => {
          const alias = agg.alias || `${agg.function}_${agg.column}`;
          const values = rows.map(row => row[agg.column]).filter(v => v != null);
          
          switch (agg.function) {
            case 'sum':
              groupRow[alias] = values.reduce((sum, val) => sum + Number(val), 0);
              break;
            case 'avg':
              groupRow[alias] = values.reduce((sum, val) => sum + Number(val), 0) / values.length;
              break;
            case 'count':
              groupRow[alias] = rows.length;
              break;
            case 'min':
              groupRow[alias] = Math.min(...values.map(Number));
              break;
            case 'max':
              groupRow[alias] = Math.max(...values.map(Number));
              break;
            case 'first':
              groupRow[alias] = values[0];
              break;
            case 'last':
              groupRow[alias] = values[values.length - 1];
              break;
          }
        });
        
        return groupRow;
      });
      
      const newColumns = [...groupBy, ...params.aggregations.map(agg => agg.alias || `${agg.function}_${agg.column}`)];
      return { columns: newColumns, rows: result };
    }
  },
  
  merge: {
    execute: ([left, right], params) => {
      const result = [];
      const mergedColumns = [...new Set([...left.columns, ...right.columns])];
      
      if (params.type === 'inner') {
        left.rows.forEach(leftRow => {
          right.rows.forEach(rightRow => {
            if (leftRow[params.leftKey] === rightRow[params.rightKey]) {
              result.push({ ...leftRow, ...rightRow });
            }
          });
        });
      } else if (params.type === 'left') {
        left.rows.forEach(leftRow => {
          const matches = right.rows.filter(rightRow => 
            leftRow[params.leftKey] === rightRow[params.rightKey]
          );
          
          if (matches.length > 0) {
            matches.forEach(match => {
              result.push({ ...leftRow, ...match });
            });
          } else {
            result.push(leftRow);
          }
        });
      }
      // Add other join types as needed
      
      return { columns: mergedColumns, rows: result };
    }
  },
  
  javascript: {
    execute: (inputs, params) => {
      // Create a safe execution context
      const context = {};
      params.inputNames.forEach((name, index) => {
        context[name] = inputs[index];
      });
      
      // Execute the code (in a real implementation, this would be sandboxed)
      const func = new Function(...params.inputNames, params.code);
      const result = func(...inputs);
      
      return result;
    }
  }
};

// Sample datasets for examples
const salesData = {
  columns: ['id', 'date', 'product', 'category', 'amount', 'region', 'salesperson'],
  rows: [
    { id: 1, date: '2024-01-15', product: 'Laptop Pro', category: 'Electronics', amount: 1299, region: 'North', salesperson: 'Alice' },
    { id: 2, date: '2024-01-16', product: 'Wireless Mouse', category: 'Electronics', amount: 29, region: 'South', salesperson: 'Bob' },
    { id: 3, date: '2024-01-17', product: 'Office Chair', category: 'Furniture', amount: 199, region: 'North', salesperson: 'Alice' },
    { id: 4, date: '2024-01-18', product: 'Standing Desk', category: 'Furniture', amount: 399, region: 'East', salesperson: 'Charlie' },
    { id: 5, date: '2024-01-19', product: 'Smartphone', category: 'Electronics', amount: 699, region: 'South', salesperson: 'Bob' },
    { id: 6, date: '2024-01-20', product: 'Tablet', category: 'Electronics', amount: 449, region: 'West', salesperson: 'Diana' },
    { id: 7, date: '2024-01-21', product: 'Bookshelf', category: 'Furniture', amount: 149, region: 'North', salesperson: 'Alice' },
    { id: 8, date: '2024-01-22', product: 'Monitor', category: 'Electronics', amount: 299, region: 'East', salesperson: 'Charlie' }
  ]
};

const customerData = {
  columns: ['id', 'name', 'email', 'age', 'city', 'signup_date'],
  rows: [
    { id: 1, name: 'John Doe', email: 'john@example.com', age: 32, city: 'New York', signup_date: '2023-06-15' },
    { id: 2, name: 'Jane Smith', email: 'jane@example.com', age: 28, city: 'Los Angeles', signup_date: '2023-07-20' },
    { id: 3, name: 'Bob Johnson', email: 'bob@example.com', age: 45, city: 'Chicago', signup_date: '2023-05-10' },
    { id: 4, name: 'Alice Brown', email: 'alice@example.com', age: 35, city: 'Houston', signup_date: '2023-08-05' },
    { id: 5, name: 'Charlie Wilson', email: 'charlie@example.com', age: 29, city: 'Phoenix', signup_date: '2023-09-12' }
  ]
};

// Scenario 1: Sales Performance Analysis
function salesPerformanceAnalysis() {
  console.log('=== Sales Performance Analysis ===\n');
  
  // 1. Filter high-value sales (> $200)
  const highValueSales = mockSDK.filter.execute(salesData, {
    column: 'amount',
    operator: 'gt',
    value: 200
  });
  
  console.log('1. High-value sales (> $200):');
  console.log(`   Found ${highValueSales.rows.length} high-value sales`);
  console.log('   Products:', highValueSales.rows.map(r => r.product).join(', '));
  
  // 2. Group by salesperson and calculate totals
  const salesByPerson = mockSDK.group.execute(highValueSales, {
    by: 'salesperson',
    aggregations: [
      { column: 'amount', function: 'sum', alias: 'total_sales' },
      { column: 'amount', function: 'avg', alias: 'avg_sale' },
      { column: 'id', function: 'count', alias: 'num_sales' }
    ]
  });
  
  console.log('\n2. Sales performance by salesperson:');
  salesByPerson.rows.forEach(row => {
    console.log(`   ${row.salesperson}: $${row.total_sales} total, $${Math.round(row.avg_sale)} avg, ${row.num_sales} sales`);
  });
  
  // 3. Sort by total sales (descending)
  const topPerformers = mockSDK.sort.execute(salesByPerson, {
    by: [{ column: 'total_sales', direction: 'desc' }]
  });
  
  console.log('\n3. Top performer:', topPerformers.rows[0].salesperson);
  console.log('   Total sales:', `$${topPerformers.rows[0].total_sales}`);
  
  return topPerformers;
}

// Scenario 2: Regional Market Analysis
function regionalMarketAnalysis() {
  console.log('\n=== Regional Market Analysis ===\n');
  
  // 1. Group by region and category
  const regionCategoryAnalysis = mockSDK.group.execute(salesData, {
    by: ['region', 'category'],
    aggregations: [
      { column: 'amount', function: 'sum', alias: 'total_revenue' },
      { column: 'id', function: 'count', alias: 'num_products' }
    ]
  });
  
  console.log('1. Revenue by region and category:');
  regionCategoryAnalysis.rows.forEach(row => {
    console.log(`   ${row.region} - ${row.category}: $${row.total_revenue} (${row.num_products} products)`);
  });
  
  // 2. Find best performing region overall
  const regionTotals = mockSDK.group.execute(salesData, {
    by: 'region',
    aggregations: [
      { column: 'amount', function: 'sum', alias: 'total_revenue' }
    ]
  });
  
  const topRegion = mockSDK.sort.execute(regionTotals, {
    by: [{ column: 'total_revenue', direction: 'desc' }]
  });
  
  console.log('\n2. Best performing region:', topRegion.rows[0].region);
  console.log('   Total revenue:', `$${topRegion.rows[0].total_revenue}`);
  
  return regionCategoryAnalysis;
}

// Scenario 3: Product Category Performance
function productCategoryAnalysis() {
  console.log('\n=== Product Category Analysis ===\n');
  
  // 1. Group by category with comprehensive stats
  const categoryStats = mockSDK.group.execute(salesData, {
    by: 'category',
    aggregations: [
      { column: 'amount', function: 'sum', alias: 'total_revenue' },
      { column: 'amount', function: 'avg', alias: 'avg_price' },
      { column: 'amount', function: 'min', alias: 'min_price' },
      { column: 'amount', function: 'max', alias: 'max_price' },
      { column: 'id', function: 'count', alias: 'product_count' }
    ]
  });
  
  console.log('1. Category performance statistics:');
  categoryStats.rows.forEach(row => {
    console.log(`   ${row.category}:`);
    console.log(`     Revenue: $${row.total_revenue}`);
    console.log(`     Products: ${row.product_count}`);
    console.log(`     Avg Price: $${Math.round(row.avg_price)}`);
    console.log(`     Price Range: $${row.min_price} - $${row.max_price}`);
  });
  
  // 2. Calculate revenue per product ratio
  const enhancedStats = mockSDK.javascript.execute([categoryStats], {
    code: `
      const enhanced = input1.rows.map(row => ({
        ...row,
        revenue_per_product: Math.round(row.total_revenue / row.product_count)
      }));
      
      return {
        columns: [...input1.columns, 'revenue_per_product'],
        rows: enhanced
      };
    `,
    inputNames: ['input1']
  });
  
  console.log('\n2. Revenue efficiency (revenue per product):');
  enhancedStats.rows.forEach(row => {
    console.log(`   ${row.category}: $${row.revenue_per_product} per product`);
  });
  
  return enhancedStats;
}

// Scenario 4: Customer Segmentation
function customerSegmentation() {
  console.log('\n=== Customer Segmentation ===\n');
  
  // 1. Add age groups using JavaScript operator
  const segmentedCustomers = mockSDK.javascript.execute([customerData], {
    code: `
      const segmented = input1.rows.map(row => ({
        ...row,
        age_group: row.age < 30 ? 'Young' : row.age < 40 ? 'Middle' : 'Senior',
        signup_year: new Date(row.signup_date).getFullYear(),
        email_domain: row.email.split('@')[1]
      }));
      
      return {
        columns: [...input1.columns, 'age_group', 'signup_year', 'email_domain'],
        rows: segmented
      };
    `,
    inputNames: ['input1']
  });
  
  console.log('1. Customer data with segments:');
  segmentedCustomers.rows.slice(0, 3).forEach(row => {
    console.log(`   ${row.name}: ${row.age_group} (${row.age}), ${row.email_domain}, joined ${row.signup_year}`);
  });
  
  // 2. Analyze age group distribution
  const ageGroupStats = mockSDK.group.execute(segmentedCustomers, {
    by: 'age_group',
    aggregations: [
      { column: 'id', function: 'count', alias: 'customer_count' },
      { column: 'age', function: 'avg', alias: 'avg_age' }
    ]
  });
  
  console.log('\n2. Age group distribution:');
  ageGroupStats.rows.forEach(row => {
    console.log(`   ${row.age_group}: ${row.customer_count} customers, avg age ${Math.round(row.avg_age)}`);
  });
  
  // 3. Filter customers from specific domains
  const gmailCustomers = mockSDK.filter.execute(segmentedCustomers, {
    column: 'email_domain',
    operator: 'eq',
    value: 'example.com'
  });
  
  console.log('\n3. Customers from example.com domain:', gmailCustomers.rows.length);
  
  return segmentedCustomers;
}

// Scenario 5: Data Quality and Cleaning
function dataQualityCheck() {
  console.log('\n=== Data Quality Check ===\n');
  
  // Create sample data with quality issues
  const messyData = {
    columns: ['id', 'name', 'email', 'phone', 'amount'],
    rows: [
      { id: 1, name: '  John Doe  ', email: 'JOHN@EXAMPLE.COM', phone: '123-456-7890', amount: 100 },
      { id: 2, name: 'jane smith', email: 'jane@example.com', phone: '(555) 123-4567', amount: null },
      { id: 3, name: '', email: 'invalid-email', phone: '555.123.4567', amount: -50 },
      { id: 4, name: 'Bob Johnson', email: 'bob@example.com', phone: '5551234567', amount: 200 }
    ]
  };
  
  console.log('1. Original messy data:');
  messyData.rows.forEach(row => {
    console.log(`   ID ${row.id}: "${row.name}", ${row.email}, ${row.phone}, $${row.amount}`);
  });
  
  // Clean and standardize data
  const cleanedData = mockSDK.javascript.execute([messyData], {
    code: `
      const cleaned = input1.rows
        .filter(row => row.name && row.name.trim()) // Remove rows with empty names
        .map(row => ({
          ...row,
          name: row.name.trim().toLowerCase().replace(/\\b\\w/g, l => l.toUpperCase()), // Proper case
          email: row.email.toLowerCase(), // Lowercase email
          phone: row.phone.replace(/[^\\d]/g, ''), // Numbers only
          amount: row.amount || 0, // Replace null with 0
          is_valid_email: row.email.includes('@') && row.email.includes('.'),
          is_valid_phone: row.phone.replace(/[^\\d]/g, '').length === 10
        }));
      
      return {
        columns: [...input1.columns, 'is_valid_email', 'is_valid_phone'],
        rows: cleaned
      };
    `,
    inputNames: ['input1']
  });
  
  console.log('\n2. Cleaned data:');
  cleanedData.rows.forEach(row => {
    console.log(`   ID ${row.id}: "${row.name}", ${row.email}, ${row.phone}, $${row.amount}`);
    console.log(`     Valid email: ${row.is_valid_email}, Valid phone: ${row.is_valid_phone}`);
  });
  
  // Filter only valid records
  const validRecords = mockSDK.filter.execute(cleanedData, {
    column: 'is_valid_email',
    operator: 'eq',
    value: true
  });
  
  console.log(`\n3. Valid records: ${validRecords.rows.length} out of ${cleanedData.rows.length}`);
  
  return validRecords;
}

// Scenario 6: Time Series Analysis
function timeSeriesAnalysis() {
  console.log('\n=== Time Series Analysis ===\n');
  
  // Add time-based fields to sales data
  const timeEnhancedData = mockSDK.javascript.execute([salesData], {
    code: `
      const enhanced = input1.rows.map(row => {
        const date = new Date(row.date);
        return {
          ...row,
          year: date.getFullYear(),
          month: date.getMonth() + 1,
          day_of_week: date.getDay(),
          week_of_year: Math.ceil((date - new Date(date.getFullYear(), 0, 1)) / (7 * 24 * 60 * 60 * 1000))
        };
      });
      
      return {
        columns: [...input1.columns, 'year', 'month', 'day_of_week', 'week_of_year'],
        rows: enhanced
      };
    `,
    inputNames: ['input1']
  });
  
  // Group by week
  const weeklyTrends = mockSDK.group.execute(timeEnhancedData, {
    by: 'week_of_year',
    aggregations: [
      { column: 'amount', function: 'sum', alias: 'weekly_revenue' },
      { column: 'id', function: 'count', alias: 'transactions' }
    ]
  });
  
  console.log('1. Weekly sales trends:');
  weeklyTrends.rows.forEach(row => {
    console.log(`   Week ${row.week_of_year}: $${row.weekly_revenue} revenue, ${row.transactions} transactions`);
  });
  
  // Calculate growth rates
  const trendAnalysis = mockSDK.javascript.execute([weeklyTrends], {
    code: `
      const sorted = input1.rows.sort((a, b) => a.week_of_year - b.week_of_year);
      const withGrowth = sorted.map((row, index) => {
        if (index === 0) {
          return { ...row, growth_rate: 0 };
        }
        const prevRevenue = sorted[index - 1].weekly_revenue;
        const growthRate = ((row.weekly_revenue - prevRevenue) / prevRevenue * 100).toFixed(1);
        return { ...row, growth_rate: parseFloat(growthRate) };
      });
      
      return {
        columns: [...input1.columns, 'growth_rate'],
        rows: withGrowth
      };
    `,
    inputNames: ['input1']
  });
  
  console.log('\n2. Week-over-week growth rates:');
  trendAnalysis.rows.forEach(row => {
    const growthStr = row.growth_rate > 0 ? `+${row.growth_rate}%` : `${row.growth_rate}%`;
    console.log(`   Week ${row.week_of_year}: ${growthStr} growth`);
  });
  
  return trendAnalysis;
}

// Run all scenarios
function runAllScenarios() {
  console.log('🚀 Running Common Data Processing Scenarios\n');
  console.log('=' .repeat(50));
  
  try {
    salesPerformanceAnalysis();
    regionalMarketAnalysis();
    productCategoryAnalysis();
    customerSegmentation();
    dataQualityCheck();
    timeSeriesAnalysis();
    
    console.log('\n' + '='.repeat(50));
    console.log('✅ All scenarios completed successfully!');
    console.log('\nThese examples demonstrate:');
    console.log('• Data filtering and sorting');
    console.log('• Grouping and aggregation');
    console.log('• Custom transformations with JavaScript');
    console.log('• Data cleaning and validation');
    console.log('• Time series analysis');
    console.log('• Multi-step data processing pipelines');
    
  } catch (error) {
    console.error('❌ Error running scenarios:', error.message);
  }
}

// Export for use in other modules
module.exports = {
  salesPerformanceAnalysis,
  regionalMarketAnalysis,
  productCategoryAnalysis,
  customerSegmentation,
  dataQualityCheck,
  timeSeriesAnalysis,
  runAllScenarios,
  salesData,
  customerData
};

// Run scenarios if this file is executed directly
if (require.main === module) {
  runAllScenarios();
}