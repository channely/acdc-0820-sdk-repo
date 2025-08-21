# JSON Data Processor SDK

A functional programming SDK for JSON data processing with operators that can be used in both frontend workflow editors and backend Node.js environments.

## Features

- **Functional Programming**: Pure functions with no side effects
- **Immutable Data**: All data processing maintains immutability
- **Composable Operators**: Chain operators to build complex workflows
- **Type Safety**: Full TypeScript support with strict typing
- **Cross-Platform**: Works in both browser and Node.js environments

## Installation

```bash
npm install json-data-processor-sdk
```

## Quick Start

```typescript
import { Dataset, Operator } from 'json-data-processor-sdk';

// Example usage will be added as operators are implemented
```

## Built-in Operators

- **Filter**: Filter datasets based on column values
- **Merge**: Join two datasets based on key columns
- **Group**: Group data and apply aggregations
- **Slice**: Extract subsets of data by indices
- **Sort**: Sort data by columns
- **Rename Columns**: Rename dataset columns
- **Javascript**: Execute custom JavaScript transformations

## Development

```bash
# Install dependencies
npm install

# Build the project
npm run build

# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Lint code
npm run lint

# Format code
npm run format
```

## License

MIT